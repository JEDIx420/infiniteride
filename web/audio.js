// Source loops are original rendered effects. All guitar notes are player inputs.
export class Soundscape {
  constructor() {
    this.voices = []
    this.loops = {}
  }
  start(muted) {
    if (this.ctx) {
      this.ctx.resume().catch(() => {})
      return
    }
    if (!window.AudioContext) return
    const ctx = this.ctx = new AudioContext()
    this.master = ctx.createGain()
    this.master.gain.value = muted ? 0 : .8
    this.master.connect(ctx.createDynamicsCompressor()).connect(ctx.destination)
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
    const make=fn=>{
      const b=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate),d=b.getChannelData(0)
      for(let i=0;i<d.length;i++)d[i]=fn(i/ctx.sampleRate)
      return this.loop(b)
    }
    this.loops.hiss=make(()=>Math.random()-.5)
    this.loops.rain=make(()=>Math.random()-.5)
    this.loops.intake=make(t=>Math.sin(2*Math.PI*50*t)*Math.exp(-6*(t*50%1)))
    let surge=0
    this.loops.cascade=make(()=>surge=surge*.84+.4*(Math.random()-.5))
    this.loops.fan=make(t=>Math.sin(2*Math.PI*92*t)*(.7+.3*Math.cos(2*Math.PI*4*t)))
    this.samples=[40,45,50,55,59,64].map(m=>this.sample(m))
    this.body=ctx.createBiquadFilter();this.body.type='peaking'
    this.body.frequency.value=193;this.body.gain.value=4;this.body.connect(this.master)
    ctx.resume().catch(() => {})
  }
  loop(buffer) {
    const ctx=this.ctx, src=ctx.createBufferSource(), mix=ctx.createGain()
    src.buffer=buffer; src.loop=true; mix.gain.value=0
    src.connect(mix).connect(this.master); src.start()
    return { gain: mix.gain, pitch: src.playbackRate }
  }
  update(b,riding,muted,{wetness=0,rain=0,cascade=0,volume=.85,stride=0,region,mode,walking,shelter=0,venue,hour=8}={}) {
    if(!this.ctx)return
    const t=this.ctx.currentTime,v=riding?Math.abs(b.speed)/44.45:0
    const fade=(p,x)=>p?.setTargetAtTime(x,t,.075)
    const mix=(name,gain,pitch=1)=>{fade(this.loops[name]?.gain,gain);fade(this.loops[name]?.pitch,pitch)}
    fade(this.master.gain,muted?0:volume)
    const room=['cafe','coffee','lodge'].includes(venue),water=region==='Reservoir'||region==='Laterite coast'
    mix('motor',riding?.29+.16*b.load:0,.55+b.rpm/5100)
    mix('intake',riding?.045+.19*b.load:0,b.rpm/6000)
    mix('wind',.62*v+(water?.15+.05*Math.sin(t):.02)*(1-shelter))
    mix('hiss',v*(.018+.075*wetness+.08*b.slip+(b.asphalt?0:.09)),b.asphalt?.66+.32*v:.22+.22*v)
    mix('valley',(.49-.32*v)*(1-.68*shelter)*(hour<6||hour>19?.39:1),region==='Rain forest'?1.12:1)
    mix('rain',rain*(.079-.045*shelter),shelter?.34:.78)
    mix('cascade',cascade*(.37+.027*Math.sin(t*2.6)),.82+.045*Math.sin(t*.67))
    mix('fan',room?.009+.018*shelter:0,venue==='lodge'?.73:1)
    if(riding&&this.riding&&b.gear!==this.gear)this.effect(b.gear>this.gear?'shift':'down')
    if(walking&&!this.walking){this.effect('stand');this.cool=t+7;this.tick=t+1}
    if(walking&&t<this.cool&&t>this.tick){this.effect('tick');this.tick=t+1+Math.random()*2}
    if(mode==='roam'&&stride&&t>(this.foot||0)){this.effect('step');this.foot=t+.84/Math.abs(stride)}
    this.gear=b.gear;this.walking=walking;this.riding=riding
  }
  sample(midi){
    const ctx=this.ctx
    const pitch=440*2**((midi-69)/12), duration=3.8
    const buffer=ctx.createBuffer(1,Math.ceil(duration*ctx.sampleRate),ctx.sampleRate)
    const samples=buffer.getChannelData(0)
    const period=ctx.sampleRate/pitch+.5, n=Math.floor(period), f=period-n
    const decay=.998-0.003*82/pitch
    let last=0
    for (let i=0;i<=n;i++) samples[i]=last=.47*last+.53*(Math.random()*2-1)
    for (let i=n+1;i<samples.length;i++) {
      const j=i-n
      samples[i]=decay*.5*((1-f)*samples[j+1]+samples[j]+f*samples[j-1])
    }
    return buffer
  }
  damp(string,time){
    const v=this.voices[string]
    if(!v)return
    v.gain.gain.cancelScheduledValues(time)
    v.gain.gain.setTargetAtTime(0,time,.012);v.src.stop(time+.06)
    this.voices[string]=null
  }
  pluck(string,midi,delay=0,power=.9,palm=false){
    const c=this.ctx
    if(!c)return performance.now()/1000+delay
    if(c.state!=='running')c.resume().catch(()=>{})
    const t=c.currentTime+delay,src=c.createBufferSource(),gain=c.createGain()
    this.damp(string,t)
    src.buffer=this.samples[string]
    src.playbackRate.value=2**((midi-[40,45,50,55,59,64][string])/12)
    gain.gain.value=0;gain.gain.setValueAtTime(.29*power,t)
    gain.gain.setTargetAtTime(0,t+.012,palm?.032:.98)
    src.connect(gain).connect(this.body);src.start(t)
    this.voices[string]={gain,src};return t
  }
  effect(name){
    const [hz,length,level]=({step:[155,.1,.065],stand:[610,.11,.11],coffee:[2150,.32,.057],zip:[720,.18,.035],sleep:[240,.4,.03],fuel:[90,.38,.045],tick:[1970,.062,.028],shift:[360,.064,.095],down:[470,.09,.09]})[name]||[]
    if(hz)this.click(hz,length,level)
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
