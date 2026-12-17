import {enrich,assessment} from "./catalog"
import {prisma} from './prisma'
import {problems,valid} from './collect'
import {comparable} from './quality'
import {poster,hints} from './poster'
import {revision} from './revisions'
import sharp from 'sharp'
import fs from 'node:fs'
import {fetch as serverFetch} from 'undici'
import {proxy} from './collect'
import {randomUUID} from 'node:crypto'
export async function refreshPreview(runs:{source:string,started:Date,message:string}[]){
 if(!process.env.DATABASE_URL?.includes('@127.0.0.1:55432/postgres'))return
 const sources=runs.filter(r=>['KICE','KKL'].includes(r.source)&&r.message==='สำเร็จ')
 if(sources.length!==2)return
 fs.mkdirSync("public/preview-images",{recursive:true})
 const data=await prisma.intake.findMany({where:{source:{in:['KICE','KKL']},lastSeen:{gte:new Date(Math.min(...runs.map(r=>+r.started))-1000)}},orderBy:{lastSeen:'desc'}})
 const history=await prisma.intake.findMany({where:{source:{in:['KICE','KKL']}}})
 const events=await prisma.event.findMany({where:{status:'PUBLISHED'}})
 const venues=await prisma.venue.findMany()
 const places=new Set((await prisma.district.findMany()).map(x=>x.slug))
 const seen=new Set<string>(), rows:any[]=[]
 for(const r of data){
  const {d}=enrich(JSON.parse(r.parsed),venues)
  const key=JSON.stringify([d.url,d.start,d.title,d.venue])
  if(seen.has(key))continue
  seen.add(key)
  const notes:string[]=[]
  const rev=revision(r,history)
  if(rev.changes.length)notes.push("ข้อมูลจากลิงก์เดิมเปลี่ยน • "+rev.changes.map(x=>x.label).join(" / "))
  if(rev.warning)notes.push("ตรวจประกาศ • "+rev.warning)
  if(!d.title||!valid(d.start)||!valid(d.end)||d.start>d.end||!/^https:\/\//.test(d.url))continue
  if(!d.venue){
   if(d.title.includes('อุทยานแห่งชาติน้ำพอง')){d.venue='อุทยานแห่งชาติน้ำพอง';notes.push('สถานที่จากชื่อกิจกรรม')}
   else notes.push('ขาดสถานที่')
  }
  for(const e of events){
   const day=new Date(+e.startDate+25200000).toISOString().slice(0,10)
   if(e.id!==r.eventId&&comparable(d,{title:e.title,start:day,url:e.primarySourceUrl||''}))
    notes.push('เทียบกับข้อมูลเดิม • '+e.title+' · '+day+' · '+e.venueName)
  }
  if(rows.some(x=>comparable(d,x)))notes.push('อาจซ้ำในรอบนี้')
  rows.push({score:assessment(d,notes.some(n=>n.startsWith("เทียบ")||n.includes("อาจซ้ำ")),places).score,category:d.category,missing:problems(d),title:d.title,start:d.start,end:d.end,venue:d.venue,url:d.url,source:r.source,notes,id:r.id,poster:d.poster,image:''})
 }
 if(!['KKL','KICE'].every(s=>rows.some(r=>r.source===s)))throw Error('Missing valid feed')
 for(let i=0;i<rows.length;i+=4)await Promise.all(rows.slice(i,i+4).map(async r=>{
  try{
   let url=new URL(r.poster)
   if(!['https://kice-center.com','https://kkdata.khonkaenlink.info','https://www.khonkaenlink.info'].includes(url.origin))throw Error()
   if(url.href.endsWith('/2026/01/%E0%B8%82%E0%B8%AD%E0%B8%99%E0%B9%81%E0%B8%81%E0%B9%88%E0%B8%99_AW-Upcoming-Event.webp')){
    url=new URL('https://kice-center.com/wp-content/uploads/2026/01/612287995_122401557164031552_3613841955263280224_n-727x1024.webp')
    r.notes.push('ใช้แผนที่สนามสอบจากหน้าต้นทางแทนโปสเตอร์ที่เปิดไม่ได้')
   }
   const path='/preview-images/'+r.id+'.webp'
   if(!fs.existsSync('public'+path)){
    const res=await serverFetch(url,{dispatcher:proxy,redirect:'error',signal:AbortSignal.timeout(15000)})
    if(Number(res.headers.get('content-length'))>12000000||!res.ok||!res.headers.get('content-type')?.startsWith('image/'))throw Error()
    const chunks:Buffer[]=[]
    let size=0
    if(!res.body)throw Error()
    for await(const part of res.body){
     size+=part.byteLength
     if(size>12000000)throw Error()
     chunks.push(Buffer.from(part))
    }
    const buf=await sharp(Buffer.concat(chunks),{limitInputPixels:40000000}).resize(720,720,{fit:'inside',withoutEnlargement:true}).webp().toBuffer()
    fs.writeFileSync('public'+path,buf)
   }
   r.image=path
   const text=await poster(r.id).catch(()=>"")
   if(text)r.ocr={text,...hints(text)}
  }catch{r.notes.push('ตรวจภาพอีกครั้ง')}
 }))
 rows.sort((a,b)=>b.start.localeCompare(a.start))

 const tmp='../events-'+randomUUID()+'.tmp'
 fs.writeFileSync(tmp,JSON.stringify({at:new Date(),rows}))
 fs.renameSync(tmp,'../latest.json')
}
