// Precache exactly the shipped game. The cache name changes with its bytes.
import {readdirSync,readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
const files=['./','index.html','manifest.webmanifest',...readdirSync('web',{recursive:true,withFileTypes:true})
  .filter(f=>f.isFile()&&f.name!=='LICENSE').map(f=>f.parentPath+'/'+f.name).sort()]
const hash=createHash('sha256')
for(const f of files.slice(1))hash.update(f).update(readFileSync(f))
const body=readFileSync('sw.js','utf8').split("self.addEventListener('install'")[1]
hash.update(body)
writeFileSync('sw.js',`// Generated file list and revision. Run node tools/offline.mjs after changes.
const prefix='infinite-ride-shell-'
const release=prefix+'${hash.digest('hex').slice(0,16)}'
const files=${JSON.stringify(files,null,2)}
self.addEventListener('install'${body}`)
console.log(files.length,'offline resources')
