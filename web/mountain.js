// A single surveyed line in absolute metres, shared by the road graph,
// terrain cuts, signs, camera, wheel contacts and approaching-corner aid.
import * as T from './vendor/three.module.js'

const {PI,sin,cos,abs,floor,ceil,sqrt,hypot,min,max}=Math
const ramp=(x,a,b)=>{const f=min(1,max(0,(x-a)/(b-a)));return f*f*(3-2*f)}
const rows=20,run=288,foot=-420,back=foot-run*rows
const zone=1240,cell=24,bucket=(x,z)=>floor(x/cell)+floor(z/cell)*1024
const clamp=(v,a,b)=>min(b,max(a,v))

// The two portal roads remain through roads. The pass replaces the grid
// between them so no side street climbs vertically through a rock face.
export function passReserve(i,j,east){
  if(east)return j< -1&&j> -1-rows&&i>=-5&&i<5
  return j< -1&&j>=-1-rows&&abs(i)<5
}
export const portal=(i,j)=>!i&&(j===-1||j===-1-rows)
export const inRange=(x,z)=>abs(x)<zone&&z<foot+54&&z>back-54
export const passRegion=(x,z)=>abs(x)<1250&&z<foot+6&&z>back-6
export const passTile=(i,j)=>abs(i)<=4&&j<=-1&&j>=-rows-1

// Periodic lattice noise keeps mip levels seamless. Broad mineral colour
// changes independently of the scale of the joints and weathering.
export function gneiss(texture,random){
  const lattice=Float32Array.from({length:256*256},()=>random()*2-1)
  function sample(u,v,n,m=n){
    const x=(u+4)*n,y=(v+4)*m,i=floor(x),j=floor(y)
    const a=i%n,b=(i+1)%n,c=(j%m)*256,d=((j+1)%m)*256
    const p=ramp(x-i,0,1),q=ramp(y-j,0,1)
    return (lattice[c+a]*(1-p)+lattice[c+b]*p)*(1-q)+(lattice[d+a]*(1-p)+lattice[d+b]*p)*q
  }
  return texture(512,512,(x,y,data,n)=>{
    const vein=sample(x,y,5,7),grain=sample(x,y,84,118),flake=sample(x,y,183,220)
    const u=x+.062*sample(x,y,3,4)+.014*sample(x,y,14,9)+.002*grain
    const v=y+.047*vein+.009*sample(x,y,16,17)+.0017*flake
    const crust=sample(u,v,7,14),fold=sample(u,v,16,47),strata=sample(u,v,46,96)
    const crack=1-ramp(abs(sample(u,v,6,9)),.005,.085)
    const joint=1-ramp(abs(sample(u,v,3,24)),.002,.07)
    const stain=sample(u,v,4)
    const light=112+39*crust+17*fold+13*strata+15*grain+11*flake+
      27*(random()-.5)-crack*(49+14*grain)-joint*29+26*max(0,stain)
    const rust=clamp(.23+.55*stain-.24*vein,0,1)
    data[n]=light+19*rust;data[n+1]=light+3*stain;data[n+2]=light+8-29*rust
  })
}

