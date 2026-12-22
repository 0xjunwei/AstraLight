import {leadAt} from './bells.js?v=14'
import {flightPlan} from './flight.js?v=14'

// Reflow against the original scan. After rotation, the old width would
// count part of the new screen as a gap. Keep the long edge constant.
export function rotatedPins(initial,current,pins){
 const result=new Map(pins)
 for(const p of current){
   const start=initial.find(q=>q.id===p.id)?.aspect/1000,end=p.aspect/1000
   const pin=pins.get(p.id)
   if(!pin?.w||!pin.h||!start||!end||(start<1)===(end<1))continue
   result.set(p.id,{...pin,w:pin.w*Math.min(1,end)/Math.min(1,start),
     h:pin.h*Math.max(1,start)/Math.max(1,end)})
 }
 return result
}

// Insert the space between lit edges, in the same units as the tiles.
// Convert each axis separately because the camera frame is not square.
function spaceRows(box,rows,pins,gap){
 if(!gap || gap==='touch' || box.tiles.length<2)return box
 if(gap==='auto'&&!box.all)return box
 const tiles=new Map(box.tiles.map(b=>[b.id,{...b,w:b.w*box.ratio,x:b.x*box.ratio}]))
 let measured=0,spaces=0
 function between(a,b,axis,extent){
   const l=tiles.get(a.id),r=tiles.get(b.id)
   const unit=(Math.min(l.w,l.h)+Math.min(r.w,r.h))/2
   if(gap!=='auto')return unit*gap
   const p=pins.get(a.id),q=pins.get(b.id)
   if(!p?.[extent]||!q?.[extent])return 0
   const blank=q[axis]-p[axis]-(p[extent]+q[extent])/2
   measured++
   return Math.min(unit*2,Math.max(0,blank)*(l[extent]+r[extent])/(p[extent]+q[extent]))
 }
 let width=0,extraY=0
 const groups=rows.map((row,i)=>{
   if(i){
     // Use the median vertical clearance of nearest-column neighbours.
     const prev=rows[i-1]
     const values=row.map(b=>{
       const a=prev.reduce((p,q)=>Math.abs(b.x-q.x)<Math.abs(b.x-p.x)?q:p)
       return between(a,b,'y','h')
     }).sort((a,b)=>a-b)
     const dy=values[Math.floor(values.length/2)]
     if(dy>0)spaces++
     extraY+=dy
   }
   let end=0
   for(const [j,p] of row.entries()){
     const tile=tiles.get(p.id)
     const dx=j?between(row[j-1],p,'x','w'):0
     if(dx>0)spaces++
     tile.x=end+dx;tile.y+=extraY
     end=tile.x+tile.w
   }
   width=Math.max(width,end)
   return {row,end}
 })
 const height=1+extraY,ratio=Math.max(.04,Math.min(32,width/height))
 for(const {row,end} of groups)for(const p of row){
   const b=tiles.get(p.id)
   b.x=(b.x+(width-end)/2)/width;b.w/=width
   b.y/=height;b.h/=height;b.ratio=ratio
 }
 return {...box,tiles:[...tiles.values()],ratio,measured,spaces}
}


