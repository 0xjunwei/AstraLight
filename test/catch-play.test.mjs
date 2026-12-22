import test from 'node:test'
import assert from 'node:assert/strict'
import {catchPlan,defaultStage,houseTracker,idleGame,isFlying,canDrop,newerGame,relativeGame,stageGeometry,visitRoute,houseCentre} from '../public/catch-plan.js'
import {flightX,stagePose} from '../public/catch-art.js'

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
    for(const t of [5800,13000,18579])assert.equal(x(t),null)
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
const edges=stageGeometry([],new Map(),{})
const phone=(x=.9)=>new Map([[4,{x,y:.5,w:.07}]])
test('a house requires two fresh nearby frames and a pending visit blocks repeats',()=>{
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
test('a stationary house can call Santa again once the gift has cleared',()=>{
  const tracker=houseTracker()
  const game={...idleGame(),target:4,visitAt:1000,releaseAt:5000,score:1}
  tracker.mark(4,1000)
  const read=(after,found)=>tracker.observe(found,game.releaseAt+after,edges,game)
  for(let t=0;t<=6000;t+=200)read(t,new Map())
  assert.deepEqual(read(6150,phone()),[])
  assert.equal(read(6400,phone())[0]?.id,4)
  read(9900,new Map())
  assert.deepEqual(read(10000,phone()),[])
  assert.equal(read(10200,phone())[0]?.id,4)
})

test('visible houses are ordered from the nearest stage edge, with stable tie breaking',()=>{
  const t=houseTracker()
  const homes=new Map([[3,{x:.54,y:.51,w:.08}],[4,{x:.82,y:.51,w:.08}],[2,{x:.82,y:.51,w:.08}]])
  const sides=edges
  assert.deepEqual(t.observe(homes,100,sides),[])
  assert.deepEqual(t.observe(homes,280,sides).map(p=>p.id),[2,4,3])
  t.mark(2,300)
  assert.deepEqual(t.observe(homes,440,sides).map(p=>p.id),[4,3])
  homes.delete(4)
  assert.deepEqual(t.observe(homes,620,sides).map(p=>p.id),[3])
})

import {housePose,arrivalPulse} from '../public/catch-play.js'
test('house windows correct to the screen centre for portrait and landscape, then follow the mapped laptop',()=>{
 const pins=new Map([[1,{x:.25,y:.63,w:.39,h:.33}],[2,{x:.68,y:.55,w:.37,h:.35}]])
 const cues=catchPlan(devices,pins,[1,2],true)
 const g=stageGeometry([1,2],pins,cues)
 for(const aspect of [470,1700]){
   const width=.1
   const point=houseCentre({x:.68,y:.29+width*g.ratio*.204/(aspect/1000),w:.8712*width},aspect,g.ratio)
   near(point.y,.29)
   const top=visitRoute(point,g).portal
   assert.equal(top.edge,'top')
   const scene=cues[2][0].scene
   near(top.x,scene.x+scene.w/2)
 }
 const bottom=visitRoute({x:.29,y:.88},g).portal
 assert.equal(bottom.edge,'bottom')
 assert.ok(bottom.x<cues[1][0].scene.w)
 for(const [x,side] of [[.01,-1],[.97,1]]){
   const visit=visitRoute({x,y:.6},g)
   assert.equal(visit.side,side)
   assert.equal(visit.portal,undefined)
 }
 assert.equal(visitRoute(null,edges,'top').portal.x,.5)
 assert.equal(visitRoute({x:.40,y:.08},g,'right').portal,undefined)
})
test('vertical routes have opposite edges on the destination, wait for one tap and reverse on return',()=>{
 const wall=scenes()[0]
 for(const edge of ['top','bottom']){
   const g={...idleGame(),side:1,visitAt:3100,releaseAt:9500,portal:{edge,x:.67}}
   const stage=t=>stagePose(wall,t,g)
   near(stage(3100).x,stagePose(wall,3100).x)
   for(const t of [4899,10150]){
     near(stage(t).x/(1000*wall.ratio),.67)
     assert.ok(edge==='top'?stage(t).y<0:stage(t).y>1000)
     assert.equal(flightX(wall,t,g),null)
   }
   assert.equal(stage(6000),null)
   for(const [w,h] of [[390,844],[844,390]]){
     const house=t=>housePose(w,h,t,g)
     for(const t of [4410,10500])assert.ok(edge==='top'?house(t).y>h:house(t).y<0)
     near(house(6200).x,w/2)
     assert.equal(house(10746),null)
   }
   near(stage(13500).x,stagePose(wall,13500).x)
   near(stage(13500).y,stagePose(wall,13500).y)
 }
})

test('the laptop and phone clip a single sleigh in both directions on all four edges',()=>{
 const wall=scenes()[0]
 const W=wall.ratio*1000
 for(const edge of ['top','bottom','left','right'])for(const gap of [0,.2]){
   const side=edge==='left'?-1:1
   const vertical=edge==='top'||edge==='bottom'
   const sign=vertical?(edge==='top'?-1:1):side
   const g={...idleGame(),side,visitAt:2000,releaseAt:9000,seam:{width:.42,gap,y:vertical?(sign<0?0:1):.34}}
   if(vertical)g.portal={edge,x:.55}
   for(const back of [false,true])for(const dt of [-60,0,60]){
     const ms=(back?g.releaseAt+920:g.visitAt+1460)+dt
     const laptop=stagePose(wall,ms,g)
     for(const [w,h] of [[360,775],[775,360]]){
       const phone=housePose(w,h,ms,g)
       const lap=(vertical?laptop.y:laptop.x)-(sign<0?0:vertical?1000:W)
       const mobile=(vertical?phone.y:phone.x)-(sign>0?0:vertical?h:w)
       near(lap/laptop.w,mobile/phone.width+sign*gap)
       near(laptop.heading,phone.dir)
       near(laptop.tilt,phone.tilt)
       near(laptop.w,420)
       near(phone.width,288)
     }
   }
 }
})

test('only the receiving house pulses, once at entry, with no stale or recalled buzz',()=>{
 const game={visitAt:3000,target:4,seam:{gap:.2}}
 let pulses=0,last=0
 for(let ms=3000;ms<6000;ms+=10){
   assert.equal(arrivalPulse(game,5,ms,0),false)
   if(arrivalPulse(game,4,ms,last)){near(ms,4560);last=game.visitAt;pulses++}
 }
 assert.equal(pulses,1)
 assert.equal(arrivalPulse(game,4,5130,0),false)
 assert.equal(arrivalPulse({...game,releaseAt:5100,recalled:true},4,4600,0),false)
 assert.equal(arrivalPulse({...game,visitAt:7000},4,8560,last),true)
})

test('an offset side phone receives the sleigh at the laptop crossing height',()=>{
 const wall=new Map([[1,{x:.4,y:.6,w:.55,h:.5}]])
 const cues=catchPlan(devices,wall,[1],true)
 const geom=stageGeometry([1],wall,cues)
 for(const y of [.47,.67]){
   const p={x:.8,y,w:.18,h:.52}
   const route=visitRoute(p,geom)
   assert.equal(route.side,1)
   assert.equal(route.portal,undefined)
   const g={...route,visitAt:1000}
   const lap=stagePose(cues[1][0].scene,2460,g)
   const house=housePose(360,740,2460+route.seam.gap*500,g)
   near(.35+.5*lap.y/1000,y+p.h*(house.y/740-.5))
 }
})

import {pursuitStart,pursue,aim} from '../public/chase.js'
test('Pip moves between all three laptops and losing sight cancels capture',()=>{
 const g=stageGeometry(stage,pins,catchPlan(devices,pins,stage,true))
 for(const s of g.screens){
   const p=aim({x:s.x,y:.5},{...g,screens:g.screens.map(a=>({...a,y:.5}))})
   near(p.x,s.start+s.span/2)
 }
 let q=pursuitStart()
 const left={x:.12,y:.43},right={x:.9,y:.35}
 for(let i=0;i<8;i++)q=pursue(q,left,.1,7,5)
 assert.equal(q.lock,1);assert.equal(q.x,left.x);assert.equal(q.y,left.y)
 const lost=pursue(q,null,.15,8,5)
 assert.equal(lost.lock,0);assert.equal(lost.x,q.x)
 q=pursue(q,right,.18,10,5)
 assert.equal(q.lock,0)
 for(let i=0;i<65;i++)q=pursue(q,right,.1,10,5)
 assert.equal(q.lock,1)
})

test('a visible house waits for its turn before a repeat, and recall does not restart a visit',()=>{
 const tracker=houseTracker()
 const homes=new Map([[4,{x:.84,y:.5,w:.07}],[5,{x:.4,y:.5,w:.07}]])
 tracker.mark(4,1000)
 const g={...idleGame(),target:4,visitAt:1200,releaseAt:5200}
 tracker.observe(homes,11400,edges,g)
 assert.deepEqual(tracker.observe(homes,11600,edges,g).map(p=>p.id),[5,4])
 tracker.mark(5,12000)
 const recall={...g,target:5,visitAt:13000,releaseAt:16500,recalled:true}
 tracker.observe(homes,22800,edges,recall)
 assert.deepEqual(tracker.observe(homes,23000,edges,recall).map(p=>p.id),[4])
})
