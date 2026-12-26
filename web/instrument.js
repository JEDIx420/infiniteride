// All sounds are player-triggered. Frets are low E through high E. -1 mutes a string.
const shapes = {
  G:[3,2,0,0,0,3], D:[-1,-1,0,2,3,2], Em:[0,2,2,0,0,0],
  C:[-1,3,2,0,1,0], Am:[-1,0,2,2,1,0], Fmaj7:[-1,-1,3,2,1,0]
}
const names=Object.keys(shapes), open=[40,45,50,55,59,64]
const $=id=>document.getElementById(id)
export function guitar(audio,accent) {
  let shape, notes=0
  const chords=names.map((name,i)=>{
    const b=document.createElement('button')
    b.textContent=name; b.title=(i+1)+' · '+name
    b.onpointerdown=()=>choose(i)
    b.onclick=()=>choose(i)
    $('chords').append(b)
    return b
  })
  const strings=open.map((note,i)=>{
    const d=document.createElement('div')
    d.className='string'; d.style.setProperty('--weight',(3.3-.44*i)+'px')
    $('strings').append(d)
    return d
  })
  function choose(i) {
    shape=shapes[names[i]]
    chords.forEach((b,j)=>{b.classList.toggle('current',i===j); b.setAttribute('aria-pressed',i===j)})
    strings.forEach((el,k)=>el.textContent=shape[k]<0?'×':'EADGBe'[k])
  }
  function play(i, delay=0, power=1) {
    if(shape[i]<0)return
    audio.pluck(i,open[i]+shape[i],delay,power)
    const el=strings[i]
    setTimeout(()=>{el.classList.add('hit');setTimeout(()=>el.classList.remove('hit'),130)},delay*1000)
    accent(++notes)
  }
  function sweep(dir) {
    for(let j=0;j<6;j++)play(dir>0?j:5-j,.024*j,1-j*.056)
  }
  $('down').onclick=()=>sweep(1)
  $('up').onclick=()=>sweep(-1)
  const fingers=new Map(), pad=$('strings')
  function touch(e) {
    const r=pad.getBoundingClientRect()
    const end=Math.min(5,Math.max(0,Math.floor((e.clientY-r.top)*6/r.height)))
    const begin=fingers.get(e.pointerId)
    if(begin===undefined)play(end)
    else if(end!==begin){
      const dir=Math.sign(end-begin)
      for(let i=begin+dir;i!==end+dir;i+=dir)play(i,.009*(Math.abs(i-begin)-1))
    }
    fingers.set(e.pointerId,end)
  }
  pad.onpointerdown=e=>{pad.setPointerCapture(e.pointerId);touch(e)}
  pad.onpointermove=e=>{if(fingers.has(e.pointerId))touch(e)}
  pad.onpointerup=pad.onpointercancel=pad.onlostpointercapture=e=>fingers.delete(e.pointerId)
  let lastWheel=0
  pad.onwheel=e=>{
    e.preventDefault()
    if(performance.now()-lastWheel<165||Math.abs(e.deltaY)<1)return
    sweep(Math.sign(e.deltaY));lastWheel=performance.now()
  }
  choose(0)
  return {
    reset(){notes=0;fingers.clear()},
    key(code) {
      const fret=Number(code.replace('Digit',''))-1
      if(fret>=0 && fret<6)choose(fret)
      const which=['KeyQ','KeyW','KeyE','KeyR','KeyT','KeyY'].indexOf(code)
      if(which>=0)play(which)
      if(code==='ArrowDown'||code==='Space')sweep(1)
      if(code==='ArrowUp')sweep(-1)
    }
  }
}
