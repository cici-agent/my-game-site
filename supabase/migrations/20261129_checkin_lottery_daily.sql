-- 每日签到限一次；签到结果包含金币、25%独立消耗品加抽，前端随机演示转盘或盲盒。
create or replace function public.daily_checkin()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  p record;
  today_date date;
  last_date date;
  new_streak int;
  fixed_coins int;
  lottery_coins int;
  total_reward int;
  new_balance int;
  item_key text;
  item_name text;
  item_price int;
  item_icon text;
  bonus_item jsonb := null;
begin
  if uid is null then raise exception 'not_logged_in'; end if;
  select * into p from public.profiles where id = uid for update;
  if not found then raise exception 'no_profile'; end if;
  today_date := (now() at time zone 'Asia/Shanghai')::date;
  last_date := p.last_checkin_date;
  if last_date = today_date then raise exception 'already_checked_in'; end if;
  if last_date = today_date - 1 then new_streak := coalesce(p.checkin_streak,0) + 1;
  else new_streak := 1; end if;
  if new_streak = 1 then fixed_coins := 10;
  elsif new_streak = 2 then fixed_coins := 15;
  elsif new_streak = 3 then fixed_coins := 20;
  elsif new_streak = 4 then fixed_coins := 22;
  elsif new_streak = 5 then fixed_coins := 25;
  else fixed_coins := least(50,25 + (new_streak - 5)); end if;
  lottery_coins := case floor(random() * 3)::int when 0 then 5 when 1 then 10 else 15 end;
  if random() < 0.25 then
    select s.key,s.name,s.price into item_key,item_name,item_price
    from public.shop_items s where s.is_active and s.consumable and s.price > 0 and left(s.key,2) <> '__'
    order by -ln(greatest(random(),0.000000000001)) / (1.0 / s.price) limit 1;
    if item_key is not null then
      insert into public.user_items(user_id,item_key,qty) values(uid,item_key,1)
      on conflict(user_id,item_key) do update set qty = public.user_items.qty + 1;
      item_icon := case item_key when 'jetpack' then '🎒' when 'copter' then '🚁'
        when 'balloon' then '🎈' when 'spring' then '👟' when 'skate' then '🛹'
        when 'grow' then '🍄' when 'shrink' then '🧪' when 'snowball' then '❄️'
        when 'firework' then '🎆' when 'bubble' then '🫧' else '🎁' end;
      bonus_item := jsonb_build_object('type','item','key',item_key,'name',item_name,'icon',item_icon,'qty',1,'price',item_price);
    end if;
  end if;
  total_reward := fixed_coins + lottery_coins;
  update public.profiles set coins = coalesce(coins,0) + total_reward,
    last_checkin_date = today_date, checkin_streak = new_streak where id = uid returning coins into new_balance;
  insert into public.coin_transactions(user_id,amount,source,description)
  values(uid,fixed_coins,'checkin','每日签到奖励（连续'||new_streak||'天）');
  insert into public.coin_transactions(user_id,amount,source,description)
  values(uid,lottery_coins,'checkin_lottery','签到抽奖金币奖励');
  if bonus_item is not null then
    insert into public.coin_transactions(user_id,amount,source,description)
    values(uid,0,'checkin_lottery_item','签到额外获得 '||item_name||' ×1');
  end if;
  return jsonb_build_object('streak',new_streak,'fixed_coins',fixed_coins,
    'lottery_coins',lottery_coins,'total',total_reward,'bonus_item',bonus_item,
    'method',case when random() < 0.5 then 'wheel' else 'boxes' end,'coins',new_balance);
end;
$$;
revoke all on function public.daily_checkin() from public, anon;
grant execute on function public.daily_checkin() to authenticated;
-- 仅重置今天签到标记，不撤回已发放奖励。
update public.profiles set last_checkin_date = case when checkin_streak > 1 then last_checkin_date - 1 else null end
where last_checkin_date = (now() at time zone 'Asia/Shanghai')::date;