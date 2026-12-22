import {rimPixels,findRim} from './rim.js?v=23'

// Bootstrap viewport dimensions from the four same-colour calibration
// lights for each of the first four phone IDs. Send normalized rectangles
// in the existing encrypted camera packet, without uploading raw pixels.
function seed(dots,w,h){
 if(dots.length!==4)return
 const [a,b,c,d]=dots.slice().sort((p,q)=>p.y-q.y)
 const [tl,tr]=a.x<b.x?[a,b]:[b,a], [bl,br]=c.x<d.x?[c,d]:[d,c]
 const dist=(p,q)=>Math.hypot(q.x-p.x,q.y-p.y)
 const width=(dist(tl,tr)+dist(bl,br))/2,height=(dist(tl,bl)+dist(tr,br))/2
 const short=Math.min(width,height)/.85
 if(short<18||Math.abs(dist(tl,br)-dist(tr,bl))>short*.3||
   Math.abs(dist(tl,tr)-dist(bl,br))>width*.15||Math.abs(dist(tl,bl)-dist(tr,br))>height*.15||
   dots.some(p=>p.d<short*.035||p.d>short*.15))return
 return {x:(a.x+b.x+c.x+d.x)/(4*w),y:(a.y+b.y+c.y+d.y)/(4*h),
   w:(width+short*.15)/w,h:(height+short*.15)/h}
}
export function sensorTracker(){
 let last='',models=[],expires=0,playingUntil=0
 return (raw,w,h,dots)=>{
   const size=w+'x'+h,now=performance.now()
   if(size!==last||now>expires){models=[];last=size;playingUntil=0}
   const targets=[0,1,3,2].map(k=>seed(dots.filter(p=>p.k===k),w,h))
   // Don't interpret the coloured sparks of a running show as a fresh ID.
   if(now>=playingUntil && targets.some(Boolean)){
     targets.forEach((p,i)=>{if(p)models[i]=p})
     expires=now+9000
   }
   if(!models.length)return
   const bins=rimPixels(raw,w,h)
   return models.map((pin,id)=>{
     const rect=findRim(bins[id],w,h,pin)
     if(!rect)return null
     models[id]=rect;expires=now+8000;playingUntil=now+1200
     return rect
   })
 }
}
