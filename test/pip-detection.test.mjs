import test from 'node:test'
import assert from 'node:assert/strict'
import {detectPip,drawPipStrip,drawHouse} from '../public/house.js'

function frame({width=52,angle=.34,id=4,aspect=.47,mirror=false,glare=0,blur=0,hidden=[],old=false,swap=false,exposure=1,prior=null,offset=0}={}){
 const w=360,h=224,data=new Uint8ClampedArray(w*h*4)
 const panes=[]
 const ctx=new Proxy({
   createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}}),
   roundRect(x,y,pw,ph){
     const rgb=this.fillStyle.slice(1).match(/../g).map(s=>parseInt(s,16))
     panes.push({x,y,pw,ph,rgb})
   }
 },{get:(obj,key)=>obj[key]??(()=>{})})
 const prev=globalThis.document
 globalThis.document={createElement:()=>({getContext:()=>ctx})}
 try{(old?drawHouse:drawPipStrip)(ctx,width,width/aspect,id)}finally{globalThis.document=prev}
 if(swap)[panes[1].rgb,panes[2].rgb]=[panes[2].rgb,panes[1].rgb]
 const c=Math.cos(angle),s=Math.sin(angle)
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
   const k=4*(j*w+i)
   data.set([31,35,43,255],k)
   if(Math.hypot(i-w*.6-offset,j-h*.44)>width*.62)continue
   const sum=[0,0,0]
   for(let off=-blur;off<=blur;off++){
     const a=i-w*.6-offset+off,b=j-h*.44
     const u=width*.5+(mirror?-1:1)*(a*c+b*s),v=width/aspect*.704+b*c-a*s
     const n=panes.findIndex(p=>u>=p.x&&u<p.x+p.pw&&v>=p.y&&v<p.y+p.ph)
     const rgb=n<0||hidden.includes(n)?[22,19,30]:panes[n].rgb
     for(let l=0;l<3;l++)sum[l]+=rgb[l]/(1+2*blur)
   }
   for(let l=0;l<3;l++)data[k+l]=(sum[l]*(1-glare)+240*glare)*exposure
 }
 return detectPip(data,w,h,id,old,prior).get(id)
}
for(const params of [
 {width:31,angle:-.64,blur:1},
 {width:62,angle:.49,glare:.58,blur:2,mirror:true},
 {width:116,angle:.24,hidden:[0],blur:4,id:37},
 {width:90,angle:-.72,hidden:[2],blur:2,aspect:2.2,mirror:true},
 {width:55,angle:.87,hidden:[4],blur:2,mirror:true}
]){
 test('Pip '+JSON.stringify(params),()=>{
   const p=frame(params)
   assert.ok(p)
   assert.equal(p.mirrored,!!params.mirror)
   assert.ok(Math.abs(p.tilt-params.angle)<.09)
   assert.ok(Math.abs(p.x-.6)*360<params.width*.06)
   assert.ok(Math.abs(p.y-.44)*224<params.width*.06)
   assert.ok(Math.abs(p.w*360/params.width-.8712)<.075)
 })
}
test('Pip rejects backgrounds, scrambled lights and partial lookalikes',()=>{
 assert.equal(frame({hidden:[0,1,2,3,4]}),undefined)
 assert.equal(frame({hidden:[0,3]}),undefined)
 assert.equal(frame({swap:true}),undefined)
})
test('Pip recognises old cabin addresses',()=>assert.ok(frame({old:true,width:120,angle:.08})))

import {pipTrack,pipCentre} from '../public/chase.js'
test('no aim on a single sighting, outlier, obscured screen or stale reacquisition',()=>{
 const see=pipTrack()
 const a={x:.12,y:.4,w:.093,confidence:.96,lights:5,mirrored:false}
 const b={...a,x:.91}
 assert.equal(see(a,0),null)
 assert.equal(see(a,70),a)
 assert.equal(see(b,130),null)
 assert.equal(see(a,180),a)
 assert.equal(see(null,240),null)
 assert.equal(see(b,910),null)
 assert.equal(see(b,980),b)
})
test('rotating the screen keeps the target at the phone centre',()=>{
 const a=Math.PI/5
 const p=pipCentre({x:.5-.204*.2*Math.sin(a),y:.5+.204*.4*Math.cos(a),w:.1*.8712,tilt:a},500,2)
 assert.ok(Math.abs(p.x-.5)<1e-6&&Math.abs(p.y-.5)<1e-6)
})

test('Pip remains readable under dim, clipped, reflected and blurred conditions',()=>{
 for(const options of [{width:21,blur:1},{exposure:.23},{exposure:3.4},{glare:.86},{width:63,blur:6,id:3},{width:60,blur:5,id:4,exposure:.42}]){
   const p=frame(options)
   assert.ok(p?.lights>=4,JSON.stringify(options))
   assert.ok(Math.abs(p.x-.6)<.01)
 }
})
test('Three visible lamps track movement nearby only with a recent matching prior',()=>{
 const prior=frame()
 const hidden=[0,3]
 assert.equal(frame({hidden}),undefined)
 const next=frame({prior,hidden,offset:26})
 assert.equal(next.lights,3)
 assert.ok(Math.abs((next.x-prior.x)*360-26)<1.5)
 assert.ok(next.confidence>=.77)
 assert.equal(frame({hidden,prior:{...prior,x:.23}}),undefined)
 assert.equal(frame({hidden,prior,angle:-.32}),undefined)
 assert.equal(frame({hidden,prior,mirror:true}),undefined)
 assert.equal(frame({hidden,prior,width:90}),undefined)
 assert.equal(frame({hidden:[1,2,4],prior}),undefined)
 assert.equal(frame({prior,swap:true}),undefined)
 assert.equal(frame({prior,hidden:[0,1,2,3,4]}),undefined)
})

import {pursue,pursuitStart} from '../public/chase.js'
test('Fast and Turbo cover a three-laptop stage at a predictable rate without teleporting',()=>{
  function cross(speed,ratio){
    let q=pursuitStart(),t=0
    while(q.lock<1&&t<10){
      const next=pursue(q,{x:.9,y:.43},.04,t,ratio,speed)
      assert.ok(next.x>q.x&&next.x<=.9&&next.x-q.x<.05)
      q=next;t+=.04
    }
    assert.equal(q.x,.9)
    return t
  }
  const fast=cross(1,4.8)
  assert.ok(fast<2.2&&fast>1.6)
  assert.ok(cross(1.5,4.8)<fast)
  assert.ok(cross(.65,4.8)>fast)
  assert.ok(cross(1,6)<2.3)
})
test('four good lights can acquire a track, a triple by itself cannot',()=>{
 const see=pipTrack()
 const a={x:.15,y:.4,w:.12,confidence:.89,lights:4,mirrored:false}
 const weak={...a,confidence:.79,lights:3}
 assert.equal(see(weak,0),null)
 assert.equal(see(weak,50),null)
 assert.equal(see(a,100),null)
 assert.equal(see(a,150),a)
 assert.equal(see(weak,200),weak)
})
