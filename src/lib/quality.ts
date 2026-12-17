import {Draft,problems,valid} from './collect'
import {diceSimilarity} from './dedup'

type Candidate=Pick<Draft,'title'|'start'|'url'>
export function comparable(d:Candidate,o:Candidate){
 if(!valid(d.start)||!o.title||!d.title)return false
 if(d.url&&o.url===d.url)return true
 if(o.start!==d.start){
  // Flag editions of the same named series, without combining them.
  const name=o.title.split(/\s/)[0]
  return name.length>=12&&d.title.startsWith(name)&&/20\d{2}|25\d{2}/.test(o.title)&&/20\d{2}|25\d{2}/.test(d.title)
 }
 return o.title===d.title||o.title.includes(d.title)||d.title.includes(o.title)||diceSimilarity(d.title,o.title)>=0.7
}
export function quality(d:Draft,others:Candidate[],districts:Set<string>){
 const missing=problems(d)
 if(d.district&&!districts.has(d.district)&&d.venue)missing.push('อำเภอไม่ตรงกับฐานข้อมูล')
 const match=others.find(o=>comparable(d,o))
 return {missing,match,ready:!missing.length&&!match}
}
