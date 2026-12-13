import { AXE_SWING_MS, SWING_TOOLS, HUNTING_GUN, createHeldTools } from './held-tools.js';
import { OUTLAND_RADIUS, FOREST, MINE, TOOL_RECIPES, FURNITURE_RECIPES, craftTool, createOutlands, openMineGround, outlandReserve } from './outlands.js';
import { createPlayerGifts } from './player-gifts.js';
import { MISSIONS, restoreMissions, missionFarmReward } from './missions.js';
import { homesteadStorage } from './storage.js';
// ===== 菜鸟家园：大致布局（中心广场 + 小路 + 空地块 + 花草树木），还没有房子 =====
import { createChristmas } from './christmas.js';
import { christmasDate, visitSanta, deliverSantaGift } from './christmas-calendar.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildAvatar } from '../p/avatar.js';
import { L, createLayout, ribbon } from './layout.js';
import { canGiveMayorItem, doMayorErrand, mayorErrand, visitMayor } from './mayor.js';
import { createGarden, RAIN_COVER_PRICE, CROPS, LEVELS, itemInfo, chooseSide, inGarden, plotToWorld, worldToPlot } from './garden.js';
import { createStreetlights } from './streetlights.js';
import { createHouse, inHouse, HOUSE_NAMES } from './house.js';
import { createGate, fenceMaterial, PEN_FENCE } from './gate.js';
import { BOARDING_PRICE, BOARDING_MAX_DAYS, services as petServices } from './dog-care.js';
import { CLASS_PRICE, classDay } from './dog-school.js';
import { WEATHER, createWeather } from './weather.js';
import { villageWalk } from './dog-walk.js';
import { commands, MASTERY } from './dog-play.js';
import { kennelSite } from './kennel.js';
import { createDog } from './dog.js';
import { createCoop, inCoop, COOP } from './coop.js';
import { createPond, inPond, CRITTER } from './pond.js';
import { createBirds, createButterflies } from './birds.js';
import { createLoose } from './loose.js';
import { BUCKET_UPGRADES, IRRIGATORS, tankCapacity } from './irrigation.js';
import { byStream, streamAccess, streamFootbridge, createStream, createRiverCrossings, streamBobber, streamDepth, streamSide, nearestBank } from './stream.js';
import { createNet, createNeighbors, DOG_RANGE } from './neighbors.js';
import { createGrill, createCooker, RECIPES, COOKED_FOOD, FUEL, STOVES, grillSpot } from './cook.js';
import { createRanch, pastureSpots, inPasture, RANCH_FEED, feedFor } from './ranch.js';
import { createStamina, FOOD, MAX as STA_MAX } from './stamina.js';
import { createShop, createStore, SHOP_ITEMS, shopSalePrice, SHOPS, shopOf } from './shop.js';
import { buildDog } from './dog.js';
import { buildChicken } from './coop.js';
import { DAY_SECONDS, createSky, growLight, phaseOf, clockText, gameHour, jumpTo, resetTime, darkness } from './sky.js';

// ---------- 布局：弯弯的主路 + 零零散散的大空地 + 弯弯的小道（见 layout.js） ----------
// 固定种子的随机数：每次打开布局都一样
let seed = 20261107;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const range = (a, b) => a + rnd() * (b - a);
const pick = arr => arr[Math.floor(rnd() * arr.length)];
const LAY = createLayout(rnd), PLOTS = LAY.plots;
const { onPath, onPlot } = LAY;
// 我的空地：先用离出生点最近的那块（以后改成在镇政府领到的那块）；菜园围在它旁边
const DEFAULT_PLOT = PLOTS.slice().sort((a, b) => Math.hypot(a.x - LAY.spawn.x, a.z - LAY.spawn.z) - Math.hypot(b.x - LAY.spawn.x, b.z - LAY.spawn.z))[0];
// 保留原始数组下标：地块编号已经写入玩家存档。
const HOME_KEY = 'xcn_home_plot', MET_KEY = 'xcn_met_mayor';
const ME = window.__ME;
const net = createNet(ME);
async function loadPlotAssignments() {
  let timeout;
  try {
    return await Promise.race([net.plots(), new Promise(resolve => {
      timeout = setTimeout(() => resolve(null), 4000);
    })]);
  } finally { clearTimeout(timeout); }
}
const assignments = net.ok ? await loadPlotAssignments() : [];
const mine = assignments?.find(row => row.user_id === net.id && PLOTS[row.plot_index]);
const usedPlots = new Set((assignments || []).filter(row => PLOTS[row.plot_index]).map(row => row.plot_index));
let metMayor = !!mine || homesteadStorage.getItem(MET_KEY) === '1';
let homeIdx = mine?.plot_index ?? parseInt(homesteadStorage.getItem(HOME_KEY), 10);
if (!PLOTS[homeIdx] && homesteadStorage.getItem('xcn_garden_v1')) {
  homeIdx = DEFAULT_PLOT.id - 1;
  metMayor = true;
}
if (metMayor && PLOTS[homeIdx]) usedPlots.add(homeIdx);

const activePlots = new Set(usedPlots);
for (const plot of PLOTS) {
  if (assignments && activePlots.size >= 12) break;
  activePlots.add(plot.id - 1);
}
const occupiedByOthers = new Set((assignments || []).filter(row => row.user_id !== net.id).map(row => row.plot_index));
const vacantPlots = [...activePlots].filter(index => !occupiedByOthers.has(index));
if (!PLOTS[homeIdx] || (!mine && (!activePlots.has(homeIdx) || occupiedByOthers.has(homeIdx)))) {
  if (vacantPlots.length) homeIdx = vacantPlots[Math.floor(Math.random() * vacantPlots.length)];
  else {
    homeIdx = activePlots.values().next().value;
    metMayor = false;
  }
  if (!metMayor) try { homesteadStorage.setItem('xcn_newbie_pond', '1'); } catch (e) {}
}
try {
  homesteadStorage.setItem(HOME_KEY, homeIdx);
  homesteadStorage.setItem(MET_KEY, metMayor ? '1' : '0');
} catch (e) {}
const visiblePlots = PLOTS.filter(plot => activePlots.has(plot.id - 1));
const homePlot = PLOTS[homeIdx];
const gardenSide = chooseSide(homePlot, (x, z) => onPath(x, z, 1.5) || onPlot(x, z, 1));
// 三家店的位置：广场外面的草坪上（用户说：商店不要在中间的圆里，移到草坪上），挨在一起，靠近我家那边，面朝广场
const SHOP_SPOTS = (() => {
  const cand = [], homeA = Math.atan2(DEFAULT_PLOT.x, DEFAULT_PLOT.z);   // 商店是大家共用的：位置固定，不跟着各人的空地走
  for (let r = 30; r <= 64; r += 2) for (let a = 0; a < 6.283; a += .03) { const x = Math.sin(a) * r, z = Math.cos(a) * r; if (!onPath(x, z, 7.5) && !onPlot(x, z, 8.5)) cand.push({ x, z, r, a, face: a + Math.PI }); }
  const angD = a => { let d = Math.abs(a - homeA) % 6.283; return Math.min(d, 6.283 - d); };
  cand.sort((p, q) => (p.r + angD(p.a) * 25) - (q.r + angD(q.a) * 25));
  const out = [cand[0]];
  while (out.length < 5) { const nx = cand.filter(c => out.every(o => Math.hypot(o.x - c.x, o.z - c.z) >= 15)).sort((p, q) => Math.hypot(p.x - out[0].x, p.z - out[0].z) - Math.hypot(q.x - out[0].x, q.z - out[0].z))[0]; if (!nx) break; out.push(nx); }
  // 西北角朝向村中心，留出店门、柜台及进店的空地。
  out[1] = { x: -232, z: -196, face: Math.atan2(232, 196) };
  return out;
})();
const inShopArea = (x, z, m = 0) => SHOP_SPOTS.some((s, i) => Math.hypot(s.x - x, s.z - z) < (i === 1 ? 12 : 7.5) + m);
// 牛、羊的牧场：自家空地后面（被挡住就换到菜园对面那边），入口朝空地
// 用户说：牛圈和商店重叠了 —— 离商店远一点（商店房子 10×8 米，再留 3 米）
const PASTURES = pastureSpots(homePlot, gardenSide, (x, z) => onPath(x, z, 1) || onPlot(x, z, .5) || inGarden(homePlot, gardenSide, x, z, 1) || inShopArea(x, z, 3.5));
const blocked = (x, z, m = .4) => outlandReserve(x, z) || byStream(x, z, m + 1.2) || onPath(x, z, m) || onPlot(x, z, m) || inGarden(homePlot, gardenSide, x, z, m) || inShopArea(x, z, m) || inPasture(homePlot, PASTURES, x, z, m);
const WR = L.worldR;

// ---------- 渲染器 / 相机 / 灯光 ----------
const canvas = document.getElementById('scene');
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
if (isTouch) document.body.classList.add('touch');
// 将静态圆形障碍物放入它可能影响的网格，只检测脚边的障碍物。
const PROP_CELL = 12;
const propGrid = new Map();
const propKey = (i, j) => i * 1024 + j;
const propCell = value => Math.floor(value / PROP_CELL);
function addPropCollider(x, z, radius, active) {
  const pad = radius + .55;
  const obstacle = [x, z, radius, active];
  for (let i = propCell(x - pad); i <= propCell(x + pad); i++) {
    for (let j = propCell(z - pad); j <= propCell(z + pad); j++) {
      const key = propKey(i, j);
      if (!propGrid.has(key)) propGrid.set(key, []);
      propGrid.get(key).push(obstacle);
    }
  }
}
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xd9efff, 320, 820);
const camera = new THREE.PerspectiveCamera(50, 1, .5, 2400);
camera.position.set(0, 64, 96);

// 天空、太阳、月亮、星星：见 sky.js（白天晚上会变）
const hemi = new THREE.HemisphereLight(0xe4f3ff, 0x5f8f3e, 1.4); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0d8, 2.3);
sun.position.set(160, 230, 105);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -350, right: 350, top: 350, bottom: -350, near: 10, far: 900 });
sun.shadow.bias = -.0006; sun.shadow.normalBias = .4;
scene.add(sun); scene.add(sun.target);

const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .9, ...o });
// 贴在地上的东西用 polygonOffset 一层层叠，避免和草地闪烁
const flatMat = (color, layer) => mat(color, { polygonOffset: true, polygonOffsetFactor: -layer, polygonOffsetUnits: -layer * 4 });
function flat(geo, m, x = 0, z = 0, rotZ = 0) {
  const o = new THREE.Mesh(geo, m); o.rotation.set(-Math.PI / 2, 0, rotZ); o.position.set(x, 0, z); o.receiveShadow = true; scene.add(o); return o;
}

// ---------- 草地（深浅不一的绿色） ----------
{
  const horizon = flat(new THREE.PlaneGeometry(3000, 3000), openMineGround(mat(0x75bd4c)));
  horizon.position.y = -.04;
  const geo = new THREE.PlaneGeometry(1800, 1800, 180, 180), pos = geo.attributes.position, cols = [];
  const a = new THREE.Color(0x78c150), b = new THREE.Color(0x93d463), c = new THREE.Color(0x5fa53f);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    const n = Math.sin(x * .05) * Math.cos(y * .06) + Math.sin((x + y) * .11) * .5 + Math.sin(x * .23 - y * .17) * .25;
    const col = a.clone().lerp(n > 0 ? b : c, Math.min(1, Math.abs(n) * .55)); cols.push(col.r, col.g, col.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  flat(geo, openMineGround(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })));
}

// ---------- 主路和小道：贴地的弯弯的带子 ----------
{
  const road = (pts, w, closed, top, edge, y) => {
    const e = new THREE.Mesh(ribbon(pts, w + .6, closed), edge); e.position.y = y; e.receiveShadow = true; scene.add(e);
    const t = new THREE.Mesh(ribbon(pts, w, closed), top); t.position.y = y + .005; t.receiveShadow = true; scene.add(t);
  };
  const roadTop = flatMat(0xd9b47e, 2), roadEdge = flatMat(0xbd9260, 1), laneTop = flatMat(0xe2c696, 4), laneEdge = flatMat(0xc8a56f, 3);
  LAY.roads.forEach(r => {
    road(r.pts, r.w, r.closed, roadTop, roadEdge, .01);
    if (!r.closed) { const e = r.pts[r.pts.length - 1]; flat(new THREE.CircleGeometry(r.w / 2 + .3, 24), roadEdge, e.x, e.z); flat(new THREE.CircleGeometry(r.w / 2, 24), roadTop, e.x, e.z); }
  });
  LAY.lanes.filter(l => l.plotIds.every(id => activePlots.has(id - 1))).forEach(l => road(l.pts, l.w, false, laneTop, laneEdge, .015));
  for (const coordinates of [
    [[154, -264], [167, -288], [178, -302], [187, -319]],
    [[282, 67], [301, 69], [317, 74], [MINE.x, MINE.z]],
  ]) {
    const path = new THREE.CatmullRomCurve3(coordinates.map(([x, z]) => new THREE.Vector3(x, 0, z))).getSpacedPoints(32);
    road(path, 2.7, false, laneTop, laneEdge, .015);
  }
}

// ---------- 中心广场：石板地，先空着 ----------
flat(new THREE.CircleGeometry(L.plazaR + .6, 72), flatMat(0xa99c86, 3));
flat(new THREE.CircleGeometry(L.plazaR, 72), flatMat(0xe6dbc4, 4));
for (let r = 3.5; r < L.plazaR; r += 3.5) flat(new THREE.RingGeometry(r - .07, r + .07, 72), flatMat(0xcbbd9f, 5));
for (let k = 0; k < 16; k++) {   // 放射状石板缝
  const a = k / 16 * Math.PI * 2, d = 3.5 + (L.plazaR - 3.5) / 2;
  flat(new THREE.PlaneGeometry(.14, L.plazaR - 3.5), flatMat(0xcbbd9f, 5), Math.sin(a) * d, Math.cos(a) * d, a);
}
// 广场中间一个圆形花坛（矮石圈）
{
  const ring = new THREE.Mesh(new THREE.TorusGeometry(4, .4, 8, 48), mat(0xbdb3a2, { roughness: .8 }));
  ring.rotation.x = Math.PI / 2; ring.position.y = .25; ring.castShadow = ring.receiveShadow = true; scene.add(ring);
  flat(new THREE.CircleGeometry(3.85, 48), flatMat(0x6b4a2e, 6)).position.y = .18;
  addPropCollider(0, 0, 4.4);
}

const updateStream = createStream(scene);
// 河岸步道通过独立木桥相连。
const approach = new THREE.Mesh(ribbon(streamFootbridge.pts, streamFootbridge.w), flatMat(0xd5b38a, 3));
approach.position.y = .018;
approach.receiveShadow = true;
scene.add(approach);
const bridgeHeight = createRiverCrossings(scene, [streamFootbridge, ...LAY.roads,
  ...LAY.lanes.filter(lane => lane.plotIds.every(id => activePlots.has(id - 1))),
]);
const riverDepthAt = p => bridgeHeight(p) ? 0 : streamDepth(p);

const streetlightPositions = [];
const updateStreetlights = createStreetlights(scene, LAY.roads, (x, z) =>
  !onPlot(x, z, 1) && !byStream(x, z, 4) && !inShopArea(x, z, 2), addPropCollider, streetlightPositions);

// ---------- 空地块：浅一点的草坪 + 一圈木栅栏（用户说：一竖一竖的木桩改成一整圈栅栏，门口有大栅栏门，能用钥匙锁） ----------
const plotLawn = flatMat(0xa3db74, 2), plotBorder = flatMat(0x8cc462, 1);
const FENCE_H = 1.15, PLOT_GATE = 6;   // 栅栏高度；空地大门宽 6 米（两扇）
const HOME_GAPS = [];
// 每块空地四条边，去掉门口，剩下的一段段栅栏（空地自己的坐标）
function fenceSegs(p) {
  const h = p.size / 2, out = [];
  const sides = [[-h, -h, h, -h, []], [h, -h, h, h, []], [h, h, -h, h, [[h - PLOT_GATE / 2, h + PLOT_GATE / 2]]], [-h, h, -h, -h, []]];
  if (p === homePlot) { const gs = gardenSide > 0 ? 1 : 3, a = sides[gs], gz = h - 3;   // 自家空地朝菜园那边留个口（接菜园的小路，菜园有自己的栅栏门）
    a[4].push(gardenSide > 0 ? [h + gz - 2.2, h + gz + 2.2] : [h - gz - 2.2, h - gz + 2.2]);
    }
  sides.forEach(([ax, az, bx, bz, gaps], si) => {
    const len = Math.hypot(bx - ax, bz - az); let t = 0;
    // 自家空地的其他口子（菜园、牧场那边）：记下来，每个口子都装一扇能关的栅栏门（用户说：有口子就要有门）
    if (p === homePlot) gaps.forEach(([g0, g1]) => { if (si === 2 && Math.abs((g0 + g1) / 2 - h) < .1) return; HOME_GAPS.push({ si, a: [ax + (bx - ax) * g0 / len, az + (bz - az) * g0 / len], b: [ax + (bx - ax) * g1 / len, az + (bz - az) * g1 / len] }); });
    gaps.sort((u, w) => u[0] - w[0]).concat([[len, len]]).forEach(([g0, g1]) => { if (g0 - t > .05) out.push([ax + (bx - ax) * t / len, az + (bz - az) * t / len, ax + (bx - ax) * g0 / len, az + (bz - az) * g0 / len]); t = g1; });
  });
  return out;
}
let postN = 0, panelN = 0; const FENCE = PLOTS.map((p, i) => { if (!activePlots.has(i)) return []; const segs = fenceSegs(p); segs.forEach(([ax, az, bx, bz]) => { const k = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 2.2)); postN += k + 1; panelN += k; }); return segs; });
const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(.16, FENCE_H + .2, .16), mat(0x8a5a30), postN);
const panels = new THREE.InstancedMesh(new THREE.BoxGeometry(1, FENCE_H, .05), fenceMaterial(), panelN);
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
let pi = 0, pj = 0;
const plotGates = [];
const homeInst = { p0: 0, p1: 0, q0: 0, q1: 0 };
visiblePlots.forEach(p => {
  const idx = p.id - 1;
  if (p === homePlot) { homeInst.p0 = pi; homeInst.q0 = pj; }
  flat(new THREE.PlaneGeometry(p.size + .5, p.size + .5), plotBorder, p.x, p.z, p.rot);
  flat(new THREE.PlaneGeometry(p.size, p.size), plotLawn, p.x, p.z, p.rot);
  const c = Math.cos(p.rot), sn = Math.sin(p.rot), W = (lx, lz) => [p.x + lx * c + lz * sn, p.z - lx * sn + lz * c];
  FENCE[idx].forEach(([ax, az, bx, bz]) => {
    const len = Math.hypot(bx - ax, bz - az), k = Math.max(1, Math.round(len / 2.2)), ang = p.rot - Math.atan2(bz - az, bx - ax);
    for (let i = 0; i <= k; i++) { const [wx, wz] = W(ax + (bx - ax) * i / k, az + (bz - az) * i / k); posts.setMatrixAt(pi++, m4.compose(v.set(wx, (FENCE_H + .2) / 2, wz), q.setFromAxisAngle(up, p.rot), s.set(1, 1, 1))); }
    for (let i = 0; i < k; i++) { const [wx, wz] = W(ax + (bx - ax) * (i + .5) / k, az + (bz - az) * (i + .5) / k); panels.setMatrixAt(pj++, m4.compose(v.set(wx, FENCE_H / 2 + .08, wz), q.setFromAxisAngle(up, ang), s.set(len / k - .14, 1, 1))); }
  });
  if (p === homePlot) { homeInst.p1 = pi; homeInst.q1 = pj; }
  // 大门：在朝路那边（本地 +z）中间；只有自己家的能开关、上锁；别人家的先关着
  const holder = new THREE.Group(); holder.position.set(p.x, 0, p.z); holder.rotation.y = p.rot; scene.add(holder);
  const mine = p === homePlot;
  plotGates[idx] = createGate({ parent: holder, x: 0, z: p.size / 2, axis: 'x', width: PLOT_GATE - .2, height: FENCE_H, double: true, out: 1, key: mine ? 'xcn_gate_plot' : null, live: mine, shadow: mine, name: '大门' });
  if (mine) HOME_GAPS.forEach((gp, i) => { const [ax, az] = gp.a, [bx, bz] = gp.b, along = gp.si === 0 || gp.si === 2;
    gp.gate = createGate({ parent: holder, x: (ax + bx) / 2, z: (az + bz) / 2, axis: along ? 'x' : 'z', width: Math.hypot(bx - ax, bz - az) - .2, height: FENCE_H, double: Math.hypot(bx - ax, bz - az) > 3.5, out: gp.si === 0 ? -1 : gp.si === 2 ? 1 : gp.si === 1 ? 1 : -1, key: 'xcn_gate_plot_' + i, name: '空地侧门' }); });
});
posts.castShadow = panels.castShadow = true;
// 🧱 自家栅栏能升级（用户说：升级的时候会更高，更难跳过去）：1 级木栅栏 → 2 级高木栅栏 → 3 级铁栅栏（跳不过去）
const FENCE_LV = { 1: { name: '木栅栏', h: 1.15, jump: .7, price: 0 }, 2: { name: '高木栅栏', h: 1.6, jump: 1.5, price: 150 }, 3: { name: '铁栅栏', h: 2.2, jump: 1.9, price: 400, color: 0x5a6068 } };
let fenceLv = Math.max(1, Math.min(3, +(homesteadStorage.getItem('xcn_fence_lv') || 1)));
for (let i = 0; i < postN; i++) posts.setColorAt(i, new THREE.Color(0xffffff)); for (let i = 0; i < panelN; i++) panels.setColorAt(i, new THREE.Color(0xffffff));
function applyFence() {
  const F = FENCE_LV[fenceLv], k = F.h / FENCE_H, pos = new THREE.Vector3(), rot = new THREE.Quaternion(), sc = new THREE.Vector3(), col = new THREE.Color(F.color || 0xffffff);
  for (let i = homeInst.p0; i < homeInst.p1; i++) { posts.getMatrixAt(i, m4); m4.decompose(pos, rot, sc); sc.y = k; pos.y = (F.h + .2) / 2; posts.setMatrixAt(i, m4.compose(pos, rot, sc)); posts.setColorAt(i, col); }
  for (let i = homeInst.q0; i < homeInst.q1; i++) { panels.getMatrixAt(i, m4); m4.decompose(pos, rot, sc); sc.y = k; pos.y = F.h / 2 + .08; panels.setMatrixAt(i, m4.compose(pos, rot, sc)); panels.setColorAt(i, fenceLv === 3 ? new THREE.Color(0x7d858f) : col); }
  posts.instanceMatrix.needsUpdate = panels.instanceMatrix.needsUpdate = true; posts.instanceColor.needsUpdate = panels.instanceColor.needsUpdate = true;
  try { homesteadStorage.setItem('xcn_fence_lv', String(fenceLv)); } catch (e) {}
}
scene.add(posts); scene.add(panels);
const homeGate = plotGates[PLOTS.indexOf(homePlot)];
function applyFenceGates() { const k = FENCE_LV[fenceLv].h / FENCE_H; homeGate.setHeight(k); HOME_GAPS.forEach(g => g.gate.setHeight(k)); }
applyFence(); applyFenceGates();
// 离自家栅栏多近（不算门口）
function nearHomeFence(pos) { const p = homePlot, c = Math.cos(p.rot), sn = Math.sin(p.rot), dx = pos.x - p.x, dz = pos.z - p.z, lx = dx * c - dz * sn, lz = dx * sn + dz * c;
  return FENCE[PLOTS.indexOf(homePlot)].some(([ax, az, bx, bz]) => { const len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len, t = (lx - ax) * ux + (lz - az) * uz; return t > .5 && t < len - .5 && Math.abs((lx - ax) * -uz + (lz - az) * ux) < 1.3; }); }
// 自家空地的栅栏挡人，但能跳过去（用户说的）；大门开着才能走过去
function plotFenceCollide(pos, pr = .45) {
  const p = homePlot, h = p.size / 2, c = Math.cos(p.rot), sn = Math.sin(p.rot), dx = pos.x - p.x, dz = pos.z - p.z;
  let lx = dx * c - dz * sn, lz = dx * sn + dz * c; if (Math.abs(lx) > h + 2 || Math.abs(lz) > h + 2 || pos.y > FENCE_LV[fenceLv].jump) return;   // 用户说：栅栏要能跳过去；升级以后更高、更难跳（石墙跳不过去）
  const segs = (homeGate.passable ? FENCE[PLOTS.indexOf(homePlot)] : FENCE[PLOTS.indexOf(homePlot)].concat([[-PLOT_GATE / 2, h, PLOT_GATE / 2, h]])).concat(HOME_GAPS.filter(gp => !gp.gate.passable).map(gp => [...gp.a, ...gp.b]));
  const ox = lx, oz = lz;
  segs.forEach(([ax, az, bx, bz]) => {
    const len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len, rx = lx - ax, rz = lz - az, t = rx * ux + rz * uz, n = rx * -uz + rz * ux;
    if (t < -pr || t > len + pr || Math.abs(n) > pr) return;
    const push = (n >= 0 ? pr : -pr) - n; lx += -uz * push; lz += ux * push;
  });
  if (lx !== ox || lz !== oz) { pos.x = p.x + lx * c + lz * sn; pos.z = p.z - lx * sn + lz * c; }
}

// 别人家 / 没人住的空地：四周的栅栏也挡人（用户说：每块地的栏杆都能穿过去 —— 以前只有自己家的挡）。能跳过去；路口的口子能走
function otherFenceCollide(pos, pr = .45) {
  if (pos.y > FENCE_LV[1].jump) return;
  visiblePlots.forEach(p => {
    const i = p.id - 1;
    if (p === homePlot) return;
    const h = p.size / 2, c = Math.cos(p.rot), sn = Math.sin(p.rot), dx = pos.x - p.x, dz = pos.z - p.z;
    let lx = dx * c - dz * sn, lz = dx * sn + dz * c; if (Math.abs(lx) > h + 2 || Math.abs(lz) > h + 2) return;
    if (Math.abs(lx) < h - 2 && Math.abs(lz) < h - 2) return;   // 在空地里面、离栅栏远：不用算
    const ox = lx, oz = lz;
    FENCE[i].forEach(([ax, az, bx, bz]) => {
      const len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len, rx = lx - ax, rz = lz - az, t = rx * ux + rz * uz, n = rx * -uz + rz * ux;
      if (t < -pr || t > len + pr || Math.abs(n) > pr) return;
      const push = (n >= 0 ? pr : -pr) - n; lx += -uz * push; lz += ux * push;
    });
    if (lx !== ox || lz !== oz) { pos.x = p.x + lx * c + lz * sn; pos.z = p.z - lx * sn + lz * c; }
  });
}

// ---------- 花 ----------
const FLOWER_COLORS = [0xff6b8a, 0xffd23f, 0xffffff, 0xb48cff, 0xff8c42, 0x6fc3ff, 0xff4d6d, 0xffb3d1];
const flowerSpots = [];
// 一簇一簇地长：先随机找簇中心，再在附近撒花
for (let c = 0; c < 900; c++) {
  const a = rnd() * Math.PI * 2, r = range(26, WR - 10), cx = Math.sin(a) * r, cz = Math.cos(a) * r;
  const color = pick(FLOWER_COLORS), n = 6 + Math.floor(rnd() * 14), spread = range(1.2, 3.2);
  for (let k = 0; k < n; k++) {
    const x = cx + range(-spread, spread), z = cz + range(-spread, spread);
    if (!blocked(x, z)) flowerSpots.push([x, z, rnd() < .85 ? color : pick(FLOWER_COLORS)]);
  }
}
// 路两边的花边
for (let k = 0; k < 2600; k++) {
  const [x, z] = LAY.roadEdge(range(.6, 1.5));
  if (!blocked(x, z, .3)) flowerSpots.push([x, z, pick(FLOWER_COLORS)]);
}
// 广场花坛里的花
for (let k = 0; k < 140; k++) { const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 3.5; flowerSpots.push([Math.sin(a) * r, Math.cos(a) * r, pick(FLOWER_COLORS), .2]); }
{
  const N = flowerSpots.length;
  const stemGeo = new THREE.CylinderGeometry(.03, .04, .55, 4).translate(0, .275, 0);
  const petalGeo = new THREE.CylinderGeometry(.22, .16, .06, 5).translate(0, .58, 0);
  const coreGeo = new THREE.SphereGeometry(.08, 6, 4).translate(0, .62, 0);
  const stem = new THREE.InstancedMesh(stemGeo, mat(0x3f9a35), N);
  const petal = new THREE.InstancedMesh(petalGeo, mat(0xffffff, { roughness: .6 }), N);
  const core = new THREE.InstancedMesh(coreGeo, mat(0xffc93c, { roughness: .6 }), N);
  const col = new THREE.Color();
  flowerSpots.forEach(([x, z, c, y = 0], i) => {
    const sc = range(.75, 1.35);
    m4.compose(v.set(x, y, z), q.setFromAxisAngle(up, rnd() * 6.28), s.set(sc, sc * range(.8, 1.3), sc));
    stem.setMatrixAt(i, m4); petal.setMatrixAt(i, m4); core.setMatrixAt(i, m4);
    petal.setColorAt(i, col.set(c));
    core.setColorAt(i, col.set(c === 0xffd23f ? 0xff8c42 : 0xffd23f));
  });
  scene.add(stem, petal, core);
}

