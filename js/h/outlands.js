import * as THREE from 'three';
import { DAY_SECONDS } from './sky.js';
import { homesteadStorage } from './storage.js';

export const OUTLAND_RADIUS = 430;
export const FOREST = { x: 190, z: -321 };
export const MINE = { x: 335, z: 74 };
const MINE_LENGTH = 72, MINE_HALF_WIDTH = 8;
const CELL = 4;
const mineCells = new Map();
for (const [x0, x1, z0, z1] of [
  [0, 52, -8, 8], [48, 60, -8, 12], [52, 72, 4, 12],
  [60, 72, -28, 12], [48, 72, -36, -24],
  [36, 48, -8, 24], [24, 48, 20, 28],
]) {
  for (let x = x0; x < x1; x += CELL) for (let z = z0; z < z1; z += CELL) {
    mineCells.set(`${x}:${z}`, [x, z]);
  }
}
const mineWalkable = (x, z) => mineCells.has(`${Math.floor(x / CELL) * CELL}:${Math.floor(z / CELL) * CELL}`);
const mineFloor = (x, z) => -.42 * Math.max(0, x) - .22 * Math.max(0, Math.abs(z) - 8);


export const OUTLAND_ITEMS = {
  axe: { name: '斧头', icon: '🪓', price: 22, use: '砍伐森林里的树木' },
  pickaxe: { name: '镐子', icon: '⛏️', price: 24, use: '到矿洞采石和矿' },
  shovel: { name: '铲子', icon: '🪏', price: 16, use: '在森林挖黏土' },
  hoe: { name: '锄头', icon: '🛠️', price: 14, use: '割各处的野草，收作草料' },
  flashlight: { name: '手电筒', icon: '🔦', price: 15, use: '放在背包里，随时按 H 开关，可同时使用其他工具' },
  hunting_gun: { name: '猎枪', icon: '🎯', price: 55, use: '森林打猎。按 Q 切换放大瞄准，按 E 射击' },
  hunt_ammo: { name: '猎枪子弹', icon: '🟡', price: 2, bulk: true, use: '每次射击消耗一发' },
  sword: { name: '猎用短剑', icon: '⚔️', price: 30, use: '在森林捕猎野兔' },
  stone: { name: '石头', icon: '🪨', sell: 3 },
  iron_ore: { name: '铁矿石', icon: '🪨', sell: 9 },
  clay: { name: '黏土', icon: '🟤', sell: 4 },
  sofa: { name: '布艺沙发', icon: '🛋️', sell: 100 },
  wooden_chair: { name: '木椅', icon: '🪑', sell: 10 },
  wooden_bench: { name: '木长凳', icon: '🪑', sell: 16 },
  stool: { name: '木凳', icon: '🪑', sell: 8, price: 18, use: '买回家后选中，按 E 摆放' },
  side_table: { name: '小木桌', icon: '🪵', sell: 12, price: 27, use: '买回家后选中，按 E 摆放' },
  potted_plant: { name: '绿叶盆栽', icon: '🪴', sell: 12 },
  woven_rug: { name: '编织地毯', icon: '🧶', sell: 84 },
  wood_lantern: { name: '装饰木灯笼', icon: '🏮', sell: 11 },
  cut_flowers: { name: '鲜花', icon: '💐', price: 5, bulk: true, use: '选中鲜花，对着陶花瓶按 E 插花' },
  clay_vase: { name: '陶花瓶', icon: '🏺', sell: 16, price: 24, use: '买回家后选中，按 E 摆放' },
  house_rug: { name: '旧地毯', icon: '🧶', sell: 15 },
  house_plant: { name: '室内盆栽', icon: '🪴', sell: 12 },
  house_cabinet: { name: '旧储物柜', icon: '🗄️', sell: 25 },
  house_safe: { name: '旧保险箱', icon: '🔒', sell: 30 },
  house_bookshelf: { name: '旧书架', icon: '📚', sell: 24 },
  house_bathtub: { name: '旧浴缸', icon: '🛁', sell: 32 },
  rabbit_meat: { name: '野兔肉', icon: '🥩', sell: 12 },
};
export const TOOL_RECIPES = {
  axe: { wood: 2, stone: 2 },
  pickaxe: { wood: 2, stone: 3 },
  shovel: { wood: 2, stone: 1 },
};

