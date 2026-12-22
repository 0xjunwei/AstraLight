import {drawStage,drawSanta} from './catch-art.js?v=29'
import {drawHouse} from './house.js?v=29'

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

// Time advances only with a fresh phone observation. An absence never
// awards a point, even if the last packet showed Santa right on top.
export function pursue(s,target,dt,age,ratio){
 const next={...s,live:!!target,seq:s.seq+1}
 if(!target)return {...next,lock:0}
 const step=clamp(dt,0,.14)
 next.u=target.x;next.v=target.y
 const dx=next.u-s.x,dy=next.v-s.y
 const distance=Math.hypot(dx*ratio,dy)
 const travel=(.40+.084*clamp(age,0,23))*step
 if(distance<=travel)return {...next,x:next.u,y:next.v,lock:1}
 const k=travel/distance
 next.x+=k*dx;next.y+=k*dy
 next.lock=clamp(1-(distance-travel)/1.3,0,.99)
 return next
}

function title(c,w,h,y,size,text,color='#fff4cd'){
 c.fillStyle=color;c.textAlign='center';c.textBaseline='middle'
 c.font='800 '+size+'px system-ui, sans-serif'
 c.fillText(text,w/2,h*y,.9*w)
}
function gauge(c,w,h,y,l,lock){
 c.fillStyle='#071327d9';c.beginPath();c.roundRect((w-l)/2,h*y,l,h*.018,h*.009);c.fill()
 if(lock){c.fillStyle='#ffcc5a';c.beginPath();c.roundRect((w-l)/2,h*y,l*lock,h*.018,h*.009);c.fill()}
}
export function drawRunner(c,w,h,id,t,q,pip){
 // Reuse the calibrated window row for the camera's ID and location.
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
 title(c,w,h,.855,.057*u,q.finish?'Caught!':q.lock>0?'MOVE!':q.live?'Keep moving':'Face the camera')
 gauge(c,w,h,.918,w*.7,q.lock)
}

const finaleNotes=[[0,55],[360,67],[720,62],[1080,69],[1450,67],[1590,74],[1730,79],[1880,86],[2180,71],[2580,67],[3040,62],[3350,48],[3590,83],[3910,79],[4210,74],[4500,60],[4730,67],[4940,72],[5190,79],[5400,72],[5600,76],[5800,79],[6000,84],[6200,83],[6400,81],[6600,79],[6800,76],[7000,74],[7200,79],[7400,84]]
export function playChase({canvas,scene,id,start,game,now,note,arrive}){
 const ctx=canvas.getContext('2d'),runner=scene.role==='house'
 const video=runner?document.createElement('video'):null
 if(video){
   video.playsInline=true;video.muted=true;video.preload='auto';video.src='/rescue.mp4?v=29'
 }
 const pip=new Image()
 if(runner)pip.src='/pip.webp?v=29'
 let frame,last=-100,pose=pursuitStart(),started=false,buzzed=false,lastNote=-1,blocked=false,beat=-1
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
   const mix=1-Math.exp(-Math.min(120,stamp-last)/77)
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
     const film=end-900
     if(!started){
       started=true
       video.play().catch(()=>{blocked=true})
     }
     while(lastNote+1<finaleNotes.length&&finaleNotes[lastNote+1][0]<=film){
       const [at,midi]=finaleNotes[++lastNote]
       if(film-at<150)note?.(midi)
     }
     ctx.fillStyle='#080f26';ctx.fillRect(0,0,W,H)
     if(!blocked&&video.readyState>=2){
       const sw=video.videoWidth||1080,sh=video.videoHeight||1920
       const scale=Math.min(W/sw,H/sh)
       ctx.drawImage(video,(W-sw*scale)/2,(H-sh*scale)/2,sw*scale,sh*scale)
     }else{
       title(ctx,W,H,.46,.067*Math.min(W,H),film<3500?'Caught!':'Present rescued!')
     }
     return
   }
   const view=scene.fitStage?{...scene,ratio:W/H}:scene
   for(const a of ['x','y','u','v','lock'])pose[a]+=(q[a]-pose[a])*mix
   if(q.finish&&end>=-650){
     pose.x=pose.u=q.u;pose.y=pose.v=q.v
   }
   pose.scale=clamp(-end/570)
   pose.portal=clamp((end+640)/330)*clamp(1-end/1550)
   pose.live=q.live&&end<0
   if(Math.abs(q.u-q.x)>.014)pose.face=Math.sign(q.u-q.x)
   pose.dir=(pose.dir??1)+((pose.face||1)-(pose.dir??1))*mix
   drawStage(ctx,W,H,view,elapsed,{chase:pose})
   if(q.finish)return
   const b=Math.floor(elapsed/310)
   if(b!==beat&&pose.live&&pose.x>=scene.x&&pose.x<scene.x+scene.w)note?.([64,67,69,71,72,71,69,67][b%8])
   beat=b
   const n=Math.min(W,H)
   if(!pose.live)title(ctx,W,H,.16,n*.05,'Show Pip to the camera')
   if(pose.live)gauge(ctx,W,H,.931,W*.36,pose.lock)
 }
 frame=requestAnimationFrame(draw)
 return ()=>{cancelAnimationFrame(frame);if(video){video.pause();video.removeAttribute('src');video.load()};canvas.hidden=true}
}
