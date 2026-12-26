import * as T from './vendor/three.module.js'
import {batch,makeVenue} from './venues.js'

export const names={cafe:'B-Side',coffee:'Kaapi',lodge:'Cloud Rest',fuel:'Mile 9',view:'Blue Gap'}
const hosts={cafe:'Anil',coffee:'Meera',lodge:'Joseph',fuel:'Venu',view:'Maya'}
export function greeting(k,m){
  const h=hosts[k]
  if(m.frame)return h+' hung your print '+(k==='coffee'?'above the counter.':'on the far wall. Have a look inside.')
  if(m.sets)return h+' remembers your last set. “There’s a seat for you whenever you want to play.”'
  if(m.visits>1)return h+' waves you back in. “Good to see you on this road again.”'
  return ({cafe:'Anil sets down a cup. “Take the seat facing the road. You can see your bike from there.”',coffee:'Meera pours filter coffee between two steel tumblers. “There’s room to play out front.”',lodge:'Joseph slides a brass key across the counter. “Your room is just past the bar.”',fuel:'Venu gestures towards the pump. “Top up before the pass. It’s on the house.”',view:'Maya points down the trail. “Stay for the last light.”'})[k]
}
export function local(p,x,z){
  const a=x-p.x,b=z-p.z,c=Math.cos(p.yaw),s=Math.sin(p.yaw)
  return [a*c-b*s,a*s+b*c]
}
export function anchor(p,x,z,a=0){
  const c=Math.cos(p.yaw),s=Math.sin(p.yaw)
  return {x:p.x+x*c+z*s,z:p.z-x*s+z*c,yaw:p.yaw+a}
}
export function seat(p,activity){
  const stall=p.kind==='coffee'
  if(activity==='work')return anchor(p,stall?1.7:3.04,stall?-1.05:-1.96,Math.PI)
  if(activity==='guitar')return anchor(p,stall?-3.2:-2.72,stall?.46:-1.99,Math.PI)
  if(activity==='sleep')return anchor(p,1.6,-5.17,-Math.PI/2)
  if(activity==='fuel')return anchor(p,1.1,-3.3,-Math.PI/2)
  return anchor(p,0,stall?-1.92:-2.57,0)
}
export function platform(k,u,v){
  const wide=k==='coffee'?3.74:5.25
  if(Math.abs(u)>wide||v< -8.36)return 0
  if(k==='fuel')return v<=-1.5?.2:0
  if(k==='coffee')return v<=-1.64&&v>=-6.86?.28:0
  if(v<=-1.18)return k==='view'?.4:.37
  return Math.abs(u)<1.5&&v<=-.46?.195:0
}
export function obstacle(k,u,v,r,bike=false,boom=false){
  const rect=(x,z,w,d)=>Math.abs(u-x)<w/2+r && Math.abs(v-z)<d/2+r
  const post=(x,z,rad)=>Math.hypot(Math.abs(u)-x,v-z)<rad+r
  if(k==='fuel')return post(4.38,-4.83,.31)||(!boom && rect(Math.sign(u)*2.23,-3.59,2.36,1.43))
  if(bike)return rect(0,-4.74,10.5,7.25)
  if(k==='view')return rect(0,-8.11,10,.14)||rect(Math.sign(u)*5,-4.81,.12,6.57)||
    (!boom&&(rect(-2.7,-4.31,3.3,.59)||rect(2.62,-5.41,.5,.65)))
  if(k==='coffee')return rect(0,-5.12,6.9,3.55)||post(3.47,-1.78,.15)||(!boom&&(rect(0,-2.99,5.71,.78)||rect(-1.65,-.75,1.94,.81)))
  return rect(Math.sign(u||1)*2.9,-3.88,4.18,.22)||rect(Math.sign(u||1)*4.89,-6.12,.22,4.39)||
    rect(0,-8.24,10,.18)||post(1.78,-1.36,.12)||post(4.92,-1.36,.19)||
    (!boom&&(rect(-2.62,-5.77,3.48,.84)||(k==='lodge'?rect(2.85,-6.86,3.81,2.3):rect(3.09,-6.22,2,.86))))
}

