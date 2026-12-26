// Local +Z faces the road. The front step is at (0, 0, 0).
// Bake all repeated parts into shared colour batches before cloning buildings.
import * as THREE from './vendor/three.module.js';

const names = {
  cafe: ['B-Side', 'COFFEE   •   LIVE SETS'],
  coffee: ['Kaapi', 'FRESH FILTER COFFEE'],
  lodge: ['Cloud Rest', 'HILL LODGE'],
  fuel: ['Mile 9', 'FUEL   •   SERVICE'],
  view: ['Blue Gap', 'VALLEY OVERLOOK'],
};
const dark = 0x432927, teak = 0x9d5536, oak = 0xcf8851, cream = 0xffe4b1;
const green = 0x105958, coral = 0xcc4a30, ink = 0x1b2e33, brass = 0xcc974f;
const cube = new THREE.BoxGeometry();
const drum = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
const sphere = new THREE.SphereGeometry(0.5, 10, 7);
const pot = new THREE.CylinderGeometry(0.5, 0.34, 1, 14);
const upright = new THREE.Vector3(0, 1, 0);
const matte = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 });
// Grain follows each board's long axis. Break up the polished surfaces
// with knots, pores and dark seams without adding a draw per board.
function timber(){
  let seed=1873
  const random=()=>((seed=Math.imul(seed,16807)>>>0)/4294967296)
  const bytes=new Uint8Array(512*512*4)
  for(let j=0;j<512;j++){
    const line=random()*26
    for(let i=0;i<512;i++){
      const dx=i/512,dy=j/512
      const knot=Math.exp(-((dx-.53)**2*71+(dy-.52)**2*182))
      const t=dy+.003*Math.sin(dx*6.283)+.037*knot+.002*Math.cos(dy*38+dx*12.566)
      const value=188+line+19*Math.sin(t*339.29)+15*Math.sin(t*100.53)+random()*25-46*knot
      const n=(j*512+i)*4
      bytes[n]=Math.min(255,value+10);bytes[n+1]=value;bytes[n+2]=value*.94;bytes[n+3]=255
    }
  }
  const map=new THREE.DataTexture(bytes,512,512)
  map.wrapS=map.wrapT=THREE.RepeatWrapping;map.colorSpace=THREE.SRGBColorSpace
  map.generateMipmaps=true;map.minFilter=THREE.LinearMipmapLinearFilter;map.magFilter=THREE.LinearFilter
  map.anisotropy=4;map.needsUpdate=true
  return new THREE.MeshStandardMaterial({map,bumpMap:map,bumpScale:.008,vertexColors:true,roughness:.59})
}
const wood=timber()
const lamps = new THREE.MeshBasicMaterial({ vertexColors: true });
const chrome = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.43, roughness: 0.30 });

export function batch(material=matte) {
  const uv=[], pos = [], normals = [], indices = [], colors = [];
  const matrix = new THREE.Matrix4(), normalMatrix = new THREE.Matrix3();
  const point = new THREE.Vector3(), tint = new THREE.Color();
  return {
    add(geo, center, size, hex, rotation) {
      matrix.compose(center, rotation, size);
      normalMatrix.getNormalMatrix(matrix);
      tint.setHex(hex);
      const start = pos.length / 3;
      const { position, normal } = geo.attributes;
      for (let i = 0; i < position.count; i++) {
        point.fromBufferAttribute(position, i).applyMatrix4(matrix);
        pos.push(point.x, point.y, point.z);
        if(material===wood){
          const horizontal=size.x>=size.y
          uv.push((horizontal?point.x:point.y)*.57+(start%71)*.27,(horizontal?point.y:point.x)*2.3+point.z*1.91)
        }
        point.fromBufferAttribute(normal, i).applyNormalMatrix(normalMatrix);
        normals.push(point.x, point.y, point.z);
        colors.push(tint.r, tint.g, tint.b);
      }
      for (const i of geo.index.array) indices.push(start + i);
    },
    finish(group) {
      if (!indices.length) return;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      if(uv.length)geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
      geo.setIndex(indices);
      const mesh = new THREE.Mesh(geo, material);
      mesh.receiveShadow = mesh.castShadow = material !== lamps;
      group.add(mesh);
    },
  };
}

