import * as THREE from './vendor/three.module.js';
import { createVegetation } from './vegetation.js';

// Horizontal coordinates are absolute JS numbers until writing a tile-local vertex.
// Only the scene transform is rebased. Curves, IDs and save coordinates never move.
const SIZE=288, HALF=SIZE/2, FIRST=-132, STEPS=96, GRID=48, PITCH=SIZE/GRID;
const WIDTH=3.8, BORDER=0.75, TAU=2*Math.PI;
const clamp=(t,lo=0,hi=1)=>Math.max(lo,Math.min(hi,t));
const smooth=t=>t*t*(3-2*t);
const key=(i,j)=>i+':'+j;
const ix=x=>Math.floor((x+HALF)/SIZE);
const iz=z=>Math.floor((z-FIRST+HALF)/SIZE);

function hash(seed,i,j,channel=0){
  let h=seed^Math.imul(i,0x9e3779b1)^Math.imul(j,0x85ebca77)^Math.imul(channel,0x27d4eb2d);
  h=Math.imul(h^(h>>>16),0x7feb352d);
  h=Math.imul(h^(h>>>15),0x846ca68b);
  return (h^(h>>>16))>>>0;
}

function randomSource(seed){
  let n=seed;
  return ()=>hash(seed,++n,0,416)/4294967296;
}

function texture(width,height,pixel){
  const values=new Uint8ClampedArray(width*height*4);
  for(let y=0;y<height;y++) for(let x=0;x<width;x++){
    const index=(y*width+x)*4;
    pixel(x/width,y/height,values,index);
    values[index+3]=255;
  }
  const map=new THREE.DataTexture(new Uint8Array(values.buffer),width,height);
  map.colorSpace=THREE.SRGBColorSpace;
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.minFilter=THREE.LinearMipmapLinearFilter;
  map.magFilter=THREE.LinearFilter;
  map.generateMipmaps=true;
  map.anisotropy=4;
  map.needsUpdate=true;
  return map;
}

function materials(seed){
  const random=randomSource(seed);
  // A 9.1 m cross section. Variations in the hard shoulders, aggregate, tyre
  // tracks and worn line paint are in one repeating texture, including dashes.
  const asphalt=texture(512,512,(u,v,buffer,n)=>{
    const offset=Math.abs(u-0.5)*2*(WIDTH+BORDER);
    const grain=(random()+random()-1)*34;
    const streaks=Math.sin(84*u+Math.sin(TAU*v))+Math.cos(49*u-0.3*Math.sin(2*TAU*v));
    const tracks=Math.exp(-(((offset-1.04)/0.31)**2))+Math.exp(-(((offset-2.64)/0.35)**2));
    let shade=73+grain+streaks*2.4-7*tracks;
    if(offset>WIDTH+(random()-0.5)*0.095+Math.sin(v*TAU*4)*0.04){
      buffer[n]=136+grain*2; buffer[n+1]=99+grain*1.5; buffer[n+2]=69+grain;
    } else if((Math.abs(offset-3.54)<0.084 || (offset<0.075 && v>0.15 && v<0.56)) && random()>0.045){
      buffer[n]=237+grain; buffer[n+1]=226+grain; buffer[n+2]=192+grain;
    } else {
      buffer[n]=shade; buffer[n+1]=shade+4; buffer[n+2]=shade+7;
    }
  });
  const soil=texture(256,256,(u,v,buffer,n)=>{
    const noise=24*Math.sin(TAU*(v*2+u))+17*Math.cos(TAU*(u*7-v*5));
    const luma=210+(random()-0.5)*66+noise*0.38;
    buffer[n]=luma; buffer[n+1]=luma; buffer[n+2]=luma;
  });
  const road=new THREE.MeshStandardMaterial({map:asphalt,roughness:0.73,side:THREE.DoubleSide});
  const ground=new THREE.MeshLambertMaterial({map:soil,vertexColors:true});
  return {road,ground,dispose(){road.dispose();ground.dispose();asphalt.dispose();soil.dispose();}};
}

