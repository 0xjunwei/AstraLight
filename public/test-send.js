import {channel,transmitter} from './test-channel.js'
const $=id=>document.getElementById(id)
export function enableTestView({room,host},camera){
 let active
 const label=s=>$('shareStatus').textContent=s
 const dialog=$('shareDialog')

 function stop(reason='Sharing stopped.'){
   if(!active)return
   const session=active;active=null
   clearTimeout(session.timer);clearInterval(session.clock)
   session.canvas.width=1
   $('stopShare').hidden=true;$('openShare').hidden=false
   $('startShare').disabled=false
   label(reason)
   channel('viewStop',session.access,true).catch(()=>{})
 }
 $('stopShare').onclick=()=>stop()
 $('openShare').onclick=()=>{
   if(!camera())return label('Start the camera first.')
   $('shareError').textContent='';$('pairCode').value=''
   dialog.showModal();$('pairCode').focus()
 }
 $('shareForm').onsubmit=async e=>{
    e.preventDefault()
    if(active)return
    const pair=$('pairCode').value.toUpperCase().replace(/[\s-]/g,'')
    if(!/^[A-Z2-9]{12}$/.test(pair)){$('shareError').textContent='Enter the 12 characters on the viewer screen.';return}
    if(!camera()){$('shareError').textContent='Start the camera first.';return}
    const access={room,host,pair},canvas=document.createElement('canvas')
    const session=active={access,canvas}
    $('startShare').disabled=true
    $('shareError').textContent='Connecting…'
    try{
      const end=Date.now()+180000
      const {pub}=await channel('viewPair',access)
      const seal=await transmitter(pub)
      if(active!==session||!dialog.open||!camera()||document.hidden){stop();return}
      session.confirmed=true;dialog.close()
      $('openShare').hidden=true;$('stopShare').hidden=false
      let retry=false
      const tick=()=>{
        if(active!==session)return
        const left=Math.ceil((end-Date.now())/1000)
        if(left<=0||!camera())return stop()
        label((retry?'Reconnecting':'Sharing test view')+' · '+Math.floor(left/60)+':'+String(left%60).padStart(2,'0'))
      }
      session.clock=setInterval(tick,500);tick()
      const grab=async()=>{
        if(active!==session||Date.now()>=end)return
        const begin=performance.now()
        try{
          if(!camera())throw Error('Missing frame')
          const video=camera(),ratio=(video.videoHeight||video.height)/(video.videoWidth||video.width)
          const w=Math.round(800/Math.max(1,ratio)),h=Math.round(w*ratio)
          canvas.width=w;canvas.height=h+62
          const c=canvas.getContext('2d')
          c.fillStyle='#101c37';c.fillRect(0,0,w,h+62)
          c.drawImage(video,0,0,w,h)
          if($('boxes').checked&&!$('mapOnly').checked)c.drawImage($('overlay'),0,0,w,h)
          c.fillStyle='#9cf7eb';c.font='bold 17px system-ui'
          c.fillText($('status').textContent+'   '+$('boxStatus').textContent,12,h+23,w-24)
          c.fillStyle='#fff';c.font='16px system-ui'
          c.fillText($('hint').textContent,12,h+48,w-24)
          let img=await new Promise(res=>canvas.toBlob(res,'image/jpeg',.72))
          if(img.size>140000)img=await new Promise(res=>canvas.toBlob(res,'image/jpeg',.38))
          const envelope=await seal(await img.arrayBuffer())
          if(active!==session||Date.now()>=end)return
          await channel('viewPush',{...access,...envelope})
          retry=false
        }catch(e){
          if(active!==session)return
          if(e.status===404||e.status===403)return stop('Test viewer disconnected.')
          retry=true
        }
        if(active===session)session.timer=setTimeout(grab,Math.max(100,850-(performance.now()-begin)))
      }
      grab()
    }catch(e){
      if(active!==session)return
      $('shareError').textContent=e.status===404?'That code is unavailable. Check the code or open a fresh viewer.':'Cannot connect. Please try again.'
      stop('Test view unavailable.')
    }
 }
 dialog.addEventListener('close',()=>{if(active&&!active.confirmed)stop()})
 window.addEventListener('pagehide',()=>stop())
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop('Sharing stopped when this tab was hidden.')})
 return stop
}
