const $=id=>document.getElementById(id)
const apple=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)
const mobile=navigator.maxTouchPoints>0&&(apple||/Android|Mobile|Tablet/i.test(navigator.userAgent)||navigator.userAgentData?.mobile===true)
const standalone=matchMedia('(display-mode: standalone)'),landscape=matchMedia('(orientation: landscape)')
const installed=()=>navigator.standalone===true||standalone.matches
let promptInstall,started=false
function lock(){
  if(mobile&&installed())screen.orientation?.lock?.('landscape').catch(()=>{})
}
function guard(){
  const ready=mobile&&installed(),play=ready&&landscape.matches&&innerWidth>innerHeight
  $('gate').hidden=play
  $('installCopy').hidden=ready
  $('rotate').hidden=!ready
  $('game').inert=!play
  $('game').hidden=!play
  if(play&&!started){
    started=true
    import('./main.js').catch(e=>{
      console.error(e)
      $('error').textContent='The road could not load. Reopen the app with an internet connection.'
      $('start').textContent='Retry';$('start').disabled=false
      $('start').onclick=()=>location.reload()
    })
  }
  window.dispatchEvent(new Event('ridevisibility'))
}
if(!mobile){
  $('steps').textContent='Scan with your phone, add the game to your home screen, then open it sideways.'
  $('qr').hidden=false
}else{
  $('instruction').textContent='Add to your home screen'
  $('steps').textContent=apple?'In Safari, tap Share, then Add to Home Screen. Keep Open as Web App on, tap Add, then open the icon in landscape.':'In Chrome, open the ⋮ menu and choose Add to Home screen, then Install. Open the new icon in landscape.'
}
window.addEventListener('beforeinstallprompt',e=>{
  if(!mobile||installed())return
  e.preventDefault();promptInstall=e
  $('install').hidden=false
})
$('install').onclick=async()=>{
  if(!promptInstall)return
  const request=promptInstall;promptInstall=null;$('install').hidden=true
  try{await request.prompt()}catch{}
}
window.addEventListener('appinstalled',()=>{
  $('install').hidden=true
  $('instruction').textContent='Ready to ride'
  $('steps').textContent='Open Infinite Ride from your home screen in landscape.'
})
// A browser profile can have a different storage partition from the installed app.
try{
  if(!installed()&&(localStorage.getItem('infinite-ride:current')||localStorage.getItem('infinite-ride:2:247'))){
    $('carry').hidden=false
    $('carry').onclick=async()=>{
      try{
        const {openStorage,profile,reconcile,frameKey,mapKey,Discoveries}=await import('./journal.js')
        const {archive}=await import('./archive.js'),access=openStorage(()=>{})
        const p=await reconcile(profile(),access),log=new Discoveries(access,()=>{},mapKey(p))
        const file=await archive(p,access,log,async id=>await access(frameKey(p,id))||await access(id))
        const a=document.createElement('a')
        a.href=URL.createObjectURL(file);a.download=p.world+'.json';a.click()
        setTimeout(()=>URL.revokeObjectURL(a.href),30000)
        $('steps').textContent='In the installed game, open Pause → Saved journeys → Load a trip file.'
      }catch{$('steps').textContent='Export failed. Check that storage is available and try again.'}
    }
  }
}catch{}
guard();lock()
standalone.addEventListener('change',guard)
landscape.addEventListener('change',guard)
addEventListener('resize',guard)
addEventListener('pageshow',guard)
addEventListener('pointerdown',lock,{once:true})
if('serviceWorker' in navigator&&mobile){
  navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).then(async registration=>{
    const status=$('cacheStatus')
    status.textContent='Saving the ride for offline play…'
    await navigator.serviceWorker.ready
    status.textContent='Ready for offline play'
    const check=()=>{if(registration.waiting)status.textContent='Update ready. Close and reopen the app.'}
    check()
    registration.addEventListener('updatefound',()=>registration.installing?.addEventListener('statechange',check))
  }).catch(()=>{$('cacheStatus').textContent='Stay connected for this ride.'})
}
