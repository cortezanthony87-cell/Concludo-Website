-- Project sign-off ledger. No grants on the underlying table.
create table cw.phase_review_v1 (
 project uuid not null, scope text not null, ref text not null,
 actor uuid not null, signed_at timestamptz not null default clock_timestamp(),
 stamp bytea not null, primary key(project,scope,ref,signed_at)
);
alter table cw.phase_review_v1 enable row level security;
revoke all on cw.phase_review_v1 from public,anon,authenticated;
create function public.cw_phase_review_v1(payload jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $fn$
declare
 u uuid:=auth.uid(); p uuid:=(payload->>'id')::uuid; requested text:=payload->>'ref';
 kind text:=payload->>'scope'; restricted boolean:=coalesce((payload->>'restricted')::boolean,false);
 sp cw.selected_project; access_mode text; allow_edit boolean; phases jsonb; items jsonb; title text;
 stamp_key text; keys jsonb:='{}'; approvals jsonb:='{}'; phase_ok boolean:=true; done boolean; rowdata jsonb;
 stamp bytea; rec cw.phase_review_v1; phase_stamps jsonb:='{}'; part jsonb;
begin
 if u is null or p is null or not coalesce(cw.release_ok(u) and cw.on_switch() and public.auth_email_is_confirmed(u)
   and exists(select 1 from public.profiles g where g.id=u and g.is_suspended is false)
   and (public.can_use_feature(u,'team_workspace') or public.can_use_feature(u,'saved_projects')),false)
 then raise exception 'Project unavailable.'; end if;
 if restricted then
  select * into sp from cw.selected_project where id=p for update;
  if not found or cw.selected_read(u,sp) is not true then raise exception 'Project unavailable.'; end if;
  allow_edit:=sp.plan->>'lead'=u::text or exists(select 1 from cw.unit b join cw.company c on b.org=c.id where b.id=sp.team and c.owner=u);
  select coalesce(jsonb_agg(jsonb_build_object('id',(i-1)::text,'title',v->>'title') order by i),'[]') into phases from jsonb_array_elements(sp.plan->'phases') with ordinality s(v,i);
  select coalesce(jsonb_agg(v||jsonb_build_object('id',(i-1)::text) order by i),'[]') into items from jsonb_array_elements(sp.plan->'items') with ordinality s(v,i);
  title:=sp.plan->>'name';
 else
  access_mode:=cw.project_access(u,p);
  if coalesce(access_mode,'') not in ('Edit','View','Team') then raise exception 'Project unavailable.'; end if;
  perform 1 from cw.blueprint where project=p for update;
  if not found then raise exception 'Project unavailable.'; end if;
  allow_edit:=access_mode='Edit' and not exists(select 1 from cw.plan where id=p and closed is not null);
  select coalesce(jsonb_agg(jsonb_build_object('id',h.id,'title',h.title,'tag',h.tag) order by h.position,h.id),'[]') into phases from cw.phase h where h.project=p;
  select coalesce(jsonb_agg(jsonb_build_object('id',q.id,'phase',q.phase,'kind',q.kind,'starts',q.starts,'due',w.due,
   'title',w.title,'state',w.state,'assignee',w.assignee,'finished',q."completedAt",'instructions',q.instructions,'finish',q.finish,
   'checklist',q.checklist,'repeat',q.repeat,'updated',q.updated,'dependencies',(select jsonb_agg(predecessor order by predecessor) from cw.plan_link where item=q.id)) order by q.id),'[]')
   into items from cw.planned q cross join lateral cw.planned_now(q) w where q.project=p;
  select outcome into title from cw.plan where id=p;
 end if;
 if requested is not null and allow_edit is not true then raise exception 'Only the project lead or admin can sign off.'; end if;
 for rowdata in select value from jsonb_array_elements(items) loop
  if rowdata->>'state'='completed' then
   keys:=keys||jsonb_build_object('task:'||(rowdata->>'id'),encode(sha256(convert_to(rowdata::text,'UTF8')),'hex'));
  end if;
 end loop;
 for rowdata in select value from jsonb_array_elements(phases) loop
  select jsonb_agg(v order by v->>'id'),bool_and(coalesce(v->>'state'='completed',false)) into part,done
   from jsonb_array_elements(items) v where v->>'phase'=rowdata->>'id';
  if done is true then
   keys:=keys||jsonb_build_object('phase:'||(rowdata->>'id'),encode(sha256(convert_to((rowdata::text||part::text),'UTF8')),'hex'));
  else phase_ok:=false; end if;
 end loop;
 for rec in select distinct on (r.scope,r.ref) r.* from cw.phase_review_v1 r where r.project=p order by r.scope,r.ref,r.signed_at desc loop
  stamp_key:=rec.scope||':'||rec.ref;
  if keys->>stamp_key=encode(rec.stamp,'hex') then
   approvals:=approvals||jsonb_build_object(stamp_key,jsonb_build_object('actor',rec.actor,'at',rec.signed_at));
   if rec.scope='phase' then phase_stamps:=phase_stamps||jsonb_build_object(rec.ref,rec.signed_at); end if;
  end if;
 end loop;
 if phase_ok and jsonb_array_length(items)>0 and not exists(select 1 from jsonb_array_elements(items) v where v->>'state' is distinct from 'completed')
   and not exists(select 1 from jsonb_array_elements(phases) v where not (phase_stamps ? (v->>'id'))) then
  stamp:=sha256(convert_to(jsonb_build_array(title,items,phases,phase_stamps)::text,'UTF8'));
  keys:=keys||jsonb_build_object('project:all',encode(stamp,'hex'));
  select * into rec from cw.phase_review_v1 where project=p and scope='project' and ref='all' order by signed_at desc limit 1;
  if found and rec.stamp=stamp then approvals:=approvals||jsonb_build_object('project:all',jsonb_build_object('actor',rec.actor,'at',rec.signed_at)); end if;
 end if;
 if requested is not null then
  stamp_key:=kind||':'||requested;
  if kind is null or kind not in ('task','phase','project') or not (keys ? stamp_key) or (keys->>stamp_key) is distinct from (payload->>'expected') then
   raise exception 'Work has changed or is incomplete. Refresh and check the phase.'; end if;
  if not approvals ? stamp_key then
   insert into cw.phase_review_v1(project,scope,ref,actor,stamp) values(p,kind,requested,u,decode(keys->>stamp_key,'hex')) returning * into rec;
   approvals:=approvals||jsonb_build_object(stamp_key,jsonb_build_object('actor',rec.actor,'at',rec.signed_at));
  end if;
 end if;
 return jsonb_build_object('approvals',approvals,'ready',keys,'canSign',allow_edit);
end $fn$;
revoke all on function public.cw_phase_review_v1(jsonb) from public,anon;
grant execute on function public.cw_phase_review_v1(jsonb) to authenticated;
