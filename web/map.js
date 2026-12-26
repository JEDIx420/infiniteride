export function chart(canvas,p,bike,walk,land,log,names) {
  const ctx=canvas.getContext('2d')
  const r=canvas.width*.49, scale=r/180
  ctx.save();ctx.clearRect(0,0,canvas.width,canvas.height)
  ctx.translate(canvas.width/2,canvas.height/2)
  function circle(x,z,rad,fill) {
    ctx.beginPath();ctx.arc(x,z,rad,0,2*Math.PI)
    if(fill){ctx.fillStyle=fill;ctx.fill()}
    else ctx.stroke()
  }
  circle(0,0,r,'#0d2021');ctx.clip()
  ctx.strokeStyle='#25393a';ctx.lineWidth=2
  for(const fraction of [.33,.66,1])circle(0,0,r*fraction)
  const X=x=>(x-p.x)*scale,Z=z=>(z-p.z)*scale
  for(let i=-23;i<=23;i++)for(let j=-23;j<=23;j++) {
    const x=(Math.floor(p.x/8)+i)*8+4,z=(Math.floor(p.z/8)+j)*8+4
    if(log.knows(x,z))circle(X(x),Z(z),6.4*scale,'#28524a')
  }
  ctx.lineCap='round';ctx.strokeStyle='#ffe8be';ctx.lineWidth=6;ctx.beginPath()
  for(const path of land.nearbyPaths()){
    let draw=false,prev
    for(const point of path) {
      const [x,z]=point
      if(prev){
        const [a,b]=prev,n=Math.ceil(Math.hypot(x-a,z-b)/2)
        if(Math.abs(x-p.x)<210 && Math.abs(z-p.z)<210){
          for(let j=0;j<=n;j++){
            const u=a+(x-a)*j/(n||1),v=b+(z-b)*j/(n||1)
            if(!log.knows(u,v)){draw=false;continue}
            if(draw)ctx.lineTo(X(u),Z(v));else ctx.moveTo(X(u),Z(v))
            draw=true
          }
        }else draw=false
      }
      prev=point
    }
  }
  ctx.stroke();ctx.font='bold 23px system-ui'
  for(const s of land.stops()) {
    if(Math.hypot(s.x-p.x,s.z-p.z)>180||!log.knows(s.x,s.z))continue
    circle(X(s.x),Z(s.z),9,'#ffbb6b')
    ctx.fillText(names(s),X(s.x)+14,Z(s.z)-12)
  }
  if(walk){
    const dx=X(bike.x), dz=Z(bike.z), k=Math.min(1,(r-24)/Math.hypot(dx,dz))
    circle(dx*k,dz*k,11,'#ef7753')
  }
  ctx.fillStyle='#fff6eb';ctx.fillText('N',-8,34-r)
  ctx.rotate(-p.yaw)
  ctx.beginPath();ctx.moveTo(0,-22);ctx.lineTo(14,16);ctx.lineTo(0,10);ctx.lineTo(-14,16);ctx.fill()
  ctx.restore()
}

// Short-range bend preview. Roads ahead are transient line-of-sight samples.
// Only observed cells contribute destinations or permanent map information.
export function preview(canvas,p,bike,walking,land,log,visible) {
  const c=canvas.getContext('2d'),r=canvas.width/2
  const scale=r/(walking?33:48+Math.min(42,Math.abs(p.speed)*1.45))
  const cs=Math.cos(p.yaw),sn=Math.sin(p.yaw),anchor=r*.28
  const X=(x,z)=>((x-p.x)*cs-(z-p.z)*sn)*scale
  const Y=(x,z)=>anchor+((x-p.x)*sn+(z-p.z)*cs)*scale
  function disc(x,y,size,fill) {
    c.beginPath();c.arc(x,y,size,0,Math.PI*2);c.fillStyle=fill;c.fill()
  }
  c.save();c.clearRect(0,0,r*2,r*2);c.translate(r,r)
  disc(0,0,r,'rgba(8,29,31,.85)');c.clip()
  c.lineWidth=1;c.strokeStyle='#99d6c335'
  for(const size of [r*.5,r*.88]){c.beginPath();c.arc(0,anchor,size,0,Math.PI*2);c.stroke()}
  const reach=r*1.45/scale
  c.beginPath();c.lineCap=c.lineJoin='round'
  for(const path of land.nearbyPaths()){
    if(!path.length)continue
    const a=path[0],b=path[path.length-1]
    if(p.x<Math.min(a[0],b[0])-reach-95||p.x>Math.max(a[0],b[0])+reach+95||
       p.z<Math.min(a[1],b[1])-reach-95||p.z>Math.max(a[1],b[1])+reach+95)continue
    let draw=false,seen=false
    for(let i=0;i<path.length;i++){
      const [x,z]=path[i],u=X(x,z),v=Y(x,z)
      if(u*u+v*v>(r+16)**2){draw=false;continue}
      if(!log.knows(x,z)){
        if(v>=anchor||Math.abs(u)>(anchor-v)*1.28){draw=false;continue}
        if(!draw||i%3===0)seen=visible(p.x,p.z,x,z)
        if(!seen){draw=false;continue}
      }
      if(draw)c.lineTo(u,v);else c.moveTo(u,v)
      draw=true
    }
  }
  c.strokeStyle='#486663';c.lineWidth=20;c.stroke()
  c.strokeStyle='#fff1cc';c.lineWidth=10;c.stroke()
  for(const place of land.stops()){
    const x=X(place.x,place.z),y=Y(place.x,place.z)
    if(x*x+y*y>(r-8)**2||!log.knows(place.x,place.z))continue
    disc(x,y,12,'#1c302f');disc(x,y,8,'#ffb650')
  }
  if(walking){
    const x=X(bike.x,bike.z),y=Y(bike.x,bike.z),m=Math.min(1,(r-14)/Math.hypot(x,y))
    disc(x*m,y*m,11,'#fb7559')
  }
  const nx=sn*(r-22),ny=-cs*(r-22)
  disc(nx,ny,18,'#102625')
  c.fillStyle='#fff';c.font='700 23px system-ui';c.textAlign='center';c.fillText('N',nx,ny+8)
  c.translate(0,anchor)
  c.beginPath();c.moveTo(0,-27);c.lineTo(18,17);c.lineTo(0,10);c.lineTo(-18,17);c.closePath()
  c.lineWidth=6;c.strokeStyle='#102020';c.stroke();c.fillStyle='#ff9c38';c.fill()
  c.restore()
}
