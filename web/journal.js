// Durable player state. Geometry is never persisted or used as discovery evidence.
export const seed = 247
const legacy='infinite-ride:2:247', active='infinite-ride:current'
const prefix='infinite-ride:3:'
export const worldId=(n=seed,version=3)=>'ghats-'+version+'-1-'+n
export const profileKey=prefix+worldId()
export const tripKey=p=>prefix+p.world
export const frameKey=(p,id)=>tripKey(p)+':image:'+id
export const mapKey=p=>p.generator===1 ? legacy : tripKey(p)
export const newTrip=(n=seed,generator=3)=>({
  schema:3,seed:n,generator,catalogue:1,world:worldId(n,generator),revision:0,
  x:0,z:0,yaw:0,km:0,fuel:100,cash:18000,hour:7.12,day:1,workHours:0,
  gigs:0,shots:[],places:{},receipts:{},muted:false,quality:'auto',
  walking:false,walk:{x:0,z:0,yaw:0},steering:1,roll:.10,assist:true,reduced:false,
  leftHand:false,clock:180,weather:'auto',shoulder:1,volume:.85
})
const pose=p=>p&&['x','z','yaw'].every(k=>Number.isFinite(p[k]) && Math.abs(p[k])<1e11)
const safeId=id=>typeof id==='string' && /^[\w:.-]{1,150}$/.test(id) && !(id in Object.prototype)
export function checked(p){
  if(!pose(p)||!pose(p.walk)||p.schema!==3||![1,2,3].includes(p.generator)||p.catalogue!==1||
    !Number.isSafeInteger(p.seed)||(p.generator===1&&p.seed!==seed)||!Number.isSafeInteger(p.revision)||p.world!==worldId(p.seed,p.generator)||
    !['km','fuel','cash','hour','gigs','day','workHours','revision','steering','roll','clock','volume'].every(k=>Number.isFinite(p[k])&&p[k]>=0)||
    p.clock<1||p.hour>=24||p.fuel>100||p.steering>2||p.roll>1||p.volume>1||
    !['auto','rain','clear','mist'].includes(p.weather)||!['auto','high','eco'].includes(p.quality)||
    !Array.isArray(p.shots)||new Set(p.shots.map(s=>s?.id)).size!==p.shots.length||
    !p.shots.every(s=>safeId(s?.id)&&s.id.startsWith('frame:')&&(!s.world||s.world===p.world)&&Number.isFinite(s.km)&&typeof s.sold==='boolean')||
    ![p.places,p.receipts].every(dict=>dict && typeof dict==='object' && Object.keys(dict).every(k=>safeId(k)&&dict[k]&&typeof dict[k]==='object'))||
    !['walking','muted','leftHand','reduced'].every(k=>typeof p[k]==='boolean')||
    ![1,-1].includes(p.shoulder)) throw Error('Unreadable trip or unknown version')
  return p
}
export async function reconcile(p,access){
  let key=tripKey(p)
  try{
    const last=localStorage.getItem(active)
    if(/^infinite-ride:3:ghats-[123]-1-\d+$/.test(last))key=last
  }catch{}
  for(const id of [key,key+':backup']){
    try{
      const durable=checked(await access(id))
      if(tripKey(durable)===key)return key!==tripKey(p)||durable.revision>p.revision?durable:p
    }catch{}
  }
  return p
}
export function profile(onError=()=>{}) {
  try {
    const key=localStorage.getItem(active)
    if(key?.startsWith(prefix)){
      for (const id of [key,key+':backup']) {
        try {const p=checked(JSON.parse(localStorage.getItem(id)));if(key===tripKey(p))return p}
        catch {onError('A damaged save was found. Checking the backup.')}
      }
    } else if(localStorage.getItem(legacy)) {
      const p=checked({...newTrip(seed,1),...JSON.parse(localStorage.getItem(legacy))})
      save(p) // Original profile, image IDs and map pages stay in place.
      return p
    }
  } catch {onError('Local storage unavailable or damaged.')}
  return newTrip()
}
export function save(user) {
  try {
    const key=tripKey(user),old=localStorage.getItem(key)
    if(old) {
      try { checked(JSON.parse(old));localStorage.setItem(key+':backup',old) }
      catch { /* Keep the most recent readable backup. */ }
    }
    localStorage.setItem(key,JSON.stringify(checked(user)))
    localStorage.setItem(active,key)
    return true
  } catch {return false}
}
export function trips(){
  try {
    return Object.keys(localStorage).filter(k=>k.startsWith(prefix)&&!k.endsWith(':backup')).flatMap(k=>{
      try {return [checked(JSON.parse(localStorage.getItem(k)))]}catch{return []}
    })
  }catch{return []}
}
export function advance(p,hours){
  p.day=(p.day||1)+Math.floor((p.hour+hours)/24)
  p.hour=(p.hour+hours)%24
}
export function remember(p,place){
  return p.places[place.id]??={visits:0,sets:0,prints:0}
}
// Settle against cumulative active milliseconds, so checkpoints and pauses
// never round partial pay twice. All amounts in the ledger are integer paise.
export function work(p,seconds,id='work'){
  if(!(seconds>0&&Number.isFinite(seconds)))return
  const r=((p.receipts??={})[id]??={type:'work',seconds:0,paise:0})
  if(r.closed)return
  r.seconds+=seconds
  const total=Math.round(r.seconds*1250)
  p.cash=(Math.round(p.cash*100)+total-r.paise)/100
  r.paise=total
  p.workHours+=seconds/60
  advance(p,seconds/60)
}
export function settle(p,id,kind,place,notes=0){
  if(p.receipts[id])return false
  if(kind==='gig'&&(!(notes>=18)||!['cafe','coffee'].includes(place.kind)))return false
  if(!({gig:['cafe','coffee'],sleep:['lodge'],coffee:['cafe','coffee'],fuel:['fuel']})[kind]?.includes(place.kind))return false
  const price=({coffee:-60,sleep:-600,gig:350,fuel:0})[kind]
  const delta=p.cash+price<0?0:price
  p.receipts[id]={type:kind,paise:delta*100,place:place.id,day:p.day}
  p.cash=(Math.round(p.cash*100)+delta*100)/100
  const mem=remember(p,place)
  if(kind==='gig'){p.gigs++;mem.sets++}
  if(kind==='coffee')advance(p,.5)
  if(kind==='sleep'){p.day++;p.hour=7.15}
  if(kind==='fuel')p.fuel=100
  return true
}
export function sell(p,id,place) {
  const shot=p.shots.find(s=>s.id===id),key='print:'+id
  if(!shot||shot.sold||p.receipts?.[key])return false
  shot.sold=true
  p.cash=(Math.round(p.cash*100)+25000)/100
  if(place){
    shot.buyer=place.id
    const mem=remember(p,place)
    mem.prints++;mem.frame=id
  }
  ;(p.receipts??={})[key]={type:'print',paise:25000,place:place?.id}
  return true
}

