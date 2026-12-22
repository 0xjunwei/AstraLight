import test from 'node:test'
import assert from 'node:assert/strict'
import {projectPip} from '../public/pip-map.js'

const left={x:.25,y:.5,w:.34,h:.5,start:0,span:.45,top:0,height:1}
const right={x:.75,y:.5,w:.34,h:.32,start:.55,span:.45,top:.2,height:.65}
const map={measured:true,screens:[left,right],ratio:1.6}
const calibration={a:{x:.9,y:.15},b:{x:.1,y:.75}}
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-8)

test('mapped panel centres stay on their own stage crops',()=>{
  const p=projectPip({x:.25,y:.5},map)
  near(p.x,.225);near(p.y,.5);assert.ok(p.canCatch)
  const q=projectPip({x:.75,y:.5},map)
  near(q.x,.775);near(q.y,.525);assert.ok(q.canCatch)
})
test('no catch over camera gaps, outside the left edge or above a short laptop',()=>{
  for(const p of [{x:.5,y:.5},{x:.07,y:.5},{x:.75,y:.29},{x:.25,y:.95}])
    assert.equal(projectPip(p,map).canCatch,false)
})
test('top-edge contact requires overlap with actual phone and a narrow tolerance',()=>{
  const p=projectPip({x:.75,y:.33,h:.08},map)
  near(p.y,.2);assert.ok(p.canCatch)
  assert.equal(projectPip({x:.75,y:.33,h:.01},map).canCatch,false)
  assert.equal(projectPip({x:.75,y:.28,h:.4},map).canCatch,false)
})
test('signed corner alignment handles mirrored cameras and never captures outside the bounds',()=>{
  const p=projectPip({x:.82,y:.45},map,calibration)
  near(p.x,.1);near(p.y,.5);assert.ok(p.canCatch)
  for(const q of [{x:.95,y:.4},{x:.5,y:.45},{x:.2,y:.14},{x:.2,y:.77}])
    assert.equal(projectPip(q,map,calibration).canCatch,false)
})
test('camera order and explicit reversal map left and right consistently',()=>{
  const p=projectPip({x:.25,y:.5},map,null,true)
  near(p.x,.775);assert.ok(p.canCatch)
  const flipped={...map,screens:[{...left,x:.75},{...right,x:.25}]}
  const q=projectPip({x:.85,y:.5},flipped)
  assert.ok(q.x<.225&&q.canCatch)
})
test('full-frame fallback retains coordinates and rejects bad camera points',()=>{
  near(projectPip({x:.23,y:.4},{measured:false}).x,.23)
  for(const p of [null,{x:NaN,y:.4},{x:-.12,y:.4}])assert.equal(projectPip(p,{}).canCatch,false)
})

import {catchGuard} from '../public/chase.js'

function contactTest(){
  const guard=catchGuard()
  let seq=9
  return (at,opts={})=>{
    const {u=.14,lights=5,live=true,canCatch=true,draw={}}=opts
    const q={live,lock:1,u,v:.5,seq:++seq}
    return guard.observe(q,{canCatch},0,draw&&{id:0,seq,at,x:u,y:.5,...draw},at,4,lights)
  }
}
test('catch waits for the laptop rendering Santa at Pip after the hold began',()=>{
  const check=contactTest()
  for(const t of [0,150,300,350])assert.equal(check(t),false)
  assert.equal(check(365,{draw:null}),false)
  assert.equal(check(390,{draw:{id:2}}),false)
  assert.equal(check(440,{draw:{seq:9}}),false)
  assert.equal(check(480,{draw:{at:0}}),false)
  assert.equal(check(525,{draw:{x:.85}}),false)
  assert.equal(check(560),true)
})
test('moving, losing sight, crossing a gap or dropping to three lights cancels pending contact',()=>{
  for(const change of [{u:.83},{live:false},{canCatch:false},{lights:3}]){
    const check=contactTest()
    for(const t of [0,120,230])assert.equal(check(t),false)
    assert.equal(check(360,change),false)
    assert.equal(check(420),false)
    assert.equal(check(600),false)
    assert.equal(check(790),true)
  }
})