// Every junction owns the south link and optionally the east link. All valleys
// have a through route. At least one connection across each pair every three rows.
export function createRoads(worldSeed) {
  const seed=Number.isFinite(worldSeed)?worldSeed|0:
    [...String(worldSeed)].reduce((n,char)=>Math.imul(n,31)+char.codePointAt(0)|0,7);
  const unit=(i,j,ch)=>hash(seed,i,j,ch)/4294967296;
  const jitter=(i,j,ch)=>unit(i,j,ch)*2-1;
  const hasEast=(i,j)=>(j===0 && (i===0 || i===-1)) || (j+i)%3===0 || unit(i,j,11)<0.39;
  const junction=(i,j)=>{
    const fixed=i===0 && (j===0 || j===1);
    return [i*SIZE+(fixed?0:23*jitter(i,j,10)),j*SIZE+FIRST+(fixed?0:24*jitter(i,j,9))];
  };
  function edge(i,j,east) {
    if(east && !hasEast(i,j)) return null;
    const start=junction(i,j), end=junction(i+(east?1:0),j+(east?0:1));
    const axis=east?0:1, cross=1-axis;
    const offset=start[axis], length=end[axis]-offset;
    const bend=38*jitter(i,j,east?1:2), sway=21*jitter(i,j,east?3:4);
    const points=[];
    for(let n=0;n<=STEPS;n++) {
      const t=n/STEPS, wave=Math.sin(Math.PI*t)**2, along=offset+length*t;
      let across=start[cross]+(end[cross]-start[cross])*smooth(t)+wave*(bend+sway*Math.sin(TAU*t));
      if(i===0 && j===0 && !east) {
        // One composed opening bend. At spawn, position and tangent face north.
        const s=along<0 ? -along/132 : along/156;
        across=(along<0?10:-17)*Math.sin(Math.PI*s)**2*(0.35+0.65*s);
      }
      points.push(east?[along,across]:[across,along]);
    }
    points[0]=start; points[STEPS]=end;
    return {points,axis,cross,offset,scale:STEPS/length,
      startCross:east || hasEast(i,j)||hasEast(i-1,j),
      endCross:east || hasEast(i,j+1)||hasEast(i-1,j+1)};
  }
  function stop(i,j,link) {
    const intro=i===0 && j===0;
    if(!intro && unit(i,j,5)>0.56) return null;
    const n=intro?30:32+Math.floor(unit(i,j,6)*32);
    const [x,z]=link.points[n], [a,b]=link.points[n-1], [c,d]=link.points[n+1];
    const sign=intro || unit(i,j,7)<0.5 ? 1 : -1;
    const yaw=Math.atan2(sign*(d-b),sign*(a-c));
    const kind=intro?'cafe':['coffee','view','lodge','cafe','fuel'][Math.floor(unit(i,j,8)*5)];
    return {id:seed+':'+key(i,j),kind,x:x-Math.sin(yaw)*9,z:z-Math.cos(yaw)*9,yaw};
  }
  function plan(i,j) {
    const south=edge(i,j,false), east=edge(i,j,true), north=edge(i,j-1,false);
    const links=[south,east,north,edge(i-1,j,true)].filter(Boolean);
    const place=stop(i,j,south), pads=[place,stop(i,j-1,north)].filter(Boolean);
    return {i,j,seed,cx:i*SIZE,cz:j*SIZE+FIRST,links,owned:east?[south,east]:[south],place,pads};
  }
  return {seed,plan,edge};
}

// For surface falloff, project onto the monotone spline axis first. For the
// physics query, refine around that estimate using actual point/segment distance.
function clearance(plan,x,z,exact=false) {
  let nearest=Infinity;
  for(const link of plan.links) {
    const {axis,offset,scale,points}=link;
    const along=axis===0?x:z, across=axis===0?z:x;
    const t=clamp((along-offset)*scale,0,STEPS);
    const n=Math.min(Math.floor(t),STEPS-1);
    const u=points[n][link.cross], v=points[n+1][link.cross];
    const lateral=across-u-(v-u)*(t-n);
    if(!exact) {
      const beyond=along-(offset+t/scale);
      nearest=Math.min(nearest,lateral*lateral+beyond*beyond);
    } else {
      // Advancing one segment necessarily advances its major coordinate.
      // Use that lower bound to skip all segments that cannot be closer.
      const bound=Math.min(Math.sqrt(nearest),Math.abs(lateral)+Math.abs(along-offset-t/scale));
      const lo=Math.max(0,Math.floor((along-offset-bound)*scale)-1);
      const hi=Math.min(STEPS,Math.ceil((along-offset+bound)*scale)+1);
      for(let k=lo;k<hi;k++) {
        const a=points[k], b=points[k+1], dx=b[0]-a[0], dz=b[1]-a[1];
        const ax=x-a[0], az=z-a[1];
        const s=clamp((ax*dx+az*dz)/(dx*dx+dz*dz));
        nearest=Math.min(nearest,(ax-s*dx)**2+(az-s*dz)**2);
      }
    }
  }
  return Math.sqrt(nearest);
}

