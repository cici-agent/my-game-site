import * as THREE from 'three';

export const SWING_TOOLS = new Set(['axe', 'pickaxe', 'shovel', 'hoe', 'sword']);
export const HUNTING_GUN = 'hunting_gun';

export const AXE_SWING_MS = 550;

// Relative to the resting grip: draw back, strike, settle, then recover.
const AXE_POSES = [
  { at: 0, x: .33, y: -.30, z: -1.14, pitch: -.32, yaw: -.06, roll: .40, shoulder: -.91, elbow: .44, wrist: .36 },
  { at: .28, x: .39, y: -.20, z: -1.03, pitch: -.18, yaw: -.12, roll: .23, shoulder: -1.55, elbow: .54, wrist: .20 },
  { at: .55, x: .15, y: -.27, z: -1.31, pitch: -.77, yaw: .12, roll: .66, shoulder: -1.36, elbow: .23, wrist: .77 },
  { at: .71, x: .18, y: -.34, z: -1.23, pitch: -.66, yaw: .14, roll: .73, shoulder: -.93, elbow: .29, wrist: .64 },
  { at: 1, x: .33, y: -.30, z: -1.14, pitch: -.32, yaw: -.06, roll: .40, shoulder: -.91, elbow: .44, wrist: .36 },
];
const TOOL_SWINGS = {
  pickaxe: { lift: .13, reach: .21, pitch: .58, sweep: .045, shoulder: .86, yaw: .06, roll: .06 },
  shovel: { lift: .045, reach: .26, pitch: .46, sweep: .08, shoulder: .44, yaw: .16, roll: .12 },
  hoe: { lift: .09, reach: .20, pitch: .57, sweep: .19, shoulder: .64, yaw: .18, roll: .32 },
  sword: { lift: .09, reach: .16, pitch: .34, sweep: .25, shoulder: .56, yaw: .25, roll: .18 },
};

function sampleAxePose(progress, pose) {
  const index = AXE_POSES.findIndex(frame => frame.at >= progress);
  const end = AXE_POSES[Math.max(1, index)], start = AXE_POSES[Math.max(0, index - 1)];
  const blend = THREE.MathUtils.smoothstep(progress, start.at, end.at);
  for (const key of Object.keys(pose)) pose[key] = THREE.MathUtils.lerp(start[key], end[key], blend);
}

