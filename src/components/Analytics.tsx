"use client";
import { useLiveQuery } from "dexie-react-hooks";
import { Clock, Flame, Hourglass, Star, TrendingUp } from "lucide-react";
import { useMemo } from "react";
import { db, STATUS_LABEL, type Status } from "@/lib/db";
import { nav } from "@/lib/nav";
import { useProgress } from "@/lib/hooks";
import { dayStr, fa, fmtDur, ratingColor } from "@/lib/utils";
import { STATUS_COLOR } from "./TitlesTab";
import { Cover, Empty, RatingBadge, ScreenHeader, SectionTitle } from "./ui";

function Stat({ icon, label, value, i }: { icon: React.ReactNode; label: string; value: string; i: number }) {
  return (
    <div className="card anim-up p-3.5" style={{ "--i": i } as React.CSSProperties}>
      <div className="mb-2 grid h-8 w-8 place-items-center rounded-xl bg-accent/15 text-accent">{icon}</div>
      <p className="text-[17px] font-black leading-6">{value}</p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  );
}

export default function Analytics() {
  const titles = useLiveQuery(() => db.titles.toArray(), []);
  const eps = useLiveQuery(() => db.episodes.toArray(), []);
  const sessions = useLiveQuery(() => db.sessions.toArray(), []);
  const prog = useProgress();

  const d = useMemo(() => {
    if (!titles || !eps || !sessions) return null;
    const tById = new Map(titles.map((t) => [t.id!, t]));
    const playerSec = sessions.reduce((a, s) => a + s.seconds, 0);
    let loggedMin = 0;
    for (const e of eps) if (e.watched) loggedMin += tById.get(e.titleId)?.epDuration ?? 0;
    for (const t of titles) if (t.type === "movie" && t.status === "completed") loggedMin += t.epDuration;
    let remainMin = 0;
    const remaining: { id: number; name: string; left: number; min: number; cover?: string }[] = [];
    for (const t of titles) {
      if (t.status === "dropped" || t.status === "completed") continue;
      const p = prog.get(t.id!);
      const left = t.type === "movie" ? 1 : p ? p.total - p.done : 0;
      if (left <= 0) continue;
      remainMin += left * t.epDuration;
      remaining.push({ id: t.id!, name: t.name, left, min: left * t.epDuration, cover: t.cover });
    }
    remaining.sort((a, b) => (tById.get(b.id)!.status === "watching" ? 1 : 0) - (tById.get(a.id)!.status === "watching" ? 1 : 0) || a.min - b.min);

    const days: { label: string; min: number; key: string }[] = [];
    const bySession = new Map<string, number>();
    for (const s of sessions) bySession.set(s.day, (bySession.get(s.day) ?? 0) + s.seconds);
    for (let i = 6; i >= 0; i--) {
      const dt = new Date();
      dt.setDate(dt.getDate() - i);
      const key = dayStr(dt);
      days.push({ key, label: new Intl.DateTimeFormat("fa-IR", { weekday: "short" }).format(dt), min: Math.round((bySession.get(key) ?? 0) / 60) });
    }
    // streak
    const active = new Set<string>(bySession.keys());
    for (const e of eps) if (e.watchedAt) active.add(dayStr(new Date(e.watchedAt)));
    let streak = 0;
    const c = new Date();
    if (!active.has(dayStr(c))) c.setDate(c.getDate() - 1);
    while (active.has(dayStr(c))) {
      streak++;
      c.setDate(c.getDate() - 1);
    }
    const weekEps = eps.filter((e) => e.watchedAt && Date.now() - e.watchedAt < 7 * 864e5).length;

    const status = (Object.keys(STATUS_LABEL) as Status[]).map((s) => ({ s, n: titles.filter((t) => t.status === s).length }));
    const rated = titles.filter((t) => t.rating !== undefined).sort((a, b) => b.rating! - a.rating!);
    const hist = Array.from({ length: 10 }, (_, i) => rated.filter((t) => Math.min(10, Math.max(1, Math.ceil(t.rating!))) === i + 1).length);
    const avg = rated.length ? rated.reduce((a, t) => a + t.rating!, 0) / rated.length : 0;
    const g = new Map<string, number>();
    for (const t of titles) for (const x of t.genres) g.set(x, (g.get(x) ?? 0) + 1);
    const genres = [...g.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
    return { playerSec, loggedMin, remainMin, remaining, days, streak, weekEps, status, rated, hist, avg, genres, total: titles.length };
  }, [titles, eps, sessions, prog]);

  const maxDay = Math.max(1, ...(d?.days.map((x) => x.min) ?? [1]));
  const maxHist = Math.max(1, ...(d?.hist ?? [1]));

  return (
    <div className="flex h-full flex-col">
      <ScreenHeader title="تحلیل و آمار" onBack={() => nav.pop()} />
      <div className="scroll min-h-0 flex-1 px-4 pb-10">
        {!d || d.total === 0 && d.playerSec === 0 ? (
          <Empty icon={<TrendingUp size={32} />} title="هنوز داده‌ای نیست" desc="با اضافه کردن عنوان‌ها و تماشای ویدیو، آمار اینجا ساخته می‌شود." />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Stat i={0} icon={<Clock size={17} />} label="مجموع زمان تماشا (ثبت‌شده)" value={fmtDur(d.loggedMin * 60)} />
              <Stat i={1} icon={<Hourglass size={17} />} label="زمان باقی‌مانده تا تمام شدن" value={fmtDur(d.remainMin * 60)} />
              <Stat i={2} icon={<Flame size={17} />} label="روزهای متوالی فعالیت" value={`${fa(d.streak)} روز`} />
              <Stat i={3} icon={<Star size={17} />} label="میانگین نمره‌ها" value={d.rated.length ? `${fa(Math.round(d.avg * 10) / 10)} از ۱۰` : "—"} />
            </div>

            <SectionTitle>زمان پخش در پلیر — ۷ روز اخیر</SectionTitle>
            <div className="card p-4">
              <div className="flex h-32 items-end justify-between gap-2">
                {d.days.map((x, i) => (
                  <div key={x.key} className="flex flex-1 flex-col items-center justify-end gap-1.5">
                    <span className="text-[10px] font-bold text-muted">{x.min ? fa(x.min) : ""}</span>
                    <div className="grad w-full rounded-lg transition-[height] duration-700" style={{ height: `${Math.max(x.min ? 8 : 3, (x.min / maxDay) * 88)}px`, opacity: x.min ? 1 : 0.25, transitionDelay: `${i * 50}ms` }} />
                    <span className="text-[10px] text-muted">{x.label}</span>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-xs text-muted">کل زمان پلیر: {fmtDur(d.playerSec)} • قسمت‌های دیده‌شده در ۷ روز اخیر: {fa(d.weekEps)}</p>
            </div>

            <SectionTitle>وضعیت‌ها</SectionTitle>
            <div className="card p-4">
              <div className="flex h-3 overflow-hidden rounded-full bg-surface2">
                {d.status.map((x) => x.n > 0 && <div key={x.s} style={{ width: `${(x.n / d.total) * 100}%`, background: STATUS_COLOR[x.s] }} className="transition-all duration-700" />)}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-y-2">
                {d.status.map((x) => (
                  <div key={x.s} className="flex items-center gap-2 text-sm">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: STATUS_COLOR[x.s] }} />
                    <span className="text-muted">{STATUS_LABEL[x.s]}</span>
                    <span className="font-bold">{fa(x.n)}</span>
                  </div>
                ))}
              </div>
            </div>

            <SectionTitle>بررسی نمره‌ها</SectionTitle>
            {d.rated.length === 0 ? (
              <p className="px-1 text-sm text-muted">هنوز به چیزی نمره نداده‌اید.</p>
            ) : (
              <>
                <div className="card p-4">
                  <div className="flex h-24 items-end gap-1.5">
                    {d.hist.map((n, i) => (
                      <div key={i} className="flex flex-1 flex-col items-center justify-end gap-1">
                        <span className="text-[10px] font-bold text-muted">{n ? fa(n) : ""}</span>
                        <div className="w-full rounded-md" style={{ height: `${Math.max(n ? 6 : 2, (n / maxHist) * 60)}px`, background: ratingColor(i + 1), opacity: n ? 1 : 0.2 }} />
                        <span className="text-[10px] text-muted">{fa(i + 1)}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="card mt-3 divide-y divide-line">
                  {d.rated.map((t) => (
                    <button key={t.id} onClick={() => nav.push({ name: "title", id: t.id! })} className="press flex w-full items-center gap-3 p-2.5 text-start">
                      <Cover src={t.cover} name={t.name} className="w-9 shrink-0 rounded-lg" />
                      <span className="flex-1 truncate text-sm font-bold">{t.name}</span>
                      <RatingBadge value={t.rating} size={32} />
                    </button>
                  ))}
                </div>
              </>
            )}

            {d.genres.length > 0 && (
              <>
                <SectionTitle>ژانرهای محبوب</SectionTitle>
                <div className="card space-y-2.5 p-4">
                  {d.genres.map(([g, n]) => (
                    <div key={g} className="flex items-center gap-3 text-sm">
                      <span className="w-20 shrink-0 truncate font-semibold">{g}</span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface2">
                        <div className="grad h-full rounded-full" style={{ width: `${(n / d.genres[0][1]) * 100}%` }} />
                      </div>
                      <span className="w-6 text-end text-xs font-bold text-muted">{fa(n)}</span>
                    </div>
                  ))}
                </div>
              </>
            )}

            <SectionTitle>باید ببینم</SectionTitle>
            {d.remaining.length === 0 ? (
              <p className="px-1 text-sm text-muted">چیزی در صف تماشا نیست 🎉</p>
            ) : (
              <div className="card divide-y divide-line">
                {d.remaining.slice(0, 10).map((r) => (
                  <button key={r.id} onClick={() => nav.push({ name: "title", id: r.id })} className="press flex w-full items-center gap-3 p-2.5 text-start">
                    <Cover src={r.cover} name={r.name} className="w-9 shrink-0 rounded-lg" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold">{r.name}</p>
                      <p className="text-xs text-muted">{fa(r.left)} قسمت • {fmtDur(r.min * 60)}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
