import * as T from './vendor/three.module.js'
import {batch} from './venues.js'

const {PI,sin,cos}=Math
const v=(...args)=>new T.Vector3(...args)
const q=(...args)=>new T.Quaternion().setFromEuler(new T.Euler(...args))
const waves={value:0}
export function tickWater(time){waves.value=time}
const field=`
uniform float elapsed;
varying vec3 waterPos;
float hsh(vec2 p){
  vec3 p3=fract(vec3(p.xyx)*.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float field(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hsh(i),hsh(i+vec2(1,0)),f.x),
    mix(hsh(i+vec2(0,1)),hsh(i+vec2(1,1)),f.x),f.y);
}
`
export function surfaceMaterial(falls=false){
  const mat=new T.MeshStandardMaterial({color:falls?0xc3e4e5:0x356b69,roughness:falls?.48:.21,
    metalness:falls?0:.28,side:falls?T.DoubleSide:T.FrontSide,transparent:falls,depthWrite:!falls})
  mat.customProgramCacheKey=()=>falls?'cascade':'open-water'
  mat.onBeforeCompile=s=>{
    s.uniforms.elapsed=waves
    s.vertexShader='varying vec3 waterPos;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n waterPos=position;')
    s.fragmentShader=field+s.fragmentShader
    if(!falls){
      s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        vec2 p=waterPos.xz;
        float a=field(p*vec2(1.2,5.)+vec2(-.5,.82)*elapsed)-.5;
        float b=field(p*vec2(4.1,1.4)+vec2(.82,-1.1)*elapsed)-.5;
        float c=field(p*vec2(3.,11.)+a+b-elapsed*1.54)-.5;
        normal=normalize(normal+mat3(viewMatrix)*vec3(a*.23+c*.17,0.,b*.31+c*.19));
        float f=pow(clamp(1.-dot(normal,normalize(vViewPosition)),0.,1.),4.);
        diffuseColor.rgb+=vec3(.09,.11,.13)*f+vec3(.011,.029,.03)*(a+b);
      `)
    }else{
      s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        float h=waterPos.y;
        vec2 p=vec2(waterPos.x+.12*sin(h*2.+waterPos.x),sqrt(max(.0,16.-h))-elapsed*2.3);
        float a=field(p*vec2(6.,4.)),b=field(p*vec2(17.,12.)+a);
        float streak=field(p*vec2(2.3,.47));
        float fringe=1.-smoothstep(.52,1.,abs(waterPos.x)*.235+streak*.27);
        diffuseColor.a=fringe*smoothstep(.24,.68,streak*.32+a*.42+b*.26);
        diffuseColor.rgb*=.74+.6*b;
        if(diffuseColor.a<.04)discard;
      `)
    }
  }
  return mat
}
const round=new T.CylinderGeometry(.5,.5,1,14)
const slab=new T.BoxGeometry(1,1,1)
const tyre=new T.TorusGeometry(.29,.083,10,30)
const rock=new T.SphereGeometry(.5,13,9)
const pos=rock.attributes.position
for(let i=0;i<pos.count;i++){
  const p=v().fromBufferAttribute(pos,i)
  p.multiplyScalar(1+.23*sin(12*p.x+9*p.z)*cos(11*p.y))
  p.y=Math.max(-.4,Math.min(.36,p.y))
  pos.setXYZ(i,p.x,p.y,p.z)
}
rock.computeVertexNormals()

export function jetty(group,s,material){
  const b=batch(material)
  const add=(geo,x,y,z,w,h,d,c,r=q())=>b.add(geo,v(x,y,z),v(w,h,d),c,r)
  for(let i=0;i<46;i++){
    const n=i+10*s.phase,r=1+.55*sin(n*1.71)
    if(s.sea){
      const sign=i%2?1:-1
      add(rock,22+i*1.6,4.7+r,sign*(9+3*sin(n)),3*r,4.6*r,4*r,i%3?0x954232:0xb7653d,q(.3,n,.1))
    }else{
      const sign=i%2?1:-1,j=Math.floor(i/2)
      const top=j>12
      add(rock,sign*(top?5+(j-12)*1.74:6+.25*j),top?13.8:j*1.24-1,-25-2*sin(n)-.24*j,7*r,top?4.8:6,6+r*3,
        i%4===0?0x4f603c:i%3?0x343f37:0x514f3b,q(.14,n,-.17))
      if(i<25)add(rock,sign*(4+i*.8),.17,-17+3*cos(n),3.6*r,1.74*r,3.8*r,0x384b42,q(.33,n,.1))
    }
  }
  if(s.sea){
    const y=s.base-s.level
    for(let i=0;i<24;i++){
      const a=PI*i/12
      add(round,48+2.35*cos(a),y+16.38,2.35*sin(a),.046,1.02,.046,0x273534)
    }
    for(const h of [16.24,16.84])add(new T.TorusGeometry(2.35,.044,6,48),48,y+h,0,1,1,1,0x203033,q(PI/2,0,0))
    for(const z of [-1,1])for(let i=0;i<14;i++){
      const x=52+i*2
      add(round,x,y+.35,z*3,.13,2,.13,0x5e4430)
      if(i>0)add(round,x-1,y+1,z*3,.045,2,.045,0x9c876b,q(0,0,PI/2))
    }
  }else{
    for(let i=0;i<48;i++){
      const n=i+s.phase,u=i/48
      add(rock,(u-.5)*10,-.14,-19+1.72*sin(n),1.7,1.2+sin(i*8)*.54,2.4,0xc6e6dd,q(.1,n,.2))
    }
  }
  b.finish(group)
  const mesh=group.children.at(-1)
  mesh.name=s.sea?'Laterite bluff':'Basalt ledges'
  mesh.position.set(144,s.level,144)
}