export function createHeldTools(camera, rig) {
  const hand = rig.handR;
  const material = color => new THREE.MeshBasicMaterial({ color });
  const wood = material(0x8c5a38), steel = material(0x667a86), blade = material(0xb7c8c9);
  // The axe receives the same moving daylight, weather and indoor light as the scene.
  const axeWood = new THREE.MeshStandardMaterial({ color: 0x755137, roughness: .88 });
  const axeSteel = new THREE.MeshStandardMaterial({ color: 0x424b4c, roughness: .79, metalness: .18 });
  const axeEdge = new THREE.MeshStandardMaterial({ color: 0x687275, roughness: .66, metalness: .22 });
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
  const forearm = new THREE.Mesh(new THREE.CylinderGeometry(.068, .105, 1, 10), sleeveMaterial);
  camera.add(forearm);
  const armBase = new THREE.Vector3(), armDirection = new THREE.Vector3();
  const axis = new THREE.Vector3(0, 1, 0);
  const axeShaft = new THREE.Vector3(), axeBlade = new THREE.Vector3(), axeSide = new THREE.Vector3();
  const axeBasis = new THREE.Matrix4(), inverseArm = new THREE.Quaternion();
  const axePose = { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0, shoulder: 0, elbow: 0, wrist: 0 };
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
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(.027, .035, handleLength, 9), item === 'axe' || (TOOL_SWINGS[item] && item !== 'sword') ? axeWood : wood);
      handle.position.y = item === 'sword' ? .025 : .19;
      model.add(handle);
      if (item === 'axe') {
        head(axeSteel, [[-.08,.43],[.06,.42],[.23,.36],[.28,.43],[.29,.57],[.24,.64],[.05,.55],[-.08,.55]], .054);
        head(axeEdge, [[.22,.37],[.28,.43],[.29,.57],[.24,.63],[.22,.56],[.24,.49]], .059);
      }
      if (item === 'pickaxe') {
        head(axeSteel, [[-.34,.43],[-.24,.53],[-.10,.57],[.09,.57],[.24,.51],[.34,.40],[.20,.46],[.07,.50],[-.08,.50],[-.22,.47]], .06);
      }
      if (item === 'shovel') {
        head(axeEdge, [[-.105,.42],[-.097,.54],[-.058,.61],[0,.64],[.058,.61],[.097,.54],[.105,.42]], .032);
      }
      if (item === 'hoe') box(axeSteel, 0, .51, .095, .21, .045, .24).rotation.x = -.2;
      if (item === 'sword') {
        box(steel, 0, .14, 0, .22, .04, .075);
        head(blade, [[-.05,.16],[.05,.16],[.05,.61],[0,.72],[-.05,.61]], .03);
      }
    }
    models.set(item, model);
  }
  let current;
  return function update(item, firstPerson, swing, recoil, aimed, swingProgress) {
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
    const toolSwing = TOOL_SWINGS[item];
    primaryGrip.children[0].visible = item !== 'axe' && !toolSwing;
    supportGrip.visible = gun;
    supportGrip.position.set(0, .005, -.30);
    supportGrip.rotation.set(.18, .32, -.25);
    view.position.set(gun && aimed ? .17 : .37, gun ? -.29 : -.48 + swing * .3, -.96 + recoil * .16);
    view.rotation.set(gun ? recoil * .18 : -.42 - swing * 1.7, 0, gun ? 0 : -.28 + swing * .45);
    viewTool.rotation.y = item === 'hoe' ? Math.PI : 0;
    forearm.visible = firstPerson && (item === 'axe' || !!toolSwing);
    if (toolSwing) {
      const framing = Math.min(1, camera.aspect);
      const pull = THREE.MathUtils.smoothstep(swingProgress, 0, .26) *
        (1 - THREE.MathUtils.smoothstep(swingProgress, .26, .57));
      const stroke = THREE.MathUtils.smoothstep(swingProgress, .26, .57) *
        (1 - THREE.MathUtils.smoothstep(swingProgress, .60, 1));
      view.position.set((.29 + toolSwing.sweep * .45 * pull - toolSwing.sweep * stroke) * framing,
        -.39 + toolSwing.lift * pull - .055 * stroke, -1.37 + .04 * pull - toolSwing.reach * stroke);
      view.rotation.set(-.52 + .21 * pull - toolSwing.pitch * stroke, toolSwing.yaw - .35 * stroke, toolSwing.roll + toolSwing.sweep * stroke);
      if (item === 'pickaxe') {
        view.position.y += .09;
        view.rotation.z = .05 + .06 * stroke;
      }
      if (!firstPerson) {
        rig.armR.rotation.x = -1.01 - toolSwing.shoulder * pull - .36 * stroke;
        rig.armR.rotation.z = .29 + toolSwing.sweep * pull - toolSwing.sweep * stroke;
        // Set the shaft relative to the avatar so the arm cannot swing it back into the torso.
        axeShaft.set(.19, 1, .38 + toolSwing.pitch * stroke).normalize();
        axeBlade.set(1, 0, 0).addScaledVector(axeShaft, -axeShaft.x).normalize();
        axeSide.crossVectors(axeBlade, axeShaft);
        axeBasis.makeBasis(axeBlade, axeShaft, axeSide);
        inverseArm.copy(rig.armR.quaternion).invert();
        held.quaternion.setFromRotationMatrix(axeBasis).premultiply(inverseArm);
      }
    }
    if (item === 'axe') {
      sampleAxePose(swingProgress, axePose);
      // Keep the wrist near the bottom of the viewport even on a narrow screen.
      const framing = Math.min(1, camera.aspect);
      view.position.set(axePose.x * framing, axePose.y - .035, axePose.z - .23);
      view.rotation.set(axePose.pitch, axePose.yaw, axePose.roll);
      // The model's cutting edge is +X. Rotate it toward camera-forward (-Z).
      viewTool.rotation.y = Math.PI / 2;
      if (!firstPerson) {
        rig.armR.rotation.x = axePose.shoulder - .18;
        rig.armR.rotation.z = axePose.elbow;
        // Define the axe in the avatar's frame, then convert to its hand parent.
        axeShaft.set(.34, 1, axePose.wrist).normalize();
        axeBlade.set(0, 0, 1).addScaledVector(axeShaft, -axeShaft.z).normalize();
        axeSide.crossVectors(axeBlade, axeShaft);
        axeBasis.makeBasis(axeBlade, axeShaft, axeSide);
        inverseArm.copy(rig.armR.quaternion).invert();
        held.quaternion.setFromRotationMatrix(axeBasis).premultiply(inverseArm);
      }
    }
    if (forearm.visible) {
      const framing = Math.min(1, camera.aspect);
      // Start below the camera frustum so the sleeve enters from the bottom.
      armBase.set(.42 * framing, -.76, -.58);
      armDirection.subVectors(view.position, armBase);
      forearm.position.copy(armBase).lerp(view.position, .5);
      forearm.scale.y = armDirection.length() + .025;
      forearm.quaternion.setFromUnitVectors(axis, armDirection.normalize());

    }

  };
}
