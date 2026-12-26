import { setup } from './scene.js'
import { createBike, stepBike, STEP } from './dynamics.js'
import { openStorage, profile, save, Discoveries, sell, work } from './journal.js'
import { Soundscape } from './audio.js'
import { guitar } from './instrument.js'
import { chart } from './map.js'

const $=id=>document.getElementById(id), hide=(id,flag=true)=>$(id).hidden=flag
const names={cafe:'B-Side',coffee:'Kaapi',lodge:'Cloud Rest',fuel:'Mile 9',view:'Blue Gap'}
const km=n=>n<1?Math.round(n*1000)+' m':n.toFixed(1)+' km', money=n=>'₹'+Math.floor(n).toLocaleString('en-IN')
const user=profile(), s={bike:createBike(),walk:{x:0,z:0,yaw:0},walking:false,mode:'intro',
  orbit:0,tilt:0,zoom:46,stride:0,pluck:0,braking:false}
const b=s.bike,w=s.walk
Object.assign(b,{x:user.x,z:user.z,yaw:user.yaw})
const here=()=>s.walking?w:b
const dist=(a,c)=>Math.hypot(a.x-c.x,a.z-c.z)
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
const keys=new Set(),held=new Map(), audio=new Soundscape()
let app, near, alertTime, last=performance.now(), accumulator=0, time=0, wageStart=0
let savedUrl='', lossShown=false, paid=false, hintsUntil=0, dragging=null
function notify(message){
  clearTimeout(alertTime)
  $('toast').textContent=message;$('toast').classList.add('on')
  alertTime=setTimeout(()=>$('toast').classList.remove('on'),2600)
}
function storageError(){
  if(!lossShown)notify('Storage unavailable. Your trip may stay in this tab only.')
  lossShown=true
}
const access=openStorage(storageError)
const log=new Discoveries(access,()=>{if(s.mode==='map')paintMap()})
function persist(){
  if(s.mode==='intro')return
  user.x=b.x;user.z=b.z;user.yaw=b.yaw
  log.flush()
  if(!save(user)) storageError()
}
function resetInput(){
  keys.clear();held.clear();dragging=null
  for(const button of document.querySelectorAll('.held'))button.classList.remove('held')
  s.stride=0;s.braking=false
}
function mode(next){
  if(savedUrl){URL.revokeObjectURL(savedUrl);savedUrl=''}
  resetInput();s.mode=next;document.body.dataset.mode=next
  s.orbit=0;s.tilt=0
  const roam=next==='roam'
  hide('intro',next!=='intro');hide('dash',!roam||s.walking);hide('foot',!roam||!s.walking)
  for(const id of ['tools','move','actions','prompt'])hide(id,!roam)
  hide('finder',next!=='camera');hide('guitar',next!=='guitar')
  hide('overlay',roam||['camera','guitar','intro'].includes(next))
  document.activeElement?.blur()
  if(roam){hintsUntil=time+7;hud()}
}
function panel(id,label,title,html){
  mode(id)
  $('label').textContent=label;$('heading').textContent=title;$('content').innerHTML=html
  $('panel').scrollTop=0
  $('close').focus({preventScroll:true})
}
function back(){
  if(s.mode==='work'){notify('Session paid  +'+money(user.cash-wageStart));persist()}
  if(s.mode==='intro')return
  mode('roam')
}
function pause(){
  persist()
  panel('pause',money(user.cash)+'  ·  '+km(user.km),'Take a break',`
    <div class="row"><span>Fuel  ${Math.ceil(user.fuel)}%</span><span>${user.shots.length} photo${user.shots.length===1?'':'s'} · ${user.gigs} gig${user.gigs===1?'':'s'}</span></div>
    <p>WASD or arrows to ride and turn. Space brakes. Hold S to back up. E parks or mounts. Drag the view to look around.</p>
    <p>Walk up to a stop and press F. Try C for camera, G for guitar or M for your map.</p>
    <button class="primary" id="resume">Resume</button>
    <button id="photos">View photos</button>
    <button id="mute">Sound · ${user.muted?'Off':'On'}</button>
    <button id="quality" ${app.renderer.isSoftware?'disabled':''}>Graphics · ${app.renderer.isSoftware?'CPU preview':user.quality}</button>
    ${s.walking?'<button id="recover">Walk back to bike</button>':''}
  `)
  $('resume').onclick=back
  $('mute').onclick=()=>{user.muted=!user.muted;audio.start(user.muted);pause()}
  $('quality').onclick=()=>{user.quality=({auto:'eco',eco:'high',high:'auto'})[user.quality];app.resize();pause()}
  $('photos').onclick=()=>album(false)
  if($('recover'))$('recover').onclick=()=>{s.walking=false;app.refresh(b);back()}
}
function paintMap(){
  if($('chart'))chart($('chart'),here(),b,s.walking,app.land,log,names)
}
function map(){
  panel('map','180 m radius  ·  North up','Field notes',`
    <canvas width="580" height="580" id="chart" aria-label="Visible roads in your area"></canvas>
    <p>Only the places you have passed appear here. ${s.walking?'Orange marks your parked bike.':''}</p>
    <div class="row"><span>${km(user.km)} ridden</span><span>${money(user.cash)}</span></div>`)
  paintMap()
}
function mount(){
  if(s.walking){
    if(dist(w,b)>3)return notify('Walk closer to your bike')
    s.walking=false
  }else{
    if(Math.abs(b.speed)>.45)return notify('Brake to a stop before parking')
    const spots=[-Math.PI/2,Math.PI/2,Math.PI,0].map(a=>({
      x:b.x+1.48*Math.sin(a-b.yaw),z:b.z-1.48*Math.cos(a-b.yaw),yaw:b.yaw
    }))
    const spot=spots.find(p=>!app.blocked(p.x,p.z,.32))
    if(!spot)return notify('Find more space to park')
    Object.assign(w,spot);s.walking=true
    b.speed=b.lean=b.rollRate=b.bar=b.throttle=b.steer=0
    persist()
  }
  back()
}
function camera(){
  if(!s.walking)return notify('Park with E or tap Park to take a photo')
  mode('camera')
}
const tempPhotos = new Map()
async function shutter(){
  const now=Date.now(),id='frame:'+now
  app.draw(s,0,time)
  audio.click()
  const blob=await new Promise(resolve=>$('scene').toBlob(resolve,'image/jpeg',.91))
  if(!blob) return notify('Could not capture this frame')
  const ok=await access(id,blob)
  if(!ok)tempPhotos.set(id,blob)
  user.shots.push({id, sold:false,km:user.km})
  persist()
  notify(ok?'Photograph saved to your album':'Photo kept in this tab only')
}
async function album(sales,index=user.shots.length-1) {
  const shot=user.shots[index]
  if(!shot)return panel('album','Photo journal','No photographs yet','<p>Walk off the road and press C to frame a shot.</p>')
  panel('album','Photo '+(index+1)+' of '+user.shots.length,km(shot.km),`
    <img id="print" alt="Your photograph"><a id="download" download="ride-${index+1}.jpg">Save image</a>
    <div class="row"><button id="prev" ${index===0?'disabled':''}>Previous</button>
    <button id="next" ${index===user.shots.length-1?'disabled':''}>Next</button></div>
    ${shot.sold?'<p>Print sold · ₹250</p>':sales?'<button class="primary" id="sell" disabled>Sell a print · ₹250</button>':'<p>Visit a café or lodge on foot to sell a print.</p>'}`)
  $('prev').onclick=()=>album(sales,index-1)
  $('next').onclick=()=>album(sales,index+1)
  const img=$('print'),blob=tempPhotos.get(shot.id)||await access(shot.id)
  if(!img.isConnected)return
  if(!blob){img.alt='Image unavailable in this browser';hide('download');return}
  img.src=savedUrl=URL.createObjectURL(blob);$('download').href=savedUrl
  if($('sell')){
    $('sell').disabled=false
    $('sell').onclick=()=>{if(sell(user,shot.id)){persist();notify('Print sold  +₹250');album(true,index)}}
  }
}
function paidVenue(){return near&&['cafe','coffee'].includes(near.kind)&&dist(near,w)<6}
const instrument=guitar(audio,notes=>{
  s.pluck=1
  if(!paid && notes>=18 && paidVenue()){
    paid=true;user.cash+=350;user.gigs++;persist()
    $('gig').textContent='The house paid ₹350'
    notify('Live set  +₹350')
  }
})
function perform(){
  if(!s.walking)return notify('Park first to unpack your guitar')
  mode('guitar');instrument.reset();paid=false
  $('gig').textContent=paidVenue()?'Live at '+names[near.kind]:'Acoustic · Free play'
}
function interact(){
  if(!near||!s.walking||dist(near,w)>=6)return notify('Walk up to the entrance')
  const kind=near.kind
  const cafe=paidVenue()
  const html=cafe?
    '<p>Choose a table. An hour of laptop work takes one minute here. Leave whenever you like.</p><button class="primary" id="work">Open laptop · ₹750 / hour</button><button id="gigHere">Play a set · ₹350</button><button id="sip">Order coffee · ₹60</button>':
    kind==='fuel'?'<p>Your tank is '+Math.ceil(user.fuel)+'% full. A touring pass covers every refill.</p><button id="refill">Top up for free</button>':
    kind==='lodge'?'<p>Stay for the night and set out again in the morning.</p><button id="sleep">Sleep until sunrise · ₹600</button>':
    '<p>Look back at the road you took to get here.</p><button id="shootHere">Frame a photograph</button>'
  panel('venue',money(user.cash),names[kind],html+(cafe||kind==='lodge'?'<button id="offer">Offer a photograph</button>':''))
  if($('work'))$('work').onclick=()=>{
    s.workplace=near;lastWork=performance.now()
    wageStart=user.cash
    panel('work','Billed by the minute','Laptop open',`
      <p>Working at ${names[kind]} · ₹750 per in-game hour</p>
      <div class="row"><strong id="wages">₹0 earned</strong><span id="minutes">0 min</span></div>
      <button id="finish" class="primary">Close laptop</button>`)
    $('finish').onclick=back
  }
  if($('gigHere'))$('gigHere').onclick=perform
  if($('offer'))$('offer').onclick=()=>album(true)
  if($('shootHere'))$('shootHere').onclick=camera
  if($('refill'))$('refill').onclick=()=>{user.fuel=100;notify('Full tank');persist();back()}
  function pay(fee,hour,text){
    const covered=user.cash<fee
    if(!covered)user.cash-=fee
    user.hour=hour;notify(covered?'Travel pass covered the bill':text);persist();back()
  }
  if($('sip'))$('sip').onclick=()=>pay(60,(user.hour+.5)%24,'Filter coffee · 30 minutes later')
  if($('sleep'))$('sleep').onclick=()=>pay(600,7.15,'A new morning at Cloud Rest')
}
function hud(){
  const p=here()
  near=app.land.stops().find(v=>dist(p,v)<19)
  const walking=s.walking, atDoor=walking&&near&&dist(p,near)<6
  $('region').textContent=near?names[near.kind]:'Western Ghats'
  const m=Math.floor(user.hour*60)
  $('clock').textContent=String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')+'  ·  '+km(user.km)
  $('speed').textContent=Math.round(Math.abs(b.speed)*3.6)
  $('gear').textContent=b.speed<0?'R':b.gear
  $('revs').style.strokeDasharray=(Math.min(b.rpm/10500,1)*71)+' 100'
  $('foot').textContent='Bike  ·  '+Math.round(dist(w,b))+' m'
  $('mount').textContent=walking?'Ride':'Park'
  $('go').textContent=walking?'Walk':'Ride';$('brake').textContent=walking?'Back':'Brake'
  hide('mount',walking?dist(w,b)>3:Math.abs(b.speed)>.45)
  hide('visit',!atDoor)
  if(atDoor)$('visit').textContent=names[near.kind]+'  ↗'
  $('prompt').textContent=atDoor?'F   Visit '+names[near.kind]:time>hintsUntil?'':walking?'WASD   Walk     ·     C   Camera     ·     G   Guitar':'WASD   Ride     ·     Space   Brake     ·     E   Park'
}

