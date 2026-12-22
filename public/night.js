// One scene in room coordinates, clipped by each participant's screen.
const tau=2*Math.PI,{sin,cos}=Math
const rand=i=>{const x=sin(13.14*i+23.7)*43891.57;return x-Math.floor(x)}
function glow(c,x,y,r,color,a=.7){
 const g=c.createRadialGradient(x,y,0,x,y,r)
 g.addColorStop(0,color);g.addColorStop(1,color+'00')
 c.save();c.globalAlpha*=a;c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);c.restore()
}
function dot(c,x,y,r,color){
 c.beginPath();c.arc(x,y,r,0,tau);c.fillStyle=color;c.fill()
}
function spark(c,x,y,r){
 c.save();c.translate(x,y);c.fillStyle='#fff6d5'
 c.beginPath();c.moveTo(0,-r*1.4)
 for(let i=0;i<4;i++){c.quadraticCurveTo(0,0,r,0);c.rotate(Math.PI/2)}
 c.fill();c.restore()
}
function lantern(c,x,y,k,t,i){
 c.save();c.translate(x,y);c.rotate(.12*sin(i+t*1.6));c.scale(k,k)
 const gold=i%3===1
 glow(c,0,0,168,gold?'#ffb034':'#ff5846',.48)
 c.fillStyle='#ffae42';c.fillRect(-2,43,4,21)
 c.fillRect(-3,-64,6,22)
 c.fillStyle='#fa5626';c.beginPath();c.moveTo(0,60);c.lineTo(-7,90);c.lineTo(7,90);c.fill()
 dot(c,0,61,5,'#ffe5a3')
 const g=c.createRadialGradient(0,12,3,0,0,60)
 g.addColorStop(0,'#fff8be');g.addColorStop(.33,gold?'#ffdc51':'#ffae37')
 g.addColorStop(.75,gold?'#ff8035':'#f22b35');g.addColorStop(1,'#8d1335')
 c.fillStyle=g;c.beginPath();c.ellipse(0,0,53,48,0,0,tau);c.fill()
 c.lineWidth=1.8;c.strokeStyle='#8c142057'
 for(let j=-2;j<=2;j++){
   c.beginPath();c.moveTo(7*j,-44);c.bezierCurveTo(27*j,-37,27*j,37,7*j,44);c.stroke()
 }
 c.fillStyle='#79213a'
 for(const s of [-1,1]){
   c.fillRect(-20,s*45-6,40,12);c.fillStyle='#ffe096';c.fillRect(-22,s*42-2,44,4);c.fillStyle='#79213a'
 }
 spark(c,0,3,14)
 c.restore()
}
function curtains(c,t,l,r,layer){
 const band=layer?320:465
 const spacing=8
 c.globalCompositeOperation='lighter'
 for(let x=Math.floor((l-30)/spacing)*spacing;x<r+25;x+=spacing){
   const a=x*.004-t*.67+layer*2.5
   const bottom=band+112*sin(a)+48*cos(a*2.1+t*.53)+30*sin(.014*x+t*.51)
   const h=310+92*sin(.013*x-t)+54*cos(.085*x)+24*sin(x*.21)
   const g=c.createLinearGradient(x,bottom-h,x,bottom+56)
   g.addColorStop(0,'#463aff00');g.addColorStop(.53,layer?'#9e31ed35':'#00e6e95c')
   g.addColorStop(.85,layer?'#e26bff9f':'#31ffcaba')
   g.addColorStop(1,'#1389db00')
   c.globalAlpha=(layer?.44:.68)*(.77+.22*cos(a*2.1)+.12*rand(x))
   c.fillStyle=g;c.fillRect(x,bottom-h,spacing+.5,h+56)
 }
 c.globalAlpha=1;c.globalCompositeOperation='source-over'
}
const hues=['#ffb441','#21eaff','#ff526a','#b685ff','#63ffbc']
export function rocket(i,W,panels){
 const u=(i*.618034+.33)%1
 const aim={x:W*(.12+.76*u),y:185+rand(12+i)*410,dx:0,start:916}
 if(!panels)return aim
 const sky=[],ground=[]
 for(let j=0;j<panels.length;j+=4){
   const [x,y,w,h]=panels.slice(j,j+4)
   ;(y+h/2<.5?sky:ground).push({x,y,w,h})
 }
 if(!sky.length||!ground.length)return aim
 const target=sky[i%sky.length]
 const x=target.x+target.w*(.18+.64*u)
 const distance=p=>Math.abs(p.x+p.w/2-x)+.6*(1-p.y-p.h)
 const base=ground.reduce((a,b)=>distance(a)<distance(b)?a:b)
 const fromX=base.x+base.w*(.24+.52*u)
 return {x:W*x,y:1000*(target.y+target.h*(.31+.42*rand(i+12))),
   dx:W*(fromX-x),start:1000*(base.y+base.h*.84)}
}
function burst(c,x,y,age,r,i,dx,start){
 const hue=hues[i%hues.length]
 c.save();c.translate(x,y);c.globalCompositeOperation='lighter'
 if(age<0){
   const k=-age/1.22
   for(let j=0;j<34;j++){
     const p=k+j*.008
     c.globalAlpha=(1-j/34)*Math.min(1,(1-k)*7)
     if(p>1)continue
     dot(c,dx*p*p+24*sin(p*Math.PI),(start-y)*p*p,6.4-j*.155,j?'#ffae49':'#fffee6')
   }
 }else{
   const fade=Math.max(0,1-age/2.4)
   glow(c,0,0,r*.87,hue,fade*.22)
   for(let j=0;j<74;j++){
     const a=j*2.39996+i,s=r*(.65+.46*rand(i*15+j))
     const col=j%5?hue:'#fff1bd'
     const path=u=>{const d=s*(1-Math.exp(-1.73*u));return [cos(a)*d,sin(a)*d+72*u*u]}
     const [x,y]=path(age)
     const [bx,by]=path(Math.max(0,age-.12))
     c.globalAlpha=fade*(.55+.45*rand(j+i));c.strokeStyle=col;c.lineWidth=3.9*fade+.4
     c.beginPath();c.moveTo(bx,by);c.lineTo(x,y);c.stroke()
     if(j%4===0)spark(c,x,y,6.2*fade)
     else dot(c,x,y,3.8*fade,'#fff1cd')
   }
 }
 c.restore()
}
export function night(c,view,t,W){
 const density=view.density||1
 const l=view.x*W,r=l+W*view.w
 const lanterns=view.kind==='lanterns',aurora=view.kind==='aurora'
 const g=c.createLinearGradient(0,0,0,1000)
 g.addColorStop(0,'#040923');g.addColorStop(.62,lanterns?'#572057':aurora?'#103476':'#191649')
 g.addColorStop(1,lanterns?'#f57341':aurora?'#1eafa9':'#702458')
 c.fillStyle=g;c.fillRect(l-2,view.y*1000-2,r-l+4,view.h*1000+4)
 if(aurora){curtains(c,t,l,r,0);curtains(c,t,l,r,1)}
 for(let i=Math.floor(l/250)-1;i<=r/250+1;i++){
   for(let j=0;j<35;j++){
     const n=i*42+j,x=(i+rand(n))*250,y=rand(n+70)*940
     c.globalAlpha=.55+.38*sin(t*1.7+n)
     if(j%11===0)spark(c,x,y,4+6*rand(n+31))
     else dot(c,x,y,1.1+1.6*rand(n+27),'#fcfaff')
   }
 }
 c.globalAlpha=1
 if(aurora){
   for(let j=0;j<3;j++){
     c.fillStyle=['#335b91','#12265b','#060f36'][j];c.beginPath();c.moveTo(l,1150)
     for(let i=Math.floor(l/39);i<=r/39+1;i++)c.lineTo(i*39,708+j*110+75*sin(.44*i+j*4)-80*rand(i+123*j))
     c.lineTo(r+45,1150);c.fill()
   }
   const stars=Math.round(4*density)
   for(let i=0;i<stars;i++){
     const p=(t/5+i/stars)%1,x=(W+480)*p-120,y=130+520*p+90*cos(i*5)
     for(let j=0;j<58;j++){
       c.globalAlpha=(1-j/58)**2
       dot(c,x-j*4,y-j*2.6,5-j*.07,'#a6fff7')
     }
     c.globalAlpha=1;spark(c,x,y,23);glow(c,x,y,80,'#7cfafa',.4)
   }
 }else if(lanterns){
   const n=Math.ceil(Math.max(12,W/73)*density)
   for(let i=-n;i<n*2;i++){
     const k=.22+.89*((i+n)%n/n)**2
     const x=((i*.6180339%1+1)%1+Math.floor(i/n))*W+52*sin(t*.7+i*3)
     if(x<l-190||x>r+190)continue
     const y=1140-(rand(i+42)*1280+t*(55+76*k))%1280
     lantern(c,x,y,k,t,i)
   }
 }else{
   // Keep the launch visible in front of the towers on a short lower screen.
   if(view.panels)bay(c,l,r,W,t,(view.y+view.h)*1000)
   for(let i=0;i<23*density;i++){
     const age=t-(.68+Math.min(i/density,15)*.76+Math.max(0,i/density-15)*.43)
     if(age< -1.22||age>2.4)continue
     // A slide retargets the next rocket without teleporting a burst
     // that is already in the air. One entry per rocket, even on repeat.
     let trajectory=view.launches?.get(i)
     if(!trajectory || trajectory.cycle!==view.cycle){
       trajectory={...rocket(i,W,view.panels),cycle:view.cycle}
       view.launches?.set(i,trajectory)
     }
     const {x,y,dx,start}=trajectory
     if(Math.max(x,x+dx)<l-540||Math.min(x,x+dx)>r+540)continue
     burst(c,x,y,age,Math.min(335,Math.max(175,W*.29))*(.68+rand(22+i)*.43),i,dx,start)
   }
   if(!view.panels)bay(c,l,r,W,t,(view.y+view.h)*1000)
 }
}

