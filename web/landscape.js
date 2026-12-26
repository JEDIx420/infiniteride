import * as THREE from './vendor/three.module.js';
import {lots,occupied,buildDistrict,localService} from './districts.js'
import {tickWater,surfaceMaterial,ferry} from './water.js'
import {inlets,sculpt,reserved,coastKit} from './inlets.js'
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
  const soil=texture(512,512,(u,v,buffer,n)=>{
    const noise=15*Math.sin(TAU*(v*2+u)+1.8*Math.cos(TAU*(4*u+3*v)))+
      18*Math.cos(TAU*(u*7-v*5)+2.5*Math.sin(TAU*(u*7+v)))+8*Math.sin(TAU*(12*u+18*v));
    const luma=210+(random()-0.5)*66+noise*0.38;
    buffer[n]=luma; buffer[n+1]=luma; buffer[n+2]=luma;
  });
  const road=new THREE.MeshStandardMaterial({map:asphalt,roughness:0.73,side:THREE.DoubleSide});
  const ground=new THREE.MeshLambertMaterial({map:soil,vertexColors:true});
  const pores=texture(256,256,(u,v,b,i)=>{
    const w=TAU*(5*u+v),l=TAU*(2*v+u)
    b[i]=b[i+1]=b[i+2]=clamp(180+76*Math.sin(w+Math.sin(l*2))+53*Math.sin(l*3)+(random()-.5)*50,54,255)
  })
  pores.colorSpace=THREE.NoColorSpace;road.roughnessMap=pores;road.bumpMap=asphalt;road.bumpScale=.004
  return {road,ground,dispose(){pores.dispose();road.dispose();ground.dispose();asphalt.dispose();soil.dispose();}};
}

