// A strand of ten jewel lights is the cabin's address. Eight vary by house.
// A shortened quaternary Hamming code gives every pair of addresses at
// least three different panes. All 600 possible device numbers are unique.
const lamps=['#ff22cc','#00eaff','#29f248','#ffb00a']
const words=[]
for(let i=0;i<1024;i++){
  const a=i&3,b=i>>2&3,c=i>>4&3,d=i>>6&3,e=i>>8
  const w=[0,a,b,c,d,e,a^b^d^e,a^c^d^[0,2,3,1][e],b^c^d^[0,3,1,2][e],1]
  // In a compressed camera frame, adjacent panes of the same colour
  // can merge. Choose the opposite pair of end lights if necessary.
  if(w[1]===0||w[8]===1){
    if(w[1]===1||w[8]===0)continue
    w[0]=1;w[9]=0
  }
  const changes=w.reduce((n,v,j)=>n+Number(j>0&&v!==w[j-1]),0)
  const grade=changes-5*Number(a===0)-5*Number(w[8]===1)-3*Number(new Set(w).size<4)
  words.push({w,grade})
}
words.sort((a,b)=>b.grade-a.grade)
const {sin,cos,min,max,PI}=Math
const row=.704, left=.095, stride=.09
const backdrops=new WeakMap()
function cabin(c,W,H,id){
  const u=min(W,H),t=PI*2
  const grad=(y,z,...colors)=>{
    const g=c.createLinearGradient(0,H*y,0,H*z)
    colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v))
    return g
  }
  const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(W*x,H*y,W*w,H*h)}
  const disk=(x,y,r,color)=>{
    c.fillStyle=color;c.beginPath();c.arc(x*W,y*H,r,0,t);c.fill()
  }
  function glow(x,y,r,color){
    const g=c.createRadialGradient(x*W,y*H,0,x*W,y*H,r)
    g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00')
    disk(x,y,r,g)
  }
  function poly(color,...p){
    c.fillStyle=color;c.beginPath()
    for(let i=0;i<p.length;i+=2)c.lineTo(p[i]*W,p[i+1]*H)
    c.closePath();c.fill()
  }
  const sky=grad(0,.74,'#080d30','#233877','#678de2','#bcadf1')
  rect(0,0,1,1,sky)
  glow(.21,.33,u*.49,'#46efca62')
  glow(.82,.2,u*.34,'#ffda8388')
  disk(.82,.2,u*.064,'#fff3c9')
  for(let i=1;i<76;i++){
    const x=.5+.5*sin(i*41),y=.27+.25*cos(i*51)
    disk(x,y,u*(i%8?.0015:.003),'#fffdce')
  }
  for(let i=0;i<35;i++){
    const x=i/34,h=(.20+.17*sin(i*62))*min(1,1.1*W/H)
    for(let k=0;k<4;k++){
      const v=.73-h+h*.17*k,d=(k+2)*.009
      poly(i%2?'#183264':'#224e83',x-d,v+.5*h,x,v,x+d,v+.5*h)
      poly('#bbddff',x-d*.68,v+.33*h,x,v,x+d*.68,v+.33*h,x,v+.23*h)
    }
  }
  rect(0,.743,1,.26,grad(.74,1,'#e4f3ff','#729de5','#335798'))
  poly('#365078',0,.82,.93,.80,1,.89,.16,.92)
  poly('#ffe2b7',.44,.81,.56,.81,.8,1,.25,1)
  rect(.04,.59,.92,.261,grad(.59,.84,'#411c32','#8c3d34','#bc6448'))
  for(let i=0;i<11;i++)rect(.04,.605+i*.022,.92,.004,'#472241aa')
  for(const x of [.04,.934])rect(x,.594,.026,.262,'#442335')
  rect(.43,.765,.14,.092,'#301833')
  rect(.444,.77,.112,.087,'#ba243e')
  disk(.525,.806,.006*u,'#ffca49')
  rect(.392,.848,.216,.017,'#ffe7da')
  rect(.38,.865,.24,.018,'#8ab1da')
  rect(.198,.386,.089,.152,'#743042')
  rect(.185,.37,.115,.025,'#321c38')
  rect(.181,.362,.123,.019,'#f9f2ff')
  poly('#271632',.002,.619,.5,.383,.998,.619)
  poly(grad(.43,.61,'#6b2338','#b65332'),.067,.61,.5,.407,.933,.61)
  for(let i=1;i<=7;i++)rect(.5-i*.052,.43+i*.022,i*.104,.003,'#5a2134a0')
  poly('#9dcaff',.002,.608,.5,.351,.998,.608,.996,.581,.5,.327,.004,.581)
  poly('#fffaff',0,.588,.5,.341,1,.588,.993,.561,.5,.317,.007,.561)
  for(let i=0;i<41;i++){
    const x=.012+i*.0244,y=.345+.484*Math.abs(x-.5)
    disk(x,y,u*(.006+.005*(sin(i*34)+1)),'#ecfaff')
    if(i%2)disk(x,y+.04,u*.007,['#ff98ad','#ffffaf','#9dffed'][(i>>1)%3])
  }
  const radius=min(.066*H,.113*W)
  glow(.5,.517,radius*2.1,'#ffb23ccc')
  disk(.5,.517,radius*1.12,'#422039')
  disk(.5,.517,radius,'#fff2c3')
  disk(.5,.517,radius*.87,'#ffbc48')
  rect(.5-.045*radius/W,.517-radius/H,.09*radius/W,radius*2/H,'#713237')
  rect(.5-radius/W,.517-.045*radius/H,radius*2/W,.09*radius/H,'#713237')
  rect(.038,.607,.924,.183,'#131431')
  rect(.036,.60,.928,.016,'#5c3042')
  rect(.035,.784,.93,.012,'#ffdfb0')
  // Garlands and window sills stay outside the sampled light centres.
  const eave=.698-.58*min(.125,W*.092/H)
  if(eave>.636){
    for(let j=0;j<10;j++){
      const x=left+stride*j
      c.beginPath();c.moveTo((x-.045)*W,.622*H)
      c.quadraticCurveTo(x*W,eave*H,(x+.045)*W,.622*H)
      c.strokeStyle='#287864';c.lineWidth=u*.012;c.stroke()
      disk(x,(eave+.622)/2,u*.0065,'#ffd885')
    }
  }
  const word=words[id-1]?.w||words[0].w
  const w=W*.060,h=min(H*.125,W*.092)
  for(let i=0;i<10;i++){
    const x=left+stride*i,y=row,color=lamps[word[i]]
    glow(x,y,min(w,h)*.85,color+'4f')
    c.fillStyle=color;c.beginPath()
    c.roundRect(x*W-w*.5,y*H-h*.5,w,h,min(w,h)*.23);c.fill()
    rect(x-.023,y-.46*h/H,.046,.07*h/H,'#ffffff69')
    rect(x-.034,y+.55*h/H,.068,.06*h/H,'#ffdcac')
    if(i<9)rect(x+.043,.613,.004,.17,'#544463')
  }
  for(const x of [.02,.98]){
    glow(x,.824,u*.104,'#ffbe56a9')
    rect(x-.003,.799,.006,.1,'#361e39')
    rect(x-.009,.783,.018,.028,'#fff6a4')
  }
  for(let i=0;i<23;i++)disk(.5+.5*sin(i*6.4),.953+.05*cos(i*48),u*.004,'#fcffff')
}
export function drawHouse(ctx,width,height,id,ms=0){
  if(!(width>0&&height>0))return
  let cache=backdrops.get(ctx)
  if(!cache||cache.id!==id||cache.canvas.width!==width||cache.canvas.height!==height){
    const canvas=document.createElement('canvas')
    canvas.width=width;canvas.height=height
    cabin(canvas.getContext('2d'),width,height,id)
    backdrops.set(ctx,cache={canvas,id})
  }
  ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1
  ctx.drawImage(cache.canvas,0,0)
  const t=ms/1000,u=min(width,height)
  function disk(x,y,r){
    ctx.beginPath();ctx.arc(width*x,height*y,r,0,2*PI);ctx.fill()
  }
  ctx.fillStyle='#f2ffff'
  for(let i=0;i<10;i++){
    const p=(i*.1+t*.29)%1
    ctx.globalAlpha=.16*(1-p)
    disk(.24-.105*p+.017*sin(p*10+t),.36-.18*p,(.014+.044*p)*u)
  }
  for(let i=1;i<=68;i++){
    const x=.5+.5*sin(i*51)+.024*cos(i+t),y=(i*.618+t*(.039+.002*(i%11)))%1
    if(y>.615&&y<.788)continue
    ctx.globalAlpha=.61+.35*sin(i+t);disk(x,y,u*(.002+.001*(i%4)))
  }
  ctx.restore()
}

