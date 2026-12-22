// One timeline for the entire runway. All world coordinates are measured
// in thousandths of the wall height, including the trail and falling snow.
import {drawWinter} from './winter.js?v=6'

const tau=Math.PI*2,{sin,cos,min,max}=Math
const sat=n=>max(0,min(1,n))
function smooth(a,b,v){
  const t=sat((v-a)/(b-a))
  return t*t*(3-2*t)
}
const panorama=new WeakMap()
const image=typeof Image==='function'?new Image():null
if(image)image.src='/sleigh.svg?v=8'
let sprite
function surface(w,h){
  const c=document.createElement('canvas')
  c.width=w;c.height=h
  return c
}
function sky(ctx,w,h,W,zoom,dx,dy){
  const key=[w,h,W,zoom,dx,dy].join('/')
  let entry=panorama.get(ctx)
  if(entry?.key!==key){
    const canvas=surface(w,h),bg=canvas.getContext('2d')
    bg.fillStyle='#0a1142';bg.fillRect(0,0,w,h)
    bg.setTransform(zoom,0,0,zoom,dx,dy)
    drawWinter(bg,W,1000)
    entry={key,canvas}
    panorama.set(ctx,entry)
  }
  ctx.drawImage(entry.canvas,0,0)
}
function sparkle(c,x,y,r){
  c.beginPath()
  c.moveTo(x,y-r);c.lineTo(x+r*.16,y-r*.17);c.lineTo(x+r*.8,y)
  c.lineTo(x+r*.16,y+r*.17);c.lineTo(x,y+r);c.lineTo(x-r*.16,y+r*.17)
  c.lineTo(x-r*.8,y);c.lineTo(x-r*.16,y-r*.17);c.closePath()
  c.fill()
}
function glow(c,x,y,r,colour){
  const light=c.createRadialGradient(x,y,0,x,y,r)
  light.addColorStop(0,colour);light.addColorStop(1,colour.slice(0,7)+'00')
  c.fillStyle=light;c.fillRect(x-r,y-r,2*r,2*r)
}
function flakes(c,t,left,span){
  c.fillStyle='#e5f8ff'
  const start=Math.floor((left-30)/500),end=Math.floor((left+span+30)/500)
  for(let tile=start;tile<=end;tile++){
    for(let i=0;i<61;i++){
      const j=tile*61+i,depth=.5+.5*sin(j*331.21)
      const x=tile*500+(i*317%500)+18*sin(t+j)
      const y=((j*571+100000*1040+t*(30+depth*83))%1040)-20
      const r=.9+2.3*depth
      c.globalAlpha=.28+depth*.54
      if(i%13===1)sparkle(c,x,y,r*3)
      else c.fillRect(x-r,y-r,r*2,r*2)
    }
  }
  c.globalAlpha=1
}

// Both the chime routing and the canvas use this exact curve. The position
// and tangent match the free-running orbit at departure and at re-entry.
// No clock is reset when an updated game snapshot arrives.
// Distance is measured in sleigh widths past the laptop bezel. While
// straddling it, both devices use identical speed, heading and bank.
export function crossing(ms,g){
  const back=!!g.releaseAt&&ms>=g.releaseAt-400
  const time=back?g.releaseAt+920-ms:ms-g.visitAt-1460
  const vertical=!!g.portal,sign=vertical?(g.portal.edge==='top'?-1:1):g.side
  return {back,time,sign,vertical,dist:time/500,heading:g.side*(back?-1:1),
    tilt:vertical?sign*g.side*.68:0}
}

