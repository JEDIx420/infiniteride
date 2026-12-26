// Encode a half panorama with a logarithmic radiance curve and preserve the
// linear rock normal map. All three Poly Haven inputs are in web/CREDITS.md.
import {readFileSync,writeFileSync} from 'node:fs'
import sharp from '../build/icon/node_modules/sharp/lib/index.js'
import {HDRLoader} from '../web/vendor/HDRLoader.js'
import {FloatType} from '../web/vendor/three.module.js'

// The 512-wide RGBE probe retains the radiance of small highlights.
const input=readFileSync('build/bikes/mossy_forest.hdr')
const src=new HDRLoader().setDataType(FloatType).parse(input.buffer.slice(input.byteOffset,input.byteOffset+input.byteLength))
const w=src.width/2,h=src.height/2
const hdr=Buffer.alloc(w*h*4)
for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const start=(y*src.width+x)*8,i=(y*w+x)*4
  const rgb=[0,1,2].map(c=>{
    const j=start+c,k=j+src.width*4,d=src.data
    return .25*(d[j]+d[j+4]+d[k]+d[k+4])
  })
  const peak=Math.max(...rgb)
  if(!peak)continue
  const e=Math.floor(Math.log2(peak))+1
  for(let c=0;c<3;c++)hdr[i+c]=Math.floor(rgb[c]*2**(8-e))
  hdr[i+3]=128+e
}
const header=Buffer.from('#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y '+h+' +X '+w+'\n')
const probe=Buffer.concat([header,hdr])
const check=new HDRLoader().setDataType(FloatType).parse(probe.buffer.slice(probe.byteOffset,probe.byteOffset+probe.byteLength))
if(check.width!==w||check.height!==h||!check.data.every(Number.isFinite))throw Error('Invalid probe')
writeFileSync('web/art/canopy.hdr',probe)

const bytes=readFileSync('build/bikes/sky.hdr')
const {data,width,height}=new HDRLoader().setDataType(FloatType).parse(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength))
const sky=Buffer.alloc(width*height/2*3)
for(let i=0;i<width*height/2;i++){
  for(let j=0;j<3;j++)sky[i*3+j]=Math.min(255,Math.round(Math.log2(1+data[i*4+j]*4)*42.5))
}
await sharp(sky,{raw:{width,height:height/2,channels:3}}).webp({quality:92}).toFile('web/art/light.webp')
for(const [file,size] of [['ledge',1024],['fracture',768]]){
  await sharp('build/bikes/'+file+'.jpg').resize(size).webp({quality:78}).toFile('web/art/'+file+'.webp')
}
