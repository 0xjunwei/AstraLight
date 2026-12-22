import {leadAt} from './bells.js'

// Screen shape is reported by each participant. Use positions only to order
// devices, then close the gaps between their edges to make a single canvas.
export function arrange(phones,pins,layout,kind=''){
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
 if(kind==='santa' && rows.length===1 && screen.length){
   // Match the long edges, then centre landscape screens on the sleigh's
   // flight path. One scale per display keeps circles and faces round.
   const sizes=rows[0].map(p=>({id:p.id,w:Math.min(1,p.aspect),h:Math.min(1,1/p.aspect)}))
   const width=sizes.reduce((n,p)=>n+p.w,0),height=Math.max(...sizes.map(p=>p.h))
   const ratio=Math.min(32,width/height)
   let x=0
   const tiles=sizes.map(p=>{
     const w=p.w/width,h=p.h/height
     const tile={id:p.id,x,y:(1-h)*.4,w,h,ratio}
     x+=w;return tile
   })
   return {tiles,ratio,all,rows:1}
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
 return {tiles,ratio,all,rows:rows.length}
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
export function scoreShow(tiles,kind,bells,track){
 const parts=Math.min(tiles.length,8),cues={}
 for(const [i,{id,...box}] of tiles.entries()){
   const part=Math.floor(i*parts/tiles.length)
   const steps=Array.from({length:33},(_,beat)=>({
     at:beat*500,color:lightColour(beat,part,parts),mark:beat===32&&track
   }))
   if(bells)steps[0].bells={part,parts}
   if(kind!=='lights')steps[0].scene={kind,...box}
   cues[id]=steps
 }
 return cues
}
