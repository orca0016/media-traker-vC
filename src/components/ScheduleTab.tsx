"use client";
import { CalendarClock, Check, Download, Radio } from "lucide-react";
import { useMemo, useState } from "react";
import { setEpisodeWatched, type Title } from "@/lib/db";
import { nav } from "@/lib/nav";
import { epLabel, useProgress, useTitles } from "@/lib/hooks";
import { cn, DAY_NAMES, DAY_ORDER, dayStr, fa, jDate } from "@/lib/utils";
import { haptic } from "@/lib/native";
import { Cover, Empty, ScreenHeader } from "./ui";

const SHORT = ["ی", "د", "س", "چ", "پ", "ج", "ش"];

export default function ScheduleTab() {
  const titles = useTitles();
  const prog = useProgress();
  const today = new Date().getDay();
  const [sel, setSel] = useState(today);
  const nowStr = new Date().toTimeString().slice(0, 5);
  const todayS = dayStr();

  const airing = useMemo(() => (titles ?? []).filter((t) => t.airing && t.type !== "movie"), [titles]);
  const byDay = useMemo(() => {
    const m = new Map<number, Title[]>();
    for (let d = 0; d < 7; d++) m.set(d, []);
    for (const t of airing) m.get(t.airDay)!.push(t);
    for (const l of m.values()) l.sort((a, b) => a.airTime.localeCompare(b.airTime));
    return m;
  }, [airing]);
  const upcoming = airing.filter((t) => t.airStart && t.airStart > todayS);
  const list = byDay.get(sel) ?? [];

  return (
    <div className="flex h-full flex-col">
      <ScreenHeader title="جدول پخش هفتگی" sub={`${fa(airing.length)} سریال در حال پخش`} />
      <div className="px-4 pb-2">
        <div className="flex gap-1.5">
          {DAY_ORDER.map((d) => {
            const c = byDay.get(d)!.length;
            const active = sel === d;
            return (
              <button key={d} onClick={() => { haptic("light"); setSel(d); }} className={cn("press relative flex flex-1 flex-col items-center rounded-2xl py-2.5 transition-all duration-300", active ? "grad text-white shadow-lg" : "bg-surface")} style={{ transitionTimingFunction: "var(--ease)" }}>
                <span className="text-[13px] font-extrabold">{SHORT[d]}</span>
                <span className={cn("mt-1 grid h-5 min-w-5 place-items-center rounded-full px-1 text-[11px] font-extrabold", active ? "bg-white/25" : c ? "bg-accent/20 text-accent" : "text-muted")}>{fa(c)}</span>
                {d === today && !active && <span className="absolute -bottom-0.5 h-1 w-1 rounded-full bg-accent" />}
              </button>
            );
          })}
        </div>
      </div>

      <div className="scroll min-h-0 flex-1 px-4 pb-8 pt-2">
        <div key={sel} className="space-y-2.5">
          <h3 className="px-1 text-sm font-extrabold">
            {DAY_NAMES[sel]} {sel === today && <span className="ms-1 rounded-full bg-accent/15 px-2 py-0.5 text-[11px] text-accent">امروز</span>}
          </h3>
          {list.length === 0 && <Empty icon={<CalendarClock size={32} />} title="این روز چیزی پخش نمی‌شود" desc="در صفحه‌ی هر سریال، «در حال پخش» را روشن کنید و روز پخش را انتخاب کنید." />}
          {list.map((t, i) => {
            const p = prog.get(t.id!);
            const due = sel === today && t.airTime <= nowStr;
            const notStarted = t.airStart && t.airStart > todayS;
            return (
              <div key={t.id} className="card anim-up flex items-center gap-3 p-2.5" style={{ "--i": i } as React.CSSProperties}>
                <div className="grid w-14 shrink-0 place-items-center text-center">
                  <span className="text-[17px] font-black tabular-nums">{t.airTime}</span>
                  <span className={cn("mt-0.5 rounded-full px-1.5 text-[10px] font-bold", due ? "bg-emerald-500/20 text-emerald-400" : "bg-surface2 text-muted")}>{due ? "پخش شد" : "پخش"}</span>
                </div>
                <button className="press flex min-w-0 flex-1 items-center gap-3 text-start" onClick={() => nav.push({ name: "title", id: t.id! })}>
                  <Cover src={t.cover} name={t.name} className="w-12 shrink-0 rounded-xl" />
                  <div className="min-w-0">
                    <h4 className="truncate text-[14px] font-bold">{t.name}</h4>
                    <p className="mt-0.5 truncate text-xs text-muted">{p?.next ? `بعدی: ${epLabel(p.next)}` : p?.total ? "همه دیده شده" : "بدون قسمت"}</p>
                    {notStarted && <p className="text-[11px] font-semibold text-amber-400">شروع: {jDate(t.airStart)}</p>}
                  </div>
                </button>
                <div className="flex shrink-0 flex-col gap-1.5">
                  <button className="press grid h-9 w-9 place-items-center rounded-xl bg-accent/15 text-accent" onClick={() => nav.push({ name: "downloads", titleId: t.id })} aria-label="دانلود"><Download size={17} /></button>
                  {p?.next && (
                    <button className="press grid h-9 w-9 place-items-center rounded-xl bg-surface2" onClick={() => { haptic("light"); setEpisodeWatched(p.next!, true); }} aria-label="دیدم"><Check size={17} /></button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {upcoming.length > 0 && (
          <div className="mt-6">
            <h3 className="mb-2 px-1 text-sm font-extrabold">به‌زودی شروع می‌شود</h3>
            <div className="space-y-2">
              {upcoming.map((t) => (
                <button key={t.id} onClick={() => nav.push({ name: "title", id: t.id! })} className="press card flex w-full items-center gap-3 p-3 text-start">
                  <Radio size={18} className="text-accent" />
                  <span className="flex-1 truncate font-bold">{t.name}</span>
                  <span className="text-xs text-muted">{jDate(t.airStart)}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
