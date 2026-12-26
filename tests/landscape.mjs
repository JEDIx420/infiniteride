import {hospitality} from '../web/places.js'
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../web/vendor/three.module.js';
import {createLandscape, prepare, createRoads,grade,mountainStart} from '../web/landscape.js';
import {pass} from '../web/mountain.js'
import {MAX_SPEED,createBike,stepBike,STEP} from '../web/dynamics.js';
import {packet} from '../web/worker.js'
import {pack} from '../web/vegetation.js'

const seed=247;

test('worker transfers deterministic local plant and terrain buffers',()=>{
  for(const [version,i,j] of [[2,0,0],[2,-1,-3],[2,145833,-145834],[3,0,-6],[3,-1,-6]]){
    const {message,transfer}=packet([42,seed,version,i,j])
    const {revision,result}=structuredClone(message,{transfer})
    assert.equal(revision,42)
    assert.ok(transfer.every(buffer=>buffer.byteLength===0))
    assert.deepEqual([result.plan.seed,result.plan.version,result.plan.i,result.plan.j],[seed,version,i,j])
    const expected=prepare(seed,version,i,j)
    assert.deepEqual(result.field,expected.field)
    for(const [kind,records] of Object.entries(expected.plants)){
      if(kind==='marker'||kind==='chevron')continue
      assert.deepEqual(result.plants[kind],pack(records))
    }
  }
})

test('the new pass joins two through roads without moving the café or old trips',()=>{
  const old=createRoads(seed,2),roads=createRoads(seed,3),line=pass(grade)
  assert.deepEqual(roads.edge(0,0,false).points,old.edge(0,0,false).points)
  assert.notDeepEqual(roads.edge(0,-2,false),old.edge(0,-2,false))
  const cafe=old.plan(0,0).place
  assert.deepEqual(roads.plan(0,0).place,{...cafe,id:'3'+cafe.id.slice(1)})
  for(let j=0;j>=-21;j--){
    assert.deepEqual(roads.edge(0,j,false).points[0],roads.edge(0,j-1,false).points.at(-1))
  }
  for(const j of [-1,-21])for(let i=-5;i<4;i++){
    assert.deepEqual(roads.edge(i,j,true).points.at(-1),roads.edge(i+1,j,true).points[0])
  }
  let switches=0
  for(const {first,last,radius} of line.curves){
    if(last-first<3*radius)continue
    const a=line.pose(line.distance.findIndex(d=>d>=first))
    const b=line.pose(line.distance.findIndex(d=>d>=last))
    assert.ok(Math.cos(a.yaw-b.yaw)<-.98)
    assert.ok(radius>=19&&radius<=35)
    switches++
  }
  assert.equal(switches,40)
})

test('rock cuts sit below the entire pavement, from one portal to the other',()=>{
  const line=pass(grade),tiles=new Map()
  function ground(x,z){
    const i=Math.floor((x+144)/288),j=Math.floor((z+276)/288),key=i+':'+j
    if(!tiles.has(key))tiles.set(key,prepare(seed,3,i,j))
    const {field:{heights},plan}=tiles.get(key),grid=plan.grid,stride=grid+1
    const u=(x-plan.cx+144)*grid/288,v=(z-plan.cz+144)*grid/288
    const a=Math.floor(u),b=Math.floor(v),n=a+b*stride,dx=u-a,dz=v-b
    return dx>dz?heights[n]*(1-dx)+heights[n+1]*(dx-dz)+heights[n+stride+1]*dz:
      heights[n]*(1-dz)+heights[n+stride]*(dz-dx)+heights[n+stride+1]*dx
  }
  for(let n=1;n<line.points.length-1;n++){
    const [x,z]=line.points[n],p=line.points[n+1],q=line.points[n-1]
    const dx=p[0]-q[0],dz=p[1]-q[1],length=Math.hypot(dx,dz)
    for(const offset of [-4.55,-3.95,-2,0,2,3.95,4.55]){
      const y=ground(x+offset*dz/length,z-offset*dx/length)
      assert.ok(y<line.heights[n],'Exposed terrain near '+x+', '+z)
    }
  }
})

