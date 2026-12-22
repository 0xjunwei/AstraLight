import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createDB} from '../database.mjs'
import {relay} from '../worker/relay.ts'
import {receiver,transmitter} from '../public/test-channel.js'
import {unpack} from '../public/lens-host.js'
import {detectBeacons,centres} from '../public/beacons.js'
function setup(t){
 const db=createDB()
 t.after(()=>db.close())
 return async (act,fields={},status=200)=>{
   const req=new Request('https://example.test/api/relay',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({act,...fields})})
   const res=await relay(req,db)
   const value=await res.json()
   assert.equal(res.status,status,act+' '+(value.error||res.status))
   return value
 }
}
test('camera pairs once, stays out of the lineup, and only the host reads new frames',async t=>{
 const send=setup(t)
 const {room,host}=await send('create')
 const rx=await receiver()
 await send('lensCreate',{room,pub:rx.pub},403)
 const {invite,session}=await send('lensCreate',{room,host,pub:rx.pub})
 const {writer,pub}=await send('lensClaim',{room,invite})
 await send('lensClaim',{room,invite},410)
 assert.equal((await send('status',{room,host})).phones.length,0)
 const seal=await transmitter(pub)
 const meta={w:960,h:540,dots:[]}
 const bytes=await new Blob([JSON.stringify(meta)+'\n',new Uint8Array([255,216,255,217])]).arrayBuffer()
 const sealed=await seal(bytes)
 const payload={room,seq:1,writer,...sealed}
 await send('lensPush',{...payload,writer:invite},410)
 await send('lensPush',payload)
 await send('lensRead',{room,session},403)
 const r=await send('lensRead',{room,host,session})
 assert.equal(r.paired,1)
 assert.deepEqual(unpack(await rx.open(r.wrapped,r.frame)).measurement,meta)
 assert.equal((await send('lensRead',{room,host,session,last:1})).frame,null)
 await send('lensPush',payload,410)
 await send('lensClose',{room,host,session})
 await send('lensPush',{...payload,seq:2},410)
})
test('stopping from the phone and closing a room both invalidate the camera',async t=>{
 const send=setup(t),{room,host}=await send('create'),{pub}=await receiver()
 const {invite,session}=await send('lensCreate',{room,host,pub})
 const {writer}=await send('lensClaim',{room,invite})
 await send('lensLeave',{room,writer})
 await send('lensRead',{room,host,session},410)
 const fresh=await send('lensCreate',{room,host,pub})
 await send('close',{room,host})
 await send('lensClaim',{room,invite:fresh.invite},410)
})
test('a participant receives the intended cue and leaves',async t=>{
 const send=setup(t),{room,host}=await send('create')
 const phone={room,token:'a'.repeat(32),aspect:500,sound:true}
 const {id}=await send('join',phone)
 const steps=[{at:0,mark:false,color:'#aa11ff'}]
 await send('paint',{room,host,delay:1000,cues:{[id]:steps}})
 const reply=await send('poll',{...phone,seen:0})
 assert.deepEqual(reply.cue.steps,steps)
 await send('leave',phone)
 assert.equal((await send('status',{room,host})).phones.length,0)
})
test('pre-compression corner detection follows a moving screen',()=>{
 const w=640,h=360
 for(const dx of [0,66]){
   const data=new Uint8ClampedArray(w*h*4)
   for(const x of [108+dx,192+dx])for(const y of [58,242]){
     for(let j=-8;j<=8;j++)for(let i=-8;i<=8;i++)if(i*i+j*j<=18)data.set([236,9,211,255],4*((y+j)*w+x+i))
   }
   const dots=centres(data,w,h),screens=[{id:1,aspect:500,tag:0}]
   assert.equal(dots.length,4)
   const found=detectBeacons(null,0,0,screens,{w,h,dots})
   assert.deepEqual(found,detectBeacons(data,w,h,screens))
   assert.ok(Math.abs(found.get(1).x*w-(150+dx))<2)
 }
})

