import {alertText} from "./revisions"
import {prisma} from "./prisma"
import {valid,collect,feeds,normalize,record,type Feed,type Draft,problems,hash} from "./collect"
import {getFallbackPoster} from "./importer"
import {evaluateDuplicate} from "./dedup"
export async function run(source:Feed|"JSON",items?:Record<string,unknown>[],read?: (s:string)=>Promise<string>){
 const job=await prisma.collectionRun.create({data:{source}})
 try{
 const incoming=source==="JSON"?(items||[]).map(x=>record(JSON.stringify(x),normalize(x))):await collect(source,read)
 // Reuse legacy identifiers so a cleaning upgrade never reopens reviewed items.
 const prior=await prisma.intake.findMany({where:{source,url:{in:[...new Set(incoming.map(r=>r.url))]}},select:{id:true,parsed:true,raw:true,status:true}})
 const identity=(d:Draft,raw:string)=>hash(JSON.stringify([source,d,alertText(raw),d.title&&valid(d.start)?null:raw]))
 const known=new Map(prior.map(p=>[identity(normalize(JSON.parse(p.parsed)),p.raw),p]))
 const unique=new Map<string,typeof incoming[number]>()
 for(const r of incoming){
  const d=JSON.parse(r.parsed) as Draft
  const key=identity(d,r.raw)
  const previous=known.get(key)??prior.find(p=>p.raw===r.raw&&JSON.parse(p.parsed).url===r.url&&JSON.parse(p.parsed).poster===d.poster)
  unique.set(key,{...r,id:previous?.id??key})
 }
 const rows=[...unique.values()]
 const hits=await prisma.$transaction(async tx=>{
  const added=await tx.intake.createMany({data:rows.map(r=>({...r,source})),skipDuplicates:true})
  for(const row of rows){
   if(prior.some(p=>p.id===row.id&&p.parsed!==row.parsed))
    await tx.intake.updateMany({where:{id:row.id,status:"WAITING"},data:{parsed:row.parsed,url:row.url}})
  }
  await tx.intake.updateMany({where:{id:{in:rows.map(r=>r.id)}},data:{lastSeen:new Date()}})
  return added
 })
 return await prisma.collectionRun.update({where:{id:job.id},data:{finished:new Date(),received:incoming.length,added:hits.count,message:"สำเร็จ"}})
 }catch(e){
 return prisma.collectionRun.update({where:{id:job.id},data:{finished:new Date(),message:"ตรวจแหล่งข้อมูล • "+(e instanceof Error&&/^(HTTP \d+|ไม่พบงาน)/.test(e.message)?e.message:"ดึงหรือบันทึกไม่สำเร็จ")}})
 }
}
export async function daily(){
 const sources=Object.keys(feeds) as Feed[]
 if(process.env.PARTNER_EVENTS_URL)sources.push("PARTNER")
 const runs=await Promise.all(sources.map(s=>run(s)))
 if(process.env.DATABASE_URL?.includes('@127.0.0.1:55432/postgres')){
  const {refreshPreview}=await import('./preview')
  await refreshPreview(runs)
 }
 return runs
}
export async function decide(id:string,user:string,input:Draft|null,note:string,confirmed:string){
 return prisma.$transaction(async tx=>{
 const row=await tx.intake.findUniqueOrThrow({where:{id}})
 if(row.status!=="WAITING")throw Error("รายการนี้ตรวจแล้ว")
 if(!note.trim())throw Error("กรุณาบันทึกเหตุผล")
 const audit={reviewer:user,note,decisionAt:new Date()}
 if(!input)return tx.intake.update({where:{id},data:{...audit,status:"REJECTED"}})
 const d=normalize(input)
 const newer=row.url&&await tx.intake.findFirst({where:{source:row.source,url:row.url,lastSeen:{gt:row.lastSeen}}})
 if(newer)throw Error("ตรวจอีกครั้ง • มีข้อมูลใหม่จากลิงก์เดิม โปรดเทียบกับรุ่นล่าสุด")
 if(alertText(row.raw))throw Error("ตรวจอีกครั้ง • พบประกาศเลื่อนหรือยกเลิก โปรดตรวจต้นทางและแก้สถานะงานเดิมก่อนปิดรายการ")
 const issues=problems(d)
 if(issues.length)throw Error("ตรวจอีกครั้ง • "+issues.join(" / "))
 const district=await tx.district.findUniqueOrThrow({where:{slug:d.district}})
 const startDate=new Date(d.start),endDate=new Date(d.end)
 const existing=await tx.event.findMany({where:{status:"PUBLISHED"},include:{sources:true}})
 const match=existing.find(x=>new Date(+x.startDate+25200000).toISOString().slice(0,10)===d.start&&(x.primarySourceUrl===d.url||x.sources.some(s=>s.sourceUrl===d.url)||x.title.trim()===d.title))
 const priorEvent=existing.find(x=>x.primarySourceUrl===row.url||x.sources.some(s=>s.sourceUrl===row.url))
 if(priorEvent&&!match&&confirmed!==priorEvent.id)throw Error("พบงานจากลิงก์เดียวกัน • "+priorEvent.title+" หากเลื่อนวันให้แก้งานเดิม หากเป็นคนละรอบกรอกรหัส "+priorEvent.id)
 const similar=evaluateDuplicate({title:d.title,startDate,endDate,venueName:d.venue,lat:+d.lat,lng:+d.lng},existing)
 if(match)throw Error("มีงานเดิมแล้ว • "+match.title+" กรุณาแก้รายการเดิมในหน้าจัดการ และปิดคำขอนี้พร้อมบันทึกเหตุผล")
 if(similar&&!priorEvent&&confirmed!==similar.matchedEventId)throw Error("พบงานคล้าย • "+existing.find(x=>x.id===similar.matchedEventId)?.title+" หากยืนยันว่าเป็นคนละงาน กรอกรหัส "+similar.matchedEventId)
 const ev=await tx.event.create({data:{
 slug:"kk-"+hash(d.url+d.start).slice(0,24),title:d.title,description:d.description||d.title,category:d.category,startDate,endDate,
 timeLabel:d.time||"รอประกาศเวลา",isFree:d.price==="free",venueName:d.venue,districtId:district.id,lat:+d.lat,lng:+d.lng,
 posterUrl:d.poster.startsWith("https://")?d.poster:getFallbackPoster(d.category),primarySourceName:row.source,primarySourceUrl:d.url,
 createdById:user,status:"PUBLISHED",sources:{create:{sourceName:row.source,sourceUrl:d.url,rawPayloadJson:row.raw}}
 }})
 return tx.intake.update({where:{id},data:{...audit,status:"APPROVED",eventId:ev.id}})
 },{isolationLevel:"Serializable"})
}
