import * as T from './vendor/three.module.js'
import { productionKit } from './model-kit.js'
import { createTourer } from './tourer.js'
import { createLandscape } from './landscape.js'
import { hospitality,local,obstacle,platform,seat } from './places.js'
import { softwareRenderer } from './software.js'
import { atmosphere,shadow } from './atmosphere.js'
import * as dynamics from './dynamics.js'

const {sin,cos,abs,hypot,max,min,exp,atan2}=Math
const clamp=T.MathUtils.clamp
export function setup(canvas,user,photo=async()=>{}) {
  const options={antialias:!matchMedia('(pointer:coarse)').matches,alpha:false,powerPreference:'high-performance'}
  const gl=canvas.getContext('webgl2',options)
  const renderer=gl ? new T.WebGLRenderer({canvas,context:gl,...options}) : softwareRenderer(canvas)
  renderer.toneMapping=T.ACESFilmicToneMapping
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(50,1,.048,3650)
  const light=atmosphere(scene,renderer)
  const land=createLandscape(scene,user.seed,user.generator),model=createTourer({software:!gl})
  const kit=gl?productionKit(model):null
  const buildings=hospitality(scene,land,user,photo)
  scene.add(model.bike,model.rider)
  const under=shadow(true),feet=shadow(false)
  if(gl)scene.add(under,feet)
  const target=new T.Vector3()
  // Swifts bank over the tree line. Wing flex is driven by the flight
  // phase of each bird. One shared dynamic buffer for the flock.
  const wing=new T.BufferGeometry(),feathers=new T.BufferAttribute(new Float32Array(7*2*3*9),3)
  wing.setAttribute('position',feathers)
  const swifts=new T.Mesh(wing,new T.MeshBasicMaterial({color:0x242321,side:T.DoubleSide}))
  swifts.frustumCulled=false
  scene.add(swifts)
  function fly(t,x,y,z){
    swifts.visible=user.hour>5.8&&user.hour<18.6
    if(!swifts.visible)return
    const originX=Math.round(x/220)*220,originZ=Math.round(z/220)*220
    swifts.position.set(originX-ox,Math.max(26,y+24),originZ-oz)
    let k=0
    for(let i=0;i<7;i++){
      const a=t*.137+i*.116,u=cos(a)*(62+4*i),v=sin(a)*(56+4*i),h=2*sin(i*4+t*.73)
      const beat=sin(t*25+i)*Math.max(.05,sin(t*1.7+i))*.27
      const put=(r,d,l)=>feathers.setXYZ(k++,u+r*cos(a)-d*sin(a),h+l-r*.2,v+r*sin(a)+d*cos(a))
      for(const s of [-1,1]){
        put(0,.29,0);put(.28*s,.15,.06);put(0,-.26,0)
        put(.28*s,.15,.06);put(.27*s,-.05,.06);put(0,-.26,0)
        put(.28*s,.15,.06);put(.27*s,-.05,.06);put(.61*s,-.23,beat)
      }
    }
    feathers.needsUpdate=true
  }
  let ox=0,oz=0,follow=0,prior='',boom=0,efficient=false,scale=1,drag=0
  function resize(){
    const small=matchMedia('(pointer:coarse)').matches
    efficient=user.quality==='eco'||(user.quality==='auto'&&small)
    renderer.shadowMap.enabled=!efficient
    renderer.setPixelRatio(min(devicePixelRatio,efficient?1:1.65,Math.sqrt((efficient?950000:2400000)/(innerWidth*innerHeight)))*scale)
    renderer.setSize(innerWidth,innerHeight,false)
    camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()
  }
  resize()
  window.addEventListener('resize',resize)
  function refresh(p,state={},time=0){
    ox=Math.round(p.x/512)*512;oz=Math.round(p.z/512)*512
    land.update(p.x,p.z,ox,oz,{yaw:p.yaw,speed:p.speed||0,time,wetness:state.wetness,eco:efficient})
    buildings(p,ox,oz,time,state)
  }
  function blocked(x,z,r,bike=false,boom=false){
    for(const p of land.stops()){
      if(abs(x-p.x)>14||abs(z-p.z)>14)continue
      const [u,v]=local(p,x,z)
      if(obstacle(p.kind,u,v,r,bike,boom))return true
    }
    return !!land.blocked?.(x,z,r)
  }
  function visible(x,z,X,Z){
    const a=land.ground(x,z)+1.61,b=land.ground(X,Z)+.42
    for(let i=1;i<6;i++){
      const k=i/6,u=x+(X-x)*k,v=z+(Z-z)*k
      if(land.ground(u,v)>a+(b-a)*k||blocked(u,v,.04,false,true))return false
    }
    return true
  }
  function height(p){
    for(const loc of land.stops()){
      if(abs(p.x-loc.x)>12||abs(p.z-loc.z)>12)continue
      const dy=platform(loc.kind,...local(loc,p.x,p.z))
      if(dy)return land.ground(loc.x,loc.z)+dy
    }
    return land.ground(p.x,p.z,p.height,p.surfaceId)
  }
  function draw(state,dt,time){
    const {bike,walk,walking,mode,orbit,tilt,zoom,stride,pluck,braking,attack}=state
    const working=mode==='work',playing=mode==='guitar',photo=mode==='camera',intro=mode==='intro'
    const venue=working?state.workplace:playing?state.stage:mode==='break'?state.stop:null
    let p=venue?seat(venue,mode==='break'?state.activity:mode):walking?walk:bike
    const t=state.change==null?null:clamp((time-state.change)/1.22,0,1)
    const off=t==null?null:walking?t:1-t,foot=off??+walking
    const step=T.MathUtils.smoothstep(foot,.53,1),side=(state.bootSide??-1)*.405*T.MathUtils.smoothstep(foot,.08,.56)
    if(off!=null){
      const a=walk.yaw-bike.yaw
      p={...bike,x:T.MathUtils.lerp(bike.x+side*cos(bike.yaw),walk.x,step),
        z:T.MathUtils.lerp(bike.z-side*sin(bike.yaw),walk.z,step),
        yaw:bike.yaw+step*atan2(sin(a),cos(a))}
    }
    refresh(p,state,time)
    const yaw=p.yaw,x=p.x-ox,z=p.z-oz
    const distance=hypot(p.x-bike.x,p.z-bike.z)
    under.visible=model.bike.visible=distance<375
    let h=0,pitch=0
    if(model.bike.visible){
      const samples=dynamics.sampleWheels?.(bike,land)
      h=samples?.height??land.ground(bike.x,bike.z)
      pitch=Math.atan(samples?.grade??0)
      model.bike.position.set(bike.x-ox,h,bike.z-oz)
      model.bike.rotation.set(pitch,bike.yaw,0,'YXZ')
      under.position.copy(model.bike.position);under.position.y+=.018;under.rotation.copy(model.bike.rotation)
    }
    if(foot)h=T.MathUtils.lerp(h,height(p),foot)
    model.rider.visible=!photo
    model.rider.position.set(x,h,z);model.rider.rotation.set((1-foot)*pitch,yaw,0,'YXZ')
    feet.visible=foot>.48&&!photo
    feet.position.set(x,h+.018,z)
    const changed=prior!==mode+walking
    follow=changed&&off==null?yaw:follow+atan2(sin(yaw-follow),cos(yaw-follow))*(1-exp(-dt*(user.reduced?18:9)))
    prior=mode+walking
    if(photo){
      camera.position.set(x,h+1.62,z);camera.rotation.set(tilt,yaw+orbit,0,'YXZ');camera.fov=zoom
    }else{
      const wide=camera.aspect>1.08
      const portrait=clamp(1/camera.aspect-1,0,1.55)
      const speed=abs(bike.speed)
      const angle=follow+orbit+(intro?-.84+(!user.reduced?.064*sin(time*.135):0):playing?2.79:working?-.54:mode==='break'?2.51:0)
      const r=intro?(wide?max(3.39,4.93/camera.aspect):max(4.05,2.64/camera.aspect)):playing?(wide?2.62:3.68):working?(wide?2.44:3.34):T.MathUtils.lerp(4.44+speed*.033+portrait*.66,3.28,foot)
      let d=r
      const y=intro?1.11:playing?1.11:working?1.44:1.73+.16*foot+speed*.004
      if(!intro)for(let i=2;i<=13;i++){
        const l=r*i/13,u=p.x+sin(angle)*l,v=p.z+cos(angle)*l
        if(blocked(u,v,.086,false,true)||land.ground(u,v,h,p.surfaceId)>h+y+tilt-.18){d=max(.56,l-.27);break}
      }
      boom=changed||d<boom?d:boom+(d-boom)*(1-exp(-dt*6))
      const shoulder=!venue&&!playing?foot*user.shoulder*.33:0
      const dx=sin(angle)*boom+cos(angle)*shoulder,dz=cos(angle)*boom-sin(angle)*shoulder
      camera.position.set(x+dx,max(h+y+tilt,land.ground(p.x+dx,p.z+dz,h,p.surfaceId)+.32),z+dz)
      const ahead=intro?0:(1-foot)*(1.92+speed*.082)
      const centre=intro?.96:working?1.15:playing?(venue?.94:1.29):1.01+.24*foot
      target.set(x-sin(angle)*ahead,h+centre+(walking||intro?0:clamp(pitch*2,-.22,.22)),z-cos(angle)*ahead)
      camera.lookAt(target)
      camera.fov=intro?44:49-3*foot+(user.reduced?0:speed*.122)
      if(intro&&wide)camera.rotateY(min(.218,camera.aspect*.138))
      if((playing||working)&&wide)camera.rotateY(working?.142:(user.leftHand?1:-1)*Math.atan(Math.min(455,innerWidth*.56)*.428/innerHeight))
      if(!wide&&working)camera.rotateY(.225)
      if(!wide&&playing)camera.rotateY(-.081)
      if(!wide&&intro)camera.rotateX(-.132)
      if((working||playing)&&!wide)camera.rotateX(-.154)
      if(!walking&&!intro&&!user.reduced)camera.rotateZ(bike.lean*user.roll)
    }
    camera.updateProjectionMatrix()
    model.pose({walking,off,side,step,speed:bike.speed,steer:bike.steer/.53,lean:bike.lean,stride,time,braking,gear:bike.gear,playing,working,pluck,
      attack,pluckString:attack?.string,pluckDirection:attack?.direction,frets:attack?.frets,seated:!!venue&&playing,
      bootSide:state.bootSide??-1,visitorDistance:camera.position.distanceTo(model.bike.position),
      frontTravel:bike.frontTravel??0,rearTravel:bike.rearTravel??0})
    kit?.update(camera.position.distanceTo(model.bike.position))
    fly(time,p.x,h,p.z)
    light(state,camera,user,time,x,h,z,yaw,venue||state.shelter>.6)
    renderer.render(scene,camera)
    if(user.quality==='auto'&&dt>.001&&gl){
      drag+=dt>(efficient?.041:.025)?1:-.5
      drag=max(0,drag)
      if(drag>50&&scale>.74){scale-=.1;drag=0;resize()}
    }else if(user.quality!=='auto'&&scale!==1){scale=1;resize()}
  }
  return {draw,land,refresh,blocked,visible,resize,renderer,scene,camera,model,height,kit}
}
