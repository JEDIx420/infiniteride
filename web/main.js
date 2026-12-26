import { setup } from './scene.js'
import { mountainStart } from './landscape.js'
import { createBike, stepBike, steeringInput, bendSpeed, STEP } from './dynamics.js'
import { openStorage, reconcile, frameKey, profile, save, Discoveries, sell, work, remember, settle, advance, tripKey, mapKey, checked, trips, newTrip } from './journal.js'
import { archive,restore } from './archive.js'
import { weather } from './atmosphere.js'
import {entry,fieldNotes} from './roadbook.js'
import { names,greeting,local } from './places.js'
import { Soundscape } from './audio.js'
import { guitar } from './instrument.js'
import { chart,preview } from './map.js'

const $=id=>document.getElementById(id),hide=(id,flag=true)=>$(id).hidden=flag
const km=n=>n<1?Math.round(n*1000)+' m':n.toFixed(1)+' km', money=n=>'₹'+n.toLocaleString('en-IN',{maximumFractionDigits:2})
const dist=(a,c)=>Math.hypot(a.x-c.x,a.z-c.z),clamp=(n,l,h)=>Math.max(l,Math.min(h,n))
const stamp=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)
const clock=h=>[Math.floor(h),Math.floor(h*60)%60].map(n=>String(n).padStart(2,'0')).join(':')
const scene=$('scene'),keys=new Set(),held=new Map(),presses=new Set(),audio=new Soundscape(),tempPhotos=new Map()
const pad={index:-1,ready:false,buttons:0,turn:0,gas:0,brake:0,reverse:false}
let bend=null,bendCheck=0
let app,near,alertTime,lossShown=false,last=performance.now(),accumulator=0,time=0,hintsUntil=0,dragging=null
let savedUrl='',capture=false,activityId='',wageStart=0,lastWork=0,finishAt=0,leaving=false,lost=false
let active=!document.hidden&&!$('game').hidden,lastSave=0,lastHud=0,sequence=0,recording=false,trace=[]
function notify(message){
  clearTimeout(alertTime)
  $('toast').textContent=message;$('toast').classList.add('on')
  alertTime=setTimeout(()=>$('toast').classList.remove('on'),3200)
}
function storageError(){
  if(!lossShown)notify('Storage unavailable. Export your photos before closing this tab.')
  lossShown=true
}
const access=openStorage(storageError)
const user=await reconcile(profile(notify),access)
user.assist=user.assist!==false
if(!user.revision&&matchMedia('(prefers-reduced-motion: reduce)').matches)user.reduced=true
for(const r of Object.values(user.receipts))if(r.type==='work')r.closed=true
const b=Object.assign(createBike(),{x:user.x,z:user.z,yaw:user.yaw,surfaceId:user.surfaceId,height:user.height})
const w={...user.walk}
const s={bike:b,walk:w,walking:user.walking,mode:'intro',orbit:0,tilt:0,zoom:46,ev:0,stride:0,pluck:0,braking:false,shelter:0,...weather(user)}
const here=()=>s.walking?w:b
async function photo(id){
  const blob=tempPhotos.get(id)||await access(frameKey(user,id))||await access(id)
  if(blob instanceof Blob)return blob
}
const log=new Discoveries(access,()=>{if(s.mode==='map')paintMap()},mapKey(user),(...args)=>app.visible(...args))
function persist(){
  if(s.mode==='intro'||leaving)return
  Object.assign(user,{x:b.x,z:b.z,yaw:b.yaw,height:b.height,surfaceId:b.surfaceId,walking:s.walking,walk:{...w}})
  user.revision++
  log.flush()
  // localStorage is the synchronous unload checkpoint. The matching IndexedDB
  // snapshot includes the ledger, buyer and any pending camera originals.
  const pending=[...tempPhotos],revision=user.revision
  if(!pending.length&&!save(user))storageError()
  return access.commit(user,pending.map(([id,blob])=>[frameKey(user,id),blob])).then(ok=>{
    if(ok){
      for(const [key] of pending)tempPhotos.delete(key)
      if(pending.length&&user.revision===revision&&!leaving&&!save(user))storageError()
    }else storageError()
    return ok
  })
}
function resetInput(){
  keys.clear();held.clear();presses.clear();dragging=null;accumulator=0;centerSteering()
  clearPad()
  for(const button of document.querySelectorAll('.held'))button.classList.remove('held')
  s.stride=0;s.braking=false;s.cruise=0
}
function mode(next){
  s.change=null;s.playNext=null
  if(savedUrl){URL.revokeObjectURL(savedUrl);savedUrl=''}
  if(s.mode==='guitar')instrument.stop?.()
  resetInput();s.mode=next;document.body.dataset.mode=next
  document.body.classList.remove('cruising')
  s.orbit=0;s.tilt=0
  if(next==='guitar'||next==='work'||next==='camera')$('toast').classList.remove('on')
  const roam=next==='roam'
  hide('intro',next!=='intro');hide('dash',!roam||s.walking);hide('foot',!roam||!s.walking)
  hide('corner')
  for(const id of ['tools','move','actions','prompt'])hide(id,!roam)
  hide('finder',next!=='camera');hide('guitar');hide('unpacking',next!=='guitar');hide('warning')
  hide('session',!['work','break'].includes(next))
  hide('overlay',roam||['camera','guitar','intro','work','break'].includes(next))
  document.activeElement?.blur()
  if(roam){hintsUntil=time+6;hud()}
}
function panel(id,label,title,html){
  mode(id)
  $('label').textContent=label;$('heading').textContent=title;$('content').innerHTML=html
  $('panel').scrollTop=0;$('close').focus({preventScroll:true})
}
function bill(now){
  if(s.mode==='work'&&active&&!document.hidden&&!lost){
    work(user,Math.max(0,(now-lastWork)/1000),activityId)
    $('wages').textContent=money(Math.round((user.cash-wageStart)*100)/100)+' earned'
    $('minutes').textContent=clock(user.hour)+' · '+Math.floor(user.receipts[activityId]?.seconds||0)+' s active'
  }
  lastWork=now
}
function back(){
  if(leaving||s.mode==='intro')return
  if(s.mode==='guitar'){
    if(!s.packing){
      instrument.stop();s.packing=true;s.attack=null;s.pluck=0
      hide('guitar');hide('unpacking',false)
      s.orbit=0;s.tilt=0
    }
    return
  }
  if(s.mode==='work'){
    bill(performance.now())
    if(user.receipts[activityId])user.receipts[activityId].closed=true
    notify('Session paid  +'+money(user.cash-wageStart));audio.effect?.('zip')
  }
  mode('roam');persist()
}
function flags(){
  document.body.classList.toggle('left',user.leftHand)
  document.body.classList.toggle('reduced',user.reduced)
}
function pause(){
  persist()
  panel('pause',money(user.cash)+'  ·  '+km(user.km),'Take a break',`
    <div class="row"><span>Fuel  ${Math.ceil(user.fuel)}%</span><span>${user.shots.length} photos · ${user.gigs} sets</span></div>
    <p>${document.body.classList.contains('touch')?'Hold Gas and slide the steering pad. Drag from Gas to Brake to slow down. Tap Park at a stop.':'W accelerates, A and D steer, Space brakes and S reverses. Use E to park or mount, M for the map and R for cruise. Arrow keys also work.'}</p>
    <p>Use V or the visor below Pause for a rider’s-eye view. Drag to look around. Cruise holds your speed until you brake. Corner speed assist slows you for mountain hairpins.</p>
    <button class="primary" id="resume">Resume</button>
    <button id="pass">Mountain pass${user.generator<3?' · separate trip':''} ↗</button>
    ${s.walking?'':'<button id="road">Return to the nearest road</button>'}
    <button id="photos">Photo journal</button>
    <button id="notes">People &amp; places</button>
    <button id="settings">Controls, sound &amp; graphics</button>
    <button id="trips">Saved journeys</button>
    <a href="./web/CREDITS.md" target="_blank" rel="noopener">Model and texture credits</a>
    <small id="modelCredit"><a href="https://sketchfab.com/3d-models/yamaha-r1m-cc5e33e96a6241afa88ec00cd6867b80" target="_blank" rel="noopener">Yamaha R1M</a> by <a href="https://sketchfab.com/shindedhirendra780" target="_blank" rel="noopener">shindedhirendra780</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a> · adapted</small>
    <button id="pauseInstall">Install game for offline play</button>
    ${s.walking?'<button id="recover">Return to the motorcycle</button>':''}`)
  $('resume').onclick=back
  $('pass').onclick=mountain
  $('pauseInstall').onclick=()=>$('install').click()
  if($('road'))$('road').onclick=()=>{
    // Resolve the nearest unblocked asphalt centre line in absolute metres,
    // keeping the direction of travel. Recovery never earns distance or fuel.
    let target,nearest=Infinity
    for(const path of app.land.nearbyPaths())for(let j=1;j<path.length;j++){
      const [x,z]=path[j],[px,pz]=path[j-1],d=Math.hypot(x-b.x,z-b.z)
      if(d>=nearest||app.blocked(x,z,.86,true))continue
      const heading=Math.atan2(px-x,pz-z)
      const yaw=Math.cos(b.yaw-heading)<0?heading+Math.PI:heading
      nearest=d;target={x,z,yaw}
    }
    if(!target)return notify('No clear road nearby')
    relocate(target);back()
  }
  $('settings').onclick=settings
  $('trips').onclick=journeys
  $('photos').onclick=()=>album()
  $('notes').onclick=()=>{
    const items=fieldNotes(user)
    panel('notes','Travel journal','People & places',items.length?'':'<p>Visit a stop on foot to remember the people you meet.</p>')
    for(const [name,line] of items){
      const heading=document.createElement('strong'),detail=document.createElement('p')
      heading.textContent=name;detail.textContent=line
      $('content').append(heading,detail)
    }
  }
  if($('recover'))$('recover').onclick=()=>{s.walking=false;app.refresh(b,s,time);back()}
}
function relocate(target){
  Object.assign(b,createBike(),{height:undefined,surfaceId:undefined,frontHeight:undefined,rearHeight:undefined,frontSurfaceId:undefined,rearSurfaceId:undefined},target)
  Object.assign(w,{x:b.x,z:b.z,yaw:b.yaw,height:b.height,surfaceId:b.surfaceId})
  Object.assign(prevB,b);Object.assign(prevW,w)
  s.walking=false;s.visor=false;s.bootSide=-1;s.stage=null;s.change=null;s.shelter=0
  bend=null;bendCheck=0
  resetInput()
  app.refresh(b,s,time)
  s.region=app.land.region(b.x,b.z)
  if(recording)trace.push({bike:{...b},tick:sequence})
}
async function mountain(){
  if(!active||lost||!app||leaving||$('mountain').disabled)return
  if(user.generator<3){
    // The old worlds have different roads. Keep those saves and map pages
    // intact, then load the new terrain with a distinct journey key.
    const trip=newTrip(Math.floor(Math.random()*2147483647),3)
    if(trips().some(p=>p.world===trip.world))return mountain()
    const start=mountainStart(trip.seed)
    Object.assign(trip,start,{walk:{...start}})
    for(const key of ['muted','quality','steering','roll','assist','reduced','leftHand','clock','shoulder','volume'])trip[key]=user[key]
    return reload(trip,true)
  }
  relocate(mountainStart(user.seed))
  begin();persist()
}
function settings(){
  const toggle=(k,l)=>'<label>'+l+'<input type="checkbox" id="'+k+'" '+(user[k]?'checked':'')+'></label>'
  const range=(k,l,min,max)=>'<label>'+l+'<input type="range" min="'+min+'" max="'+max+'" step=".05" id="'+k+'" value="'+user[k]+'"></label>'
  const select=(k,l,choices)=>'<label>'+l+'<select id="'+k+'">'+Object.entries(choices).map(([v,t])=>'<option value="'+v+'" '+(String(user[k])===v?'selected':'')+'>'+t+'</option>').join('')+'</select></label>'
  panel('settings','Preferences','Make it yours',
    toggle('muted','Mute all sound')+range('volume','Volume',0,1)+
    select('quality','Graphics',{auto:'Adaptive',high:'High',eco:'Battery saver'})+
    toggle('reduced','Reduce motion')+toggle('leftHand','Swap hand controls')+
    toggle('assist','Corner speed assist')+range('steering','Steering sensitivity',.4,1.5)+range('roll','Camera roll',0,.55)+
    select('shoulder','Walking camera',{'1':'Right','-1':'Left'})+
    select('clockRate','Minutes per hour',{90:'1½',180:'3',360:'6',3600:'Real time'}).replace('value="'+user.clock+'"','value="'+user.clock+'" selected')+
    select('weather','Weather',{auto:'Local weather',clear:'Clear',mist:'Hill mist',rain:'Monsoon'})+
    '<p>Keyboard · WASD or arrows to move, Shift to run, E to park or ride, F to visit, C for camera, G for guitar, M for map, Esc to pause.</p>'+
    '<p>Gamepad · Left stick steers, right stick looks, RT accelerates, LT brakes and B reverses. X parks or mounts, A interacts, Y switches view or opens the camera on foot. LB opens the map, RB sets cruise, View opens guitar and Start pauses.</p>'+
    '<button id="done" class="primary">Done</button>')
  for(const field of $('content').querySelectorAll('input,select'))field.oninput=()=>{
    const k=field.id==='clockRate'?'clock':field.id
    user[k]=field.type==='checkbox'?field.checked:typeof user[k]==='number'?Number(field.value):field.value
    if(k==='quality')app.resize()
    if(k==='muted')audio.start(user.muted)
    flags()
  }
  $('done').onclick=back
}
function download(blob,name){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob);a.download=name;a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
async function reload(p,pass=false){
  if(leaving)return
  await persist()
  if(tempPhotos.size||!await log.flush(true))return storageError()
  if(!save(p))return storageError()
  leaving=true
  if(pass)try{sessionStorage.setItem('ride:pass',p.world)}catch{}
  location.reload()
}
async function journeys(){
  const previous=trips().filter(p=>p.world!==user.world)
  panel('trips',user.world,'Saved journeys',`
    <p>Day ${user.day} · ${clock(user.hour)} · ${km(user.km)}<br>Private to this browser. ${lossShown?'Some changes could not be saved.':''}</p>
    <small id="usage"></small>
    <button id="export">Export trip with images</button>
    <button id="import">Load a trip file</button>
    <button id="new">Start a separate trip</button>
    ${previous.map((p,i)=>'<button data-trip="'+i+'">Resume '+p.world+' · '+km(p.km)+'</button>').join('')}
    <button id="trace">${recording?'Download input recording':'Record ride inputs'}</button>`)
  $('new').onclick=()=>reload(newTrip(Math.floor(Math.random()*2147483647)))
  for(const el of $('content').querySelectorAll('[data-trip]'))el.onclick=()=>reload(previous[el.dataset.trip])
  $('export').onclick=async()=>{
    try{await persist();download(await archive(user,access,log,photo),user.world+'.json')}
    catch(e){notify(e.message)}
  }
  $('import').onclick=()=>$('restoreFile').click()
  $('restoreFile').onchange=async e=>{
    const file=e.target.files[0];e.target.value=''
    if(!file)return
    panel('confirm','Import','Restore trip?','<p>This will replace progress in the matching world. Export your current journey first to keep a copy.</p><button id="confirm">Restore this file</button><button id="cancel">Cancel</button>')
    $('cancel').onclick=journeys
    $('confirm').onclick=async()=>{
      $('confirm').disabled=true
      leaving=true
      $('overlay').inert=true
      try{
        await log.flush(true)
        const result=await restore(file,access)
        if(result.active)return location.reload()
        $('overlay').inert=false
        panel('restore','Saved to browser','Storage full','<p>Trip restored, but switching journeys failed. Free some local storage before reloading.</p>')
        return
      }catch{leaving=false;$('overlay').inert=false;notify('Could not load this trip. Check the file and available storage.');journeys()}
    }
  }
  $('trace').onclick=()=>{
    if(recording)download(new Blob([JSON.stringify(trace)]),'ride-inputs.json')
    else trace=[{world:user.world,step:STEP,bike:{...b},tick:sequence}]
    recording=!recording;back()
  }
  try{
    const size=await navigator.storage.estimate()
    if($('usage'))$('usage').textContent=(size.usage/1048576).toFixed(1)+' MB in browser storage'
  }catch{}
}
function paintMap(){
  if($('chart'))chart($('chart'),here(),b,s.walking,app.land,log,names)
}
function map(){
  panel('map','180 m radius  ·  North up','Field notes',`
    <canvas width="580" height="580" id="chart" aria-label="Explored roads in your area"></canvas>
    <p>Only places you have seen appear here. ${s.walking?'Orange marks your parked bike.':''}</p>
    <div class="row"><span>${km(user.km)} ridden</span><span>${money(user.cash)}</span></div>`)
  paintMap()
}
function mount(){
  if(s.change!=null)return
  if(s.walking){
    if(dist(w,b)>3)return notify('Walk closer to your bike')
    s.walking=false
  }else{
    if(Math.abs(b.speed)>.45)return notify('Brake to a stop before parking')
    const spots=[-Math.PI/2,Math.PI/2,Math.PI,0].map(a=>({
      x:b.x+1.48*Math.sin(a-b.yaw),z:b.z-1.48*Math.cos(a-b.yaw),yaw:b.yaw,surfaceId:b.surfaceId,height:b.height
    }))
    const spot=spots.find(p=>!app.blocked(p.x,p.z,.32)&&Math.abs(app.height(p)-app.height(b))<.72)
    if(!spot)return notify('Find more space to park')
    s.bootSide=spot===spots[1]?1:-1
    Object.assign(w,spot);s.walking=true;s.visor=false
    b.speed=b.lean=b.rollRate=b.bar=b.throttle=b.steer=0
  }
  audio.effect?.('zip');back()
  Object.assign(prevW,w);Object.assign(prevB,b)
  const x=(w.x-b.x)*Math.cos(b.yaw)-(w.z-b.z)*Math.sin(b.yaw)
  s.bootSide=Math.sign(x)||-1
  s.change=!user.reduced&&Math.abs(x)>.55?time:null;hud()
}
function meter(){
  $('meter').textContent=Math.round(12/Math.tan(s.zoom*Math.PI/360))+' mm · '+(s.ev>0?'+':'')+s.ev.toFixed(1)+' EV'
}
function camera(){
  if(!s.walking)return notify('Park first to take a photo')
  mode('camera');meter()
}
async function shutter(){
  if(capture||s.mode!=='camera')return
  capture=true
  const shot={id:'frame:'+stamp(),sold:false,km:user.km,world:user.world,hour:user.hour,day:user.day,x:w.x,z:w.z,ev:s.ev,fov:s.zoom}
  app.draw(s,0,time)
  audio.click()
  const blob=await new Promise(resolve=>scene.toBlob(resolve,'image/jpeg',.93))
  capture=false
  if(!blob)return notify('Could not capture this frame')
  tempPhotos.set(shot.id,blob)
  user.shots.push(shot)
  persist()
  if(s.mode==='camera')album(null,user.shots.length-1,true)
}
async function album(place=null,index=user.shots.length-1,review=false) {
  const shot=user.shots[index]
  if(!shot)return panel('album','Photo journal','No photographs yet','<p>Park and tap the camera to frame a shot.</p>')
  panel('album','Photo '+(index+1)+' of '+user.shots.length,km(shot.km),`
    <img id="print" alt="Your photograph"><a id="download" download="ride-${index+1}.jpg">Save image</a>
    ${review?'<button class="primary" id="again">Keep and take another</button>':
    '<div class="row"><button id="prev" '+(index===0?'disabled':'')+'>Previous</button><button id="next" '+(index===user.shots.length-1?'disabled':'')+'>Next</button></div>'}
    ${shot.sold?'<p>Print sold · ₹250</p>':place?'<button class="primary" id="sell" disabled>Hang at '+names(place)+' · ₹250</button>':'<p>Kept in your album. Offer a print at a café or lodge.</p>'}`)
  if(Number.isFinite(shot.hour)&&Number.isFinite(shot.x)&&Number.isFinite(shot.z)){
    const details=document.createElement('p')
    details.textContent=app.land.region(shot.x,shot.z)+' · Day '+shot.day+' · '+clock(shot.hour)+' · '+Math.round(12/Math.tan(shot.fov*Math.PI/360))+' mm · '+shot.ev+' EV'
    $('print').after(details)
  }
  if(review)$('again').onclick=camera
  else{$('prev').onclick=()=>album(place,index-1);$('next').onclick=()=>album(place,index+1)}
  const img=$('print'),blob=await photo(shot.id)
  if(!img.isConnected)return
  if(!blob){img.alt='Image unavailable in this browser';hide('download');return}
  img.src=savedUrl=URL.createObjectURL(blob);$('download').href=savedUrl
  if($('sell')){
    $('sell').disabled=false
    $('sell').onclick=()=>{if(sell(user,shot.id,place)){persist();notify('Print exhibited  +₹250');album(place,index)}}
  }
}
const instrument=guitar(audio,(notes,attack)=>{
  if(s.mode!=='guitar')return
  s.pluck=1;s.attack=attack
  if(s.stage&&settle(user,activityId,'gig',s.stage,notes)){
    $('gig').textContent='The house paid ₹350'
    notify('Live set  +₹350');persist()
  }
})
function perform(stage=null){
  if(!s.walking)return notify('Park first to unpack your guitar')
  if(s.change!=null){s.playNext=stage||true;return}
  s.oldView={orbit:Math.atan2(Math.sin(s.orbit),Math.cos(s.orbit)),tilt:s.tilt}
  mode('guitar');s.stage=stage;s.unpack=0;s.packing=false;s.attack=null;s.pluck=0;activityId='set:'+stamp()
  $('phase').textContent='Removing helmet'
  if(stage&&!user.reduced)$('game').animate([{opacity:0},{opacity:1}],{duration:480})
  $('gig').textContent=stage?'Live at '+names(stage):'Acoustic · Free play'
}
const cues=[[.09,'buckle'],[.29,'strap'],[.54,'zip'],[.72,'case']]
function chordTransition(dt){
  const previous=s.unpack
  s.unpack=clamp(previous+dt*(s.packing?-1/2.55:1/3.4)*(user.reduced?4:1),0,1)
  if(dt<.2)for(const [at,cue] of cues){
    if((previous<at)!==(s.unpack<at))audio.effect?.(cue)
  }
  if(s.packing&&s.unpack<=0){
    if(s.stage&&!user.reduced)$('game').animate([{opacity:0},{opacity:1}],{duration:380})
    mode('roam');Object.assign(s,s.oldView);persist();return
  }
  if(!s.packing&&s.unpack===1){
    if(previous<1){instrument.reset();hide('unpacking');hide('guitar',false)}
    return
  }
  $('phase').textContent=s.packing?'Packing up':s.unpack<.28?'Removing helmet':s.unpack<.54?'Unslinging the case':s.unpack<.65?'Opening the case':'Taking out the guitar'
}
$('skip').onclick=()=>chordTransition(4)
function interact(){
  if(!near||!s.walking||dist(near,w)>=9)return notify('Walk up to the entrance')
  const place=near,kind=place.kind,cafe=kind==='cafe'||kind==='coffee'
  const memory=remember(user,place)
  entry(place,memory,user)
  const html=cafe?
    '<button class="primary" id="work">Open laptop · ₹750 / hour</button><button id="gigHere">Play a set · ₹350</button><button id="sip">Order coffee · ₹60</button>':
    kind==='fuel'?'<p>Your tank is '+Math.ceil(user.fuel)+'% full.</p><button id="refill">Top up for free</button>':
    kind==='lodge'?'<button id="sleep">Sleep until sunrise · ₹600</button>':
    '<button id="shootHere">Frame a photograph</button>'
  panel('venue',money(user.cash),names(place),'<p>'+greeting(place,memory)+'</p>'+html+
    (cafe||kind==='lodge'?'<button id="offer">Offer a photograph</button>':''))
  if($('work'))$('work').onclick=()=>{
    s.workplace=place;wageStart=user.cash;activityId='work:'+stamp()
    mode('work');lastWork=performance.now()
    $('wages').textContent='Opening laptop'
    $('minutes').textContent='₹750 per active minute'
    $('finish').textContent='Close laptop'
    audio.effect?.('zip')
  }
  if($('gigHere'))$('gigHere').onclick=()=>perform(place)
  if($('offer'))$('offer').onclick=()=>album(place)
  if($('shootHere'))$('shootHere').onclick=camera
  function takeBreak(activity){
    mode('break');s.activity=activity;s.stop=place;activityId=activity+':'+stamp()
    finishAt=time+(user.reduced?.45:2.45)
    $('wages').textContent=({coffee:'Making filter coffee',sleep:'Settling in',fuel:'Filling up'})[activity]
    $('minutes').textContent=names(place)
    $('finish').textContent='Cancel';audio.effect?.(activity)
  }
  if($('refill'))$('refill').onclick=()=>takeBreak('fuel')
  if($('sip'))$('sip').onclick=()=>takeBreak('coffee')
  if($('sleep'))$('sleep').onclick=()=>takeBreak('sleep')
}
function completeBreak(){
  if(!settle(user,activityId,s.activity,s.stop))return back()
  const free=s.activity!=='fuel'&&!user.receipts[activityId].paise
  notify(free?'Travel pass covered the bill':({coffee:'Filter coffee · 30 minutes later',sleep:'A new morning at '+names(s.stop),fuel:'Full tank'})[s.activity])
  back()
}
function hud(){
  const p=here()
  near=app.land.stops().find(v=>dist(p,v)<19)
  const walking=s.walking,atDoor=walking&&near&&dist(p,near)<9 && s.change==null
  s.shelter=atDoor&&local(near,w.x,w.z)[1]<-1.3?1:0
  $('region').textContent=near?names(near):(s.region||'Western Ghats')
  const reading=s.region==='Mountain pass'?'▲ '+Math.round(app.height(p))+' m':km(user.km)
  $('clock').textContent=clock(user.hour)+'  ·  '+reading
  $('speed').textContent=Math.round(Math.abs(b.speed)*3.6)
  preview($('mini'),p,b,walking,app.land,log,app.visible)
  $('bank').style.transform='rotate('+(-b.lean)+'rad)'
  $('gear').textContent=b.speed<0?'R':b.gear
  $('revs').style.strokeDasharray=(Math.min(b.rpm/10500,1)*71)+' 100'
  $('foot').textContent='Bike  ·  '+Math.round(dist(w,b))+' m'
  $('mount').textContent=walking?'Ride':'Park'
  $('go').textContent=walking?'Walk':'Gas';$('brake').textContent=walking?'Back':'Brake'
  $('brake').dataset.key=walking?'KeyS':'Space'
  hide('reverse',walking||b.speed>.08)
  hide('mount',s.change!=null||(walking?dist(w,b)>3:Math.abs(b.speed)>.45))
  hide('cruise',walking||b.speed<5.55||!b.asphalt)
  $('cruise').textContent=s.cruise?'Hold '+Math.round(s.cruise*3.6):'Cruise'
  $('cruise').setAttribute('aria-pressed',!!s.cruise)
  hide('warning',walking||user.fuel>=12)
  const upcoming=!walking&&bend&&bend.distance<110&&b.speed>1
  hide('corner',!upcoming)
  if(upcoming)$('corner').textContent=(bend.radius>35?'Bend':'Hairpin')+(bend.distance>3?' in '+Math.ceil(bend.distance)+' m':'')+' · '+Math.round(bendSpeed(bend,s.wetness)*3.6)+' km/h'
  hide('visit',!atDoor)
  hide('music',!walking);hide('photo',!walking)
  hide('visor',walking||s.change!=null)
  $('visor').setAttribute('aria-pressed',!!s.visor)
  $('visor').title=s.visor?'Chase view (V)':'Rider’s-eye view (V)'
  document.body.classList.toggle('cruising',!walking&&time>hintsUntil&&b.speed>2)
  if(atDoor)$('visit').textContent='Visit '+names(near)+'  ↗'
  const touch=document.body.classList.contains('touch')
  document.body.classList.toggle('controller',pad.index>=0)
  const tip=pad.index>=0?(walking?'Left stick steers   ·   RT walks   ·   Y camera':'RT Gas   ·   LT Brake   ·   Left stick to steer'):
    touch?(walking?'Drag to look around':'Slide to steer  ·  Hold Gas to ride'):
    walking?'WASD Walk   ·   G Guitar   ·   C Camera   ·   F Visit':'W Gas   ·   A D Steer   ·   Space Brake   ·   S Reverse'
  $('prompt').textContent=atDoor||time>hintsUntil||s.change!=null||b.speed>2?'':tip
}
function begin(){
  if(!active||!app||lost||$('start').disabled)return
  audio.start(user.muted)
  mode('roam');log.observe(here().x,here().z)
}
$('start').onclick=begin
$('mountain').onclick=mountain
function changeView(){
  if(!active||s.walking||s.change!=null||s.mode!=='roam')return
  s.visor=!s.visor;s.orbit=s.tilt=0;dragging=null
  $('visor').blur()
  hud()
}
$('visor').onclick=changeView
$('cruise').onclick=()=>{
  if(!active||s.walking||s.mode!=='roam'||b.speed<5.55||s.braking||!b.asphalt)return
  s.cruise=s.cruise?0:b.speed
  $('cruise').blur()
  hud()
}
$('finish').onclick=$('close').onclick=$('putaway').onclick=$('pack').onclick=back
$('map').onclick=map;$('music').onclick=()=>perform();$('photo').onclick=camera
$('pause').onclick=pause;$('mount').onclick=mount;$('visit').onclick=interact
$('shutter').onclick=shutter
function zoom(amount){s.zoom=clamp(s.zoom+amount,18,78);meter()}
function ev(amount){s.ev=clamp(s.ev+amount,-2,2);meter()}
$('zoom').onclick=()=>zoom(-5)
$('wide').onclick=()=>zoom(5)
$('lighter').onclick=()=>ev(.5)
$('darker').onclick=()=>ev(-.5)
$('overlay').onclick=e=>{if(e.target===$('overlay'))back()}
addEventListener('keydown',e=>{
  const code=e.code
  if(!active||e.metaKey||e.altKey||e.ctrlKey||!app||$('installCopy').open)return
  if(code==='Escape'){
    if(!e.repeat){if(s.mode==='roam')pause();else back()}
    return
  }
  if(code==='Tab'){
    if(!$('overlay').hidden){
      const focusable=$('panel').querySelectorAll('button:not(:disabled),a[href],input,select')
      const first=focusable[0],last=focusable[focusable.length-1]
      if(e.shiftKey&&e.target===first){e.preventDefault();last.focus()}
      if(!e.shiftKey&&e.target===last){e.preventDefault();first.focus()}
    }
    return
  }
  if(e.target.matches?.('input,select,textarea'))return
  if((code==='Space'||code==='Enter')&&e.target instanceof HTMLButtonElement&&e.target.matches(':focus-visible'))return
  if(code.startsWith('Arrow')||code==='Space')e.preventDefault()
  if(e.repeat)return
  if(s.mode==='intro'){if(code==='Enter'||code==='Space')begin();return}
  if(s.mode==='guitar'){if(code==='KeyG')back();else instrument.key(code,e);return}
  if(s.mode==='camera'){
    if(code==='KeyC')back()
    else if(code==='Space'||code==='Enter')shutter()
    else if(code==='Minus'||code==='Equal')zoom(code==='Equal'?-5:5)
    else if(code==='BracketLeft'||code==='BracketRight')ev(code==='BracketLeft'?-.5:.5)
    else keys.add(code)
    return
  }
  if(s.mode==='map'&&code==='KeyM'){back();return}
  if(s.mode!=='roam')return
  const action=({KeyE:mount,KeyG:perform,KeyC:camera,KeyM:map,KeyF:interact,KeyP:pause,KeyV:changeView,KeyR:$('cruise').onclick})[code]
  if(action)action();else keys.add(code)
})
addEventListener('keyup',e=>keys.delete(e.code))
function unlockSound(){
  if(active&&audio.ctx&&audio.ctx.state!=='running')audio.ctx.resume().catch(()=>{})
}
addEventListener('pointerdown',unlockSound)
addEventListener('keydown',unlockSound)

