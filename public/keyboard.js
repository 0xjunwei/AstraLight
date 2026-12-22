import {defaultPitch,pitches,pitchName,pitchColor,pianoHit} from './piano.js?v=12'

export function createKeyboard({room,pins,trigger,refresh}){
 const $=id=>document.getElementById(id)
 const row=$('keys'),hint=$('keyHint'),edit=$('editNotes')
 const notes=new Map(),lit=new Map(),fingers=new Map(),recent=new Map()
 const storage='al-piano-'+room
 let order=[],phones=[],locked=false,editing=false,lastList='',custom=false,feedback=0
 try{
   const saved=JSON.parse(sessionStorage.getItem(storage))
   if(saved){
     for(const [id,m] of saved.notes)if(Number.isInteger(id)&&pitches.includes(m))notes.set(id,m)
     order=saved.order.filter(id=>notes.has(id));custom=saved.custom
   }
 }catch{}
 const save=()=>{
   try{sessionStorage.setItem(storage,JSON.stringify({notes:[...notes],order,custom}))}catch{}
 }
 const midi=id=>notes.get(id)??60
 const name=id=>pitchName(midi(id))
 const color=id=>pitchColor(midi(id))
 function tune(force=false){
   if(custom&&!force)return
   // Take a snapshot of the order. The pitch travels with its phone afterwards.
   const visible=phones.map(p=>p.id).sort((a,b)=>(pins.get(a)?.x??2)-(pins.get(b)?.x??2)||a-b)
   order=visible.concat(order.filter(id=>!visible.includes(id)))
   order.forEach((id,i)=>notes.set(id,defaultPitch(i)))
   custom=false;save();lastList=''
 }
 $('tuneKeys').onclick=()=>{
   tune(true);refresh()
   message('Tuned left to right. Unmapped phones come last.')
 }
 edit.onclick=()=>{
   editing=!editing;edit.setAttribute('aria-pressed',String(editing))
   edit.textContent=editing?'Done':'Edit notes'
   lastList='';refresh()
 }
 function message(text){
   hint.textContent=text
   feedback=performance.now()+2600
 }
 function play(id){
   const p=phones.find(p=>p.id===id)
   if(!p||locked)return
   const t=performance.now()
   if(t-(recent.get(id)??-Infinity)<65)return
   recent.set(id,t)
   clearTimeout(lit.get(id))
   lit.set(id,setTimeout(()=>{lit.delete(id);refresh()},480))
   refresh()
   const label='Phone #'+id+' · '+name(id)
   function announce(state){
     if(state===-1)message(label+' · Refresh that phone and rejoin for piano.')
     else if(state===0)message(label+' · Tap the phone, then Test sound to enable audio.')
     else message(label)
   }
   announce(p.piano)
   trigger(id,midi(id)).then(r=>{
     if(!r||recent.get(id)!==t)return
     if(!r.ok)message(r.late?'Note missed. Try again.':'Phone #'+id+' is no longer available.')
     else if(r.piano!==p.piano)announce(r.piano)
   }).catch(()=>message('Could not reach phone #'+id+'. Try again.'))
 }
 // Tap or slide across keys. Keyboard and assistive clicks have no pointerdown.
 row.addEventListener('pointerdown',e=>{
   const key=e.target.closest('button[data-phone]')
   if(!key||locked||e.button!==0)return
   row.setPointerCapture(e.pointerId)
   visit(e.pointerId,+key.dataset.phone)
 })
 row.addEventListener('pointermove',e=>{
   if(!fingers.has(e.pointerId))return
   const key=document.elementFromPoint(e.clientX,e.clientY)?.closest('button[data-phone]')
   if(key&&row.contains(key))visit(e.pointerId,+key.dataset.phone)
 })
 function visit(pointer,id){
   if(fingers.get(pointer)===id)return
   fingers.set(pointer,id);play(id)
 }
 const release=e=>fingers.delete(e.pointerId)
 row.addEventListener('lostpointercapture',release)
 window.addEventListener('keydown',e=>{
   if(locked||e.repeat||e.altKey||e.metaKey||e.ctrlKey||e.shiftKey||!/^\d$/.test(e.key)||
     e.target.closest('select,input,textarea,[contenteditable]')||document.querySelector('dialog[open]'))return
   const id=order.filter(n=>phones.some(p=>p.id===n))[(Number(e.key)+9)%10]
   if(id){e.preventDefault();play(id)}
 })
 function build(group){
   row.replaceChildren()
   for(const [i,id] of group.entries()){
     const key=document.createElement('div'),button=document.createElement('button')
     key.className='pianoKey';key.id='key-'+id
     button.type='button';button.dataset.phone=id
     button.innerHTML='<span class="pitch"></span><span class="device">#'+id+'</span>'+(i<10?'<kbd>'+(i+1)%10+'</kbd>':'')
     button.onclick=e=>{if(!e.detail)play(id)}
     key.append(button)
     if(editing){
       const select=document.createElement('select')
       select.setAttribute('aria-label','Note for phone #'+id)
       for(const n of pitches)select.add(new Option(pitchName(n),String(n)))
       select.value=String(midi(id))
       select.onchange=()=>{
         notes.set(id,Number(select.value));custom=true;save();refresh();play(id)
       }
       key.append(select)
     }
     row.append(key)
   }
 }
 function render(clients,disabled,mapping){
   phones=clients;locked=disabled
   if(locked)fingers.clear()
   let changed=false
   for(const {id} of clients)if(!notes.has(id)){
     const assigned=new Set(clients.map(p=>notes.get(p.id)))
     let i=0
     while(i<pitches.length&&assigned.has(defaultPitch(i)))i++
     notes.set(id,defaultPitch(i===pitches.length?order.length:i))
     order.push(id);changed=true
   }
   if(changed)save()
   const byId=new Map(phones.map(p=>[p.id,p]))
   const group=order.filter(id=>byId.has(id))
   const list=group.join(',')+'-'+editing
   if(list!==lastList){lastList=list;build(group)}
   $('keyTools').hidden=!group.length
   $('tuneKeys').disabled=locked||!group.some(id=>pins.has(id))||group.length<2
   edit.disabled=locked
   if(locked||performance.now()>=feedback){
     const text=!group.length?'Join a phone to turn it into a key.':locked?'Piano paused during scans and shows.':
       editing?'Pick a note for each phone to hear it.':mapping?'Click the screen to finish placing its pin.':
       group.some(id=>pins.has(id))?'Click or drag across phones, play the keys below or press the numbered shortcuts.':
       'Play the keys below or use Quick scan to play phones in the room view.'
     if(hint.textContent!==text)hint.textContent=text
   }
   for(const id of group){
     const p=byId.get(id),key=$('key-'+id),button=key.firstElementChild
     const state=p.piano===-1?'Refresh':p.piano===0?'Muted':''
     const label='#'+id+(state?' · '+state:'')
     key.classList.toggle('pressed',lit.has(id))
     key.style.setProperty('--key',color(id))
     button.disabled=locked
     if(editing)key.lastElementChild.disabled=locked
     const note=key.querySelector('.pitch'),device=key.querySelector('.device')
     if(note.textContent!==name(id))note.textContent=name(id)
     if(device.textContent!==label)device.textContent=label
     button.title='Play '+name(id)+' on phone '+label+(pins.has(id)?' · Mapped':' · Not mapped')
     button.setAttribute('aria-label',button.title)
   }
   $('keyScore').hidden=locked||editing||!([60,62,64,67].every((m,i)=>notes.get(group[i])===m))
 }
 function hit(p,area,boxes){
   return pianoHit(p,phones.map(x=>x.id),pins,area.width,area.height,boxes)
 }
 function clear(){
   fingers.clear()
   for(const timer of lit.values())clearTimeout(timer)
   lit.clear();feedback=0
 }
 return {render,tune,hit,play,visit,release,clear,name,color,lit,dragging:id=>fingers.has(id)}
}
