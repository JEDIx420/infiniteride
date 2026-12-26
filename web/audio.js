// Source loops are original rendered effects. All guitar notes are player inputs.
const open=[40,45,50,55,59,64]
const hz=midi=>440*2**((midi-69)/12)
const clamp=x=>Math.max(0,Math.min(1,x))

function filter(ctx,type,frequency,Q=.7,db=0){
  const node=ctx.createBiquadFilter()
  node.type=type;node.frequency.value=frequency;node.Q.value=Q;node.gain.value=db
  return node
}

// The early reflections are deliberately unequal at each ear. A short diffuse
// tail gives close strings some depth even when the dry signal is mono.
function reflections(ctx){
  const rate=ctx.sampleRate,ir=ctx.createBuffer(2,Math.ceil(rate*.34),rate)
  for(let channel=0;channel<2;channel++){
    const data=ir.getChannelData(channel)
    let state=0
    for(let i=Math.floor(.028*rate);i<data.length;i++){
      state=.65*state+.35*(Math.random()*2-1)
      data[i]=state*.046*Math.sqrt(48000/rate)*Math.exp(-(i/rate-.028)*17)
    }
    for(const [ms,gain] of (channel?[[16,.42],[28,-.31],[37,.22]]:[[12,.4],[23,-.29],[41,.24]]))
      data[Math.round(ms*rate/1000)]+=gain
  }
  const node=ctx.createConvolver()
  node.normalize=false;node.buffer=ir
  return node
}

