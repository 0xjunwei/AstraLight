// Credits are a complete movie on each device, independent of stage crops.
export const creditsLength=45000
const src='/intro.mp4'

export function warmCredits(video,connection,limited=false){
  if(video.getAttribute('src')||connection?.saveData||/2g/.test(connection?.effectiveType||''))return
  // Conserve bandwidth when a connection is metered.
  video.preload=limited||connection?.type==='cellular'?'metadata':'auto'
  video.src=src
}
export function clearCredits(video){
  if(!video.getAttribute('src'))return
  video.pause()
  video.hidden=true
  video.muted=true
  video.removeAttribute('src')
  video.load()
}

export function playCredits({video,elapsed,retry,sound,skip,onClose,audible=false}){
  let stopped=false,pending=false,blocked=false,timer,started=false,lastSeek=-Infinity
  function close(){
    if(stopped)return
    stopped=true
    clearTimeout(timer)
    for(const button of [retry,sound,skip]){button.hidden=true;button.onclick=null}
    video.removeEventListener('ended',close)
    video.removeEventListener('error',fail)
    video.removeEventListener('loadedmetadata',sync)
    video.removeEventListener('playing',sync)
    clearCredits(video)
    onClose?.()
  }
  function fail(){
    if(stopped)return
    blocked=true
    retry.hidden=false
    retry.textContent=video.error?'Retry credits':'Tap to play credits'
  }
  function sync(){
    const ms=elapsed()
    if(stopped||ms<0||!video.readyState||video.seeking)return
    if(ms>=creditsLength)return close()
    // A late arrival seeks immediately. Once playing, re-align only after
    // a real stall, not each time the relay adjusts its clock estimate.
    const drift=Math.abs(ms-video.currentTime*1000)
    if(drift>(started?650:120)&&ms-lastSeek>1600){
      try{video.currentTime=ms/1000;lastSeek=ms}catch{}
    }
  }
  function launch(){
    if(stopped||pending||blocked||elapsed()<0)return
    if(elapsed()>=creditsLength)return close()
    video.hidden=false
    sync()
    pending=true
    try{
      Promise.resolve(video.play()).then(()=>{
        if(stopped)return
        pending=false;started=true;blocked=false;retry.hidden=true
        sync()
      },error=>{
        pending=false
        if(!stopped&&!video.muted&&error?.name==='NotAllowedError'){
          video.muted=true;sound.textContent='Enable sound';launch()
        }else fail()
      })
    }catch{pending=false;fail()}
  }
  function tick(){
    if(stopped)return
    const ms=elapsed()
    if(ms>=creditsLength)return close()
    if(ms>=0){
      if(!started&&!pending&&!blocked)launch()
      else if(started&&!blocked&&video.paused&&!video.ended&&!pending)fail()
      else if(started&&!blocked)sync()
    }
    if(!stopped)timer=setTimeout(tick,ms<0?Math.min(300,-ms):Math.min(400,creditsLength-ms))
  }
  function resume(){
    if(stopped)return
    blocked=false;retry.hidden=true
    if(video.error){video.load();lastSeek=-Infinity}
    if(video.paused||!started)launch()
  }
  retry.onclick=resume
  sound.onclick=()=>{
    video.muted=!video.muted
    sound.textContent=video.muted?'Enable sound':'Mute credits'
    resume()
  }
  skip.onclick=close
  sound.textContent=audible?'Mute credits':'Enable sound'
  sound.hidden=skip.hidden=false
  retry.hidden=true
  video.playsInline=true;video.muted=!audible;video.hidden=true
  video.addEventListener('ended',close)
  video.addEventListener('error',fail)
  video.addEventListener('loadedmetadata',sync)
  video.addEventListener('playing',sync)
  video.preload='auto'
  if(!video.getAttribute('src'))video.src=src
  else if(video.error)video.load()
  tick()
  return close
}
