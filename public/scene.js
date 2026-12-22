import {pose,onstage} from './flight.js?v=14'
import {displayMotion} from './display-motion.js?v=21'
import {drawBeacons} from './beacons.js?v=13'
import {drawRim} from './rim.js?v=21'
import {night} from './night.js?v=20'
import {drawWinter} from './winter.js?v=6'
const sleigh=typeof Image==='function'?new Image():null
if(sleigh)sleigh.src='/sleigh.svg?v=8'
const TAU=2*Math.PI
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v))

// All clients evaluate the same snow at a shared time. The canvas clips a
// window out of the world, so a flake leaving one row enters the next.
function snowField(W,heavy,density=1){
 let seed=5729
 const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 const flakes=[]
 for(let n=0;n<Math.min(3000,density*Math.max(130,W*(heavy ? .56 : .24)));n++){
   const depth=rand()**1.8
   flakes.push({x:rand()*W,y:rand()*1100-50,z:depth,phase:rand()*TAU,
     speed:(heavy?102:65)+depth*137,r:1.1+depth*3.6,crystal:heavy && depth>.83 && rand()<.38})
 }
 return flakes
}
function crystal(ctx,x,y,r,theta){
 ctx.save();ctx.translate(x,y);ctx.rotate(theta);ctx.scale(r,r)
 ctx.strokeStyle='#ecffff';ctx.lineWidth=.086;ctx.lineCap='round';ctx.lineJoin='round'
 for(let k=0;k<6;k++){
   ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(0,-1)
   ctx.moveTo(-.16,-.91);ctx.lineTo(0,-.77);ctx.lineTo(.16,-.91)
   ctx.moveTo(-.26,-.78);ctx.lineTo(0,-.54);ctx.lineTo(.26,-.78)
   ctx.moveTo(0,-.40);ctx.lineTo(.19,-.31);ctx.lineTo(.35,-.20)
   ctx.stroke();ctx.rotate(TAU/6)
 }
 ctx.restore()
}
function spark(ctx,x,y,r){
 ctx.beginPath();ctx.moveTo(x,y-r);ctx.lineTo(x+r*.19,y-r*.2);ctx.lineTo(x+r*.82,y)
 ctx.lineTo(x+r*.19,y+r*.2);ctx.lineTo(x,y+r);ctx.lineTo(x-r*.19,y+r*.2)
 ctx.lineTo(x-r*.82,y);ctx.lineTo(x-r*.19,y-r*.2);ctx.closePath();ctx.fill()
}
function fly(ctx,t,W,sky,lanes){
 const {x,y,width,height,dir,angle,visible}=pose(t*1000,W/1000,lanes)
 if(!visible)return
 const k=width/780
 ctx.save();ctx.translate(x,y);ctx.scale(dir,1)
 ctx.rotate(.029*Math.cos(angle))
 // A warm pulse travels with the rider and the same beat as the bells.
 const beat=(.5+.5*Math.cos(t*Math.PI*4))**3
 const radius=width*(.31+.08*beat)
 const halo=ctx.createRadialGradient(0,0,0,0,0,radius)
 halo.addColorStop(0,'#ffd5689e');halo.addColorStop(.55,'#ffad4330');halo.addColorStop(1,'#ffc45500')
 ctx.fillStyle=halo;ctx.fillRect(-radius,-radius,radius*2,radius*2)
 for(let i=0;i<84;i++){
   const age=(i+.5)/84,a=i*13.341+t*2.5
   const px=width*(-.19-age*.65)+Math.cos(a*2)*age*38*k
   const py=height*.28+(Math.sin(a)*age*53+age*age*40)*k
   ctx.globalAlpha=(1-age)*(.74+.24*Math.sin(a*3))
   ctx.fillStyle=i%4?'#ffe183':'#ffffff'
   spark(ctx,px,py,k*(2.3+(1-age)*(i%5===0?11:4)))
 }
 ctx.globalAlpha=1
 if(sky)ctx.drawImage(sky,-width*171/605,-height/2,width,height)
 ctx.fillStyle='#fff3ae';spark(ctx,0,-height*.57,k*(9+beat*14))
 ctx.restore()
}
// A borderless repeating blue sky gives the camera a trackable surface,
// even as the display pans past the edges of the starting layout.
function snowTextures(){
 const texture=(size,draw)=>{
   const c=document.createElement('canvas')
   c.width=c.height=size
   draw(c.getContext('2d'))
   return c
 }
 const glows=['#0baedf','#3875ec'].map(colour=>texture(256,c=>{
   const g=c.createRadialGradient(128,128,0,128,128,128)
   g.addColorStop(0,colour+'da');g.addColorStop(.56,colour+'50');g.addColorStop(1,colour+'00')
   c.fillStyle=g;c.fillRect(0,0,256,256)
 }))
 const flake=texture(192,c=>{
   c.shadowBlur=8;c.shadowColor='#98eaff'
   crystal(c,96,96,82,0)
 })
 return {glows,flake}
}
function blizzard(ctx,sec,view,flakes,width,height,textures){
 const W=view.ratio*1000, left=view.x*W,top=view.y*1000
 const sw=W*view.w,sh=1000*view.h
 ctx.save()
 ctx.setTransform(width/sw,0,0,height/sh,-left*width/sw,-top*height/sh)
 const cycleX=Math.max(500,W),cycleY=1100
 const wrap=(value,span)=>value-span*Math.floor(value/span)
 ctx.fillStyle='#112e96';ctx.fillRect(left-2,top-2,sw+4,sh+4)
 // Cool, slow waves behind the falling snow. Every phone evaluates the
 // same coordinates, including when a phone leaves the original grid.
 const start=Math.floor((left-380)/480)
 for(let i=start;i*480<left+sw+400;i++){
   const x=i*480+90*Math.sin(sec*.56+i)
   for(let j=Math.floor((top-500)/600);j*600<top+sh+500;j++){
     const y=j*600+110*Math.sin(sec*.52+i*.94+j*1.2)
     ctx.drawImage(textures.glows[(i+j)&1],x-440,y-440,880,880)
   }
 }
 const front=sec*235
 for(const f of flakes){
   const v=f.y+sec*f.speed
   const x=f.x+Math.sin(f.phase+sec*(.5+f.z))*23+Math.sin(sec*.47+f.phase)*19
   const a=left-40+wrap(x-left+40,cycleX)
   const b=top-40+wrap(v-top+40,cycleY)
   if(a>left+sw+40 || b>top+sh+40)continue
   const shine=.5+.5*Math.sin(sec*2+f.phase)
   const pulse=Math.pow(Math.max(0,Math.cos((front-v)*Math.PI*2/cycleY)),7)
   ctx.globalAlpha=Math.min(1,.44+.43*f.z+.12*shine+pulse*.24)
   const r=f.r*(1+.22*shine+.3*pulse)
   for(let xx=a;xx<=left+sw+40;xx+=cycleX)for(let yy=b;yy<=top+sh+40;yy+=cycleY){
     if(f.crystal){
       const radius=r*(4.8+2.6*f.phase/TAU)*96/82
       ctx.save();ctx.translate(xx,yy);ctx.rotate(f.phase+sec*(.27+f.z*.4))
       ctx.drawImage(textures.flake,-radius,-radius,2*radius,2*radius);ctx.restore()
     }else{
       ctx.fillStyle=sec>14.9&&f.z>.65?'#ffdc83':'#f1fcff'
       if(f.z>.70) spark(ctx,xx,yy,r*1.8)
       else {ctx.beginPath();ctx.arc(xx,yy,r,0,TAU);ctx.fill()}
     }
   }
 }
 ctx.restore()
}
function paintWorld(ctx,t,view,flakes,sprite){
 const W=view.ratio*1000
 const left=view.x*W,right=left+W*view.w,top=view.y*1000,btm=top+1000*view.h

 ctx.save()
 // A travelling shower follows the music and the last chord turns the snow gold.
 const p=(t*.20)%1, ring=(t*2)%1
 const wash=ctx.createLinearGradient(0,p*1400-410,0,p*1400)
 wash.addColorStop(0,'#52f5ff00');wash.addColorStop(.62,'#65f6ff2a');wash.addColorStop(1,'#52f5ff00')
 ctx.fillStyle=wash;ctx.fillRect(left,top,right-left,btm-top)
 fly(ctx,t,W,sprite,view.lanes)
 for(const f of flakes){
   const y=(f.y+50+t*f.speed)%1100-50
   if(y<top-30||y>btm+30)continue
   const x=f.x+Math.sin(f.phase+t*(.7+f.z))*22+Math.sin(t*.58+y*.003)*15
   if(x<left-28||x>right+28)continue
   const pulse=Math.max(0,1-Math.abs(y-(t%4)*300)/155)
   ctx.globalAlpha=clamp(.35+f.z*.54+pulse*.35,0,1)
   if(t>14.8 && f.z>.52){
     ctx.fillStyle='#ffde79';spark(ctx,x,y,f.r*2.4)
   }else{
     ctx.fillStyle='#f0fbff';ctx.beginPath()
     ctx.arc(x,y,f.r*(1+pulse*.75),0,TAU);ctx.fill()
   }
 }
 ctx.globalAlpha=(.5+.5*Math.cos(TAU*ring))*.055
 ctx.fillStyle=t>14.8?'#ffda68':'#c5fbff';ctx.fillRect(left,top,right-left,btm-top)
 ctx.restore()
}

