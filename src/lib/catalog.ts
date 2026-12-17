import type {Venue} from '@prisma/client'
import {type Draft,problems,valid,link} from './collect'
import {windowMinutes} from './planning'
const key=(s:string)=>s.normalize('NFC').toLowerCase().replace(/[\s.]+/g,'')
const rules:[RegExp,string][]=[
 [/คอนเสิร์ต|concert/i,'คอนเสิร์ต'],[/มาราธอน|marathon|งานวิ่ง/i,'งานวิ่ง'],
 [/ปีนผา|กีฬา/,'กีฬา'],[/ดูดาว|ดาราศาสตร์|narit|full moon/i,'ดาราศาสตร์'],
 [/สัมมนา|ประชุม|CWIE|conference/i,'งานสัมมนา'],[/ตักบาตร|พุทธมณฑล/,'วัฒนธรรม'],
 [/ศิลปกรรม|นิทรรศการ/,'นิทรรศการ'],[/สมัครงาน|สนามสอบ/,'การศึกษาและอาชีพ'],
 [/expo|แฟร์|sugarex|ตลาดนัด/i,'งานแสดงสินค้า'],[/เทศกาล|festival|\bfest\b|pumpkin land/i,'เทศกาล']]
export function enrich(input:Draft,venues:Venue[]){
 const d={...input}
 const candidates=venues.filter(v=>[v.name,...v.aliases].some(name=>key(name)===key(d.venue))&&(!d.district||v.districtSlug===d.district))
 const venue=candidates.length===1?candidates[0]:undefined
 if(venue){
  d.venue=venue.name
  d.district=venue.districtSlug
  if(!d.lat&&!d.lng){d.lat=String(venue.lat);d.lng=String(venue.lng)}
 }
 if(!d.category)d.category=rules.find(([re])=>re.test(d.title))?.[1]||''
 return {d,venue}
}
export function assessment(d:Draft,duplicate:boolean,places:Set<string>){
 const points:[string,number,boolean][]=[
 ['ชื่อ',10,!!d.title],['วันที่',20,valid(d.start)&&valid(d.end)&&d.start<=d.end],
 ['เวลา',10,!!windowMinutes(d.time)],['สถานที่และอำเภอ',15,!!d.venue&&places.has(d.district)],
 ['พิกัด',10,!problems(d).includes('พิกัด')],['ประเภท',10,!!d.category],
 ['ลิงก์ภาพ',5,!!link(d.poster)],['ที่มา',10,!!link(d.url)],['ไม่พบงานคล้าย',10,!duplicate]]
 return {score:points.reduce((n,[,value,ok])=>n+(ok?value:0),0),gaps:points.filter(x=>!x[2]).map(x=>x[0])}
}
