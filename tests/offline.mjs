import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

test('the complete static app installs in a nested Pages project',async()=>{
  const base='https://example.org/infiniteride/'
  const manifest=JSON.parse(readFileSync('manifest.webmanifest'))
  for(const k of ['id','scope','start_url'])assert.equal(new URL(manifest[k],base).href,base)
  assert.equal(manifest.orientation,'landscape')
  assert.equal(manifest.display,'standalone')
  const hooks={},assets=[]
  const self={registration:{scope:base},addEventListener(type,cb){hooks[type]=cb}}
  const caches={async open(){return {async addAll(files){
    for(const r of files){
      assert.equal(r.cache,'reload')
      assert.ok(r.url.startsWith(base))
      assets.push(r.url.slice(base.length))
    }
  }}}}
  runInNewContext(readFileSync('sw.js','utf8'),{self,caches,Request,URL})
  let ready
  hooks.install({waitUntil(p){ready=p}})
  await ready
  const needed=['','index.html','manifest.webmanifest',...readdirSync('web',{recursive:true,withFileTypes:true})
    .filter(f=>f.isFile()&&f.name!=='LICENSE').map(f=>f.parentPath+'/'+f.name)]
  assert.deepEqual(assets.sort(),needed.sort())
  for(const icon of manifest.icons){
    const file=readFileSync(icon.src)
    assert.equal(file.readUInt32BE(16)+'x'+file.readUInt32BE(20),icon.sizes)
  }
})
