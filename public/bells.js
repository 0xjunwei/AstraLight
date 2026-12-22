// Jingle Bells, 120 bpm. Each character is an eighth note. The lower line
// alternates a soft bass with answering chimes under the main melody.
const melody = [
  'EEe-EEe-', 'EGCDe---', 'FFFFFEEE', 'EDDED-G-',
  'EEe-EEe-', 'EGCDe---', 'FFFFFEEE', 'GGFDC---'
]
const bass = ['CGAG', 'CGEG', 'FCCG', 'GDBG', 'CGAG', 'CGEG', 'FACG', 'GDCG']
const answer = ['EGCG', 'EGCE', 'ACGE', 'BFDG', 'EGCG', 'EGCE', 'ACGE', 'BFEG']
const pitch = { C:0, D:2, E:4, e:4, F:5, G:7, A:9, B:11 }
const notes = []
for (let bar=0; bar<8; bar++) {
  for (let i=0; i<8; i++) {
    const n = melody[bar][i], tick = 8*bar + i
    if (n!=='-') notes.push([tick, pitch[n], i%2 ? .252 : n==='e' ? .33 : .307])
    if (!(i%2)) {
      const low = pitch[bass[bar][i/2]]
      notes.push([tick, low >= 7 ? low-24 : low-12, i%4 ? .106 : .145, true])
      notes.push([tick+1, pitch[answer[bar][i/2]]-12, .092, true])
    }
  }
}
// The final C rings across the whole room, followed by a higher chord.
notes.push([60,4,.115], [60,7,.105], [62,7,.11], [62,12,.156])

// The same moving lead drives the phone's brightness and the bell dynamics.
export function leadAt(beat,parts=1) {
  const end = Math.min(parts,8)-1
  if (end<=0) return 0
  return end-Math.abs(end-(beat%(2*end)))
}

const samples = new WeakMap()
function makeTone(ctx, soft) {
  const rate=24000, length=rate*2
  const buffer=ctx.createBuffer(1,length,rate)
  const out=buffer.getChannelData(0), root=soft ? 261.625565 : 523.251131
  // Twin resonances beat gently. Higher, slightly inharmonic partials
  // disappear much faster than the tuned body of the bell.
  const harmonics=soft
    ? [[1,.60,4.2],[2,.27,6.1],[3,.09,9],[4.003,.04,14]]
    : [[1,.50,3.3],[1.0028,.15,4.4],[2.004,.18,6.6],[2.738,.095,12],[4.12,.055,18],[6.78,.02,44]]
  for(const [ratio,level,decay] of harmonics) {
    const phase=2*Math.PI*root*ratio/rate, fall=Math.exp(-decay/rate)
    let amplitude=level
    for(let i=0; i<length; i++,amplitude*=fall) out[i]+=amplitude*Math.sin(i*phase)
  }
  const attack=soft ? 260 : 86
  for(let i=0; i<attack; i++) out[i]*=i/attack
  for(let i=1; i<=240; i++) out[length-i]*=i/240
  return buffer
}

export function scheduleBells(ctx,when,part=0,parts=1,output=ctx.destination) {
  if (!Number.isFinite(when) || when+16<=ctx.currentTime || ctx.state==='closed') return ()=>{}
  let tones=samples.get(ctx)
  if(!tones) {
    tones=[makeTone(ctx,false), makeTone(ctx,true)]
    samples.set(ctx,tones)
  }
  const bus=ctx.createGain(), voices=new Set()
  const now=ctx.currentTime, end=when+16
  bus.connect(output)
  bus.gain.setValueAtTime(1, Math.max(now,end-.12))
  bus.gain.linearRampToValueAtTime(0,end)
  for(const [tick,note,level,soft=false] of notes) {
    const time=when+tick*.25, beat=tick>>1
    if(time<now-.06) continue
    const all=beat>=30, lead=leadAt(beat,parts)===part
    const weight=parts<=1 ? 1 : all ? .76 : lead ? 1 : soft ? .41 : .25
    const source=ctx.createBufferSource(), gain=ctx.createGain()
    source.buffer=tones[soft ? 1 : 0]
    source.playbackRate.value=2**((note+(soft?12:0))/12)
    gain.gain.value=level*weight
    source.connect(gain)
    gain.connect(bus)
    voices.add(source)
    source.onended=()=>{
      source.disconnect()
      gain.disconnect()
      voices.delete(source)
      if(!voices.size) bus.disconnect()
    }
    source.start(Math.max(now,time))
    source.stop(end)
  }
  if(!voices.size) bus.disconnect()
  let stopped=false
  return ()=>{
    if(stopped || !voices.size) return
    stopped=true
    const t=ctx.currentTime
    if(ctx.state!=='running' || t>=end) {
      bus.disconnect()
      for(const source of voices) source.stop()
      return
    }
    const volume=bus.gain.value
    bus.gain.cancelScheduledValues(t)
    bus.gain.setValueAtTime(volume,t)
    bus.gain.linearRampToValueAtTime(0,t+.018)
    for(const source of voices) source.stop(t+.02)
  }
}
