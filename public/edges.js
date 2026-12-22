import {rimPixels,findRim} from './rim.js?v=21'
// After a scan the screen dimensions and IDs are known. Search locally for
// opposite, parallel colour boundaries. A moving flake or reflection rarely
// crosses the same boundary on most of the sample lines.
function axis(data,w,h,cx,cy,span,cross,vertical,wide=false){
 const limit=vertical?h:w,other=vertical?w:h
 const stride=vertical?w*4:4,step=vertical?4:w*4
 const radius=Math.ceil(wide?Math.min(limit*.48,span*1.15):Math.min(72,span*.48,Math.min(span,cross)*.68))
 const tolerance=Math.max(2,Math.round(span*(wide?.12:.06)))
 const origin=Math.round(cx-span/2),length=Math.round(span)
 const start=Math.max(3,origin-radius),end=Math.min(limit-3,origin+length+radius+tolerance)
 if(start>=end||cross<10||span<10)return
 const samples=[],lengthPx=end-start+1
 let lines=0
 for(let j=-5;j<=5;j++){
   const y=Math.round(cy+cross*j*.064)
   if(y<0||y>=other)continue
   lines++
   const energy=new Float32Array(lengthPx)
   samples.push({offset:y-cy,energy})
   for(let v=start,i=y*step+start*stride;v<=end;v++,i+=stride){
     const a=i-2*stride,b=i+stride
     const diff=Math.max(Math.abs(data[a]-data[b]),Math.abs(data[a+1]-data[b+1]),Math.abs(data[a+2]-data[b+2]))
     energy[v-start]+=Math.min(1,Math.max(0,(diff-9)/31))
   }
 }
 if(lines<8)return
 let best=0,centre,extent,incline
 const energy=new Float32Array(lengthPx)
 // Desk cameras often see a slightly tilted phone. Vote along a few
 // plausible inclinations using the same sampled pixels for every angle.
 for(const slope of [0,-.05,.05,-.10,.10,-.16,.16]){
   energy.fill(0)
   for(const row of samples){
     const shift=Math.round(row.offset*slope)
     for(let i=Math.max(0,-shift);i<Math.min(lengthPx,lengthPx-shift);i++)energy[i]+=row.energy[i+shift]
   }
   const strength=v=>(energy[v-start-1]+2*energy[v-start]+energy[v-start+1])/(4*lines)
   for(let l=start+1;l<=origin+radius&&l<end;l++){
     const a=strength(l)
     if(a<.21)continue
     for(let r=Math.max(l+length-tolerance,start+1);r<=Math.min(l+length+tolerance,end-1);r++){
       const b=strength(r)
       if(b<.21)continue
       const score=Math.min(a,b)*.65+Math.max(a,b)*.35-.17*Math.abs(r-l-span)/tolerance-.21*Math.abs((l+r)/2-cx)/radius-.27*Math.abs(slope)
       if(score>best){best=score;centre=(l+r)/2;extent=r-l;incline=slope}
     }
   }
 }
 if(best>(wide?.35:.27))return {centre,extent,incline}
}

export function followEdges(data,w,h,tracks,group,measurement){
 const found=new Map()
 if(data?.length!==w*h*4)return found
 let bins
 for(const {id,aspect,rim} of group){
   const p=tracks.get(id)
   if(!p?.w||!p.h)continue
   if(Number.isInteger(rim)){
     // A missing ID must never fall through to unlabelled case edges.
     // Prefer the uncompressed measurement, with local colour matching
     // for webcams and cameras that missed the calibration dots.
     let fit=measurement?.rims?.[rim]
     if(!fit||Math.abs(Math.log((fit.w*w/(fit.h*h))/(aspect/1000||p.w*w/(p.h*h))))>.19 ||
       Math.abs(Math.log(fit.w*fit.h/(p.w*p.h)))>.78){
       bins??=rimPixels(data,w,h)
       fit=findRim(bins[rim],w,h,p,aspect)
     }
     if(fit)found.set(id,{...fit,rim:true})
     continue
   }
   let bw=p.w*w,bh=p.h*h
   if(aspect && (aspect>1000)!==(bw>bh) && Math.abs(Math.log(bw/bh))>.25)[bw,bh]=[bh,bw]
   // A handheld camera can move more than the narrow search radius in
   // one relay frame. Widen it after a miss, requiring stronger evidence.
   const wide=p.miss>=1
   const left=axis(data,w,h,p.x*w,p.y*h,bw,bh,false,wide)
   if(!left)continue
   const top=axis(data,w,h,p.y*h,left.centre,bh,bw,true,wide)
   if(!top)continue
   const x=left.centre/w,y=top.centre/h
   // The artwork can change colour completely. Require a lit display,
   // reject an empty black bezel, and never take over a neighbour's pin.
   let lit=0,colour=0
   for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++){
     const at=4*(Math.floor(top.centre+j*top.extent*.16)*w+Math.floor(left.centre+i*left.extent*.16))
     const r=data[at],g=data[at+1],b=data[at+2]
     if(Math.max(r,g,b)>43)lit++
     if(Math.max(r,g,b)-Math.min(r,g,b)>18)colour++
   }
   if(lit<5||(wide&&colour<4))continue
   if(group.some(q=>{
     const t=tracks.get(q.id)
     return q.id!==id&&t&&Math.abs(x-t.x)<.38*t.w&&Math.abs(y-t.y)<.38*t.h
   }))continue
   found.set(id,{x,y,roll:Math.atan((top.incline-left.incline)/2),w:(bw*.8+left.extent*.2)/w,h:(bh*.8+top.extent*.2)/h})
 }
 // If two search windows converge on the same screen, hold both.
 const candidates=[...found]
 for(const [id,p] of candidates)for(const [other,q] of candidates){
   if(other!==id&&Math.abs(p.x-q.x)<.45*Math.min(p.w,q.w)&&Math.abs(p.y-q.y)<.45*Math.min(p.h,q.h)){
     found.delete(id);found.delete(other)
   }
 }
 return found
}
