import {catchPlan,defaultStage,canDrop,isFlying,idleGame,newerGame,houseTracker,houseCentre,stageGeometry,visitRoute} from './catch-plan.js?v=27'
import {detectHouses} from './house.js?v=25'
import {playCatch} from './catch-play.js?v=27'

const $=id=>document.getElementById(id)
const label=(el,msg)=>{if(el.textContent!==msg)el.textContent=msg}
const count=(n,word)=>n+' '+word+(n===1?'':'s')
const tag=id=>'#'+id
export function createSleigh({phones,pins,now,camera,ratio,read,send,api,run,current,blackout,cancel,say,render,record}){
 let session=null,manual=null,listKey='',homesKey=''
 const players=()=>phones().filter(p=>p.catchReady)
 const order=()=>manual===null?defaultStage(players(),pins):manual.filter(id=>players().some(p=>p.id===id))
 const houses=s=>s.local?[1]:players().filter(p=>!s.stage.includes(p.id)).map(p=>p.id)
 function editRoles(){
   const group=players(),ids=order()
   const key=JSON.stringify([ids,group.map(p=>p.id)])
   if(key===listKey)return
   listKey=key
   $('roles').replaceChildren()
   for(const {id} of group){
     const b=document.createElement('button')
     const i=ids.indexOf(id)
     b.setAttribute('aria-pressed',String(i>=0))
     b.textContent=tag(id)+(i>=0?' · Stage '+(i+1):' · House')
     b.disabled=i<0&&ids.length>=6
     b.title=i<0?'Add to the right of the stage':'Turn this screen into a house'
     b.onclick=()=>{
       const active=order()
       manual=active.includes(id)?active.filter(n=>n!==id):[...active,id]
       render()
     }
     $('roles').append(b)
   }
 }
 const modes=['catch','santa','film']
 function setup(busy,cue){
   const s=session,kind=$('showKind').value
   const timed=kind==='santa'||kind==='film',movie=kind==='film'
   const open=!!s||modes.includes(kind)&&(!busy||timed&&cue===kind)
   $('gamePanel').hidden=!open
   $('sleighButton').disabled=busy&&!open
   $('cue-catch').disabled=busy
   if(!open)return
   for(const key of modes){
     const button=$('mode-'+key)
     button.disabled=busy
     button.setAttribute('aria-pressed',String(key===kind))
   }
   $('gameBody').hidden=$('gifts').hidden=timed
   $('timedDemo').hidden=!timed
   label($('demoTitle'),movie?'Tibo, Please!':'Classic sleigh')
   label($('demoType'),movie?'Music video':timed?'Original animation':'Interactive game')
   if(timed){
     const n=phones().length, media=movie?'video':'flight'
     $('timedPlay').hidden=$('timedPreview').hidden=busy
     $('timedPlay').disabled=!n
     $('timedStop').hidden=!busy
     label($('timedPlay'),'Play '+media)
     label($('timedPreview'),'Preview '+media)
     label($('timedHelp'),movie?'The 30-second MP4 plays across all screens with its original soundtrack.':
       'The original 16-second sleigh flies across every screen. No houses or taps needed.')
     const detail=movie?phones().filter(p=>p.filmReady).length+' / '+n+' video ready':
       phones().every(p=>pins.has(p.id))?'Camera order':'Join order · Quick scan to map'
     label($('timedStatus'),busy?$('hint').textContent:!n?'Silent preview on this laptop':detail)
     return
   }
   if(!s)$('houseEdge').disabled=false
   $('cast').hidden=$('launchGame').hidden=$('practice').hidden=!!s
   $('visits').hidden=$('stopGame').hidden=$('openStage').hidden=!s
   $('autoLabel').hidden=!camera()||!!s?.local
   $('monitor').classList.toggle('gameRunning',!!s)
   if(s)return
   $('recall').hidden=$('deliver').hidden=true
   const ids=order(),live=players()
   const old=phones().filter(p=>!p.verticalReady)
   editRoles()
   $('autoStage').hidden=!live.length
   $('launchGame').disabled=!live.length
   label($('route'),(ids.length?ids.map(tag).join(' → '):'Conductor stage')+'  ·  '+count(live.length-ids.length,'house'))
   label($('gameHelp'),old.length?'Refresh '+old.slice(0,5).map(p=>tag(p.id)).join(', ')+' and rejoin on Display 27.':
    !live.length?'Join a phone, or try both sides here with Try solo.':
    ids.length===live.length?'Join a phone during the game or switch a screen above to House.':
    camera()?'Quick scan maps laptop edges for automatic flights above, below or beside the stage.':
    'Start the camera for automatic visits or choose a house position and send Santa manually.')
 }
 function controls(s){
   const g=s.game,t=now(),free=isFlying(g,t),ready=canDrop(g,t),ids=houses(s)
   const where=s.local?'the house':'house '+tag(g.target)
   const active=!free&&!g.releaseAt
   $('houseEdge').disabled=!free||!!s.pending
   const edge=g.portal?.edge||(g.side===-1?'left':'right')
   const disconnected=active&&!ids.includes(g.target)
   const missing=s.stage.filter(id=>!players().some(p=>p.id===id))
   const msg=s.error&&s.error.until>t?s.error.message:
     t<s.start?'Get ready for takeoff…':
     disconnected?'House '+tag(g.target)+' disconnected. Call Santa back or let it rejoin.':
     ready?'Santa is at '+where+' · Tap the house to drop a gift':
     active?'Santa is flying to '+where+' · '+edge+' edge':
     !free?(g.recalled?'Santa is returning':'Gift delivered! Santa is returning to the stage.'):
     !ids.length?'Santa is circling · Join a phone to add a house':
     s.local?'Santa is circling · Click the house to call him':
     s.auto?'Santa is circling · Show a house to the camera':'Santa is circling · Pick a house to visit'
   // The detected list can change while the current house keeps Santa.
   // Never use the waiting list to alter an ongoing visit.
   const waitingIds=s.auto?s.queue.filter(id=>ids.includes(id)&&(!active||g.target!==id)):[]
   const queueNote=!free&&waitingIds.length?' · '+waitingIds.length+' waiting':''
   label($('gameLine'),msg+queueNote)
   label($('gifts'),count(g.score,'gift'))
   const waiting=s.local?'Tap the house':(ready?'Tap house ':'Visiting house ')+tag(g.target)
   label($('stageScore'),count(g.score,'gift')+(active?'  ·  '+waiting:!free?'  ·  Returning':''))
   s.next=waitingIds[0]||(ids.length?ids[g.score%ids.length]:0)
   $('nextHouse').hidden=!free||!s.next
   $('nextHouse').disabled=!!s.pending
   label($('nextHouse'),s.local?'Call Santa':'Visit '+tag(s.next))
   const stale=players().filter(p=>!p.verticalReady)
   const help=!s.local&&stale.length?'For vertical flights, refresh '+stale.slice(0,6).map(p=>tag(p.id)).join(', ')+' on Display 27.':
     missing.length?'Reconnect stage '+missing.map(tag).join(', ')+' or restart with the remaining screens.':
     disconnected?'The phone can rejoin with the same tab and room code.':
     ready?(s.local?'Click Drop gift in the scene.':'Only the chosen house gets the gift. Use Drop gift here as a backup.'):
     s.local?'Silent rehearsal · Click the house, then tap Santa. Play again as often as you like.':
     s.auto?'Face the coloured windows toward the camera. Once the house is back, lower it for 2 seconds and raise it to play again.':
     'Choose a house here, then tap its display when Santa arrives.'
   label($('gameHelp'),help)
   if($('hint').textContent!==msg)say(msg)
   $('deliver').hidden=!ready||disconnected
   $('recall').hidden=!active||s.local
   $('deliver').disabled=$('recall').disabled=!!s.pending||!ready
   const key=JSON.stringify([ids,free,active?g.target:0,!!s.pending,[...s.found.keys()]])
   if(homesKey===key)return
   homesKey=key
   $('homes').replaceChildren()
   for(const id of ids){
     const b=document.createElement('button')
     b.classList.toggle('found',s.found.has(id));b.classList.toggle('visiting',active&&g.target===id)
     b.textContent=s.local?'Call Santa':(s.found.has(id)?'✓ ':'')+'House '+tag(id)
     b.disabled=!free||!!s.pending
     b.onclick=()=>visit(s,id)
     $('homes').append(b)
   }
 }
 function geometry(s){
   return stageGeometry(s.stage,pins,s.cues,ratio())
 }
 async function command(s,act,fields){
   if(s!==session||s.pending||!current(s.t))return false
   s.pending=true
   try{
     if(s.local){
       if(act==='visit')s.game={...idleGame(),...fields,target:1,visitAt:now()+250,score:s.game.score}
       else if(canDrop(s.game,now()))s.game={...s.game,score:s.game.score+1,releaseAt:now()+650}
       return true
     }
     const res=await api(act,{rev:s.rev,...fields})
     if(s!==session||!current(s.t))return false
     if(!res.ok)throw Error('No change. Check the house and try again.')
     s.game=newerGame(s.game,res.game)
     s.error=null
     return true
   }catch(e){
     s.error={until:now()+2200,message:e.message||'Could not reach the room. Try again.'}
     return false
   }finally{s.pending=false}
 }
 async function visit(s,id,route){
   if(!isFlying(s.game,now())||!houses(s).includes(id))return
   const pt=s.local?null:s.centres.get(id)||pins.get(id)
   const {side,portal,seam}=route||visitRoute(pt,geometry(s),$('houseEdge').value)
   const vertical=s.local||players().filter(p=>s.stage.includes(p.id)||p.id===id).every(p=>p.verticalReady)
   if(await command(s,'visit',{id,side,...(vertical?{portal,seam}:{})})){
     s.tracker.mark(id,now())
   }
 }
 function scan(s){
   const ids=houses(s),at=now()
   s.auto=!s.local&&!!camera()&&$('autoVisit').checked
   if(!s.auto||!ids.length){s.found.clear();s.centres.clear();s.queue=[];return}
   const f=read(s.frame)
   if(!f){
     if(at-s.lastFrame>1500){s.found.clear();s.centres.clear();s.queue=[]}
     return
   }
   s.frame=f.key;s.lastFrame=at
   s.found=detectHouses(f.data,f.w,f.h,ids)
   const aspects=new Map(players().map(p=>[p.id,p.aspect]))
   s.centres=new Map([...s.found].map(([id,p])=>[id,houseCentre(p,aspects.get(id),f.w/f.h)]))
   const candidates=s.tracker.observe(s.centres,at,geometry(s),s.game,$('houseEdge').value)
   s.queue=candidates.map(p=>p.id)
   const first=candidates[0]
   const houseVisible=!s.game.releaseAt||at>=s.game.releaseAt+6100
   if(first&&houseVisible&&at-s.start>2900&&isFlying(s.game,at)&&!s.pending&&at>s.retry){
     s.retry=at+1350
     visit(s,first.id,first)
   }
 }
 function begin(local=false){
   const stage=local?[]:order()
   if(!local&&!players().length){say('Join on Display 27, or choose Try solo.');return}
   const cues=local?{}:catchPlan(players(),pins,stage,$('bellsOn').checked)
   run(async t=>{
     say('Preparing Classic sleigh…')
     const reply=local?{start:now(),rev:-1}:await send(cues,1550)
     if(!current(t))return
     const s=session={t,stage,local,cues,centres:new Map(),...reply,game:idleGame(),found:new Map(),tracker:houseTracker(),
       lastFrame:0,retry:0,queue:[],pending:false,auto:!local&&!!camera()&&$('autoVisit').checked,stops:[]}
     homesKey=''
     const show=local||!camera()||!stage.length
     $('village').hidden=!show
     $('playHouse').hidden=!local
     soloLayout()
     const options={start:s.start,now,game:()=>s.game}
     s.mirror=()=>playCatch({...options,canvas:$('runway'),id:0,scene:{role:'stage',x:0,y:0,w:1,h:1,fitStage:true}})
     if(show){
       s.stops.push(s.mirror())
       if(local){
         $('playHouse').onclick=e=>{if(!e.target.closest('button'))visit(s,1)}
         s.stops.push(playCatch({...options,canvas:$('modelHouse'),id:1,scene:{role:'house'},preview:true,
           button:$('modelTap'),tap:visitAt=>command(s,'release',{visitAt})}))
       }
     }
     render();controls(s)
     $('stage').scrollIntoView?.({block:'nearest'})
     let lastEvent=''
     while(current(t)&&session===s){
       if(!local)try{scan(s)}catch{ s.auto=false }
       controls(s)
       if(!local&&camera()){
         const g=s.game,key=[g.visitAt,canDrop(g,now()),g.releaseAt,isFlying(g,now())].join('-')
         if(lastEvent!==key&&now()>=s.start){
           record('Classic sleigh',$('gameLine').textContent,!lastEvent)
           lastEvent=key
         }
         render()
       }
       await new Promise(r=>setTimeout(r,s.auto?150:210))
     }
   },local)
 }
 // Keep the live camera running behind the projection. Exiting the
 // stage view returns to the same delivery, even on a single laptop.
 function project(open){
   const s=session
   if(!s)return
   if(open&&$('village').hidden){
     $('village').hidden=false
     s.projection=s.mirror()
   }else if(!open&&s.projection){
     s.projection();s.projection=null
     $('village').hidden=true
   }
   $('stageHud').hidden=!open
   $('stage').classList.toggle('spotlight',open)
   if(open)$('backToDesk').focus?.({preventScroll:true})
 }
 $('openStage').onclick=()=>project(true)
 $('backToDesk').onclick=()=>{project(false);$('openStage').focus?.()}
 $('nextHouse').onclick=()=>{if(session?.next)visit(session,session.next)}
 function end(){
   if(!session)return
   project(false)
   session.stops.forEach(stop=>stop())
   $('playHouse').onclick=null
   $('village').hidden=true
   $('monitor').classList.remove('gameRunning')
   session=null
 }
 function select(kind='catch'){
   if(!session&&$('showKind').value!==kind){
     $('showKind').value=kind
     $('showKind').onchange()
   }
   $('gamePanel').scrollIntoView?.({block:'nearest'})
 }
 function soloLayout(){
   const edge=session?.local?$('houseEdge').value:''
   $('village').dataset.house=edge||'auto'
 }
 $('houseEdge').onchange=soloLayout
 $('autoStage').onclick=()=>{manual=null;listKey='';render()}
 for(const kind of modes)$('mode-'+kind).onclick=()=>select(kind)
 $('sleighButton').onclick=()=>select(modes.includes($('showKind').value)?$('showKind').value:'catch')
 $('cue-catch').onclick=()=>{select();begin(!players().length)}
 $('launchGame').onclick=()=>begin(false)
 $('practice').onclick=()=>begin(true)
 $('stopGame').onclick=()=>{
   if(session?.local){cancel();say('Rehearsal stopped.')}else blackout()
 }
 $('deliver').onclick=()=>{if(session&&canDrop(session.game,now()))command(session,'release',{visitAt:session.game.visitAt})}
 $('recall').onclick=()=>{if(session)command(session,'recall',{visitAt:session.game.visitAt})}
 return {begin,setup,end,get live(){return session},update(reply){
   if(session&&!session.local&&reply.rev===session.rev)session.game=newerGame(session.game,reply.game)
 }}
}
