// Accelerated 240h integration exercise. Northbound road centre and analytical
// grade, no renderer or tile meshes. In-memory checkpoint and map storage.
import {createBike,stepBike} from '../web/dynamics.js'
import {createRoads,district,grade} from '../web/landscape.js'
import {weather} from '../web/atmosphere.js'
import {newTrip,profile,save,advance,Discoveries} from '../web/journal.js'
import assert from 'node:assert/strict'
const roads=createRoads(247,2),storage=new Map(),cells=new Map()
Object.defineProperty(globalThis,'localStorage',{value:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}})
let p=newTrip(),b=createBike(),j=0,edge=roads.edge(0,j,false),next=roads.edge(0,-1,false)
const access=async(k,data)=>data?(cells.set(k,data),k):cells.get(k)
let map=new Discoveries(access)
function centre(z){
  const e=z<edge.offset?next:edge,u=Math.max(0,Math.min(95.999999,(z-e.offset)*e.scale)),k=Math.floor(u)
  return e.points[k][0]+(u-k)*(e.points[k+1][0]-e.points[k][0])
}
let maxOff=0,checkpoint=100,lastFlush=0,nextSurvey=0,resumes=0
const land={surface(x,z){
  const d=Math.abs(centre(z)-x),asphalt=d<3.98
  maxOff=Math.max(maxOff,d)
  const sx=(grade(x+.45,z)-grade(x-.45,z))/.9,sz=(grade(x,z+.45)-grade(x,z-.45))/.9
  return {height:grade(x,z)+.005,normal:{x:-sx,y:1,z:-sz},asphalt,grip:asphalt?.98:.56,surfaceId:asphalt?'road':'ground'}
}}
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b)),c={land},speed=14
for(let i=0;i<103680000;i++){
  if(b.z<edge.offset-2){edge=next;next=roads.edge(0,--j-1,false)}
  if(i%120===0){c.wetness=weather(p,district(b.x,b.z)).wetness;advance(p,1/p.clock)}
  const sn=Math.sin(b.yaw),cs=Math.cos(b.yaw),dz=-9.5*Math.max(.28,cs),dx=centre(b.z+dz)-b.x
  const lat=2*b.speed*b.speed*(dz*sn-dx*cs)/(dx*dx+dz*dz),side=Math.min(8.05,9.81*.98*(1-.31*c.wetness))
  c.turn=clamp(lat/side,-1,1);c.throttle=clamp(.115+.45*(speed-b.speed)+1.2*b.grade,0,1);c.brake=clamp(b.speed-speed-.6,0,.2)
  const {x,z}=b;stepBike(b,c)
  const km=Math.hypot(x-b.x,z-b.z)/1000
  assert.ok(km>=0&&km<.00038&&b.frontTraction<=1.000001&&b.rearTraction<=1.000001)
  p.km+=km;p.fuel-=km/3.2;if(p.fuel<=0)p.fuel=100
  if(p.km>=nextSurvey){map.observe(b.x,b.z);nextSurvey=p.km+.008}
  if(p.km>lastFlush+1){await map.flush(true);lastFlush=p.km}
  if(p.km>=checkpoint){
    Object.assign(p,{x:b.x,z:b.z,yaw:b.yaw,surfaceId:b.surfaceId,height:b.height});p.revision++
    assert.ok(save(p));assert.deepEqual(profile(),p);assert.ok(await map.flush(true))
    if(p.revision%3===0&&process.argv.includes('--resume')){
      p=profile();b=JSON.parse(JSON.stringify(b));map=new Discoveries(access)
      map.knows(b.x,b.z);await map.flush(true);assert.ok(map.knows(b.x,b.z));resumes++
    }
    checkpoint+=100
  }
}
assert.ok(maxOff<3.98&&p.km>11000)
console.log({km:p.km,z:b.z,x:b.x,day:p.day,j,checkpoints:p.revision,resumes,maxOff,pages:cells.size})
