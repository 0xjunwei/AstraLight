// Camera-space coordinates. A marker provides position only, never an ID.
// The host identifies phones separately and rechecks uncertain tracks.
function blobs(frame, width, height,snow=false) {
  const n = width * height
  if (!Number.isInteger(width) || !Number.isInteger(height) ||
      width < 4 || height < 4 || frame?.length !== n * 4) return []
  const mask = new Uint8Array(n)
  let total = 0
  for (let i = 0, p = 0; p < n; p++, i += 4) {
    const r = frame[i], g = frame[i+1], b = frame[i+2]
    if(snow){
      // The entire snow sky is blue. Its white flakes and bright room
      // reflections fall outside this mask but leave a connected outline.
      if(b>=72 && b-r>=34 && b-g>=12 && b-r>=b*.24 && g>=r-18){
        mask[p]=(b-r>54 && b-g>21)?2:1
        total++
      }
      continue
    }
    // Compare channel differences to tolerate variations in brightness.
    // The blue:red excess ratio separates the marker from pink and violet.
    const red = r - g, blue = b - g
    if (r < 112 || b < 90 || red < 49 || blue < 36 ||
        blue < 0.53 * red || blue > 1.48 * red) continue
    mask[p] = red >= 70 && blue >= 50 ? 2 : 1
    total++
  }
  if (total < 12 || total > n * (snow ? .86:.62)) return []
  const queue = new Int32Array(total), spots = []
  for (let i = 0; i < n; i++) {
    if (!mask[i]) continue
    let count = 1, core = mask[i] - 1, sx = 0, sy = 0
    let x0 = width, x1 = 0, y0 = height, y1 = 0
    queue[0] = i
    mask[i] = 0
    for (let k = 0; k < count; k++) {
      const p = queue[k], x = p % width, y = (p / width) | 0
      sx += x + 0.5
      sy += y + 0.5
      x0 = Math.min(x0, x); x1 = Math.max(x1, x)
      y0 = Math.min(y0, y); y1 = Math.max(y1, y)
      for (let v = Math.max(0, y-1); v <= Math.min(height-1, y+1); v++) {
        for (let u = Math.max(0, x-1); u <= Math.min(width-1, x+1); u++) {
          const q = v * width + u
          if (!mask[q]) continue
          core += mask[q] - 1
          mask[q] = 0
          queue[count++] = q
        }
      }
    }
    const w = x1 - x0 + 1, h = y1 - y0 + 1
    if (count < 12 || count > n * (snow ? .62:.35) || core < (snow ? .12:.28) * count ||
        w < 3 || h < 3 || w > 3.8*h || h > 3.8*w ||
        count < (snow ? .26:.40)*w*h || x0 === 0 || x1 === width-1 ||
        y0 === 0 || y1 === height-1) continue
    spots.push({x:sx/count, y:sy/count, w, h})
  }
  return spots
}

export function markers(frame, width, height) {
  return blobs(frame, width, height).map(p => ({x:p.x/width, y:p.y/height}))
}

// Reject an ambiguous first choice, including when the two nearest points
// are both extremely close. Distances are in pixels, not stretched axes.
function nearest(list, p) {
  let best = Infinity, runner = Infinity, winner = null
  for (const q of list) {
    const d = Math.hypot(p.x-q.x, p.y-q.y)
    if (d < best) {
      runner = best
      best = d
      winner = q
    } else if (d < runner) runner = d
  }
  if (!winner || runner - best < Math.max(3, 0.45 * best)) return null
  return {winner, distance:best}
}

export function follow(frame, width, height, pins) {
  const updates = new Map()
  if (!pins?.size) return updates
  const spots = blobs(frame, width, height)
  const previous = []
  for (const [id, p] of pins) {
    if (p && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1)
      previous.push({id, x:p.x*width, y:p.y*height})
  }
  // Require mutually unambiguous nearest neighbours. A missing observation
  // must never force an unmatched pin onto an unrelated marker.
  for (const point of previous) {
    const match = nearest(spots, point)
    if (!match) continue
    const s = match.winner
    if (match.distance > Math.min(width*0.05, Math.max(11, 1.6*Math.max(s.w,s.h)))) continue
    if (nearest(previous, s)?.winner !== point) continue
    // A merged patch can still have a clear nearest centre. Reject it if
    // its footprint covers a second prior pin.
    if (previous.some(p => p !== point && Math.abs(p.x-s.x) <= s.w*0.6 + 1 &&
                                          Math.abs(p.y-s.y) <= s.h*0.6 + 1)) continue
    updates.set(point.id, {x:s.x/width, y:s.y/height, w:s.w/width, h:s.h/height})
  }
  return updates
}

// Track blue displays by their predicted centres and measured dimensions.
// Ambiguous/occluded tracks hold their last view, never borrowing another ID.
export function followSnow(frame,width,height,tracks){
 const found=new Map(),spots=blobs(frame,width,height,true)
 const byPhone=new Map(),bySpot=new Map()
 for(const [id,t] of tracks){
   const bw=(t.w||.065)*width,bh=(t.h||.18)*height
   const radius=Math.max(16,Math.min(width*.14,Math.max(bw,bh)*.8))
   const px=(t.x+(t.vx||0))*width,py=(t.y+(t.vy||0))*height
   for(const s of spots){
     const d=Math.hypot(px-s.x,py-s.y)
     if(d>radius*(t.lost>1?1.4:1))continue
     const area=s.w*s.h/(bw*bh)
     const size=Math.abs(Math.log(area))
     if(t.w && (area<.26||area>2.8))continue
     const aspect=Math.abs(Math.log((s.w/s.h)/(bw/bh)))
     const cost=d/radius+(t.w ? .28*size+.12*Math.min(1,aspect):0)
     const entry={id,s,cost}
     if(!bySpot.has(s))bySpot.set(s,[])
     if(!byPhone.has(id))byPhone.set(id,[])
     bySpot.get(s).push(entry);byPhone.get(id).push(entry)
   }
 }
 function clear(list){
   list.sort((a,b)=>a.cost-b.cost)
   return list.length===1 || list[1].cost-list[0].cost>.14?list[0]:null
 }
 for(const [id,list] of byPhone){
   const match=clear(list)
   if(!match || clear(bySpot.get(match.s))!==match)continue
   const {s}=match,p=tracks.get(id)
   if([...tracks].some(([other,q])=>other!==id&&Math.abs(q.x*width-s.x)<.5*s.w && Math.abs(q.y*height-s.y)<.5*s.h))continue
   const x=s.x/width,y=s.y/height
   found.set(id,{x,y,w:s.w/width,h:s.h/height,
     vx:.58*(x-p.x)+.25*(p.vx||0),vy:.58*(y-p.y)+.25*(p.vy||0),lost:0})
 }
 return found
}