test('notes reach only their intended display and expire on blackout',async t=>{
 const send=setup(t)
 const {room,host}=await send('create')
 const a={room,token:'1'.repeat(32),seen:0,piano:true},b={...a,token:'2'.repeat(32),piano:false}
 const {id}=await send('join',a)
 const other=await send('join',b)
 const strike={room,host,id,midi:60,rev:0,at:Date.now()}
 await send('strike',{...strike,host:null},403)
 await send('strike',{...strike,midi:160},400)
 assert.equal((await send('strike',{...strike,at:Date.now()-5000})).ok,false)
 assert.equal((await send('strike',strike)).piano,1)
 assert.equal((await send('strike',{...strike,midi:64})).ok,true)
 const poll=await send('poll',a)
 assert.equal(poll.rev,0)
 assert.deepEqual(poll.notes.map(n=>n.midi),[60,64])
 assert.equal((await send('poll',b)).notes,undefined)
 assert.equal((await send('strike',{...strike,id:other.id})).piano,0)
 for(let i=0;i<14;i++)await send('strike',strike)
 assert.equal((await send('poll',a)).notes.length,10)
 await send('paint',{room,host,delay:0,cues:{}})
 assert.equal((await send('strike',strike)).ok,false)
 assert.deepEqual((await send('poll',a)).notes,[])
 await send('sleep',a)
 assert.equal((await send('strike',{...strike,rev:1})).ok,false)
})
test('explore stays interactive past 16 seconds and a note does not reset the crop',async t=>{
 const send=setup(t),{room,host}=await send('create')
 const a={room,token:'3'.repeat(32),piano:true}
 const {id}=await send('join',a)
 const scene={kind:'snow',live:true,explore:true,tag:0,x:0,y:0,w:1,h:1,ratio:.5}
 const cues={[id]:[{at:0,color:'#030710',mark:false,scene}]}
 const {rev}=await send('paint',{room,host,delay:900,cues})
 const orig=Date.now
 try{
   Date.now=()=>orig()+30000
   const join=await send('join',a)
   assert.equal(join.cue.steps[0].scene.explore,true)
   const view=[0,0,1,1,.5,.35,-.2]
   assert.equal((await send('window',{room,host,rev,views:{[id]:view}})).ok,true)
   await send('strike',{room,host,id,midi:64,rev,at:Date.now()})
   const reply=await send('poll',{...a,seen:rev})
   assert.deepEqual(reply.drift,view)
   assert.equal(reply.notes[0].midi,64)
   assert.equal(reply.cue,undefined)
 }finally{Date.now=orig}
})

test('relay carries only the assigned bell intervals and validates live updates and show settings',async t=>{
 const {arrange,scoreShow}=await import('../public/conduct.js')
 const {routeViews}=await import('../public/flight.js')
 const send=setup(t),{room,host}=await send('create')
 const a={room,token:'1'.repeat(32)},b={room,token:'2'.repeat(32)}
 await send('join',a);await send('join',b)
 const {tiles}=arrange([{id:1,aspect:500},{id:2,aspect:500}],new Map(),'row','santa',.5)
 const cues=scoreShow(tiles,'santa',true,false)
 const {rev}=await send('paint',{room,host,cues,delay:1000})
 assert.deepEqual((await send('poll',a)).cue.steps[0].scene.pass,[0,6400])
 assert.deepEqual((await send('poll',b)).cue.steps[0].scene.pass,[9600,16000])
 const views=routeViews({1:[0,0,.5,1,1,.1,0],2:[.5,0,.5,1,1,0,0]})
 await send('window',{room,host,views,rev})
 const move=await send('poll',{...b,seen:rev})
 assert.deepEqual(move.flight.pass,[9600,16000])
 assert.equal(move.drift.length,7)
 assert.equal(move.cue,undefined)
 views[1].at(-1).pass=[8000,3000]
 await send('window',{room,host,views,rev},400)
 const snow=scoreShow(tiles,'snow',false,false,{rate:.7,density:1.4})
 await send('paint',{room,host,cues:snow,delay:1000})
 const display=await send('poll',b)
 assert.equal(display.cue.steps[0].scene.rate,.7)
 assert.equal(display.cue.steps[0].scene.density,1.4)
 assert.equal(display.flight,undefined)
 snow[1][0].scene.density=25
 await send('paint',{room,host,cues:snow,delay:1000},400)
})

