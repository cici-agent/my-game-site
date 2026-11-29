import { homesteadStorage } from './storage.js';
// ===== 菜鸟家园 · 跑出来的动物、牵绳（用户说的） =====
// 养动物的地方门开着：动物有可能从里面跑出来，在空地里乱跑；空地的大门也开着，就可能跑到外面去。
// 用牵绳把它们牵住，带回自己的窝（走进窝的围栏里就自动回去了）。也能用牵绳把窝里的动物牵出来遛。
import * as THREE from 'three';
import { buildChicken } from './coop.js';
import { ANIMAL_MODELS, SPECIES } from './ranch.js';
import { plotToWorld, worldToPlot } from './garden.js';

export const LOOSE_NAME = { chicken: ['母鸡', '小鸡'], cow: ['奶牛', '小牛'], sheep: ['羊', '小羊'], pig: ['猪', '小猪'], duck: ['鸭子', '小鸭'] };
export const LOOSE_ICON = { chicken: '🐔', cow: '🐄', sheep: '🐑', pig: '🐷', duck: '🦆' };
const SPEED = { chicken: 1.3, cow: 1, sheep: 1.1, pig: 1.1, duck: 1.2 };
const NECK = { chicken: .4, cow: 1.2, sheep: .8, pig: .6, duck: .4 };
const GROW = { chicken: 20 * 60 * 1000, cow: SPECIES.cow.grow * 60000, sheep: SPECIES.sheep.grow * 60000, pig: SPECIES.pig.grow * 60000, duck: SPECIES.duck.grow * 60000 };
const rnd = (a, b) => a + Math.random() * (b - a);