test('120 Hz single-track model climbs and descends every wet hairpin',()=>{
  const scene=new THREE.Scene(),land=createLandscape(scene,seed,3)
  const route=pass(grade),{distance,points}=route
  const start=mountainStart(seed)
  land.update(start.x,start.z)
  assert.ok(scene.getObjectByName('Pass guardrail'))
  assert.equal(land.region(start.x,start.z),'Mountain pass')
  assert.equal(land.ground(start.x,start.z),start.height)
  assert.ok(!land.blocked(start.x,start.z,.55))
  const bike=Object.assign(createBike(),route.pose(4))
  const controls={land,wetness:.68,assist:0}
  let next=0,tick=0,peak=0,metres=0,error=0,gradeMin=0,gradeMax=0
  for(;tick<250000;tick++){
    if(tick%120===0){
      land.update(bike.x,bike.z,Math.round(bike.x/512)*512,Math.round(bike.z/512)*512,{eco:true})
    }
    if(tick%12===0){
      const p=route.project(bike.x,bike.z,5.5)
      assert.ok(p&&!land.blocked(bike.x,bike.z,.55))
      if(p.station>distance.at(-1)-10)break
      while(distance[next]<p.station+7.5)next++
      const dx=points[next][0]-bike.x,dz=points[next][1]-bike.z
      const curve=2*bike.speed**2*(dz*Math.sin(bike.yaw)-dx*Math.cos(bike.yaw))/(dx**2+dz**2)
      controls.turn=Math.max(-1,Math.min(1,curve/7.2))
      const arc=land.passAhead(bike.x,bike.z,bike.yaw,85)
      const target=arc?Math.min(14,Math.sqrt(Math.min(33,arc.radius)*3.94+Math.max(0,arc.distance-9)*5.7)):14
      controls.throttle=Math.max(0,Math.min(1,.106+.44*(target-bike.speed)+1.22*bike.grade))
      controls.brake=Math.max(0,Math.min(.6,.34*(bike.speed-target-.33)))
      error=Math.max(error,p.d)
      peak=Math.max(peak,bike.height)
    }
    stepBike(bike,controls,STEP)
    gradeMin=Math.min(gradeMin,bike.grade)
    gradeMax=Math.max(gradeMax,bike.grade)
    assert.ok(bike.asphalt&&Math.abs(bike.grade)<.14)
    metres+=bike.speed*STEP
  }
  console.log({tick,metres,peak,error,gradeMin,gradeMax})
  assert.ok(tick<250000&&metres>20000&&peak>917&&bike.height<5&&error<1.4)
  land.dispose()
})

test('mobile foliage LOD, lane clearance and canopy culling on the first 2 km',()=>{
  const scene=new THREE.Scene(),land=createLandscape(scene,seed),roads=createRoads(seed)
  const foliage=(x,z,eco)=>{
    const ox=Math.round(x/512)*512,oz=Math.round(z/512)*512
    for(let n=0;n<6;n++)land.update(x,z,ox,oz,{eco})
    let triangles=0
    const trees=new Set()
    scene.traverseVisible(m=>{
      const state=m.userData.plant
      if(!state)return
      triangles+=m.geometry.index.count/3*m.count
      const a=m.instanceMatrix.array
      for(let i=0;i<m.count;i++){
        const tx=m.parent.position.x+ox+a[16*i+12],tz=m.parent.position.z+oz+a[16*i+14]
        if(state.tree){
          const id=tx+':'+tz
          assert.ok(!trees.has(id),'The same trunk was drawn twice')
          trees.add(id)
        }
        if(state.edge)continue
        assert.ok(land.roadDistance(tx,tz)>4.5,'A plant root entered the road')
      }
    })
    assert.ok(trees.size>10)
    return triangles
  }
  for(let k=0;k<=7;k++){
    const [x,z]=roads.edge(0,-k,false).points[k?30:44]
    const detail=foliage(x,z,false),eco=foliage(x,z,true)
    assert.ok(eco<.85*detail)
  }
  land.dispose()
})

test('the first bend leaves open sight lines and a clean verge around the café',()=>{
  const {plan,plants}=prepare(seed,2,0,0)
  const old=createRoads(seed,1).plan(0,0)
  assert.deepEqual(plan.owned[0].points,old.owned[0].points)
  assert.deepEqual([plan.place.x,plan.place.z],[old.place.x,old.place.z])
  assert.ok(plants.tea.length>20)
  for(const [px,,pz] of plants.tea){
    const x=px+plan.cx,z=pz+plan.cz
    if(z< -50||z>9)continue
    assert.ok(Math.abs(x)>16,'Tea should clear the opening approach')
  }
  assert.ok(plants.fern.length>0)
})

// This walks the generated graph, not timed physics or a WebGL render loop.
// Northing is a lower bound on route length, even on the straightest possible ride.
test('40,320 continuous km of northing at the speed ceiling exceeds 240 hours', () => {
  const roads=createRoads(seed,1);
  let first, last, count=0;
  for(let row=-70000;row<70000;row++) {
    const points=roads.edge(0,row,false).points;
    if(last) {
      if(points[0][0]!==last[0]||points[0][1]!==last[1])
        assert.fail('Detached at row '+row);
    } else first=points[0];
    for(let k=1;k<points.length;k++){
      if(!Number.isFinite(points[k][0]+points[k][1]) || points[k][1]<=points[k-1][1])
        assert.fail('Nonfinite or folded link at row '+row);
      count++;
    }
    last=points.at(-1);
  }
  const metres=last[1]-first[1];
  assert.equal(count,13440000);
  assert.ok(metres>=40000000);
  assert.ok(metres/MAX_SPEED>10*24*3600);
});

