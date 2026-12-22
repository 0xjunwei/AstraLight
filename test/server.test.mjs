import {demoServer} from '../server.mjs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
test('standalone demo serves the camera, room, music and relay',async t=>{
 const server=demoServer().listen(0,'127.0.0.1')
 await once(server,'listening')
 t.after(()=>server.close())
 const base='http://127.0.0.1:'+server.address().port
 for(const path of ['/','/desk','/lens.html','/join.html','/sleigh.svg','/sky.svg','/lens-host.js','/host.js?v=11']){
   assert.equal((await fetch(base+path)).status,200,path)
 }
 const manifest=await fetch(base+'/display.webmanifest')
 assert.match(manifest.headers.get('content-type'),/manifest/)
 assert.equal((await manifest.json()).display,'standalone')
 const music=await fetch(base+'/carol.mp3',{headers:{Range:'bytes=0-1'}})
 assert.equal(music.status,206)
 assert.equal((await music.arrayBuffer()).byteLength,2)
 const result=await fetch(base+'/api/relay',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({act:'create'})})
 assert.match((await result.json()).room,/^[A-Z2-9]{6}$/)
 assert.equal((await fetch(base+'/worker/relay.ts')).status,404)
})
