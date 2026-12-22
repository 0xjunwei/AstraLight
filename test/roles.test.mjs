import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import {stagePicker,defaultStage,catchPlan,stageGeometry,houseTracker,idleGame} from '../public/catch-plan.js'

const html=readFileSync(new URL('../public/join.html',import.meta.url),'utf8')
const handsetDevice=vm.runInNewContext('('+html.slice(html.indexOf('function handsetDevice('),html.indexOf('const isHandset='))+')')
const pins=new Map([[1,{x:.8,y:.5,w:.26}],[2,{x:.5,y:.5,w:.26}],[3,{x:.2,y:.5,w:.26}]])
const laptop=id=>({id,aspect:1650,isHandset:false,catchReady:true})
const phone={id:4,aspect:2180,isHandset:true,catchReady:true}
const row=[laptop(1),laptop(2),laptop(3)]
const group=[...row,phone]

test('mobile role works for a sideways iPhone, desktop browsing on a phone, and Android',()=>{
 assert.equal(handsetDevice({userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_4 like Mac OS X)'}),true)
 assert.equal(handsetDevice({userAgent:'Macintosh',maxTouchPoints:5},{width:932,height:430}),true)
 assert.equal(handsetDevice({userAgent:'Android 14 Mobile'}),true)
 assert.equal(handsetDevice({userAgentData:{mobile:true}}),true)
 assert.equal(handsetDevice({userAgent:'Macintosh',maxTouchPoints:0},{width:1440,height:900}),false)
 assert.equal(handsetDevice({maxTouchPoints:10},{width:1366,height:768}),false)
})
test('three laptops form the stage while one iPhone stays a house in either orientation',()=>{
 for(const aspect of [430,2180]){
   const roster=[...row,{...phone,aspect}]
   const ids=defaultStage(roster,pins)
   assert.deepEqual(ids,[3,2,1])
   const cues=catchPlan(roster,pins,ids,true)
   assert.equal(cues[4][0].scene.role,'house')
   assert.equal(Object.values(cues).filter(([s])=>s.scene.role==='house').length,1)
 }
 assert.deepEqual(defaultStage([{...phone,isHandset:undefined,aspect:490}],pins),[])
})
test('first house visit after two stable camera frames works with the conductor as the only stage',()=>{
 const ids=defaultStage([phone],pins)
 assert.deepEqual(ids,[])
 const cues=catchPlan([phone],pins,ids,true)
 assert.equal(cues[4][0].scene.role,'house')
 const geom=stageGeometry(ids,pins,cues),tracker=houseTracker()
 const visible=new Map([[4,{x:.5,y:.16,w:.12,h:.1}]])
 assert.deepEqual(tracker.observe(visible,2900,geom,idleGame(),'auto'),[])
 const [visit]=tracker.observe(visible,3050,geom,idleGame(),'auto')
 assert.equal(visit.id,4)
 assert.equal(visit.portal.edge,'top')
})
test('manual overrides expire on departure or role capability change and do not strand new laptops',()=>{
 const picker=stagePicker()
 picker.toggle(4,group,pins)
 assert.deepEqual(picker.order(group,pins),[3,2,1,4])
 assert.deepEqual(picker.order(row,pins),[3,2,1])
 assert.deepEqual(picker.order(group,pins),[3,2,1])
 picker.toggle(2,group,pins)
 assert.deepEqual(picker.order([...group,laptop(5)],pins),[3,1,5])
 picker.reset()
 assert.deepEqual(picker.order(group,pins),[3,2,1])
 const old=[...row,{...phone,isHandset:undefined}]
 picker.toggle(2,old,pins)
 assert.ok(picker.order(old,pins).includes(4))
 assert.deepEqual(picker.order(group,pins),[1,3])
})
