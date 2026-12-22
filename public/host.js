import {warmCredits,playCredits} from './credits.js?v=31'
import {createSleigh} from './catch-desk.js?v=33'
import {audience,crowdScore} from './director.js?v=23'
import {playFilm,filmLength,filmSpeaker} from './film.js?v=24'
import {flightPlan,routeViews,onstage} from './flight.js?v=14'
import {createKeyboard} from './keyboard.js?v=23'
import {initLens} from './lens-host.js?v=23'
import {detectBeacons,markerSize} from './beacons.js?v=20'
import {roomMotion} from './room-motion.js?v=23'
import {snowMotion} from './snow-motion.js?v=13'
import {arrange,fireworksLayout,rotatedPins,lightColour,scoreShow} from './conduct.js?v=23'
import {animateScene} from './scene.js?v=21'
import {colourChange} from './reflections.js?v=10'
import {findScreen} from './optics.js'
import {follow} from './tracker.js?v=6'
import {program,decode,spots} from './sweep.js?v=23'
const effects={snow:'Snowflakes',aurora:'Shooting stars',fireworks:'Bursts',lanterns:'Lanterns'}
const settings={}
const $ = id => document.getElementById(id)
import QRCode from './qrcode.js'
import {traceSketch} from './sketch.js'
const access=JSON.parse(sessionStorage.getItem('al-host')||'null')
if(!access?.host||!access?.room){location.replace('/');throw new Error('Open a room first.')}
const {room,host}=access
const offsets=[]
let plan=null,closed=false,queue=Promise.resolve(),latestRev=0
const now=()=>Date.now()+(offsets.length?[...offsets].sort((a,b)=>a-b)[offsets.length>>1]:0)

const dark='#030710', colors={gold:'#ffce54',aqua:'#3cdeff',pink:'#ff5798',green:'#3ce6aa',violet:'#ac7aff'}
const ctx=$('overlay').getContext('2d')
const video=$('cam'), stage=$('stage')
const historyFrames=[]
const pins=new Map(), misses=new Map(),retryAt=new Map()
let scanning=false,lastScan=null,trackingAt=0
let clients=[], selected=0, color=colors.gold, task=0, busy=false, drawing=false, stroke=[], drag=null
let stream, flash=0, listKey='', selectedSource, sending=false
let gameDesk
let directing=false,deckColor='#ffce54',cueName='',clock=null
const showKeys=['santa','lights','fireworks','film','snow','aurora','lanterns']
const say=s=>$('hint').textContent=s
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const num=n=>'#'+n
const ids=()=>clients.map(p=>p.id)
function fail(e){ say(e.message || 'Connection lost. Check your connection.') }
async function api(act,data={}) {
 const then=Date.now()
 const res=await fetch('/api/relay',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({act,room,host,...data}),signal:AbortSignal.timeout(8500)})
 const v=await res.json()
 if(!res.ok){
   if([403,404,410].includes(res.status)){closed=true;sessionStorage.removeItem('al-host');location.replace('/')}
   throw new Error(v.error||'Unable to reach room.')
 }
 const after=Date.now()
 if(after-then<1600){offsets.push(v.now-(then+after)/2);if(offsets.length>7)offsets.shift()}
 return v
}
function frame(at,c,mark=$('track').checked){return {at,color:c,mark:mark && c===dark}}
function send(cues,delay=0) {
 const current=queue.then(async()=>{
   const reply=await api('paint',{cues,delay})
   plan={...reply,cues};latestRev=reply.rev
   refreshLocal()
   return reply
 })
 queue=current.catch(()=>{})
 return current
}
async function paint(fn,tracking=$('track').checked && fn===dark) {
 const cues=Object.fromEntries(ids().map(id=>[id,[frame(0,typeof fn==='function'?fn(id):fn,tracking)]]))
 return (await send(cues)).rev
}
function refreshLocal(){
 if(!plan)return
 const time=now()-plan.start
 let changed=false
 for(const p of clients){
  const latest=plan.cues[p.id]?.findLast(v=>v.at<=time)
  if(latest&&p.color!==latest.color){p.color=latest.color;changed=true}
 }
 if(changed)render()
}
setInterval(refreshLocal,70)
async function untilTime(target,t){
 while(t===task && now()<target)await sleep(Math.min(120,target-now()))
}

let moving=null,flight=null,exploring=false
const keyboard=createKeyboard({room,pins,refresh:render,async trigger(id,midi){
 const at=Math.round(now()),generation=task
 // Let pending mapping cues settle first, but allow simultaneous piano keys.
 await queue
 if(generation!==task||(busy&&!exploring))return
 trackingAt=performance.now()+1450
 return api('strike',{id,midi,at,rev:latestRev})
}})
const lineup=group=>group.map(p=>p.id+'@'+p.aspect).join(',')
async function adjustFlight(){
 const f=flight
 if(!f || f.pending || f.rev!==latestRev || now()>=f.start+15800)return
 // Only screens included at kickoff have the current animation and score.
 const present=clients.filter(p=>f.members.has(p.id))
 const key=lineup(present)
 if(f.key===key || !present.length)return
 const box=arrange(present,rotatedPins(f.initial,present,f.positions),f.layout,'santa',f.gap)
 const views=Object.fromEntries(box.tiles.map(b=>[b.id,[b.x,b.y,b.w,b.h,b.ratio]]))
 f.pending=true
 try{
   const r=await api('reframe',{rev:f.rev,views:routeViews(views)})
   if(f===flight && r.ok){
     f.key=key
     $('orderInfo').textContent='Flight adjusted · '+present.length+' active · '+box.tiles.map(b=>num(b.id)).join(' → ')
   }
 }catch{ /* Retry at the next room update. */ }
 finally{f.pending=false}
}
function tagList(){
 return clients.map((p,tag)=>({...p,tag,legacy:p.piano===-1}))
}
function canFollow(){
 return !!stream && clients.length>0 && clients.length<=16
}
// All phones can identify themselves in parallel. Verify each corner
// constellation in two frames before replacing a hand-set or saved pin.
async function checkCorners(t){
 const group=tagList(),seen=new Map(),confirmed=new Set()
 const cues=Object.fromEntries(group.map(p=>[p.id,[{...frame(0,dark,false),
   scene:{kind:'locate',tag:p.tag,x:0,y:0,w:1,h:1,ratio:1}}]]))
 scanning=true
 say('Face screens toward the camera. Keep the four corner lights visible.')
 scanStatus='Checking all screens together';render()
 const reply=await send(cues,0)
 const start=performance.now()
 let videoTime=-1
 while(t===task&&performance.now()-start<(remote?4400:2280)){
   await sleep(88)
   if(t!==task)return confirmed
   if(!frameReady() || frameTime()===videoTime)continue
   videoTime=frameTime()
   const pixels=grab(960)
   const found=detectBeacons(pixels,960,capture.height,group,remote?.measurement)
   candidates=[]
   for(const [id,p] of found){
     const q=seen.get(id)
     if(q && Math.abs(q.x-p.x)<p.w*.18 && Math.abs(q.y-p.y)<p.h*.18){
       pins.set(id,p);pendingBoxes.delete(id);misses.delete(id);retryAt.delete(id)
       confirmed.add(id)
     }else candidates.push({...p,label:num(id)+'?'})
     seen.set(id,p)
   }
   scanStatus=confirmed.size+' / '+group.length+' corner patterns confirmed'
   render()
   if(confirmed.size===group.length && found.size===group.length){
     // Freeze a single camera frame for the layout, even when ID checks
     // finished at different times.
     for(const [id,p] of found)pins.set(id,p)
     break
   }
 }
 candidates=[]
 const results=group.map(p=>({id:p.id,point:confirmed.has(p.id)?pins.get(p.id):null,
    received:confirmed.has(p.id)||p.seen===reply.rev,reason:'Corner lights not visible.',boxes:[]}))
 lastScan=probeReport(results,960,capture.height)
 recordTest('Corner check',scanStatus,true)
 return confirmed
}
function beginMotion(box,reply,initial,kind,individual,edges){
 if(individual){
   const motion=roomMotion(initial,box.tiles,pins,showLayout(),kind,views=>api('window',{views:kind==='santa'?routeViews(views):views,rev:reply.rev}),gapMode(),edges)
   moving={motion,start:reply.start,frame:-1,last:performance.now(),seen:0,individual:true,edges,litEdges:initial.some(p=>Number.isInteger(p.rim))}
   scanStatus=edges?'Following screen edges':'Tracking corner lights'
   render()
   return
 }
 const motion=snowMotion(box.tiles,pins,views=>api('move',{views,rev:reply.rev}))
 moving={motion,start:reply.start,frame:-1,last:performance.now(),seen:0}
 scanStatus='Snow tracking · waiting for blue screens'
 render()
}
function watchMotion(){
 const session=moving
 if(!session || !stream || now()<session.start+(session.litEdges?-1800:session.individual&&!session.edges?-1600:120) || (!exploring&&now()>=session.start+15950))return
 const {motion}=session
 const time=performance.now()
 if(!frameReady() || frameTime()===session.frame){
    if(time-session.last>(remote?1400:650)){
      session.seen=0
      for(const id of motion.tracks.keys())motion.held.add(id)
      scanStatus='Camera paused · holding positions'
      $('trackingInfo').textContent=scanStatus
      render()
    }
    return
 }
 let pixels
 try{
   const width=session.litEdges&&remote?Math.min(frameWidth(),960):session.individual||clients.length>24?960:640
   pixels=grab(width)
 }
 catch{
   for(const id of motion.tracks.keys())motion.held.add(id)
   session.seen=0
   scanStatus='Camera unavailable · holding positions'
   $('trackingInfo').textContent=scanStatus
   render()
   return
 }
 session.frame=frameTime();session.last=time
 const {updates,issue,count}=motion.sample(pixels,capture.width,capture.height,time,clients,remote?.measurement,$('tableLock').checked,session.start-now())
 session.seen=updates.size
 if(!historyFrames.length || time-historyFrames.at(-1).time>205)historyFrames.push({time,updates})
 while(historyFrames.length && time-historyFrames[0].time>4000)historyFrames.shift()
 const waiting=[...motion.held].filter(id=>clients.some(p=>p.id===id))
 scanStatus=updates.size+' / '+(count??clients.length)+' in view'+(issue?' · waiting for relay':waiting.length?' · holding '+waiting.slice(0,5).map(num).join(', ')+(session.litEdges?' · keep all edges visible':''):$('tableLock').checked?' · layout locked':session.edges?' · following edges':' · following phones')
 $('trackingInfo').textContent=$('boxes').checked && !$('mapOnly').checked?'':scanStatus
 render()
}
setInterval(watchMotion,65)

