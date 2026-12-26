// Generated file list and revision. Run node tools/offline.mjs after changes.
const prefix='infinite-ride-shell-'
const release=prefix+'e2e19643335f4ef7'
const files=[
  "./",
  "index.html",
  "manifest.webmanifest",
  "web/CREDITS.md",
  "web/archive.js",
  "web/art/bark.webp",
  "web/art/canopy.hdr",
  "web/art/fern.webp",
  "web/art/fracture.webp",
  "web/art/fronds.webp",
  "web/art/ground.webp",
  "web/art/grove.bin",
  "web/art/icon-180.png",
  "web/art/icon-192.png",
  "web/art/icon-512.png",
  "web/art/install.png",
  "web/art/ledge.webp",
  "web/art/light.webp",
  "web/art/moss.webp",
  "web/art/normal.webp",
  "web/art/pass.webp",
  "web/art/road.webp",
  "web/art/shrub.webp",
  "web/atmosphere.js",
  "web/audio.js",
  "web/audio/motor.mp3",
  "web/audio/valley.mp3",
  "web/districts.js",
  "web/dynamics.js",
  "web/grove.js",
  "web/inlets.js",
  "web/instrument.js",
  "web/journal.js",
  "web/landscape.js",
  "web/launch.js",
  "web/main.js",
  "web/map.js",
  "web/mark.svg",
  "web/model-kit.js",
  "web/model/distant.glb",
  "web/model/pass.glb",
  "web/model/sleeves.glb",
  "web/model/tourer.glb",
  "web/motorcycle.js",
  "web/mountain.js",
  "web/places.js",
  "web/rider/SOURCES.md",
  "web/rider/canvas-normal.webp",
  "web/rider/canvas-roughness.webp",
  "web/rider/canvas.webp",
  "web/rider/gear.js",
  "web/rider/hide-normal.webp",
  "web/rider/hide-roughness.webp",
  "web/rider/hide.webp",
  "web/rider/portrait-normal.webp",
  "web/rider/portrait.js",
  "web/rider/portrait.webp",
  "web/rider/twill-normal.webp",
  "web/rider/twill-roughness.webp",
  "web/rider/twill.webp",
  "web/roadbook.js",
  "web/scene.js",
  "web/software.js",
  "web/style.css",
  "web/surfaces.js",
  "web/tourer.js",
  "web/vegetation.js",
  "web/vendor/BufferGeometryUtils.js",
  "web/vendor/GLTFLoader.js",
  "web/vendor/HDRLoader.js",
  "web/vendor/meshopt_decoder.module.js",
  "web/vendor/meshoptimizer-LICENSE.md",
  "web/vendor/three.core.min.js",
  "web/vendor/three.module.js",
  "web/venues.js",
  "web/water.js",
  "web/worker.js"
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
