import {frameKey,checked,mapKey,save,tripKey} from './journal.js'

export async function archive(p,access,log,photo){
  if(!await log.flush(true))throw Error('Map changes are still pending. Try again after saving.')
  const state=structuredClone(p),images=[]
  for(const shot of state.shots){
    const blob=await photo(shot.id)
    if(!blob)throw Error('An original photograph is missing')
    const data=await new Promise((resolve,reject)=>{
      const reader=new FileReader()
      reader.onload=()=>resolve(reader.result.split(',')[1])
      reader.onerror=reject
      reader.readAsDataURL(blob)
    })
    images.push([shot.id,data])
  }
  const pages=await access.pages(state)
  return new Blob([JSON.stringify({state,pages,images})],{type:'application/json'})
}
export async function restore(file,access){
  const {state,pages,images}=JSON.parse(await file.text())
  const p=checked(state),items=[],seen=new Set()
  if(!Array.isArray(pages)||!Array.isArray(images)||images.length!==p.shots.length)throw Error()
  for(const [key,bytes] of pages){
    if(!/^-?\d+:-?\d+$/.test(key)||!Array.isArray(bytes)||bytes.length!==128||
      bytes.some(v=>!Number.isInteger(v)||v<0||v>255))throw Error()
    if(seen.has(key))throw Error()
    seen.add(key)
    items.push([mapKey(p)+':'+key,new Uint8Array(bytes)])
  }
  for(const [i,[key,b64]] of images.entries()){
    if(key!==p.shots[i].id||!key.startsWith('frame:')||typeof b64!=='string'||!b64.startsWith('/9j/'))throw Error()
    const bytes=Uint8Array.from(atob(b64),s=>s.charCodeAt(0))
    const blob=new Blob([bytes],{type:'image/jpeg'})
    const image=await createImageBitmap(blob)
    image.close()
    items.push([frameKey(p,key),blob])
  }
  let revision=0
  try{revision=checked(await access(tripKey(p))).revision}catch{}
  p.revision=Math.max(revision,p.revision)+1
  if(!await access.commit(p,items,true))throw Error('Journal storage unavailable')
  return {user:p,active:save(p)}
}
