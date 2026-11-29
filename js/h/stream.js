import * as THREE from 'three';
import { ribbon } from './layout.js';

const points = [
  [-192, -1280], [-169, -970], [-146, -600], [-153, -390], [-122, -330],
  [-106, -288], [-101, -240], [-92, -205], [-96, -182],
  [-109, -166], [-114, -150], [-125, -126], [-126, -103], [-122, -78],
  [-115, -62], [-108, -48], [-107, -31], [-105, -11], [-106, 12],
  [-109, 38], [-118, 62], [-127, 87], [-130, 109], [-113, 129],
  [-109, 149], [-116, 163], [-145, 174], [-157, 200], [-160, 242],
  [-151, 289], [-157, 335], [-170, 410], [-185, 640], [-193, 960], [-215, 1280],
];
const curve = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)));
curve.arcLengthDivisions = 1800;
const length = curve.getLength();
const SEGMENTS = Math.ceil(length / 2.65);
const channel = curve.getSpacedPoints(SEGMENTS);
const halfWidth = t => {
  const taper = Math.sqrt(THREE.MathUtils.smoothstep(Math.min(t, 1 - t), 0, .065));
  return taper * (4.5 + .78 * Math.sin(t * Math.PI * 6) + .50 * Math.sin(t * Math.PI * 13));
};

const CELL = 16;
const buckets = new Map();
const cell = value => Math.floor(value / CELL);
const key = (x, z) => x * 4096 + z;
for (let i = 1; i < channel.length; i++) {
  const a = channel[i - 1], b = channel[i];
  for (let x = cell(Math.min(a.x, b.x) - 14); x <= cell(Math.max(a.x, b.x) + 14); x++) {
    for (let z = cell(Math.min(a.z, b.z) - 14); z <= cell(Math.max(a.z, b.z) + 14); z++) {
      const index = key(x, z);
      if (!buckets.has(index)) buckets.set(index, []);
      buckets.get(index).push(i);
    }
  }
}

function nearestChannel(x, z, margin) {
  let best = Infinity, hit = null;
  for (const i of buckets.get(key(cell(x), cell(z))) || []) {
    const a = channel[i - 1], b = channel[i], dx = b.x - a.x, dz = b.z - a.z;
    const q = THREE.MathUtils.clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1);
    const bx = a.x + q * dx, bz = a.z + q * dz;
    const distance = Math.hypot(x - bx, z - bz);
    const width = halfWidth((i - 1 + q) / SEGMENTS);
    if (distance < best && distance <= width + margin) {
      best = distance;
      hit = { x: bx, z: bz, depth: Math.max(0, width - distance) };
    }
  }
  return hit;
}

export function byStream(x, z, margin = 0) {
  return !!nearestChannel(x, z, margin);
}

export function streamBobber(pos) {
  const hit = nearestChannel(pos.x, pos.z, 3);
  return hit && [hit.x, hit.z];
}

export function streamDepth(pos) {
  const depth = nearestChannel(pos.x, pos.z, 0)?.depth || 0;
  return .64 * THREE.MathUtils.smoothstep(depth, .04, 2);
}

export function streamSide(pos) {
  let lo = 0, hi = channel.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (channel[mid].z < pos.z) lo = mid;
    else hi = mid;
  }
  const a = channel[lo], b = channel[hi];
  const t = THREE.MathUtils.clamp((pos.z - a.z) / (b.z - a.z), 0, 1);
  return pos.x < THREE.MathUtils.lerp(a.x, b.x, t) ? -1 : 1;
}

export function nearestBank(pos) {
  const hit = nearestChannel(pos.x, pos.z, 0);
  if (!hit) return pos;
  let best = null, bestDistance = Infinity;
  for (let i = 0; i < 12; i++) {
    const x = Math.cos(i * Math.PI / 6), z = Math.sin(i * Math.PI / 6);
    for (let d = .5; d < Math.min(9, bestDistance); d += .5) {
      const point = { x: pos.x + x * d, z: pos.z + z * d };
      if (streamDepth(point) < .13) { bestDistance = d; best = point; break; }
    }
  }
  return best;
}

function streamStrip(scale) {
  const positions = [], indices = [];
  channel.forEach((p, i) => {
    const a = channel[Math.max(0, i - 1)], b = channel[Math.min(SEGMENTS, i + 1)];
    const width = scale * halfWidth(i / SEGMENTS);
    const norm = width / Math.hypot(b.x - a.x, b.z - a.z);
    const x = (b.z - a.z) * norm, z = (a.x - b.x) * norm;
    positions.push(p.x + x, 0, p.z + z, p.x - x, 0, p.z - z);
    if (i < SEGMENTS) {
      const j = i * 2;
      indices.push(j, j + 1, j + 2, j + 1, j + 3, j + 2);
    }
  });
  const mesh = new THREE.BufferGeometry();
  mesh.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  mesh.setIndex(indices);
  mesh.computeVertexNormals();
  return mesh;
}

export const streamAccess = { x: -106, z: 12 };
export const streamFootbridge = {
  pts: Array.from({ length: 31 }, (_, i) => new THREE.Vector3(-122 + i, 0, 27)),
  w: 3.2,
};