export function stagePose(scene,ms,game){
  const W=scene.ratio*1000,w=min(850,.75*W)
  const phase=max(0,ms)*.001*tau/16
  const orbit=W*.5-(W-w*1.06)*.5*cos(phase)
  const baseY=390+68*sin(phase*3+.26)+21*sin(phase*5.5)
  const face=ms<450?1:Math.tanh(sin(phase)*19)
  if(!game?.visitAt||ms<game.visitAt||(game.releaseAt&&ms>=game.releaseAt+4000))
    return {x:orbit,y:baseY,w,heading:face}
  const {back,time,sign,vertical,dist,heading,tilt}=crossing(ms,game)
  if(time>=340)return null
  const width=min(w,(game.seam?.width??.46)*1000)
  const edgeY=game.seam?.y??(vertical?(sign<0?0:1):.34)
  // Ease into a straight section before the nose reaches the edge.
  // Bound its extension so a long approach never crosses the far edge.
  const lead=dist<-.6?-.6-.28*Math.tanh((-dist-.6)/.28):dist
  const x=vertical?game.portal.x*W:(sign>0?W:0)+sign*width*lead
  const y=edgeY*1000+(vertical?sign*width*lead:0)
  const mix=smooth(back?-3080:-1460,-300,time)
  const bank=smooth(back?-3080:-1460,back?-1900:-850,time)
  return {x:orbit+(x-orbit)*mix,y:baseY+(y-baseY)*mix,w:w+(width-w)*mix,
    heading:face+(heading-face)*bank,tilt:tilt*mix}
}

export function flightX(scene,ms,game){
  const p=stagePose(scene,ms,game)
  return p&&p.y>=0&&p.y<=1000?p.x/(scene.ratio*1000):null
}

// Width and center are in caller coordinates. Leave the transform, alpha
// and clipping untouched so a house can independently animate the landing.
export function drawSanta(c,x,y,width,dir,ms,tilt=0,chasing=false){
  if(!(width>0))return
  const t=max(0,ms)*.001
  c.save()
  c.translate(x,y)
  c.rotate(tilt+.049*cos(t*1.16)*dir)
  if(!chasing&&Math.abs(dir)<.98){
    const light=1-Math.abs(dir)
    glow(c,0,0,width*.52,'#ffbd6a90')
    c.fillStyle='#fff4b8';sparkle(c,0,0,width*.28*light)
  }
  // Avoid near-singular transforms when reversing mid-chase.
  c.scale(chasing?(dir<0?-1:1):dir,1)
  if(!chasing)glow(c,-.2*width,0,width*.5,'#ffb547aa')
  c.save()
  const opacity=c.globalAlpha
  c.scale(width/800,width/800)
  for(let i=0;i<73;i++){
    const z=(i/73+t*.79)%1,a=i*2.41
    const px=-310-600*z,py=72+sin(a+z*5)*88*z+72*z*z
    c.fillStyle=chasing?(i%3?'#77eaff':'#ffffff'):(i%3?'#ffdd70':'#fffbd9')
    c.globalAlpha=opacity*(1-z)*.95
    sparkle(c,px,py,(i%7===0?16:6)*(1-z*.7))
  }
  c.restore()
  if(!sprite&&image?.complete&&image.naturalWidth){
    sprite=surface(1210,550)
    sprite.getContext('2d').drawImage(image,0,0,1210,550)
  }
  if(sprite)c.drawImage(sprite,-width*.5,-width*275/1210,width,width*275/605)
  if(chasing&&sprite){
    c.translate(-width*.5,-width*275/1210);c.scale(width/605,width/605)
    c.lineCap='round'
    for(const [x,y] of [[181,80],[206,77]]){
      c.fillStyle='#ffb477';c.beginPath();c.ellipse(x,y-3,10,8,0,0,tau);c.fill()
      c.fillStyle='#fff9ed';c.beginPath();c.ellipse(x,y,6,5,0,0,tau);c.fill()
      c.fillStyle='#3c1425';c.beginPath();c.arc(x+2,y,3.8,0,tau);c.fill()
    }
    c.beginPath();c.moveTo(171,68);c.lineTo(190,76);c.moveTo(199,74);c.lineTo(211,66)
    c.strokeStyle='#762141';c.lineWidth=7;c.stroke()
    c.strokeStyle='#fffbed';c.lineWidth=4;c.stroke()
    c.fillStyle='#ffdaa9';c.beginPath();c.ellipse(198,111,10,5,0,0,tau);c.fill()
    c.strokeStyle='#5b2136';c.lineWidth=3;c.beginPath();c.moveTo(190,113);c.quadraticCurveTo(199,105,206,112);c.stroke()
  }
  c.restore()
}

