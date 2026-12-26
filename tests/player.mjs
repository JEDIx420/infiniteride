import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from '../web/vendor/three.module.js'
import {createTourer} from '../web/tourer.js'
import {makeVenue} from '../web/venues.js'
import {Discoveries,work,sell} from '../web/journal.js'
import {createBike,stepBike,STEP} from '../web/dynamics.js'
import {createLandscape} from '../web/landscape.js'

test('one paid hour is optional and a print can only be paid once',()=>{
  const player={cash:18000,hour:23.5,workHours:0,shots:[{id:'image',sold:false}]}
  for(let i=0;i<7200;i++)work(player,STEP)
  assert.ok(Math.abs(player.cash-18750)<1e-6)
  assert.ok(Math.abs(player.hour-.5)<1e-6)
  assert.equal(sell(player,'image'),true)
  assert.equal(sell(player,'image'),false)
  assert.equal(sell(player,'missing'),false)
  assert.ok(Math.abs(player.cash-19000)<1e-6)
})
test('personal map keeps signed pages across eviction and merges late reads',async()=>{
  const pages=new Map()
  const query=async (key,data)=>{
    if(!data)return pages.get(key)
    pages.set(key,data)
    return key
  }
  const map=new Discoveries(query)
  assert.equal(map.knows(0,-43),false)
  map.observe(0,0)
  assert.equal(map.knows(0,-43),false)
  for(let i=-80;i<80;i++)map.observe(256*i,256*i)
  map.observe(42000000,-42000000)
  await Promise.resolve();map.flush();await Promise.resolve();map.flush()
  assert.ok(map.pages.size<=40)
  const back=new Discoveries(query)
  back.observe(70,70)
  back.knows(42000000,-42000000);back.knows(0,0)
  await Promise.resolve()
  assert.ok(back.knows(42000000,-42000000))
  assert.ok(back.knows(0,0)&&back.knows(70,70))
  assert.equal(back.knows(0,-43),false)
})
test('a stopped rider can reach B-Side from the opening road',()=>{
  const scene=new THREE.Scene(),land=createLandscape(scene,247)
  const b=createBike()
  land.update(0,0)
  const cafe=land.stops().find(p=>p.kind==='cafe'&&Math.hypot(p.x,p.z)<60)
  for(let i=0;i<120*7;i++){
    const grade=(land.ground(0,b.z-.68)-land.ground(0,b.z+.68))/1.36
    stepBike(b,{grade,asphalt:land.roadDistance(0,b.z)<4.2, throttle:i<390?1:0, brake:i>=390?1:0})
  }
  assert.equal(b.speed,0)
  assert.ok(Math.hypot(cafe.x+1.48,cafe.z-b.z)<6)
  land.dispose()
})
test('rider pose states remain finite and five venues contain meshes',()=>{
  const model=createTourer()
  const scene=new THREE.Scene()
  scene.add(model.bike,model.rider)
  for(const kind of ['cafe','coffee','view','lodge','fuel']) {
    const venue=makeVenue(kind)
    assert.ok(new THREE.Box3().setFromObject(venue).getSize(new THREE.Vector3()).length()>4)
  }
  for(let i=0;i<250;i++){
    model.pose({time:i/60,lean:.63*Math.sin(i/60),speed:i<60?16:0,walking:i>=60,
      playing:i>=120&&i<180,working:i>=180,stride:1.4,pluck:.68})
    scene.updateMatrixWorld()
    scene.traverseVisible(child=>assert.ok(child.matrixWorld.elements.every(Number.isFinite)))
  }
})

test('suspension preserves wheel contact and boot clearance',()=>{
  const {bike,rider,pose}=createTourer(),v=new THREE.Vector3()
  function low(obj){
    let h=Infinity
    obj.traverseVisible(m=>{
      const a=m.geometry?.attributes.position
      if(a)for(let i=0;i<a.count;i++)h=Math.min(h,v.fromBufferAttribute(a,i).applyMatrix4(m.matrixWorld).y)
    })
    return h
  }
  for(const [frontTravel,rearTravel] of [[0,0],[.045,-.019],[-.02,.035],[.089,-.044]])for(let j=-70;j<=70;j++){
    pose({speed:20,lean:j/100,steer:j/1000,time:j/60,frontTravel,rearTravel})
    bike.updateMatrixWorld();rider.updateMatrixWorld()
    for(const side of ['Front','Rear'])assert.ok(Math.abs(low(bike.getObjectByName(side+' wheel')))<.002)
    for(const side of ['Left','Right'])assert.ok(low(rider.getObjectByName(side+' boot'))>.065)
  }
})

test('both mounting sides clear the saddle with a planted boot and finite sockets',()=>{
  const {rider,bike,pose,sockets}=createTourer(),v=new THREE.Vector3()
  assert.equal(Object.keys(sockets).length,19)
  for(const bootSide of [-1,1])for(const reverse of [false,true])for(let i=0;i<=120;i++){
    const off=reverse?1-i/120:i/120,side=bootSide*.405*THREE.MathUtils.smoothstep(off,.08,.56)
    const step=THREE.MathUtils.smoothstep(off,.53,1)
    pose({walking:!reverse,off,side,step,bootSide})
    rider.position.x=THREE.MathUtils.lerp(side,bootSide*1.48,step)
    rider.updateMatrixWorld();bike.updateMatrixWorld()
    for(const socket of Object.values(sockets))assert.ok(socket.matrixWorld.elements.every(Number.isFinite))
    rider.getObjectByName(bootSide===1?'Left boot':'Right boot').getWorldPosition(v)
    if(Math.abs(v.x)<.18)assert.ok(v.y>=.91)
    for(const limb of ['Left ','Right ']){
      assert.ok(rider.getObjectByName(limb+'thigh').scale.y<.448)
      assert.ok(rider.getObjectByName(limb+'sleeve').scale.y<.319)
    }
  }
})
