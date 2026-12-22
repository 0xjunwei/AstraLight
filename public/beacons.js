// Corner lights are drawn in display space, outside the moving scene's
// transform. Opposite corners match. The two diagonals encode 16 IDs.
const colors=['#ec09d3','#08e635','#08dbee','#f62b06']
const inset=.075,diameter=.086
// Keep about five sampled pixels across a marker. Large, close-up screens
// need much less of the image for tracking than distant ones do.
export function markerSize(pin,width,height){
 const short=Math.min(pin?.w*width,pin?.h*height)
 return short>0?Math.max(38,Math.min(86,Math.ceil(5000/short))):86
}
// Use red before cyan for a three-phone demo. Cyan has lower contrast
// against the brightest parts of Snowfall.
function pair(tag){
 const k=tag===2?3:tag===3?2:tag
 return [k%4,(k%4+(k>>2))%4]
}
export function drawBeacons(c,w,h,k,dot){
 if(!Number.isInteger(k))return
 const short=Math.min(w,h),d=short*inset,r=short*(dot?dot/1000:diameter)/2
 const [a,b]=pair(k)
 c.save();c.setTransform(1,0,0,1,0,0);c.globalAlpha=1
 for(const [x,y,i] of [[d,d,a],[w-d,d,b],[w-d,h-d,a],[d,h-d,b]]){
   c.beginPath();c.arc(x,y,1.46*r,0,Math.PI*2);c.fillStyle='#03061b';c.fill()
   c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=colors[i];c.fill()
 }
 c.restore()
}
function tint(r,g,b){
 if(r-g>49 && b-g>42 && Math.abs(r-b)<107)return 1
 if(g-r>47 && g-b>36)return 2
 if(g-r>45 && b-r>54 && Math.abs(g-b)<82)return 3
 if(r-g>65 && r-b>86 && g-b<86)return 4
 return 0
}
export function centres(data,w,h){
 const n=w*h,map=new Uint8Array(n),queue=new Int32Array(n),dots=[]
 for(let i=0;i<n;i++)map[i]=tint(data[i*4],data[i*4+1],data[i*4+2])
 for(let i=0;i<n;i++){
   const color=map[i]
   if(!color)continue
   let count=1,x0=w,x1=0,y0=h,y1=0,sx=0,sy=0
   queue[0]=i;map[i]=0
   for(let j=0;j<count;j++){
     const p=queue[j],x=p%w,y=(p/w)|0
     sx+=x;sy+=y;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)
     for(let yy=Math.max(0,y-1);yy<=Math.min(h-1,y+1);yy++){
       for(let xx=Math.max(0,x-1);xx<=Math.min(w-1,x+1);xx++){
         const q=yy*w+xx
         if(map[q]===color){map[q]=0;queue[count++]=q}
       }
     }
   }
   const bw=x1-x0+1,bh=y1-y0+1
   if(count<6||bw>h*.25||bw<bh*.48||bh<bw*.48||count<bw*bh*.43)continue
   const x=sx/count+.5,y=sy/count+.5,d=Math.sqrt(count*4/Math.PI)
   // Require a dark surround. Pink light bouncing off skin, the sky and
   // the flecks in fireworks are not enclosed by the printed dark rim.
   let dark=0
   for(let a=0;a<12;a++){
     const xx=Math.floor(x+Math.cos(a*Math.PI/6)*d*.637)
     const yy=Math.floor(y+Math.sin(a*Math.PI/6)*d*.637)
     if(xx<0||xx>=w||yy<0||yy>=h)continue
     const off=(yy*w+xx)*4
     if(Math.max(data[off],data[off+1],data[off+2])<156)dark++
   }
   const mid=(Math.floor(y)*w+Math.floor(x))*4
   if(dark>=3 && tint(data[mid],data[mid+1],data[mid+2])===color)dots.push({x,y,d,k:color-1,dark})
 }
 return dots.sort((a,b)=>b.dark-a.dark||b.d-a.d).slice(0,112)
}
// Rebuild a rectangle from two diagonal marks and the phone viewport.
// A third corner confirms it. This works anywhere in the camera image,
// including after a complete occlusion or a move past a neighbouring phone.
export function detectBeacons(data,w,h,screens,measurement){
 if(measurement){w=measurement.w;h=measurement.h}
 const found=new Map()
 if((!measurement&&data?.length!==w*h*4)||!screens.length)return found
 const dots=measurement?.dots??centres(data,w,h),bins=colors.map((_,i)=>dots.filter(p=>p.k===i))
 const matches=[]
 for(const {id,tag,aspect,dot,legacy} of screens){
   const edge=legacy ? .147:inset,diam=legacy ? .151:dot?dot/1000:diameter
   if(!Number.isInteger(tag))continue
   const [a,b]=pair(tag)
   const ratio=(aspect||500)/1000
   const aw=Math.max(1,ratio)-2*edge,ah=Math.max(1,1/ratio)-2*edge
   const diag=Math.hypot(aw,ah)
   const options=[]
   for(let sign of [1,-1]){
     const ends=bins[sign===1?a:b],others=bins[sign===1?b:a]
     for(const p of ends)for(const q of ends){
       if(q===p||q.d>p.d*1.9||p.d>q.d*1.9)continue
       const dx=q.x-p.x,dy=q.y-p.y
       const size=Math.hypot(dx,dy)/diag,d=size*diam
       if(d<2 || Math.abs(p.d-d)>d*.65||Math.abs(q.d-d)>d*.65)continue
       const angle=Math.atan2(dy,dx)-Math.atan2(ah,aw*sign)
       if(Math.cos(angle)<.78)continue
       const vx=Math.cos(angle)*aw*size*sign,vy=Math.sin(angle)*aw*size*sign
       const points=[p,q]
       // Keep the same corner order even when a different diagonal wins.
       const corners=sign===1?[p,null,q,null]:[null,p,null,q]
       let corner=sign===1?1:0
       let cost=.32*Math.abs(Math.sin(angle))+.16*(Math.abs(p.d-d)+Math.abs(q.d-d))/d
       for(const [x,y] of [[p.x+vx,p.y+vy],[q.x-vx,q.y-vy]]){
         let nearest=null,best=.148*size+1
         for(const r of others){
           if(points.includes(r)||Math.abs(r.d-d)>.68*d)continue
           const dist=Math.hypot(r.x-x,r.y-y)
           if(dist<best){nearest=r;best=dist}
         }
         if(nearest){points.push(nearest);cost+=best/size;corners[corner]=nearest}
         corner+=2
       }
       if(points.length<3)continue
       const x=points.length===4?points.reduce((sum,r)=>sum+r.x,0)/4:(p.x+q.x)/2
       const y=points.length===4?points.reduce((sum,r)=>sum+r.y,0)/4:(p.y+q.y)/2
       const ww=(aw+2*edge)*size,hh=(ah+2*edge)*size
       cost+=points.length===3?.65:0
       cost+=points.reduce((n,z)=>n+12-z.dark,0)*.005
       options.push({id,points,corners,cost,x,y,ww,hh,angle:Math.atan2(Math.sin(angle),Math.cos(angle))})
     }
   }
   options.sort((a,b)=>a.cost-b.cost)
   const m=options[0]
   if(!m)continue
   // Don't pick a winner when two distinct clusters fit equally well.
   if(options.some(o=>o.cost<m.cost+.14&&Math.hypot(o.x-m.x,o.y-m.y)>.36*Math.min(m.ww,m.hh)))continue
   matches.push(m)
 }
 const used=new Set()
 for(const m of matches.sort((a,b)=>a.cost-b.cost)){
   if(m.points.some(p=>used.has(p)))continue
   if([...found.values()].some(p=>Math.abs(p.x*w-m.x)<.43*Math.min(p.w*w,m.ww) &&
     Math.abs(p.y*h-m.y)<.43*Math.min(p.h*h,m.hh)))continue
   for(const p of m.points)used.add(p)
   found.set(m.id,{x:m.x/w,y:m.y/h,w:m.ww/w,h:m.hh/h,confirmed:m.points.length,roll:m.angle,
     corners:m.corners.map(p=>p&&[p.x/w,p.y/h])})
 }
 return found
}