// A short trail of shooting stars points toward the occupied house and
// keeps the stage alive while the judge holds Santa on their phone.
function guide(c,age,W,game){
  const count=max(1,Math.round(W/2100)),side=game.side===-1?-1:1
  c.save()
  for(let i=0;i<count;i++){
    const u=(age*.35+i/count)%1
    const vertical=game.portal,up=vertical?.edge==='top'
    const x=vertical?vertical.x*W+42*sin(u*tau):side===1?W*u:W*(1-u)
    const y=vertical?500+(up?-1:1)*500*u:385+72*sin(x*.0042)
    const a=smooth(0,.44,age)*smooth(.99,.84,u)
    c.globalAlpha=a
    glow(c,x,y,68,'#ffc440a1')
    c.fillStyle='#fff6c6';sparkle(c,x,y,21)
    for(let j=1;j<=35;j++){
      const z=j/35,px=x-side*400*z
      c.globalAlpha=a*(1-z)
      c.fillStyle=j%2?'#ffd257':'#fff4c6'
      const scatter=sin(j*2.31+age*5)*z*39
      if(vertical)sparkle(c,vertical.x*W+42*sin((u-z*.48)*tau)+scatter,y+(up?1:-1)*240*z,8-4*z)
      else sparkle(c,px,385+72*sin(px*.0042)+scatter,8-4*z)
    }
  }
  c.restore()
}

export function drawStage(ctx,width,height,scene,ms,game){
  if(!(width>0&&height>0)||scene.role==='house')return
  ctx.save()
  ctx.setTransform(1,0,0,1,0,0)
  ctx.globalCompositeOperation='source-over'
  ctx.globalAlpha=1
  const W=scene.ratio*1000
  const zoom=max(width/(scene.w*W),height/(scene.h*1000))
  const dx=width/2-(scene.x+scene.w*.5)*W*zoom
  const dy=height/2-(scene.y+scene.h*.5)*1000*zoom
  sky(ctx,width,height,W,zoom,dx,dy)
  ctx.setTransform(zoom,0,0,zoom,dx,dy)
  flakes(ctx,max(0,ms)*.001,-dx/zoom,width/zoom)
  if(game?.chase){
    const {x,y,u,v,dir,lock,live,scale=1,portal=0}=game.chase
    const sx=x*W,sy=y*1000
    if(live){
      const tx=u*W,ty=v*1000
      ctx.save();ctx.lineWidth=5;ctx.lineCap='round';ctx.setLineDash([3,27])
      ctx.lineDashOffset=-ms/20;ctx.strokeStyle='#a9f7ffac'
      ctx.beginPath();ctx.moveTo(sx,sy);ctx.lineTo(tx,ty);ctx.stroke()
      ctx.restore()
      ctx.fillStyle='#eaffff';sparkle(ctx,tx,ty,38+5*sin(ms/90))
      ctx.lineWidth=9;ctx.strokeStyle='#ffffff63';ctx.beginPath();ctx.arc(tx,ty,73,0,tau);ctx.stroke()
      ctx.strokeStyle='#76ffdd';ctx.beginPath();ctx.arc(tx,ty,73,-tau/4,tau*(lock-.25));ctx.stroke()
    }
    if(portal>0){
      const tx=u*W,ty=v*1000
      ctx.save();ctx.globalAlpha=portal
      ctx.beginPath();ctx.arc(tx,ty,82*portal,0,tau)
      ctx.strokeStyle='#8cecff';ctx.lineWidth=5;ctx.stroke()
      for(let j=0;j<32;j++){
        const a=j*2.4+ms*.002,r=45+((j*31+ms*.12)%145)
        ctx.fillStyle=j%3?'#86edff':'#ffffff'
        sparkle(ctx,tx+r*cos(a),ty+r*sin(a),5+j%10)
      }
      ctx.restore()
    }
    if(scale>.015){
      // Track the rider's face, rather than the middle of the reindeer team.
      const width=min(690,.64*W)*sat(scale),side=(dir??1)<0?-1:1
      drawSanta(ctx,sx+side*.18*width,sy+.083*width,width,side,ms,0,true)
    }
    ctx.restore();return
  }
  const p=stagePose(scene,ms,game)
  if(p)drawSanta(ctx,p.x,p.y,p.w,p.heading,ms,p.tilt)
  else guide(ctx,(ms-game.visitAt-1800)*.001,W,game)
  ctx.restore()
}
