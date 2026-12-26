// The fallback consumes the live Three.js scene. It shares all gameplay, camera,
// rig, streaming and photo code with the GPU path. No separate scene or backdrop.
import * as T from './vendor/three.module.js'

const clamp = (x, a, b) => x < a ? a : x > b ? b : x
const rgb = x => clamp(255 * Math.sqrt(Math.max(0, x)), 0, 255)
const STRIDE = 12
const HALF = .5
const ranges = {grass: 21, bloom: 24, marker: 98, tea: 97, shade: 156, palm: 170, eucalyptus: 161}

export function softwareRenderer(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false })
  const mv = new T.Matrix4(), basis = new T.Matrix3(), instance = new T.Matrix4()
  const model = new T.Matrix4(), eyeSun = new T.Vector3(), light = new T.Vector3()
  const sphere = new T.Sphere(), tint = new T.Color(), textures = new WeakMap()
  const white = new T.Color(1,1,1), forward = new T.Vector3(0,0,1)
  const inv = new T.Matrix4(), projected = new T.Vector3()
  const toLamp = new T.Matrix4()
  const polygon = new Int32Array(4)
  let width, height, pixels, frame, depths, ratio = 1, cx, cy, fx, fy, near
  let day, fogR, fogG, fogB, sunX, sunY, sunZ, halfX, halfY, halfZ
  let view, texels, texW, texH, alphaTest, wrapU, wrapV, flipY
  let lamp = 0, litRoad = false
  let vertices = new Float32Array(8192 * STRIDE), scratch
  let prior = '', scale = 1, baseW, baseH, slow = 0
  const landscape = [], plants = [], roads = []

  function allocate() {
    width = canvas.width = Math.max(1, Math.round(baseW * scale))
    height = canvas.height = Math.max(1, Math.round(baseH * scale))
    cx = width / 2
    cy = height / 2
    frame = ctx.createImageData(width, height)
    pixels = frame.data
    depths = new Float32Array(width * height)
    prior = ''
  }

  function setSize(w, h, updateStyle = true) {
    const fit = Math.min(ratio, Math.sqrt(400000 / Math.max(1,w*h)), 1080/Math.max(w,h))
    baseW = w * fit
    baseH = h * fit
    slow = 0
    scale = 1
    allocate()
    if (updateStyle) {
      canvas.style.width = w+'px'
      canvas.style.height = h+'px'
    }
  }

  function sky(scene, camera) {
    const shader = scene.children.find(o => o.material?.uniforms?.sunDir)?.material.uniforms
    day = shader?.day.value ?? 1
    const fog = scene.fog?.color
    fogR = fog ? rgb(fog.r) : 231
    fogG = fog ? rgb(fog.g) : 218
    fogB = fog ? rgb(fog.b) : 199
    eyeSun.copy(shader?.sunDir.value ?? light.set(-.5,.65,-1)).transformDirection(view)
    sunX = eyeSun.x; sunY = eyeSun.y; sunZ = eyeSun.z
    light.copy(eyeSun).add(forward).normalize()
    halfX = light.x; halfY = light.y; halfZ = light.z
    const horizon = cy + fy * -camera.matrixWorld.elements[9] / Math.max(.001, camera.matrixWorld.elements[5])
    const sx = cx - fx * sunX / sunZ, sy = cy + fy * sunY / sunZ
    const radius = fy * .19
    const highR = 16+81*day, highG = 29+142*day, highB = 57+163*day
    for (let y=0, k=0; y<height; y++) {
      const t = Math.sqrt(clamp((horizon-y)/fy*1.6,0,1))
      const red = fogR + (highR-fogR)*t
      const green = fogG + (highG-fogG)*t
      const blue = fogB + (highB-fogB)*t
      const dy = (y-sy)/radius
      for (let x=0; x<width; x++) {
        const dx = (x-sx)/radius
        const q = dx*dx+dy*dy
        const glow = sunZ<-.03 ? day * (q<.01 ? 220 : 130/(1+q*3)) : 0
        pixels[k++]=red+glow; pixels[k++]=green+glow*.78; pixels[k++]=blue+glow*.46; pixels[k++]=255
      }
    }
    depths.fill(0)
  }

  function bindTexture(mat) {
    const map = mat.map
    texels = null
    if (!map?.image) return
    const image = map.image
    texW = image.width; texH = image.height
    alphaTest = mat.alphaTest * 255
    wrapU = map.wrapS === T.RepeatWrapping
    wrapV = map.wrapT === T.RepeatWrapping
    flipY = map.flipY
    if (image.data) {
      texels = image.data
      // Filter the repeating gravel and soil textures once. The small
      // footprint damps pixel noise at speed and preserves the painted lines.
      if (wrapU && wrapV && !alphaTest) {
        if (!textures.has(image)) {
          const filtered = new Uint8Array(texels.length)
          for(let y=0;y<texH;y++) for(let x=0;x<texW;x++) {
            const a=(y*texW+x)*4, b=(y*texW+(x+1)%texW)*4
            const row=(((y+1)%texH)-y)*texW*4
            for(let k=a;k<a+4;k++) {
              const j=b+k-a
              filtered[k]=(texels[k]+texels[k+row]+texels[j]+texels[j+row])>>2
            }
          }
          textures.set(image,filtered)
        }
        texels=textures.get(image)
      }
    }
    else if (image.getContext) {
      if (!textures.has(image)) textures.set(image,image.getContext('2d').getImageData(0,0,texW,texH).data)
      texels = textures.get(image)
    }
  }

  // The depth buffer stores reciprocal eye distance. Interpolate u/z and v/z
  // before the divide, especially important for the road in the foreground.
  function triangle(a,b,c) {
    const v=vertices
    const ax=v[a], ay=v[a+1], bx=v[b], by=v[b+1], ex=v[c], ey=v[c+1]
    const left = Math.max(0,Math.ceil(Math.min(ax,bx,ex)-HALF))
    const right = Math.min(width-1,Math.floor(Math.max(ax,bx,ex)-HALF))
    if(left>right) return
    const top = Math.max(0,Math.ceil(Math.min(ay,by,ey)-HALF))
    const bottom = Math.min(height-1,Math.floor(Math.max(ay,by,ey)-HALF))
    if(top>bottom) return
    const area = (bx-ax)*(ey-ay)-(by-ay)*(ex-ax)
    if(Math.abs(area)<.015) return
    const inv=1/area, du=(ey-ay)*inv, dv=(ay-by)*inv
    const dUy=(ax-ex)*inv, dVy=(bx-ax)*inv
    const az=v[a+2], bz=v[b+2]-az, cz=v[c+2]-az
    const ar=v[a+5], ag=v[a+6], ab=v[a+7], fog=v[a+8]
    const pixelsRef=pixels, d=depths, tex=texels
    const dt=-du-dv, edgeU=-1/du, edgeV=-1/dv, edgeT=-1/dt
    for(let y=top;y<=bottom;y++) {
      const dy=y+HALF-ay, dx=left+HALF-ax
      let u=du*dx+dUy*dy, w=dv*dx+dVy*dy
      // Clip the scanline against the three barycentric half-planes. Long
      // narrow road and ridge faces would otherwise cover a large empty box.
      let lo=0, hi=right-left
      const t=1-u-w
      if(du>0) lo=Math.max(lo,(u+.000001)*edgeU)
      else if(du<0) hi=Math.min(hi,(u+.000001)*edgeU)
      else if(u<-.000001) continue
      if(dv>0) lo=Math.max(lo,(w+.000001)*edgeV)
      else if(dv<0) hi=Math.min(hi,(w+.000001)*edgeV)
      else if(w<-.000001) continue
      if(dt>0) lo=Math.max(lo,(t+.000001)*edgeT)
      else if(dt<0) hi=Math.min(hi,(t+.000001)*edgeT)
      else if(t<-.000001) continue
      lo=Math.ceil(lo)
      u+=lo*du
      w+=lo*dv
      let i=y*width+left+lo
      for(let x=lo;x<=hi;x++,i++,u+=du,w+=dv) {
        const z=az+u*bz+w*cz
        if(z<=d[i]) continue
        const t=1-u-w
        let r=ar*t+v[b+5]*u+v[c+5]*w
        let g=ag*t+v[b+6]*u+v[c+6]*w
        let blue=ab*t+v[b+7]*u+v[c+7]*w
        if(tex) {
          let s=(v[a+3]*t+v[b+3]*u+v[c+3]*w)/z
          let q=(v[a+4]*t+v[b+4]*u+v[c+4]*w)/z
          if(flipY) q=1-q
          s=wrapU ? s-Math.floor(s) : clamp(s,0,.999999)
          q=wrapV ? q-Math.floor(q) : clamp(q,0,.999999)
          const p=4*((q*texH|0)*texW+(s*texW|0))
          if(tex[p+3]<alphaTest) continue
          r*=tex[p]/255; g*=tex[p+1]/255; blue*=tex[p+2]/255
          if(litRoad) {
            const m=toLamp.elements, rx=(x+left+HALF-cx)/fx, ry=(cy-y-HALF)/fy
            const ahead=-(m[14]+(m[2]*rx+m[6]*ry-m[10])/z)
            if(ahead>.8 && ahead<42) {
              const across=(m[12]+(m[0]*rx+m[4]*ry-m[8])/z)/(.5+.38*ahead)
              const beam=lamp*Math.max(0,1-across*across)*Math.min(1,(ahead-.8)*.6)*(1-ahead/42)
              r*=1+beam*1.7; g*=1+beam*1.46; blue*=1+beam*1.19
            }
          }
        }
        d[i]=z
        const f=fog*t+v[b+8]*u+v[c+8]*w, k=i*4
        pixelsRef[k]=r+f*(fogR-r)
        pixelsRef[k+1]=g+f*(fogG-g)
        pixelsRef[k+2]=blue+f*(fogB-blue)
      }
    }
  }

  function project(k) {
    const v=vertices, inv=1/v[k+11]
    v[k]=cx+v[k+9]*inv
    v[k+1]=cy+v[k+10]*inv
    v[k+2]=inv
    v[k+3]*=inv
    v[k+4]*=inv
  }

  function clip(a,b,c) {
    const v=vertices
    let prev=c,n=0,s=scratch
    for(let i=0;i<3;i++) {
      const cur=i===0?a:i===1?b:c
      const A=v[prev+11],B=v[cur+11]
      if((A>=near)!==(B>=near)) {
        const f=(near-A)/(B-A)
        for(let j=3;j<=10;j++) {
          const av=v[prev+j]*(j<=4 && A>=near?A:1)
          const bv=v[cur+j]*(j<=4 && B>=near?B:1)
          v[s+j]=av+(bv-av)*f
        }
        v[s+11]=near
        project(s)
        polygon[n++]=s
        s+=STRIDE
      }
      if(B>=near) polygon[n++]=cur
      prev=cur
    }
    if(n>=3)triangle(polygon[0],polygon[1],polygon[2])
    if(n===4)triangle(polygon[0],polygon[2],polygon[3])
  }

  function inView(x,y,z,r,limit) {
    return z+r>near && z-r<limit &&
      Math.abs(x)*fx<cx*z+r*(cx+fx) && Math.abs(y)*fy<cy*z+r*(cy+fy)
  }

  function draw(mesh, matrix, color, limit) {
    const geo=mesh.geometry, mat=mesh.material
    mv.multiplyMatrices(view,matrix)
    if(!geo.boundingSphere) geo.computeBoundingSphere()
    sphere.copy(geo.boundingSphere).applyMatrix4(mv)
    const center=sphere.center
    if(!inView(center.x,center.y,-center.z,sphere.radius,limit))return
    const attr=geo.attributes, p=attr.position.array, norm=attr.normal?.array
    const col=attr.color?.array, uv=attr.uv?.array, index=geo.index?.array
    const m=mv.elements, normal=basis.getNormalMatrix(mv).elements
    const total=p.length/3
    scratch=total*STRIDE
    if(vertices.length<scratch+STRIDE*2) vertices=new Float32Array((total+2)*STRIDE*2)
    const v=vertices, lit=!mat.isMeshBasicMaterial, shiny=(mat.roughness??1)<.5
    const red=mat.color.r*color.r, green=mat.color.g*color.g, blue=mat.color.b*color.b
    const emit=(mat.emissiveIntensity??0)*240
    const er=(mat.emissive?.r||0)*emit,eg=(mat.emissive?.g||0)*emit,eb=(mat.emissive?.b||0)*emit
    const haze=mat.fog!==false, terrain=mesh.name==='Hills'
    for(let i=0,k=0,j=0;i<total;i++,k+=STRIDE,j+=3) {
      const x=p[j],y=p[j+1],z=p[j+2]
      const ex=m[0]*x+m[4]*y+m[8]*z+m[12]
      const ey=m[1]*x+m[5]*y+m[9]*z+m[13]
      const d=-(m[2]*x+m[6]*y+m[10]*z+m[14])
      v[k+9]=fx*ex; v[k+10]=-fy*ey; v[k+11]=d
      v[k+3]=uv?uv[i*2]:0; v[k+4]=uv?uv[i*2+1]:0
      if(d>=near) project(k)
      let intensity=1, spark=0
      if(lit && norm) {
        const u=norm[j],w=norm[j+1],q=norm[j+2]
        let nx=normal[0]*u+normal[3]*w+normal[6]*q
        let ny=normal[1]*u+normal[4]*w+normal[7]*q
        let nz=normal[2]*u+normal[5]*w+normal[8]*q
        const len=Math.sqrt(nx*nx+ny*ny+nz*nz)||1
        const factor=mat.side===T.DoubleSide && nx*ex+ny*ey-nz*d>0 ? -1/len : 1/len
        nx*=factor; ny*=factor; nz*=factor
        const ndl=Math.max(0,nx*sunX+ny*sunY+nz*sunZ)
        const fill=.69+.14*ny+.49*ndl
        intensity=fill*(.35+.65*day)+(1-day)*.43*clamp(1-d/34,0,1)
        if(shiny) {
          let h=Math.max(0,nx*halfX+ny*halfY+nz*halfZ)
          h*=h; h*=h; h*=h; h*=h
          spark=(100*h*h+40*(1-Math.abs(nz)))*(.37+.63*day)
        }
      }
      v[k+5]=rgb(red*(col?col[j]:1))*intensity+spark+er
      v[k+6]=rgb(green*(col?col[j+1]:1))*intensity+spark+eg
      v[k+7]=rgb(blue*(col?col[j+2]:1))*intensity+spark+eb
      v[k+8]=haze?clamp((d-22)/220,0,terrain?.78:1):0
    }
    const count=index?index.length:total
    for(let i=0;i<count;i+=3) {
      const a=(index?index[i]:i)*STRIDE,b=(index?index[i+1]:i+1)*STRIDE,c=(index?index[i+2]:i+2)*STRIDE
      if(v[a+11]>=near && v[b+11]>=near && v[c+11]>=near) triangle(a,b,c)
      else if(v[a+11]>=near || v[b+11]>=near || v[c+11]>=near) clip(a,b,c)
    }
  }

  function meshNode(mesh) {
    if(!mesh.isMesh || !mesh.material.color || !mesh.geometry.attributes.position) return
    litRoad=lamp>0 && (mesh.name==='Sealed road'||mesh.name==='Hills')
    bindTexture(mesh.material)
    if(!mesh.isInstancedMesh) {
      const limit=mesh.name==='Distant ridges'?1100:mesh.name==='Hills'||mesh.name==='Sealed road'?255:170
      draw(mesh,mesh.matrixWorld,white,limit)
      return
    }
    const limit=ranges[mesh.name]??120
    const mat=mesh.instanceMatrix.array
    const m=new T.Matrix4().multiplyMatrices(view,mesh.matrixWorld).elements
    for(let i=0,j=12;i<mesh.count;i++,j+=16) {
      const x=mat[j],y=mat[j+1],z=mat[j+2]
      const d=-(m[2]*x+m[6]*y+m[10]*z+m[14])
      if(d>limit+10||d< -16) continue
      const dx=m[0]*x+m[4]*y+m[8]*z+m[12]
      if(Math.abs(dx)*fx>cx*d+16*(cx+fx))continue
      mesh.getMatrixAt(i,instance)
      model.multiplyMatrices(mesh.matrixWorld,instance)
      if(mesh.instanceColor)mesh.getColorAt(i,tint)
      draw(mesh,model,mesh.instanceColor?tint:white,limit)
    }
  }

  // Sort large terrain layers behind the nearby opaque meshes so failed
  // depth tests avoid the expensive texture reads on covered fragments.
  function collect(node) {
    if(!node.isMesh) return
    if(node.isInstancedMesh) plants.push(node)
    else if(node.name==='Sealed road') roads.push(node)
    else if(node.name==='Hills'||node.name==='Distant ridges') landscape.push(node)
    else meshNode(node)
  }

  // Project a soft contact patch onto the road under each wheel. Intersect
  // the eye ray with the local ground plane, rejecting pixels on the rider.
  function shadow(group, bike) {
    mv.multiplyMatrices(view, group.matrixWorld)
    const rx=bike?.68:.5, rz=bike?1.42:.5
    let x0=width, x1=0, y0=height, y1=0
    for(const x of [-rx,rx]) for(const z of [-rz,rz]) {
      projected.set(x,0,z).applyMatrix4(mv)
      if(projected.z>=-near) return
      const u=cx-fx*projected.x/projected.z, v=cy+fy*projected.y/projected.z
      x0=Math.min(x0,u); x1=Math.max(x1,u)
      y0=Math.min(y0,v); y1=Math.max(y1,v)
    }
    const m=inv.copy(mv).invert().elements
    const left=Math.max(0,Math.floor(x0)), right=Math.min(width,Math.ceil(x1))
    const bottom=Math.min(height,Math.ceil(y1))
    for(let y=Math.max(0,Math.floor(y0));y<bottom;y++) {
      const ry=(cy-y-HALF)/fy
      for(let x=left,i=y*width+x;x<right;x++,i++) {
        const ray=(x+HALF-cx)/fx
        const dist=-m[13]/(m[1]*ray+m[5]*ry-m[9])
        if(dist<=near || depths[i]>1/(dist-.08) || depths[i]<1/(dist+.22)) continue
        const px=m[12]+dist*(m[0]*ray+m[4]*ry-m[8])
        const pz=m[14]+dist*(m[2]*ray+m[6]*ry-m[10])
        const q=1-px*px/(rx*rx)-pz*pz/(rz*rz)
        if(q<=0) continue
        const wheel=Math.abs(pz)-.68
        const contact=bike?Math.max(0,1-17*px*px-10*wheel*wheel):0
        const k=i*4, scale=1-.48*q*q-.43*contact
        pixels[k]*=scale; pixels[k+1]*=scale; pixels[k+2]*=scale
      }
    }
  }

  function render(scene,camera) {
    scene.updateMatrixWorld()
    camera.updateMatrixWorld()
    view=camera.matrixWorldInverse
    const bike=scene.getObjectByName('Scarlet tourer'), rider=scene.getObjectByName('Traveller')
    let pose=0
    const record=node=>{
      const m=node.matrixWorld.elements
      pose+=node.id*(m[0]+m[1]+m[6]+m[8]+m[12]+m[13]+m[14]+(node.material?.emissiveIntensity??0))
    }
    bike?.traverseVisible(record)
    rider?.traverseVisible(record)
    const sun=scene.children.find(node=>node.material?.uniforms?.sunDir)?.material.uniforms.sunDir.value
    // A still rider at noon needs only occasional updates as sunlight moves.
    const next=view.elements.join(',')+'|'+camera.fov+'|'+scene.fog?.color.getHex()+'|'+scene.children.length+'|'+pose+'|'+Math.round((sun?.x??0)*200)
    if(next===prior) return
    if(slow>=4 && scale===1 && Math.max(width,height)>690) {
      scale=Math.max(.72,660/Math.max(width,height))
      allocate()
    }
    prior=next
    const start=performance.now()
    fx=cx*camera.projectionMatrix.elements[0]
    fy=cy*camera.projectionMatrix.elements[5]
    near=camera.near
    sky(scene,camera)
    lamp=(bike?.visible && rider?.visible && bike.position.distanceToSquared(rider.position)<.2)?1-day:0
    if(lamp>0) toLamp.multiplyMatrices(view,bike.matrixWorld).invert()
    landscape.length=plants.length=roads.length=0
    scene.traverseVisible(collect)
    for(const mesh of roads) meshNode(mesh)
    for(let i=landscape.length-1;i>=0;i--) meshNode(landscape[i])
    for(const mesh of plants) meshNode(mesh)
    if(bike?.visible) shadow(bike,true)
    if(rider?.visible && (!bike?.visible || rider.position.distanceToSquared(bike.position)>.2)) shadow(rider,false)
    ctx.putImageData(frame,0,0)
    if(performance.now()-start>68) slow++
  }
  return {isSoftware:true,shadowMap:{},setPixelRatio(value){ratio=value},setSize,render}
}
