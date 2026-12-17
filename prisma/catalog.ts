import districts from '../src/data/khonkaen-districts.json'
import {PrismaClient} from '@prisma/client'
const db=new PrismaClient()
const venues=[
 {slug:'kice',name:'KICE',aliases:['ไคซ์ ขอนแก่น','ศูนย์ประชุมและแสดงสินค้านานาชาติขอนแก่น','KICE Khon Kaen'],districtSlug:'mueang-khon-kaen',lat:16.3991848,lng:102.8160232,reference:'https://maps.app.goo.gl/VWo5jKdevVpK8MB78'},
 {slug:'avani-khon-kaen',name:'Avani Khon Kaen Hotel & Convention Centre',aliases:['โรงแรมอวานี ขอนแก่น','Avani Khon Kaen Hotel & Convention Center','โรงแรมอวานี ขอนแก่น โฮเทล แอนด์ คอนเวนชั่น เซ็นเตอร์'],districtSlug:'mueang-khon-kaen',lat:16.437566,lng:102.846952,reference:'https://www.avanihotels.com/en/khon-kaen/contact'}
]
async function catalog(){
 await db.$transaction(async tx=>{
 for(const {slug,nameTh,nameEn,lat,lng} of districts)await tx.district.upsert({where:{slug},create:{slug,nameTh,nameEn,lat,lng,svgPathId:slug},update:{nameTh,nameEn,svgPathId:slug}})
 for(const v of venues)await tx.venue.upsert({where:{slug:v.slug},create:v,update:{}})
 })
 console.log(await db.district.count(),await db.venue.count())
}
catalog().finally(()=>db.$disconnect())
