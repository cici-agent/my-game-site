import * as THREE from 'three';

export const SWING_TOOLS = new Set(['axe', 'pickaxe', 'shovel', 'hoe', 'sword']);
export const HUNTING_GUN = 'hunting_gun';

export function createHeldTools(camera, hand) {
  const material = color => new THREE.MeshBasicMaterial({ color });
  const wood = material(0x8c5a38), steel = material(0x667a86), blade = material(0xb7c8c9);
  const view = new THREE.Group(), held = new THREE.Group();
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
    if (item === HUNTING_GUN) {
      box(wood, 0, 0, .13, .1, .11, .55);
      box(steel, 0, .05, -.26, .065, .065, .58);
      box(steel, 0, .075, .02, .11, .1, .24);
    } else {
      box(wood, 0, .24, 0, .055, .58, .055);
      if (item === 'axe') box(blade, .13, .49, 0, .27, .24, .065);
      if (item === 'pickaxe') {
        box(steel, -.12, .52, 0, .26, .055, .06).rotation.z = .23;
        box(steel, .12, .52, 0, .26, .055, .06).rotation.z = -.23;
      }
      if (item === 'shovel') box(blade, 0, .55, 0, .18, .24, .05);
      if (item === 'hoe') box(steel, 0, .5, -.11, .19, .05, .23);
      if (item === 'sword') {
        box(steel, 0, .13, 0, .22, .04, .075);
        box(blade, 0, .43, 0, .093, .56, .034);
      }
    }
    models.set(item, model);
  }
  let current;
  return function update(item, firstPerson, swing, recoil, aimed) {
    if (item !== current) {
      current = item;
      held.clear();
      view.clear();
      if (models.has(item)) {
        held.add(models.get(item));
        view.add(models.get(item).clone());
      }
    }
    view.visible = firstPerson && !!item;
    held.visible = !firstPerson && !!item;
    const gun = item === HUNTING_GUN;
    held.rotation.set(gun ? Math.PI : .4, 0, 0);
    view.position.set(gun && aimed ? .17 : .37, gun ? -.29 : -.48 + swing * .3, -.96 + recoil * .16);
    view.rotation.set(gun ? recoil * .18 : -.42 - swing * 1.7, 0, gun ? 0 : -.28 + swing * .45);
  };
}
