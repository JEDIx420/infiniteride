import {writeFile} from 'node:fs/promises'

export async function exercise({page,snap,action,dir,assert,host,mobile}){
  const kit=await page.evaluate(async()=>{
    const {kit}=rideQA.app
    return {ok:await kit.ready,motor:kit.motor,motorError:kit.motorError,skin:kit.skin,error:kit.error,clips:kit.clips}
  })
  console.log('model',kit)
  if(action==='cockpit'){
    await page.keyboard.press('v')
    await new Promise(r=>setTimeout(r,450));await snap('visor')
    await page.keyboard.down('w')
    await new Promise(r=>setTimeout(r,1500));await snap('gas')
    await page.keyboard.up('w')
    await page.keyboard.down('Space')
    await new Promise(r=>setTimeout(r,460));await snap('brake')
    await page.keyboard.up('Space')
    return
  }
  if(action==='summits'){
    for(const [name,x,z,yaw] of [['first',127.875,-496.339,-1.617],['upper',137.216,-1066.682,-.864],['climb',-48.158,-1638.211,1.602],['return',187.019,-1934.851,-1.546],['bend',139.477,-3078.281,-1.542],['summit',0,-3300,0]]){
      await page.evaluate(({x,z,yaw})=>{
        const {app,b,s}=rideQA
        Object.assign(b,{x,z,yaw,height:undefined,speed:0,frontHeight:undefined,rearHeight:undefined})
        app.refresh(b,s)
      },{x,z,yaw})
      await new Promise(r=>setTimeout(r,650));await snap(name)
    }
    return
  }
  if(action==='poster'){
    // Real in-engine frame, captured without overlays, for the install page.
    const frames=await page.evaluate(async()=>{
      const {app,s,user}=rideQA
      const {weather}=await import('./web/atmosphere.js')
      user.reduced=true
      const out={}
      for(const [name,hour,orbit,tilt] of [['dawn',6.96,-.13,-.19],['morning',7.42,-.42,-.21],['sunset',17.66,.02,-.12],['pass',7.3,.43,-.32]]){
        user.hour=hour;user.weather='clear'
        app.draw({...s,...weather(user),mode:'intro',orbit,tilt,wetness:.48},1/60,7)
        out[name]=app.renderer.domElement.toDataURL('image/webp',.92)
      }
      return out
    })
    for(const [name,data] of Object.entries(frames))await writeFile(dir+'/'+name+'.webp',Buffer.from(data.split(',')[1],'base64'))
    return
  }
  if(action==='degraded'){
    assert.equal(kit.ok,false)
    await page.keyboard.down('w')
    await new Promise(r=>setTimeout(r,470))
    await page.keyboard.up('w')
    assert.ok(await page.evaluate(()=>rideQA.b.speed>0))
    await snap('fallback')
    return
  }
  assert.ok(kit.ok&&kit.motor&&kit.skin&&kit.clips.length>=16)
  const click=async id=>{
    const handle=await page.waitForSelector('#'+id+':enabled',{visible:true,timeout:5000})
    await (mobile?handle.tap():handle.click())
  }
  const key=k=>page.keyboard.press(k)
  const delay=ms=>new Promise(done=>setTimeout(done,ms))
  const state=()=>page.evaluate(()=>{
    const {s,user,b,w}=rideQA
    return {mode:s.mode,cash:user.cash,gigs:user.gigs,imgs:user.shots.length,walking:s.walking,bike:[b.x,b.z],foot:[w.x,w.z],sets:Object.keys(user.receipts).length}
  })
  const measure=async()=>{
    const perf=await page.evaluate(async()=>{
      const {app}=rideQA
      const gaps=[]
      let last
      while(gaps.length<180){
        const frame=await new Promise(resolve=>requestAnimationFrame(resolve))
        if(last)gaps.push(frame-last)
        last=frame
      }
      const {memory,render}=app.renderer.info
      gaps.sort((a,b)=>a-b)
      return {median:gaps[90],p95:gaps[171],p99:gaps[178],memory,render,scene:app.land.stats?.(),
        bytes:performance.getEntriesByType('resource').reduce((n,e)=>n+e.encodedBodySize,0)}
    })
    console.log('frame samples',perf)
    await writeFile(dir+'/frames.json',JSON.stringify(perf,null,2))
  }
  if(action==='soak'){
    const runs=[],start=Date.now()
    const duration=Number(process.env.SOAK_SECONDS||1800)
    while(Date.now()-start<duration*1000){
      const result=await page.evaluate(async()=>{
        const {app,s,b}=rideQA
        const {createRoads}=await import('./web/landscape.js')
        const roads=createRoads(247,2)
        const gaps=[],t0=performance.now()
        let last=t0
        // Follow the northbound centre line in real time. This profiles
        // streaming and drawing separately from control and rider handling.
        while(performance.now()-t0<15000){
          const now=await new Promise(resolve=>requestAnimationFrame(resolve))
          gaps.push(now-last)
          b.z-=Math.max(0,now-last)*.018;last=now
          let j=Math.floor((b.z+132)/288),edge=roads.edge(0,j,false)
          if(b.z<edge.offset)edge=roads.edge(0,j-1,false)
          else if((b.z-edge.offset)*edge.scale>=96)edge=roads.edge(0,j+1,false)
          const f=(b.z-edge.offset)*edge.scale,i=Math.min(95,Math.max(0,Math.floor(f)))
          const [x,z]=edge.points[i],[u,v]=edge.points[i+1]
          b.x=x+(u-x)*(f-i);b.yaw=Math.atan2(u-x,v-z)
        }
        gaps.sort((a,b)=>a-b)
        const per=k=>gaps[Math.floor(gaps.length*k)]
        return {z:b.z,frames:gaps.length,p50:per(.5),p95:per(.95),p99:per(.99),...app.land.stats(),...app.renderer.info.memory,heap:performance.memory?.usedJSHeapSize}
      })
      runs.push({...result,seconds:(Date.now()-start)/1000})
      await writeFile(dir+'/soak.json',JSON.stringify(runs,null,2))
    }
    console.log('last window',runs.at(-1));return
  }
  if(action==='extreme'){
    const coords=await page.evaluate(async()=>{
      const {app,b,s,persist,user}=rideQA
      const {createRoads}=await import('./web/landscape.js')
      const road=createRoads(247,2).edge(145833,-145833,false)
      const [x,z]=road.points[43]
      Object.assign(b,{x,z,height:undefined,surfaceId:'road'})
      app.refresh(b,s)
      user.cash=0
      await persist()
      return [x,z]
    })
    await page.reload({waitUntil:'domcontentloaded'});await click('start');await delay(300)
    const after=await state()
    assert.deepEqual(after.bike,coords);assert.equal(after.cash,0)
    await snap('extreme');console.log('recovered',after)
    return
  }
  if(action==='profile'){await measure();return}
  if(action==='turntable'||action==='studio'){
    const frames=await page.evaluate(async spin=>{
      const T=await import('./web/vendor/three.module.js')
      const {app}=rideQA,{renderer,model,kit}=app
      const stage=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,.02,50)
      const {bike,rider,pose}=model,frames={}
      const lamp=new T.DirectionalLight(0xffe4c4,4.1)
      stage.background=new T.Color(0x53666b);stage.environment=app.scene.environment
      stage.add(bike,rider,lamp,new T.HemisphereLight(0xffefd8,0x819197,1.86))
      stage.environmentIntensity=1.3
      bike.position.set(0,0,0);bike.rotation.set(0,0,0)
      rider.position.set(0,0,0);rider.rotation.set(0,0,0)
      renderer.setPixelRatio(1);renderer.setSize(896,720,false)
      function shot(id,a,e=0,opt={},size=1.13){
        pose(opt);kit.update(3)
        cam.left=-size*896/720;cam.right=-cam.left;cam.top=size;cam.bottom=-size
        cam.updateProjectionMatrix()
        cam.up.set(0,e>1.55?0:1,e>1.55?-1:0)
        const y=id==='portrait'?1.60:.92
        cam.position.set(6*Math.sin(a)*Math.cos(e),y+6*Math.sin(e),6*Math.cos(a)*Math.cos(e))
        cam.lookAt(0,y,0)
        lamp.position.set(4*Math.cos(a*.9),4,-5*Math.sin(a*.9+1.5))
        renderer.render(stage,cam)
        frames[id]=renderer.domElement.toDataURL('image/jpeg',.91).split(',')[1]
      }
      const pi=Math.PI
      for(const [id,a] of [['left',-pi/2],['right',pi/2],['front',pi],['rear',0],['quarter',-.78]])shot(id,a)
      shot('top',0,pi/2)
      shot('lock-left',-2.27,.21,{steer:1})
      shot('lock-right',2.27,.21,{steer:-1,bootSide:1})
      bike.visible=false
      shot('portrait',-2.92,.02,{walking:true,playing:true},.24)
      bike.visible=true;rider.visible=false
      shot('stand',-.86,.26,{walking:true})
      rider.visible=true
      if(spin)for(let i=0;i<96;i++)shot('spin'+String(i).padStart(3,'0'),i*pi/48,.145,{time:i/24})
      return frames
    },action==='turntable')
    for(const [id,data] of Object.entries(frames))await writeFile(dir+'/'+id+'.jpg',Buffer.from(data,'base64'))
    return
  }
  if(action==='views'){
    for(const [label,a] of [['left',-1.57],['right',1.57],['front',Math.PI],['rear',0],['three-quarter',2.22]]){
      await page.evaluate(a=>{rideQA.s.orbit=a},a);await snap(label)
    }
    for(const hour of [12,17.78,19.5]){
      await page.evaluate(hour=>{rideQA.user.hour=hour},hour);await snap('light-'+hour)
    }
    return
  }
  if(action==='controls'){
    const input=await page.createCDPSession()
    const pads=await page.evaluate(()=>Object.fromEntries(Array.from(document.querySelectorAll('[data-key]'),el=>{
      const r=el.getBoundingClientRect()
      return [el.dataset.key,{x:r.x+r.width/2,y:r.y+r.height/2}]
    })))
    const rail=await page.$eval('#steer',el=>el.getBoundingClientRect().toJSON())
    pads.KeyA={x:rail.x+.14*rail.width,y:rail.y+rail.height*.5}
    pads.KeyD={x:rail.x+.86*rail.width,y:pads.KeyA.y}
    const touch=(type,...keys)=>input.send('Input.dispatchTouchEvent',{type,touchPoints:keys.map((k,id)=>({...pads[k],id}))})
    await touch('touchStart','KeyA','KeyW');await delay(220)
    await touch('touchMove','KeyD','KeyW');await delay(120)
    assert.ok(await page.evaluate(()=>rideQA.b.speed>0))
    await touch('touchCancel')
    await touch('touchStart','Space');await delay(1150);await touch('touchEnd')
    assert.equal(await page.evaluate(()=>rideQA.b.speed),0)
    await click('mount')
    await page.waitForFunction(()=>rideQA.s.change==null)
    await click('music')
    for(const progress of [.18,.48,.68,.83]){
      await page.waitForFunction(t=>rideQA.s.unpack>=t,{},progress)
      await snap('unpack-'+progress)
    }
    await click('picks')
    const targets=await page.$$('.string')
    for(const target of targets)await target.tap()
    await snap('notes')
    assert.equal((await state()).gigs,0)
    await click('pack');await page.waitForSelector('body[data-mode=roam]');await click('pause')
    await click('settings');await click('muted');await click('leftHand');await click('reduced')
    await click('done')
    await page.setViewport({width:844,height:390,hasTouch:true,isMobile:true,deviceScaleFactor:1})
    await delay(400);await snap('rotate')
    await page.evaluate(()=>{const {user}=rideQA;if(!user.leftHand||!user.muted||!user.reduced)throw Error('preferences')})
    return
  }
  if(action==='resilience'){
    await page.evaluate(()=>{
      const gl=document.querySelector('#scene').getContext('webgl2')
      const ext=gl.getExtension('WEBGL_lose_context')
      ext.loseContext()
      setTimeout(()=>ext.restoreContext(),750)
    })
    await delay(2450);await snap('restored')
    assert.ok(await page.evaluate(()=>!rideQA.app.renderer.getContext().isContextLost()))
    await key('e');assert.equal((await state()).walking,true)
    return
  }
  if(action==='landmarks'){
    for(const [name,x,z,yaw,hour,fov] of [
      ['beacon',1382,12,Math.PI/2,17.6,52],
      ['forest',-101,-850,1.11,13,42],
      ['lake',296,-333,-2.39,17.7,28],
      ['town',-846.61,-67.159,.168,17.85,57],
      ['plateau',-1735,-43,-1.08,16,53]
    ]){
      await page.evaluate(({x,z,yaw,hour,fov})=>{
        const {user,w,app,s,mode}=rideQA
        Object.assign(w,{x,z,yaw,height:undefined,surfaceId:'ground'})
        Object.assign(user,{hour,weather:'clear'})
        Object.assign(s,{walking:true,zoom:fov})
        app.refresh(w,s)
        mode('roam');document.querySelector('#photo').click()
        s.tilt=fov===52?.14:fov===53?.22:fov===28?-.067:fov===57?.071:-.045
      },{x,z,yaw,hour,fov})
      await delay(950);await snap(name)
      if(name==='lake'){
        await click('shutter');await page.waitForSelector('#download[href]')
        const url=await page.evaluate(async()=>{
          const blob=await rideQA.photo(rideQA.user.shots.at(-1).id)
          const reader=new FileReader()
          return new Promise(resolve=>{reader.onload=()=>resolve(reader.result);reader.readAsDataURL(blob)})
        })
        await writeFile(dir+'/ferry.jpg',Buffer.from(url.split(',')[1],'base64'))
        await click('close')
      }
    }
    return
  }
  if(action==='regions'){
    const spots=await page.evaluate(()=>{
      const {land}=rideQA.app,points={}
      for(let z=0;z>=-40000;z-=288)for(let x=-4;x<=4;x++){
        const a=x*288,k=land.region(a,z)
        if(!points[k])points[k]=[a,z]
      }
      return points
    })
    console.log('Region samples',spots)
    for(const [name,[x,z]] of Object.entries(spots)){
      await page.evaluate(({x,z})=>{
        const {b,app}=rideQA
        Object.assign(b,{x,z});app.refresh(b,rideQA.s)
        const roads=app.land.nearbyPaths().flat()
        const nearest=roads.sort(([a,b],[c,d])=>Math.hypot(a-x,b-z)-Math.hypot(c-x,d-z))[0]
        if(nearest)[b.x,b.z]=nearest
      },{x,z})
      await delay(800);await snap(name)
    }
    return
  }
  // Replay exact fixed steps against the running input handlers and scene.
  // Real rendered sample timings are measured separately.
  await page.evaluate(()=>{
    const {physics,b,hud}=rideQA
    function loop(code,n){
      dispatchEvent(new KeyboardEvent('keydown',{code}))
      for(let i=0;i<n;i++)physics(1/120)
      dispatchEvent(new KeyboardEvent('keyup',{code}))
    }
    loop('KeyW',390);loop('Space',490);hud()
    if(b.speed!==0)throw Error('Failed to stop')
  })
  console.log('braking',await state())
  await snap('arrival')
  if(mobile)await click('mount');else await key('e')
  assert.ok((await state()).walking)
  await delay(430);await snap('transfer')
  await delay(820);await snap('parked')
  if(action==='hike'){
    const reach=async target=>page.evaluate(target=>{
      const {w,app,physics,hud}=rideQA
      const k=app.land.stops().find(t=>t.id===rideQA.user.generator+':1:247:0:0')
      const [x,z]=typeof target==='number'?[k.x+target*Math.sin(k.yaw),k.z+target*Math.cos(k.yaw)]:target
      function hold(code,n){
        dispatchEvent(new KeyboardEvent('keydown',{code}))
        for(let i=0;i<n;i++)physics(1/120)
        dispatchEvent(new KeyboardEvent('keyup',{code}))
      }
      let a=Math.atan2(w.x-x,w.z-z)-w.yaw
      a=Math.atan2(Math.sin(a),Math.cos(a))
      hold(a>0?'KeyA':'KeyD',Math.round(Math.abs(a)*120/2.24))
      hold('KeyW',Math.round(Math.hypot(x-w.x,z-w.z)*120/2.15))
      if(Math.hypot(x-w.x,z-w.z)>.15)throw Error('Path blocked '+JSON.stringify({x,z,w}))
      hud()
    },target)
    const start=await state()
    await reach(.44);await reach(-5.1);await delay(620);await snap('inside')
    await click('photo');await click('shutter');await page.waitForSelector('#download[href]')
    const jpg=await page.evaluate(async()=>{
      const blob=await rideQA.photo(rideQA.user.shots[0].id)
      return new Promise(resolve=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.readAsDataURL(blob)})
    })
    await writeFile(dir+'/original.jpg',Buffer.from(jpg,'base64'))
    await click('close')
    await reach(.44);await reach(start.foot);await key('e');await delay(1330)
    const end=await state()
    assert.deepEqual(end.bike,start.bike)
    assert.equal(end.walking,false);assert.equal(end.cash,start.cash);assert.equal(end.gigs,0)
    await snap('back');console.log('walked back',end)
    return
  }
  await click('visit')
  await snap('counter')
  await click('work')
  await delay(1000);await snap('laptop')
  if(action==='day')await delay(28950)
  await click('finish')
  const work=await state()
  console.log('after work',work)
  assert.ok(work.cash>18000)
  await click('photo');await click('lighter');await click('zoom')
  await snap('finder')
  await click('shutter')
  await page.waitForSelector('#download[href]')
  await snap('review')
  if(action==='storage'){
    const check=await page.evaluate(async()=>{
      const {user,log,photo,access,persist}=rideQA
      const {restore,archive}=await import('./web/archive.js')
      const {mapKey,tripKey,frameKey,reconcile}=await import('./web/journal.js')
      await persist()
      const blob=await archive(user,access,log,photo)
      const json=JSON.parse(await blob.text())
      const temp=mapKey(user)+':400:400'
      const a=new Uint8Array(128);a[0]=32
      const b=new Uint8Array(128);b[0]=2
      await Promise.all([access(temp,a),access(temp,b)])
      if((await access(temp))[0]!==34)throw Error('Map bit lost')
      const id=user.shots[0].id
      const cross='infinite-ride:3:ghats-2-1-42:image:'+id
      await access(cross,'untouched')
      const {user:restored,active}=await restore(blob,access)
      if(!active||await access(temp)||!await access(tripKey(user)+':backup'))throw Error('Replace failed')
      if((await access(cross))!=='untouched'||!(await access(frameKey(user,id)) instanceof Blob))throw Error('Image scope')
      const fresh=await reconcile(user,access)
      if(fresh.revision!==restored.revision)throw Error('Revision lost')
      const invalid=async value=>{try{await restore(new Blob([JSON.stringify(value)]),access)}catch{return true}return false}
      if(!await invalid({...json,images:[[id,'/9j/']]}))throw Error('Bad image accepted')
      if(!await invalid({...json,pages:[json.pages[0],json.pages[0]]}))throw Error('Duplicate map page')
      Object.assign(user,fresh)
      return {bytes:blob.size,pages:json.pages.length,images:json.images.length}
    })
    console.log('archive verified',check)
    return
  }
  await click('close');await click('visit');await click('offer');await click('sell');console.log('sold',await state());await snap('sale')
  assert.ok(Math.abs((await state()).cash-work.cash-250)<.001)
  await click('close');await click('visit');await click('offer')
  assert.equal(await page.$('#sell'),null)
  await click('close');await click('visit');await click('gigHere')
  if(action==='day')await page.evaluate(()=>{rideQA.user.hour=18.42})
  await page.waitForSelector('#guitar:not([hidden])');await snap('performance')
  for(let i=0;i<4;i++){await click(i%2?'up':'down');await delay(230)}
  const paid=await state()
  assert.equal(paid.gigs,1);assert.ok(Math.abs(paid.cash-work.cash-600)<.001)
  await click('pack');await page.waitForSelector('body[data-mode=roam]');await click('visit');await click('sip')
  await page.waitForSelector('body[data-mode=roam]')
  await click('map');await snap('map');await click('close')
  const done=await state()
  console.log('after coffee',done)
  await page.evaluate(async()=>{await rideQA.persist();await rideQA.log.flush(true)})
  await page.reload({waitUntil:'domcontentloaded'})
  await page.waitForSelector('#start:enabled')
  await click('start');await delay(300)
  const reloaded=await state()
  assert.deepEqual(reloaded,done)
  await click('visit');await snap('return');await click('close')
  await page.evaluate(()=>{
    const {app,w}=rideQA,place=app.land.stops().find(t=>Math.hypot(t.x-w.x,t.z-w.z)<12)
    w.yaw=place.yaw
    w.x=place.x-4.6*Math.sin(w.yaw);w.z=place.z-4.6*Math.cos(w.yaw)
  })
  await delay(620);await snap('wall')
  await page.evaluate(()=>{
    const {app,w}=rideQA,place=app.land.stops().find(t=>t.kind==='lodge')
    if(!place)throw Error('No nearby lodge')
    Object.assign(w,{x:place.x,z:place.z,yaw:place.yaw})
    rideQA.hud()
  })
  await click('visit');await click('sleep');await page.waitForSelector('body[data-mode=roam]')
  const final=await state()
  console.log('after lodge',final)
  assert.ok(Math.abs(final.cash-work.cash+60)<.001)
  await click('pause');await click('recover');assert.equal((await state()).walking,false)
  if(action==='day')await measure()
  await writeFile(dir+'/day.json',JSON.stringify({work,paid,done,reloaded,final},null,2))
}