let candidates=[], scanStatus=''
const pendingBoxes=new Map()
$('mapOnly').onchange=render
$('glare').onchange=render
$('tableLock').onchange=()=>{
 say($('tableLock').checked?'Tabletop lock on. The animation stays in its original layout as the camera moves.':'Tabletop lock off. Move an individual display to pan its view.')
 render()
}
$('boxes').onchange=render
// Coordinates describe the unmirrored video, independent of display DPI.
function outline(pen,pt,w,h,label,confirmed,glow){
 const bw=Math.max(6,pt.w*w),bh=Math.max(8,pt.h*h)
 const x=pt.x*w-bw/2,y=pt.y*h-bh/2
 const saved=confirmed&&!moving&&!scanning&&!$('track').checked&&!glow
 const ink=saved?'#a9c5df':confirmed?'#62ffc0':'#ffcf60'
 pen.save()
 const roll=pt.roll||0
 if(roll){pen.translate(pt.x*w,pt.y*h);pen.rotate(roll);pen.translate(-pt.x*w,-pt.y*h)}
 if(glow){
   pen.globalAlpha=.35;pen.fillStyle=glow;pen.fillRect(x,y,bw,bh);pen.globalAlpha=1
 }
 pen.lineJoin='round'
 pen.strokeStyle='#071225d0';pen.lineWidth=4;pen.strokeRect(x,y,bw,bh)
 if(!confirmed)pen.setLineDash([6,3])
 else if(saved)pen.setLineDash([2,3])
 pen.strokeStyle=ink;pen.lineWidth=2;pen.strokeRect(x,y,bw,bh)
 pen.restore();pen.save()
 if(label){
   pen.font='bold 13px system-ui';pen.textAlign='center';pen.textBaseline='middle'
   const tw=pen.measureText(label).width+10
   const top=y-Math.abs(Math.sin(roll))*bw/2
   const tx=Math.max(0,Math.min(w-tw,pt.x*w-tw/2)),ty=top>=21?top-20:Math.min(h-19,2*pt.y*h-top+2)
   pen.fillStyle=ink;pen.fillRect(tx,ty,tw,18)
   pen.fillStyle='#061124';pen.fillText(label,tx+tw/2,ty+9)
 }
 pen.restore()
}
function finish(){
 gameDesk?.end()
 exploring=false;keyboard.clear();clock=null;cueName=''
 flight=null;moving=null;$('trackingInfo').textContent=''
 stopTheatre()
 busy=false;flash=0;scanning=false;candidates=[];scanStatus='';trackingAt=performance.now()+1300
 for (const id of ['locate','camera','phoneCamera','cameraList','draw','astra','wave','reverse','play','clearMap','all','locateOne','track','review','glare','retry','showKind','layout','bellsOn','filmFit','filmAll','gaps','gapSize','rate','density','playShow','explore','previewShow','checkPhones','cornerDots','rim']) $(id).disabled=false
 $('progress').textContent=''
 render()
}
function cancel(){
 task++;selected=0;drag=null;drawing=false;$('draw').setAttribute('aria-pressed','false')
 finish()
}
function blackout(){
 $('track').checked=false;cancel();paint(dark).catch(fail);say('All screens dimmed. Your pins and path are saved for this session.')
}
$('reset').onclick=blackout
$('off').onclick=()=>{cancel();paint(dark).catch(fail);say('Light cleared.')}
window.addEventListener('pagehide',()=>{
 if(exploring||gameDesk?.live&&!gameDesk.live.local)fetch('/api/relay',{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({act:'paint',room,host,cues:{},delay:0}),keepalive:true}).catch(()=>{})
})
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&!document.querySelector('dialog[open]')&&e.target.tagName!=='SELECT')blackout()})
async function run(action,local=false) {
 if(!clients.length && !local){say('Scan the code and join from a phone first.');return}
 cancel();const t=task;busy=true;render()
 for (const id of ['locate','camera','phoneCamera','cameraList','draw','astra','wave','reverse','play','clearMap','all','locateOne','track','review','glare','retry','showKind','layout','bellsOn','filmFit','filmAll','gaps','gapSize','rate','density','playShow','explore','previewShow','checkPhones','cornerDots','rim']) $(id).disabled=true
 try {await action(t)}
 catch(e){if(t===task){fail(e)}}
 finally {if(t===task){if(scanning)await paint(dark).catch(fail);if(t===task)finish()}}
}
function render(){
 gameDesk?.setup(busy,cueName)
 if(directing)updateDeck()
 keyboard.render(clients,(busy&&!exploring)||drawing,!!selected)
 showInfo()
 const active=ids()
 const assisted=stream && $('showKind').value==='fireworks' && active.length<=4 &&
   $('rim').checked && !$('cornerDots').checked
 const outdated=assisted?clients.filter(p=>p.edgeVersion!==21).map(p=>num(p.id)):[]
 const warning=$('edgeNotice')
 warning.hidden=!outdated.length
 const note=outdated.length?'Refresh '+outdated.join(', ')+' and tap Join the lights for movement tracking. Look for Display 33 on the join page.':''
 if(warning.textContent!==note)warning.textContent=note
 const count=active.filter(id=>pins.has(id)).length
 $('status').innerHTML='<b>'+active.length+'</b> connected &nbsp;·&nbsp; <b>'+count+'</b> mapped'+
   (moving && now()>=moving.start?' &nbsp;·&nbsp; <b>'+moving.seen+'</b> in view':'')
 const list=JSON.stringify([clients.map(p=>[p.id,p.color,pins.has(p.id)]),selected,busy])
 if(list!==listKey){
   listKey=list;$('phones').replaceChildren()
   if(!clients.length)$('phones').textContent='Waiting for phones…'
   for(const p of clients){
     const button=document.createElement('button'),dot=document.createElement('i')
     dot.style.background=p.color
     button.classList.toggle('active',p.id===selected)
     button.append(dot,num(p.id)+(pins.has(p.id)?' ✓':''))
     button.disabled=busy
     button.onclick=()=>select(p.id)
     $('phones').append(button)
   }
 }
 $('intro').hidden=!!stream || !!count || selected!==0 || drawing || stroke.length>0
 if(directing)stage.style.setProperty('--camera-ratio',stream&&frameHeight()?frameWidth()/frameHeight():16/9)
 if(directing&&moving)$('trackingInfo').textContent=scanStatus
 const mapOnly=!!stream && $('mapOnly').checked
 const glare=$('glare').checked
 stage.classList.toggle('map',mapOnly)
 stage.classList.toggle('dim',glare)
 $('captureLabel').hidden=!stream
 $('viewOptions').hidden=!stream
 $('viewNote').textContent=$('tableLock').checked?'Picture fixed · Camera boxes still follow phones':mapOnly?'Camera still on · '+($('track').checked?'Following movement':'Using saved positions'):
   glare?(active.length<=8?'Dimmed preview · Pink and green scan':'Dimmed preview · Use Find one phone for a two-colour check'):''
 $('boxes').disabled=mapOnly
 const boxes=!!stream && !mapOnly && $('boxes').checked
 const unconfirmed=active.filter(id=>!pins.has(id)&&pendingBoxes.has(id))
 const missed=active.length-count
 $('retry').hidden=!stream || busy || !lastScan || !missed || missed>8
 $('retry').textContent='Retry missed ('+missed+')'
 $('boxLegend').hidden=!boxes
 $('boxStatus').textContent=scanStatus || (unconfirmed.length?'Click a dashed box to light that phone, then click its screen to confirm.':
   $('track').checked?(busy?'Holding positions':'Following pink screens'):count?'Last mapped positions':'Run Quick scan to see screen outlines')
 const canvas=$('overlay'), w=canvas.clientWidth,h=canvas.clientHeight,ratio=window.devicePixelRatio || 1
 if(w===0 || h===0)return
 if(canvas.width!==Math.round(w*ratio) || canvas.height!==Math.round(h*ratio)){
    canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio)
 }
 ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,w,h)
 if(stroke.length&&!directing){
   ctx.lineJoin='round';ctx.lineCap='round';ctx.lineWidth=4;ctx.strokeStyle=color
   ctx.shadowColor=color;ctx.shadowBlur=9;ctx.beginPath()
   for(const p of stroke)ctx.lineTo(p.x*w,p.y*h)
   ctx.stroke();ctx.shadowBlur=0
   ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(stroke[0].x*w,stroke[0].y*h,5,0,Math.PI*2);ctx.fill()
 }
 if(boxes)for(const id of unconfirmed){
   for(const pt of pendingBoxes.get(id))outline(ctx,pt,w,h,num(id)+'?',false)
 }
 if(boxes)for(const pt of candidates)outline(ctx,pt,w,h,pt.label,false)
 if(gameDesk?.live){
   for(const [id,pt] of gameDesk.live.found)outline(ctx,pt,w,h,(gameDesk.live.chase?'Pip ':'House ')+num(id),true,'#70ffd2')
   return
 }
 for(const p of clients){
   const pt=pins.get(p.id);if(!pt)continue
   const x=pt.x*w,y=pt.y*h, ringing=keyboard.lit.has(p.id)
   const playable=(!busy||exploring)&&!selected&&!drawing
   const glowing=ringing||(flash?flash===p.id:p.color!==dark)
   const ink=keyboard.color(p.id)
   const title=num(p.id)+(playable?' · '+keyboard.name(p.id):'')
   if(directing && !scanning && !moving && clients.length<=16 && !selected){
     ctx.save()
     ctx.fillStyle=glowing?ink:'#091427ef';ctx.strokeStyle=ink;ctx.lineWidth=2
     ctx.beginPath();ctx.roundRect(x-35,y-21,70,42,13);ctx.fill();ctx.stroke()
     ctx.fillStyle=glowing?'#091427':ink;ctx.font='bold 15px system-ui'
     ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(title,x,y)
     ctx.restore();continue
   }
   if(boxes && pt.w && pt.h){
     const held=moving?.motion.held.has(p.id) || (moving?.individual && !moving.motion.tracks.has(p.id))
     // A stale rectangle floating above a different phone looks like a
     // live detection. Show one dashed frame, then keep the saved pin
     // internally and name the missing phone in the tracking status.
     if(held && moving?.litEdges && moving.motion.tracks.get(p.id)?.miss>1)continue
     outline(ctx,pt,w,h,title+(held?'?':''),!held,ringing?ink:glowing&&!moving?(flash===p.id?color:p.color):null)
     continue
   }
   ctx.beginPath()
   if(playable)ctx.roundRect(x-32,y-16,64,32,14)
   else ctx.arc(x,y,glowing?19:16,0,Math.PI*2)
   ctx.fillStyle=ringing?ink:glowing?(flash===p.id?color:p.color):'#0a122cee'
   ctx.shadowColor=ctx.fillStyle;ctx.shadowBlur=glowing?24:0;ctx.fill();ctx.shadowBlur=0
   ctx.lineWidth=2;ctx.strokeStyle=p.id===selected?'#ffdc81':playable?ink:'#e2faff';ctx.stroke()
   ctx.font='bold 14px system-ui';ctx.textAlign='center';ctx.textBaseline='middle'
   ctx.fillStyle=glowing?'#090e22':'#f0faff';ctx.fillText(title,x,y)
 }
}
new ResizeObserver(render).observe(stage)
async function poll() {
 try{
   const last=clients.length
   const result=await api('status')
   if(closed)return
   clients=result.phones.map(p=>({...p,color:clients.find(c=>c.id===p.id)?.color || dark}))
   gameDesk?.update(result)
   latestRev=Math.max(latestRev,result.rev);refreshLocal()
   adjustFlight()
   if(!busy && last===0 && clients.length>0) say($('showKind').value==='catch'?'Check the screen roles in Classic sleigh, then choose Start game.':'Play a key below or start the camera and choose Quick scan to map phones.')
   if(selected && !ids().includes(selected))selected=0
   render()
 }catch{ $('status').textContent='Reconnecting to the room…' }
 if(!closed)setTimeout(poll,680)
}
function select(id){
 if(busy||gameDesk?.live)return
 cancel();selected=id;render()
 say('Phone '+num(id)+' is lit. '+($('mapOnly').checked?'Turn off Map only to see the camera, or click its position on the map.':'Click its screen in the room view to pin it, or choose Clear light.'))
 paint(i=>i===id?color:dark).catch(fail)
}
$('clearMap').onclick=()=>{blackout();pins.clear();pendingBoxes.clear();stroke=[];lastScan=null;historyFrames.length=0;render();say('Pins and path cleared. Map again when everyone is ready.')}
$('all').onclick=()=>{if(busy||gameDesk?.live)return;cancel();if(!clients.length)return say('Join from a phone first.');paint(color).catch(fail);say('All connected screens are lit. Select another colour or clear the light.')}
function pick(c){
 color=c
 for(const b of $('palette').children)b.setAttribute('aria-pressed',String(b.dataset.color===color))
 render()
}
for(const [name,c] of Object.entries(colors)){
 const b=document.createElement('button');b.setAttribute('aria-label',name);b.title=name
 b.dataset.color=c;b.style.setProperty('--c',c);b.onclick=()=>{pick(c);if(!busy && selected)select(selected)}
 $('palette').append(b)
}
pick(color)
// Optional in-memory contact sheet. Only the conductor can view it.
let sheet=null
function clearTest(){
 sheet=null
 $('testFrames').width=1;$('testFrames').height=1
 $('viewTest').hidden=true
}
$('viewTest').onclick=()=>$('testSheet').showModal()
$('saveTest').onclick=()=>{
 if(!sheet)return
 const link=document.createElement('a')
 link.download='AstraLights-'+sheet.label.replace(/[^a-z0-9]+/gi,'-')+'-'+Date.now()+'.png'
 link.href=$('testFrames').toDataURL('image/png')
 link.click()
}
$('deleteTest').onclick=()=>{clearTest();$('captureTest').checked=false;$('testSheet').close()}
$('captureTest').onchange=()=>{
 if(!$('captureTest').checked)clearTest()
 else say('Up to six frames stay in this tab. Save a PNG before refreshing. Untick to delete the frames.')
}
function recordTest(label,caption,reset=false){
 if(!$('captureTest').checked || !stream || !frameReady() || !frameWidth())return
 const c=$('testFrames'),w=512,h=Math.round(w*frameHeight()/frameWidth())
 if(reset||!sheet||sheet.label!==label){
   c.width=w*3;c.height=(h+36)*2
   sheet={label,n:0}
   $('testName').textContent=label
 }
 if(sheet.n>=6)return
 const pen=c.getContext('2d'),x=sheet.n%3*w,y=Math.floor(sheet.n/3)*(h+36)
 try{
   pen.drawImage(frameSource(),x,y,w,h)
   if($('boxes').checked&&!$('mapOnly').checked)pen.drawImage($('overlay'),x,y,w,h)
   pen.fillStyle='#122441';pen.fillRect(x,y+h,w,36)
   pen.font='bold 19px system-ui';pen.fillStyle='#edfbff'
   pen.fillText(caption,x+12,y+h+25,w-24)
   sheet.n++
   $('viewTest').hidden=false
 }catch{ /* A dropped camera frame must never interrupt a show. */ }
}
let endSharing
if($('openShare')?.addEventListener){
 import('./test-send.js?v=11').then(({enableTestView})=>{endSharing=enableTestView(access,()=>stream&&frameReady()?frameSource():null)}).catch(()=>{
    $('openShare').hidden=true
    $('shareStatus').textContent='Test viewer unavailable'
 })
}
let remote=null
const frameSource=()=>remote?$('remoteCam'):video
const frameWidth=()=>remote?frameSource().width:video.videoWidth
const frameHeight=()=>remote?frameSource().height:video.videoHeight
const frameTime=()=>remote?remote.seq:video.currentTime
const frameReady=()=>remote?performance.now()-remote.received<2000:video.readyState>=2&&video.videoWidth>0
const lens=initLens(access,qr,next=>{
 const {w,h}=next.measurement
 if(!remote||remote.measurement.w!==w||remote.measurement.h!==h){
   if(remote&&busy&&!gameDesk?.live)blackout()
   pins.clear();pendingBoxes.clear();historyFrames.length=0;lastScan=null
   selectedSource='phone';stage.classList.add('live')
   stage.style.aspectRatio=w+'/'+h;stage.style.width='min(100%, '+(68*w/h)+'vh)'
   $('camera').textContent='Stop camera'
   $('phoneCamera').hidden=true
   say('Phone camera connected. Keep it still and choose Quick scan.')
 }
 remote=next;stream=next
 // Update the overlay in the same task as a new camera bitmap, before
 // the browser or the test viewer can paint the previous frame's pins.
 if(moving)watchMotion()
 render()
},message=>{if(scanning||exploring)blackout();stopCam();say(message)})
$('phoneCamera').onclick=()=>{stopCam();lens.start()}
function stopCam(){
 endSharing?.()
 // Keep the opted-in contact sheet in this tab until deletion or refresh.
 $('captureTest').checked=false
 if($('track').checked&&!gameDesk?.live)blackout()
 if(stream&&!remote)stream.getTracks().forEach(track=>track.stop())
 lens.stop();remote=null;$('phoneCamera').hidden=false
 stage.style.width='';stage.style.aspectRatio=''
 $('mapOnly').checked=false
 video.srcObject=null;stage.classList.remove('live');stream=null;video.hidden=true;$('camera').textContent='Start camera';$('cameraList').hidden=true;render()
}
async function startCam(deviceId){
 stopCam()
 try {
   if(!navigator.mediaDevices?.getUserMedia)throw Error()
   stream=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:1280},height:{ideal:720},...(deviceId?{deviceId:{exact:deviceId}}:{facingMode:{ideal:'environment'}})},audio:false})
   video.srcObject=stream;stage.classList.add('live');video.hidden=false;await video.play()
   stage.style.aspectRatio=video.videoWidth+'/'+video.videoHeight
   const inputs=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput')
   const list=$('cameraList');list.replaceChildren(...inputs.map((d,i)=>new Option(d.label || 'Camera '+(i+1),d.deviceId)))
   const actual=stream.getVideoTracks()[0].getSettings().deviceId
   list.value=actual || deviceId || inputs[0]?.deviceId
   list.hidden=inputs.length<2;$('camera').textContent='Stop camera'
   if(selectedSource && selectedSource!==actual){pins.clear();pendingBoxes.clear();historyFrames.length=0;lastScan=null}
   selectedSource=actual;render()
   say('Hold the screens steady, facing the camera. Choose Quick scan when everyone is ready.')
 }catch{stopCam();say('No camera available. Allow camera access on the Mac, or click a phone number and place it by hand.')}
}
$('camera').onclick=()=>{if(stream){stopCam();say('Camera stopped. The map is still available.')}else startCam()}
$('cameraList').onchange=e=>startCam(e.target.value)
const capture=document.createElement('canvas'), buffer=capture.getContext('2d',{willReadFrequently:true})
function grab(width=clients.length>24 ? 960 : 480){
 if(!stream || !frameReady() || !frameWidth())throw new Error('Camera stopped. Start it again or place pins by hand.')
 const height=Math.round(width*frameHeight()/frameWidth())
 if(capture.width!==width)capture.width=width
 if(capture.height!==height)capture.height=height
 buffer.drawImage(frameSource(),0,0,capture.width,capture.height)
 return buffer.getImageData(0,0,capture.width,capture.height).data
}
// Preload one sequence per phone. Compare several samples against a dark
// or pink reference. Each phone is evaluated independently.
function sameScreen(a,b){
 return Math.abs(a.x-b.x)<Math.max(.017,.65*Math.max(a.w,b.w)) &&
        Math.abs(a.y-b.y)<Math.max(.025,.65*Math.max(a.h,b.h))
}
function clippedScreen(frame,box,width,height){
 const w=box.w*width,h=box.h*height,shape=Math.max(w/h,h/w)
 if(shape<1.38 || shape>3.65)return false
 let white=0
 for(const u of [-.22,0,.22])for(const v of [-.22,0,.22]){
   const i=4*(Math.floor((box.y+box.h*v)*height)*width+Math.floor((box.x+box.w*u)*width))
   if(Math.min(frame[i],frame[i+1],frame[i+2])>235)white++
 }
 return white>=6
}
function probeReport(results,w,h){
 const clean=document.createElement('canvas')
 clean.width=900;clean.height=Math.round(900*h/w)
 const pen=clean.getContext('2d')
 pen.fillStyle='#060f21';pen.fillRect(0,0,clean.width,clean.height)
 const lines=[]
 for(const {id,point,boxes,reason,received} of results){
   if(point)outline(pen,point,clean.width,clean.height,num(id),true)
   else for(const [i,b] of boxes.entries())outline(pen,b,clean.width,clean.height,i===0?num(id)+'?':'',false)
   const info=point?'Mapped · '+Math.round(point.w*w)+' × '+Math.round(point.h*h)+' px':reason
   lines.push(num(id)+' · '+(received?'Sequence received':'Receipt unconfirmed')+' · '+info)
 }
 return {ids:results.map(r=>r.id),clean,details:lines.join('\n')}
}
async function probe(group,t,glare=$('glare').checked){
 const phase=remote?1400:780,litFor=glare?2*phase:phase, onAt=i=>630+i*(litFor+560)
 const samplesAt=remote?[550,810,1050,1310]:[350,460,570,690]
 const timings=glare?[...(remote?[770,1190]:[460,660]),...samplesAt.map(n=>n+phase)]:samplesAt
 const results=[], width=clients.length>24?960:640
 const cues=Object.fromEntries(ids().map(id=>{
   const i=group.indexOf(id),start=onAt(i),list=[frame(0,dark,false)]
   if(i>=0){
     if(glare)list.push(frame(start,'#ff00ec',false),frame(start+phase,'#00ff1a',false))
     else list.push(frame(start,'#ffffff',false))
     list.push(frame(start+litFor,dark,false))
   }
   return [id,list]
 }))
 scanStatus=glare?'Preparing colour checks':'Preparing white screen checks'
 say(glare?'Hold still. Each phone will turn pink, then green. Tilt screens away from overhead lights.':
   'Hold still. Each phone will turn white once. Keep the camera and phone tabs open.')
 render()
 const reply=await send(cues,2100)
 for(const [i,id] of group.entries()){
   const start=reply.start+onAt(i)
   await untilTime(start-180,t)
   if(t!==task)return
   if(document.hidden)throw Error('Keep this tab visible during Quick scan and try again.')
   const base=grab(width), baseTime=frameTime(), h=capture.height
   const otherPins=[...pins].filter(([n])=>n!==id).map(([,p])=>p)
   const samples=[]
   candidates=[]
   scanStatus='Checking '+num(id)+' · '+(i+1)+' of '+group.length
   $('progress').textContent=(i+1)+' / '+group.length
   render()
   let lastTime=baseTime,pink,brightPink
   for(const delay of timings){
     await untilTime(start+delay,t)
     if(t!==task)return
     if(document.hidden||now()>=start+litFor)break
     if(!frameReady() || frameTime()===lastTime)continue
     const current=grab(width)
     lastTime=frameTime()
     if(glare && delay<phase){
       if(now()<start+phase){
         pink=current
         brightPink=findScreen(base,pink,width,h,otherPins).best
       }
       scanStatus='Checking '+num(id)+' · Waiting for green'
       render()
       continue
     }
     const sample=glare?colourChange(pink,current,width,h,otherPins):findScreen(base,current,width,h,otherPins)
     // With highlight clipping both colours can appear entirely white.
     // Only use the brightness fallback if both phases independently
     // identify the same strong patch with matching dimensions.
     if(glare && !sample.best && !sample.boxes.length && brightPink?.score>.65){
       const other=findScreen(base,current,width,h,otherPins).best
       if(other?.score>.65 && clippedScreen(pink,brightPink,width,h) && clippedScreen(current,other,width,h) &&
          Math.abs(other.x-brightPink.x)<.22*brightPink.w && Math.abs(other.y-brightPink.y)<.22*brightPink.h &&
          Math.abs(other.w-brightPink.w)<.32*brightPink.w && Math.abs(other.h-brightPink.h)<.32*brightPink.h){
         sample.best=other;sample.boxes=[other];sample.reason=''
       }
     }
     samples.push(sample)
     candidates=sample.boxes.map((b,j)=>({...b,label:j===0?num(id)+'?':''}))
     scanStatus='Checking '+num(id)+' · '+(i+1)+' of '+group.length+' · '+candidates.length+(candidates.length===1?' candidate':' candidates')
     render()
   }
   const matches=samples.map(s=>s.best).filter(Boolean)
   let point=matches.findLast((p,k)=>matches.some((q,j)=>j<k&&sameScreen(p,q)))
   const aspect=clients.find(p=>p.id===id)?.aspect
   if(glare && point && aspect){
      const ratio=point.w*width/(point.h*h)
      // A tall patch of coloured spill cannot identify a wide viewport.
      if((aspect>=1400 && ratio<.88)||(aspect<=710 && ratio>1.14))point=null
   }
   const boxes=samples.map(s=>s.boxes).sort((a,b)=>(b[0]?.score||0)-(a[0]?.score||0))[0]||[]
   let reason=''
   if(!samples.length)reason='No fresh camera frames. Keep this tab visible or restart the camera.'
   else if(!point)reason=matches.length?'Screen moved or appeared too briefly. Hold steady and retry.':
     (samples.find(s=>s.boxes.length)?.reason||samples.at(-1).reason)
   if(point && ids().includes(id)){
     pins.set(id,point);pendingBoxes.delete(id);misses.delete(id);retryAt.delete(id)
   }else if(!point){
     // Keep the strongest suggestions visible until manually placed or rescanned.
     // They don't count as mapped or participate in the show.
     if(boxes.length)pendingBoxes.set(id,boxes.slice(0,2))
     retryAt.set(id,Infinity)
   }
   results.push({id,point,boxes,reason})
   if(point)candidates=[]
   render()
   recordTest('Screen checks',num(id)+(point?' · mapped':' · unconfirmed'),i===0)
   candidates=[]
   scanStatus=num(id)+(point?' mapped':' unconfirmed')+' · '+(i+1)+' of '+group.length
   render()
 }
 // Acknowledgements are delayed on mobile data. Report them separately from
 // the optical result and never discard a good image because a poll was late.
 const state=await api('status').catch(()=>null)
 if(t!==task)return
 for(const result of results)result.received=(state?.phones||clients).some(p=>p.id===result.id && p.seen===reply.rev)
 lastScan=probeReport(results,width,capture.height)
 lastScan.details=(glare?'Pink and green check':'White screen check')+'\n'+lastScan.details
 return results
}
$('locate').onclick=()=>{
 if(!stream)return say('Start the camera or click a phone number to pin it by hand.')
 run(async t=>{
   scanning=true
   const group=ids(),start=performance.now()
   pins.clear();pendingBoxes.clear();misses.clear();retryAt.clear();historyFrames.length=0;lastScan=null;stroke=[];render()
   let results
   if(canFollow()){
     const good=await checkCorners(t)
     if(t!==task)return
     const missing=group.filter(id=>!good.has(id))
     if(missing.length && missing.length<=8)results=await probe(missing,t)
     else if(missing.length>8)await colourScan(group,t)
   }else if(group.length<=8)results=await probe(group,t)
   else await colourScan(group,t)
   if(t!==task)return
   keyboard.tune()
   const duration=((performance.now()-start)/1000).toFixed(1)
   const missing=group.filter(id=>!pins.has(id))
   const summary='Found '+(group.length-missing.length)+' of '+group.length+' in '+duration+' s. '
   const first=results?.find(r=>!r.point)
   say(summary+(!missing.length?'Click a phone to play its note or choose Explore scene.':
     (first?num(first.id)+' · '+first.reason+' ':'')+(missing.length<=8?'Choose Retry missed for a pink and green check.':'Select a missed number and choose Find one phone.')))
 })
}
$('retry').onclick=()=>{
 const group=ids().filter(id=>!pins.has(id))
 if(!stream || group.length<1 || group.length>8)return
 $('glare').checked=true
 run(async t=>{
   scanning=true
   const results=await probe(group,t)
   if(t!==task)return
   const first=results.find(r=>!r.point)
   say(first?num(first.id)+' · '+first.reason+' Select its number, then click the lit screen to pin it.':
     'Mapped all retried phones. Check the numbers, then try a wave.')
 })
}
// Larger rooms retain simultaneous codes. Display the regions used by each
// step of the decoder, alongside the identified phones in the final frame.
async function colourScan(group,t){
 const scanWidth=group.length>24?960:640,stages=program(group),frames=[]
 say('Sending colour codes to the room. Hold the phones steady…')
 const beat=remote?1450:880
 const cues=Object.fromEntries(group.map(id=>[id,[...stages.map((s,k)=>frame(k*beat,s[id],false)),frame(stages.length*beat,dark,false)]]))
 const reply=await send(cues,2300)
 for(const i of stages.keys()){
   await untilTime(reply.start+i*beat+(remote?1200:570),t)
   if(t!==task)return
   $('progress').textContent=(i+1)+' / '+stages.length
   say('Scanning the room. Keep the screens still until the colours finish.')
   const data=grab(scanWidth),h=capture.height
   frames.push({data,ready:group})
   candidates=spots(data,scanWidth,h).slice(0,180).map(p=>({x:p.x/scanWidth,y:p.y/h,w:p.w/scanWidth,h:p.h/h}))
   scanStatus='Step '+(i+1)+' of '+stages.length+' · '+candidates.length+' candidates'
   render()
 }
 const ready=(await api('status')).phones.filter(p=>p.seen===reply.rev).map(p=>p.id)
 if(t!==task)return
 for(const f of frames)f.ready=ready
 const {width:w,height:h}=capture
 const found=decode(group,frames,w,h)
 for(const [id,p] of found)if(ids().includes(id))pins.set(id,p)
 candidates=[]
 lastScan=diagrams(group,stages,frames,w,h,found)
 lastScan.details=ready.filter(id=>group.includes(id)).length+' of '+group.length+' phones acknowledged the sequence. '+found.size+' colour codes matched.'
}
function single(id){
 run(async t=>{
   scanning=true
   pins.delete(id)
   const results=await probe([id],t)
   if(t!==task)return
   const result=results[0]
   if(result.point)retryAt.set(id,performance.now()+4500)
   say(result.point?'Located '+num(id)+'.':num(id)+' · '+result.reason+' To place it by hand, select its number and click the lit screen.')
 })
}
$('locateOne').onclick=()=>{
 if(!stream)return say('Start the camera first.')
 const id=selected||ids().find(n=>!pins.has(n))||(clients.length===1?clients[0].id:null)
 if(id)single(id);else say('Pick a phone number first.')
}
$('track').onchange=()=>{
 if(!stream||!clients.length||!ids().some(n=>pins.has(n))){$('track').checked=false;return say('Start the camera and run Quick scan or pin a phone first.')}
 cancel();misses.clear();historyFrames.length=0;retryAt.clear();trackingAt=performance.now()+1550
 paint(dark).catch(fail)
 say($('track').checked?'Tracking pink screens between shows. The camera follows screen edges during picture shows.':'Tracking paused. The pins stay in place.')
}
setInterval(()=>{
 if(moving)return
 if(!$('track').checked || !stream){$('trackingInfo').textContent='';return}
 if(scanning || !frameReady() || !frameWidth())return
 if(busy || selected || clients.some(p=>p.color!==dark)){
   trackingAt=performance.now()+1200
   $('trackingInfo').textContent='Holding positions during playback'
   return
 }
 if(performance.now()<trackingAt)return
 const active=new Map(ids().filter(n=>pins.has(n)).map(n=>[n,pins.get(n)]))
 const updates=follow(grab(),capture.width,capture.height,active)
 for(const [id,pt] of updates){pins.set(id,{...pins.get(id),...pt});misses.delete(id)}
 const now=performance.now()
 if(!historyFrames.length || now-historyFrames.at(-1).time>205)historyFrames.push({time:now,updates})
 while(historyFrames.length && now-historyFrames[0].time>4000)historyFrames.shift()
 for(const id of active.keys())if(!updates.has(id)){
    const k=(misses.get(id)||0)+1;misses.set(id,k)
    if(k>=4){pins.delete(id);if(!retryAt.has(id))retryAt.set(id,performance.now()+300)}
 }
 $('trackingInfo').textContent=updates.size+' / '+clients.length+' markers in view'
 render()
 if(busy||selected||drawing||$('invite').open||$('audit').open||$('sketch').open||clients.some(p=>p.color!==dark))return
 const missing=ids().filter(n=>!pins.has(n))
 if(missing.length>4){$('trackingInfo').textContent=missing.length+' missing · scan again';return}
 const lost=missing.find(n=>(retryAt.get(n)||0)<performance.now())
 if(lost)single(lost)
},115)
function position(e){
 const r=stage.getBoundingClientRect(),clamp=v=>Math.min(1,Math.max(v,0))
 return {x:clamp((e.clientX-r.left)/r.width),y:clamp((e.clientY-r.top)/r.height)}
}
$('draw').onclick=()=>{
 const next=!drawing;cancel();drawing=next;$('draw').setAttribute('aria-pressed',String(next))
 if(next){stroke=[];paint(dark).catch(fail);say('Drag one continuous line across the room view, then play it.')}
 else say('Click a pin or draw a path.')
 render()
}
function keyAt(e){
 const bounds=stage.getBoundingClientRect(),p=position(e)
 if(directing && !moving && clients.length<=16){
   const near=clients.map(({id})=>({id,b:pins.get(id)})).filter(q=>q.b)
     .map(({id,b})=>({id,x:(p.x-b.x)*bounds.width,y:(p.y-b.y)*bounds.height}))
     .filter(q=>Math.abs(q.x)<=36&&Math.abs(q.y)<=23)
     .sort((a,b)=>Math.hypot(a.x,a.y)-Math.hypot(b.x,b.y))
   if(near.length)return near[0].id
 }
 return keyboard.hit(p,bounds,!!stream&&!$('mapOnly').checked)
}
// Assistive click-only tools do not necessarily emit a pointerdown.
let pressedAt=-Infinity
stage.addEventListener('click',e=>{
 if(!directing||busy||selected||drawing||performance.now()-pressedAt<600)return
 const hit=keyAt(e)
 if(hit)keyboard.play(hit)
})
stage.addEventListener('pointerdown',e=>{
 pressedAt=performance.now()
 if((busy&&!exploring)||e.button!==0)return
 const p=position(e),area=stage.getBoundingClientRect()
 const inBox=q=>Math.abs(p.x-q.x)<=Math.max(q.w/2,10/area.width) &&
    p.y>=q.y-q.h/2-20/area.height && p.y<=q.y+q.h/2+4/area.height
 if(drawing){stroke=[p];drag=e.pointerId;stage.setPointerCapture(drag);render();return}
 if(selected){
   const id=selected
   const proposal=pendingBoxes.get(id)?.find(inBox)
   pins.set(id,proposal?{...p,w:proposal.w,h:proposal.h}:p)
   pendingBoxes.delete(id);misses.delete(id);retryAt.delete(id);selected=0;paint(dark).catch(fail)
   render();say(num(id)+' pinned. Click its pin to play '+keyboard.name(id)+' or map another phone.');return
 }
 const hit=keyAt(e)
 if(hit){
   stage.setPointerCapture(e.pointerId)
   keyboard.visit(e.pointerId,hit)
   return
 }
 if(stream && $('boxes').checked && !$('mapOnly').checked){
   const guess=ids().find(id=>!pins.has(id) && pendingBoxes.get(id)?.some(inBox))
   if(guess){select(guess);return}
 }
 if(!exploring)say('Click a mapped phone or select its number in Phones to place a pin.')
})
stage.addEventListener('lostpointercapture',keyboard.release)
stage.addEventListener('pointermove',e=>{
 if((!busy||exploring)&&!drawing&&!selected){
   const hit=keyAt(e)
   stage.style.cursor=hit?'pointer':'crosshair'
   if(hit&&keyboard.dragging(e.pointerId))keyboard.visit(e.pointerId,hit)
 }else stage.style.cursor='crosshair'
 if(e.pointerId!==drag)return
 const p=position(e),last=stroke.at(-1)
 if(Math.hypot(p.x-last.x,p.y-last.y)>.008){stroke.push(p);render()}
})
function endStroke(){
 if(drag===null)return
 drag=null;drawing=false;$('draw').setAttribute('aria-pressed','false')
 say('Choose Play path. Each mapped screen lights once in the order of the stroke.')
}
stage.addEventListener('pointerup',endStroke);stage.addEventListener('pointercancel',endStroke)
// Sort phones by their nearest point along the stroke at the beginning of a wave.
function order(pt){
 let best=Infinity,index=0
 for(let i=1;i<stroke.length;i++){
   const a=stroke[i-1],b=stroke[i],dx=b.x-a.x,dy=b.y-a.y
   const t=Math.min(1,Math.max(0,((pt.x-a.x)*dx+(pt.y-a.y)*dy)/(dx*dx+dy*dy||1)))
   const d=Math.hypot(pt.x-a.x-t*dx,pt.y-a.y-t*dy)
   if(d<best){best=d;index=i-1+t}
 }
 return index
}
function show(dir){
 if(!dir && stroke.length<2)return say('Draw a path or trace a sketch first.')
 const known=ids().filter(id=>pins.has(id))
 if(!dir&&!known.length)return say('Place a pin or scan the room before playing a path.')
 const byNumber=known.length===0
 const sequence=byNumber?ids():known
 const score=id=>byNumber?dir*id:dir?dir*pins.get(id).x:order(pins.get(id))
 sequence.sort((a,b)=>score(a)-score(b))
 run(async t=>{
   const music=$('sound').checked
   const count=sequence.length,step=Math.max(1,Math.ceil(count/15)),beats=Math.ceil(count/step)
   const groups=Array.from({length:beats},(_,i)=>sequence.slice(i*step,(i+1)*step))
   const choices=Object.values(colors)
   const repeats=music?Math.max(1,Math.round(16000/(Math.max(650,Math.min(1100,5000/beats))*beats))):1
   const ms=music?Math.max(500,Math.round(16000/(repeats*beats))):Math.max(520,Math.min(1000,Math.round(4800/beats)))
   const cues=Object.fromEntries(ids().map(id=>[id,[]]))
   for(let i=0;i<repeats*beats;i++){
     const active=groups[i%beats]
     for(const id of ids()){
       const col=active.includes(id)?(count===1&&music?choices[i%choices.length]:color):dark
       if(cues[id].at(-1)?.color!==col)cues[id].push(frame(i*ms,col,false))
     }
   }
   const duration=repeats*beats*ms
   for(const list of Object.values(cues))list.push(frame(duration,dark))
   if(music)for(const id of sequence)cues[id][0].bells={part:0,parts:1}
   say('Sending the show to '+count+' screens. Starting in two seconds…')
   const r=await send(cues,2100)
   await untilTime(r.start,t)
   if(t!==task)return
   say('Playing '+(dir?'a wave':'your path')+(byNumber?' in join order.':' across mapped phones.')+' Press Esc to stop.')
   await untilTime(r.start+duration+90,t)
   if(t!==task)return
   say('Wave complete. Try the other direction or draw a path.')
 })
}
$('wave').onclick=()=>show(1);$('reverse').onclick=()=>show(-1);$('play').onclick=()=>show(0)

