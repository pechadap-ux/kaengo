import {requirePermission} from "@/lib/auth"
import {feeds} from "@/lib/collect"
import {run} from "@/lib/intake"
export const maxDuration=60
export async function POST(req:Request){
 try{await requirePermission("events:import")}catch{return Response.json({error:"ไม่มีสิทธิ์"},{status:403})}
 const b=await req.json()
 const source=b.mode==="bulk"?"JSON":b.url===feeds.KICE?"KICE":b.url===feeds.KKL?"KKL":null
 if(!source||source==="JSON"&&(!Array.isArray(b.items)||!b.items.length||b.items.length>100||b.items.some((x:unknown)=>!x||typeof x!=="object"||Array.isArray(x))))return Response.json({error:"เลือกแหล่งที่รองรับ หรือส่ง JSON 1–100 รายการ"},{status:400})
 const r=await run(source,b.items)
 return Response.json({ผล:r.message,พบ:r.received,เข้าคิวใหม่:r.added,ซ้ำ:r.received-r.added})
}
