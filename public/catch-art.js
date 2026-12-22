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
function pose(scene,ms,game){
  const W=scene.ratio*1000, w=min(850,.75*W)
  const t=max(0,ms)*.001,phase=t*tau/16
  const radius=(W-w*1.06)*.5,peak=radius*tau/16
  const orbit=W*.5-radius*cos(phase)
  let x=orbit,v=peak*sin(phase),arc=0
  const visit=game?.visitAt,returnAt=game?.releaseAt
  if(visit>0&&ms>=visit){
    const edge=game.side===-1?-w*.54:W+w*.54
    // Blend into a one-way exit with nonzero speed at the edge. On the
    // way back, reverse the blend and join the circulating flight.
    if(returnAt>0&&ms>=returnAt+650){
      if(ms<returnAt+4000){
        const u=(returnAt+4000-ms)/3350
        const weight=u*u*(2-u)
        x+=(edge-orbit)*weight
        v=v*(1-weight)-(edge-orbit)*u*(4-3*u)/3.35
        arc=weight*32-74*sin(u*Math.PI)**2
      }
    }else if(ms<visit+1800){
      const u=(ms-visit)/1800
      const weight=u*u*(2-u)
      x+=(edge-orbit)*weight
      v=v*(1-weight)+(edge-orbit)*u*(4-3*u)/1.8
      arc=weight*32+78*sin(u*Math.PI)**2
    }else return null
  }
  // Turn through the bank with a brief sparkle. The heading follows the
  // tangent even when a judge calls from the opposite side of the room.
  const heading=ms<450?1:Math.tanh(v/peak*19)
  const y=390+68*sin(phase*3+.26)+21*sin(phase*5.5)+arc
  return {x,y,w,heading}
}

export function flightX(scene,ms,game){
  const p=pose(scene,ms,game)
  return p?p.x/(scene.ratio*1000):null
}

// Width and center are in caller coordinates. Leave the transform, alpha
// and clipping untouched so a house can independently animate the landing.
export function drawSanta(c,x,y,width,dir,ms){
  if(!(width>0))return
  const t=max(0,ms)*.001
  c.save()
  c.translate(x,y)
  c.rotate(.049*cos(t*1.16)*dir)
  if(Math.abs(dir)<.98){
    const light=1-Math.abs(dir)
    glow(c,0,0,width*.52,'#ffbd6a90')
    c.fillStyle='#fff4b8';sparkle(c,0,0,width*.28*light)
  }
  c.scale(dir,1)
  glow(c,-.2*width,0,width*.5,'#ffb547aa')
  c.save()
  const opacity=c.globalAlpha
  c.scale(width/800,width/800)
  for(let i=0;i<73;i++){
    const z=(i/73+t*.79)%1,a=i*2.41
    const px=-310-600*z,py=72+sin(a+z*5)*88*z+72*z*z
    c.fillStyle=i%3?'#ffdd70':'#fffbd9'
    c.globalAlpha=opacity*(1-z)*.95
    sparkle(c,px,py,(i%7===0?16:6)*(1-z*.7))
  }
  c.restore()
  if(!sprite&&image?.complete&&image.naturalWidth){
    sprite=surface(1210,550)
    sprite.getContext('2d').drawImage(image,0,0,1210,550)
  }
  if(sprite)c.drawImage(sprite,-width*.5,-width*275/1210,width,width*275/605)
  c.restore()
}

// A short trail of shooting stars points toward the occupied house and
// keeps the stage alive while the judge holds Santa on their phone.
function guide(c,age,W,game){
  const count=max(1,Math.round(W/2100)),side=game.side===-1?-1:1
  c.save()
  for(let i=0;i<count;i++){
    const u=(age*.35+i/count)%1
    const x=side===1?W*u:W*(1-u),y=385+72*sin(x*.0042)
    const a=smooth(0,.44,age)*smooth(.99,.84,u)
    c.globalAlpha=a
    glow(c,x,y,68,'#ffc440a1')
    c.fillStyle='#fff6c6';sparkle(c,x,y,21)
    for(let j=1;j<=35;j++){
      const z=j/35,px=x-side*400*z
      c.globalAlpha=a*(1-z)
      c.fillStyle=j%2?'#ffd257':'#fff4c6'
      sparkle(c,px,385+72*sin(px*.0042)+sin(j*2.31+age*5)*z*39,8-4*z)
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
  const p=pose(scene,ms,game)
  if(p)drawSanta(ctx,p.x,p.y,p.w,p.heading,ms)
  else guide(ctx,(ms-game.visitAt-1800)*.001,W,game)
  ctx.restore()
}
