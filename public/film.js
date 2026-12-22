// One native decoder per device, one coordinate system across all screens.
// Uniform scaling keeps the film's original aspect even after rotation.
export const filmLength=30000
export function filmRect(scene,w,h){
 const ratio=scene.ratio, scale=scene.fit?Math.min(ratio/(16/9),1):Math.max(ratio/(16/9),1)
 const pixels=Math.max(w/(scene.w*ratio),h/scene.h)
 const width=16/9*scale*pixels,height=scale*pixels
 return {width,height,left:(w-width)/2+(.5-scene.x-scene.w/2)*ratio*pixels,
   top:(h-height)/2+(.5-scene.y-scene.h/2)*pixels}
}
export function filmRate(seconds){
 return Math.abs(seconds)<.038?1:Math.max(.94,Math.min(1.06,1+seconds*.36))
}
export function playFilm(video,scene,elapsed,sound,retry,reason){
 let closed=false,pending=false,blocked=false,silent=false,timer,lastSeek=-Infinity,lastSize=''
 const layer=video.parentElement
 // A small, blurred copy fills unused space without hiding captions or
 // asking the device to decode a second stream.
 const halo=scene.fit?document.createElement('canvas'):null
 if(halo){
   halo.width=48;halo.height=27
   halo.style.cssText='position:absolute;inset:-9%;width:118%;height:118%;filter:blur(22px) brightness(.48);pointer-events:none;background:#030710'
   layer.insertBefore(halo,video)
 }
 function fit(){
   const w=layer.clientWidth,h=layer.clientHeight,key=w+'x'+h
   if(!w||!h||lastSize===key)return
   lastSize=key
   const rect=filmRect(scene,w,h)
   for(const k in rect)video.style[k]=rect[k]+'px'
 }
 const message=label=>{
   if(!retry){if(label)reason?.(label);return}
   retry.textContent=label
   retry.hidden=!label
 }
 function close(){
   if(closed)return
   closed=true;clearTimeout(timer)
   halo?.remove()
   if(retry)retry.onclick=null
   message('')
   video.pause();video.playbackRate=1;video.muted=true;video.hidden=true
   video.removeEventListener('error',bad)
   window.removeEventListener('resize',fit)
   window.visualViewport?.removeEventListener('resize',fit)
 }
 function bad(){if(!closed){blocked=true;message('Video unavailable · tap to retry')}}
 function sync(){
   const target=Math.max(0,elapsed()/1000)
   if(!video.readyState||video.seeking||!Number.isFinite(target))return
   const error=target-video.currentTime
   if(Math.abs(error)>.24 && target-lastSeek>.65){
     video.currentTime=target;lastSeek=target;video.playbackRate=1
   }else video.playbackRate=filmRate(error)
 }
 function start(){
   if(closed||pending||blocked)return
   video.muted=silent||!sound()
   sync()
   pending=true
   video.play().then(()=>{
     if(!closed&&!blocked){sync();message(silent&&sound()?'Tap for video sound':'')}
   }).catch(()=>{
     if(closed||blocked)return
     if(!video.muted){silent=true;video.muted=true}
     else{blocked=true;message('Tap to start video')}
   }).finally(()=>{pending=false})
 }
 function enable(){
   if(closed||elapsed()>=filmLength)return
   if(video.error)video.load()
   silent=false;blocked=false;message('')
   if(elapsed()>=0){video.hidden=false;start()}
 }
 if(retry)retry.onclick=enable
 function tick(){
   if(closed)return
   const ms=elapsed()
   if(ms>=filmLength)return close()
   if(ms>=0){
     fit()
     video.hidden=false
     if(halo&&video.readyState>=2)try{halo.getContext('2d').drawImage(video,0,0,48,27)}catch{}
     if(!blocked&&!pending){
       if(video.paused&&!video.ended)start()
       else if(!video.ended)sync()
     }
     if(!sound()&&!video.muted)video.muted=true
   }
   timer=setTimeout(tick,ms<0?Math.min(-ms,250):135)
 }
 video.pause();video.hidden=true;video.muted=true;video.playbackRate=1
 video.addEventListener('error',bad)
 if(video.error||video.readyState===0)video.load()
 else video.currentTime=0
 window.addEventListener('resize',fit)
 window.visualViewport?.addEventListener('resize',fit)
 close.enable=enable
 tick()
 return close
}
