import assert from 'node:assert/strict'
import {dayTH,plan,windowMinutes} from '../src/lib/planning'
import {revision} from '../src/lib/revisions'
import {hints} from '../src/lib/poster'
import {collect,normalize} from '../src/lib/collect'
const e={id:'a',lat:16.4,lng:102.8,districtId:'1',startDate:new Date('2026-12-30T17:00:00Z'),endDate:new Date('2027-01-01'),timeLabel:'09.00–11.30 น.'}
assert.equal(dayTH(e.startDate),'2026-12-31')
const other={...e,id:'b',timeLabel:'11:29 - 12:00'}
const days=plan([e,other],'2026-12-30',4,5)
assert.deepEqual(days.map(d=>d.conflicts),[0,1,1,0])
assert.equal(plan([e,{...other,timeLabel:'11:30 - 13:00'}],'2026-12-31',1,5)[0].conflicts,0)
assert.equal(plan([e,{...other,lng:103.5}],'2026-12-31',1,5)[0].pairs.length,0)
assert.equal(windowMinutes('23:00-01:00'),null)
assert.equal(windowMinutes('ยังไม่ประกาศ'),null)
const first={id:'a',source:'KKL',url:'https://example.org/event',parsed:JSON.stringify(normalize({start:'2026-01-01'})),firstSeen:new Date(0),lastSeen:new Date(0)}
const second={...first,id:'b',firstSeen:new Date(3000),lastSeen:new Date(3000),parsed:JSON.stringify(normalize({start:'2026-01-02',title:'เลื่อนงาน'}))}
assert.ok(revision(second,[first]).warning)
assert.ok(revision(second,[first]).changes.some(c=>c.key==='start'))
assert.ok(revision(first,[second]).newer)
assert.equal(hints('งานวิ่งมาราธอน ๓ มกราคม ๒๕๗๐ 09.00–10.00').start,'2027-01-03')
async function testFeed(){
 process.env.PARTNER_EVENTS_URL='https://example.org/feed'
 const rows=await collect('PARTNER',async()=>JSON.stringify([{title:'ทดสอบ',sourceUrl:first.url}]))
 assert.equal(rows[0].url,first.url)
 await assert.rejects(collect('PARTNER',async()=>'[{}]'))
 console.log('Planning, OCR hints, revisions and partner feed OK')
}
testFeed()
