import assert from 'node:assert/strict'
import {prisma} from '../src/lib/prisma'
import {enrich,assessment} from '../src/lib/catalog'
import {normalize} from '../src/lib/collect'
import map from '../src/data/khonkaen-districts.json'
async function test(){
 const venues=await prisma.venue.findMany()
 const places=new Set((await prisma.district.findMany()).map(x=>x.slug))
 assert.equal(places.size,26)
 assert.ok(map.every(d=>places.has(d.slug)))
 const {d}=enrich(normalize({venue:'โรงแรมอวานี ขอนแก่น',title:'CWIE',start:'2027-01-10',end:'2027-01-10',url:'https://example.org',time:'08:30 – 16:30',poster:'https://example.org/p.png'}),venues)
 assert.equal(d.category,'งานสัมมนา')
 assert.equal(d.district,'mueang-khon-kaen')
 assert.equal(d.lat,'16.437566')
 assert.equal(assessment(d,false,places).score,100)
 assert.equal(assessment(d,true,places).score,90)
 assert.equal(enrich({...d,venue:'Unknown',lat:'',lng:''},venues).d.lat,'')
 assert.equal(enrich({...d,lat:'16.44'},venues).d.lat,'16.44')
 assert.equal(enrich({...d,district:'phon',lat:'',lng:''},venues).d.lat,'')
 const drafts=(await prisma.intake.findMany({where:{source:{in:['KKL','KICE']}}})).map(r=>enrich(JSON.parse(r.parsed),venues))
 console.log({categorized:drafts.filter(x=>x.d.category).length,matched:drafts.filter(x=>x.venue).length})
}
test().finally(()=>prisma.$disconnect())
