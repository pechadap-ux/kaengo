"use client";
import {thaiDay,monthList,matchesDay} from "@/lib/dates"

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Search,
  MapPin,
  Calendar,
  Heart,
  ChevronRight,
  Sparkles,
  Tag,
} from "lucide-react";
import { KhonKaenSvgMap, DistrictCount } from "./KhonKaenSvgMap";

export interface EventCardItem {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  startDate: string;
  endDate: string;
  timeLabel: string;
  isFree: boolean;
  isFeatured: boolean;
  isAnnualMajor: boolean;
  venueName: string;
  posterUrl: string;
  district: {
    id: string;
    slug: string;
    nameTh: string;
  };
}

interface HomeExplorerProps {
  events: EventCardItem[];
  districts: DistrictCount[];
}

const THAI_MONTHS_SHORT = [
  "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.",
  "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค.",
];

function formatShortDate(iso: string) {
  const d = new Date(thaiDay(iso));
  return `${d.getUTCDate()} ${THAI_MONTHS_SHORT[d.getUTCMonth()]}`;
}

export function HomeExplorer({ events, districts }: HomeExplorerProps) {
  const [month,setMonth]=useState("")
  const [today,setToday]=useState(()=>thaiDay())
  React.useEffect(()=>{const timer=setInterval(()=>setToday(thaiDay()),30000);return ()=>clearInterval(timer)},[])
  const [query, setQuery] = useState("");
  const [districtSlug, setDistrictSlug] = useState("");
  const [category, setCategory] = useState("");
  const [quickFilter, setQuickFilter] = useState<"" | "today" | "weekend" | "free">("");
  const [favorites, setFavorites] = useState<Set<string>>(new Set());

  const toggleFav = (id: string, e: React.MouseEvent) => {
    e.preventDefault();
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const categories = useMemo(
    () => Array.from(new Set(events.map((e) => e.category).filter(Boolean))),
    [events]
  );

  const matching = useMemo(() => {
    return events.filter((ev) => {
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        const hit =
          ev.title.toLowerCase().includes(q) ||
          ev.venueName.toLowerCase().includes(q) ||
          ev.district.nameTh.toLowerCase().includes(q) ||
          ev.category.toLowerCase().includes(q);
        if (!hit) return false;
      }

      if (category && ev.category !== category) return false;
      if (quickFilter === "free" && !ev.isFree) return false;
      return thaiDay(ev.endDate)>=today && matchesDay(ev.startDate,ev.endDate,today,quickFilter,month)
    });
  }, [events,query,category,quickFilter,month,today]);
  const filteredEvents=useMemo(()=>matching.filter(e=>!districtSlug||e.district.slug===districtSlug),[matching,districtSlug])
  const districtCounts: DistrictCount[] = useMemo(() => {
    return districts.map((d) => ({
      ...d,
      count: matching.filter((ev) => ev.district.slug === d.slug).length,
    }));
  }, [districts, matching]);

  const hasActiveFilter = Boolean(month || query || districtSlug || category || quickFilter);

  const displayRecommended = useMemo(() => {
    if (hasActiveFilter) {
      return filteredEvents;
    }
    const featured = filteredEvents.filter((e) => e.isFeatured || e.slug.startsWith("kk-")).sort((a,b)=>Number(b.slug.startsWith("kk-"))-Number(a.slug.startsWith("kk-")));
    const rest = filteredEvents.filter((e) => !featured.includes(e));
    return [...featured, ...rest].slice(0, 6);
  }, [filteredEvents, hasActiveFilter]);

  const renderCard = (ev: EventCardItem) => (
    <Link
      key={ev.id}
      data-event-id={ev.id} href={`/events/${ev.slug}`}
      className="group block bg-white rounded-2xl border border-slate-100 overflow-hidden shadow-sm hover:shadow-md hover:border-amber-300 transition"
    >
      <div className="relative aspect-[16/10] bg-slate-50 overflow-hidden">
        {ev.posterUrl ? (
          <img
            src={ev.posterUrl}
            alt={ev.title}
            className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
          />
        ) : (
          <div className="w-full h-full bg-slate-50 flex items-center justify-center text-slate-400 text-xs font-medium">
            ไม่มีรูป
          </div>
        )}
        <span className="absolute top-3 left-3 bg-slate-900/90 text-white text-xs font-semibold px-3 py-1 rounded-full">
          {formatShortDate(ev.startDate)}
        </span>
        <button
          type="button"
          onClick={(e) => toggleFav(ev.id, e)}
          aria-label="บันทึกกิจกรรม"
          className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/90 hover:bg-white flex items-center justify-center shadow"
        >
          <Heart
            className={`w-4 h-4 ${
              favorites.has(ev.id) ? "fill-rose-500 text-rose-500" : "text-slate-600"
            }`}
          />
        </button>
      </div>
      <div className="p-4">
        <div className="flex items-center gap-2 mb-1.5 min-h-[20px]">
          {ev.category && (
            <span className="text-[11px] font-semibold bg-sky-50 text-sky-700 px-2 py-0.5 rounded-full">
              {ev.category}
            </span>
          )}
        </div>
        <h3 className="font-bold text-slate-900 text-base line-clamp-1 group-hover:text-amber-600 transition">
          {ev.title}
        </h3>
        <p className="text-xs text-slate-500 mt-1 flex items-center gap-1 line-clamp-1">
          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          {ev.venueName} · อ.{ev.district.nameTh}
        </p>
      </div>
    </Link>
  );

  return (
    <main>
      {/* HERO SECTION (Matching Image 1 in Doc) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-12">
        <div className="grid lg:grid-cols-12 gap-8 items-center">
          {/* Left Search & Filter Panel */}
          <div className="lg:col-span-5 space-y-5">
            <div>
              <h1 className="text-4xl sm:text-5xl font-bold text-slate-900 leading-tight">
                ขอนแก่น
                <br />
                <span className="relative inline-block">
                  มื้อนี้มีหยัง?
                  <svg
                    viewBox="0 0 240 16"
                    className="absolute -bottom-2 left-0 w-full h-3.5 text-amber-400"
                    preserveAspectRatio="none"
                  >
                    <path
                      d="M4 11 Q120 2 236 10"
                      stroke="currentColor"
                      strokeWidth="6"
                      strokeLinecap="round"
                      fill="none"
                    />
                  </svg>
                </span>
              </h1>
              <p className="text-sm text-slate-500 mt-4">
                รวมกิจกรรม คอนเสิร์ต งานวิ่ง เทศกาล และที่พัก Partner ทั่วขอนแก่นในที่เดียว
              </p>
            </div>

            <div className="space-y-3">
              {/* Keyword input */}
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-4 top-3.5" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="ค้นหางานหรือสถานที่"
                  className="w-full pl-11 pr-4 py-3 rounded-2xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-amber-400 shadow-xs"
                />
              </div>

              {/* District dropdown */}
              <div className="relative">
                <MapPin className="w-4 h-4 text-slate-400 absolute left-4 top-3.5" />
                <select
                  value={districtSlug}
                  onChange={(e) => setDistrictSlug(e.target.value)}
                  className="w-full pl-11 pr-4 py-3 rounded-2xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-amber-400 shadow-xs"
                >
                  <option value="">ทุกอำเภอ ({matching.length} กิจกรรม)</option>
                  {districtCounts.map((d) => (
                    <option key={d.id} value={d.slug}>
                      อำเภอ{d.nameTh} ({d.count})
                    </option>
                  ))}
                </select>
              </div>

              {/* Category + Date dropdown */}
              <div className="grid grid-cols-2 gap-3">
                <div className="relative">
                  <Calendar className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <select
                    aria-label="เดือนที่จัดงาน" value={month} onChange={e=>{setMonth(e.target.value);setQuickFilter("")}}
                    className="w-full pl-10 pr-3 py-3 rounded-2xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
                  >
                    
                    <option value="">ทุกช่วงเวลา</option>
                    {monthList(today,events).map(m=><option key={m} value={m}>{new Date(m+'-01').toLocaleDateString('th-TH',{month:'long',year:'numeric',timeZone:'Asia/Bangkok'})}</option>)}
                  </select>
                </div>

                <div className="relative">
                  <Tag className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full pl-10 pr-3 py-3 rounded-2xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
                  >
                    <option value="">ทุกประเภทงาน</option>
                    {categories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Quick-filter pills */}
            <div className="flex flex-wrap items-center gap-2">
              {[
                { key: "today", label: "วันนี้" },
                { key: "weekend", label: "สุดสัปดาห์นี้" },
              ].map((pill) => {
                const active = quickFilter === pill.key;
                return (
                  <button
                    key={pill.key}
                    type="button"
                    onClick={()=>{setMonth("");setQuickFilter(active?"":pill.key as "today"|"weekend"|"free")}}
                    className={`px-4 py-1.5 rounded-full text-xs font-semibold border transition ${
                      active
                        ? "bg-slate-900 text-white border-slate-900"
                        : "bg-white text-slate-700 border-slate-200 hover:border-slate-400"
                    }`}
                  >
                    {pill.label}
                  </button>
                );
              })}
              {(month || query || districtSlug || category || quickFilter) && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");setMonth("");
                    setDistrictSlug("");
                    setCategory("");
                    setQuickFilter("");
                  }}
                  className="text-xs text-rose-600 font-medium px-2 py-1 hover:underline"
                >
                  ล้างตัวกรอง
                </button>
              )}
            </div>

            {/* Primary Golden CTA */}
            <button
              type="button"
              onClick={() => {
                document.getElementById("recommended-events")?.scrollIntoView({ behavior: "smooth" });
              }}
              className="w-full bg-amber-400 hover:bg-amber-500 text-slate-900 font-bold py-3.5 rounded-2xl shadow-sm transition flex items-center justify-center gap-2"
            >
              <Search className="w-4 h-4" />
              ค้นหากิจกรรม ({filteredEvents.length})
            </button>
          </div>

          {/* Right Map View */}
          <div className="lg:col-span-7">
            <KhonKaenSvgMap
              districts={districtCounts}
              selectedDistrictSlug={districtSlug}
              onSelectDistrict={setDistrictSlug}
            />
          </div>
        </div>
      </section>

      {/* RECOMMENDED EVENTS / SEARCH RESULTS */}
      <section id="recommended-events" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 border-t border-slate-100">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-amber-500" />
            {hasActiveFilter
              ? `ผลการค้นหากิจกรรม (${filteredEvents.length} งาน)`
              : "กิจกรรมแนะนำ"}
          </h2>
          <Link
            href="/calendar"
            className="text-sm font-semibold text-slate-600 hover:text-slate-900 flex items-center gap-1"
          >
            ดูทั้งหมด <ChevronRight className="w-4 h-4" />
          </Link>
        </div>
        {displayRecommended.length === 0 ? (
          <div className="bg-slate-50 rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
            ไม่พบกิจกรรมที่ตรงกับเงื่อนไขการค้นหา
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {displayRecommended.map(renderCard)}
          </div>
        )}
      </section>

      {/* PARTNER & OPEN API CTA BANNER */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="bg-slate-900 rounded-3xl p-8 sm:p-10 text-white grid md:grid-cols-2 gap-8 items-center">
          <div>
            <span className="inline-block bg-amber-400 text-slate-900 text-xs font-bold px-3 py-1 rounded-full mb-3">
              สำหรับผู้จัดงาน โรงแรม และหน่วยงานรัฐ
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold">
              ร่วมเป็นพาร์ทเนอร์ MOU กับ KKisNow
            </h2>
            <p className="text-slate-300 text-sm mt-3 leading-relaxed">
              ผู้จัดงานที่ร่วมแบ่งปันข้อมูลจะได้รับ API Key (แยกสิทธิ์ภาคเอกชน/ภาครัฐ)
              สำหรับวิเคราะห์ช่วงเวลาจัดงาน และโรงแรมที่เปิดเผยข้อมูลจะได้แสดงป้าย Verified Partner
              เชื่อมตรงสู่ Google Maps ของนักท่องเที่ยว
            </p>
          </div>
          <div className="flex flex-wrap md:justify-end gap-3">
            <Link
              href="/partner/register"
              className="bg-amber-400 hover:bg-amber-500 text-slate-900 font-bold px-6 py-3 rounded-2xl text-sm transition"
            >
              สมัครเข้าร่วม MOU
            </Link>
            <Link
              href="/open-api"
              className="bg-white/10 hover:bg-white/20 text-white font-semibold px-6 py-3 rounded-2xl text-sm transition"
            >
              ดูเอกสาร Open API
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