// Every junction owns the south link and optionally the east link. All valleys
// have a through route. At least one connection across each pair every three rows.
export function createRoads(worldSeed,version=2) {
  const seed=Number.isFinite(worldSeed)?worldSeed|0:
    [...String(worldSeed)].reduce((n,char)=>Math.imul(n,31)+char.codePointAt(0)|0,7);
  const unit=(i,j,ch)=>hash(seed,i,j,ch)/4294967296;
  const jitter=(i,j,ch)=>unit(i,j,ch)*2-1;
  const hasEast=(i,j)=>(version===2&&j===0)||(j===0 && (i===0 || i===-1)) || (j+i)%3===0 || unit(i,j,11)<0.39;
  const junction=(i,j)=>{
    const fixed=i===0 && (j===0 || j===1);
    return [i*SIZE+(fixed?0:(version===2?42:23)*jitter(i,j,10)),j*SIZE+FIRST+(fixed?0:(version===2?40:24)*jitter(i,j,9))];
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
      if(version===2&&i===0&&j===-1&&!east)across+=56*wave*Math.sin(TAU*t);
      if(version===2&&Math.abs(across-(east?j*SIZE+FIRST:i*SIZE))>66){
        const base=east?j*SIZE+FIRST:i*SIZE;
        across=base+Math.sign(across-base)*(66+9*Math.tanh((Math.abs(across-base)-66)/9))
      }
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
    const special=version===2&&({'0:-1':'view','-1:0':'coffee','1:0':'fuel','0:1':'lodge','1:-1':'view'})[key(i,j)];
    if(!intro && !special && unit(i,j,5)>0.56) return null;
    const n=intro?30:32+Math.floor(unit(i,j,6)*32);
    const [x,z]=link.points[n], [a,b]=link.points[n-1], [c,d]=link.points[n+1];
    const sign=version===2&&i===1&&j===-1?-1:intro || unit(i,j,7)<0.5 ? 1 : -1;
    const yaw=Math.atan2(sign*(d-b),sign*(a-c));
    const kind=special||(intro?'cafe':['coffee','view','lodge','cafe','fuel'][Math.floor(unit(i,j,8)*5)]);
    return {id:(version===2?'2:1:':'')+seed+':'+key(i,j),region:version===2?district(x,z):'Monsoon hills',kind,x:x-Math.sin(yaw)*9,z:z-Math.cos(yaw)*9,yaw};
  }
  function plan(i,j) {
    const south=edge(i,j,false), east=edge(i,j,true), north=edge(i,j-1,false);
    const links=[south,east,north,edge(i-1,j,true)].filter(Boolean);
    const place=stop(i,j,south), pads=[place,stop(i,j-1,north)].filter(Boolean);
    return {i,j,seed,version,cx:i*SIZE,cz:j*SIZE+FIRST,links,owned:east?[south,east]:[south],place,pads};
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
export function grade(x,z) {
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
export function district(x,z){
  const i=Math.round((x+110*Math.sin(z/210))/860),j=Math.round((z+126*Math.sin(x/260))/840)
  return ['Monsoon hills','Reservoir','Laterite coast','Rain forest','Dry plateau','Hill town'][((i+3*j+(j>0?1:0))%6+6)%6]
}
function ridgeAt(x,z){
  return Math.cos(x/49-z/66)*.45+Math.sin(x/77+z/52)*.38+Math.sin(x/25+z/31)*.11+Math.cos(x/16-z/19)*.06
}
const plateau=(x,z)=>{
  const f=(x+110*Math.sin(z/210))/860,g=(z+126*Math.sin(x/260))/840
  return district(x,z)==='Dry plateau'?1-smooth(clamp((Math.max(Math.abs(f-Math.round(f)),Math.abs(g-Math.round(g)))-.30)/.2)):0
}
const relief=(x,z,heat,version)=>(version===2?1-.77*plateau(x,z):1)*(25+14*(1-heat))*(version===2?1+1.28*smooth(clamp((Math.hypot(x,z)-190)/600)):1)
const basin=(x,z)=>Math.hypot((x-422)*.81,z+276+18*Math.sin(x/52))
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
  g.setIndex(ArrayBuffer.isView(index)?new THREE.BufferAttribute(index,1):index);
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

const cut=(x,z)=>smooth(clamp((28-Math.abs(x-108))/15))*smooth(clamp((125-Math.abs(z+132))/42))
function bakeTerrain(plan) {
  const positions=[],uv=[],indices=[],colors=[],heights=[];
  const stride=GRID+1;
  const deep=new THREE.Color(0x375833), tea=new THREE.Color(0x758540);
  const ochre=new THREE.Color(0xc89852), laterite=new THREE.Color(0xae693d), gravel=new THREE.Color(0xc69c68);
  const tint=new THREE.Color();
  for(let j=0;j<=GRID;j++) for(let i=0;i<=GRID;i++) {
    const px=i*PITCH-HALF,pz=j*PITCH-HALF;
    const x=px+plan.cx,z=pz+plan.cz;
    const space=clearance(plan,x,z), pad=padDistance(plan,x,z);
    const climate=region(x,z,plan.seed);
    const wild=smooth(clamp((Math.min(space,pad-2)-15)/38));
    const ridge=ridgeAt(x,z);
    const amplitude=relief(x,z,climate.heat,plan.version);
    let y=roadHeight(plan,x,z)-0.057+wild*(ridge*amplitude+8);
    // No raised corner of a level forecourt may break through a graded road.
    if (space<11.2 && pad<20) y=Math.min(y,grade(x,z)-0.057);
    if(plan.version===2&&basin(x,z)<286){
      const wet=smooth(clamp((151-basin(x,z))/55))*smooth(clamp((Math.min(space,pad-5)-11)/20));
      y=Math.max(y,-6);y+=(-19-y)*wet;
    }
    if(plan.version===2)y+=(grade(x,z)-5.7-y)*cut(x,z)
    const n=heights.length;
    heights.push(y);
    positions.push(px,y,pz); uv.push(px/12,pz/12);
    tint.copy(deep).lerp(tea,clamp(0.48+ridge*0.48+0.18*Math.sin(z/11-x/6)))
      .lerp(ochre,clamp((0.56-climate.moisture)*1.12))
      .lerp(laterite,1-smooth(clamp((space-4)/4)))
      .lerp(gravel,1-smooth(clamp((pad-8)/4)));
    if(plan.version===2)tint.lerp(gravel,cut(x,z)*.73).lerp(ochre,plateau(x,z)*.68)
    if(plan.sites.length){
      y=sculpt(plan.sites,x,z,y,grade(x,z)-.057,Math.min(space,pad-5),tint)
      heights[n]=positions[positions.length-2]=y
    }
    colors.push(tint.r,tint.g,tint.b);
    if(i&&j) indices.push(n-stride-1,n-1,n,n-stride-1,n,n-stride);
  }
  return {p:new Float32Array(positions),u:new Float32Array(uv),tri:new Uint16Array(indices),c:new Float32Array(colors),heights:new Float32Array(heights)}
}
function sampler(plan,{heights}){
  const stride=GRID+1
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
          const y=grade(x,z)+(link.axis===0?0.009:0)-(bevel?0.30+(plan.version===2?.54*cut(x,z):0):0);
          positions.push(x-plan.cx,y,z-plan.cz);
          const u=bevel?0.04:0.002;
          uv.push(junction ? (side<0?0.14:0.44) : (side<0?u:1-u),
            (travelled+(n===i?0:length))/8.4);
          if(n===i&&!bevel&&plan.version===2&&cut(x,z)>.04)plants.marker.push([x-plan.cx,y,z-plan.cz,0,2,1.13,2])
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
  const d=plan.version===2?district(plan.cx,plan.cz):'Monsoon hills'
  if(d!=='Monsoon hills')Object.assign(climate,{estate:0,heat:d==='Laterite coast'?1.9:0,moisture:d==='Dry plateau'?0:1})
  const density=0.68+climate.moisture*0.42;
  const green=new THREE.Color(0xf0ffe4), autumn=new THREE.Color(0xf08d47);
  const garden=new THREE.Color(0xcee676);
  const tint=(a,b)=>a.clone().multiplyScalar(b);
  function add(kind,x,z,angle,sx,sy,sz,color) {
    if(plan.version===2&&(basin(x,z)<163&&sample(x,z)<-9.95||cut(x,z)>.05))return
    if(plan.version===2&&x>243&&x<340&&Math.abs(z+356-(x-246)*.48)<17)return
    if(plan.lots.length&&occupied(plan.lots,x,z,2.1))return
    if(plan.sites.length&&reserved(plan.sites,x,z,sample(x,z)))return
    plants[kind].push([x-plan.cx,sample(x,z),z-plan.cz,angle,sx,sy,sz,color]);
  }
  // Estate rows hug hillsides, interspersed with access paths and shade trees.
  const isEstate=random()<climate.estate || (plan.i===0&&plan.j===0);
  if(isEstate){
    for(let row=0;row<49;row++) {
      if(row%7===6) continue;
      const rowTint=tint(garden,0.64+random()*0.42);
      for(let col=0;col<49;col++){
        const x=plan.cx-HALF+3+col*5.86;
        const z=plan.cz-HALF+5+row*5.77+4.4*Math.sin(x/40+row*0.25);
        if(clearance(plan,x,z)<10||padDistance(plan,x,z)<12) continue;
        add('tea',x,z,-0.11*Math.cos(x/40+row*0.25),1.12,1.12+random()*0.23,1.4,rowTint);
      }
    }
  }
  const trees=(isEstate?89:170)*density*(d==='Rain forest'?1.82:d==='Dry plateau'?.2:1);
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
    add('eucalyptus',7.4,-9,1.4,1.1,1.14,1);add('eucalyptus',9.5,-8.15,.22,.72,.76,.74);
    add('shade',8,1.2,1,1.1,.88,1.1);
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
          if(plan.lots.length&&occupied(plan.lots,px,pz,2.4))continue
          if(padDistance(plan,px,pz)<11.8||plan.version===2&&cut(px,pz)>.04) continue;
          const type=random()<0.15?'bloom':'grass', size=0.76+random()*1.36;
          // At the border of two plots the road shoulder follows the same grade.
          plants[type].push([px-plan.cx,roadHeight(plan,px,pz)-0.053,pz-plan.cz,
            random()*TAU,size,size*(0.4+random()*0.38),size,tint(green,0.7+random()*0.53)]);
        }
      }
    }
  }
}

