import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import {playCredits,warmCredits,clearCredits,creditsLength} from '../public/credits.js'

function display(){
  const video=Object.assign(new EventTarget(),{
    hidden:true,readyState:4,currentTime:0,paused:true,plays:0,
    getAttribute(k){return this[k]},removeAttribute(k){delete this[k]},
    pause(){this.paused=true},load(){},
    async play(){this.plays++;if(this.blocked)throw Error('Blocked');this.paused=false}
  })
  return {video,retry:{},sound:{},skip:{}}
}

test('warm once during games and limit mobile downloads',()=>{
  const {video}=display()
  warmCredits(video,{saveData:true})
  assert.equal(video.src,undefined)
  warmCredits(video,{type:'cellular'})
  assert.equal(video.src,'/intro.mp4')
  assert.equal(video.preload,'metadata')
  clearCredits(video)
  assert.equal(video.src,undefined)
})

test('a late guest sees the current frame, muted, and can enable sound and skip locally',async t=>{
  const d=display(),{video,sound,skip}=d
  let ms=7650
  const stop=playCredits({...d,elapsed:()=>ms})
  t.after(stop)
  await Promise.resolve()
  assert.equal(video.hidden,false)
  assert.equal(video.muted,true)
  assert.equal(video.currentTime,7.65)
  sound.onclick()
  assert.equal(video.muted,false)
  ms=9800;video.currentTime=9.72;video.dispatchEvent(new Event('playing'))
  assert.equal(video.currentTime,9.72)
  ms=12000;video.dispatchEvent(new Event('playing'))
  assert.equal(video.currentTime,12)
  skip.onclick()
  assert.equal(video.src,undefined)
  assert.equal(video.paused,true)
  assert.equal(sound.hidden,true)
  assert.equal(skip.onclick,null)
})

test('when autoplay is blocked, tap resumes at room time and end releases the video',async t=>{
  const d=display(),{video,retry}=d
  let ms=0
  video.blocked=true
  const stop=playCredits({...d,elapsed:()=>ms})
  t.after(stop)
  await Promise.resolve()
  assert.equal(retry.hidden,false)
  ms=3500;video.blocked=false;retry.onclick()
  await Promise.resolve()
  assert.equal(video.currentTime,3.5)
  assert.equal(video.paused,false)
  assert.equal(retry.hidden,true)
  video.dispatchEvent(new Event('ended'))
  assert.equal(video.hidden,true)
})

test('winning keeps the chase running to its scheduled boundary, then plays once per revision',t=>{
  const html=readFileSync(new URL('../public/join.html',import.meta.url),'utf8')
  const src=html.slice(html.indexOf('function queueCredits('),html.indexOf('function runScene('))
  const {video,retry,sound,skip}=display()
  const nodes={creditsMovie:video,creditRetry:retry,creditSound:sound,creditSkip:skip,testBell:{},mute:{}}
  const active={rev:2,creditsAt:3500,offset:50}
  let clock=2550,transition,stops=0
  const queue=vm.runInNewContext('('+src+')',{
    active,Date:{now:()=>clock},document:{hidden:false},navigator:{},isHandset:true,
    $:id=>nodes[id],warmCredits,clearCredits,playCredits,creditsLength,
    setTimeout:fn=>{transition=fn;return 1},stopShow:()=>stops++,rewind(){},paint(){},controls(){}
  })
  queue(active)
  assert.equal(stops,0)
  assert.equal(video.plays,0)
  clock=3450;transition()
  t.after(active.stopScene)
  assert.equal(stops,1)
  assert.equal(video.plays,1)
  skip.onclick()
  active.creditsLive=false
  queue(active)
  assert.equal(video.plays,1)
  assert.equal(active.creditsDone,true)
})
