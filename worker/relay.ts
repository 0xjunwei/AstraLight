type Step = {at:number, color:string, mark:boolean, bells?:{part:number,parts:number},place?:{n:number,total:number},scene?:{chase?:boolean,fit?:boolean,role?:'stage'|'house',kind:'catch'|'film'|'locate'|'santa'|'snow'|'aurora'|'lanterns'|'fireworks',x:number,y:number,w:number,h:number,ratio:number,live?:boolean,rim?:number,tag?:number,dot?:number,explore?:boolean,rate?:number,density?:number,tilt?:number,panels?:number[],lanes?:number[],pass?:number[]}}
type Note = {key:string,rev:number,at:number,midi:number}
type GuestState = {id:number,piano:number,notes:string,rev:number,touched:number,seen:number,sound:number,aspect:number,starts:number,steps:string|null,drift:string|null,filmUntil:number|null}
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const hex=()=>Array.from(crypto.getRandomValues(new Uint8Array(24)),n=>n.toString(16).padStart(2,'0')).join('')
const roomCode=()=>Array.from(crypto.getRandomValues(new Uint8Array(6)),n=>ALPHABET[n%ALPHABET.length]).join('')
const respond=(body:object,status=200)=>Response.json({...body,now:Date.now()},{status,headers:{'Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff'}})
const fail=(error:string,status=400)=>respond({error},status)
const off={at:0,color:'#030710',mark:false}
const closed=()=>fail('This room is closed or the code is incorrect.',404)
const denied=()=>fail('Only the host of this room can do that.',403)
const liveFor=4*60*60*1000
const windowMs=5500
// The existing client capability integer reserves -1 for legacy phones.
// Keep bit 0 for piano readiness and expose the edge protocol separately.
const edgeFlag=2,filmClient=4,filmBuffered=8,catchClient=16,verticalClient=32,chaseClient=64,handsetClient=128
function clientCapabilities(value:number){
  return {isHandset:value>=0&&(value&(handsetClient|chaseClient))?!!(value&handsetClient):undefined,chaseReady:value>=0&&!!(value&chaseClient),verticalReady:value>=0&&!!(value&verticalClient),catchReady:value>=0&&!!(value&catchClient),piano:value<0?-1:(value&1),edgeVersion:value>=0&&(value&edgeFlag)?21:0,
    filmReady:value>=0&&(value&filmClient)?!!(value&filmBuffered):undefined}
}

function validFlight(value:unknown):value is {lanes:number[],pass:number[]}{
  if(!value || typeof value!=='object'||Array.isArray(value))return false
  const {lanes,pass}=value as Record<string,unknown>
  return Array.isArray(lanes)&&lanes.length>=2&&lanes.length<=200&&lanes.length%2===0&&
    lanes.every((n,i)=>Number.isFinite(n)&&n>=0&&n<=1.00001&&(!(i%2)||(n>=.0001&&lanes[i-1]+n<=1.00001)))&&
    Array.isArray(pass)&&pass.length<=400&&pass.length%2===0&&
    pass.every((n,i)=>Number.isInteger(n)&&n>=0&&n<=16000&&(!i||n>pass[i-1]))
}

