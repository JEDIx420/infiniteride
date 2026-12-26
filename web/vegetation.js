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
    for (let j=Math.max(14,Math.floor(y-spanY)); j<Math.min(pitch-14,y+spanY); j++) {
      for (let i=Math.max(14,Math.floor(x-spanX)); i<Math.min(pitch-14,x+spanX); i++) {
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
  // A leaf spray growing from a stem at the lower centre. Pairs of tapered
  // leaflets and lit young growth leave sky between layers of the canopy.
  for(let i=0;i<22;i++){
    const reach=74+random()*114,side=i%2?-1:1;
    const root=8+random()*114,dy=(.35+.65*random())*(338-root);
    const lx=side*reach*(1-.49*dy/270),ly=dy;
    const angle=Math.atan2(ly,lx);
    leaf(0,192+lx*.5,root+ly*.5,Math.hypot(lx,ly)*.52,1.7,angle,118);
    for(let j=0;j<14;j++) {
      const t=.22+.75*j/14;
      const x=192+lx*t, y=root+ly*t;
      for(const a of [-1,1]) {
        const d=angle+a*(.41+.65*random()),length=7+random()*13;
        const lum=92+.21*y+random()*61;
        leaf(0,x+Math.cos(d)*length,y+Math.sin(d)*length,length,2.4+random()*4,d,lum,[1,.99,.91]);
        leaf(0,x+Math.cos(d)*length,y+Math.sin(d)*length,length,.76,d,lum+28);
      }
    }
  }
  leaf(0,192,94,90,4,Math.PI/2,107);
  // Banana/palm frond, with paired slender blades and natural gaps at the tips.
  leaf(1, 192,190,185,5,Math.PI/2,196);
  for(let i=0;i<42;i++) for (const side of [-1,1]) {
    const t=i/42, w=(24+115*Math.pow(Math.sin(t*Math.PI),0.65))*(0.82+0.18*random());
    const dy=(0.32+0.18*random())*w;
    leaf(1,192+side*w/2,10+t*345+dy/2,Math.hypot(w,dy)*0.53,
      3.4+random()*3.5, Math.atan2(dy,side*w), 136+random()*100);
  }
  // A tuft of meadow grass. Each blade is traced as an arc.
  for(let i=0;i<91;i++) {
    const x=75+random()*234, dx=(x-192)*0.4+(random()-0.5)*85;
    const h=70+random()*273;
    const luma=101+random()*88;
    for(let j=0;j<8;j++) {
      const t=(j+0.5)/8;
      leaf(2,x+dx*t*t,5+h*t,h/12+3,3.7*(1-t)+0.6,Math.atan2(h,2*dx*t),luma+69*t);
    }
  }
  // Bark strips mapped up the trunk and an untextured white swatch for
  // solid geometry. The mottling also reads as lichen on rocks.
  for(let j=23;j<362;j++)for(let i=24;i<290;i++){
    const s=(pitch+j)*size*4+(pitch+i)*4;
    const h=i+2.3*Math.sin(j/33+i*.1)+1.36*Math.cos(j/84+i*.3);
    const scar=Math.sin(2.3*Math.cos(j*.062)+i*.31)+Math.sin((j-h)/6)+.44*Math.cos((h+j)/3);
    const grain=180+24*Math.cos(h*.24+j*.02)+18*Math.sin(h*.55)+20*Math.sin(h*1.1)+42*random()-(scar>1.52?57:0);
    data[s]=data[s+1]=data[s+2]=Math.min(255,grain);data[s+3]=255;
  }
  leaf(3,336,337,41,40,0,304);
  const texture=new THREE.DataTexture(data,size,size);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.generateMipmaps=true;
  texture.anisotropy=4;
  texture.magFilter=THREE.LinearFilter;
  texture.minFilter=THREE.LinearMipmapLinearFilter;
  texture.needsUpdate=true;
  return texture;
}

// Bake branches and translucent-cutout cards in one vertex buffer per species.
// The same geometry is instanced across every active terrain cell.
function plantBuilder() {
  const points=[], normals=[], colors=[], uvs=[], indices=[];
  function quad(p, normal, tint, cell=-1, lower=0, upper=1, baseShade=1, left=.033, right=.967) {
    const index=points.length/3;
    for(let i=0;i<4;i++) {
      points.push(...p[i].toArray());
      const n=Array.isArray(normal)?normal[i]:normal;
      normals.push(n.x,n.y,n.z);
      const mul=i<2?baseShade:1;
      colors.push(tint.r*mul,tint.g*mul,tint.b*mul);
      if(cell===3) uvs.push((i===1||i===2)?.847:.545,i<2?.54:.96);
      else if(cell<0) uvs.push(0.938,0.938);
      else uvs.push(((cell&1)+(i===1||i===2?right:left))*.5,((cell>>1)+(i<2?lower:upper)*.934+.033)*.5);
    }
    indices.push(index,index+1,index+2,index,index+2,index+3);
  }
  function stem(start,end,base,tip,color,sides=6,cell=-1) {
    const axis=end.clone().sub(start).normalize();
    const cross=axis.clone().cross(Math.abs(axis.x)<0.95?V(1,0,0):V(0,0,1)).normalize();
    const tangent=axis.clone().cross(cross);
    const radial=t=>cross.clone().multiplyScalar(Math.cos(t)).addScaledVector(tangent,Math.sin(t));
    for(let i=0;i<sides;i++) {
      const a=radial(i*TAU/sides), b=radial((i+1)*TAU/sides);
      quad([start.clone().addScaledVector(a,base),start.clone().addScaledVector(b,base),
        end.clone().addScaledVector(b,tip),end.clone().addScaledVector(a,tip)], [a,b,b,a], color,cell,0,1,0.79);
    }
  }
  function spray(base,reach,rise,width,a,tint,cell=0,fold=false) {
    const edge=polar(width*.5,0,a+Math.PI/2);
    const tip=base.clone().add(polar(reach,rise,a));
    const normal=(r,t)=>polar(r,Math.sqrt(1-r*r),a+t);
    if(fold){
      // Roll the two lobes down beside a central vein. An otherwise flat
      // sheet makes a sharp spike in profile against the sun.
      const curl=polar(-reach*.22,-width*.19,a),sag=polar(.15,-width*.09,a);
      quad([base.clone().sub(edge).add(sag),base,tip,tip.clone().sub(edge).add(curl)],
        [normal(.62,-1.84),normal(.38,0),normal(.3,0),normal(.59,-1.02)],tint,cell,0,1,.49,.033,.5);
      quad([base,base.clone().add(edge).add(sag),tip.clone().add(edge).add(curl),tip],
        [normal(.38,0),normal(.62,1.84),normal(.59,1.02),normal(.3,0)],tint,cell,0,1,.49,.5,.967);
      return;
    }
    quad([base.clone().sub(edge),base.clone().add(edge),
      tip.clone().add(edge),tip.clone().sub(edge)],
      [normal(.45,-2.13),normal(.45,2.13),normal(.33,.81),normal(.33,-.81)],
      tint,cell,0,1,cell===2?.24:.48);
  }
  function finish() {
    const g=new THREE.BufferGeometry();
    for (const [name,values,itemSize] of [['position',points,3],['normal',normals,3],['color',colors,3],['uv',uvs,2]])
      g.setAttribute(name,new THREE.Float32BufferAttribute(values,itemSize));
    g.setIndex(indices);
    g.computeBoundingSphere();
    return g;
  }
  return {quad,stem,spray,finish};
}

const color=hex=>new THREE.Color(hex);
function makeTree(random, slim, distant=false) {
  const b=plantBuilder();
  const bark=color(slim?0xb7afa1:0x907963);
  const path=[V(0,-.73,0),V(.014,.24,.018),V(.16,slim?2.82:1.81,-.12),
    V(slim?-.11:.47,slim?5.24:3.15,.27),V(slim?.12:-.25,slim?8.24:5.64,.43)];
  const radii=slim?[.34,.185,.133,.096,.045]:[.418,.247,.188,.126,.071];
  const sides=distant?4:10;
  // A single connected, tapered shell. Overlapping cylinders at the bends
  // leave seams across the silhouette when viewed from the saddle.
  function ring(segment,i){
    const a=i*TAU/sides,r=radii[segment]*(1+.089*Math.sin(a*3+.1*segment));
    return path[segment].clone().add(polar(r,0,a));
  }
  for(let j=distant?2:0;j<4;j++){
    const k=distant&&j===2?0:j;
    for(let i=0;i<sides;i++){
      const c=polar(1,0,i*TAU/sides),d=polar(1,0,(i+1)*TAU/sides);
      b.quad([ring(k,i+1),ring(k,i),ring(j+1,i),ring(j+1,i+1)],[d,c,c,d],bark,3,0,1,j<=1?.64:.91);
    }
  }
  if(!distant)for(let i=0;i<4;i++){
    const a=2.4*i,root=polar(.098,.23,a);
    b.stem(root,polar(.49+.12*Math.sin(i),-.13,a+.18),.097,.047,bark,5,3);
  }
  const count=slim?10:11;
  for(let i=0;i<count;i++) {
    const a=i*2.399+random()*.77,t=i/(count-1),f=t*1.99;
    const k=2+Math.floor(f),base=path[k].clone().lerp(path[k+1],f%1);
    const r=(slim?2.15:3.39)*(1-t*.37)*(.57+random()*.81);
    const tip=base.clone().add(polar(r,(slim?2.18:1.91)+t*(slim?1.42:.84)+random()*1.49,a));
    if(!distant){
      const joint=base.clone().lerp(tip,.46).add(polar(.43,-.65,a+.87));
      b.stem(base,joint,slim?.071:.107,.051,bark,5,3);
      b.stem(joint,tip,.055,.019,bark,4,3);
      const fork=joint.clone().add(polar(1.43,1.26+t*.31,a+.69));
      b.stem(joint,fork,.047,.012,bark,3);
      for(let j=0;j<3;j++)b.spray(fork,1.24,.64+j*.56,1.94,a+j*2.4,color(slim?0x87b67a:0x80af50),0,true);
    }
    const tint=color(slim?0x99ba7c:0x8fb759).multiplyScalar(.72+t*.41+random()*.32);
    const w=(slim?2.58:3.05)*(1-.12*t);
    for(let j=0;j<(distant?3:6);j++){
      const angle=a+j*2.4,fan=j%2;
      const y=(fan?1.72:.69)*(distant?1.45:1)+.67*Math.sin(j*6.11+i*2.33);
      const origin=tip.clone().add(polar(-.26,-.27+(j%3)*.16,angle));
      b.spray(origin,w*(fan?.48:.81),y,w*(distant?1.56:1.06),angle,tint,0,!distant);
    }
  }
  return b.finish();
}

function makePalm(random,distant=false) {
  const b=plantBuilder();
  const bend=t=>V(1.21*t*t,11.7*t-.85,.62*t);
  const segments=distant?3:6,arcs=distant?2:5;
  for(let i=0;i<segments;i++)b.stem(bend(i/segments),bend((i+1)/segments),
    .23-.11*i/segments,.23-.11*(i+1)/segments,color(0xaa9476),distant?4:7,3);
  for(let i=0;i<15;i++) {
    const a=i*2.4, reach=(4.45-i*.117)*(.91+random()*.18);
    const frond=t=>bend(1).add(polar(t*reach,t*(1.29+i*.274)-3.26*t*t,a));
    const span=polar(1.04,0,a+Math.PI/2);
    const tint=color(i<8?0x598745:0xaac552).multiplyScalar(.75+random()*.46);
    for(let j=0;j<arcs;j++) {
      const a0=frond(j/arcs), a1=frond((j+1)/arcs);
      const normal=span.clone().cross(a1.clone().sub(a0)).normalize();
      b.quad([a0.clone().sub(span),a0.clone().add(span),a1.clone().add(span),a1.clone().sub(span)],
        normal,tint,1,j/arcs,(j+1)/arcs,.95);
    }
  }
  return b.finish();
}

// Uneven shoulder and crown rings, shaded continuously from the soil up.
function mound(b,tea){
  const n=tea?9:6;
  const rings=tea?[[.79,-.78],[1,.57],[.71,1.01],[0,1.15]]:[[.73,-.16],[1,.103],[.68,.22],[0,.27]];
  const tint=color(tea?0x699637:0x9a8d75);
  const point=(i,j)=>{
    const a=TAU*i/n,[radius,y]=rings[j];
    const r=radius*(1+.12*Math.sin(3*a+j*.46)+.064*Math.cos(2*a));
    const p=V(r*Math.cos(a)*(tea?1.29:.39),y+r*(tea?.08:.036)*Math.cos(4*a),r*Math.sin(a)*(tea?.97:.316));
    const normal=polar(radius,[0,.43,.86,1][j],a).normalize();
    return {p,normal};
  };
  for(let j=0;j<3;j++)for(let i=0;i<n;i++){
    const ring=[point(i+1,j),point(i,j),point(i,j+1),point(i+1,j+1)];
    const lit=tint.clone().multiplyScalar([.57,.87,1][j]);
    b.quad(ring.map(c=>c.p),ring.map(c=>c.normal),lit,tea?-1:3,0,1,.71);
  }
  if(tea)for(let j=0;j<10;j++){
    const a=j*2.4;
    b.spray(polar(.44,.57,a),.88,.53+Math.sin(a)*.23,1.32,a,color(0xaac546));
  }
}

function makeGroundCover(mode) {
  const b=plantBuilder();
  if(mode==='tea'||mode==='stone')mound(b,mode==='tea');
  if(mode==='grass'||mode==='bloom')for(let j=0;j<4;j++){
    const a=j*2.4;
    b.spray(polar(.11,-.064,a),.11+j*.064,.69-j*.099,.89,a,color(j%2?0xb8cb67:0x90ac49),2);
  }
  if(mode==='fern')for(let j=0;j<9;j++){
    const a=j*2.4,tint=color(j%2?0x86b85c:0x669332),dy=.28+.069*j,reach=.83-.061*j;
    const leaf=t=>polar(t*reach,t*(dy+.94)-1.07*t*t,a);
    const edge=polar(.18,0,a+Math.PI/2);
    for(let k=0;k<3;k++){
      const p=leaf(k/3),q=leaf((k+1)/3);
      b.quad([p.clone().sub(edge),p.clone().add(edge),q.clone().add(edge),q.clone().sub(edge)],
        polar(.36,.93,a),tint,1,k/3,(k+1)/3,.89);
    }
  }
  if(mode==='bloom')for(let j=0;j<6;j++){
    const a=j*2.4,p=polar(.11+j*.026,.46+.15*Math.cos(a),a);
    b.stem(polar(.1,-.01,a),p,.005,.003,color(0x75873c),3);
    const normal=polar(.56,.83,a);
    const pts=Array.from({length:6},(_,i)=>p.clone().add(polar(.033,.014,i*TAU/6)));
    for(let k=0;k<6;k+=2)b.quad([p,pts[k],pts[k+1],pts[(k+2)%6]],normal,color(0xffedbd),-1,0,1,.69);
  }
  if(mode==='litter')for(let k=0;k<8;k++){
    const a=k*2.4,p=polar(.05*k,.014,a),tint=color([0x8e7037,0xd39b49,0x8c8743][k%3]);
    const leaf=(x,y,z)=>p.clone().add(polar(x,y,a)).add(polar(z,0,a+Math.PI/2));
    b.quad([leaf(-.06,0,0),leaf(.013,.01,.026),leaf(.096,.018,.002),leaf(.005,.017,-.032)],
      V(0,1,0),tint,-1,0,1,.65);
  }
  return b.finish();
}

function reflector(turn=false){
  const b=plantBuilder();
  const bands=turn?[[-.25,1.61,0xa69c8b]]:
    [[-.26,.53,0xe2d8bc],[.53,.72,0x282924],[.72,.82,0xffb234],[.82,.88,0xfff4d8]];
  for(const [lo,hi,tint] of bands)b.stem(V(0,lo,0),V(0,hi,0),.076,.075,color(tint),6);
  if(turn)for(const sign of [-1,1]){
    function panel(points,depth,tint){
      b.quad(points.map(([x,y])=>V(x,y+1.44,sign*depth)),V(0,0,sign),color(tint));
    }
    panel([[-.34,-.44],[.34,-.44],[.34,.44],[-.34,.44]],.08,0xffbc39);
    for(const up of [-1,1])panel([[-.29,0],[-.046,0],[.26,.37*up],[.033,.37*up]],.086,0x191918);
  }
  return b.finish();
}

// The worker sends ten floats per plant in transferable tile-local buffers.
// Markers come from the finished road geometry on the main thread.
export function pack(records){
  const data=new Float32Array(records.length*10);
  let n=0;
  for(const [x,y,z,a,w,h,d,c] of records){
    data[n++]=x;data[n++]=y;data[n++]=z;data[n++]=a;
    data[n++]=w;data[n++]=h;data[n++]=d;
    data[n++]=c?.r??1;data[n++]=c?.g??1;data[n++]=c?.b??1;
  }
  return data;
}

export function createVegetation(random) {
  const atlas=makeAtlas(random);
  let scanned,disposed=false;
  const load=typeof document!=='undefined'
  if(load)import('./grove.js').then(m=>m.grove()).then(data=>{
    if(disposed)data.dispose();else scanned=data
  }).catch(e=>console.warn('Using procedural grove',e));
  const material=new THREE.MeshLambertMaterial({map:atlas,vertexColors:true,side:THREE.DoubleSide,alphaTest:.28});
  material.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal*=faceDirection;');
    // Suppress very oblique leaf silhouettes before the coarsest texture
    // mip can bleed into the neighbouring opaque bark swatch.
    s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 u = dFdx(vMapUv), v = dFdy(vMapUv);
      if(vMapUv.x<.5 && vMapUv.y<.5){
        float edge = abs(u.x*v.y-u.y*v.x)/max(1e-10,dot(u,u)+dot(v,v));
        vec2 p = (vMapUv-vec2(.25,.28))*vec2(4.5,3.9);
        diffuseColor.a*=smoothstep(.023,.11,edge)*(1.-smoothstep(.84,1.09,dot(p,p)));
      }`);
  };
  // Use the same trunk and branch points at either level of detail.
  const seeds=Array.from({length:3},()=>Math.floor(4294967296*random()));
  function stream(i){
    let seed=seeds[i];
    return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  }
  const detail={
    shade:makeTree(stream(0),false),eucalyptus:makeTree(stream(1),true),palm:makePalm(stream(2)),
    marker:reflector(),chevron:reflector(true)
  };
  const distant={
    shade:makeTree(stream(0),false,true),eucalyptus:makeTree(stream(1),true,true),palm:makePalm(stream(2),true)
  };
  for(const type of ['tea','stone','grass','fern','litter','bloom'])detail[type]=makeGroundCover(type);
  const ranges={marker:214,chevron:260,grass:82,bloom:53,fern:66,litter:26,tea:136,stone:93};
  const transform=new THREE.Object3D(),tint=new THREE.Color();
  function populate(group,plants,cx,cz){
    const trunks=[];
    for(const [type,records] of Object.entries(plants)){
      if(!records.length)continue;
      const data=ArrayBuffer.isView(records)?records:pack(records);
      const makeBatch=(geo,far,tier=far?2:0)=>{
        const batch=new THREE.InstancedMesh(geo,material,data.length/10);
        batch.name=type;
        batch.receiveShadow=true;
        batch.userData.plant={data,far,tier,tree:!!distant[type],edge:type==='marker'||type==='chevron'};
        batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        batch.setColorAt(0,tint);
        batch.instanceColor.setUsage(THREE.DynamicDrawUsage);
        batch.count=0;
        group.add(batch);
      };
      makeBatch(detail[type],false);
      if(load&&['shade','eucalyptus','stone','tea','fern'].includes(type))makeBatch(detail[type],false,1);
      if(distant[type]){
        makeBatch(distant[type],true);
        for(let i=0;i<data.length;i+=10)trunks.push([cx+data[i],cz+data[i+2],data[i+4]*.181]);
      }
    }
    return trunks;
  }
  // Cull individual plants before submission. The tile-local camera bucket
  // stays fixed on rebases and only changes once per few metres of travel.
  function update(batch,x,z,near,route,eco){
    const state=batch.userData.plant;
    const {tree,data,far,edge}=state;
    const split=eco?56:83;
    const source=scanned?.shapes[batch.name+state.tier];
    let limit=tree?(far?(eco?271:352):split):ranges[batch.name]*(eco?.72:1);
    let inner=far?split:0
    if(source){
      if(batch.geometry!==source){
        batch.geometry=source;batch.material=scanned.materials[batch.name]
        if(tree)batch.customDepthMaterial=scanned.depth
        state.u=undefined
      }
      const close=tree?(eco?21:36):batch.name==='tea'?(eco?22:42):(eco?8:17)
      const mid=tree?(eco?86:138):limit
      inner=[0,close,mid][state.tier]
      limit=[close,mid,limit][state.tier]
    }else if(state.tier===1){batch.visible=false;return}
    const step=edge?9:tree?6:5;
    const u=Math.round(x/step)*step,v=Math.round(z/step)*step;
    if((edge?route:near)>limit+step){batch.visible=false;return;}
    if(state.u===u&&state.v===v&&state.eco===eco){batch.visible=!!batch.count;return;}
    state.u=u;state.v=v;state.eco=eco;
    let count=0;
    for(let i=0;i<data.length;i+=10){
      const d=(data[i]-u)**2+(data[i+2]-v)**2;
      if(d>limit*limit||inner&&d<=inner*inner)continue;
      transform.position.set(data[i],data[i+1],data[i+2]);
      transform.rotation.y=data[i+3];
      transform.scale.set(data[i+4],data[i+5],data[i+6]);
      if(source&&tree){
        // Variation is anchored to each tree, even as the origin or LOD moves.
        const angle=data[i+3]
        transform.scale.x*=.93+.17*Math.cos(angle*3.7)
        transform.scale.z*=1.01+.19*Math.sin(angle*2.8)
        transform.scale.y*=1.065+.19*Math.sin(angle*7.2)
      }
      transform.updateMatrix();
      batch.setMatrixAt(count,transform.matrix);
      batch.setColorAt(count++,tint.fromArray(data,i+7));
    }
    batch.visible=count>0;
    batch.count=count;
    batch.castShadow=!far&&(tree||!eco&&batch.name==='tea');
    batch.boundingSphere=null;
    if(count)for(const attr of [batch.instanceMatrix,batch.instanceColor]){
      attr.clearUpdateRanges();
      attr.addUpdateRange(0,count*attr.itemSize);
      attr.needsUpdate=true;
    }
  }
  return {populate,update,dispose(){
    for(const geometry of [...Object.values(detail),...Object.values(distant)])geometry.dispose();
    disposed=true;scanned?.dispose();atlas.dispose();material.dispose();
  }};
}