// Lower frequency mesh of the same absolute terrain field. Retain a single
// index buffer between rebases and hide its centre under the detailed plots.
function makeHorizon(seed,version){
  const count=259,positions=new Float32Array(count*count*3),colors=new Float32Array(positions.length),indices=[]
  for(let i=1;i<count;i++)for(let j=1;j<count;j++){
    const n=i*count+j;indices.push(n-count-1,n-1,n,n-count-1,n,n-count)
  }
  const geo=new THREE.BufferGeometry()
  geo.setIndex(indices)
  geo.setAttribute('position',new THREE.BufferAttribute(positions,3))
  geo.setAttribute('color',new THREE.BufferAttribute(colors,3))
  const mesh=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,fog:false}))
  mesh.name='Distant ridges'
  const summit=new THREE.Color(0x69868a),haze=new THREE.Color(0xe0d8c7),tint=new THREE.Color()
  let lastX,lastZ
  mesh.move=(x,z,ox,oz)=>{
    const cx=Math.round(x/96)*96,cz=Math.round(z/96)*96
    mesh.position.set(cx-ox,0,cz-oz)
    if(cx===lastX&&cz===lastZ)return
    lastX=cx;lastZ=cz
    for(let i=0;i<count;i++)for(let j=0;j<count;j++){
      const a=j-129,b=i-129
      const dx=a*(4+.099*Math.abs(a)),dz=b*(4+.099*Math.abs(b)),X=cx+dx,Z=cz+dz,d=Math.hypot(dx,dz)
      const n=(i*count+j)*3,r=ridgeAt(X,Z),heat=region(X,Z,seed).heat
      positions[n]=dx;positions[n+1]=grade(X,Z)-.057+r*relief(X,Z,heat,version)+8-165*(1-smooth(clamp((d-310)/156)))
      positions[n+2]=dz
      tint.copy(summit).lerp(haze,clamp((d-160)/1300-.12*r+.075*Math.cos(X/17+Z/9))).toArray(colors,n)
    }
    geo.attributes.position.needsUpdate=geo.attributes.color.needsUpdate=true
    geo.computeBoundingSphere()
  }
  return mesh
}

