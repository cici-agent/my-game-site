import { FURNITURE_RECIPES, OUTLAND_ITEMS } from './outlands.js';
// ===== 菜鸟家园 · 小镇广场上的小卖部 =====
// 卖：种子、树苗、蜡烛、杀虫剂、狗用的东西；收：背包里除了钥匙的所有东西（换菜币）。价格以后后台可改。
import { christmasDate } from './christmas-calendar.js';
import * as THREE from 'three';
import { MARKET_FOOD } from './stamina.js';
import { CROPS } from './garden.js';
import { BUCKET_UPGRADES, IRRIGATORS } from './irrigation.js';

// 种子 / 树苗的价格（菜币）
const SEED_PRICE = { radish: 3, lettuce: 4, carrot: 5, potato: 6, tomato: 10, corn: 12, strawberry: 14, pumpkin: 30, watermelon: 50, apple: 40, orange: 50, peach: 70, cherry: 90 };
export const SHOP_ITEMS = [
  ...Object.entries(OUTLAND_ITEMS).filter(([, item]) => item.price).map(([key, item]) =>
    ({ key, price: item.price, lv: 1, once: !item.bulk, shop: item.shop, note: item.use })),

  ...Object.entries(MARKET_FOOD).map(([key, food]) => ({
    key, price: food.price, lv: 1, note: `即食 · 吃一份最多恢复 ${food.stamina} 点体力`,
  })),
  ...Object.entries(BUCKET_UPGRADES).map(([key, spec]) => ({ key, price: spec.price, once: true, lv: 1 })),
  ...Object.entries(IRRIGATORS).map(([key, spec]) => ({
    key, price: spec.price, lv: 1, once: true,
    note: `独立购买，送到自家菜园。加满水可自动浇水约 ${spec.days} 个现实日。`,
  })),
  { key: 'spray', price: 15, lv: 1, note: '一次喷 9 块田（周围 3×3）：虫子全赶走，2 小时不来虫' },
  { key: 'candle', price: 5, lv: 1, note: '点在烛台上，能烧半小时' },
  // 动物小铺（用户说：卖动物的店，比如买鸡）
  { key: 'coopkit', price: 40, lv: 1, note: '鸡舍拆掉以后，在这里再买一个：放进背包，走到鸡舍那块地按 E 盖', once: true, shop: 'animal', building: true },
  { key: 'chick', price: 15, lv: 1, note: '一只小黄鸡：放进你的鸡舍，20 分钟长成母鸡，会下蛋', animal: true, once: true, shop: 'animal' },
  { key: 'chickfeed', price: 2, lv: 1, note: '一份鸡饲料：倒进鸡舍的食槽（玉米、种子也能喂鸡）', shop: 'animal' },
  { key: 'cowshed', price: 100, lv: 1, note: '放进背包，走到空地里牛棚那块地（后面的角上）按 E 盖；去镇政府找镇长升级', once: true, shop: 'animal', building: true },
  { key: 'calf', price: 60, lv: 1, note: '一头小牛：30 分钟长大，能挤牛奶（要先有牛棚）', once: true, shop: 'animal', animal: true },
  { key: 'sheeppen', price: 80, lv: 1, note: '放进背包，走到空地里羊圈那块地（后面的另一个角）按 E 盖；去镇政府找镇长升级', once: true, shop: 'animal', building: true },
  { key: 'lamb', price: 40, lv: 1, note: '一只小羊：25 分钟长大，毛长满了用剪刀剪（要先有羊圈）', once: true, shop: 'animal', animal: true },
  { key: 'pigsty', price: 90, lv: 1, note: '放进背包，走到空地里猪圈那块地（一边的中间）按 E 盖；带泥坑', once: true, shop: 'animal', building: true },
  { key: 'piglet', price: 40, lv: 1, note: '一只小猪：25 分钟长大，会拱出松露（要先有猪圈）', once: true, shop: 'animal', animal: true },
  { key: 'duckhouse', price: 70, lv: 1, note: '放进背包，走到空地里鸭棚那块地（另一边的中间）按 E 盖；带池塘', once: true, shop: 'animal', building: true },
  { key: 'duckling', price: 20, lv: 1, note: '一只小鸭：20 分钟长大，会下鸭蛋（要先有鸭棚）', once: true, shop: 'animal', animal: true },
  { key: 'pondkit', price: 60, lv: 1, note: '放进背包，走到空地里鱼塘那块地（画了个圆圈）按 E 挖；去镇政府找镇长升级', once: true, shop: 'animal', building: true },
  { key: 'fry', price: 8, lv: 1, note: '鱼苗：放进鱼塘，25 分钟长成鱼', once: true, shop: 'animal', animal: true },
  { key: 'shrimpling', price: 6, lv: 1, note: '小虾：放进鱼塘，20 分钟长大', once: true, shop: 'animal', animal: true },
  { key: 'crabling', price: 12, lv: 1, note: '小螃蟹：要 2 级鱼塘（有石头）才能养，30 分钟长大', once: true, shop: 'animal', animal: true },
  { key: 'fishfood', price: 2, lv: 1, note: '一把鱼食：在鱼塘边按 E 撒进去', shop: 'animal' },
  { key: 'net', price: 12, lv: 1, note: '走进小河或鱼塘后按 E 下网，可重复使用', once: true, shop: 'animal' },
  { key: 'rod', price: 15, lv: 1, note: '在小溪或鱼塘岸边按 E 甩竿，浮漂动了再收杆', once: true, shop: 'animal' },
  // 小鸟和蝴蝶（用户说的）
  { key: 'birdseed', price: 2, lv: 1, note: '一把鸟食：选中按 E 撒在地上，站着别动，小鸟会飞过来吃，好感变高', shop: 'animal' },
  { key: 'cage', price: 20, lv: 1, note: '鸟笼：走到小鸟旁边按 E 关进去，拿着到处走、看它；关在笼子里的鸟才能卖', shop: 'animal' },
  { key: 'birdhouse', price: 50, lv: 1, note: '鸟屋：放进背包，走到空地里“鸟屋的地方”按 E 立起来；两只好感高的小鸟住进去会下蛋', once: true, shop: 'animal', building: true },
  { key: 'bugnet', price: 10, lv: 1, note: '蝴蝶网：走到蝴蝶旁边按 E 抓（不会用完）；抓到的蝴蝶能卖', once: true, shop: 'animal' },
  { key: 'rope', price: 8, lv: 1, note: '牵绳：牵住跑出来的动物，带回它的窝（走进围栏就回去了）；也能把窝里的动物牵出来遛（不会用完）', once: true, shop: 'animal' },
  { key: 'hay', price: 3, lv: 1, note: '一份草料：倒进牛棚、羊圈的食槽（生菜、胡萝卜、玉米也行）', shop: 'animal' },
  { key: 'shears', price: 10, lv: 1, note: '剪羊毛用（不会用完）', once: true, shop: 'animal' },
  // 萌宠小屋（用户说：宠物店，现在只有小狗，以后有更多）
  { key: 'puppy', price: 80, lv: 1, note: '只能养一只。记得备粮和洗澡，长期断粮可能饿死', once: true, shop: 'pet' },
  { shop: 'pet', key: 'kennel', price: 30, lv: 1, note: '小狗窝：先放进背包，选中按 E 放在地上（放好就不能再挪了）；狗晚上回去睡觉；去镇政府找镇长升级', once: true },
  { shop: 'pet', key: 'leash', price: 8, lv: 1, note: '选中狗链，在狗旁按 E 牵狗；再按 E 拴到桩上', once: true },
  { shop: 'pet', key: 'bowl', price: 10, lv: 1, note: '放在地上，往里面加狗粮，狗饿了自己去吃' },
  { shop: 'pet', key: 'dogfood', price: 3, lv: 1, note: '一份狗粮：放进狗盆，或者直接喂给狗' },
  { shop: 'pet', key: 'frisbee', price: 12, lv: 1, note: '小狗练得越多越会捡；丢失的飞盘可以到落点拾回' },
  { key: 'knife', price: 6, lv: 1, note: '选中菜刀走到鸡旁边，按两次 E 杀鸡，得到鸡肉（不会用完）', once: true },
  { key: 'wood', price: 2, lv: 1, note: '一块木头：烧火做饭用（算 1 份柴）' },
  { key: 'coal', price: 5, lv: 1, note: '一块煤：烧火做饭用（算 3 份柴，更耐烧）' },
  { key: 'oil', price: 8, lv: 1, note: '小木屋的油灯用，能亮 2 小时' },
  ...Object.keys(SEED_PRICE).map(k => ({ key: 'seed_' + k, price: SEED_PRICE[k], lv: CROPS[k].lv, note: CROPS[k].kind === 'tree' ? '果树，一块田种一棵' : '' })),
];
// 能卖的价格（用户说：背包里除了钥匙，什么都能卖，但卖的价格比买的低）：菜和水果按原价收；小卖部买来的东西按买价的一半
const BUY = Object.fromEntries(SHOP_ITEMS.map(it => [it.key, it.price]));
const EXTRA_SELL = { cagebird: 30, butterfly: 6, birdegg: 4, steak: 50, lambskewer: 38, roastpork: 42, roastchicken: 22, roastduck: 34, grilledfish: 22, cookedshrimp: 18, steamedcrab: 34, friedegg: 10, boiledduckegg: 14, bakedpotato: 9, roastcorn: 14, fish: 12, shrimp: 10, crab: 20, goldfish: 80, egg: 5, goldegg: 60, chicken_meat: 12, milk: 15, wool: 18, beef: 30, mutton: 22, truffle: 40, duckegg: 8, pork: 26, duckmeat: 20 };   // 鸡蛋、金蛋
export function sellPrice(key) {
  if (key === 'key') return 0;
  return OUTLAND_ITEMS[key]?.sell ?? EXTRA_SELL[key] ?? CROPS[key]?.price
    ?? (BUY[key] ? Math.max(1, Math.floor(BUY[key] / 2)) : 0);
}

