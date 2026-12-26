// Build-only dependencies in build/icon. No third party scripts ship in the installer.
import {createRequire} from 'node:module'
const require=createRequire(new URL('../build/icon/package.json',import.meta.url))
const sharp=require('sharp'),qr=require('qrcode')
for(const size of [180,192,512]){
  await sharp('web/mark.svg',{density:144}).resize(size,size).png().toFile('web/art/icon-'+size+'.png')
}
await qr.toFile('web/art/install.png','https://jedix420.github.io/infiniteride/',{width:360,margin:2,color:{dark:'#102524',light:'#fff6df'}})
