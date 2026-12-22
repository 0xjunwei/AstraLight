import {stableMap} from './stability.js?v=13'
import {followSnow} from './tracker.js?v=6'

const median=(numbers,fallback)=>numbers.length?numbers.sort((a,b)=>a-b)[Math.floor(numbers.length/2)]:fallback
const quantize=n=>Math.round(Math.max(-32,Math.min(32,n))*1000)/1000
export function snowMotion(tiles,pins,send){
 const tracks=new Map(),origin=new Map(),views={},held=new Set()
 for(const tile of tiles){
   const p=pins.get(tile.id)
   if(!p)continue
   origin.set(tile.id,{...p,tile})
   tracks.set(tile.id,{...p,lost:0})
   views[tile.id]=[0,0]
 }
 // Calibrate camera travel in tile units. Adjacent mapped centres determine
 // scale even when there is a gap between two people or two rows.
 const points=[...origin.values()]
 function scale(axis,extent){
   const slopes=[]
   for(const p of points)for(const q of points){
     const delta=q[axis]-p[axis],a=p.tile,b=q.tile
     const span=b[axis]+b[extent]/2-a[axis]-a[extent]/2
     if(delta>.03 && span>Math.min(a[extent],b[extent])*.6)slopes.push(span/delta)
   }
   return median(slopes,median(points.filter(p=>p[extent]).map(p=>p.tile[extent]/p[extent]),1))
 }
 const relative=stableMap(origin)
 const sx=scale('x','w'),sy=scale('y','h')
 let pending=false,lastSent=0,dirty=false,issue=false
 function sample(data,w,h,time,clients,measurement,locked=false){
   const updates=followSnow(data,w,h,tracks)
   const moves=relative(updates,w,h,data)
   if(locked)for(const id in views){
     if(views[id][0]||views[id][1]){views[id]=[0,0];dirty=true}
   }
   for(const [id,p] of tracks){
     const next=updates.get(id)
     if(!next){
       p.vx=0;p.vy=0
       if(++p.lost>=3)held.add(id)
       continue
     }
     held.delete(id)
     tracks.set(id,next)
     pins.set(id,{x:next.x,y:next.y,w:next.w,h:next.h})
     const a=origin.get(id)
     const delta=moves.get(id)
     if(locked||!delta)continue
     const dx=quantize(delta[0]*sx),dy=quantize(delta[1]*sy)
     if(Math.abs(views[id][0]-dx)>.012*a.tile.w || Math.abs(views[id][1]-dy)>.012*a.tile.h){
       dirty=true;views[id]=[dx,dy]
     }
   }
   if(!pending && dirty && time-lastSent>=155){
     lastSent=time;pending=true;dirty=false
     send({...views}).then(r=>{issue=r?.ok===false}).catch(()=>{issue=true;dirty=true}).finally(()=>{pending=false})
   }
   return {updates,issue}
 }
 return {sample,held,tracks}
}
