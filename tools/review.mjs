import { serve } from './serve.mjs'
import { mkdir,writeFile } from 'node:fs/promises'
import { once } from 'node:events'
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
const require = createRequire(import.meta.url)
const local = '/opt/homebrew/lib/node_modules/lighthouse/node_modules/puppeteer-core'
const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const puppeteer=require(process.env.PUPPETEER_PATH || (existsSync(local)?local:'../build/node_modules/puppeteer-core'))
const [name='review',root='.',action='opening',size='1280x800'] = process.argv.slice(2)
const [width,height] = size.split('x').map(Number),mobile=true
const dir='captures/'+name
await mkdir(dir,{recursive:true})
const server=serve(root,0,!['opening','cpu'].includes(action))
await once(server,'listening')
const host='http://127.0.0.1:'+server.address().port
const browser=await puppeteer.launch({executablePath:process.env.CHROME || chrome,headless:true,args:['--enable-gpu','--no-first-run','--disable-background-networking','--enable-unsafe-swiftshader',...(action==='cpu'?['--disable-webgl']:[])]})
const page=await browser.newPage()
const failures=[]
try {
  await page.setViewport({width,height,hasTouch:true,isMobile:true,isLandscape:width>height,deviceScaleFactor:1})
  await page.setUserAgent('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/142.0.0.0 Mobile Safari/537.36')
  await page.evaluateOnNewDocument(()=>Object.defineProperty(navigator,'standalone',{value:true}))
  await page.setBypassServiceWorker(true)
  if(action==='degraded')await page.evaluateOnNewDocument(()=>{
    for(const feature of ['localStorage','indexedDB','Worker']){
      Object.defineProperty(window,feature,{configurable:true,get(){throw new Error('Test unavailable '+feature)}})
    }
    const original=window.fetch
    window.fetch=(url,...args)=>String(url.url||url).includes('/model/')?Promise.reject(Error('Missing detail in test')):original(url,...args)
  })
  await page.setCacheEnabled(false)
  await page.setRequestInterception(true)
  page.on('request',r=>{
    if(r.url().startsWith(host+'/infiniteride/')||/^(blob:|data:)/.test(r.url()))r.continue()
    else{failures.push('External request: '+r.url());r.abort()}
  })
  page.on('response',r=>{if (r.status()>=400) failures.push(r.url()+' '+r.status())})
  page.on('pageerror',e=>{console.error(e);failures.push(String(e))})
  page.on('console',m=>{if(m.type()==='error'){failures.push(m.text());console.log(m.text())}})
  const snap=async id=>{await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));await page.screenshot({path:dir+'/'+id+'.jpg',quality:90})}
  await page.goto(host+'/infiniteride/',{waitUntil:'domcontentloaded'})
  await page.waitForSelector('#start:enabled',{timeout:30000})
  const metrics=await page.evaluate(()=>{
    const gl=document.querySelector('canvas').getContext('webgl2')
    return {ms:performance.now(),transfer:performance.getEntriesByType('resource').reduce((n,e)=>n+e.encodedBodySize,0),gpu:gl?.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL) || 'software'}
  })
  console.log({name,width,height,chrome:await browser.version(),...metrics})
  await snap('intro')
  await page.click('#start')
  await page.waitForSelector('#dash:not([hidden]),#foot:not([hidden])')
  await snap('chase')
  if (action!=='opening' && action!=='cpu') {
    const {exercise}=await import('./exercise.mjs')
    await exercise({page,snap,action,dir,assert,host,mobile})
  }
  await writeFile(dir+'/report.json',JSON.stringify({name,width,height,chrome:await browser.version(),...metrics,failures},null,2))
  assert.deepEqual(failures,[])
} finally {
  await browser.close()
  server.close()
}