// Wide undulations remain gentle on road. Narrow hills soften toward every road
// and stop, using neighbouring pads on both sides of a boundary.
function grade(x,z) {
  return Math.sin(x/410)*6+Math.sin(z/290)*5+Math.sin((x+z)/144)*1.95+Math.sin((x-z)/98)*0.85;
}
function padDistance(plan,x,z) {
  let distance=Infinity;
  for(const p of plan.pads) {
    const dx=x-p.x+Math.sin(p.yaw)*4.5, dz=z-p.z+Math.cos(p.yaw)*4.5;
    distance=Math.min(distance,dx*dx+dz*dz);
  }
  return Math.sqrt(distance);
}
function roadHeight(plan,x,z) {
  let y=grade(x,z);
  for(const p of plan.pads) {
    const dx=x-p.x, dz=z-p.z;
    if(Math.abs(dx)>20 || Math.abs(dz)>20) continue;
    const c=Math.cos(p.yaw), s=Math.sin(p.yaw);
    const along=dx*s+dz*c, side=dx*c-dz*s;
    const blend=smooth(clamp((Math.abs(along+4.5)-5.5)/3.6));
    const outside=Math.max(blend,smooth(clamp((Math.abs(side)-7)/5)));
    if(outside<1) y+= (grade(p.x,p.z)-y)*(1-outside);
  }
  return y;
}
function region(x,z,seed) {
  // Broad climate bands wrap around road choices, never the other way around.
  const phase=(seed&1023)/1024;
  const heat=0.48+0.27*Math.sin(x/758+z/1467)+0.23*Math.sin(z/594-x/1216);
  const moisture=0.5+0.5*Math.sin(x/1553-z/1121+phase*TAU);
  const estate=clamp(1-3.1*Math.abs(heat-0.5))*(0.35+0.65*moisture);
  return {heat,moisture,estate};
}

function meshBuffer(positions,uv,index,colors) {
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  if(colors) g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  g.setIndex(index);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}
function addSurface(group,g,mat,name) {
  const mesh=new THREE.Mesh(g,mat);
  mesh.name=name;
  mesh.receiveShadow=true;
  group.add(mesh);
  return mesh;
}

function growTerrain(plan,group,material) {
  const positions=[],uv=[],indices=[],colors=[],heights=[];
  const stride=GRID+1;
  const deep=new THREE.Color(0x457444), tea=new THREE.Color(0x9bb14d);
  const ochre=new THREE.Color(0xc89852), laterite=new THREE.Color(0xae693d), gravel=new THREE.Color(0xc69c68);
  const tint=new THREE.Color();
  for(let j=0;j<=GRID;j++) for(let i=0;i<=GRID;i++) {
    const px=i*PITCH-HALF,pz=j*PITCH-HALF;
    const x=px+plan.cx,z=pz+plan.cz;
    const space=clearance(plan,x,z), pad=padDistance(plan,x,z);
    const climate=region(x,z,plan.seed);
    const wild=smooth(clamp((Math.min(space,pad-2)-15)/38));
    const ridge=Math.cos(x/49-z/66)*0.45+Math.sin(x/77+z/52)*0.38
      + Math.sin(x/25+z/31)*0.11+Math.cos(x/16-z/19)*0.06;
    const amplitude=25+14*(1-climate.heat);
    let y=roadHeight(plan,x,z)-0.057+wild*(ridge*amplitude+8);
    // No raised corner of a level forecourt may break through a graded road.
    if (space<11.2 && pad<20) y=Math.min(y,grade(x,z)-0.057);
    const n=heights.length;
    heights.push(y);
    positions.push(px,y,pz); uv.push(px/12,pz/12);
    tint.copy(deep).lerp(tea,clamp(0.48+ridge*0.48+0.18*Math.sin(z/11-x/6)))
      .lerp(ochre,clamp((0.56-climate.moisture)*1.12))
      .lerp(laterite,1-smooth(clamp((space-4)/4)))
      .lerp(gravel,1-smooth(clamp((pad-8)/4)));
    colors.push(tint.r,tint.g,tint.b);
    if(i&&j) indices.push(n-stride-1,n-1,n,n-stride-1,n,n-stride);
  }
  addSurface(group,meshBuffer(positions,uv,indices,colors),material,'Hills');
  // Sample the same triangle split as the visible mesh. This keeps pedestrians
  // and vegetation on the terrain at any origin, even between control vertices.
  return (x,z)=>{
    const s=(x-plan.cx+HALF)/PITCH, t=(z-plan.cz+HALF)/PITCH;
    const i=clamp(Math.floor(s),0,GRID-1),j=clamp(Math.floor(t),0,GRID-1);
    const n=i+j*stride,u=clamp(s-i),v=clamp(t-j);
    return u>v ? heights[n]*(1-u)+heights[n+1]*(u-v)+heights[n+stride+1]*v
      : heights[n]*(1-v)+heights[n+stride]*(v-u)+heights[n+stride+1]*u;
  };
}

