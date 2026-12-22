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

// Load once on join. A local Blob lets the decoder read even when the relay
// or mobile data drops. Some browsers only allow direct media URLs.
const sources=new WeakMap()
export function prepareFilm(video){
 if(sources.has(video))return sources.get(video)
 const url=video.dataset.src
 const item={ready:false,controller:new AbortController()}
 sources.set(video,item)
 video.preload='auto'
 const valid=()=>sources.get(video)===item
 const direct=()=>{
   if(!valid()||item.direct)return
   item.direct=true
   item.ready=false
   video.src=url
   video.load()
 }
 const loaded=()=>{
   if(valid()&&(!item.direct||video.readyState>=4))item.ready=true
 }
 const failed=()=>{item.ready=false;direct()}
 video.addEventListener('loadedmetadata',loaded)
 video.addEventListener('canplaythrough',loaded)
 video.addEventListener('error',failed)
 const timeout=setTimeout(()=>item.controller.abort(),15000)
 item.dispose=()=>{
   sources.delete(video)
   clearTimeout(timeout);item.controller.abort()
   video.removeEventListener('loadedmetadata',loaded)
   video.removeEventListener('canplaythrough',loaded)
   video.removeEventListener('error',failed)
   video.removeAttribute('src');video.load()
   if(item.blob)URL.revokeObjectURL(item.blob)
 }
 fetch(url,{signal:item.controller.signal}).then(async response=>{
   if(!response.ok)throw Error('Media unavailable')
   const bytes=await response.blob()
   if(!valid()||item.direct)return
   if(!bytes.size)throw Error('Empty video')
   item.blob=URL.createObjectURL(bytes)
   video.src=item.blob
   video.load()
 }).catch(direct).finally(()=>clearTimeout(timeout))
 return item
}

// Avoid several speakers playing the same vocals with slightly different
// output latency. The operator can still opt into sound on every phone.
export function filmSpeaker(phones){
 const priority=p=>2*Number(!!p.sound)+Number(!!p.filmReady)
 return [...phones].sort((a,b)=>priority(b)-priority(a)||a.id-b.id)[0]?.id
}

export function playFilm(video,scene,elapsed,sound,retry,reason){
 let closed=false,pending=false,blocked=false,silent=false,timer,started=false
 const layer=video.parentElement
 prepareFilm(video)
 function fit(){
   const w=layer.clientWidth,h=layer.clientHeight
   if(!w||!h)return
   const rect=filmRect(scene,w,h)
   for(const k in rect)video.style[k]=rect[k]+'px'
 }
 function message(label){
   if(!retry){if(label)reason?.(label);return}
   retry.textContent=label
   retry.hidden=!label
 }
 function close(){
   if(closed)return
   closed=true;clearTimeout(timer)
   if(retry)retry.onclick=null
   message('')
   video.removeEventListener('error',bad)
   video.removeEventListener('ended',close)
   video.removeEventListener('loadedmetadata',metadata)
   video.removeEventListener('loadstart',launch)
   video.pause();video.muted=true;video.hidden=true
   window.removeEventListener('resize',fit)
   window.visualViewport?.removeEventListener('resize',fit)
 }
 function bad(){
   if(closed||!video.error)return
   blocked=true;message('Video unavailable · tap to retry')
 }
 function play(){
   if(closed||pending||blocked)return
   pending=true
   video.muted=silent||!sound()
   video.play().then(()=>{
     pending=false
     if(closed)return
     started=true
     message(silent&&sound()?'Tap for video sound':'')
   }).catch(()=>{
     pending=false
     if(closed||blocked)return
     if(!video.muted){silent=true;play()}
     else{blocked=true;message('Tap to start video')}
   })
 }
 function enable(){
   if(closed||elapsed()>=filmLength)return
   silent=false;blocked=false;message('')
   if(video.error){started=false;video.load();return}
   if(!started)return launch()
   // Unmute in the gesture, without interrupting or re-seeking the song.
   video.muted=!sound()
   if(video.paused)play()
 }
 function metadata(){
   // On a slow connection play() can be pending when metadata finally
   // arrives. Set the initial position before the first frame in that case.
   if(!closed&&!started&&pending){
     const ms=elapsed()
     if(ms>=filmLength)return close()
     if(ms>120)video.currentTime=ms/1000
     return
   }
   launch()
 }
 function launch(){
   if(closed||started||pending||blocked)return
   clearTimeout(timer)
   const ms=elapsed()
   if(ms>=filmLength)return close()
   if(ms<0){timer=setTimeout(launch,Math.min(-ms,400));return}
   if(!video.readyState){
     if(video.src){video.hidden=false;fit();play()}
     else message('Loading video…')
     return
   }
   // A single seek is permitted before starting a late participant. After
   // launch the native media clock owns both tracks, even on a noisy relay.
   if(ms>120)video.currentTime=ms/1000
   video.hidden=false;fit()
   play()
 }
 if(retry)retry.onclick=enable
 video.pause();video.hidden=true;video.muted=true
 video.addEventListener('error',bad)
 video.addEventListener('ended',close)
 video.addEventListener('loadedmetadata',metadata)
 video.addEventListener('loadstart',launch)
 if(video.error)video.load()
 else if(video.readyState&&video.currentTime>0)video.currentTime=0
 window.addEventListener('resize',fit)
 window.visualViewport?.addEventListener('resize',fit)
 close.enable=enable
 launch()
 return close
}
