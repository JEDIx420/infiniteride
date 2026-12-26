import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../web/vendor/three.module.js';
import {createLandscape, createRoads} from '../web/landscape.js';
import {MAX_SPEED} from '../web/dynamics.js';

const seed=247;

// This walks the generated graph, not timed physics or a WebGL render loop.
// Northing is a lower bound on route length, even on the straightest possible ride.
test('40,320 continuous km of northing at the speed ceiling exceeds 240 hours', () => {
  const roads=createRoads(seed);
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