export function createRiverCrossings(scene, roads) {
  const deckMaterial = new THREE.MeshStandardMaterial({ color: 0x8a5d39, roughness: .84, side: THREE.DoubleSide });
  const edgeMaterial = new THREE.MeshStandardMaterial({ color: 0x58422d, roughness: 1, side: THREE.DoubleSide });
  const railGeometry = new THREE.BoxGeometry(1, 1, 1);
  const crossings = [];
  for (const road of roads) {
    const pts = road.closed ? [...road.pts, road.pts[0]] : road.pts;
    let section = [];
    for (const p of [...pts, null]) {
      if (p && byStream(p.x, p.z, 7)) {
        section.push(p);
        continue;
      }
      if (section.length > 1 && section.some(q => byStream(q.x, q.z, road.w / 2))) {
        const width = road.w + .85;
        const edge = new THREE.Mesh(ribbon(section, width + .38), edgeMaterial);
        const deck = new THREE.Mesh(ribbon(section, width), deckMaterial);
        edge.position.y = .24;
        deck.position.y = .26;
        deck.receiveShadow = edge.receiveShadow = true;
        scene.add(edge, deck);
        for (let i = 1; i < section.length; i++) {
          const a = section[i - 1], b = section[i];
          const dx = b.x - a.x, dz = b.z - a.z, span = Math.hypot(dx, dz);
          if (span < .01) continue;
          const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2;
          if (!byStream(x, z, 2.2)) continue;
          for (const side of [-1, 1]) {
            const offset = side * width / 2;
            const rail = new THREE.Mesh(railGeometry, edgeMaterial);
            rail.position.set(x + dz / span * offset, .83, z - dx / span * offset);
            rail.rotation.y = Math.atan2(dx, dz);
            rail.scale.set(.10, .10, span + .16);
            const post = new THREE.Mesh(railGeometry, deckMaterial);
            post.position.set(rail.position.x, .53, rail.position.z);
            post.scale.set(.13, .62, .13);
            scene.add(rail, post);
          }
        }
        crossings.push({ points: section, radius: width / 2 });
      }
      section = [];
    }
  }
  function bridgeHeight(pos) {
    if (!byStream(pos.x, pos.z, 9)) return 0;
    for (const { points, radius } of crossings) {
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1], b = points[i];
        const dx = b.x - a.x, dz = b.z - a.z;
        const lengthSq = dx * dx + dz * dz;
        if (!lengthSq) continue;
        const t = ((pos.x - a.x) * dx + (pos.z - a.z) * dz) / lengthSq;
        if (t < 0 || t > 1) continue;
        if (Math.hypot(pos.x - a.x - t * dx, pos.z - a.z - t * dz) <= radius) return .26;
      }
    }
    return 0;
  }
  // 两头都在岸上且跨河的桥才可作为小狗的绕行路线。
  bridgeHeight.paths = crossings.map(c => c.points).filter(path =>
    !byStream(path[0].x, path[0].z, .25) && !byStream(path.at(-1).x, path.at(-1).z, .25)
    && streamSide(path[0]) !== streamSide(path.at(-1)));
  return bridgeHeight;
}

export function createStream(scene) {
  function surface(scale, color, height) {
    const material = new THREE.MeshStandardMaterial({ color, roughness: .72, side: THREE.DoubleSide });
    const strip = new THREE.Mesh(streamStrip(scale), material);
    strip.position.y = height;
    strip.receiveShadow = true;
    scene.add(strip);
  }
  surface(1.22, 0xa88c61, .025);
  surface(1, 0x64b2ab, .035);
  surface(.72, 0x328f9d, .045);

  const ripples = new THREE.InstancedMesh(new THREE.PlaneGeometry(.065, 1.7),
    new THREE.MeshBasicMaterial({ color: 0xadf0e5, transparent: true, opacity: .65, side: THREE.DoubleSide }), 110);
  ripples.frustumCulled = false; // 实例每帧沿溪流移动
  scene.add(ripples);
  const drop = new THREE.Object3D();
  const forward = new THREE.Vector3(), normal = new THREE.Vector3();
  const point = new THREE.Vector3();
  const stones = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0),
    new THREE.MeshStandardMaterial({ color: 0x928b79, roughness: 1 }), Math.ceil(SEGMENTS / 5));
  scene.add(stones);
  channel.filter((_, index) => index % 5 === 2).forEach((p, i) => {
    const along = (i * 5 + 2) / SEGMENTS;
    const t = curve.getTangentAt(along);
    const offset = (i % 2 ? -1 : 1) * (halfWidth(along) + .65 + (i % 3) * .16);
    drop.position.set(p.x + t.z * offset, .12, p.z - t.x * offset);
    drop.rotation.set(0, i * 1.6, .15);
    drop.scale.set(.55 + (i % 4) * .15, .32, .58);
    drop.updateMatrix();
    stones.setMatrixAt(i, drop.matrix);
  });
  return function updateStream(seconds, player, overview) {
    ripples.visible = overview || player.x < -45;
    if (!ripples.visible) return;
    for (let i = 0; i < ripples.count; i++) {
      const t = (i / ripples.count + seconds * 1.5 / length) % 1;
      curve.getPointAt(t, point);
      curve.getTangentAt(t, forward);
      normal.set(forward.z, 0, -forward.x);
      point.addScaledVector(normal, ((i * 7) % 17 - 8) * .08 * halfWidth(t));
      drop.position.set(point.x, .06, point.z);
      drop.rotation.set(-Math.PI / 2, 0, -Math.atan2(forward.x, forward.z));
      drop.scale.set(1, Math.min(1, halfWidth(t) / 3) * (.65 + (i % 4) * .25), 1);
      drop.updateMatrix();
      ripples.setMatrixAt(i, drop.matrix);
    }
    ripples.instanceMatrix.needsUpdate = true;
  };
}
