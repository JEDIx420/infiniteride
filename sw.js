// One complete release per cache. Let a running ride finish on its own version.
const prefix='infinite-ride-shell-'
const release=prefix+'mobile-01'
const files=[
  './','index.html','manifest.webmanifest',
  ...'launch main scene atmosphere audio archive journal dynamics instrument landscape districts vegetation surfaces water inlets map tourer model-kit software worker venues places roadbook'.split(' ').map(name=>'web/'+name+'.js'),
  'web/style.css','web/mark.svg',
  'web/art/pass.webp','web/art/ground.webp','web/art/normal.webp','web/art/road.webp',
  'web/art/icon-192.png','web/art/icon-512.png','web/art/icon-180.png','web/art/install.png',
  'web/model/sleeves.glb','web/model/tourer.glb','web/model/distant.glb',
  'web/audio/motor.mp3','web/audio/valley.mp3',
  'web/vendor/three.module.js','web/vendor/three.core.min.js','web/vendor/BufferGeometryUtils.js','web/vendor/GLTFLoader.js'
]
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(release)
  await cache.addAll(files.map(path=>new Request(new URL(path,self.registration.scope),{cache:'reload'})))
})()))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  const names=await caches.keys()
  await Promise.all(names.filter(k=>k.startsWith(prefix)&&k!==release).map(k=>caches.delete(k)))
  await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
  const r=event.request
  if(r.method!=='GET'||!r.url.startsWith(self.registration.scope))return
  event.respondWith((async()=>{
    const cache=await caches.open(release)
    return await cache.match(r,{ignoreSearch:true})||fetch(r)
  })())
})
