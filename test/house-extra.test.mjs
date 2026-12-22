import assert from 'node:assert/strict'
import test from 'node:test'
import {drawHouse,detectHouses} from '../public/house.js'

function frame(width,height,tilt,exposure,reflection) {
  const w=320,h=180,raw=new Uint8ClampedArray(4*w*h)
  const cos=Math.cos(tilt),sin=Math.sin(tilt)
  const ctx=new Proxy({
    createRadialGradient:()=>({addColorStop(){}}),
    createLinearGradient:()=>({addColorStop(){}}),
    roundRect(x,y,pw,ph){
      const rgb=this.fillStyle.slice(1).match(/../g).map(v=>exposure(parseInt(v,16)))
      for(let j=0;j<h;j++)for(let i=0;i<w;i++){
        const u=(i-160)*cos+(j-90)*sin+width/2
        const v=(j-90)*cos-(i-160)*sin+height*.704
        if(u<x||u>x+pw||v<y||v>y+ph)continue
        const glare=reflection&&Math.abs(v-y-ph/2)<ph*.12&&u>width*.2&&u<width*.8
        raw.set(glare?[255,255,255]:rgb,4*(j*w+i))
      }
    }
  },{get:(o,key)=>o[key]??(()=>{})})
  const prior=globalThis.document
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  try{drawHouse(ctx,width,height,4)}finally{globalThis.document=prior}
  return detectHouses(raw,w,h,[1,2,3,4])
}
for(const [name,args] of [
  ['small portrait phone',[39,80,0,v=>v*.43]],
  ['tilted landscape phone',[180,83,.49,v=>v]],
  ['washed out display',[180,83,.15,v=>163+v*.2]],
  ['glare across middle panes',[180,83,0,v=>v,true]],
]){
  test('locates '+name,()=>{
    const hit=frame(...args)
    assert.deepEqual([...hit.keys()],[4])
    assert.ok(Math.abs(hit.get(4).x-.5)<.01&&Math.abs(hit.get(4).y-.5)<.01)
  })
}