export class Soundscape {
  constructor() {
    this.voices = open.map(()=>new Set())
    this.loops = {}
  }
  start(muted) {
    if (this.ctx) {
      if(muted)this.master.gain.setTargetAtTime(0,this.ctx.currentTime,.009)
      this.ctx.resume().catch(() => {})
      return
    }
    if (!window.AudioContext) return
    const ctx = this.ctx = new AudioContext({latencyHint:'interactive'})
    this.master = ctx.createGain()
    this.master.gain.value = muted ? 0 : .8
    const compressor=ctx.createDynamicsCompressor()
    compressor.threshold.value=-15;compressor.knee.value=14;compressor.ratio.value=5
    compressor.attack.value=.003;compressor.release.value=.16
    this.master.connect(compressor).connect(ctx.destination)
    for (const name of ['motor','valley']) {
      fetch(new URL('./audio/'+name+'.mp3',import.meta.url))
        .then(r => r.arrayBuffer()).then(b => ctx.decodeAudioData(b))
        .then(buffer => { this.loops[name] = this.loop(buffer) }).catch(() => {})
    }
    const wind = ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate)
    const data = wind.getChannelData(0)
    let last = 0
    for (let i=0; i<data.length; i++) data[i] = last = .962*last + (Math.random()-.5)*.11
    this.loops.wind = this.loop(wind)
    const make=(fn,tone)=>{
      const b=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate),d=b.getChannelData(0)
      for(let i=0;i<d.length;i++)d[i]=fn(i/ctx.sampleRate)
      return this.loop(b,tone)
    }
    this.loops.hiss=make(()=>Math.random()-.5,filter(ctx,'bandpass',1100,.58))
    this.loops.tread=make(()=>Math.random()-.5,filter(ctx,'bandpass',190,1.2))
    this.loops.rain=make(()=>Math.random()-.5)
    // Fifty exhaust pulses at reference speed. Playback at rpm/6000 gives
    // one firing per two crank rotations for the single-cylinder four-stroke.
    this.loops.exhaust=make(t=>{
      const u=(t*50)%1,p=u*2*Math.PI
      return (Math.sin(2*p)+.48*Math.sin(5*p)+.26*(Math.random()-.5))*Math.exp(-7*u)*
        (.89+.11*Math.sin(6*Math.PI*t))-.068
    },filter(ctx,'lowpass',850))
    this.fabric=this.loops.hiss.buffer
    this.teeth=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*.36),ctx.sampleRate)
    const teeth=this.teeth.getChannelData(0)
    for(let i=0;i<teeth.length;i++){
      const u=i/teeth.length,phase=(u*17+u*u*21)%1
      teeth[i]=(Math.random()*2-1)*(.16+.84*Math.exp(-6*phase))
    }
    let surge=0
    this.loops.cascade=make(()=>surge=surge*.84+.4*(Math.random()-.5))
    this.loops.fan=make(t=>Math.sin(2*Math.PI*92*t)*(.7+.3*Math.cos(2*Math.PI*4*t)))
    this.samples=open.map(m=>this.sample(m))
    this.body=filter(ctx,'highpass',65)
    const bridge=this.body.connect(filter(ctx,'peaking',109,1.8,3.2))
      .connect(filter(ctx,'peaking',208,2.5,2.4)).connect(filter(ctx,'peaking',2650,.8,1.7))
    bridge.connect(this.master)
    // Light sympathetic response driven strictly by string vibrations.
    const sympathetic=ctx.createGain()
    sympathetic.gain.value=.085;sympathetic.connect(this.master)
    for(const note of open)bridge.connect(filter(ctx,'bandpass',hz(note),38)).connect(sympathetic)
    const room=ctx.createGain()
    room.gain.value=.052;this.room=room.gain
    bridge.connect(reflections(ctx)).connect(room).connect(this.master)
    ctx.resume().catch(() => {})
  }
  loop(buffer,tone) {
    const ctx=this.ctx, src=ctx.createBufferSource(), mix=ctx.createGain()
    src.buffer=buffer; src.loop=true; mix.gain.value=0
    if(tone)src.connect(tone).connect(mix)
    else src.connect(mix)
    mix.connect(this.master);src.start()
    return { gain:mix.gain, pitch:src.playbackRate, cutoff:tone?.frequency, buffer }
  }
  update(b,riding,muted,{wetness=0,rain=0,cascade=0,volume=.85,stride=0,region,mode,walking,shelter=0,venue,hour=8}={}) {
    if(!this.ctx)return
    const t=this.ctx.currentTime,v=riding?Math.abs(b.speed)/44.45:0
    const fade=(p,x)=>p?.setTargetAtTime(x,t,.075)
    const mix=(name,gain,pitch=1,cutoff)=>{
      const loop=this.loops[name]
      if(!loop)return
      fade(loop.gain,gain);fade(loop.pitch,pitch)
      if(cutoff)fade(loop.cutoff,cutoff)
    }
    this.master.gain.setTargetAtTime(muted?0:volume,t,muted?.009:.075)
    const room=['cafe','coffee','lodge'].includes(venue),water=region==='Reservoir'||region==='Laterite coast'
    const ambience=mode==='guitar'?.38:1
    fade(this.room,room?.23+.08*shelter:.052)
    const load=clamp(b.load),rolling=clamp(v*7)
    const turn=clamp(Math.abs(b.lean)/.7),dirt=b.asphalt?0:1
    const stress=clamp(b.slip+.5*b.brake+.3*turn)
    mix('motor',riding?.255+.145*load:0,.55+b.rpm/5100)
    mix('exhaust',riding?.072+.25*load+.035*v:0,b.rpm/6000,430+1400*load+.09*b.rpm)
    mix('wind',.62*v+ambience*(water?.15+.05*Math.sin(t):.02)*(1-shelter))
    mix('hiss',Math.sqrt(v)*(.032+.145*wetness+.125*stress+.07*dirt),
      .58+.39*v,1060+1720*wetness+1100*v+630*stress)
    mix('tread',rolling*(.042+.32*dirt+.115*stress),.38+.62*v,138+385*v+130*dirt)
    mix('valley',ambience*(.49-.32*v)*(1-.68*shelter)*(hour<6||hour>19?.39:1),region==='Rain forest'?1.12:1)
    mix('rain',ambience*rain*(.079-.045*shelter),shelter?.34:.78)
    mix('cascade',ambience*cascade*(.37+.027*Math.sin(t*2.6)),.82+.045*Math.sin(t*.67))
    mix('fan',room?ambience*(.009+.018*shelter):0,venue==='lodge'?.73:1)
    if(riding&&this.riding){
      if(b.gear!==this.gear)this.effect(b.gear>this.gear?'shift':'down')
      else if(this.load>.6&&load<.22&&b.rpm>4600)this.effect('overrun')
    }
    if(walking&&!this.walking){this.effect('stand');this.cool=t+7;this.tick=t+1}
    if(walking&&t<this.cool&&t>this.tick){this.effect('tick');this.tick=t+1+Math.random()*2}
    if(mode==='roam'&&stride&&t>(this.foot||0)){this.effect('step');this.foot=t+.84/Math.abs(stride)}
    this.gear=b.gear;this.walking=walking;this.riding=riding;this.load=load
  }
  sample(midi){
    const ctx=this.ctx,rate=ctx.sampleRate,pitch=hz(midi)
    const buffer=ctx.createBuffer(1,Math.ceil(4.2*rate),rate)
    const samples=buffer.getChannelData(0)
    const period=rate/pitch,n=Math.floor(period),f=period-n
    // Pluck about a fifth of the speaking length from the bridge. Interfere
    // two copies of the pick noise there to put notches in the overtones.
    const point=.23-.002*(midi-40),offset=Math.round(n*point)
    const pick=new Float32Array(n)
    for(let i=0;i<n;i++)pick[i]=Math.random()-.5
    for(let i=0;i<=n;i++){
      const x=i/period
      const shape=2*(x<point?x/point:(1-x)/(1-point))-1
      samples[i]=.54*shape+.46*(pick[i%n]-pick[(i+offset)%n])
    }
    // Fractional-period Karplus–Strong loop. Symmetric low-pass damping keeps
    // the delay tuned across 44.1/48 kHz and lets high partials die first.
    const decay=Math.exp(-1/(pitch*(1.55-.014*(midi-40))))
    const loss=Math.min(.23,.105*(rate/48000)**2)
    let previous=samples[0]
    for(let i=n+1;i<samples.length;i++){
      const j=i-n,c=samples[j]
      const smooth=c+loss*(samples[j-1]+samples[j+1]-2*c)
      samples[i]=decay*(smooth+f*(previous-smooth))
      previous=smooth
    }
    const tail=Math.ceil(rate*.06)
    for(let i=0;i<tail;i++)samples[samples.length-1-i]*=i/tail
    return buffer
  }
  damp(string,time){
    // A future strum may already have replaced a ringing note. A new stroke
    // or an interruption must silence both, including not-yet-started picks.
    for(const voice of this.voices[string]){
      if(voice.end<=time)continue
      const {gain,src,start}=voice
      gain.cancelScheduledValues(time)
      if(time<=start){
        gain.setValueAtTime(0,time)
        src.stop(time)
      }else{
        gain.setTargetAtTime(0,time,.007)
        src.stop(time+.045)
      }
      voice.end=time
    }
  }
  pluck(string,midi,delay=0,power=.9,palm=false){
    const c=this.ctx
    if(!c)return performance.now()/1000+delay
    if(c.state!=='running')c.resume().catch(()=>{})
    const t=c.currentTime+delay,src=c.createBufferSource(),amp=c.createGain()
    const velocity=clamp(power),ratio=2**((midi-open[string])/12)
    const tone=filter(c,'lowpass',palm?830+1170*velocity:1550+7550*velocity**2)
    this.damp(string,t)
    src.buffer=this.samples[string]
    src.playbackRate.setValueAtTime(ratio*(1+.003*velocity),t)
    src.playbackRate.setTargetAtTime(ratio,t+.002,.021)
    const level=(.17+.008*string)*velocity*(.62+.38*velocity)
    const gain=amp.gain
    gain.value=0;gain.setValueAtTime(0,t)
    gain.linearRampToValueAtTime(level,t+.0014)
    gain.setTargetAtTime(0,t+.012,palm?.029:2.45)
    src.connect(tone).connect(amp).connect(this.body)
    const voices=this.voices[string],voice={gain,src,start:t,end:Infinity}
    voices.add(voice);src.onended=()=>voices.delete(voice)
    src.start(t,.00075*Math.random())
    if(palm)src.stop(t+.21)
    return t
  }
  effect(name){
    const c=this.ctx
    if(!c)return
    const now=c.currentTime
    // Layer filtered noise in short mechanical transients. Reuse the same
    // buffers at different offsets so repeated closures aren't identical.
    const burst=(delay,length,from,to,level,q=.7,teeth=false)=>{
      const src=c.createBufferSource(),amp=c.createGain(),t=now+delay
      const tone=filter(c,'bandpass',from,q)
      // Equalise the bandwidth of each noise gesture. A narrow low thud
      // otherwise disappears under the motor even at full input level.
      const peak=level*Math.min(6,Math.sqrt(4400*Math.max(1,q)/from))
      src.buffer=teeth?this.teeth:this.fabric
      src.playbackRate.value=.95+.1*Math.random()
      tone.frequency.setValueAtTime(from,t)
      tone.frequency.exponentialRampToValueAtTime(to,t+length)
      amp.gain.setValueAtTime(0,t)
      amp.gain.linearRampToValueAtTime(peak,t+Math.min(length*.2,q>1?.002:.016))
      if(q<=1)amp.gain.linearRampToValueAtTime(.63*peak,t+.7*length)
      amp.gain.exponentialRampToValueAtTime(.0001,t+length)
      src.connect(tone).connect(amp).connect(this.master)
      src.start(t,teeth?0:.45*Math.random());src.stop(t+length+.005)
    }
    switch(name){
      case 'buckle':
        burst(0,.055,3650,2750,.28,3);burst(.021,.066,1300,1150,.39,4);break
      case 'strap':
        burst(0,.32,510,1830,.22);burst(.083,.21,2510,420,.11);break
      case 'zip':
        burst(0,.26,650,3900,.18);burst(.022,.3,1470,4900,.25,.68,true)
        burst(.239,.06,3020,2230,.23,3);break
      case 'case':
        burst(0,.23,228,138,.85,2);burst(.029,.25,1090,330,.19);break
      case 'stand':
        burst(0,.082,1690,980,.31,3);burst(.074,.16,292,147,.7,2);break
      case 'step':
        burst(0,.15,196,123,.37,1.3);burst(.023,.13,1560,790,.049);break
      case 'shift':
      case 'down':
        burst(0,.055,1510,1080,.25,2)
        burst(.014,.124,name==='down'?352:231,125,.8,1.6);break
      case 'overrun':
        burst(0,.14,258,102,.42,1.3);burst(.054,.083,165,88,.31,1.6);break
      default:{
        const args={coffee:[2150,.32,.057],sleep:[240,.4,.03],fuel:[90,.38,.045],tick:[1970,.062,.028]}[name]
        if(args)this.click(...args)
      }
    }
  }
  click(hz=1450,length=.08,level=.13) {
    if (!this.ctx) return
    const ctx=this.ctx, osc=ctx.createOscillator(), gain=ctx.createGain(), t=ctx.currentTime
    osc.frequency.setValueAtTime(hz,t)
    osc.frequency.exponentialRampToValueAtTime(hz*.24,t+length)
    gain.gain.setValueAtTime(level,t)
    gain.gain.exponentialRampToValueAtTime(.0001,t+length)
    osc.connect(gain).connect(this.master); osc.start(t); osc.stop(t+length+.01)
  }
}
