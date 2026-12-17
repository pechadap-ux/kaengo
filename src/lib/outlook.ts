import { prisma } from "./prisma";
import { thaiDay } from "./dates";
import { band } from "./crowd";
import { windowMinutes } from "./planning";
export async function outlook() {
  const today = thaiDay();
  const [plans, events] = await Promise.all([
    prisma.cityPlan.findMany({
      where: {
        reviewed: true,
        disclosure: { in: ["PARTIAL", "FULL"] },
        stage: { notIn: ["CANCEL", "REPORT"] },
        end: { gte: today },
      },
      orderBy: { start: "asc" },
    }),
    prisma.event.findMany({
      where: {
        status: "PUBLISHED",
        endDate: { gte: new Date(today + "T00:00:00+07:00") },
      },
      include: { district: true },
    }),
  ]);
  const links = new Map(plans.map((p) => [p.eventId, p]));
  const signals = plans
    .filter((p) => !events.some((e) => e.id === p.eventId))
    .map((p) => ({
      district: p.district,
      start: p.start,
      end: p.end,
      category: p.category,
      range: band(p.expected),
      stage: p.stage,
    }));
  const slots = events.map((e) => {
    const w = windowMinutes(e.timeLabel),
      time = (n: number) =>
        String(Math.floor(n / 60)).padStart(2, "0") +
        ":" +
        String(n % 60).padStart(2, "0");
    return {
      district: e.district.nameTh,
      start: thaiDay(e.startDate),
      end: thaiDay(e.endDate),
      opens: w ? time(w[0]) : "00:00",
      closes: w ? time(w[1]) : "24:00",
      peak: null,
      stage: "CONFIRM",
      eventId: e.id,
      slug: e.slug,
      category: e.category,
      title: e.title,
      range: links.get(e.id) ? band(links.get(e.id)!.expected) : null,
    };
  });
  return { signals, slots };
}