// ---------- 草丛 ----------
const grass = (() => {
  const cells = new Map(), cell = value => Math.floor(value / 5);
  const cellKey = (x, z) => x * 4096 + z;
  const cutMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
  const regrowMs = 5 * 60 * 1000;
  let cutUntil = {};
  try { cutUntil = JSON.parse(homesteadStorage.getItem('xcn_cut_grass') || '{}') || {}; } catch {}
  const regrowth = new Map();
  const blade = a => new THREE.ConeGeometry(.09, .7, 3).translate(0, .35, 0).rotateZ(a.z).rotateX(a.x);
  const tuftGeo = mergeGeometries([blade({ z: .25, x: 0 }), blade({ z: -.3, x: .1 }), blade({ z: .05, x: -.3 }), blade({ z: -.1, x: .35 })]);
  const N = isTouch ? 9000 : 24000;
  const dailyCount = 12, daysOfGrass = 7, dayMs = DAY_SECONDS * 1000;
  const tufts = new THREE.InstancedMesh(tuftGeo, mat(0xffffff, { roughness: 1 }), N + dailyCount * daysOfGrass);
  const dailyTufts = [];
  let grassDay = -1;
  const col = new THREE.Color(); let n = 0;
  for (let k = 0; k < N * 2 && n < N; k++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * (OUTLAND_RADIUS + 6), x = Math.sin(a) * r, z = Math.cos(a) * r;
    if (outsideGrassArea(x, z)) continue;
    if (onPlot(x, z, -.3) && rnd() < .8) continue;
    if (insideGrassObstacle(x, z)) continue;
    const sc = range(.6, 1.4);
    const matrix = m4.compose(v.set(x, 0, z), q.setFromAxisAngle(up, rnd() * 6.28), s.set(sc, sc * range(.7, 1.4), sc)).clone();
    const id = Math.round(x * 100) + ':' + Math.round(z * 100);
    const tuft = { x, z, id, index: n, matrix };
    const key = cellKey(cell(x), cell(z));
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(tuft);
    if (cutUntil[id] > Date.now()) regrowth.set(tuft, cutUntil[id]);
    tufts.setMatrixAt(n, regrowth.has(tuft) ? cutMatrix : matrix);
    tufts.setColorAt(n++, col.setHSL(range(.24, .3), range(.45, .6), range(.32, .45)));
  }
  for (const id of Object.keys(cutUntil)) if (cutUntil[id] <= Date.now()) delete cutUntil[id];
  tufts.count = n; scene.add(tufts);
  function outsideGrassArea(x, z) {
    return onPath(x, z, .2) || byStream(x, z, .1) ||
      (x > MINE.x - 16 && x < MINE.x + 80 && Math.abs(z - MINE.z) < 12);
  }
  function insideGrassObstacle(x, z) {
    return inGarden(homePlot, gardenSide, x, z, .3) || inHouse(homePlot, x, z, .6) ||
      inCoop(homePlot, gardenSide, x, z, .3) || inShopArea(x, z, .5) ||
      inPasture(homePlot, PASTURES, x, z, .3) || inPond(homePlot, gardenSide, x, z, .5);
  }
  function refreshDailyGrass(now) {
    const today = Math.floor(now / dayMs);
    if (today === grassDay) return;
    grassDay = today;
    for (const tuft of dailyTufts) {
      const bucket = cells.get(tuft.cell);
      bucket.splice(bucket.indexOf(tuft), 1);
      if (!bucket.length) cells.delete(tuft.cell);
      regrowth.delete(tuft);
    }
    dailyTufts.length = 0;
    for (let day = today - daysOfGrass + 1; day <= today; day++) {
      let seed = (day + 137) >>> 0;
      const random = () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      let count = 0;
      for (let attempt = 0; count < dailyCount && attempt < 160; attempt++) {
        const angle = random() * Math.PI * 2;
        const radius = 40 + Math.sqrt(random()) * (OUTLAND_RADIUS - 53);
        const x = Math.sin(angle) * radius, z = Math.cos(angle) * radius;
        if (outsideGrassArea(x, z) || insideGrassObstacle(x, z)) continue;
        const id = `daily:${day}:${attempt}`, index = n + dailyTufts.length;
        const key = cellKey(cell(x), cell(z));
        const matrix = new THREE.Matrix4().makeTranslation(x, 0, z).scale(v.set(1.2, 1.3, 1.2));
        const tuft = { x, z, id, index, matrix, cell: key };
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(tuft);
        dailyTufts.push(tuft);
        if (cutUntil[id] > now) regrowth.set(tuft, cutUntil[id]);
        tufts.setMatrixAt(index, regrowth.has(tuft) ? cutMatrix : matrix);
        tufts.setColorAt(index, col.setHSL(.27, .54, .39));
        count++;
      }
    }
    tufts.count = n + dailyTufts.length;
    tufts.instanceMatrix.needsUpdate = true;
    tufts.instanceColor.needsUpdate = true;
  }
  refreshDailyGrass(Date.now());
  return {
    nearest(p) {
      let best = null, distance = 2.25;
      const cx = cell(p.x), cz = cell(p.z);
      for (let i = cx - 1; i <= cx + 1; i++) for (let j = cz - 1; j <= cz + 1; j++) {
        for (const tuft of cells.get(cellKey(i, j)) || []) {
          if (regrowth.has(tuft)) continue;
          const d = Math.hypot(p.x - tuft.x, p.z - tuft.z);
          if (d < distance) { best = tuft; distance = d; }
        }
      }
      return best;
    },
    cut(tuft) {
      const until = Date.now() + regrowMs;
      regrowth.set(tuft, until);
      cutUntil[tuft.id] = until;
      tufts.setMatrixAt(tuft.index, cutMatrix);
      tufts.instanceMatrix.needsUpdate = true;
      try { homesteadStorage.setItem('xcn_cut_grass', JSON.stringify(cutUntil)); } catch {}
    },
    update() {
      const now = Date.now();
      refreshDailyGrass(now);
      for (const [tuft, until] of regrowth) {
        if (until > now) continue;
        regrowth.delete(tuft);
        delete cutUntil[tuft.id];
        tufts.setMatrixAt(tuft.index, tuft.matrix);
        tufts.instanceMatrix.needsUpdate = true;
      }
    },
  };
})();

// ---------- 灌木（圆滚滚的小树丛） ----------
{
  const N = 420, bush = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), mat(0xffffff, { flatShading: true }), N * 3);
  const col = new THREE.Color(); let n = 0;
  for (let k = 0; k < N * 6 && n < N * 3; k++) {
    const a = rnd() * Math.PI * 2, r = range(28, WR - 8), x = Math.sin(a) * r, z = Math.cos(a) * r;
    if (blocked(x, z, 2)) continue;
    const base = range(.7, 1.3), hue = range(.26, .33);
    addPropCollider(x, z, base * 1.4);
    for (let j = 0; j < 3 && n < N * 3; j++) {
      const sc = base * range(.6, 1);
      bush.setMatrixAt(n, m4.compose(v.set(x + range(-.9, .9), sc * .7, z + range(-.9, .9)), q.setFromAxisAngle(up, rnd() * 6), s.set(sc, sc * .85, sc)));
      bush.setColorAt(n++, col.setHSL(hue, .5, range(.3, .4)));
    }
  }
  bush.count = n; bush.castShadow = true; bush.receiveShadow = true; scene.add(bush);
}

// ---------- 地图里的树 + 远山 ----------
const mapTrees = [];
{
  const N = 580;
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(.35, .5, 3, 6).translate(0, 1.5, 0), mat(0x8b5a2b), N);
  const crown = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(2.6, 1).translate(0, 4.6, 0), mat(0xffffff, { flatShading: true }), N);
  const crown2 = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.9, 1).translate(0, 6.6, 0), mat(0xffffff, { flatShading: true }), N);
  const col = new THREE.Color(); let n = 0;
  for (let k = 0; k < N * 4 && n < N; k++) {
    const a = rnd() * Math.PI * 2, r = n < 520 ? range(WR - 12, WR + 80) : range(45, WR - 18), x = Math.sin(a) * r, z = Math.cos(a) * r;
    if (blocked(x, z, 3)) continue;
    const sc = range(.8, 1.5);
    const tree = { x, z, active: true };
    addPropCollider(x, z, .55 * sc, () => tree.active);
    m4.compose(v.set(x, 0, z), q.setFromAxisAngle(up, rnd() * 6), s.set(sc, sc * range(.9, 1.2), sc));
    trunk.setMatrixAt(n, m4); crown.setMatrixAt(n, m4); crown2.setMatrixAt(n, m4);
    col.setHSL(range(.25, .32), .5, range(.28, .38)); crown.setColorAt(n, col); crown2.setColorAt(n, col.offsetHSL(0, 0, .05));
    const index = n++, matrix = m4.clone(), parts = [trunk, crown, crown2];
    tree.setActive = active => {
      if (tree.active === active) return;
      tree.active = active;
      const transform = active ? matrix : new THREE.Matrix4().makeScale(0, 0, 0);
      for (const mesh of parts) {
        mesh.setMatrixAt(index, transform);
        mesh.instanceMatrix.needsUpdate = true;
      }
    };
    tree.makeModel = () => {
      const group = new THREE.Group();
      matrix.decompose(group.position, group.quaternion, group.scale);
      group.position.set(0, 0, 0);
      for (const part of parts) {
        const material = part.material.clone();
        if (part.instanceColor) part.getColorAt(index, material.color);
        group.add(new THREE.Mesh(part.geometry, material));
      }
      return group;
    };
    mapTrees.push(tree);
  }
  [trunk, crown, crown2].forEach(o => { o.count = n; o.castShadow = true; o.receiveShadow = true; scene.add(o); });
  // 远处的小山包
  const hillMat = mat(0x6faf4c, { flatShading: true });
  for (let k = 0; k < 22; k++) {
    const a = k / 22 * Math.PI * 2 + range(-.1, .1), r = range(WR + 230, WR + 310), hgt = range(35, 75);
    const hill = new THREE.Mesh(new THREE.SphereGeometry(range(60, 100), 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), hillMat);
    hill.scale.y = hgt / 75; hill.position.set(Math.sin(a) * r, -2, Math.cos(a) * r); scene.add(hill);
  }
}

// ---------- 云 ----------
const clouds = []; let cloudMat = null;
{
  const cm = cloudMat = mat(0xffffff, { roughness: 1, emissive: 0xffffff, emissiveIntensity: .25 });
  for (let k = 0; k < 20; k++) {
    const cloud = new THREE.Group();
    for (let j = 0; j < 5; j++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(range(4, 7), 10, 8), cm);
      b.position.set(j * 4.5 - 9, range(-1, 2), range(-2, 2)); b.scale.y = .7; cloud.add(b);
    }
    cloud.position.set(range(-520, 520), range(90, 120), range(-520, 520));
    cloud.userData.v = range(1.2, 2.6); scene.add(cloud); clouds.push(cloud);
  }
}

// ---------- 玩家：用自己的皮肤和装饰在家园里走（和游乐园一样） ----------
const $ = id => document.getElementById(id);
// ---------- 我的菜园：先放在离出生点最近的那块空地上（以后改成在镇政府领到的那块） ----------
const garden = createGarden({ scene, plot: homePlot, side: gardenSide, daylight: () => growLight(), missionOwner: ME?.user?.id });
const house = createHouse({ scene, plot: homePlot, side: gardenSide, speed: () => garden.speed, darkness: () => darkness(), wallet: garden.wallet, notify: m => toast(m) });
garden.setGreenhouse(house.greenhouseBeds());
garden.addContainer('cabinet', house.cabinet, () => house.persist());
garden.addContainer('safe', house.safe, () => house.persist());

// 储水桶在自家菜园入口旁，开关和补水都只影响当前选中的装置。
const tankX = garden.rect.xn - gardenSide * 1.35, tankZ = garden.rect.gz - 3.4;
const tankGroup = new THREE.Group();
const [tankWorldX, tankWorldZ] = plotToWorld(homePlot, tankX, tankZ);
tankGroup.position.set(tankWorldX, 0, tankWorldZ);
scene.add(tankGroup);
const tankModels = Object.fromEntries(Object.entries(IRRIGATORS).map(([key, spec]) => {
  const model = new THREE.Group(), radius = spec.radius, height = 1.45 + radius * .35;
  const body = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * .84, height, 18, 1, true),
    mat(spec.color, { side: THREE.DoubleSide }));
  body.position.y = height / 2 + .12;
  model.add(body);
  const metal = mat(0xd4ad69);
  for (const y of [.26, height * .56, height + .12]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius * (.84 + .16 * (y / height)), .048, 7, 20), metal);
    ring.position.y = y;
    ring.rotation.x = -Math.PI / 2;
    model.add(ring);
  }
  const surface = new THREE.Mesh(new THREE.CircleGeometry(radius * .91, 18), mat(0x44abcb, { roughness: .25 }));
  surface.rotation.x = -Math.PI / 2;
  model.add(surface);
  const base = new THREE.Mesh(new THREE.BoxGeometry(radius * 2 + .3, .14, radius * 2 + .3), mat(0x969c88));
  base.position.y = .07;
  model.add(base);
  model.visible = false;
  tankGroup.add(model);
  return [key, { model, surface, height }];
}));
function showTank() {
  const active = garden.water.active;
  for (const [key, entry] of Object.entries(tankModels)) {
    entry.model.visible = active === key;
    if (active === key) {
      entry.surface.visible = garden.water.stored > 0;
      entry.surface.position.y = .18 + .91 * entry.height * garden.water.stored / tankCapacity(key);
    }
  }
}
function waterAmount(value) { return Math.round(value * 10) / 10; }
function nearTank() {
  return garden.water.active && Math.hypot(player.pos.x - tankGroup.position.x, player.pos.z - tankGroup.position.z) < 2.8;
}
function waterAction() {
  if (selItem() !== 'can') return false;
  if (byStream(player.pos.x, player.pos.z, 1.5) && player.pos.y < 1.5) {
    const neededWater = garden.water.bucket < garden.water.capacity;
    garden.water.refill();
    if (neededWater) garden.recordActivity('refill');
    renderBag(); toast('🪣 从小溪装满了水'); return true;
  }
  if (!nearTank()) return false;
  const amount = garden.water.pour();
  const message = amount > 0 ? `倒入 ${waterAmount(amount)} 份水，装置开始自动浇水。`
    : garden.water.stored >= tankCapacity(garden.water.active) ? '储水桶已满。' : '水桶空了，去小溪装水。';
  renderBag(); showTank(); toast(message); return true;
}
const stamina = createStamina();
// 🐶 宠物狗（用户定的：要非常可爱呆萌；饿了自己去狗盆吃；不饿自己玩；忠诚度高帮你看菜园）
const KENNEL_SITE = kennelSite(homePlot, gardenSide);
const dog = createDog({ scene, kennelHome: KENNEL_SITE, isNight: () => darkness() > .55, groundAt: p => Math.max(bridgeHeight(p), house.groundAt(p)), collide: p => { house.collide(p, .35); garden.collide(p, .35); plotFenceCollide(p, .35); dog.collideYard(p, .3); },
  water: { depth: riverDepthAt, side: streamSide, bank: nearestBank, bridges: bridgeHeight.paths },
  lesson: { get points() { return petStore.swimCourse; }, inPool: p => petStore.inPracticePool(p) },
  guardSpot: () => { const [x, z] = garden.gateWorld(); return { x, z }; }, homeCenter: () => ({ x: homePlot.x, z: homePlot.z }), homeR: homePlot.size * .72,
  notify: m => toast(m), canVisit: p => riverDepthAt(p) < .13 && (!weather.current.rain || underRoof(p)), onFrisbeeBack: () => {
    if (!garden.bag.add('frisbee',1)) return false;
    garden.saveVisit(); renderBag(); toast('🥏 小狗把飞盘叼回来了！'); return true;
  } });
// 🐔 鸡舍（用户说：每个玩家一开始都有一个最低级的鸡舍，只能养鸡）
const onEscape = (k, rec, x, z) => loose.add(k, rec, x, z);
const coop = createCoop({ scene, plot: homePlot, side: gardenSide, isNight: () => darkness() > .55, notify: m => toast(m), onEscape });
// 🐄🐑 牛棚、羊圈（在动物小铺买了才会盖起来）
const cows = createRanch({ scene, plot: homePlot, spot: PASTURES.cow, kind: 'cow', isNight: () => darkness() > .55, notify: m => toast(m), onEscape });
const sheep = createRanch({ scene, plot: homePlot, spot: PASTURES.sheep, kind: 'sheep', isNight: () => darkness() > .55, notify: m => toast(m), onEscape });
const pigs = createRanch({ scene, plot: homePlot, spot: PASTURES.pig, kind: 'pig', isNight: () => darkness() > .55, notify: m => toast(m), onEscape });
const ducks = createRanch({ scene, plot: homePlot, spot: PASTURES.duck, kind: 'duck', isNight: () => darkness() > .55, notify: m => toast(m), onEscape });
const RANCHES = [cows, sheep, pigs, ducks];
// 🔥 做饭：每个人空地里有个烤炉；3 级以上的房子里有灶台（花的柴少、快）
const giveCooked = (k, where) => { if (!garden.bag.add(k, 1)) garden.chest.add(k, 1); renderBag(); toast(`🍳 ${itemInfo(k).name}做好了！（在${where}）放进背包了`); };
const grill = createGrill({ scene, plot: homePlot, side: gardenSide });
const grillCook = createCooker('grill', 'xcn_cook_grill', k => giveCooked(k, '烤炉'));
const houseCook = createCooker('house', 'xcn_cook_house', k => giveCooked(k, '灶台'));
// 🐟 鱼塘（鱼、虾、螃蟹）
const pond = createPond({ scene, plot: homePlot, side: gardenSide, isNight: () => darkness() > .55, notify: m => toast(m) });
if (homesteadStorage.getItem('xcn_newbie_pond') === '1') { pond.build(); try { homesteadStorage.setItem('xcn_newbie_pond', '0'); } catch (e) {} }   // 新手一开始就有一个最低级的小池塘（用户说：每个一开始的家都有）
const nearbyPlots = visiblePlots.filter(p => p !== homePlot)
  .sort((a, b) => Math.hypot(a.x - homePlot.x, a.z - homePlot.z) - Math.hypot(b.x - homePlot.x, b.z - homePlot.z)).slice(0, 3);
const wildlifeHabitat = {
  blocked: (x, z) => visiblePlots.some(plot => Math.abs(x - plot.x) < 22 && Math.abs(z - plot.z) < 22 && inHouse(plot, x, z, .7))
    || inShopArea(x, z, .5),
  wet: (x, z) => byStream(x, z, .2) || Math.hypot(x, z) > WR - 7,
  neighbor: nearbyPlots.map(plot => plotToWorld(plot, 0, plot.size / 2 - 12)),
  town: [LAY.roads[0], ...LAY.roads.slice(1, 3)].flatMap(road => {
    const candidates = road.pts.filter((p, i) => i % 17 === 0 && Math.hypot(p.x - homePlot.x, p.z - homePlot.z) > homePlot.size * .75);
    return candidates.sort((a, b) => Math.hypot(a.x - homePlot.x, a.z - homePlot.z) - Math.hypot(b.x - homePlot.x, b.z - homePlot.z)).slice(0, 2).map(p => [p.x, p.z]);
  }),
};
const birds = createBirds({ scene, plot: homePlot, side: gardenSide, garden, habitat: wildlifeHabitat, isNight: () => darkness() > .55, notify: m => toast(m) });
const looseView = new THREE.Vector3();
const looseTownDestinations = [{ x: 8, z: -12 }, { x: -10, z: 13 }, { x: 13, z: 7 }];
const loose = createLoose({ scene, plot: homePlot, gateOpen: () => homeGate.passable, network: net.looseNetwork, groundAt: bridgeHeight,
  townPath: animal => {
    animal.townTarget ??= looseTownDestinations[Math.floor(Math.random() * looseTownDestinations.length)];
    return carePath(animal, animal.townTarget).map(p => [p.x, p.z]);
  },
  watched: animal => {
    const distance = Math.hypot(animal.x - player.pos.x, animal.z - player.pos.z);
    if (distance < 16 || neighbors.watching(animal.x, animal.z)) return true;
    looseView.set(animal.x, .7, animal.z).project(camera);
    return (overview || distance < 175) && Math.abs(looseView.x) < 1.12 && Math.abs(looseView.y) < 1.12 && looseView.z > -1 && looseView.z < 1;
  },
  isNight: () => darkness() > .55, notify: m => toast(m),
  avoid: (x, z) => inPasture(homePlot, PASTURES, x, z, 1.5) || inGarden(homePlot, gardenSide, x, z, 1) || coop.inside({ x, z }) || pond.nearSign({ x, z }) });
const bfly = createButterflies({ scene, plot: homePlot, garden, habitat: wildlifeHabitat, isNight: () => darkness() > .55 });
const KIT_OF = { cow: 'cowshed', sheep: 'sheeppen', pig: 'pigsty', duck: 'duckhouse' };
const PRODUCT = { cow: ['milk', '挤牛奶', '瓶牛奶'], sheep: ['wool', '剪羊毛', '团羊毛'], pig: ['truffle', '捡松露', '个松露'], duck: ['duckegg', '捡鸭蛋', '个鸭蛋'] };
const MEAT_NAME = { beef: '牛肉', mutton: '羊肉', pork: '猪肉', duckmeat: '鸭肉' };
// 旧地图的狗盆和木桩收回背包，狗屋由当前地块重新定位。
try { if (homesteadStorage.getItem('xcn_layout_v') !== '2') {
  if (dog.bowl) { const n = dog.takeBowl(); if (!garden.bag.add('bowl', 1)) garden.chest.add('bowl', 1); if (n) garden.chest.add('dogfood', n); }
  if (dog.chained) { dog.untie(); if (!garden.bag.add('leash', 1)) garden.chest.add('leash', 1); }
  homesteadStorage.setItem('xcn_layout_v', '2'); } } catch (e) {}
// 修 bug 补偿：之前有个版本扔飞盘会把飞盘弄丢，有狗却哪里都找不到飞盘的，还一个（只做一次）
try { if (dog.has && !dog.skills.fetch && !homesteadStorage.getItem('xcn_fris_fix1')) { if (!garden.bag.count('frisbee') && !garden.chest.count('frisbee') && !house.cabinet.count('frisbee')) { if (!garden.bag.add('frisbee', 1)) garden.chest.add('frisbee', 1); } homesteadStorage.setItem('xcn_fris_fix1', '1'); } } catch (e) {}
const STANDING_EYE_HEIGHT = 2.05;
let seated = null;
let sleeping = null, firstPerson = false, inWater = false;
// 三家店：菜鸟小卖部（小摊）；萌宠小屋、动物小铺是能走进去的大商店（用户说：老板要是人；有些做成大商店）
const SHOP_DECOR = {
  // 萌宠小屋里面：左边一个矮围栏里有两只小狗，右边狗窝、狗盆、一袋袋狗粮、飞盘；货架上一排排狗粮
  pet: (g, { add, M, BOX, CYL, SPH, W, D }) => {
    const pen = M({ color: 0xffffff });
    [[-W + .3, 0, -W + 3.2, 0], [-W + 3.2, 0, -W + 3.2, 2.9], [-W + .3, 2.9, -W + 3.2, 2.9]].forEach(([ax, az, bx, bz]) => add(BOX, pen, [(ax + bx) / 2, .35, (az + bz) / 2], [Math.abs(bx - ax) || .08, .7, Math.abs(bz - az) || .08]));
    add(BOX, M({ color: 0x9fd4ef }), [-W + 1.75, .1, 1.45], [2.8, .04, 2.8]);
    [[-W + 1.4, .9, .8], [-W + 2.4, 2, -2.2]].forEach(([x, z, r]) => { const d = buildDog(); d.root.position.set(x, .1, z); d.root.rotation.y = r; d.head.rotation.z = .3; g.add(d.root); });
    // 靠窗的洗澡盆和挂墙药箱。
    add(CYL, M({ color: 0xeef6ee }), [W - 2, .38, 2.4], [1.45, .68, 1.0]);
    add(CYL, M({ color: 0x8adbe4 }), [W - 2, .73, 2.4], [1.31, .04, .88]);
    add(BOX, M({ color: 0xfffaf0 }), [W - .18, 1.65, .9], [.28, .8, .96]);
    const cross = M({ color: 0x359d98 });
    add(BOX, cross, [W - .34, 1.65, .9], [.04, .46, .14]);
    add(BOX, cross, [W - .34, 1.65, .9], [.04, .14, .46]);
    for (let i = 0; i < 4; i++) add(BOX, M({ color: [0xc98a4a, 0xe8b04a][i % 2] }), [2.2 + (i % 2) * .5, .35 + Math.floor(i / 2) * .62, .7], [.42, .6, .3]);   // 一袋袋狗粮
    [[3.4, .9], [3.9, 1.4]].forEach(([x, z]) => add(CYL, M({ color: 0x4f9de8 }), [x, .1, z], [.28, .16, .28]));
    add(CYL, M({ color: 0xff5a4a }), [4.2, .05, 2.8], [.22, .04, .22]);
    for (let i = 0; i < 9; i++) add(BOX, M({ color: [0xff7aa8, 0x6fb7ff, 0xffd23f][i % 3] }), [-2.4 + i * .6, [.75, 1.55, 2.35][i % 3], -D + .6], [.4, .5, .25]);
    return [[-W + 1.75, 1.45, 1.5, 1.5], [2.45, .7, .55, .25], [W - 2, 2.4, 1.45, 1.0]];
  },
  // 动物小铺里面：左边小围栏里有小鸡和母鸡，右边干草堆、饲料袋；货架上一筐筐鸡蛋
  animal: (g, { add, M, BOX, CYL, SPH, W, D }) => {
    const pen = M({ color: 0x8a5a30 });
    [[-W + .3, 0, -W + 3.2, 0], [-W + 3.2, 0, -W + 3.2, 2.9], [-W + .3, 2.9, -W + 3.2, 2.9]].forEach(([ax, az, bx, bz]) => add(BOX, pen, [(ax + bx) / 2, .3, (az + bz) / 2], [Math.abs(bx - ax) || .08, .6, Math.abs(bz - az) || .08]));
    add(BOX, M({ color: 0xd8b25a }), [-W + 1.75, .09, 1.45], [2.8, .04, 2.8]);
    for (let i = 0; i < 5; i++) { const c = buildChicken(i > 1); c.root.position.set(-4.2 + (i % 3) * .9, .1, .6 + Math.floor(i / 3) * 1.2); c.root.rotation.y = i * 1.3; g.add(c.root); }
    [[3.4, 2.2], [3.4, .9], [2.2, 2.4]].forEach(([x, z]) => add(CYL, M({ color: 0xe0c050 }), [x, .45, z], [.55, 1.1, .55], [0, 0, Math.PI / 2]));
    for (let i = 0; i < 3; i++) add(BOX, M({ color: 0xf2e6c8 }), [1.6 + i * .5, .35, .4], [.42, .7, .32]);
    for (let i = 0; i < 6; i++) { add(BOX, M({ color: 0xc49766 }), [-2.2 + i * .9, [.75, 1.55][i % 2], -D + .6], [.6, .25, .3]); for (let k = 0; k < 3; k++) add(SPH, M({ color: 0xfff4e0 }), [-2.4 + i * .9 + k * .2, [.92, 1.72][i % 2], -D + .6], [.08, .1, .08]); }
    return [[-W + 1.75, 1.45, 1.5, 1.5], [3.4, 1.55, .6, 1.3], [2.2, 2.4, .6, .6], [2.1, .4, .75, .2]];
  },
};
const shops = [
  ...SHOP_SPOTS.slice(0, 3).map((s, i) => {
    const kind = ['general', 'pet', 'animal'][i], make = kind === 'general' ? createShop : createStore;
    return make({ scene, x: s.x, z: s.z, face: s.face, buildAvatar, kind, decor: SHOP_DECOR[kind] });
  }),
  createShop({ scene, ...SHOP_SPOTS[4], buildAvatar, kind: 'furniture' }),
];
const shop = shops[0];
let curShop = 'general';
// 出生在自家空地里、通往菜园的小路旁边，面朝菜园
const ROAD_SPAWN = { ...LAY.spawn };
if (metMayor) { [LAY.spawn.x, LAY.spawn.z] = garden.gateWorld(); LAY.spawn.yaw = garden.gateYaw(); }   // 新手出生在路上（用户说的）