function growRoads(plan,group,material,plants) {
  const positions=[],uv=[],indices=[];
  for(const link of plan.owned) {
    const line=link.points;
    let travelled=0;
    for(let i=0;i<STEPS;i++) {
      const a=line[i], b=line[i+1];
      const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
      const junction=(i<2&&link.startCross)||(i>=STEPS-2&&link.endCross);
      const start=positions.length/3;
      for(const n of [i,i+1]) {
        const p=line[n], before=line[Math.max(0,n-1)], after=line[Math.min(STEPS,n+1)];
        let sideX=after[1]-before[1], sideZ=before[0]-after[0];
        if(n===0||n===STEPS){ sideX=link.axis; sideZ=link.axis-1; }
        const inv=1/Math.hypot(sideX,sideZ);
        // Turn the outer shoulder down into the terrain so the road never
        // appears to hover from the perspective of a pedestrian on the verge.
        for(let v=0;v<4;v++) {
          const bevel=v===0||v===3, side=v<2?-1:1;
          const radius=WIDTH+BORDER+(bevel?0.36:0);
          const x=p[0]+side*sideX*inv*radius,z=p[1]+side*sideZ*inv*radius;
          const y=grade(x,z)+(link.axis===0?0.009:0)-(bevel?0.30:0);
          positions.push(x-plan.cx,y,z-plan.cz);
          const u=bevel?0.04:0.002;
          uv.push(junction ? (side<0?0.14:0.44) : (side<0?u:1-u),
            (travelled+(n===i?0:length))/8.4);
          if(n===i&&!bevel&&i%7===3&&!junction){
            const mx=x+side*sideX*inv*0.44, mz=z+side*sideZ*inv*0.44;
            if(padDistance(plan,mx,mz)>13) plants.marker.push([mx-plan.cx,roadHeight(plan,mx,mz),
              mz-plan.cz,0,1,1,1]);
          }
        }
      }
      for(let k=start;k<start+3;k++) indices.push(k,k+4,k+1,k+1,k+4,k+5);
      travelled+=length;
    }
  }
  addSurface(group,meshBuffer(positions,uv,indices),material,'Sealed road');
}

