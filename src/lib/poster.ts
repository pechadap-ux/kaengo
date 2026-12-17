import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import sharp from 'sharp'
import {range} from './collect'
const execute=promisify(execFile)
export function hints(text:string){
 const s=text.replace(/[๐-๙]/g,c=>String(c.charCodeAt(0)-3664))
 const [start,end]=range(s)
 const t=s.match(/\b([01]?\d|2[0-3])[.:]([0-5]\d)\s*[-–—]\s*([01]?\d|2[0-3])[.:]([0-5]\d)\b/)
 const category=[['คอนเสิร์ต|concert','คอนเสิร์ต'],['มาราธอน|marathon|วิ่งเพื่อ','งานวิ่ง'],['สัมมนา|conference','งานสัมมนา'],['expo|งานแสดงสินค้า','งานแสดงสินค้า'],['ดูดาว|ดาราศาสตร์','ดาราศาสตร์'],['เทศกาล|festival','เทศกาล']].find(([pattern])=>new RegExp(pattern,'i').test(s))?.[1]
 const time=t?t[1].padStart(2,'0')+':'+t[2]+' – '+t[3].padStart(2,'0')+':'+t[4]:''
 return {start,end,time,category,free:/เข้าชมฟรี|เข้างานฟรี|free admission/i.test(s)}
}
export async function poster(id:string){
 if(!/^[a-f0-9]{64}$/.test(id))return ''
 const file='public/preview-images/'+id+'.webp'
 const bytes=await readFile(file)
 const key=createHash('sha256').update(bytes).digest('hex')
 const dir='.ocr-cache'
 const cache=dir+'/'+key+'.txt'
 try{return await readFile(cache,'utf8')}catch{}
 await mkdir(dir,{recursive:true})
 const tmp=dir+'/'+key+'-'+crypto.randomUUID()+'.png'
 try{
 await sharp(bytes).resize({width:1450,height:1600,fit:'inside'}).grayscale().normalize().png().toFile(tmp)
 const {stdout}=await execute('tesseract',[tmp,'stdout','--tessdata-dir','tessdata','-l','tha+eng','--psm','11'],{timeout:18000,env:{...process.env,OMP_THREAD_LIMIT:'1'}})
 const text=stdout.trim().slice(0,6000)
 await writeFile(cache,text)
 return text
 }finally{await import('node:fs/promises').then(fs=>fs.unlink(tmp).catch(()=>{}))}
}
