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

test('unpacking and packing follow one continuous path with a hinged fitted case',()=>{
  const {bike,rider,pose}=createTourer()
  const part=name=>rider.getObjectByName(name)
  const parts=['Full face helmet','Guitar case','Acoustic guitar','Left glove','Right glove',
    'Fretting hand','Picking hand','Left forearm','Right forearm','Left boot','Right boot'].map(part)
  const [helmet,bag,guitar]=parts,hinge=part('Case hinge')
  const low=obj=>new THREE.Box3().setFromObject(obj,true).min.y
  for(const seated of [false,true]){
    pose({walking:true})
    const walking=parts.map(obj=>obj.position.clone())
    const frames=[]
    for(const reverse of [false,true]){
      let prev
      for(let frame=0;frame<=204;frame++){
        const i=reverse?204-frame:frame,unpack=i/204
        pose({walking:true,playing:true,seated,unpack,frets:[3,2,0,0,0,3],time:0})
        rider.updateMatrixWorld()
        assert.ok(helmet.visible&&bag.visible&&!bike.getObjectByName('Helmet on seat').visible)
        assert.equal(guitar.visible,unpack>.5)
        assert.equal(part('Table').visible,false)
        const points=parts.map(obj=>obj.position.clone())
        for(const [j,p] of points.entries()){
          if(prev)assert.ok(p.distanceTo(prev[j])<.11,parts[j].name+' jumped at '+i)
          if(reverse)assert.ok(p.distanceTo(frames[i][j])<1e-7)
        }
        if(!reverse)frames.push(points)
        prev=points
        if(i===0)for(const j of [0,1,3,4,9,10])assert.ok(points[j].distanceTo(walking[j])<.001)
        if(i===27)assert.ok(helmet.position.y>1.83)
        if(i===80)assert.ok(Math.abs(low(helmet))<.004&&part('Fretting hand').visible)
        if(i===104){
          assert.equal(hinge.rotation.y,0)
          assert.ok(bag.position.distanceTo(guitar.position)<.025)
        }
        if(i===130)assert.ok(hinge.rotation.y>2.4)
        if(i===150)assert.ok(guitar.position.y>bag.position.y+.17)
        if(i>115)assert.ok(low(bag)>-.002)
        if(i===204){
          assert.equal(hinge.rotation.y,0)
          assert.ok(low(bag)<.008&&low(helmet)<.004)
          assert.ok(Math.abs(guitar.position.y-(seated?.754:1.071))<.002)
        }
      }
    }
  }
})

test('playing responds separately to fret choice, pick direction and string',()=>{
  const {pose,rider}=createTourer()
  const left=rider.getObjectByName('Fretting hand'),right=rider.getObjectByName('Picking hand')
  const start={walking:true,playing:true,pluck:1,pluckString:0,pluckDirection:1,frets:[3,2,0,0,0,3]}
  pose(start)
  const pick=right.position.clone(),grip=left.position.clone()
  const digit=left.getObjectByName('Finger 1').quaternion.clone()
  pose({...start,pluckString:5})
  assert.ok(right.position.distanceTo(pick)>.04)
  const high=right.position.clone()
  pose({...start,pluckString:5,pluckDirection:-1})
  assert.ok(right.position.distanceTo(high)>.06)
  assert.ok(left.position.distanceTo(grip)<1e-7)
  pose({...start,frets:[0,0,7,8,0,0]})
  assert.ok(left.position.distanceTo(grip)>.11)
  assert.ok(left.getObjectByName('Finger 1').quaternion.angleTo(digit)>.05)
})

test('alternate bike keeps the contact frame, loaded rack, plate and stowed helmet',()=>{
  const {pose,mounts,setMotorcycle,sockets}=createTourer()
  const {frame,frontWheel,rearWheel,luggage,stowed}=mounts
  const plate=frame.getObjectByName('Rear plate')
  const rack=new THREE.Box3().setFromObject(luggage,true)
  assert.ok(rack.max.x-rack.min.x<.9)
  const stock=[frame,frontWheel,rearWheel].flatMap(g=>g.children.filter(x=>x.isMesh))
  const imported=new THREE.Mesh(new THREE.SphereGeometry(.1))
  frame.add(imported)
  let calls=0,current
  pose({speed:8,time:.1})
  setMotorcycle((options,pivots)=>{
    assert.equal(pivots,mounts)
    current=options
    calls++
  })
  assert.equal(current.speed,8)
  assert.ok(stock.length>0&&stock.every(m=>!m.visible))
  assert.ok(plate.visible&&luggage.visible&&imported.visible)
  assert.equal(frontWheel.parent,sockets.frontAxle.parent)
  assert.equal(rearWheel.parent,sockets.rearAxle.parent)
  pose({walking:true,working:true,time:.15})
  assert.equal(calls,2)
  assert.ok(current.working&&stowed.visible)
  setMotorcycle(null)
  pose({time:.2})
  assert.equal(calls,2)
  assert.ok(stock.every(m=>m.visible))
})

test('the steering head anchors the grips as the front suspension compresses',()=>{
  const {mounts,sockets,pose,setMotorcycle}=createTourer()
  setMotorcycle(()=>{})
  const v=new THREE.Vector3()
  for(const steer of [-1,0,1])for(const frontTravel of [-.035,0,.065]){
    pose({steer,frontTravel})
    const {fork}=mounts
    v.copy(sockets.leftGrip.position).lerp(sockets.rightGrip.position,.5).applyQuaternion(fork.quaternion).add(fork.position)
    assert.ok(Math.abs(v.y-.937)<1e-6)
    assert.ok(Math.abs(v.x-.041*Math.sin(steer*.53))<1e-6)
    // The wheel centre also compensates for the change of pitch at contact.
    assert.ok(Math.abs(fork.position.y-.293-frontTravel)<.0004)
    assert.ok(Math.abs(sockets.leftGrip.position.distanceTo(sockets.rightGrip.position)-.604)<1e-6)
  }
})

test('face and panel maps have finite UV coordinates before loading either GLB',()=>{
  const {rider,mounts}=createTourer()
  const expected=new Set(['Portrait','Ballistic twill','Waxed canvas','Grained leather'])
  const mapped=new Set()
  for(const root of [rider,mounts.luggage])root.traverse(m=>{
    if(!expected.has(m.material?.name))return
    const {position,uv}=m.geometry.attributes
    assert.equal(uv.count,position.count)
    assert.ok(uv.array.every(Number.isFinite))
    if(m.material.name==='Portrait'){
      assert.ok(position.count>3000)
      assert.ok(uv.array.every(x=>x>=0&&x<=1))
    }
    mapped.add(m.material.name)
  })
  assert.deepEqual(mapped,expected)
})
