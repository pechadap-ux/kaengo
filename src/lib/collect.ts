import {readFileSync} from "node:fs"
import {rootCertificates} from "node:tls"
import {load} from "cheerio"
import {createHash} from "node:crypto"
export const feeds = {KICE:"https://kice-center.com/upcoming-event/",KKL:"https://www.khonkaenlink.info/events/"}
export type Feed=keyof typeof feeds|"PARTNER"
export const hash=(s:string)=>createHash("sha256").update(s).digest("hex")
export function valid(s:string){
 return /^20\d\d-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().startsWith(s)
}
const names="มกราคม กุมภาพันธ์ มีนาคม เมษายน พฤษภาคม มิถุนายน กรกฎาคม สิงหาคม กันยายน ตุลาคม พฤศจิกายน ธันวาคม ม.ค. ก.พ. มี.ค. เม.ย. พ.ค. มิ.ย. ก.ค. ส.ค. ก.ย. ต.ค. พ.ย. ธ.ค. january february march april may june july august september october november december".split(" ")
const month=names.join("|").replace(/\./g,"\\.")
const pad=(n:number)=>String(n).padStart(2,"0")
function iso(day:string,m:string,year:string){
 let y=+year
 if(y>=60&&y<=79)y+=2500
 if(y>2400)y-=543
 return y+"-"+pad(names.indexOf(m)%12+1)+"-"+pad(+day)
}
export function range(text:string){
 const t=digits(text).toLowerCase().replace(/\s+/g," ").replace(/[–—]/g,"-")
 const re=new RegExp("(?<![0-9])(?:(\\d{1,2})\\s*("+month+")?\\s*(\\d{4})?\\s*(?:-|ถึง)\\s*)?((?:\\d{1,2}\\s*,\\s*)*\\d{1,2})\\s*("+month+")\\s*(\\d{4}|[67]\\d)(?!\\d)","g")
 const found=new Set<string>()
 for(const m of t.matchAll(re)){
  const days=m[4].split(",")
  if(days.some((d,i)=>i&&+d!==+days[i-1]+1))return []
  const a=iso(m[1]||days[0],m[2]||m[5],m[3]||m[6]),b=iso(days[days.length-1],m[5],m[6])
  if(!valid(a)||!valid(b)||a>b)return []
  found.add(a+" "+b)
 }
 return found.size===1?[...found][0].split(" "):[]
}
const str=(v:unknown)=>typeof v==="string"?v.replace(/\s+/g," ").trim():""
export function link(v:unknown){
 try{const u=new URL(str(v));return u.protocol==="https:"&&!u.username&&!u.password?u.href:""}catch{return ""}
}
export function cleanText(value:unknown){
 let s=str(value).normalize('NFC').replace(/[\u200B\uFEFF\u0000-\u0008\u000E-\u001F]/g,'')
 if(/<\/?[a-z!]|&(?:#\d+|#x[\da-f]+|[a-z]+);/i.test(s)){
  const doc=load(s,{},false)
  doc('style,script,noscript,template').remove()
  doc('br,p,div,li').before(' ').after(' ')
  s=doc.root().text()
 }
 return str(s.replace(/<\/?[a-z][^>]*>/gi,' ').replace(/[\u200B\uFEFF]/g,''))
}
const digits=(s:string)=>s.replace(/[๐-๙]/g,n=>String(n.charCodeAt(0)-3664))
export function cleanDate(value:unknown){
 const s=digits(cleanText(value))
 const m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
 const th=s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/)
 if(m||th){
  const y=Number(m?m[1]:th![3])
  return (y>=2500?y-543:y)+'-'+pad(Number((m||th)![2]))+'-'+pad(Number(m?m[3]:th![1]))
 }
 if(/^\d{4}-\d\d-\d\dT/.test(s)&&valid(s.slice(0,10))&&Number.isFinite(Date.parse(s))){
  return /Z$|[+-]\d\d:\d\d$/.test(s)?new Date(Date.parse(s)+25200000).toISOString().slice(0,10):s.slice(0,10)
 }
 const [a,b]=range(s)
 return a&&a===b?a:s
}
function sourceLink(v:unknown){
 const url=link(v)
 if(!url)return ''
 const u=new URL(url)
 for(const k of [...u.searchParams.keys()])if(/^(utm_.*|fbclid|gclid)$/i.test(k))u.searchParams.delete(k)
 return u.href
}
export function normalize(x:Record<string,unknown>){
 const title=cleanText(x.title||x.event_name)
 const place=cleanText(x.venueName||x.venue)
 const venue=/^k\.?i\.?c\.?e\.?$/i.test(place)?'KICE':place
 const price=x.isFree===true||x.isFree==='true'?'free':x.isFree===false||x.isFree==='false'?'paid':cleanText(x.price)
 return {title,venue,category:cleanText(x.category),
 start:cleanDate(x.startDate||x.start_date||x.start),end:cleanDate(x.endDate||x.end_date||x.end),
 url:sourceLink(x.sourceUrl||x.source_url||x.url),
 district:cleanText(x.districtSlug||x.district).toLowerCase()||(/^KICE$/i.test(venue)?'mueang-khon-kaen':''),
 time:cleanText(x.timeLabel||x.time),price,
 lat:digits(str(String(x.latitude??x.lat??''))),lng:digits(str(String(x.longitude??x.lng??''))),
 description:cleanText(x.description).slice(0,2000),poster:link(x.posterUrl||x.poster)}
}
export type Draft=ReturnType<typeof normalize>
export function problems(d:Draft){
 const issues=[]
 if(!d.title)issues.push("ชื่องาน")
 if(!valid(d.start)||!valid(d.end)||d.start>d.end)issues.push("ช่วงวันที่")
 if(!d.venue||!d.district)issues.push("สถานที่และอำเภอ")
 if(![d.lat,d.lng].every(v=>/^\d+(?:\.\d+)?$/.test(v))||!(+d.lat>=15&&+d.lat<=18&&+d.lng>=101&&+d.lng<=104))issues.push("พิกัด")
 if(!d.category)issues.push("ประเภทงาน")
 if(!link(d.url))issues.push("URL อ้างอิง")
 if(!["free","paid"].includes(d.price))issues.push("ค่าเข้า")
 return issues
}
export function record(raw:string,d:Draft){
 const parsed=JSON.stringify(d)
 return {id:hash(parsed+"\n"+raw),url:d.url,raw,parsed}
}
import {fetch as serverFetch,EnvHttpProxyAgent} from "undici"
export const proxy=process.env.HTTPS_PROXY||process.env.https_proxy?new EnvHttpProxyAgent(process.env.NODE_EXTRA_CA_CERTS?{requestTls:{ca:[...rootCertificates,readFileSync(process.env.NODE_EXTRA_CA_CERTS,"utf8")]}}:{}):undefined
export async function readWeb(url:string){
 const res=await serverFetch(url,{dispatcher:proxy,redirect:"error",signal:AbortSignal.timeout(15000)})
 if(!res.ok)throw Error("HTTP "+res.status)
 return await res.text()
}
export async function collect(source:Feed,read=readWeb){
 if(source==="PARTNER"){
  const url=link(process.env.PARTNER_EVENTS_URL)
  if(!url)throw Error("ไม่พบงาน • ตรวจ URL ของพาร์ทเนอร์")
  const list=JSON.parse(await read(url))
  if(!Array.isArray(list)||!list.length||list.length>500||list.some(x=>!x||typeof x!=="object"||Array.isArray(x)||!normalize(x).url))
   throw Error("ไม่พบงาน • ต้องเป็น JSON 1–500 รายการ พร้อม sourceUrl แบบ HTTPS")
  return list.map(x=>record(JSON.stringify(x),normalize(x)))
 }
 const $=load(await read(feeds[source]))
 const rows:ReturnType<typeof record>[]=[]
 if(source==="KKL"){
  $('script[type="application/ld+json"]').each((_,el)=>{
   let data
   try{data=JSON.parse($(el).text())}catch{return}
   for(const e of Array.isArray(data)?data:data?.["@graph"]||[data]){
    if(e?.["@type"]!=="Event")continue
    const a=str(e.startDate),b=str(e.endDate)
    const time=a.includes("T")&&b.includes("T")&&a.endsWith("+07:00")&&b.endsWith("+07:00")?a.slice(11,16)+" – "+b.slice(11,16):""
    rows.push(record(JSON.stringify(e),normalize({title:str(e.name),venue:e.location?.name,sourceUrl:e.url,startDate:a,endDate:b,timeLabel:time,posterUrl:e.image?.url||e.image,description:str(e.description)})))
   }
  })
 }else{
  $("noscript,script,style").remove()
  const cards=new Map<string,string>()
  $("article.elementor-post, article.type-post").each((_,el)=>{
   const card=$(el),url=link(card.find("a").first().attr("href"))
   if(!url||new URL(url).origin!==new URL(feeds.KICE).origin)return
   cards.set(url,str(card.find("a").last().text()))
  })
  const list=[...cards].slice(0,24)
  for(let i=0;i<list.length;i+=4)await Promise.all(list.slice(i,i+4).map(async ([url,title])=>{
   const doc=load(await read(url))
   doc("noscript,script,style").remove()
   const text=str(doc(".elementor-widget-theme-post-content,.entry-content,article p").text())
   const [startDate,endDate]=range(text)
   rows.push(record(title+"\n"+text,normalize({title,venue:"KICE",sourceUrl:url,startDate,endDate,posterUrl:doc('meta[property="og:image"]').attr("content")})))
  }))
 }
 if(!rows.length)throw Error("ไม่พบงาน ตรวจรูปแบบต้นทาง")
 return rows
}
export function overlaps(events:{title:string,startDate:Date,endDate:Date,venueName:string,districtId:string}[]){
 const pairs=[]
 for(let i=0;i<events.length;i++)for(const b of events.slice(i+1)){
  const a=events[i],start=Math.max(+a.startDate,+b.startDate),end=Math.min(+a.endDate,+b.endDate)
  if(start<=end)pairs.push({a:a.title,b:b.title,start:new Date(start).toISOString().slice(0,10),end:new Date(end).toISOString().slice(0,10),area:a.districtId!==b.districtId?"ต่างอำเภอ":a.venueName.trim().toLowerCase()===b.venueName.trim().toLowerCase()?"ชื่อสถานที่ตรงกัน":"อำเภอเดียวกัน"})
 }
 return pairs
}
