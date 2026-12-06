create table public.homestead_mission_rewards (
  player_id uuid primary key references public.profiles(id) on delete cascade,
  claimed integer not null check (claimed between 0 and 7)
);
alter table public.homestead_mission_rewards enable row level security;
revoke all on public.homestead_mission_rewards from public, anon, authenticated;
grant select on public.homestead_mission_rewards to authenticated;
create policy homestead_missions_read_own on public.homestead_mission_rewards for select to authenticated
  using (player_id = (select auth.uid()));

create function homestead_internal.claim_mission_reward(mission integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  player uuid := auth.uid();
  paid integer;
  balance integer;
  reward integer;
begin
  if player is null or mission is null or mission < 1 or mission > 7 then return null; end if;
  if not exists (select 1 from public.homestead_plots where user_id = player) then return null; end if;
  select coins into balance from public.profiles where id = player and deleted_at is null for update;
  if not found then return null; end if;
  select claimed into paid from public.homestead_mission_rewards where player_id = player;
  paid := coalesce(paid,0);
  if mission <= paid then return jsonb_build_object('claimed',paid,'coins',0); end if;
  if mission <> paid + 1 then return jsonb_build_object('claimed',paid,'coins',0); end if;
  reward := (array[1,1,1,2,2,3,4])[mission];
  if coalesce(balance,0)::bigint + reward > 2147483647 then return null; end if;
  update public.profiles set coins = coalesce(coins,0) + reward where id = player;
  insert into public.homestead_mission_rewards(player_id,claimed) values (player,mission)
    on conflict (player_id) do update set claimed = excluded.claimed;
  insert into public.coin_transactions(user_id,amount,source,description)
    values (player,reward,'homestead_mission','菜鸟家园 · 任务奖励');
  return jsonb_build_object('claimed',mission,'coins',reward);
end;
$$;
revoke all on function homestead_internal.claim_mission_reward(integer) from public;
grant execute on function homestead_internal.claim_mission_reward(integer) to authenticated;
create function public.claim_homestead_mission_reward(mission integer)
returns jsonb language sql security invoker set search_path = '' as $$
  select homestead_internal.claim_mission_reward(mission);
$$;
revoke all on function public.claim_homestead_mission_reward(integer) from public, anon;
grant execute on function public.claim_homestead_mission_reward(integer) to authenticated;
