// A small original foliage atlas. Generate once without DOM, file or CDN dependencies.
// Leaf silhouettes, branching trunks and bent fronds share a single cutout material.
import * as THREE from './vendor/three.module.js';

const TAU = Math.PI * 2;
const V = (x,y,z) => new THREE.Vector3(x,y,z);
const polar = (r, y, a) => V(Math.cos(a)*r, y, Math.sin(a)*r);

function makeAtlas(random) {
  const size = 768, pitch = size / 2;
  const data = new Uint8Array(size*size*4);
  for (let i=0; i<data.length; i+=4) {
    data[i] = data[i+1] = data[i+2] = 155;
  }
  // Paint individual leaves as tapered ellipses inside a two-by-two atlas.
  function leaf(cell, x, y, length, width, angle, luma, hue=[1,1,1]) {
    const s = Math.sin(angle), c = Math.cos(angle);
    const spanX = Math.ceil(Math.abs(c*length)+Math.abs(s*width));
    const spanY = Math.ceil(Math.abs(s*length)+Math.abs(c*width));
    const start = (cell>>1) * pitch * size + (cell&1)*pitch;
    for (let j=Math.max(4,Math.floor(y-spanY)); j<Math.min(pitch-4,y+spanY); j++) {
      for (let i=Math.max(4,Math.floor(x-spanX)); i<Math.min(pitch-4,x+spanX); i++) {
        const u = ((i-x)*c+(j-y)*s)/length;
        const v = ((j-y)*c-(i-x)*s)/width;
        if (u*u+v*v > 1) continue;
        const index = (start+j*size+i)*4;
        const light = Math.max(0,luma*(1+v*0.11+u*0.08));
        for(let channel=0;channel<3;channel++) data[index+channel]=Math.min(255,light*hue[channel]);
        data[index+3] = 255;
      }
    }
  }
  // A cluster of leaf rosettes. Smaller, brighter leaves catch the upper rim.
  for (let i=0; i<88; i++) {
    const r=Math.sqrt(random())*156, a=random()*TAU;
    const x=192+r*Math.cos(a), y=192+r*Math.sin(a);
    const luma=93+y*0.21+random()*60;
    for(let j=0;j<32;j++) {
      const t=random()*TAU, spread=Math.sqrt(random())*31;
      leaf(0, x+spread*Math.cos(t), y+spread*Math.sin(t), 4+random()*9,
        2.5+random()*4.2, t, luma+j*0.9);
    }
  }
  // Banana/palm frond, with paired slender blades and natural gaps at the tips.
  leaf(1, 192,190,185,5,Math.PI/2,196);
  for(let i=0;i<42;i++) for (const side of [-1,1]) {
    const t=i/42, w=(24+115*Math.pow(Math.sin(t*Math.PI),0.65))*(0.82+0.18*random());
    const dy=(0.32+0.18*random())*w;
    leaf(1,192+side*w/2,10+t*345+dy/2,Math.hypot(w,dy)*0.53,
      3.4+random()*3.5, Math.atan2(dy,side*w), 136+random()*100);
  }
  // A tuft of meadow grass. Each blade is traced as an arc.
  for(let i=0;i<125;i++) {
    const x=75+random()*234, dx=(x-192)*0.4+(random()-0.5)*85;
    const h=70+random()*273;
    const luma=101+random()*88;
    for(let j=0;j<8;j++) {
      const t=(j+0.5)/8;
      leaf(2,x+dx*t*t,5+h*t,h/12+3,4.6*(1-t)+0.7,Math.atan2(h,2*dx*t),luma+69*t);
    }
  }
  // Tiny flowers, and an opaque swatch for bark and painted roadside furniture.
  for(let i=0;i<56;i++){
    const x=36+random()*306, y=30+random()*275;
    leaf(3,x,y/2+6,y/2+3,1.5,Math.PI/2,145,[0.48,0.77,0.29]);
    for(let j=0;j<6;j++) {
      const t=j*TAU/6;
      leaf(3,x+5*Math.cos(t),y+5*Math.sin(t),6,3.7,t,249,[1,0.9,0.57]);
    }
    leaf(3,x,y,4,4,0,245,[1,0.57,0.12]);
  }
  leaf(3,332,337,40,38,0,304);
  const texture=new THREE.DataTexture(data,size,size);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.generateMipmaps=true;
  texture.magFilter=THREE.LinearFilter;
  texture.minFilter=THREE.LinearMipmapLinearFilter;
  texture.needsUpdate=true;
  return texture;
}