function begin(){
  audio.start(user.muted)
  mode('roam')
}
$('start').onclick=begin
$('close').onclick=$('putaway').onclick=$('pack').onclick=back
$('map').onclick=map;$('music').onclick=perform;$('photo').onclick=camera
$('pause').onclick=pause;$('mount').onclick=mount;$('visit').onclick=interact
$('shutter').onclick=shutter
$('zoom').onclick=()=>s.zoom=Math.max(18,s.zoom-5)
$('wide').onclick=()=>s.zoom=Math.min(78,s.zoom+5)
$('overlay').onclick=e=>{if(e.target===$('overlay'))back()}
addEventListener('keydown',e=>{
  const code=e.code
  if(e.metaKey||e.altKey||e.ctrlKey||!app)return
  if((code==='Space'||code==='Enter')&&e.target instanceof HTMLButtonElement)return
  if(code==='Tab')return
  if(code.startsWith('Arrow')||code==='Space')e.preventDefault()
  if(e.repeat)return
  if(s.mode==='intro'){if(code==='Enter'||code==='Space')begin();return}
  if(code==='Escape'){if(s.mode==='roam')pause();else back();return}
  if(s.mode==='guitar'){if(code==='KeyG')back();else instrument.key(code);return}
  if(s.mode==='camera'){
    if(code==='KeyC')back()
    else if(code==='Space'||code==='Enter')shutter()
    else keys.add(code)
    return
  }
  if(s.mode==='map'&&code==='KeyM'){back();return}
  if(s.mode!=='roam')return
  const action=({KeyE:mount,KeyG:perform,KeyC:camera,KeyM:map,KeyF:interact,KeyP:pause})[code]
  if(action)action();else keys.add(code)
})
addEventListener('keyup',e=>keys.delete(e.code))
for(const el of document.querySelectorAll('[data-key]')){
  el.onpointerdown=e=>{
    el.setPointerCapture(e.pointerId);held.set(e.pointerId,el.dataset.key);el.classList.add('held')
  }
  el.onpointerup=el.onpointercancel=el.onlostpointercapture=e=>{
    held.delete(e.pointerId);el.classList.remove('held')
  }
}
const scene=$('scene')
scene.onpointerdown=e=>{
  if(!['roam','camera','intro'].includes(s.mode))return
  scene.setPointerCapture(e.pointerId);dragging=[e.clientX,e.clientY,e.pointerId]
}
scene.onpointermove=e=>{
  if(!dragging||dragging[2]!==e.pointerId)return
  const photo=s.mode==='camera'
  s.orbit+=(e.clientX-dragging[0])*(photo?.004:.009)
  s.tilt=clamp(s.tilt+(e.clientY-dragging[1])*(photo?.004:.01),photo?-1.3:-.52,photo?1.3:2.3)
  dragging=[e.clientX,e.clientY,e.pointerId]
}
scene.onpointerup=scene.onpointercancel=scene.onlostpointercapture=()=>dragging=null
scene.onwheel=e=>{
  if(s.mode==='camera'){s.zoom=clamp(s.zoom+e.deltaY*.05,18,78);e.preventDefault()}
}
addEventListener('blur',()=>{resetInput();persist()})
document.addEventListener('visibilitychange',()=>{
  last=lastWork=performance.now();resetInput()
  if(document.hidden){persist();audio.ctx?.suspend()}
  else audio.ctx?.resume().catch(()=>{})
})
addEventListener('pagehide',persist)
const down=(...codes)=>codes.some(k=>keys.has(k)||[...held.values()].includes(k))
function physics(dt){
  const turn=+down('KeyA','ArrowLeft')-down('KeyD','ArrowRight')
  const forward=down('KeyW','ArrowUp'),reverse=down('KeyS','ArrowDown')
  if(s.mode==='camera'){
    s.orbit+=turn*dt*1.2;s.tilt=clamp(s.tilt+(+forward-+reverse)*dt,-1.28,1.28)
  }
  if(s.mode==='work'){
    $('wages').textContent=money(user.cash-wageStart)+' earned'
    $('minutes').textContent=Math.floor((user.cash-wageStart)/750*60)+' min'
  }
  if(s.mode!=='roam')return
  if(s.walking){
    w.yaw+=turn*2.24*dt
    s.stride=(+forward-+reverse)*(down('ShiftLeft','ShiftRight')?4.4:2.15)
    const x=w.x-Math.sin(w.yaw)*s.stride*dt,z=w.z-Math.cos(w.yaw)*s.stride*dt
    if(!app.blocked(x,z,.26)&&Math.hypot(x-b.x,z-b.z)>.64){w.x=x;w.z=z}
    else s.stride=0
    if(dragging===null&&s.stride!==0)s.orbit*=Math.exp(-dt*3)
  }else{
    const x=b.x,z=b.z, asphalt=app.land.roadDistance(x,z)<4.2
    const dx=Math.sin(b.yaw)*.68,dz=Math.cos(b.yaw)*.68
    const grade=(app.land.ground(x-dx,z-dz)-app.land.ground(x+dx,z+dz))/1.36
    s.braking=down('Space')||reverse
    stepBike(b,{turn,throttle:forward?1:0,brake:down('Space')?1:0,reverse,asphalt,grade},dt)
    if(app.blocked(b.x,b.z,.96)){b.x=x;b.z=z;b.speed=0}
    const kmStep=Math.hypot(b.x-x,b.z-z)/1000
    user.km+=kmStep;user.fuel-=kmStep/3.2
    if(user.fuel<=0){user.fuel=100;notify('Touring pass · Free roadside refill')}
    if(!dragging&&Math.abs(b.speed)>1){s.orbit*=Math.exp(-dt*4);s.tilt*=Math.exp(-dt*4)}
  }
  user.hour=(user.hour+dt/180)%24
  log.observe(here().x,here().z)
}
let lastHud=0,lastSave=0
function frame(now){
  const dt=Math.max(0,Math.min(.1,(now-last)/1000));last=now
  if(!document.hidden){
    time+=dt
    if(s.mode==='work')work(user,Math.max(0,Math.min(1,(now-lastWork)/1000)))
    accumulator+=dt
    while(accumulator>=STEP){physics(STEP);accumulator-=STEP}
    s.pluck*=Math.exp(-dt*10)
    if(now-lastHud>90){
      if(s.mode==='roam')hud()
      audio.update(b,!s.walking&&s.mode==='roam',user.muted||s.mode==='intro')
      lastHud=now
    }
    if(now-lastSave>4200){persist();lastSave=now}
    if(!app.renderer.isSoftware || frame.width!==innerWidth || frame.height!==innerHeight || s.mode==='roam' || s.mode==='camera' || s.mode==='guitar' ||
       s.mode==='work' || dragging || frame.mode!==s.mode || frame.orbit!==s.orbit)app.draw(s,dt,time)
    frame.width=innerWidth;frame.height=innerHeight;frame.mode=s.mode;frame.orbit=s.orbit
  }
  lastWork=now
  requestAnimationFrame(frame)
}
let lastWork=last
try{
  app=setup(scene,user)
  app.draw(s,0,0)
  log.observe(b.x,b.z)
  $('start').textContent=user.km>.01?'Continue ride':'Start riding'
  $('start').disabled=false
  if(app.renderer.isSoftware)$('error').textContent='CPU preview · Enable WebGL 2 for full detail.'
  requestAnimationFrame(frame)
}catch(error){
  console.error(error)
  $('start').textContent='Unable to start'
  $('error').textContent='Could not initialise the scene. '+error.message
}
