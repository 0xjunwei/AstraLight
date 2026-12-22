// Stable zone membership for a performance. With a partial scan keep every
// known position and give each missing phone a virtual seat in join order.
export function audience(phones,pins){
 const list=phones.slice().sort((a,b)=>a.id-b.id)
 const n=list.length,known=list.filter(p=>pins.has(p.id)).length
 const sorted=list.map(({id},i)=>{
   const p=pins.get(id)
   return {id,x:p?.x??(i+.5)/n,y:p?.y??.5,mapped:!!p}
 }).sort((a,b)=>a.x-b.x||a.y-b.y||a.id-b.id)
 const groups=[[],[],[]]
 sorted.forEach((p,i)=>{
   const part=Math.floor((i+.5)*3/n)
   groups[part].push(p.id)
 })
 const source=!known?'Join order':known===n?'Camera order':'Mixed order'
 return {sorted,groups,source,known}
}

// Each phone receives its complete part in a single revision. No per-beat
// commands from the pointer or conductor. All times are on the room clock.
export function crowdScore(sorted,kind){
 const dark='#030710',result={},colors=['#7fedff','#b399ff','#ff76af','#ffda78']
 const n=sorted.length
 const dist=p=>Math.hypot(p.x-.5,(p.y-.5)*.7)
 const max=Math.max(.001,...sorted.map(dist)),min=Math.min(...sorted.map(dist))
 for(const [i,p] of sorted.entries()){
   const u=i/Math.max(1,n-1)
   const phase=kind==='ripple'?(dist(p)-min)/Math.max(.001,max-min):kind==='reverse'?1-u:u
   const start=500+Math.round(phase*2600)
   const step=(at,color)=>({at,color,mark:false})
   const list=[step(0,dark)]
   for(let k=0;k<2;k++){
     const at=start+4300*k
     list.push(step(at,colors[k*2]),step(at+550,colors[k*2+1]),step(at+1150,dark))
   }
   list.push(step(9100,'#ffdb82'),step(10300,dark))
   result[p.id]=list
 }
 return result
}