function survey(base){
  const points=[],distance=[],curves=[],starts=[0]
  let s=0
  function plot(x,z){
    const prev=points.at(-1)
    if(prev)s+=hypot(x-prev[0],z-prev[1])
    points.push([x,z]);distance.push(s)
  }
  plot(0,foot)
  for(let k=0;k<rows;k++){
    const z=foot-k*run,dir=k%3===1?-1:1
    const a=[24,32,21,27,23,29,34,20,31,26][k%10]
    const b=[28,21,31,23,33,24,22,28,19,29][k%10]
    const east=[141,223,124,263,164,210,137,267,196,146][k%10]
    const west=[183,131,252,154,244,117,215,182,121,256][k%10]
    const first=67+6*cos(k*1.15),last=221+5*sin(k*1.4)
    const make=(x,d)=>plot(x===0?0:x*dir,z-d)
    // Sine-squared easements have vanishing slope at both ends. Straight
    // portions join the circular hairpins in the same tangent direction.
    function traverse(x0,x1,d0,d1,bow){
      const n=ceil(abs(x1-x0)/1.65)
      for(let j=1;j<=n;j++){
        const t=j/n
        make(x0+(x1-x0)*t,d0+(d1-d0)*t*t*(3-2*t)+bow*sin(PI*t)**2)
      }
    }
    function arc(cx,d,r,start,turn){
      const first=s,count=ceil(abs(turn)*r/1.1)
      for(let j=1;j<=count;j++){
        const angle=start+turn*j/count
        make(cx+r*cos(angle),d+r*sin(angle))
      }
      curves.push({first,last:s,radius:r})
    }
    const lead=36+k%5,exit=32+k%4
    for(let j=1,n=ceil((first-lead)/1.6);j<=n;j++)make(0,(first-lead)*j/n)
    arc(lead,first-lead,lead,PI,-PI/2)
    traverse(lead,east,first,first+3,3.8*sin(k+1))
    arc(east,first+3+a,a,-PI/2,PI)
    traverse(east,-west,first+3+2*a,last-2*b,8*cos(k))
    arc(-west,last-b,b,-PI/2,-PI)
    traverse(-west,-exit,last,last+1,3.6*cos(2*k))
    arc(-exit,last+1+exit,exit,-PI/2,PI/2)
    for(let j=1,n=ceil((run-last-1-exit)/1.6);j<=n;j++)make(0,last+1+exit+(run-last-1-exit)*j/n)
    starts.push(points.length-1)
  }
  const crown=distance[starts[rows/2]],end=s,h0=base(0,foot),h1=base(0,back)
  // Ease the pitch over both portals and round off the summit. The
  // shoulder of each hairpin shares the station's elevation and tangent.
  const integral=(u,length)=>u<80?u*u/160:u>length-160?length-120-(length-u)**2/320:u-40
  const heights=distance.map(u=>{
    const up=u<crown,t=up?u:end-u,length=up?crown:end-crown
    const h=up?h0:h1
    const variation=(1.12*sin(t/78)+.62*sin(t/42))*ramp(t,50,170)*ramp(length-t,0,200)
    return h+(918-h)*integral(t,length)/(length-120)+variation
  })
  const cells=new Map()
  for(let n=0;n<points.length-1;n++){
    const [x,z]=points[n],p=bucket(x,z)
    if(!cells.has(p))cells.set(p,[])
    cells.get(p).push(n)
  }
  function project(x,z,reach=21){
    if(abs(x)>360||z>foot+reach||z<back-reach)return null
    let best=reach*reach,index=-1,f=0
    const k=bucket(x,z)
    // A segment is at most 1.65 m long. Nine neighbouring bins cover
    // every contact within 21 m, including the inside return of a U-bend.
    for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){
      const list=cells.get(k+dx+dz*1024)
      if(!list)continue
      for(const n of list){
        const a=points[n],b=points[n+1],u=b[0]-a[0],v=b[1]-a[1]
        const px=x-a[0],pz=z-a[1],t=clamp((u*px+v*pz)/(u*u+v*v),0,1)
        const d=(px-u*t)**2+(pz-v*t)**2
        if(d<best){index=n;f=t;best=d}
      }
    }
    if(index<0)return null
    const a=points[index],b=points[index+1],length=distance[index+1]-distance[index]
    const x1=(b[0]-a[0])/length,z1=(b[1]-a[1])/length
    const rise=(heights[index+1]-heights[index])/length
    return {index,x1,z1,rise,height:heights[index]+f*length*rise,d:sqrt(best),
      side:(x-a[0])*z1-(z-a[1])*x1,station:distance[index]+length*f}
  }
  function ahead(x,z,yaw,reach=85){
    const p=project(x,z,5.5)
    if(!p)return null
    const forward=p.x1*sin(yaw)+p.z1*cos(yaw)<0
    let next=null
    for(const c of curves){
      const d=forward?c.first-p.station:p.station-c.last
      if(d>reach||d<-(c.last-c.first))continue
      if(!next||next.distance>d)next={distance:max(0,d),radius:c.radius}
    }
    return next
  }
  function link(j){
    const row=-j-2,first=starts[row],last=starts[row+1]
    return {pass:true,first,last,axis:1,points:points.slice(first,last+1).reverse(),
      startCross:row===rows-1,endCross:!row}
  }
  function pose(n){
    const [x,z]=points[n],a=points[n+1]
    return {x,z,yaw:Math.atan2(x-a[0],z-a[1]),height:heights[n],surfaceId:'road'}
  }
  function station(k,d){
    let n=starts[k]
    while(n<starts[k+1]&&distance[n]-distance[starts[k]]<d)n++
    return n
  }
  function elevation(z){
    const t=clamp((foot-z)/run,0,rows),i=min(rows-1,floor(t))
    const h=heights[starts[i]],g=heights[starts[i+1]]
    return h+(g-h)*(t-i)
  }
  return {points,distance,heights,starts,curves,project,ahead,link,pose,station,elevation}
}

let road
export function pass(base){return road??=survey(base)}

// An asymmetric spine with a lower, sheer west-facing scarp, a hanging
// valley on the east and warped secondary ridges following both flanks.
export function massif(x,z){
  if(!inRange(x,z))return 0
  const edge=(1-ramp(abs(x),660,zone))*ramp(foot-z,30,391)*ramp(z-back,30,391)
  if(!edge)return 0
  const h=road.elevation(z)
  const p=x+62*sin(z/177)+23*cos((x+z)/64),q=z+43*cos(x/106)
  const r=.39*sin(p/99+q/178)+.36*cos(q/92-p/127)+.17*sin(q/53+p/38)+.092*cos(p/21-q/46)
  const wall=212*(1-ramp(abs(p+567),26,309))+181*(1-ramp(abs(p-934),5,344))
  const valley=ramp(x,165,653)*(1-ramp(x,681,908))
  const cut=valley*(118+.35*h)
  return (h+wall-cut+(29+112*ramp(abs(x),177,553))*r)*edge
}

