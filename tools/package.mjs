// Make a release from a clean snapshot of the selected revision. No local
// captures, working-tree config or Blender sources enter the Pages artifact.
import {execFileSync} from 'node:child_process'
import {gzipSync} from 'node:zlib'
import {mkdtempSync,mkdirSync,readFileSync,readdirSync,copyFileSync,cpSync,statSync} from 'node:fs'
import {join,resolve} from 'node:path'
const rev=execFileSync('git',['rev-parse','--short=12','HEAD'],{encoding:'utf8'}).trim()
mkdirSync('build',{recursive:true})
const run=mkdtempSync('build/'+rev+'-'),source=join(run,'source'),output=join(run,'infiniteride')
mkdirSync(source);mkdirSync(output)
const files=execFileSync('git',['archive','--format=tar','HEAD','index.html','sw.js','manifest.webmanifest','.nojekyll','web','package.json','tests','tools'],{maxBuffer:50e6})
execFileSync('tar',['xf','-','-C',source],{input:files})
for(const item of ['index.html','sw.js','manifest.webmanifest','.nojekyll'])copyFileSync(join(source,item),join(output,item))
cpSync(join(source,'web'),join(output,'web'),{recursive:true})
const zip=resolve(run,'infiniteride-pages.zip')
let total=0,compressed=0
for(const name of readdirSync(output,{recursive:true})){
  const file=join(output,name)
  if(!statSync(file).isFile())continue
  const data=readFileSync(file)
  if(data.subarray(0,43).toString().startsWith('version https://git-lfs'))throw Error(name+' needs Git LFS')
  if(!/^(index\.html|manifest\.webmanifest|sw\.js|\.nojekyll|web\/(?:[\w.\/-]+\.(?:css|js|glb|mp3|svg|webp|png|bin|hdr|md)|vendor\/LICENSE))$/.test(name))throw Error('Unreviewed public asset '+name)
  total+=data.length
  compressed+=Math.min(data.length,gzipSync(data).length)
}
execFileSync('zip',['-q','-X','-r',zip,'.nojekyll','index.html','sw.js','manifest.webmanifest','web'],{cwd:output})
console.log({rev,output,zip,total,compressed,zipBytes:statSync(zip).size})
if(process.argv.includes('--verify')){
  const test={cwd:source,stdio:'inherit'}
  execFileSync('npm',['test'],test)
  execFileSync('npm',['test'],{...test,env:{...process.env,RIDE_ENDURANCE:'1'}})
}