// Double-ended local passenger launch. Hull stations are narrower at the
// waterline, with an overhung bow, fenders, passenger benches and wheelhouse.
export function ferry(){
  const root=new T.Group(),b=batch(),light=batch(new T.MeshBasicMaterial({vertexColors:true}))
  const red=0xc85635,navy=0x143944,cream=0xfbe0ad
  const add=(shape,x,y,z,w,h,d,c,r=q())=>b.add(shape,v(x,y,z),v(w,h,d),c,r)
  const box=(...args)=>add(slab,...args)
  const post=(x,y,z,h,c,d=.076)=>add(round,x,y,z,d,h,d,c)
  const rings=[[-1,1.46,7.4],[.18,2.1,8.8],[.25,2.14,8.84],[.91,2.32,9.4],[.98,2.4,9.44],[1.13,2.4,9.44]]
  for(let k=0;k<rings.length-1;k++){
    const p=[],ix=[]
    for(const [y,r,l] of rings.slice(k,k+2))for(let i=0;i<=64;i++){
      const a=i*PI/32
      p.push(l*Math.sign(cos(a))*Math.pow(Math.abs(cos(a)),.65),y+.014*Math.pow(cos(a),20),r*Math.sign(sin(a))*Math.pow(Math.abs(sin(a)),.7))
      if(i)ix.push(i-1,i+64,i,i,i+64,i+65)
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(ix);g.computeVertexNormals()
    add(g,0,0,0,1,1,1,[red,cream,navy,cream,red][k])
  }
  box(0,1.1,0,15,.12,4.12,0x825532)
  box(0,3.45,0,14.4,.19,4.44,0xf1c68e)
  box(0,3.32,0,14.52,.14,4.49,0x276456)
  for(const s of [-1,1]){
    for(let i=0;i<10;i++){
      const x=i*1.49-6.72
      post(x,2.22,s*1.94,2.28,cream)
      box(x,1.49,s*1.22,.6,.16,1.2,0x844b2b)
      box(x+.24,1.78,s*1.22,.09,.56,1.24,0x844b2b)
      if(i%2===0)add(tyre,x,.85,s*(2.43-.016*x*x),1,1,1,0x132129)
      light.add(slab,v(x,3.16,s*1.86),v(.52,.075,.065),0xffc063,q())
    }
    box(0,1.53,s*2,13.8,.71,.11,cream)
    box(0,2,s*2,13.8,.076,.1,red)
    for(let j=0;j<3;j++)box(2.65+1.36*j,4.82,s*1.36,1.2,.86,.06,0x2e4950)
  }
  box(4.05,4.36,0,4.28,1.96,2.68,cream)
  box(4.05,5.42,0,4.64,.22,3.1,red)
  post(-2.61,4.26,0,1.6,navy,.86);post(-2.61,4.92,0,.37,red,.89)
  post(1,5.64,0,4.6,cream,.115)
  light.add(round,v(1,8,0),v(.19,.32,.19),0xffeda5,q())
  b.finish(root);light.finish(root)
  root.name='Blue Gap ferry'
  root.userData.sail=(time,ox,oz)=>{
    const a=time*.057
    root.position.set(396+59*sin(a)-ox,-10+.06*sin(time*1.7),-266+37*cos(a)-oz)
    root.rotation.set(.022*sin(time),Math.atan2(37*sin(a),59*cos(a)),.013*cos(time*.78),'YXZ')
  }
  return root
}
