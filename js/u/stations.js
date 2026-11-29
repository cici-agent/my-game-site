// ===== 各星球降落后的"广场"内容 =====
import { catName, CAT_ICON, COIN_EXTRAS, loadMyHome, loadDrafts } from './data.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// 数据库里有些链接写死了 https://cici2.fun，统一转成站内相对路径（预览环境也能用）
export const localUrl = u => String(u || '').replace(/^https?:\/\/(www\.)?cici2\.fun/, '');
const COVER_BG = ['linear-gradient(135deg,#ff6b35,#ffd166)', 'linear-gradient(135deg,#4a90e2,#4ecdc4)', 'linear-gradient(135deg,#a855f7,#ff6b9d)',
  'linear-gradient(135deg,#52c41a,#4ecdc4)', 'linear-gradient(135deg,#ffd166,#ff6b35)', 'linear-gradient(135deg,#ff6b9d,#a855f7)'];

function cover(g, i, icon) {
  const src = localUrl(g.cover_url);
  const img = src && !/\.html?$/i.test(src) ? `<img src="${esc(src)}" alt="" loading="lazy" onerror="this.remove()">` : '';
  return `<div class="card-cover" style="background:${COVER_BG[i % COVER_BG.length]}">${icon}${img}</div>`;
}
function gameCard(g, i, href, extraMeta = '') {
  const cat = catName(g.category);
  return `<a class="game-card" style="animation-delay:${Math.min(i, 12) * .04}s" href="${esc(href)}">
    ${cover(g, i, CAT_ICON[cat] || '🎮')}
    <div class="card-info"><h3>${esc(g.title)}</h3><div class="card-meta"><span>${esc(cat)}</span>
    ${g.author ? `<span class="author">👤 ${esc(g.author)}</span>` : ''}${extraMeta || `<span class="rating">⭐ ${Number(g.rating || 0)}</span>`}</div></div></a>`;
}
const empty = t => `<div class="empty">${t}</div>`;

// ---------- 🎮 游戏星球 ----------
function renderGames(el, { games }) {
  const list = games.filter(g => g.planetKind === 'games');
  const cats = [...new Set(list.map(g => catName(g.category)))];
  const tabs = [['all', '🎯 全部'], ['new', '✨ 新游戏'], ['hot', '🔥 热门'], ...cats.map(c => [c, (CAT_ICON[c] || '🎮') + ' ' + c])];
  el.innerHTML = `<div class="st-tabs">${tabs.map(([k, t], i) => `<button data-k="${esc(k)}" class="${i ? '' : 'on'}">${esc(t)}</button>`).join('')}</div>
    <div class="games-grid" id="gGrid"></div>`;
  const grid = el.querySelector('#gGrid');
  const show = k => {
    let arr = list;
    if (k === 'new') arr = [...list].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).slice(0, 12);
    else if (k === 'hot') arr = [...list].sort((a, b) => (b.play_count || 0) - (a.play_count || 0)).slice(0, 12);
    else if (k !== 'all') arr = list.filter(g => catName(g.category) === k);
    grid.innerHTML = arr.length ? arr.map((g, i) => gameCard(g, i, `game.html?id=${encodeURIComponent(g.id)}&from=games`)).join('')
      : empty('🐣 这里还没有游戏，去创作星球做一个吧！');
  };
  el.querySelectorAll('.st-tabs button').forEach(b => b.onclick = () => {
    el.querySelectorAll('.st-tabs button').forEach(x => x.classList.toggle('on', x === b)); show(b.dataset.k);
  });
  show('all');
  return list.length + ' 个游戏';
}

