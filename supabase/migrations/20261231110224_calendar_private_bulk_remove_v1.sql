-- Private native Calendar rows only. One statement fails as a unit on stale or inaccessible rows.
create function public.calendar_bulk_remove_v1(items jsonb)
returns integer language plpgsql security invoker set search_path = '' as $body$
declare
  who uuid := auth.uid();
  stamp timestamptz := clock_timestamp();
  operation uuid := gen_random_uuid();
  changed integer;
begin
  if who is null then raise exception 'Please sign in' using errcode='42501'; end if;
  if jsonb_typeof(items) is distinct from 'array' then raise exception 'Invalid selection'; end if;
  if jsonb_array_length(items) not between 1 and 1000 then raise exception 'Choose 1 to 1000 items'; end if;
  with requested as (
    select * from jsonb_to_recordset(items) as i(id uuid, updated_at timestamptz)
  ), locked as (
    select c.id from public.calendar_items c join requested r on c.id=r.id
    where c.creator_id=who and c.deleted_at is null and c.visibility='private'
      and (c.owner_id is null or c.owner_id=who) and c.organization_id is null
      and c.calendar_id is null and c.updated_at=r.updated_at
    order by c.id for update of c
  ), removed as (
    update public.calendar_items c set deleted_at=stamp
    from locked l where c.id=l.id and c.deleted_at is null and c.creator_id=who
    returning c.id
  )
  insert into public.calendar_audit(actor_id,action,object_type,object_id,"before","after",created_at)
  select who,'soft_delete','calendar_item',id,
         jsonb_build_object('deleted_at',null::text),
         jsonb_build_object('deleted_at',stamp,'batch_id',operation,'reason','calendar_bulk_remove'),stamp
  from removed;
  get diagnostics changed=row_count;
  if changed<>jsonb_array_length(items) then
    raise exception 'Selection changed. Refresh the calendar and review again.' using errcode='P0001';
  end if;
  return changed;
end;
$body$;
revoke all on function public.calendar_bulk_remove_v1(jsonb) from public, anon;
grant execute on function public.calendar_bulk_remove_v1(jsonb) to authenticated;
