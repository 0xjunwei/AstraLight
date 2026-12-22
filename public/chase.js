import {drawStage,drawSanta} from './catch-art.js?v=33'
import {drawHouse,drawPipStrip} from './house.js?v=31'

const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n))
export const pursuitStart=()=>({x:.12,y:.43,u:.86,v:.38,lock:0,live:false,seq:0,finish:0,at:0})

// Convert camera positions into the continuous stage, including the
// physical gaps. For an unscanned rehearsal use the entire camera view.
export function aim(p,geometry){
 if(!geometry.measured)return {x:clamp(p.x),y:clamp(p.y)}
 const screens=geometry.screens
 const distance=a=>Math.max(0,Math.abs(p.x-a.x)-a.w/2)
 const a=screens.reduce((a,b)=>distance(a)<=distance(b)?a:b)
 const x=a.start+a.span*(.5+(p.x-a.x)/a.w)
 const y=a.top+a.height*(.5+(p.y-a.y)/a.h)
 return {x:clamp(x),y:clamp(y)}
}

// Never interpolate the target from the initial placeholder or an old
// position on reacquisition. Confirm new tracks on two independent frames.
export function pipTrack(){
 let last=null,candidate=null
 const nearby=(a,b,dt)=>a.mirrored===b.mirrored&&
   Math.max(a.w/b.w,b.w/a.w)<1.85&&
   Math.hypot(a.x-b.x,a.y-b.y)<Math.min(.37,.045+Math.max(a.w,b.w)*.55+dt*.00125)
 return (p,t)=>{
   if(!p||!Number.isFinite(p.x+p.y+p.w)||p.w<=0||p.confidence<.77){
     candidate=null
     return null
   }
   const current=last&&t-last.at<375&&nearby(last,p,t-last.at)
   if(!current){
     const confirmed=candidate&&t>candidate.at&&t-candidate.at<550&&
       nearby(candidate,p,t-candidate.at)&&candidate.lights>=4&&p.lights>=4&&
       (candidate.lights===5||p.lights===5||Math.min(candidate.confidence,p.confidence)>=.83)
     candidate={...p,at:t}
     if(!confirmed)return null
   }
   candidate=null
   last={...p,at:t}
   return p
 }
}

export function pipCentre(p,aspect,ratio){
 const width=p.w/.8712,height=width*ratio/Math.max(.3,(aspect||500)/1000)
 const tilt=p.tilt||0
 return {...p,x:p.x+.204*height*Math.sin(tilt)/ratio,y:p.y-.204*height*Math.cos(tilt),w:width,h:height}
}

// Time advances only with a fresh phone observation. An absence never
// awards a point, even if the last packet showed Santa right on top.
export function pursue(s,target,dt,age,ratio,speed=1){
 const next={...s,live:!!target,seq:s.seq+1}
 if(!target)return {...next,lock:0}
 const step=clamp(dt,0,.24)
 next.u=target.x;next.v=target.y
 const dx=next.u-s.x,dy=next.v-s.y
 const distance=Math.hypot(dx*ratio,dy)
 // Base speed scales with the whole stage, so adding laptops no longer
 // multiplies the time it takes to cross the room.
 const base=Math.max(.94,ratio*.36)
 const travel=(base+.16*clamp(age,0,7))*clamp(speed,.65,1.5)*step
 if(distance<=travel)return {...next,x:next.u,y:next.v,lock:1}
 const k=travel/distance
 next.x+=k*dx;next.y+=k*dy
 next.lock=clamp(1-(distance-travel)/1.3,0,.99)
 return next
}

// A camera hit can start a hold, but cannot on its own win the game.
// Require a recent draw on the same laptop, after this exact hold began.
export function catchGuard(){
 let hold
 function reset(){hold=null;return false}
 function observe(q,target,screen,draw,at,ratio,lights){
   if(!q.live||q.lock!==1||!target?.canCatch||lights<4||screen==null)return reset()
   const distance=p=>Math.hypot((q.u-p.x)*ratio,q.v-p.y)
   if(!hold||screen!==hold.screen||at-hold.last>320||distance(hold)>.063){
     hold={screen,x:q.u,y:q.v,seq:q.seq,start:at,last:at,frames:1}
     return false
   }
   if(at>hold.last)hold.frames++
   hold.last=at
   return !!(hold.frames>=3&&at-hold.start>=360&&draw&&draw.id===screen&&
     draw.seq>=hold.seq&&draw.seq<=q.seq&&draw.at>=hold.start-60&&
     at-draw.at>=-80&&at-draw.at<450&&distance(draw)<.043)
 }
 return {reset,observe}
}

