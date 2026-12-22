// The relay clock is sampled over mobile data. Advance on the device's
// monotonic display clock and ease in small clock corrections, so a new
// latency estimate never reverses the animation or skips a whole frame.
export function displayMotion(){
 let last,ms,goalX=0,goalY=0
 const axis=()=>({position:0,velocity:0})
 const x=axis(),y=axis()
 function advance(a,goal,dt){
   // Exact critically damped response. Carry velocity over to the next
   // sample so infrequent camera packets don't cause a stop/start motion.
   const rate=1/85,delta=a.position-goal,k=a.velocity+rate*delta
   const decay=Math.exp(-rate*dt)
   const next=goal+(delta+k*dt)*decay
   const crossed=delta*(next-goal)<=0
   a.velocity=crossed?0:(a.velocity-rate*k*dt)*decay
   a.position=crossed?goal:next
 }
 return {
   move(u,v){
     if(Number.isFinite(u)&&Number.isFinite(v)){goalX=u;goalY=v}
   },
   tick(stamp,observed){
     const dt=last===undefined?0:Math.max(0,stamp-last)
     if(last===undefined||dt>900)ms=observed
     else{
       const error=observed-(ms+dt)
       ms+=dt+Math.max(-dt*.035,Math.min(dt*.035,error*.06))
     }
     last=stamp
     advance(x,goalX,Math.min(dt,55))
     advance(y,goalY,Math.min(dt,55))
     return {ms,dx:x.position,dy:y.position}
   }
 }
}
