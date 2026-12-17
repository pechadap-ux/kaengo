import { addDays } from "./planning";
export const categories = [
  "ดนตรีและความบันเทิง",
  "ประชุมและนิทรรศการ",
  "กีฬา",
  "ตลาดและอาหาร",
  "ศิลปวัฒนธรรม",
  "การศึกษา",
  "อื่น ๆ",
];
export const stages: Record<string, string> = {
  PLAN: "แจ้งแผน",
  COORD: "ขอประสานงาน",
  CONFIRM: "ยืนยันวันแล้ว",
  UPDATE: "อัปเดตก่อนจัด",
  REPORT: "รายงานผลแล้ว",
  MOVE: "เลื่อนวัน",
  CANCEL: "ยกเลิก",
};
export const colors: Record<string, string> = {
  PLAN: "#fef08a",
  COORD: "#fed7aa",
  CONFIRM: "#bfdbfe",
  UPDATE: "#bbf7d0",
  REPORT: "#ddd6fe",
  MOVE: "#e9d5ff",
  CANCEL: "#fecdd3",
};
export function lead(n: number) {
  return n >= 30000
    ? 180
    : n >= 10000
      ? 90
      : n >= 2000
        ? 60
        : n >= 500
          ? 30
          : 15;
}
export function band(n: number) {
  const step = n < 500 ? 100 : n < 2000 ? 500 : n < 10000 ? 1000 : 5000;
  return [
    Math.max(1, Math.floor(n / step) * step),
    (Math.floor(n / step) + 1) * step - 1,
  ];
}
export function deadline(p: { stage: string; start: string; end: string }) {
  if (["CANCEL", "REPORT"].includes(p.stage)) return null;
  return p.stage === "UPDATE"
    ? ["รายงานผล", addDays(p.end, 7)]
    : p.stage === "CONFIRM"
      ? ["อัปเดตยอด", addDays(p.start, -7)]
      : ["ยืนยันวันก่อนจัด", p.start];
}
export type Slot = {
  district: string;
  start: string;
  end: string;
  opens: string;
  closes: string;
  peak: number | null;
  stage: string;
};
export function assess(
  rows: Slot[],
  day: string,
  district: string,
  opens = "00:00",
  closes = "24:00",
) {
  const active = rows.filter(
    (r) =>
      r.district === district &&
      r.start <= day &&
      r.end >= day &&
      r.opens < closes &&
      r.closes > opens &&
      !["REPORT", "CANCEL"].includes(r.stage),
  );
  let max = 0,
    when = "",
    confirmed = 0;
  for (const t of new Set(
    active.map((r) => (r.opens < opens ? opens : r.opens)),
  )) {
    let total = 0,
      fixed = 0;
    for (const r of active)
      if (r.opens <= t && r.closes > t) {
        total += r.peak ?? 0;
        if (["CONFIRM", "UPDATE"].includes(r.stage)) fixed += r.peak ?? 0;
      }
    if (total > max) {
      max = total;
      when = t;
      confirmed = fixed;
    }
  }
  return {
    max,
    when,
    confirmed,
    count: active.length,
    unknown: active.filter((r) => r.peak === null).length,
  };
}
export function scenario(rows: Slot[], p: Slot, offset = 0) {
  let best = {
    ...assess([], p.start, p.district),
    date: addDays(p.start, offset),
  };
  for (let n = 0; n < 366 && addDays(p.start, n) <= p.end; n++) {
    const date = addDays(p.start, n + offset),
      s = assess(rows, date, p.district, p.opens, p.closes);
    if (s.max > best.max || (s.max === best.max && s.count > best.count))
      best = { ...s, date };
  }
  return {
    ...best,
    start: addDays(p.start, offset),
    end: addDays(p.end, offset),
  };
}