export function ridgeWeight(x,z){
  return inRange(x,z)?(1-ramp(abs(x),660,zone))*ramp(foot-z,30,342)*ramp(z-back,30,342):0
}

// Use the same tangent on either side of a link boundary. The road mesh
// is split by owner, never by the current camera position or render origin.
function stationFrame(n){
  const {points,distance,heights}=road
  const a=points[max(0,n-1)],p=points[n],b=points[min(points.length-1,n+1)]
  const dx=b[0]-a[0],dz=b[1]-a[1],scale=1/hypot(dx,dz)
  const x=dz*scale,z=-dx*scale
  const curve=((p[0]-a[0])*(b[1]-p[1])-(p[1]-a[1])*(b[0]-p[0]))*4*scale*scale
  return {x,z,centre:p,h:heights[n],d:distance[n],curve}
}
function exposed(frame,side){
  if(min(frame.d,road.distance.at(-1)-frame.d)<20)return false
  return frame.curve*side>.012||side*frame.z*(frame.d<road.distance.at(-1)*.5?1:-1)>.36
}
export function hitsRail(x,z,r){
  const p=road.project(x,z,5.6+r)
  return !!(p&&abs(p.d-4.58)<r+.116&&exposed(stationFrame(p.index),Math.sign(p.side)))
}

export function paving(link,plan,plants,group,steel,{positions,colors,indices,uv}){
  const rail=[],pigment=[],faces=[]
  const gray=new T.Color(0x9ea7a8),light=new T.Color(0xd6d8ce),dark=new T.Color(0x636565)
  const tint=c=>c.toArray(pigment,pigment.length)
  const frame=n=>{
    const f=stationFrame(n)
    const x=f.centre[0]-plan.cx,z=f.centre[1]-plan.cz
    f.point=(offset,rise)=>[x+offset*f.x,f.h+rise,z+offset*f.z]
    return f
  }
  function sheet(a,b,c,d,col){
    const start=rail.length/3
    rail.push(...a,...b,...c,...d)
    for(let j=0;j<4;j++)tint(col)
    faces.push(start,start+1,start+2,start,start+2,start+3)
  }
  // Galvanised W beam with folded top and lower lips and planted posts.
  const folds=[[4.65,.44],[4.54,.49],[4.62,.58],[4.54,.677],[4.65,.757],[4.69,.75]]
  const metal=[dark,gray,light,dark,light]
  const lastPost=[-10,-10],lastSign=[-10,-10]
  for(let i=link.first;i<=link.last;i++){
    const a=frame(i),k=positions.length/3
    const junction=min(a.d,road.distance.at(-1)-a.d)<6.2
    for(let j=0;j<4;j++){
      const outer=j===0||j===3,side=j<2?-1:1
      positions.push(...a.point((outer?4.97:4.55)*side,outer?-.35:0))
      const shade=outer?.45:1+.114*cos(a.d/17)+.067*sin(a.d*.351)
      colors.push(shade,shade,shade)
      uv.push(junction?(side<0?.14:.44):[.04,.002,.998,.96][j],a.d/8.4)
    }
    if(i===link.first)continue
    for(let j=k;j<k+3;j++)indices.push(j-4,j,j-3,j-3,j,j+1)
    const prev=frame(i-1)
    for(const side of [-1,1]){
      if(!exposed(prev,side))continue
      const index=side>0?1:0
      const panel=(f,n)=>f.point(side*folds[n][0],folds[n][1])
      for(let n=0;n<folds.length-1;n++){
        sheet(panel(prev,n),panel(a,n),panel(a,n+1),panel(prev,n+1),metal[n])
      }
      if(a.d-lastPost[index]>3.58){
        lastPost[index]=a.d
        const corner=(depth,along,h)=>{
          const p=a.point(depth*side,h)
          p[0]-=a.z*along;p[2]+=a.x*along
          return p
        }
        const base=[[4.66,-.063],[4.78,-.063],[4.78,.063],[4.66,.063]]
        for(let j=0;j<4;j++){
          const u=base[j],v=base[(j+1)%4]
          sheet(corner(...u,-.41),corner(...v,-.41),corner(...v,.727),corner(...u,.727),j%2?gray:dark)
        }
      }
      if(a.curve*side>.024&&a.d-lastSign[index]>13){
        const [x,y,z]=a.point(5.12*side,-.16)
        plants.chevron.push([x,y,z,Math.atan2(-a.z*side,a.x*side),1.14,1.04,1.04])
        lastSign[index]=a.d
      }
    }
  }
  if(rail.length){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(rail,3))
    g.setAttribute('color',new T.Float32BufferAttribute(pigment,3))
    g.setIndex(faces);g.computeVertexNormals()
    const m=new T.Mesh(g,steel)
    m.name='Pass guardrail';m.receiveShadow=true
    group.add(m)
  }
}
