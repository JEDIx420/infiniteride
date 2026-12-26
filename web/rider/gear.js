import * as T from '../vendor/three.module.js'
import {points,triangles} from './portrait.js'

// Unpack the same 3D portrait for the synchronous rig, Blender and fallback.
// The atlas contains only the visible face, ears, scalp and neck.
export function portrait(){
  const decode=data=>new Int16Array(Uint8Array.from(atob(data),c=>c.charCodeAt(0)).buffer)
  const p=[],uv=[],shade=[],src=decode(points)
  for(let k=0;k<src.length;k+=5){
    const x=src[k]*1e-5,y=src[k+1]*1e-5,z=src[k+2]*1e-5
    p.push(x,y,z)
    uv.push(src[k+3]/32000,src[k+4]/32000)
    const t=T.MathUtils.smoothstep
    const chin=t(-y+.064*(x/.077)**2,.075,.103)
    shade.push((1-.36*chin)*(1-.34*t(-y,.088,.122)))
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setAttribute('shade',new T.Float32BufferAttribute(shade,1))
  g.setIndex(new T.Uint16BufferAttribute(decode(triangles),1))
  g.computeVertexNormals()
  return g
}

// Project fabric in metres, splitting only at changes of projection plane.
// Joints use length-normalised local Y. Restore its physical size before
// cutting each panel so weaving does not stretch as the elbows bend.
function project(g,length,repeat){
  const {position:p,normal:n,color:c}=g.attributes
  const ix=[],pos=[],norm=[],tint=[],uv=[],ids=new Map()
  const a=new T.Vector3(),b=new T.Vector3(),d=new T.Vector3()
  const vertices=g.index.array
  for(let i=0;i<vertices.length;i+=3){
    a.fromBufferAttribute(p,vertices[i])
    b.fromBufferAttribute(p,vertices[i+1]).sub(a)
    d.fromBufferAttribute(p,vertices[i+2]).sub(a)
    d.cross(b)
    const x=Math.abs(d.x),y=Math.abs(d.y/length),z=Math.abs(d.z)
    const plane=x>y&&x>z?0:y>z?1:2
    for(let j=0;j<3;j++){
      const k=vertices[i+j],id=k*3+plane
      if(!ids.has(id)){
        ids.set(id,ids.size)
        const x=p.getX(k),y=p.getY(k),z=p.getZ(k)
        pos.push(x,y,z)
        norm.push(n.getX(k),n.getY(k),n.getZ(k))
        tint.push(c.getX(k),c.getY(k),c.getZ(k))
        uv.push((plane===0?z:x)/repeat,(plane===1?-z:-y*length)/repeat)
      }
      ix.push(ids.get(id))
    }
  }
  const mesh=new T.BufferGeometry()
  for(const [name,data] of [['position',pos],['normal',norm],['color',tint],['uv',uv]]){
    mesh.setAttribute(name,new T.Float32BufferAttribute(data,name==='uv'?2:3))
  }
  mesh.setIndex(ix)
  mesh.computeBoundingSphere()
  g.dispose()
  return mesh
}

export function dress(rider,luggage,face,cloth,leather){
  const blink={value:0}
  const cache=new Map()
  const library={
    twill:['Ballistic twill',.92,.85,.68],
    canvas:['Waxed canvas',.97,1.2,.39],
    hide:['Grained leather',.78,.67,.27],
    portrait:['Portrait',.76,.53,1]
  }
  function material(key){
    if(cache.has(key))return cache.get(key)
    const [name,roughness,strength]=library[key],skin=key==='portrait'
    const mat=new T.MeshStandardMaterial({name,vertexColors:true,roughness,
      normalScale:new T.Vector2(strength,strength),side:T.DoubleSide})
    const gray={twill:.151,canvas:.398,hide:.041,portrait:.129}[key]
    const contrast={twill:.69,canvas:1.63,hide:.64,portrait:.94}[key]
    // Calibrate scan brightness around the individual textile's measured
    // mean. Preserve dyed panel colours, retroreflective piping and stitching.
    mat.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
        #ifdef USE_MAP
          vec3 albedo=texture2D(map,vMapUv).rgb;
          float fibre=dot(albedo,vec3(.2126,.7152,.0722))/${gray};
          diffuseColor.rgb*=clamp(1.+${contrast}*(fibre-1.),.19,2.15);
        #endif`)
      if(skin){
        shader.uniforms.eyelid=blink
        shader.vertexShader='uniform float eyelid; varying vec3 cheek;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          cheek=position;
          float dx=abs(position.x)-.032;
          float dy=position.y-.004;
          float envelope=(1.-smoothstep(.012,.023,abs(dx)))*(1.-smoothstep(.008,.017,abs(dy)))
            *(1.-smoothstep(-.09,-.08,position.z));
          transformed.y-=eyelid*envelope*mix(-.0035,.006,smoothstep(-.004,.004,dy));
          transformed.z-=eyelid*envelope*.002;
        `)
        // Follow the brow ridge and upper lip on the actual head surface.
        // Integrate the finer stubble to its mean beyond facial close-ups.
        shader.fragmentShader='varying vec3 cheek;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          float x=abs(cheek.x),y=cheek.y;
          float tip=smoothstep(.049,.064,x);
          float ridge=.015+.007*sin((x-.013)*57.)-.002*tip+.008*cheek.x;
          float brow=smoothstep(.009,.018,x)*(1.-smoothstep(.045,.059,x))
            *(1.-smoothstep(.0014,.006,abs(y-ridge)));
          float lineY=.054+.016*smoothstep(.009,.035,x);
          float lip=(1.-smoothstep(.021,.037,x))*(1.-smoothstep(.001,.009,abs(y+lineY)));
          float chin=smoothstep(.077,.092,-y+.066*pow(x/.079,2.));
          float sideburn=smoothstep(.057,.072,x)*(1.-smoothstep(-.015,.022,y));
          float detail=1.-smoothstep(.0004,.0028,length(fwidth(cheek)));
          vec3 cell=fract(floor(vec3(cheek.x+.38*y,y,cheek.z)*vec3(3240.,810.,900.))*.1077);
          cell+=dot(cell,cell.yzx+18.17);
          float tuft=fract((cell.x+cell.y)*cell.z)-.5;
          float fade=1.-smoothstep(-.054,-.019,cheek.z);
          float growth=max(.94*brow,max(.76*lip,max(.83*chin,.77*sideburn)));
          float fringe=.056+.005*sin(x*106.)-.027*smoothstep(.04,.068,x);
          growth=max(growth,.84*smoothstep(fringe-.003,fringe+.01,y));
          vec3 roots=vec3(.018,.01,.006);
          diffuseColor.rgb=mix(diffuseColor.rgb,roots,fade*clamp(growth*(1.+.48*detail*tuft),0.,1.));
        `)
      }
    }
    mat.customProgramCacheKey=()=>key
    cache.set(key,mat)
    if(typeof document!=='undefined'){
      const loader=new T.TextureLoader()
      const load=(suffix,slot)=>loader.load(new URL('./'+key+suffix+'.webp',import.meta.url).href,texture=>{
        texture.flipY=false
        if(!skin)texture.wrapS=texture.wrapT=T.RepeatWrapping
        if(slot==='map')texture.colorSpace=T.SRGBColorSpace
        texture.anisotropy=2
        mat[slot]=texture
        mat.needsUpdate=true
      },undefined,()=>{}) // Retain the authored vertex tint if a map is missing.
      load('','map')
      load('-normal','normalMap')
      if(!skin)load('-roughness','roughnessMap')
    }
    return mat
  }
  const apply=o=>{
    if(!o.isMesh)return
    if(o.material.name==='Brushed hair'){
      o.material.onBeforeCompile=shader=>{
        shader.vertexShader='varying vec3 lockPos;\n'+shader.vertexShader.replace('#include <begin_vertex>',
          '#include <begin_vertex>\nlockPos=position;')
        shader.fragmentShader='varying vec3 lockPos;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          float curl=atan(lockPos.x,-lockPos.z)+.17*sin(lockPos.y*24.);
          float taper=1.-smoothstep(.0007,.0035,length(fwidth(lockPos)));
          float strand=sin(433.*curl+4.*sin(57.*curl)+.9*sin(lockPos.y*170.));
          diffuseColor.rgb*=.87+.34*taper*strand+.11*sin(43.*curl);
        `)
      }
      return
    }
    if(o.material===face){o.material=material('portrait');return}
    if(o.material!==cloth&&o.material!==leather)return
    const g=o.parent.name
    if(!/Luggage|Jacket|Case ties|Quilted cover|Guitar case|sleeve|forearm|thigh|shin|glove|boot/.test(g))return
    const key=o.material===leather?'hide':/Luggage|case|cover/i.test(g)?'canvas':'twill'
    const length=/sleeve|forearm/.test(g)?.32:/thigh|shin/.test(g)?.44:1
    o.geometry=project(o.geometry,length,library[key][3])
    o.material=material(key)
  }
  rider.traverse(apply)
  luggage.traverse(apply)
  return time=>{
    const phase=(time+.09*Math.sin(time*1.7))%4.7
    blink.value=Math.exp(-(((phase-2.32)/.066)**2))+Math.exp(-(((phase-4.12)/.048)**2))
  }
}
