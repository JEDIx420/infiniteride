import * as T from './vendor/three.module.js'
import { createTourer } from './tourer.js'
import { createLandscape } from './landscape.js'
import { makeVenue } from './venues.js'
import { softwareRenderer } from './software.js'
import { seed } from './journal.js'

export function setup(canvas,user) {
  const options={antialias:!matchMedia('(pointer:coarse)').matches,alpha:false,powerPreference:'high-performance'}
  const gl=canvas.getContext('webgl2',options)
  const renderer=gl ? new T.WebGLRenderer({canvas,context:gl,...options}) : softwareRenderer(canvas)
  renderer.toneMapping=T.ACESFilmicToneMapping
  renderer.toneMappingExposure=1.05
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(50,1,.065,1200)
  scene.fog=new T.Fog(0xebd9c1,50,470)
  const sky=new T.Mesh(new T.SphereGeometry(1050,40,24),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{ day:{value:1},sunDir:{value:new T.Vector3()} },
    vertexShader:'varying vec3 v; void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec3 v;uniform float day;uniform vec3 sunDir;
    void main(){
      vec3 d=normalize(v);
      float s=max(0.,dot(d,sunDir));
      vec3 sky=mix(vec3(1.1,.79,.55),vec3(.155,.42,.68),pow(max(0.,d.y),.53));
      sky+=vec3(1.,.68,.26)*(.5*pow(s,14.)+2.7*pow(s,220.)+3.*smoothstep(.99982,.99993,s));
      gl_FragColor=vec4(mix(vec3(.012,.027,.065),sky,day),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
  }))
  scene.add(sky)
  // Equirectangular light field for clearcoat reflections without an external HDR download.
  const envCanvas=document.createElement('canvas')
  envCanvas.width=512;envCanvas.height=256
  const ctx=envCanvas.getContext('2d'), grad=ctx.createLinearGradient(0,0,0,256)
  for(const [v,c] of [[0,'#648bb5'],[.33,'#e5f6ff'],[.49,'#ffefcb'],[.52,'#38564a'],[.8,'#45423f'],[1,'#171718']])grad.addColorStop(v,c)
  ctx.fillStyle=grad;ctx.fillRect(0,0,512,256)
  ctx.fillStyle='#ffffff';ctx.fillRect(28,72,170,21);ctx.fillRect(360,95,68,28)
  const env=new T.CanvasTexture(envCanvas);env.mapping=T.EquirectangularReflectionMapping;env.colorSpace=T.SRGBColorSpace
  scene.environment=env
  const sun=new T.DirectionalLight(0xffe1af,2.7), fill=new T.HemisphereLight(0xd9efff,0xe0b691,1.65)
  sun.castShadow=true;Object.assign(sun.shadow.camera,{left:-18,right:18,top:18,bottom:-18,near:1,far:105})
  sun.shadow.mapSize.set(1024,1024);sun.shadow.bias=-.0004;sun.shadow.normalBias=.018
  renderer.shadowMap.type=T.PCFSoftShadowMap
  const headlamp=new T.SpotLight(0xffeac8,0,60,.45,.6,1.2)
  scene.add(sun,sun.target,fill,headlamp,headlamp.target)
  const land=createLandscape(scene,seed), model=createTourer()
  scene.add(model.bike,model.rider)
  const templates=new Map(), buildings=new Map()
  const dark=new T.Color(0x243547),haze=new T.Color(0xebd9c1)
  const temp=new T.Vector3()
  let ox=0,oz=0,follow=0,prior='',lastStops=null
  function resize(){
    const small=matchMedia('(pointer:coarse)').matches
    const efficient=user.quality==='eco'||(user.quality==='auto' && small)
    renderer.shadowMap.enabled=!efficient
    renderer.setPixelRatio(Math.min(devicePixelRatio,efficient?1:1.65,Math.sqrt((efficient?1150000:2900000)/(innerWidth*innerHeight))))
    renderer.setSize(innerWidth,innerHeight,false)
    camera.aspect=innerWidth/innerHeight; camera.updateProjectionMatrix()
  }
  resize()
  window.addEventListener('resize',resize)
  function refresh(p){
    const x=Math.round(p.x/512)*512,z=Math.round(p.z/512)*512,changed=x!==ox||z!==oz
    ox=x;oz=z
    land.update(p.x,p.z,ox,oz)
    const stops=land.stops()
    if (changed || stops!==lastStops) {
      lastStops=stops
      const active=new Set(stops.map(s=>s.id))
      for(const [id,obj] of buildings) if(!active.has(id)){scene.remove(obj);buildings.delete(id)}
      for(const place of stops){
        if(!templates.has(place.kind)) templates.set(place.kind,makeVenue(place.kind))
        if(!buildings.has(place.id)){
          const group=templates.get(place.kind).clone()
          scene.add(group);buildings.set(place.id,group)
        }
        const group=buildings.get(place.id)
        group.position.set(place.x-ox,land.ground(place.x,place.z),place.z-oz)
        group.rotation.y=place.yaw
      }
    }
  }
  function blocked(x,z,r){
    for (const p of land.stops()){
      const dx=x-p.x,dz=z-p.z
      if(Math.abs(dx)>14||Math.abs(dz)>14)continue
      const u=dx*Math.cos(p.yaw)-dz*Math.sin(p.yaw)
      const v=dx*Math.sin(p.yaw)+dz*Math.cos(p.yaw)
      if(Math.abs(u)<5.25+r && v> -8.1-r && v< -1.06+r) return true
    }
    return false
  }
  function draw(state,dt,time){
    const {bike,walk,walking,mode,orbit,tilt,zoom,stride,pluck,braking}=state
    const working=mode==='work', playing=mode==='guitar', photo=mode==='camera', intro=mode==='intro'
    let p=walking?walk:bike
    const venue=state.workplace
    if(working&&venue){
      // The fold-out desk sits in the outdoor seating area with its own stool.
      const sn=Math.sin(venue.yaw), cs=Math.cos(venue.yaw)
      p={x:venue.x-2.8*cs+1.35*sn, z:venue.z+2.8*sn+1.35*cs, yaw:venue.yaw}
    }
    refresh(p)
    const h=land.ground(p.x,p.z), yaw=p.yaw, x=p.x-ox,z=p.z-oz
    model.bike.visible=!walking||Math.hypot(walk.x-bike.x,walk.z-bike.z)<410
    if(model.bike.visible){
      model.bike.position.set(bike.x-ox,land.ground(bike.x,bike.z),bike.z-oz)
      model.bike.rotation.set(bike.pitch,bike.yaw,0,'YXZ')
    }
    model.rider.visible=!photo
    model.rider.position.set(x,h,z);model.rider.rotation.set(walking?0:bike.pitch,yaw,0,'YXZ')
    model.pose({walking,speed:bike.speed,steer:bike.steer/.53,lean:bike.lean,stride,time,braking,gear:bike.gear,playing,working,pluck})
    const sunAngle=(user.hour-6)/12*Math.PI,day=T.MathUtils.smoothstep(Math.sin(sunAngle),-.23,.34)
    const sd=sky.material.uniforms.sunDir.value.set(-.48*Math.cos(sunAngle),Math.max(.11,Math.sin(sunAngle)),-.82).normalize()
    sky.material.uniforms.day.value=day
    sun.target.position.set(x,h,z);sun.position.copy(sun.target.position).addScaledVector(sd,48)
    sun.intensity=day*2.7;fill.intensity=.31+day*1.32;scene.environmentIntensity=.15+day*.5
    scene.fog.color.copy(dark).lerp(haze,day)
    headlamp.intensity=walking?0:(1-day)*320
    headlamp.position.set(x,h+1.1,z)
    headlamp.target.position.set(x-Math.sin(yaw)*11,h,z-Math.cos(yaw)*11)
    follow=prior!==mode?yaw:follow+Math.atan2(Math.sin(yaw-follow),Math.cos(yaw-follow))*(1-Math.exp(-dt*10))
    prior=mode
    if(photo){
      camera.position.set(x,h+1.62,z);camera.rotation.set(tilt,yaw+orbit,0,'YXZ');camera.fov=zoom
    } else {
      const wide=camera.aspect>1.08
      const a=follow+orbit+(intro?-.97:playing?2.66:working?1.24:0)
      const r=intro?(wide?Math.max(3.36,4.95/camera.aspect):Math.max(4.15,2.53/camera.aspect)):playing?(wide?3.25:4.38):working?(wide?2.85:3.65):walking?3.6:4.55+Math.abs(bike.speed)*.041
      let d=r
      for(let i=1;i<=12;i++){
        const l=r*i/12
        if(blocked(p.x+Math.sin(a)*l,p.z+Math.cos(a)*l,.12)){d=Math.max(.68,l-.35);break}
      }
      const dx=Math.sin(a)*d,dz=Math.cos(a)*d
      const y=intro?1.03:playing||working?1.35:walking?1.92:1.74
      camera.position.set(x+dx,Math.max(h+y+tilt,land.ground(p.x+dx,p.z+dz)+.42),z+dz)
      const ahead=walking||intro?0:2
      temp.set(x-Math.sin(a)*ahead, h+(intro?.99:working?.78:playing?1:walking?1.22:1.08),z-Math.cos(a)*ahead)
      camera.lookAt(temp)
      camera.fov=intro?44:walking?48:50+Math.abs(bike.speed)*.19
      if(intro&&wide)camera.rotateY(Math.min(.225,camera.aspect*.138))
      if((playing||working)&&wide)camera.rotateY(-.22)
      if(!wide&&intro)camera.rotateX(-.16)
      if((working||playing)&&!wide){camera.rotateX(-.165);camera.rotateY(-.045)}
    }
    camera.updateProjectionMatrix();sky.position.copy(camera.position)
    renderer.render(scene,camera)
  }
  return {draw,land,refresh,blocked,resize,renderer}
}
