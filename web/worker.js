import {prepare} from './landscape.js'
self.onmessage=({data:[revision,...args]})=>{
  const result=prepare(...args)
  self.postMessage({revision,result},Object.values(result.field).map(a=>a.buffer))
}