test('both approaches regenerate shared junctions and intermittent cross-links', () => {
  const a=createRoads(seed), b=createRoads(seed);
  for(const i of [-180000,-19,0,25,180000]) {
    for(const j of [180000,4,0,-37,-180000]) {
      const plan=a.plan(i,j);
      assert.deepEqual(plan.owned,b.plan(i,j).owned);
      assert.deepEqual(plan.place,b.plan(i,j).place);
      const south=a.edge(i,j,false);
      assert.deepEqual(south.points.at(-1),a.edge(i,j+1,false).points[0]);
      const east=a.edge(i,j,true);
      if(east){
        assert.deepEqual(east.points[0],south.points[0]);
        assert.deepEqual(east.points.at(-1),a.edge(i+1,j,false).points[0]);
      }
      assert.ok(east||a.edge(i,j+1,true)||a.edge(i,j+2,true));
    }
  }
  assert.notDeepEqual(a.edge(1,1,false).points,createRoads(seed+1).edge(1,1,false).points);
});

test('streaming and rebasing preserve local geometry after signed 42,000 km jumps', () => {
  const scene=new THREE.Scene();
  const land=createLandscape(scene,seed);
  land.update(0,0);
  assert.equal(land.roadDistance(0,0),0);
  const size=scene.children.length;
  const cafe=land.stops().find(p=>p.kind==='cafe'&&Math.hypot(p.x,p.z)<55);
  assert.ok(cafe && cafe.x<0 && cafe.z<0);
  assert.ok(land.roadDistance(cafe.x,cafe.z)>7.5);
  const start=[land.ground(18,72),land.ground(-44,-23)];
  for(const [x,z] of [[42000000,-42000000],[-42000000,42000000],[0,0]]) {
    const ox=Math.floor(x/512)*512, oz=Math.floor(z/512)*512;
    land.update(x,z,ox,oz);
    const points=land.nearbyPaths().flat();
    assert.equal(scene.children.length,size);
    const nearby=points.filter(p=>Math.hypot(p[0]-x,p[1]-z)<210);
    assert.ok(nearby.length>10);
    for(const [a,b] of nearby) {
      assert.ok(land.roadDistance(a,b)<1e-6);
      assert.ok(Number.isFinite(land.ground(a,b)));
    }
    // The two independently built terrain meshes on either side of a seam
    // must agree without rounding in the rebased frame.
    const borders=new Map();
    let matches=0;
    for(const plot of scene.children) {
      const grid=plot.getObjectByName('Hills')?.geometry.attributes.position;
      if(!grid) continue;
      for(let n=0;n<grid.count;n++) {
        const dx=grid.getX(n),dz=grid.getZ(n);
        if(Math.max(Math.abs(dx),Math.abs(dz))!==144) continue;
        const tag=[plot.position.x+dx,plot.position.z+dz].join(':');
        if(borders.has(tag)) {
          assert.equal(grid.getY(n),borders.get(tag));
          matches++;
        } else borders.set(tag,grid.getY(n));
      }
    }
    assert.ok(matches>1900);
    const previous=scene.children.map(o=>[o.position.x,o.position.z]);
    const y=land.ground(x,z), d=land.roadDistance(x,z);
    land.update(x,z,ox+512,oz-512);
    scene.children.forEach((o,k)=>{
      assert.equal(o.position.x,previous[k][0]-512);
      assert.equal(o.position.z,previous[k][1]+512);
    });
    assert.equal(land.ground(x,z),y);
    assert.equal(land.roadDistance(x,z),d);
  }
  assert.deepEqual(land.stops().find(s=>s.id===cafe.id),cafe);
  assert.deepEqual([land.ground(18,72),land.ground(-44,-23)],start);
  // In ordinary motion the outside strip is queued and filled over a few frames.
  for (const z of [-279,-575,-854,-575,-279,0]) {
    for(let frame=0;frame<6;frame++) {
      land.update(0,z);
      assert.ok(scene.children.length<=size);
    }
    assert.equal(scene.children.length,size);
  }
  assert.deepEqual(land.stops().find(s=>s.id===cafe.id),cafe);
  land.dispose();
  assert.equal(scene.children.length,0);
});

