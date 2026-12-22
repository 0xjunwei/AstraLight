// Draw in short-edge units so a rotation mid-drop keeps the same timeline.
const {min,max,sin,cos,PI}=Math
const fraction=(v,a,b)=>max(0,min(1,(v-a)/(b-a)))
function ease(v,a,b){
  const f=fraction(v,a,b)
  return f*f*(3-2*f)
}
function paint(c,x,y,w,h,colors){
  const g=c.createLinearGradient(x,y,x+w,y+h)
  colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color))
  return g
}
function halo(c,x,y,r,color){
  const g=c.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00')
  c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)
}
function box(c,x,y,w,h,r,fill){
  c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill()
}
function star(c,x,y,r,color){
  c.fillStyle=color;c.beginPath()
  c.moveTo(x,y-r);c.quadraticCurveTo(x,y,x+r*.78,y)
  c.quadraticCurveTo(x,y,x,y+r);c.quadraticCurveTo(x,y,x-r*.78,y)
  c.quadraticCurveTo(x,y,x,y-r);c.fill()
}
const satin=['#a94d18','#ffcd48','#fff5af','#ffda5a','#cf7119']
const red=['#900e35','#f53242','#ff5151','#e42643','#890721']
function lid(c){
  c.save()
  box(c,-77,-18,154,24,5,paint(c,-77,0,154,0,red))
  box(c,-77,-18,154,3,2,'#ffa475')
  box(c,-14,-18,28,24,1,paint(c,-14,0,28,0,satin))
  for(let i=0;i<2;i++){
    c.scale(-1,1)
    c.fillStyle=paint(c,28,-56,0,39,satin)
    c.beginPath();c.moveTo(1,-18);c.bezierCurveTo(8,-59,51,-73,51,-44)
    c.bezierCurveTo(54,-23,31,-18,1,-18);c.fill()
    c.fillStyle=paint(c,28,-42,0,23,['#7c2911','#b34f0a','#ffdc5a'])
    c.beginPath();c.moveTo(6,-21);c.bezierCurveTo(29,-51,57,-55,41,-35)
    c.quadraticCurveTo(34,-24,6,-21);c.fill()
  }
  box(c,-12,-39,24,22,7,paint(c,-11,-38,17,25,satin))
  star(c,-7,-34,8,'#fffeda')
  c.restore()
}
function wrapping(c,open){
  box(c,-70,0,140,80,7,paint(c,-70,0,140,0,red))
  for(let i=-3;i<=3;i++)for(let j=0;j<4;j++){
    star(c,18*i+((j%2)*2-1)*4,13+j*18,3,'#ffdb906b')
  }
  box(c,-12,0,24,80,1,paint(c,-12,0,24,0,satin))
  box(c,-70,0,140,10,2,'#6105215e')
  if(open>0){
    c.save();c.globalAlpha=open
    box(c,-70,-4,140,11,5,'#ffdd71')
    box(c,-66,-3,132,6,3,'#fffde0')
    halo(c,0,-4,70,'#fffec1d9')
    c.restore()
  }
}
function ticket(c,t){
  // A scalloped edge, a hand-drawn terminal icon and a souvenir label.
  const outline=d=>{
    const w=174-d,h=89-d
    c.beginPath();c.moveTo(-w+18,-h)
    c.arcTo(w,-h,w,0,18);c.arc(w,0,11+d,-PI/2,PI/2,true)
    c.arcTo(w,h,0,h,18);c.arcTo(-w,h,-w,0,18)
    c.arc(-w,0,11+d,PI/2,-PI/2,true);c.arcTo(-w,-h,0,-h,18);c.closePath()
  }
  outline(0)
  c.fillStyle=paint(c,-130,-90,225,180,['#ffce70','#fff8bb','#b37331','#fff9b9','#fba944']);c.fill()
  outline(3)
  c.fillStyle=paint(c,-95,-82,112,185,['#113955','#101832','#201337']);c.fill()
  outline(8);c.lineWidth=.8;c.strokeStyle='#ffdf8994';c.stroke()
  c.lineCap='round';c.lineJoin='round'
  c.strokeStyle='#79fbea';c.lineWidth=2.7
  box(c,-21,-66,42,34,10,'#0b1c30');c.stroke()
  c.beginPath();c.moveTo(-10,-55);c.lineTo(-4,-49);c.lineTo(-10,-43)
  c.moveTo(1,-43);c.lineTo(10,-43);c.stroke()
  for(const side of [-1,1]){
    star(c,side*47,-50,5+sin(t*4), '#ffe492')
    star(c,side*62,-50,3,'#fffad6')
    box(c,side*90-24,-50,48,.8,.4,'#ffdd7966')
    star(c,side*91,50,5,'#ffe492')
  }
  c.textAlign='center';c.textBaseline='middle'
  c.fillStyle=paint(c,0,-18,0,50,['#fffbe2','#ffdd7a'])
  c.font='bold 43px -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif'
  c.fillText('Codex Reset',0,5,289)
  box(c,-69,35,138,30,15,'#94f3e4')
  c.font='bold 15px -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif'
  c.fillStyle='#092334';c.fillText('DEMO GIFT',0,51)
  star(c,140,-80,11+5*sin(4*t),'#fffada')
  star(c,-143,80,8+4*sin(3*t),'#fffada')
}

