// With two displays the change in their separation gives a displacement,
// but either display could have moved. Test both proposed camera motions
// against small, high-contrast patches outside the screens. Keep only the
// sampled luminance differences from the last good pair of measurements.
function outside(x,y,w,h,pair){
 return pair.every(({p})=>{
   const a=p.roll||0,c=Math.cos(a),s=Math.sin(a)
   const u=x-p.x*w,v=y-p.y*h
   return Math.abs(c*u+s*v)>p.w*w*.65+9 || Math.abs(c*v-s*u)>p.h*h*.85+9
 })
}
const luma=(data,w,x,y)=>{
 const i=4*(Math.round(y)*w+Math.round(x))
 return (data[i]+2*data[i+1]+data[i+2])*.25
}
function features(data,w,h,pair){
 const patches=[],step=Math.max(7,Math.floor(Math.min(w,h)/42))
 for(let y=8;y<h-8;y+=step)for(let x=8;x<w-8;x+=step){
   if(!outside(x,y,w,h,pair))continue
   const value=luma(data,w,x,y)
   const dx=luma(data,w,x+5,y)-value,dy=luma(data,w,x,y+5)-value
   if(Math.max(Math.abs(dx),Math.abs(dy))<25)continue
   patches.push({x,y,dx,dy})
 }
 return patches
}
function support(samples,data,w,h,pair,{p,prior}){
 const zoom=Math.sqrt((p.w*p.h)/(prior.w*prior.h)),angle=p.roll-(prior.roll||0)
 const c=zoom*Math.cos(angle),s=zoom*Math.sin(angle)
 let votes=0
 for(const f of samples){
   const u=f.x-prior.x*w,v=f.y-prior.y*h
   const cx=p.x*w+c*u-s*v,cy=p.y*h+s*u
   if(cx<12||cx>w-13||cy<12||cy>h-13||!outside(cx,cy,w,h,pair))continue
   let error=Infinity
   for(let i=-2;i<=2;i+=2)for(let j=-2;j<=2;j+=2){
     const x=cx+i,y=cy+j,mid=luma(data,w,x,y)
     const dx=luma(data,w,x+c*5,y+s*5)-mid,dy=luma(data,w,x-s*5,y+c*5)-mid
     error=Math.min(error,Math.abs(dx-f.dx)+Math.abs(dy-f.dy))
   }
   if(error<25)votes++
 }
 return votes
}
export function cameraReference(){
 let samples=[],size='',fixed,when=-Infinity
 return (pair,data,w,h,time,changed)=>{
   const current=w+'x'+h
   const previous=size===current?samples:[]
   samples=data?.length===w*h*4?features(data,w,h,pair):[]
   size=current
   if(!changed)return
   const [a,b]=pair
   if(previous.length>=4&&samples.length){
     const left=support(previous,data,w,h,pair,a),right=support(previous,data,w,h,pair,b)
     if(Math.abs(left-right)>=Math.max(4,.27*Math.max(left,right))){
       fixed=left>right?a.id:b.id;when=time
       return fixed
     }
   }
   // When the table is blank, retain the stationary reference through
   // an ambiguous pan or a short dropout rather than swapping on jitter.
   if(time-when<700&&fixed!==undefined&&pair.some(p=>p.id===fixed)&&
     (a.travel+5>b.travel*.48 || a.id===fixed))return fixed
   if(b.travel<a.travel+3)return
   fixed=a.id;when=time
   return fixed
 }
}
