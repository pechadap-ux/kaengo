import {enrich} from "@/lib/catalog"
import {normalize,valid,cleanText} from "@/lib/collect"
import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { evaluateDuplicate } from "@/lib/dedup";
import { extractGoogleMapsInfo } from "@/lib/geo";

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
  }

  const isSuperAdmin = user.permissions.includes("*");
  const activeOrganizerMou = await prisma.partnerApplication.findFirst({
    where: { userId: user.id, orgType: "ORGANIZER", status: "ACTIVE",signedAt:{not:null},mouAccepted:true },
  });
  if (!activeOrganizerMou && !isSuperAdmin) {
    return NextResponse.json(
      { error: "เฉพาะผู้จัดงาน (Event Organizer) ที่ผ่านการลงนาม MOU (ACTIVE) แล้วเท่านั้นจึงจะแจ้งข้อมูลกิจกรรมได้" },
      { status: 403 }
    );
  }

  try {
    const raw = await req.json();
    const {d}=enrich(normalize(raw),await prisma.venue.findMany());
    if (!d.title || !d.venue || !valid(d.start) || (d.end && (!valid(d.end) || d.end < d.start)) ||
        (raw.sourceUrl && !d.url) || (raw.posterUrl && !d.poster && !/^\/(?!\/)[a-zA-Z0-9._/-]+$/.test(raw.posterUrl))) {
      return NextResponse.json({error:"ตรวจชื่องาน สถานที่ วันที่ และลิงก์อีกครั้ง"},{status:400});
    }
    const body = {...raw,title:d.title,venueName:d.venue,description:d.description,category:d.category,
      startDate:d.start,endDate:d.end,timeLabel:d.time,districtSlug:d.district,lat:d.lat,lng:d.lng,
      sourceName:cleanText(raw.sourceName),sourceUrl:d.url,posterUrl:d.poster||raw.posterUrl,isFree:d.price==="free"};
    const district = await prisma.district.findUnique({
      where: { slug: body.districtSlug },
    });
    if (!district) {
      return NextResponse.json({ error: "ไม่พบข้อมูลอำเภอ" }, { status: 400 });
    }

    const plan=!isSuperAdmin&&activeOrganizerMou?await prisma.cityPlan.findFirst({where:{id:String(raw.planId||""),partnerId:activeOrganizerMou.id,reviewed:true,stage:{in:["CONFIRM","UPDATE"]},eventId:null,disclosure:"FULL",district:district.nameTh,start:body.startDate,end:body.endDate||body.startDate}}):null
    if(!isSuperAdmin&&!plan)return NextResponse.json({error:"ใช้รหัสแผนที่ยืนยันแล้ว ผ่านตรวจ อนุญาตประกาศเต็ม และวันกับอำเภอตรงกัน"},{status:403})
    delete body.planId
    const startDate = new Date(body.startDate);
    const endDate = new Date(body.endDate || body.startDate);
    const gmapsInfo = body.googleMapsUrl ? await extractGoogleMapsInfo(body.googleMapsUrl) : {};
    const lat = Number(body.lat || gmapsInfo.lat);
    const lng = Number(body.lng || gmapsInfo.lng);

    if (!(lat>=15 && lat<=18 && lng>=101 && lng<=104)) return NextResponse.json({error:"กรุณาใส่ลิงก์ Google Maps ที่มีพิกัดสถานที่จริง หรือเลือกสถานที่ในทะเบียน"},{status:400});
    // Run Deduplication check against existing published events
    const existing = await prisma.event.findMany({
      where: { status: "PUBLISHED" },
      select: { id: true, title: true, startDate: true, endDate: true, venueName: true, lat: true, lng: true },
    });

    const dup = evaluateDuplicate(
      {
        title: body.title,
        startDate,
        endDate,
        venueName: body.venueName,
        lat,
        lng,
      },
      existing
    );

    if (dup) {
      const candidate = await prisma.duplicateCandidate.create({
        data: {
          incomingTitle: body.title,
          incomingDataJson: JSON.stringify({
            ...body,
            posterUrl: body.posterUrl || "",
            sourceName: user.fullName,
          }),
          matchedEventId: dup.matchedEventId,
          similarityScore: dup.similarityScore,
          scoreBreakdownJson: JSON.stringify(dup.breakdown),
          status: "PENDING",
        },
      });
      return NextResponse.json({
        queuedAsDuplicate: true,
        similarityScore: dup.similarityScore,
        candidate,
      });
    }

    const slug = `${body.title
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .slice(0, 40)}-${Date.now().toString(36)}`;

    const created = await prisma.$transaction(async tx=>{const event=await tx.event.create({
      data: {
        slug,
        title: body.title,
        description: body.description || body.title,
        category: typeof body.category === "string" ? body.category : "",
        startDate,
        endDate,
        timeLabel: body.timeLabel || "รอประกาศเวลา",
        isFree: Boolean(body.isFree ?? false),
        venueName: body.venueName,
        districtId: district.id,
        lat,
        lng,
        posterUrl: body.posterUrl || "",
        status: "DRAFT",
        primarySourceName: body.sourceName || user.fullName,
        primarySourceUrl: body.sourceUrl || null,
        createdById: user.id,
      },
    });

    if(plan)await tx.cityPlan.update({where:{id:plan.id,revision:plan.revision},data:{eventId:event.id,revision:{increment:1}}})
    return event})
    return NextResponse.json({ queuedAsDuplicate: false, event: created });
  } catch (err) {
    console.error("Create event error:", err);
    return NextResponse.json({ error: "ไม่สามารถบันทึกกิจกรรมได้" }, { status: 500 });
  }
}
