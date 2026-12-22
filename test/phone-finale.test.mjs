import test from 'node:test'
import assert from 'node:assert/strict'
import {playChase,pursuitStart} from '../public/chase.js'

function chaseDisplay(t,role){
  const runner=role==='house',videos=[],plays=[],draws=[]
  let next,clock=0
  const gradient=()=>({addColorStop(){}})
  function makeCanvas(){
    const ctx=new Proxy({
      createRadialGradient:gradient,createLinearGradient:gradient,
      drawImage(image){if(videos.includes(image))draws.push(clock)}
    },{get:(obj,key)=>obj[key]??(()=>{})})
    return {clientWidth:runner?390:1440,clientHeight:runner?844:900,getContext:()=>ctx}
  }
  const globals={
    window:{devicePixelRatio:1},Image:class {},
    requestAnimationFrame(fn){next=fn;return 1},cancelAnimationFrame(){next=null},
    document:{createElement(tag){
      if(tag==='canvas')return makeCanvas()
      assert.equal(tag,'video')
      const video={readyState:4,videoWidth:1920,videoHeight:1080,currentTime:0,
        async play(){plays.push(clock)},pause(){},removeAttribute(){},load(){}}
      videos.push(video)
      return video
    }}
  }
  for(const [name,value] of Object.entries(globals)){
    const previous=Object.getOwnPropertyDescriptor(globalThis,name)
    Object.defineProperty(globalThis,name,{configurable:true,value})
    t.after(()=>{if(previous)Object.defineProperty(globalThis,name,previous);else delete globalThis[name]})
  }
  const chase={...pursuitStart(),live:true,lock:1,x:.5,y:.46,u:.5,v:.46,finish:5000}
  const canvas=makeCanvas()
  const stop=playChase({canvas,scene:{role,x:0,y:0,w:1,h:1,ratio:1.6},id:runner?4:1,
    start:1000,game:()=>({chase}),now:()=>clock})
  return {videos,plays,draws,stop,frame(offset){clock=chase.finish+offset;next(clock)}}
}

test('a laptop never allocates, plays or draws the rescue video, even after the catch',t=>{
  const stage=chaseDisplay(t,'stage')
  for(const ms of [-200,0,450,880,900,1100,4200,10800])stage.frame(ms)
  stage.stop()
  assert.equal(stage.videos.length,0)
  assert.deepEqual(stage.plays,[])
  assert.deepEqual(stage.draws,[])
})

test('the runner alone plays the finale once after Santa crosses into the phone',t=>{
  const phone=chaseDisplay(t,'house')
  for(const ms of [-200,0,450,880])phone.frame(ms)
  assert.deepEqual(phone.plays,[])
  assert.deepEqual(phone.draws,[])
  for(const ms of [900,1100,4200,10800])phone.frame(ms)
  assert.equal(phone.videos.length,1)
  assert.deepEqual(phone.plays,[5900])
  assert.ok(phone.draws.length>0)
  phone.stop()
})
