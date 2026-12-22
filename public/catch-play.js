import {drawStage,drawSanta,flightX,crossing} from './catch-art.js?v=31'
import {drawHouse} from './house.js?v=31'
import {drawGift} from './gift.js?v=25'
import {canDrop,relativeGame} from './catch-plan.js?v=31'
import {displayMotion} from './display-motion.js?v=21'
const clamp=x=>Math.max(0,Math.min(1,x))
const melody='EEe-EEe-EGCDe---FFFFFEEEEDDED-G-EEe-EEe-EGCDe---FFFFFEEEGGFDC---'
const pitch={C:72,D:74,E:76,e:76,F:77,G:79}

export function housePose(w,h,ms,g){
 const {time,dist,vertical,sign,tilt}=crossing(ms,g)
 const gap=g.seam?.gap??0
 if(dist-gap<-.65)return null
 const depart=g.releaseAt?ms-g.releaseAt:-Infinity
 const width=.8*Math.min(w,h),hover=h*(.27+.012*Math.sin(ms*.003))
 const turn=clamp((depart+400)/400)
 const dir=g.side*Math.cos(Math.PI*turn)
 // Move linearly through the bezel, then brake into a hovering pose.
 const d=dist-gap
 const brake=vertical&&sign>0?.18:.48
 const lead=d<=brake?d:brake+.13*Math.tanh((d-brake)/.13)
 const u=clamp((time-gap*500-brake*500)/((depart>=-400?920:1540)-gap*500-brake*500))
 const ease=u*u*(3-2*u)
 const edge=vertical?(sign<0?h:0):(sign<0?w:0)
 const pos=edge+sign*width*lead
 return {x:vertical?w/2:pos+(w/2-pos)*ease,
   y:vertical?pos+(hover-pos)*ease:hover+(h*(g.seam?.phoneY??.27)-hover)*(1-ease),
   width:width+(Math.min(.94*w,.9*h)-width)*ease,dir,tilt:tilt*(1-ease)}
}

export function arrivalPulse(g,id,ms,lastVisit){
 const age=ms-g.visitAt-1460-(g.seam?.gap??0)*500
 return g.target===id&&g.visitAt>0&&g.visitAt!==lastVisit&&!g.releaseAt&&age>=0&&age<350
}

function arrivalGlow(ctx,w,h,g,ms){
 const t=(ms-g.visitAt-1460-(g.seam?.gap??0)*500)/650
 if(t<0||t>1||g.releaseAt)return
 const x=g.portal?w/2:g.side===1?0:w,y=g.portal?(g.portal.edge==='top'?h:0):h*(g.seam?.phoneY??.27)
 const radius=Math.min(w,h)*(.28+.6*t)
 const glow=ctx.createRadialGradient(x,y,0,x,y,radius)
 glow.addColorStop(0,'#fff1a9');glow.addColorStop(1,'#ffb64100')
 ctx.save();ctx.globalAlpha=(1-t)*.65;ctx.fillStyle=glow
 ctx.fillRect(x-radius,y-radius,2*radius,2*radius);ctx.restore()
}

export function paintHome(ctx,w,h,id,ms,g){
 const ours=g.target===id&&g.visitAt>0
 const depart=g.releaseAt?ms-g.releaseAt:-Infinity
 const gift=ours&&!g.recalled?depart+420:-Infinity
 if(gift<2200||gift>=5600)drawHouse(ctx,w,h,id,ms)
 const pose=ours&&housePose(w,h,ms,g)
 if(pose)arrivalGlow(ctx,w,h,g,ms)
 if(pose)drawSanta(ctx,pose.x,pose.y,pose.width,pose.dir,ms,pose.tilt)
 if(gift>=0&&gift<6250){
   if(gift<5600)drawGift(ctx,w,h,gift)
   else{
     // Cross-fade back into the house on the same clock as the drop.
     ctx.save()
     ctx.globalAlpha=clamp((6250-gift)/650)
     if(!paintHome.cards)paintHome.cards=new WeakMap()
     let card=paintHome.cards.get(ctx)
     if(!card||card.width!==w||card.height!==h){
       card=document.createElement('canvas');card.width=w;card.height=h
       drawGift(card.getContext('2d'),w,h,5600)
       paintHome.cards.set(ctx,card)
     }
     ctx.drawImage(card,0,0);ctx.restore()
   }
 }
}

