import {centres} from './beacons.js?v=20'
import {sensorTracker} from './sensor.js?v=23'
import {channel,transmitter} from './test-channel.js'
const $=id=>document.getElementById(id)
const video=$('video'),start=$('start'),stop=$('stop')
const status=text=>$('status').textContent=text
const [room,invite]=location.hash.slice(1).split('.')
history.replaceState(null,'',location.pathname)
const valid=/^[A-Z2-9]{6}$/.test(room)&&/^[0-9a-f]{48}$/.test(invite)
if(!valid)status('Scan the private QR under Phone camera on your conductor.')
else if(!navigator.mediaDevices?.getUserMedia||!crypto.subtle)status('Open a new camera link in Safari or Chrome over HTTPS.')
else{start.disabled=false;status('Room '+room+' · Ready to connect')}
const scan=document.createElement('canvas'),preview=document.createElement('canvas')
const ctx=scan.getContext('2d',{willReadFrequently:true}),dest=preview.getContext('2d')
const wait=ms=>new Promise(r=>setTimeout(r,ms))
let active
function finish(note='Camera stopped. Scan a new camera QR to reconnect.'){
 const s=active
 if(!s)return
 active=null
 s.media?.getTracks().forEach(t=>t.stop())
 s.lock?.release().catch(()=>{})
 if(s.writer)channel('lensLeave',{room,writer:s.writer},true).catch(()=>{})
 video.srcObject=null;video.hidden=stop.hidden=true
 document.body.classList.remove('live')
 status(note)
}
stop.onclick=()=>finish()
window.addEventListener('pagehide',()=>finish())
document.addEventListener('visibilitychange',()=>{if(document.hidden&&active?.media)finish()})
async function pack(save,measure){
 const scale=Math.min(1,(save?960:1440)/Math.max(video.videoWidth,video.videoHeight))
 const w=Math.round(video.videoWidth*scale),h=Math.round(video.videoHeight*scale)
 if(scan.width!==w||scan.height!==h){scan.width=w;scan.height=h}
 ctx.drawImage(video,0,0,w,h)
 const raw=ctx.getImageData(0,0,w,h).data
 const dots=centres(raw,w,h),rims=measure(raw,w,h,dots)
 const meta=JSON.stringify({w,h,dots,rims})+'\n'
 for(const [edge,quality] of [[save?640:960,save ? .54 : .72],[640,.48],[480,.38]]){
   const factor=Math.min(1,edge/Math.max(w,h))
   preview.width=Math.round(w*factor);preview.height=Math.round(h*factor)
   dest.drawImage(scan,0,0,preview.width,preview.height)
   const jpeg=await new Promise(resolve=>preview.toBlob(resolve,'image/jpeg',quality))
   if(jpeg&&jpeg.size+meta.length<156000)return new Blob([meta,jpeg]).arrayBuffer()
 }
 throw Error('Could not compress the preview.')
}
async function send(s,seal){
 let seq=0,last=-1,ok=performance.now(),count=0,begin=ok
 const save=$('save').checked,measure=sensorTracker()
 while(s===active){
   const tick=performance.now()
   if(tick-ok>14500)throw Error('Connection lost. Scan a fresh camera QR.')
   if(video.readyState<2||!video.videoWidth||last===video.currentTime){await wait(80);continue}
   last=video.currentTime
   const packet=await seal(await pack(save,measure))
   if(s!==active)return
   try{
     await channel('lensPush',{room,writer:s.writer,seq:++seq,...packet})
     if(s!==active)return
     ok=performance.now();count++
     if(seq===1||ok-begin>1800){
       const rate=count>1?' · '+(count*1000/(ok-begin)).toFixed(1)+' fps':''
       status('Live · Room '+room+' · '+scan.width+' × '+scan.height+rate)
       if(ok-begin>1800){begin=ok;count=0}
     }
   }catch(e){
     if(e.status>=400&&e.status<500)throw e
     if(s===active)status('Reconnecting…')
     await wait(400)
   }
   await wait(Math.max(0,(save?360:125)-(performance.now()-tick)))
 }
}
start.onclick=async()=>{
 const s=active={}
 start.disabled=true
 status('Allow camera access to start.')
 try{
   const media=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}}})
   if(s!==active||document.hidden){media.getTracks().forEach(t=>t.stop());return finish()}
   s.media=media
   media.getVideoTracks()[0].onended=()=>{if(active===s)finish()}
   video.srcObject=media;video.hidden=stop.hidden=false;start.hidden=true
   document.body.classList.add('live');status('Connecting to room '+room+'…')
   await video.play()
   if(s!==active)return
   navigator.wakeLock?.request('screen').then(lock=>{if(s===active)s.lock=lock;else lock.release()}).catch(()=>{})
   const {writer,pub}=await channel('lensClaim',{room,invite})
   if(s!==active){channel('lensLeave',{room,writer},true).catch(()=>{});return}
   s.writer=writer
   await send(s,await transmitter(pub))
 }catch(e){
   if(s!==active)return
   const retry=!s.media
   finish(retry?'Allow camera access in your browser, close other camera apps and try again.':e.message+' Open Phone camera again to reconnect.')
   if(retry)start.disabled=false
 }
}
