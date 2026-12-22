import {test} from 'node:test'
import assert from 'node:assert/strict'
import {followEdges} from '../public/edges.js'
import {roomMotion} from '../public/room-motion.js'
import {arrange} from '../public/conduct.js'

const w=480,h=270
const group=[500,2000,500].map((aspect,i)=>({id:i+1,aspect}))
function setup(){
 return new Map(group.map(({id,aspect})=>[id,{x:(id-1)*.33+.17,y:.5,
   w:(aspect===500?56:112)/w,h:(aspect===500?112:56)/h}]))
}
function frame(pins,pan,slide,off=false){
 const data=new Uint8ClampedArray(w*h*4).fill(14)
 for(const [id,b] of pins){
   const cx=Math.round(b.x*w+pan+(id===1?slide:0)),cy=Math.round(b.y*h)
   for(let dy=-b.h*h/2;dy<b.h*h/2;dy++)for(let dx=-b.w*w/2;dx<b.w*w/2;dx++){
     const x=cx+dx+Math.round(dy*.06),y=cy+dy
     if(off&&id===1)continue
     data.set([25,48,dx===15?250:125,255],4*(y*w+x))
   }
 }
 return data
}
test('tilted lit edges follow a moving phone without markers, holding a dark phone',()=>{
 const pins=setup()
 const found=followEdges(frame(pins,6,10),w,h,pins,group)
 assert.equal(found.size,3)
 for(const [id,p] of found)assert.ok(Math.abs((p.x-pins.get(id).x)*w-(id===1?16:6))<2)
 const missing=followEdges(frame(pins,0,0,true),w,h,pins,group)
 assert.equal(missing.has(1),false)
 assert.equal(missing.size,2)
})
test('screen edge tracking removes camera pan and respects tabletop lock',async()=>{
 const pins=setup(),origin=setup()
 const {tiles}=arrange(group,pins,'row','snow','auto')
 let views
 const motion=roomMotion(group,tiles,pins,'row','snow',async v=>{views=v;return {ok:true}},'auto',true)
 motion.sample(frame(origin,5,0),w,h,300,group)
 assert.equal(views,undefined)
 motion.sample(frame(origin,8,13),w,h,900,group)
 assert.ok(views[1][5]>.02)
 for(const id of [2,3])assert.deepEqual(views[id].slice(5),[0,0])
 await new Promise(done=>setImmediate(done))
 motion.sample(frame(origin,9,16),w,h,1500,group,null,true)
 assert.deepEqual(views[1].slice(5),[0,0])
})

test('a handheld camera pan and a large slide of the lower display can be reacquired',async()=>{
 const width=960,height=540
 const phones=[{id:5,aspect:2200},{id:3,aspect:2670}]
 const boxes=[[375,120,264,120],[380,332,320,120]]
 const pins=new Map(boxes.map(([x,y,w,h],i)=>[phones[i].id,{x:x/width,y:y/height,w:w/width,h:h/height}]))
 const {tiles}=arrange(phones,pins,'auto','fireworks','auto')
 let updates
 const tracker=roomMotion(phones,tiles,pins,'auto','fireworks',async v=>{updates=v;return {ok:true}},'auto',true)
 function capture(pan,slide){
   const pixels=new Uint8ClampedArray(width*height*4).fill(207)
   for(const [i,[x,y,w,h]] of boxes.entries()){
     for(let j=-h/2;j<h/2;j++)for(let k=-w/2;k<w/2;k++){
       const a=4*((y+j)*width+x+k+pan+(i?slide:0))
       pixels.set([23,28,90,255],a)
     }
   }
   return pixels
 }
 tracker.sample(capture(0,0),width,height,100,phones)
 const moved=capture(17,148)
 for(let t=200;t<750;t+=100)tracker.sample(moved,width,height,t,phones)
 assert.ok(Math.abs(pins.get(3).x*width-545)<2)
 assert.equal(tracker.held.size,0)
 assert.ok(updates[3][5]>.39)
 assert.deepEqual(updates[5].slice(5,7),[0,0])
})

