import test from 'node:test'
import assert from 'node:assert/strict'
import {catchPlan,defaultStage,houseTracker,idleGame,isFlying,canDrop,newerGame,relativeGame} from '../public/catch-plan.js'
import {flightX} from '../public/catch-art.js'

const device=(id,aspect=1800)=>({id,aspect,catchReady:true})
const devices=[device(3),device(4,490),device(2),device(1),{id:5,aspect:2000}]
const pins=new Map([[1,{x:.175,w:.27}],[2,{x:.47,w:.27}],[3,{x:.765,w:.27}]])
const stage=[1,2,3]
const scenes=()=>Object.values(catchPlan(devices,pins,stage,true)).map(([s])=>s.scene)
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-7,x+' differs from '+y)

test('stage defaults use the mapped landscape order, tolerate partial scans and stop at six',()=>{
  assert.deepEqual(defaultStage(devices,pins),stage)
  assert.deepEqual(defaultStage(devices,new Map()),[3,2,1])
  assert.deepEqual(defaultStage(Array.from({length:9},(_,i)=>device(i+1)),new Map()),[1,2,3,4,5,6])
})
test('the stage stays fixed when guests join, and the operator can override device orientation',()=>{
  const plan=catchPlan(devices,pins,stage,true)
  assert.equal(plan[4][0].scene.role,'house')
  assert.ok(plan[4][0].bells)
  assert.equal(plan[5],undefined)
  const more=catchPlan([...devices,device(7)],pins,stage,true)
  assert.equal(more[7][0].scene.role,'house')
  for(const id of stage)assert.deepEqual(more[id],plan[id])
  const override=catchPlan(devices,pins,[4],false)
  assert.equal(override[4][0].scene.role,'stage')
  assert.equal(override[2][0].scene.role,'house')
  assert.equal(override[4][0].bells,undefined)
  for(const ids of [[1,1],[5],[77]])assert.throws(()=>catchPlan(devices,pins,ids,true))
})
test('measured bezel gaps are part of the stage and keep the shared flight line aligned',()=>{
  const [a,b,c]=scenes()
  near(a.x,0);near(c.x+c.w,1)
  for(const panel of [a,b,c]){
    near(panel.w*panel.ratio/panel.h,1.8)
    near(panel.y+.42*panel.h,.42)
  }
  near((b.x-a.x-a.w)*a.ratio,.025/.15)
  near((c.x-b.x-b.w)*b.ratio,.025/.15)
  const varied=new Map(pins)
  varied.set(2,{x:.47,w:.216})
  const mid=catchPlan(devices,varied,stage,false)[2][0].scene
  near(mid.h,.8);near(mid.y+mid.h*.42,.42)
  const unmeasured=catchPlan(devices,new Map(),stage,false)
  near(unmeasured[1][0].scene.w,unmeasured[2][0].scene.x)
})
test('Santa crosses three laptops in both directions with no speaker in the physical gaps',()=>{
  const panels=scenes().slice(0,3),order=[]
  for(let ms=0;ms<=16000;ms+=20){
    const x=flightX(panels[0],ms,idleGame())
    const owner=panels.findIndex(p=>x>=p.x&&x<p.x+p.w)+1
    if(owner!==order.at(-1))order.push(owner)
  }
  assert.deepEqual(order,[1,0,2,0,3,0,2,0,1])
})
test('the sleigh leaves for either side, waits offstage and rejoins the running orbit',()=>{
  const [wall]=scenes()
  for(const side of [-1,1]){
    const game={...idleGame(),target:4,side,visitAt:4000,releaseAt:18000}
    const x=t=>flightX(wall,t,game)
    near(x(4000),flightX(wall,4000))
    assert.ok(side===1?x(5799)>1:x(5799)<0)
    for(const t of [5800,13000,18649])assert.equal(x(t),null)
    assert.equal(flightX(wall,60000,{...game,releaseAt:0}),null)
    assert.ok(side===1?x(18650)>1:x(18650)<0)
    for(const t of [22000,30000,60000])near(x(t),flightX(wall,t))
  }
})
test('late replies cannot undo a release or replace a newer visit',()=>{
  const visit={...idleGame(),target:4,visitAt:12000}
  const dropped={...visit,releaseAt:16500,score:1}
  const next={...visit,visitAt:23400,target:7,score:1}
  assert.equal(newerGame(dropped,visit),dropped)
  assert.equal(newerGame(next,dropped),next)
  assert.equal(newerGame(dropped,null),dropped)
  assert.equal(newerGame(visit,dropped),dropped)
  assert.equal(newerGame(dropped,next),next)
  assert.deepEqual(relativeGame(dropped,10000),{...dropped,visitAt:2000,releaseAt:6500})
  assert.equal(canDrop(visit,14999),false);assert.equal(canDrop(visit,15000),true)
  assert.equal(canDrop(dropped,17000),false)
  assert.equal(isFlying(dropped,20699),false);assert.equal(isFlying(dropped,20700),true)
})
const edges=[{x:.2,y:.5},{x:.8,y:.5}]
const phone=(x=.9)=>new Map([[4,{x,y:.5,w:.07}]])
test('a house needs two fresh nearby frames, then must disappear to re-arm',()=>{
  const tracker=houseTracker()
  const read=(t,found)=>tracker.observe(found,t,edges).map(({id,side})=>[id,side])
  assert.deepEqual(read(0,phone(.1)),[])
  assert.deepEqual(read(1800,phone(.1)),[])
  assert.deepEqual(read(2000,phone()),[])
  assert.deepEqual(read(2300,phone()),[[4,1]])
  tracker.mark(4,2300)
  assert.deepEqual(read(2600,phone()),[])
  read(3700,new Map())
  assert.deepEqual(read(3810,phone()),[])
  assert.deepEqual(read(4000,phone()),[])
  read(6000,new Map())
  assert.deepEqual(read(6100,phone(.1)),[])
  assert.deepEqual(read(6300,phone(.1)),[[4,-1]])
})
test('a six-second gift overlay does not re-arm a stationary house',()=>{
  const tracker=houseTracker()
  const game={...idleGame(),target:4,visitAt:1000,releaseAt:5000,score:1}
  tracker.mark(4,1000)
  const read=(after,found)=>tracker.observe(found,game.releaseAt+after,edges,game)
  for(let t=0;t<=6000;t+=200)read(t,new Map())
  for(const t of [6150,6400,7100,7900])assert.deepEqual(read(t,phone()),[])
  read(9900,new Map())
  assert.deepEqual(read(10000,phone()),[])
  assert.equal(read(10200,phone())[0]?.id,4)
})

test('visible houses are ordered from the nearest stage edge, with stable tie breaking',()=>{
  const t=houseTracker()
  const homes=new Map([[3,{x:.54,y:.51,w:.08}],[4,{x:.82,y:.51,w:.08}],[2,{x:.82,y:.51,w:.08}]])
  const sides=[{x:.2,y:.5},{x:.8,y:.5}]
  assert.deepEqual(t.observe(homes,100,sides),[])
  assert.deepEqual(t.observe(homes,280,sides).map(p=>p.id),[2,4,3])
  t.mark(2,300)
  assert.deepEqual(t.observe(homes,440,sides).map(p=>p.id),[4,3])
  homes.delete(4)
  assert.deepEqual(t.observe(homes,620,sides).map(p=>p.id),[3])
})
