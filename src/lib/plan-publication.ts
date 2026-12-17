import { prisma } from "./prisma";
import { thaiDay } from "./dates";
export async function canPublishLinked(
  eventId: string,
  start: Date,
  end: Date,
  districtId: string,
) {
  const p = await prisma.cityPlan.findUnique({ where: { eventId } });
  if (!p) return true;
  const district = await prisma.district.findUnique({
    where: { id: districtId },
  });
  return (
    p.reviewed &&
    p.disclosure === "FULL" &&
    ["CONFIRM", "UPDATE"].includes(p.stage) &&
    p.start === thaiDay(start) &&
    p.end === thaiDay(end) &&
    district?.nameTh === p.district
  );
}