// 菜鸟家园使用自己的农夫形象。
const me = buildAvatar('farmer');
scene.add(me.root);
scene.add(camera);
const updateHeldTools = createHeldTools(camera, me.rig);
const [benchX, benchZ] = plotToWorld(homePlot, -gardenSide * 6, homePlot.size / 2 - 8);
const outlands = createOutlands({
  scene, plot: homePlot, workbench: { x: benchX, z: benchZ }, bag: garden.bag,
  persist: garden.saveVisit, rnd, grass, mapTrees,
});
for (const [label, x, z, face] of [
  ['简易工作台', benchX, benchZ, homePlot.rot],
  ['边缘森林', 178, -297, -.5],
  ['深岩矿洞', MINE.x - 3, MINE.z + 5, -Math.PI / 2],
]) {
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.5, .75),
    mat(0xffffff, { map: boardTex(label), side: THREE.DoubleSide }));
  sign.position.set(x, 1.6, z); sign.rotation.y = face; scene.add(sign);
}
addPropCollider(benchX, benchZ, .64);
const workbenchDialog = $('workbenchDialog');
const benchUpgrade = { wood: 12, stone: 8 };
let workbenchLevel = Number(homesteadStorage.getItem('xcn_workbench_level')) === 2 ? 2 : 1;
const player = { pos: new THREE.Vector3(LAY.spawn.x, 0, LAY.spawn.z), vy: 0, ground: true, face: LAY.spawn.yaw };
const keys = {};
let overview = false, adminMapPick = false;
const isAdmin = ME?.profile?.role === 'admin';
const mapRay = new THREE.Raycaster(), mapPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0));
const mapCursor = new THREE.Vector2(), mapDestination = new THREE.Vector3();
let aiming = false, swingStart = -Infinity, lastShot = -Infinity;
let swingingTool = null;
const viewOrigin = new THREE.Vector3(), shotVector = new THREE.Vector3(), shotMuzzle = new THREE.Vector3();
function canUseHuntingGun() {
  return selItem() === HUNTING_GUN && !overview && !sleeping && !shopOpen && !chestOpen &&
    !$('nameUI').classList.contains('show') && !document.querySelector('dialog[open]');
}
function toggleHuntingAim() {
  if (canUseHuntingGun()) aiming = !aiming;
}
function fireHuntingGun() {
  if (!canUseHuntingGun() || performance.now() - lastShot < 520) return;
  if (!garden.bag.count('hunt_ammo')) return toast('子弹用完了，可以去小卖部补充。');
  lastShot = performance.now();
  const spread = aiming ? .003 : .032;
  const yaw = cam.yaw + (Math.random() - .5) * spread;
  const pitch = cam.pitch + (Math.random() - .5) * spread;
  viewOrigin.copy(player.pos).y += STANDING_EYE_HEIGHT;
  shotVector.set(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  const sideways = aiming ? .17 : .37;
  const pitchFactor = Math.cos(cam.pitch), forward = 1.5;
  shotMuzzle.set(viewOrigin.x + Math.sin(cam.yaw) * forward * pitchFactor - Math.cos(cam.yaw) * sideways,
    viewOrigin.y - Math.sin(cam.pitch) * forward - .24,
    viewOrigin.z + Math.cos(cam.yaw) * forward * pitchFactor + Math.sin(cam.yaw) * sideways);
  toast(outlands.shoot(viewOrigin, shotVector, shotMuzzle));
  renderBag();
}
const cam = { yaw: LAY.spawn.yaw, pitch: .3, dist: 13 };   // 离得远一点：整个人从头到脚都看得见   // 相机在玩家南边，看向北边的广场
addEventListener('keydown', e => {
  if (workbenchDialog.open || $('mayorVisit').open || $('powerMeter').open || $('playerGift').open || $('missionBook').open) return;
  if ($('nameUI').classList.contains('show')) return;   // 正在打狗的名字
  if (shopOpen && (e.target instanceof HTMLElement) && e.target.closest('#shopUI button, #shopUI select')) {
    if (e.code === 'Escape') closeShop();
    return;
  }
  if (e.code === 'KeyL' && !e.repeat && isAdmin) { toggleAdminMapPick(); return; }
  if (e.code === 'Escape' && adminMapPick) { closeAdminMapPick(); return; }
  if (e.code === 'KeyH' && !e.repeat) { toggleFlashlight(); return; }
  if (e.code === 'KeyQ' && !e.repeat) { toggleHuntingAim(); return; }
  if (e.code === 'Escape' && aiming) { aiming = false; return; }
  if (e.code === 'KeyY' && !e.repeat) { openPlayerGift(); return; }
  keys[e.code] = true;
  { const m = /^Digit([1-9])$/.exec(e.code); if (m && !e.repeat) select(+m[1] - 1); }   // 1~9 选第 1~9 格
  if ((e.code === 'KeyE' || e.code === 'Enter') && !e.repeat) doAction();
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (/^(Key[WASD]|Arrow)/.test(e.code)) $('hint')?.classList.add('hide');
  if (e.code === 'KeyM' && !e.repeat && !chestOpen) {
    if (adminMapPick) closeAdminMapPick();
    else overview = !overview;
  }   // M：俯瞰整个小镇
  if (e.code === 'KeyT' && !e.repeat) teleport('home');
  if (e.code === 'KeyG' && !e.repeat) teleport('plaza');
  if (e.code === 'KeyP' && !e.repeat) teleport('pet');
  if (e.code === 'KeyV' && !e.repeat) toggleView();                          // V：第一人称 / 第三人称
  if (e.code === 'KeyF' && !e.repeat && !chestOpen && !shopOpen) eatSelected();   // F：吃掉选中的菜
  if (sleeping && /^(Key[WASD]|Arrow|Space)/.test(e.code)) wakeUp();
  if (e.code === 'Escape' && chestOpen) closeChest();
  if (e.code === 'Escape' && shopOpen) closeShop();
});
addEventListener('keyup', e => keys[e.code] = false);
addEventListener('blur', () => Object.keys(keys).forEach(k => keys[k] = false));

// 拖动屏幕转视角、滚轮缩放
let drag = null;
canvas.addEventListener('pointerdown', e => { if (adminMapPick) return; drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', e => {
  if (!drag || drag.id !== e.pointerId) return;
  const sensitivity = aiming ? .48 : 1;
  cam.yaw -= (e.clientX - drag.x) * .006 * sensitivity;
  cam.pitch = THREE.MathUtils.clamp(cam.pitch + (e.clientY - drag.y) * .004 * sensitivity, -1.05, 1.1);
  drag.x = e.clientX; drag.y = e.clientY;
});
['pointerup', 'pointercancel'].forEach(ev => canvas.addEventListener(ev, () => drag = null));
canvas.addEventListener('wheel', e => { if (firstPerson) return; cam.dist = THREE.MathUtils.clamp(cam.dist + e.deltaY * .006, 9, 28); }, { passive: true });

// 触屏：摇杆 + 跳跃键
const stick = $('stick'), knob = stick.querySelector('.knob'), joy = { x: 0, y: 0, id: null };
stick.addEventListener('pointerdown', e => { joy.id = e.pointerId; stick.setPointerCapture(e.pointerId); moveJoy(e); $('hint')?.classList.add('hide'); });
stick.addEventListener('pointermove', e => { if (e.pointerId === joy.id) moveJoy(e); });
const endJoy = e => { if (e.pointerId !== joy.id) return; joy.id = null; joy.x = joy.y = 0; knob.style.transform = ''; };
stick.addEventListener('pointerup', endJoy); stick.addEventListener('pointercancel', endJoy);
function moveJoy(e) {
  const r = stick.getBoundingClientRect(), R = r.width / 2;
  let dx = e.clientX - r.left - R, dy = e.clientY - r.top - R;
  const d = Math.hypot(dx, dy); if (d > R) { dx *= R / d; dy *= R / d; }
  joy.x = dx / R; joy.y = -dy / R; knob.style.transform = `translate(${dx}px, ${dy}px)`;
}
$('jumpBtn').addEventListener('pointerdown', e => { keys.Space = true; $('jumpBtn').setPointerCapture(e.pointerId); });
['pointerup', 'pointercancel'].forEach(ev => $('jumpBtn').addEventListener(ev, () => keys.Space = false));

// ---------- 菜园操作：快捷栏选东西（按 1~9、0 或者点格子），走到田边按 E（触屏点按钮） ----------
// 快捷栏：第 1 格水壶、第 2 格手套（一直都有），后面是背包里的种子和菜
let nearBed = null, toastT = 0, sel = 0;
const TOOLS = [{ key: 'can', icon: '🪣', name: '浇水桶' }, { key: 'glove', icon: '🧤', name: '手套（抓虫子、收菜）' }];
const hotbarLen = () => TOOLS.length + garden.bag.cap;
function selItem() { if (sel < TOOLS.length) return TOOLS[sel].key; const sl = garden.bag.slots[sel - TOOLS.length]; return sl ? sl.key : null; }
function select(i) { if (i < 0 || i >= hotbarLen()) return; sel = i; renderBag(); const it = selItem(); toast(it ? (sel < TOOLS.length ? TOOLS[sel].name : itemInfo(it).name) : '空格子'); }
function toast(msg) { const el = $('toast'); el.textContent = msg; el.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 2000); }
function standUp() {
  if (!seated) return;
  player.pos.copy(seated.returnTo);
  seated = null;
}
function doAction() {
  if (workbenchDialog.open || $('mayorVisit').open || $('powerMeter').open || $('playerGift').open || $('missionBook').open) return;
  if (sleeping) return wakeUp();
  if (seated) return standUp();
  const selectedTool = selItem();
  if (!overview && !shopOpen && !chestOpen) {
    const seat = selectedTool !== 'glove' && selectedTool !== 'cut_flowers' && house.seatInFront(player.pos, player.face);
    if (seat) {
      seated = { ...seat, returnTo: player.pos.clone() };
      player.pos.set(seat.x, seat.y, seat.z);
      player.face = seat.yaw;
      cam.yaw = seat.yaw;
      player.vy = 0;
      return toast(`已坐上${seat.name}，按 E 或走动起身。`);
    }
    const message = house.furnitureAction(player.pos, player.face, selectedTool, garden.bag);
    if (message) { garden.saveVisit(); renderBag(); return toast(message); }
  }
  if (canUseHuntingGun()) return fireHuntingGun();
  if (!overview && !shopOpen && !chestOpen && SWING_TOOLS.has(selectedTool)) {
    const now = performance.now();
    if (selectedTool === 'axe' && swingingTool === 'axe' && now - swingStart < AXE_SWING_MS) return;
    swingingTool = selectedTool;
    swingStart = now;
  }
  if (!overview && !shopOpen && !chestOpen && christmas.near(player.pos)) {
    const date = christmasDate(), record = garden.christmas;
    if (visitSanta(record, date)) garden.saveVisit();
    const message = date.eve ? '记住你啦！明早看看背包，我给你留了一份礼物。'
      : date.snow && record.visited === date.year ? '圣诞快乐！礼物会送到背包，背包满了就放到家里的箱子。'
      : date.day < 24 ? '平安夜再来找我吧！我和雪橇就在这个屋顶等你。' : '圣诞快乐，明年平安夜再见！';
    return talk('🎅 圣诞老人：' + message);
  }
  if (!shopOpen && !chestOpen && dog.rescue(player.pos)) return toast('🐾 抱住小狗了，正在往岸边走！');
  if (!shopOpen && !chestOpen && gateFirst && nearGate === garden.gate) { toast(gateAct(nearGate, selItem())); return renderBag(); }
  if (!shopOpen && !chestOpen && waterAction()) return;
  if (!shopOpen && !chestOpen && streamAction(selItem())) return renderBag();
  if (!chestOpen && !shopOpen && dog.lostNear(player.pos) >= 0) {
    if (dog.recover(player.pos,garden.bag)) { garden.saveVisit(); renderBag(); toast('🥏 找回飞盘了！'); }
    else toast('背包满了，腾出位置再捡。');
    return;
  }
  if (!shopOpen && !chestOpen && nearShop?.kind === 'pet') return openShop('pet');
  if (!shopOpen && !chestOpen && mayorAction()) return renderBag();
  if (!overview && !shopOpen && !chestOpen && outlandsAction()) return;
  if (!shopOpen && !chestOpen && stealAction()) return renderBag();
  if (!shopOpen && !chestOpen && cookAction()) return renderBag();
  if (!shopOpen && !chestOpen && dogAction()) return renderBag();
  if (!shopOpen && !chestOpen && gateFirst) { toast(gateAct(nearGate, selItem())); return renderBag(); }
  if (!shopOpen && !chestOpen && !nearBed && birdAction()) return renderBag();
  if (!shopOpen && !chestOpen && !nearBed && looseAction()) return renderBag();
  if (!shopOpen && !chestOpen && !nearBed && coopAction()) return renderBag();
  if (!shopOpen && !chestOpen && !nearBed && ranchAction()) return renderBag();
  if (!shopOpen && !chestOpen && !nearBed && pondAction()) return renderBag();
  if (shopOpen) return closeShop();
  if (chestOpen) return closeChest();
  if (!nearBed && nearShop) return openShop(nearShop.kind);
  if (!nearBed && nearGate) { toast(gateAct(nearGate, selItem())); return renderBag(); }
  if (!nearBed && nearVisitorDoor) return openNeighborDoor(nearVisitorDoor);
  if (!nearBed && nearHouse) {
    const r = house.act(nearHouse, selItem(), garden.bag);
    if (r?.doorChanged && metMayor) publishMe();
    if (r && r.power) return openPowerMeter();
    if (r && r.open) return openChest(r.open);
    if (r && r.sleep) return goSleep(r.sleep);
    if (r && r.msg) toast(r.msg);
    return renderBag();
  }
  if (!nearBed && nearBox) return openChest('chest');
  if (!nearBed) return eatSelected();
  const r = garden.useItem(nearBed, selItem());
  if (r && r.msg) toast(r.msg);
  if (r && r.ok !== false && !/没有|不能|🔒|满了/.test(r.msg || '')) stamina.use('work');
  renderBag();
}
$('actBtn').addEventListener('click', () => doAction());
$('huntAim').onclick = toggleHuntingAim;
$('huntFire').onclick = fireHuntingGun;
$('swingTool').onclick = doAction;
function renderWorkbench() {
  const label = item => itemInfo(item).name;
  $('workbenchTitle').textContent = workbenchLevel === 2 ? '二级工作台' : '简易工作台';
  $('workbenchUpgrade').hidden = workbenchLevel === 2;
  const recipes = workbenchLevel === 2 ? { ...TOOL_RECIPES, ...FURNITURE_RECIPES } : TOOL_RECIPES;
  $('workbenchRecipes').replaceChildren(...Object.entries(recipes).map(([tool, ingredients]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = `${itemInfo(tool).icon} 合成${label(tool)} · ` +
      Object.entries(ingredients).map(([item, count]) => `${label(item)} ${garden.bag.count(item)} / ${count}`).join('、');
    button.onclick = () => {
      if (!workbenchDialog.open || !outlands.benchNear(player.pos)) return;
      const result = craftTool(garden.bag, tool, workbenchLevel);
      $('workbenchStatus').textContent = result === 'crafted' ? `已合成${label(tool)}。`
        : result === 'materials' ? '背包里的材料不够。' : '背包放不下，请先腾出一格。';
      if (result === 'crafted') {
        garden.saveVisit();
        renderBag();
        renderWorkbench();
      }
    };
    return button;
  }));
}
function upgradeWorkbench() {
  if (workbenchLevel === 2) return false;
  homesteadStorage.setItem('xcn_workbench_level', '2');
  workbenchLevel = 2;
  $('dbgWorkbench').disabled = true;
  $('dbgWorkbench').textContent = '工作台已是二级';
  renderWorkbench();
  $('workbenchStatus').textContent = '已解锁家具和装饰品，包括木椅与木长凳。';
  return true;
}
$('workbenchUpgrade').onclick = () => {
  if (!workbenchDialog.open || !outlands.benchNear(player.pos) || workbenchLevel !== 1) return;
  const materials = Object.entries(benchUpgrade);
  if (materials.some(([key, count]) => garden.bag.count(key) < count)) {
    $('workbenchStatus').textContent = '升级需要背包里有 12 个木头和 8 个石头。';
    return;
  }
  for (const [key, count] of materials) garden.bag.take(key, count);
  upgradeWorkbench();
  garden.saveVisit();
  renderBag();
};
function outlandsAction() {
  const result = outlands.act(player.pos, selItem());
  if (!result) return false;
  if (result.bench) {
    for (const key of Object.keys(keys)) keys[key] = false;
    $('workbenchStatus').textContent = '';
    renderWorkbench();
    workbenchDialog.showModal();
  } else {
    if (result.worked) stamina.use('work');
    toast(result.item ? `获得 ${result.amount} 个${itemInfo(result.item).name}。` : result.message);
    renderBag();
  }
  return true;
}
function toggleFlashlight() {
  if (!garden.bag.count('flashlight')) return;
  const enabled = outlands.toggleLight();
  $('flashlightBtn').setAttribute('aria-pressed', String(enabled));
  $('flashlightBtn').textContent = enabled ? '🔦 关手电筒 · H' : '🔦 开手电筒 · H';
  toast(enabled ? '🔦 手电筒已打开' : '🔦 手电筒已关闭');
}
$('flashlightBtn').onclick = toggleFlashlight;
// 快捷栏
// 生的和熟的看起来不一样（用户说）：熟的焦黄色、冒热气 ♨️；生的淡一点、标个“生”
const itemIconMarkup = (key, icon) => key === 'hoe' ? '<span class="hoe-icon" aria-hidden="true"></span>' : icon;
const foodLook = k => COOKED_FOOD[k] ? ' cooked' : RECIPES[k] ? ' raw' : '';
function renderBag() {
  const b = garden.bag, cells = [];
  const num = i => `<u>${i + 1}</u>`;
  TOOLS.forEach((t, i) => cells.push(`<div class="slot tool${sel === i ? ' on' : ''}" data-i="${i}" title="${t.name}">${num(i)}<span class="veg">${t.icon}</span>${t.key === 'can' ? `<i>${waterAmount(garden.water.bucket)}/${garden.water.capacity}</i>` : ''}</div>`));
  for (let k = 0; k < b.cap; k++) { const i = k + TOOLS.length, sl = b.slots[k], on = sel === i ? ' on' : '';
    if (!sl) { cells.push(`<div class="slot${on}" data-i="${i}">${num(i)}</div>`); continue; }
    const it = itemInfo(sl.key); cells.push(it.seed
      ? `<div class="slot seed${on}" data-i="${i}" title="${it.name}">${num(i)}<span class="pk"><b>${it.sub}</b></span><i>${sl.n}</i></div>`     // 种子：一个个小纸袋
      : `<div class="slot${on}${foodLook(sl.key)}" data-i="${i}" title="${it.name}">${num(i)}<span class="veg">${itemIconMarkup(sl.key, it.icon)}</span><i>${sl.n}</i></div>`);   // 收获的菜：大大的菜
  }
  $('bag').innerHTML = cells.join('');
}
$('bag').addEventListener('pointerdown', e => { if (chestOpen) return; const c = e.target.closest('.slot'); if (c) { e.preventDefault(); select(+c.dataset.i); } });

// ---------- 🐔 鸡舍：收鸡蛋、往食槽加饲料、摸摸小鸡、升级 ----------
let killT = 0, killB = null;
// 拆养动物的地方（用户说：养动物的东西都要能拆）：拿着手套在门口按两次 E
let demoT = 0, demoWhat = null;
const demoLabel = (what, name, n) => demoT > performance.now() && demoWhat === what ? { label: `⚠️ 再按一次 E：确定拆掉${name}`, sub: n ? `里面的 ${n} 只动物也会一起没有！` : '拆掉就没有了', can: true } : { label: `🔨 拆掉${name}`, sub: n ? `⚠️ 里面还有 ${n} 只动物，拆了它们也没有了` : '拆掉以后可以在动物小铺再买', can: true };
function tryDemolish(what, name, n, doIt) {
  if (!(demoT > performance.now() && demoWhat === what)) { demoT = performance.now() + 3000; demoWhat = what; toast(n ? `⚠️ 里面还有 ${n} 只动物！3 秒内再按一次 E 确定拆掉` : '⚠️ 3 秒内再按一次 E 确定拆掉'); return true; }
  demoT = 0; doIt(); toast(`🔨 ${name}拆掉了`); return true;
}
function coopPrompt(it) {
  if (coop.nearSign(player.pos)) return it === 'coopkit' ? { label: '🐔 在这里盖鸡舍', sub: '这块地就是专门盖鸡舍的地方', can: true } : { label: '🐔 这里是盖鸡舍的地方', sub: '去动物小铺买鸡舍（40 菜币），放进背包，再到这里按 E 盖', can: false };
  if (it === 'glove' && coop.nearCoop(player.pos)) return demoLabel('coop', '鸡舍', coop.count);
  if (coop.nearNest(player.pos)) {
    const n = coop.eggs + coop.gold;
    return n ? { label: `🥚 收鸡蛋（${coop.eggs} 个${coop.gold ? ` + 🌟 金蛋 ${coop.gold} 个` : ''}）`, sub: `鸡蛋能卖钱，也能吃（体力 +8）`, can: true } : { label: '🥚 鸡蛋窝', sub: coop.hungry ? '鸡饿着就不下蛋 —— 往食槽里加饲料' : '还没有蛋，过一会儿再来', can: false };
  }
  if (coop.nearTrough(player.pos)) {
    if (coop.canFeed(it)) return coop.feed >= coop.FEED_MAX ? { label: '🌾 食槽满了', sub: `${coop.feed} / ${coop.FEED_MAX} 份`, can: false } : { label: `🌾 把${itemInfo(it).name}倒进食槽`, sub: `现在 ${coop.feed} / ${coop.FEED_MAX} 份 · 鸡饿了自己来吃`, can: true };
    return { label: `🌾 食槽：${coop.feed} / ${coop.FEED_MAX} 份`, sub: '选中 鸡饲料 / 玉米 / 种子 按 E 倒进去', can: false };
  }
  const b = coop.nearChicken(player.pos);
  if (b && it === 'knife') return { label: killT > performance.now() && killB === b ? '⚠️ 再按一次 E：确定杀掉' : (b.baby ? '🔪 杀小鸡（得到 1 块鸡肉）' : '🔪 杀鸡（得到 2 块鸡肉）'), sub: '杀掉就没有了 · 鸡肉能吃（体力 +15）也能卖', can: true };
  if (b) return { label: b.baby ? '🐣 摸摸小鸡' : '🐔 摸摸母鸡', sub: b.baby ? '小鸡 20 分钟长成母鸡' : '吃饱了才会下蛋', can: true };
  if (coop.nearCoop(player.pos)) { const nx = coop.nextLevel();
    return nx ? { label: `🐔 ${coop.name} · ${coop.count} / ${coop.cap} 只`, sub: `去镇政府找镇长升级，升级后能住 ${nx.cap} 只`, can: false }
              : { label: `🐔 ${coop.name}（最高级）`, sub: `住了 ${coop.count} / ${coop.cap} 只 · 偶尔下金蛋 🌟`, can: false }; }
  return null;
}
function coopAction() {
  const it = selItem();
  if (coop.nearSign(player.pos) && it === 'coopkit') { garden.bag.take('coopkit'); coop.rebuild(); toast('🐔 鸡舍盖好了！'); return true; }
  if (it === 'glove' && coop.nearCoop(player.pos)) return tryDemolish('coop', '鸡舍', coop.count, () => coop.demolish());
  if (coop.nearNest(player.pos)) {
    const { n, g } = coop.collectEggs(); if (!n && !g) return false;
    let back = 0, backG = 0;
    for (let i = 0; i < n; i++) if (!garden.bag.add('egg', 1)) back++;
    for (let i = 0; i < g; i++) if (!garden.bag.add('goldegg', 1)) backG++;
    if (back || backG) coop.putBackEggs(back, backG);
    toast(back + backG ? `🎒 背包满了，只拿了 ${n - back + g - backG} 个蛋` : `🥚 收了 ${n} 个鸡蛋${g ? `、🌟 ${g} 个金蛋！` : ''}`); stamina.use('work'); return true;
  }
  if (coop.nearTrough(player.pos) && coop.canFeed(it)) { const v = coop.addFeed(it); if (v < 0) { toast('🌾 食槽装不下了'); return true; } garden.bag.take(it); toast(`🌾 倒进食槽了（${coop.feed} / ${coop.FEED_MAX} 份）`); return true; }
  const b = coop.nearChicken(player.pos);
  if (b && it === 'knife') {   // 杀鸡：按两次 E 确认（免得按错）
    if (!(killT > performance.now() && killB === b)) { killT = performance.now() + 3000; killB = b; toast('⚠️ 3 秒内再按一次 E 确定杀掉'); return true; }
    killT = 0; const meat = coop.kill(b); let got = 0; for (let i = 0; i < meat; i++) if (garden.bag.add('chicken_meat', 1) || garden.chest.add('chicken_meat', 1)) got++;
    toast(`🍗 得到 ${got} 块鸡肉`); stamina.use('work'); return true; }
  if (b) { coop.pet(b); toast(b.baby ? '🐣 叽叽叽～' : '🐔 咯咯哒～'); return true; }
  return false;
}
// ---------- 🐄🐑 牛棚、羊圈：挤奶、剪羊毛、喂草料、摸摸、杀、升级 ----------
function ranchPrompt(it) {
  for (const r of RANCHES) {
    const K = r.K, ic = r.look.icon;
    if (r.nearSign(player.pos)) return it === KIT_OF[r.kind] ? { label: `${ic} 在这里盖${K.home[1]}`, sub: '这块地就是专门盖它的地方', can: true } : { label: `${ic} 这里是盖${K.home[1].slice(1)}的地方`, sub: `去动物小铺买${K.home[1].slice(1)}，放进背包，再到这里按 E 盖`, can: false };
    if (!r.built) continue;
    if (it === 'glove' && r.nearHome(player.pos)) return demoLabel(r.kind, r.homeName, r.count);
    const b = r.nearAnimal(player.pos);
    if (b) { const a = r.info(b), nm = b.baby ? K.baby : K.name, [prod, verb] = PRODUCT[r.kind];
      if (it === 'knife' && !a.remote && !a.shared && !a.pending) return { label: killT > performance.now() && killB === b ? '⚠️ 再按一次 E：确定杀掉' : `🔪 杀${nm}（得到 ${b.baby ? K.meatN[1] : K.meatN[0]} 块${MEAT_NAME[K.meat]}）`, sub: '杀掉就没有了', can: true };
      if (r.kind === 'pig' && r.dirt(b) > .15) { if (it === 'can') return { label: `🚿 给${nm}洗澡`, sub: '在泥坑里玩脏了 · 太脏的话拱松露会慢一点', can: true }; if (!(a && a.ready)) return { label: `🐷 ${nm}身上好脏`, sub: '选中 🪣 水壶按 E 给它洗澡', can: false }; }
      if (a && a.ready) { if (r.kind !== 'sheep') return { label: `${r.look.prod} ${verb}`, sub: `${itemInfo(prod).name}能卖钱`, can: true };
        return it === 'shears' ? { label: '✂️ 剪羊毛（2 团）', sub: '剪完以后会慢慢再长出来', can: true } : { label: '🧶 羊毛长满了', sub: '选中 ✂️ 剪刀按 E 剪羊毛', can: false }; }
      return { label: `${ic} 摸摸${nm}`, sub: b.baby ? `${K.grow} 分钟长大` : a && a.full < 20 ? '饿了 —— 往食槽里加吃的' : '吃饱了才会有收获', can: true }; }
    if (r.nearTrough(player.pos)) return r.canFeed(it) ? (r.feed >= r.FEED_MAX ? { label: '🌿 食槽满了', sub: '', can: false } : { label: `🌿 把${itemInfo(it).name}倒进食槽`, sub: `现在 ${r.feed} / ${r.FEED_MAX} 份`, can: true })
      : { label: `🌿 食槽：${r.feed} / ${r.FEED_MAX} 份`, sub: { cow: '草料 / 生菜 / 胡萝卜 / 玉米', sheep: '草料 / 生菜 / 胡萝卜 / 玉米', pig: '草料 / 土豆 / 南瓜 / 胡萝卜 / 玉米 / 生菜', duck: '鸡饲料 / 生菜 / 玉米 / 种子' }[r.kind] + ' 选中按 E 倒进去', can: false };
    if (r.nearHome(player.pos)) { const nx = r.next();
      return nx ? { label: `${ic} ${r.homeName} · ${r.count} / ${r.cap} 只`, sub: `去镇政府找镇长升级，升级后能住 ${nx.cap} 只`, can: false }
                : { label: `${ic} ${r.homeName}（最高级）`, sub: `住了 ${r.count} / ${r.cap}`, can: false }; }
  }
  return null;
}
function ranchAction() {
  const it = selItem();
  for (const r of RANCHES) {
    if (r.nearSign(player.pos) && it === KIT_OF[r.kind]) { garden.bag.take(it); r.build(); toast(`${r.look.icon} ${r.homeName}盖好了！去动物小铺买${r.K.baby}吧`); return true; }
    if (!r.built) continue;
    if (it === 'glove' && r.nearHome(player.pos)) return tryDemolish(r.kind, r.homeName, r.count, () => r.demolish());
    const K = r.K, b = r.nearAnimal(player.pos);
    if (b) { const a = r.info(b);
      if (it === 'knife') {
        if (!(killT > performance.now() && killB === b)) { killT = performance.now() + 3000; killB = b; toast('⚠️ 3 秒内再按一次 E 确定杀掉'); return true; }
        killT = 0; const n = r.kill(b); let got = 0; for (let i = 0; i < n; i++) if (garden.bag.add(K.meat, 1) || garden.chest.add(K.meat, 1)) got++;
        toast(`${itemInfo(K.meat).icon} 得到 ${got} 块${MEAT_NAME[K.meat]}`); stamina.use('work'); return true; }
      if (r.kind === 'pig' && it === 'can' && r.dirt(b) > .15) { if (!garden.water.spend()) { toast('🪣 水桶空了，去小溪装水。'); return true; } r.wash(b); toast(`🚿 给${b.baby ? K.baby : K.name}洗干净了！哼哼～`); stamina.use('work'); return true; }
      if (a && a.ready && (r.kind !== 'sheep' || it === 'shears')) { const n = r.harvest(b), [prod, verb, unit] = PRODUCT[r.kind]; let got = 0; for (let i = 0; i < n; i++) if (garden.bag.add(prod, 1) || garden.chest.add(prod, 1)) got++;
        toast(`${r.look.prod} ${verb}：得到 ${got} ${unit}`); stamina.use('work'); return true; }
      if (a && a.ready) return false;
      r.pet(b); toast(K.sound); return true; }
    if (r.nearTrough(player.pos) && r.canFeed(it)) { const v = r.addFeed(it); if (v < 0) { toast('🌿 食槽装不下了'); return true; } garden.bag.take(it); toast(`🌿 倒进食槽了（${r.feed} / ${r.FEED_MAX} 份）`); return true; }
  }
  return false;
}
// ---------- 🔥 做饭：在烤炉 / 灶台旁边，选中生的东西按 E 放上去烤；选中木头、煤按 E 加柴 ----------
function nearCooker() {
  if (grill.near(player.pos)) return grillCook;
  if (nearHouse && nearHouse.kind === 'stove') return houseCook;
  return null;
}
function cookPrompt(it) {
  const c = nearCooker(); if (!c) return null; const S = c.S;
  if (c.busy) return { label: `🔥 正在${S.name === '烤炉' ? '烤' : '煮'}：${itemInfo(RECIPES[c.busy.raw]).name}`, sub: `还要 ${Math.ceil(c.left())} 秒 · 做好了自动放进背包`, can: false };
  if (FUEL[it]) return { label: `${itemInfo(it).icon} 加柴（${itemInfo(it).name}算 ${FUEL[it]} 份）`, sub: `${S.name}里现在有 ${c.fuel} 份柴`, can: true };
  if (RECIPES[it]) { const have = c.fuel + garden.bag.count('wood') * FUEL.wood + garden.bag.count('coal') * FUEL.coal;
    return have >= S.fuel ? { label: `🍳 把${itemInfo(it).name}放上去 → ${itemInfo(RECIPES[it]).name}`, sub: `用 ${S.fuel} 份柴、${S.time} 秒${c.kind === 'house' ? '（房子里的灶台，省柴又快）' : ''}`, can: true }
                          : { label: `🍳 柴不够`, sub: `${S.name}要 ${S.fuel} 份柴：去小卖部买木头或者煤`, can: false }; }
  return { label: `🔥 ${S.name}：有 ${c.fuel} 份柴`, sub: '选中生肉、生鱼、生虾、鸡蛋、土豆、玉米按 E 烧熟 · 选中木头 / 煤按 E 加柴', can: false };
}
function cookAction() {
  const c = nearCooker(); if (!c) return false; const it = selItem();
  if (c.busy) { toast(`🔥 还在做，再等 ${Math.ceil(c.left())} 秒`); return true; }
  if (FUEL[it]) { if (!c.addFuel(it)) { toast('柴够多了'); return true; } garden.bag.take(it); toast(`${itemInfo(it).icon} 加了柴（现在 ${c.fuel} 份）`); return true; }
  if (!RECIPES[it]) return false;
  // 柴不够：自动从背包里拿木头、煤
  while (c.fuel < c.S.fuel) { const f = garden.bag.count('wood') ? 'wood' : garden.bag.count('coal') ? 'coal' : null; if (!f) break; garden.bag.take(f); c.addFuel(f); }
  if (c.fuel < c.S.fuel) { toast(`柴不够：要 ${c.S.fuel} 份，去小卖部买木头或者煤`); return true; }
  garden.bag.take(it); c.start(it); toast(`🔥 开始做${itemInfo(RECIPES[it]).name}（${c.S.time} 秒）`); stamina.use('work'); return true;
}
// ---------- 🐟 鱼塘：挖鱼塘、撒鱼食、用渔网捞、升级、拆 ----------
function fencePrompt() {
  if (nearGate) return null;
  if (nearHomeFence(player.pos)) {
    const current = FENCE_LV[fenceLv];
    return { label: `🧱 宅地围栏 · ${current.name}`, sub: FENCE_LV[fenceLv + 1] ? '去镇政府找镇长加高围栏' : '已达最高级', can: false };
  }
  const enclosure = enclosures().find(entry => entry.nearFence(player.pos));
  if (!enclosure) return null;
  const level = enclosure.fenceLv;
  return { label: `🧱 ${enclosure.fenceName} · ${PEN_FENCE[level].name}`, sub: PEN_FENCE[level + 1] ? '去镇政府找镇长加高围栏' : '已达最高级', can: false };
}
const enclosures = () => [garden, coop, ...RANCHES];



// ---------- 🏛️ 镇长（用户说：新手先站在路上，路牌告诉你镇长在哪；找到镇长，他随便分一块没人住的空地给你，里面有最低级的菜园、鸡舍、房子） ----------
function boardTex(text, w = 256, h = 96, bg = '#f2e1bd', fg = '#5a3a1a', font = 'bold 40px sans-serif') { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, w, h); x.fillStyle = fg; x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, w / 2, h / 2); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
// 镇政府：广场外面草坪上的一栋房子，镇长站在里面的柜台后面（用户说：镇长要有一个房子，不一定在市中心）
const HALL_SPOT = SHOP_SPOTS[3];
const hall = createStore({ scene, x: HALL_SPOT.x, z: HALL_SPOT.z, face: HALL_SPOT.face, buildAvatar, kind: 'hall', decor: (g, { add, M, BOX, CYL, W, D }) => {
  const pole = add(CYL, M({ color: 0xdddddd, metalness: .5 }), [-W - 1.2, 2.5, D - .5], [.06, 5, .06]);
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.4, .85), new THREE.MeshStandardMaterial({ map: boardTex('菜鸟小镇', 256, 160, '#e8473e', '#ffffff', 'bold 46px sans-serif'), side: THREE.DoubleSide })); flag.position.set(-W - .48, 4.5, D - .5); g.add(flag);
  [-1, 1].forEach(s => add(CYL, M({ color: 0xffffff }), [s * 2.2, 1.7, D + .35], [.18, 3.4, .18]));   // 门口两根白柱子
  return []; } });
