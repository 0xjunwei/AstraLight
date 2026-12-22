import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createDB} from '../database.mjs'
import {relay} from '../worker/relay.ts'

const step=(role,extra={})=>[{
  at:0,color:'#030710',mark:false,bells:{part:0,parts:1},
  scene:{kind:'catch',role,x:0,y:0,w:1,h:1,ratio:1,...extra}
}]
const cues={1:step('stage'),2:step('house'),3:step('house')}
const empty={visitAt:0,target:0,side:1,releaseAt:0,score:0}

async function setup(t){
  let now=Date.now()
  t.mock.method(Date,'now',()=>now)
  const advance=ms=>{now+=ms}
  const db=createDB()
  t.after(()=>db.close())
  async function call(act,fields={},status=200){
    const request=new Request('https://local.test/api/relay',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({act,...fields})})
    const result=await relay(request,db)
    const packet=await result.json()
    assert.equal(result.status,status,act+' '+(packet.error||result.status))
    return packet
  }
  const {room,host}=await call('create')
  const owner={room,host}
  function phone(id){return {room,token:id.toString(16).padStart(32,'0'),catchReady:true,piano:true,filmReady:true,edgeVersion:21}}
  for(const id of [1,2,3])assert.equal((await call('join',phone(id))).id,id)
  const {start,rev}=await call('paint',{...owner,cues,delay:0})
  const visit=(id,side=1)=>call('visit',{...owner,id,side,rev})
  return {call,owner,phone,advance,start,rev,visit}
}

test('A host visits one active house. Only it or the host may release, once per visit.',async t=>{
  const {call,owner,phone,advance,start,rev,visit}=await setup(t)
  const status=await call('status',owner)
  assert.deepEqual(status.game,empty)
  assert.ok(status.phones.every(p=>p.catchReady&&p.piano===1&&p.filmReady&&p.edgeVersion===21))
  const packet=await call('poll',phone(2))
  assert.equal(packet.cue.start,start)
  assert.deepEqual(packet.cue.steps,cues[2])
  assert.equal((await visit(1)).ok,false)
  assert.equal((await visit(10)).ok,false)
  assert.equal((await visit(2,0)).ok,false)
  assert.equal((await call('visit',{...phone(2),id:2,side:1,rev})).ok,false)
  assert.equal((await call('visit',{...owner,id:2,side:1,rev:rev+1})).ok,false)
  const {game}=await visit(2,-1)
  const {visitAt}=game
  assert.deepEqual(game,{...empty,visitAt:Date.now()+900,target:2,side:-1})
  assert.equal((await visit(3)).ok,false)
  const tap=who=>call('release',{...who,rev,visitAt})
  advance(3899)
  assert.equal((await tap(owner)).ok,false)
  assert.equal((await tap(phone(2))).ok,false)
  advance(1)
  for(const wrong of [phone(1),phone(3),phone(4),{...owner,host:'a'.repeat(48)}]){
    assert.equal((await tap(wrong)).ok,false)
  }
  assert.equal((await call('release',{...phone(2),rev:rev+1,visitAt})).ok,false)
  assert.equal((await call('release',{...phone(2),rev,visitAt:visitAt-1})).ok,false)
  const done={...game,releaseAt:Date.now()+850,score:1}
  for(const packet of await Promise.all([tap(phone(2)),tap(owner),tap(phone(2))])){
    assert.equal(packet.ok,true)
    assert.equal(packet.rev,rev)
    assert.deepEqual(packet.game,done)
  }
  advance(5049)
  assert.equal((await visit(3)).ok,false)
  await call('poll',phone(3))
  advance(1)
  const next=await visit(3)
  assert.deepEqual(next.game,{...empty,visitAt:Date.now()+900,target:3,score:1})
  assert.equal((await tap(owner)).ok,false)
  advance(3900)
  assert.equal((await call('release',{...owner,rev,visitAt:next.game.visitAt})).game.score,2)
})

