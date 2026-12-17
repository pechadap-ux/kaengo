import {daily} from "@/lib/intake"
export const maxDuration=60
export const dynamic="force-dynamic"
export async function GET(req:Request){
 if(!process.env.CRON_SECRET||req.headers.get("authorization")!=="Bearer "+process.env.CRON_SECRET)return new Response(null,{status:401})
 const runs=await daily()
 return Response.json(runs,{status:runs.every(r=>r.message==="สำเร็จ")?200:502})
}
