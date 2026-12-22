import {test} from 'node:test'
import assert from 'node:assert/strict'
import {arrange} from '../public/conduct.js'

const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-6,x+' != '+y)
const devices=[[0,0,194,388],[208,199,364,182],[600,21,180,360],[791,11,188,376]]
const phones=devices.map(([, ,w,h],id)=>({id,aspect:w/h*1000}))
function scan(angle){
 const c=Math.cos(angle),s=Math.sin(angle)
 const camera=(x,y)=>[(80+x*c-y*s)/1280,(50+x*s+y*c)/720]
 return new Map(devices.map(([x,y,w,h],id)=>{
   const [cx,cy]=camera(x+w/2,y+h/2)
   return [id,{x:cx,y:cy,w:w/1280,h:h/720,
     corners:[camera(x,y),camera(x+w,y),camera(x+w,y+h),camera(x,y+h)]}]
 }))
}
for(const angle of [0,.105])test('shared fireworks horizon across unequal bezels and offsets at camera roll '+angle,()=>{
 const {tiles,ratio,physical}=arrange(phones,scan(angle),'auto','fireworks','auto')
 assert.equal(physical,true)
 near(ratio,979/388)
 for(const b of tiles){
   const [x,y,w,h]=devices[b.id]
   near(b.x*979,x);near(b.y*388,y)
   near(b.w*979,w);near(b.h*388,h)
   near(b.w*ratio/b.h,w/h)
   const localHorizon=(.914-b.y)/b.h
   near(y+h*localHorizon,.914*388)
 }
})
test('manual spacing or missing screen dimensions keep the fallback layout',()=>{
 const manual=arrange(phones,scan(0),'row','fireworks','touch')
 assert.ok(!manual.physical)
 near(manual.tiles[0].w,manual.tiles[1].x)
 const pins=scan(0)
 pins.set(1,{x:.32,y:.4})
 const missing=arrange(phones,pins,'auto','fireworks','auto')
 assert.ok(!missing.physical)
 for(const b of missing.tiles)assert.ok(Number.isFinite(b.x+b.y+b.w+b.h))
})