let stopProjection
function stopTheatre(){
 stopProjection?.()
 stopProjection=null
 $('cinema').hidden=true
 $('showTrack').hidden=true
 $('stopShow').hidden=true
 $('showProgress').style.width='0'
}
const showTitles={film:'Tibo, Please!',santa:'Classic sleigh',snow:'Snowfall',lights:'Bell wave',aurora:'Northern lights',lanterns:'Lanterns',fireworks:'Fireworks'}
function gapMode(){
 if($('showKind').value==='lights')return 'touch'
 return $('gaps').value==='custom'?Number($('gapSize').value)/100:$('gaps').value||'auto'
}
function tuning(kind){
 return settings[kind]||{rate:1,density:1}
}
function controlsFor(kind){
 const game=kind==='catch'||kind==='chase'
 $('layoutLabel').hidden=game
 $('previewShow').hidden=$('playShow').hidden=game
 $('checkPhones').textContent=game?'Check device numbers':'Check order & sound'
 $('filmOption').hidden=kind!=='film'
 $('filmGroup').hidden=kind!=='film'||clients.length<2||!$('bellsOn').checked
 const santa=kind==='santa',custom=gapMode()!=='touch'&&$('gaps').value==='custom'
 $('tuning').hidden=game||kind==='lights'
 $('soundLabel').textContent=santa||game?'Bells follow Santa':kind==='film'?'Movie audio':'Jingle Bells on phones'
 $('flightHint').hidden=!santa
 $('gapSlider').hidden=!custom
 $('gapValue').textContent=$('gapSize').value+'%'
 $('speedSlider').hidden=$('densitySlider').hidden=!effects[kind]
 $('densityName').textContent=effects[kind]||'Density'
 const {rate,density}=tuning(kind)
 $('rateValue').textContent=rate+'×'
 $('densityValue').textContent=Math.round(density*100)+'%'
 $('gapInfo').textContent=custom?'Gap as a percentage of the short edge of a phone.':''
}
$('filmAll').onchange=$('bellsOn').onchange=showInfo
$('gaps').onchange=$('gapSize').oninput=showInfo
$('density').oninput=$('rate').oninput=()=>{
 settings[$('showKind').value]={rate:Number($('rate').value)/100,density:Number($('density').value)/100}
 showInfo()
}
function explainGaps(box){
 if(gapMode()!=='auto'||box.tiles.length<2)return
 if(box.physical){
   $('gapInfo').textContent=$('showKind').value==='fireworks'?
     'Fireworks rechecks screen positions before launch. Keep all screens in view.':
     'Using scanned screen edges, including bezel gaps and height differences.'
   return
 }
 $('gapInfo').textContent=box.measured?box.spaces+(box.spaces===1?' gap':' gaps')+' in the preview · Use Custom to fine-tune the spacing.':'Scan the screens to measure gaps, or choose Custom.'
}
function showInfo(){
 const count=clients.length,ready=clients.filter(p=>p.sound===1).length
 $('previewShow').hidden=false
 $('checkPhones').hidden=!count
 $('ready').textContent=count?ready+' of '+count+' phones sound-ready':stream?'Join a phone to begin':'Join a phone or preview here'
 $('ready').title=count?'Sound enabled on '+(clients.filter(p=>p.sound).map(p=>num(p.id)).join(', ')||'no phones'):''
 const kind=$('showKind').value
 if(kind==='film' && count){
   const prepared=clients.filter(p=>p.filmReady).length
   const old=clients.filter(p=>p.filmReady===undefined)
   $('ready').textContent=prepared+' / '+count+' video ready'+(old.length?' · Refresh '+old.slice(0,4).map(p=>num(p.id)).join(', ')+' for Display 33':'')
 }
 if(busy)return
 controlsFor(kind)
 $('liveOption').hidden=kind==='lights'||kind==='film'||kind==='catch'||kind==='chase'
 $('rimOption').hidden=kind!=='fireworks'||!stream||!count||count>4||$('cornerDots').checked
 $('explore').hidden=kind==='lights'||kind==='film'||kind==='catch'||kind==='chase'
 $('explore').disabled=!stream||!count||count>16
 if(kind==='catch'||kind==='chase'){
   $('orderInfo').textContent='Use the game panel below Room view to start. Press Esc to stop.'
   $('gapInfo').textContent=''
   return
 }
 if(!count){
   const hints={film:'30-second video with the original soundtrack. Hold the phones still.',santa:'One sleigh flies across portrait and landscape screens.',snow:'Snow falls through one shared sky.',lights:'Colour travels with the bells.',aurora:'Waves of colour sweep across the night sky.',lanterns:'Glowing lanterns rise through the room.',fireworks:'Fireworks light up Marina Bay across the screens.'}
   const layouts={auto:kind==='santa'?'Line phones up left to right.':'Scan to detect rows.',row:'Place phones side by side.',stack:'Place phones one above another.',grid:'Arrange the phones in a grid.'}
   $('orderInfo').textContent=hints[kind]+' '+layouts[$('layout').value]
   return
 }
 const a=arrange(clients,pins,showLayout(),$('showKind').value,gapMode())
 explainGaps(a)
 const seq=a.tiles.length<=10?a.tiles.map(p=>num(p.id)).join(' → '):count+' phones'
 $('orderInfo').textContent=(a.all?'Camera order':'Join order')+' · '+a.rows+(a.rows===1?' row':' rows')+' · '+seq
 if(kind==='santa' && a.rows>1)$('orderInfo').textContent+=' · Shared sky across rows'
 else if(kind==='santa' && count>1)$('orderInfo').textContent+=' · Left to right · '+clients.filter(c=>c.aspect>1000).length+' landscape'
 if(kind==='film'){
   const audio=!$('bellsOn').checked?'Muted':!ready?'Enable sound on a phone':$('filmAll').checked&&count>1?'All speakers':'Speaker '+num(filmSpeaker(clients))
   $('orderInfo').textContent+=' · 30 s · '+audio+' · Keep screens still'
 }
 else if(kind!=='lights')$('orderInfo').textContent+=!stream?' · Fixed layout without dots':count<=16?($('cornerDots').checked?' · Corner dots on':!$('rimOption').hidden&&$('rim').checked?' · Illuminated edges':' · Screen edges · No dots during playback'):kind==='snow'?' · Blue screen tracking':' · Fixed layout above 16 phones'
 if(stream && !a.all && kind!=='lights')$('orderInfo').textContent+=' · Play scans the screens first'
}
function showLayout(){
 const chosen=$('layout').value
 if($('showKind').value==='santa' && chosen==='auto'){
    const pts=clients.map(p=>pins.get(p.id))
    if(pts.length>1 && pts.every(p=>p?.w) &&
      Math.max(...pts.map(p=>p.x))-Math.min(...pts.map(p=>p.x))<Math.max(...pts.map(p=>p.w))*.66)return 'stack'
    if(pts.length<2||!pts.every(p=>p?.h))return 'row'
 }
 return chosen
}
$('rim').onchange=$('cornerDots').onchange=$('layout').onchange=showInfo
$('showKind').onchange=()=>{
 if($('showKind').value==='film')api('prepareFilm').catch(fail)
 const {rate,density}=tuning($('showKind').value)
 $('rate').value=rate*100;$('density').value=density*100
 render()
}
$('checkPhones').onclick=()=>{
 const box=arrange(clients,pins,showLayout(),$('showKind').value,gapMode())
 run(async t=>{
   const cues=Object.fromEntries(box.tiles.map(({id},i)=>[id,[
     {...frame(0,i%2?'#90ecff':'#ffd573',false),place:{n:i+1,total:box.tiles.length},bells:{part:0,parts:1}},
     frame(6000,dark)
   ]]))
   say('Checking the phones. Listen for the sample and check the numbers in order.')
   const reply=await send(cues,1800)
   await untilTime(reply.start+6050,t)
   if(t===task)say('If a phone was silent, tap its screen and choose Test sound. Check media volume, then play on phones.')
 })
}
function startPerformance(local,explore=false,quick=false){
 const kind=$('showKind').value, music=!local && !explore && $('bellsOn').checked
 if(kind==='catch'||kind==='chase')return gameDesk.begin(local)
 if(explore&&(!stream||!clients.length||clients.length>16||kind==='lights')){
   say('To explore, start a camera, join 1–16 phones and choose a picture show.')
   return
 }
 if(explore){$('mapOnly').checked=false;$('boxes').checked=true}
 const title=showTitles[kind],movie=kind==='film',duration=movie?filmLength:16000
 run(async t=>{
   cueName=kind
   gameDesk?.setup(busy,cueName)
   // The director can start instantly without a full scan. Preserve all
   // existing pins, but never mix incompatible crops in a single wall.
   const fixed=quick && !explore && (clients.length>16 || ids().some(id=>!pins.has(id)))
   const useGrid=fixed && clients.length>4 && $('layout').value==='auto' && ids().some(id=>!pins.has(id))
   const boardLayout=useGrid?'grid':showLayout()
   const orderNote=fixed && ids().some(id=>!pins.has(id))?' · Join order':''
   if(directing)updateDeck()
   const individual=!local && !fixed && !movie && kind!=='lights' && canFollow()
   const tagged=individual && $('cornerDots').checked
   if(!local && !fixed && stream && kind!=='lights'){
     const align=individual && kind==='fireworks' && gapMode()==='auto' && clients.length>1
     if(individual && (align || tagged || ids().some(id=>!pins.has(id)))){
       // Never combine measurements from two camera positions. If a fresh
       // pattern is missing, fall back to the individual light check.
       const confirmed=await checkCorners(t)
       if(t!==task)return
       if(align)for(const id of ids())if(!confirmed.has(id)&&pins.get(id)?.w)pins.delete(id)
     }
     const missing=ids().filter(id=>!pins.has(id))
     if(missing.length){
       scanning=true
       if(missing.length<=8)await probe(missing,t,true)
       else await colourScan(ids(),t)
       if(t!==task)return
       if(ids().some(id=>!pins.has(id))){
         say('Some positions are unclear. Choose Retry missed or click a phone number and pin its screen before playing.')
         return
       }
     }
     if(scanning){
       await paint(dark,false)
       if(t!==task)return
       scanning=false;candidates=[];scanStatus=''
     }
   }
   if(!local && !clients.length){say('No phones awake. Reopen the phone page and play again.');return}
   if(explore&&!canFollow()){say('Check the camera and joined phones before exploring.');return}
   if(movie&&!local){
     if(clients.some(p=>p.filmReady===false))await api('prepareFilm')
     if(t!==task)return
     const deadline=performance.now()+6500
     while(clients.some(p=>p.filmReady===false)&&performance.now()<deadline){
       say('Buffering video · '+clients.filter(p=>p.filmReady).length+' / '+clients.length+' ready')
       await sleep(220)
       if(t!==task)return
     }
     if(!clients.length){say('No phones awake. Join again before playing.');return}
   }
   const initial=tagList()
   if(!tagged && individual && kind==='fireworks' && initial.length<=4 && $('rim').checked)for(const p of initial)p.rim=p.tag
   if(tagged)for(const p of initial){
     const w=remote?.measurement.w||960,h=remote?.measurement.h||Math.round(w*frameHeight()/frameWidth())
     p.dot=markerSize(pins.get(p.id),w,h)
   }
   const box=arrange(clients.length?clients:[{id:1,aspect:1778}],pins,boardLayout,kind,gapMode())
   const plan=kind==='santa'?flightPlan(box.tiles):null
   explainGaps(box)
   $('stopShow').hidden=false
   $('showTrack').hidden=explore
   $('stopShow').onclick=local?()=>{cancel();say('Preview stopped.')}:blackout
   let start
   const speakerId=movie&&music&&(!$('filmAll').checked||clients.length===1)?filmSpeaker(clients):null
   const soundtrack=speakerId?' · Speaker '+num(speakerId):' · All speakers'
   if(local){
     start=now()+400
   }else{
     say('Sending the show to '+box.tiles.length+(box.tiles.length===1?' phone…':' phones…'))
     const cues=scoreShow(box.tiles,kind,music,$('track').checked,movie?{fit:$('filmFit').checked}:tuning(kind),plan)
     if(speakerId)for(const {id} of box.tiles)if(id!==speakerId)delete cues[id][0].bells
     const tracked=individual && canFollow() && box.all
     const live=tracked || (!fixed && kind==='snow' && stream && box.all)
     if(tracked)for(const {id,tag,dot,rim} of initial){
       const scene=cues[id][0].scene
       scene.live=true
       if(tagged)Object.assign(scene,{tag,dot})
       else if(Number.isInteger(rim))scene.rim=rim
     }
     if(explore){
       if(!tracked){say('Map all visible phones first.');return}
       for(const p of initial){
         const scene={...cues[p.id][0].scene,explore:true}
         cues[p.id]=[{...frame(0,dark,false),scene}]
       }
     }
     const reply=await send(cues,explore?900:movie?(clients.every(p=>p.filmReady)?2200:4600):2800)
     if(t!==task)return
     start=reply.start
     exploring=explore
     if(live)beginMotion(box,reply,initial,kind,tracked,!tagged)
     if(!tracked && kind==='santa'){
       flight={initial,rev:reply.rev,start,key:lineup(initial),members:new Set(initial.map(p=>p.id)),positions:new Map(pins),layout:boardLayout,gap:gapMode()}
       adjustFlight()
     }
   }
   if(explore){
     say($('tableLock').checked?'Explore is live. The layout is locked. Click a phone to play a note. Press Esc to stop.':'Explore is live. Move a display to pan its view. Click a phone to play a note. Press Esc to stop.')
     $('orderInfo').textContent=title+(tagged?' · Corner dots on':' · Following screen edges')+' · Use Tabletop lock for stationary phones.'
     while(t===task && exploring && stream && clients.some(p=>moving?.motion.tracks.has(p.id)))await sleep(240)
     if(t===task)blackout()
     return
   }
   clock={start,duration,title,local}
   const elapsed=()=>now()-start
   const display=$('cinema')
   if(movie && (local||!stream)){
     stopProjection=playFilm($('previewFilm'),{x:0,y:0,w:1,h:1,ratio:16/9,fit:true},elapsed,()=>false,null,say)
   }
   if(local && !movie && kind!=='lights')stopProjection=animateScene(display,{kind,x:0,y:0,w:1,h:1,ratio:box.ratio,...tuning(kind),...(kind==='fireworks'?fireworksLayout(box.tiles):{}),...plan,tiles:box.tiles},elapsed,true)
   const parts=Math.min(8,box.tiles.length)
   const ctx=display.getContext('2d')
   let previous=-1,testAt=1750
   while(t===task && elapsed()<duration){
     const ms=elapsed()
     if(!local && ms>=testAt){
       recordTest(title,(ms/1000).toFixed(1)+' s · '+(moving ? moving.seen+' in view':(flight?clients.filter(p=>flight.members.has(p.id)).length:box.tiles.length)+' phones'),testAt===1750)
       testAt+=2500
     }
     if(local && plan && ms>=0){
       const owner=box.tiles.find(b=>onstage(plan.passes[b.id],ms))
       $('orderInfo').textContent=owner?'Santa · '+(clients.length?'Phone '+num(owner.id):'Single screen'):'Santa is between screens · Silence'
     }
     const beat=Math.floor(ms/500)
     if(previous!==beat||previous===-1){
       previous=beat
       if(ms<0)say(title+' starts in '+Math.ceil(-ms/1000)+'…')
       else{
         say((local?'Preview · ':'')+title+' · '+(Math.floor(ms/1000)+1)+' / '+(duration/1000)+' s'+orderNote+(!local && music?(movie?soundtrack:plan?' · Bells follow Santa':' · Bells on phones'):''))
         if(kind==='lights' && local){
           display.hidden=false;display.width=1120;display.height=630
           for(const [i,tile] of box.tiles.entries()){
             ctx.fillStyle=lightColour(beat,Math.floor(i*parts/box.tiles.length),parts)
             ctx.fillRect(tile.x*1120,tile.y*630,tile.w*1120,tile.h*630)
           }
         }
       }
     }
     $('showProgress').style.width=Math.max(0,ms*100/duration)+'%'
     await sleep(70)
   }
   if(t===task)say(local?'Preview complete. Join phones to play the show with sound.':title+' complete. Play again or choose a different show.')
 },local)
}
$('explore').onclick=()=>startPerformance(false,true)
$('playShow').onclick=()=>startPerformance(false)
$('previewShow').onclick=()=>startPerformance(true)
function demoPlayback(local){
 if(busy)return
 startPerformance(local,false,true)
 $('stage').scrollIntoView?.({block:'nearest'})
}
$('timedPreview').onclick=()=>demoPlayback(true)
$('timedPlay').onclick=()=>demoPlayback(false)
$('timedStop').onclick=()=>{
 if(!$('stopShow').hidden)$('stopShow').onclick()
 else blackout()
}

