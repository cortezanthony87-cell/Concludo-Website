-- Staging only, after migration. Requires two synthetic profiles.
begin;
-- Temporary synthetic fixtures in a transaction. No client records are changed.
do $suite$
declare uid uuid; pid uuid:=gen_random_uuid(); aid uuid:=gen_random_uuid(); ids jsonb;
  other uuid; otherid uuid:=gen_random_uuid(); n int; failed boolean:=false; v uuid; c int;
begin
 select p.id into strict uid from public.profiles p join auth.users u on u.id=p.id where p.is_suspended=false and u.email_confirmed_at is not null limit 1;
 select p.id into strict other from public.profiles p where p.id<>uid limit 1;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',uid,'role','authenticated')::text,true);
 insert into public.projects(id,user_id,title,ownership_type) values(pid,uid,'Synthetic calendar checks','personal');
 insert into public.action_tracker(id,user_id,project_id,action_title,ownership_type) values(aid,uid,pid,'Synthetic linked reminder','personal');
 insert into public.calendar_items(creator_id,type,title,project_id,source_type,source_id,visibility)
 values (uid,'task','Synthetic linked reminder',pid,'other',aid::text,'private');
 insert into public.calendar_items(id,creator_id,type,title,visibility) values(otherid,other,'task','Other synthetic task','private');
 with fixture as (insert into public.calendar_items(creator_id,type,title,visibility) select uid,case when i<=39 then 'task' else 'event' end,'Test item '||i,'private' from generate_series(1,44) i returning id,updated_at)
 select jsonb_agg(to_jsonb(fixture)) into ids from fixture;
 v:=(ids->0->>'id')::uuid;
 if has_function_privilege('anon','public.calendar_bulk_remove_v1(jsonb)','execute') then raise exception 'anon access';end if;
 set local role authenticated;
 begin
   perform public.calendar_bulk_remove_v1(ids || jsonb_build_array(jsonb_build_object('id',otherid,'updated_at',now())));
 exception when sqlstate 'P0001' then failed:=true;end;
 if not failed then raise exception 'cross user selection';end if;
 failed:=false;
 begin
   perform public.calendar_bulk_remove_v1(jsonb_set(ids,'{0,updated_at}',to_jsonb('2022-01-01'::text)));
 exception when sqlstate 'P0001' then failed:=true;end;
 if not failed then raise exception 'stale selection';end if;
 failed:=false;
 begin
   perform public.calendar_bulk_remove_v1(ids || (ids->0));
 exception when sqlstate 'P0001' then failed:=true;end;
 if not failed then raise exception 'duplicate selection';end if;
 n:=public.calendar_bulk_remove_v1(ids);
 if n<>44 then raise exception 'count';end if;
 select count(*) into c from public.calendar_audit a join jsonb_to_recordset(ids) as r(id uuid) on a.object_id=r.id where a.actor_id=uid and a.action='soft_delete';
 if c<>44 then raise exception 'audit mismatch %',c;end if;
 reset role;
 if exists(select 1 from public.calendar_items where id=otherid and deleted_at is not null) then raise exception 'unrelated row touched';end if;
 update public.projects set deleted_at=now(), deleted_by=uid where id=pid;
 if not exists(select 1 from public.calendar_items where source_id=aid::text and deleted_at is not null) then raise exception 'link';end if;
 if not exists(select 1 from public.action_tracker where id=aid and deleted_at is not null) then raise exception 'action';end if;
end;
$suite$;
select '44 soft deletes and audits, stale/duplicate/foreign rollback, anon denied, project cascade OK' as tested;

rollback;