function cleanCues(input:unknown): Record<string,Step[]> | null {
  if(!input || typeof input!=='object'||Array.isArray(input))return null
  const entries=Object.entries(input)
  if(entries.length>100)return null
  const out:Record<string,Step[]>={}
  for(const [id,steps] of entries){
    if(!/^[1-9][0-9]{0,6}$/.test(id)||!Array.isArray(steps)||steps.length<1||steps.length>36)return null
    let prev=-450
    out[id]=[]
    for(const step of steps){
      if(!step||!Number.isInteger(step.at)||step.at<prev+450||step.at>45000||(!out[id].length && step.at!==0)
        ||typeof step.color!=='string'||!/^#[0-9a-fA-F]{6}$/.test(step.color)||typeof step.mark!=='boolean')return null
      const safe:Step={at:step.at,color:step.color,mark:step.mark}
      // Select one of the built-in bell parts. Never forward arbitrary sound
      // sources, volume levels or instructions from a conductor.
      if(step.bells!==undefined){
        const b=step.bells
        if(step.at!==0 || !b || !Number.isInteger(b.parts) || b.parts<1 || b.parts>8 ||
           !Number.isInteger(b.part) || b.part<0 || b.part>=b.parts)return null
        safe.bells={part:b.part,parts:b.parts}
      }
      if(step.place!==undefined){
        const p=step.place
        if(step.at!==0 || !p || !Number.isInteger(p.total) || !Number.isInteger(p.n) ||
           p.total<1 || p.total>100 || p.n<1 || p.n>p.total)return null
        safe.place={n:p.n,total:p.total}
      }
      if(step.scene!==undefined){
        const s=step.scene
        if(step.at!==0 || !s || !['catch','film','locate','santa','snow','aurora','lanterns','fireworks'].includes(s.kind) ||
           ![s.x,s.y,s.w,s.h,s.ratio].every(Number.isFinite) ||
           s.x<0 || s.y<0 || s.w<.0001 || s.h<.0001 || s.x+s.w>1.00001 ||
           s.y+s.h>1.00001 || s.ratio<.04 || s.ratio>32)return null
        safe.scene={kind:s.kind,x:s.x,y:s.y,w:s.w,h:s.h,ratio:s.ratio}
        if(s.kind==='catch'){
          if(steps.length!==1 || safe.place || !['stage','house'].includes(s.role))return null
          // This show only receives its static crop and role. Ignore any other options.
          safe.scene.role=s.role
          if(s.chase===true)safe.scene.chase=true
        }else{
          if(s.kind==='film'&&s.fit===true)safe.scene.fit=true
          if(s.rim!==undefined){
            if(s.kind!=='fireworks'||s.live!==true||s.tag!==undefined||!Number.isInteger(s.rim)||s.rim<0||s.rim>3)return null
            safe.scene.rim=s.rim
          }
          if(s.tilt!==undefined){
            if(s.kind!=='fireworks'||!Number.isFinite(s.tilt)||Math.abs(s.tilt)>.35)return null
            safe.scene.tilt=s.tilt
          }
          if(s.panels!==undefined){
            const a=s.panels
            if(s.kind!=='fireworks'||!Array.isArray(a)||a.length<8||a.length>64||a.length%4||
               !a.every((v,i)=>Number.isFinite(v)&&v>=0&&v<=1.00001&&(i%4<2||(v>=.0001&&v+a[i-2]<=1.00001))))return null
            safe.scene.panels=a
          }
          if(s.lanes!==undefined||s.pass!==undefined){
            if(s.kind!=='santa'||!validFlight(s))return null
            safe.scene.lanes=s.lanes
            safe.scene.pass=s.pass
          }
          for(const key of ['rate','density'] as const){
            if(s[key]===undefined)continue
            if(!Number.isFinite(s[key])||s[key]<.5||s[key]>1.5)return null
            safe.scene[key]=s[key]
          }
          if(s.tag!==undefined || s.kind==='locate'){
            if(!Number.isInteger(s.tag)||s.tag<0||s.tag>=16)return null
            safe.scene.tag=s.tag
          }
          if(s.dot!==undefined){
            if(!Number.isInteger(s.dot)||s.dot<38||s.dot>86)return null
            safe.scene.dot=s.dot
          }
          if(s.live===true)safe.scene.live=true
          if(s.explore===true){
            if(!safe.scene.live||s.kind==='locate')return null
            safe.scene.explore=true
          }
        }
      }
      out[id].push(safe)
      prev=step.at
    }
  }
  return out
}
export async function relay(request:Request,db:D1Database):Promise<Response>{
  if(request.method!=='POST')return fail('Use POST.',405)
  if(!request.headers.get('content-type')?.startsWith('application/json'))return fail('JSON required.',415)
  if(request.headers.get('sec-fetch-site')==='cross-site')return denied()
  if(Number(request.headers.get('content-length'))>220000)return fail('Too large.',413)
  const src=await request.text()
  if(src.length>220000)return fail('Too large.',413)
  let body
  try{body=JSON.parse(src)}catch{return fail('Invalid request.')}
  if(!body||typeof body!=='object')return fail('Invalid request.')
  const {act,room,host,token}=body
  const now=Date.now()
  if(act==='create'){
    const owner=hex()
    await db.prepare('DELETE FROM rooms WHERE code IN (SELECT code FROM rooms WHERE expires<=? LIMIT 20)').bind(now).run()
    for(let i=0;i<3;i++){
      const code=roomCode()
      const row=await db.prepare('INSERT OR IGNORE INTO rooms(code,owner,expires) VALUES(?,?,?) RETURNING code').bind(code,owner,now+liveFor).first()
      if(row)return respond({room:code,host:owner,expires:now+liveFor})
    }
    return fail('Please try creating the room again.',503)
  }
  const {pair,reader}=body
  const validPair=typeof pair==='string' && /^[A-Z2-9]{12}$/.test(pair)
  const unavailable=()=>fail('Test view has ended or the code is incorrect.',404)
  if(act==='viewOpen'){
    if(typeof body.pub!=='string'||!/^[a-zA-Z0-9+/=]{360,450}$/.test(body.pub))return fail('Invalid viewer.')
    await db.prepare('DELETE FROM previews WHERE expires<=?').bind(now).run()
    const id=roomCode()+roomCode(), secret=hex()
    const added=await db.prepare('INSERT OR IGNORE INTO previews(pair,reader,pub,expires) SELECT ?,?,?,? WHERE (SELECT count(*) FROM previews)<300 RETURNING pair')
      .bind(id,secret,body.pub,now+600000).first()
    if(!added)return fail('Try again shortly.',429)
    return respond({pair:id,reader:secret})
  }
  if(act==='viewRead'||act==='viewClose'){
    if(!validPair||typeof reader!=='string'||!/^[0-9a-f]{48}$/.test(reader))return unavailable()
    if(act==='viewClose'){
      await db.prepare('DELETE FROM previews WHERE pair=? AND reader=?').bind(pair,reader).run()
      return respond({ok:true})
    }
    const last=Number.isSafeInteger(body.last)?body.last:0
    const row=await db.prepare('SELECT expires,updated,room IS NOT NULL AS active,wrapped,CASE WHEN updated>? AND updated>? THEN frame END AS frame FROM previews WHERE pair=? AND reader=? AND expires>?')
      .bind(last,now-7000,pair,reader,now).first()
    if(!row){
      await db.prepare('DELETE FROM previews WHERE pair=? AND expires<=?').bind(pair,now).run()
      return unavailable()
    }
    return respond(row)
  }
  if(typeof room!=='string' || !/^[A-Z0-9]{6}$/.test(room))return closed()
  const lensGone=()=>fail('Camera link closed. Open Phone camera on the conductor for a fresh QR code.',410)
  const validLensKey=(key:unknown)=>typeof key==='string' && /^[0-9a-f]{48}$/.test(key)
  if(act==='lensClaim'){
    if(!validLensKey(body.invite))return lensGone()
    const writer=hex()
    const match=await db.prepare(`UPDATE lenses SET invite=NULL,writer=?,expires=(SELECT expires FROM rooms WHERE code=?)
      WHERE room=? AND invite=? AND expires>? AND watched>? RETURNING pub`)
      .bind(writer,room,room,body.invite,now,now-18000).first<{pub:string}>()
    return match?respond({writer,pub:match.pub}):lensGone()
  }
  if(act==='lensPush'||act==='lensLeave'){
    const {writer,seq,frame,wrapped}=body
    if(!validLensKey(writer))return lensGone()
    if(act==='lensLeave'){
      await db.prepare('DELETE FROM lenses WHERE room=? AND writer=?').bind(room,writer).run()
      return respond({ok:true})
    }
    if(!Number.isSafeInteger(seq)||seq<1||typeof frame!=='string'||frame.length<40||frame.length>210000||
       /[^a-zA-Z0-9+/=]/.test(frame)||typeof wrapped!=='string'||!/^[a-zA-Z0-9+/=]{344}$/.test(wrapped))return fail('Invalid camera frame.')
    const saved=await db.prepare(`UPDATE lenses SET seq=?,packet=?,wrapped=?,updated=?
       WHERE room=? AND writer=? AND expires>? AND watched>? AND seq<? RETURNING seq`)
       .bind(seq,frame,wrapped,now,room,writer,now,now-18000,seq).first()
    return saved?respond({ok:true}):lensGone()
  }
  if(act==='credits'){
    const {rev}=body
    if(typeof host!=='string'||!/^[0-9a-f]{48}$/.test(host))return denied()
    if(!Number.isSafeInteger(rev)||rev<1)return respond({ok:false})
    // A manual ending and an automatic win share one immutable start time.
    const row=await db.prepare(`UPDATE rooms SET drift=json_set(drift,'$.game.creditsAt',
      COALESCE(json_extract(drift,'$.game.creditsAt'),?1))
      WHERE code=?2 AND owner=?3 AND rev=?4 AND expires>?5
      AND json_extract(drift,'$.game.visitAt') IS NOT NULL
      RETURNING json_extract(drift,'$.game') AS game`)
      .bind(now+1450,room,host,rev,now).first<{game:string}>()
    return respond(row?{ok:true,rev,game:JSON.parse(row.game)}:{ok:false})
  }
  if(act==='pursuit'){
    const {rev,seq,x,y,u,v,lock,live,finish}=body
    if(typeof host!=='string'||!/^[0-9a-f]{48}$/.test(host))return denied()
    if(!Number.isSafeInteger(rev)||!Number.isSafeInteger(seq)||seq<1||
       ![x,y,u,v,lock].every(a=>Number.isFinite(a)&&a>=0&&a<=1)||
       typeof live!=='boolean'||typeof finish!=='boolean'||finish&&(!live||lock<1||x!==u||y!==v))return fail('Invalid chase state.')
    // Freeze the ending on the first catch. Out-of-order tracking packets
    // cannot restart the video, replace the thief or survive a blackout.
    const state=JSON.stringify({seq,x,y,u,v,lock,live,at:now,finish:finish?now+300:0})
    const row=await db.prepare(`UPDATE rooms SET drift=CASE WHEN ?7>0
       THEN json_set(drift,'$.game.chase',json(?1),'$.game.creditsAt',?7)
       ELSE json_set(drift,'$.game.chase',json(?1)) END
     WHERE code=?2 AND owner=?3 AND rev=?4 AND expires>?5
     AND json_extract(drift,'$.game.creditsAt') IS NULL
     AND json_extract(drift,'$.game.chase.seq')<?6 AND json_extract(drift,'$.game.chase.finish')=0
     RETURNING json_extract(drift,'$.game') AS game,json_extract(drift,'$.contact') AS contact`)
      .bind(state,room,host,rev,now,seq,finish?now+1200:0).first<{game:string,contact:string|null}>()
    if(!row)return respond({ok:false})
    const contact=row.contact?JSON.parse(row.contact):null
    return respond({ok:true,game:JSON.parse(row.game),contact:contact&&now-contact.at<=700?contact:undefined})
  }
  if(act==='visit'||act==='release'||act==='recall'){
    const {rev,id,side,visitAt}=body
    const conductor=typeof host==='string' && /^[0-9a-f]{48}$/.test(host)?host:null
    const guest=typeof token==='string' && /^[a-f0-9]{32}$/.test(token)?token:null
    if(!Number.isSafeInteger(rev)||rev<1||(!conductor&&!(act==='release'&&guest)))return respond({ok:false})
    // Each action checks authorization, the current game and the current
    // visit in the same write, so stale taps cannot race a blackout or replay.
    const result=(row:{game:string}|null)=>respond(row?{ok:true,rev,game:JSON.parse(row.game)}:{ok:false})
    if(act==='visit'){
      if(!Number.isSafeInteger(id)||id<1||(side!==1&&side!==-1))return respond({ok:false})
      const portal=body.portal
      if(portal!==undefined&&(!portal||!['top','bottom'].includes(portal.edge)||
        !Number.isFinite(portal.x)||portal.x<0||portal.x>1))return respond({ok:false})
      const seam=body.seam
      if(seam!==undefined&&(!seam||!Number.isFinite(seam.width)||seam.width<.15||seam.width>.82||
        !Number.isFinite(seam.y)||seam.y<0||seam.y>1||
        (seam.phoneY!==undefined&&(!Number.isFinite(seam.phoneY)||seam.phoneY<.15||seam.phoneY>.8))||
        !Number.isFinite(seam.gap)||seam.gap<0||seam.gap>.2))return respond({ok:false})
      // Null in a merge patch clears the previous visit's measurements.
      const route=JSON.stringify({portal:portal?{edge:portal.edge,x:portal.x}:null,
        seam:seam?{width:seam.width,y:seam.y,gap:seam.gap,phoneY:seam.phoneY??null}:null})
      return result(await db.prepare(`UPDATE rooms SET drift=json_patch(json_remove(json_set(drift,
          '$.game.visitAt',?1,'$.game.target',?2,'$.game.side',?3,'$.game.releaseAt',0),'$.game.recalled'),
          json_object('game',json(?9)))
        WHERE code=?4 AND owner=?5 AND rev=?6 AND expires>?7
        AND json_extract(drift,'$.game.chase') IS NULL AND json_extract(drift,'$.game.creditsAt') IS NULL
        AND (json_extract(drift,'$.game.visitAt')=0 OR
          (json_extract(drift,'$.game.releaseAt')>0 AND json_extract(drift,'$.game.releaseAt')+4200<=?7))
        AND EXISTS(SELECT 1 FROM phones WHERE room=?4 AND id=?2 AND touched>?8
          AND COALESCE(json_extract(rooms.cues,'$."' || phones.id || '"[0].scene.role'),'house')='house')
        RETURNING json_extract(drift,'$.game') AS game`)
        .bind(now+900,id,side,room,conductor,rev,now,now-windowMs,route).first<{game:string}>())
    }
    if(!Number.isSafeInteger(visitAt)||visitAt<=0)return respond({ok:false})
    if(act==='recall'){
      return result(await db.prepare(`UPDATE rooms SET drift=json_set(drift,
          '$.game.releaseAt',?1,'$.game.recalled',json('true'))
        WHERE code=?2 AND owner=?3 AND rev=?4 AND expires>?5
        AND json_extract(drift,'$.game.visitAt')=?6 AND json_extract(drift,'$.game.releaseAt')=0 AND json_extract(drift,'$.game.creditsAt') IS NULL
        RETURNING json_extract(drift,'$.game') AS game`)
        .bind(now+850,room,conductor,rev,now,visitAt).first<{game:string}>())
    }
    if(now-visitAt<3000)return respond({ok:false})
    // Answer duplicate taps with the original release time and score.
    return result(await db.prepare(`UPDATE rooms SET drift=CASE WHEN json_extract(drift,'$.game.releaseAt')=0
        THEN json_set(drift,
          '$.game.releaseAt',?1,'$.game.score',json_extract(drift,'$.game.score')+1)
        ELSE drift END
      WHERE code=?2 AND rev=?3 AND expires>?4
      AND json_extract(drift,'$.game.visitAt')=?5 AND json_extract(drift,'$.game.recalled') IS NULL
      AND (json_extract(drift,'$.game.creditsAt') IS NULL OR json_extract(drift,'$.game.releaseAt')>0)
      AND (owner=?6 OR EXISTS(SELECT 1 FROM phones WHERE room=?2 AND token=?7
           AND touched>?8 AND id=json_extract(rooms.drift,'$.game.target')))
      RETURNING json_extract(drift,'$.game') AS game`)
      .bind(now+850,room,rev,now,visitAt,conductor,guest,now-windowMs).first<{game:string}>())
  }
  if(act==='join'||act==='poll'||act==='sleep'||act==='leave'){
    if(typeof token!=='string'||!/^[a-f0-9]{32}$/.test(token))return fail('Invalid screen token.',403)
    if(act==='sleep'){
      // Preserve the screen number, but immediately release the slot.
      await db.prepare('UPDATE phones SET touched=1 WHERE room=? AND token=? AND touched>0').bind(room,token).run()
      return respond({ok:true})
    }
    if(act==='leave'){
      await db.prepare('UPDATE phones SET touched=0, seen=-1 WHERE room=? AND token=?').bind(room,token).run()
      return respond({ok:true})
    }
    const sound=body.sound===true?1:0
    const film=typeof body.filmReady==='boolean'?filmClient|(body.filmReady?filmBuffered:0):0
    const catching=body.catchReady===true?catchClient|(body.chaseReady===true&&body.chaseVersion===33?chaseClient:0)|(body.isHandset===true?handsetClient:0)|(body.verticalReady===true?verticalClient:0):0
    const piano=typeof body.piano==='boolean'||catching?(Number(body.piano===true)|film|catching|(body.edgeVersion===21?edgeFlag:0)):-1
    const aspect=Number.isInteger(body.aspect)?Math.min(3200,Math.max(300,body.aspect)):0
    if(act==='join'){
      // Allocate only inside the insert. Concurrent joins never share a number.
      const row=await db.prepare(`INSERT INTO phones(room,token,id,touched,sound,aspect,piano)
        SELECT ?1,?2,1+COALESCE((SELECT MAX(id) FROM phones WHERE room=?1),0),?3,?5,?6,?7
        WHERE EXISTS (SELECT 1 FROM rooms WHERE code=?1 AND expires>?3)
        AND (SELECT count(*) FROM phones WHERE room=?1 AND token!=?2 AND touched>?4)<100
        AND ((SELECT count(*) FROM phones WHERE room=?1)<600 OR EXISTS(SELECT 1 FROM phones WHERE room=?1 AND token=?2))
        ON CONFLICT(room,token) DO UPDATE SET touched=excluded.touched,seen=-1,sound=excluded.sound,aspect=excluded.aspect,piano=excluded.piano,notes='[]' RETURNING id`).bind(room,token,now,now-windowMs,sound,aspect,piano).first()
      if(!row){
        const open=await db.prepare('SELECT code FROM rooms WHERE code=? AND expires>?').bind(room,now).first()
        return open?fail('This room is full. Please try later.',409):closed()
      }
    }
    const seen=act==='poll'&&Number.isSafeInteger(body.seen)?body.seen:-1
    const row=await db.prepare(`SELECT p.id,p.touched,p.seen,p.sound,p.aspect,p.piano,p.notes,r.rev,r.starts,json_extract(r.drift,'$.filmUntil') AS filmUntil,
      CASE WHEN r.rev!=?1 OR ?5 THEN json_extract(r.cues,'$."' || p.id || '"') END AS steps,
      CASE WHEN json_extract(r.drift,'$.game.visitAt') IS NOT NULL THEN r.drift
           WHEN r.drift!='{}' AND (r.starts+16000>?4 OR json_extract(r.cues,'$."' || p.id || '"[0].scene.explore')=1) THEN json_extract(r.drift,'$."' || p.id || '"') END AS drift
      FROM phones p JOIN rooms r ON r.code=p.room WHERE p.room=?2 AND p.token=?3 AND p.touched>0 AND r.expires>?4`).bind(seen,room,token,now,body.contact?1:0).first<GuestState>()
    if(!row)return closed()
    if(act==='poll' && (row.piano!==piano || row.sound!==sound || row.aspect!==aspect || row.touched<now-1550 || (row.seen!==seen && seen===row.rev))){
      await db.prepare(`UPDATE phones SET touched=?1,seen=MAX(seen,?2),sound=?6,aspect=?7,piano=?8
        WHERE room=?3 AND token=?4 AND touched>0 AND (touched>?5 OR
        (SELECT count(*) FROM phones WHERE room=?3 AND touched>?5)<100)`).bind(now,Math.min(seen,row.rev),room,token,now-windowMs,sound,aspect,piano).run()
    }
    const update=row.drift?JSON.parse(row.drift):undefined
    const game=update?.game
    // A stage can acknowledge only its own visible portion of this round.
    // Ignore invalid acknowledgements without interrupting normal polling.
    if(act==='poll'&&body.contact&&row.steps&&seen===row.rev&&game?.chase?.live&&!game.chase.finish){
      const {seq,x,y,at}=body.contact
      const tile=JSON.parse(row.steps)[0]?.scene
      if(tile?.chase&&tile.role==='stage'&&Number.isSafeInteger(seq)&&seq>0&&seq<=game.chase.seq&&
         Number.isFinite(at)&&at>=now-700&&at<=now&&
         Number.isFinite(x)&&x>=0&&x<=1&&x>=tile.x-.005&&x<=tile.x+tile.w+.005&&
         Number.isFinite(y)&&y>=0&&y<=1&&y>=tile.y-.005&&y<=tile.y+tile.h+.005){
        const contact=JSON.stringify({id:row.id,seq,x,y,at})
        await db.prepare(`UPDATE rooms SET drift=json_set(drift,'$.contact',json(?1))
          WHERE code=?2 AND rev=?3 AND expires>?4 AND json_extract(drift,'$.game.chase.live')=1
          AND json_extract(drift,'$.game.chase.finish')=0 AND json_extract(drift,'$.game.creditsAt') IS NULL
          AND json_extract(drift,'$.game.chase.seq')>=?5
          AND COALESCE(json_extract(drift,'$.contact.seq'),0)<=?5
          AND COALESCE(json_extract(drift,'$.contact.at'),0)<?6`)
          .bind(contact,room,seen,now,seq,at).run()
      }
    }
    const drift=game?undefined:update
    let cue
    if(row.rev!==seen){
      let steps=row.steps?JSON.parse(row.steps):[off]
      // Keep the original stage layout fixed, including during late joins.
      if(!row.steps && game&&!game.chase){
        steps=[{...off,bells:update.bells?{part:0,parts:1}:undefined,
          scene:{kind:'catch',role:'house',x:0,y:0,w:1,h:1,ratio:1}}]
      }
      cue={start:row.starts,steps}
    }
    // Notes are independent of the room show. A blackout invalidates every old note.
    const notes=act==='poll' && row.notes!=='[]' ? (JSON.parse(row.notes) as Note[])
      .filter(n=>n.rev===row.rev && n.at>now-1450 && n.at<=now+400) : undefined
    const extra=drift && typeof drift.at(-1)==='object'?drift.pop():undefined
    const geometry=extra?.panels?extra:undefined
    const warmFilm=row.filmUntil&&row.filmUntil>now?true:undefined
    return respond({id:row.id,rev:row.rev,game,cue,warmFilm,notes,drift,geometry,flight:geometry?undefined:extra})
  }
  if(typeof host!=='string' || !/^[0-9a-f]{48}$/.test(host))return denied()
  const owner=await db.prepare("SELECT rev,expires,json_extract(drift,'$.game') AS game FROM rooms WHERE code=? AND owner=? AND expires>?").bind(room,host,now).first<{rev:number,expires:number,game:string|null}>()
  if(!owner)return denied()
  if(act==='prepareFilm'){
    // A short host-requested buffer window for the optional movie.
    // A new show replaces drift, which also cancels any pending request.
    if(!owner.game)await db.prepare(`UPDATE rooms SET drift=json_set(drift,'$.filmUntil',?)
      WHERE code=? AND owner=? AND rev=?`).bind(now+90000,room,host,owner.rev).run()
    return respond({ok:!owner.game})
  }
  if(act==='lensCreate'){
    if(typeof body.pub!=='string'||!/^[a-zA-Z0-9+/=]{360,450}$/.test(body.pub))return fail('Invalid receiver.')
    const invite=hex(),session=hex()
    const expires=Math.min(now+300000,owner.expires)
    await db.prepare('INSERT OR REPLACE INTO lenses(room,session,invite,pub,watched,expires) VALUES(?,?,?,?,?,?)')
      .bind(room,session,invite,body.pub,now,expires).run()
    return respond({invite,session,expires})
  }
  if(act==='lensRead'||act==='lensClose'){
    if(!validLensKey(body.session))return lensGone()
    if(act==='lensClose'){
      await db.prepare('DELETE FROM lenses WHERE room=? AND session=?').bind(room,body.session).run()
      return respond({ok:true})
    }
    const last=Number.isSafeInteger(body.last)?body.last:0
    const row=await db.prepare(`SELECT seq,updated,watched,writer IS NOT NULL AS paired,wrapped,
      CASE WHEN seq>? AND updated>? THEN packet END AS frame
      FROM lenses WHERE room=? AND session=? AND expires>?`)
      .bind(last,now-3500,room,body.session,now).first<{watched:number,paired:number,seq:number,updated:number}>()
    if(!row)return lensGone()
    if(row.watched<now-3600)await db.prepare('UPDATE lenses SET watched=? WHERE room=? AND session=?').bind(now,room,body.session).run()
    return respond(row)
  }
  // Pairing allows the conductor to send to a viewer, never to read a feed.
  if(act==='viewPair'||act==='viewPush'||act==='viewStop'){
    if(!validPair)return unavailable()
    if(act==='viewStop'){
      await db.prepare('DELETE FROM previews WHERE room=? AND pair=?').bind(room,pair).run()
      return respond({ok:true})
    }
    if(act==='viewPair'){
      await db.prepare('DELETE FROM previews WHERE room=? AND expires<=?').bind(room,now).run()
      const match=await db.prepare('UPDATE OR IGNORE previews SET room=?,expires=? WHERE pair=? AND room IS NULL AND expires>? RETURNING pub')
        .bind(room,now+180000,pair,now).first()
      return match?respond(match):unavailable()
    }
    const {wrapped,frame}=body
    if(typeof wrapped!=='string'||!/^[a-zA-Z0-9+/=]{344}$/.test(wrapped)||
       typeof frame!=='string'||frame.length>195000||frame.length<40||/[^a-zA-Z0-9+/=]/.test(frame))return fail('Invalid frame.')
    const ok=await db.prepare('UPDATE previews SET frame=?,updated=?,wrapped=? WHERE pair=? AND room=? AND expires>? RETURNING updated')
      .bind(frame,now,wrapped,pair,room,now).first()
    return ok?respond({ok:true}):unavailable()
  }
  // Position-only updates never advance the cue revision or restart music.
  // A late camera packet cannot affect a subsequent performance.
  if(act==='move'||act==='reframe'||act==='window'){
    const views=body.views
    if(!Number.isSafeInteger(body.rev)||!views||typeof views!=='object'||Array.isArray(views)||Object.keys(views).length>100)
      return fail('Invalid position update.')
    for(const [id,v] of Object.entries(views)){
      const size=act==='move'?2:act==='window'?7:5
      if(!/^[1-9][0-9]{0,6}$/.test(id)||!Array.isArray(v)||
         !v.slice(0,size).every(n=>Number.isFinite(n)&&Math.abs(n)<=32))return fail('Invalid window.')
      if(v.length!==size){
        const plan=v[size]
        if(act==='window' && v.length===8 && Array.isArray(plan?.panels)){
          const {panels,tilt}=plan
          if(!Number.isFinite(tilt)||Math.abs(tilt)>.35||panels.length>64||panels.length%4||
             (panels.length>0&&panels.length<8)||!panels.every((n:unknown,i:number)=>typeof n==='number'&&Number.isFinite(n)&&
               (i%4<2?n>=-1&&n<=2:n>=.0001&&n<=1.00001)))return fail('Invalid screen geometry.')
          v[size]={panels,tilt}
        }else{
          if(act==='move'||v.length!==size+1||!validFlight(plan))return fail('Invalid flight.')
          v[size]={lanes:plan.lanes,pass:plan.pass}
        }
      }
      if(act==='reframe'||act==='window'){
        const [x,y,w,h,aspect]=v
        if(x<0||y<0||w<.0001||h<.0001||x+w>1.00001||y+h>1.00001||aspect<.04)return fail('Invalid crop.')
      }
    }
    const saved=await db.prepare(`UPDATE rooms SET drift=? WHERE code=? AND owner=? AND rev=? AND starts>0
      AND json_extract(drift,'$.game.visitAt') IS NULL
      AND (starts+16000>? OR instr(cues,'"explore":true')>0) RETURNING rev`)
      .bind(JSON.stringify(views),room,host,body.rev,now).first()
    return respond({ok:!!saved})
  }
  if(act==='strike'){
    const {id,midi,rev,at}=body
    if(!Number.isSafeInteger(id)||id<1||!Number.isInteger(midi)||midi<48||midi>96||
      !Number.isSafeInteger(rev)||!Number.isSafeInteger(at))return fail('Invalid piano key.')
    if(rev!==owner.rev||at<now-1450||at>now+400)return respond({ok:false,late:true})
    // Append atomically so multiple fingers can play without overwriting each other.
    // The queue is bounded, and only this guest's own poll can read it.
    const note:Note={key:crypto.randomUUID(),midi,rev,at}
    const result=await db.prepare(`UPDATE phones SET notes=json_insert(
      CASE WHEN json_array_length(notes)>=10 THEN json_remove(notes,'$[0]') ELSE notes END,
      '$[#]',json(?)) WHERE room=? AND id=? AND touched>?
      AND EXISTS(SELECT 1 FROM rooms WHERE code=? AND rev=?) RETURNING piano`)
      .bind(JSON.stringify(note),room,id,now-windowMs,room,rev).first<{piano:number}>()
    return respond({ok:!!result,piano:result?clientCapabilities(result.piano).piano:undefined})
  }
  if(act==='status'){
    const list=await db.prepare('SELECT id,seen,touched,sound,aspect,piano FROM phones WHERE room=? AND touched>? ORDER BY id').bind(room,now-windowMs).all<{piano:number}>()
    return respond({phones:list.results.map(p=>({...p,...clientCapabilities(p.piano)})),rev:owner.rev,expires:owner.expires,game:owner.game?JSON.parse(owner.game):undefined})
  }
  if(act==='close'){
    await db.prepare('DELETE FROM rooms WHERE code=? AND owner=?').bind(room,host).run()
    return respond({ok:true})
  }
  if(act==='paint'){
    const cues=cleanCues(body.cues)
    if(!cues||!Number.isInteger(body.delay)||body.delay<0||body.delay>8000)return fail('Invalid colour sequence.')
    const entries=Object.entries(cues)
    let state='{}'
    if(entries.some(([,steps])=>steps[0].scene?.kind==='catch')){
      if(!entries.every(([,steps])=>steps[0].scene?.kind==='catch'))return fail('Choose a role for every display.')
      const chase=entries.some(([,steps])=>steps[0].scene?.chase===true)
      const runners=entries.filter(([,steps])=>steps[0].scene?.role==='house')
      if(chase&&(runners.length!==1||entries.length>7||!entries.every(([,steps])=>steps[0].scene?.chase)))
        return fail('Choose one thief phone and up to six stage screens.')
      const game={visitAt:0,target:chase?Number(runners[0][0]):0,side:1,releaseAt:0,score:0,
        ...(chase?{chase:{seq:0,x:.12,y:.43,u:.86,v:.38,lock:0,live:false,at:now,finish:0}}:{})}
      state=JSON.stringify({game,bells:entries.some(([,steps])=>!!steps[0].bells)})
    }
    const start=body.delay===0&&state==='{}'?0:Date.now()+body.delay
    // A manual identification colour, even from a second or stale desk,
    // cannot overwrite a running game. Blackout and show changes still work.
    const solid=entries.some(([,steps])=>steps.length===1&&!steps[0].scene&&steps[0].color!==off.color)
    const guard=solid?" AND json_extract(drift,'$.game') IS NULL":""
    const rev=await db.prepare("UPDATE rooms SET drift=?,cues=?,starts=?,rev=rev+1 WHERE code=? AND owner=?"+guard+" RETURNING rev").bind(state,JSON.stringify(cues),start,room,host).first<{rev:number}>()
    if(!rev&&solid)return fail('Stop the game before lighting a device.',409)
    if(!rev)return closed()
    return respond({rev:rev.rev,start})
  }
  return fail('Unknown action.')
}