const christmas = createChristmas(scene, HALL_SPOT, streetlightPositions);
const MAYOR = (() => { const [x, z] = hall.door(); return { x, z }; })();
const mayor = { near: p => hall.near(p), update: dt => hall.update(dt, player.pos) };
addPropCollider(...(() => { const [x, z] = (() => { const c = Math.cos(HALL_SPOT.face), s2 = Math.sin(HALL_SPOT.face), lx = -5 - 1.2, lz = 4 - .5; return [HALL_SPOT.x + lx * c + lz * s2, HALL_SPOT.z - lx * s2 + lz * c]; })(); return [x, z, .2]; })());
// 出生的路边：一块路牌，告诉你镇长在广场
if (!metMayor) { const g = new THREE.Group(); const a = Math.atan2(-ROAD_SPAWN.x, -ROAD_SPAWN.z), sx = ROAD_SPAWN.x + Math.sin(a + Math.PI / 2) * 3.2, sz = ROAD_SPAWN.z + Math.cos(a + Math.PI / 2) * 3.2; g.position.set(sx, 0, sz); g.rotation.y = a + Math.PI; scene.add(g);
  const p = new THREE.Mesh(new THREE.BoxGeometry(.1, 2, .1), mat(0x9a6a3c)); p.position.y = 1; g.add(p);
  const b = new THREE.Mesh(new THREE.BoxGeometry(1.8, .6, .05), new THREE.MeshStandardMaterial({ map: boardTex('🏛️ 镇政府在广场旁边', 384, 128, '#f2e1bd', '#5a3a1a', 'bold 40px sans-serif') })); b.position.y = 1.8; g.add(b); addPropCollider(sx, sz, .2); }
let guideHome = homesteadStorage.getItem('xcn_guide_home') === '1';
if (!metMayor) homeGate.setLock(true);   // 还没找镇长：自己的空地大门先锁着
function talk(msg, sec = 7) { const el = $('talk'); el.innerHTML = msg; el.classList.add('show'); clearTimeout(talk.t); talk.t = setTimeout(() => el.classList.remove('show'), sec * 1000); }
$('talk').onclick = () => $('talk').classList.remove('show');
function dirWord(x, z) { const d = Math.hypot(x - MAYOR.x, z - MAYOR.z); return `离这里大约 ${Math.round(d / 10) * 10} 米`; }
const villageDay = () => Math.floor(Date.now() / (DAY_SECONDS * 1000));
const coinGiftKey = '@gold';
const mayorHistory = [];
let sendingChat = false, sendingGift = false, giftMenuDay;

function logMayorLine(role, content) {
  const row = document.createElement('p');
  row.textContent = (role === 'user' ? '你：' : '村长：') + content;
  const log = $('mayorChatLog');
  log.append(row);
  if (log.children.length > 30) log.firstElementChild.remove();
  log.scrollTop = log.scrollHeight;
  mayorHistory.push({ role, content });
  if (mayorHistory.length > 12) mayorHistory.shift();
}

function updateGiftButton() {
  const gold = $('mayorGift').value === coinGiftKey;
  $('mayorCoins').hidden = !gold;
  const amount = $('mayorCoins').valueAsNumber;
  const valid = Number.isInteger(amount) && amount > 0 && amount <= 2147483647;
  $('mayorGive').disabled = sendingGift || !$('mayorGift').value || (gold && !valid);
  $('mayorGive').textContent = gold && valid ? '送 ' + amount + ' 金币' : '送出一份';
}
function renderMayorErrand(day) {
  const state = garden.mayorFriendship;
  const errand = mayorErrand(state, day);
  const detail = $('mayorErrandDetail'), button = $('mayorErrandAction');
  button.hidden = !errand;
  if (!errand) {
    detail.textContent = '今天的委托已完成。下个村庄日再来看看吧！';
    return;
  }
  const accepted = state.errandDay != null;
  const carried = garden.bag.count(errand.crop);
  detail.textContent = `村里的厨房需要 ${errand.count} 个${itemInfo(errand.crop).name}，送来可领 ${errand.reward} 菜币。`
    + (accepted ? ` 背包进度 ${Math.min(carried, errand.count)}/${errand.count}` : '');
  button.disabled = accepted && carried < errand.count;
  button.textContent = accepted ? '交付蔬菜' : '接下委托';
}

function refreshVisit() {
  const state = garden.mayorFriendship;
  giftMenuDay = villageDay();
  $('mayorBond').textContent = state.points >= 8 ? '交情 · 老朋友' : state.points >= 3 ? '交情 · 熟人' : '交情 · 初识';
  const menu = $('mayorGift'), previous = menu.value;
  menu.replaceChildren();
  if (state.giftDay === giftMenuDay) {
    menu.add(new Option('今天已送过礼物', ''));
  } else {
    for (const key of new Set(garden.bag.slots.filter(Boolean).map(slot => slot.key))) {
      if (!canGiveMayorItem(key)) continue;
      menu.add(new Option(itemInfo(key).name + ' × ' + garden.bag.count(key), key));
    }
    menu.add(new Option('🪙 网站金币', coinGiftKey));
    if ([...menu.options].some(o => o.value === previous)) menu.value = previous;
  }
  const pending = state.coinAttempt;
  if (pending && pending.user === ME.user.id) {
    menu.value = coinGiftKey;
    $('mayorCoins').value = pending.amount;
  }
  menu.disabled = sendingGift || !menu.value || pending?.user === ME.user.id;
  $('mayorCoins').disabled = sendingGift || pending?.user === ME.user.id;
  updateGiftButton();
  renderMayorErrand(giftMenuDay);
}

$('mayorErrandAction').onclick = () => {
  if (!$('mayorVisit').open || !mayor.near(player.pos)) return;
  const state = garden.mayorFriendship, day = villageDay();
  const errand = mayorErrand(state, day);
  const result = doMayorErrand({ state, day, bag: garden.bag, wallet: garden.wallet });
  if (result === 'accepted') {
    garden.saveVisit();
    logMayorLine('assistant', '谢谢你帮忙！收齐了带到镇政府来找我。');
  } else if (result === 'delivered') {
    logMayorLine('assistant', `这些菜够厨房用啦！这是答应给你的 ${errand.reward} 菜币。`);
    renderBag();
    renderMoney();
  }
  refreshVisit();
};

function finishVisit(day, gift, takeGift) {
  const result = visitMayor({ state: garden.mayorFriendship, bag: garden.bag, chest: garden.chest, day, gift, takeGift });
  if (result.accepted && gift === 'cagebird') birds.soldCaged(1);
  garden.saveVisit();
  let reply = result.message || '';
  if (result.seed) reply += ' 我留了两包' + itemInfo(result.seed).name + '给你，放进' + result.destination + '啦。';
  renderBag();
  refreshVisit();
  return { accepted: result.accepted, reply: reply.trim() };
}

$('mayorChat').onsubmit = async event => {
  event.preventDefault();
  const input = $('mayorText'), message = input.value.trim();
  if (!message || sendingChat) return;
  sendingChat = true;
  $('mayorSend').disabled = true;
  const messages = [
    { role: 'system', content: '你是儿童农场游戏菜鸟家园的村长。用亲切简短的中文直接回应玩家刚打的字，记住近期对话。可以聊生活、虚构故事和种菜。种菜时在快捷栏选种子，到空田按 E 播种，选浇水桶按 E 浇水，空桶可以去地图上的村西小河装满，小萝卜水分充足时约五分钟成熟。不要编造施肥、翻地等游戏没有的操作，土湿时不用浇水，西北角的萌宠小屋能洗澡治病。礼物要玩家通过赠礼按钮实际交付。家门钥匙是玩家自己的，村长不会收。不要索取个人信息，不要声称已经发放物品或修改游戏。' },
    ...mayorHistory.slice(-10), { role: 'user', content: message },
  ];
  logMayorLine('user', message);
  input.value = '';
  $('mayorReply').textContent = '村长想了想……';
  try {
    const { data, error } = await getSupabase().functions.invoke('ai-game-generator', { body: { messages } });
    if (error || !data?.content?.trim()) throw new Error('chat_failed');
    const { reply } = finishVisit(villageDay());
    logMayorLine('assistant', data.content.trim() + (reply ? ' ' + reply : ''));
    $('mayorReply').textContent = '';
  } catch {
    if (!input.value) input.value = message;
    $('mayorReply').textContent = '这句话没收到答复，可以再发一次。';
  } finally {
    sendingChat = false;
    $('mayorSend').disabled = false;
  }
};
$('mayorGift').onchange = updateGiftButton;
$('mayorCoins').oninput = updateGiftButton;
$('mayorGive').onclick = async () => {
  const gift = $('mayorGift').value, state = garden.mayorFriendship;
  if (sendingGift || !gift || state.giftDay === villageDay()) return;
  if (!canGiveMayorItem(gift)) {
    $('mayorReply').textContent = '家门钥匙要自己留着，镇长不会收。';
    refreshVisit();
    return;
  }
  sendingGift = true;
  try {
    let name, day = villageDay(), takeGift;
    if (gift === coinGiftKey) {
      const amount = $('mayorCoins').valueAsNumber;
      if (!Number.isInteger(amount) || amount < 1 || amount > 2147483647) return;
      if (state.coinAttempt?.user !== ME.user.id) state.coinAttempt = { user: ME.user.id, day, amount };
      garden.saveVisit();
      refreshVisit();
      const attempt = state.coinAttempt;
      const { data, error } = await getSupabase().rpc('gift_mayor_coins', { p_day: attempt.day, p_amount: attempt.amount });
      if (error) {
        if (['not_enough_coins', 'expired_day', 'bad_amount', 'no_profile'].includes(error.message)) {
          delete state.coinAttempt; garden.saveVisit();
          $('mayorReply').textContent = error.message === 'not_enough_coins' ? '网站金币余额不足，可以少送一些或换件礼物。' : '这笔赠礼未扣款，请重新选择。';
          return;
        }
        throw error;
      }
      day = attempt.day;
      name = data + ' 枚金币';
      takeGift = () => true; // 金币已由服务器扣除并记录流水。
      delete state.coinAttempt;
    } else name = itemInfo(gift).name;
    const result = finishVisit(day, gift, takeGift);
    $('mayorReply').textContent = '';
    if (result.accepted) logMayorLine('assistant', '谢谢你送我的' + name + '！' + result.reply);
    else $('mayorReply').textContent = result.reply;
  } catch {
    $('mayorReply').textContent = '赠礼结果暂时无法确认，请重试核对同一笔赠礼。';
  } finally {
    sendingGift = false;
    refreshVisit();
  }
};
$('mayorBuyCover').textContent = `买遮雨盆（${RAIN_COVER_PRICE} 菜币）`;
$('mayorBuyCover').onclick = () => {
  if (!$('mayorVisit').open || !mayor.near(player.pos)) return;
  const status = $('mayorShopStatus');
  if (garden.bag.room('rain_cover') < 1) {
    status.textContent = '背包满了，先腾出一格。';
    return;
  }
  if (!garden.wallet.spend(RAIN_COVER_PRICE)) {
    status.textContent = '菜币不足。';
    return;
  }
  garden.bag.add('rain_cover', 1);
  garden.saveVisit();
  status.textContent = '遮雨盆已放入背包。选中它到菜地旁按 E 安装，可罩住 9 格。站在棚下的菜地旁，选空手按 E 可取下。';
  renderBag(); renderMoney(); refreshVisit();
};
const HOUSE_UPGRADE_PRICES = { 2: 120, 3: 260, 4: 500, 5: 850 };
function mayorUpgrades() {
  const offers = new Map();
  function offer(id, name, level, next, price, apply) {
    if (next) offers.set(id, { name, level, next, price, apply });
  }
  const houseLevel = house.level + 1;
  offer('house', '住宅', house.level, HOUSE_NAMES[houseLevel], HOUSE_UPGRADE_PRICES[houseLevel], () => {
    house.upgrade();
    garden.setGreenhouse(house.greenhouseBeds());
  });
  if (dog.kennel) {
    const level = dog.kennel.lv;
    const next = KENNEL_UP(level);
    offer('kennel', '狗屋', level, next?.name, next?.price, () => dog.setKennelLevel(level + 1));
  }
  if (coop.built) {
    const next = coop.nextLevel();
    offer('coop', '鸡舍', coop.lv, next?.name, next?.price, () => coop.upgrade());
  }
  for (const ranch of RANCHES) {
    if (!ranch.built) continue;
    const next = ranch.next();
    offer(ranch.kind, ranch.K.home[1], ranch.lv, next?.name, next?.price, () => ranch.upgrade());
  }
  if (pond.built) {
    const next = pond.next();
    offer('pond', '鱼塘', pond.lv, next?.name, next?.up, () => pond.upgrade());
  }
  const nextFence = FENCE_LV[fenceLv + 1];
  offer('home-fence', '宅地围栏', fenceLv, nextFence?.name, nextFence?.price, () => {
    fenceLv++;
    applyFence();
    applyFenceGates();
  });
  enclosures().forEach((enclosure, i) => {
    if (enclosure.built === false) return;
    const level = enclosure.fenceLv;
    offer(`fence-${i}`, enclosure.fenceName, level, PEN_FENCE[level + 1]?.name,
      enclosure.fencePrice[level + 1], () => enclosure.upgradeFence());
  });
  return offers;
}
function renderMayorUpgrades() {
  const select = $('mayorUpgrade');
  const offers = mayorUpgrades();
  select.replaceChildren(new Option(offers.size ? '选择要升级的项目' : '没有可升级的项目', ''));
  for (const [id, entry] of offers) {
    select.add(new Option(`${entry.name}：${entry.level} → ${entry.level + 1} 级 · ${entry.price} 菜币`, id));
  }
  select.disabled = !offers.size;
  $('mayorUpgradeBuy').disabled = true;
}
$('mayorUpgrade').onchange = () => {
  const entry = mayorUpgrades().get($('mayorUpgrade').value);
  $('mayorUpgradeStatus').textContent = entry ? `费用 ${entry.price} 菜币 · 持有 ${garden.wallet.get()} 菜币` : '';
  $('mayorUpgradeBuy').disabled = !entry;
};
$('mayorUpgradeBuy').onclick = () => {
  if (!$('mayorVisit').open || !metMayor || !mayor.near(player.pos)) return;
  const entry = mayorUpgrades().get($('mayorUpgrade').value);
  if (!entry) return renderMayorUpgrades();
  const status = $('mayorUpgradeStatus');
  if (!garden.wallet.spend(entry.price)) {
    status.textContent = `菜币不足，需要 ${entry.price} 菜币。`;
    return;
  }
  entry.apply();
  renderMoney();
  publishMe();
  renderMayorUpgrades();
  status.textContent = `${entry.name}已升到 ${entry.level + 1} 级（${entry.next}）。`;
};
$('mayorClose').onclick = () => $('mayorVisit').close();
function mayorPrompt() {
  if (!mayor.near(player.pos)) return null;
  return metMayor ? { label: '🏛️ 拜访村长', sub: '聊天、送礼、接委托或升级建筑', can: true } : { label: '🏛️ 和镇长说话：领一块空地', sub: '镇长会分给你一块没人住的空地', can: true };
}
let claimingHome = false;
function mayorAction() {
  if (!mayor.near(player.pos)) return false;
  if (metMayor) {
    for (const key of Object.keys(keys)) keys[key] = false;
    refreshVisit();
    if (!mayorHistory.length) logMayorLine('assistant', garden.mayorFriendship.points >= 3 ? '又见面啦！上回播的种子，冒芽了吗？' : '来了呀，坐！今天田里怎么样？');
    $('talk').classList.remove('show');
    $('mayorShopStatus').textContent = '';
    $('mayorUpgradeStatus').textContent = '';
    renderMayorUpgrades();
    $('mayorVisit').showModal();
    return true;
  }
  if (claimingHome) return true;
  if (!vacantPlots.length) { toast('村里的宅地已经领完了。'); return true; }
  claimingHome = true;
  net.claim(homeIdx).then(ok => {
    claimingHome = false;
    if (!ok) { toast('这次没能领到宅地，正在刷新分配。'); setTimeout(() => location.reload(), 2500); return; }
    metMayor = true; guideHome = true; homeGate.setLock(false);
    try { homesteadStorage.setItem(MET_KEY, '1'); homesteadStorage.setItem('xcn_guide_home', '1'); } catch (e) {}
    talk(`🏛️ <b>镇长</b>：欢迎来到菜鸟小镇！<br>这块没人住的空地就分给你啦（${dirWord(homeGateW.x, homeGateW.z)}）。<br>里面给你准备了菜园、鸡窝和小木屋。种子、食物和大门钥匙都在背包里。<br>跟着上面的箭头走过去吧！`, 12);
    publishMe();
    claimWelcomeCoins();
  });
  return true;
}
const homeGateW = (() => { const [x, z] = plotToWorld(homePlot, 0, homePlot.size / 2); return { x, z }; })();
let guideT = 0;
function updateGuide(dt) {
  if ((guideT += dt) < .2) return; guideT = 0;
  const el = $('guide');
  let tx, tz, text;
  if (!metMayor) { tx = MAYOR.x; tz = MAYOR.z; text = '去镇政府找镇长，领一块空地'; }
  else if (guideHome) {
    const [lx, lz] = worldToPlot(homePlot, player.pos.x, player.pos.z), hs = homePlot.size / 2;
    if (Math.abs(lx) < hs && Math.abs(lz) < hs) { guideHome = false; try { homesteadStorage.setItem('xcn_guide_home', '0'); } catch (e) {} toast('🏡 到家啦！这块空地就是你的了'); el.classList.remove('show'); return; }
    tx = homeGateW.x; tz = homeGateW.z; text = '去你的空地';
  } else { el.classList.remove('show'); return; }
  const d = Math.hypot(tx - player.pos.x, tz - player.pos.z), ang = (cam.yaw - Math.atan2(tx - player.pos.x, tz - player.pos.z)) * 180 / Math.PI;
  el.innerHTML = `<b style="transform:rotate(${ang.toFixed(0)}deg)">⬆</b><span>🧭 ${text} · ${Math.round(d)} 米</span>`; el.classList.add('show');
}

// ---------- 🥬 联网：别人家的菜园、偷菜、帮忙（用户说的） ----------
// 跳过矮栅栏、或者跑着使劲撞开栅栏（很费体力，2 分钟后自己修好），进别人家菜园挖菜；
// 他家有狗：你挖第一棵菜时，狗在 4 个菜园远以内就会冲过来咬你，把你撞开；咬 3 次你就被赶回自己家。
// 偷菜时被在线的主人看到：1 小时内不能再偷他家的菜。也可以帮别人抓虫、浇水。
const neighbors = createNeighbors({ scene, plots: PLOTS.map((plot, index) => activePlots.has(index) ? plot : null), myIdx: homeIdx, myId: net.id, onPath, onPlot, daylight: () => growLight(), darkness: () => darkness(), isNight: () => darkness() > .55, buildAvatar, onBite: (g, h) => {
  const dx = player.pos.x - g.pos.x, dz = player.pos.z - g.pos.z, d = Math.hypot(dx, dz) || 1;
  player.pos.x += dx / d * 3; player.pos.z += dz / d * 3; player.vy = 5; player.ground = false; stamina.use('work', 15);
  if (g.bites >= 3) { g.mode = 'back'; g.bites = 0; player.pos.set(LAY.spawn.x, 0, LAY.spawn.z); player.face = LAY.spawn.yaw; toast(`🐶 被${h.name}家的${g.name}咬了好几口，逃回自己家了！`); }
  else toast(`🐶 ${h.name}家的${g.name}咬了你一口！（${g.bites} / 3）`);
} });
const banUntil = uid => +(homesteadStorage.getItem('xcn_ban_' + uid) || 0);
const stolenHere = new Set();   // 这次去过谁家挖了菜（挖第一棵时狗冲过来）
function stealPrompt(it) {
  const n = neighbors.nearBed(player.pos); if (!n) return null;
  const { h, bd } = n, b = bd.st, C = b.crop && CROPS[b.crop], who = `${h.name}家的菜园`;
  if (it === 'glove' && b.crop && b.phase === 'ripe') {
    if (banUntil(h.uid) > Date.now()) return { label: `😳 现在不能偷${h.name}家的菜`, sub: `被他发现了，还要 ${Math.ceil((banUntil(h.uid) - Date.now()) / 60000)} 分钟`, can: false };
    return { label: `🧤 偷偷挖走一棵${C.name}`, sub: `${who} · 还剩 ${b.plants} 棵${h.guard ? ` · 小心他家的狗${h.guard.name}` : ''}`, can: true };
  }
  if (it === 'glove' && b.bugs > 0) return { label: `🧤 帮${h.name}抓虫子（${b.bugs} 只）`, sub: who, can: true };
  if (it === 'can') return { label: `💧 帮${h.name}浇水`, sub: who, can: true };
  return { label: `🥬 ${who}`, sub: (C ? `${C.name} · ${b.phase === 'ripe' ? '熟了' : '还没熟'}` : '空的田') + ' · 选 🧤 手套挖菜 / 抓虫，选 🪣 水壶浇水', can: false };
}
function stealAction() {
  const n = neighbors.nearBed(player.pos); if (!n) return false;
  const { h, bd, i } = n, b = bd.st, it = selItem();
  if (it === 'glove' && b.crop && b.phase === 'ripe') {
    if (banUntil(h.uid) > Date.now()) { toast(`😳 被${h.name}发现过，1 小时内不能再偷他家的菜`); return true; }
    const got = h.garden.stealOne(i); if (!got) return true;
    if (!garden.bag.add(got[0], got[1])) garden.chest.add(got[0], got[1]);
    neighbors.hold(h.uid); net.send(h.uid, 'steal', i, 1); stamina.use('work');
    toast(`🤫 挖走了 ${got[1]} 个${itemInfo(got[0]).name}`);
    if (!stolenHere.has(h.uid)) { stolenHere.add(h.uid); const g = h.guard; if (g && Math.hypot(player.pos.x - g.home.x, player.pos.z - g.home.z) < DOG_RANGE) { g.mode = 'chase'; g.bites = 0; setTimeout(() => toast(`🐶 ${h.name}家的${g.name}冲过来了！快跑！`), 900); } }
    const owner = neighbors.online(h.uid);
    if (owner && Math.hypot(owner.x - player.pos.x, owner.z - player.pos.z) < 30) {
      try { homesteadStorage.setItem('xcn_ban_' + h.uid, Date.now() + 3600e3); } catch (e) {}
      net.send(h.uid, 'caught'); setTimeout(() => toast(`😳 被${h.name}看到了！1 小时内不能再偷他家的菜`), 1600);
    }
    return true;
  }
  if (it === 'glove' && b.bugs > 0) { h.garden.helpShoo(i); neighbors.hold(h.uid); net.send(h.uid, 'shoo', i); toast(`👍 帮${h.name}抓走了一只虫子`); return true; }
  if (it === 'can') { if (!garden.water.spend()) { toast('🪣 水桶空了，去小溪装水。'); return true; } h.garden.helpWater(i); neighbors.hold(h.uid); net.send(h.uid, 'water', i); toast(`💧 帮${h.name}浇了水`); renderBag(); return true; }
  return false;
}
// 跑着撞别人家菜园的栅栏门（用户说：撞的是门；按撞了几下来算；门越高级要撞越多下；撞开 1 分钟后自己关上）
// 一直顶着门只算一下：要退开再冲上去撞
const RAM_HITS = { 1: 3, 2: 6, 3: 10 };
let ramN = 0, ramWho = null, ramTouch = false, ramLast = 0;
function ramCheck(dt, hit, running) {
  const atGate = hit && (() => { const [gx, gz] = hit.garden.gateSpot(); return Math.hypot(player.pos.x - gx, player.pos.z - gz) < 1.8; })();
  const now = performance.now();
  if (now - ramLast > 20000) ramN = 0;   // 20 秒没接着撞：门又稳住了
  if (atGate && running && !ramTouch && !hit.garden.broken) {
    if (ramWho !== hit) { ramWho = hit; ramN = 0; }
    ramN++; ramLast = now; stamina.use('work', 5);
    const need = RAM_HITS[hit.garden.fenceLv] || 3;
    if (ramN >= need) { ramN = 0; hit.garden.breakFence(60); toast(`💥 撞开了${hit.name}家菜园的门！（1 分钟后会自己关上）`); }
    else toast(`💥 撞了一下门（${ramN} / ${need}）· 退开再冲上去撞`);
  }
  ramTouch = !!(atGate && running);
}
// 主人这边：收到偷菜 / 帮忙的消息，照着改自己的菜园
async function readInbox() {
  const rows = await net.inbox(); if (!rows.length) return;
  const by = {};
  rows.forEach(e => {
    const nm = neighbors.nameOf(e.actor_id) || '有人', x = by[nm] ||= { steal: 0, help: 0, caught: 0 };
    if (e.kind === 'steal') { for (let k = 0; k < (e.n || 1); k++) if (garden.stealOne(e.bed)) x.steal++; }
    else if (e.kind === 'shoo') { if (garden.helpShoo(e.bed)) x.help++; }
    else if (e.kind === 'water') { if (garden.helpWater(e.bed)) x.help++; }
    else if (e.kind === 'caught') x.caught++;
  });
  Object.entries(by).forEach(([nm, x], k) => setTimeout(() => toast([x.steal ? `🥕 ${nm}偷了你 ${x.steal} 棵菜` : '', x.help ? `👍 ${nm}帮你干了 ${x.help} 次活` : '', x.caught ? `👀 你抓到${nm}在偷菜！他 1 小时内不能再来` : ''].filter(Boolean).join('，')), k * 2200));
  publishMe();
}
let pendingPublication = Promise.resolve();
function publicDog() {
  const kennel = dog.kennel;
  return {
    has: dog.has, name: dog.name, loyal: dog.loyal,
    kennel: kennel ? {
      level: kennel.lv, gateOpen: dog.yardGate?.open === true,
      resting: dog.mode === 'sleep' && Math.hypot(dog.pos.x - kennel.x, dog.pos.z - kennel.z) < 1.3,
    } : null,
  };
}
function publishMe() {
  if (!net.ok) return;
  pendingPublication = pendingPublication.then(() => net.publish(homeIdx,
    { ...garden.snapshot(), house: house.snapshot() },
    publicDog()));
  return pendingPublication;
}
let pullingNeighbors = false;
let welcomeCoinsChecked = false, checkingWelcomeCoins = false;
async function claimWelcomeCoins() {
  if (!net.ok || !metMayor || welcomeCoinsChecked || checkingWelcomeCoins) return;
  checkingWelcomeCoins = true;
  try {
    const { data, error } = await getSupabase().rpc('claim_homestead_welcome_coins');
    if (!error && Number.isInteger(data)) {
      welcomeCoinsChecked = true;
      if (data > 0) toast(`🪙 家园开局奖励到账：${data} 枚网站金币。`);
    }
  } catch { /* Try again when the connection is available. */ }
  finally { checkingWelcomeCoins = false; }
}
async function pullNeighbors() {
  if (pullingNeighbors) return;
  pullingNeighbors = true;
  try {
    const rows = await net.states();
    if (rows) neighbors.sync(rows);
  } finally { pullingNeighbors = false; }
}
let openingNeighborDoor = false, checkingVisitorDoors = false;
async function openNeighborDoor(home) {
  const state = home.house.snapshot();
  if (state.locked) return toast('🔒 屋主把房门锁上了。');
  if (state.open || openingNeighborDoor) return;
  openingNeighborDoor = true;
  try {
    const result = await net.openVisitorDoor(home.uid);
    if (!result) return toast('🚪 暂时无法开门，请稍后再试。');
    home.house.syncPublic(result);
    if (!result.locked && result.open) neighbors.applyVisitorDoor(home.uid, result.at);
    toast(home.house.snapshot().locked ? '🔒 屋主把房门锁上了。' : '🚪 邻居家的门打开了。');
  } finally { openingNeighborDoor = false; }
}
async function pullVisitorDoors() {
  if (checkingVisitorDoors) return;
  checkingVisitorDoors = true;
  try {
    const openings = await net.visitorOpenings();
    if (!openings) return;
    for (const { owner_id, revision } of openings) {
      if (owner_id === net.id) {
        if (metMayor && house.acceptVisitor(revision)) publishMe();
      } else {
        neighbors.applyVisitorDoor(owner_id, revision);
      }
    }
  } finally { checkingVisitorDoors = false; }
}
const missionBook = $('missionBook');
let claimedMissions = 0, claimingMission = false;
function renderMissions() {
  const progress = garden.missions;
  $('missionToggle').hidden = !progress;
  if (!progress) return;
  const claim = $('missionClaim'), next = MISSIONS[progress.completed];
  $('missionToggle').textContent = progress.completed > claimedMissions ? '📋 任务手册 · 可领奖' : '📋 任务手册';
  if (!missionBook.open) return;
  $('missionHint').textContent = !metMayor ? '先去镇政府找村长领一块菜地。' : next?.hint || '本期任务已全部完成。';
  $('missionList').replaceChildren(...MISSIONS.map((task, index) => {
    const row = document.createElement('li');
    const status = index < claimedMissions ? '已领奖' : index < progress.completed ? '已完成'
      : index === progress.completed ? `${progress.count}/${task.target}` : '待解锁';
    const reward = task.farmCoins ? `${task.reward} 金币 + ${task.farmCoins} 菜币` : `${task.reward} 金币`;
    row.textContent = `${task.epic ? '史诗 · ' : ''}${task.title} · ${status} · ${reward}`;
    if (index === progress.completed) row.classList.add('active');
    return row;
  }));
  claim.hidden = !metMayor || progress.completed <= claimedMissions;
  claim.disabled = claimingMission;
}
function applyMissionClaims(count) {
  if (!Number.isInteger(count) || count < 0 || count > MISSIONS.length) return;
  claimedMissions = Math.max(claimedMissions, count);
  const restored = restoreMissions(garden.missions, claimedMissions);
  const farmCoins = missionFarmReward(garden.missions, claimedMissions);
  if (farmCoins) { garden.wallet.add(farmCoins); renderMoney(); }
  else if (restored) garden.saveVisit();
  renderMissions();
  return farmCoins;
}
async function loadMissionClaims() {
  if (!net.ok || !garden.missions) return;
  try {
    const { data, error } = await getSupabase().from('homestead_mission_rewards')
      .select('claimed').eq('player_id', net.id).maybeSingle();
    if (!error) applyMissionClaims(data?.claimed ?? 0);
  } catch { /* Keep the local progress visible while offline. */ }
}
$('missionToggle').onclick = () => {
  if (shopOpen || chestOpen || $('powerMeter').open || $('mayorVisit').open || $('playerGift').open || missionBook.open) return;
  Object.keys(keys).forEach(key => { keys[key] = false; });
  $('missionStatus').textContent = '';
  missionBook.showModal();
  renderMissions();
  loadMissionClaims();
};
$('missionClose').onclick = () => missionBook.close();
$('missionClaim').onclick = async () => {
  const mission = claimedMissions + 1;
  if (claimingMission || !metMayor || mission > garden.missions.completed) return;
  if (!net.ok) { $('missionStatus').textContent = '联网后可以领取金币。'; return; }
  claimingMission = true;
  renderMissions();
  try {
    const { data, error } = await getSupabase().rpc('claim_homestead_mission_reward', { mission });
    if (error || !data || data.claimed < mission) throw new Error('claim_failed');
    const farmCoins = applyMissionClaims(data.claimed);
    const rewards = [data.coins && `${data.coins} 枚网站金币`, farmCoins && `${farmCoins} 菜币`].filter(Boolean);
    $('missionStatus').textContent = rewards.length ? '已领取 ' + rewards.join('和') + '。' : '这项任务的奖励已经到账。';
  } catch {
    $('missionStatus').textContent = '暂时没领到金币，请稍后重试。';
  } finally {
    claimingMission = false;
    renderMissions();
  }
};
garden.on(event => { if (event === 'mission') renderMissions(); });
renderMissions();
loadMissionClaims();
const giftDialog = $('playerGift'), giveButton = $('givePlayerGift');
let giftTarget = null;
const playerGifts = net.ok ? createPlayerGifts({
  client: getSupabase(), userId: net.id, garden, birds, itemInfo, notify: toast, changed: renderBag,
  device: (() => {
    const key = 'xcn_gift_device', device = homesteadStorage.getItem(key) || crypto.randomUUID();
    homesteadStorage.setItem(key, device);
    return device;
  })(),
}) : null;
function nearestGiftPlayer() {
  if (!playerGifts || overview || sleeping || shopOpen || chestOpen || $('mayorVisit').open || $('powerMeter').open || missionBook.open) return null;
  let nearest = null, limit = 3.5;
  neighbors.forEachOnline((id, name, pos) => {
    const distance = pos.distanceTo(player.pos);
    if (distance < limit) { limit = distance; nearest = { id, name }; }
  });
  return nearest;
}
function updateGiftPanel() {
  const target = nearestGiftPlayer();
  giveButton.hidden = !target || giftDialog.open;
  if (!giveButton.hidden) {
    const label = `🎁 送给${target.name}${isTouch ? '' : ' · Y'}`;
    if (giveButton.textContent !== label) giveButton.textContent = label;
  }
}
function updateGiftAmount() {
  const item = $('giftItem').value, amount = $('giftAmount');
  amount.max = item === '@coins' ? 2147483647 : garden.bag.count(item);
  if (amount.valueAsNumber > Number(amount.max)) amount.value = amount.max;
}
function openPlayerGift() {
  if (giftDialog.open) return;
  giftTarget = nearestGiftPlayer();
  if (!giftTarget) return;
  const menu = $('giftItem');
  menu.replaceChildren();
  for (const key of new Set(garden.bag.slots.filter(Boolean).map(slot => slot.key))) {
    menu.add(new Option(itemInfo(key).name + ' × ' + garden.bag.count(key), key));
  }
  menu.add(new Option('🪙 网站金币', '@coins'));
  $('giftAmount').value = 1;
  updateGiftAmount();
  $('giftTitle').textContent = '送礼给 ' + giftTarget.name;
  $('giftStatus').textContent = '';
  Object.keys(keys).forEach(key => { keys[key] = false; });
  giftDialog.showModal();
}
giveButton.onclick = openPlayerGift;
$('giftClose').onclick = () => giftDialog.close();
$('giftItem').onchange = updateGiftAmount;
$('giftForm').onsubmit = event => {
  event.preventDefault();
  if (!giftTarget || !playerGifts) return;
  const pos = neighbors.online(giftTarget.id);
  if (!pos || pos.distanceTo(player.pos) >= 3.5) {
    $('giftStatus').textContent = '对方走远了，靠近后再送。';
    return;
  }
  const selection = $('giftItem').value, amount = $('giftAmount').valueAsNumber;
  if (!playerGifts.stage(giftTarget.id, selection === '@coins' ? null : selection, amount)) {
    $('giftStatus').textContent = playerGifts.pending ? '上一份礼物还在发送，稍等一下。' : '背包里没有足够的物品，或数量无效。';
    return;
  }
  giftDialog.close();
  playerGifts.update();
};
const live = net.presence(p => neighbors.onPos(p));
if (net.ok) {
  loose.syncVillage(); pullVisitorDoors(); playerGifts.update();
  setInterval(() => { loose.syncVillage(); pullVisitorDoors(); playerGifts.update(); }, 2200);
  if (metMayor && assignments && !mine) net.claim(homeIdx).then(ok => { if (ok) publishMe(); });
  pullNeighbors(); readInbox(); claimWelcomeCoins();
  setInterval(pullNeighbors, 20000); setInterval(readInbox, 10000); setInterval(() => { if (metMayor) { publishMe(); claimWelcomeCoins(); } }, 20000);
  setInterval(() => live.send({ x: +player.pos.x.toFixed(2), y: +player.pos.y.toFixed(2), z: +player.pos.z.toFixed(2), face: +player.face.toFixed(2), plot: homeIdx, house: metMayor ? house.snapshot() : undefined, gardenGate: metMayor ? garden.gate.snapshot() : undefined, dog: metMayor ? publicDog() : undefined }), 400);
  document.addEventListener('visibilitychange', () => { if (document.hidden && metMayor) publishMe(); });
}

