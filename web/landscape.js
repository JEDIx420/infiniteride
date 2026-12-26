import * as THREE from './vendor/three.module.js';
import {lots,occupied,buildDistrict,localService} from './districts.js'
import {tickWater,surfaceMaterial,ferry} from './water.js'
import {inlets,sculpt,reserved,coastKit} from './inlets.js'
import { createVegetation } from './vegetation.js';
import {pass,passReserve,portal,passTile,passRegion,inRange,massif,ridgeWeight,hitsRail,paving,gneiss} from './mountain.js';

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

function materials(seed,version){
  const random=randomSource(seed);
  // A 9.1 m cross section. Variations in the hard shoulders, aggregate, tyre
  // tracks and worn line paint are in one repeating texture, including dashes.
  const asphalt=texture(512,512,(u,v,buffer,n)=>{
    const offset=Math.abs(u-0.5)*2*(WIDTH+BORDER);
    const grain=(random()+random()-1)*44;
    const streaks=Math.sin(84*u+Math.sin(TAU*v))+Math.cos(49*u-0.3*Math.sin(2*TAU*v));
    const tracks=Math.exp(-(((offset-1.04)/0.31)**2))+Math.exp(-(((offset-2.64)/0.35)**2));
    const wave=v*TAU+(u<.5?2.1:0);
    const broken=Math.sin(3*wave+.72*Math.sin(6*wave))+.52*Math.sin(19*wave)+.36*Math.cos(43*wave);
    const edge=WIDTH+broken*.071+(random()-.5)*.13;
    const erode=.012*Math.sin(11*wave)+.024*random();
    const line=Math.abs(offset-3.53)<.067+erode*.53 || (offset<.06+erode*.5 && v>.14 && v<.51);
    const dry=smooth(clamp((offset-edge+.13)/.38));
    const shade=76+grain+streaks*2.4-9*tracks+6*broken*dry;
    if(offset>edge){
      const stone=random()<.1?36:0;
      const dirt=101+grain*1.6+7*broken+stone-32*dry*dry;
      buffer[n]=dirt+16; buffer[n+1]=dirt-3; buffer[n+2]=dirt-21;
    } else if(line && random()>.06+.025*broken){
      const paint=223+grain*.88+10*broken-random()*23;
      buffer[n]=paint; buffer[n+1]=paint-5; buffer[n+2]=paint-21;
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
  const road=new THREE.MeshStandardMaterial({map:asphalt,roughness:0.73,side:THREE.DoubleSide,vertexColors:true});
  const ground=new THREE.MeshLambertMaterial({map:soil,vertexColors:true});
  const rock=version===3?gneiss(texture,randomSource(seed^718)):null
  const cliff={ledge:{value:rock},fracture:{value:rock},survey:{value:0}}
  // Each vertex carries its nearest foundation's signed local coordinates.
  // A soft contact edge stays attached to slopes even with shadows disabled.
  ground.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec3 apron; varying vec3 vApron;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nvApron=apron;')
    shader.fragmentShader='varying vec3 vApron;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>',`#include <color_fragment>
        float outside = length(max(abs(vApron.xy)-vec2(5.22,3.56),vec2(0.)));
        float shade = .52*(1.-smoothstep(.04,.75,outside))+.26*(1.-smoothstep(.2,2.7,outside));
        diffuseColor.rgb *= 1.-smoothstep(.96,1.,vApron.z)*shade;`)
    if(rock){
      shader.uniforms.stone={value:rock}
      Object.assign(shader.uniforms,cliff)
      shader.vertexShader='varying vec4 bed;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\nbed=vec4(position.xyz,normal.y);')
      shader.fragmentShader='uniform sampler2D stone, ledge, fracture; uniform float survey; varying vec4 bed;\n'+shader.fragmentShader.replace(
        '#include <color_fragment>',`#include <color_fragment>
          vec2 faultUV=vec2(bed.x-bed.z,bed.y)/32.;
          vec3 crust=texture2D(stone,faultUV).rgb;
          vec2 faceUV=vec2(bed.x+bed.z,bed.y+.125*bed.z)/8.+crust.rg*.061;
          vec3 stoneColor=texture2D(stone,faceUV).rgb;
          vec3 talus=texture2D(stone,vec2(bed.z-bed.x,bed.y-bed.x*.125)/3.).rgb;
          float wall=1.-smoothstep(.54,.87,bed.w-.63*(crust.g-.15)-.27*(talus.r-.15));
          vec3 rockTint=(.35+crust*1.9+talus*2.1)*stoneColor;
          // Each projection repeats an integral number of times across a
          // 288 m tile. Mix along the ridge to avoid pinching oblique walls.
          vec3 fractureN=vec3(0.);
          if(survey>.5){
            vec2 folded=(crust.rg-.15)*vec2(.27,.13);
            vec2 cutA=vec2(bed.x,bed.y+.125*bed.x)/6.+folded;
            vec2 cutB=vec2(bed.z,bed.y-.125*bed.z)/6.+folded;
            vec3 axis=abs(cross(dFdx(bed.xyz),dFdy(bed.xyz)));
            float crossFade=smoothstep(.18,.82,axis.x/(axis.x+axis.z+.000001));
            vec3 tintA=texture2D(ledge,cutA).rgb;
            vec3 tintB=texture2D(ledge,cutB).rgb;
            vec3 rockScan=mix(tintA,tintB,crossFade);
            rockTint=rockScan*vec3(.81,.93,1.02)*(.49+crust*2.0+talus*1.4+stoneColor*.86);
            vec2 a=texture2D(fracture,cutA).xy*2.-1.;
            vec2 b=texture2D(fracture,cutB).xy*2.-1.;
            fractureN=mix(vec3(a,0.),vec3(0.,b.y,b.x),crossFade);
          }
          diffuseColor.rgb=mix(diffuseColor.rgb,rockTint,wall);`)
      shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        float relief=stoneColor.g+.42*talus.g;
        vec3 groove=vec3(dFdx(relief),dFdy(relief),0.);
        normal=normalize(normal+wall*(groove*.47+mat3(viewMatrix)*fractureN*.63));`)
    }
  }
  const pores=texture(256,256,(u,v,b,i)=>{
    const w=TAU*(5*u+v),l=TAU*(2*v+u)
    const side=Math.abs(u-.5)*9.1
    const patch=Math.sin(w+Math.sin(l*2))+.45*Math.sin(l*3+Math.sin(w*4))+.24*Math.sin(11*w+Math.cos(l*5))
    b[i]=b[i+1]=b[i+2]=side>3.75?255:clamp(197+48*patch+(random()-.5)*62,96,255)
  })
  pores.colorSpace=THREE.NoColorSpace;road.roughnessMap=pores;road.bumpMap=asphalt;road.bumpScale=.004
  let release,retired=false
  if(typeof document!=='undefined'){
    import('./surfaces.js').then(({enrich})=>{
      if(!retired)release=enrich(road,ground,rock?cliff:null)
    }).catch(()=>{}) // The procedural aggregate is also the offline material.
  }
  const steel=new THREE.MeshStandardMaterial({color:0x8d9497,vertexColors:true,side:THREE.DoubleSide,metalness:.32,roughness:.68})
  return {road,ground,steel,dispose(){retired=true;release?.();rock?.dispose();steel.dispose();pores.dispose();road.dispose();ground.dispose();asphalt.dispose();soil.dispose();}};
}

// Every junction owns the south link and optionally the east link. All valleys
// have a through route. At least one connection across each pair every three rows.
export function createRoads(worldSeed,version=2) {
  const mountain=version===3?pass(grade):null
  const seed=Number.isFinite(worldSeed)?worldSeed|0:
    [...String(worldSeed)].reduce((n,char)=>Math.imul(n,31)+char.codePointAt(0)|0,7);
  const unit=(i,j,ch)=>hash(seed,i,j,ch)/4294967296;
  const jitter=(i,j,ch)=>unit(i,j,ch)*2-1;
  const hasEast=(i,j)=>{
    if(mountain&&passReserve(i,j,true))return false
    if(mountain&&i>=-5&&i<5&&portal(0,j))return true
    return version>=2&&j===0||j===0&&(i===0||i===-1)||(j+i)%3===0||unit(i,j,11)<.39
  }
  const junction=(i,j)=>{
    const fixed=i===0&&(j===0||j===1||mountain&&portal(i,j));
    return [i*SIZE+(fixed?0:(version>=2?42:23)*jitter(i,j,10)),j*SIZE+FIRST+(fixed?0:(version>=2?40:24)*jitter(i,j,9))];
  };
  function edge(i,j,east) {
    if(mountain&&!east&&passReserve(i,j,false))return i?null:mountain.link(j)
    if(east && !hasEast(i,j)) return null;
    const start=junction(i,j), end=junction(i+(east?1:0),j+(east?0:1));
    const axis=east?0:1, cross=1-axis;
    const offset=start[axis], length=end[axis]-offset;
    const bend=38*jitter(i,j,east?1:2), sway=21*jitter(i,j,east?3:4);
    const points=[];
    for(let n=0;n<=STEPS;n++) {
      const t=n/STEPS, wave=Math.sin(Math.PI*t)**2, along=offset+length*t;
      let across=start[cross]+(end[cross]-start[cross])*smooth(t)+wave*(bend+sway*Math.sin(TAU*t));
      if(version>=2&&i===0&&j===-1&&!east)across+=56*wave*Math.sin(TAU*t);
      if(version>=2&&Math.abs(across-(east?j*SIZE+FIRST:i*SIZE))>66){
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
    if(!link||link.pass)return null
    const intro=i===0 && j===0;
    const special=version>=2&&({'0:-1':'view','-1:0':'coffee','1:0':'fuel','0:1':'lodge','1:-1':'view'})[key(i,j)];
    if(!intro && !special && unit(i,j,5)>0.56) return null;
    const n=intro?30:32+Math.floor(unit(i,j,6)*32);
    const [x,z]=link.points[n], [a,b]=link.points[n-1], [c,d]=link.points[n+1];
    const sign=version>=2&&i===1&&j===-1?-1:intro || unit(i,j,7)<0.5 ? 1 : -1;
    const yaw=Math.atan2(sign*(d-b),sign*(a-c));
    const kind=special||(intro?'cafe':['coffee','view','lodge','cafe','fuel'][Math.floor(unit(i,j,8)*5)]);
    return {id:(version>=2?version+':1:':'')+seed+':'+key(i,j),region:version>=2?district(x,z):'Monsoon hills',kind,x:x-Math.sin(yaw)*9,z:z-Math.cos(yaw)*9,yaw};
  }
  function plan(i,j) {
    const south=edge(i,j,false), east=edge(i,j,true), north=edge(i,j-1,false);
    const links=[south,east,north,edge(i-1,j,true)].filter(Boolean);
    const place=stop(i,j,south), pads=[place,stop(i,j-1,north)].filter(Boolean);
    return {i,j,seed,version,cx:i*SIZE,cz:j*SIZE+FIRST,links,owned:[south,east].filter(Boolean),place,pads,
      alpine:!!mountain&&passTile(i,j)};
  }
  return {seed,plan,edge};
}

// For surface falloff, project onto the monotone spline axis first. For the
// physics query, refine around that estimate using actual point/segment distance.
function clearance(plan,x,z,exact=false,regular=false) {
  let nearest=Infinity;
  for(const link of plan.links) {
    if(link.pass)continue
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
  const legacy=Math.sqrt(nearest)
  if(!plan.alpine||regular)return legacy
  return Math.min(legacy,pass(grade).project(x,z)?.d??Infinity)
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
function ridgeAt(x,z,version){
  if(version===1)return Math.cos(x/49-z/66)*.45+Math.sin(x/77+z/52)*.38+Math.sin(x/25+z/31)*.11+Math.cos(x/16-z/19)*.06
  // Long folded escarpments with smaller drainage channels, shared between
  // the walkable and distant meshes. The east side of the first bend opens out.
  const x1=x+42*Math.sin(z/164)+15*Math.cos((x-z)/70)
  const z1=z+31*Math.cos(x/153)+24*Math.sin((x+z)/141)
  const ridge=.42*Math.cos(x1/93+z1/132)+.3*Math.sin(z1/89-x1/168)
    +.14*Math.cos(x1/37-z1/59)+.083*Math.sin(x1/31+z1/41)+.041*Math.cos(x1/16-z1/25)
  const approach=1-smooth(clamp((Math.abs(z+72)-75)/175))
  return ridge-.91*approach*smooth(clamp((x+6)/64))*(1-smooth(clamp((x-100)/130)))
}
const plateau=(x,z)=>{
  const f=(x+110*Math.sin(z/210))/860,g=(z+126*Math.sin(x/260))/840
  return district(x,z)==='Dry plateau'?1-smooth(clamp((Math.max(Math.abs(f-Math.round(f)),Math.abs(g-Math.round(g)))-.30)/.2)):0
}
const relief=(x,z,heat,version)=>version===1?25+14*(1-heat):
  (1-.67*plateau(x,z))*(17+10*(1-heat))*(1+.55*smooth(clamp((Math.hypot(x,z)-220)/520)))
const basin=(x,z)=>Math.hypot((x-422)*.81,z+276+18*Math.sin(x/52))
function region(x,z,seed) {
  // Broad climate bands wrap around road choices, never the other way around.
  const phase=(seed&1023)/1024;
  const heat=0.48+0.27*Math.sin(x/758+z/1467)+0.23*Math.sin(z/594-x/1216);
  const moisture=0.5+0.5*Math.sin(x/1553-z/1121+phase*TAU);
  const estate=clamp(1-3.1*Math.abs(heat-0.5))*(0.35+0.65*moisture);
  return {heat,moisture,estate};
}
export function mountainStart(seed=247){
  const route=pass(grade)
  return route.pose(route.station(4,97))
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
const detailed=(i,j)=>passTile(i,j)&&Math.abs(i)<=1
function bakeTerrain(plan) {
  const GRID=plan.grid,PITCH=SIZE/GRID
  const positions=[],uv=[],indices=[],colors=[],heights=[],apron=[];
  const stride=GRID+1;
  const deep=new THREE.Color(0x29422f), tea=new THREE.Color(0x79904d);
  const ochre=new THREE.Color(0xb99961), laterite=new THREE.Color(0x805438), gravel=new THREE.Color(0xa7875b);
  const tint=new THREE.Color();
  for(let j=0;j<=GRID;j++) for(let i=0;i<=GRID;i++) {
    const px=i*PITCH-HALF,pz=j*PITCH-HALF;
    const x=px+plan.cx,z=pz+plan.cz;
    const alpine=plan.alpine&&inRange(x,z)
    const deck=alpine?pass(grade).project(x,z):null
    const space=clearance(plan,x,z,false,true), pad=padDistance(plan,x,z);
    const stop=pad<21&&plan.pads.find(p=>Math.hypot(x-p.x,z-p.z)<26)
    if(stop){
      const c=Math.cos(stop.yaw),s=Math.sin(stop.yaw),dx=x-stop.x,dz=z-stop.z
      const small=stop.kind==='coffee'
      apron.push((dx*c-dz*s)*(small?1.42:1),(dx*s+dz*c+(small?4.23:4.76))*(small?1.36:1),1)
    }else apron.push(32,32,0)
    const climate=region(x,z,plan.seed);
    const wild=plan.version===1?smooth(clamp((Math.min(space,pad-2)-15)/38)):
      smooth(clamp((Math.min(space,pad+5)-15)/45));
    const ridge=ridgeAt(x,z,plan.version);
    const amplitude=relief(x,z,climate.heat,plan.version);
    const upland=plan.version>=2&&wild>0?.075*highlands(x,z):0;
    let y=roadHeight(plan,x,z)-0.057+wild*(ridge*amplitude+upland+(plan.version===1?8:3));
    // No raised corner of a level forecourt may break through a graded road.
    if (space<11.2 && pad<20) y=Math.min(y,grade(x,z)-0.057);
    if(plan.version>=2&&basin(x,z)<286){
      const wet=smooth(clamp((151-basin(x,z))/55))*smooth(clamp((Math.min(space,pad-5)-11)/20));
      y+=(Math.max(y,-6)-y)*(1-smooth(clamp((basin(x,z)-246)/40)));y+=(-19-y)*wet;
    }
    if(plan.version>=2)y+=(grade(x,z)-5.7-y)*cut(x,z)
    if(alpine){
      const raw=massif(x,z)
      const damp=1-ridgeWeight(x,z)
      const weathering=.7*Math.sin(x*.13+z*.19)+.36*Math.cos(x*.31+z*.18)
      y+=wild*(raw+(damp-1)*(y-weathering))
      if(deck){
        // Carve a flat bench beneath the whole width of the pavement.
        // Even a diagonal terrain triangle cannot poke through the deck.
        const grain=Math.sin(x*.44+z*.29)+.43*Math.cos(x*.73-z*.5)
        const erosion=1.18*Math.sin(deck.station/11)+1.06*Math.cos(deck.station/7)+.58*grain
        const blend=smooth(clamp((deck.d-8.09-.28*erosion)/(10.37-.28*erosion)))
        const portal=smooth(clamp(Math.min(deck.station,pass(grade).distance.at(-1)-deck.station)/22))
        const target=deck.height-.145
        y+=grain*(1-blend)*blend*2.8
        y+=(target-y)*(1-blend)*portal
        if(portal<1&&deck.d<8.25)y=Math.min(y,target)
      }
    }
    const n=heights.length;
    heights.push(y);
    positions.push(px,y,pz); uv.push(px/12,pz/12);
    const hue=.13*Math.sin(z/21-x/13)+.17*Math.sin(z/9+x/16)+.12*Math.cos(x/5+z/7)
    tint.copy(deep).lerp(tea,clamp(.5+ridge*.41+hue))
      .lerp(ochre,clamp((0.56-climate.moisture)*1.12))
      .lerp(laterite,1-smooth(clamp((Math.min(space,deck?.d??Infinity)-2.5)/6)))
      .lerp(gravel,1-smooth(clamp((pad-8)/4)));
    if(plan.version>=2)tint.lerp(gravel,cut(x,z)*.73).lerp(ochre,plateau(x,z)*.68)
    if(plan.sites.length){
      y=sculpt(plan.sites,x,z,y,grade(x,z)-.057,Math.min(space,pad-5),tint)
      heights[n]=positions[positions.length-2]=y
    }
    colors.push(tint.r,tint.g,tint.b);
    if(i&&j) indices.push(n-stride-1,n-1,n,n-stride-1,n,n-stride);
  }
  // Match the lower-density border exactly at the transition to the foothills.
  if(GRID===96){
    const stitch=(k,step)=>positions[k*3+1]=heights[k]=(heights[k-step]+heights[k+step])*.5
    for(let n=1;n<GRID;n+=2){
      if(!detailed(plan.i-1,plan.j))stitch(n*stride,stride)
      if(!detailed(plan.i+1,plan.j))stitch(n*stride+GRID,stride)
      if(!detailed(plan.i,plan.j-1))stitch(n,1)
      if(!detailed(plan.i,plan.j+1))stitch(n+GRID*stride,1)
    }
  }
  return {p:new Float32Array(positions),u:new Float32Array(uv),tri:new Uint16Array(indices),c:new Float32Array(colors),
    heights:new Float32Array(heights),apron:new Float32Array(apron)}
}
function sampler(plan,{heights}){
  const GRID=plan.grid,PITCH=SIZE/GRID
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

function growRoads(plan,group,materials,plants) {
  const positions=[],uv=[],indices=[],colors=[];
  for(const link of plan.owned) {
    if(link.pass){
      paving(link,plan,plants,group,materials.steel,{positions,uv,indices,colors})
      continue
    }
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
        const curvature=((p[0]-before[0])*(after[1]-p[1])-(p[1]-before[1])*(after[0]-p[0]))/
          (Math.hypot(p[0]-before[0],p[1]-before[1])*Math.hypot(after[0]-p[0],after[1]-p[1])||1);
        const phase=1+.075*Math.cos(p[0]*.27+p[1]*.39)+.075*Math.sin(p[1]/7-p[0]/4)
        // Turn the outer shoulder down into the terrain so the road never
        // appears to hover from the perspective of a pedestrian on the verge.
        for(let v=0;v<4;v++) {
          const bevel=v===0||v===3, side=v<2?-1:1;
          const radius=WIDTH+BORDER+(bevel?0.36:0);
          const x=p[0]+side*sideX*inv*radius,z=p[1]+side*sideZ*inv*radius;
          const y=grade(x,z)+(link.axis===0?0.009:0)-(bevel?0.30+(plan.version>=2?.54*cut(x,z):0):0);
          positions.push(x-plan.cx,y,z-plan.cz);
          const shade=(bevel?.48:phase)+.045*Math.cos(x*.44-z*.19)
          colors.push(shade,shade,shade)
          const u=bevel?0.04:0.002;
          uv.push(junction ? (side<0?0.14:0.44) : (side<0?u:1-u),
            (travelled+(n===i?0:length))/8.4);
          if(n===i&&!bevel&&plan.version>=2&&cut(x,z)>.04)plants.marker.push([x-plan.cx,y,z-plan.cz,0,2,1.13,2])
          // Reserve an interval at every junction. Delineate the outside
          // edge of a turn more closely than its approach.
          const outside=side*curvature>.032;
          if(n===i&&!bevel&&!junction&&i>3&&i<STEPS-4&&(outside?i%3===0:i%10===(side<0?3:7))){
            const mx=x+side*sideX*inv*0.44, mz=z+side*sideZ*inv*0.44;
            if(padDistance(plan,mx,mz)>13&&cut(mx,mz)<.04&&!occupied(plan.lots,mx,mz,.3)){
              const angle=Math.atan2(-side*sideZ,side*sideX)
              const kind=outside&&i%9===0?'chevron':'marker'
              plants[kind].push([mx-plan.cx,roadHeight(plan,mx,mz)-.057,mz-plan.cz,angle,1,1,1]);
            }
          }
        }
      }
      for(let k=start;k<start+3;k++) indices.push(k,k+4,k+1,k+1,k+4,k+5);
      travelled+=length;
    }
  }
  if(indices.length)addSurface(group,meshBuffer(positions,uv,indices,colors),materials.road,'Sealed road');
}

function plantPlot(plan,sample,plants) {
  // Keep the streams independent. Replanting a slope cannot move a trunk
  // beside a remembered turnout or change a route decision.
  const series=channel=>randomSource(hash(plan.seed,plan.i,plan.j,channel))
  const climate=region(plan.cx,plan.cz,plan.seed)
  const zone=plan.alpine?'Mountain pass':plan.version>=2?district(plan.cx,plan.cz):'Monsoon hills'
  const forest=zone==='Rain forest',coast=zone==='Laterite coast',dry=zone==='Dry plateau'
  const town=zone==='Hill town',opening=plan.i===0&&plan.j===0
  const green=new THREE.Color(0xf4f6dc),gold=new THREE.Color(dry?0xeac678:0xffcc77)
  const tint=(a,b)=>a.clone().multiplyScalar(b)
  function add(kind,x,z,angle,sx,sy,sz,color) {
    const px=x-plan.cx,pz=z-plan.cz
    if(Math.abs(px)>=HALF||Math.abs(pz)>=HALF)return
    if(plan.version>=2&&x>243&&x<340&&Math.abs(z+356-(x-246)*.48)<17)return
    if(plan.lots.length&&occupied(plan.lots,x,z,2.1))return
    const y=sample(x,z)
    if(plan.alpine){
      if(Math.hypot(sample(x+1,z)-sample(x-1,z),sample(x,z+1)-sample(x,z-1))>1.53)return
      if(kind!=='litter'&&pass(grade).project(x,z,5.55))return
    }
    if(plan.version>=2&&(basin(x,z)<163&&y< -9.95||cut(x,z)>.05))return
    if(plan.sites.length&&reserved(plan.sites,x,z,y))return
    plants[kind].push([px,y,pz,angle,sx,sy,sz,color])
  }

  // Rounded crowns on the cultivated slopes. The planting follows the
  // contours, with open strips for pickers and clear views into the valley.
  const tea=series(72)
  const estate=opening||zone==='Monsoon hills'&&tea()<.48+climate.estate*.45
  if(estate){
    for(let row=0;row<59;row++){
      if(row%8===6||row%13===4)continue
      const distance=plan.cz-HALF+row*5.1
      const lead=tea()*2.5,shade=.72+tea()*.37
      for(let col=0;col<81;col++){
        const x=plan.cx-HALF+lead+col*3.55+tea()*.38
        const z=distance+7.3*Math.sin(x/35+row*.14)+4.6*Math.cos(x/24-row*.09)+tea()*.28
        if(Math.abs(z-plan.cz)>142||Math.abs(x-plan.cx)>142)continue
        const field=.5*Math.sin(x/23+z/61)+.4*Math.cos(z/30-x/72)+.35*Math.sin(z/13)
        if(field<-.43||tea()<.055||padDistance(plan,x,z)<20||clearance(plan,x,z)<19)continue
        if(opening&&(Math.abs(x)<20||x>0&&z> -99))continue
        const y=sample(x,z)
        const slopeX=(sample(x+1,z)-sample(x-1,z))*.5
        const slopeZ=(sample(x,z+1)-sample(x,z-1))*.5
        if(y<grade(x,z)-2||Math.hypot(slopeX,slopeZ)>.58)continue
        const direction=-Math.atan2(.21*Math.cos(x/35+row*.14)-.19*Math.sin(x/24-row*.09),1)
        add('tea',x,z,direction,1.24+tea()*.37,.77+tea()*.34,1.08+tea()*.34,tint(green,shade+tea()*.16))
      }
    }
  }

  const trees=series(71)
  const density=forest?560:dry?47:town?125:estate?158:coast?224:240
  for(let i=0;i<density;i++){
    const x=plan.cx+(trees()-.5)*SIZE,z=plan.cz+(trees()-.5)*SIZE
    const reserve=clearance(plan,x,z)
    if(reserve<9||padDistance(plan,x,z)<14)continue
    if(opening&&Math.abs(x)<24&&z> -90)continue
    // A patchy understorey is as important as the high canopy. Keep
    // gaps between groves, especially near the reservoir and the hill towns.
    const moisture=.31*Math.cos(x/15-z/13)+.25*Math.sin(z/22)+.41*Math.cos(x/42+z/80)
    if(!forest&&moisture<-.29&&trees()<.7)continue
    if(reserve<18&&clearance(plan,x,z,true)<8.7)continue
    const p=trees(),scale=.6+trees()*.77
    const kind=p<(coast?.68:dry?.02:forest?.15:.038)?'palm':p<(forest?.38:.61)?'eucalyptus':'shade'
    const leafy=trees()<(dry?.57:.065)?gold:green
    add(kind,x,z,trees()*TAU,scale,scale*(.84+trees()*.35),scale,tint(leafy,.72+trees()*.5))
  }
  // Silver oaks frame the ascent. Leave sky between their branches and
  // protect the sightline from the saddle to B-Side's red-tile veranda.
  if(opening){
    for(const [kind,x,z,a,w,h] of [
      ['shade',-7.4,-14.2,.83,1.37,1.24],
      ['shade',-7.8,-3.5,1.29,1.22,1.51],
      ['eucalyptus',-8.8,-24,2.2,.84,.94],
      ['eucalyptus',7.32,-8.86,4.32,1.49,1.29],
      ['eucalyptus',8.6,-10.3,4.17,.75,1.05],
      ['shade',11.6,-26,1.1,.8,.91],
      ['eucalyptus',14,-36,1.3,.93,1.17],
      ['eucalyptus',16,-61,4.86,.85,.99],
      ['shade',-6,-78,2.23,1.12,1.3]
    ])add(kind,x,z,a,w,h,w,green)
  }

  // Detail belongs to the containing terrain tile, including the part of a
  // road owned by its neighbour. Sample the rendered triangles for roots.
  const verge=series(73)
  for(const link of plan.links){
    if(link.pass)continue
    for(let i=0;i<STEPS;i++) {
      const [x,z]=link.points[i], [ex,ez]=link.points[i+1]
      if(Math.abs(x-plan.cx)>158||Math.abs(z-plan.cz)>158)continue
      if((link.startCross&&i<4)||(link.endCross&&i>STEPS-5))continue
      const dx=ex-x,dz=ez-z,length=Math.hypot(dx,dz)
      for(const side of [-1,1]){
        const lush=clamp(.59+.37*Math.sin(i*.27+side*2)+.24*Math.cos((x+z)*.29))
        const shade=dry?gold:green
        for(let j=0;j<11;j++){
          const strip=j<2
          const across=side*(strip?4.74+verge()*.46:5.08+verge()**1.6*5.68)/length
          const along=verge()
          const px=x+along*dx+across*dz,pz=z+along*dz-across*dx
          if(padDistance(plan,px,pz)<12)continue
          if(strip){
            if(verge()<.6)add('litter',px,pz,verge()*TAU,.7+verge(),.56+verge(),.72+verge(),shade)
            continue
          }
          if(verge()>.22+lush*.83)continue
          const pick=verge()
          const kind=pick<.14?'stone':!dry&&pick<.27?(lush>.56?'fern':'bloom'):'grass'
          const size=(.48+verge()*.88)*Math.min(1,Math.abs(across)*length-4.65)
          const color=kind==='stone'?green:kind==='bloom'?verge()<.6?gold:green:shade
          add(kind,px,pz,verge()*TAU,size,size*(.64+verge()*.51),size,tint(color,.62+verge()*.67))
        }
      }
    }
  }

  // Ferns, stony scree and reeds continue away from the painted verge.
  const floor=series(74)
  for(let i=0;i<(forest?1450:630);i++){
    const x=plan.cx+(floor()-.5)*SIZE,z=plan.cz+(floor()-.5)*SIZE
    if(clearance(plan,x,z)<10||padDistance(plan,x,z)<11.5)continue
    const rock=floor()<.23,spread=rock?.54+floor()*1.7:.7+floor()*.95
    const type=rock?'stone':dry||floor()<.5?'grass':'fern'
    add(type,x,z,floor()*TAU,spread,spread*(.77+floor()*.53),spread,tint(dry?gold:green,.66+floor()*.48))
  }
  if(plan.alpine&&Math.abs(plan.i)<=1){
    // Broken seams of scree and fresh growth at the foot of the cut.
    // Distribute from the local station, even when a bend crosses a tile.
    const route=pass(grade),pale=new THREE.Color(0xf2d489)
    for(const j of [plan.j-1,plan.j]){
      const k=-j-2
      if(k<0||k>=route.starts.length-1)continue
      const alpine=series(880+k)
      for(let n=route.starts[k];n<route.starts[k+1];n++){
        const [x,z]=route.points[n]
        if(Math.abs(x-plan.cx)>160||Math.abs(z-plan.cz)>160)continue
        const [a,b]=route.points[n+1],d=route.distance[n+1]-route.distance[n]
        if(route.distance[n]<16||route.distance.at(-1)-route.distance[n]<16)continue
        const high=route.heights[n]>694
        const rich=.5+.26*Math.sin(z*.18-x*.07)+.17*Math.cos(x*.31+z*.18)
        for(const side of [-1,1]){
          if(alpine()>.3+rich*.86)continue
          const length=5.32+alpine()*3.5
          for(let m=0;m<3;m++){
            const offset=(length+alpine()*.82)*side/d,t=alpine()
            const px=x+(a-x)*t+offset*(b-z),pz=z+(b-z)*t-offset*(a-x)
            const u=alpine(),size=.42+alpine()*.76
            const kind=u<(high?.35:.24)?'stone':u<.53?'fern':u<.57?'bloom':'grass'
            const light=high&&kind!=='stone'?pale:green
            add(kind,px,pz,alpine()*TAU,size,size*(.53+alpine()*.61),size,tint(light,.68+alpine()*.6))
          }
          if(alpine()<.106){
            const u=(11.2+alpine()*5)*side/d
            const w=.61+alpine()*.28
            add('shade',x+u*(b-z),z-u*(a-x),alpine()*TAU,w,w*(high?.51:.78),w,green)
          }
        }
      }
    }
  }
  // Wild undergrowth favours dappled canopy edges. The road and the open
  // apron of a stop take priority over the entire patch.
  const thicket=series(75)
  for(const [u,,v,,w] of [...plants.shade,...plants.eucalyptus]){
    const x=u+plan.cx,z=v+plan.cz
    const important=clearance(plan,x,z)<28
    if(!important&&thicket()>.35)continue
    const count=important?13:4
    for(let k=0;k<count;k++){
      const r=k<3?.38+.52*thicket():1.02+thicket()*3.63,angle=thicket()*TAU
      const a=x+r*Math.cos(angle),b=z+r*Math.sin(angle)
      if(padDistance(plan,a,b)<11||clearance(plan,a,b,true)<5.42)continue
      const scale=(.61+thicket()*.78)*w
      const kind=dry||k%4?'grass':'fern'
      add(kind,a,b,thicket()*TAU,scale,scale*(.54+thicket()*.67),scale,tint(dry?gold:green,.55+thicket()*.57))
    }
  }
}

// Low-frequency canopy occlusion is baked into the soil colour. Keep the
// boundary ring untouched so independently planted neighbours match.
function shadeSoil(field,plants){
  const GRID=Math.sqrt(field.heights.length)-1,PITCH=SIZE/GRID
  for(const [x,,z,,w] of [...plants.shade,...plants.eucalyptus,...plants.palm]){
    const tx=Math.round((x+HALF)/PITCH),tz=Math.round((z+HALF)/PITCH)
    for(let j=Math.max(1,tz-1);j<=Math.min(GRID-1,tz+1);j++){
      for(let i=Math.max(1,tx-1);i<=Math.min(GRID-1,tx+1);i++){
        const d=((i*PITCH-HALF-x)**2+(j*PITCH-HALF-z)**2)/(24*w*w)
        const occlusion=1-.57*Math.max(0,1-.54*d)**2
        const n=3*(j*(GRID+1)+i)
        field.c[n]*=occlusion;field.c[n+1]*=occlusion;field.c[n+2]*=occlusion
      }
    }
  }
}
// The skyline is sampled on a fixed absolute lattice. Only the new strips
// need evaluating at a shift, so nearby peaks don't swim between frames.
// Two folded, offset ridgelines frame the opening pass to the north-east.
function highlands(x,z){
  const u=x+53*Math.sin(z/128)+21*Math.cos(x/94+z/46)
  const spine=z+1150+128*Math.cos(u/374)-102*Math.sin(u/198)
  const ridge=1-smooth(clamp(Math.abs(spine)/436))
  const foot=1-smooth(clamp(Math.abs(spine+287*Math.sin(u/171)-366)/277))
  const escarpment=1-smooth(clamp(Math.abs(x-1310+286*Math.sin(z/348))/500))
  const seam=.52+.24*Math.sin(u/208)+.13*Math.cos(u/94)+.09*Math.sin(u/47)+.047*Math.sin(u/23)
  const edge=.77+.13*Math.cos(z/191)+.088*Math.sin(z/63)+.055*Math.sin(z/31)
  return (ridge*(81+124*seam)+foot*(39+29*seam))*smooth(clamp((2430-Math.abs(x))/820))+
    escarpment*edge*187*smooth(clamp((2070-Math.abs(z+13))/900))
}
function makeHorizon(seed,version){
  const count=187,mid=(count-1)/2,pitch=22
  const positions=new Float32Array(count*count*3),colors=new Float32Array(positions.length),indices=[]
  let current=new Float32Array(count*count*3),spare=new Float32Array(current.length)
  for(let i=1;i<count;i++)for(let j=1;j<count;j++){
    if(Math.hypot(i-mid,j-mid)<11)continue
    const n=i*count+j;indices.push(n-count-1,n-1,n,n-count-1,n,n-count)
  }
  const geo=new THREE.BufferGeometry()
  geo.setIndex(indices)
  geo.setAttribute('position',new THREE.BufferAttribute(positions,3))
  geo.setAttribute('color',new THREE.BufferAttribute(colors,3))
  const mesh=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:2,polygonOffsetUnits:2}))
  // The base of each ridge disappears into the same fog as the trees.
  // Apply it in output space like Three's fog chunk, after tone mapping.
  mesh.material.onBeforeCompile=shader=>{
    shader.vertexShader='varying float elevation;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nelevation=position.y-cameraPosition.y;')
    shader.fragmentShader='varying float elevation;\n'+shader.fragmentShader.replace('#include <fog_fragment>',`
      #ifdef USE_FOG
        float bank = smoothstep(.029,.145,elevation/max(vFogDepth,1.));
        #ifdef FOG_EXP2
          bank *= 1.-.68*smoothstep(.0047,.009,fogDensity);
        #endif
        gl_FragColor.rgb=mix(fogColor,gl_FragColor.rgb,bank);
      #endif`)
  }
  mesh.name='Distant ridges'
  const summit=new THREE.Color(0x496777),haze=new THREE.Color(0xd8d8d0),tint=new THREE.Color()
  let lastX,lastZ
  mesh.move=(x,z,ox,oz)=>{
    const cx=Math.round(x/(pitch*3))*(pitch*3),cz=Math.round(z/(pitch*3))*(pitch*3)
    mesh.position.set(cx-ox,0,cz-oz)
    if(cx===lastX&&cz===lastZ)return
    const sx=(cx-lastX)/pitch,sz=(cz-lastZ)/pitch
    lastX=cx;lastZ=cz
    for(let i=0;i<count;i++)for(let j=0;j<count;j++){
      const dx=(j-mid)*pitch,dz=(i-mid)*pitch
      const n=(i*count+j)*3,px=j+sx,pz=i+sz
      if(px>=0&&pz>=0&&px<count&&pz<count){
        const o=(pz*count+px)*3
        spare[n]=current[o];spare[n+1]=current[o+1];spare[n+2]=current[o+2]
      }else{
        const X=cx+dx,Z=cz+dz,r=ridgeAt(X,Z,version),heat=region(X,Z,seed).heat
        const alpine=version===3?ridgeWeight(X,Z):0
        spare[n]=(grade(X,Z)-.057+r*relief(X,Z,heat,version)+(version===1?8:3))*(1-alpine)+(version===3?massif(X,Z):0)
        spare[n+1]=version>=2?highlands(X,Z)*(1-alpine):0
        spare[n+2]=r
      }
      const d=Math.sqrt(dx*dx+dz*dz)
      positions[n]=dx
      positions[n+1]=spare[n]-(version===3?Math.min(12,d*.025):0)-(version===3?284:96)*(1-smooth(clamp((d-290)/155)))+spare[n+1]*(.075+.925*smooth(clamp((d-410)/560)))
      // Distant rock outcrops are visual only. Their world-space phase
      // stays fixed as the sampling grid slides over the player.
      const u=cx+dx,v=cz+dz
      const crags=Math.sin(.17*u+.05*v)*Math.cos(.13*v)+.61*Math.cos(.097*u-.085*v)
      positions[n+1]+=crags*6*smooth(clamp((d-420)/280))
      positions[n+2]=dz
      const slope=j&&i?(positions[n-2]-positions[n-count*3+1])/pitch:0
      const wash=clamp((d-220)/1770-.093*spare[n+2]+.087*clamp(slope,-1,1))
      tint.copy(summit).lerp(haze,wash).multiplyScalar(1+.068*crags).toArray(colors,n)
    }
    const tmp=current;current=spare;spare=tmp
    geo.attributes.position.needsUpdate=geo.attributes.color.needsUpdate=true
    geo.computeBoundingSphere()
  }
  return mesh
}

export function prepare(seed,version,i,j){
  const plan=createRoads(seed,version).plan(i,j)
  plan.grid=version===3&&detailed(i,j)?96:48
  const districts=version===3?{...plan,version:2}:plan
  plan.sites=inlets(districts,district,grade).filter(s=>version!==3||!inRange(s.x,s.z))
  plan.lots=plan.alpine?[]:lots(districts,district,clearance,padDistance)
  const field=bakeTerrain(plan)
  const plants={shade:[],palm:[],eucalyptus:[],tea:[],grass:[],bloom:[],marker:[],chevron:[],fern:[],stone:[],litter:[]}
  plantPlot(plan,sampler(plan,field),plants)
  shadeSoil(field,plants)
  return {plan,field,plants}
}

export function createLandscape(scene,seed=247,version=2) {
  const mountain=version===3?pass(grade):null
  const roads=createRoads(seed,version), mats=materials(roads.seed,version);
  const vegetation=createVegetation(randomSource(hash(roads.seed,122,997,21)));
  const horizon=makeHorizon(roads.seed,version),coast=coastKit();
  const balance=new THREE.Color(0xebd9c1);
  balance.setRGB(1/balance.r,1/balance.g,1/balance.b);
  const lake=new THREE.Mesh(new THREE.PlaneGeometry(404,328,52,46).rotateX(-Math.PI/2),surfaceMaterial())
  lake.name='Blue Gap'
  const boat=ferry(),service=localService(scene,mountain?createRoads(seed,2):roads,grade)
  scene.add(horizon,lake,boat);
  const plots=new Map();
  let currentI=Infinity,currentJ=Infinity,oldX=NaN,oldZ=NaN;
  let places=[],paths=[],queue=[];
  let worker,revision=0,pending=false,ready=null,sent=0
  function stopWorker(){worker?.terminate();worker=null;pending=false;ready=null}
  try{
    if(typeof Worker!=='undefined'&&typeof document!=='undefined'){
      worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'})
      worker.onmessage=({data})=>{
        if(!pending||data.revision!==revision||!queue.length)return
        const {seed,i,j,version:world}=data.result.plan
        if(world===version&&seed===roads.seed&&i===queue[0][0]&&j===queue[0][1])ready=data.result
      }
      worker.onerror=stopWorker
    }
  }catch{stopWorker()}
  function build(i,j,data){
    const {plan,field,plants}=data??prepare(roads.seed,version,i,j)
    const group=new THREE.Group()
    group.name='Plot '+key(i,j)
    const sample=sampler(plan,field)
    const ground=meshBuffer(field.p,field.u,field.tri,field.c)
    ground.setAttribute('apron',new THREE.BufferAttribute(field.apron,3))
    addSurface(group,ground,mats.ground,'Hills')
    growRoads(plan,group,mats,plants);
    const trees=vegetation.populate(group,plants,plan.cx,plan.cz);
    coast.build(group,plan)
    buildDistrict(group,plan,sample,grade)
    scene.add(group);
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
    service.update(x,z,originX,originZ,time,version>=2&&district(x,z)==='Hill town'&&(!mountain||!inRange(x,z)))
    tickWater(time);boat.userData.sail(time,originX,originZ)
    lake.position.set(422-originX,-10,-276-originZ);boat.visible=lake.visible=version>=2&&Math.hypot(x-422,z+276)<750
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
        for(const edge of plan.owned){
          if(!edge.pass)paths.push(edge.points)
          else for(let n=0;n<edge.points.length-1;n+=64)paths.push(edge.points.slice(n,n+65))
        }
      }
    }
    if(shifted || adding || oldX!==originX || oldZ!==originZ) {
      for(const {plan,group} of plots.values()) group.position.set(plan.cx-originX,0,plan.cz-originZ);
      oldX=originX; oldZ=originZ;
    }
    // Each plot owns roads beyond its south and east edges, while its trees
    // and ground cover are strictly local. Skip distant GPU work inside haze.
    for(const {plan,group} of plots.values()) {
      const dx=x-plan.cx,dz=z-plan.cz;
      const near=Math.hypot(Math.max(0,Math.abs(dx)-HALF),Math.max(0,Math.abs(dz)-HALF));
      const route=Math.hypot(Math.max(0,-dx-HALF,dx-SIZE-32),Math.max(0,-dz-HALF,dz-SIZE-32));
      coast.animate(group,time)
      for(const mesh of group.children) {
        if(mesh.userData.plant){vegetation.update(mesh,dx,dz,near,route,eco);continue}
        switch(mesh.name) {
          case 'District':mesh.visible=route<390;mesh.castShadow=route<64&&!eco;break;
          case 'Rotor':mesh.rotation.z=time*.47+mesh.userData.phase;break;
          case 'Pass guardrail': mesh.visible=Math.abs(dz)<710;break;
          case 'Sealed road': mesh.visible=route<475||plan.alpine&&Math.abs(dz)<790; break;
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
    const deck=mountain&&mountain.project(x,z,5.21)
    if(deck&&deck.station>0&&deck.station<mountain.distance.at(-1)){
      const t=smooth(clamp((deck.d-4.55)/.65))
      return deck.height+(offroad-deck.height)*t
    }
    const d=clearance(plan,x,z,true);
    if(d>WIDTH+BORDER+0.65) return offroad;
    if(version>=2&&cut(x,z)>0&&((Number.isFinite(hint)&&hint<grade(x,z)-1.25)||(!Number.isFinite(hint)&&last==='trail')))return offroad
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
    const road=mountain&&mountain.project(x,z,4.55)
    if(road&&road.station>0&&road.station<mountain.distance.at(-1)){
      const m=1/Math.sqrt(1+road.rise*road.rise),asphalt=road.d<WIDTH+.18
      return {height:road.height,normal:{x:-road.x1*road.rise*m,y:m,z:-road.z1*road.rise*m},
        grip:asphalt?.98:.56,asphalt,shoulder:road.d-WIDTH,surfaceId:asphalt?'road':'ground'}
    }
    const h=ground(x,z,heightHint,surfaceId),d=roadDistance(x,z),deck=version>=2&&cut(x,z)>.03,below=deck&&h<grade(x,z)-1.25,asphalt=!below&&d<WIDTH+.18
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
    if(mountain&&hitsRail(x,z,r))return true
    if(version>=2&&basin(x,z)<155+r&&ground(x,z)<-10.15)return true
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
  const region=(x,z)=>mountain&&passRegion(x,z)?'Mountain pass':version>=2?district(x,z):'Monsoon hills'
  return {update,cascade,ground,roadDistance,surface,blocked,region,passAhead:mountain?.ahead,
    stats:()=>({tiles:plots.size,queued:queue.length,pending,revision}),stops:()=>places,nearbyPaths:()=>paths,dispose};
}