export const FURNITURE_RECIPES = {
  stool: { wood: 4 }, wooden_chair: { wood: 5 }, wooden_bench: { wood: 8 },
  side_table: { wood: 6 }, sofa: { wood: 10, wool: 4 },
  cut_flowers: { name: '鲜花', icon: '💐', price: 5, bulk: true, use: '选中鲜花，对着陶花瓶按 E 插花' },
  clay_vase: { clay: 3 }, potted_plant: { clay: 2, hay: 2 },
  woven_rug: { wool: 4 }, wood_lantern: { wood: 3, clay: 1 },
};
export function craftTool(bag, tool, level = 1) {
  const recipes = level >= 2 ? { ...TOOL_RECIPES, ...FURNITURE_RECIPES } : TOOL_RECIPES;
  if (!Object.hasOwn(recipes, tool)) return 'invalid';
  const materials = Object.entries(recipes[tool]);
  if (materials.some(([key, count]) => bag.count(key) < count)) return 'materials';
  const before = bag.slots.map(slot => slot && { ...slot });
  for (const [key, count] of materials) bag.take(key, count);
  if (!bag.add(tool, 1)) {
    bag.slots = before;
    return 'space';
  }
  return 'crafted';
}

export function outlandReserve(x, z) {
  return Math.hypot(x - FOREST.x, z - FOREST.z) < 42 ||
    (x > MINE.x - 18 && x < MINE.x + MINE_LENGTH + 10 && Math.abs(z - MINE.z) < 14);
}

// Leave a physical opening in both ground layers so the mine entrance slopes below the surface.
export function openMineGround(material) {
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec2 mineWorld;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nmineWorld = (modelMatrix * vec4(transformed, 1.0)).xz;');
    shader.fragmentShader = 'varying vec2 mineWorld;\n' + shader.fragmentShader.replace('#include <clipping_planes_fragment>',
      `#include <clipping_planes_fragment>
       if (mineWorld.x > ${MINE.x}.0 && mineWorld.x < ${MINE.x + MINE_LENGTH}.0 &&
           abs(mineWorld.y - ${MINE.z}.0) < ${MINE_HALF_WIDTH}.0) discard;`);
  };
  return material;
}

function loadDepleted() {
  try { return JSON.parse(homesteadStorage.getItem('xcn_outland_nodes') || '{}') || {}; }
  catch { return {}; }
}
const specs = {
  tree: { item: 'wood', amount: 3, tool: 'axe', name: '砍树', rest: 180000, strikes: 3 },
  stone: { item: 'stone', amount: 3, tool: 'pickaxe', name: '采石', rest: 120000, strikes: 2 },
  ore: { item: 'iron_ore', amount: 2, tool: 'pickaxe', name: '采铁矿', rest: 240000, strikes: 3 },
  coal: { item: 'coal', amount: 2, tool: 'pickaxe', name: '采煤', rest: 180000, strikes: 2 },
  clay: { item: 'clay', amount: 2, tool: 'shovel', name: '挖黏土', rest: 120000, strikes: 1 },
  rabbit: { item: 'rabbit_meat', amount: 1, tool: 'sword', name: '捕猎野兔', rest: 150000, strikes: 2 },
};