// Only draw geometric symbols on the scan report. No photographic pixels.
function diagrams(group,stages,frames,w,h,found){
 const canvas=$('maps'), pen=canvas.getContext('2d')
 const rows=Math.ceil(frames.length/2),top=rows*325
 canvas.width=1024;canvas.height=top+43+Math.ceil(group.length/4)*42
 const lookup=['#ff38d9','#28dfff','#ffca27']
 pen.fillStyle='#080f1c';pen.fillRect(0,0,canvas.width,canvas.height)
 pen.font='bold 18px sans-serif'
 frames.forEach(({data},i)=>{
   const x=14+(i%2)*512,y=43+Math.floor(i/2)*325
   pen.fillStyle='white';pen.fillText('Step '+(i+1)+(i===frames.length-1?'  ·  Local ID estimates':''),x,y-11)
   pen.fillStyle='#1a2940';pen.fillRect(x,y,480,270)
   for(const p of spots(data,w,h).slice(0,180)){
     pen.fillStyle=lookup[p.digit]
     pen.fillRect(x+p.x/w*480-6,y+p.y/h*270-9,12,18)
   }
   if(i===frames.length-1)for(const [id,p] of found){
     pen.fillStyle='white';pen.fillText('#'+id,x+p.x*480+(p.x>.89?-42:10),y+p.y*270+6)
   }
 })
 pen.fillStyle='white';pen.fillText('Expected sequence for each phone',14,top+25)
 group.forEach((id,j)=>{
   const x=14+j%4*253,y=top+58+Math.floor(j/4)*42
   pen.fillStyle='white';pen.fillText('#'+id,x,y)
   stages.forEach((s,k)=>{pen.fillStyle=s[id];pen.fillRect(x+64+31*k,y-18,24,22)})
 })
 const clean=document.createElement('canvas')
 clean.width=canvas.width;clean.height=canvas.height;clean.getContext('2d').drawImage(canvas,0,0)
 return {ids:group,clean}
}

