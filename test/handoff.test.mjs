import {test} from 'node:test'
import assert from 'node:assert/strict'
import {audibleTime,envelope,levelAt,flightAudio,prepareCarol} from '../public/handoff.js'
import {arrange} from '../public/conduct.js'
import {flightPlan} from '../public/flight.js'

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' != '+b)
function phone(delay){
 const points=[],starts=[]
 const gain={
   setValueAtTime(v,t){points.push([t*1000,v])},
   linearRampToValueAtTime(v,t){points.push([t*1000,v])},
   cancelScheduledValues(t){while(points.at(-1)?.[0]>=t*1000)points.pop()}
 }
 const ctx={currentTime:5,baseLatency:.004,outputLatency:delay-.004,destination:{},
   decodeAudioData:async()=>({duration:16}),
   createGain:()=>({gain,connect(){},disconnect(){ctx.disconnected=true}}),
   createBufferSource:()=>({connect(){},disconnect(){},start:(when,offset)=>starts.push([when,offset]),stop(){ctx.stopped=true}})
 }
 return {ctx,points,starts}
}
const prepare=ctx=>prepareCarol(ctx,'data:audio/mpeg;base64,AQID')
test('fades are confined to each pass including a very narrow display',()=>{
 const points=envelope([100,900,1200,1210])
 for(const t of [-1,0,99,100,900,1100,1200,1210,1300])near(levelAt(points,t),0)
 for(const t of [132,500,868,1205])near(levelAt(points,t),1)
 near(levelAt(points,116),Math.SQRT1_2)
 near(levelAt(points,884),Math.SQRT1_2)
 assert.equal(levelAt([],800),0)
})
test('four independent speaker clocks render the handoffs without timer callbacks',async()=>{
 const phones=[500,2000,500,500].map((aspect,i)=>({id:i+1,aspect}))
 for(const gap of ['touch',.25]){
   const {tiles}=arrange(phones,new Map(),'row','santa',gap)
   const {passes}=flightPlan(tiles)
   const players=await Promise.all([.015,.088,.025,.164].map(async(delay,i)=>{
     const {ctx,points,starts}=phone(delay)
     await prepare(ctx)
     const pass=passes[i+1],flight=flightAudio(ctx,()=>-2500,pass)
     assert.equal(starts.length,1)
     near(starts[0][0]+delay,7.5)
     const count=points.length
     flight.route([...pass])
     assert.equal(points.length,count)
     return {points,delay,pass}
   }))
   for(let ms=0;ms<16000;ms++){
     let n=0
     for(const {points,delay,pass} of players){
       const v=levelAt(points,7500+ms-delay*1000)
       if(v>1e-6)n++
       if(ms<pass[0]||ms>=pass[1])near(v,0)
       if(ms>=pass[0]+32 && ms<=pass[1]-32)near(v,1)
     }
     assert.ok(n<=1)
   }
 }
})
test('late arrival seeks into the song and a changed crop fades without a restart',async()=>{
 const {ctx,starts,points}=phone(.05)
 await prepare(ctx)
 const flight=flightAudio(ctx,()=>2250,[1000,4600])
 near(starts[0][1],2.30)
 near(levelAt(points,5000),0)
 near(levelAt(points,5016),1)
 ctx.currentTime=5.1
 flight.route([6000,7000])
 near(levelAt(points,5100),1)
 near(levelAt(points,5108),.5)
 near(levelAt(points,5116),0)
 near(levelAt(points,9200),1)
 assert.equal(starts.length,1)
 flight.stop();flight.stop()
 assert.ok(ctx.stopped&&ctx.disconnected)
})
test('bad device timestamps fall back to bounded hardware latency',()=>{
 near(audibleTime({currentTime:4,baseLatency:.01,outputLatency:.035,getOutputTimestamp:()=>({performanceTime:0,contextTime:0})}),3.955)
 near(audibleTime({currentTime:4}),4)
 near(audibleTime({currentTime:4,outputLatency:10}),3.7)
})
