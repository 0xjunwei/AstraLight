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

test('offset landscape phones launch from the bottom and burst inside the top display',async()=>{
 const {scoreShow}=await import('../public/conduct.js')
 const {rocket}=await import('../public/night.js')
 const group=[{id:5,aspect:2200},{id:3,aspect:2670}]
 const pins=new Map()
 for(const [id,x,y,w,h,a] of [[5,300,130,264,120,-.08],[3,470,330,320.4,120,.04]]){
   const corner=(u,v)=>[(x+u*Math.cos(a)-v*Math.sin(a))/960,(y+u*Math.sin(a)+v*Math.cos(a))/540]
   pins.set(id,{x:x/960,y:y/540,w:w/960,h:h/540,corners:[corner(-100,-40),corner(100,-40),corner(100,40),corner(-100,40)]})
 }
 const {tiles,ratio}=arrange(group,pins,'auto','fireworks','auto')
 const cues=scoreShow(tiles,'fireworks',true,false)
 const high=cues[5][0].scene,low=cues[3][0].scene
 near(high.tilt,-.06);near(low.tilt,.06)
 assert.deepEqual(high.panels,low.panels)
 const W=ratio*1000
 const inside=(b,x,y)=>x/W>b.x&&x/W<b.x+b.w&&y/1000>b.y&&y/1000<b.y+b.h
 let diagonal=false
 for(let i=0;i<23;i++){
   const p=rocket(i,W,high.panels)
   assert.ok(inside(high,p.x,p.y))
   assert.ok(inside(low,p.x+p.dx,p.start))
   if(Math.abs(p.dx)>8)diagonal=true
 }
 assert.ok(diagonal)
})
