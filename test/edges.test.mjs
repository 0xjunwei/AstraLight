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
