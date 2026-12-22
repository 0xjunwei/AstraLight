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
     if(support.length>=Math.max(4,votes.length*.55)){dx=x/width;dy=y/height}
   }
   return [dx,dy]
 }
}