test('Long games accept late arrivals and do not expire the visit while the audience waits',async t=>{
  const {call,owner,phone,advance,rev,visit}=await setup(t)
  advance(120000)
  const late=await call('join',phone(4))
  assert.deepEqual(late.game,empty)
  assert.deepEqual(late.cue.steps,step('house'))
  const {game}=await visit(late.id)
  advance(180000)
  const next=await call('poll',{...phone(4),seen:rev})
  assert.deepEqual(next.game,game)
  assert.equal(next.cue,undefined)
  const release=await call('release',{...phone(4),rev,visitAt:game.visitAt})
  assert.equal(release.game.score,1)
  for(const packet of [await call('status',owner),await call('poll',{...phone(3),seen:rev}),await call('join',phone(5))]){
    assert.equal(packet.rev,rev)
    assert.deepEqual(packet.game,release.game)
    assert.equal(packet.drift,undefined)
  }
})

test('A sleeping house cannot be targeted or release. Recall returns without a point.',async t=>{
  const {call,owner,phone,advance,rev,visit}=await setup(t)
  const {game}=await visit(2)
  const {visitAt}=game
  await call('sleep',phone(2))
  advance(3900)
  assert.equal((await call('release',{...phone(2),rev,visitAt})).ok,false)
  assert.equal((await call('recall',{...phone(2),rev,visitAt})).ok,false)
  assert.equal((await call('recall',{...owner,rev,visitAt:visitAt-1})).ok,false)
  const recall=await call('recall',{...owner,rev,visitAt})
  assert.deepEqual(recall.game,{...game,recalled:true,releaseAt:Date.now()+850})
  assert.equal((await call('recall',{...owner,rev,visitAt})).ok,false)
  assert.equal((await call('release',{...owner,rev,visitAt})).ok,false)
  advance(5050)
  assert.equal((await visit(2)).ok,false)
  await call('join',phone(2))
  const next=await visit(2)
  assert.deepEqual(next.game,{...empty,target:2,visitAt:Date.now()+900})
})

test('Blackout clears the game and invalidates pending actions. Motion cannot replace it.',async t=>{
  const {call,owner,phone,advance,rev,visit}=await setup(t)
  const {game:{visitAt}}=await visit(2)
  for(const [act,crop] of [['move',[0,0]],['reframe',[0,0,1,1,1]],['window',[0,0,1,1,1,0,0]]]){
    assert.equal((await call(act,{...owner,rev,views:{1:crop}})).ok,false)
  }
  advance(4100)
  const clear=await call('paint',{...owner,cues:{},delay:0})
  assert.equal((await call('release',{...phone(2),rev,visitAt})).ok,false)
  assert.equal((await call('recall',{...owner,rev,visitAt})).ok,false)
  assert.equal((await call('status',owner)).game,undefined)
  assert.equal((await call('poll',{...phone(3),seen:rev})).game,undefined)
  assert.equal((await call('visit',{...owner,rev:clear.rev,id:3,side:1})).ok,false)
})

test('A game permits just stages or just houses, preserves room audio and strips unrelated options',async t=>{
  const {call,owner,phone}=await setup(t)
  const paint=(cues,status)=>call('paint',{...owner,cues,delay:1500},status)
  await paint({1:step('other')},400)
  await paint({1:step('house'),2:[{at:0,color:'#030710',mark:false}]},400)
  await paint({1:step('house',{live:true,rate:1.25,explore:true,unrelated:7})})
  assert.deepEqual((await call('poll',phone(1))).cue.steps,step('house'))
  const stage=step('stage')
  delete stage[0].bells
  await paint({1:stage})
  const late=await call('join',phone(4))
  assert.equal(late.cue.steps[0].scene.role,'house')
  assert.equal(late.cue.steps[0].bells,undefined)
})

