-- 免费不限次数的我的星球抽奖：金币75%（5/10/15各25%），消耗道具25%。
-- 道具奖仅从当前启用、可消耗且价格大于0的商品中抽；权重=1/售价，越贵越稀有。
-- 所有奖品在服务端一次性决定并发放，供转盘/盲盒只展示结果。
create or replace function public.checkin_lottery()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  p_key text;
  p_name text;
  p_price int;
  p_amount int := 0;
  p_balance int;
  p_icon text;
  p_item jsonb := null;
begin
  if uid is null then raise exception 'not_logged_in'; end if;
  -- 锁定用户档案，序列化金币和物品更新。
  perform 1 from public.profiles where id = uid for update;
  if not found then raise exception 'no_profile'; end if;

  -- 每抽必得金币：5/10/15各等概率；另独立进行一次25%道具加抽。
  p_amount := case floor(random() * 3)::int when 0 then 5 when 1 then 10 else 15 end;

  if random() < 0.25 then
    -- 可消耗商品依照 1/price 加权抽取；造型/装饰不在筛选范围。
    select s.key, s.name, s.price
      into p_key, p_name, p_price
      from public.shop_items s
     where s.is_active = true
       and s.consumable = true
       and s.price > 0
       and left(s.key, 2) <> '__'
     order by -ln(greatest(random(), 0.000000000001)) / (1.0 / s.price)
     limit 1;

    if p_key is not null then
      insert into public.user_items(user_id, item_key, qty)
      values (uid, p_key, 1)
      on conflict (user_id, item_key)
      do update set qty = public.user_items.qty + 1;
      insert into public.coin_transactions(user_id, amount, source, description)
      values (uid, 0, 'checkin_lottery_item', '免费抽奖额外获得 ' || p_name || ' ×1');
      select case s.key
        when 'jetpack' then '🎒' when 'copter' then '🚁' when 'balloon' then '🎈'
        when 'spring' then '👟' when 'skate' then '🛹' when 'grow' then '🍄'
        when 'shrink' then '🧪' when 'snowball' then '❄️' when 'firework' then '🎆'
        when 'bubble' then '🫧' else '🎁' end
        into p_icon from public.shop_items s where s.key = p_key;
      p_item := jsonb_build_object('type','item','key',p_key,'name',p_name,'icon',p_icon,'qty',1,'price',p_price);
    end if;
  end if;

  update public.profiles set coins = coalesce(coins, 0) + p_amount
   where id = uid returning coins into p_balance;
  insert into public.coin_transactions(user_id, amount, source, description)
  values (uid, p_amount, 'checkin_lottery', '免费无限抽奖金币奖励');

  return jsonb_build_object(
    'award', jsonb_build_object('type', 'coins', 'amount', p_amount, 'icon', '🪙'),
    'bonus_item', p_item,
    'coins', p_balance
  );
end;
$$;

revoke all on function public.checkin_lottery() from public, anon;
grant execute on function public.checkin_lottery() to authenticated;