function plantPlot(plan,sample,plants) {
  const random=randomSource(hash(plan.seed,plan.i,plan.j,71));
  const climate=region(plan.cx,plan.cz,plan.seed);
  const density=0.68+climate.moisture*0.42;
  const green=new THREE.Color(0xf0ffe4), autumn=new THREE.Color(0xf08d47);
  const garden=new THREE.Color(0xd3eaad);
  const tint=(a,b)=>a.clone().multiplyScalar(b);
  function add(kind,x,z,angle,sx,sy,sz,color) {
    plants[kind].push([x-plan.cx,sample(x,z),z-plan.cz,angle,sx,sy,sz,color]);
  }
  // Estate rows hug hillsides, interspersed with access paths and shade trees.
  const isEstate=random()<climate.estate || (plan.i===0&&plan.j===0);
  if(isEstate){
    for(let row=0;row<30;row++) {
      if(row%7===6) continue;
      const rowTint=tint(garden,0.64+random()*0.42);
      for(let col=0;col<49;col++){
        const x=plan.cx-HALF+3+col*5.86;
        const z=plan.cz-HALF+5+row*9.6+4.4*Math.sin(x/40+row*0.25);
        if(clearance(plan,x,z)<10||padDistance(plan,x,z)<12) continue;
        add('tea',x,z,-0.11*Math.cos(x/40+row*0.25),1.12,1.12+random()*0.23,1.4,rowTint);
      }
    }
  }
  const trees=(isEstate?89:170)*density;
  for(let i=0;i<trees;i++) {
    const x=plan.cx+(random()-0.5)*SIZE, z=plan.cz+(random()-0.5)*SIZE;
    const d=clearance(plan,x,z);
    if (d<9 || padDistance(plan,x,z)<12) continue;
    const p=random(), scale=0.65+random()*0.85;
    const species=p<0.07+climate.heat*0.42?'palm':p<0.57?'eucalyptus':'shade';
    const leafy=random()<0.13*(1-climate.moisture)?autumn:green;
    add(species,x,z,random()*TAU,scale,scale*(0.9+random()*0.35),scale,tint(leafy,0.79+random()*0.47));
  }
  // Two near silhouettes anchor the opening shot: a tree framing the café
  // approach and a palm above the opposite verge. No change to other cells.
  if(plan.i===0 && plan.j===0) {
    add('shade',-10.6,-17.8,1.38,1.38,1.39,1.38,new THREE.Color(0xeff3df));
    add('palm',11.2,-20.5,2.6,1.16,1.02,1.21,new THREE.Color(0xf3ffe1));
    add('shade',17,-36,2.1,1.56,1.39,1.61,new THREE.Color(0xf9bc61));
  }
  // Border detail is road-local rather than uniform grass across empty valleys.
  for(const link of plan.owned) {
    for(let i=0;i<STEPS;i++) {
      const [x,z]=link.points[i], [ex,ez]=link.points[i+1];
      const dx=ex-x,dz=ez-z, length=Math.hypot(dx,dz);
      if((link.startCross&&i<4)||(link.endCross&&i>STEPS-5)) continue;
      for(const side of [-1,1]) {
        for (let j=0;j<4;j++){
          const across=side*(5.27+random()*3.34)/length;
          const along=random();
          const px=x+along*dx+across*dz,pz=z+along*dz-across*dx;
          if(padDistance(plan,px,pz)<11.8) continue;
          const type=random()<0.15?'bloom':'grass', size=0.76+random()*1.36;
          // At the border of two plots the road shoulder follows the same grade.
          plants[type].push([px-plan.cx,roadHeight(plan,px,pz)-0.053,pz-plan.cz,
            random()*TAU,size,size*(0.4+random()*0.38),size,tint(green,0.7+random()*0.53)]);
        }
      }
    }
  }
}

// A distant, camera-centred paint layer. These meshes have no collisions or map data.
function makeHorizon(seed) {
  const positions=[],uv=[],indices=[],colors=[];
  const haze=new THREE.Color(0xebd9c1), summit=new THREE.Color(0x669397);
  for(let layer=0;layer<3;layer++) {
    const count=512, radius=590+layer*118;
    for(let i=0;i<=count;i++){
      const a=i*TAU/count, x=Math.sin(a)*radius,z=-Math.cos(a)*radius;
      const phase=layer*3.62+(seed&255)*0.064;
      const top=radius*(0.098+0.051*layer+0.045*Math.sin(a*4+phase)
        +0.033*Math.cos(8*a-phase)+0.016*Math.sin(21*a+phase)+0.006*Math.sin(a*57+phase)
        +0.002*Math.cos(a*123-phase));
      const edge=summit.clone().lerp(haze,layer*0.29);
      const k=positions.length/3;
      positions.push(x,-120,z,x,top,z); uv.push(0,0,1,1);
      colors.push(haze.r,haze.g,haze.b,edge.r,edge.g,edge.b);
      if(i) indices.push(k-2,k-1,k,k-1,k+1,k);
    }
  }
  const mat=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,fog:false});
  const mesh=new THREE.Mesh(meshBuffer(positions,uv,indices,colors),mat);
  mesh.name='Distant ridges';
  return mesh;
}

