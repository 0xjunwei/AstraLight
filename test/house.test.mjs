import assert from 'node:assert/strict'
import test from 'node:test'
import {drawHouse,detectHouses} from '../public/house.js'

// Read the solid colour of each pane from the renderer without a browser.
function strand(id){
  const paints=[]
  const context=new Proxy({
    createRadialGradient:()=>({addColorStop(){}}),
    createLinearGradient:()=>({addColorStop(){}}),
    roundRect(x,y,w,h){paints.push({x:x+w/2,y:y+h/2,w,h,ink:this.fillStyle})}
  },{get:(target,key)=>target[key]??(()=>{})})
  const prior=globalThis.document
  globalThis.document={createElement:()=>({getContext:()=>context})}
  try{drawHouse(context,1000,1800,id,222)}finally{globalThis.document=prior}
  return paints
}
test('cabin lights give all 600 devices unique codes with one-error correction',()=>{
  const codes=Array.from({length:600},(_,i)=>strand(i+1).map(p=>p.ink))
  for(const [i,a] of codes.entries()){
    assert.equal(a.length,10)
    for(let j=0;j<i;j++){
      let diff=0
      for(let k=0;k<a.length;k++)diff+=Number(a[k]!==codes[j][k])
      assert.ok(diff>=3)
    }
  }
})
test('house scan recognizes mixed sizes and angles, corrects glare and skips inactive displays',()=>{
  const w=960,h=540,raw=new Uint8ClampedArray(w*h*4)
  for(let i=0;i<raw.length;i+=4)raw.set([31,54,156,255],i)
  function add(id,x,y,width,degrees,white=-1){
    const t=degrees*Math.PI/180,c=Math.cos(t),s=Math.sin(t)
    for(const [j,p] of strand(id).entries()){
      const tint=j===white?[255,255,255]:p.ink.slice(1).match(/../g).map(v=>25+.7*parseInt(v,16))
      const a=width*(p.x/1000-.5)
      const dx=Math.round(x+a*c),dy=Math.round(y+a*s),r=Math.ceil(width*.065)
      for(let i=-r;i<=r;i++)for(let k=-r;k<=r;k++){
        if(Math.abs(i*c+k*s)<p.w*width/2000&&Math.abs(k*c-i*s)<p.h*width/2000)
          raw.set(tint,4*((dy+k)*w+dx+i))
      }
    }
  }
  const list=[1,2,3,4,6,9,11,12,15,600]
  assert.equal(detectHouses(raw,w,h,list).size,0)
  add(3,180,125,80,-15,4)
  add(600,710,300,210,14)
  add(9,505,335,143,2,5)
  add(10,140,308,187,8)
  const hits=detectHouses(raw,w,h,list)
  assert.deepEqual([...hits.keys()].sort((a,b)=>a-b),[3,9,600])
  assert.ok(Math.abs(hits.get(3).x*w-180)<2)
  assert.ok(Math.abs(hits.get(9).y*h-335)<2)
  assert.ok(hits.get(600).confidence>.8)
})