// ---------- 🗺️ 大地图（M）：标出你现在在哪、哪块是你的空地；🏠 传送回家（用户说的） ----------
const mapMarks = new THREE.Group(); mapMarks.visible = false; scene.add(mapMarks);
function mapLabel(text, bg, fg, w = 64) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 136; const x = c.getContext('2d');
  x.fillStyle = bg; x.beginPath(); x.roundRect(6, 6, 500, 124, 60); x.fill(); x.lineWidth = 10; x.strokeStyle = '#ffffff'; x.stroke();
  x.fillStyle = fg; x.font = 'bold 64px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 256, 72, 456);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false })); s.scale.set(w, w * 136 / 512, 1); s.renderOrder = 20; mapMarks.add(s); return s;
}
const meMark = mapLabel('📍 你在这里', '#e8473e', '#ffffff', 80);
const dogMark = mapLabel('🐾 小狗', '#368987', '#ffffff', 38);
const meRing = new THREE.Mesh(new THREE.RingGeometry(5, 8, 32), new THREE.MeshBasicMaterial({ color: 0xe8473e, depthTest: false, transparent: true }));
meRing.rotation.x = -Math.PI / 2; meRing.renderOrder = 19; mapMarks.add(meRing);
mapLabel('🌲 边缘森林', '#def1cf', '#1c3b24', 57).position.set(FOREST.x, 29, FOREST.z);
mapLabel('⛏️ 深岩矿洞', '#ece1cc', '#493823', 57).position.set(MINE.x, 29, MINE.z);
mapLabel('🛠️ 工作台', '#f2d4a3', '#533714', 34).position.set(benchX, 15, benchZ);
mapLabel('💧 村西小河', '#d8f5f3', '#164752', 48).position.set(streamAccess.x, 26, streamAccess.z);
const plotMarks = visiblePlots.map(plot => ({ plot, label: '', sprite: null }));
const onlineMarks = new Map();
function removeMapLabel(sprite) {
  mapMarks.remove(sprite);
  sprite.material.map.dispose();
  sprite.material.dispose();
}
{ const g = new THREE.Group(); g.position.set(homePlot.x, 1.5, homePlot.z); g.rotation.y = homePlot.rot; mapMarks.add(g);
  const m = new THREE.MeshBasicMaterial({ color: 0xf5b800, depthTest: false }), S = homePlot.size, T = 3.5;
  [[0, S / 2, S + T, T], [0, -S / 2, S + T, T], [S / 2, 0, T, S + T], [-S / 2, 0, T, S + T]].forEach(([x, z, w, d]) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, .5, d), m); b.position.set(x, 0, z); b.renderOrder = 19; g.add(b); }); }
[...shops, hall].forEach(s => { const K = SHOPS[s.kind], [x, z] = (s.door || s.front)(); mapLabel(`${K.icon} ${K.name}`, '#ffffff', '#3a3a3a', 40).position.set(x, 30, z); });
function updateMap(t) {
  mapMarks.visible = overview;
  $('mapTip').classList.toggle('show', overview && !adminMapPick);
  $('mapTravel').hidden = !adminMapPick;
  canvas.classList.toggle('map-pick', adminMapPick);
  if (!overview) return;
  for (const marker of plotMarks) {
    const own = marker.plot === homePlot && metMayor;
    const name = own ? net.name : neighbors.lotName(marker.plot.id - 1);
    const label = name ? `${name}的菜地` : '空菜地';
    if (label === marker.label) continue;
    if (marker.sprite) removeMapLabel(marker.sprite);
    marker.label = label;
    marker.sprite = mapLabel(label, own ? '#f5b800' : name ? '#e6efdc' : '#f0ecd9', '#26382b', 46);
    marker.sprite.position.set(marker.plot.x, 42, marker.plot.z);
  }
  const visiblePlayers = new Set();
  neighbors.forEachOnline((id, name, pos) => {
    visiblePlayers.add(id);
    let mark = onlineMarks.get(id);
    if (!mark || mark.name !== name) {
      if (mark) removeMapLabel(mark.sprite);
      mark = { name, sprite: mapLabel('● ' + name, '#285881', '#ffffff', 37) };
      mark.sprite.renderOrder = 23;
      onlineMarks.set(id, mark);
    }
    mark.sprite.position.set(pos.x, 65, pos.z);
  });
  for (const [id, mark] of onlineMarks) {
    if (visiblePlayers.has(id)) continue;
    removeMapLabel(mark.sprite);
    onlineMarks.delete(id);
  }
  dogMark.visible = dog.has;
  dogMark.position.set(dog.pos.x, 42, dog.pos.z);
  meMark.position.set(player.pos.x, 70, player.pos.z); meRing.position.set(player.pos.x, 1, player.pos.z);
  const k = 1 + .25 * Math.sin(t * 5); meRing.scale.set(k, k, k);
}
function closeAdminMapPick() {
  adminMapPick = false;
  overview = false;
}
function toggleAdminMapPick() {
  if (!isAdmin || sleeping || shopOpen || chestOpen || document.querySelector('dialog[open]')) return;
  if (adminMapPick) return closeAdminMapPick();
  Object.keys(keys).forEach(key => { keys[key] = false; });
  $('dbg').classList.remove('open');
  adminMapPick = true;
  overview = true;
}
canvas.addEventListener('click', event => {
  if (!isAdmin || !adminMapPick) return;
  const rect = canvas.getBoundingClientRect();
  mapCursor.set(2 * (event.clientX - rect.left) / rect.width - 1, 1 - 2 * (event.clientY - rect.top) / rect.height);
  camera.updateMatrixWorld();
  mapRay.setFromCamera(mapCursor, camera);
  const point = mapRay.ray.intersectPlane(mapPlane, mapDestination);
  if (!point || Math.hypot(point.x, point.z) > EDGE) return toast('请选择地图边界以内的位置。');
  teleport('map', point);
});
const TP_MIN = 50;
const plazaAngle = Math.atan2(ROAD_SPAWN.x, ROAD_SPAWN.z);
const petStore = shops.find(store => store.kind === 'pet');
function teleport(destination, point) {
  if (sleeping || chestOpen || shopOpen || workbenchDialog.open || $('mayorVisit').open || $('powerMeter').open || $('playerGift').open || $('missionBook').open || $('nameUI').classList.contains('show')) return;
  if (destination === 'home' && !metMayor) return toast('🏛️ 先去镇政府找镇长领一块空地');
  const adminTravel = ['stream', 'mine', 'map'].includes(destination);
  if (adminTravel && !isAdmin) return;
  if (!adminTravel && stamina.value <= TP_MIN) return toast(`💪 体力要超过 ${TP_MIN} 才能传送（现在 ${Math.floor(stamina.value)}）`);

  let x, z, facing, label;
  if (destination === 'map') {
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.z) || Math.hypot(point.x, point.z) > EDGE) return;
    ({ x, z } = point);
    facing = cam.yaw;
    label = '地图标记位置';
  } else if (destination === 'mine') {
    x = MINE.x - 4;
    z = MINE.z;
    facing = Math.PI / 2;
    label = '深岩矿洞入口';
  } else if (destination === 'stream') {
    x = streamAccess.x;
    z = streamAccess.z;
    while (byStream(x, z, .8)) x += .25;
    facing = -Math.PI / 2;
    label = '小溪岸边';
    $('dbg').classList.remove('open');
  } else if (destination === 'pet') {
    [x, z] = petStore.door();
    const [counterX, counterZ] = petStore.front();
    facing = Math.atan2(counterX - x, counterZ - z);
    label = '萌宠小屋门口';
  } else if (destination === 'home') {
    [x, z] = garden.gateWorld();
    facing = garden.gateYaw();
    label = '家门口';
  } else {
    x = Math.sin(plazaAngle) * 7;
    z = Math.cos(plazaAngle) * 7;
    facing = plazaAngle + Math.PI;
    label = '中心广场';
  }
  const cost = adminTravel ? 0 : 32 + Math.floor(Math.random() * 7);
  dog.releaseLead();
  if (cost) stamina.set(stamina.value - cost);
  if (loose.led) loose.unlead();
  player.pos.set(x, 0, z);
  player.vy = 0;
  player.face = cam.yaw = facing;
  seated = null;
  closeAdminMapPick();
  if (adminTravel) $('dbg').classList.remove('open');
  const flash = $('tpFlash');
  flash.classList.remove('go'); void flash.offsetWidth; flash.classList.add('go');
  renderSta();
  toast(`✨ 已到${label}${cost ? `（体力 −${cost}）` : ''}`);
}
$('tpBtn').onclick = () => teleport('home');
$('tpPlazaBtn').onclick = () => teleport('plaza');
$('tpPetBtn').onclick = () => teleport('pet');
$('dbgStream').onclick = () => teleport('stream');
$('dbgMine').onclick = () => teleport('mine');
$('dbgMapTravel').onclick = toggleAdminMapPick;
$('mapTravelCancel').onclick = closeAdminMapPick;
$('mapTravelMine').onclick = () => teleport('mine');
// ---------- 🪢 跑出来的动物、牵绳（用户说：门开着动物会跑出来；用牵绳牵回去） ----------
const HOMES = { chicken: coop, cow: cows, sheep, pig: pigs, duck: ducks };
const homeNameOf = k => k === 'chicken' ? coop.name : HOMES[k].homeName;
function penAnimalNear() {
  const c = coop.nearChicken && coop.nearChicken(player.pos); if (c) return { b: c, home: coop, kind: 'chicken', nm: c.baby ? '小鸡' : '母鸡' };
  for (const [k, r] of Object.entries(HOMES)) { if (k === 'chicken' || !r.built) continue; const b = r.nearAnimal(player.pos); if (b) return { b, home: r, kind: k, nm: b.baby ? r.K.baby : r.K.name }; }
  return null;
}
const meatOf = a => a.kind === 'chicken' ? ['chicken_meat', a.baby ? 1 : 2] : [HOMES[a.kind].K.meat, a.baby ? HOMES[a.kind].K.meatN[1] : HOMES[a.kind].K.meatN[0]];
function loosePrompt(it) {
  const L = loose.led;
  if (it === 'rope' && L) return { label: '🪢 松开牵绳', sub: `正牵着${loose.nameOf(L)} · 带它走进${homeNameOf(L.kind)}的围栏里，它就自己回去了`, can: true };
  const a = loose.nearest(player.pos);
  if (a && a !== L) {
    const nm = loose.nameOf(a);
    if (it === 'rope') return { label: `🪢 用牵绳牵住${nm}`, sub: `带它走进${homeNameOf(a.kind)}的围栏里，它就回去了`, can: true };
    if (it === 'knife') return { label: killT > performance.now() && killB === a ? '⚠️ 再按一次 E：确定杀掉' : `🔪 杀${nm}`, sub: '杀掉就没有了', can: true };
    return { label: `${loose.iconOf(a)} 跑出来的${nm}`, sub: `选中 🪢 牵绳按 E 牵住它，带回${homeNameOf(a.kind)}（动物小铺有卖牵绳）`, can: false };
  }
  if (it === 'rope') { const b = penAnimalNear(); return b ? { label: `🪢 把${b.nm}牵出来遛遛`, sub: '牵回围栏里就自己回去了', can: true } : { label: '🪢 牵绳', sub: '走到跑出来的动物旁边按 E 牵住它', can: false }; }
  return null;
}
function looseAction() {
  const it = selItem(), L = loose.led;
  if (it === 'rope' && L) { loose.unlead(); toast(`🪢 松开了${loose.nameOf(L)}`); return true; }
  const a = loose.nearest(player.pos);
  if (a && a !== L) {
    if (it === 'rope') {
      loose.lead(a).then(ok => toast(ok ? `🪢 牵住${loose.nameOf(a)}了：带它走进${homeNameOf(a.kind)}的围栏里` : '这只动物暂时牵不了，可能已经被别人牵走了。'));
      return true;
    }
    if (it === 'knife' && !a.remote && !a.shared && !a.pending) { if (!(killT > performance.now() && killB === a)) { killT = performance.now() + 3000; killB = a; toast('⚠️ 3 秒内再按一次 E 确定杀掉'); return true; }
      killT = 0; const [meat, n] = meatOf(a); loose.remove(a); if (!garden.bag.add(meat, n)) garden.chest.add(meat, n); toast(`🔪 得到 ${n} 块${itemInfo(meat).name}`); return true; }
    return false;
  }
  if (it === 'rope' && !L) { const b = penAnimalNear(); if (!b) return false; const r = b.home.takeOut(b.b); if (!r) return false; const x = loose.add(b.kind, r.rec, r.x, r.z, true); toast(`🪢 把${loose.nameOf(x)}牵出来了`); return true; }
  return false;
}
// 牵着的动物走进自己窝的围栏：自动回去
function looseHome() {
  const a = loose.led; if (!a) return; const home = HOMES[a.kind];
  if (!home.inside(a)) { a.warned = false; return; }
  if (home.takeBack(a.rec)) { loose.remove(a); toast(`${loose.iconOf(a)} ${loose.nameOf(a)}回到${homeNameOf(a.kind)}了`); }
  else if (!a.warned) { a.warned = true; toast(`${homeNameOf(a.kind)}住满了，先升级再牵回来`); }
}
// ---------- 🐦 小鸟、鸟笼、鸟屋；🦋 蝴蝶、蝴蝶网（用户说的） ----------
const BIRD_ITEMS = ['birdseed', 'cage', 'cagebird', 'birdhouse', 'bugnet', 'butterfly'];
function birdPrompt(it) {
  const p = player.pos;
  if (birds.nearSite(p)) {
    if (!birds.built) return it === 'birdhouse' ? { label: '🏡 把鸟屋立在这里', sub: '这块地就是专门放鸟屋的地方', can: true } : { label: '🏡 这里是放鸟屋的地方', sub: '去动物小铺买鸟屋，放进背包，再到这里按 E', can: false };
    if (it === 'glove') return demoLabel('birdhouse', '鸟屋', 0);
    if (birds.eggs) return { label: `🪺 收鸟蛋（${birds.eggs} 个）`, sub: '不收的话，过一阵可能会孵出小鸟宝宝', can: true };
    if (!BIRD_ITEMS.includes(it) || it === 'birdhouse') return { label: '🏡 鸟屋', sub: `住着 ${birds.residents} 只小鸟（好感 50 以上的会住进来）· 两只住进来才会下蛋`, can: false };
  }
  if (it === 'birdhouse') return birds.built ? { label: '🏡 你已经立了一个鸟屋', sub: '一家只能有一个', can: false } : { label: '🏡 鸟屋要放在“鸟屋的地方”', sub: '空地里有块写着“鸟屋的地方”的小木牌，走到那里按 E', can: false };
  if (it === 'birdseed') { const b = birds.nearestBird(p, 5); return { label: '🌻 撒一把鸟食', sub: b ? `${birds.nameOf(b)} 好感 ${b.d.love}/100 · 撒完站着别动` : '撒完站着别动，小鸟会飞过来吃（好感变高）', can: true }; }
  if (it === 'cage') { const b = birds.nearestBird(p, 2); return b ? { label: `🧺 把${birds.nameOf(b)}关进鸟笼`, sub: `好感 ${b.d.love}/100 · 关进去就能拿着走、拿去卖`, can: true } : { label: '🧺 鸟笼', sub: '走到小鸟旁边按 E（小鸟怕人：先撒鸟食，站着别动等它过来）', can: false }; }
  if (it === 'cagebird') return { label: `🐦 打开笼子，放${birds.lastCaged()}出来`, sub: '笼子里的小鸟可以拿着到处走 · 也能拿去动物小铺卖', can: true };
  if (it === 'bugnet') return bfly.nearest(p) ? { label: '🥍 抓蝴蝶', sub: '抓到的蝴蝶能卖，也能放走', can: true } : { label: '🥍 蝴蝶网', sub: darkness() > .55 ? '晚上蝴蝶都躲起来了' : '走到蝴蝶旁边按 E · 菜园那边蝴蝶多', can: false };
  if (it === 'butterfly') return { label: '🦋 放走蝴蝶', sub: '放走的蝴蝶会留在你家飞来飞去', can: true };
  return null;
}
function birdAction() {
  const it = selItem(), p = player.pos, bag = garden.bag;
  const give = (k, n = 1) => { if (!bag.add(k, n)) garden.chest.add(k, n); };
  if (birds.nearSite(p)) {
    if (!birds.built) { if (it !== 'birdhouse') return false; bag.take('birdhouse'); birds.build(); toast('🏡 鸟屋立好了！好感高的小鸟晚上会回来住'); return true; }
    if (it === 'glove') return tryDemolish('birdhouse', '鸟屋', 0, () => birds.demolish());
    if (birds.eggs) { const n = birds.collectEggs(); give('birdegg', n); toast(`🪺 收了 ${n} 个鸟蛋`); return true; }
    if (!BIRD_ITEMS.includes(it) || it === 'birdhouse') return false;
  }
  if (it === 'birdhouse') { toast(birds.built ? '🏡 你已经立了一个鸟屋' : '🏡 鸟屋要放在“鸟屋的地方”（空地里的小木牌）'); return true; }
  if (it === 'birdseed') { const [x, z] = frontOf(1.4); if (!birds.seed(x, z)) { toast('🌻 到屋外再撒鸟食。'); return true; } bag.take('birdseed'); toast('🌻 撒了一把鸟食：站着别动，等小鸟飞过来'); return true; }
  if (it === 'cage') { const b = birds.nearestBird(p, 2); if (!b) { toast('🧺 走到小鸟旁边再按 E'); return true; } const nm = birds.catchBird(b); bag.take('cage'); give('cagebird'); toast(`🧺 把${nm}关进鸟笼了：选中它就能拿着看`); return true; }
  if (it === 'cagebird') { const [x, z] = frontOf(1); const nm = birds.release(x, z); bag.take('cagebird'); give('cage'); toast(`🐦 ${nm}飞出来了`); return true; }
  if (it === 'bugnet') { if (!bfly.catchOne(p)) { toast('🥍 没抓到，走近一点'); return true; } give('butterfly'); toast('🦋 抓到一只蝴蝶！'); stamina.use('work'); return true; }
  if (it === 'butterfly') { const [x, z] = frontOf(1); bag.take('butterfly'); bfly.release(x, z); toast('🦋 蝴蝶飞走了'); return true; }
  return false;
}
// 🎣 钓鱼（用户说：站在岸上用鱼竿；等一会儿鱼竿会动，及时收杆就钓到鱼、虾或者螃蟹，螃蟹概率小）
let fishing = null;
const bobber = new THREE.Group(); bobber.visible = false; scene.add(bobber);
{ const top = new THREE.Mesh(new THREE.SphereGeometry(.09, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xe8352b)); bobber.add(top); const bot = new THREE.Mesh(new THREE.SphereGeometry(.09, 12, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mat(0xffffff)); bobber.add(bot); }
const fishLineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
const fishLine = new THREE.Line(fishLineGeo, new THREE.LineBasicMaterial({ color: 0xeeeeee })); fishLine.frustumCulled = false; fishLine.visible = false; scene.add(fishLine);
const rodMesh = new THREE.Mesh(new THREE.CylinderGeometry(.015, .03, 2.2, 6), mat(0x8a5a2b)); rodMesh.visible = false; scene.add(rodMesh);
function fishAction(source = 'pond') {
  const stream = source === 'stream';
  if (stream ? !bridgeHeight(player.pos) && byStream(player.pos.x, player.pos.z, -.05) : inWater) { toast('🎣 走到岸上再钓'); return true; }
  if (!fishing || fishing.source !== source) {
    const spot = stream ? streamBobber(player.pos) : pond.bobberSpot(player.pos);
    if (!spot) return false;
    const [bx, bz] = spot;
    fishing = { source, phase: 'wait', t: 0, biteT: 3 + Math.random() * 5, bx, bz, at: { x: player.pos.x, z: player.pos.z }, none: !stream && !Object.keys(pond.grownKinds()).length };
    if (fishing.none) fishing.biteT = 999;
    player.face = Math.atan2(bx - player.pos.x, bz - player.pos.z); toast('🎣 甩竿！等浮漂动……'); return true; }
  if (fishing.phase === 'wait') { fishing = null; toast('🎣 收早了，什么也没钓到'); return true; }
  // 咬钩了：按种类挑一只（螃蟹概率小）
  const kinds = stream ? { fish: 8, shrimp: 2 } : pond.grownKinds(), W = { fish: 1, shrimp: 1, crab: .3 }; let tot = 0; for (const k in kinds) tot += W[k] * kinds[k];
  let r = Math.random() * tot, pick = null; for (const k in kinds) { r -= W[k] * kinds[k]; if (r <= 0) { pick = k; break; } }
  fishing = null; const item = pick && (stream ? CRITTER[pick].item : pond.catchKind(pick));
  if (!item) { toast('🎣 跑掉了……'); return true; }
  if (!garden.bag.add(item, 1) && !garden.chest.add(item, 1)) { toast('🎒 背包和箱子都满了。'); return true; }
  garden.recordActivity('catch');
  toast(`🎣 钓到一只${itemInfo(item).name}！${item === 'goldfish' ? ' ✨' : ''}`); stamina.use('work'); return true;
}
function updateFishing(dt) {
  const on = !!fishing && selItem() === 'rod' && Math.hypot(player.pos.x - fishing.at.x, player.pos.z - fishing.at.z) < 2.5
    && !(fishing.source === 'stream' && !bridgeHeight(player.pos) && byStream(player.pos.x, player.pos.z, -.05));
  if (fishing && !on) { fishing = null; }
  bobber.visible = fishLine.visible = rodMesh.visible = !!fishing; if (!fishing) return;
  fishing.t += dt;
  if (fishing.phase === 'wait' && fishing.t >= fishing.biteT) { fishing.phase = 'bite'; fishing.biteEnd = fishing.t + 1.6; toast('🎣 浮漂动了！快按 E 收杆！'); }
  if (fishing.phase === 'bite' && fishing.t > fishing.biteEnd) { fishing = null; toast('🎣 太慢了，鱼跑掉了'); return; }
  if (fishing.none && fishing.t > 15) { fishing = null; toast('🎣 等了好久都没有上钩：鱼塘里还没有长大的'); return; }
  const bite = fishing.phase === 'bite', t = fishing.t;
  bobber.position.set(fishing.bx, .12 + (bite ? -.07 + Math.sin(t * 25) * .06 : Math.sin(t * 2) * .015), fishing.bz);
  // 鱼竿：从手里斜着伸出去；咬钩时一抖一抖
  const f = player.face, hx = player.pos.x + Math.sin(f) * .4, hz = player.pos.z + Math.cos(f) * .4, hy = player.pos.y + 1.1;
  const tipX = hx + Math.sin(f) * 1.6, tipZ = hz + Math.cos(f) * 1.6, tipY = hy + 1.3 + (bite ? Math.sin(t * 30) * .12 : 0);
  rodMesh.position.set((hx + tipX) / 2, (hy + tipY) / 2, (hz + tipZ) / 2); rodMesh.lookAt(tipX, tipY, tipZ); rodMesh.rotateX(Math.PI / 2);
  const pa = fishLineGeo.attributes.position; pa.setXYZ(0, tipX, tipY, tipZ); pa.setXYZ(1, bobber.position.x, bobber.position.y + .05, bobber.position.z); pa.needsUpdate = true;
}
let nextNetCatch = 0;
function streamAction(item) {
  if (item !== 'rod' && item !== 'net') return false;
  if (!streamBobber(player.pos)) return false;
  if (item === 'rod') return fishAction('stream');
  if (bridgeHeight(player.pos) || streamDepth(player.pos) < .12 || player.pos.y > .12) {
    toast('🥅 走进小河里，再用渔网捞鱼。'); return true;
  }
  if (performance.now() < nextNetCatch) {
    toast('🥅 等鱼游回来，再下一网。'); return true;
  }
  const itemKey = Math.random() < .82 ? 'fish' : 'shrimp';
  if (!garden.bag.add(itemKey, 1) && !garden.chest.add(itemKey, 1)) {
    toast('🎒 背包和箱子都满了。'); return true;
  }
  nextNetCatch = performance.now() + 3000;
  garden.recordActivity('catch');
  garden.saveVisit();
  stamina.use('work');
  toast(`🥅 捞到一只${itemInfo(itemKey).name}！`);
  return true;
}

function pondPrompt(it) {
  if (pond.nearSign(player.pos)) return it === 'pondkit' ? { label: '🏞️ 在这里挖鱼塘', sub: '这块地就是专门挖鱼塘的地方', can: true } : { label: '🏞️ 这里是挖鱼塘的地方', sub: '去动物小铺买鱼塘，放进背包，再到这里按 E 挖', can: false };
  if (!pond.nearEdge(player.pos)) return null;
  if (it === 'glove') return demoLabel('pond', pond.name, pond.count);
  if (it === 'net') return !inWater ? { label: '🥅 渔网要走进水里才能用', sub: '在岸上用 🎣 鱼竿钓', can: false } : pond.grownCount ? { label: '🥅 用渔网捞一只', sub: `长大的有 ${pond.grownCount} 只`, can: true } : { label: '🥅 还没有长大的', sub: '鱼苗、小虾、小螃蟹长大了才能捞', can: false };
  if (it === 'rod') { if (inWater) return { label: '🎣 站在水里没法钓鱼', sub: '走到岸上再甩竿；水里用 🥅 渔网', can: false };
    if (!fishing) return { label: '🎣 甩竿', sub: '等浮漂动了，赶紧按 E 收杆 · 螃蟹不太容易钓到', can: true };
    return fishing.phase === 'bite' ? { label: '🎣 浮漂动了！快收杆！', sub: '现在按 E', can: true } : { label: '🎣 等鱼上钩……', sub: '浮漂动了再按 E（现在收杆什么也钓不到）', can: true }; }
  if (it === 'fishfood') return pond.food >= pond.FOOD_MAX ? { label: '🍚 鱼食够多了', sub: '', can: false } : { label: '🍚 撒一把鱼食', sub: `水里有 ${pond.food} / ${pond.FOOD_MAX} 份 · 饿着就长不大`, can: true };
  const nx = pond.next();
  return nx ? { label: `🏞️ ${pond.name} · ${pond.count} / ${pond.cap} 只 · 鱼食 ${pond.food} 份`, sub: `去镇政府找镇长升级${pond.lv === 1 ? '，2 级可养螃蟹' : ''}`, can: false }
            : { label: `🏞️ ${pond.name}（最高级）`, sub: `养了 ${pond.count} / ${pond.cap} · 鱼食 ${pond.food} 份 · 偶尔有金色的鱼`, can: false };
}
function pondAction() {
  const it = selItem();
  if (pond.nearSign(player.pos) && it === 'pondkit') { garden.bag.take('pondkit'); pond.build(); toast('🏞️ 鱼塘挖好了！去动物小铺买鱼苗、小虾吧'); return true; }
  if (!pond.nearEdge(player.pos)) return false;
  if (it === 'glove') return tryDemolish('pond', pond.name, pond.count, () => pond.demolish());
  if (it === 'rod') return fishAction();
  if (it === 'net') { if (!inWater) { toast('🥅 渔网要走进水里才能用；在岸上用鱼竿钓'); return true; } const k = pond.catchOne(); if (!k) { toast('🥅 还没有长大的'); return true; } if (garden.bag.add(k, 1) || garden.chest.add(k, 1)) garden.recordActivity('catch'); else { toast('🎒 背包和箱子都满了。'); return true; } toast(`🥅 捞到一只${itemInfo(k).name}！${k === 'goldfish' ? ' ✨' : ''}`); stamina.use('work'); return true; }
  if (it === 'fishfood') { if (!pond.addFood()) { toast('🍚 鱼食够多了'); return true; } garden.bag.take('fishfood'); toast(`🍚 撒了一把鱼食（${pond.food} / ${pond.FOOD_MAX}）`); return true; }
  return false;
}
// ---------- 🐶 和狗互动：摸摸、喂、扔飞盘、放狗盆、加狗粮 ----------
let kennelLvInBag = +(homesteadStorage.getItem('xcn_kennel_bag_lv') || 0);   // 收进背包的狗屋记住等级
let demolishT = 0;
// 狗屋的地方（用户说：每个动物的房子都有自己特定的场地，要走到那里才能放）：空地前面靠菜园那边
const kennelSiteMark = (() => { const g = new THREE.Group(); g.position.set(KENNEL_SITE.x, 0, KENNEL_SITE.z); g.rotation.y = KENNEL_SITE.face; scene.add(g);
  const om = mat(0xc9a66b); for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) { const d = new THREE.Mesh(new THREE.BoxGeometry(.7, .04, .12), om); const a = i * Math.PI / 2; d.position.set(Math.cos(a) * 1.6 + Math.sin(a) * (k - 1) * 1.1, .02, -Math.sin(a) * 1.6 + Math.cos(a) * (k - 1) * 1.1); d.rotation.y = a + Math.PI / 2; g.add(d); }
  const post = new THREE.Mesh(new THREE.BoxGeometry(.08, 1.1, .08), mat(0x9a6a3c)); post.position.set(1.9, .55, 1.9); g.add(post);
  const c = document.createElement('canvas'); c.width = 256; c.height = 96; const x = c.getContext('2d'); x.fillStyle = '#f2e1bd'; x.fillRect(0, 0, 256, 96); x.fillStyle = '#5a3a1a'; x.font = 'bold 40px sans-serif'; x.textAlign = 'center'; x.fillText('🛖 狗屋的地方', 128, 60);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const b = new THREE.Mesh(new THREE.BoxGeometry(1.1, .4, .04), new THREE.MeshStandardMaterial({ map: t })); b.position.set(1.9, 1.1, 1.95); g.add(b); return g; })();
