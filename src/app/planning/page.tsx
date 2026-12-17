import {PlanNotice} from "@/components/PlanNotice"
import {CalendarDays,MapPin,Clock3,ChevronLeft,ChevronRight,CalendarRange,Hotel,Utensils,Landmark,ArrowUpRight,Search,Lightbulb,ChartColumn,TriangleAlert} from "lucide-react"
import Link from "next/link"
import {Navbar} from '@/components/Navbar'
import {prisma} from '@/lib/prisma'
import {dayTH,addDays,plan,distance} from '@/lib/planning'
export const dynamic='force-dynamic'
const fmt=(s:string)=>new Date(s).toLocaleDateString('th-TH',{day:'numeric',month:'short',year:'2-digit',timeZone:'Asia/Bangkok'})
export default async function Planning({searchParams}:{searchParams:Promise<Record<string,string>>}){
 const q=await searchParams
 const start=/^20\d\d-\d\d-\d\d$/.test(q.start)&&Number.isFinite(Date.parse(q.start))&&addDays(q.start,0)===q.start?q.start:dayTH(new Date())
 const length=[7,30,90,365].includes(+q.days)?+q.days:30
 const km=[1,3,5,10,20,50].includes(+q.km)?+q.km:5
 const [districts,hotels,events]=await Promise.all([
 prisma.district.findMany({orderBy:{nameTh:'asc'}}),
 prisma.hotel.findMany({where:{isVerifiedPartner:true},orderBy:{name:'asc'}}),
 prisma.event.findMany({where:{status:'PUBLISHED',endDate:{gte:new Date(start+'T00:00:00+07:00')},startDate:{lt:new Date(addDays(start,length)+'T00:00:00+07:00')}},include:{district:true},orderBy:{startDate:'asc'}})])
 const area=districts.find(d=>d.slug===q.area),hotel=hotels.find(h=>h.id===q.area)
 const list=events.filter(e=>(!area||area.id===e.districtId)&&(!hotel||distance(hotel,e)<=km))
 const days=plan(list,start,length,km)
 const peak=[...days].sort((a,b)=>b.events.length-a.events.length||b.conflicts-a.conflicts)[0]
 const focus=days.find(d=>d.date===q.date)||peak
 const href=(date:string)=>'?'+new URLSearchParams({start,days:String(length),area:area?.slug||hotel?.id||'',km:String(km),date})+'#detail'
 const low=days.filter(d=>d.events.length===Math.min(...days.map(x=>x.events.length))).slice(0,3)
 const places=districts.map(d=>({name:d.nameTh,n:list.filter(e=>e.districtId===d.id).length})).filter(d=>d.n).sort((a,b)=>b.n-a.n)
 const offset=length<=30?0:Math.floor(days.indexOf(focus)/28)*28
 const slice=days.slice(offset,offset+(length<=30?length:28))
 const firstConflict=days.find(d=>d.conflicts)
 const stats=[
 {label:'กิจกรรมทั้งหมด',value:list.length+' งาน',icon:CalendarDays,day:peak.date},
 {label:'วันที่งานมากที่สุด',value:list.length?fmt(peak.date)+' · '+peak.events.length+' งาน':'ยังไม่มีงาน',icon:ChartColumn,day:peak.date},
 {label:'วันที่มีงานซ้อนใกล้กัน',value:days.filter(d=>d.conflicts).length+' วัน',icon:TriangleAlert,day:firstConflict?.date}]
 const ending=days[length-1].date
 const period=(n:number)=>'?'+new URLSearchParams({start:addDays(start,n),days:String(length),area:area?.slug||hotel?.id||'',km:String(km)})+'#calendar'
 const tips=[
 {icon:Hotel,name:'โรงแรม',text:'ตรวจยอดจองคืน '+fmt(addDays(peak.date,-1))+' และ '+fmt(peak.date)+' ก่อนจัดกะรับแขก'},
 {icon:Utensils,name:'ร้านอาหารและร้านค้า',text:focus.events.length?'เช็กยอดจองและเตรียมสินค้าก่อนเริ่มงานวันที่ '+fmt(focus.date)+' ตามสถานที่ในรายการ':'ยังไม่มีงานในวันนี้ ควรดูยอดขายปกติประกอบ'},
 {icon:CalendarRange,name:'ผู้จัดงาน',text:'วันที่มีงานน้อย ลองตรวจวันว่างกับเจ้าของสถานที่'},
 {icon:Landmark,name:'หอการค้าและเมือง',text:focus.conflicts?'ประสานผู้จัด '+focus.conflicts+' คู่เรื่องจุดจอดรถและทางเข้าออกวันที่ '+fmt(focus.date):firstConflict?'ตรวจแผนจราจรสำหรับงานซ้อนวันที่ '+fmt(firstConflict.date):'ตรวจช่วงเวลาที่ยังไม่ระบุก่อนประเมินการจราจร'}]
 return <><Navbar/><main className="kg">
 <div className="kg-heading"><div><h1>วางแผน<span>กิจกรรมเมือง</span></h1><p>เลือกพื้นที่และวันที่ เพื่อดูว่างานไหนจัดใกล้กันและซ้อนเวลา</p></div><span className="kg-tag">เฉพาะงานเผยแพร่ · รวมข้อมูลสาธิต</span></div>
 <form className="kg-form">
 <label>พื้นที่หรือโรงแรม<select name="area" defaultValue={q.area}><option value="">ทุกอำเภอในขอนแก่น</option><optgroup label="อำเภอ">{districts.map(d=><option key={d.id} value={d.slug}>{d.nameTh}</option>)}</optgroup><optgroup label="รอบโรงแรม">{hotels.map(h=><option key={h.id} value={h.id}>{h.name}</option>)}</optgroup></select></label>
 <label>วันที่เริ่มดู<input type="date" name="start" required defaultValue={start}/></label>
 <label>ระยะเวลา<select name="days" defaultValue={length}>{[7,30,90,365].map(n=><option key={n} value={n}>{n} วัน</option>)}</select></label>
 <label>ระยะที่ถือว่าใกล้กัน<select name="km" defaultValue={km}>{[1,3,5,10,20,50].map(n=><option key={n} value={n}>{n} กม.</option>)}</select></label>
 <button className="kg-go"><Search size={18}/>วิเคราะห์ช่วงนี้</button></form>
 <div className="kg-stats">{stats.map(({icon:Icon,label,value,day})=><Link key={label} href={day?href(day):'#calendar'}><i><Icon size={21}/></i><div><small>{label}</small><strong>{value}</strong></div><ArrowUpRight size={17}/></Link>)}</div>
 <div id="calendar" className="kg-columns">
 {!hotel&&<PlanNotice area={area?.nameTh} from={start} to={addDays(start,length-1)}/>}
 <section className="kg-panel"><div className="kg-row"><h2><CalendarDays/>ปฏิทินกิจกรรม</h2><div className="flex gap-1">
 <Link aria-label="ช่วงก่อนหน้า" className="kg-arrow" href={offset?href(days[offset-28].date).replace('#detail','#calendar'):period(-length)}><ChevronLeft/></Link>
 <Link aria-label="ช่วงถัดไป" className="kg-arrow" href={days[offset+slice.length]?href(days[offset+slice.length].date).replace('#detail','#calendar'):period(length)}><ChevronRight/></Link></div></div>
 <p className="kg-muted">{fmt(slice[0].date)} – {fmt(slice[slice.length-1].date)}{length>30&&' · ดูถึง '+fmt(ending)}</p>
 <div className="kg-grid">{['จ.','อ.','พ.','พฤ.','ศ.','ส.','อา.'].map(t=><b key={t}>{t}</b>)}
 {slice.map((d,i)=><Link key={d.date} href={href(d.date)} aria-current={d===focus?'date':undefined} aria-label={fmt(d.date)+' '+d.events.length+' งาน ซ้อน '+d.conflicts+' คู่'} style={i===0?{gridColumnStart:(new Date(d.date).getUTCDay()+6)%7+1}:undefined} className={'kg-day level'+Math.min(3,d.events.length)}>
 <span>{+d.date.slice(-2)}{d.date.endsWith('-01')?' '+fmt(d.date).split(' ')[1]:''}</span>{!!d.conflicts&&<i/>}<small>{d.events.length?d.events.length+' งาน':'–'}</small></Link>)}</div>
 <div className="kg-key"><span><i className="level0"/>ไม่มีงาน</span><span><i className="level1"/>1 งาน</span><span><i className="level2"/>2 งาน</span><span><i className="level3"/>3 งานขึ้นไป</span><span><i/>เวลาซ้อน</span></div>
 <p className="kg-muted">กดวันที่เพื่อดูงานและสถานที่ · งานหลายวันนับทุกวันที่จัด</p></section>
 <section className="kg-panel" id="detail"><div className="kg-row"><h2>{new Date(focus.date).toLocaleDateString('th-TH',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Bangkok'})}</h2><b className="kg-tag">{focus.events.length} งาน</b></div>
 <p className="kg-muted">{hotel?'รอบ '+hotel.name+' ภายใน '+km+' กม.':area?.nameTh||'ทุกอำเภอในขอนแก่น'}</p>
 {!focus.events.length&&<p className="py-8">ยังไม่มีงานเผยแพร่ในวันนี้ ลองเลือกวันอื่นในปฏิทิน</p>}
 {!!focus.pairs.length&&<details className="kg-warning" open={focus.conflicts>0}><summary>งานใกล้กัน {focus.pairs.length} คู่ · เวลาซ้อน {focus.conflicts} คู่</summary>
 {focus.pairs.map(p=><p key={p.a.id+p.b.id}><b>{p.overlap===null?'ต้องตรวจเวลา':p.overlap?'เวลาซ้อน':'เวลาต่างกัน'} · {p.km.toFixed(1)} กม.</b><br/>{p.a.title} / {p.b.title}</p>)}</details>}
 {!focus.pairs.length&&!!focus.events.length&&<p className="mt-3 text-sm text-slate-600">ไม่พบคู่กิจกรรมในระยะ {km} กม.</p>}
 {focus.events.map(e=><Link className="kg-event" data-event-id={e.id} key={e.id} href={'/events/'+e.slug}><img src={e.posterUrl||'/images/kaengo-logo.png'} alt=""/><div><b>{e.title}</b>{e.slug.startsWith("kk-")&&<small>ตรวจแล้ว · {e.primarySourceName}</small>}<small><Clock3/>{e.timeLabel}</small><small><MapPin/>{e.venueName} · {e.district.nameTh}{hotel&&' · '+distance(hotel,e).toFixed(1)+' กม.'}</small></div><ChevronRight size={16}/></Link>)}
 <a href="#calendar" className="lg:hidden block underline text-sm mt-3">กลับไปเลือกวันที่</a></section></div>
 {list.length>0&&<><h2 className="mt-8"><Lightbulb/>แนวทางวางแผน</h2><div className="kg-tips">{tips.map(({name,text,icon:Icon},i)=><div key={name}><Icon/><b>{name}</b><p>{text}</p>{i===2&&low.map(d=><Link className="mr-2 underline" key={d.date} href={href(d.date)}>{fmt(d.date)}</Link>)}</div>)}</div>
 <details className="kg-panel mt-5"><summary>กิจกรรมแยกตามอำเภอ · {places.length} อำเภอ</summary>
 {places.map(p=><div className="flex items-center gap-3 text-sm mt-4" key={p.name}><span className="w-32">{p.name}</span><div className="flex-1"><div className="rounded-full h-2 bg-amber-400" style={{width:100*p.n/places[0].n+'%'}}/></div>{p.n} งาน</div>)}</details></>}
 <p className="kg-muted mt-5">ใช้ระยะทางตรงและเวลาเดียวกันทุกวันที่จัด งานข้ามคืนหรือเวลาไม่ชัดเจนต้องตรวจเพิ่ม จำนวนงานใช้ดูความหนาแน่นเท่านั้น ยังบอกจำนวนผู้ร่วมงานหรือยอดขายไม่ได้</p>
 </main></>
}
