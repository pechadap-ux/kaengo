import {canPublishLinked} from "@/lib/plan-publication"
import {validDay,thaiDay} from "@/lib/dates"
import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";

export async function GET() {
  try {
    await requirePermission("admin:access");await requirePermission("events:read");
  } catch (e) {
    const msg = (e as Error).message;
    return NextResponse.json({ error: msg }, { status: msg === "UNAUTHORIZED" ? 401 : 403 });
  }

  const [events, districts] = await Promise.all([
    prisma.event.findMany({
      include: { district: true, sources: true },
      orderBy: { startDate: "asc" },
    }),
    prisma.district.findMany({
      orderBy: { nameTh: "asc" },
      select: { id: true, nameTh: true, slug: true, lat: true, lng: true },
    }),
  ]);
  return NextResponse.json({ events, districts });
}

export async function PUT(req: NextRequest) {
  try {
    await requirePermission("events:edit");
  } catch (e) {
    const msg = (e as Error).message;
    return NextResponse.json({ error: msg }, { status: msg === "UNAUTHORIZED" ? 401 : 403 });
  }

  const body = await req.json();
  const before=typeof body.id==="string"?await prisma.event.findUnique({where:{id:body.id}}):null
  if(!before)return NextResponse.json({error:"ไม่พบกิจกรรม"},{status:404})
  if(before.status==="PUBLISHED"||body.status==="PUBLISHED"){
    try{await requirePermission("events:publish")}catch{return NextResponse.json({error:"ไม่มีสิทธิ์เผยแพร่"},{status:403})}
  }
  const parse=(v:string)=>typeof v==="string"&&validDay(v.slice(0,10))&&Number.isFinite(Date.parse(v))?new Date(v):null
  const startDate=body.startDate===undefined?before.startDate:parse(body.startDate)
  const endDate=body.endDate===undefined?before.endDate:parse(body.endDate)
  if(!startDate||!endDate||thaiDay(startDate)>thaiDay(endDate)|| (body.status!==undefined&&!["PUBLISHED","DRAFT","ARCHIVED","MERGED"].includes(body.status)))return NextResponse.json({error:"ตรวจวันที่หรือสถานะ"},{status:400})
  if((body.status??before.status)==="PUBLISHED"&&!await canPublishLinked(before.id,startDate,endDate,body.districtId||before.districtId))return NextResponse.json({error:"ตรวจสิทธิ์เผยแพร่และวันในแผน MOU อีกครั้ง"},{status:409})
  const updated = await prisma.event.update({
    where: { id: body.id, status:before.status },
    data: {
      title: body.title,
      category: typeof body.category === "string" ? body.category : undefined,
      venueName: body.venueName,
      districtId: body.districtId || undefined,
      lat: body.lat !== undefined ? Number(body.lat) : undefined,
      lng: body.lng !== undefined ? Number(body.lng) : undefined,
      startDate: startDate && !isNaN(startDate.getTime()) ? startDate : undefined,
      endDate: endDate && !isNaN(endDate.getTime()) ? endDate : undefined,
      timeLabel: body.timeLabel,
      posterUrl: typeof body.posterUrl === "string" ? body.posterUrl : undefined,
      primarySourceName: body.primarySourceName,
      primarySourceUrl: body.primarySourceUrl===undefined?undefined:body.primarySourceUrl?.trim() || null,
      isFree: body.isFree,
      isFeatured: body.isFeatured,
      status: body.status,
      description: body.description,
    },
  });
  revalidatePath("/");
  revalidatePath("/calendar");
  revalidatePath(`/events/${updated.slug}`);
  return NextResponse.json({ event: updated });
}

export async function DELETE(req: NextRequest) {
  try {
    await requirePermission("events:delete");await requirePermission("events:publish");
  } catch (e) {
    const msg = (e as Error).message;
    return NextResponse.json({ error: msg }, { status: msg === "UNAUTHORIZED" ? 401 : 403 });
  }

  const deleteAll = req.nextUrl.searchParams.get("all") === "true";
  if (deleteAll) {
    await prisma.event.deleteMany({});
    revalidatePath("/");
    revalidatePath("/calendar");
    revalidatePath("/events/[id]", "page");
    return NextResponse.json({ ok: true, deletedAll: true });
  }

  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });
  await prisma.event.delete({ where: { id } });
  revalidatePath("/");
  revalidatePath("/calendar");
  revalidatePath("/events/[id]", "page");
  return NextResponse.json({ ok: true });
}
