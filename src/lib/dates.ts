export function thaiDay(t:Date|string=new Date()){
 return new Date(+new Date(t)+25200000).toISOString().slice(0,10)
}
export function validDay(s:string){
 return /^20\d\d-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().startsWith(s)
}
export function thaiYear(){return Number(thaiDay().slice(0,4))}
export function weekend(today:string){
 const d=new Date(today)
 const sun=+d+(7-d.getUTCDay())%7*86400000
 return [new Date(sun-86400000).toISOString().slice(0,10),new Date(sun).toISOString().slice(0,10)]
}
export function matchesDay(a:string,b:string,today:string,quick:string,month:string){
 const start=thaiDay(a),end=thaiDay(b)
 if(month&&(start.slice(0,7)>month||end.slice(0,7)<month))return false
 if(quick==='today')return start<=today&&end>=today
 if(quick==='weekend'){const [sat,sun]=weekend(today);return start<=sun&&end>=sat}
 return true
}
export function monthList(today:string,events:{startDate:string,endDate:string}[]){
 const result=new Set([today.slice(0,7)])
 for(const e of events){
  const a=new Date(thaiDay(e.startDate).slice(0,7)+'-01')
  const last=thaiDay(e.endDate)
  while(a.toISOString().slice(0,10)<=last){
   const key=a.toISOString().slice(0,7)
   if(key>=today.slice(0,7))result.add(key)
   a.setUTCMonth(a.getUTCMonth()+1)
  }
 }
 return [...result].sort()
}
export function dateRange(a:Date,b:Date){
 const f=(v:Date)=>v.toLocaleDateString('th-TH',{timeZone:'Asia/Bangkok',dateStyle:'long'})
 return thaiDay(a)===thaiDay(b)?f(a):f(a)+' – '+f(b)
}
