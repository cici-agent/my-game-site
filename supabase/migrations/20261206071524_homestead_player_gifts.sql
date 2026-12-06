create table public.homestead_player_gifts (
  id uuid primary key,
  sender uuid not null references public.profiles(id) on delete cascade,
  recipient uuid not null references public.profiles(id) on delete cascade,
  sender_name text not null,
  item text,
  amount integer not null check (amount > 0),
  details jsonb,
  device uuid,
  received boolean not null default false,
  created_at timestamptz not null default now(),
  check (sender <> recipient)
);
alter table public.homestead_player_gifts enable row level security;
revoke all on public.homestead_player_gifts from public, anon, authenticated;
grant select on public.homestead_player_gifts to authenticated;
create policy homestead_gift_recipient_read on public.homestead_player_gifts for select to authenticated
  using (recipient = (select auth.uid()));
create index homestead_gifts_inbox_idx on public.homestead_player_gifts(recipient, created_at) where not received;
create index homestead_gifts_sender_idx on public.homestead_player_gifts(sender);
create index homestead_gifts_recipient_idx on public.homestead_player_gifts(recipient);

create function homestead_internal.send_player_gift(gift_id uuid, target uuid, gift_item text, gift_amount integer, gift_details jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  recipient_coins integer;
  actor_coins integer;
  actor_name text;
  existing public.homestead_player_gifts%rowtype;
begin
  if actor is null or target is null or target = actor or gift_id is null or gift_amount is null or gift_amount < 1
     or (gift_item is not null and (gift_amount > 350 or gift_item !~ '^[a-z][a-z0-9_]{0,63}$'))
     or (gift_details is not null and (gift_item is distinct from 'cagebird' or jsonb_typeof(gift_details) <> 'array'
         or octet_length(gift_details::text) > 22000)) then return 'invalid'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(gift_id::text, 0));
  select * into existing from public.homestead_player_gifts where id = gift_id;
  if found then
    if existing.sender = actor and existing.recipient = target and existing.amount = gift_amount
       and existing.item is not distinct from gift_item and existing.details is not distinct from gift_details then return 'sent'; end if;
    return 'invalid';
  end if;
  if gift_item is null then
    perform id from public.profiles where id in (actor,target) order by id for update;
  end if;
  select coins,username into actor_coins,actor_name from public.profiles where id = actor and deleted_at is null;
  if not found then return 'invalid'; end if;
  select coins into recipient_coins from public.profiles where id = target and deleted_at is null;
  if not found then return 'unavailable'; end if;
  if gift_item is null then
    if coalesce(actor_coins,0) < gift_amount then return 'insufficient'; end if;
    if coalesce(recipient_coins,0)::bigint + gift_amount > 2147483647 then return 'unavailable'; end if;
    update public.profiles set coins = coalesce(coins,0) + case when id = actor then -gift_amount else gift_amount end
      where id in (actor,target);
    insert into public.coin_transactions(user_id,amount,source,description) values
      (actor,-gift_amount,'homestead_gift','菜鸟家园 · 赠送玩家金币'),
      (target,gift_amount,'homestead_gift','菜鸟家园 · 收到玩家金币');
  end if;
  insert into public.homestead_player_gifts(id,sender,recipient,sender_name,item,amount,details)
    values (gift_id,actor,target,actor_name,gift_item,gift_amount,gift_details);
  return 'sent';
end;
$$;

create function homestead_internal.receive_player_gift(gift_id uuid, receiving_device uuid, finish boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or gift_id is null or receiving_device is null then return false; end if;
  if finish then
    update public.homestead_player_gifts set received = true
      where id = gift_id and recipient = auth.uid() and (item is null or device = receiving_device);
  else
    update public.homestead_player_gifts set device = receiving_device
      where id = gift_id and recipient = auth.uid() and not received and (device is null or device = receiving_device);
  end if;
  return found;
end;
$$;

revoke all on function homestead_internal.send_player_gift(uuid,uuid,text,integer,jsonb) from public;
revoke all on function homestead_internal.receive_player_gift(uuid,uuid,boolean) from public;
grant execute on function homestead_internal.send_player_gift(uuid,uuid,text,integer,jsonb) to authenticated;
grant execute on function homestead_internal.receive_player_gift(uuid,uuid,boolean) to authenticated;

create function public.send_homestead_player_gift(gift_id uuid, target uuid, gift_item text, gift_amount integer, gift_details jsonb)
returns text language sql security invoker set search_path = '' as $$
  select homestead_internal.send_player_gift(gift_id,target,gift_item,gift_amount,gift_details);
$$;
create function public.receive_homestead_player_gift(gift_id uuid, receiving_device uuid, finish boolean)
returns boolean language sql security invoker set search_path = '' as $$
  select homestead_internal.receive_player_gift(gift_id,receiving_device,finish);
$$;
revoke all on function public.send_homestead_player_gift(uuid,uuid,text,integer,jsonb) from public, anon;
revoke all on function public.receive_homestead_player_gift(uuid,uuid,boolean) from public, anon;
grant execute on function public.send_homestead_player_gift(uuid,uuid,text,integer,jsonb) to authenticated;
grant execute on function public.receive_homestead_player_gift(uuid,uuid,boolean) to authenticated;
