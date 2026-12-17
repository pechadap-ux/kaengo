import type {Draft} from './collect'
export function alertText(raw:string){
 let text=raw
 try{
  const e=JSON.parse(raw)
  text=[e.eventStatus,e.name,e.title,e.description].filter(Boolean).join(" ")
 }catch{}
 return text.match(/ยกเลิก(?:การจัด)?งาน|เลื่อน(?:การจัด|วันจัด|กำหนด|งาน)|cancelled|canceled|postponed|rescheduled/i)?.[0]||""
}
type Version={raw?:string,id:string,source:string,url:string,parsed:string,firstSeen:Date,lastSeen:Date}
const labels={title:'ชื่อ',start:'วันเริ่ม',end:'วันสิ้นสุด',time:'เวลา',venue:'สถานที่',category:'ประเภท',price:'ค่าเข้า',poster:'ภาพ',description:'รายละเอียด',district:'อำเภอ',lat:'ละติจูด',lng:'ลองจิจูด'}
export function revision(row:Version,history:Version[]){
 const d:Draft=JSON.parse(row.parsed)
 const related=history.filter(x=>row.url&&x.source===row.source&&x.url===row.url&&x.id!==row.id)
 const previous=related.filter(x=>x.firstSeen<row.firstSeen).sort((a,b)=>+b.firstSeen-+a.firstSeen)[0]
 const old:Draft|undefined=previous&&JSON.parse(previous.parsed)
 const changes=old?(Object.keys(labels) as (keyof typeof labels)[]).filter(k=>old[k]!==d[k]).map(k=>({key:k,label:labels[k],before:old[k],after:d[k]})):[]
 const warning=alertText(row.raw||"")||alertText(d.title+" "+d.description)
 return {previous,changes,warning,newer:related.some(x=>x.lastSeen>row.lastSeen)}
}
