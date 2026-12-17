import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {prisma} from '../src/lib/prisma'
import {run} from '../src/lib/intake'
async function test(){
 assert.ok(process.env.DATABASE_URL?.includes('@127.0.0.1:55432/postgres'))
 const url='https://example.invalid/'+randomUUID()
 const item={title:'<b>งาน</b>   ตัวอย่าง',startDate:'๑/๒/๒๕๗๐',endDate:'1/2/2570',sourceUrl:url+'?utm_source=one'}
 const ids:string[]=[]
 try{
 const a=await run('JSON',[item,{...item,title:'งาน ตัวอย่าง',sourceUrl:url}])
 ids.push(a.id)
 assert.equal(a.added,1)
 const b=await run('JSON',[{...item,sourceUrl:url+'?fbclid=test'}])
 ids.push(b.id)
 assert.equal(b.added,0)
 const c=await run('JSON',[{...item,startDate:'2/2/2570',endDate:'2/2/2570'}])
 ids.push(c.id)
 assert.equal(c.added,1)
 const rows=await prisma.intake.findMany({where:{url}})
 assert.equal(rows.length,2)
 assert.ok(rows.every(x=>x.status==='WAITING'&&JSON.parse(x.parsed).title==='งาน ตัวอย่าง'))
 console.log('JSON reimport OK')
 }finally{
 await prisma.intake.deleteMany({where:{url,source:'JSON'}})
 await prisma.collectionRun.deleteMany({where:{id:{in:ids},source:'JSON'}})
 }
}
test().finally(()=>prisma.$disconnect())
