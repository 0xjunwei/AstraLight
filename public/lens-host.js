import {receiver,channel} from './test-channel.js'

export function unpack(packet){
 const bytes=new Uint8Array(packet),split=bytes.indexOf(10)
 if(split<1||split>20000||bytes[split+1]!==255||bytes[split+2]!==216)throw Error('Invalid camera packet.')
 const measurement=JSON.parse(new TextDecoder().decode(bytes.subarray(0,split)))
 const {w,h,dots,rims}=measurement
 if(rims!==undefined && (!Array.isArray(rims)||rims.length>4||rims.some(p=>p!==null&&(
    ![p.x,p.y,p.w,p.h,p.roll].every(Number.isFinite)||p.x<0||p.x>1||p.y<0||p.y>1||
    p.w<=0||p.h<=0||p.w>1.1||p.h>1.1||Math.abs(p.roll)>.5))))
   throw Error('Invalid screen outlines.')
 if(![w,h].every(n=>Number.isInteger(n)&&n>=64&&n<=1440)||!Array.isArray(dots)||dots.length>112||
   dots.some(({x,y,d,k,dark})=>![x,y,d,dark].every(Number.isFinite)||x<0||x>w||y<0||y>h||d<=0||d>w||!Number.isInteger(k)||k<0||k>3))
   throw Error('Invalid camera measurements.')
 return {measurement,jpeg:new Blob([bytes.subarray(split+1)],{type:'image/jpeg'})}
}
export function initLens({room,host},qr,onFrame,onEnd){
 const $=id=>document.getElementById(id)
 const modal=$('pairCamera'),note=$('pairNote'),info=$('lensStatus'),canvas=$('remoteCam')
 const release=s=>channel('lensClose',{room,host,session:s.session},true).catch(()=>{})
 let current
 function stop(){
   const s=current
   current=null
   if(s?.session)release(s)
   if(modal.open)modal.close()
   $('lensQR').replaceChildren();$('copyCamera').disabled=true
   canvas.hidden=info.hidden=true;canvas.width=canvas.height=1
 }
 modal.onclose=()=>{if(current&&!current.live&&!modal.open)stop()}
 $('copyCamera').onclick=async()=>{
   if(!current?.link)return
   const url=current.link
   try{await navigator.clipboard.writeText(url);note.textContent='Private camera link copied. Open it on your camera phone.'}
   catch{prompt('Private one-use link',url)}
 }
 async function start(){
   const s=current={last:0,live:false}
   modal.showModal();note.textContent='Creating a private camera link…'
   try{
     const rx=await receiver()
     if(s!==current)return
     const res=await channel('lensCreate',{room,host,pub:rx.pub})
     s.session=res.session
     if(s!==current)return release(s)
     s.link=location.origin+'/lens.html?v=21#'+room+'.'+res.invite
     $('lensQR').innerHTML=qr(s.link)
     $('copyCamera').disabled=false;note.textContent='One use · Expires in 5 minutes · Keep this window open.'
     let lastGood=performance.now(),pairedAt=0,count=0,base=0
     while(s===current){
       let data
       try{
         data=await channel('lensRead',{room,host,session:s.session,last:s.last})
         lastGood=performance.now()
       }catch(e){
         if(s!==current)return
         if(e.status===410||e.status===403||performance.now()-lastGood>12000)throw e
         ;(s.live?info:note).textContent='Camera connection interrupted. Retrying…'
       }
       if(s!==current)return
       if(data?.paired&&!pairedAt){
         pairedAt=performance.now();note.textContent='Connected. Waiting for the first frame…'
         $('lensQR').replaceChildren();$('copyCamera').disabled=true
       }
       if(data?.frame){
         const {measurement,jpeg}=unpack(await rx.open(data.wrapped,data.frame))
         const image=await createImageBitmap(jpeg)
         if(s!==current){image.close();return}
         if(canvas.width!==image.width||canvas.height!==image.height){canvas.width=image.width;canvas.height=image.height}
         canvas.getContext('2d').drawImage(image,0,0);image.close()
         s.last=data.seq;s.received=performance.now()
         if(!s.live){
           s.live=true;modal.close();canvas.hidden=info.hidden=false
           base=s.received
         }
         const {w,h}=measurement
         count++
         if(s.received===base||s.received-base>=2000||info.textContent.includes("paused")){
           const rate=count===1?'':' · '+(1000*count/(s.received-base)).toFixed(1)+' fps'
           info.textContent='Phone camera · '+w+' × '+h+' scan'+rate
           if(s.received-base>=2000){base=s.received;count=0}
         }
         onFrame({seq:s.last,received:s.received,measurement})
       }else if(pairedAt){
         const gap=performance.now()-(s.received||pairedAt)
         if(gap>14500)throw Error('Phone camera timed out.')
         if(gap>2000&&s.live)info.textContent='Phone camera paused · Waiting for a fresh frame'
       }
       await new Promise(resolve=>setTimeout(resolve,pairedAt?(data?.frame?25:65):480))
     }
   }catch(e){
     if(s!==current)return
     stop();onEnd(e.status===410?'Phone camera stopped or link expired. Choose Phone camera to reconnect.':e.message)
   }
 }
 window.addEventListener('pagehide',stop)
 return {start,stop}
}
