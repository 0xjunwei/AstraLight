// Only the phone's synthesized voices go through this stage. The recorded
// track is already mastered, and uses native media playback on mobile.
const outputs=new WeakMap()
export function speaker(ctx){
 if(outputs.has(ctx))return outputs.get(ctx)
 if(!ctx.createWaveShaper)return ctx.destination
 const limiter=ctx.createWaveShaper()
 // Keep the body of a note linear. Round the peak when several notes
 // overlap, with a ceiling below full scale and no scheduling latency.
 const curve=new Float32Array(4097)
 for(let i=0;i<curve.length;i++){
   const x=(i-2048)/2048,v=Math.abs(x)*3.4
   curve[i]=Math.sign(x)*(v<.55?v:.55+.34*Math.tanh((v-.55)/.34))
 }
 limiter.curve=curve
 limiter.oversample='2x'
 limiter.connect(ctx.destination)
 outputs.set(ctx,limiter)
 return limiter
}