export function createLoose({ scene, plot, gateOpen = () => false, avoid = () => false, isNight = () => false, notify = () => {}, townPath = () => [], watched = () => true, groundAt = () => 0, network = null }) {
  const KEY = 'xcn_loose_v1', h = plot.size / 2;
  let stored = []; try { stored = JSON.parse(homesteadStorage.getItem(KEY) || '[]'); } catch (e) {}
  const st = Array.isArray(stored) ? stored : stored.animals || [];
  const received = new Set(stored.received || []);
  const retiring = new Set(stored.retiring || []);
  const visitors = new Map();
  const pendingClaims = new Set();
  const save = () => { try {
    homesteadStorage.setItem(KEY, JSON.stringify({
      animals: st.map(({ kind, rec, x, z, out, id, shared, outSince, escape, townReached }) => ({ kind, rec, x, z, out, id, shared, outSince, escape, townReached })),
      received: [...received], retiring: [...retiring],
    }));
  } catch (e) {} };
  const W = (lx, lz) => plotToWorld(plot, lx, lz), L = (x, z) => worldToPlot(plot, x, z);
  const isBaby = a => Date.now() - a.rec.born < GROW[a.kind];
  function model(a) {
    const baby = isBaby(a), m = a.kind === 'chicken' ? buildChicken(baby) : ANIMAL_MODELS[a.kind](baby);
    if (baby && a.kind !== 'chicken') m.root.scale.setScalar(.6);
    scene.add(m.root); a.m = m; a.baby = baby;
  }
  function inside() { for (let i = 0; i < 40; i++) { const lx = rnd(-h + 3, h - 3), lz = rnd(-h + 3, h - 3); if (Math.abs(lx) < 11 && lz > -12 && lz < 6) continue; const [x, z] = W(lx, lz); if (avoid(x, z)) continue; return [x, z]; } return W(0, h - 6); }
  const outside = () => W(rnd(-14, 14), rnd(h + 4, h + 14));
  function activate(a) {
    a.t = rnd(1, 4); a.path = []; a.ph = Math.random() * 9; a.face = 0;
    model(a); a.m.root.position.set(a.x, 0, a.z);
  }
  st.forEach(a => {
    a.escape ??= true;
    if (a.out) a.outSince ??= Date.now();
    activate(a);
  });

  let led = null;
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0xc9a66b }));
  line.frustumCulled = false; line.visible = false; scene.add(line);
  let saveT = 0;
  function update(dt, player) {
    const night = isNight(), open = gateOpen();
    for (const a of [...st]) {
      if (a !== led && a.out && a.escape && a.outSince && Date.now() > a.outSince + (a.townReached ? 125000 : 310000) && !watched(a)) {
        a.hiddenTime = (a.hiddenTime || 0) + dt;
        if (a.hiddenTime > 8 && !a.pending) { api.remove(a); continue; }
      } else a.hiddenTime = 0;
      a.ph += dt;
      if (isBaby(a) !== a.baby) { scene.remove(a.m.root); model(a); }
      let tx = null, tz = null, sp = SPEED[a.kind] * (a.out && !a.townReached ? 2.05 : 1);
      if (a === led) {
        const d = Math.hypot(player.pos.x - a.x, player.pos.z - a.z);
        if (d > 1.8) { tx = player.pos.x; tz = player.pos.z; sp = Math.min(9, d * 2.2); }
        const [lx, lz] = L(a.x, a.z); a.out = Math.abs(lx) > h + .5 || Math.abs(lz) > h + .5;
      } else if (!night || a.out) {
        if (!a.path.length) {
          if ((a.t -= dt) <= 0) {
            a.t = rnd(2, 7);
            const [lx, lz] = L(a.x, a.z), gIn = W(0, h - 1.5), gOut = W(0, h + 2.5);
            if (!a.out && open && a.escape) a.path = [gIn, gOut];
            else if (a.out && a.escape) {
              if (!a.townReached) {
                const route = townPath(a);
                a.path = route.length ? route : [outside()];
                a.townJourney = !!route.length;
              } else a.path = [[a.x + rnd(-5,5), a.z + rnd(-5,5)]];
            } else if (!a.out) a.path = [inside()];
            if (!a.out && Math.abs(lx) > h - 1) a.path.unshift(W(lx * .9, lz * .9));
          }
        }
        if (a.path.length) { [tx, tz] = a.path[0]; }
      }
      a.walking = false;
      if (a !== led && !a.out && !open && a.path.length && L(a.path[0][0], a.path[0][1])[1] > h) a.path = [];
      if (tx !== null && (a === led || a.path.length)) {
        const dx = tx - a.x, dz = tz - a.z, d = Math.hypot(dx, dz);
        if (d < .3 && a !== led) {
          a.path.shift();
          if (!a.path.length && a.townJourney) { a.townReached = true; a.townJourney = false; }
          if (!a.out && L(a.x, a.z)[1] > h + .5) {
            a.out = true; a.outSince = Date.now();
            notify(`${LOOSE_ICON[a.kind]} 有只${LOOSE_NAME[a.kind][a.baby ? 1 : 0]}从大门跑出去了！`);
            save();
          }
        } else if (d > .05) { const s = Math.min(d, sp * dt); a.x += dx / d * s; a.z += dz / d * s; a.face = Math.atan2(dx, dz); a.walking = true; }
      }
      const r = a.m.root; r.position.set(a.x, groundAt(a) + (a.walking ? Math.abs(Math.sin(a.ph * 9)) * .04 : 0), a.z); r.rotation.y = a.face;
    }
    for (const animal of visitors.values()) {
      const target = animal.target;
      animal.x += (target.x - animal.x) * Math.min(1, dt * 2);
      animal.z += (target.z - animal.z) * Math.min(1, dt * 2);
      animal.m.root.position.set(animal.x, groundAt(animal), animal.z);
    }
    line.visible = !!led;
    if (led) { const p = line.geometry.attributes.position, f = player.face; p.setXYZ(0, player.pos.x + Math.sin(f + .6) * .35, player.pos.y + 1, player.pos.z + Math.cos(f + .6) * .35); p.setXYZ(1, led.x + Math.sin(led.face) * .3, groundAt(led) + NECK[led.kind] * (led.baby ? .6 : 1), led.z + Math.cos(led.face) * .3); p.needsUpdate = true; }
    if ((saveT += dt) > 3) { saveT = 0; save(); }
  }
  let syncing = false;
  function forgetVisitor(id) {
    const animal = visitors.get(id);
    if (!animal) return;
    scene.remove(animal.m.root);
    visitors.delete(id);
  }
  function acceptClaim(row, keep, leadIt) {
    forgetVisitor(row.id);
    if (received.has(row.id)) return null;
    received.add(row.id);
    const animal = keep && st.includes(keep) ? keep : api.add(row.kind, row.animal, row.x, row.z);
    animal.id = null; animal.shared = false; animal.outSince = null;
    const [lx, lz] = L(animal.x, animal.z);
    animal.out = Math.abs(lx) > h || Math.abs(lz) > h;
    animal.escape = false; animal.path = [];
    if (leadIt && !led) led = animal;
    save();
    return animal;
  }

  async function syncVillage() {
    if (!network || syncing) return;
    syncing = true;
    try {
      const result = await network.list();
      if (!result) return;
      const seen = new Set(), byId = new Map(result.map(row => [row.id, row]));
      for (const row of result) {
        if (pendingClaims.has(row.id)) { seen.add(row.id); continue; }
        if (row.origin === network.id) {
          const local = st.find(a => a.id === row.id);
          if (row.claimed_by && row.claimed_by !== network.id && local) api.remove(local, false);
          if (row.claimed_by === network.id && !received.has(row.id)) acceptClaim(row, local, false);
        } else if (row.claimed_by === network.id && !received.has(row.id)) {
          acceptClaim(row, null, false);
        } else if (row.open) {
          seen.add(row.id);
          if (!visitors.has(row.id)) {
            const animal = { id: row.id, remote: true, kind: row.kind, rec: row.animal, x: row.x, z: row.z, target: row };
            activate(animal); visitors.set(row.id, animal);
          }
          visitors.get(row.id).target = row;
        }
      }
      for (const id of visitors.keys()) if (!seen.has(id)) forgetVisitor(id);
      for (const id of [...retiring]) {
        const row = byId.get(id);
        if (!row || row.claimed_by || await network.close(id)) { retiring.delete(id); save(); }
      }
      for (const animal of [...st]) {
        if (!animal.out || !animal.escape || animal === led || animal.pending) continue;
        if (!animal.id) { animal.id = crypto.randomUUID(); save(); }
        const row = byId.get(animal.id);
        if (!row && !animal.shared) {
          animal.pending = true;
          const published = await network.insert(animal);
          animal.pending = false;
          if (published) { animal.shared = true; if (!st.includes(animal)) retiring.add(animal.id); save(); }
        } else if (row?.open) {
          animal.shared = true;
          await network.move(animal);
        }
      }
    } finally { syncing = false; }
  }

  const api = {
    get list() { return st; }, get led() { return led; },
    nameOf: a => LOOSE_NAME[a.kind][isBaby(a) ? 1 : 0], iconOf: a => LOOSE_ICON[a.kind],
    add(kind, rec, x, z, leadIt) { const a = { kind, rec, x, z, out: false, escape: !leadIt }; activate(a); st.push(a); if (leadIt) led = a; save(); return a; },
    remove(a, retire = true) {
      const i = st.indexOf(a);
      if (i < 0) return;
      if (retire && a.id) retiring.add(a.id);
      scene.remove(a.m.root); st.splice(i, 1); if (led === a) led = null; save();
    },
    nearest(p, r = 1.8) { let best = null, bd = r; [...st, ...visitors.values()].forEach(a => { const d = Math.hypot(a.x - p.x, a.z - p.z); if (d < bd) { bd = d; best = a; } }); return best; },
    async lead(a) {
      if (led || a.pending) return false;
      if ((a.remote || a.shared) && network) {
        a.pending = true;
        const id = a.id;
        pendingClaims.add(id);
        try {
          const row = await network.claim(id);
          if (!row) return false;
          return !!acceptClaim(row, a.remote ? null : a, true);
        } finally { a.pending = false; pendingClaims.delete(id); }
      }
      led = a; a.path = []; return true;
    },
    unlead() { if (led) { led.t = rnd(3, 6); led.path = []; if (led.out) { led.escape = true; led.outSince = Date.now(); } } led = null; save(); },
    update, syncVillage,
  };
  return api;
}
