import * as T from './vendor/three.module.js'

// Preserve the lane paint and dry shoulder mask beneath the fine relief.
// The two surfaces have independent UV scales, both in metres at source.
export function enrich(road,ground,cliff) {
  const loader=new T.TextureLoader(),assets=[]
  let disposed=false
  function load(name,fn) {
    assets.push(loader.load(new URL('./art/'+name+'.webp',import.meta.url).href,tex=>{
      if(disposed)return
      tex.wrapS=tex.wrapT=T.RepeatWrapping
      tex.anisotropy=4
      if(name!=='normal'&&name!=='fracture')tex.colorSpace=T.SRGBColorSpace
      fn(tex)
    }))
  }
  function detail(material,name,shaderCode) {
    load(name,tex=>{
      const compile=material.onBeforeCompile.bind(material)
      material.onBeforeCompile=(program,renderer)=>{
        compile(program,renderer)
        program.uniforms.grainMap={value:tex}
        program.fragmentShader='uniform sampler2D grainMap;\n'+program.fragmentShader.replace(
          '#include <map_fragment>','#include <map_fragment>\n'+shaderCode)
      }
      material.customProgramCacheKey=()=>'ghats-'+name
      material.needsUpdate=true
    })
  }
  if(cliff){
    let count=0
    for(const name of ['ledge','fracture'])load(name,t=>{
      cliff[name].value=t
      if(++count===2)cliff.survey.value=1
    })
  }
  detail(road,'road',`
    vec3 aggregate = texture2D(grainMap, vMapUv*vec2(4.33,4.)).rgb;
    float asphalt = dot(aggregate, vec3(.22,.69,.09));
    float paint = smoothstep(.20,.48,diffuseColor.g);
    float relief = clamp(.16+asphalt*9.7,.36,2.2);
    diffuseColor.rgb *= mix(vec3(.91,.86,.78)*relief,vec3(.97),paint);`)
  detail(ground,'ground',`
    vec3 loam = texture2D(grainMap, vMapUv*3.75).rgb;
    float earth = smoothstep(-.03,.12,diffuseColor.r-diffuseColor.g);
    vec3 grit = mix(vec3(dot(loam,vec3(.24,.65,.11))),loam*vec3(.83,1.,1.37),.45*earth);
    diffuseColor.rgb *= clamp(vec3(.24)+6.8*grit,vec3(.32),vec3(2.1));`)
  load('normal',tex=>{
    tex.repeat.set(4.33,4)
    road.normalMap=tex;road.normalScale.set(.31,.31)
    road.bumpMap=null;road.needsUpdate=true
  })
  return ()=>{disposed=true;assets.forEach(tex=>tex.dispose())}
}
