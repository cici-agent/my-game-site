import * as THREE from 'three';

export function createStreetlights(scene, roads, isClear, addCollider, positions = []) {
  const fixtures = [];
  const iron = new THREE.MeshStandardMaterial({ color: 0x303c37, roughness: .65, metalness: .4 });
  const glass = new THREE.MeshStandardMaterial({ color: 0xffe8af, emissive: 0xffc777, emissiveIntensity: 0 });
  const pole = new THREE.CylinderGeometry(.055, .09, 2.8, 8);
  const base = new THREE.CylinderGeometry(.14, .20, .24, 8);
  const lantern = new THREE.CylinderGeometry(.14, .19, .31, 6);
  const cap = new THREE.ConeGeometry(.23, .19, 6);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const context = canvas.getContext('2d');
  const fade = context.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, 'rgba(255,209,135,.35)');
  fade.addColorStop(.55, 'rgba(255,205,126,.13)');
  fade.addColorStop(1, 'rgba(255,205,126,0)');
  context.fillStyle = fade;
  context.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const spill = new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const ground = new THREE.PlaneGeometry(9, 9);
  ground.rotateX(-Math.PI / 2);
  const pools = new THREE.Group();
  scene.add(pools);
  function addAt(x, z) {
    if (!isClear(x,z) || fixtures.some(p => Math.hypot(x - p.x, z - p.z) < 18)) return false;
    const root = new THREE.Group();
    root.position.set(x, 0, z);
    for (const [geometry, material, height] of [[base,iron,.12], [pole,iron,1.45], [lantern,glass,2.95], [cap,iron,3.19]]) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.y = height;
      root.add(mesh);
    }
    const patch = new THREE.Mesh(ground, spill);
    patch.position.set(x, .045, z);
    pools.add(patch);
    scene.add(root);
    addCollider(x, z, .2);
    fixtures.push(root.position);
    positions.push(root.position);
    return true;
  }
  for (const road of roads) {
    let walked = 25, side = 1;
    for (let i = 1; i < road.pts.length - 1; i++) {
      const a = road.pts[i - 1], p = road.pts[i], b = road.pts[i + 1];
      walked += a.distanceTo(p);
      if (walked < (road.closed ? 63 : 52)) continue;
      const dx = b.x - a.x, dz = b.z - a.z, offset = (road.w / 2 + 1.1) / (Math.hypot(dx,dz) || 1);
      if (addAt(p.x + side * dz * offset, p.z - side * dx * offset) || addAt(p.x - side * dz * offset, p.z + side * dx * offset)) {
        walked = 0;
        side *= -1;
      }
    }
  }
  // Nearby lamps illuminate characters while distant lamps use the ground glow.
  const lights = Array.from({ length: 3 }, () => {
    const light = new THREE.PointLight(0xffca83, 0, 8, 1.6);
    scene.add(light);
    return light;
  });
  let lastX, lastZ, nearest = [];
  return (darkness, player, overview) => {
    const lit = THREE.MathUtils.smoothstep(darkness, .23, .67);
    glass.emissiveIntensity = lit * 2;
    spill.opacity = lit * .8;
    pools.visible = lit > 0;
    const x = Math.floor(player.x / 6), z = Math.floor(player.z / 6);
    if (lit && (x !== lastX || z !== lastZ)) {
      lastX = x; lastZ = z;
      nearest = [...fixtures].sort((a,b) => a.distanceToSquared(player) - b.distanceToSquared(player)).slice(0,lights.length);
    }
    lights.forEach((light, i) => {
      const p = nearest[i];
      light.intensity = p && !overview && p.distanceToSquared(player) < 35 ** 2 ? lit * 3.4 : 0;
      if (light.intensity) light.position.set(p.x, 2.9, p.z);
    });
  };
}
