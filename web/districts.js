import * as T from './vendor/three.module.js'
import {batch} from './venues.js'

const {sin,cos,hypot,PI,abs}=Math
const vec=(...v)=>new T.Vector3(...v)
const rot=(x=0,y=0,z=0)=>new T.Quaternion().setFromEuler(new T.Euler(x,y,z,'YXZ'))
const box=new T.BoxGeometry(),post=new T.CylinderGeometry(.5,.5,1,12)
const sphere=new T.SphereGeometry(.5,16,10)
const tower=new T.CylinderGeometry(.48,1,1,20)
const glass=0x20343c,plaster=[0xe4b77a,0xc97c50,0x8dac9c,0xedce9a,0xada4a0]
const wood=0x683923,white=0xfde9c5
const paints=[0x286659,0x175664,0xa5372d,0x2a4252,0x872e3a]
const bulbs=new T.MeshBasicMaterial({vertexColors:true})

// Reserve the pavement and doorways before sowing the verge.
export function lots(plan,region,clearance,padDistance){
  if(plan.version!==2)return []
  const out=[],line=plan.owned[0].points
  for(let n=11;n<87;n+=5){
    const [x,z]=line[n], [a,b]=line[n+1]
    const district=region(x,z),town=district==='Hill town'
    if(!town&&district!=='Dry plateau')continue
    const d=hypot(a-x,b-z)
    const k=Math.abs(plan.seed+plan.i*997+plan.j*157+n*23)
    for(const sign of [-1,1]){
      if(!town&&(sign<0||n%25!==11))continue
      if(town&&k%7===2+sign)continue
      const u=sign*(b-z)/d,v=sign*(x-a)/d,r=town?10.6:44
      const X=x+u*r,Z=z+v*r
      if((!town&&abs(Z-plan.cz)>131)||padDistance(plan,X,Z)<22||clearance(plan,X,Z)<(town?9.2:22)||
        out.some(l=>hypot(l.x-X,l.z-Z)<(town?13:57)))continue
      out.push({x:X,z:Z,yaw:Math.atan2(-u,-v),town,k:k+(sign+1)})
    }
  }
  return out
}
export function occupied(lots,x,z,r){
  return lots.some(l=>{
    const dx=x-l.x,dz=z-l.z
    if(abs(dx)>r+8||abs(dz)>r+8)return false
    if(!l.town)return dx*dx+dz*dz<(r+1.13)**2
    return abs(dx*cos(l.yaw)-dz*sin(l.yaw))<4.75+r&&abs(dx*sin(l.yaw)+dz*cos(l.yaw))<3.26+r
  })
}

