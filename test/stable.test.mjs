import {test} from 'node:test'
import assert from 'node:assert/strict'
import {detectBeacons} from '../public/beacons.js'
import {stableMap} from '../public/stability.js'
import {displayMotion} from '../public/display-motion.js'
import {roomMotion} from '../public/room-motion.js'
import {arrange} from '../public/conduct.js'

const phones=[0,1,2,3].map((tag,i)=>({id:i+1,tag,aspect:500}))
const w=1200,h=800
const positions=[[340,230],[850,230],[340,540],[850,540]]
function shot({angle=0,zoom=1,x=0,y=0,tilt=0,moveX=0,moveY=0,noise=0}={}){
 const dots=[]
 for(const [i,[cx,cy]] of positions.entries()){
   for(const a of [-42.5,42.5])for(const b of [-92.5,92.5]){
     const u=cx+a-w/2+(i===0?moveX:0),v=cy+b-h/2+(i===0?moveY:0)
     const z=zoom/(1+tilt*v/h),n=dots.length
     dots.push({k:[0,1,3,2][i],x:w/2+x+z*(u*Math.cos(angle)-v*Math.sin(angle))+noise*Math.sin(n*17),
       y:h/2+y+z*(v*Math.cos(angle)+u*Math.sin(angle))+noise*Math.cos(n*9),d:8.6*z,dark:12})
   }
 }
 return {dots,w,h}
}
function read(options){
 const result=detectBeacons(null,w,h,phones,shot(options))
 assert.equal(result.size,4)
 return result
}

test('camera pan, zoom, roll and perspective change camera boxes but keep all phone crops still',()=>{
 const base=read(),relative=stableMap(base)
 for(let i=1;i<=60;i++){
   const frame=read({x:110*Math.sin(i/11),y:45*Math.sin(i/14),zoom:1+.09*Math.cos(i/12),angle:.09*Math.sin(i/9),tilt:.072,noise:.8})
   const result=relative(frame,w,h,null)
   assert.equal(result.size,4)
   for(const d of result.values())assert.deepEqual(d,[0,0])
 }
})
test('a moving display stays independent during simultaneous camera movement',()=>{
 const relative=stableMap(read())
 const result=relative(read({x:80,y:-50,zoom:.97,angle:.07,tilt:.06,moveX:75,moveY:30}),w,h,null)
 assert.ok(Math.abs(result.get(1)[0]*w-75)<1)
 assert.ok(Math.abs(result.get(1)[1]*h-30)<1)
 for(const id of [2,3,4])assert.deepEqual(result.get(id),[0,0])
})
test('a partial camera view holds the last crop when all reference phones disappear',()=>{
 const relative=stableMap(read())
 const one=read({x:100})
 const result=relative(new Map([[1,one.get(1)]]),w,h,null)
 assert.equal(result.size,0)
})
test('tabletop lock clears previous movement while keeping the piano hit locations live',async()=>{
 const pins=read(),{tiles}=arrange(phones,pins,'grid','snow')
 let last
 const tracker=roomMotion(phones,tiles,pins,'grid','snow',async v=>{last=v;return {ok:true}})
 tracker.sample(null,w,h,500,phones,shot({moveX:70}))
 assert.ok(last[1][5]>.01)
 await new Promise(r=>setImmediate(r))
 tracker.sample(null,w,h,1000,phones,shot({x:90,moveX:70}),true)
 assert.deepEqual(last[1].slice(5),[0,0])
 assert.ok(Math.abs(pins.get(1).x*w-500)<1)
})
test('display animation never reverses when clock estimates jitter, and motion settles without overshoot',()=>{
 const clock=displayMotion()
 let last=clock.tick(0,0)
 clock.move(.25,-.15)
 for(let i=1;i<=60;i++){
   const stamp=1000*i/60
   const next=clock.tick(stamp,stamp+100*Math.sin(i*4))
   assert.ok(next.ms-last.ms>15 && next.ms-last.ms<18)
   assert.ok(next.dx>=last.dx&&next.dx<=.25)
   assert.ok(next.dy<=last.dy&&next.dy>=-.15)
   if(i===1)assert.ok(next.dx<.01)
   last=next
 }
 assert.ok(Math.abs(last.dx-.25)<.0001)
})

test('a large recovery is rate limited in phone-local units even with a late frame',()=>{
 const c=displayMotion(.24,.38)
 let prev=c.tick(0,0)
 c.move(.24,-.32)
 let t=0
 for(let i=0;i<100;i++){
   t+=i===3?220:16
   const step=c.tick(t,t)
   assert.ok(step.dx>=prev.dx && step.dx-prev.dx<.06*.24)
   assert.ok(step.dy<=prev.dy && prev.dy-step.dy<.06*.38)
   prev=step
 }
 assert.ok(Math.abs(prev.dx-.24)<.0001&&Math.abs(prev.dy+.32)<.0001)
})

test('background texture disambiguates a pan opposite to the sliding display',async()=>{
 const {cameraReference}=await import('../public/camera-reference.js')
 const choose=cameraReference(),w=640,h=360
 const frame=shift=>{
   const data=new Uint8ClampedArray(w*h*4)
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){
     const n=Math.floor((x-shift)/13)+Math.floor(y/17)*23
     const v=Math.floor(120+94*Math.sin(n*3.17+Math.sin(n*2.4)))
     data.set([v,v,v,255],(y*w+x)*4)
   }
   return data
 }
 const p=(x,y)=>({x:x/w,y:y/h,w:.29,h:.19,roll:0})
 const a=p(320,90),b=p(320,240)
 choose([{id:1,p:a,prior:a},{id:2,p:b,prior:b}],frame(0),w,h,0,false)
 // Camera motion carried both displays 36 pixels left. The bottom
 // display moved 44 right and therefore travelled less in the image.
 const pair=[{id:2,p:p(328,240),prior:b,travel:8},{id:1,p:p(284,90),prior:a,travel:36}]
 assert.equal(choose(pair,frame(-36),w,h,200,true),1)
})