// Work in units of the camera's width. Each measured rectangle is the
// lit viewport, so the space outside it includes the bezel, phone case,
// browser controls and any table visible between adjacent screens.
function cameraLayout(screen,rows,pins,kind){
 const median=a=>a.sort((a,b)=>a-b)[a.length>>1]
 const sizes=screen.map(p=>({...p,...pins.get(p.id)}))
 if(sizes.some(b=>!Number.isFinite(b.w+b.h)||b.w<=0||b.h<=0))return
 const camera=median(sizes.map(b=>b.aspect*b.h/b.w))
 if(camera<.2||camera>5)return
 // Correct a common camera roll using the top and bottom edges observed
 // in the scan. Do not mistake staggered phone centres for a tilted room.
 const angles=[]
 for(const phone of sizes)if(!phone.corners&&Number.isFinite(phone.roll))angles.push(phone.roll)
 for(const phone of sizes)if(phone.corners){
   const {corners}=phone,local=[]
   for(const [l,r] of [[0,1],[3,2]]){
     const a=corners[l],b=corners[r]
     if(a&&b&&b[0]>a[0])local.push(Math.atan2((b[1]-a[1])/camera,b[0]-a[0]))
   }
   if(local.length){
     phone.roll=local.reduce((a,b)=>a+b,0)/local.length
     angles.push(phone.roll)
   }
 }
 angles.sort((a,b)=>a-b)
 const angle=angles.length?(angles[(angles.length-1)>>1]+angles[angles.length>>1])/2:0
 const c=Math.cos(angle),s=Math.sin(angle)
 const rects=sizes.map(b=>{
   // Width and height estimates can disagree slightly after pixel rounding.
   // Fit one scale to both so that a circular burst stays circular.
   const w=Math.sqrt(b.w*b.h*b.aspect/camera),h=w/b.aspect
   const tilt=kind==='fireworks'?Math.max(-.35,Math.min(.35,(b.roll??angle)-angle)):0
   return {id:b.id,w,h,tilt,x:c*b.x+s*b.y/camera-w/2,y:c*b.y/camera-s*b.x-h/2}
 })
 const left=Math.min(...rects.map(b=>b.x)),top=Math.min(...rects.map(b=>b.y))
 const width=Math.max(...rects.map(b=>b.x+b.w))-left
 const height=Math.max(...rects.map(b=>b.y+b.h))-top
 const ratio=width/height
 if(ratio<.04||ratio>32||!Number.isFinite(ratio))return
 const positions=new Map(rects.map(b=>[b.id,{id:b.id,x:(b.x-left)/width,y:(b.y-top)/height,w:b.w/width,h:b.h/height,ratio,...(Math.abs(b.tilt)>.003?{tilt:b.tilt}:{})}]))
 const tiles=rows.flat().map(p=>positions.get(p.id))
 if(tiles.some(b=>b.w<.0001||b.h<.0001))return
 return {tiles,ratio,rows:rows.length,all:true,measured:true,physical:true}
}

export function arrange(phones,pins,layout,kind='',gap='touch'){
 const screen=phones.map((p,i)=>{
   const pin=pins.get(p.id)
   return {id:p.id,x:pin?.x??(i+.5)/phones.length,y:pin?.y??.5,boxH:pin?.h||.24,
     aspect:Math.max(.3,Math.min(3.2,p.aspect/1000||.48)),mapped:!!pin}
 })
 const across=(a,b)=>a.x-b.x||a.id-b.id
 const down=(a,b)=>a.y-b.y||across(a,b)
 const rows=[]
 const all=screen.every(p=>p.mapped)
 if(layout==='stack'){
   for(const p of all?screen.sort(down):screen)rows.push([p])
 }else if(layout==='grid'){
   if(all)screen.sort(down)
   const columns=Math.ceil(Math.sqrt(screen.length))
   for(let i=0;i<screen.length;i+=columns){
     const row=screen.slice(i,i+columns)
     rows.push(all?row.sort(across):row)
   }
 }else if(layout==='auto' && all){
   for(const p of screen.sort(down)){
     const prev=rows.at(-1)
     if(prev && p.y-prev[0].y<Math.max(.09,Math.min(.29,.58*(p.boxH+prev[0].boxH)/2)))prev.push(p)
     else rows.push([p])
   }
   for(const row of rows)row.sort(across)
 }else rows.push(all?screen.sort(across):screen)
 if(all && screen.length>1 && gap==='auto' && ['snow','fireworks','aurora','lanterns','film'].includes(kind)){
   const physical=cameraLayout(screen,rows,pins,kind)
   if(physical)return physical
 }
 if(kind!=='lights' && rows.length===1 && screen.length){
   // When we can see every screen, keep the camera's relative widths
   // and use each device's aspect ratio to remove camera foreshortening.
   const measured=gap==='auto'&&screen.every(p=>pins.get(p.id)?.w>0)
   const sizes=rows[0].map(p=>{
     const w=measured?pins.get(p.id).w:Math.min(1,p.aspect)
     return {id:p.id,w,h:w/p.aspect}
   })
   const width=sizes.reduce((n,p)=>n+p.w,0),height=Math.max(...sizes.map(p=>p.h))
   const ratio=Math.min(32,width/height)
   let x=0
   const tiles=sizes.map(p=>{
     const w=p.w/width,h=p.h/height
     const tile={id:p.id,x,y:(1-h)*(kind==='santa'?.4:.5),w,h,ratio}
     x+=w;return tile
   })
   return spaceRows({tiles,ratio,all,rows:1},rows,pins,gap)
 }
 const widths=rows.map(row=>row.reduce((v,p)=>v+p.aspect,0))
 const height=widths.reduce((v,w)=>v+1/w,0)
 const ratio=Math.max(.04,Math.min(32,1/height))
 const tiles=[]
 let y=0
 for(const [i,row] of rows.entries()){
   const h=1/widths[i]/height
   let x=0
   for(const p of row){
     const w=p.aspect/widths[i]
     tiles.push({id:p.id,x,y,w,h,ratio})
     x+=w
   }
   y+=h
 }
 return spaceRows({tiles,ratio,all,rows:rows.length},rows,pins,gap)
}