// Bake branches and translucent-cutout cards in one vertex buffer per species.
// The same geometry is instanced across every active terrain cell.
function plantBuilder() {
  const points=[], normals=[], colors=[], uvs=[], indices=[];
  function quad(p, normal, tint, cell=-1, lower=0, upper=1, baseShade=1) {
    const index=points.length/3;
    for(let i=0;i<4;i++) {
      points.push(...p[i].toArray());
      const n=Array.isArray(normal)?normal[i]:normal;
      normals.push(n.x,n.y,n.z);
      const mul=i<2?baseShade:1;
      colors.push(tint.r*mul,tint.g*mul,tint.b*mul);
      if(cell<0) uvs.push(0.932,0.938);
      else uvs.push(((cell&1)+(i===1||i===2?0.993:0.007))*0.5,((cell>>1)+(i<2?lower:upper)*0.986+0.007)*0.5);
    }
    indices.push(index,index+1,index+2,index,index+2,index+3);
  }
  function stem(start,end,base,tip,color,sides=6) {
    const axis=end.clone().sub(start).normalize();
    const cross=axis.clone().cross(Math.abs(axis.x)<0.95?V(1,0,0):V(0,0,1)).normalize();
    const tangent=axis.clone().cross(cross);
    const radial=t=>cross.clone().multiplyScalar(Math.cos(t)).addScaledVector(tangent,Math.sin(t));
    for(let i=0;i<sides;i++) {
      const a=radial(i*TAU/sides), b=radial((i+1)*TAU/sides);
      quad([start.clone().addScaledVector(a,base),start.clone().addScaledVector(b,base),
        end.clone().addScaledVector(b,tip),end.clone().addScaledVector(a,tip)], [a,b,b,a], color,-1,0,1,0.72);
    }
  }
  function tuft(center,width,height,angle,color,cell=0) {
    const side=polar(width/2,0,angle), rise=V(0,height/2,0);
    const bottom=center.clone().sub(rise), top=center.clone().add(rise);
    quad([bottom.clone().sub(side),bottom.clone().add(side),
      top.clone().add(side),top.clone().sub(side)],[polar(.51,.86,angle+2.72),polar(.51,.86,angle+.42),polar(.19,.98,angle+.42),polar(.19,.98,angle+2.72)],
      color,cell,0,cell===3?0.76:1,cell===2?0.23:0.56);
  }
  function finish() {
    const g=new THREE.BufferGeometry();
    for (const [name,values,itemSize] of [['position',points,3],['normal',normals,3],['color',colors,3],['uv',uvs,2]])
      g.setAttribute(name,new THREE.Float32BufferAttribute(values,itemSize));
    g.setIndex(indices);
    g.computeBoundingSphere();
    return g;
  }
  return {quad,stem,tuft,finish};
}

function makeTree(random, slim) {
  const b=plantBuilder();
  const bark=new THREE.Color(slim?0xb89b79:0x836950);
  const trunk=V(slim?0.14:-0.23,slim?6.7:3.75,0.12);
  b.stem(V(0,-0.64,0),trunk,slim?0.145:0.248,0.125,bark,8);
  const crown=slim?0x96ae60:0x98b852;
  for (let i=0;i<8;i++) {
    const a=i*2.39+random()*0.6;
    const h=i/7;
    const r=(1.12+random()*0.48)*(slim?1.25:2.2)*(1-h*0.76);
    const tip=trunk.clone().add(polar(r, 1.15+h*(slim?5.9:3.9),a));
    const base=trunk.clone().add(V(0,-0.55+h*0.65,0));
    b.stem(base,tip,0.112,0.028,bark,4);
    const width=(slim?3.02:4.66)*(1-h*0.26);
    const tint=new THREE.Color(crown).multiplyScalar(0.68+random()*0.5+h*0.35);
    for(let k=0;k<3;k++){
      const twig=tip.clone().add(polar(width*.32,.83*Math.sin(i+k),a+k*2.1))
      b.stem(tip,twig,.043,.009,bark,4)
      for(let j=0;j<2;j++)b.tuft(twig,width*.76,width*(slim?.71:.39),k+j*1.62,tint)
    }
  }
  return b.finish();
}

