// A C major pentatonic scale across the room. Fill unused pitches after
// the first three octaves, keeping the first 49 keys distinct.
const names=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B']
const colors=['#ff909a','#ff9e78','#ffc16c','#ffe070','#faec80','#b4ed87','#71eac5','#71e3ff','#7eb6ff','#b9a2ff','#db9bff','#ff92d7']
export const pitches=Array.from({length:49},(_,i)=>48+i)
const scale=[60,62,64,67,69,72,74,76,79,81,84,86,88,91,93,96,48,50,52,55,57]
const order=[...scale,...pitches.filter(m=>!scale.includes(m))]
export const defaultPitch=index=>order[index%order.length]
export const pitchName=m=>names[m%12]+(Math.floor(m/12)-1)
export const pitchColor=m=>colors[m%12]

export function pianoHit(point,ids,pins,width,height,boxes=true){
 let best=null,score=Infinity
 for(const id of ids){
   const box=pins.get(id)
   if(!box)continue
   const dx=(point.x-box.x)*width,dy=(point.y-box.y)*height
   const w=box.w*width,h=box.h*height
   const distance=Math.hypot(dx,dy)
   let rank
   if(boxes&&w&&h&&Math.abs(dx)<=w/2&&Math.abs(dy)<=h/2)rank=distance
   else if(distance<=24||((!boxes||!w||!h)&&Math.abs(dx)<=32&&Math.abs(dy)<=16))rank=10000+distance
   else if(boxes&&w&&h&&Math.abs(dx)<32&&dy< -h/2&&dy>=-h/2-22)rank=20000+distance
   else continue
   if(rank<score){best=id;score=rank}
 }
 return best
}

// A soft mallet attack, a tuned body and two short bright partials.
// Each participant owns its audio context. The conductor stays silent.
export function chime(ctx,midi,output=ctx.destination){
 const t=ctx.currentTime,root=440*2**((midi-69)/12),voices=[]
 for(const [ratio,level,tail] of [[1,.23,1.12],[2,root<400?.105:.076,.66],[3.01,.043,.38],[4.02,.018,.2]]){
   if(root*ratio>8800)continue
   const osc=ctx.createOscillator(),env=ctx.createGain()
   osc.frequency.value=root*ratio
   osc.connect(env);env.connect(output)
   env.gain.setValueAtTime(.0001,t)
   env.gain.linearRampToValueAtTime(level,t+.009)
   env.gain.exponentialRampToValueAtTime(level*.33,t+tail*.27)
   env.gain.exponentialRampToValueAtTime(.0001,t+tail)
   osc.onended=()=>{osc.disconnect();env.disconnect()}
   osc.start(t);osc.stop(t+tail+.03)
   voices.push([osc,env])
 }
 return ()=>{
   const at=ctx.currentTime
   for(const [osc,env] of voices){
     env.gain.cancelScheduledValues(at)
     env.gain.setTargetAtTime(.0001,at,.01)
     osc.stop(at+.045)
   }
 }
}

// Poll replies overlap. Deduplicate by event ID and preserve the spacing
// between consecutive strikes that arrived together on a slow connection.
export function noteInbox(play){
 const seen=new Set(),pending=new Set()
 let next=0
 return {
   receive(notes,rev,now){
     if(!Array.isArray(notes))return
     const fresh=notes.filter(n=>n.rev===rev&&n.at>now-1450&&n.at<=now+400&&pitches.includes(n.midi)&&!seen.has(n.key))
       .sort((a,b)=>a.at-b.at)
     let previous
     for(const n of fresh){
       if(seen.has(n.key))continue
       seen.add(n.key)
       if(seen.size>50)seen.delete(seen.values().next().value)
       const t=performance.now()
       if(previous!==undefined)next+=Math.max(0,Math.min(240,n.at-previous)-68)
       next=Math.max(next,t)
       previous=n.at
       if(next-t>650)continue
       const timer=setTimeout(()=>{pending.delete(timer);play(n.midi)},next-t)
       pending.add(timer);next+=68
     }
   },
   stop(){
     for(const timer of pending)clearTimeout(timer)
     pending.clear();next=0
   }
 }
}
