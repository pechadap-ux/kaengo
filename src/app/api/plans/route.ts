import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { thaiDay, validDay } from "@/lib/dates";
import { categories, lead } from "@/lib/crowd";
import { addDays } from "@/lib/planning";
import { hasPermission } from "@/lib/permissions";
import { outlook } from "@/lib/outlook";
const reply = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
const fail = (error: string, status = 400) => reply({ error }, status);
async function access() {
  const u = await getCurrentUser();
  const partner =
    u &&
    (await prisma.partnerApplication.findFirst({
      where: {
        userId: u.id,
        status: "ACTIVE",
        signedAt: { not: null },
        mouAccepted: true,
        orgType: { in: ["ORGANIZER", "VENUE", "HOTEL"] },
      },
    }));
  return {
    actor: u?.id,
    admin: !!u && hasPermission(u.permissions, "plans:manage"),
    partner,
  };
}
export async function GET() {
  const { admin, partner, actor } = await access();
  const [districts, plans, publicData] = await Promise.all([
    prisma.district.findMany({ orderBy: { nameTh: "asc" } }),
    admin || partner
      ? prisma.cityPlan.findMany({
          where: admin ? {} : { partnerId: partner!.id },
          orderBy: { updatedAt: "desc" },
        })
      : [],
    outlook(),
  ]);
  const partners = admin
    ? await prisma.partnerApplication.findMany({
        where: { id: { in: plans.map((p) => p.partnerId) } },
        select: { id: true, orgName: true },
      })
    : [];
  return reply({
    orgs: Object.fromEntries(partners.map((p) => [p.id, p.orgName])),
    admin,
    logged: !!actor,
    partner: partner?.orgName,
    partnerId: partner?.id,
    districts: districts.map((d) => d.nameTh),
    plans,
    ...publicData,
    today: thaiDay(),
  });
}
export async function POST(req: Request) {
  const { admin, actor, partner } = await access();
  if (!actor || (!admin && !partner))
    return fail("ต้องมี MOU ที่ลงนามและเปิดใช้งานแล้ว", 403);
  const b = await req.json().catch(() => null);
  if (!b || typeof b !== "object") return fail("ข้อมูลไม่ครบ");
  const old =
    typeof b.id === "string"
      ? await prisma.cityPlan.findUnique({ where: { id: b.id } })
      : null;
  if (b.id && (!old || (!admin && old.partnerId !== partner?.id)))
    return fail("ไม่พบแผน", 404);
  if (old && old.revision !== b.revision)
    return fail("ข้อมูลเปลี่ยนแล้ว กรุณาโหลดใหม่", 409);
  const today = thaiDay(),
    text = (s: unknown) =>
      typeof s === "string" ? s.trim().slice(0, 180) : "";
  const history = Array.isArray(old?.history) ? old.history : [];
  const log = {
    action: b.action === "NOTE" ? "NOTE" : "",
    actor,
    at: new Date().toISOString(),
    note: text(b.note),
  };
  const update = async (data: object) => {
    const r = await prisma.cityPlan.updateMany({
      where: { id: old!.id, revision: old!.revision },
      data: {
        ...data,
        revision: { increment: 1 },
        history: [...history, { ...log, ...data }],
      },
    });
    return r.count
      ? reply({ id: old!.id })
      : fail("ข้อมูลเปลี่ยนแล้ว กรุณาโหลดใหม่", 409);
  };
  try {
    if (old && b.action === "NOTE") {
      if (!admin || !log.note) return fail("กรุณาระบุข้อความประสานงาน", 403);
      return update({});
    }
    if (old && ["APPROVE", "RETURN", "LINK"].includes(b.action)) {
      if (!admin) return fail("ไม่มีสิทธิ์ตรวจแผน", 403);
      if (b.action === "LINK") {
        if (
          old.eventId &&
          !b.eventId &&
          !(await prisma.event.findFirst({
            where: { id: old.eventId, status: "PUBLISHED" },
          }))
        )
          return update({ eventId: null, reviewed: false });
        if (old.eventId) return fail("มีประกาศเชื่อมแล้ว");
        const e = await prisma.event.findFirst({
          where: { id: text(b.eventId), status: "PUBLISHED" },
          include: { district: true },
        });
        if (
          !e ||
          old.disclosure !== "FULL" ||
          !old.reviewed ||
          !["CONFIRM", "UPDATE"].includes(old.stage) ||
          thaiDay(e.startDate) !== old.start ||
          thaiDay(e.endDate) !== old.end ||
          e.district.nameTh !== old.district
        )
          return fail("ต้องยืนยันวัน อนุญาตเผยแพร่เต็มและผ่านตรวจ โดยวันและอำเภอตรงกัน");
        return update({ eventId: e.id });
      }
      if (b.action === "APPROVE" && ["REPORT", "CANCEL"].includes(old.stage))
        return fail("แผนปิดแล้ว");
      return update({ reviewed: b.action === "APPROVE" });
    }
    if (!partner || (old && old.partnerId !== partner.id))
      return fail("เฉพาะเจ้าของแผน", 403);
    const next: Record<string, string[]> = {
      NEW: ["PLAN", "COORD"],
      PLAN: ["PLAN", "CONFIRM", "COORD", "MOVE", "CANCEL"],
      COORD: ["COORD", "CONFIRM", "MOVE", "CANCEL"],
      MOVE: ["MOVE", "COORD", "CONFIRM", "CANCEL"],
      CONFIRM: ["CONFIRM", "UPDATE", "MOVE", "CANCEL"],
      UPDATE: ["UPDATE", "MOVE", "REPORT", "CANCEL"],
      CANCEL: [],
      REPORT: [],
    };
    const stage = text(b.stage);
    if (!next[old?.stage ?? "NEW"].includes(stage))
      return fail("กรุณาทำตามลำดับขั้น");
    if (old && stage === "CANCEL") {
      if (!log.note) return fail("ระบุเหตุผลการยกเลิก");
      if (old.eventId) return fail("ให้เจ้าหน้าที่ถอนประกาศและปลดการเชื่อมก่อน");
      return update({ stage, reviewed: false });
    }
    const count = (v: unknown, min = 1) =>
      Number.isInteger(v) && Number(v) >= min && Number(v) <= 10000000;
    if (old && stage === "REPORT") {
      if (today <= old.end || !count(b.actual, 0))
        return fail("รายงานหลังสิ้นสุดงาน โดยกรอกจำนวนจริง");
      return update({ stage, actual: b.actual, reviewed: false });
    }
    const project = text(b.project),
      district = text(b.district),
      venue = text(b.venue),
      { category, start, end, opens, closes, expected, peak, disclosure } = b;
    if (
      !project ||
      !categories.includes(category) ||
      !["PRIVATE", "PARTIAL", "FULL"].includes(disclosure) ||
      !(await prisma.district.findFirst({ where: { nameTh: district } }))
    )
      return fail("ตรวจรหัสโครงการ ประเภท อำเภอและสิทธิ์");
    const time = (s: unknown) =>
      typeof s === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
    if (
      typeof start !== "string" ||
      typeof end !== "string" ||
      !validDay(start) ||
      !validDay(end) ||
      end < start ||
      end > addDays(start, 365) ||
      !time(opens) ||
      !time(closes) ||
      opens >= closes
    )
      return fail("ตรวจวันที่และเวลา เปิดก่อนปิดในวันเดียวกัน");
    const moved = old && (old.start !== start || old.end !== end);
    if (stage === "MOVE" && !moved) return fail("กรุณาเลือกวันที่ใหม่");
    if (moved && stage !== "MOVE") return fail("เลือกเลื่อนวันเมื่อเปลี่ยนวันที่");
    if ((!old || moved) && start < today) return fail("วันเริ่มต้องไม่ย้อนหลัง");
    if (
      ((!old && start < addDays(today, lead(expected))) || moved) &&
      !log.note
    )
      return fail("ระบุเหตุผลการแจ้งช้าหรือเลื่อนวัน");
    if (
      !count(expected) ||
      (peak !== null && (!count(peak) || peak > expected))
    )
      return fail("จำนวนคนพร้อมกันต้องไม่เกินผู้ร่วมงานรวม");
    if (["CONFIRM", "UPDATE"].includes(stage) && !venue)
      return fail("ระบุสถานที่ก่อนยืนยัน");
    if (
      old?.eventId &&
      (moved || district !== old.district || disclosure !== "FULL")
    )
      return fail("ให้เจ้าหน้าที่ถอนประกาศและปลดการเชื่อมก่อน");
    const data = {
      partnerId: partner.id,
      project,
      category,
      district,
      venue,
      start,
      end,
      opens,
      closes,
      expected,
      peak,
      stage,
      disclosure,
      reviewed: false,
    };
    if (old) return update(data);
    const r = await prisma.cityPlan.create({
      data: { ...data, history: [{ ...log, ...data }] },
    });
    return reply({ id: r.id });
  } catch {
    return fail("บันทึกไม่ได้ ตรวจว่ากิจกรรมซ้ำหรือเชื่อมแล้ว", 409);
  }
}
