// A narrow continuous line around the drawable viewport. The four colours
// identify small demo groups even when their cases touch or cross.
export const rimColors=['#36ff79','#ff429a','#ffb328','#11e4f5']
const thickness=.021,inset=.009
export function drawRim(ctx,w,h,index){
 const d=Math.max(1,Math.min(w,h)*thickness)
 ctx.save()
 ctx.setTransform(1,0,0,1,0,0)
 ctx.strokeStyle=rimColors[index]
 ctx.lineWidth=d
 const left=d/2+inset*Math.min(w,h)
 ctx.strokeRect(left,left,w-2*left,h-2*left)
 ctx.restore()
}
function hue(r,g,b){
 if(g-r>24 && g-b>15 && g-b>(g-r)*.24)return 0
 if(r-g>18 && b-g>6 && b-r<55)return 1
 if(r-b>23 && g-b>10 && r-g>7)return 2
 if(g-r>22 && b-r>20 && b-g<.8*(g-r)+9)return 3
 return -1
}
// Vote for lines across the whole image, not just near the last position.
// This makes a jump between compressed camera frames recoverable.
export function rimPixels(data,w,h){
 const bins=rimColors.map(()=>[])
 for(let i=0;i<w*h;i++){
   const k=hue(data[i*4],data[i*4+1],data[i*4+2])
   if(k>=0)bins[k].push(i%w+.5,Math.floor(i/w)+.5)
 }
 return bins
}
function peaks(hist,n,span,radius){
 let sum=0,best=[]
 for(let i=0;i<n;i++){
   sum+=hist[i]
   if(i>2*radius)sum-=hist[i-2*radius-1]
   if(sum<span*.22)continue
   const v=i-radius
   const last=best.at(-1)
   if(last && v-last.v<radius*3+1){
     if(sum>last.sum){last.v=v;last.sum=sum}
   }else best.push({v,sum})
 }
 return best.sort((a,b)=>b.sum-a.sum).slice(0,8)
}
function pairs(hist,n,length,cross,radius){
 const lines=peaks(hist,n,cross,radius)
 const result=[]
 for(const a of lines)for(const b of lines){
   const scale=(b.v-a.v)/length
   if(scale<.68||scale>1.4)continue
   const strength=Math.min(a.sum,b.sum)/cross
   result.push({mid:(a.v+b.v)*.5,scale,strength})
 }
 return result
}
// Apply the same geometry checks to camera measurements and local retries.
// Compare aspect in camera pixels, and reject crops that leave the image.
export function validRim(fit,w,h,p,aspect){
 if(!fit||!p?.w||!p.h||!(fit.w>0&&fit.h>0))return false
 const a=fit.roll||0,c=Math.abs(Math.cos(a)),s=Math.abs(Math.sin(a))
 const width=fit.w*w,height=fit.h*h
 const expected=aspect/1000 || p.w*w/(p.h*h)
 const marginX=Math.min(fit.x,1-fit.x)*w-(width*c+height*s)/2
 const marginY=Math.min(fit.y,1-fit.y)*h-(height*c+width*s)/2
 return marginX>=-2 && marginY>=-2 &&
   Math.abs(Math.log(width/height/expected))<.15 &&
   Math.abs(Math.log(fit.w*fit.h/(p.w*p.h)))<.7
}
export function findRim(points,w,h,p,aspect){
 if(!p?.w||!p.h||!points)return
 let bw=p.w*w,bh=p.h*h
 if(aspect && (aspect>1000)!==(bw>bh))[bw,bh]=[bh,bw]
 const short=Math.min(bw,bh),line=Math.max(1,short*(thickness+2*inset))
 if(short<18||points.length<1.1*(bw+bh))return
 const pad=Math.ceil(Math.hypot(w,h)),n=2*pad+1
 const X=new Uint32Array(n),Y=new Uint32Array(n)
 const radius=Math.max(1,Math.ceil(short*thickness*.81))
 const candidates=[]
 // Bound work when a background object fills the image with one colour.
 const step=2*Math.ceil(points.length/32000)
 for(let j=-19;j<=19;j++){
   const a=j*.025,c=Math.cos(a),s=Math.sin(a)
   X.fill(0);Y.fill(0)
   for(let k=0;k<points.length;k+=step){
     const x=points[k],y=points[k+1]
     X[pad+Math.round(c*x+s*y)]++
     Y[pad+Math.round(c*y-s*x)]++
   }
   const xs=pairs(X,n,bw-line,bh,radius),ys=pairs(Y,n,bh-line,bw,radius)
   for(const u of xs)for(const v of ys){
     const error=Math.abs(Math.log(u.scale/v.scale))
     if(error>.16)continue
     const x=(u.mid-pad)*c-(v.mid-pad)*s,y=(v.mid-pad)*c+(u.mid-pad)*s
     const strength=Math.min(u.strength,v.strength)+.28*(u.strength+v.strength)
     const rank=strength/(1+error*2+.24*Math.abs(Math.log(u.scale))+.12*Math.hypot(x/w-p.x,y/h-p.y))
     candidates.push({rank,x,y,c,s,a,bw:(bw-line)*u.scale,bh:(bh-line)*v.scale})
   }
 }
 // A reflection can outvote the real edge. Try the next strong fit
 // if the winning lines don't actually enclose a coloured rectangle.
 candidates.sort((a,b)=>b.rank-a.rank)
 for(const candidate of candidates.slice(0,6)){
   const fit=refineRim(points,w,h,candidate,radius)
   if(validRim(fit,w,h,p,aspect))return fit
 }
}
function refineRim(points,w,h,best,radius){
 // Refine each edge using its own visible samples. A bright toolbar, an
 // interior firework or an unrelated object must not pass as a rectangle.
 const {x,y,c,s,a}=best
 const sides=Array.from({length:4},()=>({sum:0,count:0,mask:0}))
 for(let i=0;i<points.length;i+=2){
   const dx=points[i]-x,dy=points[i+1]-y
   const u=c*dx+s*dy,v=c*dy-s*dx
   const du=Math.abs(Math.abs(u)-best.bw/2),dv=Math.abs(Math.abs(v)-best.bh/2)
   if(Math.min(du,dv)>radius+1.5)continue
   const along=du<dv?v/best.bh:u/best.bw
   if(Math.abs(along)>.49)continue
   const side=sides[du<dv?(u<0?0:1):(v<0?2:3)]
   side.mask|=1<<Math.floor((along+.5)*10)
   side.count++;side.sum+=du<dv?u:v
 }
 const coverage=sides.map(q=>q.mask.toString(2).split('1').length-1)
 if(Math.min(...coverage)<4||coverage.reduce((a,b)=>a+b,0)<25)return
 const [l,r,t,b]=sides.map(q=>q.sum/q.count)
 const d=Math.min(r-l,b-t)*(thickness+2*inset)/(1-thickness-2*inset)
 return {x:(x+c*(l+r)/2-s*(t+b)/2)/w,y:(y+s*(l+r)/2+c*(t+b)/2)/h,
   w:(r-l+d)/w,h:(b-t+d)/h,roll:a,rim:true}
}
