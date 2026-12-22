// A continuous winter panorama. All lengths are in units of 1/1000 of
// the sky height, so the same painted world can be viewed on many screens.
export function drawWinter(ctx,width,height) {
  if(!(width>0 && height>0))return
  const W=Math.round(1000*width/height), tau=2*Math.PI
  let seed=9137
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  const sin=Math.sin
  const fill=c=>{ctx.fillStyle=c;ctx.fill()}
  const rect=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(x,y,w,h)}
  const poly=(c,...a)=>{
    ctx.beginPath();ctx.moveTo(a[0],a[1])
    for(let i=2;i<a.length;i+=2)ctx.lineTo(a[i],a[i+1])
    ctx.closePath();fill(c)
  }
  const disk=(x,y,r,c)=>{ctx.beginPath();ctx.arc(x,y,r,0,tau);fill(c)}
  function glow(x,y,r,c) {
    const d=ctx.createRadialGradient(x,y,0,x,y,r)
    d.addColorStop(0,c);d.addColorStop(1,c.slice(0,7)+'00')
    rect(x-r,y-r,2*r,2*r,d)
  }
  function wash(top,bottom,...colors) {
    const d=ctx.createLinearGradient(0,top,0,bottom)
    colors.forEach((c,i)=>d.addColorStop(i/(colors.length-1),c))
    return d
  }
  const spark=(x,y,r,c)=>{
    poly(c,x,y-r,x+.15*r,y-.14*r,x+.77*r,y,x+.15*r,y+.14*r,
      x,y+r,x-.15*r,y+.14*r,x-.77*r,y,x-.15*r,y-.14*r)
  }
  ctx.save()
  ctx.scale(height/1000,height/1000)
  rect(0,0,W+2,1000,wash(0,795,'#070c3a','#171e65','#2b438f','#4f82c7','#9eeaff'))
  for(let x=60;x<W+500;x+=1080){
    glow(x,390,490,'#682ab550')
    glow(x+540,230,455,'#00ecff27')
  }

  // Soft main body and thin striations along the lower folds of the aurora.
  for(const [offset,phase,col,amp] of [[116,1.7,'#ac6dff',64],[192,0,'#28ffcb',72],[229,.66,'#59fbff',47]]){
    const edge=x=>offset+amp*sin(x*.0061+phase)+29*sin(x*.0103+phase*.52)+15*sin(x*.0151)
    ctx.save()
    ctx.globalCompositeOperation='screen'
    for(let i=0;i<10;i++){
      const lift=(i-1)*20
      ctx.beginPath();ctx.moveTo(-130,-260)
      for(let x=-5;x<W+12;x+=9)ctx.lineTo(x-lift*.31,edge(x)-lift)
      ctx.lineTo(W+130,-260);ctx.closePath()
      fill(wash(-145-lift,offset+80-lift,col+'00',col+'04',col+'0c'))
    }
    for(let x=0;x<W+100;x+=4+rand()*6){
      const y=edge(x)-rand()*20,len=35+rand()*125
      poly(wash(y-len,y,col+'00',col+'15',col+'02'),x,y,x-len*.31,y-len,x-len*.31+3,y-len,x+2,y)
    }
    ctx.restore()
  }
  const mx=W*.794,my=130,mr=Math.min(48,W*.091)
  for(let i=0;i<W*.114;i++){
    const x=rand()*W,y=rand()*690,r=rand()
    if(Math.hypot(x-mx,y-my)<mr+12)continue
    const c=rand()>.8?'#ffedac':'#d2fcff'
    if(r>.915){
      const s=6+rand()*8
      glow(x,y,s*1.8,c+'45');spark(x,y,s,c);disk(x,y,1.5,'#ffffff')
    }else disk(x,y,.65+r*1.38,c+(r<.4?'73':'da'))
  }
  glow(mx,my,mr*3.4,'#fff0b360')
  glow(mx,my,mr*1.45,'#ffdc8373')
  ctx.save();ctx.translate(mx,my);ctx.rotate(-.36);ctx.scale(mr,mr)
  ctx.beginPath();ctx.moveTo(.24,-.97)
  ctx.bezierCurveTo(-1.24,-1.2,-1.43,.92,-.06,1)
  ctx.bezierCurveTo(.45,1.04,.91,.65,.99,.2)
  ctx.bezierCurveTo(.26,.82,-.56,-.37,.24,-.97)
  fill('#fff6c6');ctx.restore()

  // Faceted, back-lit mountain ridges with little streaks of snow.
  for(let x=-100;x<W+240;x+=133+rand()*105) {
    const y=624+rand()*114,a=104+rand()*112
    poly('#638ccc',x-a*1.4,837,x,y,x+a*1.62,837)
    poly('#465ba5',x,y,x+a*1.62,837,x+26,837,x+6,y+46)
    poly('#cbf4ff',x-a*.46,y+(837-y)*.329,x,y,x+a*.46,y+(837-y)*.284,
      x+a*.21,y+29,x+a*.24,y+45,x+7,y+22,x-8,y+41,x-11,y+27)
    poly('#9dceef',x,y,x+a*.46,y+(837-y)*.284,x+a*.21,y+29,x+a*.24,y+45,x+7,y+22)
  }
  const bank=(fn,c)=>{
    ctx.beginPath();ctx.moveTo(-4,1004)
    for(let x=-4;x<W+15;x+=9)ctx.lineTo(x,fn(x))
    ctx.lineTo(W+5,1004);fill(c)
  }
  for(let k=0;k<2;k++){
    const floor=x=>785+k*57+21*sin(x*.011+k*4)+10*sin(x*.019)
    const color=k?'#243b83':'#3e65a4'
    bank(floor,color)
    for(let x=-15;x<W+24;x+=9+rand()*10){
      const y=floor(x)+6,r=22+rand()*64
      poly(color,x-r*.28,y,x,y-r,x+r*.28,y)
      poly(color,x-r*.21,y-r*.31,x,y-r*1.21,x+r*.21,y-r*.31)
    }
  }
  bank(x=>839+11*sin(x*.014),wash(821,985,'#ddfaff','#78abe6','#455caa'))

  function pine(x,y,h) {
    ctx.save();ctx.translate(x,y);ctx.scale(h/100,h/100)
    rect(-2,-17,4,18,'#1b2152')
    for(let i=3;i>=0;i--){
      const t=i*17-101,r=12+i*4.9
      poly('#112355',0,t,-r,t+39,-r*.38,t+36,-r*.53,t+40,0,t+38,r*.4,t+40,r*.31,t+35,r,t+38)
      poly('#1c3d75',0,t,-r,t+39,-r*.32,t+33,0,t+37)
      poly('#82bfef',0,t,-r,t+33,-r*.46,t+27,-r*.52,t+31,0,t+24,r*.43,t+29,r*.32,t+25,r,t+31)
      poly('#e4fbff',0,t,-r,t+33,-r*.31,t+23,-r*.41,t+28,0,t+20,r*.75,t+25)
    }
    ctx.restore()
  }
  function chalet(x,y,s) {
    ctx.save();ctx.translate(x,y);ctx.scale(s,s)
    poly('#6084c9',-85,0,65,-1,96,8,-61,10)
    for(let i=0;i<5;i++)disk(31+sin(i)*4,-87-i*8,3+i*1.6,'#d3ebff42')
    rect(25,-84,13,36,'#482955');rect(23,-88,17,5,'#d9f5ff')
    rect(-30,-54,96,55,'#623457')
    poly('#ac5154',-72,1,-72,-44,-31,-84,9,-44,9,1)
    poly('#272354',-36,-87,24,-87,77,-42,9,-42)
    poly('#b4ddff',-82,-43,-36,-91,28,-91,78,-46,11,-46,-31,-81,-78,-38)
    poly('#fffaff',-85,-44,-36,-94,27,-94,34,-88,-33,-88,-81,-40)
    rect(-42,-34,19,35,'#44244a')
    rect(-39,-31,13,16,'#ffbc5e')
    disk(-26,-8,1.5,'#ffcd52')
    for(const [u,v] of [[-57,-24],[-10,-24],[25,-24],[51,-24],[-32,-56]]){
      glow(u,v,27,'#ffb02a8a')
      rect(u-7,v-9,14,18,'#ffbd59')
      rect(u-6,v-8,12,16,'#fff2a4')
      rect(u-.9,v-9,1.8,18,'#9c4a49')
      rect(u-7,v-.9,14,1.8,'#9c4a49')
    }
    for(let n=0;n<9;n++)disk(10+n*7.5,-42+sin(n*.39)*4,1.8,n%2?'#ffbc56':'#fffacd')
    glow(-31,0,37,'#fff1895e')
    ctx.restore()
  }
  const count=Math.max(1,Math.round(W/890)),span=W/count
  for(let j=0;j<count;j++){
    const x=span*(j+(j%2 ? .63 : .33)+.09*rand()),y=871+rand()*26
    const s=Math.min(1,span/380)
    pine(x-120*s,y,148*s);pine(x+132*s,y-5,180*s)
    chalet(x,y,s*(.82+rand()*.25))
    pine(x+96*s,y+7,94*s)
    if(span>525 && j%2)chalet(x-195,y+10,.68)
  }
  bank(x=>919+21*sin(x*.012+1.1),wash(900,1000,'#d6f2ff','#95c9ff','#7484de'))
  for(let x=0;x<W;x+=10+rand()*14){
    const y=950+rand()*45
    if(rand()>.91)spark(x,y,6,'#ffffff')
    else disk(x,y,rand()*2,'#e8faff')
  }
  for(let x=5;x<W+75;x+=440+rand()*250) {
    pine(x-38,991,136+rand()*48);pine(x+9,985,167+rand()*61)
    pine(x+64,991,102+rand()*44)
  }
  // One decorated spruce in the entire village.
  const tx=W*.63,ty=950,th=Math.min(305,W*.63)
  glow(tx,ty-th*.56,th*.75,'#ffbd5438')
  pine(tx,ty,th)
  for(let row=1;row<=4;row++){
    const rad=th*(.063+row*.028)
    for(let n=0;n<=3+row*2;n++){
      const q=2*n/(3+row*2)-1
      const px=tx+q*rad,py=ty-th*(.937-row*.167)+th*.041*(1-q*q)
      const col=['#ffe07b','#ff637d','#72fff0'][(n+row)%3]
      glow(px,py,th*.043,col+'b0')
      disk(px,py,th*.011,col)
    }
  }
  glow(tx,ty-th,th*.21,'#ffcc59d5')
  spark(tx,ty-th,th*.098,'#fff4a3')
  bank(x=>976+11*sin(x*.015+.3),wash(962,1000,'#e2fbff','#acd4fe'))
  ctx.restore()
}