function letterboard(group, kind, x, y, z, w, h, title) {
  if (typeof document === 'undefined') return;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(.5,.5)
  ctx.fillStyle = kind === 'fuel' ? '#a42e22' : '#123738';
  ctx.fillRect(0, 0, 1024, 256);
  ctx.strokeStyle = '#daa760';
  ctx.lineWidth = 4;
  ctx.strokeRect(11, 11, 1002, 234);
  ctx.fillStyle = '#ffe1a5';
  ctx.textAlign = 'center';
  ctx.font = 'bold italic 146px Georgia, serif';
  ctx.fillText(title, 512, 151, 830);
  ctx.font = 'bold 35px sans-serif';
  ctx.fillText(names[kind][1], 512, 213, 830);
  for (const sx of [94, 930]) {
    ctx.fillRect(sx - 28, 110, 56, 5);
    ctx.fillRect(sx - 17, 122, 34, 4);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map }));
  mesh.position.set(x, y, z);
  group.add(mesh);
}

export function makeVenue(kind, district='Monsoon hills',title=names[kind]?.[0]) {
  if (!Object.hasOwn(names, kind)) throw new Error('Unknown venue ' + kind);
  const group = new THREE.Group();
  group.name = title;
  const boards=batch(wood), solid = batch(matte), bright = batch(lamps), metal = batch(chrome);
  const vec = (x, y, z) => new THREE.Vector3(x, y, z);
  const rot = (x = 0, y = 0, z = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z));
  function box(x,y,z,w,h,d,color,tilt = 0, layer = solid) {
    if(layer===solid && (color===teak||color===dark||color===oak))layer=boards
    layer.add(cube, vec(x,y,z), vec(w,h,d), color, rot(tilt));
  }
  function cyl(x,y,z,w,h,color, layer = solid, shape = drum) {
    if(layer===solid && (color===teak||color===dark||color===oak))layer=boards
    layer.add(shape, vec(x,y,z), vec(w,h,w), color, rot());
  }
  function rod(a,b,width,color,layer = solid) {
    const start = vec(...a), end = vec(...b);
    const axis = end.clone().sub(start);
    const size = vec(width, axis.length(), width);
    layer.add(drum, start.lerp(end, 0.5), size, color,
      new THREE.Quaternion().setFromUnitVectors(upright, axis.normalize()));
  }
  function sign(x,y,z,width) {
    const height = width / 4;
    box(x,y,z,width+0.10,height+0.10,0.18,dark);
    box(x,y,z+0.055,width+0.04,height+0.04,0.10,brass);
    letterboard(group,kind,x,y,z+0.11,width,height,title);
  }
  function plant(x,y,z,h) {
    cyl(x,y+0.195,z,0.48,0.39,0xb95433,solid,pot);
    cyl(x,y+0.39,z,0.51,0.07,0xe4874b);
    cyl(x,y+0.427,z,0.42,0.02,dark);
    for (let i=0; i<11; i++) {
      const angle = i*2.4;
      const end = vec(Math.cos(angle)*0.39, h*(0.52+0.042*i), Math.sin(angle)*0.39);
      const size = vec(0.17,end.length(),0.048);
      const stem = vec(x,y+0.41,z).addScaledVector(end,0.5);
      solid.add(sphere,stem,size,[0x345b3a,0x497547,0x68913e][i%3],
        new THREE.Quaternion().setFromUnitVectors(upright,end.normalize()));
    }
  }
  function lampsAlong(left,right,y,z,count) {
    let prev = [left,y,z];
    for (let i=1;i<=count;i++) {
      const t=i/count, point = [left+(right-left)*t,y-0.22*Math.sin(Math.PI*t),z];
      rod(prev,point,0.016,ink);
      if (i<count) {
        const [x,dy] = point;
        cyl(x,dy-0.04,z,0.045,0.08,dark);
        bright.add(sphere,vec(x,dy-0.13,z),vec(0.11,0.15,0.11),0xffd280,rot());
      }
      prev = point;
    }
  }
  function roof(x,y,z,width,depth) {
    const half=depth*0.5, rise=depth*0.145, angle=Math.atan2(rise,half);
    const span=Math.hypot(rise,half);
    const strips=Math.ceil(width/0.24);
    for (const side of [-1,1]) {
      box(x,y+rise/2,z+side*half/2,width,0.135,span,0x963928,side*angle);
      box(x,y-0.04,z+side*half,width,0.22,0.105,dark);
      for (let i=0;i<strips;i++) {
        const cx=x-width/2+(i+0.5)*width/strips;
        rod([cx,y+rise+0.047,z],[cx,y+0.047,z+side*half],0.12,
          [0xc75a39,0xcb5933,0xb94b30,0xd56a3e][i%4]);
      }
      for (const edge of [-1,1]) {
        const tx=x+edge*(width/2-0.075);
        box(tx,y+rise/2-0.08,z+side*half/2,0.15,0.24,span,dark,side*angle);
      }
    }
    rod([x-width/2,y+rise+0.1,z],[x+width/2,y+rise+0.1,z],0.24,0xbb442d);
    for (const dir of [-1,1]) {
      const px=x+dir*(width/2-0.65);
      box(px,y-0.09,z,0.14,0.16,depth,teak);
      box(px,y+rise*0.45,z,0.14,rise,0.14,teak);
    }
  }
  function column(x,z,y,top) {
    const h=top-y;
    cyl(x,y+h/2,z,0.185,h,dark);
    cyl(x,y+0.28,z,0.27,0.56,teak);
    for (const at of [y+0.55,top-0.24,top-0.10]) cyl(x,at,z,0.25,0.066,brass);
    for (const side of [-1,1]) rod([x,top-0.7,z],[x+side*0.56,top-0.05,z],0.085,teak);
  }
  function windowPane(x,y,z,w,h) {
    box(x,y,z,w+0.16,h+0.14,0.14,dark);
    box(x,y,z+0.075,w,h,0.025,0xeaae67,0,bright);
    for (const side of [-1,1]) {
      box(x+side*w/6,y,z+0.115,0.055,h,0.06,teak);
      box(x,y+side*h*0.26,z+0.115,w,0.05,0.06,teak);
    }
    box(x,y-h/2-0.06,z+0.1,w+0.34,0.09,0.27,oak);
  }
  function coffeeTable(x,z,base,laptop) {
    cyl(x,base+0.04,z,0.44,0.07,ink,metal);
    cyl(x,base+0.38,z,0.07,0.71,brass,metal);
    cyl(x,base+0.73,z,0.92,0.075,teak);
    cyl(x,base+0.772,z,0.89,0.017,oak);
    const top=base+0.78;
    if (laptop) {
      box(x,top+0.013,z,0.39,0.024,0.26,0xc4cad2,0,metal);
      box(x,top+0.026,z-0.03,0.34,0.004,0.13,ink);
      box(x,top+0.027,z+0.08,0.095,0.004,0.062,0x869998);
      box(x,top+0.136,z-0.148,0.38,0.237,0.015,ink,-0.21);
      box(x,top+0.136,z-0.139,0.355,0.207,0.005,0x255569,-0.21,bright);
      for (let j=0;j<5;j++) {
        const dy=0.184-j*0.024;
        box(x-0.036-j*0.008,top+dy,z-0.134-(dy-0.136)*0.21,
          0.185-j*0.016,0.009,0.005,j%2===0 ? 0x8cc1c3 : 0xf3c77e,-0.21,bright);
      }
    }
    cyl(x+0.29,top+0.01,z+0.09,0.16,0.02,cream);
    cyl(x+0.29,top+0.07,z+0.09,0.096,0.101,cream,solid,pot);
    cyl(x+0.29,top+0.122,z+0.09,0.08,0.005,0x4b290d);
    for (const s of [-1,1]) {
      const cx=x+s*0.74;
      cyl(cx,base+0.445,z,0.405,0.055,dark);
      cyl(cx,base+0.482,z,0.39,0.035,coral);
      for (let t=0;t<3;t++) {
        const a=t*Math.PI*2/3;
        rod([cx+0.19*Math.cos(a),base+0.004,z+0.19*Math.sin(a)],
          [cx+0.115*Math.cos(a),base+0.44,z+0.115*Math.sin(a)],0.04,ink);
      }
    }
  }
  function rail(x0,x1,z,y) {
    const n=Math.ceil((x1-x0)/0.24);
    for (let i=0;i<=n;i++) box(x0+(x1-x0)*i/n,y+0.53,z,0.062,1.06,0.062,teak);
    for (const h of [0.15,1.04]) box((x0+x1)/2,y+h,z,x1-x0+0.09,0.095,0.13,dark);
  }

  if (kind === 'cafe' || kind === 'lodge') {
    const inn=kind==='lodge', height=inn?6.5:3.75;
    box(0,0.16,-4.77,10.5,0.32,7.18,dark);
    for (let i=0;i<11;i++) box(0,0.345,-1.29-i*0.23,10.5,0.052,0.22,i%2?teak:oak);
    const finish=inn?cream:({'Reservoir':0x2a5a66,'Rain forest':0x8d4934,'Laterite coast':0xa64829,'Dry plateau':0xb57545,'Hill town':0x465b70})[district]||green;
    // Open central door, a deep arcade and walkable interior. Keep a continuous
    // floor from the top step to the bedroom at the back of Cloud Rest.
    const ceiling=inn?3.45:height;
    box(0,.344,-6.11,10,.055,4.5,teak);
    box(0,(height+.37)/2,-8.24,10,height-.37,.18,finish);
    for(let i=0;i<13;i++){
      const x=-4.62+i*.77
      for(let j=0;j<6;j++){
        const z=-4.2-j*.7
        box(x,.373,z,.755,.023,.68,(i+j)%2?0x9c5134:0x8d4431)
        for(const sign of [-1,1])box(x+sign*.342,.387,z,.012,.003,.614,0xb87352)
      }
    }
    box(0,ceiling,-6.1,10,.12,4.5,dark);
    if(inn)box(0,4.97,-6.1,10,3,4.5,cream);
    box(0,3,-3.88,2, .86,.15,finish);
    for(const side of [-1,1]){
      box(side*4.89,(ceiling+.37)/2,-6.08,.19,ceiling-.37,4.34,finish);
      box(side*2.9,(ceiling+.37)/2,-3.88,4.13,ceiling-.37,.15,finish);
      box(side*.86,1.49,-3.83,.14,2.36,.26,dark);
      box(side*2.92,.69,-3.79,4.17,.63,.09,teak);
      box(side*2.92,.69,-3.99,4.17,.63,.09,teak);
      column(side*.85,-3.73,.35,2.68);
    }
    box(0,2.69,-3.76,2,.17,.28,teak);
    for(let i=0;i<12;i++)box(-4.58+i*.83,ceiling-.08,-6.06,.085,.12,4.35,teak);
    // Reception, steel filter, bottles, crockery and a tiled backsplash.
    box(-2.62,.91,-5.77,3.31,1.08,.73,teak);
    box(-2.62,1.45,-5.77,3.48,.096,.84,oak);
    for(let i=0;i<26;i++)box(-4.19+.125*i,.91,-5.4,.073,.93,.042,dark);
    for(const y of [.94,1.59,2.24]){
      box(-2.65,y,-7.91,3.67,.082,.39,oak);
      for(let j=0;j<12;j++){
        const x=-4.24+j*.286;
        cyl(x,y+.187,-7.87,.156,.295,[0xb7682b,0x304934,0x773335,0x416568][j%4],metal);
        cyl(x,y+.205,-7.87,.16,.115,cream);
        cyl(x,y+.386,-7.87,.084,.11,dark);
        cyl(x,y+.441,-7.87,.09,.037,brass,metal);
      }
    }
    for(const x of [-3.92,-3.57,-3.22]){
      cyl(x,1.74,-5.8,.28,.51,0xb9afa3,metal);
      cyl(x,2.01,-5.8,.317,.07,brass,metal);
      rod([x,1.68,-5.74],[x,1.68,-5.57],.045,dark);
    }
    for(let i=0;i<4;i++){
      cyl(-1.32-i*.21,1.594,-5.65,.116,.184,cream,solid,pot);
      cyl(-1.32-i*.21,1.683,-5.65,.099,.01,dark);
    }
    for(const x of [-3,0,3]){
      rod([x,ceiling,-5.01],[x,2.87,-5.01],.02,ink);
      cyl(x,2.82,-5.01,.38,.21,brass,metal,pot);
      solid.add(sphere,vec(x,2.74,-5.01),vec(.25,.23,.25),0xffdd99,rot());
      cyl(x,2.71,-5.01,.34,.09,0xffd089,bright);
    }
    // Recess for a player's actual photograph and brass picture light.
    box(1.97,2.06,-8.11,2.32,1.57,.12,dark);
    box(1.97,2.06,-8.036,2.22,1.46,.038,cream);
    box(1.97,2.06,-8.009,1.97,1.21,.022,green);
    box(1.97,2.93,-7.86,.89,.046,.086,brass,0,metal);
    if(inn){
      box(3.19,.59,-6.87,2.87,.43,2.07,dark);
      box(3.19,.87,-6.87,2.85,.22,2.04,cream);
      box(3.03,1,-6.87,2.49,.07,2.06,green);
      for(const z of [-7.32,-6.41])solid.add(sphere,vec(4.27,1.07,z),vec(.66,.27,.82),0xffebc7,rot());
      box(1.1,1.08,-6.84,.12,1.36,2.66,oak);
    }else{
      coffeeTable(3.09,-6.22,.37,false);
      plant(4.19,.37,-7.59,1.53);
    }
    for (const signX of [-1,1]) {
      windowPane(signX*2.99,2.0,-3.79,2.84,1.47);
      // Side windows are close to the camera on the approach to B-Side.
      for (const y of inn?[1.97,4.96]:[1.97]) {
        box(signX*4.98,y,-6.1,0.12,1.61,2.78,dark);
        box(signX*5.04,y,-6.1,0.025,1.39,2.55,0xeeba75,0,bright);
        box(signX*5.08,y+0.23,-6.1,0.05,0.06,2.59,dark);
        for (const j of [-1,0,1]) box(signX*5.08,y,-6.1+j*0.63,0.05,1.45,0.059,dark);
        box(signX*5.07,y-0.82,-6.1,0.35,0.1,3.02,teak);
      }
      plant(signX*4.38,0.372,-1.64,signX>0?.35:1.04);
      plant(signX*5.37,0,-3.03,1.92);
      for (const cx of [1.78,4.92]) column(signX*cx,-1.36,0.35,height);
    }
    roof(0,height,-4.74,11.4,7.92);
    lampsAlong(-4.9,4.9,3.45,-1.19,19);
    box(0,.097,-.82,2.82,.194,.75,oak);
    if (inn) {
      box(0,3.51,-2.59,10.4,0.22,2.87,dark);
      rail(-4.84,4.84,-1.36,3.61);
      for (let i=-2;i<=2;i++) windowPane(i*1.94,4.99,-3.79,1.41,1.93);
      sign(0,3.63,-1.05,4.2);

      plant(-2.04,0,-0.69,0.7);
      plant(2.04,0,-0.69,0.7);
    } else {
      sign(0,3.72,-0.64,3.62);
      // The work furniture is supplied by the rig at this position.
      for(const x of [-4.56,-2.37,.05,2.35,4.56]){
        rod([x,3.46,-2.21],[x,2.96,-2.21],.02,ink);
        cyl(x,2.87,-2.21,.31,.21,brass,metal,pot);
        bright.add(sphere,vec(x,2.737,-2.21),vec(.174,.21,.174),0xffcc73,rot());
      }
      box(-3.58,0.74,-2.48,0.59,0.72,0.47,ink);
      rod([-3.58,0.75,-2.29],[-3.58,0.75,-2.22],0.31,0x354247);
      for (const [x,z] of [[-3.4,-0.76],[-3.94,-0.57]]) plant(x,0,z,0.82);
    }
  }

  if (kind==='coffee') {
    box(0,0.14,-4.25,7.48,0.28,5.22,dark);
    box(0,1.7,-5.12,6.86,3.04,3.51,coral);
    for (let i=0;i<24;i++) box(-3.34+i*0.29,1.62,-3.34,0.047,2.96,0.13,teak);
    box(0,1.98,-3.29,5.25,1.51,0.18,dark);
    box(0,1.26,-2.99,5.71,0.145,0.78,oak);
    for (const x of [-1.98,-1.51,-1.04]) {
      cyl(x,1.67,-2.91,0.26,0.66,0xa3b0ac,metal);
      cyl(x,2.02,-2.91,0.29,0.066,brass,metal);
      cyl(x,2.085,-2.91,0.1,0.086,dark);
    }
    for (let i=0;i<6;i++) cyl(0.46+i*0.25,1.43,-2.85,0.14,0.19,cream,solid,pot);
    roof(0,3.27,-5.04,7.56,4.44);
    for (let i=0;i<21;i++) {
      const x=(i-10)*0.348;
      const color=i%2?cream:green;
      box(x,2.975,-2.38,0.35,0.073,1.61,color,0.23);
      box(x,2.71,-1.6,0.35,0.22,0.05,color);
      solid.add(sphere,vec(x,2.615,-1.6),vec(0.35,0.21,0.046),color,rot());
    }
    for (const x of [-3.47,3.47]) {
      column(x,-1.78,0.27,2.89);
      plant(x*1.2,0,-2.35,1.84);
    }
    lampsAlong(-3.34,3.34,2.63,-1.74,14);
    sign(0,3.37,-1.67,3.28);
    box(1.87,1.92,-3.167,1.86,1.02,.08,brass);
    box(1.87,1.92,-3.12,1.74,.93,.03,cream);
    coffeeTable(-1.65,-0.75,0,false);
  }

  if (kind==='fuel') {
    box(0,0.1,-4.86,10.4,0.2,6.72,0xbdaf97);
    for (const x of [-4.38,4.38]) {
      cyl(x,2.01,-4.83,0.54,4.02,green);
      cyl(x,0.63,-4.83,0.63,1.26,dark);
      for (const side of [-1,1]) rod([x,2.95,-4.83],[x,4,-4.83+2.37*side],0.15,cream);
    }
    for (const [dy,w,h,d,col] of [[3.96,10.54,0.20,6.47,green],
      [4.19,10.79,0.29,6.63,cream],[4.43,10.88,0.22,6.68,coral]]) {
      box(0,dy,-4.69,w,h,d,col);
      for (const s of [-1,1]) {
        solid.add(drum,vec(s*w/2,dy,-4.69),vec(0.98,h+0.012,d-0.014),col,rot());
      }
    }
    sign(0,4.18,-1.18,3.71);
    for (const x of [-2.23,2.23]) {
      box(x,3.84,-4.25,1.6,0.06,0.33,0xffe5a5,0,bright);
      box(x,0.31,-3.59,2.51,0.23,1.56,dark);
      box(x,0.89,-3.59,0.91,1.01,0.58,coral);
      box(x,1.77,-3.59,1.02,0.86,0.66,cream);
      box(x,1.85,-3.242,0.79,0.4,0.07,ink);
      for (const y of [1.78,1.93]) box(x,y,-3.2,0.59,0.064,0.02,0xf0d890,0,bright);
      cyl(x,2.21,-3.59,0.65,0.14,coral);
      rod([x,2.52,-3.69],[x,2.52,-3.49],0.49,cream);
      rod([x,2.52,-3.48],[x,2.52,-3.46],0.35,coral);
      const hose = [[0.48,2.01],[0.82,1.86],[0.89,1.2],[0.83,0.63],[0.65,0.57],[0.52,0.81],[0.54,1.52]];
      for (let i=1;i<hose.length;i++) {
        const [ax,ay]=hose[i-1], [bx,by]=hose[i];
        rod([x+ax,ay,-3.53],[x+bx,by,-3.53],0.062,ink);
      }
      rod([x+0.54,1.38,-3.53],[x+0.67,1.76,-3.53],0.107,green);
      for (const sx of [-1,1]) cyl(x+sx,0.69,-2.94,0.10,0.94,brass);
    }
  }

  if (kind==='view') {
    for (let i=0;i<28;i++) box(0,0.34,-1.32-i*0.252,10.35,0.12,0.245,i%2?teak:oak);
    for (const x of [-4.8,-2.4,0,2.4,4.8]) box(x,0.14,-4.76,0.22,0.28,7.04,dark);
    box(0,.098,-.83,3.35,.195,.84,teak);
    rail(-5.08,5.08,-8.11,0.40);
    for (const s of [-1,1]) {
      for (let i=0;i<7;i++) cyl(s*5,0.98,-1.5-i*1.08,0.135,1.18,teak);
      for (const y of [0.84,1.49]) rod([s*5,y,-1.47],[s*5,y,-8],0.095,dark);
    }
    for (const x of [-4.6,-0.84]) for (const z of [-2.22,-5.81]) column(x,z,0.4,3.33);
    roof(-2.72,3.33,-4.01,5.12,4.52);
    sign(-2.72,3.39,-1.58,3.55);
    for (const x of [-4.1,-1.3]) box(x,0.65,-4.31,0.12,0.5,0.57,dark);
    for (const z of [-4.07,-4.31,-4.55]) box(-2.7,0.92,z,3.29,0.068,0.21,oak);
    cyl(2.62,1.12,-5.41,0.2,1.45,green,metal);
    cyl(2.62,0.44,-5.41,0.56,0.1,ink,metal);
    for (const x of [2.44,2.80]) {
      rod([x,1.94,-5.02],[x,2.05,-5.79],0.25,brass,metal);
      rod([x,1.94,-4.98],[x,1.95,-5.11],0.15,ink,metal);
    }
    plant(-5.34,0,-1.06,1.61);
  }

  if(kind!=='view'){
    // Slim double-sided sign perpendicular to the road-facing facade.
    for(const side of [-1,1]){
      const signGroup=new THREE.Group();
      signGroup.position.set(4.94*side,2.57,-1.67);
      signGroup.rotation.y=side*Math.PI*.5;
      group.add(signGroup);
      letterboard(signGroup,kind,0,0,.053,2.16,.54,title);
      const reverse=signGroup.clone();reverse.rotation.y+=Math.PI;group.add(reverse);
      box(4.94*side,2.57,-1.67,.098,.62,2.24,dark);
      rod([4.94*side,2.2,-2.51],[4.94*side,0,-2.51],.094,teak);
    }
  }
  for (const layer of [solid,boards,bright,metal]) layer.finish(group);
  // Bake contact and indirect shade once into the shared venue template.
  // Clearance below the eaves, deck edges and the open front all matter.
  const cabin=kind==='cafe'||kind==='lodge',stall=kind==='coffee';
  const floor=stall?.28:cabin?.37:kind==='view'?.4:.2;
  for(const mesh of group.children){
    if(!mesh.geometry||![wood,matte,chrome].includes(mesh.material))continue;
    const {position,normal,color}=mesh.geometry.attributes;
    for(let i=0;i<position.count;i++){
      const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
      const base=1-THREE.MathUtils.smoothstep(y,floor-.05,floor+.52);
      const inner=THREE.MathUtils.smoothstep(-z,1.1,4.1)*(1-THREE.MathUtils.smoothstep(Math.abs(x),4.17,5.42));
      const under=Math.max(0,-normal.getY(i));
      const covered=(1-THREE.MathUtils.smoothstep(y,3.12,3.83))*inner;
      const shade=(1-.39*base)*(1-.28*under)*(1-(cabin||stall?.36:.13)*covered);
      color.setXYZ(i,color.getX(i)*shade,color.getY(i)*shade,color.getZ(i)*shade);
    }
  }
  return group;
}