export function openStorage(onError) {
  let db
  const ready = new Promise(resolve => {
    try {
      const request = indexedDB.open('infinite-ride-local', 1)
      request.onupgradeneeded = () => request.result.createObjectStore('journal')
      request.onsuccess = () => { db = request.result; resolve() }
      request.onerror = request.onblocked = () => { onError(); resolve() }
    } catch { onError(); resolve() }
  })
  async function access(key, value) {
    await ready
    if (!db) return undefined
    return new Promise(resolve => {
      try {
        const tx = db.transaction('journal', value === undefined ? 'readonly' : 'readwrite')
        const store = tx.objectStore('journal')
        let req
        if(value instanceof Uint8Array){
          const read=store.get(key)
          read.onsuccess=()=>{
            const merged=value.slice()
            if(read.result instanceof Uint8Array)for(let i=0;i<128;i++)merged[i]|=read.result[i]
            req=store.put(merged,key)
          }
        }else req=value===undefined?store.get(key):store.put(value,key)
        tx.oncomplete = () => resolve(req.result)
        tx.onabort = () => { onError(); resolve() }
      } catch { onError(); resolve() }
    })
  }
  // Each checkpoint commits wallet, receipts, exhibits and all supplied
  // originals in one transaction. Never hold a transaction over an await.
  access.commit=async (p,items=[],replaceMap=false)=>{
    const snapshot=structuredClone(checked(p)),key=tripKey(p)
    await ready
    if(!db)return false
    return new Promise(resolve=>{
      try {
        const tx=db.transaction('journal','readwrite'), store=tx.objectStore('journal')
        const read=store.get(key)
        read.onsuccess=()=>{
          let prior
          try{prior=checked(read.result)}catch{}
          if(prior&&tripKey(prior)===key){
            if(prior.revision>snapshot.revision){tx.abort();return}
            store.put(prior,key+':backup')
          }
          const write=()=>{
            for(const [k,v] of items)store.put(v,k)
            store.put(snapshot,key)
          }
          if(!replaceMap)return write()
          const root=mapKey(p)+':'
          const cursor=store.openKeyCursor(IDBKeyRange.bound(root,root+'~'))
          cursor.onsuccess=()=>{
            const entry=cursor.result
            if(!entry)return write()
            if(/^-?\d+:-?\d+$/.test(entry.key.slice(root.length)))store.delete(entry.key)
            entry.continue()
          }
        }
        tx.oncomplete=()=>resolve(true)
        tx.onabort=()=>{onError();resolve(false)}
      }catch{onError();resolve(false)}
    })
  }
  access.pages=async p=>{
    await ready
    if(!db)throw Error('No local journal')
    return new Promise((resolve,reject)=>{
      const root=mapKey(p)+':',pages=[]
      const cursor=db.transaction('journal').objectStore('journal').openCursor(IDBKeyRange.bound(root,root+'~'))
      cursor.onerror=()=>reject(cursor.error)
      cursor.onsuccess=()=>{
        const c=cursor.result
        if(!c)return resolve(pages)
        if(c.value instanceof Uint8Array)pages.push([c.key.slice(root.length),Array.from(c.value)])
        c.continue()
      }
    })
  }
  return access
}

