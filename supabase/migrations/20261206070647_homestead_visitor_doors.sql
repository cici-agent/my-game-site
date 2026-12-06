create table public.homestead_visitor_doors (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null
);
alter table public.homestead_visitor_doors enable row level security;
revoke all on public.homestead_visitor_doors from public, anon, authenticated;
grant select on public.homestead_visitor_doors to authenticated;
create policy visitor_doors_read on public.homestead_visitor_doors for select to authenticated using (true);

create function homestead_internal.open_unlocked_door(door_owner uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare door jsonb;
declare revision bigint;
begin
  if auth.uid() is null or auth.uid() = door_owner then return null; end if;
  select garden->'house' into door
    from public.homestead_state where user_id = door_owner for update;
  if door is null then return null; end if;
  if door->'locked' is distinct from 'false'::jsonb then return door; end if;
  if jsonb_typeof(door->'at') is distinct from 'number' then return null; end if;
  revision := (door->>'at')::bigint;
  if door->'open' is distinct from 'true'::jsonb then
    insert into public.homestead_visitor_doors (owner_id, revision) values (door_owner, revision)
    on conflict (owner_id) do update set revision = excluded.revision;
  end if;
  return jsonb_set(door, '{open}', 'true'::jsonb);
end;
$$;
revoke all on function homestead_internal.open_unlocked_door(uuid) from public;
grant execute on function homestead_internal.open_unlocked_door(uuid) to authenticated;
create function public.open_homestead_visitor_door(door_owner uuid)
returns jsonb language sql security invoker set search_path = '' as $$
  select homestead_internal.open_unlocked_door(door_owner);
$$;
revoke all on function public.open_homestead_visitor_door(uuid) from public, anon;
grant execute on function public.open_homestead_visitor_door(uuid) to authenticated;
