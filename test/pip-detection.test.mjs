import test from 'node:test'
import assert from 'node:assert/strict'
import {detectPip,drawPipStrip,drawHouse} from '../public/house.js'

function frame({width=52,angle=.34,id=4,aspect=.47,mirror=false,glare=0,blur=0,hidden=[],old=false,swap=false}={}){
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
   if(Math.hypot(i-w*.6,j-h*.44)>width*.62)continue
   const sum=[0,0,0]
   for(let off=-blur;off<=blur;off++){
     const a=i-w*.6+off,b=j-h*.44
     const u=width*.5+(mirror?-1:1)*(a*c+b*s),v=width/aspect*.704+b*c-a*s
     const n=panes.findIndex(p=>u>=p.x&&u<p.x+p.pw&&v>=p.y&&v<p.y+p.ph)
     const rgb=n<0||hidden.includes(n)?[22,19,30]:panes[n].rgb
     for(let l=0;l<3;l++)sum[l]+=rgb[l]/(1+2*blur)
   }
   for(let l=0;l<3;l++)data[k+l]=sum[l]*(1-glare)+240*glare
 }
 return detectPip(data,w,h,id).get(id)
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