// Standard mapping only. On focus or mode changes wait for neutral so a
// trigger held through a menu, tab switch or disconnection cannot start a ride.
function clearPad(){
  pad.ready=false;pad.buttons=0;pad.turn=pad.gas=pad.brake=0;pad.reverse=false
}
function pollPad(dt){
  if(!navigator.getGamepads||pad.denied)return
  let input
  try{input=Array.from(navigator.getGamepads()).find(p=>p?.connected&&p.mapping==='standard')}
  catch{pad.denied=true;clearPad();return}
  if(!input||$('installCopy').open){
    if(pad.index!==-1){clearPad();pad.index=-1}
    return
  }
  if(pad.index!==input.index){clearPad();pad.index=input.index;pad.ready=s.mode==='intro'}
  const axis=i=>{
    const v=input.axes[i]||0
    return Math.sign(v)*clamp((Math.abs(v)-.11)/.89,0,1)
  }
  const held=i=>input.buttons[i]?.pressed
  const trigger=i=>clamp(((input.buttons[i]?.value||0)-.05)/.95,0,1)
  let mask=0
  for(let i=0;i<16;i++)if(held(i))mask|=1<<i
  const pressed=i=>mask&~pad.buttons&(1<<i)
  if(!pad.ready){
    pad.ready=!mask&&!trigger(6)&&!trigger(7)&&!axis(0)&&!axis(1)
    pad.buttons=0
    return
  }
  const handle=()=>{
    if(s.mode==='intro'){
      if(pressed(0)||pressed(9))begin()
      else if(pressed(3))mountain()
      return
    }
    if(pressed(9))return s.mode==='roam'?pause():back()
    if(s.mode==='roam'){
      if(pressed(2))return mount()
      if(pressed(3))return s.walking?camera():changeView()
      if(pressed(0))return interact()
      if(pressed(4))return map()
      if(pressed(5))return $('cruise').click()
      if(pressed(8))return perform()
    }else if(pressed(1))return back()
    else if(s.mode==='map'&&pressed(4))return back()
    else if(s.mode==='camera'){
      if(pressed(0))return shutter()
      if(pressed(3))return back()
      if(pressed(4)||pressed(5))zoom(pressed(4)?5:-5)
    }else if(s.mode==='guitar'){
      if(pressed(8))return back()
      if(!$('guitar').hidden){
        if(pressed(0)||pressed(12)||pressed(13))instrument.key(pressed(12)?'ArrowUp':'ArrowDown')
        const shapes=[...$('chords').children],index=shapes.findIndex(b=>b.classList.contains('current'))
        if(pressed(14)||pressed(15))shapes[(index+(pressed(14)?-1:1)+shapes.length)%shapes.length].click()
      }
    }else if(!$('overlay').hidden){
      const items=[...$('panel').querySelectorAll('button:enabled,input:enabled,select:enabled,a[href]')].filter(el=>el.getClientRects().length)
      const index=items.indexOf(document.activeElement)
      if(pressed(12)||pressed(13))items[(index+(pressed(12)?-1:1)+items.length)%items.length]?.focus()
      const field=items[index]
      if(field&&(pressed(14)||pressed(15))){
        const delta=pressed(14)?-1:1
        if(field.type==='range')field.stepUp(delta)
        else if(field.tagName==='SELECT')field.selectedIndex=clamp(field.selectedIndex+delta,0,field.options.length-1)
        else if(field.type==='checkbox')field.checked=delta>0
        field.dispatchEvent(new Event('input'))
      }
      if(pressed(0))items[index]?.click()
    }
  }
  handle();pad.buttons=mask
  if(!pad.ready||!['roam','camera'].includes(s.mode))return
  pad.turn=held(14)?1:held(15)?-1:-axis(0)
  pad.gas=held(12)?1:Math.max(trigger(7),s.walking?-axis(1):0)
  pad.brake=trigger(6);pad.reverse=held(1)||held(13)||s.walking&&axis(1)>.15
  if(!dragging){
    s.orbit+=axis(2)*dt*2.2
    s.tilt=clamp(s.tilt+axis(3)*dt*1.2,-1.28,s.mode==='camera'?1.28:2.3)
  }
}
const rail=$('steer')
let finger=null,stick=0
function moveSteering(raw){
  stick=clamp(raw,-1,1)
  rail.style.setProperty('--slide',(-stick*34)+'%')
  rail.setAttribute('aria-valuenow',Math.round(-stick*100))
}
function centerSteering(){
  finger=null;rail.classList.remove('held');moveSteering(0)
}
function steer(e){
  if(e.pointerId!==finger)return
  const r=rail.getBoundingClientRect()
  if(e.clientY<r.top-r.height*.75||e.clientY>r.bottom+r.height*.75)return moveSteering(0)
  moveSteering((r.left+r.width*.5-e.clientX)/(r.width*.30))
}
rail.onpointerdown=e=>{
  if(finger!=null||!active||s.mode!=='roam')return
  finger=e.pointerId;rail.setPointerCapture(finger);rail.classList.add('held');steer(e)
}
rail.onpointermove=steer
rail.onpointercancel=rail.onpointerup=rail.onlostpointercapture=e=>{if(e.pointerId===finger)centerSteering()}
const pads=[...document.querySelectorAll('[data-key]')]
function highlightPads(){
  const pressed=new Set(held.values())
  for(const pad of pads)pad.classList.toggle('held',pressed.has(pad.dataset.key))
}
for(const el of pads){
  el.onpointerdown=e=>{
    if(!active||s.mode!=='roam')return
    el.setPointerCapture(e.pointerId);presses.add(e.pointerId);held.set(e.pointerId,el.dataset.key);highlightPads()
  }
  el.onpointermove=e=>{
    if(!active||!presses.has(e.pointerId)||!el.hasPointerCapture(e.pointerId)||s.mode!=='roam')return
    const hit=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-key]')
    const r=el.getBoundingClientRect()
    if(hit&&hit.parentElement===el.parentElement){
      held.set(e.pointerId,hit.dataset.key)
    }else if(e.clientX>r.left-18&&e.clientX<r.right+18&&e.clientY>r.top-18&&e.clientY<r.bottom+18){
      held.set(e.pointerId,el.dataset.key)
    }else held.delete(e.pointerId)
    highlightPads()
  }
  el.onpointerup=el.onpointercancel=el.onlostpointercapture=e=>{
    presses.delete(e.pointerId);held.delete(e.pointerId);highlightPads()
  }
}

