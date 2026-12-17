import { PrismaClient } from "@prisma/client";
import assert from "node:assert/strict";
const { chromium } = require("playwright");
import { createSessionToken } from "../src/lib/auth";
import { assess } from "../src/lib/crowd";
import { addDays } from "../src/lib/planning";
import { thaiDay } from "../src/lib/dates";
const db = new PrismaClient();
async function main() {
  assert.equal(new URL(process.env.DATABASE_URL!).host, "127.0.0.1:55432");
  const browser = await chromium.launch({
    executablePath: "/usr/bin/chromium",
    args: ["--no-sandbox"],
  });
  const baseURL = "http://127.0.0.1:3000";
  const page = await browser.newPage({
    baseURL,
    viewport: { width: 390, height: 844 },
  });
  let partnerId = "";
  try {
    const u = await db.user.findUniqueOrThrow({
      where: { email: "organizer@kkisnow.th" },
    });
    const a = await db.user.findUniqueOrThrow({
      where: { email: "admin@kkisnow.th" },
    });
    const cookie = async (id: string) =>
      "kkisnow_session=" + (await createSessionToken(id));
    const org = await cookie(u.id),
      admin = await cookie(a.id);
    const post = async (c: string, obj: object, status = 200) => {
      const res = await page.request.post("/api/plans", {
        headers: { cookie: c },
        data: obj,
      });
      const body = await res.text();
      assert.equal(res.status(), status, body.slice(0, 250));
      return JSON.parse(body);
    };
    const get = async (url: string) => (await page.request.get(url)).json();
    const start = addDays(thaiDay(), 35);
    const plan = {
      category: "กีฬา",
      district: "เมืองขอนแก่น",
      project: "SECRET_TEST_NAME",
      venue: "PRIVATE_PLACE",
      start,
      end: start,
      opens: "10:00",
      closes: "16:00",
      stage: "PLAN",
      expected: 1234,
      peak: 800,
      disclosure: "PRIVATE",
    };
    assert.equal(
      assess(
        [plan, { ...plan, opens: "16:00", closes: "17:00", peak: 100 }],
        start,
        plan.district,
      ).max,
      800,
    );
    await post("", plan, 403);
    partnerId = (
      await db.partnerApplication.create({
        data: {
          requestCode: crypto.randomUUID(),
          userId: u.id,
          orgName: "test",
          status: "ACTIVE",
          signedAt: new Date(),
          mouAccepted: true,
        },
      })
    ).id;
    const { id } = await post(org, plan);
    await post(org, { id, revision: 1, action: "APPROVE" }, 403);
    await post(admin, { id, revision: 1, action: "APPROVE" });
    const url = "/api/v1/outlook";
    const before = (await get(url)).data.length;
    assert.ok(
      !(await get(url)).data.some(
        (s: any) => s.start === start && s.category === plan.category,
      ),
    );
    assert.equal((await get("/api/plans")).plans.length, 0);
    const conf = {
      ...plan,
      id,
      stage: "CONFIRM",
      disclosure: "PARTIAL",
      revision: 2,
    };
    await post(org, conf);
    await post(org, conf, 409);
    await post(admin, { id, revision: 3, action: "APPROVE" });
    const out = await get(url);
    assert.equal(out.data.length, before + 1);
    assert.deepEqual(
      Object.keys(out.data.find((x: any) => x.start === start)).sort(),
      ["category", "district", "end", "range", "stage", "start"],
    );
    await page.goto("/", { waitUntil: "networkidle" });
    assert.ok(!(await page.content()).includes(plan.project));
    await page
      .getByText("1,000–1,499 คน", { exact: false })
      .first()
      .waitFor({ timeout: 5000 });
    await post(org, { ...conf, stage: "UPDATE", revision: 4 });
    assert.equal((await get(url)).data.length, before);
    await post(
      org,
      { ...conf, stage: "REPORT", revision: 5, actual: 1120 },
      400,
    );
    await db.cityPlan.update({
      where: { id },
      data: { start: addDays(thaiDay(), -2), end: addDays(thaiDay(), -1) },
    });
    await post(org, { id, stage: "REPORT", revision: 5, actual: 1120 });
    assert.equal(
      (await db.cityPlan.findUniqueOrThrow({ where: { id } })).actual,
      1120,
    );
    const ev = await db.event.findFirstOrThrow({
      where: { slug: { startsWith: "kk-" }, status: "PUBLISHED" },
      include: { district: true },
    });
    const link = {
      ...plan,
      project: "Test link",
      start: thaiDay(ev.startDate),
      end: thaiDay(ev.endDate),
      district: ev.district.nameTh,
      disclosure: "FULL",
      note: "test",
    };
    const created = await post(org, link);
    await post(org, { ...link, id: created.id, revision: 1, stage: "CONFIRM" });
    await post(admin, { id: created.id, revision: 2, action: "APPROVE" });
    assert.equal((await get(url)).data.length, before + 1);
    await post(admin, {
      id: created.id,
      revision: 3,
      action: "LINK",
      eventId: ev.id,
    });
    assert.equal((await get(url)).data.length, before);
    assert.equal(
      (await get("/api/plans")).slots.filter((s: any) => s.eventId === ev.id)
        .length,
      1,
    );
    await post(
      org,
      {
        ...link,
        id: created.id,
        revision: 4,
        stage: "CONFIRM",
        disclosure: "PRIVATE",
      },
      400,
    );
    await page.goto("/plans", { waitUntil: "networkidle" });
    await page.getByText("ลองงานชนกัน").click({ timeout: 5000 });
    await page
      .getByText(/รวมแผนนี้เฉพาะยอดที่ทราบ 20,000/)
      .waitFor({ timeout: 5000 });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    console.log(
      "MOU workflow, privacy, overlapping hours, public card and mobile demo OK",
    );
  } finally {
    if (partnerId) {
      await db.cityPlan.deleteMany({ where: { partnerId } });
      await db.partnerApplication.delete({ where: { id: partnerId } });
    }
    await browser.close();
    await db.$disconnect();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