const nearKennelSite = p => Math.hypot(p.x - KENNEL_SITE.x, p.z - KENNEL_SITE.z) < 2.6;
const throwVelocity = { x: 0, z: 0 };
const DOG_ITEMS = ['dogfood', 'frisbee', 'bowl', 'kennel', 'leash'];
const KENNEL_UP = lv => dog.KENNEL[lv + 1];
function frontOf(d = 1.4) { return [player.pos.x + Math.sin(player.face) * d, player.pos.z + Math.cos(player.face) * d]; }
function dogPrompt(it) {
  if (dog.canRescue(player.pos)) return { label: '🆘 抱小狗上岸', sub: '靠近小狗，按 E 把它抱起来', can: true };
  if (dog.boarding || dog.bath || dog.lesson || dog.returning) return null;
  if (it === 'leash' && !dog.leading && !dog.chained && dog.near(player.pos))
    return { label: '牵住小狗', sub: '牵到萌宠小屋右边的澡盆旁，可以帮它洗澡', can: true };
  const nm = dog.name;
  // 狗链（用户说：拴上时狗链从背包里拿走，解开后回到背包；拴狗它会不开心）
  if (dog.chained && dog.nearAnchor(player.pos) && !it) return { label: `⛓️ 解开${nm}的狗链`, sub: '空着手在拴狗的地方按 E · 狗链会回到背包里', can: true };   // 用户说：走到拴狗的桩子旁边，空着手就能解开
  if (it === 'leash' && dog.near(player.pos) && !dog.chained) return { label: `⛓️ 把${nm}拴起来`, sub: `${dog.kennel && Math.hypot(dog.pos.x - dog.kennel.x, dog.pos.z - dog.kennel.z) < 8 ? '拴在狗屋门口' : '在这里钉个小木桩拴着'} · 它会有点不开心（忠诚 -5）`, can: true };
  if (it === 'dogfood' && dog.nearBowl(player.pos)) return { label: '🦴 往狗盆里加狗粮', sub: `盆里有 ${dog.bowl.food} / 5 份`, can: true };
  if (it === 'bowl') return { label: dog.bowl ? '🥣 把狗盆挪到这里' : '🥣 把狗盆放在这里', sub: '狗饿了会自己来吃', can: true };
  if (it === 'kennel') return dog.kennel ? { label: '🛖 你已经放了一个狗屋', sub: '狗屋放好以后就不能再挪了', can: false } : nearKennelSite(player.pos) ? { label: '🛖 把狗屋盖在这里', sub: '这块地就是专门放狗屋的地方', can: true } : { label: '🛖 狗屋要放在“狗屋的地方”', sub: '空地前面、靠菜园那边有块小木牌，走到那里再按 E', can: false };
  if (it === 'glove' && dog.nearKennel(player.pos)) return { label: demolishT > performance.now() ? '⚠️ 再按一次 E：确定拆掉狗屋' : '🔨 拆掉狗屋', sub: '拆掉就没有了，不会回到背包里', can: true };
  if (dog.nearKennel(player.pos) && !dog.near(player.pos)) { const k = dog.kennel, up = KENNEL_UP(k.lv);
    return up ? { label: `🛖 ${k.lv} 级 ${dog.KENNEL[k.lv].name}`, sub: `去镇政府找镇长升级${dog.mode === 'sleep' ? ` · ${nm}在里面睡觉 💤` : ''}`, can: false }
              : { label: `🛖 ${dog.KENNEL[k.lv].name}（最高级）`, sub: dog.mode === 'sleep' ? `${nm}在里面睡觉 💤` : '晚上狗会回来睡觉', can: false }; }
  if (dog.near(player.pos)) {
    if (it === 'dogfood') return { label: `🦴 喂${nm}`, sub: dog.status(), can: true };
    if (it === 'frisbee') return { label: '🥏 扔飞盘', sub: `${nm}会跑去捡回来`, can: !dog.frisbeeOut };
    if ((nearHomeFence(player.pos) && !nearGate) || pond.nearEdge(player.pos) || gateFirst) return null;   // 让围栏、鱼塘和门口的提示优先
    return { label: `🐶 摸摸${nm}`, sub: `${dog.status()} · ${dog.chained ? '被拴着（空着手走到拴它的木桩 / 狗屋门口按 E 解开）' : dog.moodText()}`, can: true };
  }
  if (it === 'frisbee') return dog.has ? { label: '🥏 扔飞盘', sub: dog.frisbeeOut ? `${nm}正在捡` : `${nm}会跑去捡回来`, can: !dog.frisbeeOut } : { label: '🥏 飞盘', sub: '先去萌宠小屋买一只小狗', can: false };
  if (it === 'bowl') return { label: dog.bowl ? '🥣 把狗盆挪到这里' : '🥣 把狗盆放在这里', sub: '狗饿了会自己来吃', can: true };
  if (it === 'glove' && dog.nearBowl(player.pos)) return { label: '🥣 把狗盆收起来', sub: `里面的 ${dog.bowl.food} 份狗粮也会收回背包`, can: true };
  if (dog.nearBowl(player.pos)) return { label: `🥣 狗盆：还有 ${dog.bowl.food} / 5 份狗粮`, sub: '选中 🦴 狗粮按 E 往里加', can: false };
  return null;
}
function dogAction() {
  if (dog.lesson || dog.waterMode) return false;
  const it = selItem();
  if (dog.boarding || dog.bath || dog.returning) return false;
  if (nearBed && !DOG_ITEMS.includes(it)) return false;
  if (it === 'leash' && !dog.leading && dog.lead(player.pos)) { toast('牵好了，带小狗走到澡盆旁吧。'); return true; }
  if (dog.chained && dog.nearAnchor(player.pos) && !it) { dog.untie(); if (!garden.bag.add('leash', 1)) garden.chest.add('leash', 1); toast(`⛓️ 解开了，${dog.name}好开心（狗链回到背包里了）`); return true; }
  if (it === 'leash' && dog.leading && dog.near(player.pos) && !dog.chained) { garden.bag.take('leash'); const k = dog.tie(); toast(`⛓️ 把${dog.name}拴${k ? '在狗屋门口' : '在这里'}了 · ${dog.name}有点不开心（忠诚 -5）`);
    if (dog.bowl && Math.hypot(dog.bowl.x - dog.pos.x, dog.bowl.z - dog.pos.z) > 4) setTimeout(() => toast('🥣 狗盆离得太远，它够不着：把狗盆挪近一点'), 1800); return true; }
  if (it === 'dogfood' && dog.nearBowl(player.pos)) { if (dog.bowl.food >= 5) { toast('🥣 狗盆满了'); return true; } garden.bag.take('dogfood'); toast(`🦴 加了一份狗粮（盆里 ${dog.fillBowl()} / 5）`); return true; }
  if (dog.near(player.pos) && it === 'dogfood') {
    if (dog.canReward) { toast(dog.reward(player.pos,garden.bag)); garden.saveVisit(); return true; }
    if (dog.full >= 95) { toast(`🐶 ${dog.name}已经吃饱了`); return true; } garden.bag.take('dogfood'); toast(dog.feed()); return true; }
  if (it === 'frisbee') {
    if (!dog.has) { toast('🥏 先去萌宠小屋买一只小狗'); return true; }
    if (dog.frisbeeOut) { toast(`🐶 ${dog.name}正在捡飞盘`); return true; }
    if (!dog.throwFrisbee(player.pos, player.face, throwVelocity, garden.bag)) { toast('先松开狗链，让小狗准备好再扔。'); return true; }
    garden.saveVisit(); renderBag(); stamina.use('work', .5); return true;
  }
  if (it === 'bowl') { const [x, z] = frontOf(); const had = !!dog.bowl; if (!had) garden.bag.take('bowl'); dog.placeBowl(x, z); toast(had ? '🥣 狗盆挪到这里了' : '🥣 狗盆放好了：选中狗粮按 E 往里加'); return true; }   // 已经放了一个：直接挪过来
  if (it === 'kennel') { if (dog.kennel) { toast('🛖 你已经放了一个狗屋（放好就不能再挪了）'); return true; } if (!nearKennelSite(player.pos)) { toast('🛖 狗屋只能放在“狗屋的地方”：空地前面靠菜园那边的小木牌'); return true; } garden.bag.take('kennel'); dog.placeKennel(KENNEL_SITE.x, KENNEL_SITE.z, KENNEL_SITE.face, kennelLvInBag || 1); if (metMayor) publishMe(); kennelLvInBag = 0; try { homesteadStorage.setItem('xcn_kennel_bag_lv', '0'); } catch (e) {} toast('🛖 狗屋放好了（不能再挪了）：晚上狗会回来睡觉'); return true; }
  if (it === 'glove' && dog.nearKennel(player.pos)) {   // 拆狗屋：要按两次 E 确认，拆掉不会回到背包（用户说的）
    if (demolishT < performance.now()) { demolishT = performance.now() + 3000; toast('⚠️ 拆掉就没有了：3 秒内再按一次 E 确定'); return true; }
    demolishT = 0; dog.takeKennel(); toast('🔨 狗屋拆掉了'); return true; }
  if (it === 'glove' && dog.nearBowl(player.pos)) { const n = dog.takeBowl(); garden.bag.add('bowl', 1); if (n) garden.bag.add('dogfood', n); toast('🥣 狗盆收起来了'); return true; }
  if (dog.near(player.pos) && !(nearHomeFence(player.pos) && !nearGate) && !pond.nearEdge(player.pos) && !gateFirst && !BIRD_ITEMS.includes(it) && it !== 'rope' && !(it === 'knife' && loose.nearest(player.pos))) { toast(dog.pet()); return true; }
  return false;
}
// 给狗取名（用户说：可以自己给狗取名）：买的时候弹出来；以后点左边的 🐶 条也能改
function askDogName(isNew) {
  const ui = $('nameUI'), inp = $('nameInput');
  $('nameTitle').textContent = isNew ? '🐶 你有了一只小狗！给它取个名字吧' : `🐶 给${dog.name}改个名字`;
  inp.value = isNew ? '' : dog.name; inp.placeholder = dog.name; ui.classList.add('show'); Object.keys(keys).forEach(k => keys[k] = false);
  setTimeout(() => inp.focus(), 50);
  const done = ok => { ui.classList.remove('show'); const n = inp.value.trim().slice(0, 8);
    if (ok && n) dog.rename(n); toast(isNew ? `🐶 ${dog.name}来到你家了！它会跟着你` : `🐶 现在它叫${dog.name}`); renderDogHud(true); };
  $('nameOk').onclick = () => done(true); $('nameSkip').onclick = () => done(false);
  inp.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); };
}
const [bathX, bathZ] = petStore.tub;
const tub = { x: bathX, z: bathZ };
const practicePool = new THREE.Mesh(new THREE.CircleGeometry(1, 36), new THREE.MeshStandardMaterial({ color: 0x57b8c8, roughness: .36 }));
const poolRim = new THREE.Mesh(new THREE.RingGeometry(1, 1.095, 36), mat(0xa4bbc2));
const [poolX, poolZ] = petStore.practiceCenter;
practicePool.position.set(poolX, .087, poolZ);
practicePool.rotation.set(-Math.PI / 2, 0, SHOP_SPOTS[1].face);
practicePool.scale.set(1.55, 1.85, 1);
poolRim.position.copy(practicePool.position);
poolRim.position.y = .095;
poolRim.rotation.copy(practicePool.rotation);
poolRim.scale.copy(practicePool.scale);
scene.add(practicePool, poolRim);
const attendant = buildAvatar('explorer');
const uniform = mat(0x368987);
attendant.rig.body.material = uniform;
attendant.rig.armL.children[0].material = uniform;
attendant.rig.armR.children[0].material = uniform;
const careBadge = new THREE.Mesh(new THREE.CircleGeometry(.07, 12), mat(0xffefd3));
careBadge.position.set(.17, .08, .37);
attendant.rig.body.add(careBadge);
attendant.root.visible = false;
scene.add(attendant.root);
const attendantHand = new THREE.Vector3();
const caretaker = { pos: attendant.root.position, hand: attendantHand, trail: [] };
const careExit = petStore.careWalk.at(-1);
const careDoor = { x: careExit[0], z: careExit[1] };
const careFront = { x: petStore.front()[0], z: petStore.front()[1] };
const careDestinations = [{ x: -145, z: -120 }, { x: -118, z: 27 }, { x: -94, z: 27 }, { x: -13, z: 12 }];
const routePoint = new THREE.Vector3();
let careRoute = [], careStop = 0, carePause = 0, careLeg = 0, returningToShop = false, wasExpired = false;

function canAttendantWalk(x, z) {
  if (Math.hypot(x, z) > WR - 9 || onPlot(x, z, .8) || (byStream(x, z, .35) && !bridgeHeight({ x, z }))) return false;
  routePoint.set(x, 0, z);
  if (petStore.inside(routePoint)) return false;
  for (const shop of shops) shop.collide(routePoint, .65);
  hall.collide(routePoint, .65);
  if (Math.hypot(routePoint.x - x, routePoint.z - z) > .015) return false;
  return !propGrid.get(propKey(propCell(x), propCell(z)))?.some(([cx, cz, r]) => Math.hypot(x - cx, z - cz) < r + .65);
}
const carePath = (start, end) => villageWalk(start, end, canAttendantWalk, onPath);
function careTargets(points) { return points.map(([x, z]) => ({ x, z })); }

function updateAttendant(dt, t) {
  const booking = dog.boarding;
  const visible = !!booking;
  const pos = caretaker.pos;
  if (visible && !attendant.root.visible) {
    const start = dog.savedPosition;
    const out = !booking.route?.length && start && !petStore.inside(start);
    pos.set(out ? start.x : careFront.x, 0, out ? start.z : careFront.z);
    careRoute = out ? [] : careTargets(petStore.careWalk);
    careStop = 0;
    careLeg = out ? careDestinations.length : 0;
    returningToShop = false;
    wasExpired = false;
    carePause = 2;
    caretaker.trail.length = 0;
  }
  attendant.root.visible = visible;
  if (!visible) return null;
  const raining = !!weather.current.rain;
  if (dog.staffClass && !booking.route?.length && petStore.inside(dog.pos)) dog.startLesson(player.pos, true);
  if (dog.lesson) {
    attendant.animate(dt, 0, false, false);
    caretaker.trail.length = 0;
    return null;
  }
  const withOwner = dog.visiting(player.pos) && !raining;
  let step = 0, dx = dog.pos.x - pos.x, dz = dog.pos.z - pos.z;
  if (withOwner || booking.route?.length) caretaker.trail.length = 0;
  else {
    const expired = booking.until <= Date.now() || raining || dog.staffClass;
    if (expired && !wasExpired && !returningToShop && !petStore.inside(pos)) {
      careLeg = careDestinations.length;
      careRoute = []; careStop = 0; carePause = 0;
    }
    wasExpired = expired;
    if (carePause > 0) carePause -= dt;
    else if (careStop === careRoute.length && !(expired && petStore.inside(pos))) {
      if (returningToShop) {
        returningToShop = false;
        careLeg = 0;
        careRoute = careTargets(petStore.careWalk);
        carePause = 16;
      } else if (careLeg >= careDestinations.length) {
        const route = carePath(pos, careDoor);
        careRoute = route.length ? [...route, careDoor, careFront] : [];
        returningToShop = !!route.length;
        carePause = route.length ? 2.5 : 5;
      } else {
        careRoute = carePath(pos, careDestinations[careLeg++]);
        carePause = 3;
      }
      careStop = 0;
    }
    const next = careRoute[careStop];
    if (next && carePause <= 0 && !(expired && petStore.inside(pos) && !returningToShop)) {
      const distance = Math.hypot(next.x - pos.x, next.z - pos.z);
      if (distance < .06) careStop++;
      else if (Math.hypot(dx, dz) < 3.8) {
        dx = next.x - pos.x;
        dz = next.z - pos.z;
        step = Math.min(distance, dt * (petStore.inside(pos) ? 1.9 : 3));
        const trail = caretaker.trail;
        if (!trail.length || Math.hypot(pos.x - trail.at(-1).x, pos.z - trail.at(-1).z) >= .45) trail.push({ x: pos.x, z: pos.z });
        pos.x += dx / distance * step;
        pos.z += dz / distance * step;
      }
    }
  }
  pos.y = bridgeHeight(pos);
  if (Math.hypot(dx, dz) > .05) {
    const yaw = Math.atan2(dx, dz) - attendant.root.rotation.y;
    attendant.root.rotation.y += Math.atan2(Math.sin(yaw), Math.cos(yaw)) * Math.min(1, dt * 8);
  }
  attendant.animate(dt, step > 0 ? .58 : 0, false, false);
  attendant.rig.armR.rotation.x = step ? -.35 : withOwner ? -.12 : -.55 + Math.sin(t * 2) * .12;
  attendant.rig.handR.getWorldPosition(attendantHand);
  return withOwner || booking.route?.length ? null : caretaker;
}