scene.onpointerdown=e=>{
  if(!active||s.mode==='guitar'&&(s.packing||s.unpack<1)||!['roam','camera','intro','work','guitar','break'].includes(s.mode))return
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
  if(s.mode==='camera'){zoom(e.deltaY*.05);e.preventDefault()}
}

function suspend(){
  bill(performance.now());active=false;resetInput();persist()
  if(s.mode==='guitar'&&s.unpack===1)instrument.stop()
  audio.ctx?.suspend().catch(()=>{})
}
function resume(){
  if(document.hidden||lost||$('game').hidden)return
  if(!active&&s.mode==='guitar'&&s.unpack===1&&!s.packing)instrument.resume()
  active=true;last=lastWork=performance.now();accumulator=0
  audio.ctx?.resume().catch(()=>{})
}
addEventListener('ridevisibility',()=>{
  if($('game').hidden){if(active)suspend()}
  else if(!active)resume()
})
addEventListener('blur',suspend)
addEventListener('focus',resume)
addEventListener('resize',resetInput)
document.addEventListener('visibilitychange',()=>document.hidden?suspend():resume())
addEventListener('pagehide',()=>{bill(performance.now());persist()})
scene.addEventListener('webglcontextlost',e=>{e.preventDefault();suspend();lost=true;notify('Graphics interrupted. Your trip is saved.')})
scene.addEventListener('webglcontextrestored',()=>{lost=false;app.resize();resume();notify('Graphics restored')})
const down=(...codes)=>codes.some(k=>keys.has(k)||[...held.values()].includes(k))
const prevB={},prevW={},visualBike={},visualWalk={}
let heldTurn=0
function physics(dt){
  if(s.change!=null){
    if(time-s.change<1.22)return
    s.change=null
    if(s.playNext){const stage=s.playNext;s.playNext=null;perform(stage===true?null:stage);return}
  }
  const keyTurn=+down('KeyA','ArrowLeft')-down('KeyD','ArrowRight')
  heldTurn=keyTurn?keyTurn*Math.min(.24,(keyTurn*heldTurn>0?Math.abs(heldTurn):0)+dt):0
  // A light sensitivity setting makes taps gentler. A sustained key still
  // reaches full lock so the tightest bends remain accessible.
  const keyboard=keyTurn*clamp(user.steering+Math.abs(heldTurn)*2.5,.4,1)
  const turn=finger!=null?steeringInput(stick,user.steering):keyboard||steeringInput(pad.turn,user.steering)
  const forward=down('KeyW','ArrowUp')?1:pad.gas,reverse=down('KeyS','ArrowDown')||pad.reverse
  if(s.mode==='camera'){
    s.orbit+=turn*dt*1.2;s.tilt=clamp(s.tilt+(+forward-+reverse)*dt,-1.28,1.28)
  }
  if(s.mode!=='roam')return
  if(s.walking){
    Object.assign(prevW,w)
    w.yaw+=turn*2.24*dt
    s.stride=(forward-Math.max(+reverse,pad.brake))*(down('ShiftLeft','ShiftRight')?4.4:2.15)
    const x=w.x-Math.sin(w.yaw)*s.stride*dt,z=w.z-Math.cos(w.yaw)*s.stride*dt
    if(!app.blocked(x,z,.26)&&Math.hypot(x-b.x,z-b.z)>.64){
      w.x=x;w.z=z
      const surface=app.land.surface?.(x,z,w.height,w.surfaceId)
      if(surface){w.height=surface.height;w.surfaceId=surface.surfaceId}
    }else s.stride=0
    if(!dragging&&s.stride!==0)s.orbit*=Math.exp(-dt*3)
  }else{
    Object.assign(prevB,b)
    const {x,z}=b
    s.braking=down('Space')||reverse||pad.brake>0
    if(s.braking||!b.asphalt||b.speed<5.55)s.cruise=0
    // Cruise only controls longitudinal demand. Steering, grip and turn
    // assistance still go through the fixed-step model. Gas can override it.
    const gas=s.cruise&&!forward?clamp(.125+(s.cruise-b.speed)*.52+b.grade*1.4,0,1):+forward
    const drag=s.cruise&&!forward?clamp((b.speed-s.cruise-.6)*.38,0,.24):0
    if(time>=bendCheck){
      bendCheck=time+.075
      const next=app.land.passAhead?.(b.x,b.z,b.yaw,160)
      bend=next?{radius:next.radius,distance:next.distance}:null
    }else if(bend)bend.distance=Math.max(0,bend.distance-dt*b.speed)
    const controls={turn,assist:+user.assist,throttle:gas,brake:down('Space')?1:Math.max(drag,pad.brake),reverse,land:app.land,wetness:s.wetness,bend}
    if(recording&&trace.length<216000)trace.push([sequence,controls.turn,controls.throttle,controls.brake,+reverse,s.wetness,controls.assist])
    sequence++
    stepBike(b,controls,dt)
    if(app.blocked(b.x,b.z,.75,true)){b.x=x;b.z=z;b.speed=s.cruise=0}
    const delta=Math.hypot(b.x-x,b.z-z)/1000
    user.km+=delta;user.fuel-=delta/3.2
    if(user.fuel<=0){user.fuel=100;notify('Touring pass · Free roadside refill')}
    if(!dragging&&Math.abs(b.speed)>1){s.orbit*=Math.exp(-dt*4);s.tilt*=Math.exp(-dt*4)}
  }
  advance(user,dt/user.clock)
  log.observe(here().x,here().z)
}
function interpolated(dst,from,to,t){
  Object.assign(dst,to)
  if(from.x===undefined||dist(from,to)>1.6)return dst
  for(const k of ['x','z','lean','steer'])if(k in from)dst[k]=from[k]+(to[k]-from[k])*t
  const yaw=to.yaw-from.yaw
  dst.yaw=from.yaw+Math.atan2(Math.sin(yaw),Math.cos(yaw))*t
  return dst
}
function frame(now){
  const dt=Math.max(0,Math.min(.1,(now-last)/1000));last=now
  if(!document.hidden&&!lost&&active){
    time+=dt
    pollPad(dt)
    if(s.mode==='work')bill(now)
    if(s.mode==='break'&&time>=finishAt)completeBreak()
    if(s.mode==='guitar'){advance(user,dt/user.clock);chordTransition(dt)}
    s.region=app.land.region?.(here().x,here().z)||'Monsoon hills'
    Object.assign(s,weather(user,s.region))
    accumulator+=dt
    while(accumulator>=STEP){physics(STEP);accumulator-=STEP}
    s.pluck*=Math.exp(-dt*10)
    if(now-lastHud>90){
      if(s.mode==='roam')hud()
      audio.update(b,!s.walking&&s.mode==='roam',user.muted||s.mode==='intro',{
        cascade:app.land.cascade(here().x,here().z),wetness:s.wetness,rain:s.rain,stride:s.stride,venue:near?.kind,region:s.region,mode:s.mode,hour:user.hour,
        shelter:s.mode==='work'?1:s.shelter,walking:s.walking,volume:user.volume
      })
      lastHud=now
    }
    if(now-lastSave>4200){persist();lastSave=now}
    const roaming=s.mode==='roam'
    if(!app.renderer.isSoftware||roaming||['camera','guitar','work','break'].includes(s.mode)||dragging||frame.mode!==s.mode||frame.size!==innerWidth+innerHeight){
      const t=accumulator/STEP
      app.draw(roaming?{...s,bike:s.walking?b:interpolated(visualBike,prevB,b,t),walk:s.walking?interpolated(visualWalk,prevW,w,t):w}:s,dt,time)
      if(roaming&&s.visor&&!s.walking){
        const speed=String(Math.round(Math.abs(visualBike.speed)*3.6))
        if($('speed').textContent!==speed)$('speed').textContent=speed
      }
    }
    frame.mode=s.mode;frame.size=innerWidth+innerHeight
  }
  requestAnimationFrame(frame)
}
try{
  flags();app=setup(scene,user,photo);app.draw(s,0,0)
  // Keep the travel image over the scene until the main rider and motorcycle
  // have reached the renderer. Storage denial or a stalled asset must not
  // block the playable procedural fallback.
  if(app.kit?.ready){
    let timer
    try{await Promise.race([app.kit.ready,new Promise(resolve=>{timer=setTimeout(resolve,12000)})])}
    catch(error){console.warn('Using local model fallback',error)}
    finally{clearTimeout(timer)}
  }
  last=await new Promise(resolve=>requestAnimationFrame(resolve))
  app.draw(s,0,0)
  document.body.classList.remove('loading')
  $('start').textContent=user.revision?'Continue journey':'Start riding'
  $('start').disabled=false
  $('mountain').disabled=false
  if(user.generator<3)$('mountain').title='Ride the mountain road in a separate journey. Your current trip is kept.'
  try{
    if(sessionStorage.getItem('ride:pass')===user.world){
      sessionStorage.removeItem('ride:pass')
      begin()
    }
  }catch{}
  if(app.renderer.isSoftware)$('error').textContent='CPU preview · Enable WebGL 2 for full detail.'
  requestAnimationFrame(frame)
}catch(error){
  console.error(error)
  $('start').textContent='Unable to start'
  $('error').textContent='Could not initialise the scene. '+error.message
}
