// One white probe against a dark reference. All positions are normalized,
// unmirrored camera coordinates. Scores rank candidates, not probabilities.
export function findScreen(before, after, w, h, otherPins = []) {
  const size = w * h
  const fail = reason => ({best:null,boxes:[],reason})
  if (!Number.isInteger(w) || !Number.isInteger(h) || w < 8 || h < 8 ||
      before?.length !== size*4 || after?.length !== size*4)
    return fail('Camera frame unavailable. Check the camera preview.')
  const diff = new Int16Array(size), y1 = new Uint8Array(size)
  const hist = new Uint32Array(511)
  let high = 0
  for (let p=0,i=0;p<size;p++,i+=4) {
    const a = (before[i]*54+before[i+1]*183+before[i+2]*19)>>8
    const b = (after[i]*54+after[i+1]*183+after[i+2]*19)>>8
    y1[p]=b
    diff[p]=b-a
    hist[255+b-a]++
    if (b>high) high=b
  }
  // A stable background usually shifts when automatic exposure adjusts.
  let shift=-255, mass=0
  while ((mass+=hist[shift+255])<size*.5) shift++
  let mad=0, count=hist[shift+255]
  while (count<size*.5 && mad<255) {
    mad++
    count+=(hist[shift+255-mad]||0)+(hist[shift+255+mad]||0)
  }
  if (high < 65) return fail('The camera view is too dark or covered.')
  const threshold = Math.max(29, Math.min(95, 6*mad+18))
  const signal=new Uint8Array(size)
  let lit=0, strong=0
  for(let p=0,i=0;p<size;p++,i+=4){
    const rise=diff[p]-shift, level=y1[p]
    if(rise<threshold || diff[p]<24 || level<66)continue
    // Allow night modes, off-axis screens and clipped whites.
    const lo=Math.min(after[i],after[i+1],after[i+2])
    if(lo<level*.41)continue
    signal[p]=Math.min(255,rise)
    lit++
    if(rise>=110)strong++
  }
  if (lit<7) return fail('No clear light change. Hold the screen facing the camera and raise its brightness.')
  const queue=new Int32Array(lit), seen=new Uint8Array(size), candidates=[]
  // Assess both bright inner regions and dimmer outer shapes. This avoids
  // merging a bright screen and the diffuse spill on its holder's hand.
  for(const cut of strong>=7 && threshold<96 ? [110,threshold] : [threshold]){
    seen.fill(0)
    for(let start=0;start<size;start++){
      if(seen[start] || signal[start]<cut)continue
      let n=1,left=w,top=h,right=0,bottom=0,sx=0,sy=0,xx=0,yy=0,xy=0
      let sum=0,sq=0,level=0,neutral=0
      queue[0]=start;seen[start]=1
      for(let k=0;k<n;k++){
        const p=queue[k],x=p%w,y=(p/w)|0,d=signal[p],i=p*4
        left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y)
        sx+=x;sy+=y;xx+=x*x;yy+=y*y;xy+=x*y
        sum+=d;sq+=d*d;level+=y1[p]
        neutral+=Math.min(after[i],after[i+1],after[i+2])
        for(let v=Math.max(0,y-1);v<=Math.min(h-1,y+1);v++){
          for(let u=Math.max(0,x-1);u<=Math.min(w-1,x+1);u++){
            const q=v*w+u
            if(seen[q] || signal[q]<cut) continue
            seen[q]=1;queue[n++]=q
          }
        }
      }
      const bw=right-left+1,bh=bottom-top+1
      if(n<7 || n>size*.43 || bw<2 || bh<2 || n<bw*bh*.21)continue
      // Moment-based aspect and rectangularity also work for rotated phones.
      const cx=sx/n,cy=sy/n
      const vx=xx/n-cx*cx+1/12,vy=yy/n-cy*cy+1/12,cov=xy/n-cx*cy
      const diag=Math.hypot(vx-vy,2*cov)
      const aspect=Math.sqrt((vx+vy+diag)/(vx+vy-diag))
      const fill=Math.min(1,n/(12*Math.sqrt(vx*vy-cov*cov)))
      if(aspect>5.6 || fill<.37)continue
      const x=(left+bw/2)/w,y=(top+bh/2)/h
      if(otherPins.some(pin=>pin && Math.abs((pin.x-x)*w)<Math.max(3,bw*.5) &&
          Math.abs((pin.y-y)*h)<Math.max(3,bh*.5))) continue
      // A bright moving object usually produces a nearby negative image.
      const margin=Math.max(6,Math.ceil(Math.max(bw,bh)*.85))
      let loss=0
      const mean=sum/n, avg=level/n
      for(let j=Math.max(0,top-margin);j<=Math.min(h-1,bottom+margin);j++){
        for(let i=Math.max(0,left-margin);i<=Math.min(w-1,right+margin);i++){
          const p=j*w+i,d=shift-diff[p]
          if(d>Math.max(30,mean*.47) && y1[p]-diff[p]>avg*.76) loss+=d
        }
      }
      const consistency=Math.max(.15,1-Math.sqrt(Math.max(0,sq/n-mean*mean))/mean)
      const strength=Math.min(1,(mean-threshold*.55)/100)
      const white=Math.min(1,(neutral/level-.37)*2)
      const shape=Math.min(1,aspect/1.43,3.4/aspect)
      const support=Math.min(1,Math.sqrt(n/60))
      let score=(.26*strength+.14*Math.min(1,avg/180)+.18*fill+.13*consistency+.1*white+.11*shape+.08*support)
      score*=Math.min(1,.45+.65*strength)*(.64+.36*support)*(.65+.35*shape)
      score*=Math.max(.07,1-Math.max(0,loss/sum-.16)*1.3)
      if(bw>w*.94||bh>h*.98) score*=.62
      if(n<12) score*=.86
      candidates.push({x,y,w:bw/w,h:bh/h,score:Math.max(0,Math.min(1,score))})
    }
  }
  candidates.sort((a,b)=>b.score-a.score)
  const boxes=[]
  for(const p of candidates){
    if(boxes.some(q=>Math.abs(p.x-q.x)<.44*Math.max(p.w,q.w) && Math.abs(p.y-q.y)<.44*Math.max(p.h,q.h)))continue
    boxes.push(p)
    if(boxes.length===6)break
  }
  const [first,second]=boxes
  let reason=''
  if(mad>31 || Math.abs(shift)>85) reason='Camera or lighting changed. Hold still and retry.'
  else if(!first)reason='No separate screen found. Move closer and keep phones apart.'
  else if(first.score<.44)reason='Weak light change or motion. Hold steady and increase screen brightness.'
  else if(second && second.score>first.score*.80)reason='Several lights changed together. Separate screens and reduce reflections.'
  return {best:reason?null:first,boxes,reason}
}
