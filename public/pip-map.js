// Pip's centre comes from the camera. Keep a drawable target even outside
// the screens, but never let clamping to an edge create a successful catch.
const clip=n=>Math.max(0,Math.min(1,n))
const inside=n=>n>=-1e-8&&n<=1+1e-8
const unavailable=()=>({x:.5,y:.5,canCatch:false})

export function projectPip(point,geometry,bounds,reverse=false){
  if(!Number.isFinite(point?.x)||!Number.isFinite(point?.y))return unavailable()
  const panels=geometry?.measured?geometry.screens:[]
  let x=point.x,y=point.y,eligible=inside(x)&&inside(y)
  if(bounds){
    const {a,b}=bounds,dx=b.x-a.x,dy=b.y-a.y
    // The user marks physical left first, even if the camera is mirrored.
    if(!Number.isFinite(dx+dy)||Math.abs(dx)<.1||dy<.05)return unavailable()
    x=(x-a.x)/dx
    y=(y-a.y)/dy
    eligible=eligible&&inside(x)&&inside(y)
  }else if(panels.length){
    // Derive the local direction from the scan order. A camera facing the
    // backs of the players and a camera facing the audience see opposite X.
    const order=panels.at(-1).x<panels[0].x?-1:1
    let nearest=null
    for(const s of panels){
      if(!(s.w>0&&s.h>0&&s.span>0&&s.height>0))continue
      const u=.5+order*(point.x-s.x)/s.w,v=.5+(point.y-s.y)/s.h
      const dist=Math.hypot((u-clip(u))*s.w*(geometry.ratio||1),(v-clip(v))*s.h)
      if(!nearest||dist<nearest.dist)nearest={s,u,v,dist}
    }
    if(!nearest)return unavailable()
    const {s,u,v}=nearest
    // A phone straddling the top bezel may hand off at the top pixel.
    // A phone wholly beyond the edge or between two laptops may not.
    const reach=Math.min(.06,Math.max(0,point.h||0)*.45/s.h)
    eligible=eligible&&inside(u)&&v>=-reach-1e-8&&v<=1+1e-8
    x=s.start+clip(u)*s.span
    y=s.top+clip(v)*s.height
  }
  if(reverse)x=1-x
  if(!Number.isFinite(x+y))return unavailable()
  // A manual alignment or reversal can put a point over a world-space
  // bezel or above the crop of a shorter screen.
  const visible=!panels.length||panels.some(s=>
    inside((x-s.start)/s.span)&&inside((y-s.top)/s.height))
  return {x:clip(x),y:clip(y),canCatch:eligible&&visible}
}
