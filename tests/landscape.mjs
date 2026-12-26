import {hospitality} from '../web/places.js'
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../web/vendor/three.module.js';
import {createLandscape, prepare, createRoads} from '../web/landscape.js';
import {MAX_SPEED} from '../web/dynamics.js';

const seed=247;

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
