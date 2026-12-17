type Reading={text:string,start?:string,end?:string,time?:string,category?:string,free?:boolean}
export function PosterReview({ocr,start,end}:{ocr?:Reading,start:string,end:string}){
 if(!ocr?.text)return <p className="text-sm text-slate-500">ยังไม่มีผลอ่านภาพ</p>
 const conflict=ocr.start&&(ocr.start!==start||ocr.end!==end)
 return <details className="my-3 rounded-xl border border-slate-100 bg-slate-50 p-3 text-sm text-slate-800">
 <summary className="cursor-pointer font-semibold">ดูข้อความจากภาพ {conflict?'· ตรวจวันที่ต่างจากต้นทาง':'· OCR'}</summary>
 <p className="my-2">โปรดเทียบกับโปสเตอร์ก่อนใช้ ระบบยังไม่ได้แก้ข้อมูลต้นทาง</p>
 <div className="flex flex-wrap gap-2">{[ocr.start&&[ocr.start,ocr.end].join(' – '),ocr.time,ocr.category,ocr.free&&'พบคำว่าเข้าฟรี'].filter(Boolean).map(x=><span key={String(x)} className="bg-white rounded-lg px-2 py-1">{x}</span>)}</div>
 <pre className="mt-2 max-h-52 overflow-auto whitespace-pre-wrap break-words font-sans">{ocr.text}</pre></details>
}
