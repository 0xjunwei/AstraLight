export const idleGame=()=>({visitAt:0,releaseAt:0,target:0,side:1,score:0})
export const isFlying=(g,t)=>!g.visitAt || (!!g.releaseAt&&t>=g.releaseAt+4200)
export const canDrop=(g,t)=>!!g.visitAt&&!g.releaseAt&&t>=g.visitAt+3000
export function relativeGame(g,start){
 return {...g,visitAt:g.visitAt?g.visitAt-start:0,releaseAt:g.releaseAt?g.releaseAt-start:0}
}
// Responses from the control panel and the regular poll can cross in transit.
export function newerGame(previous,next){
 if(previous.creditsAt)return previous
 if(next?.creditsAt)return next
 if(previous.chase&&(!next?.chase||previous.chase.seq>=next.chase.seq))return previous
 if(!next||next.visitAt<previous.visitAt||
    (next.visitAt===previous.visitAt&&next.releaseAt<previous.releaseAt))return previous
 return next
}
export function defaultStage(phones,pins){
 // Older displays send no device flag. Keep their orientation fallback.
 const list=phones.filter(p=>p.catchReady&&(p.isHandset==null?p.aspect>1100:!p.isHandset))
 if(list.every(p=>pins.has(p.id)))list.sort((a,b)=>pins.get(a.id).x-pins.get(b.id).x)
 return list.slice(0,6).map(p=>p.id)
}
// Manual stage order survives room polls. New arrivals and rejoining
// devices get their own automatic roles, not a previous guest's override.
export function stagePicker(){
 let selected=[],known=new Map()
 function order(group,pins){
   if(!known.size)return defaultStage(group,pins)
   const live=new Map(group.map(p=>[p.id,p.isHandset]))
   for(const [id,phone] of known)if(!live.has(id)||live.get(id)!==phone)known.delete(id)
   selected=selected.filter(id=>known.has(id))
   const newcomers=group.filter(p=>!known.has(p.id))
   return [...selected,...defaultStage(newcomers,pins)].slice(0,6)
 }
 return {order,
   toggle(id,group,pins){
     const current=order(group,pins)
     if(!group.some(p=>p.id===id)||(!current.includes(id)&&current.length>=6))return
     selected=current.includes(id)?current.filter(n=>n!==id):[...current,id]
     known=new Map(group.map(p=>[p.id,p.isHandset]))
   },
   reset(){known.clear();selected=[]}
 }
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

// A camera pin is a display centre. A live house detection is the window
// strip at 70.4% of its height. Convert both into the same camera space.
export function houseCentre(p,aspect,ratio){
 const width=p.w/(9.68*.09)
 const height=width*ratio/Math.max(.3,(aspect||500)/1000)
 return {...p,y:p.y-height*.204,w:width,h:height}
}
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x))

