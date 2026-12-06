alter table public.homestead_mission_rewards
  drop constraint homestead_mission_rewards_claimed_check,
  add constraint homestead_mission_rewards_claimed_check check (claimed between 0 and 16);

create or replace function homestead_internal.claim_mission_reward(mission integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  player uuid := auth.uid();
  paid integer;
  balance integer;
  reward integer;
begin
  if player is null or mission is null or mission < 1 or mission > 16 then return null; end if;
  if not exists (select 1 from public.homestead_plots where user_id = player) then return null; end if;
  select coins into balance from public.profiles where id = player and deleted_at is null for update;
  if not found then return null; end if;
  select claimed into paid from public.homestead_mission_rewards where player_id = player;
  paid := coalesce(paid,0);
  if mission <= paid then return jsonb_build_object('claimed',paid,'coins',0); end if;
  if mission <> paid + 1 then return jsonb_build_object('claimed',paid,'coins',0); end if;
  reward := (array[1,1,1,2,2,3,4,3,4,5,5,6,8,9,11,14])[mission];
  if coalesce(balance,0)::bigint + reward > 2147483647 then return null; end if;
  update public.profiles set coins = coalesce(coins,0) + reward where id = player;
  insert into public.homestead_mission_rewards(player_id,claimed) values (player,mission)
    on conflict (player_id) do update set claimed = excluded.claimed;
  insert into public.coin_transactions(user_id,amount,source,description)
    values (player,reward,'homestead_mission','菜鸟家园 · 任务奖励');
  return jsonb_build_object('claimed',mission,'coins',reward);
end;
$$;