test('joining a sleigh game skips movie preloading, a host can prepare a film separately',async t=>{
  const {call,owner,phone,advance}=await setup(t)
  assert.equal((await call('poll',phone(2))).warmFilm,undefined)
  assert.equal((await call('prepareFilm',owner)).ok,false)
  await call('paint',{...owner,cues:{},delay:0})
  await call('prepareFilm',phone(2),403)
  assert.equal((await call('poll',phone(2))).warmFilm,undefined)
  assert.equal((await call('prepareFilm',owner)).ok,true)
  assert.equal((await call('poll',phone(2))).warmFilm,true)
  advance(91000)
  assert.equal((await call('join',phone(4))).warmFilm,undefined)
  await call('prepareFilm',owner)
  await call('paint',{...owner,cues,delay:0})
  assert.equal((await call('poll',phone(4))).warmFilm,undefined)
})

test('simultaneous visits, taps and late arrivals share one exclusive target',async t=>{
  const {call,owner,phone,advance,rev,visit}=await setup(t)
  const visits=await Promise.all(Array.from({length:20},(_,i)=>visit(2+i%2,i%2===0?-1:1)))
  const accepted=visits.filter(v=>v.ok)
  assert.equal(accepted.length,1)
  const {game}=accepted[0], {target,visitAt}=game
  const other=target===2?3:2
  assert.deepEqual((await call('join',phone(4))).game,game)
  advance(4050)
  for(const id of [1,2,3,4]){
    assert.deepEqual((await call('poll',{...phone(id),seen:rev})).game,game)
    if(id!==target)assert.equal((await call('release',{...phone(id),rev,visitAt})).ok,false)
  }
  const taps=await Promise.all([target,other,target,4,1].map(id=>call('release',{...phone(id),rev,visitAt})))
  assert.deepEqual(taps.map(t=>t.ok),[true,false,true,false,false])
  assert.equal((await call('status',owner)).game.score,1)
  assert.equal((await visit(other)).ok,false)
  advance(5050)
  const next=await visit(other)
  assert.equal(next.game.target,other)
  assert.equal((await call('release',{...phone(target),rev,visitAt})).ok,false)
  assert.equal((await call('status',owner)).game.score,1)
})

test('vertical visits keep the exit point through a tap and clear it for a later side visit',async t=>{
 const {call,owner,phone,advance,rev,visit}=await setup(t)
 const send=portal=>call('visit',{...owner,rev,id:2,side:1,portal})
 for(const portal of [{edge:'top',x:-.1},{edge:'bottom',x:1.02},{edge:'x',x:.55},{}])assert.equal((await send(portal)).ok,false)
 const portal={edge:'top',x:.736}
 const seam={width:.44,y:.075,gap:.12}
 for(const bad of [{...seam,gap:1},{...seam,y:-1},{...seam,width:'x'},{}])
   assert.equal((await call('visit',{...owner,rev,id:2,side:1,portal,seam:bad})).ok,false)
 const {game}=await call('visit',{...owner,rev,id:2,side:1,portal,seam})
 assert.deepEqual(game.seam,seam)
 assert.deepEqual(game.portal,portal)
 assert.equal((await visit(3)).ok,false)
 advance(4000)
 const tap=await call('release',{...phone(2),rev,visitAt:game.visitAt})
 assert.deepEqual(tap.game.portal,portal)
 assert.deepEqual(tap.game.seam,seam)
 assert.equal(tap.game.score,1)
 await call('poll',phone(3));advance(5100)
 const next=await visit(3,-1)
 assert.equal(next.ok,true)
 assert.equal(next.game.portal,undefined)
 assert.equal(next.game.seam,undefined)
 assert.equal(next.game.side,-1)
})

