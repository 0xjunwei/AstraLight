// Match fixed background details outside the phone rectangles. A small
// translation of the camera should move the outlines, but not the artwork.
export function roomReference(){
 let base,patches=[],dx=0,dy=0
 return (data,w,h,boxes)=>{
   if(!data||data.length!==4*w*h)return [0,0]
   const stride=Math.max(1,Math.round(Math.max(w,h)/204))
   const width=Math.floor(w/stride),height=Math.floor(h/stride)
   const grid=new Uint8Array(width*height)
   const d=Math.max(1,Math.floor(stride/2))
   for(let y=0;y<height;y++)for(let x=0;x<width;x++){
     const i=(y*w+x)*stride*4
     const j=i+4*d,k=i+4*d*w,l=k+4*d
     grid[x+y*width]=(data[i]+data[j]+data[k]+data[l]+2*(data[i+1]+data[j+1]+data[k+1]+data[l+1])+data[i+2]+data[j+2]+data[k+2]+data[l+2])>>4
   }
   if(!base||base.length!==grid.length){
     base=grid;patches=[];dx=dy=0
     const screens=[...boxes.values()]
     for(let row=1;row<=6;row++)for(let col=1;col<=8;col++){
       const x=Math.floor(width*col/9),y=Math.floor(height*row/7)
       if(x<5||y<5||x>=width-5||y>=height-5)continue
       if(screens.some(b=>Math.abs(x/width-b.x)<(b.w||.08)*.64+5/width&&Math.abs(y/height-b.y)<(b.h||.14)*.64+5/height))continue
       let lo=255,hi=0
       for(let a=-3;a<=3;a++)for(let b=-3;b<=3;b++){
         const v=base[(y+a)*width+x+b];lo=Math.min(lo,v);hi=Math.max(hi,v)
       }
       if(hi-lo>40)patches.push({x,y})
     }
     return [0,0]
   }
   const votes=[]
   for(const {x,y} of patches){
     let score=Infinity,xx=0,yy=0
     const idx=y*width+x
     for(let v=Math.max(-9,3-y);v<=Math.min(9,height-4-y);v++)
       for(let u=Math.max(-11,3-x);u<=Math.min(11,width-4-x);u++){
         const shift=v*width+u
         let error=.6*(Math.abs(u)+Math.abs(v))
         for(let a=-3;a<=3&&error<score;a+=2){
           const start=idx+a*width
           for(let b=-3;b<=3;b+=2)error+=Math.abs(grid[start+shift+b]-base[start+b])
         }
         if(error<score){score=error;xx=u;yy=v}
       }
     if(score<16*21)votes.push([xx,yy])
   }
   const median=values=>values.sort((a,b)=>a-b)[values.length>>1]
   if(votes.length>=4){
     const x=median(votes.map(v=>v[0])),y=median(votes.map(v=>v[1]))
     const support=votes.filter(([a,b])=>Math.abs(a-x)<=1&&Math.abs(b-y)<=1)
     if(support.length>=Math.max(4,votes.length*.55)){
       dx=x/width;dy=y/height
       return [dx,dy]
     }
   }
   return null
 }
}

// Estimate the camera transform from matching screen corners. Coordinates
// are normalized to frame size so the preview and full sensor use one model.
const identity=[1,0,0,0,1,0,0,0]
function project(m,x,y){
 const z=1+m[6]*x+m[7]*y
 return [(m[0]*x+m[1]*y+m[2])/z,(m[3]*x+m[4]*y+m[5])/z]
}
// Least-squares planar transform. Fit current image -> original map so
// only the residual motion of a display changes its crop.
function plane(pairs){
 if(pairs.length<6)return
 const a=Array.from({length:8},()=>new Float64Array(9))
 function add(row){
   for(let i=0;i<8;i++)for(let j=i;j<=8;j++)a[i][j]+=row[i]*row[j]
 }
 for(const [x,y,u,v] of pairs){
   add([x,y,1,0,0,0,-u*x,-u*y,u])
   add([0,0,0,x,y,1,-v*x,-v*y,v])
 }
 for(let i=0;i<8;i++)for(let j=0;j<i;j++)a[i][j]=a[j][i]
 for(let i=0;i<8;i++){
   let k=i
   for(let j=i+1;j<8;j++)if(Math.abs(a[j][i])>Math.abs(a[k][i]))k=j
   if(Math.abs(a[k][i])<1e-9)return
   const tmp=a[k];a[k]=a[i];a[i]=tmp
   const pivot=a[i][i]
   for(let c=i;c<9;c++)a[i][c]/=pivot
   for(let j=0;j<8;j++)if(i!==j){
     const factor=a[j][i]
     for(let c=i;c<9;c++)a[j][c]-=factor*a[i][c]
   }
 }
 const m=a.map(row=>row[8])
 // Reject degenerate or inverted fits from coincident or misread screens.
 if(!m.every(Number.isFinite)||m[0]*m[4]-m[1]*m[3]<.09)return
 if(Math.min(1+m[6],1+m[7],1+m[6]+m[7])<.22)return
 return m
}
function pairsOf(ref,point){
 const pairs=[]
 point.corners?.forEach((p,i)=>{
   const q=ref.corners?.[i]
   if(p&&q)pairs.push([...p,...q])
 })
 return pairs
}
function medianValue(v){return v.sort((a,b)=>a-b)[v.length>>1]}