$('review').onclick=()=>{
 if(!lastScan)return say('Run Quick scan first to see the results.')
 $('scanDetails').textContent=lastScan.details||''
 const canvas=$('maps'),base=lastScan.clean
 const recent=historyFrames.filter(f=>performance.now()-f.time<4500)
 canvas.width=base.width;canvas.height=base.height+(recent.length>1?345:0)
 const ctx=canvas.getContext('2d')
 ctx.drawImage(base,0,0)
 if(recent.length>1){
   const y=base.height
   ctx.fillStyle='#0a162c';ctx.fillRect(0,y,canvas.width,345);ctx.fillStyle='#fff';ctx.font='bold 18px sans-serif'
   ctx.fillText('Recent marker paths  /  white labels = latest position, orange = lost',15,y+27)
   for(const id of lastScan.ids){
     let prev,latest
     ctx.strokeStyle=['#ffca27','#ff5bda','#28dfff','#42e8ae'][id%4];ctx.lineWidth=3
     for(const f of recent){
       const p=f.updates.get(id)
       if(!p){prev=null;continue}
       const pos=[20+p.x*977,y+55+p.y*258]
       if(prev){ctx.beginPath();ctx.moveTo(...prev);ctx.lineTo(...pos);ctx.stroke()}
       prev=latest=pos
     }
     if(latest){
       ctx.fillStyle=prev?'#fff':'#ff923e';ctx.beginPath();ctx.arc(...latest,4,0,2*Math.PI);ctx.fill()
       ctx.fillText(num(id),latest[0]+6,latest[1]+3)
     }
   }
 }
 $('report').textContent='To recheck a screen, select its number and choose Find one phone.'
 $('audit').showModal()
}

