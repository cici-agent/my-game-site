import * as THREE from 'three';

export const SWING_TOOLS = new Set(['axe', 'pickaxe', 'shovel', 'hoe', 'sword']);
export const HUNTING_GUN = 'hunting_gun';

export function createHeldTools(camera, rig) {
  const hand = rig.handR;
  const material = color => new THREE.MeshBasicMaterial({ color });
  const wood = material(0x8c5a38), steel = material(0x667a86), blade = material(0xb7c8c9);
  const view = new THREE.Group(), held = new THREE.Group();
  const viewTool = new THREE.Group();
  const palmGeometry = new THREE.SphereGeometry(1, 10, 8);
  const sleeveGeometry = new THREE.CapsuleGeometry(.077, .31, 5, 10);
  const gripMaterial = hand.material, sleeveMaterial = rig.armR.children[0].material;
  function makeGrip() {
    const grip = new THREE.Group();
    const sleeve = new THREE.Mesh(sleeveGeometry, sleeveMaterial);
    sleeve.position.set(.025, -.084, .22);
    sleeve.rotation.x = Math.PI * .36;
    const palm = new THREE.Mesh(palmGeometry, gripMaterial);
    palm.scale.set(.087, .085, .078);
    palm.position.x = .045;
    grip.add(sleeve, palm);
    for (let index = 0; index < 3; index++) {
      const finger = new THREE.Mesh(palmGeometry, gripMaterial);
      finger.position.set(-.017, (index - 1) * .033, -.032);
      finger.scale.set(.048, .022, .038);
      grip.add(finger);
    }
    const thumb = new THREE.Mesh(palmGeometry, gripMaterial);
    thumb.position.set(-.009, .074, .027);
    thumb.scale.set(.054, .026, .029);
    grip.add(thumb);
    return grip;
  }
  const primaryGrip = makeGrip(), supportGrip = makeGrip();
  supportGrip.scale.x = -1;
  view.add(viewTool, primaryGrip, supportGrip);
  camera.add(view);
  hand.add(held);
  const models = new Map();
  for (const item of [...SWING_TOOLS, HUNTING_GUN]) {
    const model = new THREE.Group();
    function box(mat, x, y, z, width, height, depth) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), mat);
      mesh.position.set(x, y, z);
      model.add(mesh);
      return mesh;
    }
    function head(mat, outline, depth) {
      const shape = new THREE.Shape();
      outline.forEach(([x, y], index) => index ? shape.lineTo(x, y) : shape.moveTo(x, y));
      shape.closePath();
      const geometry = new THREE.ExtrudeGeometry(shape, {
        depth, bevelEnabled: true, bevelSegments: 1, steps: 1, bevelSize: .007, bevelThickness: .006,
      });
      geometry.translate(0, 0, -depth / 2);
      model.add(new THREE.Mesh(geometry, mat));
    }
    if (item === HUNTING_GUN) {
      box(wood, 0, 0, .13, .1, .11, .55);
      box(steel, 0, .05, -.26, .065, .065, .58);
      box(steel, 0, .075, .02, .11, .1, .24);
    } else {
      const handleLength = item === 'sword' ? .22 : .67;
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(.027, .035, handleLength, 9), wood);
      handle.position.y = item === 'sword' ? .025 : .19;
      model.add(handle);
      if (item === 'axe') {
        head(steel, [[-.08,.43],[.06,.42],[.23,.36],[.28,.43],[.29,.57],[.24,.64],[.05,.55],[-.08,.55]], .054);
        head(blade, [[.22,.37],[.28,.43],[.29,.57],[.24,.63],[.22,.56],[.24,.49]], .059);
      }
      if (item === 'pickaxe') {
        head(steel, [[-.34,.43],[-.24,.53],[-.10,.57],[.09,.57],[.24,.51],[.34,.40],[.20,.46],[.07,.50],[-.08,.50],[-.22,.47]], .06);
      }
      if (item === 'shovel') {
        head(blade, [[-.105,.42],[-.097,.54],[-.058,.61],[0,.64],[.058,.61],[.097,.54],[.105,.42]], .032);
      }
      if (item === 'hoe') box(steel, 0, .51, -.095, .21, .045, .24).rotation.x = .2;
      if (item === 'sword') {
        box(steel, 0, .14, 0, .22, .04, .075);
        head(blade, [[-.05,.16],[.05,.16],[.05,.61],[0,.72],[-.05,.61]], .03);
      }
    }
    models.set(item, model);
  }
  let current;
  return function update(item, firstPerson, swing, recoil, aimed) {
    if (item !== current) {
      current = item;
      held.clear();
      viewTool.clear();
      if (models.has(item)) {
        held.add(models.get(item));
        viewTool.add(models.get(item).clone());
      }
    }
    view.visible = firstPerson && !!item;
    held.visible = !firstPerson && !!item;
    const gun = item === HUNTING_GUN;
    held.rotation.set(gun ? Math.PI : .42, 0, gun ? 0 : .17);
    primaryGrip.position.set(0, gun ? -.05 : 0, gun ? .084 : 0);
    primaryGrip.rotation.set(gun ? -.3 : 0, gun ? -.22 : 0, 0);
    supportGrip.visible = gun;
    supportGrip.position.set(0, .005, -.30);
    supportGrip.rotation.set(.18, .32, -.25);
    view.position.set(gun && aimed ? .17 : .37, gun ? -.29 : -.48 + swing * .3, -.96 + recoil * .16);
    view.rotation.set(gun ? recoil * .18 : -.42 - swing * 1.7, 0, gun ? 0 : -.28 + swing * .45);
  };
}