export function stableMap(anchors){
 let previous=identity
 const background=roomReference()
 return (updates,w,h,data)=>{
   const group=[]
   for(const [id,point] of updates){
     const ref=anchors.get(id)
     if(!ref)continue
     const size=Math.min(ref.w*w,ref.h*h)||70
     group.push({id,point,ref,size,pairs:pairsOf(ref,point)})
   }
   const moves=new Map()
   if(!group.length)return moves
   // If the last other reference goes out of frame, hold the crop until
   // another screen is visible. A lone blob cannot explain camera travel.
   if(group.length<2&&anchors.size>1)return moves
   if(anchors.size===1){
     const shift=background(data,w,h,anchors)
     if(!shift)return moves
     const [sx,sy]=shift
     const {id,point,ref}=group[0]
     moves.set(id,[point.x-ref.x-sx,point.y-ref.y-sy])
     return moves
   }
   const errors=(m,g)=>{
     const {point:p,ref:r,pairs}=g
     const [u,v]=project(m,p.x,p.y)
     let sum=0
     for(const [x,y,a,b] of pairs){
       const t=project(m,x,y)
       sum+=((t[0]-a)*w)**2+((t[1]-b)*h)**2
     }
     return pairs.length>=3?Math.sqrt(sum/pairs.length):Math.hypot((u-r.x)*w,(v-r.y)*h)
   }
   let best=null
   function consider(m){
     if(!m)return
     let score=0
     const fixed=[]
     for(const g of group){
       const err=errors(m,g),limit=Math.max(2.4,.028*g.size)
       if(err<=limit){fixed.push(g);score+=1-.33*(err/limit)**2}
     }
     if(fixed.length>=2&&(!best||score>best.score))best={m,fixed,score}
   }
   consider(identity);consider(previous)
   // Edge tracking has centres without coded corners. Test the pan implied
   // by each centre, requiring agreement from at least two displays.
   if(group.every(g=>!g.pairs.length)){
     for(const {point,ref} of group){
       consider([1,0,ref.x-point.x,0,1,ref.y-point.y,0,0])
     }
   }
   // Score whole displays, never individual LEDs. Two stationary phones
   // can explain translation, zoom, roll and perspective on a tabletop.
   consider(plane(group.flatMap(g=>g.pairs)))
   if(!best||best.fixed.length<group.length){
     for(let i=0;i<group.length;i++)for(let j=0;j<i;j++){
       const a=group[i],b=group[j]
       consider(plane([...a.pairs,...b.pairs]))
     }
   }
   if(best){
     const fit=plane(best.fixed.flatMap(g=>g.pairs))
     if(fit&&best.fixed.every(g=>errors(fit,g)<=Math.max(2.4,.028*g.size)))best.m=fit
     previous=best.m
   }else{
     // On two displays a lone movement must not drag the still phone.
     // Use the prior projection if any one phone still agrees with it.
     const still=group.some(g=>errors(previous,g)<Math.max(3,g.size*.04))
     if(!still){
       const sx=medianValue(group.map(g=>g.ref.x-g.point.x))
       const sy=medianValue(group.map(g=>g.ref.y-g.point.y))
       const shifted=[1,0,sx,0,1,sy,0,0]
       if(group.filter(g=>errors(shifted,g)<Math.max(4,g.size*.06)).length<2)return moves
       previous=shifted
     }
   }
   for(const g of group){
     if(best?.fixed.includes(g)){moves.set(g.id,[0,0]);continue}
     const {point:p,ref:r}=g
     const [u,v]=project(previous,p.x,p.y)
     if(!Number.isFinite(u+v))continue
     if(Math.hypot((u-r.x)*w,(v-r.y)*h)<Math.max(3,g.size*.035))moves.set(g.id,[0,0])
     else moves.set(g.id,[u-r.x,v-r.y])
   }
   return moves
 }
}
