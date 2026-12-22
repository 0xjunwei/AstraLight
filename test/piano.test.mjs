import {test} from 'node:test'
import assert from 'node:assert/strict'
import {setTimeout as wait} from 'node:timers/promises'
import {pianoHit,pitchName,defaultPitch,noteInbox,chime} from '../public/piano.js'
import {roomReference} from '../public/stability.js'
import {roomMotion} from '../public/room-motion.js'
import {detectBeacons} from '../public/beacons.js'
import {arrange} from '../public/conduct.js'

test('the entire phone is playable and nearest mapped screen wins',()=>{
 const pins=new Map([[4,{x:.25,y:.5,w:.2,h:.45}],[1,{x:.4,y:.5,w:.2,h:.45}],[5,{x:.85,y:.5}]])
 const hit=(x,y)=>pianoHit({x,y},[4,1,5],pins,1000,600)
 assert.equal(hit(.17,.31),4)
 assert.equal(hit(.344,.5),1)
 assert.equal(hit(.85,.51),5)
 assert.equal(hit(.6,.6),null)
 assert.deepEqual([0,1,2,3].map(i=>pitchName(defaultPitch(i))),['C4','D4','E4','G4'])
})
test('overlapping replies play each new note once and stop cancels a queued strike',async()=>{
 const played=[],inbox=noteInbox(m=>played.push(m))
 const notes=[60,62].map((midi,i)=>({at:5000+80*i,rev:1,key:String(i),midi}))
 inbox.receive(notes,1,5200);inbox.receive(notes,1,5230)
 await wait(145)
 assert.deepEqual(played,[60,62])
 inbox.receive([{...notes[0],key:'3'}],1,5300)
 inbox.stop()
 await wait(100)
 assert.deepEqual(played,[60,62])
})
test('the instrument sounds the selected pitch',()=>{
 const freqs=[],ctx={currentTime:0,createOscillator(){
   const osc={frequency:{},start:()=>freqs.push(osc.frequency.value),stop(){},connect(){}}
   return osc
 },createGain(){return {connect(){},gain:{setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){},cancelScheduledValues(){},setTargetAtTime(){}}}}}
 chime(ctx,69)()
 assert.equal(freqs[0],440)
})
function pattern(dx=0,dy=0){
 const pixels=new Uint8ClampedArray(408*240*4)
 for(let y=0;y<240;y++)for(let x=0;x<408;x++){
   const u=Math.floor((x-dx)/2),v=Math.floor((y-dy)/2)
   const c=Math.floor((1+Math.sin(u*13.7+v*v+u*v*1.4))*120)
   pixels.set([c,c,c,255],(y*408+x)*4)
 }
 return pixels
}
test('a small camera shift is measured from the background',()=>{
 const estimate=roomReference()
 const boxes=new Map([[1,{x:.5,y:.5,w:.1,h:.2}]])
 assert.deepEqual(estimate(pattern(),408,240,boxes),[0,0])
 assert.deepEqual(estimate(pattern(8,-6),408,240,boxes),[8/408,-6/240])
})
function measurement(x,y){
 const dots=[]
 for(const [i,cx,cy] of [[0,x,y],[1,730,420]]){
   for(const a of [-42,42])for(const b of [-92,92])dots.push({k:i,x:cx+a,y:cy+b,d:8.6,dark:12})
 }
 return {dots,w:960,h:640}
}
test('moving one phone horizontally and vertically only changes its own view',()=>{
 const group=[{id:1,tag:0,aspect:500},{id:2,tag:1,aspect:500}]
 const pins=detectBeacons(null,0,0,group,measurement(260,200))
 const {tiles}=arrange(group,pins,'stack','snow')
 let views
 const motion=roomMotion(group,tiles,pins,'stack','snow',async v=>{views=v;return {ok:true}})
 motion.sample(null,960,640,1000,group,measurement(310,180))
 assert.ok(views[1][5]>.1&&views[1][6]<0)
 assert.deepEqual(views[2].slice(5),[0,0])
 assert.ok(Math.abs(pins.get(1).x-310/960)<.01)
})

test('corner markers shrink on larger screens and stay close to the edges',async()=>{
 const {markerSize,drawBeacons}=await import('../public/beacons.js')
 const close=markerSize({w:.26,h:.6},960,540)
 const far=markerSize({w:.05,h:.19},960,540)
 assert.equal(close,38)
 assert.equal(far,86)
 const circles=[]
 drawBeacons({save(){},restore(){},beginPath(){},setTransform(){},arc(x,y,r){circles.push({x,y,r})},fill(){}},400,800,2,close)
 assert.equal(circles.length,8)
 assert.deepEqual(circles[1],{x:30,y:30,r:7.6})
})

test('the phone speaker boosts soft notes and bounds overlapping peaks',async()=>{
 const {speaker}=await import('../public/phone-audio.js')
 const destination={}
 const ctx={destination,createWaveShaper:()=>({connect(target){assert.equal(target,destination)}})}
 const mix=speaker(ctx)
 assert.equal(speaker(ctx),mix)
 assert.equal(mix.curve[2048],0)
 assert.ok(mix.curve[2048+256]>.4)
 for(const [i,value] of mix.curve.entries()){
   assert.ok(Math.abs(value)<.9)
   assert.ok(!i||value>=mix.curve[i-1])
   assert.ok(Math.abs(value+mix.curve[4096-i])<1e-6)
 }
})
