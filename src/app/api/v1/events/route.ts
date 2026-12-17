import {validDay} from "@/lib/dates"
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { authenticateOpenApi, logApiUsage } from "@/lib/api-auth";

export async function GET(req: NextRequest) {
  const { ctx, error } = await authenticateOpenApi(req);
  if (error) {
    await logApiUsage(null, "/api/v1/events", "GET", error.status);
    return NextResponse.json({ error: error.message }, { status: error.status });
  }

  const sp = req.nextUrl.searchParams;
  const district = sp.get("district");
  const category = sp.get("category");
  const limitParam = Number(sp.get("limit") || (ctx.tier === "PUBLIC" ? 20 : 100));
  const maxLimit = ctx.tier === "PUBLIC" ? 20 : 200;
  const from=sp.get("from"),to=sp.get("to"),page=Number(sp.get("page")??1)
  if((from!==null&&!validDay(from))||(to!==null&&!validDay(to))||(from&&to&&from>to)||!Number.isSafeInteger(page)||page<1||page>100000||!Number.isSafeInteger(limitParam)||limitParam<1)return NextResponse.json({error:"ตรวจวันที่และเลขหน้า"},{status:400})
  const take = Math.min(Math.max(1, limitParam), maxLimit);

  const events = await prisma.event.findMany({
    where: {
      status: "PUBLISHED",
      ...(from?{endDate:{gte:new Date(from+"T00:00:00+07:00")}}:{}),
      ...(to?{startDate:{lte:new Date(to+"T23:59:59.999+07:00")}}:{}),
      ...(district ? { district: { slug: district } } : {}),
      ...(category ? { category } : {}),
    },
    include: {
      district: { select: { slug: true, nameTh: true, nameEn: true } },
      ...(ctx.tier !== "PUBLIC" ? { sources: { select: { sourceName: true, sourceUrl: true } } } : {}),
    },
    orderBy: [{startDate:"asc"},{id:"asc"}],skip:(page-1)*take,
    take,
  });

  await logApiUsage(ctx.apiKeyId, "/api/v1/events", "GET", 200);

  return NextResponse.json({
    meta: {
      tier: ctx.tier,
      count: events.length,page,
      maxPerPage: maxLimit,
    },
    data: events.map((ev) => ({
      id: ev.id, sourceUrl:ev.primarySourceUrl,updatedAt:ev.updatedAt,
      slug: ev.slug,
      title: ev.title,
      category: ev.category,
      startDate: ev.startDate,
      endDate: ev.endDate,
      timeLabel: ev.timeLabel,
      isFree: ev.isFree,
      venueName: ev.venueName,
      district: ev.district,
      ...(ctx.tier !== "PUBLIC"
        ? {
            description: ev.description,
            coordinates: { lat: ev.lat, lng: ev.lng },
            primarySourceName: ev.primarySourceName,
            primarySourceUrl: ev.primarySourceUrl,
            sources: "sources" in ev ? ev.sources : [],
          }
        : {}),
    })),
  });
}
