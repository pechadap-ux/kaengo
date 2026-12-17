import {run,decide} from '../src/lib/intake'
import {prisma} from '../src/lib/prisma'
import {revision} from '../src/lib/revisions'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
async function test(){
 assert.ok(process.env.DATABASE_URL?.includes('@127.0.0.1:55432/postgres'))
 const url='https://example.invalid/'+randomUUID()
 const ids:string[]=[]
 try{
 for(const [startDate,eventStatus] of [['2027-01-01','EventScheduled'],['2027-01-02','EventScheduled'],['2027-01-02','EventCancelled'],['2027-01-02','EventCancelled']]){
 const result=await run('JSON',[{sourceUrl:url,title:'ตัวอย่างปรับวัน',startDate,endDate:startDate,eventStatus}])
 ids.push(result.id)
 assert.equal(result.added,ids.length===4?0:1)
 }
 const rows=await prisma.intake.findMany({where:{url},orderBy:{firstSeen:'asc'}})
 assert.equal(rows.length,3)
 assert.ok(revision(rows[1],rows).changes.some(c=>c.key==='start'))
 assert.ok(revision(rows[2],rows).warning)
 await assert.rejects(decide(rows[0].id,'test',JSON.parse(rows[0].parsed),'test',''),/ใหม่/)
 await assert.rejects(decide(rows[2].id,'test',JSON.parse(rows[2].parsed),'test',''),/ยกเลิก/)
 console.log('Reschedule, cancellation, stale approval and replay OK')
 }finally{
 await prisma.intake.deleteMany({where:{source:'JSON',url}})
 await prisma.collectionRun.deleteMany({where:{source:'JSON',id:{in:ids}}})
 }
}
test().finally(()=>prisma.$disconnect())