test('edge IDs ignore case and browser bars and isolate a slide from camera roll, zoom and pan',async()=>{
 const {rimColors}=await import('../public/rim.js')
 const width=960,height=540
 const phones=[{id:5,aspect:2200,rim:1},{id:3,aspect:2600,rim:0}]
 const boxes=[[425,132,286,130],[450,365,338,130]]
 const pins=new Map(boxes.map(([x,y,w,h],i)=>[phones[i].id,{x:x/width,y:y/height,w:w/width,h:h/height,roll:0}]))
 const {tiles}=arrange(phones,pins,'auto','fireworks','auto')
 let updates,t=0
 const tracker=roomMotion(phones,tiles,pins,'auto','fireworks',async v=>{updates=v;return {ok:true}},'auto',true)
 async function sample(pan,angle,zoom,slide,hide=false){
   const pixels=new Uint8ClampedArray(width*height*4).fill(205)
   const c=Math.cos(angle),s=Math.sin(angle)
   for(const [i,[x,y,w,h]] of boxes.entries()){
     const [r,g,b]=rimColors[phones[i].rim].slice(1).match(/../g).map(n=>parseInt(n,16))
     const u=x-480+(i?slide:0),v=y-270
     const X=480+pan+zoom*(c*u-s*v),Y=270+zoom*(c*v+s*u)
     for(let row=0;row<height;row++)for(let col=0;col<width;col++){
       const dx=Math.abs((c*(col-X)+s*(row-Y))/zoom)
       const dy=Math.abs((c*(row-Y)-s*(col-X))/zoom)
       if(dx>w/2+15||dy>h/2+29)continue
       const k=4*(row*width+col)
       const outside=dy>h/2||dx>w/2
       const edge=dx>w/2-2.1||dy>h/2-2.1
       const glare=col>X+48?65:0
       pixels.set(outside?[35,35,42,255]:edge&&!(hide&&i)?[r+glare,g+glare,b+glare,255]:[25+glare,31+glare,88+glare,255],k)
     }
   }
   const result=tracker.sample(pixels,width,height,t+=220,phones)
   await new Promise(r=>setImmediate(r))
   return result.updates
 }
 assert.equal((await sample(0,0,1,0)).size,2)
 assert.equal((await sample(52,.1,1.08,0)).size,2)
 assert.equal(updates,undefined)
 assert.equal((await sample(60,.08,1.05,157)).size,2)
 assert.ok(Math.abs(updates[3][5]*338-157)<6)
 assert.deepEqual(updates[5].slice(5,7),[0,0])
 assert.deepEqual(updates[5][7].panels,updates[3][7].panels)
 assert.ok(updates[5][7].panels[4]>.4)
 assert.equal((await sample(60,.08,1.05,157,true)).size,1)
 assert.equal((await sample(-5,0,1,-60)).size,2)
 assert.ok(Math.abs(updates[3][5]*338+60)<5)
 assert.deepEqual(updates[5].slice(5,7),[0,0])
})

test('a bright browser rectangle never substitutes for a missing colour ID, including on alternate frames',()=>{
 const pins=setup()
 const data=frame(pins,0,0)
 // Contrast alone would accept the lit viewport.
 assert.equal(followEdges(data,w,h,pins,group).size,3)
 const members=group.map((p,rim)=>({...p,rim}))
 for(const miss of [0,1,2,7]){
   for(const p of pins.values())p.miss=miss
   assert.equal(followEdges(data,w,h,pins,members).size,0)
 }
})

test('native edge measurements survive a washed-out preview and reappear after a missed ID',async()=>{
 const {sensorTracker}=await import('../public/sensor.js')
 const {rimColors}=await import('../public/rim.js')
 const measure=sensorTracker()
 const width=540,height=960
 const frame=(cx,cy,lit)=>{
   const data=new Uint8ClampedArray(width*height*4)
   const rgb=rimColors[0].slice(1).match(/../g).map(x=>parseInt(x,16))
   if(lit)for(let y=-70;y<70;y++)for(let x=-182;x<182;x++){
     const d=Math.min(181.5-Math.abs(x+.5),69.5-Math.abs(y+.5))
     if(d>=1&&d<4)data.set([...rgb,255],4*((cy+y)*width+cx+x))
   }
   return data
 }
 const dots=[]
 for(const x of [96,439])for(const y of [580,699])dots.push({k:0,x,y,d:12})
 const blank=frame(0,0,false)
 measure(blank,width,height,dots)
 const p={x:267.5/width,y:639.5/height,w:364/width,h:140/height}
 const pins=new Map([[3,p]])
 const screens=[{id:3,rim:0,aspect:2600}]
 for(const [x,y,visible] of [[268,640,true],[307,632,true],[307,632,false],[205,612,true]]){
   const rims=measure(frame(x,y,visible),width,height,[])
   const found=followEdges(blank,width,height,pins,screens,{rims})
   assert.equal(found.has(3),visible)
   if(visible){
     assert.ok(Math.abs(found.get(3).x*width-x)<1)
     assert.ok(Math.abs(found.get(3).y*height-y)<1)
   }
 }
})
