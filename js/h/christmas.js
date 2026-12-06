import * as THREE from 'three';
import { christmasDate } from './christmas-calendar.js';

const red = 0xb72836, pine = 0x225e45, gold = 0xf5bb52, cream = 0xfff1d6;
const starShape = new THREE.Shape();
for (let i = 0; i < 10; i++) {
  const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? .43 : 1;
  starShape[i ? 'lineTo' : 'moveTo'](Math.cos(a)*r, Math.sin(a)*r);
}
starShape.closePath();
const geo = {
  box: new THREE.BoxGeometry(), ball: new THREE.SphereGeometry(1, 12, 9),
  cone: new THREE.ConeGeometry(1, 1, 12), ring: new THREE.TorusGeometry(1,.19,7,24),
  star: new THREE.ExtrudeGeometry(starShape,{depth:.16, bevelEnabled:false})
};

// Batch repeated baubles, boughs and lights by geometry and material.
function decoration(parent, build) {
  const batches = new Map(), object = new THREE.Object3D();
  function part(shape, color, x,y,z, sx,sy,sz, rz=0) {
    const key = shape + color;
    if (!batches.has(key)) batches.set(key,{shape,color,matrices:[]});
    object.position.set(x,y,z); object.scale.set(sx,sy,sz); object.rotation.set(0,0,rz);
    object.updateMatrix(); batches.get(key).matrices.push(object.matrix.clone());
  }
  build(part);
  for (const {shape,color,matrices} of batches.values()) {
    const material = new THREE.MeshStandardMaterial({ color, roughness:.8,
      emissive:color === gold ? 0xff9b28 : 0, emissiveIntensity:.45 });
    const mesh = new THREE.InstancedMesh(geo[shape], material, matrices.length);
    matrices.forEach((m,i)=>mesh.setMatrixAt(i,m)); parent.add(mesh);
  }
}