export function createLandscape(scene,seed=247) {
  const roads=createRoads(seed), mats=materials(roads.seed);
  const vegetation=createVegetation(randomSource(hash(roads.seed,122,997,21)));
  const horizon=makeHorizon(roads.seed);
  const balance=new THREE.Color(0xebd9c1);
  balance.setRGB(1/balance.r,1/balance.g,1/balance.b);
  scene.add(horizon);
  const plots=new Map();
  let currentI=Infinity,currentJ=Infinity,oldX=NaN,oldZ=NaN;
  let places=[],paths=[],queue=[];
  function build(i,j) {
    const plan=roads.plan(i,j);
    const group=new THREE.Group();
    group.name='Plot '+key(i,j);
    const sample=growTerrain(plan,group,mats.ground);
    const plants={shade:[],palm:[],eucalyptus:[],tea:[],grass:[],bloom:[],marker:[]};
    growRoads(plan,group,mats.road,plants);
    plantPlot(plan,sample,plants);
    vegetation.populate(group,plants);
    scene.add(group);
    return {plan,group,sample};
  }
  function remove(plot) {
    scene.remove(plot.group);
    for(const mesh of plot.group.children) {
      if(mesh.isInstancedMesh) mesh.dispose();
      else mesh.geometry.dispose();
    }
  }
  function update(x,z,originX=0,originZ=0) {
    horizon.position.set(x-originX,grade(x,z),z-originZ);
    horizon.rotation.y=0.42*Math.sin(x/2450)+0.36*Math.sin(z/2150);
    horizon.scale.y=0.98+0.18*Math.sin(z/810+x/1370);
    if(scene.fog) horizon.material.color.copy(scene.fog.color).multiply(balance);
    const i=ix(x),j=iz(z);
    const shifted=i!==currentI || j!==currentJ;
    if(shifted) {
      const jumping=Math.abs(i-currentI)>1 || Math.abs(j-currentJ)>1;
      currentI=i;currentJ=j;
      queue=[];
      for(const [id,plot] of plots) {
        const p=plot.plan;
        if(Math.abs(i-p.i)>2||Math.abs(j-p.j)>2){ remove(plot);plots.delete(id); }
      }
      for(let a=i-2;a<=i+2;a++) for(let b=j-2;b<=j+2;b++) {
        const id=key(a,b);
        if(plots.has(id)) continue;
        // At most 44.45 m/s, the outer strip has >9 s of lead time. Build
        // one plot per frame on a normal crossing, before the fog lifts.
        if(!jumping && Math.max(Math.abs(a-i),Math.abs(b-j))===2) queue.push([a,b]);
        else plots.set(id,build(a,b));
      }
    }
    const adding=queue.length>0;
    if(adding) {
      const [a,b]=queue.shift();
      plots.set(key(a,b),build(a,b));
    }
    if(shifted || adding) {
      places=[]; paths=[];
      for(const {plan} of plots.values()){
        if(plan.place) places.push(plan.place);
        for(const edge of plan.owned) paths.push(edge.points);
      }
    }
    if(shifted || adding || oldX!==originX || oldZ!==originZ) {
      for(const {plan,group} of plots.values()) group.position.set(plan.cx-originX,0,plan.cz-originZ);
      oldX=originX; oldZ=originZ;
    }
    // Each plot owns roads beyond its south and east edges, while its trees
    // and cutout cards are strictly local. Skip distant GPU work inside haze.
    for(const {plan,group} of plots.values()) {
      const dx=x-plan.cx,dz=z-plan.cz;
      const near=Math.hypot(Math.max(0,Math.abs(dx)-HALF),Math.max(0,Math.abs(dz)-HALF));
      const route=Math.hypot(Math.max(0,-dx-HALF,dx-SIZE-32),Math.max(0,-dz-HALF,dz-SIZE-32));
      for(const mesh of group.children) {
        switch(mesh.name) {
          case 'grass':
          case 'bloom': mesh.visible=route<125; break;
          case 'marker': mesh.visible=route<280; break;
          case 'Sealed road': mesh.visible=route<475; break;
          case 'tea': mesh.visible=near<300; break;
          case 'Hills': mesh.visible=near<495; break;
          default: mesh.visible=near<445;
        }
      }
    }
  }
  function ground(x,z) {
    const i=ix(x), j=iz(z);
    const plot=plots.get(key(i,j));
    const plan=plot?.plan ?? roads.plan(i,j);
    const offroad=plot?plot.sample(x,z):roadHeight(plan,x,z)-0.057;
    const d=clearance(plan,x,z,true);
    if(d>WIDTH+BORDER+0.65) return offroad;
    const t=smooth(clamp((d-WIDTH-BORDER)/0.65));
    return (grade(x,z)+0.005)*(1-t)+offroad*t;
  }
  function roadDistance(x,z) {
    const i=ix(x),j=iz(z);
    return clearance(plots.get(key(i,j))?.plan ?? roads.plan(i,j),x,z,true);
  }
  function dispose(){
    for(const plot of plots.values()) remove(plot);
    plots.clear();
    scene.remove(horizon);
    horizon.geometry.dispose(); horizon.material.dispose(); mats.dispose(); vegetation.dispose();
  }
  return {update,ground,roadDistance,stops:()=>places,nearbyPaths:()=>paths,dispose};
}