// A small cast built from smooth cross sections. Batch by moving part so a
// listener can nod independently without a draw for every eye and button.
function customer(index,sitting){
  const root=new T.Group(),head=new T.Group(),chest=new T.Group()
  const skin=[0x955432,0xaa6448,0x80432b,0xc08252][index%4]
  const hair=index===2?0x6a6560:0x201514
  const shirt=[0xb25638,0x257472,0xede4ce,0xc88d3d][index%4], denim=0x213039
  const orb=new T.SphereGeometry(.5,14,10),tube=new T.CylinderGeometry(.41,.5,1,14)
  const Y=new T.Vector3(0,1,0),v=(...a)=>new T.Vector3(...a)
  let layer=batch()
  const ball=(x,y,z,w,h,d,c,rot=0)=>layer.add(orb,v(x,y,z),v(w,h,d),c,new T.Quaternion().setFromAxisAngle(v(0,0,1),rot))
  function limb(a,b,w,c){
    const dir=v(...b).sub(v(...a))
    layer.add(tube,v(...a).lerp(v(...b),.5),v(w,dir.length(),w),c,new T.Quaternion().setFromUnitVectors(Y,dir.normalize()))
  }
  const hip=sitting?.51:.91
  for(const s of [-1,1]){
    const knee=[s*.126,.481,sitting?.399:.052],ankle=[s*.144,.08,sitting?.36:s*.047]
    limb([s*.098,hip,0],knee,.185,denim);ball(...knee,.153,.152,.162,denim)
    limb(knee,ankle,.154,denim);ball(ankle[0],.059,ankle[2]+.063,.122,.116,.27,0x372922)
    if(sitting){
      limb([s*.16,.43,.02],[s*.2,0,.038],.051,0x47241e)
      ball(0,.449,0,.516,.075,.45,0x834533)
    }
  }
  layer.finish(root);layer=batch()
  chest.position.y=hip;root.add(chest)
  ball(0,.234,0,.438,.66,.273,shirt)
  ball(0,.408,0,.506,.239,.276,shirt)
  limb([0,.43,0],[0,.58,.019],.131,skin)
  for(let i=0;i<5;i++)ball(0,.11+.077*i,.138,.015,.015,.009,0xf0d0a8)
  for(const s of [-1,1]){
    const elbow=[s*.252,.144,.063],wrist=[s*.134,sitting?.134:.096,.269]
    ball(s*.078,.478,.1,.086,.161,.038,shirt,s*.666)
    ball(s*.199,.401,.001,.168,.202,.2,shirt)
    limb([s*.21,.42,0],elbow,.143,shirt);ball(...elbow,.122,.134,.124,shirt)
    limb(elbow,wrist,.097,skin);ball(...wrist,.098,.061,.094,skin)
    for(let f=0;f<4;f++)ball(wrist[0]+(f-1.5)*.017,wrist[1]-.018,wrist[2]+.042,.019,.028,.064,skin)
  }
  limb([.124,.093,.269],[.124,.213,.269],.089,0xb59978)
  layer.finish(chest);layer=batch()
  head.position.set(0,.548,.011);chest.add(head)
  ball(0,.091,.006,.206,.252,.223,skin)
  ball(0,.031,.047,.167,.151,.143,skin)
  ball(0,.159,-.009,.226,.16,.244,hair)
  ball(0,.104,-.064,.207,.184,.157,hair)
  for(let i=0;i<28;i++)ball(.093*Math.sin(i*2.4),.195+.015*Math.sin(i),.079*Math.cos(i*2.4),.062,.059,.069,hair)
  if(index===1)ball(0,.12,-.143,.139,.138,.137,hair)
  else ball(0,.002,.073,.159,.109,.119,hair)
  for(const s of [-1,1]){
    ball(s*.101,.073,.002,.036,.063,.043,skin)
    ball(s*.039,.109,.107,.055,.013,.013,hair,-s*.09)
    ball(s*.039,.09,.108,.036,.013,.009,0xdfcdb5)
    ball(s*.039,.09,.113,.014,.014,.009,0x21130e)
    ball(s*.032,.02,.12,.068,.017,.016,index===1?0x86352f:hair,-s*.15)
  }
  ball(0,.066,.116,.034,.067,.043,skin)
  ball(0,.009,.13,.066,.008,.01,0x55251b)
  layer.finish(head);orb.dispose();tube.dispose()
  head.name='Host head';chest.name='Host torso'
  return root
}

