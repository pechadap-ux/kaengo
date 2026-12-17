"use client";
import { useEffect, useState } from "react";
import { CalendarClock } from "lucide-react";
import { colors, stages } from "@/lib/crowd";
type Row = {
  district: string;
  category: string;
  start: string;
  end: string;
  stage: string;
  range: number[];
};
const fmt = (d: string) =>
  new Date(d).toLocaleDateString("th-TH", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
export function PlanNotice({
  area,
  from,
  to,
  home = false,
}: {
  area?: string;
  from?: string;
  to?: string;
  home?: boolean;
}) {
  const [rows, set] = useState<Row[] | null>(null),
    [error, E] = useState(false);
  useEffect(() => {
    const refresh = () =>
      fetch("/api/v1/outlook", { cache: "no-store" })
        .then(async (r) => {
          if (!r.ok) throw Error();
          set((await r.json()).data);
          E(false);
        })
        .catch(() => {
          set(null);
          E(true);
        });
    refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, []);
  const filtered = rows?.filter(
    (x) =>
      (!area || area === x.district) &&
      (!from || x.end >= from) &&
      (!to || x.start <= to),
  );
  if (home && !filtered?.length) return null;
  return (
    <section className="max-w-6xl mx-auto my-5 rounded-2xl bg-amber-50 border border-amber-200 p-5 text-slate-900">
      <div className="flex justify-between flex-wrap gap-3 items-center">
        <strong className="flex items-center gap-2">
          <CalendarClock size={20} />
          แผนล่วงหน้าที่ยังไม่ประกาศ {filtered?.length ?? "…"}
        </strong>
        <a className="underline text-sm" href="/plans">
          ตรวจวันก่อนจองสถานที่ →
        </a>
      </div>
      <p className="text-sm mt-2">
        {error
          ? "โหลดแผนไม่สำเร็จ"
          : filtered?.length === 0
            ? "ยังไม่มีแผนที่อนุญาตให้เปิดเผยในช่วงนี้"
            : "แยกจากงานประกาศแล้ว · ยอดรวมโดยประมาณตลอดงาน วันและจำนวนอาจเปลี่ยนได้"}
      </p>
      <div className="grid md:grid-cols-3 gap-3 max-h-80 overflow-auto">
        {filtered?.map((x, i) => (
          <div className="p-4 mt-3 rounded-xl bg-white" key={i}>
            <span
              className="rounded-full text-xs px-2 py-1"
              style={{ background: colors[x.stage] }}
            >
              {stages[x.stage]}
            </span>
            <h3 className="font-bold mt-2">{x.category}</h3>
            <p>
              {fmt(x.start)}
              {x.end !== x.start ? " – " + fmt(x.end) : ""}
            </p>
            <p>
              อ.{x.district} ·{" "}
              {x.range.map((n) => n.toLocaleString("th-TH")).join("–")} คน
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
