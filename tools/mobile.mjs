// node tools/mobile.mjs [https://example.org/infiniteride/]
// Real touch events in headless Chromium. The installed state is emulated.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { existsSync } from 'node:fs'
import { mkdir,writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { serve } from './serve.mjs'

const require=createRequire(import.meta.url)
const local='/opt/homebrew/lib/node_modules/lighthouse/node_modules/puppeteer-core'
const puppeteer=require(process.env.PUPPETEER_PATH||(existsSync(local)?local:'../build/node_modules/puppeteer-core'))
const chrome=process.env.CHROME||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const ua='Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/142.0.0.0 Mobile Safari/537.36'
const phone={width:844,height:390,deviceScaleFactor:1,hasTouch:true,isMobile:true,isLandscape:true}
const portrait={...phone,width:390,height:844,isLandscape:false}
const desktop={width:1280,height:800}
const url=process.argv[2],dir='captures/mobile-'+(url?'public':'local')
const report={emulation:true,phone,desktop,frames:[],failures:[]}
let server,browser,page
await mkdir(dir,{recursive:true})

async function frame(name){
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
  await page.screenshot({path:dir+'/'+name+'.jpg',quality:92})
  report.frames.push(name)
  console.log(name)
}
const visible=selector=>page.waitForSelector(selector,{visible:true})
async function open(viewport,installed=false,agent=ua){
  const regular=browser.defaultBrowserContext()
  if(page){
    if(page.browserContext()===regular)await page.close()
    else await page.browserContext().close()
  }
  const context=viewport===phone&&!installed?regular:await browser.createBrowserContext()
  page=await context.newPage()
  page.setDefaultTimeout(45000)
  await page.setViewport(viewport)
  if(viewport.isMobile)await page.setUserAgent(agent)
  if(installed)await page.evaluateOnNewDocument(()=>Object.defineProperty(navigator,'standalone',{value:true}))
  await page.setCacheEnabled(false)
  await page.setRequestInterception(true)
  page.on('request',r=>{
    if(r.url().startsWith(report.base)||/^(blob:|data:)/.test(r.url()))r.continue()
    else{report.failures.push('Outside application scope '+r.url());r.abort()}
  })
  page.on('response',r=>{if(r.status()>=400)report.failures.push(r.status()+' '+r.url())})
  page.on('pageerror',e=>report.failures.push(String(e)))
  page.on('console',m=>{if(m.type()==='error')report.failures.push(m.text())})
  await page.goto(report.base,{waitUntil:'domcontentloaded'})
}
async function gate(selector){
  await visible(selector)
  assert.ok(await page.evaluate(()=>document.querySelector('#game').hidden&&
    document.querySelector('#game').inert&&!document.querySelector('#gate').hidden))
  assert.equal(await page.$eval('#game',el=>el.getClientRects().length),0)
}
async function installed(){
  await visible('#game #start:enabled')
  assert.ok(await page.$eval('#gate',el=>el.hidden))
  assert.equal(await page.$eval('#error',el=>el.textContent),'')
}
async function pad(selector,id,x=.5){
  const box=await (await visible(selector)).boundingBox()
  const point={id,x:Math.round(box.x+box.width*x),y:Math.round(box.y+box.height*.5)}
  assert.ok(await page.evaluate((selector,{x,y})=>document.querySelector(selector).contains(document.elementFromPoint(x,y)),selector,point),selector+' obstructed')
  return point
}
const speed=()=>page.$eval('#speed',el=>Number(el.textContent))
const steer=()=>page.$eval('#steer',el=>Number(el.getAttribute('aria-valuenow')))
async function bank(direction){
  await page.waitForFunction(sign=>{
    const dial=document.querySelector('#bank')
    return new DOMMatrix(getComputedStyle(dial).transform).b*sign>.12
  },{},direction)
  return page.$eval('#bank',dial=>Math.round(Math.asin(new DOMMatrix(getComputedStyle(dial).transform).b)*180/Math.PI))
}
async function painted(selector){
  await visible(selector)
  assert.ok(await page.$eval(selector,c=>{
    const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data
    return new Set(new Uint32Array(pixels.buffer)).size>10
  }),selector+' is blank')
}

try {
  if(!url){server=serve('.',0);await once(server,'listening')}
  const base=new URL(url||'http://127.0.0.1:'+server.address().port+'/infiniteride/')
  if(!base.pathname.endsWith('/'))base.pathname+='/'
  base.search=base.hash=''
  report.base=base.href
  browser=await puppeteer.launch({headless:true,executablePath:chrome,args:[
    '--enable-gpu','--no-first-run','--disable-background-networking','--enable-unsafe-swiftshader'
  ]})
  report.chrome=await browser.version()
  await open(desktop)
  await gate('#qr')
  await page.$eval('#qr',img=>img.decode())
  report.manifest=await page.evaluate(async()=>{
    const url=document.querySelector('link[rel=manifest]').href
    const {start_url,scope,display,orientation,icons}=await (await fetch(url)).json()
    const dimensions=await Promise.all(icons.map(async icon=>{
      const image=new Image()
      image.src=new URL(icon.src,url)
      await image.decode()
      return image.naturalWidth+'x'+image.naturalHeight
    }))
    return {start:new URL(start_url,url).href,scope:new URL(scope,url).href,display,orientation,dimensions}
  })
  assert.equal(report.manifest.start,report.base)
  assert.equal(report.manifest.scope,report.base)
  assert.equal(report.manifest.display,'standalone')
  assert.equal(report.manifest.orientation,'landscape')
  for(const edge of ['192x192','512x512'])assert.ok(report.manifest.dimensions.includes(edge))
  await frame('desktop-install')
  await open(portrait,false,'Mozilla/5.0 (iPhone; CPU iPhone OS 18_3 like Mac OS X) AppleWebKit/605.1.15 Version/18.3 Mobile/15E148 Safari/604.1')
  await gate('#installCopy')
  assert.match(await page.$eval('#steps',el=>el.textContent),/Share.*Add to Home Screen/)
  await frame('iphone-guide')
  await open(phone)
  await gate('#installCopy')
  assert.match(await page.$eval('#steps',el=>el.textContent),/home screen/i)
  await page.waitForFunction(()=>navigator.serviceWorker.controller?.state==='activated')
  const installCheck=await page.createCDPSession()
  const manifest=await installCheck.send('Page.getAppManifest')
  assert.deepEqual(manifest.errors.filter(e=>e.critical),[])
  report.installability=await installCheck.send('Page.getInstallabilityErrors')
  assert.deepEqual(report.installability.installabilityErrors,[])
  await frame('phone-install')
  await open(portrait,true)
  await gate('#rotate')
  await frame('portrait')
  await page.waitForFunction(()=>navigator.serviceWorker.controller?.state==='activated')
  report.cache=await page.evaluate(async()=>({worker:navigator.serviceWorker.controller.scriptURL,names:await caches.keys()}))
  assert.equal(report.cache.worker,report.base+'sw.js')
  await page.setViewport(phone)
  await installed()
  await frame('landscape')

  await page.setOfflineMode(true)
  await page.reload({waitUntil:'domcontentloaded'})
  await installed()
  report.offline=await page.evaluate(()=>{
    const {type,workerStart,transferSize}=performance.getEntriesByType('navigation')[0]
    return {type,workerStart,transferSize}
  })
  assert.equal(report.offline.type,'reload')
  assert.ok(report.offline.workerStart>0,'offline navigation missed the service worker')
  assert.equal(await page.evaluate(()=>navigator.onLine),false)
  await frame('offline')
  await page.tap('#start')
  await visible('#dash')
  await painted('#map #mini')
  await frame('parked')
  const session=await page.createCDPSession()
  const touch=(type,...touchPoints)=>session.send('Input.dispatchTouchEvent',{type,touchPoints})
  const gas=await pad('#go',1)
  await touch('touchStart',gas)
  await page.waitForFunction(()=>+document.querySelector('#speed').textContent>=15)
  report.rolloutKmh=await speed()
  await touch('touchStart',gas,await pad('#steer',2,.2))
  await page.waitForFunction(()=>!!document.querySelector('#go.held')&&+document.querySelector('#steer').getAttribute('aria-valuenow')!==0)
  report.left=await steer()
  report.leftDegrees=await bank(-1)
  await frame('left')
  await touch('touchMove',gas,await pad('#steer',2,.8))
  await page.waitForFunction(left=>left*document.querySelector('#steer').getAttribute('aria-valuenow')<0,{},report.left)
  report.right=await steer()
  report.rightDegrees=await bank(1)
  assert.ok(await speed()>0)
  await frame('right')
  await touch('touchMove',await pad('#brake',1),await pad('#steer',2,.8))
  await page.waitForFunction(()=>!!document.querySelector('#brake.held')&&document.querySelector('#speed').textContent==='0')
  await touch('touchEnd')
  assert.equal(await steer(),0)
  await frame('braked')
  await page.tap('#map')
  await painted('#chart')
  await frame('field-notes')
  await page.tap('#close')

  // Change orientation mid-gesture and check cancellation before lifting.
  await touch('touchStart',await pad('#go',4),await pad('#steer',5,.2))
  await visible('#go.held')
  await page.setViewport(portrait)
  await gate('#rotate')
  assert.equal(await page.$('#move .held'),null)
  assert.equal(await steer(),0)
  await frame('rotated')
  await touch('touchCancel')
  await page.setViewport(phone)
  await visible('#dash')
  await touch('touchStart',await pad('#go',6))
  await visible('#go.held')
  const other=await page.browserContext().newPage()
  await other.bringToFront()
  assert.ok(await page.evaluate(()=>document.hidden))
  assert.equal(await page.$('#move .held'),null)
  await other.close()
  await page.bringToFront()
  await touch('touchCancel')
  await visible('#dash')
  await touch('touchStart',await pad('#brake',7))
  await page.waitForFunction(()=>document.querySelector('#speed').textContent==='0')
  await touch('touchEnd')
  await frame('resumed')
  assert.equal(await speed(),0)
  // A two-thumb session ends with a steady cruise, followed by a manual brake.
  await touch('touchStart',await pad('#go',8))
  await page.waitForFunction(()=>+document.querySelector('#speed').textContent>24)
  await touch('touchEnd')
  await page.tap('#cruise')
  await visible('#cruise[aria-pressed=true]')
  const locked=await speed()
  await new Promise(resolve=>setTimeout(resolve,800))
  assert.ok(Math.abs(await speed()-locked)<5,'cruise lost speed')
  await frame('cruise')
  await touch('touchStart',await pad('#brake',9))
  await page.waitForFunction(()=>document.querySelector('#speed').textContent==='0')
  await touch('touchEnd')
  assert.equal(await page.$eval('#cruise',b=>b.getAttribute('aria-pressed')),'false')
  await visible('#mount')
  await page.tap('#mount')
  await visible('#foot')
  await page.tap('#music')
  await visible('#unpacking')
  await frame('unpacking')
  await visible('#guitar')
  await page.tap('#down')
  await frame('strum')
  await page.tap('#pack')
  await visible('#foot')
  await page.tap('#mount')
  await visible('#dash')
  await frame('remount')
  assert.deepEqual(report.failures,[])
} catch(e){
  report.failures.push(String(e))
  await page?.screenshot({path:dir+'/failure.jpg'}).catch(()=>{})
  throw e
} finally {
  await browser?.close()
  server?.close()
  console.log(report)
  await writeFile(dir+'/report.json',JSON.stringify(report,null,2)+'\n')
}
