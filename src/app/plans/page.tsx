"use client";
import { validDay } from "@/lib/dates";
import { Navbar } from "@/components/Navbar";
import { useEffect, useState } from "react";
import { addDays } from "@/lib/planning";
import {
  categories,
  colors,
  deadline,
  lead,
  scenario,
  stages,
  assess,
  type Slot,
} from "@/lib/crowd";
import type { CityPlan } from "@prisma/client";
import { UsersRound, CalendarDays, ClipboardList } from "lucide-react";
type Signal = {
  start: string;
  end: string;
  district: string;
  category: string;
  stage: string;
  range: number[];
};
type Data = {
  orgs: Record<string, string>;
  admin: boolean;
  logged: boolean;
  partner?: string;
  partnerId?: string;
  districts: string[];
  plans: CityPlan[];
  signals: Signal[];
  slots: (Slot & { eventId: string; title: string; category: string })[];
  today: string;
};
const date = (day: string) =>
  new Date(day).toLocaleDateString("th-TH", {
    day: "numeric",
    month: "short",
    year: "2-digit",
  });
const num = (n: number) => n.toLocaleString("th-TH");
const badge = (stage: string) => (
  <span
    className="rounded-full px-3 py-1 text-sm"
    style={{ background: colors[stage] }}
  >
    {stages[stage]}
  </span>
);
const initial = {
  project: "",
  category: categories[0],
  district: "เมืองขอนแก่น",
  venue: "",
  start: "",
  end: "",
  opens: "16:00",
  closes: "22:00",
  expected: 0,
  peak: null as number | null,
  disclosure: "PRIVATE",
  note: "",
  actual: null as number | null,
};
export default function Page() {
  const [data, set] = useState<Data>(),
    [f, F] = useState(initial),
    [id, select] = useState(""),
    [msg, M] = useState(""),
    [busy, B] = useState(false),
    [demo, D] = useState(false),
    [kind, K] = useState("โรงแรม");
  const patch = (p: Partial<typeof initial>) => F((v) => ({ ...v, ...p }));
  async function load(first = false) {
    const r = await fetch("/api/plans", { cache: "no-store" });
    if (!r.ok) throw Error();
    const d: Data = await r.json();
    set(d);
    if (first) {
      const start = addDays(d.today, 30);
      patch({
        start,
        end: start,
        district: d.districts.find((s) => s.includes("เมือง")) || d.districts[0],
      });
    }
  }
  useEffect(() => {
    load(true).catch(() => M("โหลดไม่สำเร็จ กรุณารีเฟรช"));
  }, []);
  if (!data)
    return (
      <>
        <Navbar />
        <p className="kg">{msg || "กำลังตรวจสอบสิทธิ์…"}</p>
      </>
    );
  const { plans, today, admin, partner, slots, signals } = data;
  const old = plans.find((p) => p.id === id);
  function edit(p?: CityPlan) {
    const start = addDays(today, 30);
    select(p?.id || "");
    F(
      p
        ? { ...initial, ...p }
        : { ...initial, district: f.district, start, end: start },
    );
    D(false);
    M("");
    document.getElementById("form")?.scrollIntoView();
  }
  async function send(stage: string, p = old, action = "", eventId = "") {
    if (busy) return;
    const note =
      action === "NOTE"
        ? prompt("ข้อความถึงพันธมิตร (ไม่เกิน 180 ตัวอักษร)")
        : action
          ? ""
          : f.note;
    if (action === "NOTE" && !note) return;
    B(true);
    try {
      const res = await fetch("/api/plans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...f,
          id: p?.id,
          revision: p?.revision,
          stage,
          action,
          eventId,
          note,
        }),
      });
      const result = await res.json();
      if (!res.ok) return M(result.error);
      await load();
      edit();
      M("บันทึกแล้ว · รหัสแผน " + result.id);
    } catch {
      M("ตรวจผลการบันทึกโดยโหลดหน้าอีกครั้ง");
    } finally {
      B(false);
    }
  }
  const safe =
    validDay(f.start) &&
    validDay(f.end) &&
    f.start <= f.end &&
    f.opens < f.closes &&
    /^20\d\d-/.test(f.start);
  const p = { ...f, stage: "PLAN" };
  const rows: Slot[] = [
    ...slots.filter((s) => !plans.some((x) => x.eventId === s.eventId)),
    ...plans.filter((x) => x.id !== id),
  ];
  if (!admin) {
    const other = signals.slice();
    for (const own of plans.filter(
      (r) =>
        r.reviewed &&
        r.disclosure !== "PRIVATE" &&
        !slots.some((e) => e.eventId === r.eventId),
    )) {
      const i = other.findIndex(
        (s) =>
          s.start === own.start &&
          s.end === own.end &&
          s.category === own.category &&
          s.district === own.district &&
          s.stage === own.stage,
      );
      if (i >= 0) other.splice(i, 1);
    }
    rows.push(
      ...other.map((x) => ({
        ...x,
        opens: "00:00",
        closes: "24:00",
        peak: null,
      })),
    );
  }
  if (demo)
    rows.push({
      ...p,
      start: addDays(today, 30),
      end: addDays(today, 30),
      opens: "17:00",
      closes: "21:00",
      peak: 8000,
      stage: "CONFIRM",
    });
  const [now, ...options] = safe
    ? [0, 7, 14, 21, 28].map((n) => scenario(rows, p, n))
    : [];
  const main = old?.stage;
  const next =
    main === "UPDATE"
      ? ["UPDATE", "REPORT"]
      : main === "CONFIRM"
        ? ["CONFIRM", "UPDATE"]
        : main
          ? ["COORD", "CONFIRM"]
          : ["PLAN", "COORD"];
  const advice: Record<string, string> = {
    โรงแรม: "สอบถามสัดส่วนผู้เดินทางต่างจังหวัดก่อนกันห้องพัก",
    ร้านอาหาร: "ตรวจเวลาเลิกงานเพื่อจัดกะพนักงานและเตรียมวัตถุดิบ",
    ผู้จัดงาน: "เทียบวันทางเลือกและประสานงานก่อนจ่ายมัดจำ",
    สถานที่: "ตรวจรหัสแผน ความจุและทางเข้าออกก่อนรับจอง",
  };
  const daily = now
    ? Array.from({ length: 14 }, (_, i) => {
        const d = addDays(f.start, i);
        return { d, ...assess(rows, d, f.district) };
      })
    : [];
  return (
    <>
      <Navbar />
      <main className="kg mou">
        <div className="kg-heading">
          <div>
            <h1>
              วางแผนงาน <span>ก่อนจองสถานที่</span>
            </h1>
            <p>
              {admin
                ? "เจ้าหน้าที่เมือง · รวมข้อมูลภายใน ห้ามเผยแพร่"
                : partner
                  ? "MOU เปิดใช้งาน · " + partner
                  : "ทดลองตรวจวันได้โดยไม่บันทึกข้อมูล"}
            </p>
          </div>
          {!partner && !admin && (
            <a
              className="kg-go"
              href={data.logged ? "/partner/register" : "/login"}
            >
              {data.logged ? "สมัคร MOU" : "เข้าสู่ระบบพันธมิตร"}
            </a>
          )}
        </div>
        <div className="grid sm:grid-cols-4 gap-3 my-6">
          {[
            "แจ้งทันทีเมื่อมีวันเป้าหมาย",
            "ยืนยันเมื่อจองสถานที่",
            "อัปเดตยอดก่อนงาน 7 วัน",
            "รายงานหลังจบภายใน 7 วัน",
          ].map((s, i) => (
            <div key={s} className="rounded-xl bg-slate-100 p-4 text-sm">
              <b className="mr-2 text-amber-800">0{i + 1}</b>
              {s}
            </div>
          ))}
        </div>
        {msg && (
          <div
            role="status"
            className="sticky top-20 z-20 p-4 rounded-xl bg-yellow-100 break-all"
            onClick={() => M("")}
          >
            {msg}
          </div>
        )}
        <div className="grid lg:grid-cols-2 gap-5 items-start">
          <section className="kg-panel scroll-mt-24" id="form">
            <div className="kg-row">
              <h2>
                <CalendarDays />
                {old ? "ปรับแผน" : "ตรวจวันจัดงาน"}
              </h2>
              <button
                onClick={() => {
                  edit();
                  if (!demo) {
                    const start = addDays(today, 30);
                    patch({ start, end: start, expected: 20000, peak: 12000 });
                    D(true);
                  }
                }}
              >
                {demo ? "ออกจากตัวอย่าง" : "ลองงานชนกัน"}
              </button>
            </div>
            {demo && (
              <p className="my-3 bg-orange-100 p-3 rounded-xl">
                จำลองงานเพิ่ม 8,000 คน เวลา 17.00–21.00 น. ในอำเภอที่เลือก · ไม่บันทึก
              </p>
            )}
            <div className="grid sm:grid-cols-2 gap-3 my-4">
              {partner && !demo && (
                <label>
                  ชื่อภายในหรือรหัสลับ
                  <input
                    value={f.project}
                    onChange={(e) => patch({ project: e.target.value })}
                  />
                </label>
              )}
              <label>
                ประเภท
                <select
                  value={f.category}
                  onChange={(e) => patch({ category: e.target.value })}
                >
                  {categories.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              <label>
                อำเภอ
                <select
                  value={f.district}
                  onChange={(e) => patch({ district: e.target.value })}
                >
                  {data.districts.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              {partner && !demo && (
                <label>
                  สถานที่ (ต้องระบุเมื่อยืนยัน)
                  <input
                    value={f.venue}
                    onChange={(e) => patch({ venue: e.target.value })}
                  />
                </label>
              )}
              {(["start", "end", "opens", "closes"] as const).map((k, i) => (
                <label key={k}>
                  {["วันเริ่ม", "วันสุดท้าย", "เริ่มทุกวัน", "จบทุกวัน"][i]}
                  <input
                    type={i < 2 ? "date" : "time"}
                    value={f[k]}
                    onChange={(e) =>
                      patch(
                        k === "start" && f.end === f.start
                          ? { start: e.target.value, end: e.target.value }
                          : { [k]: e.target.value },
                      )
                    }
                  />
                </label>
              ))}
              <label>
                ผู้ร่วมงานรวม (คน)
                <input
                  type="number"
                  min="1"
                  value={f.expected || ""}
                  onChange={(e) => patch({ expected: +e.target.value })}
                />
              </label>
              <label>
                คนสูงสุดพร้อมกัน
                <input
                  type="number"
                  placeholder="ยังไม่ทราบ"
                  value={f.peak ?? ""}
                  onChange={(e) =>
                    patch({ peak: e.target.value ? +e.target.value : null })
                  }
                />
              </label>
              {partner && !demo && (
                <>
                  <label>
                    สิทธิ์เปิดเผย
                    <select
                      value={f.disclosure}
                      onChange={(e) => patch({ disclosure: e.target.value })}
                    >
                      <option value="PRIVATE">ลับเฉพาะเมือง</option>
                      <option value="PARTIAL">บางส่วน</option>
                      <option value="FULL">อนุญาตประกาศหลังตรวจ</option>
                    </select>
                  </label>
                  <label>
                    เหตุผลแจ้งช้า / เปลี่ยนแผน
                    <input
                      value={f.note}
                      onChange={(e) => patch({ note: e.target.value })}
                    />
                  </label>
                  {main === "UPDATE" && (
                    <label>
                      ผู้เข้าร่วมจริง
                      <input
                        type="number"
                        value={f.actual ?? ""}
                        onChange={(e) =>
                          patch({
                            actual: e.target.value ? +e.target.value : null,
                          })
                        }
                      />
                    </label>
                  )}
                </>
              )}
            </div>
            {partner && !demo && (
              <>
                <p className="kg-muted">
                  ก่อนประกาศ เปิดได้เฉพาะวัน อำเภอ ประเภท สถานะและช่วงยอดรวมหลังตรวจ
                  ข้อมูลเหล่านี้อาจทำให้เดาชื่องานได้
                </p>
                {!old && f.expected > 0 && (
                  <p>
                    เกณฑ์ทดลอง แจ้งก่อน {lead(f.expected)} วัน{" "}
                    {f.start < addDays(today, lead(f.expected))
                      ? "· กรุณาระบุเหตุผลแจ้งช้า"
                      : ""}
                  </p>
                )}
                <div className="flex flex-wrap gap-2 mt-4">
                  {[...next, ...(old ? ["MOVE", "CANCEL"] : [])].map((s) => (
                    <button
                      key={s}
                      disabled={busy}
                      onClick={() => {
                        if (s !== "CANCEL" || confirm("ยืนยันยกเลิกแผนนี้?"))
                          send(s);
                      }}
                    >
                      {s === "CONFIRM"
                        ? "ยืนยันวันและสถานที่"
                        : s === "REPORT"
                          ? "ส่งผลจริง"
                          : stages[s]}
                    </button>
                  ))}
                  {old && (
                    <button onClick={() => edit()}>กลับไปสร้างแผนใหม่</button>
                  )}
                </div>
              </>
            )}
          </section>
          <section className="kg-panel">
            <h2>
              <UsersRound />
              ผลตรวจช่วงเวลาซ้อน
            </h2>
            {now ? (
              <>
                <div className="my-4 bg-slate-900 text-white rounded-2xl p-5">
                  <p>
                    {demo ? "ตัวอย่าง · " : ""}
                    {date(now.date)} · อ.{f.district}
                  </p>
                  <p className="text-3xl font-bold text-yellow-300 my-2">
                    {now.count} งานที่อาจซ้อน
                  </p>
                  {now.max > 0 && (
                    <p>
                      ยอดสูงสุดตามแผนเดิม {num(now.max)} คน เวลา {now.when} น.
                      ยืนยันแล้ว {num(now.confirmed)} คน
                    </p>
                  )}
                  {f.peak !== null && f.peak > 0 && f.peak <= f.expected && (
                    <p>รวมแผนนี้เฉพาะยอดที่ทราบ {num(now.max + f.peak)} คน</p>
                  )}
                  <p>ขาดยอดพร้อมกัน {now.unknown} งานเดิม</p>
                </div>
                <p className="kg-muted">
                  ฐานทดลองมีงานตัวอย่างปะปน · ใช้วันที่มียอดพร้อมกันสูงสุดในช่วงที่เลือก
                  บวกยอดสูงสุดของงานที่เวลาทับกันในอำเภอเดียวกัน เป็นกรณีสมมติ
                  ข้อมูลไม่ครบไม่ได้แปลว่าพื้นที่ว่าง{" "}
                  {admin ? "" : "ไม่รวมแผนลับ แผนเปิดบางส่วนนับเป็นอาจซ้อนทั้งวัน"}
                </p>
                <h3 className="font-bold mt-4">เทียบวันเดียวกันในสัปดาห์ถัดไป</h3>
                {options
                  .sort((a, b) => a.count - b.count || a.max - b.max)
                  .slice(0, 3)
                  .map((x) => (
                    <button
                      className="w-full flex justify-between mt-2"
                      key={x.start}
                      onClick={() => patch({ start: x.start, end: x.end })}
                    >
                      {date(x.start)}{" "}
                      <span>
                        {x.count} งาน · ขาดยอด {x.unknown}
                      </span>
                    </button>
                  ))}
                <label className="block mt-4">
                  คำแนะนำสำหรับ
                  <select value={kind} onChange={(e) => K(e.target.value)}>
                    {Object.keys(advice).map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
                <p className="mt-2">
                  {now.count ? "พบช่วงซ้อน ควรประสานเมือง · " : ""}
                  {advice[kind]}
                </p>
              </>
            ) : (
              <p>ตรวจวันและเวลาอีกครั้ง</p>
            )}
          </section>
        </div>
        <section className="kg-panel mt-5">
          <h2>
            14 วันใน อ.{f.district} {demo ? "· จำลอง" : ""}
          </h2>
          <p className="kg-muted">
            แตะเพื่อเลือกวัน · พื้นสีเหลืองเมื่อมีหลายงานในวันเดียวกัน · ยอดเฉพาะคนพร้อมกันที่ทราบ
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-7 gap-2 mt-4">
            {daily.map((d) => (
              <button
                key={d.d}
                style={{ background: d.count > 1 ? "#fef3c7" : "#f1f5f9" }}
                onClick={() => patch({ start: d.d, end: d.d })}
              >
                {date(d.d)}
                <br />
                {d.count} งาน
                <br />
                {d.max ? num(d.max) + " คน" : "—"}
                <br />
                ขาดยอด {d.unknown}
              </button>
            ))}
          </div>
        </section>
        {plans.length > 0 && (
          <section className="kg-panel mt-5">
            <h2>
              <ClipboardList />
              {admin ? "คิวประสานงานเมือง" : "แผนของฉัน"} · {plans.length}
            </h2>
            <p className="kg-muted">
              รอตรวจ {plans.filter((x) => deadline(x) && !x.reviewed).length}{" "}
              แผน · ขอประสานงาน{" "}
              {plans.filter((x) => x.stage === "COORD").length} แผน · เกินกำหนด{" "}
              {
                plans.filter((x) => {
                  const due = deadline(x);
                  return due && due[1] < today;
                }).length
              }{" "}
              แผน
            </p>
            {plans.map((x) => {
              const due = deadline(x);
              return (
                <article
                  key={x.id}
                  className="py-5 border-b border-slate-200 break-words"
                >
                  <div className="kg-row">
                    <b>
                      {x.project} · {x.id}
                    </b>
                    {badge(x.stage)}
                  </div>
                  <p>
                    {data.orgs[x.partnerId]} · {x.category} · {x.opens}–
                    {x.closes} น.
                  </p>
                  <p>
                    {date(x.start)} – {date(x.end)} · {x.district} {x.venue} ·
                    รวม {num(x.expected)} คน · พร้อมกัน {x.peak ?? "ไม่ทราบ"} · จริง{" "}
                    {x.actual ?? "รอรายงาน"}
                  </p>
                  <p>
                    {x.disclosure === "PRIVATE"
                      ? "ลับ"
                      : x.disclosure === "PARTIAL"
                        ? "บางส่วน"
                        : "อนุญาตประกาศ"}{" "}
                    · {x.reviewed ? "ตรวจแล้ว" : "ยังไม่เปิดเผยแผน"}{" "}
                    {x.eventId ? "· เชื่อมประกาศแล้ว" : ""}
                  </p>
                  {due && (
                    <p
                      className={
                        due[1] < today ? "text-red-700" : "text-blue-800"
                      }
                    >
                      {due[1] < today ? "เกินกำหนด · " : ""}
                      {due[0]} {date(due[1])}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2 my-2">
                    {due && x.partnerId === data.partnerId && (
                      <button onClick={() => edit(x)}>อัปเดตแผน</button>
                    )}
                    {admin && due && (
                      <>
                        <button onClick={() => send("", x, "NOTE")}>
                          ส่งข้อความในระบบ
                        </button>
                        <button
                          onClick={() => {
                            edit();
                            patch({
                              district: x.district,
                              start: x.start,
                              end: x.end,
                              opens: x.opens,
                              closes: x.closes,
                            });
                          }}
                        >
                          ดูภาพรวมช่วงนี้
                        </button>
                        <button
                          onClick={() =>
                            send("", x, x.reviewed ? "RETURN" : "APPROVE")
                          }
                        >
                          {x.reviewed ? "ถอนผลตรวจ" : "อนุมัติแผนตามสิทธิ์"}
                        </button>
                        {x.eventId &&
                          !slots.some((s) => s.eventId === x.eventId) && (
                            <button onClick={() => send("", x, "LINK")}>
                              ปลดลิงก์หลังถอนประกาศ
                            </button>
                          )}
                        {!x.eventId &&
                          x.reviewed &&
                          x.disclosure === "FULL" &&
                          slots
                            .filter(
                              (s) =>
                                s.start === x.start &&
                                s.end === x.end &&
                                s.district === x.district,
                            )
                            .map((s) => (
                              <button
                                key={s.eventId}
                                onClick={() =>
                                  confirm("ตรวจแล้วว่าเป็นงานเดียวกัน?") &&
                                  send("", x, "LINK", s.eventId)
                                }
                              >
                                เชื่อมกับ {s.title}
                              </button>
                            ))}
                      </>
                    )}
                  </div>
                  {(x.history as { action?: string; note: string }[])
                    .filter((h) => h.action === "NOTE")
                    .slice(-1)
                    .map((h) => (
                      <p key={h.note} className="rounded-xl p-3 bg-blue-50">
                        ข้อความจากเมือง · {h.note}
                      </p>
                    ))}
                  <details>
                    <summary>ประวัติการแจ้งและตรวจแผน</summary>
                    {(
                      x.history as {
                        action?: string;
                        at: string;
                        note: string;
                        stage?: string;
                        expected?: number;
                        reviewed?: boolean;
                        start?: string;
                      }[]
                    ).map((h) => (
                      <p key={h.at}>
                        {new Date(h.at).toLocaleString("th-TH", {
                          timeZone: "Asia/Bangkok",
                        })}{" "}
                        ·{" "}
                        {h.action === "NOTE"
                          ? "ประสานงาน"
                          : h.stage
                            ? stages[h.stage]
                            : h.reviewed === undefined
                              ? "เชื่อมประกาศ"
                              : h.reviewed
                                ? "ผ่านตรวจ"
                                : "ส่งกลับ"}{" "}
                        {h.start} {h.expected} {h.note}
                      </p>
                    ))}
                  </details>
                </article>
              );
            })}
          </section>
        )}
      </main>
    </>
  );
}