function builder(b,light,x,y,z,yaw){
  const base=rot(0,yaw),point=vec(x,y,z)
  return (shape,u,h,v,w,H,d,c,pitch=0,roll=0,lamp=false)=>{
    const r=base.clone().multiply(rot(pitch,0,roll))
    ;(lamp?light:b).add(shape,vec(u,h,v).applyQuaternion(base).add(point),vec(w,H,d),c,r)
  }
}
// Keep one copy of the high-use profiles. Only transforms and pigment
// vary across storefronts. Plot eviction disposes the instance buffers.
const render=new T.MeshStandardMaterial({roughness:.89})
const lamps=new T.MeshBasicMaterial()
render.onBeforeCompile=s=>{
  s.vertexShader='varying vec3 stucco;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nstucco=(instanceMatrix*vec4(position,1.)).xyz;')
  s.fragmentShader='varying vec3 stucco;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    vec2 wall=vec2(stucco.x+stucco.z,stucco.y);
    float stain=sin(11.*wall.x+.25*sin(5.*wall.y))*.045+.047*sin(3.*wall.y+sin(8.*wall.x));
    float pores=fract(sin(dot(floor(wall*141.),vec2(12.983,51.19)))*3249.1)-.5;
    diffuseColor.rgb*=.9+stain+.17*pores;
  `)
}
function instances(material){
  const profiles=new Map()
  return {
    add(shape,at,size,color,angle){
      if(!profiles.has(shape))profiles.set(shape,[])
      profiles.get(shape).push([at,size,color,angle])
    },
    finish(group){
      const m=new T.Matrix4(),c=new T.Color()
      for(const [geo,items] of profiles){
        const mesh=new T.InstancedMesh(geo,material,items.length)
        mesh.name='District';mesh.castShadow=mesh.receiveShadow=material===render
        items.forEach(([at,size,color,angle],i)=>{
          mesh.setMatrixAt(i,m.compose(at,angle,size))
          mesh.setColorAt(i,c.setHex(color))
        })
        group.add(mesh)
      }
    }
  }
}
export function buildDistrict(group,plan,terrain,grade){
  if(!plan.lots.length)return
  const walls=instances(render),lights=instances(lamps)
  for(const {x,z,yaw,town,k} of plan.lots){
    const y=town?grade(x,z)-.09:terrain(x,z)
    const X=x-plan.cx,Z=z-plan.cz
    const add=builder(walls,lights,X,y,Z,yaw)
    if(!town){
      add(tower,0,15,0,1.85,32,1.85,white)
      add(sphere,0,31,0,2.13,2.12,4.06,white)
      add(sphere,0,32.1,0,.33,.31,.33,0xff5331,0,0,true)
      const blades=batch()
      for(let j=0;j<3;j++){
        const a=j*PI*2/3
        blades.add(sphere,vec(7.5*sin(a),7.5*cos(a),0),vec(.78,15.4,.28),white,rot(0,.2,-a))
        blades.add(sphere,vec(14.7*sin(a),14.7*cos(a),0),vec(.32,1.4,.23),0xb2392b,rot(0,0,-a))
      }
      blades.finish(group)
      const m=group.children.at(-1)
      m.name='Rotor';m.position.set(X+2*sin(yaw),y+31,Z+2*cos(yaw))
      m.rotation.order='YXZ';m.rotation.y=yaw;m.userData.phase=k
      continue
    }
    const trim=paints[k%5],h=3.3+3*(1+k%2),wall=plaster[(k>>1)%5]
    add(box,0,-.74,0,10,2.1,8,0x68584b)
    add(box,0,h/2,0,9.55,h,6.51,wall)
    for(const s of [-1,1]){
      add(box,0,h+.66,1.95*s,10.38,.21,4.24,0x9b4b31,s*.35)
      for(let j=0;j<24;j++)add(post,j*.44-5.05,h+.78,s*1.94,.143,4.24,.143,j%4?0xb25835:0xca6535,PI/2+.35*s)
    }
    for(let floor=0;floor<h-1;floor+=3){
      const top=floor>0
      add(box,0,floor+.23,top?3.53:4.1,10,.27,top?1.6:2.22,white)
      for(let j=-1;j<=1;j++){
        const u=3.08*j
        add(box,u,floor+1.59,3.31,2.34,2.38,.19,trim)
        add(box,u,floor+1.6,3.44,2.1,2.13,.09,glass)
        const lit=(k+j+floor)%3!==1
        for(let p=-1;p<=1;p++){
          add(box,u+p*.64,floor+1.66,3.5,.56,1.74,.05,lit?0xe6a65a:0x233f46,0,0,lit)
          add(box,u+p*.64,floor+2.06,3.53,.62,.06,.06,wood)
        }
        add(box,u,floor+2.82,3.86,3.02,.12,1.31,trim,.19)
        if(!top){
          for(let p=-3;p<=3;p++)add(box,u+p*.406,2.59,4.49,.41,.22,.08,p%2?white:trim)
          add(sphere,u,2.45,4.05,.28,.24,.28,0xffb54b,0,0,true)
        }
      }
      for(const j of [-1.5,-.5,.5,1.5])add(post,j*3.1,floor+1.7,4.11,.19,3.08,.19,trim)
      if(top){
        add(box,0,floor+1.3,4.16,9.45,.09,.07,wood)
        for(let j=-13;j<=13;j++)add(post,j*.336,floor+.81,4.16,.052,.93,.052,wood)
      }
    }
  }
  walls.finish(group);group.children.at(-1).name='District'
  lights.finish(group)
}

function motorCoach(){
  const bus=new T.Group(),paint=batch(),lamps=batch(bulbs)
  const add=builder(paint,lamps,0,0,0,0),red=0xaf2b22
  add(box,0,1.17,0,2.32,1.38,7.91,red)
  add(box,0,2.32,0,2.29,1.45,7.87,white)
  add(box,0,3.04,0,2.37,.16,8.03,red)
  add(box,0,1.61,0,2.36,.14,7.98,0xf8b838)
  for(const side of [-1,1]){
    add(box,0,2.26,3.96*side,2.07,1.07,.05,glass)
    add(box,0,2.27,4*side,.057,1.1,.03,white)
    add(box,0,.52,4*side,2.39,.22,.14,0x353837)
    add(box,0,1.06,3.979*side,1.25,.47,.043,glass)
    for(let i=0;i<4;i++)add(box,0,.9+.1*i,4.015*side,1.23,.038,.028,0x928578)
    for(const j of [-1,1]){
      add(sphere,.91*j,.89,4.01*side,.37,.27,.18,side===1?0xffeab1:0xc8251c,0,0,true)
      add(post,1.04*j,.481,2.56*side,.964,.39,.964,0x191818,0,PI/2)
      add(post,1.24*j,.481,2.56*side,.54,.09,.54,0x938a7d,0,PI/2)
    }
    for(let j=-3;j<=3;j++){
      add(box,side*1.16,2.3,j*1.094,.06,1,1,glass)
      add(box,side*1.196,2.51,j*1.094,.03,.05,1,0x8f918d)
    }
    add(box,side*1.24,2.23,3.9,.22,.32,.13,glass)
  }
  paint.finish(bus);lamps.finish(bus);bus.name='Hill service'
  return bus
}

// Evaluate only nearby traffic. Despawn well beyond the stopping distance.
// A stopped coach waits for the rider to move clear of the lane.
export function localService(scene,roads,grade){
  const bus=motorCoach()
  bus.visible=false
  scene.add(bus)
  let column,z,px,pz,previous=0
  function update(x,Z,ox,oz,t,town){
    if(!town&&(!bus.visible||hypot(px-x,pz-Z)>172)){bus.position.set(x-ox,0,Z-oz);bus.visible=false;column=undefined;return}
    const dt=Math.max(0,Math.min(.15,t-previous));previous=t
    if(column!==Math.round(x/288)||abs(z-Z)>620){
      column=Math.round(x/288);z=Z-174
    }
    let j=Math.floor((z+132)/288)
    if(!update.link||column!==update.col||z<update.link.offset||z>update.link.offset+96/update.link.scale){
      let link=roads.edge(column,j,false)
      if(z<link.offset)link=roads.edge(column,j-1,false)
      else if(z>link.offset+96/link.scale)link=roads.edge(column,j+1,false)
      update.link=link;update.col=column
    }
    const {offset,scale,points}=update.link
    const f=(z-offset)*scale,n=Math.max(0,Math.min(95,Math.floor(f)))
    const [a,b]=points[n],[u,v]=points[n+1],yaw=Math.atan2(u-a,v-b)
    px=a+(u-a)*(f-n)+1.85*cos(yaw);pz=z-1.85*sin(yaw)
    bus.position.set(px-ox,grade(px,pz),pz-oz)
    bus.rotation.set((grade(px-2*sin(yaw),pz-2*cos(yaw))-grade(px+2*sin(yaw),pz+2*cos(yaw)))/4,yaw,0,'YXZ')
    bus.visible=hypot(px-x,pz-Z)<240
    const ahead=(x-px)*sin(yaw)+(Z-pz)*cos(yaw)
    const gap=abs((x-px)*cos(yaw)-(Z-pz)*sin(yaw))<2.05&&ahead>0?Math.min(1,Math.max(0,(ahead-8)/13)):1
    z+=dt*(5+1.7*cos(t*.33))*cos(yaw)*gap
  }
  return {update,blocked(x,z,r){
    if(!bus.visible||hypot(px-x,pz-z)>6)return false
    const dx=x-px,dz=z-pz,a=bus.rotation.y
    return abs(dx*cos(a)-dz*sin(a))<1.24+r&&abs(dx*sin(a)+dz*cos(a))<4+r
  },dispose(){bus.removeFromParent();for(const m of bus.children)m.geometry.dispose()}}
}
