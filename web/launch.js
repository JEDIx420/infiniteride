const $=id=>document.getElementById(id)
const apple=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)
const mobile=navigator.maxTouchPoints>0&&(apple||/Android|Mobile|Tablet/i.test(navigator.userAgent)||navigator.userAgentData?.mobile===true)
const standalone=matchMedia('(display-mode: standalone)'),landscape=matchMedia('(orientation: landscape)')
const installed=()=>navigator.standalone===true||standalone.matches
const guide=$('installCopy')
let request,started=false,added=false

function lock(){
  if(mobile&&installed())screen.orientation?.lock?.('landscape').catch(()=>{})
}
function guard(){
  const play=!mobile||(landscape.matches&&innerWidth>innerHeight)
  document.body.classList.toggle('touch',mobile||matchMedia('(any-pointer: coarse)').matches)
  document.body.classList.toggle('installed',installed()||added)
  $('install').hidden=installed()||added
  $('gate').hidden=play
  $('game').inert=!play
  $('game').hidden=!play
  if(!play&&guide.open)guide.close()
  if(play&&!started){
    started=true
    import('./main.js').catch(e=>{
      console.error(e)
      $('error').textContent='The road could not load. Check your connection and try again.'
      $('start').textContent='Retry';$('start').disabled=false
      $('start').onclick=()=>location.reload()
    })
  }
  window.dispatchEvent(new Event('ridevisibility'))
}

$('phoneLink').hidden=mobile
$('steps').textContent=apple
  ?'In Safari, tap Share, then Add to Home Screen. Keep Open as Web App on and tap Add.'
  :mobile?'In Chrome, tap ⋮ and choose Add to Home screen, then Install.'
    :'Use the install icon in your browser’s address bar or the Install app option in its menu. If unavailable, keep playing here.'
$('install').onclick=()=>guide.showModal()
$('dismissInstall').onclick=()=>guide.close()
guide.onclick=e=>{
  const r=guide.getBoundingClientRect()
  if(e.target===guide&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))guide.close()
}
window.addEventListener('beforeinstallprompt',e=>{
  if(installed())return
  e.preventDefault();request=e
  $('nativeInstall').hidden=false
})
$('nativeInstall').onclick=async()=>{
  if(!request)return
  const current=request;request=null;$('nativeInstall').hidden=true
  try{await current.prompt()}catch{}
}
window.addEventListener('appinstalled',()=>{
  added=true
  if(guide.open)guide.close()
  guard()
})
guard();lock()
standalone.addEventListener('change',guard)
landscape.addEventListener('change',guard)
addEventListener('resize',guard)
addEventListener('pageshow',guard)
addEventListener('pointerdown',lock,{once:true})
if('serviceWorker' in navigator){
  navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).then(async registration=>{
    const status=$('cacheStatus')
    status.textContent='Saving the ride for offline play…'
    await navigator.serviceWorker.ready
    status.textContent='Ready for offline play'
    const check=()=>{if(registration.waiting)status.textContent='Update ready. Close and reopen the game.'}
    check()
    registration.addEventListener('updatefound',()=>registration.installing?.addEventListener('statechange',check))
  }).catch(()=>{$('cacheStatus').textContent='Stay connected for this ride.'})
}