// Keep each screen's own top and bottom edges. Mapping the camera x
// through its stage crop preserves bezel gaps and unequal laptop sizes.
export function stageGeometry(stage,pins,cues,ratio=16/9){
 const measured=stage.length&&stage.every(id=>pins.has(id))
 const screens=measured?stage.map((id,i)=>{
   const pin=pins.get(id),tile=cues[id][0].scene
   const near=pins.get(stage[i+1]??stage[i-1])
   const w=pin.w||(near?Math.abs(pin.x-near.x)*.95:.6)
   const h=pin.h||clamp(w*ratio*tile.h/(tile.w*tile.ratio),.12,.7)
   return {x:pin.x,y:pin.y,w,h,start:tile.x,span:tile.w,top:tile.y,height:tile.h}
 }):[{x:.5,y:.5,w:.6,h:.28,start:0,span:1}]
 return {screens,ratio,measured:!!measured}
}
export function visitRoute(point,geometry,mode='auto'){
 const {screens,ratio}=geometry
 const p=point||{x:.5,y:.5}
 const a=screens[0],b=screens.at(-1)
 const left=Math.hypot((p.x-a.x+a.w/2)*ratio,p.y-a.y)
 const right=Math.hypot((p.x-b.x-b.w/2)*ratio,p.y-b.y)
 const side=mode==='left'?-1:mode==='right'?1:point&&left<right?-1:1
 // Send a single frozen measurement per visit, in stage-height units.
 // The two canvases can then clip the same sleigh at opposite edges.
 function crossing(panel,edge){
   if(!geometry.measured||!p.w||!p.h||!panel.h)return {}
   const up=edge==='top',vertical=up||edge==='bottom'
   const width=clamp(.8*Math.min(p.w*ratio,p.h)*panel.height/panel.h,.15,.82)
   const gap=vertical?Math.abs(p.y-panel.y)-(panel.h+p.h)/2:
     (Math.abs(p.x-panel.x)-(p.w+panel.w)/2)*ratio
   const y=vertical?(up?panel.top:panel.top+panel.height):
     panel.top+panel.height*clamp(.5+(p.y-p.h*.23-panel.y)/panel.h,.18,.78)
   const worldY=panel.y+((y-panel.top)/panel.height-.5)*panel.h
   const phoneY=clamp(.5+(worldY-p.y)/p.h,.15,.8)
   return {seam:{width,y,gap:clamp(gap*panel.height/panel.h/width,0,.2),...(vertical?{}:{phoneY})}}
 }
 const horizontal={side,distance:side<0?left:right,...crossing(side<0?a:b,'side')}
 if(mode==='left'||mode==='right')return horizontal
 const forced=mode==='top'||mode==='bottom'
 if(!point&&!forced)return horizontal
 let best
 for(const panel of screens){
   const {x,y,w,h,start,span}=panel
   const dx=Math.max(0,Math.abs(p.x-x)-w/2)*ratio
   const dy=p.y-y
   const edge=forced?mode:dy<0?'top':'bottom'
   // In the middle band, keep the left/right route even when the
   // camera is jittering. A phone outside a corner uses the dominant axis.
   if(!forced&&(Math.abs(dy)<Math.max(.065,h*.44)||dx>Math.max(.035,Math.abs(dy)-h/2)))continue
   const distance=Math.hypot(dx,dy+(edge==='top'?h/2:-h/2))
   if(best&&best.distance<=distance)continue
   const u=point?clamp(.5+(p.x-x)/w,.08,.92):.5
   best={side,distance,portal:{edge,x:start+u*span},...crossing(panel,edge)}
 }
 return best||horizontal
}

// A pair of fresh camera frames confirms the windows after each delivery.
export function houseTracker(){
 let last=new Map()
 const used=new Map(),served=new Map()
 return {
   mark(id,t){used.set(id,t);served.set(id,t)},
   observe(found,t,geometry,game,mode){
     // A completed delivery re-arms a stationary house once the gift
     // has cleared. A manual recall must not immediately summon Santa.
     if(game?.target){
       if(!game.releaseAt||t<game.releaseAt+6100)used.set(game.target,t)
       else if(!game.recalled)used.delete(game.target)
     }
     const visits=[]
     for(const [id,seen] of used){
       if(found.has(id))used.set(id,t)
       else if(t-seen>1800)used.delete(id)
     }
     for(const [id,p] of found){
       const q=last.get(id)
       if(id===game?.target&&game.releaseAt&&q?.time<game.releaseAt+6100)continue
       if(used.has(id)||!q||t-q.time>1600||Math.hypot(p.x-q.x,p.y-q.y)>Math.max(.06,p.w))continue
       visits.push({id,...visitRoute(p,geometry,mode)})
     }
     last=new Map([...found].map(([id,p])=>[id,{...p,time:t}]))
     // Let waiting houses take a turn before visiting the same phone again.
     return visits.sort((a,b)=>(served.get(a.id)??-1)-(served.get(b.id)??-1)||a.distance-b.distance||a.id-b.id)
   }
 }
}
