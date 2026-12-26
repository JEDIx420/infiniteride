// Yamaha R1M by shindedhirendra780 (CC BY 4.0). See CREDITS.md.
// The Blender adapter stores each draw in the same unloaded contact frame.
import * as T from './vendor/three.module.js'

function finish(name,hex,roughness,metalness,extras={}){
  const Type=extras.clearcoat?T.MeshPhysicalMaterial:T.MeshStandardMaterial
  const mat=new Type({name,color:hex,roughness,metalness,vertexColors:true,...extras})
  if(!['paint','carbon','rubber','leather','rim','steel','copper'].includes(name))return mat
  // A solid texture stays registered to bodywork and moving wheels even on
  // imported components with no UV unwrap. Keep the weave below sampling limits.
  const pattern={
    paint:`
      vec2 p=vec2(stock.z,stock.y);
      float seam=abs(p.y-.67-.26*p.x+.042*sin(5.2*p.x));
      float band=1.-smoothstep(.012,.015,seam);
      float keyline=1.-smoothstep(.0015,.003,abs(seam-.023));
      float mask=smoothstep(.105,.176,abs(stock.x))*(1.-smoothstep(.32,.5,p.x));
      base=mix(base,vec3(.038,.042,.05),band*mask);
      base=mix(base,vec3(.96,.67,.28),keyline*mask);
      base*=.965+.07*grain;`,
    carbon:`
      vec2 p=vec2(stock.x+stock.z,stock.y+.4*stock.z)*630.;
      float weave=sin(p.x-p.y)*sin(p.y+p.x);
      base*=.96+fine*(.62*weave-.24*grain);`,
    rubber:`
      float shoulder=smoothstep(.034,.069,abs(stock.x));
      base*=.78+shoulder*.40+.24*grain;`,
    leather:`base*=.76+.35*grain;`,
    rim:`
      float edge=length(stock.yz);
      base=mix(base,vec3(.81,.235,.024),smoothstep(.219,.222,edge));`,
    copper:`
      float heat=smoothstep(.125,.26,abs(stock.x))*smoothstep(.1,.47,stock.z);
      base=mix(base,vec3(.18,.22,.31),heat*(.85+.12*sin(stock.z*43.)));`,
    steel:`base*=.95+.09*grain;`
  }
  mat.customProgramCacheKey=()=>'pass-'+name
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 stock;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nstock=position;')
    shader.fragmentShader='varying vec3 stock;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      vec3 base=diffuseColor.rgb;
      vec3 grid=fract(floor(stock*1350.)*vec3(.0931,.0813,.1037));
      grid+=dot(grid,grid.yxz+22.8);
      float fine=1.-smoothstep(.0008,.004,length(fwidth(stock)));
      float grain=mix(.5,fract((grid.x+grid.z)*grid.y),fine);
      ${pattern[name]}
      diffuseColor.rgb=base;
      #include <color_fragment>`)
  }
  return mat
}
// A single rear camera feeds the two pieces of mirror glass on the donor
// fairing. It is active only in the cockpit with enough frame headroom.
function instruments(frame,chrome){
  const display=document.createElement('canvas')
  display.width=384;display.height=156
  const pen=display.getContext('2d')
  const screen=new T.CanvasTexture(display)
  screen.colorSpace=T.SRGBColorSpace
  const lcd=new T.Mesh(new T.PlaneGeometry(.162,.066),new T.MeshBasicMaterial({map:screen,toneMapped:false}))
  const rim=new T.Mesh(new T.BoxGeometry(.179,.081,.025),new T.MeshStandardMaterial({color:0x1b1c23,roughness:.38}))
  rim.position.set(0,1.038,-.478)
  rim.rotation.x=-.68
  lcd.position.z=.0127
  rim.add(lcd);frame.add(rim)
  const supports=new T.BufferGeometry()
  const bars=[]
  for(const side of [-1,1]){
    const curve=new T.CatmullRomCurve3([
      new T.Vector3(.135*side,.944,-.525),
      new T.Vector3(.109*side,.985,-.524),
      new T.Vector3(.084*side,1.03,-.525)
    ])
    const tube=new T.TubeGeometry(curve,10,.006,8,false)
    bars.push(...tube.toNonIndexed().attributes.position.array)
    tube.dispose()
  }
  supports.setAttribute('position',new T.Float32BufferAttribute(bars,3))
  supports.computeVertexNormals()
  frame.add(new T.Mesh(supports,rim.material))
  let rear,rt,last=-1,prior=''
  const image={value:null},active={value:0}
  chrome.onBeforeCompile=s=>{
    s.uniforms.rearView=image
    s.uniforms.reflecting=active
    s.vertexShader='varying vec3 bodySpace;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nbodySpace=position;')
    s.fragmentShader='varying vec3 bodySpace; uniform float reflecting; uniform sampler2D rearView;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
      if(bodySpace.y>.95 && abs(bodySpace.x)>.22 && bodySpace.z<-.48 && reflecting>.5){
        float x=bodySpace.x;
        vec2 mirrorUV=vec2(.5-.212*sign(x)-4.05*(x-.302*sign(x)),.49+10.2*(bodySpace.y-1.));
        outgoingLight=mix(outgoingLight,texture2D(rearView,mirrorUV).rgb*vec3(.75,.83,.89),.91);
      }
      #include <opaque_fragment>`)
  }
  chrome.customProgramCacheKey=()=>'rear-glass'
  return (renderer,scene,model,on,eco,bike,pitch,time)=>{
    active.value=on&&!eco?1:0
    if(!on){last=-1;return}
    const digits=Math.round(Math.abs(bike.speed)*3.6)
    const bars=Math.round(bike.rpm/350)
    const key=[digits,bars,bike.gear].join('/')
    if(prior!==key){
      prior=key
      pen.fillStyle='#101922';pen.fillRect(0,0,384,156)
      for(let j=0;j<30;j++){
        pen.fillStyle=j<bars?j>23?'#ff743f':'#84e5fb':'#254454'
        pen.fillRect(13+j*12,12,9,25)
      }
      pen.fillStyle='#efffff';pen.textAlign='right'
      pen.font='italic 900 100px sans-serif';pen.fillText(digits,204,137)
      pen.font='bold 23px sans-serif';pen.fillText('KM/H',276,132)
      pen.fillStyle='#ffbe56';pen.font='italic 800 74px sans-serif';pen.fillText(bike.speed<0?'R':bike.gear,361,127)
      screen.needsUpdate=true
    }
    if(eco||last>=0&&time-last<1/15)return
    if(!rt){
      rear=new T.PerspectiveCamera(29,3,.36,3650)
      rt=new T.WebGLRenderTarget(432,144,{type:T.UnsignedByteType})
      image.value=rt.texture
    }
    last=time
    rear.position.copy(model.bike.position)
    rear.position.y+=1.12
    rear.rotation.set(-pitch-.085,bike.yaw+Math.PI,-bike.lean*.52,'YXZ')
    const old=renderer.getRenderTarget(),shadows=renderer.shadowMap.autoUpdate
    renderer.shadowMap.autoUpdate=false
    model.rider.visible=model.bike.visible=false
    renderer.setRenderTarget(rt)
    renderer.render(scene,rear)
    renderer.setRenderTarget(old)
    model.rider.visible=model.bike.visible=true
    renderer.shadowMap.autoUpdate=shadows
  }
}
export function mountSport(model,gltf){
  const m={
    paint:finish('paint',0xcc1825,.23,.38,{clearcoat:1,clearcoatRoughness:.105}),
    chrome:finish('chrome',0xc7cdd1,.27,.87),
    alloy:finish('alloy',0xcac8b9,.38,.72),
    satin:finish('satin',0x24272c,.39,.48),
    steel:finish('steel',0x494952,.36,.69),
    leather:finish('leather',0x272528,.81,.015),
    carbon:finish('carbon',0x303238,.37,.46,{clearcoat:.39,clearcoatRoughness:.14}),
    copper:finish('copper',0x987966,.30,.72),
    rubber:finish('rubber',0x232326,.76,.02),
    rim:finish('rim',0x35333b,.24,.67),
    gold:finish('gold',0xe3a144,.26,.81),
    lens:finish('lens',0x6a767a,.1,.42,{transparent:true,opacity:.4,depthWrite:false}),
    smoke:finish('smoke',0x2e424e,.086,.54,{transparent:true,opacity:.53,side:T.DoubleSide,depthWrite:false}),
    head:finish('head',0xeefaff,.18,.55,{emissive:0xdcefff}),
    amber:finish('amber',0xf8a653,.19,.63),
    light:finish('light',0xfa1820,.17,.24,{emissive:0xf21208}),
    screen:finish('screen',0x263235,.26,.38,{emissive:0x79c4d4,emissiveIntensity:.27})
  }
  const nodes=[]
  gltf.scene.traverse(mesh=>{
    if(!mesh.isMesh)return
    const [key,name]=mesh.name.split('__')
    if(!m[name]||!model.mounts[key]||!mesh.geometry.attributes.color)throw Error('Unknown pass component '+mesh.name)
    nodes.push({mesh,key,name})
  })
  if(!['frontWheel','rearWheel','fork','frame','rear'].every(key=>nodes.some(n=>n.key===key)))throw Error('Incomplete motorcycle')
  for(const {mesh,key,name} of nodes){
    if(key==='fork'||key==='frontWheel')mesh.geometry.translate(0,-.293,.6825)
    if(key==='rear'||key==='rearWheel')mesh.geometry.translate(0,-.306,-.6825)
    if(name==='smoke'){
      // Give the taller touring display room under the windscreen. Keep
      // the lower lip at the donor fairing while steepening the upper arc.
      const p=mesh.geometry.attributes.position
      for(let i=0;i<p.count;i++)p.setZ(i,p.getZ(i)-.085*T.MathUtils.smoothstep(p.getY(i),.965,1.099))
      mesh.geometry.computeVertexNormals()
    }
    mesh.geometry.computeBoundingSphere()
    mesh.castShadow=!m[name].transparent;mesh.receiveShadow=true
    mesh.material=m[name];model.mounts[key].add(mesh)
  }
  // Blend the steering-head correction over the telescoping portion of
  // each leg. Wheels and mudguard remain attached to the lower fork.
  const upper=[]
  for(const {mesh,key,name} of nodes){
    if(key!=='fork'||!['gold','leather','satin','copper'].includes(name))continue
    const p=mesh.geometry.attributes.position
    const rest=p.array.slice()
    const weights=Float32Array.from({length:p.count},(_,i)=>T.MathUtils.smoothstep(p.getY(i),.21,.544))
    p.setUsage(T.DynamicDrawUsage)
    mesh.geometry.boundingSphere.radius+=.21
    upper.push({p,rest,weights})
  }
  const prior=new T.Vector3()
  model.instruments=instruments(model.mounts.frame,m.chrome)
  model.setMotorcycle(({braking,walking})=>{
    const delta=model.mounts.headOffset
    if(prior.distanceToSquared(delta)>1e-10){
      for(const {p,rest,weights} of upper){
        for(let i=0;i<p.count;i++){
          const w=weights[i]
          if(w)p.setXYZ(i,rest[3*i]+delta.x*w,rest[3*i+1]+delta.y*w,rest[3*i+2]+delta.z*w)
        }
        p.needsUpdate=true
      }
      prior.copy(delta)
    }
    m.light.emissiveIntensity=walking?.04:braking?4.2:.85
    m.head.emissiveIntensity=walking?.03:1.34
  })
  model.mounts.stand.traverse(mesh=>{mesh.visible=true})
  return nodes.length
}
