// All sounds are player-triggered. Frets are low E through high E. -1 mutes a string.
const shapes = {
  G:[3,2,0,0,0,3], D:[-1,-1,0,2,3,2], Em:[0,2,2,0,0,0],
  C:[-1,3,2,0,1,0], Am:[-1,0,2,2,1,0], Fmaj7:[-1,-1,3,2,1,0]
}
const names=Object.keys(shapes), open=[40,45,50,55,59,64]
const $=id=>document.getElementById(id)
export function guitar(audio,accent) {
  let shape,notes=0,active=false,capo=0,drop=false,palm=false,harm=false,rebind=-1
  const picks=['KeyQ','KeyW','KeyE','KeyR','KeyT','KeyY'],timers=new Set()
  const clock=()=>audio.ctx?.currentTime??performance.now()/1000
  function later(fn,ms){const id=setTimeout(()=>{timers.delete(id);fn()},ms);timers.add(id)}
  const tools=document.createElement('div');tools.id='tuning';$('strum').after(tools)
  function option(title,toggle){
    const b=document.createElement('button');b.textContent=title;b.onclick=()=>toggle(b);tools.append(b);return b
  }
  option('Palm',b=>b.setAttribute('aria-pressed',palm=!palm))
  option('Harmonic',b=>b.setAttribute('aria-pressed',harm=!harm))
  option('Capo 0',b=>b.textContent='Capo '+(capo=(capo+1)%8))
  option('Standard',b=>b.textContent=(drop=!drop)?'Drop D':'Standard')
  const remap=option('Keys',b=>{rebind=rebind<0?0:-1;b.textContent=rebind<0?'Keys':'Pick 1…'})
  const chords=names.map((name,i)=>{
    const b=document.createElement('button')
    b.textContent=name; b.title=(i+1)+' · '+name
    b.onpointerdown=()=>choose(i)
    b.onclick=()=>choose(i)
    $('chords').append(b)
    return b
  })
  let tapping=false
  $('picks').onclick=()=>{
    tapping=!tapping
    $('guitar').classList.toggle('taps',tapping)
    $('picks').setAttribute('aria-pressed',tapping)
    $('picks').textContent=tapping?'Sweep':'Tap'
  }
  const scheduled=[]
  const strings=open.map((note,i)=>{
    const d=document.createElement('button')
    d.setAttribute('aria-label','Pick string '+(i+1));d.onclick=e=>{if(tapping||!e.detail)play(i)}
    d.className='string'; d.style.setProperty('--weight',(3.3-.44*i)+'px')
    $('strings').append(d)
    return d
  })
  function choose(i) {
    shape=shapes[names[i]]
    chords.forEach((b,j)=>{b.classList.toggle('current',i===j); b.setAttribute('aria-pressed',i===j)})
    strings.forEach((el,k)=>el.textContent=shape[k]<0?'×':'EADGBe'[k])
  }
  function play(i,delay=0,power=1,direction=1,source='key',mute=palm){
    if(!active||shape[i]<0)return
    const midi=open[i]+shape[i]+capo+(harm?12:0)-(drop&&i===0?2:0)
    const time=audio.pluck(i,midi,delay,power,mute)
    const event={string:i,fret:shape[i],frets:shape.slice(),midi,time,direction,source,velocity:power,palm:mute}
    const old=scheduled[i]
    if(old&&old.time>time&&old.time>clock())old.cancelled=true
    scheduled[i]=event
    function cue(){
      if(!active||event.cancelled)return
      if(clock()+.002<time)return later(cue,(time-clock())*1000)
      const el=strings[i];el.classList.add('hit');later(()=>el.classList.remove('hit'),120)
      accent(++notes,event)
    }
    cue()
  }
  function sweep(dir,source='tap',mute=palm,gap=.023){
    for(let j=0;j<6;j++)play(dir>0?j:5-j,gap*j,1-j*.056,dir,source,mute)
  }
  $('down').onclick=()=>sweep(1)
  $('up').onclick=()=>sweep(-1)
  const fingers=new Map(), pad=$('strings')
  function touch(e) {
    const r=pad.getBoundingClientRect()
    const end=Math.min(5,Math.max(0,Math.floor((e.clientY-r.top)*6/r.height)))
    const prior=fingers.get(e.pointerId),begin=prior?.string
    const source=e.pointerType||'touch'
    if(begin===undefined)play(end,0,.85,1,source)
    else if(end!==begin){
      const dir=Math.sign(end-begin)
      const rate=Math.abs(end-begin)/Math.max(1,e.timeStamp-prior.t)
      for(let i=begin+dir;i!==end+dir;i+=dir)play(i,.005*(Math.abs(i-begin)-1),Math.min(1,.46+rate*7),dir,source)
    }
    fingers.set(e.pointerId,{string:end,t:e.timeStamp})
  }
  pad.onpointerdown=e=>{if(tapping)return;pad.setPointerCapture(e.pointerId);touch(e)}
  pad.onpointermove=e=>{if(fingers.has(e.pointerId))touch(e)}
  pad.onpointerup=pad.onpointercancel=pad.onlostpointercapture=e=>fingers.delete(e.pointerId)
  let lastWheel=-Infinity,direction=0
  pad.onwheel=e=>{
    if(e.ctrlKey||e.metaKey||!e.deltaY)return
    e.preventDefault()
    const dy=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?pad.clientHeight:1)
    const now=performance.now(),dir=Math.sign(dy),fresh=now-lastWheel>140||dir!==direction
    lastWheel=now;direction=dir
    if(fresh&&Math.abs(dy)>=1)sweep(dir,'wheel',palm,Math.max(.009,.032-Math.abs(dy)*.00025))
  }
  function silence(){
    fingers.clear();scheduled.length=0;timers.forEach(clearTimeout);timers.clear();lastWheel=-Infinity
    strings.forEach((el,i)=>{el.classList.remove('hit');audio.damp?.(i,clock())})
    rebind=-1;remap.textContent='Keys'
  }
  addEventListener('blur',silence);addEventListener('orientationchange',silence)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)silence()})
  choose(0)
  return {
    reset(){silence();active=true;notes=0},
    resume(){silence();active=true},
    stop(){active=false;silence()},
    key(code,e={}) {
      if(!active||e.repeat)return
      if(rebind>=0){
        if(!/^Key[A-Z]$/.test(code)||code==='KeyG')return
        const old=picks.indexOf(code)
        if(old>=0)picks[old]=picks[rebind]
        picks[rebind++]=code
        remap.textContent=rebind===6?'Keys':'Pick '+(rebind+1)+'…'
        if(rebind===6){rebind=-1;$('playHint').textContent=picks.map(k=>k.slice(3)).join(' · ')}
        return
      }
      const fret=Number(code.replace('Digit',''))-1
      if(fret>=0&&fret<6)choose(fret)
      const which=picks.indexOf(code),mute=palm||e.shiftKey
      if(which>=0)play(which,0,1,1,'key',mute)
      if(code==='ArrowDown'||code==='Space')sweep(1,'key',mute)
      if(code==='ArrowUp')sweep(-1,'key',mute)
    }
  }
}