function makePalm(random) {
  const b=plantBuilder();
  const bend=t=>V(0.94*t*t,11.7*t-0.65,0.48*t);
  for(let i=0;i<6;i++) b.stem(bend(i/6),bend((i+1)/6),0.218-i*0.014,0.204-i*0.014,
    new THREE.Color(i%2===0?0x846c50:0x938163));
  for(let i=0;i<15;i++) {
    const a=i*2.4, reach=(4.45-i*0.117)*(0.91+random()*0.18);
    const frond=t=>bend(1).add(polar(t*reach, t*(1.4+i*0.265)-3.06*t*t,a));
    const span=polar(1.04,0,a+Math.PI/2);
    const color=new THREE.Color(i<8?0x598745:0xaac552).multiplyScalar(0.75+random()*0.46);
    for(let j=0;j<5;j++) {
      const a0=frond(j/5), a1=frond((j+1)/5);
      const normal=span.clone().cross(a1.clone().sub(a0)).normalize();
      b.quad([a0.clone().sub(span),a0.clone().add(span),a1.clone().add(span),a1.clone().sub(span)],
        normal,color,1,j/5,(j+1)/5,0.95);
    }
  }
  return b.finish();
}

function makeGroundCover(mode) {
  const b=plantBuilder();
  if(mode==='tea') {
    for(let i=0;i<4;i++) {
      const pos=V((i-1.5)*1.24,0.59,Math.sin(i)*0.14);
      for(let j=0;j<3;j++) b.tuft(pos,2.67,2.04,i+j*Math.PI/3,new THREE.Color(0x9bb84d));
    }
  } else {
    const flowers=mode==='bloom';
    for(let j=0;j<3;j++) {
      b.tuft(V(0,0.27,0),1.66,0.71,j*Math.PI/3,new THREE.Color(0xb4c961),2);
      if(flowers) b.tuft(V(0,0.39,0),1.45,0.95,j*Math.PI/3,new THREE.Color(0xffffff),3);
    }
  }
  return b.finish();
}

function reflector(){
  const b=plantBuilder();
  for(const [bottom,top,color] of [[-0.1,0.54,0xf5e6c7],[0.54,0.7,0x222932],[0.7,0.8,0xffa126],[0.8,0.85,0xf5e6c7]]) {
    b.stem(V(0,bottom,0),V(0,top,0),0.066,0.066,new THREE.Color(color),8);
  }
  return b.finish();
}

export function createVegetation(random) {
  const atlas=makeAtlas(random);
  const material=new THREE.MeshLambertMaterial({map:atlas,vertexColors:true,side:THREE.DoubleSide,alphaTest:0.25});
  material.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal*=faceDirection;')
  }
  const geometries={
    shade:makeTree(random,false), eucalyptus:makeTree(random,true), palm:makePalm(random),
    tea:makeGroundCover('tea'), grass:makeGroundCover('grass'), bloom:makeGroundCover('bloom'), marker:reflector()
  };
  const transform=new THREE.Object3D();
  function populate(group,plants) {
    for(const [type,records] of Object.entries(plants)) {
      if(!records.length) continue;
      const batch=new THREE.InstancedMesh(geometries[type],material,records.length);
      batch.name=type;
      batch.receiveShadow=true;
      batch.castShadow=!['grass','bloom','marker'].includes(type);
      for(let i=0;i<records.length;i++) {
        const [x,y,z,angle,sx,sy,sz,tint]=records[i];
        transform.position.set(x,y,z);
        transform.rotation.y=angle;
        transform.scale.set(sx,sy,sz);
        transform.updateMatrix();
        batch.setMatrixAt(i,transform.matrix);
        if(tint) batch.setColorAt(i,tint.toArray?tint:new THREE.Color(tint.r,tint.g,tint.b));
      }
      group.add(batch);
    }
  }
  return {populate, dispose() {
    for(const geometry of Object.values(geometries)) geometry.dispose();
    atlas.dispose();
    material.dispose();
  }};
}
