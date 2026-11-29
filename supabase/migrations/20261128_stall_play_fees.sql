-- 摆摊扣币与成绩奖励安全修复：转盘“再玩一次”需支付3金币。
create or replace function public.stall_claim(p_play uuid, p_score int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); pl stall_plays; s int; v_prize int := 0; left_coins int; again uuid; again_cost int;
begin
  if uid is null then raise exception 'not_logged_in'; end if;
  select * into pl from stall_plays where id = p_play and user_id = uid for update;
  if not found then raise exception 'no_play'; end if;
  if pl.claimed_at is not null then raise exception 'already_claimed'; end if;
  if pl.created_at < now() - interval '10 minutes' then raise exception 'too_late'; end if;
  -- 每扎破一个 / 每得一分都能赚金币；越难的项目一分值得越多
  if pl.game = 'balloon' then
    s := least(greatest(p_score, 0), 10);  v_prize := s;                -- 射气球：扎破一个 1 金币（最多 10）
  elsif pl.game = 'duck' then
    s := least(greatest(p_score, 0), 30);  v_prize := (s + 1) / 3;      -- 捞小鸭：每 3 分 1 金币（最多 10）
  elsif pl.game = 'mole' then
    s := least(greatest(p_score, 0), 45);  v_prize := s / 2;            -- 打地鼠：打中 2 只 1 金币
  elsif pl.game = 'ring' then
    s := least(greatest(p_score, 0), 15);  v_prize := s;                -- 套圈：1 分 1 金币（最多 15）
  elsif pl.game = 'pot' then
    s := least(greatest(p_score, 0), 15);  v_prize := s * 2;            -- 投壶最难：1 分 2 金币（最多 30）
  else                                                                  -- 转盘：格子是开局时服务器定的
    s := pl.wheel;
    v_prize := (array[1, 2, 0, 4, 3, 10, 0, 2])[pl.wheel + 1];
  end if;
  update stall_plays set score = s, prize = v_prize, claimed_at = now() where id = p_play;
  update profiles set coins = coalesce(coins, 0) + v_prize where id = uid returning coins into left_coins;
  -- 转盘“再玩一次”仍按幸运转盘单局价格扣费（与 stall_play 的价格保持一致）。
  if pl.game = 'wheel' and pl.wheel = 2 then
    select price into again_cost from shop_items where key = '__stall_wheel';
    again_cost := coalesce(again_cost, 3);
    update profiles set coins = coins - again_cost where id = uid and coalesce(coins, 0) >= again_cost returning coins into left_coins;
    if not found then
      return jsonb_build_object('prize', v_prize, 'coins', left_coins, 'score', s, 'again', null, 'msg', '金币不足，无法再玩一次');
    end if;
    insert into stall_plays (user_id, game, wheel) values (uid, 'wheel', floor(random() * 8)::int) returning id into again;
    return jsonb_build_object('prize', v_prize, 'coins', left_coins, 'score', s, 'again', again, 'wheel', (select wheel from stall_plays where id = again), 'cost', again_cost);
  end if;
  return jsonb_build_object('prize', v_prize, 'coins', left_coins, 'score', s);
end $$;