export function createOutlands({ scene, plot, workbench, bag, persist, rnd, grass, mapTrees = [] }) {
  const depleted = loadDepleted();
  const savedWood = depleted.woodDrops || {};
  const falling = [], woodDrops = [];
  const treeNodes = mapTrees.map(tree => ({
    id: `map-tree-${tree.x.toFixed(2)}:${tree.z.toFixed(2)}`, kind: 'tree', tree, hits: 0, x: tree.x, z: tree.z,
  }));
  const saveNodes = () => {
    depleted.woodDrops = savedWood;
    try { homesteadStorage.setItem('xcn_outland_nodes', JSON.stringify(depleted)); } catch {}
  };
  const material = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: .95, ...extra });
  const rock = material(0x37313a), dark = material(0x221f28, { side: THREE.DoubleSide });
  const floor = material(0x434047, { side: THREE.DoubleSide });
  const green = material(0x5e9a43), bark = material(0x795239), leaf = material(0x347a43);
  const ore = material(0x9e624e), coal = material(0x191922), stone = material(0x817987), clay = material(0xaa7049);
  const fur = material(0x9d7757), ears = material(0xda9d8e), eye = material(0x1b1514);
  const block = new THREE.BoxGeometry(1, 1, 1), rough = new THREE.DodecahedronGeometry(1);
  const trunkGeo = new THREE.CylinderGeometry(.7, 1, 1, 7);
  const sphere = new THREE.SphereGeometry(1, 8, 6);
  function mesh(parent, geo, mat, x, y, z, sx, sy, sz) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.scale.set(sx, sy, sz); parent.add(m);
    return m;
  }
  function groupAt(x, y, z, parent = scene) {
    const group = new THREE.Group();
    group.position.set(x, y, z); parent.add(group);
    return group;
  }
  const forest = groupAt(FOREST.x, 0, FOREST.z);
  const cave = groupAt(MINE.x, 0, MINE.z);
  const nodes = [];
  function addNode(kind, parent, x, z, y = 0) {
    const model = groupAt(x, y, z, parent);
    const node = { id: `node-${nodes.length}`, kind, model, x, z, hits: 0 };
    nodes.push(node);
    return node;
  }
  for (let i = 0; i < 30; i++) {
    const angle = i * 2.39996, radius = 6 + 33 * Math.sqrt(i / 30);
    const { model } = addNode('tree', forest, Math.cos(angle) * radius, Math.sin(angle) * radius);
    const h = 3.3 + rnd() * 2;
    mesh(model, trunkGeo, bark, 0, h / 2, 0, .48, h, .48).castShadow = true;
    mesh(model, rough, leaf, 0, h + 1, 0, 2.5, 2.8, 2.5).castShadow = true;
    mesh(model, rough, leaf, 1.1, h + .6, .7, 1.7, 1.9, 1.6);
  }
  for (let i = 0; i < 7; i++) {
    const a = i * .8976;
    const { model } = addNode('clay', forest, Math.cos(a) * 21, Math.sin(a) * 21);
    mesh(model, rough, clay, 0, .06, 0, 1.2, .19, .9);
  }
  for (let i = 0; i < 6; i++) {
    const a = i * 1.0472;
    const { model } = addNode('rabbit', forest, Math.cos(a) * 15, Math.sin(a) * 15);
    mesh(model, sphere, fur, 0, .44, 0, .34, .35, .53);
    mesh(model, sphere, fur, 0, .65, .38, .25, .27, .24);
    mesh(model, sphere, fur, 0, .42, -.48, .14, .15, .15);
    for (const x of [-.12, .12]) {
      mesh(model, sphere, ears, x, .99, .39, .065, .27, .07);
      mesh(model, sphere, eye, x * 1.48, .71, .51, .037, .042, .037);
    }
  }
  function tunnelFace(material, corners) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(corners.flat(), 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    geometry.computeVertexNormals();
    cave.add(new THREE.Mesh(geometry, material));
  }
  for (const [x, z] of mineCells.values()) {
    const corners = [[x, z], [x, z + CELL], [x + CELL, z + CELL], [x + CELL, z]];
    const at = ([px, pz], height) => [px, mineFloor(px, pz) + height, pz];
    tunnelFace(floor, corners.map(point => at(point, 0)));
    tunnelFace(dark, corners.map(point => at(point, 5.6)).reverse());
    const neighbors = [[-CELL, 0], [0, CELL], [CELL, 0], [0, -CELL]];
    neighbors.forEach(([dx, dz], index) => {
      if ((x === 0 && dx < 0) || mineWalkable(x + dx, z + dz)) return;
      const start = corners[index], end = corners[(index + 1) % 4];
      tunnelFace(dark, [at(start, 0), at(end, 0), at(end, 5.6), at(start, 5.6)]);
    });
  }
  // The surface continues over the deep half of the tunnel.
  mesh(cave, block, green, (20 + MINE_LENGTH) / 2, -.05, 0, MINE_LENGTH - 20, .10, MINE_HALF_WIDTH * 2 + .1);
  mesh(cave, rough, rock, 3, 4.5, -9.6, 9, 6.8, 3.4);
  mesh(cave, rough, rock, 5, 4, 10, 11, 6.5, 3.8);
  mesh(cave, rough, rock, 7, 7, 0, 10, 2.7, 10);
  const positions = [[54, 8], [66, 8], [68, -4], [64, -14], [68, -23], [62, -32], [54, -30],
      [44, 14], [39, 23], [30, 25],
      [8, 0], [14, -2], [21, 2], [27, 0], [33, -2], [37, 3], [47, 1], [50, -6],
      [49, 5], [57, 10], [61, 6], [70, 2], [66, -8], [70, -18], [62, -21],
      [69, -34], [58, -27], [49.5, -32], [37.5, 12], [45.5, 18], [34, 26.5], [25.5, 22]];
  const miningKinds = new Set(['stone', 'ore', 'coal']);
  for (let i = 0; i < positions.length + 7; i++) {
    const [x, z] = i < 7 ? [5 + i * 4.7, (i % 2 ? -1 : 1) * (4.7 + rnd() * 1.5)] : positions[i - 7];
    const kind = i > 5 && i % 2 === 0 ? 'ore' : i > 3 && i % 3 === 0 ? 'coal' : 'stone';
    const mat = { ore, coal, stone }[kind];
    const { model } = addNode(kind, cave, x, z, mineFloor(x, z));
    mesh(model, rough, rock, 0, .58, 0, 1.04, .84, .89).rotation.y = rnd() * 4;
    mesh(model, rough, mat, -.35, .94, .21, .52, .38, .56);
    mesh(model, rough, mat, .42, .55, -.36, .42, .27, .37);
  }
  const entryLamp = new THREE.PointLight(0xffdfb1, 85, 23);
  entryLamp.position.set(1, 3.7, 0); cave.add(entryLamp);
  const lamp = new THREE.SpotLight(0xffeed1, 400, 26, .51, .72, 1.5);
  lamp.visible = false; scene.add(lamp, lamp.target);
  const bench = groupAt(workbench.x, 0, workbench.z);
  bench.rotation.y = plot.rot;
  mesh(bench, block, bark, 0, 1.05, 0, 2, .2, 1.12);
  for (const x of [-.8, .8]) for (const z of [-.39, .39]) mesh(bench, block, bark, x, .48, z, .16, 1, .16);
  mesh(bench, block, rock, .52, 1.23, 0, .48, .16, .36);

  function inside(p) {
    const x = p.x - MINE.x, z = p.z - MINE.z;
    return mineWalkable(x, z) && (x < 20 || p.y < mineFloor(x, z) + 5.15);
  }
  const groundAt = p => inside(p) ? mineFloor(p.x - MINE.x, p.z - MINE.z) : null;
  const mineDaylight = p => 1 - THREE.MathUtils.smoothstep(p.x - MINE.x, 0, 24);
  function benchNear(p) {
    return Math.hypot(p.x - workbench.x, p.z - workbench.z) < 2.1 && Math.abs(p.y) < 2;
  }
  function collide(p, lastX, lastZ) {
    const z = p.z - MINE.z, x = p.x - MINE.x;
    if (inside({ x: lastX, z: lastZ, y: p.y })) {
      const fits = (cx, cz) => cx < 0 || (
        mineWalkable(cx + .5, cz + .5) && mineWalkable(cx + .5, cz - .5) &&
        mineWalkable(Math.max(0, cx - .5), cz + .5) && mineWalkable(Math.max(0, cx - .5), cz - .5)
      );
      if (!fits(x, lastZ - MINE.z)) p.x = lastX;
      if (!fits(p.x - MINE.x, z)) p.z = lastZ;
    } else if (x > 0 && x < 20 && Math.abs(z) < MINE_HALF_WIDTH + .6 && Math.abs(lastZ - MINE.z) >= MINE_HALF_WIDTH) {
      p.z = MINE.z + Math.sign(lastZ - MINE.z) * (MINE_HALF_WIDTH + .6);
    }
    if (Math.hypot(p.x - FOREST.x, p.z - FOREST.z) < 44 && p.y < 1.4) {
      for (const node of nodes) {
        if (node.kind !== 'tree' || depleted[node.id] > Date.now()) continue;
        const dx = p.x - FOREST.x - node.x, dz = p.z - FOREST.z - node.z;
        const distance = Math.hypot(dx, dz);
        if (distance && distance < .86) { p.x += dx / distance * (.86 - distance); p.z += dz / distance * (.86 - distance); }
      }
    }
  }
  const logShape = new THREE.CylinderGeometry(.16, .18, .57, 7);
  const logEnd = material(0xba8959);
  function spawnWood(id, positions) {
    const model = new THREE.Group();
    positions.forEach(([x, z], index) => {
      const log = new THREE.Mesh(logShape, [bark, logEnd, logEnd]);
      log.position.set(x, .19, z);
      log.rotation.set(Math.PI / 2, 0, index * .9);
      model.add(log);
    });
    scene.add(model);
    woodDrops.push({ id, model, positions });
  }
  for (const [id, positions] of Object.entries(savedWood)) spawnWood(id, positions.slice());
  for (const node of treeNodes) node.tree.setActive(!(depleted[node.id] > Date.now()));
  function fellTree(node, player) {
    const x = node.x + (node.tree ? 0 : FOREST.x);
    const z = node.z + (node.tree ? 0 : FOREST.z);
    const direction = new THREE.Vector3(x - player.x, 0, z - player.z);
    if (!direction.lengthSq()) direction.set(0, 0, 1);
    direction.normalize();
    const pivot = groupAt(x, 0, z);
    const model = node.tree ? node.tree.makeModel() : node.model.clone();
    model.position.set(0, 0, 0);
    pivot.add(model);
    node.tree?.setActive(false);
    deplete(node);
    const positions = Array.from({ length: specs.tree.amount }, (_, i) => {
      const distance = 1.5 + i * 1.1;
      const dropX = x + direction.x * distance, dropZ = z + direction.z * distance;
      const scale = Math.min(1, (OUTLAND_RADIUS - 7) / Math.hypot(dropX, dropZ));
      return [dropX * scale, dropZ * scale];
    });
    savedWood[node.id] = [...(savedWood[node.id] || []), ...positions];
    saveNodes();
    falling.push({ id: node.id, pivot, positions, age: 0,
      axis: new THREE.Vector3(direction.z, 0, -direction.x), ownsMaterials: !!node.tree });
  }
  function nearNode(p, item) {
    const region = inside(p) ? cave : Math.hypot(p.x - FOREST.x, p.z - FOREST.z) < 43 ? forest : null;
    if (item === 'axe' && !inside(p) && Math.abs(p.y) < 2) {
      const nearby = treeNodes.reduce((best, node) => {
        if (!node.tree.active) return best;
        const d = Math.hypot(p.x - node.x, p.z - node.z);
        return d < (best?.distance ?? 2.8) ? { node, distance: d } : best;
      }, null);
      if (nearby) return nearby.node;
    }
    if (!region) return null;
    const now = Date.now();
    let best = null, distance = 2.8, matched = null, toolDistance = 2.8;
    for (const node of nodes) {
      if (node.model.parent !== region || depleted[node.id] > now) continue;
      const q = node.model.position;
      const d = Math.hypot(p.x - region.position.x - q.x, p.z - region.position.z - q.z);
      if (d < distance) { best = node; distance = d; }
      if (specs[node.kind].tool === item && d < toolDistance) { matched = node; toolDistance = d; }
    }
    return matched || best;
  }
  let lightOn = false;
  function prompt(p, item) {
    if (benchNear(p)) return { label: '🛠️ 打开工作台', sub: '用木头和石头合成斧头、镐子和铲子', can: true, bench: true };
    if (item === 'hoe' && !inside(p)) {
      const tuft = grass.nearest(p);
      if (tuft) return { label: '🌿 割野草', sub: '收下的野草可以当草料', can: true, tuft };
    }
    const node = nearNode(p, item);
    if (node) {
      const spec = specs[node.kind], can = item === spec.tool;
      return { label: spec.name, sub: can ? `还需操作 ${spec.strikes - node.hits} 次` : `选中${OUTLAND_ITEMS[spec.tool].name}再按 E`, can, node };
    }
    if (inside(p) && !bag.count('flashlight')) return { label: '矿洞里很暗', sub: '小卖部可以买手电筒', can: false };
    return null;
  }
  function act(p, item) {
    const action = prompt(p, item);
    if (!action) return null;
    if (!action.can) return { message: action.sub };
    if (action.bench) return { bench: true };
    if (action.tuft) {
      if (!bag.add('hay', 1)) return { message: '背包满了，腾一格再割。' };
      grass.cut(action.tuft);
      persist();
      return { worked: true, message: '🌿 割到 1 份草料。' };
    }
    const node = action.node, spec = specs[node.kind];
    const finishing = node.hits + 1 >= spec.strikes;
    if (finishing && node.kind === 'tree') {
      fellTree(node, p);
      return { worked: true, message: '树要倒了，等木头落地后走过去捡。' };
    }
    if (finishing && !bag.add(spec.item, spec.amount)) return { message: '背包放不下，腾出空间再来。' };
    if (!finishing) {
      node.hits++;
      if (node.kind === 'rabbit') node.fleeUntil = performance.now() + 2000;
      return { worked: true, message: `${spec.name} · 还需 ${spec.strikes - node.hits} 次` };
    }
    deplete(node);
    persist();
    return { worked: true, item: spec.item, amount: spec.amount };
  }
  const dailyTrees = new Set([...treeNodes, ...nodes.filter(node => node.kind === 'tree')].map(node => node.id));
  const dailyRocks = new Set(nodes.filter(node => miningKinds.has(node.kind)).map(node => node.id));
  function deplete(node) {
    node.hits = 0;
    if (node.model) node.model.visible = false;
    const now = Date.now();
    const group = node.kind === 'tree' ? dailyTrees : miningKinds.has(node.kind) ? dailyRocks : null;
    if (group) {
      const dayMs = DAY_SECONDS * 1000;
      const quota = node.kind === 'tree' ? 6 : 8;
      const scheduled = new Map();
      for (const id of group) {
        const time = depleted[id];
        if (time > now) scheduled.set(time, (scheduled.get(time) || 0) + 1);
      }
      let refresh = (Math.floor(now / dayMs) + 1) * dayMs;
      while ((scheduled.get(refresh) || 0) >= quota) refresh += dayMs;
      depleted[node.id] = refresh;
    } else depleted[node.id] = now + specs[node.kind].rest;
    for (const id of Object.keys(depleted)) if (depleted[id] <= Date.now()) delete depleted[id];
    saveNodes();
  }

  const tracer = new THREE.Line(new THREE.BufferGeometry().setAttribute('position',
    new THREE.BufferAttribute(new Float32Array(6), 3)), new THREE.LineBasicMaterial({ color: 0xffcf7d }));
  tracer.frustumCulled = false;
  tracer.visible = false;
  scene.add(tracer);
  const muzzle = new THREE.Vector3(), impact = new THREE.Vector3();
  const tracerHead = new THREE.Vector3(), tracerTail = new THREE.Vector3();
  let shotTime = 0, shotTravel = 0;
  const ray = new THREE.Ray(), sphereBounds = new THREE.Sphere(), intersection = new THREE.Vector3();
  function shoot(origin, direction, muzzlePosition = origin) {
    if (!bag.take('hunt_ammo')) return '子弹用完了，可以去小卖部补充。';
    ray.set(origin, direction);
    let target = null, distance = 52;
    if (Math.hypot(origin.x - FOREST.x, origin.z - FOREST.z) < 78) {
      for (const node of nodes) {
        if ((node.kind !== 'rabbit' && node.kind !== 'tree') || depleted[node.id] > Date.now()) continue;
        const position = node.model.position, tree = node.kind === 'tree';
        const center = sphereBounds.center.set(FOREST.x + position.x, position.y + (tree ? 1.5 : .56), FOREST.z + position.z);
        if (tree) {
          const along = ((center.x - origin.x) * direction.x + (center.z - origin.z) * direction.z)
            / Math.max(.001, direction.x ** 2 + direction.z ** 2);
          center.y = origin.y + direction.y * along;
          if (center.y < 0 || center.y > 4) continue;
        }
        sphereBounds.radius = tree ? .49 : .65;
        if (!ray.intersectSphere(sphereBounds, intersection)) continue;
        const d = origin.distanceTo(intersection);
        if (d < distance) { target = node; distance = d; }
      }
    }
    if (direction.y < 0 && origin.y > 0) {
      const ground = -origin.y / direction.y;
      if (ground < distance) { target = null; distance = ground; }
    }
    muzzle.copy(muzzlePosition);
    ray.at(distance, impact);
    shotTime = 0;
    shotTravel = Math.max(.13, muzzle.distanceTo(impact) / 75);
    let message = target ? '子弹被树挡住了。' : '没有打中。';
    if (target?.kind === 'rabbit') {
      if (bag.add('rabbit_meat', 1)) {
        deplete(target);
        message = '打中野兔，获得 1 份野兔肉。';
      } else message = '打中野兔了，背包满了，腾出空位再来。';
    }
    persist();
    return message;
  }
  function update(dt, time, player, overview, lightYaw = player.face) {
    shotTime += dt;
    tracer.visible = shotTime < shotTravel && !overview;
    if (tracer.visible) {
      const progress = shotTime / shotTravel;
      tracerHead.lerpVectors(muzzle, impact, progress);
      tracerTail.lerpVectors(muzzle, impact, Math.max(0, progress - .055 / shotTravel));
      const points = tracer.geometry.attributes.position;
      points.setXYZ(0, tracerTail.x, tracerTail.y, tracerTail.z);
      points.setXYZ(1, tracerHead.x, tracerHead.y, tracerHead.z);
      points.needsUpdate = true;
    }
    const p = player.pos;
    forest.visible = overview || Math.hypot(p.x - FOREST.x, p.z - FOREST.z) < 175;
    const now = Date.now();
    for (const node of treeNodes) {
      node.tree.setActive(!(depleted[node.id] > now));
    }
    for (let i = falling.length - 1; i >= 0; i--) {
      const fall = falling[i];
      fall.age += dt;
      const progress = Math.min(1, fall.age / .95);
      fall.pivot.quaternion.setFromAxisAngle(fall.axis, progress ** 2 * Math.PI / 2);
      if (fall.age < 1.10) continue;
      fall.pivot.removeFromParent();
      if (fall.ownsMaterials) fall.pivot.traverse(object => object.material?.dispose());
      spawnWood(fall.id, fall.positions);
      falling.splice(i, 1);
    }
    if (!overview && Math.abs(p.y) < 1.5) {
      for (let i = woodDrops.length - 1; i >= 0; i--) {
        const drop = woodDrops[i];
        for (let j = drop.positions.length - 1; j >= 0; j--) {
          const [x, z] = drop.positions[j];
          if (Math.hypot(p.x - x, p.z - z) >= 1.05 || !bag.add('wood', 1)) continue;
          const position = drop.positions[j];
          drop.positions.splice(j, 1);
          drop.model.remove(drop.model.children[j]);
          const remaining = savedWood[drop.id];
          const index = remaining.findIndex(([wx, wz]) => wx === position[0] && wz === position[1]);
          if (index >= 0) remaining.splice(index, 1);
          if (!remaining.length) delete savedWood[drop.id];
          persist();
          saveNodes();
        }
        if (drop.positions.length) continue;
        drop.model.removeFromParent();
        woodDrops.splice(i, 1);
      }
    }
    for (const node of nodes) {
      const active = !(depleted[node.id] > now);
      if (node.model.visible !== active) node.model.visible = active;
      if (node.kind !== 'rabbit' || !active || !forest.visible || overview) continue;
      const walking = node.fleeUntil > performance.now();
      const angle = time * .85 + node.x;
      const x = node.x + Math.sin(angle) * (walking ? 4.2 : 1.8);
      const z = node.z + Math.cos(angle) * (walking ? 4.2 : 1.8);
      const q = node.model.position, dx = x - q.x, dz = z - q.z;
      const weight = Math.min(1, dt * (walking ? 3 : 1.2));
      q.x += dx * weight; q.z += dz * weight;
      q.y = Math.abs(Math.sin(time * (walking ? 13 : 8))) * (walking ? .38 : .14);
      node.model.rotation.y = Math.atan2(dx, dz);
    }
    lamp.visible = !overview && lightOn && bag.count('flashlight') > 0;
    if (lamp.visible) {
      lamp.position.set(p.x, p.y + 1.7, p.z);
      lamp.target.position.set(p.x + Math.sin(lightYaw) * 12, p.y - .8, p.z + Math.cos(lightYaw) * 12);
    }
  }
  return { inside, groundAt, mineDaylight, benchNear, collide, prompt, act, shoot, update, workbench, nodes,
    toggleLight() {
      if (bag.count('flashlight')) lightOn = !lightOn;
      return lightOn;
    } };
}
