import {surfaceMaterial,jetty} from './water.js'
import * as T from './vendor/three.module.js'
const {abs,hypot,sin,cos,PI}=Math
const ramp=(x,a,b)=>T.MathUtils.smoothstep(x,a,b)
const rust=new T.Color(0x963f28),sand=new T.Color(0xdbb874),moss=new T.Color(0x385343)

// Plans on all four sides sample the same headland and tidal level. Only
// the north-west plot supplies the tower or waterfall and the water mesh.
export function inlets(p,district,grade){
  const list=[]
  if(p.version!==2)return list
  for(const a of [-1,1])for(const b of [-1,1]){
    const x=p.cx+a*144,z=p.cz+b*144,k=district(x,z),sea=k==='Laterite coast'
    const i=(x-144)/288,j=(z-12)/288
    if((!sea&&k!=='Rain forest')||!((i+j+p.seed)&1)||hypot(x-422,z+276)<440)continue
    list.push({x,z,sea,level:grade(x,z)-8,base:grade(x+48,z)-.057,owner:a===1&&b===1,phase:(i*7+j*13+p.seed)%17})
  }
  return list
}
export function sculpt(list,x,z,y,base,gap,tint){
  for(const s of list){
    const u=x-s.x,v=z-s.z,r=hypot(u,v)
    if(u>32&&u<274&&abs(v)<20&&gap>11){
      const line=(1-ramp(abs(v),8,20))*(1-ramp(u,221,274))*ramp(gap,11,15)
      tint.lerp(sand,line)
      y+=(base-y)*line
    }
    if(r>=141||gap<=11)continue
    const blend=(1-ramp(r,117,141))*ramp(gap,11,24)
    const coast=r+6*sin(v*.087+s.phase)+4*cos(u*.086-v*.08)
    const bank=s.sea?ramp(coast,73,100):ramp(coast,23,43)
    const trail=ramp(u,18,32)*(1-ramp(abs(v),10,24))
    const bluff=s.sea?4*sin(u*.043+v*.065+s.phase):11*ramp(-v,24,36)
    let target=s.level-5+bank*(12+bluff)
    if(!s.sea)target+=(s.level-3+18*ramp(-v,24,30)-target)*(1-ramp(abs(u),8,21))*(1-ramp(r,41,65))
    target+=(base-target)*trail
    tint.lerp(s.sea?rust:moss,blend*.85).lerp(sand,blend*Math.max(trail,.93*(1-ramp(abs(target-s.level),0,2.5))))
    return y+blend*(target-y)
  }
  return y
}
export function reserved(list,x,z,y){
  return list.some(s=>{
    const u=x-s.x,v=z-s.z
    return (u>22&&u<221&&abs(v)<9)||(hypot(u,v)<(s.sea?109:55)&&(y<s.level+.25||(!s.sea&&abs(u)<7)))
  })
}
function beacon(){
  const profile=[[0,-.8],[3.1,-.8],[3.1,.34],[2.7,.5],[2.7,.74],[2.4,.9],[2.37,2.9],[2.3,3],[2.16,6],[2.16,6.1],[2,9],[2,9.1],[1.83,12],[1.83,12.1],[1.71,15],[1.73,15.15],[2.44,15.65],[2.44,15.91],[1.26,15.95],[1.26,16.4],[1.19,16.5],[1.19,18.32],[1.49,18.4],[1.49,18.62],[.16,19.57],[.09,20.45],[0,20.45]]
  const g=new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),64),colors=[],c=new T.Color()
  for(let i=0;i<=64;i++)for(const [,h] of profile){
    const pane=h>=16.5&&h<=18.32&&i%8
    const paint=h<.8||h>15?0x243338:h>=3&&h<=6||h>9&&h<=12?0xbf3123:0xfff1cb
    c.setHex(pane?0xffd575:h<=2.9&&abs(i-16)<3?0x28383b:paint).multiplyScalar(pane?2.3:.9+.07*cos(i*PI/4)).toArray(colors,colors.length)
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));return g
}
export function coastKit(){
  const water=surfaceMaterial()
  const masonry=new T.MeshStandardMaterial({vertexColors:true,roughness:.64})
  const foam=surfaceMaterial(true)
  const golden=new T.MeshBasicMaterial({color:0xffe68c})
  function build(group,p){
    for(const s of p.sites)if(s.owner){
      function add(geo,mat,label,x,y,z){const m=new T.Mesh(geo,mat);m.position.set(144+x,s.level+y,144+z);m.name=label;group.add(m);return m}
      add(new T.CircleGeometry(s.sea?110:54,64).rotateX(-PI/2),water,'Inlet',0,0,0)
      jetty(group,s,masonry)
      if(s.sea){
        add(beacon(),masonry,'Headland light',48,s.base-s.level,0).castShadow=true
        group.userData.flash=add(new T.SphereGeometry(.38,12,8),golden,'Fresnel',48,s.base-s.level+17.42,1.22)
      }else{
        const g=new T.PlaneGeometry(7,1,24,15),a=g.attributes.position
        for(let n=0;n<a.count;n++){
          const x=a.getX(n),f=a.getY(n)+.5
          a.setXYZ(n,x*(1.21-.23*f),-1+16.12*f,-17-13.3*f*f*f*f+.4*sin(x*11))
        }
        g.computeVertexNormals()
        group.userData.fall=add(g,foam,'Cascade',0,0,0)
      }
    }
  }
  function animate({userData:{flash,fall}},t){
    if(flash){flash.position.x=192+1.23*sin(t);flash.position.z=144+1.23*cos(t)}
    if(fall)fall.scale.x=1+.04*sin(t*7)
  }
  function solid(list,x,z,r,ground){return list.some(s=>{
    const u=x-s.x,v=z-s.z
    return (s.sea&&hypot(u-48,v)<3+r)||(hypot(u,v)<(s.sea?110:54)&&ground(x,z)<s.level-.14)
  })}
  return {animate,build,solid,dispose(){for(const m of [water,masonry,foam,golden])m.dispose()}}
}