// 32x32 eight-metre cells per 256 m page. One bit per cell, 128 bytes of payload.
export class Discoveries {
  constructor(access, onChange = () => {}, key=profileKey, visible=()=>true) {
    this.key=key
    this.visible=visible
    this.access = access
    this.onChange = onChange
    this.pages = new Map()
    this.px = this.pz = Infinity
  }
  page(i, j) {
    const id = this.key + ':' + Math.floor(i/32) + ':' + Math.floor(j/32)
    let page = this.pages.get(id)
    if (!page) {
      page = { writing:false, data: new Uint8Array(128), dirty: false, loaded: false }
      this.pages.set(id, page)
      page.ready=this.access(id).then(old => {
        if (old instanceof Uint8Array&&old.length===128) for (let n=0; n<128; n++) page.data[n] |= old[n]
        page.loaded = true
        this.onChange()
      })
    }
    return page
  }
  observe(x, z) {
    if (Math.hypot(x-this.px, z-this.pz) < 2) return
    this.px = x; this.pz = z
    const u = Math.floor(x/8), v = Math.floor(z/8)
    for (let a=-3; a<=3; a++) for (let b=-3;b<=3;b++) {
      const i=u+a, j=v+b
      if (Math.hypot(8*i+4-x, 8*j+4-z) > 23) continue
      const page = this.page(i,j), bit=(j&31)*32+(i&31)
      if (!(page.data[bit>>3] & (1<<(bit&7)))) {
        if(!this.visible(x,z,8*i+4,8*j+4))continue
        page.data[bit>>3] |= 1<<(bit&7)
        page.dirty = true
      }
    }
  }
  knows(x,z) {
    const i = Math.floor(x/8), j = Math.floor(z/8)
    const bit=(j&31)*32+(i&31)
    return !!(this.page(i,j).data[bit>>3] & (1<<(bit&7)))
  }
  async flush(wait=false) {
    if(wait)await Promise.all([...this.pages.values()].map(page=>page.ready))
    const writes=[]
    for(const [id,page] of this.pages){
      if(!page.loaded)continue
      if(page.writing){writes.push(page.writing);continue}
      if(page.dirty){
        page.dirty=false
        page.writing=this.access(id,page.data.slice()).then(key=>{
          page.writing=false
          if(key===undefined)page.dirty=true
        })
        writes.push(page.writing)
      }else if(this.pages.size>40)this.pages.delete(id)
    }
    await Promise.all(writes)
    return ![...this.pages.values()].some(page=>page.dirty)
  }
}
