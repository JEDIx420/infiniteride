import {prepare} from './landscape.js'
import {pack} from './vegetation.js'
export function packet([revision,...args]){
  const result=prepare(...args)
  const transfer=Object.values(result.field).map(a=>a.buffer)
  for(const key of Object.keys(result.plants)){
    if(key==='marker'||key==='chevron')continue
    result.plants[key]=pack(result.plants[key])
    transfer.push(result.plants[key].buffer)
  }
  return {message:{revision,result},transfer}
}
if(typeof self!=='undefined')self.onmessage=({data})=>{
  const {message,transfer}=packet(data)
  self.postMessage(message,transfer)
}
