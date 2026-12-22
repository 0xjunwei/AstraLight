// Only the laptops make up the wall. A new arrival becomes a house without
// changing the flight across the stage. Portrait and landscape are defaults,
// not restrictions: any joined device can take either role.
export const idleGame=()=>({visitAt:0,releaseAt:0,target:0,side:1,score:0})
export const isFlying=(g,t)=>!g.visitAt || (!!g.releaseAt&&t>=g.releaseAt+4200)
export const canDrop=(g,t)=>!!g.visitAt&&!g.releaseAt&&t>=g.visitAt+3000
export function relativeGame(g,start){
 return {...g,visitAt:g.visitAt?g.visitAt-start:0,releaseAt:g.releaseAt?g.releaseAt-start:0}
}
// Responses from the control panel and the regular poll can cross in transit.
export function newerGame(previous,next){
 if(!next||next.visitAt<previous.visitAt||
    (next.visitAt===previous.visitAt&&next.releaseAt<previous.releaseAt))return previous
 return next
}
export function defaultStage(phones,pins){
 const list=phones.filter(p=>p.catchReady&&p.aspect>1100)
 if(list.every(p=>pins.has(p.id)))list.sort((a,b)=>pins.get(a.id).x-pins.get(b.id).x)
 return list.slice(0,6).map(p=>p.id)
}
export function catchPlan(phones,pins,stage,bells){
 const players=phones.filter(p=>p.catchReady)
 const screens=stage.map(id=>players.find(p=>p.id===id))
 if(stage.length>6||new Set(stage).size!==stage.length||screens.some(p=>!p))throw Error('Recheck the selected stage screens.')
 const measured=screens.every(({id},i)=>pins.get(id)?.w>0&&(!i||pins.get(id).x>pins.get(stage[i-1]).x))
 const aspects=screens.map(p=>Math.min(3.2,Math.max(.3,p.aspect/1000||1.6)))
 const heights=screens.map((p,i)=>measured?pins.get(p.id).w/aspects[i]:1)
 const maxH=Math.max(...heights)
 let span=0
 const boxes=screens.map((p,i)=>{
   const h=Math.max(.72,heights[i]/maxH),w=h*aspects[i]
   if(measured&&i){
     const a=pins.get(stage[i-1]),b=pins.get(p.id)
     span+=Math.max(0,Math.min(.24,(b.x-a.x-(a.w+b.w)/2)/maxH))
   }
   const box={id:p.id,x:span,y:.42*(1-h),w,h}
   span+=w
   return box
 })
 const cues={}
 const step=scene=>[{at:0,color:'#030710',mark:false,scene,...(bells?{bells:{part:0,parts:1}}:{})}]
 for(const {id,x,y,w,h} of boxes)cues[id]=step({kind:'catch',role:'stage',x:x/span,y,w:w/span,h,ratio:span})
 for(const p of players)if(!cues[p.id])cues[p.id]=step({kind:'catch',role:'house',x:0,y:0,w:1,h:1,ratio:1})
 return cues
}

// A pair of fresh camera frames confirms a window pattern. A delivered
// house must leave the frame before it can call Santa again.
export function houseTracker(){
 let last=new Map()
 const used=new Map()
 return {
   mark(id,t){used.set(id,t)},
   observe(found,t,edges,game){
     // During the delivery the gift covers the lights. Only an absence
     // after the house reappears can count as lowering that phone.
     if(game?.target&&(!game.releaseAt||t<game.releaseAt+6100))used.set(game.target,t)
     const visits=[]
     for(const [id,seen] of used){
       if(found.has(id))used.set(id,t)
       else if(t-seen>1800)used.delete(id)
     }
     for(const [id,p] of found){
       const q=last.get(id)
       if(used.has(id)||!q||t-q.time>1600||Math.hypot(p.x-q.x,p.y-q.y)>Math.max(.06,p.w))continue
       const left=Math.hypot(p.x-edges[0].x,p.y-edges[0].y)
       const right=Math.hypot(p.x-edges[1].x,p.y-edges[1].y)
       visits.push({id,side:left<right?-1:1,distance:Math.min(left,right)})
     }
     last=new Map([...found].map(([id,p])=>[id,{...p,time:t}]))
     return visits.sort((a,b)=>a.distance-b.distance||a.id-b.id)
   }
 }
}
