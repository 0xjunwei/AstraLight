import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createDB} from '../database.mjs'
import {relay} from '../worker/relay.ts'

async function setup(t,chase=false){
  let now=Date.now()
  t.mock.method(Date,'now',()=>now)
  const advance=ms=>{now+=ms}
  const db=createDB()
  t.after(()=>db.close())
  async function call(act,fields={},status=200){
    const request=new Request('https://local.test/api/relay',{method:'POST',
      headers:{'Content-Type':'application/json'},body:JSON.stringify({act,...fields})})
    const result=await relay(request,db)
    const packet=await result.json()
    assert.equal(result.status,status,act+' '+(packet.error||result.status))
    return packet
  }
  const {room,host}=await call('create')
  const owner={room,host}
  const phone=id=>({room,token:id.toString(16).padStart(32,'0'),catchReady:true,isHandset:chase?id===3:id>1})
  const step=role=>[{at:0,color:'#030710',mark:false,
    scene:{kind:'catch',role,chase,x:0,y:0,w:1,h:1,ratio:1}}]
  const cues={1:step('stage'),2:step(chase?'stage':'house'),3:step('house')}
  for(const id of [1,2,3])await call('join',phone(id))
  const {rev}=await call('paint',{...owner,cues,delay:0})
  const hostAction={...owner,rev}
  const poll=id=>call('poll',{...phone(id),seen:rev})
  async function deliver(id){
    const visit=await call('visit',{...hostAction,id,side:1})
    assert.equal(visit.ok,true)
    advance(3900)
    // Keep all connected houses live between deliveries, even on repeat visits.
    for(const n of [1,2,3])await poll(n)
    const release=await call('release',{...phone(id),rev,visitAt:visit.game.visitAt})
    assert.equal(release.ok,true)
    return release.game
  }
  return {call,owner,hostAction,phone,poll,advance,deliver,rev,cues}
}

test('A valid chase finish schedules credits for the stage, thief and late arrivals',async t=>{
  const {call,owner,hostAction,phone,poll,advance}=await setup(t,true)
  const frame={...hostAction,seq:1,x:.2,y:.3,u:.7,v:.5,lock:0,live:true,finish:false}
  const tracking=await call('pursuit',frame)
  assert.ok(!tracking.game.creditsAt)
  advance(1000)
  const finish={...frame,seq:2,lock:1,finish:true}
  await call('pursuit',finish,400)
  assert.ok(!(await call('status',owner)).game.creditsAt)
  const win=await call('pursuit',{...finish,x:frame.u,y:frame.v})
  assert.equal(win.ok,true)
  assert.equal(win.game.chase.finish,Date.now()+300)
  const when=win.game.chase.finish+900
  assert.equal(win.game.creditsAt,when)
  advance(300)
  assert.equal((await call('pursuit',{...frame,seq:3})).ok,false)
  const replay=await call('credits',hostAction)
  assert.equal(replay.ok,true)
  assert.equal(replay.game.creditsAt,when)
  for(const id of [1,2,3])assert.equal((await poll(id)).game.creditsAt,when)
  advance(2000)
  assert.equal((await call('join',phone(4))).game.creditsAt,when)
})

test('Classic continues after all houses receive gifts and only the host starts credits',async t=>{
  const {call,owner,hostAction,phone,poll,advance,deliver}=await setup(t)
  const first=await deliver(2)
  assert.ok(!first.creditsAt)
  advance(5050)
  const repeat=await deliver(2)
  assert.ok(!repeat.creditsAt)
  advance(5050)
  const last=await deliver(3)
  assert.ok(!last.creditsAt)
  advance(5050)
  const again=await deliver(3)
  assert.equal(again.score,4)
  assert.ok(!again.creditsAt)
  for(const id of [1,2,3])assert.ok(!(await poll(id)).game.creditsAt)
  const when=(await call('credits',hostAction)).game.creditsAt
  assert.ok(when>Date.now())
  for(const id of [1,2,3])assert.equal((await poll(id)).game.creditsAt,when)
  assert.equal((await call('status',owner)).game.creditsAt,when)
  advance(200)
  assert.equal((await call('credits',hostAction)).game.creditsAt,when)
  assert.equal((await call('join',phone(4))).game.creditsAt,when)
})

test('Classic with only one active house remains open after release',async t=>{
  const {call,hostAction,phone,advance,rev}=await setup(t)
  await call('sleep',phone(3))
  const {game:{visitAt}}=await call('visit',{...hostAction,id:2,side:1})
  advance(3900)
  const {game}=await call('release',{...phone(2),rev,visitAt})
  assert.equal(game.score,1)
  assert.equal(game.creditsAt,undefined)
})

test('Only the current host can schedule credits. Blackout and new games reject old requests.',async t=>{
  const {call,owner,hostAction,phone,poll,advance,rev,cues}=await setup(t)
  await call('credits',{...phone(2),rev},403)
  assert.equal((await call('credits',{...owner,rev:rev+1})).ok,false)
  assert.ok(!(await poll(2)).game.creditsAt)
  const manual=await call('credits',hostAction)
  assert.equal(manual.ok,true)
  assert.equal((await call('visit',{...hostAction,id:3,side:1})).ok,false)
  const when=manual.game.creditsAt
  assert.ok(Number.isSafeInteger(when)&&when>=Date.now())
  advance(250)
  const duplicate=await call('credits',hostAction)
  assert.equal(duplicate.ok,true)
  assert.equal(duplicate.game.creditsAt,when)
  assert.equal((await poll(2)).game.creditsAt,when)
  const clear=await call('paint',{...owner,cues:{},delay:0})
  assert.equal((await call('credits',hostAction)).ok,false)
  assert.equal((await call('credits',{...owner,rev:clear.rev})).ok,false)
  assert.equal((await poll(2)).game,undefined)
  await call('paint',{...owner,cues,delay:0})
  assert.equal((await call('credits',hostAction)).ok,false)
  assert.ok(!(await call('status',owner)).game.creditsAt)
})
