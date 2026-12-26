import test from 'node:test'
import assert from 'node:assert/strict'
import {guitar} from '../web/instrument.js'
import {Soundscape} from '../web/audio.js'

test('every cached open string stays in tune, sustains then falls silent at both common sample rates',()=>{
  const audio=new Soundscape()
  for(const sampleRate of [44100,48000]){
    audio.ctx={sampleRate,createBuffer(channels,n){
      assert.equal(channels,1)
      const data=new Float32Array(n)
      return {getChannelData:()=>data}
    }}
    for(const midi of [40,45,50,55,59,64]){
      const data=audio.sample(midi).getChannelData(0)
      const period=sampleRate/(440*2**((midi-69)/12)),n=Math.round(period)
      // Locate the period with a parabolic fit to the waveform difference
      // after the initial pick noise has died away.
      function difference(offset){
        let sum=0
        for(let i=sampleRate/2;i<sampleRate*.8;i++)sum+=(data[i]-data[i-offset])**2
        return sum
      }
      const a=difference(n-1),b=difference(n),c=difference(n+1)
      const measured=n+.5*(a-c)/(a+c-2*b)
      assert.ok(Math.abs(1200*Math.log2(period/measured))<.5,'within half a cent')
      function rms(time){
        let sum=0
        for(let i=0;i<sampleRate/10;i++)sum+=data[Math.round(sampleRate*time)+i]**2
        return Math.sqrt(sum*10/sampleRate)
      }
      assert.ok(rms(.35)>.1 && rms(3)<.08)
      assert.ok(data.every(value=>Math.abs(value)<=1))
      assert.equal(Math.abs(data.at(-1)),0)
    }
  }
})

test('reversing a stroke damps ringing and future voices before exit',()=>{
  const audio=new Soundscape(),sources=[]
  const param=()=>({
    setValueAtTime(v,t){this.initial=[v,t]},
    linearRampToValueAtTime(v,t){this.peak=[v,t]},
    setTargetAtTime(v,t,rate){this.target=[v,t,rate]},
    cancelScheduledValues(t){this.cancel=t}
  })
  const connect=next=>next
  audio.ctx={currentTime:2,state:'running',
    createGain:()=>({gain:param(),connect}),
    createBiquadFilter:()=>({frequency:param(),gain:param(),Q:param(),connect}),
    createBufferSource(){
      const node={connect,playbackRate:param(),start(t){this.startTime=t},stop(t){this.stopTime=t}}
      sources.push(node)
      return node
    }}
  audio.samples=['cached']
  const voices=audio.voices[0]
  assert.equal(audio.pluck(0,40,0,.5),2)
  const [first]=voices
  audio.ctx.currentTime=2.01
  audio.pluck(0,52,.1,1)
  const pending=[...voices][1]
  assert.equal(sources[1].playbackRate.target[0],2)
  assert.ok(pending.gain.peak[0]>first.gain.peak[0]*2)
  audio.ctx.currentTime=2.04
  audio.pluck(0,40,0,1,true)
  assert.equal(first.gain.cancel,2.04)
  assert.equal(sources[1].stopTime,2.04)
  assert.ok(sources[1].stopTime<sources[1].startTime)
  assert.ok([...voices][2].gain.target[2]<.04)
  audio.damp(0,2.06)
  for(const source of sources){
    assert.equal(source.buffer,'cached')
    assert.ok(source.stopTime<2.11)
    source.onended()
  }
  assert.equal(voices.size,0)
})

test('exhaust, tyre texture, gear impacts, indoor resonance and mute follow rider state',()=>{
  const audio=new Soundscape(),effects=[]
  const param=()=>({setTargetAtTime(value){assert.ok(Number.isFinite(value));this.value=value}})
  audio.ctx={currentTime:1}
  audio.effect=name=>effects.push(name)
  audio.master={gain:param()};audio.room=param()
  for(const id of ['exhaust','hiss','tread','valley'])audio.loops[id]={gain:param(),pitch:param(),cutoff:param()}
  const b={speed:12,rpm:6000,load:.85,lean:0,gear:1,slip:0,brake:0,asphalt:1}
  audio.update(b,true,false)
  const {exhaust,hiss,tread,valley}=audio.loops
  const dry=hiss.gain.value,smooth=tread.gain.value,open=audio.room.value,ambient=valley.gain.value
  assert.equal(exhaust.pitch.value,1)
  b.gear=2;b.rpm=4800;b.lean=.5
  audio.update(b,true,false,{wetness:1})
  assert.equal(exhaust.pitch.value,.8)
  assert.ok(hiss.gain.value>dry)
  b.gear=1;b.asphalt=0
  audio.update(b,true,false)
  assert.ok(tread.gain.value>smooth)
  b.load=0
  audio.update(b,true,false)
  audio.update(b,true,false)
  assert.deepEqual(effects,['shift','down','overrun'])
  audio.update(b,false,true,{mode:'guitar',venue:'cafe'})
  assert.equal(audio.master.gain.value,0)
  assert.equal(exhaust.gain.value+hiss.gain.value+tread.gain.value,0)
  assert.ok(audio.room.value>open && valley.gain.value<ambient)
})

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