// Marina Bay at dusk, drawn in shared coordinates. The water catches the
// same light as the buildings above it.
function bay(c,l,r,W,t,bottom){
 c.save()
 const tower='#101733'
 for(let i=Math.floor(l/55)-1;i<r/55+1;i++){
   const y=735+130*rand(i+224),x=i*55
   c.fillStyle='#211d44';c.fillRect(x,y,52,930-y)
   c.fillStyle='#fcae7f'
   for(let j=0;j<14;j++)if(rand(i*23+j)>.48)c.fillRect(x+7+j%3*13,y+10+Math.floor(j/3)*13,6,4)
   c.fillStyle=tower;c.fillRect(x-6,838+53*rand(i*31),59,100)
 }
 c.save();c.translate(W*.45,917)
 const s=Math.min(1,W/790);c.scale(s,s)
 for(const x of [-144,-26,92]){
   c.fillStyle=tower
   c.beginPath();c.moveTo(x-14,0);c.lineTo(x,-221);c.lineTo(x+56,-221);c.lineTo(x+70,0);c.fill()
   c.fillStyle='#ffdb91'
   for(let i=1;i<19;i++)c.fillRect(x+3-i*.5,-219+i*11,48+i,2.3)
   c.fillStyle='#121a3b';c.fillRect(x+13,-224,6,224)
 }
 c.fillStyle='#141938';c.strokeStyle='#ffe496';c.lineWidth=4
 c.beginPath();c.moveTo(-199,-254);c.quadraticCurveTo(-25,-234,201,-259)
 c.bezierCurveTo(183,-209,-153,-187,-199,-254);c.fill();c.stroke()
 c.translate(310,-119)
 c.strokeStyle='#fec1ab';c.lineWidth=3
 c.beginPath();c.moveTo(-38,125);c.lineTo(0,0);c.lineTo(36,125);c.stroke()
 c.beginPath();c.arc(0,0,96,0,tau);c.stroke()
 c.lineWidth=1;c.strokeStyle='#ffd8cb88'
 for(let i=0;i<24;i++){
   c.rotate(tau/24);c.beginPath();c.moveTo(0,0);c.lineTo(96,0);c.stroke()
   dot(c,96,0,4.6,'#fff4ce')
 }
 c.restore()
 c.fillStyle='#0a142e';c.fillRect(l-2,914,r-l+4,Math.max(95,bottom-914+2))
 for(let i=Math.floor(l/55)-1;i<r/55+1;i++){
   c.fillStyle=i%3?'#ffb688':'#75efff'
   for(let j=0;j<7;j++){
     c.globalAlpha=(.13+.5*rand(81*i+j))*(1-j*.132)
     c.fillRect(55*i+12*sin(t*3+i+j),922+10*j,9+34*rand(i*7+j),3)
   }
 }
 c.restore()
}