// RAF owns the local clock. The relay only carries visits, taps and scores.
export function playCatch({canvas,scene,id,start,now,game,button,tap,note,arrive,preview=false}){
 const ctx=canvas.getContext('2d'),motion=displayMotion()
 let frame,closed=false,last=-1,lastBeat=-1,voice='',pending=false,lastError=false,turn=0,pulsed=0,lastPaint=-100
 const house=scene.role==='house'
 function clear(){
   if(!button)return
   button.hidden=true;button.disabled=false
 }
 function stop(){
   closed=true;cancelAnimationFrame(frame);canvas.hidden=true;clear()
   if(button)button.onclick=null
 }
 if(button)button.onclick=async()=>{
   const state=game()
   if(closed||pending||state.target!==id||!canDrop(state,now()))return
   pending=true;button.disabled=true;button.firstElementChild.textContent='Sending…'
   try{lastError=!await tap(state.visitAt)}catch{lastError=true}
   pending=false
   if(!closed)button.disabled=false
 }
 function draw(stamp){
   if(closed)return
   frame=requestAnimationFrame(draw)
   if(stamp-last<15)return
   last=stamp
   const {ms}=motion.tick(stamp,now()-start)
   if(ms<0)return
   const g=relativeGame(game(),start)
   if(house&&g.target!==id&&stamp-lastPaint<32)return
   lastPaint=stamp
   const cw=canvas.clientWidth,ch=canvas.clientHeight
   if(!cw||!ch)return
   const dpr=Math.min(2,window.devicePixelRatio||1,Math.sqrt(1150000/(cw*ch)))
   const w=Math.max(1,Math.round(cw*dpr)),h=Math.max(1,Math.round(ch*dpr))
   if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
   if(house){
     paintHome(ctx,w,h,id,ms,g)
     if(!preview&&arrivalPulse(g,id,ms,pulsed)){
       pulsed=g.visitAt
       arrive?.(g.visitAt+start)
       note?.(76)
     }
     if(turn!==g.visitAt){lastError=false;turn=g.visitAt}
     if(button){
       const ready=g.target===id&&canDrop(g,ms)
       button.hidden=!ready
       if(ready&&!pending){
         const label=lastError?'Tap to retry':preview?'Drop gift':'Tap to drop the gift'
         if(button.firstElementChild.textContent!==label)button.firstElementChild.textContent=label
       }
     }
     if(g.target===id&&g.visitAt){
       const after=g.releaseAt?ms-g.releaseAt:-Infinity
       const n=g.recalled?0:after>1010?5:after>790?4:after>570?3:after> -380?2:ms-g.visitAt>=2880?1:0
       const key=g.visitAt+':'+n
       if(key!==voice){
         voice=key
         if(n&&after<1250)note?.([0,79,72,76,79,84][n])
       }
     }
   }else{
     const view=scene.fitStage?{...scene,ratio:w/h}:scene
     drawStage(ctx,w,h,view,ms,g)
     const beat=Math.floor(ms/250)
     if(beat!==lastBeat){
       lastBeat=beat
       const midi=pitch[melody[beat%melody.length]]
       const x=flightX(view,ms,g)
       const fanfare=g.releaseAt&&!g.recalled&&ms<g.releaseAt+1110
       if(!fanfare&&midi&&x!==null&&x>=scene.x&&x<scene.x+scene.w)note?.(midi)
     }
   }
 }
 clear()
 ctx.clearRect(0,0,canvas.width,canvas.height)
 canvas.hidden=false
 frame=requestAnimationFrame(draw)
 return stop
}
