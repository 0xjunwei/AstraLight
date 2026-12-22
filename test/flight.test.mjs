import {test} from 'node:test'
import assert from 'node:assert/strict'
import {arrange,scoreShow,rotatedPins} from '../public/conduct.js'
import {flightPlan,onstage,pose,routeViews} from '../public/flight.js'
const phones=[500,2000,500,500].map((aspect,i)=>({aspect,id:i+1}))
const pins=new Map([[1,{x:.10,y:.4,w:.12,h:.32}],[2,{x:.34,y:.4,w:.24,h:.16}],
 [3,{x:.57,y:.4,w:.12,h:.32}],[4,{x:.82,y:.4,w:.12,h:.32}]])
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-6,x+' != '+y)
test('mixed phones preserve measured empty space, screen aspect and camera order',()=>{
 const {tiles,spaces}=arrange(phones.toReversed(),pins,'row','santa','auto')
 assert.equal(spaces,3)
 for(const [i,b] of tiles.entries()){
   assert.equal(b.id,i+1)
   near(b.w*b.ratio/b.h,phones[i].aspect/1000)
   const p=pins.get(b.id)
   near(b.x,(p.x-p.w/2-.04)/.84)
   near(b.w,p.w/.84)
 }
})
test('each instant belongs to the phone under Santa, with silence across all three gaps',()=>{
 const {tiles,ratio}=arrange(phones,pins,'row','santa','auto')
 const cues=scoreShow(tiles,'santa',true,false)
 let last,order=[]
 for(let ms=5;ms<16000;ms+=10){
   const p=pose(ms,ratio)
   const x=p.x/ratio/1000
   const playing=tiles.filter(b=>onstage(cues[b.id][0].scene.pass,ms))
   const seen=tiles.filter(b=>x>=b.x&&x<b.x+b.w)
   assert.deepEqual(playing,seen)
   const id=playing[0]?.id||0
   if(last!==id)order.push(id)
   last=id
 }
 assert.deepEqual(order,[1,0,2,0,3,0,4])
 assert.ok(!scoreShow(tiles,'santa',false,false)[1][0].bells)
})
test('custom and touching give predictable handoffs without a camera',()=>{
 const group=[phones[0],phones[2]]
 for(const [gap,a,b] of [['touch',8000,8000],[.5,6400,9600]]){
   const {tiles}=arrange(group,new Map(),'row','santa',gap)
   assert.deepEqual(flightPlan(tiles).passes,{1:[0,a],3:[b,16000]})
 }
})
test('live overlap chooses one speaker and reflow can assign the full song to one survivor',()=>{
 const a=routeViews({1:[0,0,.5,1,1,.25,0],2:[.5,0,.5,1,1,0,0]})
 assert.deepEqual(a[1].at(-1).pass,[4000,12000])
 assert.deepEqual(a[2].at(-1).pass,[12000,16000])
 assert.deepEqual(routeViews({2:[0,0,1,1,.5]})[2].at(-1).pass,[0,16000])
})
test('two rows fly in alternating directions, with room for a vertical gap',()=>{
 const {tiles}=arrange(phones,new Map(),'grid','santa',.25)
 assert.ok(tiles[2].y>tiles[0].y+tiles[0].h)
 const {passes}=flightPlan(tiles)
 assert.deepEqual(tiles.sort((a,b)=>passes[a.id][0]-passes[b.id][0]).map(b=>b.id),[1,2,4,3])
 for(const b of tiles)assert.equal(passes[b.id].length,2)
})
test('rotation updates measured edges without moving the saved centre',()=>{
 const current=phones.map(p=>p.id===1?{...p,aspect:2000}:p)
 const rotated=rotatedPins(phones,current,pins)
 assert.deepEqual(rotated.get(1),{x:.1,y:.4,w:.24,h:.16})
 assert.equal(pins.get(1).w,.12)
 const {tiles}=arrange(current,rotated,'row','santa','auto')
 near(tiles[0].w,tiles[1].w)
 near(tiles[0].x+tiles[0].w,tiles[1].x)
})