export function hospitality(scene,land,user,photo){
  const templates=new Map(),buildings=new Map(),cast=new Map()
  let oldX,oldZ,lastStops
  function release(group){
    group.removeFromParent()
    const frame=group.userData.frameMesh
    if(frame){frame.material.map.dispose();frame.material.dispose();frame.geometry.dispose()}
  }
  async function exhibit(p,g,id){
    g.userData.photo=id
    const blob=await photo(id)
    if(!blob){delete g.userData.photo;return}
    const canvas=document.createElement('canvas')
    canvas.width=384;canvas.height=224
    const ctx=canvas.getContext('2d'),img=new Image()
    img.src=URL.createObjectURL(blob)
    try{await img.decode()}catch{return}finally{URL.revokeObjectURL(img.src)}
    if(!g.parent||g.userData.photo!==id)return
    const scale=Math.max(canvas.width/img.width,canvas.height/img.height)
    ctx.drawImage(img,(384-img.width*scale)/2,(224-img.height*scale)/2,img.width*scale,img.height*scale)
    const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace
    const stall=p.kind==='coffee'
    let frame=g.userData.frameMesh
    if(frame){frame.material.map.dispose();frame.material.map=texture;return}
    frame=new T.Mesh(new T.PlaneGeometry(stall?1.61:2.03,stall?.85:1.25),new T.MeshBasicMaterial({map:texture}))
    frame.position.set(...(stall?[1.87,1.92,-3.09]:[1.97,2.06,-7.98]))
    g.add(frame);g.userData.frameMesh=frame
  }
  function animate(p,ox,oz,time,s){
    const stops=land.stops()
    if(stops!==lastStops||ox!==oldX||oz!==oldZ){
      oldX=ox;oldZ=oz;lastStops=stops
      const live=new Set(stops.map(item=>item.id))
      for(const [id,g] of buildings)if(!live.has(id)){release(g);buildings.delete(id)}
    }
    for(const place of stops){
      const {kind,id,x,z,region}=place,d=Math.hypot(x-p.x,z-p.z)
      let g=buildings.get(id)
      if(d>365){if(g)g.visible=false;continue}
      if(!g){
        const key=kind==='cafe'?kind+region:kind
        if(!templates.has(key))templates.set(key,makeVenue(kind,region))
        g=templates.get(key).clone()
        buildings.set(id,g);scene.add(g)
        g.userData.y=land.ground(x,z)
        g.rotation.y=place.yaw
      }
      g.visible=true;g.position.set(x-ox,g.userData.y,z-oz)
      const frame=user.places[id]?.frame
      if(frame&&frame!==g.userData.photo&&d<36)exhibit(place,g,frame)
      if(g.userData.people)g.userData.people.visible=d<47
      if(d>=47)continue
      if(!g.userData.people){
        const group=new T.Group();g.add(group);g.userData.people=group
        const loc=({cafe:[-2.4,.37,-6.66],coffee:[.2,.28,-2.49],lodge:[-2.21,.37,-6.62],view:[3.56,.4,-6.6],fuel:[-1,.2,-4.51]})[kind]
        function add(i,at,yaw=0,seated=false){
          const k=i*2+Number(seated)
          if(!cast.has(k))cast.set(k,customer(i,seated))
          const npc=cast.get(k).clone();npc.position.set(...at);npc.rotation.y=yaw
          group.add(npc)
        }
        add(['cafe','coffee','lodge','fuel','view'].indexOf(kind)%4,loc,kind==='view'?Math.PI:0)
        if(kind==='cafe'){
          add(2,[-4.24,.37,-2.63],1.5,true)
          add(1,[-.81,.37,-2.1],-1.32,true)
        }else if(kind==='coffee')add(3,[-.91,0,-.75],-1.6,true)
      }
      const live=s.mode==='guitar'&&s.stage?.id===id
      g.userData.people.children.forEach((npc,i)=>{
        const head=npc.getObjectByName('Host head')
        const attention=live?s.pluck:0
        head.rotation.x=attention*.19+.064*Math.sin(time*(live?5.1:1.03)+i*3)
        head.rotation.y=live?.12:.42*Math.sin(time*.68+i*2)
        head.parent.rotation.x=.04+attention*.08+.022*Math.sin(time*1.8+i)
        if(!i && (kind==='cafe'||kind==='lodge'))npc.position.x=-2.47+.77*Math.sin(time*.25+user.hour)
      })
    }
  }
  animate.dispose=()=>{
    for(const g of buildings.values())release(g)
    buildings.clear()
    const geos=new Set()
    for(const g of [...templates.values(),...cast.values()])g.traverse(m=>{
      if(m.geometry)geos.add(m.geometry)
      if(m.material?.map?.isCanvasTexture){m.material.map.dispose();m.material.dispose()}
    })
    for(const g of geos)g.dispose()
    templates.clear();cast.clear();lastStops=null
  }
  return animate
}
