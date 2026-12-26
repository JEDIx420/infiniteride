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
    ctx.fillText(names[s.kind],X(s.x)+14,Z(s.z)-12)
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
