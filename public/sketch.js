// Local fallback for one thick pen line on light paper. No image data leaves
// this canvas. The output describes geometry only, not the ink colour.
export function traceSketch(canvas) {
  const fail = () => { throw new Error('Try one bold, continuous dark line on white paper. Fill the frame and leave a clear margin.') }
  const W = canvas?.width, H = canvas?.height
  if (!W || !H || Math.min(W,H) < 16) fail()
  const pixels = canvas.getContext('2d').getImageData(0,0,W,H).data
  const scale = Math.max(1, Math.max(W,H)/144)
  const w = Math.round(W/scale)+2, h = Math.round(H/scale)+2, size = w*h
  const grey = new Uint8Array(size).fill(255), hist = new Uint32Array(256)
  const count = (w-2)*(h-2)
  let total = 0
  for (let y=1; y<h-1; y++) for (let x=1; x<w-1; x++) {
    let n=0, sum=0
    const left=Math.floor((x-1)*W/(w-2)), right=Math.floor(x*W/(w-2))
    const top=Math.floor((y-1)*H/(h-2)), bottom=Math.floor(y*H/(h-2))
    for (let j=top; j<bottom; j++) for (let i=left; i<right; i++) {
      const p=4*(i+j*W)
      const l=(54*pixels[p]+183*pixels[p+1]+19*pixels[p+2])/256
      sum+=255-(255-l)*pixels[p+3]/255
      n++
    }
    const v=Math.round(sum/n)
    grey[y*w+x]=v; hist[v]++; total+=v
  }
  // Otsu split, with a contrast requirement to avoid tracing paper texture.
  let cut=0, best=0, mass=0, sum=0, contrast=0, paper=0
  for (let i=0; i<255; i++) {
    mass+=hist[i]; sum+=hist[i]*i
    if (!mass || mass===count) continue
    const bg=(total-sum)/(count-mass), gap=bg-sum/mass
    const score=gap*gap*mass*(count-mass)
    if (score>best) { best=score; cut=i; contrast=gap; paper=bg }
  }
  if (paper<145 || contrast<58) fail()
  const mask=grey.map(v=>v<=Math.min(cut, paper-42) ? 1 : 0)
  const offsets=[-w,1-w,1,w+1,w,w-1,-1,-1-w]
  let main=[], ink=0
  for (let p=0; p<size; p++) {
    if (!mask[p]) continue
    const group=[p]
    mask[p]=0
    for (let i=0; i<group.length; i++) for (const d of offsets) {
      const q=group[i]+d
      if (mask[q]) { group.push(q); mask[q]=0 }
    }
    ink+=group.length
    if (group.length>main.length) main=group
  }
  if (main.length<Math.max(18,0.002*count) || main.length<ink*0.76 || ink>count*0.34) fail()
  for (const p of main) mask[p]=1

  // Zhang-Suen thinning keeps line endpoints and closed loops intact.
  let changed=true
  while (changed) {
    changed=false
    for (let phase=0;phase<2;phase++) {
      const remove=[]
      for (const p of main) {
        if (!mask[p]) continue
        const a=offsets.map(d=>mask[p+d])
        let neighbours=0, turns=0
        for (let k=0;k<8;k++) {
          neighbours+=a[k]
          if (!a[k] && a[(k+1)%8]) turns++
        }
        if (neighbours<2 || neighbours>6 || turns!==1) continue
        const [n,,e,,s,,l]=a
        if (phase ? n*e*l || n*s*l : n*e*s || e*s*l) continue
        remove.push(p)
      }
      for (const p of remove) mask[p]=0
      if (remove.length) changed=true
    }
  }
  const nodes=main.filter(p=>mask[p])
  if (nodes.length<12 || nodes.length>7*Math.max(w,h)) fail()
  // Suppress diagonal shortcuts around corners so a bend is not a branch.
  const graph=new Map()
  for (const p of nodes) {
    const edges=[]
    offsets.forEach((d,i)=>{
      if (!mask[p+d]) return
      if (i%2 && (mask[p+offsets[i-1]] || mask[p+offsets[(i+1)%8]])) return
      edges.push(p+d)
    })
    graph.set(p,edges)
  }
  const ends=nodes.filter(p=>graph.get(p).length===1)
  if (ends.length>12 || nodes.filter(p=>graph.get(p).length>2).length>14) fail()
  // Start at a line end. For a loop, start at its uppermost point. At each
  // intersection prefer the edge continuing in the current direction.
  const xy=p=>[p%w,Math.floor(p/w)]
  // Sharp corners can leave tiny spurs after thinning. Strip leaf nodes in
  // a copy of the graph, preserving a long closed outline if one exists.
  const cycle = new Set(nodes)
  const leaves = [...ends]
  for (const p of leaves) {
    cycle.delete(p)
    for (const q of graph.get(p)) {
      if (cycle.has(q) && graph.get(q).filter(v=>cycle.has(v)).length===1) leaves.push(q)
    }
  }
  const loop = cycle.size >= nodes.length*0.78
  let path=[]
  for (const start of loop ? [Math.min(...cycle)] : ends) {
    const route=[start], seen=new Set(route)
    while (route.length<nodes.length) {
      const p=route[route.length-1]
      const options=graph.get(p).filter(q=>!seen.has(q) && (!loop || cycle.has(q)))
      if (!options.length) break
      if (options.length>1 && route.length>1) {
        const [x,y]=xy(p), [u,v]=xy(route[Math.max(0,route.length-4)])
        const score=q=>{
          const [a,b]=xy(q)
          return ((x-u)*(a-x)+(y-v)*(b-y))/Math.hypot(a-x,b-y)
        }
        options.sort((a,b)=>score(b)-score(a))
      }
      route.push(options[0]); seen.add(options[0])
    }
    if (route.length>path.length) path=route
  }
  if (path.length<nodes.length*0.78) fail()
  if (graph.get(path[path.length-1]).includes(path[0])) path.push(path[0])
  const xs=path.map(p=>p%w), ys=path.map(p=>Math.floor(p/w))
  const left=Math.min(...xs), top=Math.min(...ys)
  const dx=Math.max(...xs)-left, dy=Math.max(...ys)-top
  if (Math.max(dx,dy)<Math.max(w,h)*0.17) fail()
  // Keep corners where removing a point would change the shape most.
  const keep=[0,path.length-1]
  while (keep.length<32) {
    let error=1.1, split=-1, at=0
    for (let j=1;j<keep.length;j++) {
      const a=keep[j-1], b=keep[j], vx=xs[b]-xs[a], vy=ys[b]-ys[a]
      for (let i=a+1;i<b;i++) {
        const x=xs[i]-xs[a], y=ys[i]-ys[a]
        const t=Math.min(1,Math.max(0,(vx*x+vy*y)/(vx*vx+vy*vy || 1)))
        const dist=Math.hypot(x-t*vx,y-t*vy)
        if (dist>error) { error=dist; split=i; at=j }
      }
    }
    if (split<0) break
    keep.splice(at,0,split)
  }
  const points=keep.map(i=>({x:dx>2?(xs[i]-left)/dx:0.5,y:dy>2?(ys[i]-top)/dy:0.5}))
  return {points,color:'gold'}
}
