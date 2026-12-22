// The rider's chest is (171,137) in the 605 x 275 illustration. Both the
// renderer and the sound handoff follow that point, even when the reindeer
// and the trail are visible on different phones.
export function pose(ms,ratio,lanes=[0,1]){
 const rows=lanes.length/2
 const turn=rows>1?.12:0
 const index=Math.min(rows-1,Math.max(0,ms/16000*(rows-turn))|0)
 const phase=ms/16000*(rows-turn)-index
 const u=Math.min(1,Math.max(0,phase/(1-turn)))
 const dir=index%2?-1:1
 const top=lanes[index*2],h=lanes[index*2+1]
 const W=ratio*1000
 const width=Math.min(780*h,Math.max(580*h,W*.42),W*1.14)
 const height=width*275/605
 const angle=u*Math.PI*2*1.24+.4
 const y=1000*(top+.4*h)+Math.sin(angle)*Math.min(55*h,Math.max(9*h,105*h-height*.23))
 // Turn just outside the picture. A single row gets the entire score.
 const edge=rows>1?.34*width:0
 const x=dir===1?-edge+(W+edge*2)*u:W+edge-(W+edge*2)*u
 return {x,y,width,height,dir,angle,visible:phase<=1-turn}
}

export function flightPlan(tiles,offsets={}){
 const lanes=[],passes={}
 let bottom=-1
 for(const b of tiles){
   if(b.y>=bottom-1e-7){
     lanes.push(b.y,b.h);bottom=b.y+b.h
   }else{
     const i=lanes.length-2
     bottom=Math.max(bottom,b.y+b.h)
     lanes[i]=Math.min(lanes[i],b.y)
     lanes[i+1]=bottom-lanes[i]
   }
   passes[b.id]=[]
 }
 const screens=tiles.map(b=>{
   const [dx,dy]=offsets[b.id]||[0,0]
   return {id:b.id,x:b.x+dx,y:b.y+dy,w:b.w,h:b.h}
 })
 const ratio=tiles[0]?.ratio||1
 let previous
 // Sample once on the desk. A single owner across overlapping live crops
 // prevents a double chorus. Missing space remains part of the flight.
 for(let ms=0;ms<16000;ms+=10){
   const p=pose(ms+5,ratio,lanes),x=p.x/(1000*ratio),y=p.y/1000
   const owner=p.visible?screens.find(b=>x>=b.x&&x<b.x+b.w&&y>=b.y&&y<b.y+b.h)?.id:undefined
   if(owner!==previous){
     if(previous!==undefined)passes[previous].push(ms)
     if(owner!==undefined)passes[owner].push(ms)
     previous=owner
   }
 }
 if(previous!==undefined)passes[previous].push(16000)
 return {lanes,passes}
}

export function onstage(pass,ms){
 for(let i=0;i<pass?.length;i+=2)if(ms>=pass[i]&&ms<pass[i+1])return true
 return false
}

// Rotation, movement and sleeping phones change the crop and the sound
// schedule together. Keep the same clock and never restart the song.
export function routeViews(views){
 const offsets={}
 const tiles=Object.entries(views).map(([id,[x,y,w,h,ratio,dx=0,dy=0]])=>{
   offsets[id]=[dx,dy]
   return {id,x,y,w,h,ratio}
 }).sort((a,b)=>a.y-b.y||a.x-b.x)
 const {lanes,passes}=flightPlan(tiles,offsets)
 for(const id of Object.keys(views))views[id].push({lanes,pass:passes[id]})
 return views
}