for(const [di,dj] of [[1,0],[-1,0],[0,1],[0,-1]]) test('outbound from spawn '+di+','+dj,()=>{
  const roads=createRoads(seed,2),start=roads.edge(0,0,false).points
  let k=dj===1?1:0,last=start[dj===1?96:0],length=0
  assert.ok(Math.hypot(...start[44])===0)
  const dir=dj===1?1:-1
  for(let n=44;n!==(dj===1?96:0);n+=dir)length+=Math.hypot(start[n+dir][0]-start[n][0],start[n+dir][1]-start[n][1])
  const target=Math.max(40000000,MAX_SPEED*864000)
  while(di*last[0]+dj*last[1]<target){
    const {points}=roads.edge(k*di+Math.min(0,di),k*dj+Math.min(0,dj),!!di)
    if(di+dj<0)points.reverse()
    assert.deepEqual(points[0],last)
    for(let n=1;n<points.length;n++){const [x,z]=points[n];length+=Math.hypot(x-last[0],z-last[1]);last=points[n]}
    assert.ok(++k<150000)
  }
  assert.ok(Number.isFinite(length)&&length>=target)
  console.log({di,dj,last,length})
})
test('bridge deck and footpath support independent contact heights',()=>{
  const land=createLandscape(new THREE.Scene(),247,2)
  land.update(0,0)
  const [x,z]=createRoads(seed,2).edge(0,0,true).points.find(p=>p[0]>=108)
  const up=land.surface(x,z),down=land.surface(x,z,up.height-5)
  assert.ok(up.height-down.height>5&&!down.asphalt&&up.asphalt)
  assert.equal(down.surfaceId,'trail')
  assert.equal(up.surfaceId,'bridge')
  land.dispose()
})

test('shared inlet terrain, worker transfer, lighthouse trail and waterfall',()=>{
  const scene=new THREE.Scene(),land=createLandscape(scene,247,2)
  land.update(1296,12,1024,0)
  assert.ok(scene.getObjectByName('Headland light'))
  assert.ok(land.blocked(1296,12,.3)&&land.blocked(1344,12,.3))
  for(let x=1348;x<=1413;x++)assert.ok(!land.blocked(x,12,.26))
  land.update(-144,-852,-512,-1024)
  assert.ok(land.cascade(-144,-852)>.8)
  assert.ok(scene.getObjectByName('Cascade')&&land.blocked(-144,-852,.26))
  land.dispose()
  assert.equal(scene.children.length,0)
  for(const [i,j] of [[4,0],[-1,-3],[0,0]]){
    const a=structuredClone(prepare(247,2,i,j)),b=prepare(247,2,i+1,j)
    for(let k=0;k<49;k++)assert.ok(Math.abs(a.field.heights[49*k+48]-b.field.heights[49*k])<.002)
  }
})

test('two fifty-tile returns reclaim landscape buffers',()=>{
  const scene=new THREE.Scene(),land=createLandscape(scene,247),visit=hospitality(scene,land,{hour:7,places:{}})
  const seen=new WeakSet(),laps=[]
  let made=0,freed=0,peak=0
  for(let k=0;k<=200;k++){
    const z=-288*(50-Math.abs(k%100-50)),oz=Math.round(z/512)*512
    for(let i=0;i<6;i++){land.update(0,z,0,oz);visit({x:0,z},0,oz,k,{})}
    assert.equal(land.stats().tiles,25)
    const geo=new Set();let bytes=0,meshes=0
    scene.traverse(m=>{
      if(!m.isMesh)return
      meshes++
      if(!geo.has(m.geometry)){
        geo.add(m.geometry)
        for(const a of [...Object.values(m.geometry.attributes),m.geometry.index])bytes+=a?.array.byteLength??0
      }
      bytes+=(m.instanceMatrix?.array.byteLength??0)+(m.instanceColor?.array.byteLength??0)
      if(m.parent===scene||m.parent.name.startsWith('Plot ')){
        const r=m.isInstancedMesh?m:m.geometry
        if(!seen.has(r)){seen.add(r);made++;r.addEventListener('dispose',()=>freed++)}
      }
    })
    peak=Math.max(peak,bytes)
    if(!(k%100))laps.push([meshes,geo.size,bytes,made-freed])
  }
  assert.deepEqual(laps[1],laps[2]);visit.dispose();land.dispose()
  console.log({laps,peak,made,freed});assert.equal(made,freed)
  assert.equal(scene.children.length+land.stops().length+land.nearbyPaths().length,0)
})

test('hillside arcades, oncoming coach and high plateau rotate in with the stream',()=>{
  const scene=new THREE.Scene(),land=createLandscape(scene,247,2)
  land.update(-846,-67,-1024,0,{time:1})
  assert.ok(scene.getObjectByName('District'))
  const bus=scene.getObjectByName('Hill service')
  assert.ok(bus.visible&&land.blocked(bus.position.x-1024,bus.position.z,.1))
  const z=bus.position.z
  land.update(-846,-67,-1024,0,{time:1.1})
  assert.ok(bus.position.z>z)
  land.update(-1735,-43,-1536,0,{time:2})
  assert.ok(!bus.visible&&scene.getObjectByName('Rotor'))
  land.dispose()
})