const photo=$('photo')
function preview(src,w,h,square=false){
 const cw=square?Math.min(w,h):w,ch=square?cw:h,s=Math.min(1,850/Math.max(cw,ch))
 photo.width=cw*s;photo.height=ch*s
 const pen=photo.getContext('2d');pen.fillStyle='white';pen.fillRect(0,0,photo.width,photo.height)
 pen.drawImage(src,(w-cw)/2,(h-ch)/2,cw,ch,0,0,photo.width,photo.height)
 photo.hidden=false;$('submit').disabled=sending
}
$('astra').onclick=()=>{
 $('err').textContent=''
 $('snap').disabled=!stream;$('sketch').showModal()
}
$('closeSketch').onclick=()=>$('sketch').close()
$('sketch').onclose=()=>{photo.hidden=true;photo.width=1;$('file').value='';$('submit').disabled=true}
$('snap').onclick=()=>{if(frameReady())preview(frameSource(),frameWidth(),frameHeight(),true)}
$('file').onchange=async e=>{
 const file=e.target.files[0];if(!file)return
 try{
   const img=await createImageBitmap(file)
   preview(img,img.width,img.height);img.close()
 }catch{$('err').textContent='Please use a JPEG or PNG image.'}
}
$('submit').onclick=async()=>{
 if(photo.hidden || sending)return
 sending=true;$('submit').disabled=true;$('err').textContent='Tracing the drawing…'
 try{
   const path=traceSketch(photo)
   if(!$('sketch').open)return
   $('sketch').close();cancel()
   stroke=path.points.map(p=>({x:.08+p.x*.84,y:.08+p.y*.84}))
   pick(colors[path.color]||colors.gold);say('Sketch traced. Check the line, then choose Play path.')
 }catch(e){$('err').textContent=e.message}
 finally{sending=false;$('submit').disabled=photo.hidden}
}
function qr(url){
 const q=new QRCode(-1,0);q.addData(url);q.make()
 let path=''
 q.modules.forEach((row,y)=>row.forEach((on,x)=>{if(on)path+='M'+(x+4)+' '+(y+4)+'h1v1h-1z'}))
 const size=q.modules.length+8
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+size+' '+size+'" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="white"/><path d="'+path+'" fill="#060c18"/></svg>'
}
function updateDeck(){
 const n=clients.length,{groups,source,known}=audience(clients,pins)
 const noPhones=n===0,locked=busy||noPhones
 $('deckTitle').textContent=noPhones?'Silent previews':'Show cues'
 $('deckSound').disabled=locked
 $('orderMode').textContent=noPhones?'No phones':source
 $('routing').textContent=noPhones?'Invite phones to play live. Try a silent show above.':
   known===n?'Groups run left to right from saved positions. Click a phone to play its note.':
   known?'Unmapped phones join groups by number. Picture shows use join order until all phones are mapped.':
   'Groups follow join order. Scan to use real positions.'
 for(const k of showKeys){
   const b=$('cue-'+k);b.disabled=busy
   b.setAttribute('aria-pressed',String(busy&&cueName===k))
 }
 for(const id of ['west','ripple','east','whole'])$(id).disabled=locked
 groups.forEach((group,i)=>{
   const b=$('zone'+i)
   b.textContent=(known?['Left','Centre','Right']:['First','Middle','Last'])[i]+' · '+group.length
   b.disabled=locked||!group.length
   b.title=group.length?group.map(num).join(', '):'No phones in this group'
 })
 const received=clients.filter(c=>plan?.cues[c.id]&&c.seen===plan.rev).length
 $('ack').textContent=plan&&Object.keys(plan.cues).length&&n&&!clock?.local?received+' / '+Object.keys(plan.cues).length+' received':n?clients.filter(c=>c.sound===1).length+' audio ready':''
 if(gameDesk?.live){
   $('ack').textContent=gameDesk.live.chase?$('gifts').textContent:gameDesk.live.game.score+' delivered'
   $('signal').textContent=gameDesk.live.chase?'Present chase':'Classic sleigh'
   $('elapsed').hidden=true
   return
 }
 $('elapsed').hidden=false
 if(!busy&&n&&$('showKind').value==='film')$('ack').textContent=clients.filter(p=>p.filmReady).length+' / '+n+' video ready'
 $('signal').textContent=clock?clock.title:scanning?'Scanning':busy?'Preparing…':n?'Ready':'Preview'
 $('elapsed').value=clock?Math.max(0,Math.min(1,(now()-clock.start)/clock.duration)):0
}
$('director').onclick=()=>{
 if(!directing&&(selected||drawing)&&!busy)blackout()
 directing=!directing
 document.body.classList.toggle('directing',directing)
 if(!directing)$('trackingInfo').textContent=''
 $('director').setAttribute('aria-pressed',String(directing))
 $('director').textContent=directing?'Exit director':'Director mode'
 $('deckSound').checked=$('bellsOn').checked
 render()
 window.scrollTo(0,0)
}
$('inviteStage').onclick=()=>$('invite').showModal()
$('deckSound').onchange=()=>{$('bellsOn').checked=$('deckSound').checked}
for(const kind of showKeys)$('cue-'+kind).onclick=()=>{
 if(busy)return
 $('showKind').value=kind;$('showKind').onchange()
 startPerformance(!clients.length,false,true)
}
for(const [id,effect,label] of [['west','reverse','Wave left'],['east','forward','Wave right'],['ripple','ripple','Ripple']]){
 $(id).onclick=()=>run(async t=>{
   const {sorted}=audience(clients,pins)
   say('Sending '+label.toLowerCase()+' to '+sorted.length+(sorted.length===1?' screen…':' screens…'))
   const reply=await send(crowdScore(sorted,effect),1900)
   if(t!==task)return
   clock={title:label,start:reply.start,duration:10300}
   say(label+' · '+sorted.length+(sorted.length===1?' phone':' phones')+' · Esc to stop')
   await untilTime(reply.start+10300,t)
   if(t===task)say(label+' complete.')
 })
}
for(const [name,hex] of Object.entries({...colors,red:'#ff393d'})){
 const button=document.createElement('button')
 button.title=name;button.setAttribute('aria-label','Group colour '+name)
 button.setAttribute('aria-pressed',String(hex===deckColor))
 button.style.setProperty('--c',hex)
 button.onclick=()=>{
   deckColor=hex
   for(const b of $('inks').children)b.setAttribute('aria-pressed',String(b===button))
 }
 $('inks').append(button)
}
for(const [i,id] of ['zone0','zone1','zone2','whole'].entries()){
 $(id).onclick=()=>{
   if(busy||!clients.length)return
   const target=i===3?ids():audience(clients,pins).groups[i]
   const active=new Set(target),ink=deckColor
   if(!active.size)return
   $('track').checked=false
   paint(id=>active.has(id)?ink:dark,false).catch(fail)
   say('Lighting '+active.size+' of '+clients.length+' phones. Blackout clears the room.')
 }
}

