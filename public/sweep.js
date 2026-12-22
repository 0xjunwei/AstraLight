// Optical addresses for one sweep. Decode by appearance first, then check
// the complete address and every acknowledgement. Never guess a missing digit.
const palette = ['#ff38d9', '#28dfff', '#ffca27']

function addresses(ids) {
  if (!Array.isArray(ids) || !ids.length || ids.length > 100 ||
      !ids.every(Number.isSafeInteger) || new Set(ids).size !== ids.length) return []
  let digits = 1
  while(3 ** digits < ids.length) digits++
  const words = []
  for (let i = 0; i < 3 ** digits; i++) {
    const word = [0] // all magenta for the first image
    let checksum = 1
    for (let j = 0; j < digits; j++) {
      const digit = Math.floor(i / (3 ** j)) % 3
      word.push(digit)
      checksum += digit
    }
    // Nonzero offset excludes static magenta. One wrong symbol always fails.
    word.push(checksum % 3)
    const changes = word.filter((v,k) => k && v !== word[k-1]).length
    words.push({word, changes})
  }
  words.sort((a,b) => b.changes - a.changes)
  return ids.map((id,i) => ({id, word:words[i].word}))
}

export function program(ids) {
  const codes = addresses(ids)
  if (!codes.length) return []
  return codes[0].word.map((_,i) =>
    Object.fromEntries(codes.map(({id, word}) => [id, palette[word[i]]])))
}

// Find the dark channel and require a pair of bright channels. Scale with
// their difference so a dimmer screen need not have an exact RGB match.
export function spots(data, width, height) {
  const size = width * height
  const mask = new Uint8Array(size), queue = new Int32Array(size)
  for (let p = 0, i = 0; p < size; p++, i += 4) {
    const r = data[i], g = data[i+1], b = data[i+2]
    const high = Math.max(r,g,b), low = Math.min(r,g,b), range = high - low
    if (high < 108 || range < 52 || range < high * 0.25) continue
    const second = r + g + b - high - low
    if (second - low < 0.46 * range || second < 80) continue
    mask[p] = low === g ? 1 : low === r ? 2 : 3
  }

  const result = []
  for (let start = 0; start < size; start++) {
    const label = mask[start]
    if (!label) continue
    mask[start] = 0
    queue[0] = start
    let n = 1, sx = 0, sy = 0, l = width, t = height, r = 0, b = 0
    for (let j = 0; j < n; j++) {
      const p = queue[j], x = p % width, y = (p / width) | 0
      sx += x + 0.5; sy += y + 0.5
      l = Math.min(l,x); t = Math.min(t,y)
      r = Math.max(r,x); b = Math.max(b,y)
      for (let v = Math.max(0,y-1); v <= Math.min(height-1,y+1); v++) {
        for (let u = Math.max(0,x-1); u <= Math.min(width-1,x+1); u++) {
          const q = v * width + u
          if (mask[q] !== label) continue
          mask[q] = 0
          queue[n++] = q
        }
      }
    }
    const w = r-l+1, h = b-t+1
    if (n < 12 || n > size * 0.22 || w < 3 || h < 3 ||
        Math.max(w/h,h/w) > 3.5 || n < 0.36*w*h ||
        l === 0 || t === 0 || r === width-1 || b === height-1) continue
    result.push({digit:label-1, x:sx/n, y:sy/n, w,h,n,l,r,t,b})
  }
  return result
}

// Discard sites with intersecting outlines. A split or merged screen is
// safer to leave unmapped. Do not erase such sites from proximity checks.
function clearSite(p, list) {
  return !list.some(q => p !== q && p.l <= q.r+1 && p.r+1 >= q.l &&
                                   p.t <= q.b+1 && p.b+1 >= q.t)
}

// Remove small, coherent camera shifts before applying the much tighter
// screen-to-screen matching radius. Never use a lone moving phone as a vote.
function displacement(a,b){
 if(Math.min(a.length,b.length)<8)return [0,0]
 const votes=[]
 for(const p of a){
   let best=32,second=Infinity,match
   for(const q of b){
     const d=Math.hypot(q.x-p.x,q.y-p.y)
     if(d<best){second=best;best=d;match=q}
     else if(d<second)second=d
   }
   if(match&&second-best>3)votes.push([match.x-p.x,match.y-p.y])
 }
 if(votes.length<8)return [0,0]
 const mid=i=>votes.map(v=>v[i]).sort((x,y)=>x-y)[votes.length>>1]
 const dx=mid(0),dy=mid(1)
 if(votes.filter(v=>Math.hypot(v[0]-dx,v[1]-dy)<3).length<Math.max(7,.62*Math.min(a.length,b.length)))return [0,0]
 return [dx,dy]
}
function nearest(p, list, dx=0, dy=0) {
  let first = Infinity, second = Infinity, candidate = null
  for (const q of list) {
    const d = Math.hypot(p.x + dx - q.x, p.y + dy - q.y)
    if (d < first) { second = first; first = d; candidate = q }
    else if (d < second) second = d
  }
  const radius = Math.min(18, Math.max(7, Math.max(p.w,p.h) * 0.8))
  if (first > radius || second - first < Math.max(3, first*0.5)) return null
  return candidate
}

export function decode(ids, frames, width, height) {
  const result = new Map(), codes = addresses(ids)
  if (!codes.length || !Array.isArray(frames) ||
      frames.length !== codes[0].word.length ||
      !Number.isInteger(width) || !Number.isInteger(height) ||
      width < 8 || height < 8 ||
      frames.some(f => f?.data?.length !== width*height*4 || !Array.isArray(f.ready))) return result

  const book = new Map(codes.map(({id,word}) => [word.join(''),id]))
  const images = frames.map(frame => spots(frame.data,width,height))
  if (images.some(list => !list.length || list.length > 240)) return result
  const shifts=images.map((list,i)=>i?displacement(images[i-1],list):[0,0])
  const seen = new Set()
  for (const anchor of images[0]) {
    if (anchor.digit !== 0 || !clearSite(anchor,images[0])) continue
    let key = '0', last = anchor
    for (let i = 1; i < images.length; i++) {
      const [dx,dy]=shifts[i]
      const q = nearest(last,images[i],dx,dy)
      if (!q || nearest(q,images[i-1],-dx,-dy) !== last || !clearSite(q,images[i]) ||
          q.n < anchor.n * 0.53 || q.n > anchor.n * 1.85 ||
          q.w < anchor.w * 0.6 || q.w > anchor.w * 1.65 ||
          q.h < anchor.h * 0.6 || q.h > anchor.h * 1.65) break
      last = q
      key += q.digit
    }
    const id = book.get(key)
    if (id === undefined || !frames.every(frame => frame.ready.includes(id))) continue
    if (seen.has(id)) { result.delete(id); continue }
    seen.add(id)
    result.set(id, {x:last.x / width, y:last.y / height, w:last.w / width, h:last.h / height})
  }
  return result
}