function title(c,w,h,y,size,text,color='#fff4cd'){
 c.fillStyle=color;c.textAlign='center';c.textBaseline='middle'
 c.font='800 '+size+'px system-ui, sans-serif'
 c.fillText(text,w/2,h*y,.9*w)
}
function gauge(c,w,h,y,l,lock){
 const fill=Number.isFinite(lock)?clamp(lock):0
 c.save()
 c.setTransform(1,0,0,1,0,0)
 c.fillStyle='#071327d9';c.fillRect((w-l)/2,h*y,l,h*.013)
 c.fillStyle='#83f5eb';c.fillRect((w-l)/2,h*y,l*fill,h*.013)
 c.restore()
}
export function drawRunner(c,w,h,id,t,q,pip){
 // Keep the tracking strip stationary while Pip bounces.
 drawHouse(c,w,h,id,t)
 const u=Math.min(w,h),d=Math.min(w*.92,h*.518)
 const grad=c.createLinearGradient(0,0,0,h*.65)
 grad.addColorStop(0,'#0a0825');grad.addColorStop(1,'#513c89')
 c.fillStyle=grad;c.fillRect(0,0,w,h*.63)
 for(let i=0;i<45;i++){
   c.fillStyle=i%4?'#eeeaffaa':'#ffe6b5';c.beginPath();c.arc(w*((i*.713)%1),h*((i*.231+t*.00006)%.61),u*(.002+i%3*.001),0,Math.PI*2);c.fill()
 }
 if(pip?.naturalWidth){
   c.save();c.translate(w*.5+.035*u*Math.sin(t/273),h*.369+.012*u*Math.cos(t/147))
   c.rotate(.056*Math.sin(t/205));c.drawImage(pip,-d/2,-d/2,d,d);c.restore()
 }
 title(c,w,h,.082,.074*u,'PIP • GIFT THIEF')
 c.fillStyle='#100f2c';c.fillRect(0,.793*h,w,.21*h)
 drawPipStrip(c,w,h,id)
 title(c,w,h,.855,.057*u,q.finish?'Caught!':q.lock>0?'MOVE!':q.live?'Keep moving':'Face the camera')
 gauge(c,w,h,.918,w*.7,q.lock)
}

export function playChase({canvas,scene,id,start,game,now,note,arrive,onContact}){
 const ctx=canvas.getContext('2d'),runner=scene.role==='house'
 const pip=new Image()
 if(runner)pip.src='/pip.webp?v=29'
 let frame,last=-100,pose=pursuitStart(),started=false,buzzed=false,beat=-1
 // Clear the previous cue immediately, including the sync countdown.
 ctx.setTransform(1,0,0,1,0,0)
 ctx.fillStyle='#080f26';ctx.fillRect(0,0,canvas.width,canvas.height)
 canvas.hidden=false
 function draw(stamp){
   frame=requestAnimationFrame(draw)
   const t=now(),elapsed=t-start
   if(elapsed<0||stamp-last<15)return
   const w=canvas.clientWidth,h=canvas.clientHeight
   if(!w||!h)return
   const k=Math.min(window.devicePixelRatio||1,runner?3:2,Math.sqrt((runner?2073600:1250000)/(w*h)))
   const W=Math.round(w*k),H=Math.round(h*k)
   if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
   const q=game()?.chase||pursuitStart()
   const mix=1-Math.exp(-Math.min(120,stamp-last)/54)
   last=stamp
   const end=q.finish?t-q.finish:-Infinity
   if(runner){
     if(end<900){
       drawRunner(ctx,W,H,id,elapsed,q,pip)
       if(end>=0){
         if(!buzzed){buzzed=true;arrive?.(q.finish)}
         const f=1-(1-end/900)**2,side=q.u<.5?-1:1
         const vertical=q.v<.27?1:q.v>.73?-1:0
         const x=W*(.5+(vertical?0:-side*.88)*(1-f))
         const y=H*(.4+vertical*.92*(1-f)-.066*Math.sin(f*Math.PI))
         drawSanta(ctx,x,y,Math.min(W,H)*(.48+.42*f),side,elapsed,-vertical*.65*(1-f),true)
       }
       return
     }
     // The shared credits clock takes over after the phone entrance.
     // If an update is late, keep the last pose instead of starting a movie.
     return
   }
   const view=scene.fitStage?{...scene,ratio:W/H}:scene
   if(!started&&q.live){
     started=true;pose.x=q.x;pose.y=q.y
   }
   if(!pose.live&&q.live){pose.u=q.u;pose.v=q.v}
   for(const a of ['x','y','u','v','lock']){
     const follow=a==='u'||a==='v'?1-(1-mix)**2:mix
     if(Number.isFinite(q[a]))pose[a]+=(clamp(q[a])-pose[a])*follow
   }
   pose.scale=!started?0:q.finish?clamp(-end/270):1
   pose.portal=q.finish?clamp((end+300)/190)*clamp(1-end/1200):0
   pose.live=q.live&&end<0&&(!q.at||t-q.at<550||q.finish>0)
   if(Math.abs(q.u-q.x)>.014)pose.face=Math.sign(q.u-q.x)
   pose.dir=pose.face||1
   drawStage(ctx,W,H,view,elapsed,{chase:pose})
   if(q.finish)return
   if(onContact){
     const zoom=Math.max(W/(view.w*view.ratio),H/view.h)
     const visible=Math.abs(pose.x-view.x-view.w/2)*zoom*view.ratio<=W/2+1&&
       Math.abs(pose.y-view.y-view.h/2)*zoom<=H/2+1
     const touching=pose.live&&visible&&q.lock>=.98&&
       Math.hypot((pose.x-q.u)*view.ratio,pose.y-q.v)<.035
     onContact(touching?{id,at:Math.round(t),seq:q.seq,x:pose.x,y:pose.y}:null)
   }
   const b=Math.floor(elapsed/310)
   if(b!==beat&&pose.live&&pose.x>=scene.x&&pose.x<scene.x+scene.w)note?.([64,67,69,71,72,71,69,67][b%8])
   beat=b
   const n=Math.min(W,H)
   if(!pose.live)title(ctx,W,H,.16,n*.05,'Show Pip to the camera')
   if(pose.live)gauge(ctx,W,H,.931,W*.36,pose.lock)
 }
 frame=requestAnimationFrame(draw)
 return ()=>{cancelAnimationFrame(frame);canvas.hidden=true}
}
