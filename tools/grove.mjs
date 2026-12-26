// Bake a single draw per instanced plant. Poly Haven CC0 geometry, see web/CREDITS.md.
// Inputs are 1K glTFs with external buffers, diffuse and separate alpha sheets.
import {readFileSync as read,writeFileSync as write} from 'node:fs'
import {createRequire} from 'node:module'
import {MeshoptSimplifier as opt} from '../build/icon/node_modules/meshoptimizer/meshopt_simplifier.module.js'
import {Vector3 as V} from '../web/vendor/three.module.js'
const sharp=createRequire(new URL('../build/icon/package.json',import.meta.url))('sharp')
const base='build/bikes/',out='web/art/'
const {sin,cos,min,max,floor,round}=Math
let seed=97813
const rng=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
await opt.ready
const assets=[]
function load(name){
  const g=JSON.parse(read(base+name+'_1k.gltf'))
  const f=read(base+name+'.bin')
  const attr=i=>{
    const a=g.accessors[i],v=g.bufferViews[a.bufferView]
    const T={5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[a.componentType]
    const n={SCALAR:1,VEC2:2,VEC3:3}[a.type]
    return new T(f.buffer,f.byteOffset+(v.byteOffset||0)+(a.byteOffset||0),a.count*n)
  }
  return (i,j=0,leaves=false)=>{
    const p=g.meshes[i].primitives[j]
    return {pos:attr(p.attributes.POSITION),...!leaves&&{nor:attr(p.attributes.NORMAL),uv:attr(p.attributes.TEXCOORD_0),idx:attr(p.indices)}}
  }
}
function batch(name){
  const pos=[],nor=[],color=[],uv=[],idx=[]
  function put(p,n,u,v,c){
    pos.push(...p);nor.push(...n);uv.push(u,v);color.push(...c)
  }
  function stem(src,budget,scale,offset){
    // Quantize trunk vertices into adaptive cells, averaging positions
    // and normals in each to retain even the exposed roots at the bottom.
    let cell=.009
    for(;;){
      const grid=new Map(),remap=new Uint32Array(src.pos.length/3)
      for(let i=0;i<remap.length;i++){
        const p=new V().fromArray(src.pos,3*i).multiply(scale)
        const key=floor(p.x/cell)*1e8+floor(p.y/cell)*10000+floor(p.z/cell)
        if(!grid.has(key))grid.set(key,{i:grid.size,p:new V(),n:new V(),w:0})
        const r=grid.get(key)
        r.p.add(p);r.n.add(new V().fromArray(src.nor,3*i));r.w++
        remap[i]=r.i
      }
      const faces=[]
      for(let j=0;j<src.idx.length;j+=3){
        const a=remap[src.idx[j]],b=remap[src.idx[j+1]],c=remap[src.idx[j+2]]
        if(a!==b&&a!==c&&b!==c)faces.push(a,b,c)
      }
      if(faces.length>budget*3.6){cell*=1.38;continue}
      for(const {p,n,w} of grid.values()){
        p.multiplyScalar(1/w).add(offset)
        if(p.y<.14)p.y-=.44
        const lum=min(1.17,.66+.31*p.y)
        put(p,n.normalize(),(p.x+p.z*.7)*1.2,p.y*.45,[lum,lum,lum])
      }
      idx.push(...faces)
      break
    }
  }
  function mesh(src,count,scale,offset,wood=false){
    if(wood==='trunk')return stem(src,count,scale,offset)
    if(wood&&!src.welded){
      // Heal all UV islands along shared edges before reducing bark geometry.
      const m=new Map(),remap=new Uint32Array(src.pos.length/3)
      for(let i=0;i<remap.length;i++){
        const key=round(src.pos[i*3]*6000)*1e11+round(src.pos[i*3+1]*6000)*250000+round(src.pos[i*3+2]*6000)
        if(!m.has(key))m.set(key,i)
        remap[i]=m.get(key)
      }
      src.idx=src.idx.map(i=>remap[i]);src.welded=true
    }
    const [ids]=opt.simplify(src.idx,src.pos,3,count*3,.42,wood==='trunk'?[]:['Prune'])
    const lookup=new Map()
    for(const i of ids){
      if(!lookup.has(i)){
        lookup.set(i,pos.length/3)
        const p=new V().fromArray(src.pos,i*3).multiply(scale).add(offset)
        const n=new V().fromArray(src.nor,i*3).normalize()
        if(!n.lengthSq())n.y=1
        const u=src.uv[2*i],v=src.uv[2*i+1]
        const lum=wood?min(1.22,.52+.23*p.y):min(1.22,.84+p.y*.63)
        put(p,n,wood?(p.x+p.z*.48)*.83:u,wood?p.y*.41:v,[lum,lum,lum])
      }
      idx.push(lookup.get(i))
    }
  }
  // Group the source leaf positions into crowns in 3D. The Jacaranda
  // alpha sheet contains two entire fronds, one on each half of the sheet.
  function crown(source,scale,offset,cell,style){
    const groups=new Map(),p=new V()
    const near=style===0
    for(let i=0;i<source.pos.length;i+=near?12:48){
      p.fromArray(source.pos,i).multiply(scale).add(offset)
      const k=floor(p.x/cell)*65536+floor(p.y/cell)*256+floor(p.z/cell)
      const g=groups.get(k)
      if(g){g.p.add(p);g.n++}
      else groups.set(k,{p:p.clone(),n:1})
    }
    for(const {p,n} of groups.values()){
      p.multiplyScalar(1/n)
      const turn=rng()*6.28,lum=min(1.32,.49+.074*p.y)*(.66+.66*rng())
      const shade=[lum*.86,lum*1.04,lum*.92]
      const span=cell*(.80+.45*rng())
      for(let i=0;i<(near?3:2);i++){
        const a=turn+i*2.14
        const tangent=new V(cos(a),0,sin(a))
        const b=rng()*2.3-.76
        const up=new V(-sin(a)*cos(b),sin(b),cos(a)*cos(b))
        const normal=new V(.33*cos(a),.83+.3*rng(),.33*sin(a)).normalize()
        const start=pos.length/3
        const l=near?span*1.09:span*.99
        for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
          const r=p.clone().addScaledVector(tangent,l*x).addScaledVector(up,l*.89*y)
          put(r,normal,.50+.48*x,.50+.48*y,shade.map(k=>k*(y>0?.9:1.06)))
        }
        idx.push(start,start+1,start+2,start,start+2,start+3)
      }
    }
    console.log(name,'leaf cells',groups.size)
  }
  function finish(){
    if(!pos.length||pos.length/3>65535)throw Error('invalid vegetation '+name)
    const colors=Uint8Array.from(color,x=>min(255,round(x*198)))
    const normal=Int8Array.from(nor,x=>round(x*127))
    console.log(name,pos.length/3,'vertices',idx.length/3,'triangles')
    assets.push({name,pos:new Float32Array(pos),nor:normal,uv:new Float32Array(uv),color:colors,idx:new Uint16Array(idx)})
  }
  return {mesh,crown,finish,count:()=>pos.length/3}
}
async function surface(name,diff,size,alpha){
  let img=sharp(base+'textures/'+diff+'_diff_1k.jpg')
  if(alpha){
    const raw=await sharp(base+alpha+'_alpha.png').greyscale().raw().toBuffer()
    img=img.joinChannel(raw,{raw:{width:1024,height:1024,channels:1}})
  }
  await img.resize(size).webp({quality:83,alphaQuality:85}).toFile(out+name+'.webp')
}
for(const [n,tex,w,a] of [
  ['fronds','jacaranda_tree_leaves',1024,'jacaranda_tree'],['bark','jacaranda_tree_trunk',1024],
  ['moss','rock_moss_set_01',768],['fern','fern_02',512,'fern_02'],['shrub','shrub_03',512,'shrub_03']
])await surface(n,tex,w,a)
for(const [name,model,scale,trunk,branch,leaf,cell] of [
  ['shade','jacaranda_tree',new V(.32,.438,.34),1,0,2,.49],
  ['eucalyptus','island_tree_02',new V(1.42,3.19,1.46),0,2,1,.49]
]){
  const src=load(model),t=src(0,trunk),b=src(0,branch),l=src(0,leaf,true)
  const base=new V(0,-.09,0)
  for(let tier=0;tier<3;tier++){
    const g=batch(name+tier)
    g.mesh(t,[2600,610,95][tier],scale,base,'trunk')
    if(tier<2)g.mesh(b,[4300,700][tier],scale,base,true)
    const first=g.count()
    g.crown(l,scale,base,cell*[1,2.06,4.83][tier],tier)
    g.finish()
    assets.at(-1).foliage=first
  }
}
for(const [name,asset,i,scale] of [
  ['fern','fern_02',2,[1.24,1.25,1.24]],['tea','shrub_03',0,[8.7,3.06,7.23]],['stone','rock_moss_set_01',0,[.357,.39,.20]]
]){
  const src=load(asset)(i)
  for(const tier of [0,1]){
    const g=batch(name+tier)
    g.mesh(src,tier===0?(name==='tea'?940:520):(name==='tea'?144:94),new V(...scale),new V(0,-.022,0))
    g.finish()
  }
}
// Vertex normals are signed, colour values unsigned and UVs preserve tiling.
// Header offsets address aligned ranges so typed arrays are zero-copy on load.
let offset=0
const blocks=[]
const meta=assets.map(({name,pos,nor,uv,color,idx,foliage})=>{
  const info={name,count:pos.length/3,indices:idx.length,foliage}
  for(const [key,data] of Object.entries({pos,nor,uv,color,idx})){
    const b=Buffer.from(data.buffer)
    info[key]=offset
    blocks.push(b);offset+=b.length
    if(offset%4){const pad=4-offset%4;blocks.push(Buffer.alloc(pad));offset+=pad}
  }
  return info
})
const head=Buffer.from(JSON.stringify(meta))
const start=Math.ceil((head.length+4)/4)*4
const header=Buffer.alloc(start,32)
header.writeUInt32LE(start);head.copy(header,4)
write(out+'grove.bin',Buffer.concat([header,...blocks]))