// Components provide the two ends. Sample the projected panes rather than
// require perfect rectangles or identical exposure across the room.
function hue(r,g,b){
  const hi=max(r,g,b),lo=min(r,g,b),d=hi-lo
  if(hi<78||d<35||d<hi*.17)return 0
  if(g===lo&&r-g>.42*d&&b-g>.34*d)return 1
  if(r===lo&&g-r>.54*d&&b-r>.59*d)return 2
  if(g===hi&&g-b>.39*d&&g-r>.41*d)return 3
  if(r===hi&&g-b>.23*d&&r-b>.72*d)return 4
  return 0
}
// Reuse the frame scratch arrays. The classification pass overwrites every
// entry before the connected component scan, including after camera resize.
let mask=new Uint8Array(0),queue=new Int32Array(0)
function endpoints(raw,w,h,pip=false){
  const n=w*h,ends=pip?[[],[],[],[],[]]:[[],[]]
  if(mask.length<n){mask=new Uint8Array(n);queue=new Int32Array(n)}
  for(let i=0,k=0;i<n;i++,k+=4){
    if(pip){mask[i]=pipHue(raw[k],raw[k+1],raw[k+2]);continue}
    const v=hue(raw[k],raw[k+1],raw[k+2])
    mask[i]=(v===1||v===2)&&max(raw[k],raw[k+1],raw[k+2])>=100?v:0
  }
  for(let i=0;i<n;i++){
    if(!mask[i])continue
    const v=mask[i]
    mask[i]=0;queue[0]=i
    let size=1,x0=w,x1=0,y0=h,y1=0,sx=0,sy=0
    for(let j=0;j<size;j++){
      const k=queue[j],x=k%w,y=(k/w)|0
      sx+=x;sy+=y;x0=min(x,x0);x1=max(x,x1);y0=min(y,y0);y1=max(y,y1)
      for(let a=0;a<4;a++){
        if((a===0&&!x)||(a===1&&x+1===w))continue
        const m=k+(a===0?-1:a===1?1:a===2?w:-w)
        if(m<n&&mask[m]===v){mask[m]=0;queue[size++]=m}
      }
    }
    const cw=x1-x0+1,ch=y1-y0+1
    if(pip){
      if(size>=4&&cw>=2&&ch>=2&&size>=cw*ch*.25&&cw<=ch*6&&ch<=cw*4&&cw<w*.39)
        ends[v-1].push({x:sx/size+.5,y:sy/size+.5,cw,ch,size})
      continue
    }
    if(size<4||cw<2||ch<2||size<cw*ch*.37||cw>ch*2.9||ch>cw*3||cw>w*.15)continue
    ends[v-1].push({x:sx/size+.5,y:sy/size+.5,cw,ch})
  }
  if(pip)return ends.map(list=>list.sort((a,b)=>b.size-a.size).slice(0,28))
  return ends.map(list=>list.sort((a,b)=>b.cw-a.cw).slice(0,160))
}
export function detectHouses(raw,w,h,ids){
  const found=new Map()
  if(!ids?.length||raw?.length!==4*w*h)return found
  const valid=ids.filter(n=>n>=1&&n<=600&&Number.isInteger(n))
  const [starts,ends]=endpoints(raw,w,h)
  const picks=[],digits=new Int8Array(10)
  for(const a of starts)for(const b of ends){
    const dx=b.x-a.x,dy=b.y-a.y,step=Math.hypot(dx,dy)/9
    if(step<3.1||Math.abs(dy)>Math.abs(dx)*.6||
       min(a.cw,b.cw)<step*.3||max(a.cw,b.cw)>step*1.76||
       min(a.ch,b.ch)<step*.23||max(a.ch,b.ch)>step*2.04)continue
    // A reflection can bleach a narrow band through the lights. Retry a
    // parallel line above and below only when the centre didn't decode.
    const margin=min(a.ch,b.ch,step)*.26
    let best
    scan: for(const shift of margin>=1.3?[0,-margin,margin]:[0]){
      for(const bend of [0,-.028,.028,-.056,.056]){
        let read=0,contrast=0
        for(let i=0;i<10;i++){
          const q=i/9,u=q+4*q*(1-q)*bend,x=a.x+dx*u-shift*dy/(9*step),y=a.y+dy*u+shift*dx/(9*step)
          let r=0,g=0,bl=0
          for(let j=-1;j<=1;j++){
            const off=4*(Math.floor(x+j*dx*.014)+w*Math.floor(y+j*dy*.014))
            r+=raw[off];g+=raw[off+1];bl+=raw[off+2]
          }
          const digit=hue(r/3,g/3,bl/3)-1
          digits[i]=digit
          if(digit>=0)read++
          if(i<9){
            const k=4*(Math.floor(x+dx/18)+w*Math.floor(y+dy/18))
            if(max(r,g,bl)/3>max(raw[k],raw[k+1],raw[k+2])+19)contrast++
          }
        }
        if(read<8||contrast<2)continue
        // End lights on a few cabins run from cyan to magenta.
        if(dx<0)digits.reverse()
        for(const id of valid){
          const word=words[id-1].w
          let errors=10-read
          for(let i=0;i<10&&errors<=2;i++)if(digits[i]>=0&&digits[i]!==word[i])errors+=2
          const score=.93+.007*contrast-.08*errors-.3*Math.abs(bend)
          if(errors<=2&&(!best||score>best.confidence))best={id,confidence:score}
        }
        if(best?.confidence>.95)break scan
      }
      if(best)break
    }
    if(best)picks.push({...best,a,b,step})
  }
  const used=new Set()
  for(const p of picks.sort((a,b)=>b.confidence-a.confidence)){
    const {a,b,id,confidence,step}=p
    if(found.has(id)||used.has(a)||used.has(b))continue
    // Reject shorter sub-patterns made from the inner panes of a cabin.
    const x=(a.x+b.x)/2,y=(a.y+b.y)/2
    if([...found.values()].some(v=>Math.abs(v.x*w-x)<(v.w*w+step*9.68)*.34&&
      Math.abs(v.y*h-y)<max(v.h*h,step)*1.6))continue
    used.add(a);used.add(b)
    found.set(id,{x:(a.x+b.x)/(2*w),y:(a.y+b.y)/(2*h),w:step*9.68/w,h:(a.ch+b.ch)/(2*h),confidence})
  }
  return found
}

