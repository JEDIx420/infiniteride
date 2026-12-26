import * as T from './vendor/three.module.js'

// Baked, tile-independent meshes from tools/grove.mjs. Every instance
// continues to share the collision and placement data of its source tree.
const asset=name=>new URL('./art/'+name,import.meta.url)
export async function grove(){
  const loader=new T.TextureLoader()
  const [data,...maps]=await Promise.all([
    fetch(asset('grove.bin')).then(r=>{if(!r.ok)throw Error(r.status);return r.arrayBuffer()}),
    ...['fronds','bark','moss','fern','shrub'].map(n=>loader.loadAsync(asset(n+'.webp').href))
  ])
  for(const t of maps){t.colorSpace=T.SRGBColorSpace;t.flipY=false;t.anisotropy=4;t.wrapS=t.wrapT=T.RepeatWrapping}
  const [foliage,bark,stone,fern,tea]=maps
  const alpha=map=>new T.MeshLambertMaterial({map,side:T.DoubleSide,alphaTest:.27,vertexColors:true})
  const leaf=alpha(foliage)
  leaf.onBeforeCompile=s=>{
    s.uniforms.barkMap={value:bark}
    s.vertexShader='attribute float crown; varying float soft;\n'+s.vertexShader.replace('#include <begin_vertex>','soft=crown;\n#include <begin_vertex>')
    s.fragmentShader='uniform sampler2D barkMap; varying float soft;\n'+s.fragmentShader.replace('#include <map_fragment>',`
      if(soft>.5){
        vec4 leaf=texture2D(map,vMapUv);
        float depth=clamp(length(fwidth(vMapUv))*65.,0.,1.);
        diffuseColor.rgb*=mix(leaf.rgb,vec3(.083,.145,.048),.36*depth)*1.73;
        diffuseColor.a*=min(1.,leaf.a*1.29);
      }else{
        vec3 wood=texture2D(barkMap,vMapUv).rgb;
        diffuseColor.rgb*=wood*1.33+vec3(.035,.025,.018);
      }`).replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\n if(soft>.5)normal*=faceDirection;')
  }
  leaf.emissive.setRGB(.008,.013,.003)
  // A shared depth material follows the same alpha cutout as the canopy.
  const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,map:foliage,alphaTest:.22,side:T.DoubleSide})
  depth.onBeforeCompile=s=>{
    s.vertexShader='attribute float crown; varying float soft;\n'+s.vertexShader.replace('#include <begin_vertex>','soft=crown;\n#include <begin_vertex>')
    s.fragmentShader='varying float soft;\n'+s.fragmentShader.replace('#include <map_fragment>','if(soft>.5)diffuseColor.a*=texture2D(map,vMapUv).a;')
  }
  const materials={shade:leaf,eucalyptus:leaf,stone:new T.MeshStandardMaterial({map:stone,vertexColors:true,roughness:.93}),fern:alpha(fern),tea:alpha(tea)}
  materials.fern.emissive.setRGB(.011,.025,.004)
  materials.tea.emissive.setRGB(.013,.023,.006)
  const offset=new DataView(data).getUint32(0,true)
  const catalog=JSON.parse(new TextDecoder().decode(new Uint8Array(data,4,offset-4)))
  const shapes={}
  for(const s of catalog){
    const g=new T.BufferGeometry()
    const view=(Ctor,key,w)=>new T.BufferAttribute(new Ctor(data,offset+s[key],w*s.count),w,Ctor!==Float32Array)
    g.setAttribute('position',view(Float32Array,'pos',3))
    g.setAttribute('normal',view(Int8Array,'nor',3))
    g.setAttribute('uv',view(Float32Array,'uv',2))
    g.setAttribute('color',view(Uint8Array,'color',3))
    if(s.foliage!=null)g.setAttribute('crown',new T.BufferAttribute(new Uint8Array(s.count).fill(1,s.foliage),1))
    g.setIndex(new T.BufferAttribute(new Uint16Array(data,offset+s.idx,s.indices),1))
    g.computeBoundingSphere()
    shapes[s.name]=g
  }
  return {shapes,materials,depth,dispose(){
    for(const t of [...maps,depth,...new Set(Object.values(materials)),...Object.values(shapes)])t.dispose()
  }}
}
