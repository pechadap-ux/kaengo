import {canPublishLinked} from "@/lib/plan-publication"
import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [events, districts] = await Promise.all([
    prisma.event.findMany({
      where: { createdById: user.id },
      include: { district: { select: { id: true, nameTh: true, slug: true } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.district.findMany({
      orderBy: { nameTh: "asc" },
      select: { id: true, nameTh: true, slug: true },
    }),
  ]);

  return NextResponse.json({ events, districts });
}

export async function PATCH(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const id = body.id as string;
  if (!id) {
    return NextResponse.json({ error: "Missing event id" }, { status: 400 });
  }

  const existing = await prisma.event.findUnique({ where: { id } });
  const isSuperAdmin = user.permissions.includes("*");
  if (!existing || (existing.createdById !== user.id && !isSuperAdmin)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if(!isSuperAdmin&&!user.permissions.includes("events:publish"))return NextResponse.json({error:"ต้องให้ผู้มีสิทธิ์อนุมัติการเผยแพร่"},{status:403})
  if(!["DRAFT","PUBLISHED"].includes(body.status))return NextResponse.json({error:"สถานะไม่ถูกต้อง"},{status:400})
  const nextStatus =
    body.status === "PUBLISHED" || body.status === "DRAFT" ? body.status : existing.status;

  if(nextStatus==="PUBLISHED"&&!await canPublishLinked(existing.id,existing.startDate,existing.endDate,existing.districtId))return NextResponse.json({error:"ตรวจสิทธิ์เผยแพร่และวันในแผน MOU อีกครั้ง"},{status:409})
  const updated = await prisma.event.update({
    where: { id },
    data: { status: nextStatus },
  });

  revalidatePath("/");
  revalidatePath("/calendar");
  revalidatePath(`/events/${updated.slug}`);

  return NextResponse.json({ event: updated });
}

export async function DELETE(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const id = req.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing id" }, { status: 400 });
  }

  const existing = await prisma.event.findUnique({ where: { id } });
  const isSuperAdmin = user.permissions.includes("*");
  if (!existing || (existing.createdById !== user.id && !isSuperAdmin)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if(!isSuperAdmin&&existing.status!=="DRAFT")return NextResponse.json({error:"ลบได้เฉพาะฉบับร่าง"},{status:403})
  await prisma.event.delete({ where: { id, ...(!isSuperAdmin?{status:"DRAFT"}:{}) } });
  revalidatePath("/");
  revalidatePath("/calendar");

  return NextResponse.json({ ok: true });
}
