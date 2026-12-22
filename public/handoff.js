import {scheduleBells} from './bells.js?v=14'
import {speaker} from './phone-audio.js?v=16'

// Decode during join, once per audio context. Native media remains
// available when a phone cannot open or resume its Web Audio context.
const recordings=new WeakMap()
export async function prepareCarol(ctx,url){
 if(!ctx?.decodeAudioData||recordings.has(ctx))return
 recordings.set(ctx,null)
 try{
   const response=await fetch(url)
   if(!response.ok)throw Error('Audio unavailable')
   const buffer=await ctx.decodeAudioData(await response.arrayBuffer())
   if(!buffer||buffer.duration<15.9)throw Error('Incomplete recording')
   recordings.set(ctx,buffer)
 }catch{recordings.delete(ctx)}
}

// Estimate which sample is reaching the speaker right now. The renderer
// usually runs ahead of the output device by several audio blocks.
export function audibleTime(ctx){
 const now=ctx.currentTime
 const stamp=ctx.getOutputTimestamp?.()
 if(stamp?.performanceTime>0&&stamp.contextTime>0){
   const age=(performance.now()-stamp.performanceTime)/1000
   const at=stamp.contextTime+age
   if(age>=0&&age<.25&&at<=now&&now-at<.4)return at
 }
 return now-Math.min(.3,Math.max(0,(ctx.baseLatency||0)+(ctx.outputLatency||0)))
}

// Short sine shoulders sit inside the assigned interval. Keep full
// volume for most of even a very short pass, with true silence in gaps.
export function envelope(pass){
 const points=[]
 for(let i=0;i<pass.length;i+=2){
   const a=pass[i],b=pass[i+1],edge=Math.min(32,(b-a)*.23)
   for(let j=0;j<=8;j++)points.push([a+edge*j/8,Math.sin(j*Math.PI/16)])
   for(let j=8;j>=0;j--)points.push([b-edge*j/8,Math.sin(j*Math.PI/16)])
 }
 return points
}

export function levelAt(points,ms){
 let before
 for(const p of points){
   if(ms<p[0])return before?before[1]+(p[1]-before[1])*(ms-before[0])/(p[0]-before[0]):0
   before=p
 }
 return 0
}

// A single playing source keeps its position across handoffs. Schedule
// gain on the audio thread so a busy canvas or delayed poll cannot miss
// an edge. Only reprogram it if the conductor changes this phone's pass.
export function flightAudio(ctx,elapsed,initial){
 const start=audibleTime(ctx)-elapsed()/1000
 const gate=ctx.createGain(),gain=gate.gain
 gain.value=0
 let key,points=[],stopped=false,stopSource
 function route(pass=[]){
   const next=pass.join(',')
   if(stopped||key===next)return
   key=next
   const now=ctx.currentTime,ms=(now-start)*1000
   const held=levelAt(points,ms)
   points=envelope(pass)
   gain.cancelScheduledValues(now)
   gain.setValueAtTime(held,now)
   // For a live reassignment ease from the current level, without a
   // discontinuity or restarting the song. Keep future edges intact.
   const boundary=points.find(([at])=>at>ms)?.[0]??Infinity
   const ease=Math.min(16,boundary-ms)
   gain.linearRampToValueAtTime(levelAt(points,ms+ease),now+ease/1000)
   for(const [at,volume] of points)if(at>ms+ease)
     gain.linearRampToValueAtTime(volume,start+at/1000)
 }
 try{
   route(initial)
   const buffer=recordings.get(ctx)
   if(buffer){
     const source=ctx.createBufferSource()
     source.buffer=buffer
     source.connect(gate);gate.connect(ctx.destination)
     const when=Math.max(start,ctx.currentTime)
     source.start(when,Math.max(0,when-start))
     stopSource=()=>{source.stop();source.disconnect()}
   }else{
     gate.connect(speaker(ctx))
     stopSource=scheduleBells(ctx,start,0,1,gate)
   }
 }catch(error){gate.disconnect();throw error}
 return {route,stop(){
   if(stopped)return
   stopped=true
   gate.disconnect()
   stopSource()
 }}
}
