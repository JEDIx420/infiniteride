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
  const options={antialias:true,alpha:false,powerPreference:'high-performance'}
  const gl=canvas.getContext('webgl2',options)
  const renderer=gl ? new T.WebGLRenderer({canvas,context:gl,...options}) : softwareRenderer(canvas)
  renderer.toneMapping=T.ACESFilmicToneMapping
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(50,1,.048,3650)
  const light=atmosphere(scene,renderer)
  const land=createLandscape(scene,user.seed,user.generator),model=createTourer({software:!gl})
  const jacket=model.rider.getObjectByName('Jacket')
  const kit=gl?productionKit(model):null
  const buildings=hospitality(scene,land,user,photo)
  scene.add(model.bike,model.rider)
  const under=shadow(true),feet=shadow(false),boot=shadow(false)
  boot.scale.set(.31,1,.47)
  const luggage=shadow(false),lid=shadow(false)
  luggage.scale.set(.56,1,1.62);lid.scale.set(.51,1,.51)
  if(gl)scene.add(under,feet,boot,luggage,lid)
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
    efficient=user.quality==='eco'||(user.quality==='auto'&&scale<.78)
    renderer.shadowMap.enabled=!efficient
    renderer.setPixelRatio(min(devicePixelRatio,efficient?1.2:1.85,Math.sqrt((efficient?950000:2400000)/(innerWidth*innerHeight)))*scale)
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
    boot.visible=!walking&&model.bike.visible&&abs(bike.speed)<2.5
    if(boot.visible){
      const u=(state.bootSide??-1)*.245,v=.09
      boot.position.set(u,.022,v).applyQuaternion(model.bike.quaternion).add(model.bike.position)
      boot.rotation.copy(model.bike.rotation)
      boot.material.opacity=(1-foot)*(1-T.MathUtils.smoothstep(abs(bike.speed),.3,2.5))
    }
    if(foot)h=T.MathUtils.lerp(h,height(p),foot)
    model.rider.visible=!photo
    model.rider.position.set(x,h,z);model.rider.rotation.set((1-foot)*pitch,yaw,0,'YXZ')
    feet.visible=foot>.48&&!photo
    feet.position.set(x,h+.018,z)
    const u=state.unpack??0
    lid.visible=playing&&u>.21;luggage.visible=playing&&u>.49
    if(lid.visible){
      lid.position.set(.405,.024,-.361).applyQuaternion(model.rider.quaternion).add(model.rider.position)
      lid.material.opacity=T.MathUtils.smoothstep(u,.21,.29)
    }
    if(luggage.visible){
      luggage.position.set(-.623,.024,-.168).applyQuaternion(model.rider.quaternion).add(model.rider.position)
      luggage.rotation.y=yaw
      luggage.material.opacity=T.MathUtils.smoothstep(u,.49,.57)
    }
    const changed=prior!==mode+walking
    follow=changed&&off==null?yaw:follow+atan2(sin(yaw-follow),cos(yaw-follow))*(1-exp(-dt*(user.reduced?21:14)))
    prior=mode+walking
    if(photo){
      camera.position.set(x,h+1.62,z);camera.rotation.set(tilt,yaw+orbit,0,'YXZ');camera.fov=zoom
    }else{
      const wide=camera.aspect>1.08
      const portrait=clamp(1/camera.aspect-1,0,1.55)
      const speed=abs(bike.speed)
      const sequence=playing?T.MathUtils.smoothstep(state.unpack??1,0,1):0
      const from=state.oldView?.orbit||0
      const end=from>.3?2.793:-3.49
      const travel=user.reduced?-3.49:venue?-2.95-.54*sequence:T.MathUtils.lerp(from,end,sequence)
      const lift=tilt+(playing&&!venue&&!user.reduced?(state.oldView?.tilt||0)*(1-sequence):0)
      const angle=follow+orbit+(intro?-.97+(!user.reduced?.064*sin(time*.135):0):playing?travel:working?-.79:mode==='break'?2.51:0)
      const r=intro?(wide?max(3.39,4.93/camera.aspect):max(4.05,2.64/camera.aspect)):playing?3.28-(innerWidth<720?.41:.68)*sequence:working?(wide?2.44:3.34):T.MathUtils.lerp(4.24+speed*.026+portrait*.66,3.28,foot)
      let d=r
      const y=intro?.97:playing?1.87-(venue?.57:.76)*sequence:working?1.67:1.99-.12*foot+speed*.006
      if(!intro)for(let i=2;i<=13;i++){
        const l=r*i/13,u=p.x+sin(angle)*l,v=p.z+cos(angle)*l
        if(blocked(u,v,.086,false,true)||land.ground(u,v,h,p.surfaceId)>h+y+lift-.18){d=max(.56,l-.27);break}
      }
      boom=changed||d<boom?d:boom+(d-boom)*(1-exp(-dt*6))
      const shoulder=!venue?foot*user.shoulder*.33*(1-sequence):0
      const dx=sin(angle)*boom+cos(angle)*shoulder,dz=cos(angle)*boom-sin(angle)*shoulder
      camera.position.set(x+dx,max(h+y+lift,land.ground(p.x+dx,p.z+dz,h,p.surfaceId)+.32),z+dz)
      const ahead=intro?0:(1-foot)*(2.65+speed*.107)
      const glance=angle+(!walking&&!intro&&!user.reduced?clamp(bike.yawRate*.21,-.14,.14):0)
      const centre=intro?.96:working?1.07:playing?
        T.MathUtils.lerp(1.25,venue?.95:1.17,sequence)-.43*T.MathUtils.smoothstep(u,.23,.5)*(1-T.MathUtils.smoothstep(u,.65,.88)):
        1.02+.23*foot
      target.set(x-sin(glance)*ahead,h+centre+(walking||intro?0:clamp(pitch*2,-.22,.22)),z-cos(glance)*ahead)
      camera.lookAt(target)
      camera.fov=intro?44:playing?46-sequence:48-2*foot+(user.reduced?0:speed*.195)
      if(intro&&wide)camera.rotateY(min(.218,camera.aspect*.138))
      if((playing||working)&&wide)camera.rotateY(working?.064:(user.leftHand?1:-1)*sequence*Math.atan(Math.min(455,innerWidth*.50)*.42/innerHeight))
      if(!wide&&working)camera.rotateY(.225)
      if(!wide&&playing)camera.rotateY(-.081)
      if(!wide&&intro)camera.rotateX(-.132)
      if((working||playing)&&!wide)camera.rotateX(-.154)
      if(!walking&&!intro&&!user.reduced)camera.rotateZ(bike.lean*user.roll)
    }
    model.pose({walking,off,side,step,speed:bike.speed,steer:bike.steer/.53,lean:bike.lean,stride,time,unpack:state.unpack,braking:braking||bike.brake>.08,gear:bike.gear,playing,working,pluck,
      attack,pluckString:attack?.string,pluckDirection:attack?.direction,frets:attack?.frets,seated:!!venue&&playing,
      bootSide:state.bootSide??-1,visitorDistance:camera.position.distanceTo(model.bike.position),
      frontTravel:bike.frontTravel??0,rearTravel:bike.rearTravel??0})
    const cockpit=state.visor&&!walking&&off==null&&!intro&&!photo
    camera.near=cockpit?.29:.048
    if(cockpit){
      // Use a tucked riding position over the tank. Follow the loaded frame
      // after suspension and roll, independent of the helmet's decorative bob.
      const helmet=model.sockets.visor.parent
      model.mounts.frame.localToWorld(camera.position.set(0,1.36,.085))
      jacket.visible=false
      helmet.visible=false
      const lean=user.reduced?0:bike.lean
      const glance=clamp(orbit,-1.47,1.47)+lean*.14
      camera.rotation.set(pitch-.224+clamp(tilt,-.57,.46),yaw+glance,
        lean*min(.40,user.roll*1.6),'YXZ')
      camera.fov=clamp(73-(camera.aspect-1.6)*6,66,78)
    }
    camera.updateProjectionMatrix()
    kit?.update(camera.position.distanceTo(model.bike.position),!walking&&!intro&&bike.speed>2&&user.quality!=='high')
    fly(time,p.x,h,p.z)
    light(state,camera,user,time,x,h,z,yaw,venue||state.shelter>.6)
    model.instruments?.(renderer,scene,model,cockpit,efficient,bike,pitch,time)
    renderer.render(scene,camera)
    if(cockpit)jacket.visible=true
    if(user.quality==='auto'&&dt>.001&&gl&&state.mode==='roam'){
      drag+=dt>(efficient?.041:.025)?1:-.5
      drag=max(-100,drag)
      if(drag>50&&scale>.74){scale-=.1;drag=0;resize()}
      if(drag<=-100&&scale<1){scale=min(1,scale+.1);drag=0;resize()}
    }else if(user.quality!=='auto'&&scale!==1){scale=1;resize()}
  }
  return {draw,land,refresh,blocked,visible,resize,renderer,scene,camera,model,height,kit}
}