export function animateScene(canvas,view,elapsed,preview=false) {
 const ctx=canvas.getContext('2d'),base=document.createElement('canvas')
 const special=['fireworks','aurora','lanterns'].includes(view.kind)
 const locating=view.kind==='locate'
 const tag=preview?undefined:view.tag
 const live=!preview && (view.live===true||Number.isInteger(tag))
 const original=view
 const launches=new Map()
 const snow=view.kind==='snow', W=view.ratio*1000
 const flakes=snowField(snow?Math.max(500,W):W,snow,view.density)
 const motion=displayMotion(view.w,view.h),textures=snow?snowTextures():null
 let frame,stopped=false,currentSize='',sprite=null,last=-Infinity
 function resize(){
   const w=canvas.clientWidth||innerWidth,h=canvas.clientHeight||innerHeight
   const size=w+'x'+h
   if(currentSize===size)return
   currentSize=size
   const ratio=preview?view.ratio:w/h
   const height=Math.max(1,Math.round(Math.min(1600,1920/ratio,Math.sqrt(1120000/ratio),h*Math.min(2,window.devicePixelRatio||1))))
   canvas.width=Math.max(1,Math.round(height*ratio));canvas.height=height
   if(snow || locating)return
   base.width=canvas.width;base.height=height
   // Use one pixel scale in both directions. Browser chrome, rotation
   // and stale viewport reports may change the available height.
   const visibleH=original.ratio*original.w*height/base.width
   view={...original,h:visibleH,y:original.y+(original.h-visibleH)*(special?.5:.4)}
   if(special)return
   if(live){
     // Pad the panorama on both sides so even a full-width top phone can
     // look past the original crop without copying Santa or the village.
     const full=2.4*W,scale=Math.min(1.25,3328/full,canvas.height/(1000*view.h))
     base.width=Math.max(1,Math.ceil(full*scale));base.height=Math.max(1,Math.ceil(1000*scale))
     const bg=base.getContext('2d')
     bg.setTransform(base.width/full,0,0,base.height/1000,0,0)
     drawWinter(bg,full,1000)
     return
   }
   const bg=base.getContext('2d')
   bg.setTransform(base.width/(W*view.w),0,0,height/(1000*view.h),-view.x*base.width/view.w,-view.y*height/view.h)
   drawWinter(bg,W,1000)
 }
 function stop(){
   stopped=true;cancelAnimationFrame(frame);canvas.hidden=true
   base.width=base.height=1
 }
 function draw(stamp=performance.now()){
   if(stopped)return
   frame=requestAnimationFrame(draw)
   if(stamp-last<10)return
   const {ms,dx,dy}=motion.tick(stamp,elapsed())
   if(!original.explore&&ms>=16000){stop();return}
   if(ms<0&&!live)return
   last=stamp
   if(canvas.hidden)canvas.hidden=false
   resize()
   const windowView={...view,lanes:original.lanes,x:view.x+dx,y:view.y+dy}
   const w=canvas.width,h=canvas.height
   const mark=()=>{
     if(preview && original.tiles?.length>1){
       ctx.save();ctx.setTransform(1,0,0,1,0,0)
       // Use a union for the lit areas. Tiny overlaps due to camera
       // rounding must not create false black seams in the preview.
       ctx.globalCompositeOperation='destination-in'
       ctx.beginPath()
       function panel(b,stroke){
         ctx.save()
         ctx.translate((b.x+b.w/2)*w,(b.y+b.h/2)*h)
         ctx.rotate(b.tilt||0)
         if(stroke)ctx.strokeRect(-b.w*w/2,-b.h*h/2,b.w*w,b.h*h)
         else ctx.rect(-b.w*w/2,-b.h*h/2,b.w*w,b.h*h)
         ctx.restore()
       }
       for(const b of original.tiles)panel(b,false)
       ctx.fillStyle='#fff';ctx.fill()
       ctx.globalCompositeOperation='destination-over'
       ctx.fillStyle='#050a18';ctx.fillRect(0,0,w,h)
       ctx.globalCompositeOperation='source-over'
       for(const b of original.tiles){
         const hot=onstage(original.passes?.[b.id],ms)
         ctx.lineWidth=hot?6:2;ctx.strokeStyle=hot?'#ffda74':'#92bcdf88'
         panel(b,true)
       }
       ctx.restore()
     }
     if(!preview&&Number.isInteger(original.rim))drawRim(ctx,w,h,original.rim)
     if(Number.isInteger(tag))drawBeacons(ctx,w,h,tag,original.dot)
   }
   if(locating || ms<0){
     ctx.setTransform(1,0,0,1,0,0)
     ctx.fillStyle='#060e25';ctx.fillRect(0,0,w,h)
     mark();return
   }
   const seconds=ms/1000*(original.rate||1)
   if(snow){
     blizzard(ctx,seconds,windowView,flakes,w,h,textures)
     mark();return
   }
   if(special){
     ctx.setTransform(w/(W*view.w),0,0,h/(1000*view.h),-windowView.x*w/view.w,-windowView.y*h/view.h)
     // A phone rotated on the table needs the inverse rotation of the
     // panorama about its lit centre. Draw overscan for all four corners.
     if(original.tilt){
       const cx=(windowView.x+view.w/2)*W,cy=(windowView.y+view.h/2)*1000
       ctx.translate(cx,cy);ctx.rotate(-original.tilt);ctx.translate(-cx,-cy)
       const pad=Math.sin(Math.abs(original.tilt))*.5
       const dx=pad*view.h/view.ratio,dy=pad*view.w*view.ratio
       windowView.x-=dx;windowView.w+=2*dx
       windowView.y-=dy;windowView.h+=2*dy
     }
     windowView.panels=original.panels
     windowView.launches=launches
     windowView.cycle=Math.floor(seconds/16)
     night(ctx,windowView,view.kind==='fireworks'?seconds%16:seconds,W)
     mark();return
   }
   if(!sprite && sleigh?.complete && sleigh.naturalWidth){
     sprite=document.createElement('canvas');sprite.width=1210;sprite.height=550
     sprite.getContext('2d').drawImage(sleigh,0,0,1210,550)
   }
   ctx.setTransform(1,0,0,1,0,0)
   if(live){
     ctx.fillStyle='#070c3a';ctx.fillRect(0,0,w,h)
     const bottom=(1-windowView.y)*h/view.h
     if(bottom<h){ctx.fillStyle='#acd4fe';ctx.fillRect(0,bottom-1,w,h-bottom+1)}
     ctx.drawImage(base,-(windowView.x+.7)*w/view.w,-windowView.y*h/view.h,w*2.4/view.w,h/view.h)
   }else ctx.drawImage(base,0,0)
   ctx.setTransform(w/(W*view.w),0,0,h/(1000*view.h),-windowView.x*w/view.w,-windowView.y*h/view.h)
   paintWorld(ctx,(original.explore?ms%16000:ms)/1000,windowView,flakes,sprite)
   mark()
 }
 frame=requestAnimationFrame(draw)
 stop.move=motion.move
 return stop
}
