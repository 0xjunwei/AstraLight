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
   for(const x of [115+dx,185+dx])for(const y of [65,235]){
     for(let j=-8;j<=8;j++)for(let i=-8;i<=8;i++)if(i*i+j*j<=56)data.set([236,9,211,255],4*((y+j)*w+x+i))
   }
   const dots=centres(data,w,h),screens=[{id:1,aspect:500,tag:0}]
   assert.equal(dots.length,4)
   const found=detectBeacons(null,0,0,screens,{w,h,dots})
   assert.deepEqual(found,detectBeacons(data,w,h,screens))
   assert.ok(Math.abs(found.get(1).x*w-(150+dx))<2)
 }
})
