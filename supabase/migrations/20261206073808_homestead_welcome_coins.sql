create table public.homestead_welcome_coins (
  player_id uuid primary key references public.profiles(id) on delete cascade
);
alter table public.homestead_welcome_coins enable row level security;
revoke all on public.homestead_welcome_coins from public, anon, authenticated;

create function homestead_internal.claim_welcome_coins()
returns integer language plpgsql security definer set search_path = '' as $$
declare player uuid := auth.uid();
declare balance integer;
begin
  if player is null or not exists (select 1 from public.homestead_plots where user_id = player) then return null; end if;
  select coins into balance from public.profiles where id = player and deleted_at is null for update;
  if not found or coalesce(balance,0)::bigint + 10 > 2147483647 then return null; end if;
  insert into public.homestead_welcome_coins values (player) on conflict do nothing;
  if not found then return 0; end if;
  update public.profiles set coins = coalesce(coins,0) + 10 where id = player;
  insert into public.coin_transactions(user_id,amount,source,description)
    values (player,10,'homestead_welcome','菜鸟家园 · 开局金币');
  return 10;
end;
$$;
revoke all on function homestead_internal.claim_welcome_coins() from public;
grant execute on function homestead_internal.claim_welcome_coins() to authenticated;
create function public.claim_homestead_welcome_coins()
returns integer language sql security invoker set search_path = '' as $$
  select homestead_internal.claim_welcome_coins();
$$;
revoke all on function public.claim_homestead_welcome_coins() from public, anon;
grant execute on function public.claim_homestead_welcome_coins() to authenticated;