test('Explore can operate without corner tags after the scan',async t=>{
 const send=setup(t),{room,host}=await send('create')
 const phone={room,token:'4'.repeat(32)}
 const {id}=await send('join',phone)
 const scene={kind:'santa',live:true,explore:true,x:0,y:0,w:1,h:1,ratio:.5}
 const cues={[id]:[{at:0,color:'#030710',mark:false,scene}]}
 await send('paint',{room,host,cues,delay:900})
 const show=await send('poll',phone)
 assert.deepEqual(show.cue.steps[0].scene,scene)
 scene.live=false
 await send('paint',{room,host,cues,delay:900},400)
})

test('firework geometry reaches the phone and malformed panels are rejected',async t=>{
 const send=setup(t),{room,host}=await send('create')
 const phone={room,token:'6'.repeat(32)}
 const {id}=await send('join',phone)
 const scene={kind:'fireworks',tilt:-.06,panels:[0,0,.8,.45,.2,.55,.8,.45],x:0,y:0,w:.8,h:.45,ratio:1.2}
 const cues={[id]:[{at:0,color:'#030710',mark:false,scene}]}
 await send('paint',{room,host,cues,delay:1000})
 assert.deepEqual((await send('poll',phone)).cue.steps[0].scene,scene)
 scene.tilt=3
 await send('paint',{room,host,cues,delay:1000},400)
 scene.tilt=0;scene.panels[2]=1.2
 await send('paint',{room,host,cues,delay:1000},400)
})

test('moving fireworks retarget the shared launch path without replacing the music cue',async t=>{
 const send=setup(t),{room,host}=await send('create')
 const phone={room,token:'7'.repeat(32)}
 const {id}=await send('join',phone)
 const scene={kind:'fireworks',live:true,rim:1,x:0,y:0,w:1,h:.45,ratio:1.2}
 const cues={[id]:[{at:0,color:'#030710',mark:false,scene}]}
 const {rev}=await send('paint',{room,host,cues,delay:1000})
 assert.deepEqual((await send('poll',phone)).cue.steps[0].scene,scene)
 const geometry={panels:[0,0,1,.45,.3,.55,.8,.45],tilt:.02}
 const views={[id]:[0,0,1,.45,1.2,0,0,geometry]}
 await send('window',{room,host,rev,views})
 const packet=await send('poll',{...phone,seen:rev})
 assert.equal(packet.cue,undefined)
 assert.equal(packet.flight,undefined)
 assert.equal(packet.drift.length,7)
 assert.deepEqual(packet.geometry,geometry)
 geometry.panels[2]=-1
 await send('window',{room,host,rev,views},400)
 scene.rim=4
 await send('paint',{room,host,cues,delay:1000},400)
})

test('the conductor distinguishes old displays while preserving each piano state',async t=>{
 const send=setup(t),{room,host}=await send('create')
 const first={room,token:'1'.repeat(32),piano:true,edgeVersion:21}
 const second={room,token:'2'.repeat(32),piano:false}
 await send('join',first)
 await send('join',second)
 const devices=async()=> (await send('status',{room,host})).phones.map(p=>[p.id,p.piano,p.edgeVersion])
 assert.deepEqual(await devices(),[[1,1,21],[2,0,0]])
 await send('poll',{...second,edgeVersion:21})
 assert.deepEqual(await devices(),[[1,1,21],[2,0,21]])
})

test('camera rejects out-of-frame and malformed native measurements',()=>{
 for(const rims of [[{x:2,y:.4,w:.4,h:.2,roll:0}],[{x:.3,y:.4,w:.3,h:.3}],Array(5).fill(null)]){
   const bytes=new TextEncoder().encode(JSON.stringify({w:960,h:540,dots:[],rims})+'\n')
   assert.throws(()=>unpack(new Uint8Array([...bytes,255,216,255,217])),/outlines/)
 }
})
test('director sees download readiness independently of piano and edge support',async t=>{
 const send=setup(t)
 const {room,host}=await send('create')
 const guest={room,token:'e'.repeat(32),edgeVersion:21,piano:true,sound:true,filmReady:false}
 await send('join',guest)
 const state=async()=> (await send('status',{room,host})).phones[0]
 assert.equal((await state()).filmReady,false)
 await send('poll',{...guest,filmReady:true})
 const {piano,sound,edgeVersion,filmReady}=await state()
 assert.deepEqual([piano,sound,edgeVersion,filmReady],[1,1,21,true])
})
