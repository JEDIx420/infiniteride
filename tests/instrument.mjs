import test from 'node:test'
import assert from 'node:assert/strict'
import {guitar} from '../web/instrument.js'
test('silent fingering, partial reverse, simultaneous touches, wheel inertia and clean exit',async()=>{
  const nodes={},el=()=>({append(){},after(){},setAttribute(){},style:{setProperty(){}},classList:{add(){},remove(){},toggle(){}},setPointerCapture(){},getBoundingClientRect:()=>({top:0,height:600})})
  globalThis.addEventListener=()=>{}
  globalThis.document={createElement:el,getElementById:id=>nodes[id]??=el(),addEventListener}
  const played=[],cues=[]
  const g=guitar({pluck(i,m,d){played.push(i);return performance.now()/1000+d}},(n,e)=>cues.push(e))
  g.reset();g.key('Digit2');g.key('KeyQ');assert.equal(played.length,0)
  g.key('ArrowUp',{shiftKey:true});g.key('Digit1');assert.deepEqual(played.splice(0),[5,4,3,2])
  assert.ok(cues[0].palm);assert.equal(cues[0].frets[0],-1)
  const pad=nodes.strings,touch=(id,i,act='move')=>pad['onpointer'+act]({pointerId:id,clientY:i*100+50,timeStamp:1})
  touch(1,0,'down');touch(1,5);touch(2,1,'down');touch(2,4);touch(1,3);touch(1,3,'cancel');touch(1,5)
  assert.deepEqual(played.splice(0),[0,1,2,3,4,5,1,2,3,4,4,3])
  for(const deltaY of [44,35,7,3,-34])pad.onwheel({deltaY,preventDefault(){}})
  assert.deepEqual(played,[0,1,2,3,4,5,5,4,3,2,1,0])
  g.stop();const count=cues.length
  await new Promise(r=>setTimeout(r,150));assert.equal(cues.length,count)
})

test('reversing a stroke cancels the replaced pending string before payout',async()=>{
  const fired=[]
  const g=guitar({pluck(i,m,d){return performance.now()/1000+d}},(n,e)=>fired.push(e.string))
  g.reset();g.key('ArrowDown')
  await new Promise(resolve=>setTimeout(resolve,12))
  g.key('ArrowUp')
  await new Promise(resolve=>setTimeout(resolve,170))
  assert.equal(fired.filter(i=>i===5).length,1)
  assert.ok(fired.length>=6&&fired.length<12)
  g.stop()
})
