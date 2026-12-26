import {writeFile} from 'node:fs/promises'

export async function exercise({page,snap,action,dir,assert,host,mobile}){
  const kit=await page.evaluate(async()=>{
    const {kit}=rideQA.app
    return {ok:await kit.ready,skin:kit.skin,error:kit.error,clips:kit.clips}
  })
  console.log('model',kit)
  assert.ok(kit.ok&&kit.skin&&kit.clips.length>=12)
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
  if(action==='profile'){await measure();return}
  if(action==='views'){
    for(const [label,a] of [['left',-1.57],['right',1.57],['front',Math.PI],['rear',0],['three-quarter',2.22]]){
      await page.evaluate(a=>{rideQA.s.orbit=a},a);await snap(label)
    }
    for(const hour of [12,17.78,19.5]){
      await page.evaluate(hour=>{rideQA.user.hour=hour},hour);await snap('light-'+hour)
    }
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
    await key('e');assert.equal((await state()).walking,true)
    return
  }
  if(action==='landmarks'){
    for(const [name,x,z,yaw,hour,fov] of [
      ['beacon',1382,12,Math.PI/2,17.6,52],
      ['forest',-101,-850,1.11,13,42],
      ['lake',296,-333,-2.39,17.7,28],
      ['town',-855,-32,0,16,41],
      ['plateau',-1724,-20,0,16,46]
    ]){
      await page.evaluate(({x,z,yaw,hour,fov})=>{
        const {user,w,app,s,mode}=rideQA
        Object.assign(w,{x,z,yaw,height:undefined,surfaceId:'ground'})
        Object.assign(user,{hour,weather:'clear'})
        Object.assign(s,{walking:true,zoom:fov})
        app.refresh(w,s)
        mode('camera')
        s.tilt=fov===52?.14:fov===28?-.16:-.045
      },{x,z,yaw,hour,fov})
      await delay(950);await snap(name)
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
  await delay(600);await snap('performance')
  for(let i=0;i<4;i++){await click(i%2?'up':'down');await delay(230)}
  const paid=await state()
  assert.equal(paid.gigs,1);assert.ok(Math.abs(paid.cash-work.cash-600)<.001)
  await click('pack');await click('visit');await click('sip')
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
