import { christmasDate } from './christmas-calendar.js';
import * as THREE from 'three';

export const WEATHER = {
  snow: { name: '圣诞飘雪', icon: '❄️', light: .9, clouds: .55, cover: .6, drying: .6 },
  clear: { name: '晴天', icon: '☀️', light: 1, clouds: .35 },
  cloudy: { name: '多云', icon: '⛅', light: .87, clouds: 0, cover: 1, sun: .78, drying: .8 },
  overcast: { name: '阴天', icon: '☁️', light: .81, clouds: 0, cover: 2, sun: .20, drying: .7 },
  fog: { name: '雾天', icon: '🌫️', light: .74, clouds: .9, fog: 31, drying: .8 },
  rain: { name: '小雨', icon: '🌧️', light: .66, clouds: 0, cover: 1, stormCloud: .38, sun: .45, rain: .32 },
  heavy: { name: '大雨', icon: '🌧️', light: .51, clouds: 0, cover: 1.65, stormCloud: .72, sun: .23, rain: .68, rainLimit: 1.4 },
  storm: { name: '雷雨', icon: '⛈️', light: .38, clouds: 0, cover: 2, stormCloud: 1, sun: .12, rain: 1, rainLimit: 1.6, fogStart: 35, fog: 175 },
};
const rotation = ['clear','cloudy','rain','overcast','fog','clear','heavy','cloudy','storm','clear'];
const interval = 8 * 60 * 1000;
export function automaticWeather(now = Date.now()) {
  return rotation[Math.floor(now / interval) % rotation.length];
}

