import test from 'node:test'
import assert from 'node:assert/strict'
import {newTrip,checked,profile,save,tripKey,work,sell,settle,Discoveries,mapKey} from '../web/journal.js'
const cafe={id:'247:0:0',kind:'cafe'},lodge={id:'247:0:1',kind:'lodge'}
test('active time and unique receipts survive checkpoints, including the exhibited print',()=>{
  let p=newTrip()
  for(let i=0;i<3600;i++){
    work(p,1/120,'desk')
    if(i%1200===0)p=checked(JSON.parse(JSON.stringify(p)))
  }
  assert.equal(p.cash,18375)
  p.receipts.desk.closed=true
  work(p,30,'desk')
  p.shots.push({id:'frame:1',sold:false,km:0})
  assert.ok(sell(p,'frame:1',cafe))
  assert.equal(sell(p,'frame:1',lodge),false)
  assert.equal(settle(p,'gig','gig',cafe,17),false)
  assert.ok(settle(p,'gig','gig',cafe,18))
  assert.equal(settle(p,'gig','gig',cafe,19),false)
  settle(p,'cup','coffee',cafe)
  settle(p,'room','sleep',lodge)
  const restored=checked(JSON.parse(JSON.stringify(p)))
  assert.equal(restored.cash,18315)
  assert.equal(restored.places[cafe.id].frame,'frame:1')
  assert.equal(restored.places[cafe.id].sets,1)
  assert.equal(restored.day,2)
})
test('no income required for lodging, coffee, or fuel',()=>{
  const p=newTrip()
  p.cash=p.fuel=0
  settle(p,'cup','coffee',cafe);settle(p,'room','sleep',lodge)
  settle(p,'tank','fuel',{id:'pump',kind:'fuel'})
  assert.equal(p.cash,0);assert.equal(p.fuel,100)
  assert.equal(p.day,2);assert.equal(p.hour,7.15)
})
test('blocked sight lines stay blank, failed writes survive retries and version changes',async()=>{
  let fail=true
  const store=new Map(), access=async(k,v)=>{
    if(!v)return store.get(k)
    if(!fail){store.set(k,v);return k}
  }
  const p=newTrip(),log=new Discoveries(access,()=>{},mapKey(p),(a,b,x)=>x<=4)
  log.observe(0,0)
  assert.equal(log.knows(12,0),false)
  assert.equal(await log.flush(true),false)
  fail=false
  assert.ok(await log.flush(true))
  const old=new Discoveries(access,()=>{},mapKey(newTrip(247,1)))
  old.knows(0,0);await Promise.resolve()
  assert.equal(old.knows(0,0),false)
})
test('migrate a study save without moving roads, recover from corrupted storage',()=>{
  const m=new Map()
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v)}})
  const key='infinite-ride:2:247'
  m.set(key,JSON.stringify({x:42e6,z:-42e6,yaw:0,cash:505}))
  const p=profile()
  assert.equal(p.generator,1);assert.equal(p.z,-42e6)
  assert.ok(m.has(key))
  p.cash=777;save(p)
  m.set(tripKey(p),'corrupt')
  assert.equal(profile().cash,505)
  assert.throws(()=>checked({...p,shots:[null]}))
  assert.throws(()=>checked({...p,weather:'<bad>'}))
  delete globalThis.localStorage
})

test('archive versions cannot alias other worlds or duplicate frame keys',async()=>{
  assert.throws(()=>checked(newTrip(123,1)))
  const p=newTrip()
  const photo={id:'frame:1',km:0,sold:false}
  assert.throws(()=>checked({...p,shots:[photo,photo]}))
  assert.throws(()=>checked({...p,shots:[{...photo,world:'other'}]}))
  const {reconcile}=await import('../web/journal.js')
  const prior={...p,revision:19}
  const late=async k=>k.endsWith(':backup')?prior:{revision:31}
  assert.deepEqual(await reconcile(p,late),prior)
  assert.deepEqual(await reconcile(p,async()=>newTrip(1138)),p)
})

test('field notes remember each host without exposing an unvisited stop',async()=>{
  const {identity,fieldNotes,entry}=await import('../web/roadbook.js')
  const p=newTrip(),one={id:'one',kind:'cafe',region:'Monsoon hills',x:0,z:-43}
  const two={...one,id:'two',region:'Laterite coast',x:1400}
  assert.notEqual(identity(one).title,identity(two).title)
  assert.deepEqual(fieldNotes(p),[])
  const memory=p.places.one={visits:0,sets:0,prints:0}
  entry(one,memory,p);p.day=2;entry(one,memory,p)
  assert.equal(fieldNotes(p).length,1)
  assert.match(fieldNotes(p)[0][1],/2 visits/)
  assert.equal(memory.firstDay,1)
})

test('mountain trips keep earlier generator positions, wallets and maps separate',async()=>{
  const journal=await import('../web/journal.js')
  const older=newTrip(247,2),current=newTrip(247)
  assert.equal(current.generator,3)
  assert.notEqual(mapKey(older),mapKey(current))
  const store=new Map()
  const read=async key=>store.get(key)
  const oldStorage=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)}})
  try{
    for(const [p,x] of [[older,714],[current,-381]]){
      p.x=x;p.z=-3300;p.revision=5;p.cash=17
      assert.ok(save(p))
      assert.deepEqual(profile(),p)
      const next={...p,revision:6,cash:25}
      const indexed=new Map([[tripKey(p),next]])
      assert.deepEqual(await journal.reconcile(p,async k=>indexed.get(k)),next)
    }
    assert.equal(checked(JSON.parse(await read(tripKey(older)))).x,714)
    assert.equal(checked(JSON.parse(await read(tripKey(current)))).x,-381)
  }finally{
    if(oldStorage)Object.defineProperty(globalThis,'localStorage',oldStorage)
    else delete globalThis.localStorage
  }
})