function setupCredits(){
 const modal=$('credits'),video=$('creditsFilm')
 const endButton=$('playCredits'),stageButton=$('stageCredits')
 let stopping=null
 modal.oncancel=e=>{e.preventDefault();stopping?.()}
 endButton.onclick=stageButton.onclick=async()=>{
   const s=gameDesk.live
   if(!s||s.game.creditsAt||s.ending||modal.open)return
   s.ending=true
   try{
     if(s.local)s.game.creditsAt=now()
     else{
       const reply=await api('credits',{rev:s.rev})
       if(s!==gameDesk.live)return
       if(!reply.ok)throw Error('This round has ended.')
       s.game=reply.game
     }
   }catch(e){fail(e)}
   finally{s.ending=false}
 }
 return s=>{
   if(s!==gameDesk.live||modal.open)return
   if(!s.warmed){
     s.warmed=true
     warmCredits(video,navigator.connection)
   }
   const start=s.game.creditsAt
   if(!start||now()<start)return
   // All displays use the same server time, including automatic wins.
   modal.showModal()
   $('skipCredits').textContent=s.local?'Skip credits →':'Skip credits for everyone →'
   const end=()=>{
     stopping=null
     if(modal.open)modal.close()
     if(s.closing||s!==gameDesk.live)return
     if(s.local)cancel()
     else blackout()
     say('Credits finished. Ready for another round.')
     $('launchGame').focus?.({preventScroll:true})
   }
   stopping=playCredits({video,elapsed:()=>now()-start,audible:!s.local,
     retry:$('creditsRetry'),sound:$('creditsSound'),skip:$('skipCredits'),onClose:end})
   s.stops.push(()=>{if(stopping){const stop=stopping;stopping=null;s.closing=true;stop()}})
 }
}

