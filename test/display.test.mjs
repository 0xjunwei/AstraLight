import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
const html=readFileSync(new URL('../public/join.html',import.meta.url),'utf8')
const js=html.split('<script type="module">')[1].split('</script>')[0].replace(/^\s*import .*;$/gm,'')
function phone({search='?room=ABCD23',userAgent='Android',standalone=false,api}={}){
  const nodes={},events={},requests=[]
  function element(){
    return {hidden:false,style:{setProperty(k,v){this[k]=v}},classList:{add(){},remove(){},toggle(){}},
      addEventListener(name,fn){this[name]=fn},setAttribute(){},querySelector(){return this.summary??={}},
      focus(){this.focused=true},blur(){},showModal(){this.open=true},close(){this.open=false}}
  }
  for(const [,tag,id] of html.matchAll(/(<\w+[^>]*?\bid="([^"]+)"[^>]*>)/g))nodes[id]={...element(),hidden:/\bhidden\b/.test(tag)}
  nodes.code.parentElement=element()
  const root=element()
  if(api)root.requestFullscreen=opts=>api(opts,doc)
  const viewport={...element(),width:390,height:720,offsetTop:0,offsetLeft:0}
  const doc={...element(),documentElement:root,getElementById:id=>nodes[id],querySelector:element}
  const win={visualViewport:viewport,matchMedia:()=>({matches:false}),addEventListener(k,v){events[k]=v}}
  const context={window:win,document:doc,navigator:{standalone,userAgent},innerWidth:390,innerHeight:720,
    crypto,location:{search},URLSearchParams,AbortController,noteInbox:()=>({stop(){}}),
    setTimeout(){},clearTimeout(){},requestAnimationFrame:f=>f(),
    fetch:(_,o)=>{requests.push(JSON.parse(o.body));return new Promise(()=>{})}}
  vm.runInNewContext(js,context)
  return {nodes,requests,viewport,doc,events}
}
test('Home Screen launch accepts a fresh room without leaving the app',()=>{
  const manifest=JSON.parse(readFileSync(new URL('../public/display.webmanifest',import.meta.url)))
  const url=new URL(manifest.start_url,'https://example.org')
  assert.equal(url.pathname,'/join.html')
  const {nodes,requests}=phone({search:url.search,userAgent:'iPhone',standalone:true})
  assert.equal(nodes.guide.hidden,true)
  assert.equal(nodes.entry.hidden,false)
  nodes.roomInput.value='A'
  nodes.join.click()
  assert.equal(requests.length,0)
  nodes.roomInput.value='ab2cd3'
  nodes.join.click()
  assert.equal(requests[0].room,'AB2CD3')
  assert.equal(nodes.tray.hidden,true)
  assert.equal(nodes.expand.hidden,true)
})
test('Join requests hidden navigation in the tap and refits after rotation and exit',async()=>{
  let call
  const {nodes,viewport,doc,events}=phone({api:(options,d)=>{call=options;d.fullscreenElement=d.documentElement;return Promise.resolve()}})
  nodes.join.click()
  assert.equal(call.navigationUI,'hide')
  await Promise.resolve()
  assert.equal(nodes.expand.hidden,true)
  viewport.width=844;viewport.height=390;events.orientationchange()
  assert.equal(nodes.light.style['--visible-w'],'844px')
  assert.equal(nodes.light.style['--visible-h'],'390px')
  doc.fullscreenElement=null;doc.fullscreenchange()
  assert.equal(nodes.expand.hidden,false)
})
test('Safari fallback keeps the show unobstructed and provides instructions on demand',()=>{
  const {nodes}=phone({userAgent:'iPhone'})
  assert.match(nodes.mode.textContent,/Hide Toolbar/)
  nodes.join.click()
  assert.equal(nodes.tray.hidden,true)
  assert.ok(!nodes.help.open)
  nodes.expand.onclick()
  assert.match(nodes.helpBody.textContent,/Open as Web App/)
  assert.match(nodes.helpBody.textContent,/ABCD23/)
  nodes.leave.click()
  assert.equal(nodes.help.open,false)
})
test('A rejected request gives a retry and keeps the participant connected',async()=>{
  let tries=0
  const {nodes,requests}=phone({api:()=>{tries++;return Promise.reject(new Error('denied'))}})
  nodes.join.click();await Promise.resolve()
  assert.equal(nodes.tray.hidden,false)
  assert.match(nodes.expand.textContent,/Retry/)
  nodes.expand.onclick();await Promise.resolve()
  assert.equal(tries,2)
  assert.equal(nodes.help.open,true)
  assert.equal(requests.length,1)
})
