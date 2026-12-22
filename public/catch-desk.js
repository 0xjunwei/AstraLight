import {projectPip} from './pip-map.js?v=33'
import {catchPlan,stagePicker,canDrop,isFlying,idleGame,newerGame,houseTracker,houseCentre,stageGeometry,visitRoute} from './catch-plan.js?v=32'
import {detectHouses,detectPip} from './house.js?v=31'
import {playChase,pursuitStart,pursue,catchGuard,pipTrack,pipCentre} from './chase.js?v=33'
import {playCatch} from './catch-play.js?v=31'

const $=id=>document.getElementById(id)
const label=(el,msg)=>{if(el.textContent!==msg)el.textContent=msg}
const count=(n,word)=>n+' '+word+(n===1?'':'s')
const tag=id=>'#'+id
export function createSleigh({credits,phones,pins,now,camera,ratio,read,send,api,run,current,blackout,cancel,say,render,record}){
 let session=null,listKey='',homesKey=''
 const players=()=>phones().filter(p=>p.catchReady)
 const picker=stagePicker()
 const order=()=>picker.order(players(),pins)
 const houses=s=>s.local?[1]:players().filter(p=>!s.stage.includes(p.id)).map(p=>p.id)
 function editRoles(){
   const group=players(),ids=order()
   const chasing=$('showKind').value==='chase'
   const key=JSON.stringify([chasing,ids,group.map(p=>p.id)])
   if(key===listKey)return
   listKey=key
   $('roles').replaceChildren()
   for(const {id} of group){
     const b=document.createElement('button')
     const i=ids.indexOf(id)
     b.setAttribute('aria-pressed',String(i>=0))
     b.textContent=tag(id)+(i>=0?' · Stage '+(i+1):chasing?' · Pip':' · House')
     b.disabled=i<0&&ids.length>=6
     b.title=i<0?'Add to the right of the stage':chasing?'Make this device Pip':'Turn this screen into a house'
     b.onclick=()=>{
       picker.toggle(id,players(),pins)
       render()
     }
     $('roles').append(b)
   }
 }
 const modes=['catch','chase','santa','film']
 function setup(busy,cue){
   const s=session,kind=$('showKind').value
   const chase=kind==='chase'
   const timed=kind==='santa'||kind==='film',movie=kind==='film'
   const open=!!s||modes.includes(kind)&&(!busy||timed&&cue===kind)
   $('gamePanel').hidden=!open
   $('sleighButton').disabled=busy&&!open
   $('cue-catch').disabled=busy
   // Reconcile disconnected devices even while a different show is active.
   const ids=order()
   if(!open)return
   for(const key of modes){
     const button=$('mode-'+key)
     button.disabled=busy
     button.setAttribute('aria-pressed',String(key===kind))
   }
   $('gameBody').hidden=$('gifts').hidden=timed
   $('timedDemo').hidden=!timed
   label($('demoTitle'),chase?'Present chase':movie?'Tibo, Please!':'Classic sleigh')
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
   $('entryRoute').hidden=chase
   $('includeHost').hidden=!chase
   $('chaseSpeedLabel').hidden=!chase
   $('reverseLabel').hidden=!chase||!!s?.local
   label($('roleHelp'),chase?'Phones start as Pip. Tap a device to switch roles. Select laptops from left to right.':'Phones start as House, even sideways. Tap a device to switch between House and Stage.')
   label($('launchGame'),chase?'Start chase':'Start game')
   if(!s)$('houseEdge').disabled=false
   $('cast').hidden=$('launchGame').hidden=$('practice').hidden=!!s
   $('visits').hidden=$('stopGame').hidden=$('openStage').hidden=!s
   $('pipTools').hidden=!s?.chase||s.local||!!s.game.chase?.finish
   $('autoLabel').hidden=chase||!camera()||!!s?.local
   $('monitor').classList.toggle('gameRunning',!!s)
   if(s)return
   $('recall').hidden=$('deliver').hidden=true
   const live=players()
   const old=phones().filter(p=>!p.verticalReady)
   editRoles()
   $('autoStage').hidden=!live.length
   $('launchGame').disabled=!live.length
   if(chase){
     const missing=phones().filter(p=>!p.chaseReady)
     const n=live.length-ids.length,include=$('leftStage').checked
     const issue=missing.length?'Refresh '+missing.map(p=>tag(p.id)).join(', ')+' and rejoin on Display 33.':
       n!==1?'Choose exactly one phone as Pip. Tap a device to switch its role.':
       include&&ids.length>=6?'Use at most six stage displays.':
       !camera()?'Start the camera before launching a live chase.':''
     $('launchGame').disabled=!!issue
     label($('route'),[...(include?['Conductor']:[]),...ids.map(tag)].join(' → ')+(n?' · '+n+' as Pip':'')||'Waiting for players')
     label($('gameHelp'),issue||'Start the chase and align any unscanned laptops before switching to Stage view.')
     label($('gifts'),'Dodge Santa')
     return
   }
   label($('gifts'),'0 gifts')
   label($('route'),(ids.length?ids.map(tag).join(' → '):'Conductor stage')+'  ·  '+count(live.length-ids.length,'house'))
   label($('gameHelp'),old.length?'Refresh '+old.slice(0,5).map(p=>tag(p.id)).join(', ')+' and rejoin on Display 33.':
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
   const msg=g.creditsAt?'Credits starting on every screen.':s.error&&s.error.until>t?s.error.message:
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
   const help=!s.local&&stale.length?'For vertical flights, refresh '+stale.slice(0,6).map(p=>tag(p.id)).join(', ')+' on Display 33.':
     missing.length?'Reconnect stage '+missing.map(tag).join(', ')+' or restart with the remaining screens.':
     disconnected?'The phone can rejoin with the same tab and room code.':
     ready?(s.local?'Click Drop gift in the scene.':'Only the chosen house gets the gift. Use Drop gift here as a backup.'):
     s.local?'Click the house to call Santa again after he returns. End & play credits finishes the game.':
     s.auto?'Keep the house in view for another visit. Choose End & play credits to finish.':
     'Choose any house again after Santa returns. End & play credits finishes the game.'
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
   if(s.game.creditsAt||!isFlying(s.game,now())||!houses(s).includes(id))return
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
 function chaseFrame(s,at){
   s.fresh=s.local
   if(s.local){
     const t=Math.max(0,Math.min(6.4,(at-s.start)/1000))
     return s.aim||{x:.53+.34*Math.cos(t*1.38),y:.42+.24*Math.sin(t*2.1)}
   }
   const runner=players().find(p=>p.id===s.thief)
   const f=runner&&camera()&&read(s.frame)
   if(f){
     s.frame=f.key
     const prior=at-s.seen<300?s.lastHit:null
     const hit=detectPip(f.data,f.w,f.h,s.thief,false,prior).get(s.thief)
     const pt=s.observe(hit,at)
     if(!pt){
       s.guard.reset()
       // Brief glare: hold the last marker without moving or authorizing a catch.
       if(s.point&&!s.align&&at-s.seen<205)return undefined
       s.point=null;s.found.clear();return null
     }
     s.lastHit=pt
     s.found.set(s.thief,pt)
     s.point=pipCentre(pt,runner.aspect,f.w/f.h)
     s.seen=at
     if(s.align)return null
     s.target=projectPip(s.point,s.geometry,s.bounds,$('reverseChase').checked)
     s.fresh=true
     return s.target
   }
   // No new camera frame yet. Keep the marker in place, never advance
   // Santa on the strength of an old measurement.
   if(runner&&camera()&&s.point&&!s.align&&at-s.seen<240)return undefined
   if(!runner||!camera()||at-s.seen>=240){s.point=null;s.found.clear()}
   return null
 }
 $('alignPip').onclick=()=>{
   const s=session
   if(!s?.chase||s.local||s.game.chase.finish)return
   if(!s.align){
     s.align='left'
     s.guard.reset()
     $('resetPip').hidden=false
     label($('alignPip'),'Set top left')
     return
   }
   if(!s.point||now()-s.seen>240)return
   if(s.align==='left'){
     s.first=s.point;s.align='right'
     label($('alignPip'),'Set bottom right')
   }else{
     const a=s.first,b=s.point
     if(Math.abs(b.x-a.x)<.1||b.y-a.y<.05){s.tooClose=true;return}
     s.bounds={a,b};s.align=null;s.tooClose=false;s.guard.reset()
     label($('resetPip'),'Reset alignment')
     $('reverseChase').checked=false
     label($('alignPip'),'Align screens')
   }
 }
 $('resetPip').onclick=()=>{
   if(!session)return
   session.bounds=session.align=null;session.tooClose=false;session.guard?.reset()
   $('resetPip').hidden=true;label($('resetPip'),'Reset alignment');label($('alignPip'),'Align screens')
 }
 async function chaseLoop(s){
   let state=pursuitStart(),last=s.start,age=0,sending=false,lastSent=0,started=false
   s.observe=pipTrack();s.guard=catchGuard()
   $('resetPip').hidden=true;label($('resetPip'),'Reset alignment');label($('alignPip'),'Align screens')
   if(!s.local&&!s.geometry.measured&&s.tiles.length>1){
     $('alignPip').onclick()
     label($('resetPip'),'Use full camera')
   }
   const runway=$('runway')
   const steer=e=>{
     if(!s.local)return
     const r=runway.getBoundingClientRect()
     s.aim={x:Math.min(.96,Math.max(.04,(e.clientX-r.left)/r.width)),y:Math.min(.8,Math.max(.17,(e.clientY-r.top)/r.height))}
   }
   if(s.local){
     runway.onpointerdown=steer
     runway.onpointermove=e=>{if(e.buttons)steer(e)}
     s.stops.push(()=>{runway.onpointerdown=runway.onpointermove=null})
   }
   $('nextHouse').hidden=$('deliver').hidden=$('recall').hidden=true
   $('homes').replaceChildren()
   while(session===s&&current(s.t)){
     credits(s)
     if(s.game.creditsAt&&now()>=s.game.creditsAt){await new Promise(r=>setTimeout(r,200));continue}
     const at=now(),done=s.game.chase?.finish
     if(!done&&!s.game.creditsAt&&at>=s.start){
       const target=chaseFrame(s,at)
       if(target!==undefined){
         const dt=Math.min(.24,Math.max(0,(at-last)/1000));last=at
         if(target&&!started){
           state.x=target.x<.5?.88:.12
           started=true
         }
         if(target)age+=dt
         state=pursue(state,target,dt,age,s.ratio,Number($('chaseSpeed').value)||1)
         if(!s.local){
           const tile=s.tiles.find(({scene:t})=>state.u>=t.x-1e-7&&state.u<=t.x+t.w+1e-7&&
             state.v>=t.y-1e-7&&state.v<=t.y+t.h+1e-7)
           const confirmed=s.guard.observe(state,target,tile?.id,tile?.id===0?s.drawn:s.contact,
             at,s.ratio,s.lastHit?.lights||0)
           if(state.lock===1&&!confirmed)state.lock=target?.canCatch ? .99 : .92
         }
         s.localPose={...state,at}
       }
       if(s.local){
         s.game.chase={...state,at,finish:state.lock>=1?at+800:0}
         if(s.game.chase.finish)s.game.creditsAt=s.game.chase.finish+900
       }else if(!sending&&target!==undefined&&(at-lastSent>=55||state.lock===1||(!state.live&&s.wasLive))){
         s.wasLive=state.live
         sending=true;lastSent=at
         api('pursuit',{...state,rev:s.rev,finish:state.lock===1}).then(r=>{
           if(r.ok&&session===s){s.contact=r.contact;s.game=newerGame(s.game,r.game)}
         }).catch(()=>{}).finally(()=>{sending=false})
       }
     }
     if(!s.local){
       $('alignPip').disabled=!!s.align&&!s.point
       label($('pipStatus'),s.align?(s.align==='left'?'Hold Pip at the top left of the first laptop.':s.tooClose?'Move farther down and across.':'Hold Pip at the bottom right of the last laptop.'):
         !state.live?'Waiting for Pip':!s.target?.canCatch?'Move Pip over a screen':(s.bounds?'Aligned':s.geometry.measured?'Using scan':'Camera view')+' · '+Math.round(state.u*100)+'% across')
     }
     const percent=Math.round(100*state.lock)+'%'
     const status=done?(at<done?'Entering phone…':'Present rescued!'):at<s.start?'Get ready…':
       s.align?'Align on desk':!s.local&&state.live&&!s.target?.canCatch?'Move Pip over a screen':!state.live?'Show Pip to the camera':state.lock?'Catching Pip · '+percent:'Chasing Pip'
     label($('gifts'),status);label($('stageScore'),status)
     label($('gameLine'),s.game.creditsAt?'Santa wins! Credits starting on every screen.':s.local?'Drag on the sky to dodge Santa, or watch the rehearsal.':
       s.align?'Keep the five lights facing the camera while you set both corners.':state.live?'Dodge Santa! He must reach the star on your phone to enter.':'Face phone '+tag(s.thief)+' toward the camera, with all five lights in view.')
     label($('gameHelp'),done?'The credits will play automatically.':s.local?'Try Stage view for a larger rehearsal.':
       'Move the phone across the laptops. If the camera loses the lights, the chase pauses.')
     if(!s.local&&camera()&&at-s.lastFrame>=80){s.lastFrame=at;render()}
     await new Promise(r=>setTimeout(r,s.game.creditsAt?35:s.local?22:17))
   }
 }
 function begin(local=false){
   const chase=$('showKind').value==='chase',include=chase&&!local&&$('leftStage').checked
   if(chase&&!local&&$('launchGame').disabled){say($('gameHelp').textContent);return}
   const stage=local?[]:order()
   if(!local&&!players().length){say('Join on Display 33, or choose Try solo.');return}
   const roster=players(),thief=local?1:roster.find(p=>!stage.includes(p.id))?.id
   const all=include?[{id:0,aspect:Math.round(1000*innerWidth/innerHeight),catchReady:true},...roster]:roster
   const cues=local?{}:catchPlan(all,pins,include?[0,...stage]:stage,$('bellsOn').checked)
   const hostView=cues[0]?.[0].scene
   delete cues[0]
   if(chase)for(const steps of Object.values(cues))steps[0].scene.chase=true
   run(async t=>{
     say(chase?'Preparing Present chase…':'Preparing Classic sleigh…')
     const reply=local?{start:now(),rev:-1}:await send(cues,1550)
     if(!current(t))return
     const s=session={t,stage,local,cues,centres:new Map(),...reply,game:idleGame(),found:new Map(),tracker:houseTracker(),
       lastFrame:0,retry:0,queue:[],pending:false,auto:!local&&!!camera()&&$('autoVisit').checked,stops:[]}
     homesKey=''
     const show=local||!camera()||!stage.length||include
     const play=chase?playChase:playCatch
     if(chase){
       s.chase=true;s.thief=thief;s.game.chase=pursuitStart()
       s.ratio=hostView?.ratio||cues[stage[0]]?.[0].scene.ratio||1.8
       s.tiles=stage.map(id=>({id,scene:cues[id][0].scene}))
       if(include||!stage.length)s.tiles.unshift({id:0,scene:hostView||{x:0,y:0,w:1,h:1}})
       s.geometry=stageGeometry(stage,pins,cues,ratio())
       if(include&&s.geometry.measured){
         const [first,second]=s.geometry.screens
         const w=first.w*hostView.w/first.span
         const gap=second?Math.max(0,Math.abs(second.x-first.x)-(first.w+second.w)/2):0
         s.geometry.screens.unshift({...first,start:0,span:hostView.w,top:hostView.y,height:hostView.h,
           x:first.x+(second&&second.x<first.x?1:-1)*((first.w+w)/2+gap),w})
       }
     }
     $('village').hidden=!show
     $('playHouse').hidden=!local
     soloLayout()
     const options={start:s.start,now,game:()=>s.chase&&!s.local&&s.localPose&&!s.game.chase.finish?
       {...s.game,chase:s.localPose}:s.game}
     s.mirror=()=>play({...options,onContact:p=>{s.drawn=p},canvas:$('runway'),id:0,scene:hostView||{role:'stage',x:0,y:0,w:1,h:1,fitStage:true}})
     if(show){
       s.stops.push(s.mirror())
       if(local){
         if(!chase)$('playHouse').onclick=e=>{if(!e.target.closest('button'))visit(s,1)}
         s.stops.push(play({...options,canvas:$('modelHouse'),id:1,scene:{role:'house'},preview:true,
           button:$('modelTap'),tap:visitAt=>command(s,'release',{visitAt})}))
       }
     }
     render()
     if(chase)return chaseLoop(s)
     controls(s)
     $('stage').scrollIntoView?.({block:'nearest'})
     let lastEvent=''
     while(current(t)&&session===s){
       credits(s)
       if(s.game.creditsAt&&now()>=s.game.creditsAt){await new Promise(r=>setTimeout(r,200));continue}
       if(!local&&!s.game.creditsAt)try{scan(s)}catch{ s.auto=false }
       controls(s)
       if(!local&&camera()){
         const g=s.game,key=[g.visitAt,canDrop(g,now()),g.releaseAt,isFlying(g,now())].join('-')
         if(lastEvent!==key&&now()>=s.start){
           record('Classic sleigh',$('gameLine').textContent,!lastEvent)
           lastEvent=key
         }
         render()
       }
       await new Promise(r=>setTimeout(r,s.game.creditsAt?40:s.auto?150:210))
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
   const edge=session?.local&&!session.chase?$('houseEdge').value:''
   $('village').dataset.house=edge||'auto'
 }
 $('houseEdge').onchange=soloLayout
 $('leftStage').onchange=render
 $('autoStage').onclick=()=>{picker.reset();listKey='';render()}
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
