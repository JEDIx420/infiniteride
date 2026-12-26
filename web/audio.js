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
    ctx.resume().catch(() => {})
  }
  loop(buffer) {
    const ctx=this.ctx, src=ctx.createBufferSource(), mix=ctx.createGain()
    src.buffer=buffer; src.loop=true; mix.gain.value=0
    src.connect(mix).connect(this.master); src.start()
    return { gain: mix.gain, pitch: src.playbackRate }
  }
  update(bike, riding, muted) {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    const fade = (param, value) => param?.setTargetAtTime(value, t, .07)
    const v = Math.abs(bike.speed)/44.45
    fade(this.master.gain,muted ? 0 : .82)
    fade(this.loops.motor?.gain, riding ? .29 + bike.throttle*.24 : 0)
    fade(this.loops.motor?.pitch, .58 + bike.rpm/4850)
    fade(this.loops.valley?.gain,riding ? .35-.28*v : .53)
    fade(this.loops.wind?.gain, riding ? .58*v : 0)
  }
  // A short excitation is recirculated through a damped delay to produce one pluck.
  pluck(string, midi, delay = 0, power = .9) {
    const ctx=this.ctx
    if (!ctx) return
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
    const start=ctx.currentTime+delay, src=ctx.createBufferSource(), voice=ctx.createGain()
    if (this.voices[string]) this.voices[string].gain.setTargetAtTime(0,start,.025)
    this.voices[string]=voice
    src.buffer=buffer
    voice.gain.setValueAtTime(.33*power,start)
    voice.gain.exponentialRampToValueAtTime(.0001,start+duration)
    src.connect(voice).connect(this.master); src.start(start)
  }
  click() {
    if (!this.ctx) return
    const ctx=this.ctx, osc=ctx.createOscillator(), gain=ctx.createGain(), t=ctx.currentTime
    osc.frequency.setValueAtTime(1450,t)
    osc.frequency.exponentialRampToValueAtTime(100,t+.067)
    gain.gain.setValueAtTime(.13,t)
    gain.gain.exponentialRampToValueAtTime(.0001,t+.08)
    osc.connect(gain).connect(this.master); osc.start(t); osc.stop(t+.09)
  }
}