export function createChristmas(scene, hall, lampPositions) {
  const root = new THREE.Group(); scene.add(root);
  const roof = new THREE.Group(); roof.position.set(hall.x,5.55,hall.z);
  roof.rotation.y = hall.face; root.add(roof);
  decoration(roof, p => {
    // 圣诞老人站在屋脊前，身后的木雪橇沿着屋脊停放。
    for (const side of [-1,1]) {
      p('ball',0x362c29,side*.29,.2,2,.27,.2,.39);
      p('ball',red,side*.59,1.12,1.95,.21,.43,.22,side*.45);
      p('ball',pine,side*.72,.91,2.08,.18,.21,.18);
      p('box',gold,side*.62,.12,-.95,.11,.13,2.75);
      p('ball',gold,side*.62,.23,.37,.09,.23,.15);
    }
    p('ball',red,0,.91,1.95,.63,.77,.5);
    p('ball',0x402f29,0,.77,1.95,.635,.14,.51);
    p('box',gold,0,.78,2.45,.24,.19,.05);
    p('ball',0xf2ba94,0,1.88,1.97,.43,.44,.4);
    p('ball',cream,0,1.66,2.23,.44,.36,.23);
    for(const s of [-1,1]) p('ball',0x362c29,s*.14,1.98,2.32,.044,.05,.04);
    p('ball',0xf6af8c,0,1.88,2.39,.115,.092,.095);
    p('cone',red,.07,2.53,1.94,.47,.89,.46,-.22);
    p('ball',cream,0,2.19,1.95,.49,.13,.45);
    p('ball',cream,.17,2.96,1.95,.13,.13,.13);
    p('box',red,0,.42,-.98,1.55,.36,2.35);
    p('box',red,0,.81,-2.07,1.55,.85,.18);
    for (const [x,z,c] of [[-.34,-.55,pine],[.36,-.8,0xd75a35],[0,-1.58,0x527fa1]]) {
      p('box',c,x,.9,z,.64,.59,.62);p('box',gold,x,.91,z,.12,.61,.64);
    }
  });
  const stand = new THREE.Group(); stand.position.copy(roof.position); stand.position.y=0;
  stand.rotation.y=hall.face;root.add(stand);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.6,1.07), new THREE.MeshStandardMaterial({color:0xffffff}));
  sign.position.set(3,1.55,6.08);stand.add(sign);
  decoration(stand,p=>{
    p('box',0x75503c,3,1,5.92,.22,2,.22);
    p('box',0x79452d,3,1.55,6,1.78,1.24,.14);
    p('ring',pine,0,2.37,4.25,.47,.47,.47);
    p('ball',red,0,1.97,4.34,.18,.12,.09);
  });
  decoration(root,p=>{
    for(const [x,z,h] of [[0,0,7],[-12,11,3.3],[13,-10,3.7]]) {
      p('box',0x765139,x,h*.13,z,h*.075,h*.26,h*.075);
      for(let layer=0;layer<4;layer++){
        const r=h*(.315-layer*.06), cy=h*(.34+layer*.16);
        p('cone',[0x164735,pine,0x327451,0x41815a][layer],x,cy,z,r,h*.43,r);
        for(let j=0;j<9;j++){
          const a=j*2*Math.PI/9+layer*.45;
          p('ball',j%3===0?red:gold,x+Math.sin(a)*r*.84,cy-h*.14,z+Math.cos(a)*r*.84,h*.022,h*.025,h*.022);
        }
      }
      p('star',gold,x,h*1.065,z,h*.087,h*.087,h*.087);
    }
    lampPositions.filter((_,i)=>i%3===0).forEach(({x,z})=>{
      p('ring',pine,x,2.48,z+.12,.29,.32,.25);
      p('ball',red,x-.11,2.22,z+.17,.14,.085,.08,.35);
      p('ball',red,x+.11,2.22,z+.17,.14,.085,.08,-.35);
      p('star',gold,x,3.39,z,.16,.16,.16);
    });
  });
  const location = new THREE.Vector3(3,0,6.8).applyAxisAngle(new THREE.Vector3(0,1,0),hall.face);
  location.x+=hall.x; location.z+=hall.z;
  const count=360, seeds=new Float32Array(count*3), pos=new Float32Array(count*3);
  for(let i=0;i<seeds.length;i++) seeds[i]=Math.random();
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(pos,3));
  const stamp=document.createElement('canvas');stamp.width=stamp.height=32;
  const ctx=stamp.getContext('2d'), glow=ctx.createRadialGradient(16,16,1,16,16,15);
  glow.addColorStop(0,'white');glow.addColorStop(.57,'rgba(255,255,255,.92)');glow.addColorStop(1,'rgba(255,255,255,0)');
  ctx.fillStyle=glow;ctx.fillRect(0,0,32,32);
  const flakes=new THREE.Points(geometry,new THREE.PointsMaterial({map:new THREE.CanvasTexture(stamp),
    color:0xfffbf1,size:.16,transparent:true,opacity:.92,depthWrite:false}));
  flakes.frustumCulled=false;scene.add(flakes);
  let loaded=false;
  return {
    near(p){return christmasDate().festive && Math.hypot(p.x-location.x,p.z-location.z)<3.2;},
    update(t,player,sheltered){
      const date=christmasDate();root.visible=date.festive;
      if(root.visible&&!loaded){
        loaded=true;
        const art=new THREE.TextureLoader().load('assets/christmas/bakery-sign.jpg');
        art.colorSpace=THREE.SRGBColorSpace;sign.material.map=art;sign.material.needsUpdate=true;
      }
      flakes.visible=date.snow && !sheltered(player);
      if(!flakes.visible)return;
      for(let i=0;i<count;i++){
        const k=i*3, x=seeds[k]*32+t*.35+Math.sin(t+seeds[k+1]*8);
        pos[k]=player.x+THREE.MathUtils.euclideanModulo(x-player.x,32)-16;
        pos[k+1]=THREE.MathUtils.euclideanModulo(seeds[k+1]*18-t*(.8+seeds[k+2]),18);
        pos[k+2]=player.z+THREE.MathUtils.euclideanModulo(seeds[k+2]*32-player.z,32)-16;
      }
      geometry.attributes.position.needsUpdate=true;
    }
  };
}
