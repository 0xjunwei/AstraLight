import {drawStage,drawSanta,flightX} from './catch-art.js?v=25'
import {drawHouse} from './house.js?v=25'
import {drawGift} from './gift.js?v=25'
import {canDrop,relativeGame} from './catch-plan.js?v=25'
import {displayMotion} from './display-motion.js?v=21'
const clamp=x=>Math.max(0,Math.min(1,x))
const melody='EEe-EEe-EGCDe---FFFFFEEEEDDED-G-EEe-EEe-EGCDe---FFFFFEEEGGFDC---'
const pitch={C:72,D:74,E:76,e:76,F:77,G:79}

function paintHome(ctx,w,h,id,ms,g){
 const ours=g.target===id&&g.visitAt>0
 const arrival=ms-g.visitAt,depart=g.releaseAt?ms-g.releaseAt:-Infinity
 const gift=ours&&!g.recalled?depart+420:-Infinity
 if(gift<2200||gift>=5600)drawHouse(ctx,w,h,id,ms)
 if(ours&&arrival>1640&&depart<800){
   const u=clamp((arrival-1640)/1360)
   const out=clamp((depart+110)/910)
   const sw=Math.min(.94*w,.9*h)
   const x=w/2-g.side*(w+sw)*.52*((1-u)**2+out*out)
   const y=h*(.27+.08*(1-u)**2-.14*out)+Math.sin(ms*.003)*h*.012
   const turn=clamp((depart+415)/430)
   drawSanta(ctx,x,y,sw*(1-out*.32),g.side*Math.cos(Math.PI*turn),ms)
 }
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
export function playCatch({canvas,scene,id,start,now,game,button,tap,note,preview=false}){
 const ctx=canvas.getContext('2d'),motion=displayMotion()
 let frame,closed=false,last=-1,lastBeat=-1,voice='',pending=false,lastError=false,turn=0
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
   if(stamp-last<(house?31:15))return
   last=stamp
   const {ms}=motion.tick(stamp,now()-start)
   if(ms<0)return
   const g=relativeGame(game(),start)
   const cw=canvas.clientWidth,ch=canvas.clientHeight
   if(!cw||!ch)return
   const dpr=Math.min(2,window.devicePixelRatio||1,Math.sqrt(1150000/(cw*ch)))
   const w=Math.max(1,Math.round(cw*dpr)),h=Math.max(1,Math.round(ch*dpr))
   if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
   if(house){
     paintHome(ctx,w,h,id,ms,g)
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
       if(midi&&x!==null&&x>=scene.x&&x<scene.x+scene.w)note?.(midi)
     }
   }
 }
 clear()
 ctx.clearRect(0,0,canvas.width,canvas.height)
 canvas.hidden=false
 frame=requestAnimationFrame(draw)
 return stop
}
