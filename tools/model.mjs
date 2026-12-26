// Offline material and motion handoff to Blender. No toolchain in the Pages app.
import {createTourer} from '../web/tourer.js'
import {mkdirSync,writeFileSync,readFileSync,copyFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {validateBytes} from '../build/node_modules/gltf-validator/index.js'
import {join} from 'node:path'
const dir='web/model'
mkdirSync(dir,{recursive:true})
for(const path of ['loaders/GLTFLoader.js','utils/BufferGeometryUtils.js']){
  const src=readFileSync('build/node_modules/three/examples/jsm/'+path,'utf8')
  writeFileSync('web/vendor/'+path.split('/')[1],src.replace("from 'three'","from './three.module.js'").replace("from '../utils/BufferGeometryUtils.js'","from './BufferGeometryUtils.js'"))
}
const {bike,rider,pose,fallback}=createTourer()
const nodes=[],lookup=new Map(),objects=[]
const transform=o=>[...o.position.toArray(),...o.quaternion.toArray(),...o.scale.toArray()]
for(const root of [bike,rider])root.traverse(o=>{
  const id=nodes.length
  const n={id,parent:lookup.get(o.parent),name:o.name,pose:transform(o),visible:o.visible}
  lookup.set(o,id);nodes.push(n);objects.push(o)
  if(!o.isMesh||fallback.has(o))return
  const {position,color,normal,uv}=o.geometry.attributes
  if(uv)n.uv=[...uv.array]
  Object.assign(n,{pos:[...position.array],rgb:[...color.array],normal:[...normal.array],tri:[...o.geometry.index.array],
    material:o.material.name,rough:o.material.roughness,metal:o.material.metalness})
})
const clips={}
let time=0
for(const [name,options] of Object.entries({
  dismount:{walking:true},remount:{},idle:{},ride:{speed:15},tuck:{speed:42},brake:{speed:10,braking:true,frontTravel:.05,rearTravel:-.02},
  left:{speed:16,lean:.55},right:{speed:16,lean:-.55},park:{walking:true},
  walk:{walking:true,stride:2.1},jog:{walking:true,stride:4.4},typing:{walking:true,working:true},
  picking:{walking:true,playing:true},strumming:{walking:true,playing:true,seated:true},
  unpack:{walking:true,playing:true,seated:true},pack:{walking:true,playing:true,seated:true}
})){
  const keys=[],change=name==='unpack'||name==='pack',last=change?81:24
  for(let frame=0;frame<=last;frame++){
    if(name==='dismount'||name==='remount'){
      const off=name==='dismount'?frame/24:1-frame/24
      const S=(a,b)=>{const x=Math.max(0,Math.min(1,(off-a)/(b-a)));return x*x*(3-2*x)}
      Object.assign(options,{off,step:S(.53,1),side:-.405*S(.08,.56)})
    }
    if(change)options.unpack=name==='unpack'?frame/last:1-frame/last
    pose({...options,time:time+=1/24,pluck:change?0:Math.exp(-frame%6),frets:[3,2,0,0,0,3]})
    rider.position.x=options.off==null?0:options.side+(-1.48-options.side)*options.step
    keys.push(objects.map(o=>o.isMesh?null:transform(o)))
  }
  clips[name]=keys
}
writeFileSync('build/assembly.json',JSON.stringify({nodes,clips}))
const blender=spawnSync(process.env.BLENDER||'/Applications/Blender.app/Contents/MacOS/Blender',['-b','--factory-startup','--python-exit-code','1','--python','tools/model.py'],{encoding:'utf8',maxBuffer:4e6})
if(blender.status!==0)throw Error(blender.stderr+' '+blender.stdout?.slice(-1800))
for(const name of ['tourer','distant','sleeves']){
  const data=readFileSync(join(dir,name+'.glb'))
  const result=await validateBytes(data,{uri:name+'.glb',maxIssues:35})
  writeFileSync('build/'+name+'-validation.json',JSON.stringify(result,null,2))
  console.log(name,data.length,result.issues.numErrors,'errors',result.issues.numWarnings,'warnings')
  if(result.issues.numErrors)process.exitCode=1
}
