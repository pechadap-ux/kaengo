import {haversineDistanceKm} from './geo'
export const dayTH=(date:Date)=>new Date(+date+7*3600000).toISOString().slice(0,10)
export const addDays=(s:string,n:number)=>new Date(Date.parse(s)+86400000*n).toISOString().slice(0,10)
type Point={lat:number,lng:number}
type EventPoint=Point & {id:string,startDate:Date,endDate:Date,timeLabel:string,districtId:string}
export const distance=(a:Point,b:Point)=>haversineDistanceKm(a.lat,a.lng,b.lat,b.lng)
export function windowMinutes(s:string){
 const m=s.match(/^\s*([01]?\d|2[0-3])[.:]([0-5]\d)\s*(?:[-–—]|ถึง)\s*([01]?\d|2[0-3])[.:]([0-5]\d)(?!\d)/)
 if(!m)return null
 const a=+m[1]*60+ +m[2],b=+m[3]*60+ +m[4]
 return a<b?[a,b]:null
}
export function plan<T extends EventPoint>(events:T[],start:string,length:number,km:number){
 const items=events.map(e=>({e,from:dayTH(e.startDate),to:dayTH(e.endDate),time:windowMinutes(e.timeLabel)}))
 return Array.from({length},(_,i)=>{
  const date=addDays(start,i)
  const active=items.filter(x=>x.from<=date&&x.to>=date)
  const pairs:{a:T,b:T,km:number,overlap:boolean|null}[]=[]
  for(let j=0;j<active.length;j++)for(let k=0;k<j;k++){
   const a=active[j],b=active[k],dist=distance(a.e,b.e)
   if(dist>km)continue
   const overlap=a.time&&b.time?Math.max(a.time[0],b.time[0])<Math.min(a.time[1],b.time[1]):null
   pairs.push({a:a.e,b:b.e,km:dist,overlap})
  }
  return {date,events:active.map(x=>x.e),pairs,conflicts:pairs.filter(p=>p.overlap).length}
 })
}
