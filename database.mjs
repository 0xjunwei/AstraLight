import {DatabaseSync} from 'node:sqlite'
import {readFileSync,readdirSync} from 'node:fs'

// Reuse the cloud relay with a fresh, in-memory SQLite database for each demo.
export function createDB(){
 const conn=new DatabaseSync(':memory:')
 conn.exec('PRAGMA foreign_keys=ON')
 const dir=new URL('./drizzle/',import.meta.url)
 for(const name of readdirSync(dir).filter(n=>n.endsWith('.sql')).sort()){
   conn.exec(readFileSync(new URL(name,dir),'utf8'))
 }
 return {
   prepare(sql){
     const p=conn.prepare(sql)
     return {bind(...values){
       const params=/\?\d+/.test(sql)?[Object.fromEntries(values.map((v,i)=>['?'+(i+1),v]))]:values
       return {first:()=>p.get(...params),run:()=>p.run(...params),all:()=>({results:p.all(...params)})}
     }}
   },
   close:()=>conn.close()
 }
}
