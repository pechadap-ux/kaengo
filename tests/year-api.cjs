const assert=require('node:assert/strict'),crypto=require('node:crypto')
const db=new (require('@prisma/client').PrismaClient)()
;(async()=>{
 assert.ok(process.env.DATABASE_URL?.includes('@127.0.0.1:55432/postgres'))
 const raw=crypto.randomBytes(32).toString('hex')
 const user=await db.user.findUniqueOrThrow({where:{email:'admin@kkisnow.th'}})
 const key=await db.apiKey.create({data:{name:'Temporary year test',keyPrefix:'test',userId:user.id,keyHash:crypto.createHash('sha256').update(raw).digest('hex'),tier:'GOVERNMENT'}})
 const get=async path=>fetch('http://127.0.0.1:3000/api/v1/analytics/'+path,{headers:{'x-api-key':raw}})
 try{
 for(const year of [2026,2027]){
 const d=await (await get('density?year='+year)).json()
 const g=await (await get('government?year='+year)).json()
 assert.equal(g.year,year);assert.equal(d.year,year)
 assert.equal(g.provincialSummary.totalDistricts,26)
 assert.equal(g.provincialSummary.totalPublishedEvents,d.totalEvents)
 assert.equal(g.districtBreakdown.reduce((n,r)=>n+r.eventsCount,0),d.totalEvents)
 console.log(year,d.totalEvents)
 }
 assert.equal((await get('density?date=2027-02-29')).status,400)
 const c=await (await get('density?date=2027-01-10')).json()
 assert.ok(JSON.stringify(c).includes('CWIE'))
 console.log('Year + event checks OK')
 }finally{await db.apiKey.delete({where:{id:key.id}});await db.$disconnect()}
})()
