// Run after tools/motorcycle.py. Install meshoptimizer@0.25.0 in build/icon,
// gltf-validator in build. No remote references in the finished asset.
import {readFileSync,writeFileSync,copyFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import optimizer from '../build/icon/node_modules/meshoptimizer/index.js'
import {validateBytes} from '../build/node_modules/gltf-validator/index.js'
import {GLTFLoader} from '../web/vendor/GLTFLoader.js'

const ext='EXT_meshopt_compression',file='web/model/pass.glb'
const pkg='build/icon/node_modules/meshoptimizer/'
assert.equal(JSON.parse(readFileSync(pkg+'package.json')).version,'0.25.0')
copyFileSync(pkg+'LICENSE.md','web/vendor/meshoptimizer-LICENSE.md')
copyFileSync(pkg+'meshopt_decoder.module.js','web/vendor/meshopt_decoder.module.js')
const {MeshoptDecoder}=await import('../web/vendor/meshopt_decoder.module.js')
const {MeshoptEncoder}=optimizer
await Promise.all([MeshoptEncoder.ready,MeshoptDecoder.ready])

const source=readFileSync(file)
const end=20+source.readUInt32LE(12)
const doc=JSON.parse(source.subarray(20,end))
assert.equal(source.toString('ascii',0,4),'glTF')
assert.equal(source.readUInt32LE(4),2)
assert.equal(source.readUInt32LE(8),source.length)
assert.equal(doc.nodes.length,29)
assert.equal(doc.meshes.length,29)
const fresh=!doc.extensionsRequired?.includes(ext)

function compress(){
  // The Blender export is tightly packed, with one accessor per view.
  // Refuse other layouts instead of guessing stride or offset.
  assert.equal(doc.buffers.length,1)
  assert.equal(doc.extensionsUsed,undefined)
  const bin=source.subarray(end+8)
  const seen=new Set(),blocks=[]
  let offset=0
  for(const accessor of doc.accessors){
    const {count,bufferView,type}=accessor
    assert.ok(!seen.has(bufferView)&&!accessor.byteOffset&&!accessor.sparse)
    seen.add(bufferView)
    const view=doc.bufferViews[bufferView]
    assert.ok(view.buffer===0&&!view.byteStride&&!view.extensions)
    const raw=bin.subarray(view.byteOffset,view.byteOffset+view.byteLength)
    const byteStride=view.byteLength/count
    // TRIANGLES permits cyclic rotation of each face. INDICES guarantees
    // exact index order, including for shared and degenerate triangles.
    const mode=type==='SCALAR'?'INDICES':'ATTRIBUTES'
    const packed=MeshoptEncoder.encodeGltfBuffer(raw,count,byteStride,mode)
    const roundtrip=Buffer.alloc(raw.length)
    MeshoptDecoder.decodeGltfBuffer(roundtrip,count,byteStride,packed,mode)
    assert.ok(roundtrip.equals(raw),'Decoded view '+bufferView+' differs')
    view.buffer=1
    view.extensions={[ext]:{buffer:0,byteOffset:offset,byteLength:packed.length,byteStride,count,mode}}
    const padding=Buffer.alloc((-packed.length)&3)
    blocks.push(packed,padding)
    offset+=packed.length+padding.length
  }
  assert.equal(seen.size,doc.bufferViews.length)
  doc.extensionsUsed=doc.extensionsRequired=[ext]
  // Buffer 1 describes decoded offsets. The required extension stores all
  // backing bytes in buffer 0 and needs no external fallback URI.
  doc.buffers=[{byteLength:offset},{byteLength:doc.buffers[0].byteLength,extensions:{[ext]:{fallback:true}}}]
  const json=Buffer.from(JSON.stringify(doc))
  const size=json.length+((-json.length)&3)
  const out=Buffer.alloc(28+size+offset,32)
  source.copy(out,0,0,20)
  out.writeUInt32LE(out.length,8)
  out.writeUInt32LE(size,12)
  json.copy(out,20)
  out.writeUInt32LE(offset,20+size)
  out.write('BIN\0',24+size)
  Buffer.concat(blocks).copy(out,28+size)
  assert.ok(out.length<source.length)
  return out
}

const output=fresh?compress():source
const validation=await validateBytes(output,{uri:'pass.glb'})
writeFileSync('build/pass-validation.json',JSON.stringify(validation,null,2))
assert.equal(validation.issues.numErrors,0)
assert.equal(validation.issues.numWarnings,0)
// The validator does not inspect meshopt payloads. Exercise the actual
// production decoder and loader, then compare all named parts and attributes.
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
async function parse(bytes){
  const {scene}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')
  const parts=new Map()
  scene.traverse(mesh=>{if(mesh.isMesh)parts.set(mesh.name,mesh)})
  assert.equal(parts.size,29)
  return parts
}
const packed=await parse(output)
if(fresh){
  const raw=await parse(source)
  for(const [name,mesh] of raw){
    const other=packed.get(name)
    assert.ok(other,name)
    assert.deepEqual(other.matrix.elements,mesh.matrix.elements)
    assert.deepEqual(other.geometry.index.array,mesh.geometry.index.array)
    for(const key of ['position','normal','color']){
      const a=mesh.geometry.attributes[key],b=other.geometry.attributes[key]
      assert.equal(a.normalized,b.normalized)
      assert.deepEqual(a.array,b.array)
    }
  }
  writeFileSync('build/pass-uncompressed.glb',source)
  writeFileSync(file,output)
}
console.log({parts:packed.size,views:doc.bufferViews.length,errors:validation.issues.numErrors,
  warnings:validation.issues.numWarnings,bytes:[source.length,output.length],
  gzip:[gzipSync(source).length,gzipSync(output).length]})