function boot(){
 const credits=setupCredits()
 gameDesk=createSleigh({credits,phones:()=>clients,pins,now,send,api,run,current:t=>task===t,blackout,cancel,say,render,record:recordTest,
    camera:()=>!!stream,ratio:()=>frameWidth()/frameHeight()||16/9,read:last=>{
      if(!frameReady()||last===frameTime())return
      const key=remote?frameTime():(video.getVideoPlaybackQuality?.().totalVideoFrames||frameTime()),w=Math.min(1120,frameWidth())
      if(last===key)return
      const data=grab(w)
      return {data,key,w,h:capture.height}
    }})
 const address=new URL('/join.html',location.origin);address.searchParams.set('room',room);address.searchParams.set('v','33')
 $('room').textContent=room
 $('qr').innerHTML=$('bigqr').innerHTML=qr(address.href)
 $('joinLink').href=address.href
 $('joinLink').textContent='Open the participant page'
 $('bigurl').textContent='Room '+room+' · Use mobile data or Wi-Fi'
 $('copy').onclick=async()=>{
   try {await navigator.clipboard.writeText(address.href);$('copy').textContent='Copied';setTimeout(()=>$('copy').textContent='Copy invite link',1800)}
   catch{prompt('Copy the participant link',address.href)}
 }
 $('qr').onclick=()=>$('invite').showModal()
 $('end').onclick=()=>$('ending').showModal()
 $('confirmEnd').onclick=async()=>{
   cancel()
   try{await api('close');closed=true;sessionStorage.removeItem('al-host');location.replace('/')}
   catch(e){$('ending').close();fail(e)}
 }
 poll()
}
boot()
