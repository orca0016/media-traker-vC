"use client";
import { AlertTriangle, Check, Clapperboard, Moon, Play, Plus, Sun, TrendingUp } from "lucide-react";
import { useMemo } from "react";
import { setEpisodeWatched } from "@/lib/db";
import { epLabel, useProgress, useTitles, useVideos } from "@/lib/hooks";
import { nav } from "@/lib/nav";
import { haptic, hasSource, playKeys } from "@/lib/native";
import { toast } from "@/lib/nav";
import { updateSettings, useSettings } from "@/lib/settings";
import { cn, DAY_NAMES, fa, fmtDur, fmtTime, jDate } from "@/lib/utils";
import { Cover, Progress, SectionTitle } from "./ui";
import VideoThumb from "./VideoThumb";

function greeting() {
  const h = new Date().getHours();
  if (h < 5) return "شب بخیر 🌙";
  if (h < 12) return "صبح بخیر ☀️";
  if (h < 17) return "ظهر بخیر 🌤";
  if (h < 20) return "عصر بخیر 🌇";
  return "شب بخیر 🌙";
}

export default function HomeTab() {
  const titles = useTitles();
  const prog = useProgress();
  const videos = useVideos();
  const s = useSettings();
  const today = new Date().getDay();

  const cont = useMemo(
    () => (videos ?? []).filter((v) => v.position > 5 && !v.finished).sort((a, b) => b.lastPlayed - a.lastPlayed).slice(0, 10),
    [videos],
  );
  const watching = useMemo(() => (titles ?? []).filter((t) => t.status === "watching" && prog.get(t.id!)?.next).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 10), [titles, prog]);
  const todayAir = useMemo(() => (titles ?? []).filter((t) => t.airing && t.airDay === today && t.type !== "movie").sort((a, b) => a.airTime.localeCompare(b.airTime)), [titles, today]);
  const needBackup = (titles?.length ?? 0) >= 3 && Date.now() - s.lastBackup > 14 * 864e5;
  const done = (titles ?? []).filter((t) => t.status === "completed").length;
  const rated = (titles ?? []).filter((t) => t.rating !== undefined);
  const avg = rated.length ? rated.reduce((a, t) => a + t.rating!, 0) / rated.length : 0;

  return (
    <div className="scroll h-full px-4 pb-8">
      <div className="safe-top">
        <div className="flex items-center justify-between pb-3 pt-4">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icon.svg" alt="" className="h-11 w-11 rounded-[14px] shadow-lg" />
            <div>
              <p className="text-xs text-muted">{greeting()}</p>
              <h1 className="text-xl font-black leading-6">
                Watch<span className="grad-text">Box</span>
              </h1>
            </div>
          </div>
          <button
            className="press grid h-10 w-10 place-items-center rounded-full bg-surface"
            aria-label="تم"
            onClick={() => {
              const dark = document.documentElement.dataset.theme !== "light";
              updateSettings({ theme: dark ? "light" : "dark" });
            }}
          >
            {s.theme === "light" ? <Moon size={19} /> : <Sun size={19} />}
          </button>
        </div>
      </div>

      <div className="anim-up mb-1 grid grid-cols-3 gap-2.5">
        {[
          ["عنوان‌ها", fa(titles?.length ?? 0)],
          ["تمام‌شده", fa(done)],
          ["میانگین نمره", rated.length ? fa(Math.round(avg * 10) / 10) : "—"],
        ].map(([k, v]) => (
          <button key={k} onClick={() => nav.push({ name: "analytics" })} className="press card px-3 py-3 text-center">
            <p className="text-xl font-black">{v}</p>
            <p className="text-[11px] text-muted">{k}</p>
          </button>
        ))}
      </div>

      {needBackup && (
        <button onClick={() => nav.push({ name: "backup" })} className="press anim-up mt-3 flex w-full items-center gap-3 rounded-2xl bg-amber-500/12 p-3.5 text-start text-amber-500">
          <AlertTriangle size={20} />
          <span className="flex-1 text-[13px] font-semibold">مدتی است بکاپ نگرفته‌اید. برای ایمنی اطلاعاتتان بکاپ بگیرید.</span>
        </button>
      )}

      {cont.length > 0 && (
        <>
          <SectionTitle>ادامه‌ی پخش</SectionTitle>
          <div className="scroll -mx-4 flex gap-3 px-4 pb-1">
            {cont.map((v, i) => (
              <button
                key={v.key}
                onClick={() => {
                  if (!hasSource(v.key, v)) return toast("فایل را از بخش پلیر دوباره انتخاب کنید");
                  playKeys(v.key, cont.map((c) => c.key));
                }}
                className="press anim-up w-56 shrink-0 text-start"
                style={{ "--i": i } as React.CSSProperties}
              >
                <VideoThumb thumb={v.thumb} mediaId={v.mediaId} uri={v.uri} className="aspect-video rounded-2xl">
                  <div className="absolute inset-0 grid place-items-center bg-black/25">
                    <span className="grid h-10 w-10 place-items-center rounded-full bg-black/50 text-white backdrop-blur-sm"><Play size={18} fill="#fff" /></span>
                  </div>
                  <div className="absolute inset-x-0 bottom-0 px-2.5 pb-2"><Progress value={v.duration ? (v.position / v.duration) * 100 : 0} className="h-1 bg-white/25" /></div>
                </VideoThumb>
                <p dir="auto" className="mt-1.5 truncate text-start text-[13px] font-bold">{v.displayName || v.name}</p>
                <p className="text-[11px] text-muted"><span dir="ltr">{fmtTime(v.position)}</span> از <span dir="ltr">{fmtTime(v.duration)}</span></p>
              </button>
            ))}
          </div>
        </>
      )}

      {todayAir.length > 0 && (
        <>
          <SectionTitle>امروز ({DAY_NAMES[today]}) پخش می‌شود</SectionTitle>
          <div className="space-y-2">
            {todayAir.map((t) => (
              <button key={t.id} onClick={() => nav.push({ name: "title", id: t.id! })} className="press card anim-up flex w-full items-center gap-3 p-2.5 text-start">
                <Cover src={t.cover} name={t.name} className="w-11 shrink-0 rounded-xl" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">{t.name}</p>
                  <p className="text-xs text-muted">ساعت <span className="tabular-nums">{fa(t.airTime)}</span> • {prog.get(t.id!)?.next ? epLabel(prog.get(t.id!)!.next) : "قسمت جدید"}</p>
                </div>
                <span className="grad rounded-full px-3 py-1 text-[11px] font-bold text-white">امروز</span>
              </button>
            ))}
          </div>
        </>
      )}

      {watching.length > 0 && (
        <>
          <SectionTitle>ادامه‌ی سریال‌ها</SectionTitle>
          <div className="space-y-2.5">
            {watching.map((t, i) => {
              const p = prog.get(t.id!)!;
              return (
                <div key={t.id} className="card anim-up flex items-center gap-3 p-2.5" style={{ "--i": i } as React.CSSProperties}>
                  <button onClick={() => nav.push({ name: "title", id: t.id! })} className="press flex min-w-0 flex-1 items-center gap-3 text-start">
                    <Cover src={t.cover} name={t.name} className="w-12 shrink-0 rounded-xl" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-bold">{t.name}</p>
                      <p className="mb-1.5 text-xs text-muted">بعدی: {epLabel(p.next)}</p>
                      <Progress value={(p.done / p.total) * 100} />
                    </div>
                  </button>
                  <button
                    className={cn("press grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent/15 text-accent")}
                    onClick={() => {
                      haptic("light");
                      setEpisodeWatched(p.next!, true);
                      toast(`${epLabel(p.next)} دیده شد`);
                    }}
                    aria-label="دیدم"
                  >
                    <Check size={19} />
                  </button>
                </div>
              );
            })}
          </div>
        </>
      )}

      {titles && titles.length === 0 && (
        <div className="card anim-up mt-6 overflow-hidden p-6 text-center">
          <div className="grad mx-auto mb-4 grid h-16 w-16 place-items-center rounded-3xl text-white"><Clapperboard size={30} /></div>
          <h3 className="text-lg font-extrabold">خوش آمدید!</h3>
          <p className="mx-auto mt-1.5 max-w-xs text-sm leading-6 text-muted">اولین فیلم یا سریالت رو اضافه کن، یا از بخش پلیر یک ویدیو پخش کن. همه‌چیز کاملاً آفلاین و روی گوشی خودت می‌ماند.</p>
          <div className="mt-5 flex gap-2">
            <button className="btn btn-primary flex-1" onClick={() => nav.push({ name: "titleForm" })}><Plus size={18} /> افزودن عنوان</button>
            <button className="btn btn-soft flex-1" onClick={() => nav.setTab("player")}><Play size={17} /> پلیر</button>
          </div>
        </div>
      )}

      <button onClick={() => nav.push({ name: "analytics" })} className="press card mt-6 flex w-full items-center gap-3 p-4 text-start">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-accent/15 text-accent"><TrendingUp size={20} /></span>
        <span className="flex-1">
          <span className="block text-[15px] font-bold">تحلیل و آمار تماشا</span>
          <span className="text-xs text-muted">زمان تماشا، نمره‌ها و آنچه باید ببینم</span>
        </span>
      </button>
    </div>
  );
}