// ---------- 🪙 金币星球：只有赚金币的挑战，免费玩 ----------
function renderCoins(el, { games, me }) {
  const db = games.filter(g => g.planetKind === 'coins');
  const have = new Set(db.map(g => localUrl(g.file_url)));
  const extras = COIN_EXTRAS.filter(x => !have.has(x.file_url));
  const icons = { '打字挑战赛': '⌨️', '打字排名赛': '🏆' };
  const cards = [
    ...db.map((g, i) => gameCard({ ...g, author: '' }, i, localUrl(g.file_url) + '?from=coins', '<span class="free">免费 · 赚金币</span>').replace(/(card-cover"[^>]*>)[^<]*/, `$1${icons[g.title] || '🪙'}`)),
    ...extras.map((x, i) => `<a class="game-card" style="animation-delay:${(db.length + i) * .04}s" href="${x.file_url}?from=coins">
        <div class="card-cover" style="background:${COVER_BG[(db.length + i) % COVER_BG.length]}">${x.icon}</div>
        <div class="card-info"><h3>${esc(x.title)}</h3><div class="card-meta"><span>${esc(x.sub)}</span><span class="free">免费 · 赚金币</span></div></div></a>`),
  ];
  el.innerHTML = `<div class="coin-rule"><div class="big">🪙</div><div><b>玩游戏要花金币，在这里闯关赚金币！</b>
      <div>这里的挑战都是免费玩的，答得越好，赚得越多。</div></div>
      <div class="mine">我的金币<b>${me ? (me.profile.coins || 0) : '--'}</b></div></div>
    <div class="games-grid">${cards.join('') || empty('挑战还在准备中…')}</div>`;
  return cards.length + ' 个挑战';
}

// ---------- 🎨 创作星球 ----------
async function renderCreate(el, { me }) {
  el.innerHTML = `<div class="create-row">
      <a class="big-card" href="editor.html?from=create" style="--g:linear-gradient(135deg,#8b6bff,#ff6b9d)">
        <div class="ic">🪄</div><div><h3>AI 游戏工坊</h3><p>说出你的点子，AI 几秒钟帮你做出一个游戏</p></div><span class="go">开始创作</span></a>
      <a class="big-card" href="upload.html?from=create" style="--g:linear-gradient(135deg,#1e88e5,#42a5f5)">
        <div class="ic">📤</div><div><h3>上传游戏</h3><p>已经做好的游戏文件，直接上传发布</p></div><span class="go">去上传</span></a>
    </div>
    <h4 class="st-h">📝 我的草稿</h4><div class="draft-list" id="drafts"><div class="empty">加载中…</div></div>
    <p class="st-note">发布后的游戏要等管理员审核，通过后会出现在游戏星球。</p>`;
  if (!me) return '';
  const drafts = await loadDrafts(me.user.id);
  el.querySelector('#drafts').innerHTML = drafts.length
    ? drafts.map(d => `<a class="draft" href="editor.html?game_id=${encodeURIComponent(d.id)}&from=create">📝 <b>${esc(d.title || '未命名游戏')}</b>
        <span>${new Date(d.created_at).toLocaleDateString('zh-CN')}</span><span class="go">继续做</span></a>`).join('')
    : empty('还没有草稿，点上面的"AI 游戏工坊"开始做第一个游戏吧！');
  return '';
}

// ---------- 🏠 我的星球 ----------
const STATUS = { online: ['已上线', 'ok'], pending: ['审核中', 'wait'], draft: ['草稿', 'draft'], offline: ['已下线', 'off'] };
const AVATARS = Array.from({ length: 12 }, (_, i) => `assets/avatars/avatar_${String(i + 1).padStart(2, '0')}.png`);

async function renderHome(el, ctx) {
  const { me } = ctx;
  if (!me) { el.innerHTML = empty('请先登录'); return ''; }
  const p = me.profile, isAdmin = p.role === 'admin';
  el.innerHTML = `<div class="home-card">
      <img class="av" id="hAv" src="${esc(p.avatar_url || AVATARS[0])}" alt="">
      <div class="who"><h3>${esc(p.username)}</h3><div class="coins">🪙 <b>${p.coins || 0}</b> 金币</div></div>
      <div class="acts">
        <button id="hAvBtn">🎨 换头像</button>
        ${isAdmin ? '<a href="admin.html?from=home">⚙️ 管理后台</a>' : ''}
        <button id="hOut" class="out">🚪 退出登录</button>
      </div></div>
    <section id="dailyCheckinCard" style="margin:16px 0;padding:18px;border:2px solid #ffd43b;border-radius:18px;background:linear-gradient(135deg,#fff8e1,#fff3cd);text-align:center">
      <h3 style="margin:0 0 6px;color:#8a4b08">📅 每日签到</h3>
      <p id="dailyCheckinStatus" style="margin:0 0 12px;color:#6b5b46">连续签到领金币！</p>
      <button id="dailyCheckinBtn" type="button" style="border:0;border-radius:999px;background:linear-gradient(135deg,#ff922b,#f08c00);color:#fff;font:800 16px inherit;font-family:inherit;padding:11px 28px;cursor:pointer;box-shadow:0 4px 12px #e6770033">🎁 每日签到</button>
      <div id="dailyCheckinResult" role="status" style="margin-top:10px;font-weight:800;color:#8a4b08"></div>
    </section>
    <section id="lotteryCard" style="margin:16px 0;padding:18px;border:2px solid #9775fa;border-radius:18px;background:linear-gradient(135deg,#f3f0ff,#e5dbff);text-align:center">
      <h3 style="margin:0 0 6px;color:#5f3dc4">🎡 幸运抽奖屋</h3>
      <p style="margin:0 0 12px;color:#5f5480">免费不限次数！每次都有金币，四次里大约一次额外得到消耗道具</p>
      <div id="lotteryStage" style="min-height:170px;display:flex;align-items:center;justify-content:center;position:relative;overflow:hidden"></div>
      <div id="lotteryStatus" role="status" style="margin:10px 0;font-weight:900;color:#5f3dc4;min-height:24px">选择一种玩法开始吧！</div>
      <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">
        <button id="lotterySpin" type="button" style="border:0;border-radius:999px;background:#7950f2;color:#fff;font:800 14px inherit;font-family:inherit;padding:10px 18px;cursor:pointer">🎡 转盘（点停）</button>
        <button id="lotteryBoxes" type="button" style="border:0;border-radius:999px;background:#15aabf;color:#fff;font:800 14px inherit;font-family:inherit;padding:10px 18px;cursor:pointer">🎁 盲盒（选一个）</button>
      </div>
    </section>
    <div class="av-pick" id="avPick">${AVATARS.map(a => `<img src="${a}" data-a="${a}" class="${a === p.avatar_url ? 'on' : ''}" alt="">`).join('')}</div>
    <div class="st-tabs"><button data-k="tx" class="on">🪙 金币明细</button><button data-k="mine">🎯 我发布的游戏</button><button data-k="played">🕹️ 我玩过的游戏</button></div>
    <div id="hBody"><div class="empty">加载中…</div></div>`;
  el.querySelector('#hOut').onclick = async () => { await signOut(); ctx.onLogout && ctx.onLogout(); };
  const checkinBtn = el.querySelector('#dailyCheckinBtn');
  const checkinStatus = el.querySelector('#dailyCheckinStatus');
  const checkinResult = el.querySelector('#dailyCheckinResult');
  const todayInBeijing = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  if (p.last_checkin_date && String(p.last_checkin_date).slice(0, 10) === todayInBeijing()) {
    checkinBtn.disabled = true; checkinBtn.textContent = '✅ 今天已签到'; checkinBtn.style.background = '#868e96';
    checkinStatus.textContent = `已连续签到 ${p.checkin_streak || 1} 天，明天再来哦！`;
  }
  checkinBtn.onclick = async () => {
    if (checkinBtn.disabled) return;
    checkinBtn.disabled = true; checkinBtn.textContent = '⏳ 正在签到…';
    try {
      const { data: reward, error } = await getSupabase().rpc('daily_checkin');
      if (error) {
        if (/already_checked_in/.test(error.message || '')) { checkinBtn.textContent='✅ 今天已签到'; checkinBtn.style.background='#868e96'; checkinStatus.textContent='今天已经签到过啦，明天再来！'; return; }
        throw error;
      }
      if (!reward) throw new Error('没有收到签到结果');
      p.coins = reward.coins; const balance=el.querySelector('.who .coins b'); if(balance) balance.textContent=reward.coins;
      checkinBtn.textContent='✅ 今天已签到'; checkinBtn.style.background='#868e96';
      checkinStatus.textContent=`已连续签到 ${reward.streak} 天，明天继续保持！`;
      checkinResult.textContent=`固定签到 +${reward.fixed_coins} 金币 🎉`;
    } catch(err) { console.error('daily check-in failed',err); checkinResult.textContent='签到暂时没成功，请稍后再试。'; checkinBtn.disabled=false; checkinBtn.textContent='🎁 每日签到'; }
  };

  // 服务端每次抽奖先决定并发放真实奖励，前端只负责揭晓动画。
  const stage=el.querySelector('#lotteryStage'), lotteryStatus=el.querySelector('#lotteryStatus');
  const spinBtn=el.querySelector('#lotterySpin'), boxesBtn=el.querySelector('#lotteryBoxes');
  const lockLottery=v=>{spinBtn.disabled=v;boxesBtn.disabled=v;spinBtn.style.opacity=boxesBtn.style.opacity=v?'.55':'1';};
  const renderWheel=()=>{stage.innerHTML='<div id="wheelArrow" style="position:absolute;top:0;z-index:3;font-size:28px;color:#e03131;text-shadow:0 1px white">▼</div><div id="wheelDisc" style="position:relative;width:176px;height:176px;border-radius:50%;border:6px solid #fff;background:conic-gradient(#ffd43b 0 120deg,#74c0fc 120deg 240deg,#ff8787 240deg 360deg);box-shadow:0 4px 16px #0003;transition:transform 3.4s cubic-bezier(.08,.7,.12,1)"><span style="position:absolute;top:18%;left:50%;transform:translateX(-50%);font-size:14px;font-weight:900;color:#503500">🪙5</span><span style="position:absolute;bottom:24%;right:13%;font-size:14px;font-weight:900;color:#163a60">🪙10</span><span style="position:absolute;bottom:24%;left:13%;font-size:14px;font-weight:900;color:#651b1b">🪙15</span><div style="position:absolute;left:50%;top:50%;width:20px;height:20px;background:white;border-radius:50%;transform:translate(-50%,-50%);box-shadow:0 1px 4px #555"></div></div>';};
  const renderBoxes=()=>{stage.innerHTML='<div style="display:flex;gap:10px">'+['🎁','🎁','🎁'].map((icon,i)=>`<button data-box="${i}" style="font-size:44px;width:76px;height:82px;border:2px solid #b197fc;border-radius:16px;background:#fff;cursor:pointer;transition:transform .2s">${icon}</button>`).join('')+'</div>';};
  const rewardCall=async()=>{const {data,error}=await getSupabase().rpc('checkin_lottery');if(error)throw error;if(!data)throw new Error('没有收到抽奖结果');p.coins=data.coins;const bal=el.querySelector('.who .coins b');if(bal)bal.textContent=data.coins;return data;};
  const resultText=data=>{const a=data.award||{};let text=`抽到 ${a.amount} 金币`;if(data.bonus_item)text+=`，还额外获得 ${data.bonus_item.icon||'🎁'}${data.bonus_item.name} ×1`;return `🎉 ${text}！当前余额 ${data.coins} 金币。`;};
  const spinStart=()=>{
    renderWheel(); lotteryStatus.textContent='转盘顺时针转动中！想停时再点一次';
    spinBtn.textContent='🛑 点我停止'; spinBtn._spinning=true;
    spinBtn._angle=0; spinBtn._lastFrame=0; spinBtn._speed=720;
    const tick=now=>{
      if(!spinBtn._spinning)return;
      if(!spinBtn._lastFrame)spinBtn._lastFrame=now;
      const dt=Math.min((now-spinBtn._lastFrame)/1000,.05); spinBtn._lastFrame=now;
      spinBtn._angle+=spinBtn._speed*dt;
      const disc=stage.querySelector('#wheelDisc'); if(disc)disc.style.transform=`rotate(${spinBtn._angle}deg)`;
      spinBtn._raf=requestAnimationFrame(tick);
    };
    spinBtn._raf=requestAnimationFrame(tick);
  };
  spinBtn.onclick=async()=>{
    if(spinBtn.disabled)return;
    if(!spinBtn._spinning){spinStart();return;}
    // 用户点停后先等服务器抽出金币奖；等待期间转盘仍持续顺时针转动。
    spinBtn.disabled=true; lotteryStatus.textContent='收到！转盘还在转，马上慢慢停下来……'; let result;
    try{result=await rewardCall();}
    catch(err){console.error('lottery failed',err);spinBtn.disabled=false;lotteryStatus.textContent='抽奖暂时没成功，转盘继续转，再点一次试试。';return;}
    spinBtn._spinning=false; cancelAnimationFrame(spinBtn._raf);
    const disc=stage.querySelector('#wheelDisc'), a=result.award||{};
    const sector=({5:0,10:1,15:2}[a.amount]??0), segment=120, targetMod=((360-(sector*segment+segment/2))%360+360)%360;
    const startAngle=spinBtn._angle, duration=4200;
    // 三次缓出：从当前转速平滑减速到零，确保最后正对金币奖项中心。
    const minTravel=spinBtn._speed*duration/3000;
    let travel=(targetMod-(startAngle%360)+360)%360;
    while(travel<minTravel)travel+=360;
    const endAngle=startAngle+travel, started=performance.now();
    const easeTick=now=>{
      const t=Math.min((now-started)/duration,1), eased=1-Math.pow(1-t,3);
      spinBtn._angle=startAngle+travel*eased;
      if(disc)disc.style.transform=`rotate(${spinBtn._angle}deg)`;
      if(t<1)requestAnimationFrame(easeTick);
      else{
        spinBtn._angle=endAngle;
        const bonus=result.bonus_item?`，🎁额外获得${result.bonus_item.icon||'🎁'}${result.bonus_item.name} ×1`:'';
        lotteryStatus.textContent=`🎉 停在 ${a.amount} 金币${bonus}！当前余额 ${result.coins} 金币。`;
        spinBtn.disabled=false;spinBtn.textContent='🎡 转盘（点停）';
      }
    };
    lotteryStatus.textContent='转盘慢慢减速……'; requestAnimationFrame(easeTick);
  };
  boxesBtn.onclick=()=>{
    if(boxesBtn.disabled)return;renderBoxes();lotteryStatus.textContent='挑一个盒子，看看今天的惊喜！';
    stage.querySelectorAll('[data-box]').forEach(box=>box.onclick=async()=>{
      lockLottery(true);stage.querySelectorAll('[data-box]').forEach(b=>b.disabled=true);box.textContent='✨';box.style.transform='scale(1.15)';lotteryStatus.textContent='盒子正在打开……';let result;
      try{result=await rewardCall();}catch(err){console.error('box lottery failed',err);lotteryStatus.textContent='开盒失败，请稍后再试。';lockLottery(false);return;}
      setTimeout(()=>{box.textContent=result.bonus_item?.icon||'🪙';box.style.background='#fff3bf';lotteryStatus.textContent=resultText(result);lockLottery(false);},650);
    });
  };

  el.querySelector('#hAvBtn').onclick = () => el.querySelector('#avPick').classList.toggle('show');
  el.querySelectorAll('#avPick img').forEach(img => img.onclick = async () => {
    const r = await getSupabase().from('profiles').update({ avatar_url: img.dataset.a }).eq('id', me.user.id);
    if (!r.error) { p.avatar_url = img.dataset.a; el.querySelector('#hAv').src = img.dataset.a;
      el.querySelectorAll('#avPick img').forEach(i => i.classList.toggle('on', i === img)); el.querySelector('#avPick').classList.remove('show'); }
  });
  const data = await loadMyHome(me.user.id);
  const body = el.querySelector('#hBody');
  const views = {
    tx: () => data.tx.length ? `<div class="tx-list">${data.tx.map(t => `<div class="tx"><span class="d">${esc(t.description || t.source)}</span>
        <span class="t">${new Date(t.created_at).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
        <b class="${t.amount >= 0 ? 'plus' : 'minus'}">${t.amount >= 0 ? '+' : ''}${t.amount}</b></div>`).join('')}</div>`
      : empty('还没有金币记录，去金币星球赚一些吧！'),
    mine: () => data.mine.length ? `<div class="games-grid">${data.mine.map((g, i) => {
        const [txt, cls] = STATUS[g.status] || [g.status, 'off'];
        const href = g.status === 'draft' ? `editor.html?game_id=${encodeURIComponent(g.id)}&from=home` : `game.html?id=${encodeURIComponent(g.id)}&preview=1&from=home`;
        return gameCard(g, i, href, `<span class="st ${cls}">${txt}</span>`);
      }).join('')}</div>` : empty('还没有发布游戏，去创作星球做一个吧！'),
    played: () => data.played.length ? `<div class="games-grid">${data.played.map((g, i) => gameCard(g, i, `game.html?id=${encodeURIComponent(g.id)}&from=home`, '')).join('')}</div>`
      : empty('还没有玩过的游戏，去游戏星球看看吧！'),
  };
  const show = k => body.innerHTML = views[k]();
  el.querySelectorAll('.st-tabs button').forEach(b => b.onclick = () => {
    el.querySelectorAll('.st-tabs button').forEach(x => x.classList.toggle('on', x === b)); show(b.dataset.k);
  });
  show('tx');
  return '';
}

// ---------- 🏡 菜鸟家园（开发中） ----------
function renderComingSoon(el) {
  el.innerHTML = `<div class="empty" style="padding:40px 16px;line-height:1.9">
    <div style="font-size:64px">🏡🚧</div>
    <div style="font-size:22px;font-weight:700;margin:8px 0">菜鸟家园正在开发中</div>
    <div>以后每个人在这里都会有一个自己的小家。<br>敬请期待！</div></div>`;
  return '';
}

const RENDER = { homestead: renderComingSoon, games: renderGames, coins: renderCoins, create: renderCreate, home: renderHome };
export async function renderStation(el, planet, ctx) {
  const fn = RENDER[planet.kind];
  if (!fn) { el.innerHTML = empty('这颗星球还在建设中…'); return ''; }
  return await fn(el, ctx);
}