test('the chase owns a single thief, rejects stale packets, and schedules one ending for the whole stage',async t=>{
 const {call,owner,phone,advance}=await setup(t)
 const roles=structuredClone(cues)
 for(const [id,[step]] of Object.entries(roles)){
   step.scene.chase=true;step.scene.role=id==='3'?'house':'stage'
 }
 const {rev}=await call('paint',{...owner,cues:roles,delay:0})
 const pt={...owner,rev,seq:1,x:.3,y:.25,u:.43,v:.27,lock:0,live:true,finish:false}
 const post=data=>call('pursuit',{...pt,...data})
 await call('pursuit',{...pt,host:null,...phone(3)},403)
 await call('pursuit',{...pt,x:1.5},400)
 await call('pursuit',{...pt,finish:true},400)
 assert.equal((await post({})).ok,true)
 assert.equal((await post({})).ok,false)
 assert.equal((await call('visit',{...owner,rev,id:3,side:1})).ok,false)
 advance(1000)
 await call('pursuit',{...pt,seq:2,lock:1,finish:true},400)
 const win=await post({seq:2,lock:1,finish:true,x:pt.u,y:pt.v})
 assert.equal(win.game.chase.finish,Date.now()+300)
 assert.equal((await post({seq:3})).ok,false)
 for(const id of [1,2,3]){
   const data=await call('poll',phone(id))
   assert.deepEqual(data.game,win.game)
   assert.equal(data.cue.steps[0].scene.chase,true)
 }
 assert.equal((await call('join',phone(4))).cue.steps[0].scene,undefined)
 await call('paint',{...owner,cues:{},delay:0})
 assert.equal((await post({seq:4})).ok,false)
 roles[1][0].scene.role='house'
 await call('paint',{...owner,cues:roles,delay:0},400)
})

test('A stray gold identification cue cannot replace a chase, but blackout releases the guard',async t=>{
 const {call,owner,phone}=await setup(t)
 const scenes={1:step('stage',{chase:true}),2:step('stage',{chase:true}),3:step('house',{chase:true})}
 const {rev}=await call('paint',{...owner,cues:scenes,delay:0})
 const gold={...owner,cues:{1:[{at:0,color:'#ffce54',mark:false}]},delay:0}
 await call('paint',gold,409)
 const p=await call('poll',phone(1))
 assert.equal(p.rev,rev)
 assert.equal(p.cue.steps[0].scene.chase,true)
 await call('paint',{...owner,cues:{},delay:0})
 await call('paint',gold)
 assert.equal((await call('poll',phone(1))).cue.steps[0].color,'#ffce54')
})

test('only a current stage may acknowledge fresh on-tile chase contact',async t=>{
 const {call,owner,phone,advance}=await setup(t)
 const roles={1:step('stage',{chase:true,w:.5,h:.8,y:.1}),2:step('stage',{chase:true,x:.5,w:.5}),3:step('house',{chase:true})}
 const {rev}=await call('paint',{...owner,cues:roles,delay:0})
 let seq=0
 const post=()=>call('pursuit',{...owner,rev,seq:++seq,x:.3,y:.2,u:.3,v:.2,lock:.99,live:true,finish:false})
 const frame=await post()
 const ack={seq:1,x:.3,y:.2,at:Date.now()}
 const report=(id,change={},seen=rev)=>call('poll',{...phone(id),seen,contact:{...ack,...change}})
 assert.equal(frame.contact,undefined)
 await report(3)
 await report(2)
 await report(1,{y:.95})
 await report(1,{x:.506})
 await report(1,{},rev-1)
 await report(1,{seq:2})
 await report(1,{at:Date.now()+1})
 await report(1,{at:Date.now()-701})
 assert.equal((await post()).contact,undefined)
 const participant=await report(1)
 assert.equal(participant.cue,undefined)
 assert.equal(participant.contact,undefined)
 const accepted=await post()
 assert.deepEqual(accepted.contact,{...ack,id:1})
 assert.equal(accepted.game.contact,undefined)
 advance(15)
 await report(1,{x:.504,seq:3,at:Date.now()})
 assert.equal((await post()).contact.x,.504)
 advance(701)
 assert.equal((await post()).contact,undefined)
})

test('only chase version 33 advertises rendered contact support',async t=>{
 const {call,owner,phone}=await setup(t)
 for(const id of [1,2])await call('poll',{...phone(id),chaseReady:true,chaseVersion:id===1?31:33})
 const status=await call('status',owner)
 assert.equal(status.phones.find(p=>p.id===1).chaseReady,false)
 assert.equal(status.phones.find(p=>p.id===2).chaseReady,true)
})
