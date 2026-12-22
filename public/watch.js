import {channel,receiver} from './test-channel.js'
const $=id=>document.getElementById(id)
let access,view,ended=false,last=0,deadline=0
const status=s=>$('state').textContent=s
function close(){
 if(ended)return
 ended=true
 if(access)channel('viewClose',access,true).catch(()=>{})
 status('Viewer closed')
 $('stage').hidden=true;$('welcome').hidden=true;$('live').width=1
 $('buffer').replaceChildren();view=null;access=null
 $('close').textContent='New viewer'
}
$('close').onclick=()=>ended?location.reload():close()
window.addEventListener('pagehide',close)
function draw(c,img){
 c.width=img.width;c.height=img.height;c.getContext('2d').drawImage(img,0,0)
}
async function read(){
 if(ended)return
 try{
   const data=await channel('viewRead',{...access,last})
   if(ended)return
   const left=Math.ceil((data.expires-data.now)/1000)
   deadline=Date.now()+left*1000
   if(data.active){
     if(data.frame && data.updated>last){
       const bytes=await view.open(data.wrapped,data.frame)
       const img=await createImageBitmap(new Blob([bytes],{type:'image/jpeg'}))
       if(ended){img.close();return}
       $('welcome').hidden=true;$('stage').hidden=false
       const main=$('live'),buffer=$('buffer')
       if(last){
         const thumbnail=document.createElement('canvas')
         draw(thumbnail,main);buffer.prepend(thumbnail)
         if(buffer.children.length>6)buffer.lastChild.remove()
       }
       draw(main,img);img.close();last=data.updated
     }
     status((last&&data.now-last<3500?'Live · ':'Waiting for camera · ')+left+' s remaining')
   }else status('Waiting for the Mac · '+left+' s')
 }catch(e){
   if(e.status===404||e.status===403)return close()
   status('Reconnecting…')
 }
 if(!ended)setTimeout(read,last?460:1050)
}
setInterval(()=>{if(deadline && Date.now()>deadline)close()},500)
try{
 view=await receiver()
 const {pair,reader}=await channel('viewOpen',{pub:view.pub})
 access={pair,reader}
 $('code').textContent=pair.match(/.{4}/g).join(' ')
 read()
}catch{status('Could not open viewer. Reload to try again.')}
