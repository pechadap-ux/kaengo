"use client"
import {useEffect,useState} from 'react'
import {thaiDay} from '@/lib/dates'
import Link from 'next/link'
type Row={id:string,slug:string,title:string,venueName:string,startDate:string,endDate:string,timeLabel:string}
export function BusinessCalendar(){
 const [start,setStart]=useState(()=>thaiDay())
 const [list,setList]=useState<Row[]>([])
 const [status,setStatus]=useState('กำลังโหลด')
 const [page,setPage]=useState(1)
 const end=start?new Date(Date.parse(start)+29*86400000).toISOString().slice(0,10):''
 useEffect(()=>{
  if(!start)return
  const controller=new AbortController()
  setStatus('กำลังโหลด')
  fetch('/api/v1/events?from='+start+'&to='+end+'&page='+page,{signal:controller.signal,cache:'no-store'}).then(async res=>{
   if(!res.ok)throw Error()
   const {data}=await res.json()
   if(controller.signal.aborted)return
   setList(data);setStatus(data.length?'':'ไม่พบกิจกรรมในหน้านี้')
  }).catch(()=>{if(!controller.signal.aborted)setStatus('โหลดไม่ได้ ลองเลือกวันอีกครั้ง')})
  return ()=>controller.abort()
 },[start,end,page])
 return <section className="bg-white p-5 rounded-3xl border border-slate-200 mb-6">
 <div className="flex justify-between items-center gap-3 flex-wrap"><h2 className="text-xl font-bold">กิจกรรมใน 30 วัน · สำหรับวางแผนธุรกิจ</h2>
 <label>เริ่ม <input className="border rounded-lg p-2" type="date" min="2000-01-01" max="2099-11-30" value={start} onChange={e=>{if(e.target.value&&e.target.validity.valid){setStart(e.target.value);setPage(1)}}}/></label></div>
 <p className="text-sm my-2 text-slate-600">เฉพาะงานเผยแพร่ รวมข้อมูลสาธิต · เลือกวันที่จัดงานเพื่อดูงานใกล้กันและเตรียมกำลังคน</p>
 <div className="max-h-80 overflow-auto">{status||list.map(r=>{
 const date=thaiDay(r.startDate)<start?start:thaiDay(r.startDate)
 return <div key={r.id} data-event-id={r.id} className="border-t border-slate-100 py-3 flex flex-wrap gap-2 justify-between">
 <Link href={'/events/'+r.slug}><b>{r.title}</b><p className="text-sm text-slate-600">{r.venueName} · {r.timeLabel}</p></Link>
 <Link className="underline text-sm" href={'/planning?start='+start+'&date='+date+'#detail'}>{new Date(date).toLocaleDateString('th-TH',{timeZone:'Asia/Bangkok',dateStyle:'medium'})} →</Link></div>})}</div>
 {page>1&&<button className="mr-3 underline" onClick={()=>setPage(page-1)}>ก่อนหน้า</button>}
 {list.length===20&&!status&&<button className="underline" onClick={()=>setPage(page+1)}>ถัดไป</button>}
 </section>
}
