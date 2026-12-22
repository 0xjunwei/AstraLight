// A stationary white reflection contributes roughly equally to all channels.
// Find patches where pink changes to green at the scheduled time. Pixels
// clipped in both frames contain no chroma information and are left out.
export function colourChange(pink,green,w,h,otherPins=[]){
 const size=w*h,fail=reason=>({best:null,boxes:[],reason})
 if(!pink||pink.length!==size*4||green?.length!==size*4)
   return fail('No matching colour frames. Hold still and try again.')
 const signal=new Uint8Array(size)
 let total=0,cores=0
 const bright=new Uint8Array(size)
 for(let p=0,i=0;p<size;p++,i+=4){
   const a=(pink[i]+pink[i+2])*.5,b=(green[i]+green[i+2])*.5
   const magenta=a-pink[i+1],lime=green[i+1]-b
   if(magenta<10||lime<10||a-b<10||green[i+1]-pink[i+1]<10||magenta+lime<42)continue
   signal[p]=Math.min(255,magenta+lime)
   // Light spilling onto hands also changes colour. Prefer the brighter
   // screen interior where two independent colour channels peak.
   if(a>=138 && green[i+1]>=151 && magenta+lime>=89){
     bright[p]=1;cores++
   }
   total++
 }
 if(total<7)return fail('No pink-to-green change. Tilt the screen away from the reflection and try again.')
 if(total>size*.52)return fail('Too much of the view changed colour. Move back or steady the camera.')
 if(cores>=24)for(let p=0;p<size;p++)if(!bright[p])signal[p]=0
 const queue=new Int32Array(total),parts=[]
 for(let i=0;i<size;i++){
   if(!signal[i])continue
   let l=w,r=0,t=h,b=0,n=1,sum=signal[i]
   queue[0]=i;signal[i]=0
   for(let j=0;j<n;j++){
     const p=queue[j],x=p%w,y=(p/w)|0
     l=Math.min(l,x);t=Math.min(t,y);r=Math.max(r,x);b=Math.max(b,y)
     for(let row=Math.max(0,y-1);row<=Math.min(h-1,y+1);row++){
       for(let col=Math.max(0,x-1);col<=Math.min(w-1,x+1);col++){
         const k=row*w+col
         if(signal[k]){sum+=signal[k];signal[k]=0;queue[n++]=k}
       }
     }
   }
   if(n>=5 && n>=.12*(r-l+1)*(b-t+1))parts.push({l,r,t,b,n,sum})
 }
 // A ceiling light can split one screen into two strips. Rejoin aligned
 // pieces only when the gap and overall dimensions fit a single display.
 const groups=[]
 for(const part of parts.sort((a,b)=>b.sum-a.sum).slice(0,40)){
   const mate=groups.find(q=>{
     const xOverlap=Math.min(q.r,part.r)-Math.max(q.l,part.l)+1
     const yOverlap=Math.min(q.b,part.b)-Math.max(q.t,part.t)+1
     const ww=Math.max(q.r,part.r)-Math.min(q.l,part.l)+1
     const hh=Math.max(q.b,part.b)-Math.min(q.t,part.t)+1
     if(Math.max(ww/hh,hh/ww)>4.8||(part.n+q.n)<.23*ww*hh)return false
     return (xOverlap>ww*.58 && -yOverlap<hh*.61) || (yOverlap>hh*.58 && -xOverlap<ww*.61)
   })
   if(!mate){groups.push(part);continue}
   mate.l=Math.min(mate.l,part.l);mate.t=Math.min(mate.t,part.t)
   mate.r=Math.max(mate.r,part.r);mate.b=Math.max(mate.b,part.b)
   mate.n+=part.n;mate.sum+=part.sum
 }
 const boxes=[]
 for(const g of groups){
   const bw=g.r-g.l+1,bh=g.b-g.t+1,x=(g.l+bw/2)/w,y=(g.t+bh/2)/h
   const fill=g.n/(bw*bh),ratio=Math.max(bw/bh,bh/bw)
   if(g.n<7||bw<2||bh<2||fill<.16||ratio>7)continue
   if(otherPins.some(p=>Math.abs(x-p.x)*w<Math.max(3,bw/2)&&Math.abs(y-p.y)*h<Math.max(3,bh/2)))continue
   const strength=Math.min(1,g.sum/(110*g.n))
   const score=strength*Math.min(1,Math.sqrt(g.n/25)) * Math.min(1,fill/.4) * Math.min(1,4.5/ratio)
   boxes.push({x,y,w:bw/w,h:bh/h,score,energy:g.sum*score})
 }
 boxes.sort((a,b)=>b.energy-a.energy)
 const [first,second]=boxes
 let reason=''
 if(!first||first.score<.40)reason='The visible colour change was too small. Move closer or tilt the screen.'
 else if(second && second.energy>first.energy*.55)reason='Two areas changed colour together. Pick the real screen in the preview.'
 return {best:reason?null:first,boxes:boxes.slice(0,6),reason}
}
