// The viewer keeps its private key in memory. The pairing code only
// addresses a public key, and cannot be used to read test images.
const encode=data=>{
  const b=new Uint8Array(data)
  let s=''
  for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192))
  return btoa(s)
}
const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
const rsa={name:'RSA-OAEP',hash:'SHA-256'}
export async function receiver(){
 const keys=await crypto.subtle.generateKey({...rsa,modulusLength:2048,publicExponent:new Uint8Array([1,0,1])},false,['wrapKey','unwrapKey'])
 const pub=encode(await crypto.subtle.exportKey('spki',keys.publicKey))
 let key
 return {pub,async open(wrapped,frame){
   key??=await crypto.subtle.unwrapKey('raw',decode(wrapped),keys.privateKey,rsa,{name:'AES-GCM'},false,['decrypt'])
   const bytes=decode(frame)
   return crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12)},key,bytes.slice(12))
 }}
}
export async function transmitter(pub){
 const recipient=await crypto.subtle.importKey('spki',decode(pub),rsa,false,['wrapKey'])
 const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},true,['encrypt'])
 const wrapped=encode(await crypto.subtle.wrapKey('raw',key,recipient,rsa))
 return async bytes=>{
    const iv=crypto.getRandomValues(new Uint8Array(12))
    const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,bytes)
    const packet=new Uint8Array(12+cipher.byteLength)
    packet.set(iv);packet.set(new Uint8Array(cipher),12)
    return {wrapped,frame:encode(packet)}
 }
}
export async function channel(act,data,keepalive=false){
 const res=await fetch('/api/relay',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({act,...data}),keepalive,signal:AbortSignal.timeout(6000)})
 const result=await res.json()
 if(!res.ok)throw Object.assign(new Error(result.error||'Test view unavailable.'),{status:res.status})
 return result
}
