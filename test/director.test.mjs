import test from 'node:test'
import assert from 'node:assert/strict'
import {audience,crowdScore} from '../public/director.js'
import {arrange,scoreShow} from '../public/conduct.js'
import {filmSpeaker,filmRect,filmLength,prepareFilm,playFilm} from '../public/film.js'
import {followEdges} from '../public/edges.js'
import {roomMotion} from '../public/room-motion.js'
import {program,decode} from '../public/sweep.js'
import {relay} from '../worker/relay.ts'
import {createDB} from '../database.mjs'
test('a partial scan keeps all 100 phones in one of three groups, including late joiners',()=>{
 const phones=Array.from({length:100},(_,i)=>({id:i+1}))
 const {groups,known,sorted}=audience(phones,new Map([[100,{x:0,y:.56}],[1,{x:1,y:.78}]]))
 assert.equal(new Set(groups.flat()).size,100)
 assert.deepEqual(groups.map(g=>g.length),[33,34,33])
 assert.equal(known,2);assert.equal(sorted[0].id,100)
 assert.equal(sorted.at(-1).id,1)
 assert.ok(crowdScore(sorted,'reverse')[1][1].at<crowdScore(sorted,'forward')[1][1].at)
})
test('100 isolated clients receive the same scheduled start for three crowd cues and the complete film',async t=>{
 const db=createDB();t.after(()=>db.close())
 async function api(act,fields={}){
   const r=await relay(new Request('https://local.test/api/relay',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({act,...fields})}),db)
   const data=await r.json()
   assert.equal(r.status,200,data.error)
   return data
 }
 const {room,host}=await api('create')
 const members=Array.from({length:100},(_,i)=>({room,token:i.toString(16).padStart(32,'0'),aspect:i%3?480:2200}))
 await Promise.all(members.map(m=>api('join',m)))
 const {phones}=await api('status',{room,host})
 assert.equal(phones.length,100)
 const {sorted}=audience(phones,new Map())
 const {tiles}=arrange(phones,new Map(),'grid','film')
 for(const kind of ['ripple','reverse','forward','film']){
   const cues=kind==='film'?scoreShow(tiles,kind,true,false,{fit:true}):crowdScore(sorted,kind)
   const {start,rev}=await api('paint',{room,host,cues,delay:4600})
   for(const m of members){
     const p=await api('poll',m)
     assert.equal(p.cue.start,start);assert.equal(p.rev,rev)
     assert.equal(p.cue.steps.at(-1).at,kind==='film'?filmLength:10300)
     if(kind==='film'){
       const first=p.cue.steps[0]
       assert.equal(first.scene.fit,true)
       assert.equal(first.scene.x,cues[p.id][0].scene.x)
       assert.ok(first.bells)
     }
   }
 }
})
test('a staggered wall keeps uniform scale and the physical gap, including film captions',()=>{
 const a=filmRect({x:0,y:0,w:.8,h:.45,ratio:1.5,fit:true},1200,450)
 const b=filmRect({x:.1,y:.55,w:.9,h:.45,ratio:1.5,fit:true},1350,450)
 assert.ok(Math.abs(a.width/a.height-16/9)<1e-6)
 assert.equal(a.width,b.width)
 assert.ok(Math.abs(a.left-b.left-150)<.001)
 assert.ok(Math.abs(a.top-b.top-550)<.001)
 assert.ok(a.top>0)
})
test('partial or pinched pink outlines are held, a true full-width return is accepted',()=>{
 const w=640,h=480,raw=new Uint8ClampedArray(w*h*4)
 const screens=[{id:6,aspect:2400,rim:0},{id:7,aspect:2400,rim:1}]
 const pts=screens.map((s,i)=>({x:.5,y:.25+.5*i,w:360/w,h:150/h,roll:0,rim:true}))
 const pins=new Map([[6,pts[0]],[7,pts[1]]])
 const {tiles}=arrange(screens,pins,'auto','fireworks','auto')
 const motion=roomMotion(screens,tiles,pins,'auto','fireworks',async()=>({ok:true}),'auto',true)
 for(const [i,bad] of [{w:216/w},{x:.86},{w:270/w,h:112.5/h}].entries()){
   const {updates}=motion.sample(raw,w,h,500+i*200,screens,{rims:[pts[0],{...pts[1],...bad}]})
   assert.equal(updates.has(7),false)
   assert.equal(pins.get(7).w,360/w)
   assert.ok(motion.held.has(7))
 }
 const {updates}=motion.sample(raw,w,h,1300,screens,{rims:[pts[0],{...pts[1],x:.64}]})
 assert.equal(updates.size,2)
 assert.equal(motion.held.size,0)
 const pink=[255,66,154,255]
 for(let j=285;j<435;j++)for(let k=100;k<316;k++)
   if(Math.min(j-285,434-j,k-100,315-k)<3)raw.set(pink,(j*w+k)*4)
 assert.equal(followEdges(raw,w,h,pins,screens).has(7),false)
})
test('coherent camera drift does not erase small phones in the seven-step crowd scan',()=>{
 const ids=Array.from({length:100},(_,i)=>i+1),w=960,h=540
 const frames=program(ids).map((f,j)=>{
   const data=new Uint8ClampedArray(w*h*4)
   ids.forEach((id,i)=>{
     if(i===7&&j===3)return
     const x=48+i%10*96+(j%2?12:0),y=27+Math.floor(i/10)*54
     const hex=parseInt(f[id].slice(1),16)
     for(let v=y-7;v<y+7;v++)for(let u=x-3;u<x+3;u++)
       data.set([hex>>16,hex>>8&255,hex&255,255],4*(v*w+u))
   })
   return {data,ready:ids}
 })
 const result=decode(ids,frames,w,h)
 assert.equal(result.size,99);assert.equal(result.has(8),false)
 for(const [id,p] of result)assert.equal(Math.round(p.x*w),48+((id-1)%10)*96)
})
test('the lead speaker prioritizes enabled audio, buffered video and stable join order',()=>{
 const phones=[{id:1,filmReady:true,sound:0},{id:7,sound:1},{id:6,sound:1,filmReady:true},{id:3,sound:1,filmReady:true}]
 assert.equal(filmSpeaker(phones),3)
 assert.equal(filmSpeaker(phones.reverse()),3)
 assert.equal(filmSpeaker(phones.filter(p=>p.id===1||p.id===7)),7)
})
test('a movie keeps its native clock while the network clock jitters and the phone rotates',async t=>{
 const old=globalThis.window
 t.after(()=>{globalThis.window=old})
 globalThis.window=new EventTarget()
 let time=0,plays=0,position=0,seeks=0
 const video=Object.assign(new EventTarget(),{
   dataset:{src:'data:video/mp4;base64,AAAA'},parentElement:{clientWidth:950,clientHeight:400},
   style:{},readyState:0,pause(){},removeAttribute(){},
   async play(){plays++},load(){this.readyState=4;this.dispatchEvent(new Event('loadedmetadata'))}
 })
 Object.defineProperty(video,'currentTime',{get:()=>position,set:v=>{seeks++;position=v}})
 Object.defineProperty(video,'playbackRate',{set:()=>assert.fail('unexpected tempo change')})
 const item=prepareFilm(video)
 const scene={x:0,y:0,w:1,h:1,fit:true,ratio:16/9}
 const end=playFilm(video,scene,()=>time,()=>true,null)
 await new Promise(r=>setTimeout(r,50))
 assert.equal(item.ready,true)
 assert.equal(video.muted,false)
 for(let i=0;i<5;i++){
   position=i*3;time=position*1000+450
   window.dispatchEvent(new Event('resize'))
   await new Promise(r=>setTimeout(r,145))
 }
 assert.equal(plays,1);assert.equal(seeks,0)
 end();assert.equal(video.hidden,true)
 time=7000
 const replay=playFilm(video,scene,()=>time,()=>false,null)
 assert.equal(position,7);assert.equal(video.muted,true)
 replay();item.dispose()
})