export function prepare(seed,version,i,j){
  const plan=createRoads(seed,version).plan(i,j)
  plan.sites=inlets(plan,district,grade)
  plan.lots=lots(plan,district,clearance,padDistance)
  const field=bakeTerrain(plan)
  const plants={shade:[],palm:[],eucalyptus:[],tea:[],grass:[],bloom:[],marker:[]}
  plantPlot(plan,sampler(plan,field),plants)
  return {plan,field,plants}
}

export function createLandscape(scene,seed=247,version=2) {
  const roads=createRoads(seed,version), mats=materials(roads.seed);
  const vegetation=createVegetation(randomSource(hash(roads.seed,122,997,21)));
  const horizon=makeHorizon(roads.seed,version),coast=coastKit();
  const balance=new THREE.Color(0xebd9c1);
  balance.setRGB(1/balance.r,1/balance.g,1/balance.b);
  const lake=new THREE.Mesh(new THREE.PlaneGeometry(404,328,52,46).rotateX(-Math.PI/2),surfaceMaterial())
  lake.name='Blue Gap'
  const boat=ferry(),service=localService(scene,roads,grade)
  scene.add(horizon,lake,boat);
  const plots=new Map();
  let currentI=Infinity,currentJ=Infinity,oldX=NaN,oldZ=NaN;
  let places=[],paths=[],queue=[];
  let worker,revision=0,pending=false,ready=null,sent=0
  function stopWorker(){worker?.terminate();worker=null;pending=false;ready=null}
  try{
    if(typeof Worker!=='undefined'&&typeof document!=='undefined'){
      worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'})
      worker.onmessage=({data})=>{if(data.revision===revision)ready=data.result}
      worker.onerror=stopWorker
    }
  }catch{stopWorker()}
  function build(i,j,data){
    const {plan,field,plants}=data??prepare(roads.seed,version,i,j)
    const group=new THREE.Group()
    group.name='Plot '+key(i,j)
    const sample=sampler(plan,field)
    addSurface(group,meshBuffer(field.p,field.u,field.tri,field.c),mats.ground,'Hills')
    growRoads(plan,group,mats.road,plants);
    vegetation.populate(group,plants);
    coast.build(group,plan)
    buildDistrict(group,plan,sample,grade)
    scene.add(group);
    const trees=[...plants.shade,...plants.palm,...plants.eucalyptus].map(([x,,z,,scale])=>[plan.cx+x,plan.cz+z,scale*.181])
    return {plan,group,sample,trees};
  }
  function remove(plot) {
    scene.remove(plot.group);
    for(const mesh of plot.group.children) {
      if(mesh.isInstancedMesh) mesh.dispose();
      else mesh.geometry.dispose();
    }
  }
  function update(x,z,originX=0,originZ=0,{wetness=.65,yaw=0,speed=0,time=0,eco=false}={}) {
    mats.road.roughness=.92-.51*wetness;mats.road.color.setScalar(1-wetness*.49)
    horizon.move(x,z,originX,originZ)
    service.update(x,z,originX,originZ,time,version===2&&district(x,z)==='Hill town')
    tickWater(time);boat.userData.sail(time,originX,originZ)
    lake.position.set(422-originX,-10,-276-originZ);boat.visible=lake.visible=version===2&&Math.hypot(x-422,z+276)<750
    if(scene.fog) horizon.material.color.copy(scene.fog.color).multiply(balance);
    const i=ix(x),j=iz(z);
    const shifted=i!==currentI || j!==currentJ;
    if(shifted) {
      const jumping=Math.abs(i-currentI)>1 || Math.abs(j-currentJ)>1;
      currentI=i;currentJ=j;
      queue=[];revision++;pending=false;ready=null;
      for(const [id,plot] of plots) {
        const p=plot.plan;
        if(Math.abs(i-p.i)>2||Math.abs(j-p.j)>2){ remove(plot);plots.delete(id); }
      }
      for(let a=i-2;a<=i+2;a++) for(let b=j-2;b<=j+2;b++) {
        const id=key(a,b);
        if(plots.has(id)) continue;
        // At most 44.45 m/s, the outer strip has >9 s of lead time. Build
        // one plot per frame on a normal crossing, before the fog lifts.
        if((worker||!jumping) && Math.max(Math.abs(a-i),Math.abs(b-j))===2) queue.push([a,b]);
        else plots.set(id,build(a,b));
      }
      const lead=clamp(speed*4,0,180)
      const score=([a,b])=>(a*SIZE-x+Math.sin(yaw)*lead)**2+(b*SIZE+FIRST-z+Math.cos(yaw)*lead)**2
      queue.sort((a,b)=>score(a)-score(b))
    }
    if(pending&&!ready&&performance.now()-sent>900)stopWorker()
    const adding=queue.length>0&&(!worker||!!ready)
    if(adding){
      const [a,b]=queue.shift()
      plots.set(key(a,b),build(a,b,ready))
      pending=false;ready=null
    }
    if(worker&&queue.length&&!pending){
      sent=performance.now();pending=true
      worker.postMessage([revision,roads.seed,version,...queue[0]])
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
      coast.animate(group,time)
      for(const mesh of group.children) {
        switch(mesh.name) {
          case 'District':mesh.visible=route<390;mesh.castShadow=route<64&&!eco;break;
          case 'Rotor':mesh.rotation.z=time*.47+mesh.userData.phase;break;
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
  function ground(x,z,hint,last) {
    const i=ix(x), j=iz(z);
    const plot=plots.get(key(i,j));
    const plan=plot?.plan ?? roads.plan(i,j);
    const offroad=plot?plot.sample(x,z):roadHeight(plan,x,z)-0.057;
    const d=clearance(plan,x,z,true);
    if(d>WIDTH+BORDER+0.65) return offroad;
    if(version===2&&cut(x,z)>0&&((Number.isFinite(hint)&&hint<grade(x,z)-1.25)||(!Number.isFinite(hint)&&last==='trail')))return offroad
    const t=smooth(clamp((d-WIDTH-BORDER)/0.65));
    return (grade(x,z)+0.005)*(1-t)+offroad*t;
  }
  function roadDistance(x,z) {
    const i=ix(x),j=iz(z);
    return clearance(plots.get(key(i,j))?.plan ?? roads.plan(i,j),x,z,true);
  }
  function dispose(){
    stopWorker();for(const plot of plots.values()) remove(plot);
    plots.clear();places=[];paths=[];queue=[]
    service.dispose()
    boat.removeFromParent();boat.traverse(m=>{if(m.geometry)m.geometry.dispose()});boat.children[1].material.dispose()
    scene.remove(horizon,lake);lake.geometry.dispose();lake.material.dispose();
    horizon.geometry.dispose(); horizon.material.dispose(); mats.dispose(); vegetation.dispose();coast.dispose()
  }
  function surface(x,z,heightHint,surfaceId){
    const h=ground(x,z,heightHint,surfaceId),d=roadDistance(x,z),deck=version===2&&cut(x,z)>.03,below=deck&&h<grade(x,z)-1.25,asphalt=!below&&d<WIDTH+.18
    const elev=asphalt?grade:(a,b)=>ground(a,b,h)
    const slopeX=(elev(x+.45,z)-elev(x-.45,z))/.9,slopeZ=(elev(x,z+.45)-elev(x,z-.45))/.9
    const m=Math.hypot(1,slopeX,slopeZ)
    return {height:h,normal:{x:-slopeX/m,y:1/m,z:-slopeZ/m},grip:asphalt?.98:.56,asphalt,shoulder:d-WIDTH,surfaceId:below?'trail':deck&&asphalt?'bridge':asphalt?'road':'ground'}
  }
  function cascade(x,z){
    const sites=plots.get(key(ix(x),iz(z)))?.plan.sites
    if(!sites)return 0
    return sites.reduce((l,s)=>s.sea?l:Math.max(l,1-smooth(clamp((Math.hypot(x-s.x,z-s.z+20)-12)/102))),0)
  }
  function blocked(x,z,r){
    if(version===2&&basin(x,z)<155+r&&ground(x,z)<-10.15)return true
    const i=ix(x),j=iz(z)
    const plot=plots.get(key(i,j))
    if(service.blocked(x,z,r)||plot&&occupied(plot.plan.lots,x,z,r))return true
    for(const dj of [-1,1]){
      const next=plots.get(key(i,j+dj))
      if(next&&occupied(next.plan.lots,x,z,r))return true
    }
    const sites=plot?.plan.sites
    if(sites&&coast.solid(sites,x,z,r,ground))return true
    return plots.get(key(i,j))?.trees.some(([tx,tz,rad])=>Math.abs(tx-x)<rad+r&&Math.hypot(tx-x,tz-z)<rad+r)??false
  }
  return {update,cascade,ground,roadDistance,surface,blocked,region:version===2?district:()=>'Monsoon hills',stats:()=>({tiles:plots.size,queued:queue.length,pending,revision}),stops:()=>places,nearbyPaths:()=>paths,dispose};
}