export function drawGift(c,width,height,ms){
  if(!(width>0&&height>0&&ms>=0))return
  const t=ms*.001,s=min(width,height)/400
  const w=width/s,h=height/s
  const land=fraction(t,0,.88),bounce=fraction(t,.88,1.2)
  const open=ease(t,1.2,1.58),reveal=ease(t,1.32,2.04)
  const ground=152+min(80,(h-400)*.14)
  const y=-.18*h+(ground+.18*h)*land**2-24*sin(bounce*PI)
  c.save();c.setTransform(s,0,0,s,width/2,height/2)
  c.globalCompositeOperation='source-over'
  if(t>1.21){
    c.globalAlpha=ease(t,1.21,2.12)
    c.fillStyle='#050d25';c.fillRect(-w/2,-h/2,w,h)
    halo(c,-42,-60,315,'#145365cd');halo(c,57,104,238,'#612245a0')
    for(let i=1;i<=95;i++){
      const x=sin(i*67)*w*.5,a=(t*(9+i%6)+i*143.3)%h
      c.globalAlpha=open*(.5+.45*sin(t*2+i))
      star(c,x,a-h*.5,i%6===0?6:2,i%2?'#fff4ac':'#91faff')
    }
  }
  c.globalAlpha=1
  if(open>0){
    const light=1-reveal*.65
    halo(c,0,y-80,165,'#ffbd52ad')
    c.save();c.translate(0,y-80)
    for(let i=0;i<16;i++){
      c.rotate(Math.PI/8)
      c.globalAlpha=light*open*.5
      c.fillStyle=paint(c,0,0,0,-270,['#fffbb6','#ffe58800'])
      c.beginPath();c.moveTo(0,0);c.lineTo(-23,-270);c.lineTo(23,-270);c.fill()
    }
    c.restore()
    c.save()
    c.translate(0,y-80+(-40-(ground-152)*.4-y+80)*reveal+sin(t*3)*3*reveal)
    c.scale(.16+.84*reveal,.13+.87*reveal)
    c.rotate(-.19*(1-reveal))
    c.globalAlpha=reveal
    ticket(c,t)
    c.restore()
  }
  c.save();c.translate(0,y)
  c.rotate((1-land)*-.39+.065*sin(bounce*PI*2))
  const size=.12+.88*ease(t,0,.67)
  c.scale(size,size*(1-.14*sin(bounce*PI*2)))
  c.translate(0,-80)
  wrapping(c,open)
  if(open){
    const p=fraction(t,1.2,2.18)
    c.translate(124*(1-(1-p)**2),60*p-144*sin(p*PI))
    c.rotate(p*1.35)
    c.scale(1-.34*p,1-.34*p)
  }
  lid(c)
  c.restore()
  if(t>1.2&&t<3.6){
    for(let i=0;i<36;i++){
      const u=fraction(t,1.2+(i%7)*.05,3.18+(i%7)*.05)
      const x=sin(i*7.1)*230*u,y=ground-75-(178+i%5*44)*4*u*(1-u)+130*u
      c.globalAlpha=sin(u*PI)*(1-.96*reveal)
      star(c,x,y,3+i%5,i%3?'#ffd75c':'#fffada')
    }
  }
  c.restore()
}