function tex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

// 三家店：菜鸟小卖部（种子、杂货、狗用品）、萌宠小屋（宠物）、动物小铺（农场动物）
export const SHOPS = {
  furniture: { name: '木匠家具店', icon: '🪑', a: '#6c8168', b: '#f7e4bc', keeper: 'farmer', desc: '买基础家具，也收购你带来的家具和装饰品' },
  general: { name: '菜鸟小卖部', icon: '🏪', a: '#e8473e', b: '#ffffff', keeper: 'chef', desc: '买种子、树苗、蜡烛、杀虫剂、菜刀、木头、煤；把东西卖掉换菜币' },
  hall: { name: '镇政府', icon: '🏛️', a: '#34588f', b: '#ffffff', keeper: 'explorer', desc: '镇长在这里：新来的找他领空地' },
  pet: { name: '萌宠小屋', icon: '🐾', a: '#ff7aa8', b: '#ffffff', keeper: 'explorer', desc: '买小狗和狗粮，也能给自家小狗洗澡、看病' },
  animal: { name: '动物小铺', icon: '🐔', a: '#4caf50', b: '#fff4c2', keeper: 'farmer', desc: '买小鸡、小牛、小羊、小猪、小鸭、鱼苗、小虾、小螃蟹，各种动物的家，饲料、剪刀、渔网' },
};
export const shopOf = it => it.shop || 'general';
const SPECIALTY_BUYBACK = {
  pet: new Set(['kennel', 'leash', 'bowl', 'dogfood', 'frisbee']),
  animal: new Set([
    ...SHOP_ITEMS.filter(item => item.shop === 'animal' && !item.animal).map(item => item.key),
    'egg', 'goldegg', 'duckegg', 'birdegg', 'milk', 'wool', 'truffle',
    'chicken_meat', 'beef', 'mutton', 'pork', 'duckmeat', 'fish', 'shrimp', 'crab', 'goldfish', 'cagebird', 'butterfly',
  ]),
};
export function shopSalePrice(key, shop) {
  const base = sellPrice(key);
  if (!base || shop === 'general') return base;
  const accepts = shop === 'furniture'
    ? Object.hasOwn(FURNITURE_RECIPES, key) || key?.startsWith('house_')
    : SPECIALTY_BUYBACK[shop]?.has(key);
  return accepts ? base + Math.ceil(base / 5) : 0;
}