function boardingStatus() {
  if (dog.boarding.until <= Date.now()) return '寄养已到期，来萌宠小屋接狗或续费。';
  const end = new Date(dog.boarding.until).toLocaleString('zh-CN', {
    month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit',
  });
  return (petStore.inside(dog.pos) ? '在萌宠小屋' : '正在村里散步') + '，寄养到 ' + end + '。';
}
function bathHint() {
  if (!dog.has) return '先去买一只小狗。';
  if (dog.bath?.stage === 'ready') return '洗好了，可以在盆旁领狗。';
  if (dog.bath?.stage === 'washing') return '正在洗澡，可以离开。洗好后会通知你。';
  if (dog.bath) return '小狗正在进澡盆。';
  if (!dog.leading) return '先在狗旁选中狗链按 E 牵狗，然后走到澡盆旁。';
  return '走到店内右手边澡盆旁，等小狗跟上，再把它放进去。';
}
function swimLessonHint() {
  if (!dog.has) return '先买一只小狗';
  if (dog.swims) return '已毕业，可以游过村西小河';
  const progress = `已完成 ${dog.swimClasses} 节`;
  if (dog.lesson) return progress + ' · 正在上课';
  if (dog.swimPack) {
    const today = dog.classToday ? dog.staffClass ? '今天由店员带去上课' : '今天请带小狗到店上课' : '今天已结束，明天再来';
    return `${progress} · 本期剩 ${dog.swimPack.left} 节 · ${today}`;
  }
  return progress + ' · 每期连续五天，每天一节，缺席也计入本期。寄养期间由店员代送。';
}
function nearTub() { return petStore.inside(player.pos) && Math.hypot(player.pos.x-bathX,player.pos.z-bathZ) <= 3; }
function toggleLead() {
  if (dog.leading) { dog.releaseLead(); return '松开狗链了。'; }
  if (!garden.bag.count('leash')) return '背包里需要一条狗链，萌宠小屋有卖。';
  return dog.lead(player.pos) ? '牵好了，出发吧！' : '走到小狗旁边，先解开固定狗链或等它忙完。';
}
$('dogHud').onclick = () => {
  if (!dog.has) return;
  $('dogPanel').hidden = !$('dogPanel').hidden;
  $('dogHud').setAttribute('aria-expanded', String(!$('dogPanel').hidden));
  $('dogFeedback').textContent = dog.boarding ? boardingStatus() : dog.bath ? bathHint() : '靠近小狗发口令，做对后可以喂一份狗粮。';
  renderDogHud(true);
};
$('dogClose').onclick = () => {
  $('dogPanel').hidden = true;
  $('dogHud').setAttribute('aria-expanded', 'false');
};
$('dogVisit').onclick = () => {
  $('dogFeedback').textContent = dog.visit(player.pos);
  renderDogHud(true);
};
$('dogRename').onclick = () => askDogName(false);
$('dogLead').onclick = () => { $('dogFeedback').textContent = toggleLead(); renderDogHud(true); };
$('dogCall').onclick = () => {
  const [x, z] = petStore.door();
  let message;
  if (dog.boarding) message = '小狗在寄养，去萌宠小屋接它吧。';
  else if (dog.chained) message = '小狗拴在桩上，先去解开狗链。';
  else if (dog.returning) message = '小狗已经在跑过来了。';
  else if (dog.bath && dog.bath.stage !== 'ready') message = '等洗完澡再唤它。';
  else if (dog.frisbeeOut) message = '小狗正在捡飞盘，等它忙完吧。';
  else if (dog.callBack({ x, z })) message = '小狗听到了，正在跑向你。';
  if (message) $('dogFeedback').textContent = message;
  renderDogHud(true);
};
$('dogCommands').onclick = e => {
  const command = e.target.dataset.command;
  if (command) { $('dogFeedback').textContent = dog.train(command,player.pos); renderDogHud(true); }
};
$('dogReward').onclick = () => { $('dogFeedback').textContent = dog.reward(player.pos,garden.bag); garden.saveVisit(); renderBag(); };
addEventListener('pagehide', () => dog.save());
document.addEventListener('visibilitychange', () => { if (document.hidden) dog.save(); });
let dogHudT = 0;
function renderDogHud(now) {
  if (!now && (dogHudT -= 1) > 0) return; dogHudT = 20;
  const el = $('dogHud'); el.style.display = dog.has || dog.died ? '' : 'none';
  if (!dog.has) { $('dogPanel').hidden = true; el.textContent = dog.died ? dog.name + (dog.deathCause === 'water' ? '没能游回岸边' : '因长期挨饿去世了') : ''; return; }
  el.textContent = `🐶 ${dog.name} 🍖 ${Math.round(dog.full)}% · ❤️ ${Math.round(dog.loyal)} · ${dog.condition}`;
  if (dog.boarding) el.textContent = '🐾 ' + dog.name + ' · ' + (dog.visiting(player.pos) ? '正在陪玩' : boardingStatus());
  else if (dog.bath) el.textContent = dog.bath.stage === 'ready' ? '🛁 洗好了 · 接狗或让它跑回来' : '🛁 ' + bathHint();
  else if (dog.lesson) el.textContent = '🏊 ' + dog.name + '正在上游泳课';
  else if (dog.waterMode === 'struggle') el.textContent = '🆘 ' + dog.name + '掉进深水了';
  else if (dog.waterMode === 'swim') el.textContent = '🌊 ' + dog.name + '正在游泳';
  else if (dog.returning) el.textContent = '🐾 小狗正在跑回来';
  else el.textContent += dog.leading ? ' · 已牵住 · 训练小狗' : ' · 训练小狗';
  $('dogCall').textContent = dog.bath?.stage === 'ready' ? '让它跑回来' : '唤小狗过来';
  $('dogVisit').hidden = !dog.boarding;
  $('dogLead').textContent = dog.leading ? '松开狗链' : '牵住小狗';
  $('dogReward').disabled = !dog.canReward || !dog.near(player.pos);
  $('dogTitle').textContent = dog.name + ' · 飞盘练习 ' + (dog.skills.fetch || 0) + '/' + MASTERY + (dog.swims ? ' · 已学会游泳' : '');
  for (const button of $('dogCommands').children) {
    const key = button.dataset.command;
    button.textContent = commands[key] + ' ' + (dog.skills[key] || 0) + '/' + MASTERY;
  }
  el.classList.toggle('hungry', dog.full < 40);
}
// ---------- 体力：睡觉、吃东西、第一人称 ----------
const Y_AXIS = new THREE.Vector3(0, 1, 0), Q_LIE = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, Math.PI / 2, 'XYZ'));
function goSleep(s) {
  if (stamina.value >= STA_MAX - .5) return toast('💪 体力是满的，还不困');
  sleeping = s; stamina.sleep(s.rate); Object.keys(keys).forEach(k => keys[k] = false);
  document.body.classList.add('sleeping'); toast(`💤 躺下睡觉了 —— 时间照常走，睡够了按 E 起床`);
}
function wakeUp() {
  if (!sleeping) return; const s = sleeping; sleeping = null; stamina.wake(); document.body.classList.remove('sleeping');
  player.pos.set(s.x + Math.sin(s.yaw) * 1.5, s.y, s.z + Math.cos(s.yaw) * 1.5); player.vy = 0;
  toast(`☀️ 起床了，体力 ${Math.round(stamina.value)}`);
}
function eatSelected() {
  const k = selItem(); if (!FOOD[k]) return;
  if (stamina.value >= STA_MAX - .5) return toast('😊 已经吃饱了');
  if (!garden.bag.take(k)) return;
  const n = stamina.eat(k); renderBag(); toast(`😋 吃了 1 个${itemInfo(k).name}，体力 +${Math.round(n)}`);
}
let thirdPersonPitch = cam.pitch;
function toggleView() {
  firstPerson = !firstPerson;
  if (firstPerson) {
    thirdPersonPitch = cam.pitch;
    cam.pitch = 0;
  } else cam.pitch = thirdPersonPitch;
  $('viewBtn').textContent = firstPerson ? '🎥 第三人称 (V)' : '👁️ 第一人称 (V)';
  toast(firstPerson ? '👁️ 第一人称：用自己的眼睛看' : '🎥 第三人称');
}
$('viewBtn').onclick = toggleView;
let staShown = -1;
function renderSta() {
  const v = Math.round(stamina.value); if (v === staShown && !sleeping) return; staShown = v;
  const el = $('sta'); el.querySelector('i').style.width = v + '%'; el.querySelector('b').textContent = v;
  el.classList.toggle('low', v < 25); el.classList.toggle('zero', v <= 0); el.classList.toggle('zz', !!sleeping);
}
// ---------- 小卖部：买种子、树苗、蜡烛、杀虫剂；把菜卖掉换菜币 ----------
function renderPowerMeter() {
  $('powerBalance').textContent = `电费余额 ${house.creditText()} 菜币，钱包有 ${garden.wallet.get()} 菜币。`;
}
function openPowerMeter() {
  Object.keys(keys).forEach(key => { keys[key] = false; });
  $('powerReceipt').textContent = '';
  renderPowerMeter();
  $('powerMeter').showModal();
}
$('powerClose').onclick = () => $('powerMeter').close();
$('powerForm').onsubmit = event => {
  event.preventDefault();
  const amount = $('powerAmount').valueAsNumber;
  $('powerReceipt').textContent = house.addPowerCredit(amount) ? `已充值 ${amount} 菜币。` : '钱包余额不足，或充值金额无效。';
  renderMoney();
};
function renderMoney() { if ($('powerMeter').open) renderPowerMeter(); $('money').innerHTML = `<b>🥕 ${garden.wallet.get()}</b> 菜币`; }
let swimmingMenuDay;
let boardingDays = 1;
function renderShop() {
  $('shopMoney').textContent = garden.wallet.get();
  $('shopUI').querySelector('[data-t="care"]').hidden = curShop !== 'pet';
  $('careReceipt').hidden = shopTab !== 'care' || !$('careReceipt').textContent;
  document.querySelectorAll('#shopUI .tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === shopTab));
  if (shopTab === 'buy') {
    $('shopList').innerHTML = SHOP_ITEMS.map((it, i) => { if (shopOf(it) !== curShop) return '';
      if (Object.hasOwn(BUCKET_UPGRADES, it.key)) {
        const spec = BUCKET_UPGRADES[it.key], upgraded = garden.water.capacity >= spec.capacity;
        return `<div class="row"><span class="ic">🪣</span><span class="nm">${spec.name}<small>容量 ${spec.capacity} 份，买下后替换快捷栏里的水桶。</small></span>
          <span class="pr">🥕 ${spec.price}</span><button data-i="${i}" data-n="1" ${upgraded || garden.wallet.get() < spec.price ? 'disabled' : ''}>${upgraded ? '容量已达标' : '升级水桶'}</button></div>`;
      }
      if (Object.hasOwn(IRRIGATORS, it.key)) {
        const owned = garden.water.owns(it.key), selected = garden.water.active === it.key;
        return `<div class="row"><span class="ic">🚿</span><span class="nm">${itemInfo(it.key).name}<small>${it.note}</small></span>
          <span class="pr">${owned ? '已购买' : '🥕 ' + it.price}</span><button data-i="${i}" data-n="1"
          ${selected || (!owned && garden.wallet.get() < it.price) ? 'disabled' : ''}>${selected ? '使用中' : owned ? '切换' : '购买'}</button></div>`;
      }
      const info = itemInfo(it.key), lock = false, poor = garden.wallet.get() < it.price;
      return `<div class="row${lock ? ' lock' : ''}"><span class="ic">${info.seed ? `<span class="pk"><b>${info.sub}</b></span>` : itemIconMarkup(it.key, info.icon)}</span>
        <span class="nm">${info.name}<small>${lock ? `菜园 ${it.lv} 级才能买` : it.note || ''}</small></span><span class="pr">🥕 ${it.price}</span>
        <button data-i="${i}" data-n="1" ${lock || poor ? 'disabled' : ''}>买 1 个</button>${it.once ? '' : `<button data-i="${i}" data-n="5" ${lock || garden.wallet.get() < it.price * 5 ? 'disabled' : ''}>买 5 个</button>`}</div>`; }).join('');
  } else if (shopTab === 'care') {
    swimmingMenuDay = classDay(Date.now());
    $('shopList').innerHTML = Object.entries(petServices).map(([key, service]) => {
      let detail = key === 'bath' ? bathHint() : '为生病的小狗治疗';
      if (!dog.has) detail = '先去「买东西」买一只小狗';
      else if (dog.boarding) detail = '寄养照料已包括洗澡和治疗';
      else if (key === 'treat' && !dog.canCare(key)) detail = '小狗目前很健康';
      else if (!(key === 'bath' && dog.bath?.stage === 'ready') && garden.wallet.get() < service.price) detail = '菜币不足';
      const disabled = key === 'bath' ? !dog.has || dog.boarding || (dog.bath ? dog.bath.stage !== 'ready' : garden.wallet.get() < service.price) : !dog.canCare(key) || garden.wallet.get() < service.price;
      return `<div class="row"><span class="ic">${service.icon}</span><span class="nm">${service.name}<small>${detail}</small></span><span class="pr">${key === 'bath' && dog.bath?.stage === 'ready' ? '已付款' : '🥕 ' + service.price}</span><button data-care="${key}" ${disabled ? 'disabled' : ''}>${key === 'bath' ? (dog.bath?.stage === 'ready' ? '领回小狗' : '把狗放进澡盆') : '治疗'}</button></div>`;
    }).join('');
    $('shopList').insertAdjacentHTML('beforeend', `<div class="row">
      <span class="ic">🏊</span><span class="nm">小狗游泳课<small>${swimLessonHint()}</small></span>
      ${!dog.swims && !dog.swimPack ? `<span class="pr">🥕 ${CLASS_PRICE} / 期</span>
        <button data-care="swim-enroll" ${!dog.has || garden.wallet.get() < CLASS_PRICE ? 'disabled' : ''}>报名五节课</button>`
        : `<button data-care="swim-attend" ${dog.swims || dog.lesson || !dog.classToday || dog.boarding ? 'disabled' : ''}>${dog.swims ? '已毕业' : dog.lesson ? '上课中' : dog.staffClass ? '店员代送' : '上今天的课'}</button>`}
    </div>`);
    const choices = Array.from({ length: BOARDING_MAX_DAYS }, (_, i) => {
      const days = i + 1;
      return `<option value="${days}" ${days === boardingDays ? 'selected' : ''}>${days} 天 · ${days * BOARDING_PRICE} 菜币</option>`;
    }).join('');
    $('shopList').insertAdjacentHTML('beforeend', `<div class="row boarding">
      <span class="ic">🐾</span><span class="nm">预约寄养<small>${dog.boarding ? boardingStatus() : '带小狗到店门口或柜台。店员会带小狗走村里的路和桥，也包喂食、洗澡和治疗。散步时也可以陪玩。'}</small></span>
      <select id="boardingDays" aria-label="寄养天数">${choices}</select>
      <button data-care="board" ${dog.has ? '' : 'disabled'}>${dog.boarding ? '续费' : '确认寄养'}</button>
      ${dog.boarding ? '<button data-care="pickup">接小狗</button>' : ''}
    </div>`);

  } else {
    const rows = []; const seen = new Set();
    garden.bag.slots.forEach(sl => { if (!sl || seen.has(sl.key) || !shopSalePrice(sl.key, curShop)) return; seen.add(sl.key);
      const info = itemInfo(sl.key), n = garden.bag.count(sl.key), p = shopSalePrice(sl.key, curShop);
      rows.push(`<div class="row"><span class="ic">${itemIconMarkup(sl.key, info.icon)}</span><span class="nm">${info.name}<small>背包里有 ${n} 个${SHOP_ITEMS.some(x => x.key === sl.key) ? ` · 买的时候 ${SHOP_ITEMS.find(x => x.key === sl.key).price}` : ''}</small></span><span class="pr">🥕 ${p} / 个</span>
        <button data-k="${sl.key}" data-n="1">卖 1 个</button><button data-k="${sl.key}" data-n="${n}">全部卖掉（${n * p}）</button></div>`); });
    $('shopList').innerHTML = rows.join('') || (curShop === 'furniture'
      ? '<div class="empty">背包里没有可出售的家具或装饰品。</div>'
      : '<div class="empty">背包里没有这家店收购的物品。</div>');
  }
}
$('shopList').addEventListener('change', e => {
  if (e.target.id === 'boardingDays') boardingDays = Number(e.target.value);
});
$('shopList').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  if (shopTab === 'care' && curShop === 'pet') {
    const key = b.dataset.care;
    if (key === 'board' || key === 'pickup') {
      const days = Number($('boardingDays').value);
      const cost = days * BOARDING_PRICE;
      const atShop = petStore.inside(player.pos) || petStore.atEntrance(player.pos);
      const dogAtShop = petStore.inside(dog.pos) || petStore.atEntrance(dog.pos);
      let message;
      if (!atShop) message = '请到萌宠小屋门口或柜台办理。';
      else if (key === 'pickup') message = dog.pickUpBoarding(player.pos) ? '接到小狗了！' : '走到小狗旁边来接它。';
      else if (!dog.boarding && !dogAtShop) message = '小狗还没走到这里。带它到萌宠小屋的门口再试。';
      else if (dog.chained) message = '小狗还拴在固定的桩上，先解开狗链。';
      else if (dog.lesson || dog.bath || dog.returning || dog.frisbeeOut) message = '等小狗忙完，再办理寄养。';
      else if (garden.wallet.get() < cost) message = `需要 ${cost} 菜币，余额只有 ${garden.wallet.get()}。`;
      else {
        const [x, z] = petStore.front();
        const route = dog.boarding || petStore.inside(dog.pos) ? [] : [{ x, z }];
        if (dog.board(player.pos, days, garden.wallet, route)) {
          message = `已支付 ${cost} 菜币，寄养 ${days} 天。` + boardingStatus();
        } else {
          message = dog.boarding ? '续费后剩余寄养时间最多为 7 天。' : '再靠近小狗一点，然后确认寄养。';
        }
      }
      $('careReceipt').textContent = message;
      renderShop(); renderMoney(); renderDogHud(true); return;
    }
    if (key === 'bath') {
      let message = bathHint();
      if (nearTub() && dog.bath?.stage === 'ready' && dog.collect(player.pos)) message = '接到小狗了！';
      else if (nearTub() && petStore.inside(dog.pos) && dog.startBath(player.pos, tub, garden.wallet)) {
        message = `已支付 ${petServices.bath.price} 菜币。小狗正在进盆，洗澡约一分钟。`;
      } else if (dog.bath?.stage === 'ready') message = '走到澡盆旁来领小狗。';
      $('careReceipt').textContent = message; renderShop(); renderMoney(); renderDogHud(true); return;
    }
    if (key === 'swim-enroll' || key === 'swim-attend') {
      const inside = petStore.inside(player.pos);
      let message = swimLessonHint();
      if (key === 'swim-enroll' && petStore.near(player.pos) && dog.enrollLesson(garden.wallet)) {
        message = !dog.classToday ? '报名成功！新一期从明天开始。' : '报名成功！五天从今天开始。' + (dog.staffClass ? '今天店员会带小狗上课。' : '带小狗进店后，点「上今天的课」。');
      } else if (key === 'swim-attend') {
        if (!inside || !petStore.inside(dog.pos) || !dog.near(player.pos)) message = '先带小狗进店，然后走到它身边。';
        else if (dog.startLesson(player.pos)) message = '开始上课！小狗会走到练习池。';
        else if (dog.sick) message = '小狗生病了，先看病再上课。';
        else message = '等小狗忙完再来上今天的课。';
      }
      renderShop(); renderMoney(); renderDogHud(true);
      $('careReceipt').textContent = message;
      return;
    }
    if (key !== 'treat' || !dog.receiveCare(key, garden.wallet)) return renderShop();
    $('careReceipt').textContent = `🩺 ${dog.name}康复啦！`;
    renderShop(); renderMoney(); renderDogHud(true); return;
  }
  if (shopTab === 'buy') {
    const it = SHOP_ITEMS[+b.dataset.i], n = +b.dataset.n;
    if (!it || shopOf(it) !== curShop || !Number.isInteger(n) || n < 1) return;
    const cost = it.price * n;
    if (Object.hasOwn(BUCKET_UPGRADES, it.key)) {
      if (garden.water.upgradeBucket(it.key)) toast(`🪣 水桶容量升到 ${garden.water.capacity} 份，去小溪就能装满。`);
      renderShop(); renderBag(); renderMoney(); return;
    }
    if (Object.hasOwn(IRRIGATORS, it.key)) {
      if (garden.water.equip(it.key)) toast(itemInfo(it.key).name + '已装在自家菜园入口旁。');
      showTank(); renderShop(); renderMoney(); return;
    }
    if (it.key === 'knife' && (garden.bag.count('knife') || garden.chest.count('knife'))) { toast('🔪 你已经有菜刀了'); return; }
    if (it.key === 'leash' && (dog.chained || garden.bag.count('leash') || garden.chest.count('leash'))) { toast('⛓️ 你已经有狗链了'); return; }
    if (it.key === 'kennel' && (dog.kennel || garden.bag.count('kennel') || garden.chest.count('kennel'))) { toast('🛖 你已经有一个狗屋了'); return; }
    // 动物的房子（鸡舍、牛棚、羊圈、猪圈、鸭棚）：买了先放进背包，再走到它自己的那块地上按 E 盖（用户说的）
    const KIT = { coopkit: coop, cowshed: cows, sheeppen: sheep, pigsty: pigs, duckhouse: ducks, pondkit: pond };
    const WATER = { fry: 'fish', shrimpling: 'shrimp', crabling: 'crab' };
    if (WATER[it.key]) { const k = WATER[it.key];
      if (!pond.built) { toast('要先挖鱼塘'); return; }
      if (pond.lv < CRITTER[k].minLv) { toast('螃蟹要 2 级鱼塘（有石头）才能养：先升级鱼塘'); return; }
      if (pond.count >= pond.cap) { toast(`${pond.name}住满了（${pond.cap} 只）：先升级`); return; }
      if (!garden.wallet.spend(it.price)) { toast('菜币不够'); return; }
      pond.add(k, false); renderShop(); renderMoney(); toast(`${itemInfo(it.key).icon} 买了${itemInfo(it.key).name}，已经放进鱼塘了`); return; }
    if (it.key === 'birdhouse' && (birds.built || garden.bag.count('birdhouse') || garden.chest.count('birdhouse'))) { toast('🏡 你已经有鸟屋了'); return; }
    if (it.key === 'rope' && (loose.led || garden.bag.count('rope') || garden.chest.count('rope'))) { toast('🪢 你已经有牵绳了'); return; }
    if (it.key === 'bugnet' && (garden.bag.count('bugnet') || garden.chest.count('bugnet'))) { toast('🥍 你已经有蝴蝶网了'); return; }
    if (it.key === 'net' && (garden.bag.count('net') || garden.chest.count('net'))) { toast('🥅 你已经有渔网了'); return; }
    if (it.key === 'rod' && (garden.bag.count('rod') || garden.chest.count('rod'))) { toast('🎣 你已经有鱼竿了'); return; }
    if (KIT[it.key] && (KIT[it.key].built || garden.bag.count(it.key) || garden.chest.count(it.key))) { toast(`你已经有${itemInfo(it.key).name}了`); return; }
    const BABY = { calf: cows, lamb: sheep, piglet: pigs, duckling: ducks };
    if (BABY[it.key]) { const r = BABY[it.key];
      if (!r.built) { toast(`要先盖${r.K.home[1].slice(1)}`); return; }
      if (r.count >= r.cap) { toast(`${r.homeName}住满了（${r.cap} 只）：先升级`); return; }
      if (!garden.wallet.spend(it.price)) { toast('菜币不够'); return; }
      r.addAnimal(false); renderShop(); renderMoney(); toast(`${itemInfo(it.key).icon} 买了一只${r.K.baby}，已经放进${r.homeName}了`); return; }
    if (it.key === 'shears' && (garden.bag.count('shears') || garden.chest.count('shears'))) { toast('✂️ 你已经有剪刀了'); return; }
    if (it.key === 'chick') {
      if (!coop.built) { toast('要先有鸡舍：拆掉了就在这里再买一个'); return; }
      if (coop.count >= coop.cap) { toast(`🐔 ${coop.name}住满了（${coop.cap} 只）：先升级鸡舍`); return; }
      if (!garden.wallet.spend(it.price)) { toast('菜币不够'); return; }
      coop.addHen(false); toast('🐣 买了一只小鸡，已经放进你的鸡舍了'); renderShop(); renderMoney(); return;
    }
    if (it.key === 'puppy') {
      if (dog.has) { toast(`🐶 你已经有${dog.name}了`); return; }
      if (!garden.wallet.spend(it.price)) { toast('菜币不够'); return; }
      dog.adopt(); renderShop(); renderMoney(); closeShop(); askDogName(true); return;
    }
    if (garden.bag.room(it.key) < n) { toast('🎒 背包放不下了，先把东西放进箱子'); return; }
    if (!garden.wallet.spend(cost)) { toast('菜币不够'); return; }
    garden.bag.add(it.key, n); toast(`买到 ${n} 个${itemInfo(it.key).name}，花了 ${cost} 菜币`);
  } else {
    const k = b.dataset.k, n = +b.dataset.n;
    const price = shopSalePrice(k, curShop);
    if (!price || !Number.isInteger(n) || n < 1) return;
    if (garden.bag.take(k, n) && (k !== 'cagebird' || (birds.soldCaged(n), true))) { const proceeds = price * n; garden.wallet.add(proceeds); if (Object.hasOwn(CROPS, k) && CROPS[k].kind !== 'tree') garden.recordActivity('sell', proceeds); toast(`卖掉 ${n} 个${itemInfo(k).name}，得到 ${proceeds} 菜币`); }
  }
  renderShop(); renderBag(); renderMoney();
});
document.querySelectorAll('#shopUI .tabs button').forEach(b => b.onclick = () => { shopTab = b.dataset.t; renderShop(); });
function openShop(kind = 'general') { $('careReceipt').textContent = ''; shopTab = kind === 'pet' && dog.has ? 'care' : 'buy'; curShop = kind; const S = SHOPS[kind]; $('shopTitle').textContent = `${S.icon} ${S.name}`; $('shopUI').querySelector('.box').style.borderColor = S.a; shopOpen = true; renderShop(); $('shopUI').classList.add('show'); Object.keys(keys).forEach(k => keys[k] = false); }
function closeShop() { shopOpen = false; $('shopUI').classList.remove('show'); }
$('shopClose').onclick = closeShop;
renderMoney(); setInterval(renderMoney, 1000);

// ---------- 箱子：走到旁边按 E 打开；拖动格子搬东西，点一下整格搬到另一边 ----------
let nearShop = false, shopOpen = false, shopTab = 'buy';
let gateFirst = false;   // 站在门跟前：按 E 先开关门（用户说养动物的地方都开不了门）
let nearGate = null; const GATE_NAME = g => g.name || '栅栏门';
// 所有能开关的门：大门、空地侧门、菜园门、鸡舍小门、牛棚羊圈的门、狗狗乐园的小门
const allGates = () => [garden.gate, homeGate, ...HOME_GAPS.map(g => g.gate), coop.gate, cows.gate, sheep.gate, pigs.gate, ducks.gate, dog.yardGate].filter(Boolean);
// 栅栏门：E 开关；选中 🔑 钥匙按 E 上锁 / 开锁
function gateInfo(g, item) {
  const nm = GATE_NAME(g);
  if (item === 'key') return g.locked ? { label: `🔓 用钥匙打开${nm}的锁`, sub: '这是你自己家的钥匙', can: true } : { label: `🔒 把${nm}锁上`, sub: '锁上以后，没有钥匙就进不来', can: true };
  if (g.locked) return { label: `🔒 ${nm}锁着`, sub: '选中背包里的 🔑 钥匙，再按 E 开锁', can: false };
  return { label: g.open ? `🚪 关上${nm}` : `🚪 打开${nm}`, sub: '选中 🔑 钥匙可以上锁', can: true };
}
function gateAct(g, item) {
  const nm = GATE_NAME(g);
  let message;
  if (item === 'key') {
    g.setLock(!g.locked);
    message = g.locked ? `🔒 ${nm}锁上了` : `🔓 ${nm}开锁了`;
  } else {
    if (g.locked) return `🔒 ${nm}锁着 —— 选中 🔑 钥匙再按 E`;
    message = g.toggle() ? `🚪 ${nm}开了` : `🚪 ${nm}关上了`;
  }
  if (g === garden.gate && metMayor) publishMe();
  return message;
}
let nearBox = false, nearHouse = null, nearVisitorDoor = null, chestOpen = false, drag2 = null, boxName = 'chest';
const BOX_TITLE = { chest: '📦 我的箱子', get cabinet() { return `🗄️ 柜子（${HOUSE_NAMES[house.level]} · ${house.cabinet.cap} 格）`; }, safe: '🔐 保险箱（12 格）' };
function cellHTML(c, i, sl) {
  if (!sl) return `<div class="slot" data-c="${c}" data-i="${i}"></div>`;
  const it = itemInfo(sl.key);
  return it.seed ? `<div class="slot seed" data-c="${c}" data-i="${i}" title="${it.name}"><span class="pk"><b>${it.sub}</b></span><i>${sl.n}</i></div>`
                 : `<div class="slot${foodLook(sl.key)}" data-c="${c}" data-i="${i}" title="${it.name}"><span class="veg">${itemIconMarkup(sl.key, it.icon)}</span><i>${sl.n}</i></div>`;
}
function renderChest() {
  const ch = garden.box(boxName), bg = garden.bag;
  $('chestTitle').textContent = BOX_TITLE[boxName];
  $('chestGrid').style.gridTemplateColumns = `repeat(${ch.cap > 9 ? 6 : 9}, ${isTouch ? 40 : 46}px)`;
  $('chestGrid').innerHTML = Array.from({ length: ch.cap }, (_, i) => cellHTML(boxName, i, ch.slots[i])).join('');
  $('chestBag').innerHTML = Array.from({ length: bg.cap }, (_, i) => cellHTML('bag', i, bg.slots[i])).join('');
}
function openChest(name = 'chest') { boxName = name; chestOpen = true; renderChest(); $('chestUI').classList.add('show'); Object.keys(keys).forEach(k => keys[k] = false); }
function closeChest() { chestOpen = false; $('chestUI').classList.remove('show'); renderBag(); }
$('chestClose').onclick = closeChest;
$('chestUI').addEventListener('pointerdown', e => {
  const c = e.target.closest('.slot'); if (!c || !c.querySelector('i')) return;
  e.preventDefault();
  const ghost = c.cloneNode(true); ghost.classList.add('ghost'); document.body.appendChild(ghost);
  drag2 = { c: c.dataset.c, i: +c.dataset.i, x: e.clientX, y: e.clientY, moved: false, ghost, el: c };
  ghost.style.left = e.clientX + 'px'; ghost.style.top = e.clientY + 'px';
});
addEventListener('pointermove', e => {
  if (!drag2) return;
  if (Math.hypot(e.clientX - drag2.x, e.clientY - drag2.y) > 6) { drag2.moved = true; drag2.el.classList.add('lift'); drag2.ghost.classList.add('show'); }
  drag2.ghost.style.left = e.clientX + 'px'; drag2.ghost.style.top = e.clientY + 'px';
});
addEventListener('pointerup', e => {
  if (!drag2) return;
  const d = drag2; drag2 = null; d.ghost.remove(); d.el.classList.remove('lift');
  if (!d.moved) { garden.quickMove(d.c, d.i, d.c === 'bag' ? boxName : 'bag'); renderChest(); return; }            // 点一下：整格搬到另一边
  const t = document.elementFromPoint(e.clientX, e.clientY)?.closest('#chestUI .slot');
  if (t) garden.moveItem(d.c, d.i, t.dataset.c, +t.dataset.i);
  renderChest();
});
renderBag();
garden.on(ev => { if (ev === 'allEaten') toast('😱 有一块田的菜被虫子吃光了！'); });
if (ME?.profile?.role === 'admin') {
  $('dbg').hidden = false;
  if (workbenchLevel === 2) {
    $('dbgWorkbench').disabled = true;
    $('dbgWorkbench').textContent = '工作台已是二级';
  }
  $('dbgWorkbench').onclick = () => {
    if (upgradeWorkbench()) toast('🛠️ 工作台已升到二级，家具配方已解锁。');
  };
  // 管理员测试面板：切换菜园等级、加快生长、送种子、重置
  function renderDbg() {
    $('dbgLv').innerHTML = Object.keys(LEVELS).map(l => `<button class="${+l === garden.level ? 'on' : ''}" data-l="${l}">${l} 级 · ${LEVELS[l]} 块</button>`).join('');
    $('dbgSp').innerHTML = [1, 10, 60, 600].map(v => `<button class="${v === garden.speed ? 'on' : ''}" data-v="${v}">${v}×</button>`).join('');
    $('dbgLv').querySelectorAll('button').forEach(b => b.onclick = () => { garden.debug.setLevel(+b.dataset.l); renderDbg(); toast(`菜园变成 ${b.dataset.l} 级：${LEVELS[b.dataset.l]} 块田`); });
    $('dbgSp').querySelectorAll('button').forEach(b => b.onclick = () => { garden.debug.setSpeed(+b.dataset.v); renderDbg(); toast(`生长速度 ${b.dataset.v} 倍`); });
  }
  renderDbg();
  $('dbgSeeds').onclick = () => { const n = garden.debug.giveSeeds(); renderBag(); toast(n ? `🎁 送了 ${n} 种种子，每种 5 颗` : '🎒 背包满了，先把东西放进箱子'); };
  const materials = new Set([
    ...Object.keys(benchUpgrade),
    ...Object.values(TOOL_RECIPES).flatMap(recipe => Object.keys(recipe)),
    ...Object.values(FURNITURE_RECIPES).flatMap(recipe => Object.keys(recipe)),
    'coal', 'iron_ore',
  ]);
  $('dbgMaterial').replaceChildren(...[...materials].map(key => new Option(itemInfo(key).name, key)));
  $('dbgGiveMaterial').onclick = () => {
    const key = $('dbgMaterial').value;
    const count = $('dbgMaterialCount').valueAsNumber;
    if (!materials.has(key) || !Number.isInteger(count) || count < 1 || count > 999) {
      return toast('请选择材料，并输入 1 到 999 的整数。');
    }
    const inBag = Math.min(count, garden.bag.room(key));
    const inChest = count - inBag;
    if (inChest > garden.chest.room(key)) return toast('背包和菜园箱子的空间不够。');
    if (inBag) garden.bag.add(key, inBag);
    if (inChest) garden.chest.add(key, inChest);
    garden.saveVisit();
    renderBag();
    toast(`已领取 ${count} 个${itemInfo(key).name}${inChest ? `，其中 ${inChest} 个放入菜园箱子。` : '。'}`);
  };
  $('dbgMoney').onclick = () => { garden.wallet.add(100); renderMoney(); toast('🥕 送了 100 菜币'); };
  $('dbgCandle').onclick = () => { const ok = house.debug.giveCandles(garden.bag); renderBag(); toast(ok ? '🕯️ 送了 3 根蜡烛' : '🎒 背包满了'); };
  $('dbgTrees').onclick = () => { if (garden.level < 2) return toast('🔒 菜园 2 级以上才能种果树'); const n = garden.debug.giveTrees(); renderBag(); toast(n ? `🌳 送了 ${n} 种树苗，每种 2 棵` : '🎒 背包满了，先把东西放进箱子'); };
  $('dbgReset').onclick = () => { if (confirm('把菜园和背包都清空，重新开始？')) garden.debug.reset(); };
  $('dbgToggle').onclick = () => $('dbg').classList.toggle('open');
  // 在面板里滑动 / 滚轮时，不要让镜头跟着转、跟着缩放
  ['wheel', 'touchstart', 'touchmove', 'pointerdown', 'mousedown'].forEach(ev => $('dbg').addEventListener(ev, e => e.stopPropagation(), { passive: true }));
  function renderDbgHouse() {
    $('dbgHouse').innerHTML = [1, 2, 3, 4, 5].map(l => `<button class="${l === house.level ? 'on' : ''}" data-l="${l}">${l} 级 · ${HOUSE_NAMES[l]}</button>`).join('');
    $('dbgHouse').querySelectorAll('button').forEach(b => b.onclick = () => {
      if (sleeping) wakeUp();
      const l = +b.dataset.l, up = l > house.level; house.debug.setLevel(l); garden.setGreenhouse(house.greenhouseBeds()); renderDbgHouse();
      // 人在房子里面的话，挪到门口，免得卡在墙里
      if (house.inside(player.pos) || Math.hypot(player.pos.x - house.doorWorld()[0], player.pos.z - house.doorWorld()[1]) < 16) { [player.pos.x, player.pos.z] = house.doorWorld(); player.pos.y = 0; }
      toast(`🏠 房子${up ? '升级' : '变'}成 ${l} 级：${HOUSE_NAMES[l]}`);
    });
  }
  renderDbgHouse();
  $('dbgOil').onclick = () => { const ok = garden.bag.add('oil', 3); renderBag(); toast(ok ? '🛢️ 送了 3 瓶灯油' : '🎒 背包满了'); };
  $('dbgStaFull').onclick = () => { stamina.set(STA_MAX); toast('💪 体力满了'); };
  $('dbgDog').onclick = () => { if (dog.has) return toast(`🐶 已经有${dog.name}了`); dog.adopt(); askDogName(true); };
  $('dbgDogStuff').onclick = () => { const ok = garden.bag.add('bowl', 1) && garden.bag.add('dogfood', 10) && garden.bag.add('frisbee', 1) && garden.bag.add('leash', 1); renderBag(); toast(ok ? '🎁 送了狗盆、10 份狗粮、飞盘、狗链' : '🎒 背包满了，先把东西放进箱子'); };
  $('dbgKennel').onclick = () => { if (!dog.has) dog.adopt(); if (dog.kennel) dog.setKennelLevel(dog.kennel.lv % 3 + 1); else dog.placeKennel(KENNEL_SITE.x, KENNEL_SITE.z, KENNEL_SITE.face, 1); toast(`🛖 狗屋：${dog.kennel.lv} 级 ${dog.KENNEL[dog.kennel.lv].name}（再点一下换下一级）`); };
  $('dbgCoopLv').onclick = () => { const l = coop.lv % 3 + 1; coop.debug.setLevel(l); toast(`🐔 鸡舍：${l} 级 ${COOP[l].name}（再点换下一级）`); };
  $('dbgChick').onclick = () => { toast(coop.addHen(true) ? '🐔 送了一只母鸡' : '🐔 鸡舍住满了'); };
  $('dbgEggs').onclick = () => { coop.debug.layNow(); toast('🥚 所有母鸡马上下蛋'); };
  $('dbgFeed').onclick = () => { const ok = garden.bag.add('chickfeed', 10); renderBag(); toast(ok ? '🌾 送了 10 份鸡饲料' : '🎒 背包满了'); };
  $('dbgCowLv').onclick = () => { const l = cows.built ? cows.lv % 3 + 1 : 1; cows.debug.setLevel(l); toast(`🐄 ${cows.homeName}（再点换下一级）`); };
  $('dbgCow').onclick = () => { if (!cows.built) cows.debug.setLevel(1); toast(cows.addAnimal(true) ? '🐄 送了一头奶牛' : '🐄 牛棚住满了'); };
  $('dbgSheepLv').onclick = () => { const l = sheep.built ? sheep.lv % 3 + 1 : 1; sheep.debug.setLevel(l); toast(`🐑 ${sheep.homeName}（再点换下一级）`); };
  $('dbgSheep').onclick = () => { if (!sheep.built) sheep.debug.setLevel(1); toast(sheep.addAnimal(true) ? '🐑 送了一只绵羊' : '🐑 羊圈住满了'); };
  $('dbgPigLv').onclick = () => { const l = pigs.built ? pigs.lv % 3 + 1 : 1; pigs.debug.setLevel(l); toast(`🐷 ${pigs.homeName}（再点换下一级）`); };
  $('dbgPig').onclick = () => { if (!pigs.built) pigs.debug.setLevel(1); toast(pigs.addAnimal(true) ? '🐷 送了一头猪' : '🐷 猪圈住满了'); };
  $('dbgDuckLv').onclick = () => { const l = ducks.built ? ducks.lv % 3 + 1 : 1; ducks.debug.setLevel(l); toast(`🦆 ${ducks.homeName}（再点换下一级）`); };
  $('dbgDuck').onclick = () => { if (!ducks.built) ducks.debug.setLevel(1); toast(ducks.addAnimal(true) ? '🦆 送了一只鸭子' : '🦆 鸭棚住满了'); };
  $('dbgFence').onclick = () => { fenceLv = fenceLv % 3 + 1; applyFence(); applyFenceGates(); toast(`🧱 栅栏：${fenceLv} 级 ${FENCE_LV[fenceLv].name}（再点换下一级）`); };
  $('dbgPondLv').onclick = () => { const l = pond.built ? pond.lv % 3 + 1 : 1; pond.debug.setLevel(l); toast(`🏞️ ${pond.name}（再点换下一级）`); };
  $('dbgPondFill').onclick = () => { if (!pond.built) pond.debug.setLevel(1); ['fish', 'shrimp', 'crab', 'fish'].forEach(k => pond.add(k, true)); garden.bag.add('net', 1); garden.bag.add('rod', 1); garden.bag.add('fishfood', 5); renderBag(); toast(`🐟 放了鱼虾蟹（${pond.count} / ${pond.cap}），送了渔网和鱼食`); };
  $('dbgRanchReady').onclick = () => { RANCHES.forEach(r => r.debug.readyNow()); toast('🥛🧶 马上能挤奶、剪毛'); };
  $('dbgBirdStuff').onclick = () => { const b = garden.bag; b.add('birdseed', 10); b.add('cage', 2); if (!birds.built && !b.count('birdhouse')) b.add('birdhouse', 1); if (!b.count('bugnet')) b.add('bugnet', 1); renderBag(); toast('🎁 送了鸟食、鸟笼、鸟屋、蝴蝶网'); };
  $('dbgBirdLove').onclick = () => { birds.debug.love(); toast('❤️ 所有小鸟好感满了（会帮你吃菜园的虫子）'); };
  $('dbgBirdEgg').onclick = () => { toast(birds.debug.egg() ? '🪺 鸟屋里下了一个蛋' : '要先立鸟屋'); };
  $('dbgBirdHatch').onclick = () => { birds.debug.hatch(); toast('🐣 鸟屋里的蛋马上孵（60% 能孵出来）'); };
  $('dbgBird').onclick = () => { birds.debug.bird(); toast(`🐦 飞来一只小鸟（现在 ${birds.count} 只）`); };
  $('dbgBfly').onclick = () => { bfly.debug.add(3); toast(`🦋 多了 3 只蝴蝶（现在 ${bfly.count} 只）`); };
  $('dbgLoose').onclick = () => { if (!garden.bag.count('rope') && !loose.led) garden.bag.add('rope', 1); const [x, z] = frontOf(3); loose.add(['cow', 'sheep', 'pig', 'duck', 'chicken'][Math.floor(Math.random() * 5)], { born: Date.now() - 864e5, full: 80, ready: false, next: Date.now() + 6e5 }, x, z); renderBag(); toast('🪢 送了牵绳，前面跑出来一只动物'); };
  $('dbgNewbie').onclick = async () => { await net.release(); try { homesteadStorage.setItem(HOME_KEY, vacantPlots[Math.floor(Math.random() * vacantPlots.length)] ?? homeIdx); homesteadStorage.setItem(MET_KEY, '0'); } catch (e) {} location.reload(); };
  $('dbgRanchStuff').onclick = () => { const ok = garden.bag.add('hay', 10) && (garden.bag.count('shears') || garden.bag.add('shears', 1)) && (garden.bag.count('knife') || garden.bag.add('knife', 1)); renderBag(); toast(ok ? '🎁 送了草料、剪刀、菜刀' : '🎒 背包满了'); };
  $('dbgDogHungry').onclick = () => { dog.debug.setFull(10); toast('🐶 狗饿了'); };
  $('dbgDogLoyal').onclick = () => { dog.debug.setLoyal(100); toast('🐶 忠诚度满了：会帮你看菜园'); };
  $('dbgDogSwimReset').onclick = () => {
    if (ME?.profile?.role !== 'admin') return;
    if (!dog.has) return toast('🐶 你还没有小狗。');
    if (dog.waterMode === 'swim' || dog.waterMode === 'struggle') return toast('🐾 等小狗上岸后再重置。');
    if (dog.swimPack && !confirm('清除游泳进度并取消本期课程？剩余课程不退款。')) return;
    if (dog.resetSwimming()) {
      if (shopOpen && curShop === 'pet') renderShop();
      renderDogHud(true);
      toast('🏊 已重置，小狗可以重新报名学游泳。');
    }
  };
  $('dbgDogReset').onclick = () => { if (confirm('把狗和狗盆都清掉？')) { dog.debug.reset(); toast('🐶 清掉了'); } };
  $('dbgStaLow').onclick = () => { stamina.set(0); toast('😩 体力用光了：走路会很慢'); };
}
function checkMayorKeyReturn() {
  const result = garden.recoverMayorKey();
  if (result?.destination) toast(`🔑 镇长退回的家门钥匙已放进${result.destination}。`);
  return result;
}
if (checkMayorKeyReturn()?.pending) toast('🔑 腾出背包或菜园箱子的一格，镇长会自动退回钥匙。');
renderBag();
setInterval(() => {
  const returned = checkMayorKeyReturn();
  if (returned?.destination && chestOpen) renderChest();
  renderBag();
  renderMoney();
}, 1500);
// 自动测试用（只有网址带 ?test 才有）
if (new URLSearchParams(location.search).has('test')) window.__home = { outlands, grass, step, ramCheck, neighbors, net, readInbox, hall, mayor, MAYOR, get metMayor() { return metMayor; }, homeIdx, loose, birds, bfly, get gateFirst() { return gateFirst; }, pondObj: pond, get fishing() { return fishing; }, get inWater() { return inWater; }, grill, grillCook, houseCook, get fenceLv() { return fenceLv; }, pond, pigs, ducks, KENNEL_SITE, pastureHit: (x, z, m = 0) => inPasture(homePlot, PASTURES, x, z, m), cows, sheep, shops, coop, dog, homeGate, get nearGate() { return nearGate; }, player, garden, house, shop, homePlot, stamina, cam, toggleView, goSleep, wakeUp, eatSelected, get sleeping() { return sleeping; }, openShop, act: () => doAction(), select: i => select(i), openChest, closeChest };

