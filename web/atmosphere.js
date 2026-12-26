import * as T from './vendor/three.module.js'

const clamp=T.MathUtils.clamp, smooth=T.MathUtils.smoothstep
export function weather(user,region){
  const h=user.hour+(user.day-1)*24
  const storm=.52*Math.sin((h-8.12)*1.83)+.21*Math.sin((h-8)*4.2)+.22*Math.sin((h-7)*.72)+(region==='Rain forest'?.33:region==='Dry plateau'?-.38:0)
  const auto=user.weather==='auto'
  return {
    rain:auto?smooth(storm,.085,.67):+(user.weather==='rain'),
    mist:auto?clamp(.28+storm*.43,.12,.75):user.weather==='mist'?1:user.weather==='rain'?.72:0,
    wetness:auto?clamp(.24+storm+.84*Math.exp(-Math.abs(h-7.4)*.85),.04,1):user.weather==='clear'?.04:.95
  }
}

// The sky is evaluated on a sphere in view space. A repeatable noise field
// supplies cloud banks, thin cirrus and pinpoints at night.
const shader=`
varying vec3 v;
uniform float day,clock,rain,mist,alt,elevation;
uniform vec2 valley;
uniform vec3 sunDir;
uniform sampler2D noiseField, panorama;
uniform float skyBlend;
float fbm(vec2 p){
  float f=0.,a=.55;
  for(int i=0;i<6;i++){
    f+=texture2D(noiseField,p).r*a;
    p=mat2(1.61,1.32,-1.32,1.61)*p;
    a*=.48;
  }
  return f;
}
void main(){
  vec3 d=normalize(v);
  float y=clamp(d.y,0.,1.);
  float s=max(0.,dot(d,sunDir)), low=1.-smoothstep(.1,.68,alt);
  vec2 p=d.xz/(y+.11)*.016+vec2(.00012*clock,.021);
  float cloud=fbm(p);
  float thickness=smoothstep(.48-.135*rain,.71,cloud);
  float flame=pow(s,8.)*low;
  vec3 horizon=mix(vec3(.83,1.02,1.14),vec3(2.05,.94,.36),low*.92);
  vec3 zenith=mix(vec3(.043,.21,.46),vec3(.066,.236,.385),low);
  vec3 col=mix(horizon,zenith,pow(y,.33));
  col+=vec3(1.65,.63,.145)*flame;
  vec3 vapor=mix(vec3(1.,1.,.99),vec3(1.25,.83,.58),low);
  vapor*=1.68-1.32*thickness;
  vapor+=vec3(3.,1.94,1.05)*pow(s,12.)*(1.-thickness);
  col=mix(col,vapor,thickness*smoothstep(0.,.15,y));
  // The source sun lies at 1255/2048 of the horizon. Rotate with the
  // simulated sun and fade the low cloud deck under heavy weather.
  if(skyBlend>0.){
    float azimuth=atan(d.x,-d.z)-atan(sunDir.x,-sunDir.z);
    vec2 uv=vec2(.61279+azimuth*.159155,asin(y)*.63662);
    vec3 sky=(exp2(texture2D(panorama,uv).rgb*6.)-1.)*.25;
    sky=mix(sky*vec3(.42,.57,.72),sky*vec3(.85,.69,.60),low*.86);
    sky+=.35*flame*vec3(1.,.58,.3);
    col=mix(col,sky,skyBlend*smoothstep(-.08,.064,d.y)*(1.-.7*rain));
  }
  col=mix(col,vec3(.21,.30,.38)*(1.6-.68*thickness),rain*.92);
  col+=vec3(1.,.68,.33)*(1.-.96*rain)*(.6*pow(s,28.)+vec3(3.8,2.72,1.04)*pow(s,380.)+16.*smoothstep(.99972,.99987,s));
  // Distant arêtes and valley cloud below the summit. Sample a continuous
  // cylinder of directions, avoiding a seam as the heading crosses north.
  float high=smoothstep(38.,450.,elevation);
  if(high>0. && d.y<.42){
    vec2 ray=normalize(d.xz+vec2(.00001));
    float h=clamp(elevation/1000.,0.,1.3);
    vec3 sunFog=mix(vec3(.23,.375,.47),vec3(1.4,.83,.48),low*(.21+flame));
    vec3 valleyColor=mix(sunFog*1.6,col,smoothstep(-.14,.17,d.y));
    for(int layer=0;layer<4;layer++){
      float i=float(layer);
      vec2 uv=ray*(.019+i*.0065)+valley*(.0000017+i*.0000016)+vec2(.17,.028)*i;
      float n=fbm(uv);
      float shoulder=abs(n-.51);
      float skyline=.136+.33*(n-.49)-.047*i-.052*h*(1.+i*.27)-.105*shoulder;
      float inside=1.-smoothstep(skyline-.002,skyline+.002,d.y);
      // Break the silhouette into spurs which descend into the mist.
      float slope=skyline-d.y;
      vec2 axis=vec2(-ray.y,ray.x);
      vec2 g=uv+axis*(slope*.021*sin(83.*n)+.004*d.y)+ray*d.y*.018;
      float facet=texture2D(noiseField,4.*g).r-.5;
      float ribs=texture2D(noiseField,17.*g).r-.5;
      float scrub=texture2D(noiseField,65.*g).r-.5;
      float lit=clamp(.41+facet+.5*ribs+.29*scrub,0.,1.);
      vec3 stone=mix(vec3(.027,.068,.079),vec3(.173,.235,.19),lit);
      stone+=sunFog*(.24+.4*flame)*smoothstep(.61,.94,lit);
      float veil=clamp(.68-.166*i+2.25*(skyline-d.y)+rain*.16+mist*.09,.1,.96);
      valleyColor=mix(valleyColor,mix(stone,sunFog,veil),inside);
    }
    float vaporBand=exp(-abs(d.y+.08+h*.055)*8.);
    float sea=fbm(ray*.071+valley*.000012+vec2(.000023*clock,.053*d.y));
    valleyColor=mix(valleyColor,sunFog*1.75,.45*vaporBand*smoothstep(.29,.68,sea));
    col=mix(col,valleyColor,high*(1.-smoothstep(.21,.39,d.y)));
  }
  vec3 night=mix(vec3(.035,.057,.11),vec3(.002,.005,.021),pow(y,.39));
  float stars=texture2D(noiseField,d.xz*2.17/(y+.35)).r;
  night+=vec3(.95,.92,.82)*smoothstep(.967,1.,stars)*smoothstep(.05,.34,y)*(1.-rain);
  night+=vec3(.27,.38,.62)*pow(max(0.,dot(d,normalize(vec3(-.34,.55,-.94)))),60.);
  gl_FragColor=vec4(mix(night,col,day),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
function field(){
  const pixels=new Uint8Array(256*256)
  let n=247
  for(let i=0;i<pixels.length;i++){n=(Math.imul(n,1664525)+1013904223)>>>0;pixels[i]=n>>>24}
  const tex=new T.DataTexture(pixels,256,256,T.RedFormat)
  tex.minFilter=tex.magFilter=T.LinearFilter;tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.needsUpdate=true
  return tex
}
function reflectedLight(){
  const c=document.createElement('canvas')
  c.width=1024;c.height=512
  const ctx=c.getContext('2d'),g=ctx.createLinearGradient(0,0,0,512)
  for(const [y,color] of [[0,'#518bc4'],[.29,'#d9f4ff'],[.42,'#fbeacf'],[.48,'#ffeece'],[.52,'#252e27'],[.57,'#514b38'],[1,'#101418']])g.addColorStop(y,color)
  ctx.fillStyle=g;ctx.fillRect(0,0,1024,512)
  for(let i=0;i<550;i++){
    const x=(i*157.435)%1024
    const y=227-43*Math.sin(x*.019)-23*Math.sin(3*i)-39*Math.cos(x*.043)
    ctx.fillStyle=['#152226','#313b2a','#414827','#182b29'][i%4]
    ctx.beginPath();ctx.ellipse(x,y,15,9,i,0,Math.PI*2);ctx.fill()
    ctx.fillRect(x,y,3,265-y)
  }
  ctx.fillStyle='#ffffff';ctx.fillRect(40,98,288,20);ctx.fillRect(557,112,257,16)
  const tex=new T.CanvasTexture(c)
  tex.mapping=T.EquirectangularReflectionMapping;tex.colorSpace=T.SRGBColorSpace
  return tex
}
export function shadow(bike){
  const c=document.createElement('canvas');c.width=128;c.height=256
  const ctx=c.getContext('2d')
  function spot(y,w,h,a){
    ctx.save();ctx.translate(64,y);ctx.scale(w,h)
    const g=ctx.createRadialGradient(0,0,0,0,0,1)
    g.addColorStop(0,'rgba(5,7,12,'+a+')');g.addColorStop(.48,'rgba(5,7,12,'+a*.58+')');g.addColorStop(1,'rgba(5,7,12,0)')
    ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore()
  }
  spot(128,64,126,bike?.78:.6)
  if(bike)for(const y of [65,191])spot(y,27,37,.97)
  const plane=new T.Mesh(new T.PlaneGeometry(bike?1.46:.82,bike?2.76:.92).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}))
  plane.renderOrder=1
  return plane
}
function shower(){
  const positions=new Float32Array(1600*6),geo=new T.BufferGeometry()
  const attr=new T.BufferAttribute(positions,3).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('position',attr)
  const mesh=new T.LineSegments(geo,new T.LineBasicMaterial({color:0xc9e6ff,transparent:true,opacity:.21,depthWrite:false}))
  mesh.frustumCulled=false
  mesh.userData.tick=(camera,time,rain,cover)=>{
    mesh.visible=rain>.02
    if(!mesh.visible)return
    const n=Math.floor(rain*1600)
    geo.setDrawRange(0,n*2)
    mesh.position.copy(camera.position)
    for(let i=0;i<n;i++){
      const x=(i*13.279+time*.6)%18-9,z=(i*5.60437)%18-9
      const y=6-(i*7.99301+time*10)%11-(cover&&Math.abs(x)<3.8&&Math.abs(z)<3.8?12:0)
      let j=i*6
      positions[j++]=x;positions[j++]=y;positions[j++]=z
      positions[j++]=x+.018;positions[j++]=y-.3;positions[j]=z
    }
    attr.needsUpdate=true
  }
  return mesh
}
export function atmosphere(scene,renderer){
  const uniforms={panorama:{value:null},skyBlend:{value:0},valley:{value:new T.Vector2()},elevation:{value:0},day:{value:1},clock:{value:0},mist:{value:0},rain:{value:0},alt:{value:.25},sunDir:{value:new T.Vector3()},noiseField:{value:field()}}
  const sky=new T.Mesh(new T.SphereGeometry(3300,44,24),new T.ShaderMaterial({
    uniforms,side:T.BackSide,depthWrite:false,
    vertexShader:'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:shader
  }))
  const sun=new T.DirectionalLight(0xffe7c2),fill=new T.HemisphereLight(0xd4edff,0xd0a779)
  const lamp=new T.SpotLight(0xfff0d2,0,65,.42,.59,1.26)
  const inside=new T.PointLight(0xffb15a,0,9,1.82)
  sun.castShadow=true
  Object.assign(sun.shadow.camera,{left:-13,right:13,top:13,bottom:-13,near:1,far:95})
  sun.shadow.mapSize.set(1024,1024);sun.shadow.bias=-.00019;sun.shadow.normalBias=.011
  renderer.shadowMap.type=T.PCFSoftShadowMap
  const rain=shower()
  scene.fog=new T.FogExp2(0xecdabe,.0045)
  const fallback=scene.environment=reflectedLight()
  if(!renderer.isSoftware){
    new T.TextureLoader().load(new URL('./art/light.webp',import.meta.url).href,tex=>{
      tex.wrapS=T.RepeatWrapping
      uniforms.panorama.value=tex
      uniforms.skyBlend.value=.93
    })
    import('./vendor/HDRLoader.js').then(({HDRLoader})=>new HDRLoader().loadAsync(new URL('./art/canopy.hdr',import.meta.url).href)).then(tex=>{
      tex.mapping=T.EquirectangularReflectionMapping
      scene.environment=tex
      fallback.dispose()
    }).catch(()=>{}) // Keep the procedural probe if this optional texture is missing.
  }
  scene.add(sky,sun,sun.target,fill,lamp,lamp.target,inside,rain)
  const horizon=scene.getObjectByName('Distant ridges')
  const night=new T.Color(0x243655),haze=new T.Color(),amber=new T.Color(0xffbd85),blue=new T.Color(0x88b2ce),fog=new T.Color(0x91a6ad)
  return (state,camera,user,t,x,h,z,yaw,venue)=>{
    const a=(user.hour-6)*Math.PI/12,alt=Math.sin(a),day=smooth(alt,-.18,.25),warm=1-smooth(alt,.08,.68)
    const sd=uniforms.sunDir.value.set(.57*Math.cos(a),Math.max(.06,alt)*(.56+.48*alt),-.85).normalize()
    uniforms.elevation.value=h
    const observer=state.walking?state.walk:state.bike
    uniforms.valley.value.set(observer.x,observer.z)
    uniforms.alt.value=alt;uniforms.day.value=day;uniforms.clock.value=t
    uniforms.rain.value=state.rain;uniforms.mist.value=state.mist
    sky.position.copy(camera.position)
    rain.userData.tick(camera,t,state.rain,!!venue)
    sun.target.position.set(x,h,z);sun.position.copy(sun.target.position).addScaledVector(sd,47)
    sun.color.set(0xfff6de).lerp(amber,warm)
    sun.intensity=day*(3.6+warm*1.35)*(1-state.rain*.86)
    fill.intensity=.26+day*(1.57-state.rain*.21)
    scene.environmentIntensity=.12+day*(.61-state.rain*.18)
    haze.copy(blue).lerp(amber,warm*.34).lerp(fog,state.rain)
    scene.fog.color.copy(night).lerp(haze,day)
    scene.fog.density=.0038+state.mist*.0052
    if(horizon)horizon.material.color.setRGB(.045+.96*day,.06+.91*day,.105+.83*day)
    lamp.intensity=state.walking?0:380*(1-day)+state.rain*60
    lamp.position.set(x-Math.sin(yaw)*.94,h+.91,z-Math.cos(yaw)*.94)
    lamp.target.position.set(x-Math.sin(yaw)*12,h+.28,z-Math.cos(yaw)*12)
    inside.intensity=venue?(day*4.2+9):0
    inside.position.set(x+1.25,h+2.38,z+.71)
    renderer.toneMappingExposure=(1.03+.08*(1-day))*Math.pow(2,state.mode==='camera'?state.ev:0)
  }
}