export function createShop({ scene, x, z, face, buildAvatar, kind = 'general', decor = null }) {
  const S = SHOPS[kind];
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = face; scene.add(g);
  const M = o => new THREE.MeshStandardMaterial({ roughness: .85, ...o });
  const add = (geo, mat, p, s, r, parent = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(...p); if (s) m.scale.set(...s); if (r) m.rotation.set(...r); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
  const BOX = new THREE.BoxGeometry(1, 1, 1), CYL = new THREE.CylinderGeometry(1, 1, 1, 10), SPH = new THREE.SphereGeometry(1, 12, 8);
  const wood = M({ color: 0xa8713c }), dark = M({ color: 0x7a4f26 });
  // 柜台（朝 +z 的一面对着客人）
  add(BOX, wood, [0, .6, 1], [5, 1.2, 1]);
  add(BOX, dark, [0, 1.24, 1], [5.2, .1, 1.2]);
  for (let k = -2; k <= 2; k++) add(BOX, dark, [k * 1.1, .6, 1.51], [.06, 1.1, .03]);
  // 四根柱子 + 红白条纹的遮阳棚
  [[-2.5, 1.5], [2.5, 1.5], [-2.5, -1.2], [2.5, -1.2]].forEach(([px, pz]) => add(CYL, dark, [px, 1.8, pz], [.09, 3.6, .09]));
  const stripes = tex(256, 64, (c, w, h) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? S.b : S.a; c.fillRect(i * w / 8, 0, w / 8, h); } });
  const awn = add(BOX, M({ map: stripes }), [0, 3.7, .2], [5.8, .1, 3.4], [-.18, 0, 0]);
  // 遮阳棚前面一排波浪边
  for (let k = 0; k < 12; k++) add(new THREE.CylinderGeometry(.25, .25, .06, 12, 1, false, 0, Math.PI), M({ color: new THREE.Color(k % 2 ? S.b : S.a), side: THREE.DoubleSide }), [-2.75 + k * .5, 3.42, 1.9], null, [Math.PI / 2, 0, 0]);
  // 招牌
  const signT = tex(512, 128, (c, w, h) => { c.fillStyle = '#fff4dc'; c.fillRect(0, 0, w, h); c.strokeStyle = '#7a4f26'; c.lineWidth = 12; c.strokeRect(6, 6, w - 12, h - 12);
    c.fillStyle = '#7a3a12'; c.font = 'bold 72px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(S.name, w / 2, h / 2 + 4); });
  add(BOX, M({ map: signT }), [0, 4.35, 1.6], [3.2, .8, .08]);
  // 柜台上和旁边的一筐筐菜、一排种子袋（小卖部）；另外两家店放自己的摆设
  if (kind === 'general') {
  const crate = (px, pz, color, n) => { add(BOX, wood, [px, 1.45, pz], [.8, .3, .55]); for (let i = 0; i < n; i++) add(SPH, M({ color, roughness: .5 }), [px - .25 + (i % 3) * .25, 1.65, pz - .1 + Math.floor(i / 3) * .2], [.11, .11, .11]); };
  crate(-1.8, 1, 0xe8352b, 6); crate(-.9, 1, 0xff8a1f, 6); crate(1.8, 1, 0x7dbf3a, 6);
  for (let i = 0; i < 5; i++) add(BOX, M({ color: [0xe9d3a0, 0xd9b978][i % 2] }), [.2 + i * .28, 1.47, 1.15], [.22, .34, .04], [-.25, 0, 0]);
  [[-3.2, 2], [3.2, 2.2]].forEach(([px, pz], i) => { add(BOX, wood, [px, .3, pz], [.9, .6, .7]); for (let k = 0; k < 5; k++) add(SPH, M({ color: i ? 0xf28a1c : 0x3f8f3a }), [px - .25 + (k % 3) * .25, .7, pz - .1 + Math.floor(k / 3) * .22], [.18, .16, .18]); });
  } else if (kind === 'furniture') {
    // Display a stool and a small table beside the counter.
    for (const [x, width, depth, height] of [[-2.05, .62, .60, .48], [2.02, 1.16, .8, .78]]) {
      add(BOX, wood, [x, height, 2.15], [width, .10, depth]);
      for (const dx of [-1, 1]) for (const dz of [-1, 1]) {
        add(BOX, dark, [x + dx * width * .36, height / 2, 2.15 + dz * depth * .36], [.09, height, .09]);
      }
    }
    add(CYL, M({ color: 0xc07852 }), [2.02, 1.03, 2.15], [.15, .20, .43]);
  } else if (decor) decor(g, { add, M, BOX, CYL, SPH, wood, dark });
  // 老板（小厨师）站在柜台后面
  let keeper = null;
  try { keeper = buildAvatar(S.keeper); keeper.root.position.set(0, 0, -.1); g.add(keeper.root); } catch (e) {}
  const world = (lx, lz) => { const c = Math.cos(face), s = Math.sin(face); return [x + lx * c + lz * s, z - lx * s + lz * c]; };
  const [cx, cz] = world(0, 2.4);
  function near(pos) { return Math.hypot(pos.x - cx, pos.z - cz) < 2.6; }
  // 柜台挡路
  function collide(pos, pr = .45) {
    const dx = pos.x - x, dz = pos.z - z, c = Math.cos(face), s = Math.sin(face);
    let lx = dx * c - dz * s, lz = dx * s + dz * c; const ox = lx, oz = lz;
    const boxes = [[0, .3, 2.7, 1.1]];   // 柜台 + 后面老板站的地方：x 中心、z 中心、半宽、半深
    boxes.forEach(([bx, bz, hx, hz]) => { const ex = hx + pr - Math.abs(lx - bx), ez = hz + pr - Math.abs(lz - bz);
      if (ex > 0 && ez > 0) { if (ex < ez) lx = bx + Math.sign(lx - bx || 1) * (hx + pr); else lz = bz + Math.sign(lz - bz || 1) * (hz + pr); } });
    if (lx !== ox || lz !== oz) { const [wx, wz] = world(lx, lz); pos.x = wx; pos.z = wz; }
  }
  let t = 0;
  function update(dt) { t += dt; if (keeper) { keeper.animate(dt, 0, false, false); keeper.root.rotation.y = Math.sin(t * .5) * .25; } }
  return { kind, name: S.name, near, collide, update, front: () => world(0, 4) };
}

// ---------- 大商店（能走进去）：萌宠小屋、动物小铺 ----------
// 用户说：卖动物、卖宠物的也要是人在那儿卖；有些可以不是小摊，做成大的商店
const STORE_STYLE = {
  pet: { wall: 0xffd6e4, trim: 0xffffff, roof: 0xff7aa8, floor: 0xe9c9a0, keeper: 'explorer', sign: '#ff5a93' },
  animal: { wall: 0xc23626, trim: 0xffffff, roof: 0x5a2a18, floor: 0xb08a5a, keeper: 'farmer', sign: '#2e8b3a' },
  hall: { wall: 0xf4efe4, trim: 0xffffff, roof: 0x34588f, floor: 0xc9b48a, keeper: 'explorer', sign: '#2f4f8f', hat: true },   // 镇政府（用户说：镇长要有一个房子）
};
export function createStore({ scene, x, z, face, buildAvatar, kind, decor = null }) {
  const S = SHOPS[kind], Y = STORE_STYLE[kind];
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = face; scene.add(g);
  const roof = new THREE.Group(); g.add(roof);
  const M = o => new THREE.MeshStandardMaterial({ roughness: .85, ...o });
  const BOX = new THREE.BoxGeometry(1, 1, 1), CYL = new THREE.CylinderGeometry(1, 1, 1, 12), SPH = new THREE.SphereGeometry(1, 12, 8);
  const add = (geo, mat, p, s, r, parent = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(...p); if (s) m.scale.set(...s); if (r) m.rotation.set(...r); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
  const W = kind === 'pet' ? 8 : 5, D = kind === 'pet' ? 6 : 4;
  const H = 3.4, T = .22, DOOR = kind === 'pet' ? 2 : 1.4, wall = M({ color: Y.wall }), trim = M({ color: Y.trim }), wood = M({ color: 0xa8713c }), dark = M({ color: 0x7a4f26 });
  // 地板
  add(BOX, M({ color: Y.floor }), [0, .04, 0], [W * 2, .08, D * 2]);
  // 墙：后墙、两边；前墙留门和两扇大橱窗
  add(BOX, wall, [0, H / 2, -D], [W * 2, H, T]);
  [-1, 1].forEach(s => add(BOX, wall, [s * W, H / 2, 0], [T, H, D * 2]));
  // 前墙、橱窗、招牌、遮雨棚：人进店以后和屋顶一起变透明，才看得见里面
  const fw = M({ color: Y.wall, transparent: true }), ft = M({ color: Y.trim, transparent: true });
  const WIN = [2.2, 4.2];   // 橱窗从 x=2.2 到 4.2，高 1 到 2.5
  [-1, 1].forEach(s => {
    add(BOX, fw, [s * (DOOR + (WIN[0] - DOOR) / 2), H / 2, D], [WIN[0] - DOOR, H, T], null, roof);
    add(BOX, fw, [s * (WIN[1] + (W - WIN[1]) / 2), H / 2, D], [W - WIN[1], H, T], null, roof);
    add(BOX, fw, [s * (WIN[0] + WIN[1]) / 2, .5, D], [WIN[1] - WIN[0], 1, T], null, roof);
    add(BOX, fw, [s * (WIN[0] + WIN[1]) / 2, (2.5 + H) / 2, D], [WIN[1] - WIN[0], H - 2.5, T], null, roof);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(WIN[1] - WIN[0], 1.5), M({ color: 0xbfe3f7, transparent: true, opacity: .35, roughness: .1 })); glass.position.set(s * (WIN[0] + WIN[1]) / 2, 1.75, D); roof.add(glass);
    add(BOX, ft, [s * (WIN[0] + WIN[1]) / 2, 1, D + .14], [WIN[1] - WIN[0] + .2, .1, .14], null, roof);
    [WIN[0], WIN[1]].forEach(wx => add(BOX, ft, [s * wx, 1.75, D + .12], [.1, 1.6, .1], null, roof));
  });
  add(BOX, fw, [0, (2.7 + H) / 2, D], [DOOR * 2, H - 2.7, T], null, roof);   // 门上面
  [-1, 1].forEach(s => add(BOX, ft, [s * DOOR, 1.35, D + .12], [.12, 2.7, .12], null, roof));
  // 门口的小台阶 + 遮雨棚（条纹）
  add(BOX, M({ color: 0xd8cbb4 }), [0, .06, D + .7], [DOOR * 2 + .6, .12, 1.2]);
  const stripes = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x2 = c.getContext('2d'); for (let i = 0; i < 8; i++) { x2.fillStyle = i % 2 ? S.b : S.a; x2.fillRect(i * 32, 0, 32, 64); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  add(BOX, M({ map: stripes, transparent: true }), [0, 2.95, D + .6], [DOOR * 2 + 1.2, .08, 1.3], [.35, 0, 0], roof);
  // 招牌
  const signT = (() => { const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x2 = c.getContext('2d'); x2.fillStyle = '#fffaf0'; x2.fillRect(0, 0, 512, 128); x2.strokeStyle = Y.sign; x2.lineWidth = 14; x2.strokeRect(7, 7, 498, 114);
    x2.fillStyle = Y.sign; x2.font = 'bold 74px sans-serif'; x2.textAlign = 'center'; x2.textBaseline = 'middle'; x2.fillText(S.name, 256, 68); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  add(BOX, M({ map: signT, transparent: true }), [0, H + .55, D + .2], [3.6, .9, .1], null, roof);
  // 屋顶（人进去时变透明）
  const rise = 2, sl = Math.hypot(W + .4, rise), roofMat = M({ color: Y.roof, transparent: true });
  [-1, 1].forEach(s => add(BOX, roofMat, [s * (W + .4) / 2, H + rise / 2, 0], [sl, .2, D * 2 + .6], [0, 0, -s * Math.atan2(rise, W + .4)], roof));
  const powder = M({color:0xf4f9ff, transparent:true});
  const snowCaps = [-1,1].map(s => add(BOX, powder, [s*(W+.4)/2,H+rise/2+.16,0],
    [sl+.08,.14,D*2+.7], [0,0,-s*Math.atan2(rise,W+.4)], roof));
  for (const side of [-1,1]) for (let i=0;i<5;i++) {
    const z = (i-2)*D*.43;
    snowCaps.push(add(SPH, powder, [side*(W+.24),H+.18,z],
      [.34,.18+(i%2)*.05,.68+(i%3)*.18], [0,0,-side*Math.atan2(rise,W+.4)], roof));
  }
  [-1, 1].forEach(s => { const sh = new THREE.Shape(); sh.moveTo(-W, 0); sh.lineTo(W, 0); sh.lineTo(0, rise); sh.lineTo(-W, 0);
    const gm = new THREE.Mesh(new THREE.ShapeGeometry(sh), M({ color: Y.wall, side: THREE.DoubleSide, transparent: true })); gm.position.set(0, H, s * D); roof.add(gm); });
  if (kind === 'animal') { [-1, 1].forEach(s => add(BOX, trim, [s * W, H / 2, D + .12], [.15, H, .12])); add(BOX, trim, [0, H, D + .12], [W * 2, .15, .12]); }   // 谷仓的白边
  // 柜台 + 后面的货架
  add(BOX, wood, [0, .55, -1.5], [4, 1.1, .9]); add(BOX, dark, [0, 1.13, -1.5], [4.2, .08, 1.05]);
  add(BOX, dark, [0, 1.4, -D + .35], [6, 2.6, .5]);
  [.6, 1.4, 2.2].forEach(y => add(BOX, wood, [0, y, -D + .62], [5.8, .06, .2]));
  // 屋里一盏暖灯
  const lamp = new THREE.PointLight(0xffe2b0, 2.2, 14, 1.4); lamp.position.set(0, H - .4, 0); g.add(lamp);
  add(SPH, M({ color: 0xfff1c8, emissive: 0xffd36b, emissiveIntensity: .8 }), [0, H - .25, 0], [.22, .15, .22]);
  // 老板（是人）站在柜台后面
  let keeper = null;
  try { keeper = buildAvatar(Y.keeper); keeper.root.position.set(0, 0, -2.4); g.add(keeper.root);
    if (Y.hat) { const top = new THREE.Box3().setFromObject(keeper.root).max.y, hm = M({ color: 0x1a1a1a }); add(CYL, hm, [0, top + .13, 0], [.17, .3, .17], null, keeper.root); add(CYL, hm, [0, top - .01, 0], [.3, .03, .3], null, keeper.root); add(CYL, M({ color: 0xc23626 }), [0, top + .04, 0], [.175, .06, .175], null, keeper.root); } } catch (e) {}
  const decorBoxes = decor ? decor(g, { add, M, BOX, CYL, SPH, wood, dark, W, D, H }) || [] : [];
  const world = (lx, lz) => { const c = Math.cos(face), s = Math.sin(face); return [x + lx * c + lz * s, z - lx * s + lz * c]; };
  const local = (wx, wz) => { const dx = wx - x, dz = wz - z, c = Math.cos(face), s = Math.sin(face); return [dx * c - dz * s, dx * s + dz * c]; };
  const [cx, cz] = world(0, -.4);
  const near = pos => (kind === 'pet' && inside(pos)) || (kind === 'pet' && atEntrance(pos)) || Math.hypot(pos.x - cx, pos.z - cz) < 2.2;
  const atEntrance = pos => {
    const [lx, lz] = local(pos.x, pos.z);
    return Math.abs(lx) < DOOR && lz >= D - .4 && lz <= D + 2.8;
  };
  const inside = pos => { const [lx, lz] = local(pos.x, pos.z); return Math.abs(lx) < W - .1 && Math.abs(lz) < D - .1; };
  // 墙挡人（门口能进）；柜台、货架挡人
  const segs = [[-W, -D, W, -D], [-W, -D, -W, D], [W, -D, W, D], [-W, D, -DOOR, D], [DOOR, D, W, D]];
  const boxes = [[0, -1.5, 2.1, .55], [0, -D + .35, 3, .3], [0, -2.4, 2.1, .5]];
  function collide(pos, pr = .45) {
    let [lx, lz] = local(pos.x, pos.z); if (Math.abs(lx) > W + 2 || Math.abs(lz) > D + 2) return; const ox = lx, oz = lz;
    segs.forEach(([ax, az, bx, bz]) => { const len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len, rx = lx - ax, rz = lz - az, t = rx * ux + rz * uz, n = rx * -uz + rz * ux;
      if (t < -pr || t > len + pr || Math.abs(n) > pr) return; const push = (n >= 0 ? pr : -pr) - n; lx += -uz * push; lz += ux * push; });
    boxes.concat(decorBoxes).forEach(([bx, bz, hx, hz]) => { const ex = hx + pr - Math.abs(lx - bx), ez = hz + pr - Math.abs(lz - bz);
      if (ex > 0 && ez > 0) { if (ex < ez) lx = bx + Math.sign(lx - bx || 1) * (hx + pr); else lz = bz + Math.sign(lz - bz || 1) * (hz + pr); } });
    if (lx !== ox || lz !== oz) { const [wx, wz] = world(lx, lz); pos.x = wx; pos.z = wz; }
  }
  let t = 0, fade = 1;
  function update(dt, ppos) {
    t += dt; if (keeper) { keeper.animate(dt, 0, false, false); keeper.root.rotation.y = Math.sin(t * .5) * .25; }
    const ins = ppos && inside(ppos); fade += ((ins ? .08 : 1) - fade) * Math.min(1, dt * 5); roof.visible = fade > .1;
    for (const cap of snowCaps) cap.visible = christmasDate().snow;
    roof.traverse(o => { if (o.isMesh) { o.material.opacity = fade; o.castShadow = fade > .5; } });
  }
  return { kind, name: S.name, near, collide, update, inside, atEntrance,
    careWalk: kind === 'pet' ? [[2.7, 1.4], [0, 4.5], [0, D + 3.6]].map(([x, z]) => world(x, z)) : null,
    practiceCenter: kind === 'pet' ? world(-5.65, -2.3) : null,
    swimCourse: kind === 'pet' ? [[-3.7, 1.4], [-5.65, .15], [-5.65, -.9], [-6.65, -2.2], [-6.6, -3.45], [-4.7, -3.45], [-4.55, -2], [-5.65, -.9], [-5.65, .15]].map(([x, z], i) => {
      const [wx, wz] = world(x, z);
      return { x: wx, z: wz, swim: i >= 2 && i <= 7 };
    }) : null,
    inPracticePool(pos) {
      const [lx, lz] = local(pos.x, pos.z);
      return kind === 'pet' && Math.hypot((lx + 5.65) / 1.55, (lz + 2.3) / 1.85) < 1;
    },
    tub: kind === 'pet' ? world(W - 2, 2.4) : null, front: () => world(0, -.4), door: () => world(0, D + 2) };
}
