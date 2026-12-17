import {prisma} from "@/lib/prisma"
import {CalendarDays,MapPin,ArrowUpRight,ScanText} from "lucide-react"
import {PosterReview} from "@/components/PosterReview"
import fs from 'node:fs'
import {Navbar} from '@/components/Navbar'
import {notFound} from 'next/navigation'
export const dynamic='force-dynamic'
type Row={score?:number,category?:string,ocr?:{text:string},id:string,title:string,source:string,venue:string,url:string,start:string,end:string,image:string,notes:string[],missing?:string[]}
const date=(s:string)=>new Date(s).toLocaleDateString('th-TH',{timeZone:'Asia/Bangkok',dateStyle:'medium'})
export default async function Preview({searchParams}:{searchParams:Promise<{filter?:string}>}){
 const mode=(await searchParams).filter
 if(!fs.existsSync('../latest.json'))notFound()
 const {at,rows}:{at:string,rows:Row[]}=JSON.parse(fs.readFileSync('../latest.json','utf8'))
 const published=await prisma.event.findMany({where:{status:'PUBLISHED',primarySourceUrl:{in:rows.map(r=>r.url)}},select:{primarySourceUrl:true,slug:true,startDate:true}})
 const live=(r:Row)=>published.find(x=>x.primarySourceUrl===r.url&&new Date(+x.startDate+25200000).toISOString().slice(0,10)===r.start)
 const today=new Date(Date.now()+25200000).toISOString().slice(0,10)
 const groups=[['all','ทั้งหมด',rows],['published','เผยแพร่แล้ว',rows.filter(live)],['compare','อาจซ้ำกับงานเดิม',rows.filter(r=>r.notes.some(n=>n.startsWith('เทียบ')))],['missing','ข้อมูลไม่ครบ',rows.filter(r=>!live(r)&&r.missing?.length)],['KICE','KICE',rows.filter(r=>r.source==='KICE')],['KKL','Khon Kaen Link',rows.filter(r=>r.source==='KKL')]] as const
 const [active,,selected]=groups.find(([key])=>key===mode)||groups[0]
 return <><Navbar/><main className="kg">
 <div className="kg-heading"><div><h1>ตรวจข้อมูล<span>กิจกรรม</span></h1>
 <p>อัปเดต {new Date(at).toLocaleString('th-TH',{timeZone:'Asia/Bangkok',dateStyle:'medium',timeStyle:'short'})} น. · ตรวจสถานะรายกิจกรรม</p></div>
 <span className="kg-tag flex items-center gap-2"><ScanText size={17} className="inline mr-2"/>อ่านภาพแล้ว {rows.filter(r=>r.ocr?.text).length} จาก {rows.length} งาน</span></div>
 <nav aria-label="กรองกิจกรรม" className="kg-tabs">{groups.map(([key,label,list])=><a aria-current={key===active?'page':undefined} key={key} href={'?filter='+key}>{label} <b>{list.length}</b></a>)}</nav>
 {!selected.length&&<p>ไม่มีรายการในกลุ่มนี้</p>}
 {[false,true].map(past=>{
 const items=selected.filter(r=>(r.end<today)===past).sort((a,b)=>(past?-1:1)*a.start.localeCompare(b.start))
 if(!items.length)return null
 return <section className="mt-8" key={String(past)}><h2>{past?'กิจกรรมที่ผ่านมา':'กำลังจัดและเร็ว ๆ นี้'} <small>· {items.length} งาน</small></h2>
 <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6 mt-4 items-start">{items.map(r=>
 <article key={r.id} className="kg-card">
 <div className="kg-photo">{r.image?<a href={r.image} target="_blank" rel="noreferrer" aria-label={'ดูภาพใหญ่ '+r.title}><img src={r.image} alt={r.title}/></a>:'ยังไม่มีรูปภาพ'}</div>
 <div className="p-5"><div className="kg-row text-xs font-semibold"><a className="inline-flex items-center gap-1 text-slate-600 hover:underline" href={r.url} target="_blank" rel="noreferrer">{r.source==='KKL'?'Khon Kaen Link':'KICE'} <ArrowUpRight size={14}/></a>
 {r.notes.some(n=>n.startsWith('เทียบ'))&&<span className="kg-tag">อาจซ้ำ</span>}</div>
 <h3 className="font-bold text-lg my-3 leading-snug">{r.title}</h3>
 <p className="flex gap-2 items-center text-sm"><CalendarDays size={16} className="text-amber-600 shrink-0"/>{date(r.start)}{r.start!==r.end?' – '+date(r.end):''}</p>
 <p className="flex gap-2 mt-2 text-sm text-slate-600"><MapPin size={16} className="shrink-0 mt-0.5"/>{r.venue||'รอยืนยันสถานที่'}</p>
 {r.notes.map(n=><p key={n} className="kg-warning">{n}</p>)}
 {live(r)?<a className="block mt-4 font-semibold underline text-emerald-800" href={'/events/'+live(r)?.slug}>เผยแพร่แล้ว · เปิดดูงาน ↗</a>:<p className="text-sm mt-3">รอตรวจ · {r.category||'รอระบุประเภท'} · ความครบถ้วน {r.score??'–'}/100</p>}
 {!live(r)&&!!r.missing?.length&&<details className="mt-4 border-t border-slate-100 pt-3 text-sm text-slate-600"><summary>ต้องเติมข้อมูล {r.missing.length} ส่วน</summary><p className="mt-2">{r.missing.join(' · ')}</p></details>}
 <PosterReview ocr={r.ocr} start={r.start} end={r.end}/></div></article>)}</div></section>})}
 </main></>
}
