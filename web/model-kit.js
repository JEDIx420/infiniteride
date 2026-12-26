import {MeshStandardMaterial} from './vendor/three.module.js'

// The exporter tags each part before Blender reorders the nodes. Keep our
// live pivots and paint so lamp intensity, contacts and IK never reset on load.
export function indexKit(model,scene){
  const parts=[]
  for(const root of [model.bike,model.rider])root.traverse(o=>parts.push(o))
  const out=new Map(),seen=new Set()
  scene.traverse(o=>{
    if(o===scene)return
    const id=o.userData.part,part=parts[id]
    if(!part||seen.has(id)||!!o.isMesh!==(!!part.isMesh&&!model.fallback.has(part)))throw Error('Tourer hierarchy mismatch')
    seen.add(id)
    if(!o.isMesh)return
    const {normal,position,color}=o.geometry.attributes
    if(!normal||!color||!position||position.count!==normal.count||color.count!==position.count)throw Error('Missing tourer attribute')
    o.geometry.computeBoundingSphere()
    if(!Number.isFinite(o.geometry.boundingSphere.radius))throw Error('Invalid tourer geometry')
    out.set(part,o.geometry)
  })
  if(seen.size!==parts.length)throw Error('Incomplete tourer')
  return out
}

function fitArm(body,scene,side){
  const upper=scene.getObjectByName('Upper'),lower=scene.getObjectByName('Lower')
  const coat=scene.getObjectByName('Sleeve')
  const shoulder=body.getObjectByName(side+' sleeve'),forearm=body.getObjectByName(side+' forearm')
  if(!coat?.isSkinnedMesh||!lower||!upper||!shoulder||!forearm)throw Error('Elbow binding missing')
  const bind=upper.quaternion.clone()
  coat.material=new MeshStandardMaterial({color:0x22262b,roughness:.82})
  coat.frustumCulled=false
  coat.castShadow=coat.receiveShadow=true
  return ()=>{
    upper.position.copy(shoulder.position)
    upper.quaternion.copy(shoulder.quaternion).multiply(bind)
    lower.position.y=shoulder.scale.y
    lower.quaternion.copy(upper.quaternion).invert().multiply(forearm.quaternion).multiply(bind)
  }
}

export function productionKit(model){
  const body=model.rider.getObjectByName('Balance')
  let near,far,previous='tourer',arms=[]
  // At speed, retain the silhouette, seams, lamps and luggage closest to the camera.
  const hero=/^Rear plate|^Luggage |^Frame . (Woven textile|Tail lamp)|^Full face helmet|^Quilted cover|^Guitar case|^Jacket|^Case ties|^Rear wheel . Woven/
  const kit={detail:'procedural',clips:[],update(distance,riding=false){
    if(!near)return
    const away=!!far&&distance>(previous==='distant'?18:23)
    const tier=away?'distant':far&&riding&&distance>3.8?'chase':'tourer'
    if(previous!==tier){
      for(const [mesh,geo] of near){
        const coarse=tier==='chase'?!hero.test(mesh.name):away&&model.bike.getObjectById(mesh.id)
        mesh.geometry=coarse?far.get(mesh):geo
      }
      previous=tier
    }
    kit.detail=tier
    for(const bend of arms)bend()
  }}
  const asset=name=>new URL('./model/'+name+'.glb',import.meta.url).href
  kit.ready=(async()=>{
    const {GLTFLoader}=await import('./vendor/GLTFLoader.js')
    const loader=new GLTFLoader()
    // Isolate the optional WebAssembly decoder from the rider rig. A missing
    // module or unsupported browser keeps the original motorcycle visible.
    const motor=import('./vendor/meshopt_decoder.module.js').then(({MeshoptDecoder})=>
      new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(asset('pass'))
    ).catch(e=>{kit.motorError=e.message})
    const main=await loader.loadAsync(asset('tourer'))
    near=indexKit(model,main.scene)
    kit.clips=main.animations.map(clip=>clip.name)
    const old=new Set()
    for(const [mesh,geo] of near){old.add(mesh.geometry);mesh.geometry=geo}
    for(const geo of old)geo.dispose()
    // Index before attaching the extra skin roots.
    const low=await loader.loadAsync(asset('distant'))
    far=indexKit(model,low.scene)
    const data=await (await fetch(asset('sleeves'))).arrayBuffer()
    const left=await loader.parseAsync(data,''),right=await loader.parseAsync(data,'')
    arms=[fitArm(body,left.scene,'Left'),fitArm(body,right.scene,'Right')]
    body.add(left.scene,right.scene)
    kit.skin=true
    const bodywork=await motor
    if(bodywork){
      const {mountSport}=await import('./motorcycle.js')
      kit.motor=mountSport(model,bodywork)
    }
    return true
  })().catch(e=>{kit.error=e.message;console.warn('Detail unavailable',e);return false})
  return kit
}