// Only one player carries Pip. Five large, distinct lights make it possible
// to recover the strip from its middle even when a thumb hides either end.
const jewels=['#ff00b6','#00f5ff','#ffbe00','#352cff','#00ff2b']
const pipOrder=id=>id%2?[0,1,2,3,4]:[0,3,2,1,4]
export function drawPipStrip(c,w,h,id){
  c.save()
  c.fillStyle='#090b21'
  c.fillRect(0,h*.612,w,h*.186)
  const height=min(w*.169,h*.128),width=w*.151
  pipOrder(id).forEach((colour,i)=>{
    const x=w*(.5+(i-2)*.18)
    c.fillStyle=jewels[colour]
    c.beginPath()
    c.roundRect(x-width/2,h*.704-height/2,width,height,min(width,height)*.17)
    c.fill()
  })
  c.restore()
}
function pipHue(r,g,b){
  const hi=max(r,g,b),d=hi-min(r,g,b)
  if(hi<44||d<21||d<.092*hi)return 0
  if(r-g>.65*d&&b-g>.32*d)return 1
  if(g-r>.56*d&&b-r>.60*d)return 2
  if(r-b>.65*d&&g-b>.37*d)return 3
  if(b===hi&&(hi>144||d>hi*.63)&&b-g>.65*d&&b-r>.72*d)return 4
  if(g===hi&&g-r>.44*d&&g-b>.39*d)return 5
  return 0
}
// Distinct colour can still be present at a light whose edges merged with
// the room, or whose centre was split by a specular highlight.
function verifyLamp(raw,w,h,x,y,vx,vy,colour){
  let hits=0,other=0
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
    const u=Math.floor(x+.20*i*vx-.115*j*vy),v=Math.floor(y+.20*i*vy+.115*j*vx)
    if(u<0||u>=w||v<0||v>=h)continue
    const k=4*(u+v*w),c=pipHue(raw[k],raw[k+1],raw[k+2])
    if(c===colour+1)hits++
    else if(c)other++
  }
  return hits>=5?1:other>=6?-1:0
}
export function detectPip(raw,w,h,id,allowLegacy=true,prior=null){
  if(!Number.isInteger(id)||id<1||id>600||raw?.length!==w*h*4)return new Map()
  const components=endpoints(raw,w,h,true)
  const order=pipOrder(id),groups=order.map(i=>components[i])
  let best
  // Fit the known equally spaced sequence in either direction. Anchor on
  // well-separated centres so a one-pixel shift doesn't amplify too far.
  for(let i=0;i<3;i++)for(let j=i+2;j<5;j++){
    for(const a of groups[i])for(const b of groups[j]){
      const dx=(b.x-a.x)/(j-i),dy=(b.y-a.y)/(j-i),step=Math.hypot(dx,dy)
      if(step<3.25||step>w*.34||Math.abs(dx)<step*.18)continue
      const good=p=>p.size>step*step*.07&&p.size<step*step*1.72&&
        max(p.cw,p.ch)<step*2.25&&max(p.cw,p.ch)>step*.34
      if(!good(a)||!good(b))continue
      let n=0,sx=0,sy=0,sk=0,sk2=0,sxk=0,syk=0,err=0,area=0,seen=0
      for(let k=0;k<5;k++){
        const x=a.x+dx*(k-i),y=a.y+dy*(k-i)
        let picked,dist=.34*step
        for(const p of groups[k]){
          if(Math.abs(p.x-x)>dist||Math.abs(p.y-y)>dist||!good(p))continue
          const r=Math.hypot(p.x-x,p.y-y)
          if(r<dist){picked=p;dist=r}
        }
        if(!picked)continue
        seen|=1<<k;n++;sx+=picked.x;sy+=picked.y;sk+=k;sk2+=k*k
        sxk+=picked.x*k;syk+=picked.y*k;err+=dist/step;area+=picked.size
      }
      if(n<3)continue
      const denom=n*sk2-sk*sk,vx=(sxk*n-sk*sx)/denom,vy=(syk*n-sk*sy)/denom
      const x=(sx+(2*n-sk)*vx)/n,y=(sy+(2*n-sk)*vy)/n
      const length=Math.hypot(vx,vy)
      const mirrored=vx<0,tilt=mirrored?Math.atan2(-vy,-vx):Math.atan2(vy,vx)
      let lights=n,conflict=false
      for(let k=0;k<5;k++)if(!(seen&(1<<k))){
        const found=verifyLamp(raw,w,h,x+vx*(k-2),y+vy*(k-2),vx,vy,order[k])
        if(found>0)lights++
        if(found<0)conflict=true
      }
      const width=length*4.84/w
      // Three real measurements may continue a recent confirmed track.
      // Never infer a position from the prior alone or start from a triple.
      if(lights===3){
        if(!prior||conflict||err>.23||prior.mirrored!==mirrored||
           !(width/prior.w>.72&&width/prior.w<1.38)||
           Math.abs(tilt-(prior.tilt||0))>.42||
           !(Math.hypot(x-prior.x*w,y-prior.y*h)<min(.19*w,max(.055*w,5.5*length))))continue
      }
      const confidence=(lights===3?.81:lights===4?.90:.99)-err*.08-(lights-n)*.014
      if(!best||confidence>best.confidence)best={x:x/w,y:y/h,w:width,
        h:area/(n*length*.84*h),confidence,tilt,mirrored,lights}
    }
  }
  if(best)return new Map([[id,best]])
  if(!allowLegacy)return new Map()
  const legacy=detectHouses(raw,w,h,[id])
  if(legacy.has(id))Object.assign(legacy.get(id),{tilt:0,mirrored:false})
  return legacy
}