// Each palette has a different foreground and trail. Use continuous colours
// and softened transitions, with the whole room resolving to a gold chord.
export function lightColour(i,part,parts){
 const primary=['#ffc64f','#8cfff1','#ff7e91','#e4c3ff']
 const trails=['#d52c56','#218cda','#25c48d','#cc517d']
 const night=['#7b1748','#143c9c','#0a776c','#643b9e']
 if(i>=32)return '#030710'
 if(i===31)return '#ffbf43'
 if(i===30)return '#ffeec5'
 const phrase=Math.floor(i/8)
 const d=Math.abs(part-leadAt(i,parts))
 if(!d)return parts===1 && i%2?trails[phrase]:primary[phrase]
 return d===1?trails[phrase]:night[phrase]
}
// Choose a visible screen for each launch and each explosion. Both
// ends use the same world coordinates on every phone, including a
// diagonal crossing when the upper and lower displays are offset.
export function fireworksLayout(tiles){
 if(tiles.length<2||tiles.length>16)return {}
 const top=tiles.filter(t=>t.y+t.h*.5<.5)
 const lower=tiles.filter(t=>t.y+t.h*.5>=.5)
 if(!top.length||!lower.length||!top.some(a=>lower.some(b=>a.y+.8*a.h<b.y+.2*b.h)))return {}
 return {panels:tiles.flatMap(({x,y,w,h})=>[x,y,w,h])}
}

export function scoreShow(tiles,kind,bells,track,tuning={},plan=kind==='santa'?flightPlan(tiles):null){
 const parts=Math.min(tiles.length,8),cues={}
 if(kind==='fireworks')tuning={...tuning,...fireworksLayout(tiles)}
 for(const [i,{id,...box}] of tiles.entries()){
   const part=Math.floor(i*parts/tiles.length)
   const steps=Array.from({length:33},(_,beat)=>({
     at:beat*500,color:lightColour(beat,part,parts),mark:beat===32&&track
   }))
   if(bells)steps[0].bells={part,parts}
   if(kind!=='lights'){
     steps[0].scene={kind,...box,...(plan?{lanes:plan.lanes,pass:plan.passes[id]}:tuning)}
     // The canvas covers the colour layer. Keep just the start and blackout.
     steps.splice(1,31)
     if(kind==='film')steps[1].at=30000
   }
   cues[id]=steps
 }
 return cues
}
