import {cameraReference} from './camera-reference.js?v=21'
import {followEdges} from './edges.js?v=23'
import {stableMap} from './stability.js?v=15'
import {detectBeacons} from './beacons.js?v=20'
import {arrange,rotatedPins,fireworksLayout} from './conduct.js?v=20'

const median=values=>values.sort((a,b)=>a-b)[Math.floor(values.length/2)]
const round=x=>Math.round(x*10000)/10000
const signature=group=>group.map(p=>p.id+'@'+p.aspect).join(',')

// Initial camera centres register the shared picture. Do not recalculate
// its origin, width or row breaks when a participant simply moves.
export function roomMotion(initial,tiles,pins,layout,kind,send,gap,edges=false){

 const held=new Set(),tracks=new Map(),anchors=new Map(),members=new Map()
 for(const p of initial){
   anchors.set(p.id,{...pins.get(p.id)})
   members.set(p.id,{rim:p.rim,tag:p.tag,dot:p.dot,legacy:p.legacy})
   tracks.set(p.id,{...pins.get(p.id),miss:0})
 }
 let relative=stableMap(anchors),refined=false
 // When both edge IDs are visible, compare separation in the original
 // camera plane. A common pan, zoom or roll must not slide the artwork.
 let lastPair,reference=cameraReference()
 function pairedMotion(updates,w,h,data,time){
   const motions=new Map()
   const pair=[...updates].map(([id,p])=>{
     const ref=anchors.get(id),prior=lastPair?.get(id)||ref
     const zoom=Math.sqrt((p.w*p.h)/(ref.w*ref.h))
     const angle=p.roll-(ref.roll||0)
     return {id,p,prior,ref,zoom,angle,travel:Math.hypot((prior.x-p.x)*w,(prior.y-p.y)*h)}
   }).sort((a,b)=>a.travel-b.travel)
   const [a,b]=pair
   if(!Number.isFinite(a.zoom+b.zoom)||Math.abs(a.zoom-b.zoom)>.16)return motions
   if(Math.abs(a.angle-b.angle)>.14)return motions
   const zoom=(a.zoom+b.zoom)/2,angle=(a.angle+b.angle)/2
   const c=Math.cos(angle)/zoom,s=Math.sin(angle)/zoom
   const x=(b.p.x-a.p.x)*w,y=(b.p.y-a.p.y)*h
   const dx=(c*x+s*y)/w-(b.ref.x-a.ref.x)
   const dy=(c*y-s*x)/h-(b.ref.y-a.ref.y)
   const base=offsets[a.id]||[0,0],old=offsets[b.id]||[0,0]
   const u=dx+base[0]/scale[0],v=dy+base[1]/scale[1]
   const threshold=Math.max(4,.045*Math.min(a.ref.w*w,a.ref.h*h,b.ref.w*w,b.ref.h*h))
   const changed=Math.hypot((u-old[0]/scale[0])*w,(v-old[1]/scale[1])*h)>threshold
   const fixed=reference(pair,data,w,h,time,changed)
   lastPair=new Map(updates)
   if(fixed===undefined)return motions
   const [id,tx,ty]=fixed===a.id?[b.id,u,v]:[a.id,old[0]/scale[0]-dx,old[1]/scale[1]-dy]
   motions.set(id,Math.hypot(tx*w,ty*h)<threshold?[0,0]:[tx,ty])
   return motions
 }
 const ratios=new Map(initial.map(p=>[p.id,p.aspect]))
 let offsets={},key=signature(initial),dirty=false,busy=false,last=-1000,issue=false,scale
 function calibrate(){
   const axis=(name,extent)=>{
     const physical=tiles.map(b=>b[extent]/anchors.get(b.id)[extent]).filter(n=>Number.isFinite(n)&&n>0)
     const unit=median(physical)||1
     const slopes=[]
     for(const a of tiles)for(const b of tiles){
       const delta=anchors.get(b.id)[name]-anchors.get(a.id)[name]
       const span=b[name]+b[extent]/2-a[name]-a[extent]/2
       if(delta>.024 && span>.55*Math.min(a[extent],b[extent]) && span/delta<unit*1.8)slopes.push(span/delta)
     }
     return median(slopes)||unit
   }
   scale=[axis('x','w'),axis('y','h')]
 }
 calibrate()
 function sample(data,w,h,time,clients,measurement,locked=false,untilStart=0){
   const group=clients.filter(p=>members.has(p.id)).map(p=>({...p,...members.get(p.id)}))
   // Browser controls expanding by a few pixels must not restart the
   // scene on every screen. Reflow for rotation or a real size change.
   for(const p of group){
     const prior=ratios.get(p.id)
     if(prior&&Math.abs(p.aspect-prior)<prior*.05)p.aspect=prior
     else ratios.set(p.id,p.aspect)
   }
   const nextKey=signature(group)
   const resized=group.length>0 && key!==nextKey
   if(resized){
     key=nextKey
     tiles=arrange(group,rotatedPins(initial,group,anchors),layout,kind,gap).tiles
     calibrate();dirty=true
   }
   const updates=edges?followEdges(data,w,h,tracks,group,measurement):detectBeacons(data,w,h,group,measurement)
   // A screen cannot shrink independently while the rest of the table
   // remains in place. A common zoom is fine. Reject the outlier BEFORE
   // committing a pin, changing the layout or reporting it as visible.
   const scales=[]
   for(const [id,m] of updates){
     const p=anchors.get(id)
     if(m.rim && p?.w && p.h)scales.push({id,z:Math.sqrt(m.w*m.h/(p.w*p.h))})
   }
   if(scales.length>=2){
     const ordered=scales.sort((a,b)=>a.z-b.z)
     const reference=ordered.length===2
       ? ordered.reduce((a,b)=>Math.abs(Math.log(a.z))<Math.abs(Math.log(b.z))?a:b).z
       : ordered[Math.floor(ordered.length/2)].z
     for(const {id,z} of ordered)if(Math.abs(Math.log(z/reference))>.22)updates.delete(id)
   }
   // During the countdown the participant canvas already has its final
   // size. Resolve the whole layout from ONE such frame, before playback.
   if((resized || (!refined && untilStart>520 && untilStart<1500)) && gap==='auto' && kind==='fireworks' &&
     group.length>1 && updates.size===group.length && [...updates.values()].every(p=>p.rim)){
     const box=arrange(group,updates,layout,kind,gap)
     if(box.physical){
       for(const [id,p] of updates)anchors.set(id,{...p})
       initial=group.map(p=>({...p}))
       relative=stableMap(anchors)
       lastPair=undefined;reference=cameraReference();offsets={};tiles=box.tiles
       calibrate();dirty=true;refined=true
     }
   }
   if(locked&&Object.keys(offsets).length){offsets={};dirty=true}
   const visible=new Set(group.map(p=>p.id))
   for(const id of held)if(!visible.has(id))held.delete(id)
   for(const b of tiles){
     const id=b.id,p=tracks.get(id),m=updates.get(id)
     if(!visible.has(id))continue
     if(!m){
       if(++p.miss>=1)held.add(id)
       p.proposal=null
       continue
     }
     // Require a second matching frame for an abrupt displacement. A
     // unique code can be reacquired even far outside the old search box.
     if(!m.rim && Math.hypot((m.x-p.x)*w,(m.y-p.y)*h)>(edges?.36:.75)*Math.max(m.w*w,m.h*h) &&
       (!p.proposal||Math.hypot((m.x-p.proposal.x)*w,(m.y-p.proposal.y)*h)>.48*Math.max(m.w*w,m.h*h))){
       p.proposal=m;p.miss++;updates.delete(id);held.add(id);continue
     }
     const dist=Math.hypot((m.x-p.x)*w,(m.y-p.y)*h)
     const gain=dist<1.4?.27:dist<5?.66:1
     const point={...m,x:p.x+(m.x-p.x)*gain,y:p.y+(m.y-p.y)*gain}
     held.delete(id);tracks.set(id,{...point,miss:0});pins.set(id,point)
   }
   // Pins always follow the preview, even with Tabletop lock enabled.
   // Use raw positions together, before any per-phone smoothing can make
   // the same camera movement appear to have different timing on each pin.
   const paired=anchors.size===2&&updates.size===2&&[...updates.values()].every(p=>p.rim)
   let relativeMoves=new Map()
   if(!locked && (untilStart<=0||refined)){
     if(paired)relativeMoves=pairedMotion(updates,w,h,data,time)
     else if(!(anchors.size===2 && group.some(p=>Number.isInteger(p.rim)) && updates.size<2))
       relativeMoves=relative(updates,w,h,data)
   }
   if(locked && lastPair){lastPair=undefined;reference=cameraReference()}
   // With two phones a simultaneous camera pan and a display sliding
   // break the usual two-reference fit. Recover the relative separation
   // using the display closest to its predicted position as the anchor.
   if(untilStart<=0&&!locked&&!paired&&edges&&anchors.size===2&&updates.size===2&&!relativeMoves.size){
     const pair=[...updates].map(([id,p])=>{
       const a=anchors.get(id),prev=offsets[id]||[0,0]
       const dx=p.x-a.x,dy=p.y-a.y
       return {id,dx,dy,error:Math.hypot((dx-prev[0]/scale[0])*w,(dy-prev[1]/scale[1])*h)}
     }).sort((a,b)=>a.error-b.error)
     const [fixed,sliding]=pair
     if(sliding.error>fixed.error+4){
       const prev=offsets[fixed.id]||[0,0]
       relativeMoves.set(sliding.id,[sliding.dx-fixed.dx+prev[0]/scale[0],sliding.dy-fixed.dy+prev[1]/scale[1]])
     }
   }
   if(!locked)for(const b of tiles){
     const id=b.id,delta=relativeMoves.get(id)
     if(!delta)continue
     const move=[round(delta[0]*scale[0]),round(delta[1]*scale[1])]
     const prev=offsets[id]||[0,0]
     const home=move[0]===0&&move[1]===0
     if((home&&(prev[0]||prev[1]))||Math.abs(move[0]-prev[0])>.011*b.w||Math.abs(move[1]-prev[1])>.011*b.h){
       if(home)delete offsets[id]
       else offsets[id]=move
       dirty=true
     }
   }
   if(group.length && !busy && dirty && time-last>65){
     // Send the crop and motion together to avoid a layout packet
     // overwriting a newer movement packet while a phone rotates.
     const views={}
     for(const b of tiles){
       let [dx,dy]=offsets[b.id]||[0,0]
       if(kind==='snow'){
         dx=Math.max(-2,Math.min(2,dx));dy=Math.max(-2,Math.min(2,dy))
       }else{
         dx=Math.max(-b.x-.65*b.w,Math.min(1-b.x-.35*b.w,dx))
         dy=Math.max(-b.y-.44*b.h,Math.min(1-b.y-.56*b.h,dy))
       }
       views[b.id]=[b.x,b.y,b.w,b.h,b.ratio,dx,dy]
     }
     if(kind==='fireworks'){
       // Every phone needs the same launch and target geometry, including
       // phones whose own viewport stayed still during a slide.
       const {panels}=fireworksLayout(tiles)
       if(panels)for(const [i,b] of tiles.entries()){
         panels[i*4]+=views[b.id][5]
         panels[i*4+1]+=views[b.id][6]
       }
       for(const b of tiles)views[b.id].push({panels:panels||[],tilt:b.tilt||0})
     }
     busy=true;dirty=false;last=time
     send(views).then(r=>{issue=!r?.ok;if(issue)dirty=true}).catch(()=>{issue=true;dirty=true}).finally(()=>{busy=false})
   }
   return {updates,issue,count:group.length}
 }
 return {sample,tracks,held}
}