export function createWeather({ scene, sun, hemi, clouds, sheltered, puddleSite }) {
  const capacity = 260, positions = new Float32Array(capacity * 6);
  const drops = Array.from({ length: capacity }, () => [Math.random() * 38, Math.random() * 15, Math.random() * 38]);
  const covered = new Uint8Array(capacity);
  let rainX, rainZ;
  const geometry = new THREE.BufferGeometry();
  const attribute = new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', attribute);
  const streaks = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: 0xb8d9f2, transparent: true, opacity: .5, depthWrite: false }));
  streaks.frustumCulled = false;
  scene.add(streaks);
  const poolMaterial = new THREE.MeshStandardMaterial({ color: 0x618783, roughness: .24, transparent: true, depthWrite: false });
  const rimRadius = (angle, shape) => 1 + .16 * Math.sin(angle * 3 + shape * 1.9)
    + .09 * Math.cos(angle * 5 - shape * 1.4) + .05 * Math.sin(angle * 7 + shape);
  const pools = Array.from({ length: 3 }, (_, shape) => {
    const geometry = new THREE.CircleGeometry(1, 40);
    geometry.rotateX(-Math.PI / 2);
    const rim = geometry.attributes.position;
    for (let i = 1; i < rim.count; i++) {
      const x = rim.getX(i), z = rim.getZ(i);
      const radius = rimRadius(Math.atan2(z, x), shape);
      rim.setXYZ(i, x * radius, 0, z * radius);
    }
    const mesh = new THREE.InstancedMesh(geometry, poolMaterial, 49);
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  });
  function inPuddle(point, site) {
    const dx = point.x - site.x, dz = point.z - site.z;
    const x = (dx * Math.cos(site.yaw) - dz * Math.sin(site.yaw)) / site.width;
    const z = (dx * Math.sin(site.yaw) + dz * Math.cos(site.yaw)) / site.length;
    return Math.hypot(x, z) < rimRadius(Math.atan2(z, x), site.shape);
  }
  const rings = new THREE.Mesh(new THREE.RingGeometry(.25, .29, 16), new THREE.MeshBasicMaterial({ color: 0xc4e7ee, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  rings.rotation.x = -Math.PI / 2;
  scene.add(rings);
  const marker = new THREE.Object3D();
  const gray = new THREE.Color(0x9cabb3);
  const sites = [];
  let forced = '', sunShade = 1, wet = 0, fogNear = 320, fogFar = 820, light = 1, cellX, cellZ, lightning = 0, thunder = 0, nextBolt = 3, splash = 0, stepped = false;
  let audio, rainVolume;
  function setupAudio() {
    if (!audio) {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return;
      audio = new Context();
      const buffer = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
      const samples = buffer.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      const source = audio.createBufferSource(), filter = audio.createBiquadFilter();
      source.buffer = buffer; source.loop = true;
      filter.type = 'lowpass'; filter.frequency.value = 1250;
      rainVolume = audio.createGain(); rainVolume.gain.value = 0;
      source.connect(filter).connect(rainVolume).connect(audio.destination);
      source.start();
    }
    audio.resume().catch(() => {});
  }
  window.addEventListener('pointerdown', setupAudio, { once: true });
  window.addEventListener('keydown', setupAudio, { once: true });
  function thunderSound() {
    if (audio?.state !== 'running') return;
    const now = audio.currentTime, tone = audio.createOscillator(), volume = audio.createGain();
    tone.type = 'triangle'; tone.frequency.setValueAtTime(82, now); tone.frequency.exponentialRampToValueAtTime(29, now + 1.5);
    volume.gain.setValueAtTime(.22, now); volume.gain.exponentialRampToValueAtTime(.001, now + 1.6);
    tone.connect(volume).connect(audio.destination); tone.start(); tone.stop(now + 1.6);
  }
  return {
    get current() { return christmasDate().snow ? WEATHER.snow : WEATHER[forced || automaticWeather()]; },
    set(key) {
      if (key && !Object.hasOwn(WEATHER, key)) return;
      forced = key;
      nextBolt = 2; lightning = thunder = 0;
    },
    update(dt, t, player, dog, overview) {
      const state = this.current, rain = state.rain || 0;
      const blend = Math.min(1, dt * 1.4);
      light += (state.light - light) * blend;
      fogNear += ((overview ? 320 : state.fogStart ?? (state.fog ? 5 : rain ? 95 : 320)) - fogNear) * blend;
      fogFar += ((overview ? 820 : state.fog || (rain ? 360 : 820)) - fogFar) * blend;
      scene.fog.near = fogNear; scene.fog.far = fogFar;
      scene.fog.color.lerp(gray, (1 - light) * .8);
      clouds.forEach((cloud, i) => { cloud.visible = i < clouds.length * state.clouds; });
      if (state === WEATHER.storm && (nextBolt -= dt) <= 0) {
        nextBolt = 7 + Math.random() * 11; lightning = .36; thunder = .6 + Math.random() * .7;
      }
      if (thunder > 0 && (thunder -= dt) <= 0) thunderSound();
      lightning = Math.max(0, lightning - dt);
      const passingCloud = state === WEATHER.cloudy ? .64 + .36 * Math.sin(t * .22) : .95;
      sunShade += ((state.sun ?? 1) * passingCloud - sunShade) * blend;
      sun.intensity *= light * sunShade;
      hemi.intensity = hemi.intensity * light + lightning * 3;
      if (rainVolume) rainVolume.gain.setTargetAtTime(rain * (sheltered(player) ? .025 : .085), audio.currentTime, .18);
      streaks.visible = !!rain && !overview;
      if (streaks.visible) {
        const count = Math.round(capacity * rain);
        const gx = Math.floor(player.x / 8) * 8 - 15, gz = Math.floor(player.z / 8) * 8 - 15;
        if (gx !== rainX || gz !== rainZ) {
          rainX = gx; rainZ = gz;
          drops.forEach(([dx, , dz], i) => { covered[i] = sheltered({ x: gx + dx, z: gz + dz }); });
        }
        for (let i = 0; i < count; i++) {
          const [dx, dy, dz] = drops[i], offset = i * 6;
          const x = gx + dx, z = gz + dz;
          const y = (dy + 15 - (t * 18) % 15) % 15;
          const length = covered[i] ? 0 : .4 + rain * .45;
          positions[offset] = x; positions[offset + 1] = y; positions[offset + 2] = z;
          positions[offset + 3] = x + length * .16; positions[offset + 4] = y + length; positions[offset + 5] = z;
        }
        attribute.needsUpdate = true;
        geometry.setDrawRange(0, count * 2);
      }
      wet = rain ? Math.min(1, wet + dt * rain * .24) : Math.max(0, wet - dt / 80);
      const showPools = wet > .02 && !overview;
      pools.forEach(mesh => { mesh.visible = showPools; });
      if (showPools) {
        const gx = Math.floor(player.x / 12), gz = Math.floor(player.z / 12);
        if (gx !== cellX || gz !== cellZ) {
          cellX = gx; cellZ = gz; sites.length = 0;
          pools.forEach(mesh => { mesh.count = 0; });
          for (let i = gx - 3; i <= gx + 3; i++) for (let j = gz - 3; j <= gz + 3; j++) {
            const seed = Math.abs(Math.sin(i * 19.3 + j * 12.8) * 43758.5453) % 1;
            if (seed > .23) continue;
            const variation = Math.abs(Math.sin(i * 37.3 - j * 51.8) * 26921.654) % 1;
            const x = i * 12 + 2 + variation * 8, z = j * 12 + 2 + seed * 34;
            if (!puddleSite(x, z)) continue;
            const size = .32 + 1.38 * variation ** 1.8;
            const shape = Math.floor(seed * 1000) % pools.length, yaw = variation * 8.9;
            const width = size, length = size * (.62 + seed * 1.6), mesh = pools[shape];
            sites.push({ x, z, yaw, width, length, shape });
            marker.position.set(x, .055, z);
            marker.rotation.y = yaw;
            marker.scale.set(width, 1, length);
            marker.updateMatrix();
            mesh.setMatrixAt(mesh.count++, marker.matrix);
          }
          pools.forEach(mesh => { mesh.instanceMatrix.needsUpdate = true; });
        }
        poolMaterial.opacity = wet * .67;
      }
      const foot = showPools && [player, dog].find(p => p && p.y < .3 && sites.some(site => inPuddle(p, site)));
      if (foot && !stepped) { rings.position.set(foot.x, .075, foot.z); splash = .36; }
      stepped = !!foot;
      splash = Math.max(0, splash - dt);
      rings.visible = showPools && splash > 0;
      rings.scale.setScalar(1 + (.36 - splash) * 8);
      rings.material.opacity = splash * 2;
    },
  };
}
