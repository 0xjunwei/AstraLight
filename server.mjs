import {createServer} from 'node:http'
import {readFile,readdir} from 'node:fs/promises'
import {extname} from 'node:path'
import {pathToFileURL} from 'node:url'
import {createDB} from './database.mjs'
import {relay} from './worker/relay.ts'

const root=new URL('./public/',import.meta.url)
const assets=new Set(await readdir(root))
const types={'.webp':'image/webp','.mp4':'video/mp4','.webmanifest':'application/manifest+json','.html':'text/html; charset=utf-8','.svg':'image/svg+xml','.css':'text/css','.js':'text/javascript','.mp3':'audio/mpeg'}

export function demoServer(){
 const db=createDB()
 const server=createServer(async(req,res)=>{
   try{
     const url=new URL(req.url,'http://localhost')
     res.setHeader('X-Content-Type-Options','nosniff')
     res.setHeader('Referrer-Policy','no-referrer')
     if(url.pathname==='/api/relay'){
       if(req.method!=='POST')return res.writeHead(405).end()
       const chunks=[]
       let total=0
       for await(const chunk of req){
         total+=chunk.length
         if(total>220000)return res.writeHead(413).end()
         chunks.push(chunk)
       }
       const request=new Request(url,{method:'POST',headers:req.headers,body:Buffer.concat(chunks)})
       const result=await relay(request,db)
       res.writeHead(result.status,Object.fromEntries(result.headers))
       return res.end(await result.text())
     }
     if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end()
     let name=url.pathname.slice(1)||'index.html'
     // Keep the submitted movie on the live site. A local copy overrides it.
     if(name==='tibo.mp4'&&!assets.has(name)){
       return res.writeHead(307,{Location:'https://astralights-sg-731.ribbedcanopy1.chatgpt.site/tibo.mp4'}).end()
     }
     if(!assets.has(name))name+='.html'
     if(!assets.has(name))return res.writeHead(404).end()
     const bytes=await readFile(new URL(name,root))
     const headers={'Content-Type':types[extname(name)]||'text/plain','Cache-Control':'no-cache'}
     // Mobile Safari probes the audio file with byte-range requests.
     const range=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/)
     if(name.endsWith('.mp3')||name.endsWith('.mp4'))headers['Accept-Ranges']='bytes'
     if(headers['Accept-Ranges']&&range){
       const start=Number(range[1]),end=Math.min(bytes.length-1,Number(range[2]||bytes.length-1))
       if(start>end)return res.writeHead(416,{'Content-Range':'bytes */'+bytes.length}).end()
       headers['Content-Range']='bytes '+start+'-'+end+'/'+bytes.length
       res.writeHead(206,{...headers,'Content-Length':end-start+1})
       return res.end(bytes.subarray(start,end+1))
     }
     res.writeHead(200,{...headers,'Content-Length':bytes.length})
     res.end(bytes)
   }catch{
     if(!res.headersSent)res.writeHead(500,{'Content-Type':'application/json'})
     res.end('{"error":"Demo server error."}')
   }
 })
 server.on('close',()=>db.close())
 return server
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const port=Number(process.env.PORT||3000)
 demoServer().listen(port,'127.0.0.1',()=>console.log('AstraLight · http://127.0.0.1:'+port))
}
