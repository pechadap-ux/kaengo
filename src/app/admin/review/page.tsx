import {enrich,assessment} from "@/lib/catalog"
import {Navbar} from "@/components/Navbar"
import {RefreshCw,ChevronDown} from "lucide-react"
import {revision} from "@/lib/revisions"
import {PosterReview} from "@/components/PosterReview"
import {hints,poster} from "@/lib/poster"
import {existsSync} from "node:fs"
import {feeds} from "@/lib/collect"
import {quality} from "@/lib/quality"
import {requirePermission} from "@/lib/auth"
import {prisma} from "@/lib/prisma"
import {daily,decide} from "@/lib/intake"
import {overlaps,Draft,valid} from "@/lib/collect"
import {revalidatePath} from "next/cache"
import {redirect} from "next/navigation"
export const dynamic="force-dynamic"
export const maxDuration=60
async function sync(){
 "use server"
 await requirePermission("events:import")
 let message=""
 try{
  const runs=await daily()
  message=runs.map(r=>r.source+" · "+r.message+" · ใหม่ "+r.added).join(" / ")
 }catch{message="ตรวจประวัติการดึงข้อมูลอีกครั้ง ยังอัปเดตหน้าตัวอย่างไม่สำเร็จ"}
 revalidatePath("/admin/review")
 revalidatePath("/preview-events")
 redirect("/admin/review?msg="+encodeURIComponent(message))
}
async function save(form:FormData){
 "use server"
 const user=await requirePermission("events:import")
 await requirePermission("events:edit")
 if(form.get("action")!=="reject")await requirePermission("events:publish")
 const field=(s:string)=>String(form.get(s)||"").trim()
 let msg="บันทึกแล้ว"
 try{
 const d=Object.fromEntries("title start end time venue district category lat lng price url description poster".split(" ").map(k=>[k,field(k)])) as Draft
 await decide(field("id"),user.id,field("action")==="reject"?null:d,field("note"),field("confirm"))
 for(const path of ["/","/calendar","/planning","/business","/preview-events","/admin/review","/admin/events"])revalidatePath(path)
 }catch(e){msg=e instanceof Error&&/^(รายการ|กรุณา|ตรวจอีก|มีงาน|พบงาน)/.test(e.message)?e.message:"บันทึกไม่ได้ ตรวจสิทธิ์หรือโหลดหน้าใหม่"}
 redirect("/admin/review?msg="+encodeURIComponent(msg))
}
const thaiDate=(s:string)=>valid(s)?new Date(s).toLocaleDateString('th-TH',{dateStyle:'medium',timeZone:'Asia/Bangkok'}):'รอยืนยันวันที่'
const input="block rounded-lg border border-slate-300 w-full px-3 py-2 bg-white text-slate-900"
export default async function Review({searchParams}:{searchParams:Promise<{msg?:string,filter?:string,page?:string}>}){
 let canPublish=false
 try{const actor=await requirePermission("events:import");canPublish=actor.permissions.some(p=>p==="*"||p==="events:publish")}catch{return <a href="/login">เข้าสู่ระบบด้วยบัญชีผู้ดูแล</a>}
 const [queue,logs,events,districts,history,count]=await Promise.all([
 prisma.intake.findMany({where:{status:"WAITING"},orderBy:{firstSeen:"asc"}}),
 prisma.collectionRun.findMany({orderBy:{started:"desc"},take:6}),
 prisma.event.findMany({where:{status:"PUBLISHED"},orderBy:{startDate:"desc"}}),
 prisma.district.findMany({orderBy:{nameTh:"asc"}}),
 prisma.intake.findMany({where:{status:{not:"WAITING"}},orderBy:{decisionAt:"desc"},take:10}),
 prisma.intake.count({where:{status:"WAITING"}})])
 const params=await searchParams
 const venues=await prisma.venue.findMany()
 const enriched=queue.map(q=>enrich(JSON.parse(q.parsed),venues))
 const drafts=enriched.map(x=>x.d)
 const published=events.map(e=>({title:e.title,url:e.primarySourceUrl||"",start:new Date(+e.startDate+25200000).toISOString().slice(0,10)}))
 const places=new Set(districts.map(x=>x.slug))
 const versions=await prisma.intake.findMany({where:{url:{in:queue.map(q=>q.url).filter(Boolean)}},select:{id:true,raw:true,url:true,firstSeen:true,lastSeen:true,source:true,parsed:true}})
 const reviewed=queue.map((q,i)=>({q,...enriched[i],rev:revision(q,versions),...quality(drafts[i],[...published,...drafts.filter((_,j)=>i!==j)],places)}))
 const filters=[["all","ทั้งหมด",reviewed],["missing","ต้องเติมข้อมูล",reviewed.filter(x=>x.missing.length)],["similar","อาจซ้ำหรือเปลี่ยนวัน",reviewed.filter(x=>x.match)],["changed","มีการเปลี่ยนแปลง",reviewed.filter(x=>x.rev.newer||x.rev.warning||x.rev.changes.length)],["ready","พร้อมตรวจ",reviewed.filter(x=>x.ready&&!x.rev.newer&&!x.rev.warning&&!x.rev.changes.length)]] as const
 const [mode,,selected]=filters.find(f=>f[0]===params.filter)||filters[0]
 const page=Math.min(Math.max(1,Math.floor(Number(params.page)||1)),Math.max(1,Math.ceil(selected.length/60)))
 const visible=selected.slice((page-1)*60,page*60)
 const images=new Map<string,string>()
 for(const {q} of visible){
  if(!/^[a-f0-9]{64}$/.test(q.id)||!existsSync("public/preview-images/"+q.id+".webp"))continue
  images.set(q.id,await poster(q.id).catch(()=>""))
 }
 const pending=visible.map(x=>x.d).filter(d=>valid(d.start)&&valid(d.end)&&d.start<=d.end)
 const preview=overlaps(pending.map((d,i)=>({title:d.title,venueName:d.venue,districtId:d.district||"missing"+i,startDate:new Date(d.start),endDate:new Date(d.end)})))
 const pairs=overlaps(events)
 return <><Navbar/><main className="kg"><div className="space-y-4">
 <a className="text-sm text-slate-600" href="/admin/events">← จัดการกิจกรรม</a>
 <div className="kg-heading"><div><h1>คิว<span>ตรวจงาน</span></h1><p>รอตรวจ {count} รายการ · เผยแพร่แล้ว {events.length} งาน</p></div><form action={sync}><button className="kg-go"><RefreshCw size={17}/>ดึงและทำความสะอาดทุกแหล่ง</button></form></div>
 {params.msg&&<p role="status" className="kg-warning">{params.msg}</p>}
 <details className="kg-tools"><summary>ทะเบียนสถานที่ · {venues.length} แห่ง / {districts.length} อำเภอ</summary>{venues.map(v=><p key={v.slug} className="p-3 text-sm"><a className="underline" href={v.reference} target="_blank" rel="noreferrer">{v.name} ↗</a> · {v.lat}, {v.lng}<br/>{v.aliases.join(" · ")}</p>)}</details>
 <details className="kg-tools"><summary>แหล่งข้อมูล ประวัติการนำเข้า และสถิติงานซ้อน</summary>
 <div className="flex flex-wrap gap-3 text-sm">{Object.entries(feeds).map(([key,url])=><a className="bg-white rounded-xl p-3 underline" key={key} href={url} target="_blank" rel="noreferrer">{key} ↗</a>)}<span className="p-3">ฟีดพาร์ทเนอร์ · {process.env.PARTNER_EVENTS_URL?"ตั้งค่าแล้ว":"ยังไม่ได้เชื่อม"}</span><a className="p-3 text-slate-700 underline" href="/planning">วิเคราะห์งานซ้อน →</a></div>

 <section className="bg-white border border-slate-200 p-4 rounded-xl"><b>ประวัติการดึงข้อมูล</b>{logs.map(l=><p key={l.id} className="text-sm py-1">{l.started.toLocaleString("th-TH",{timeZone:"Asia/Bangkok"})} · {l.source} · {l.message} · พบ {l.received} · ใหม่ {l.added} · ข้อมูลเดิม {l.received-l.added}</p>)}</section>
 <details className="p-4 bg-amber-50 rounded-xl"><summary>ทดลองวิเคราะห์คิวนี้ก่อนเผยแพร่ · มีช่วงวัน {pending.length} รายการ · วันตรงกัน {preview.length} คู่</summary><p>ใช้เฉพาะรายการในคิวที่แสดง อาจมีงานซ้ำหรือวันคลาดเคลื่อน</p>{preview.map((p,i)=><p className="py-2 border-b" key={i}>{p.start} ถึง {p.end}<br/>{p.a} / {p.b}</p>)}</details>
 <details className="p-4 bg-white rounded-xl"><summary>งานที่มีวันตรงกัน · ยังไม่ยืนยันว่าเวลาหรือพื้นที่ชนกัน</summary>{pairs.map((p,i)=><p className="py-2 border-b" key={i}>{p.start} ถึง {p.end} · {p.area}<br/>{p.a} / {p.b}</p>)}</details>
 <details><summary>ผลพิจารณา 10 รายการล่าสุด</summary>{history.map(h=><p key={h.id}>{JSON.parse(h.parsed).title} · {h.status} · {h.note}</p>)}</details>
 </details>
 <section><nav className="kg-tabs">{filters.map(([key,label,list])=><a key={key} aria-current={key===mode?"page":undefined} href={"?filter="+key}>{label} <b>{list.length}</b></a>)}</nav>
 <p className="kg-muted">เลือกรายการเพื่อเทียบต้นฉบับและแก้ไขก่อนเผยแพร่ งานหนึ่งอาจอยู่ได้หลายกลุ่ม</p>
 {!visible.length&&<p>ไม่มีงานในกลุ่มนี้</p>}
 {selected.length>60&&<div>{page>1&&<a href={`?filter=${mode}&page=${page-1}`}>← ก่อนหน้า</a>} หน้า {page} {page*60<selected.length&&<a href={`?filter=${mode}&page=${page+1}`}>ถัดไป →</a>}</div>}
 </section>
 {visible.map(({q,d,venue,missing,match,rev})=>{
 const {score,gaps}=assessment(d,!!match,places)
 const text=images.get(q.id)
 const suggestions=hints([d.title,d.description,text].join(" "))

  return <details key={q.id} className="kg-item">
 <summary>{images.has(q.id)&&<img alt="" src={"/preview-images/"+q.id+".webp"}/>}<div className="min-w-0 flex-1"><small>{q.source==="KKL"?"Khon Kaen Link":q.source} · {thaiDate(d.start)} {d.end!==d.start&&d.end?"– "+thaiDate(d.end):""}</small><h3 className="font-bold my-1">{d.title||"ขาดชื่อ"}</h3><small>{d.venue||"รอสถานที่"}</small></div>
 <span className="text-sm font-semibold">{score}/100</span><span className="kg-tag">{rev.warning||rev.newer||rev.changes.length?"ข้อมูลเปลี่ยน":match?"อาจซ้ำ":missing.length?"ต้องเติม "+missing.length+" ส่วน":"พร้อมตรวจ"}</span><ChevronDown size={18}/></summary>
 <p className="text-sm mt-3">คะแนนความครบถ้วน {score}/100 · {gaps.length?"ขาดคะแนน "+gaps.join(" / "):"ครบทุกเกณฑ์"} · ต้องตรวจค่าเข้าและยืนยันก่อนเผยแพร่</p>
 {venue&&<a className="text-sm underline" href={venue.reference} target="_blank" rel="noreferrer">ตรวจพิกัดจากทะเบียนสถานที่ · {venue.name} ↗</a>}
 {match&&<p className="kg-warning">ตรวจเทียบกับ {match.title} · {thaiDate(match.start)}</p>}
 {!!missing.length&&<p className="my-3 text-sm">ต้องเติม {missing.join(" · ")}</p>}
 {q.url&&<a className="text-slate-700 underline" href={q.url} target="_blank" rel="noreferrer">เปิดต้นทาง ↗</a>}
 <p className="text-sm py-2">พบล่าสุด {q.lastSeen.toLocaleString("th-TH",{timeZone:"Asia/Bangkok"})}</p>
 {rev.newer&&<p className="text-red-800">มีข้อมูลใหม่กว่าจากลิงก์เดียวกัน ระงับการอนุมัติรายการนี้</p>}
 {rev.warning&&<p className="text-red-800">พบคำว่า {rev.warning} ตรวจต้นทาง แก้สถานะงานเดิม แล้วปิดรายการนี้โดยไม่เผยแพร่</p>}
 {!!rev.changes.length&&<div className="bg-amber-50 p-3 break-words"><b>เทียบกับข้อมูลก่อนหน้าจากลิงก์เดียวกัน</b>{rev.changes.map(c=><p key={c.key}>{c.label} · {c.before||"–"} → {c.after||"–"}</p>)}</div>}
 {images.has(q.id)&&<div className="grid sm:grid-cols-2 gap-4"><img className="max-h-72 mx-auto" alt={d.title} src={"/preview-images/"+q.id+".webp"}/><PosterReview ocr={text?{text,...hints(text)}:undefined} start={d.start} end={d.end}/></div>}
 {d.poster&&<a className="underline" href={d.poster} rel="noreferrer" target="_blank">เปิดภาพจากต้นทาง ↗</a>}
 <details><summary>ดูข้อมูลต้นฉบับ</summary><pre className="bg-slate-50 p-3 my-3 whitespace-pre-wrap break-all max-h-48 overflow-auto text-xs">{q.raw}</pre></details>
 {!d.category&&suggestions.category&&<p className="text-slate-700 py-2">ประเภทที่แนะนำจากข้อความและภาพ · {suggestions.category}</p>}
 <form action={save} className="grid sm:grid-cols-2 gap-3 text-sm">
 <input type="hidden" name="id" value={q.id}/>
 {Object.entries({title:"ชื่องาน",category:"ประเภท",start:"เริ่ม",end:"สิ้นสุด",venue:"สถานที่",time:"เวลา ถ้าไม่ทราบให้เว้นว่าง",lat:"ละติจูดสถานที่จริง",lng:"ลองจิจูดสถานที่จริง",url:"URL อ้างอิง HTTPS",poster:"ภาพ HTTPS ที่ได้รับอนุญาต",confirm:"รหัสยืนยันกรณีงานคล้าย",note:"เหตุผลหรือหลักฐานที่ตรวจแล้ว"}).map(([k,v])=><label key={k}>{v}<input className={input} name={k} type={["start","end"].includes(k)?"date":"text"} defaultValue={d[k as keyof Draft]||""}/></label>)}
 <label>อำเภอ<select className={input} name="district" defaultValue={d.district}><option value="">เลือกอำเภอ</option>{districts.map(x=><option key={x.id} value={x.slug}>{x.nameTh}</option>)}</select></label>
 <label>ค่าเข้า<select className={input} name="price" defaultValue={d.price}><option value="">ยังไม่ทราบ</option><option value="free">ฟรี</option><option value="paid">มีค่าใช้จ่าย</option></select></label>
 <label className="sm:col-span-2">รายละเอียด<textarea className={input} name="description" defaultValue={d.description}/></label>
 <button className="p-3 bg-slate-900 text-white disabled:opacity-40 rounded-xl" disabled={!canPublish||rev.newer||!!rev.warning} name="action" value="approve">{canPublish?"ยืนยันและเผยแพร่":"รอผู้มีสิทธิ์เผยแพร่"}</button>
 <button className="p-3 bg-rose-50 rounded-xl text-rose-800" name="action" value="reject">ปิดรายการโดยไม่เผยแพร่</button>
 </form></details>})}</div></main></>
}