const sky = createSky({ scene, sun, hemi, cloudMat, center: () => player.pos });
const underRoof = p => outlands.inside(p) || garden.underCover(p) || neighbors.underCover(p) || house.inside(p) || shops.some(s => s.inside?.(p) || s.atEntrance?.(p)) || hall.inside(p) || hall.atEntrance(p);
const weather = createWeather({ scene, sun, hemi, clouds, sheltered: underRoof,
  puddleSite: (x, z) => Math.hypot(x, z) < WR - 4 && !byStream(x, z, 1.5) && !onPlot(x, z, 1) && !underRoof({ x, z }),
});
const debugWeather = $('dbgWeather');
debugWeather.replaceChildren(new Option('自动天气', ''), ...Object.entries(WEATHER).map(([key, value]) => new Option(value.name, key)));
debugWeather.onchange = () => {
  if (ME?.profile?.role !== 'admin') return;
  weather.set(debugWeather.value);
  renderClock();
};
// 左上角的时钟：几点、白天还是晚上
function renderClock() {
  const date = christmasDate(), gift = deliverSantaGift(garden.christmas, date, garden.bag, garden.chest);
  if (gift) { garden.saveVisit(); renderBag(); talk('🎅 圣诞快乐！送你的星光挂饰已放进' + gift + '。'); }
  if ($('mayorVisit').open && !sendingGift && giftMenuDay !== villageDay()) refreshVisit(); const h = gameHour(), p = phaseOf(h); $('clock').innerHTML = `${p.icon} ${p.name} <b>${clockText(h)}</b><small>${weather.current.icon} ${weather.current.name}</small>${p.name === '晚上' ? '<small>菜长得慢</small>' : ''}`; }
if (christmasDate().festive) $('hint').prepend('🎄 镇政府屋顶有圣诞老人，平安夜到门前的糖蜜画牌旁找他。 ');
renderClock(); setInterval(renderClock, 1000);
if (ME?.profile?.role === 'admin') document.querySelectorAll('#dbgTime button').forEach(b => b.onclick = () => { if (b.dataset.h === 'real') resetTime(); else jumpTo(+b.dataset.h); renderClock(); toast(b.dataset.h === 'real' ? '回到真实时间' : `跳到 ${b.textContent}`); });

const WALK = 7.5, RUN = 12, TIRED = 2.2, GRAV = 26, JUMP = 9.5, EDGE = OUTLAND_RADIUS - 6;
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();
camera.position.set(LAY.spawn.x - Math.sin(LAY.spawn.yaw) * 13, 5.5, LAY.spawn.z - Math.cos(LAY.spawn.yaw) * 13);
function step(dt) {
  let mx = 0, my = 0;
  if (keys.KeyW || keys.ArrowUp) my += 1;
  if (keys.KeyS || keys.ArrowDown) my -= 1;
  if (keys.KeyA || keys.ArrowLeft) mx -= 1;
  if (keys.KeyD || keys.ArrowRight) mx += 1;
  if (joy.id !== null) { mx = joy.x; my = joy.y; }
  if (seated && (mx || my || keys.Space)) standUp();
  if (adminMapPick || chestOpen || shopOpen || sleeping || seated || workbenchDialog.open || $('mayorVisit').open || $('powerMeter').open || $('playerGift').open || $('missionBook').open) mx = my = 0;
  const len = Math.hypot(mx, my); if (len > 1) { mx /= len; my /= len; }
  // 体力：用光了走得很慢、跑不动、跳不起来；快用光时也跑不快
  const tired = stamina.empty, running = (keys.ShiftLeft || keys.ShiftRight) && !tired;
  const speed = (inWater ? .5 : 1) * (tired ? TIRED : running ? (stamina.value < 15 ? WALK * 1.2 : RUN) : WALK) * Math.min(1, len);
  stamina.update(dt, Math.min(1, len), running);
  const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw);
  const vx = (fx * my - fz * mx) * speed, vz = (fz * my + fx * mx) * speed;
  if (len > .05) {
    let d = Math.atan2(vx, vz) - player.face; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
    player.face += d * Math.min(1, dt * 12);
    if (firstPerson || canUseHuntingGun()) player.face = cam.yaw;
    else if (my > .3 && !drag) { let dy = player.face - cam.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2; cam.yaw += dy * dt * 1.2; }
  }
  // 跳跃 / 重力
  if (keys.Space && player.ground && !sleeping && !seated && !tired) { player.vy = JUMP; player.ground = false; stamina.use('jump'); }
  player.vy -= GRAV * dt; player.pos.y += player.vy * dt;
  // 脚下的高度：房子的地板、楼梯、二楼（上台阶时直接迈上去）
  // 鱼塘：水有深度，走进去会沉下去一截（用户说的）
  const deckHeight = bridgeHeight(player.pos);
  const pondDepth = pond.depthAt(player.pos);
  const riverDepth = pondDepth || deckHeight ? 0 : streamDepth(player.pos);
  const wd = pondDepth || riverDepth, gy = outlands.groundAt(player.pos) ?? (wd > 0 ? -wd : Math.max(deckHeight, house.groundAt(player.pos), neighbors.groundAt(player.pos)));
  if (wd > .08 && !inWater) {
    if (pondDepth) pond.splash(player.pos.x, player.pos.z);
    toast('💦 扑通！走进水里了');
  }
  inWater = wd > .08;
  if (player.pos.y <= gy || (player.ground && player.pos.y - gy < .45 && player.vy <= 0)) { player.pos.y = gy; player.vy = 0; player.ground = true; } else player.ground = false;
  if (seated) { player.pos.set(seated.x, seated.y, seated.z); player.vy = 0; }
  if (sleeping) { player.pos.set(sleeping.x, sleeping.y, sleeping.z); player.vy = 0; }
  // 碰撞：树、灌木、花坛；走到边上就停住
  // 用户说：有的菜园栏杆能穿过去 —— 卡的时候一帧走得太远，会直接跨过栅栏那条线。现在一小步一小步地走，每一步都挡一下
  const pr = .55, nStep = Math.max(1, Math.min(12, Math.ceil(Math.hypot(vx, vz) * dt / .15)));
  const walkStartX = player.pos.x, walkStartZ = player.pos.z;
  let ramHit = null;
  for (let k = 0; k < nStep && !seated; k++) {
    const previousX = player.pos.x, previousZ = player.pos.z;
    player.pos.x += vx * dt / nStep; player.pos.z += vz * dt / nStep;
    outlands.collide(player.pos, previousX, previousZ);
    garden.collide(player.pos); ramHit = neighbors.collide(player.pos) || ramHit;
    house.collide(player.pos);
    plotFenceCollide(player.pos); otherFenceCollide(player.pos);
    dog.collideKennel(player.pos);
    dog.collideYard(player.pos);
    coop.collide(player.pos);
    RANCHES.forEach(r => r.collide(player.pos));
    pond.collide(player.pos);
    grill.collide(player.pos); birds.collide(player.pos);
    shops.forEach(s => s.collide(player.pos)); hall.collide(player.pos);
    propGrid.get(propKey(propCell(player.pos.x), propCell(player.pos.z)))?.forEach(([cx, cz, cr, active]) => {
      if (active && !active()) return;
      const dx = player.pos.x - cx, dz = player.pos.z - cz, d = Math.hypot(dx, dz), min = cr + pr;
      if (d < min && d > 1e-4 && player.pos.y < 1.5) { player.pos.x = cx + dx / d * min; player.pos.z = cz + dz / d * min; }
    });
  }
  ramCheck(dt, ramHit, running);
  const r = Math.hypot(player.pos.x, player.pos.z); if (r > EDGE) { player.pos.x *= EDGE / r; player.pos.z *= EDGE / r; }
  throwVelocity.x = dt && (player.pos.x - walkStartX) / dt;
  throwVelocity.z = dt && (player.pos.z - walkStartZ) / dt;

  me.root.position.copy(player.pos); me.root.rotation.set(0, player.face, 0);
  if (sleeping) {   // 躺在床上：头朝枕头那头
    me.root.quaternion.setFromAxisAngle(Y_AXIS, sleeping.yaw).multiply(Q_LIE);
    me.root.position.set(sleeping.x + Math.cos(sleeping.yaw) * .75, sleeping.y + sleeping.top, sleeping.z - Math.sin(sleeping.yaw) * .75);
  }
  const inMine = outlands.inside(player.pos);
  const hunting = canUseHuntingGun();
  if (!hunting) aiming = false;
  const firstView = !overview && (firstPerson || inMine || hunting);
  me.root.visible = !firstView;
  const tool = selItem();
  if (swingingTool && tool !== swingingTool) swingingTool = null;
  const swingTime = tool === swingingTool ? (performance.now() - swingStart) / (tool === 'axe' ? AXE_SWING_MS : 440) : 1;
  const swing = swingTime < 1 ? Math.sin(swingTime * Math.PI) : 0;
  const recoil = Math.max(0, 1 - (performance.now() - lastShot) / 210);
  const targetZoom = aiming ? 2.15 : 1;
  if (camera.zoom !== targetZoom) {
    camera.zoom = Math.abs(camera.zoom - targetZoom) < .001 ? targetZoom
      : THREE.MathUtils.lerp(camera.zoom, targetZoom, Math.min(1, dt * 15));
    camera.updateProjectionMatrix();
  }
  if (me.rig.shadow) { me.rig.shadow.position.y = .02 - player.pos.y; me.rig.shadow.material.opacity = .25 / (1 + player.pos.y * .3); }
  if (seated) me.root.position.y += seated.height - .70;
  me.animate(dt, Math.min(1, speed / WALK), !player.ground, !!seated);
  updateHeldTools(!overview && !sleeping && (SWING_TOOLS.has(tool) || hunting) ? tool : null,
    firstView, swing, recoil, aiming, Math.min(1, swingTime));
  // 第三人称镜头：在人物身后，可以抬头看天
  camLook.set(player.pos.x, player.pos.y + 1.5, player.pos.z);
  if (!sleeping && SWING_TOOLS.has(tool) && tool !== 'axe') {
    me.rig.armR.rotation.x = -.72 - swing * 2.15;
    me.rig.armR.rotation.z = .2 + swing * .13;
  }
  if (firstView) {   // 第一人称：眼睛的位置，往镜头方向看
    const eyeY = sleeping ? sleeping.y + 1.2 : player.pos.y + (seated ? seated.height + 1.35 : STANDING_EYE_HEIGHT), p = cam.pitch;
    camera.position.set(player.pos.x, eyeY, player.pos.z);
    camera.lookAt(player.pos.x + Math.sin(cam.yaw) * Math.cos(p), eyeY - Math.sin(p), player.pos.z + Math.cos(cam.yaw) * Math.cos(p));
    return;
  }
  const inHut = house.inside(player.pos);
  const upk = inHut ? 0 : Math.max(0, -cam.pitch), cd = inHut ? 7.5 : Math.max(8, cam.dist * (1 - upk * .45)), pv = inHut ? Math.max(cam.pitch, 1.05) : Math.max(cam.pitch, -.12);
  camPos.set(camLook.x - Math.sin(cam.yaw) * cd * Math.cos(pv), camLook.y + Math.sin(pv) * cd, camLook.z - Math.cos(cam.yaw) * cd * Math.cos(pv));
  camPos.y = Math.max(camPos.y, .5);
  if (overview) { camPos.set(0, overviewHeight(), 80); camLook.set(0, 0, 0); }
  if (adminMapPick) camera.position.copy(camPos);
  else camera.position.lerp(camPos, Math.min(1, dt * (overview ? 3 : 8)));
  if (upk > 0 && !overview) camLook.y += upk * 12;
  camera.lookAt(camLook);
}

const overviewHeight = () => Math.max(1000, 1050 / camera.aspect);

function resize() {
  renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 1 ? 62 : 50;   // 竖屏手机视野放宽，人物不会被切掉
  camera.far = Math.max(2400, overviewHeight() + 1200);
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), .05), t = clock.elapsedTime;
  clouds.forEach(c => { c.position.x += c.userData.v * dt; if (c.position.x > 560) c.position.x = -560; });
  sky.update(dt, weather.current.cover, weather.current.stormCloud);
  christmas.update(t, player.pos, underRoof);
  weather.update(dt, t, player.pos, dog.has ? dog.pos : null, overview);
  garden.update(dt, weather.current.rain, weather.current.drying, weather.current.rainLimit);
  updateStream(t, player.pos, overview);
  showTank();
  house.update(dt, player.pos, firstPerson && !overview);
  updateStreetlights(darkness(), player.pos, overview);
  renderSta();
  shops.forEach(s => s.update(dt, player.pos));
  if (dog.leading && !garden.bag.count('leash')) dog.releaseLead();
  const bathStage = dog.bath?.stage;
  const inLesson = !!dog.lesson;
  const swimmingToday = dog.classToday;
  const boardingReminded = dog.boarding?.reminded;
  const guide = updateAttendant(dt, t);
  dog.update(dt, player.pos, player.face, guide, underRoof(dog.pos) ? 0 : weather.current.rain);
  if (shopOpen && curShop === 'pet') {
    if (shopTab === 'care' && (inLesson !== !!dog.lesson || swimmingToday !== dog.classToday || swimmingMenuDay !== classDay(Date.now()))) {
      $('careReceipt').textContent = swimLessonHint(); renderShop();
    }
    if (bathStage !== dog.bath?.stage) {
      $('careReceipt').textContent = bathHint(); renderShop();
    }
    if (dog.boarding?.reminded && !boardingReminded) {
      $('careReceipt').textContent = boardingStatus(); renderShop();
    }
  }
  kennelSiteMark.visible = !dog.kennel;
  coop.update(dt);
  RANCHES.forEach(r => r.update(dt));
  pond.update(dt); updateFishing(dt); birds.update(dt, player.pos, player.face, selItem()); bfly.update(dt); loose.update(dt, player); looseHome(); mayor.update(dt); neighbors.update(dt, player); updateMap(t); updateGuide(dt);
  grill.update(dt, grillCook.busy); grillCook.update(); houseCook.update();
  renderDogHud();
  homeGate.update(dt); HOME_GAPS.forEach(g => g.gate.update(dt));
  step(dt);
  outlands.update(dt, t, player, overview, cam.yaw);
  grass.update();
  const inMine = outlands.inside(player.pos) && !overview;
  const hunting = canUseHuntingGun();
  $('huntHud').hidden = !hunting;
  $('huntHud').classList.toggle('aimed', aiming);
  $('huntAim').setAttribute('aria-pressed', String(aiming));
  $('huntAim').textContent = aiming ? '退出瞄准 · Q' : '放大瞄准 · Q';
  $('huntCount').textContent = garden.bag.count('hunt_ammo') + ' 发';
  $('swingTool').hidden = overview || sleeping || shopOpen || chestOpen ||
    !SWING_TOOLS.has(selItem()) || !!document.querySelector('dialog[open]');
  $('flashlightBtn').hidden = !garden.bag.count('flashlight');
  if (inMine) {
    const daylight = outlands.mineDaylight(player.pos);
    sun.intensity *= .01 + daylight * .63;
    hemi.intensity *= .035 + daylight * .84;
  }
  updateGiftPanel();
  // 站在哪块田旁边：显示能做什么
  nearBed = overview ? null : garden.nearest(player.pos.x, player.pos.z, player.pos.y);
  nearBox = !overview && !nearBed && garden.nearChest(player.pos.x, player.pos.z);
  nearHouse = !overview && !nearBed ? house.nearThing(player.pos) : null;
  nearVisitorDoor = !overview && !sleeping && !nearBed && !nearHouse ? neighbors.nearDoor(player.pos) : null;
  nearShop = !overview && !nearBed ? shops.find(s => s.near(player.pos)) || false : false;
  nearGate = overview ? null : allGates().map(g => [g, g.dist(player.pos.x, player.pos.z) - (g === homeGate ? .8 : 0)])
    .filter(([g, d]) => d < (nearBed && g !== garden.gate ? 0 : 1.9)).sort((a, b) => a[1] - b[1])[0]?.[0] || null;
  if (nearGate) { nearBox = false; nearHouse = null; nearShop = false; }
  gateFirst = !!nearGate && nearGate.dist(player.pos.x, player.pos.z) < (nearGate === garden.gate ? 1.9 : 1.5) && selItem() !== 'knife';
  if (gateFirst) nearBed = null;
  if (sleeping) { gateFirst = false; nearBed = null; nearBox = false; nearHouse = null; nearShop = false; nearGate = null; }
  const pr = $('prompt');
  const packBuiltin = selItem() === 'glove' && house.builtinFurnitureInFront(player.pos, player.face);
  const flowerPrompt = selItem() === 'cut_flowers' && house.vaseInFront(player.pos, player.face);
  const seatPrompt = !overview && !sleeping && !seated && selItem() !== 'glove' && selItem() !== 'cut_flowers' && house.seatInFront(player.pos, player.face);
  const outlandP = !overview && !sleeping && !shopOpen && !chestOpen && !workbenchDialog.open ? outlands.prompt(player.pos, selItem()) : null;
  const dogP = !overview && !sleeping && !chestOpen && !shopOpen ? dogPrompt(selItem()) : null;
  const coopP = (!overview && !sleeping && !chestOpen && !shopOpen ? (christmas.near(player.pos) ? {can:true, label:'🎅 找圣诞老人', sub:'在屋檐下向屋顶招手'} : null) || mayorPrompt() || stealPrompt(selItem()) || cookPrompt(selItem()) : null) || (!gateFirst && !nearBed && !overview && !sleeping && !chestOpen && !shopOpen ? birdPrompt(selItem()) || loosePrompt(selItem()) : null) || (!gateFirst && !dogP && !nearBed && !overview && !sleeping && !chestOpen && !shopOpen ? coopPrompt(selItem()) || ranchPrompt(selItem()) || pondPrompt(selItem()) || fencePrompt() : null);
  const waterSite = !overview && !sleeping && !shopOpen && !chestOpen && selItem() === 'can'
    ? (byStream(player.pos.x, player.pos.z, 1.5) && player.pos.y < 1.5 ? 'stream' : nearTank() ? 'tank' : null)
    : null;
  const streamTool = selItem();
  const streamNearby = !overview && !sleeping && !shopOpen && !chestOpen &&
    (streamTool === 'rod' || streamTool === 'net') && streamBobber(player.pos);
  if (streamNearby && streamTool === 'net') {
    const canNet = !bridgeHeight(player.pos) && streamDepth(player.pos) >= .12 && player.pos.y <= .12;
    const label = canNet ? '用渔网捞鱼' : '走进小河再用渔网';
    pr.innerHTML = `<b>${canNet ? (isTouch ? '点按钮 · ' : 'E · ') : ''}${label}</b>`;
    pr.classList.toggle('dim', !canNet); pr.classList.add('show');
    $('actBtn').textContent = label; $('actBtn').classList.toggle('show', canNet);
  } else if (streamNearby) {
    const onBank = !!bridgeHeight(player.pos) || !byStream(player.pos.x, player.pos.z, -.05);
    const current = fishing?.source === 'stream' ? fishing : null;
    const label = current?.phase === 'bite' ? '浮漂动了，收杆！' : current ? '等鱼上钩…' : '在小溪钓鱼';
    const hint = current?.phase === 'bite' ? '现在收杆' : '甩竿后等浮漂下沉，再收杆';
    pr.innerHTML = onBank ? `<b>${isTouch ? '点按钮' : 'E'} · ${label}</b><span>${hint}</span>` : '<b>🎣 走到溪岸上再钓</b>';
    pr.classList.toggle('dim', !onBank); pr.classList.add('show');
    $('actBtn').textContent = label; $('actBtn').classList.toggle('show', onBank);
  } else if (waterSite) {
    const atStream = waterSite === 'stream';
    const label = atStream ? '从小溪装水' : '往储水桶倒水';
    const detail = atStream ? `水桶 ${waterAmount(garden.water.bucket)}/${garden.water.capacity}`
      : `储水 ${waterAmount(garden.water.stored)}/${tankCapacity(garden.water.active)} 份 · ${garden.water.stored ? '正在自动浇水' : '待加水'}`;
    pr.innerHTML = `<b>${isTouch ? '点按钮' : 'E'} · ${label}</b><span>${detail}</span>`;
    pr.classList.remove('dim'); pr.classList.add('show');
    $('actBtn').textContent = label; $('actBtn').classList.add('show');
  } else if (dog.lostNear(player.pos) >= 0 && !shopOpen && !chestOpen && !sleeping) {
    pr.textContent = '🥏 找到飞盘 · 按 E 或点操作拾取'; pr.classList.add('show');
    $('actBtn').textContent = '捡起飞盘'; $('actBtn').classList.add('show');
  } else if (nearShop?.kind === 'pet' && !shopOpen && !chestOpen) {
    pr.innerHTML = `<b>${isTouch ? '点按钮' : 'E'} · 宠物护理和商店</b><span>${SHOPS.pet.desc}</span>`;
    pr.classList.remove('dim'); pr.classList.add('show');
    $('actBtn').textContent = '护理和商店'; $('actBtn').classList.add('show');
  } else if (seated && !overview) {
    pr.textContent = '按 E 或走动起身';
    pr.classList.remove('dim'); pr.classList.add('show');
    $('actBtn').textContent = '起身'; $('actBtn').classList.add('show');
  } else if (!overview && !shopOpen && !chestOpen && !sleeping && house.inside(player.pos) &&
    (packBuiltin || flowerPrompt || seatPrompt || Object.hasOwn(FURNITURE_RECIPES, selItem()) ||
      ((!selItem() || selItem() === 'glove') && house.furnitureInFront(player.pos, player.face) >= 0))) {
    const placing = Object.hasOwn(FURNITURE_RECIPES, selItem());
    const label = flowerPrompt ? '插花' : seatPrompt ? `坐到${seatPrompt.name}上` : placing ? '摆放家具' : '收回家具';
    pr.textContent = `按 E ${label}`;
    pr.classList.remove('dim'); pr.classList.add('show');
    $('actBtn').textContent = label; $('actBtn').classList.add('show');
  } else if (outlandP) {
    pr.innerHTML = `<b>${outlandP.can ? (isTouch ? '点按钮 · ' : 'E · ') : ''}${outlandP.label}</b><span>${outlandP.sub}</span>`;
    pr.classList.toggle('dim', !outlandP.can); pr.classList.add('show');
    $('actBtn').textContent = outlandP.label; $('actBtn').classList.toggle('show', outlandP.can);
  } else if (coopP) { pr.innerHTML = `<b>${coopP.can ? (isTouch ? '点按钮 · ' : 'E · ') : ''}${coopP.label}</b><span>${coopP.sub}</span>`; pr.classList.toggle('dim', !coopP.can); pr.classList.add('show'); $('actBtn').textContent = coopP.label.replace(/^\S+\s/, ''); $('actBtn').classList.toggle('show', coopP.can); }
  else if (dogP && (!nearBed || DOG_ITEMS.includes(selItem()))) { pr.innerHTML = `<b>${dogP.can ? (isTouch ? '点按钮 · ' : 'E · ') : ''}${dogP.label}</b><span>${dogP.sub}</span>`; pr.classList.toggle('dim', !dogP.can); pr.classList.add('show'); $('actBtn').textContent = dogP.label.replace(/^\S+\s/, ''); $('actBtn').classList.toggle('show', dogP.can); }
  else if (nearBed) { const a = garden.plan(nearBed, selItem()); pr.innerHTML = `<b>${a.kind ? (isTouch ? '点按钮 · ' : 'E · ') : ''}${a.label}</b><span>${garden.describe(nearBed)}</span>`; pr.classList.toggle('dim', !a.kind); pr.classList.add('show'); $('actBtn').textContent = a.label.replace(/^\S+\s/, '').replace(/（.*）/, ''); $('actBtn').classList.add('show'); }
  else if (nearGate && !chestOpen && !shopOpen) { const d = gateInfo(nearGate, selItem()); pr.innerHTML = `<b>${d.can ? (isTouch ? '点按钮 · ' : 'E · ') : ''}${d.label}</b><span>${d.sub}</span>`; pr.classList.toggle('dim', !d.can); pr.classList.add('show'); $('actBtn').textContent = d.label.replace(/^\S+\s/, ''); $('actBtn').classList.toggle('show', d.can); }
  else if (nearShop && !shopOpen) { const S = SHOPS[nearShop.kind]; pr.innerHTML = `<b>${isTouch ? '点按钮 · ' : 'E · '}${S.icon} 进${S.name}</b><span>${S.desc}</span>`; pr.classList.remove('dim'); pr.classList.add('show'); $('actBtn').textContent = '进' + S.name; $('actBtn').classList.add('show'); }
  else if (nearVisitorDoor && !chestOpen && !shopOpen) {
    const door = nearVisitorDoor.house.snapshot();
    pr.textContent = door.locked ? '🔒 邻居家的门锁上了' : door.open ? '🚪 房门开着，可以进屋' : '🚪 ' + (isTouch ? '点按钮开门' : '按 E 开门');
    pr.classList.toggle('dim', door.locked);
    pr.classList.add('show');
    $('actBtn').textContent = '开门';
    $('actBtn').classList.toggle('show', !door.locked && !door.open);
  }
  else if (nearHouse && !chestOpen) { const d = house.describe(nearHouse, selItem()); pr.innerHTML = `<b>${d.can ? (isTouch ? '点按钮 · ' : 'E · ') : ''}${d.label}</b><span>${d.sub}</span>`; pr.classList.toggle('dim', !d.can); pr.classList.add('show'); $('actBtn').textContent = d.label.replace(/^\S+\s/, ''); $('actBtn').classList.toggle('show', d.can); }
  else if (nearBox && !chestOpen) { pr.innerHTML = `<b>${isTouch ? '点按钮 · ' : 'E · '}📦 打开箱子</b><span>把背包里的东西放进箱子，或者拿出来</span>`; pr.classList.remove('dim'); pr.classList.add('show'); $('actBtn').textContent = '打开箱子'; $('actBtn').classList.add('show'); }
  else if (sleeping) { pr.innerHTML = `<b>💤 正在${sleeping.name}上睡觉</b><span>体力每分钟 +${Math.round(sleeping.rate * 60)} · 按 E 或走路起床</span>`; pr.classList.remove('dim'); pr.classList.add('show'); $('actBtn').textContent = '起床'; $('actBtn').classList.add('show'); }
  else if (FOOD[selItem()] && !chestOpen && !shopOpen) { const k = selItem(); pr.innerHTML = `<b>${isTouch ? '点按钮 · ' : 'E / F · '}😋 吃掉 1 个${itemInfo(k).name}</b><span>体力 +${FOOD[k]}</span>`; pr.classList.remove('dim'); pr.classList.add('show'); $('actBtn').textContent = '吃掉'; $('actBtn').classList.add('show'); }
  else { pr.classList.remove('show'); $('actBtn').classList.remove('show'); }
  // 地图镜头高于天气雾的视距。只在地图渲染时关闭雾，保留地面天气状态。
  const weatherFog = scene.fog;
  if (overview) scene.fog = null;
  try {
    renderer.render(scene, camera);
  } finally {
    scene.fog = weatherFog;
  }
});
document.getElementById('loading')?.classList.add('hide');
