"use client";
import { useLiveQuery } from "dexie-react-hooks";
import { Check, Download, Heart, MoreVertical, Pencil, Plus, Radio, Star, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { db, deleteTitle, saveTitle, setEpisodeWatched, STATUS_LABEL, TYPE_LABEL, type Episode, type Status, type Title } from "@/lib/db";
import { confirmDialog, nav, toast } from "@/lib/nav";
import { cancelTitle, scheduleTitle } from "@/lib/notify";
import { haptic } from "@/lib/native";
import { cn, DAY_NAMES, fa, fmtDur, jDate } from "@/lib/utils";
import { LinkRow, AddLinkSheet } from "./Downloads";
import { StatusPill, STATUS_COLOR } from "./TitlesTab";
import { Chip, Cover, Empty, Field, IconBtn, Progress, RatingBadge, RatingInput, ScreenHeader, Segmented, Sheet, Stepper } from "./ui";

export default function TitleDetail({ id }: { id: number }) {
  const t = useLiveQuery(() => db.titles.get(id), [id]);
  const eps = useLiveQuery(() => db.episodes.where("titleId").equals(id).toArray(), [id]);
  const links = useLiveQuery(() => db.links.where("titleId").equals(id).toArray(), [id]);
  const [tab, setTab] = useState<"eps" | "info" | "links">("eps");
  const [season, setSeason] = useState<number | null>(null);
  const [sheet, setSheet] = useState<null | "menu" | "status" | "rating" | "season" | "newSeason" | "ep" | "addLink">(null);
  const [epEdit, setEpEdit] = useState<Episode | null>(null);

  const sorted = useMemo(() => [...(eps ?? [])].sort((a, b) => a.season - b.season || a.number - b.number), [eps]);
  const seasons = useMemo(() => [...new Set(sorted.map((e) => e.season))], [sorted]);
  const done = sorted.filter((e) => e.watched).length;
  const next = sorted.find((e) => !e.watched);

  useEffect(() => {
    if (season === null && sorted.length) setSeason(next?.season ?? seasons[0]);
  }, [sorted, season, next, seasons]);

  if (t === undefined) return <div className="flex-1" />;
  if (t === null || !t) {
    return (
      <div className="flex h-full flex-col">
        <ScreenHeader title="پیدا نشد" onBack={() => nav.pop()} />
      </div>
    );
  }
  const isMovie = t.type === "movie";
  const curTab = isMovie && tab === "eps" ? "info" : tab;
  const pct = sorted.length ? (done / sorted.length) * 100 : t.status === "completed" ? 100 : 0;
  const curEps = sorted.filter((e) => e.season === season);
  const update = (p: Partial<Title>) => db.titles.update(id, { ...p, updatedAt: Date.now() });

  const toggleEp = async (e: Episode) => {
    haptic("light");
    await setEpisodeWatched(e, !e.watched);
  };

  const remove = async () => {
    setSheet(null);
    if (await confirmDialog({ title: "حذف شود؟", body: `«${t.name}» همراه با همه قسمت‌ها و لینک‌هایش حذف می‌شود.`, ok: "حذف", danger: true })) {
      await cancelTitle(id);
      await deleteTitle(id);
      nav.pop();
      toast("حذف شد");
    }
  };

  return (
    <div className="flex h-full flex-col">
      <ScreenHeader
        title=""
        onBack={() => nav.pop()}
        right={
          <>
            <IconBtn onClick={() => update({ favorite: !t.favorite })} label="علاقه‌مندی">
              <Heart size={19} fill={t.favorite ? "#f43f5e" : "none"} color={t.favorite ? "#f43f5e" : "currentColor"} />
            </IconBtn>
            <IconBtn onClick={() => nav.push({ name: "titleForm", id })} label="ویرایش">
              <Pencil size={18} />
            </IconBtn>
            <IconBtn onClick={() => setSheet("menu")} label="بیشتر">
              <MoreVertical size={19} />
            </IconBtn>
          </>
        }
      />
      <div className="scroll min-h-0 flex-1 px-4 pb-10">
        {/* hero */}
        <div className="anim-up flex gap-4">
          <Cover src={t.cover} name={t.name} className="w-[34%] max-w-[150px] shrink-0 rounded-2xl shadow-xl" />
          <div className="min-w-0 flex-1 py-1">
            <h2 className="text-[21px] font-black leading-8">{t.name}</h2>
            {t.originalName && <p dir="auto" className="mt-0.5 truncate text-start text-xs text-muted">{t.originalName}</p>}
            <p className="mt-1.5 text-[13px] text-muted">
              {TYPE_LABEL[t.type]}
              {t.year ? ` • ${String(t.year).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[+d])}` : ""}
              {t.epDuration ? ` • ${fa(t.epDuration)} دقیقه` : ""}
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <button onClick={() => setSheet("status")} className="press">
                <StatusPill s={t.status} />
              </button>
              <button onClick={() => setSheet("rating")} className="press flex items-center gap-1.5 rounded-full bg-surface2 py-1 pe-3 ps-1">
                {t.rating !== undefined ? <RatingBadge value={t.rating} size={26} /> : <span className="grid h-[26px] w-[26px] place-items-center rounded-full bg-surface"><Star size={14} /></span>}
                <span className="text-xs font-bold">{t.rating !== undefined ? "نمره من" : "نمره بده"}</span>
              </button>
            </div>
            {t.airing && (
              <div className="mt-2.5 flex items-center gap-1.5 text-xs font-semibold text-accent">
                <Radio size={14} /> در حال پخش • {DAY_NAMES[t.airDay]} ساعت {fa(t.airTime)}
              </div>
            )}
            <div className="mt-2 flex flex-wrap gap-1.5">
              {t.genres.map((g) => (
                <span key={g} className="rounded-full bg-surface2 px-2.5 py-0.5 text-[11px] font-semibold text-muted">{g}</span>
              ))}
            </div>
          </div>
        </div>

        {/* progress */}
        {!isMovie ? (
          <div className="card anim-up mt-5 p-4" style={{ "--i": 2 } as React.CSSProperties}>
            <div className="mb-2 flex items-end justify-between">
              <div>
                <p className="text-xs text-muted">پیشرفت</p>
                <p className="text-lg font-extrabold">
                  {fa(done)} <span className="text-sm font-semibold text-muted">از {fa(sorted.length)} قسمت</span>
                </p>
              </div>
              <div className="text-end text-xs text-muted">
                <p>دیده‌شده: {fmtDur(done * t.epDuration * 60)}</p>
                <p>باقی‌مانده: {fmtDur((sorted.length - done) * t.epDuration * 60)}</p>
              </div>
            </div>
            <Progress value={pct} />
            {next && (
              <button onClick={() => toggleEp(next)} className="press btn btn-primary mt-3.5 w-full">
                <Check size={18} /> دیدم: فصل {fa(next.season)} • قسمت {fa(next.number)}
              </button>
            )}
            {!next && sorted.length > 0 && <p className="mt-3 text-center text-sm font-semibold text-emerald-400">🎉 همه قسمت‌ها دیده شده</p>}
          </div>
        ) : (
          <button
            onClick={() => update({ status: t.status === "completed" ? "planned" : "completed", finishedAt: t.status === "completed" ? undefined : Date.now() })}
            className={cn("press btn mt-5 w-full", t.status === "completed" ? "btn-soft" : "btn-primary")}
          >
            <Check size={18} /> {t.status === "completed" ? "دیده شده ✓ (برای برگرداندن بزنید)" : "علامت دیده‌شده"}
          </button>
        )}

        <Segmented
          className="mt-5"
          value={curTab}
          onChange={setTab}
          options={[
            ...(isMovie ? [] : [{ id: "eps" as const, label: "قسمت‌ها" }]),
            { id: "info" as const, label: "اطلاعات و یادداشت" },
            { id: "links" as const, label: `لینک‌ها${links?.length ? ` (${fa(links.length)})` : ""}` },
          ]}
        />

        <div key={curTab} className="anim-up mt-4">
          {curTab === "eps" && !isMovie && (
            <>
              <div className="scroll -mx-4 flex gap-2 px-4 pb-3">
                {seasons.map((s) => (
                  <Chip key={s} active={season === s} onClick={() => setSeason(s)}>
                    {t.seasonNames[s] || `فصل ${fa(s)}`}
                  </Chip>
                ))}
                <Chip onClick={() => setSheet("newSeason")} className="!bg-transparent border border-dashed border-line">+ فصل جدید</Chip>
              </div>
              {seasons.length === 0 ? (
                <Empty icon={<Plus size={30} />} title="هنوز فصلی ندارید" desc="یک فصل بسازید و تعداد قسمت‌ها را مشخص کنید." action={<button className="btn btn-primary" onClick={() => setSheet("newSeason")}>ساخت فصل</button>} />
              ) : (
                <>
                  <div className="mb-2 flex items-center justify-between px-1">
                    <span className="text-xs font-semibold text-muted">
                      {fa(curEps.filter((e) => e.watched).length)} از {fa(curEps.length)} قسمت
                    </span>
                    <button className="press text-xs font-bold text-accent" onClick={() => setSheet("season")}>مدیریت فصل</button>
                  </div>
                  <div className="space-y-2">
                    {curEps.map((e) => (
                      <div key={e.id} className="card cv flex items-center gap-3 p-2.5 ps-3.5">
                        <button className="min-w-0 flex-1 text-start" onClick={() => { setEpEdit(e); setSheet("ep"); }}>
                          <p className={cn("truncate text-[14px] font-bold", e.watched && "text-muted line-through decoration-1")}>
                            قسمت {fa(e.number)}{e.name ? ` — ${e.name}` : ""}
                          </p>
                          <p className="mt-0.5 flex items-center gap-2 text-[11px] text-muted">
                            {e.watchedAt ? jDate(e.watchedAt, { month: "short", day: "numeric" }) : "دیده نشده"}
                            {e.rating !== undefined && <span className="font-bold text-amber-400">★ {fa(e.rating)}</span>}
                            {e.note && <span>📝</span>}
                          </p>
                        </button>
                        <button onClick={() => toggleEp(e)} className={cn("press grid h-9 w-9 shrink-0 place-items-center rounded-full transition-colors duration-200", e.watched ? "grad text-white" : "bg-surface2 text-muted")}>
                          <Check size={18} className={e.watched ? "anim-pop" : ""} />
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </>
          )}

          {curTab === "info" && (
            <div className="space-y-3">
              <div className="card p-4">
                <h4 className="mb-2 text-sm font-bold">📝 یادداشت</h4>
                <p className={cn("whitespace-pre-wrap text-sm leading-7", !t.notes && "text-muted")}>{t.notes || "یادداشتی ثبت نشده. از دکمه ویرایش اضافه کنید."}</p>
              </div>
              <div className="card p-4">
                <h4 className="mb-2 text-sm font-bold">💬 نقد شخصی</h4>
                <p className={cn("whitespace-pre-wrap text-sm leading-7", !t.review && "text-muted")}>{t.review || "—"}</p>
              </div>
              <div className="card divide-y divide-line">
                {[
                  ["افزوده شده", jDate(t.createdAt)],
                  ["آخرین تغییر", jDate(t.updatedAt)],
                  ["پایان تماشا", t.finishedAt ? jDate(t.finishedAt) : "—"],
                  ["بازه پخش", t.airStart || t.airEnd ? `${t.airStart ? jDate(t.airStart) : "؟"} تا ${t.airEnd ? jDate(t.airEnd) : "؟"}` : "—"],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between px-4 py-3 text-sm">
                    <span className="text-muted">{k}</span>
                    <span className="font-semibold">{v}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {curTab === "links" && (
            <div className="space-y-2.5">
              <div className="flex gap-2">
                <button className="btn btn-primary flex-1" onClick={() => setSheet("addLink")}><Plus size={18} /> افزودن لینک</button>
                <button className="btn btn-soft" onClick={() => nav.push({ name: "downloads", titleId: id })}><Download size={18} /></button>
              </div>
              {links && links.length === 0 && <Empty icon={<Download size={30} />} title="لینکی ندارید" desc="آدرس سایت‌ها یا صفحه دانلود این عنوان را اینجا نگه دارید." />}
              {links?.map((l) => <LinkRow key={l.id} l={l} />)}
            </div>
          )}
        </div>
      </div>

      {/* sheets */}
      <Sheet open={sheet === "menu"} onClose={() => setSheet(null)} title="گزینه‌ها">
        <div className="space-y-2">
          <button className="btn btn-soft w-full justify-start" onClick={() => { setSheet(null); nav.push({ name: "titleForm", id }); }}><Pencil size={18} /> ویرایش اطلاعات</button>
          <button className="btn btn-soft w-full justify-start" onClick={() => { setSheet(null); nav.push({ name: "downloads", titleId: id }); }}><Download size={18} /> لینک‌های دانلود</button>
          <button className="btn btn-danger w-full justify-start" onClick={remove}><Trash2 size={18} /> حذف</button>
        </div>
      </Sheet>

      <Sheet open={sheet === "status"} onClose={() => setSheet(null)} title="وضعیت">
        <div className="space-y-2">
          {(Object.keys(STATUS_LABEL) as Status[]).map((s) => (
            <button
              key={s}
              onClick={() => {
                update({ status: s, finishedAt: s === "completed" ? Date.now() : undefined });
                setSheet(null);
              }}
              className={cn("press flex w-full items-center gap-3 rounded-2xl p-3.5 text-start font-semibold", t.status === s ? "grad text-white" : "bg-surface2")}
            >
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: t.status === s ? "#fff" : STATUS_COLOR[s] }} />
              {STATUS_LABEL[s]}
            </button>
          ))}
        </div>
      </Sheet>

      <Sheet open={sheet === "rating"} onClose={() => setSheet(null)} title="نمره‌ی من">
        <RatingInput value={t.rating} onChange={(v) => update({ rating: v })} />
        <button className="btn btn-primary mt-4 w-full" onClick={() => setSheet(null)}>تأیید</button>
      </Sheet>

      <NewSeasonSheet open={sheet === "newSeason"} onClose={() => setSheet(null)} titleId={id} nextSeason={(seasons[seasons.length - 1] ?? 0) + 1} onCreated={setSeason} />
      <SeasonSheet open={sheet === "season"} onClose={() => setSheet(null)} t={t} season={season ?? 1} eps={curEps} onDeleted={() => setSeason(null)} />
      <EpisodeSheet open={sheet === "ep"} onClose={() => setSheet(null)} ep={epEdit} all={sorted} />
      <AddLinkSheet open={sheet === "addLink"} onClose={() => setSheet(null)} titleId={id} />
    </div>
  );
}

function NewSeasonSheet({ open, onClose, titleId, nextSeason, onCreated }: { open: boolean; onClose: () => void; titleId: number; nextSeason: number; onCreated: (s: number) => void }) {
  const [n, setN] = useState(12);
  return (
    <Sheet open={open} onClose={onClose} title={`فصل ${fa(nextSeason)}`}>
      <div className="flex items-center justify-between py-2">
        <span className="font-semibold">تعداد قسمت‌ها</span>
        <Stepper value={n} onChange={setN} min={1} max={500} />
      </div>
      <button
        className="btn btn-primary mt-3 w-full"
        onClick={async () => {
          const rows: Episode[] = Array.from({ length: n }, (_, i) => ({ titleId, season: nextSeason, number: i + 1, watched: false }));
          await db.episodes.bulkAdd(rows);
          const t = await db.titles.get(titleId);
          if (t && t.status === "completed") await db.titles.update(titleId, { status: "watching" });
          onCreated(nextSeason);
          onClose();
          toast("فصل اضافه شد");
        }}
      >
        ساخت فصل
      </button>
    </Sheet>
  );
}

function SeasonSheet({ open, onClose, t, season, eps, onDeleted }: { open: boolean; onClose: () => void; t: Title; season: number; eps: Episode[]; onDeleted: () => void }) {
  const [name, setName] = useState("");
  const [add, setAdd] = useState(1);
  useEffect(() => {
    if (open) setName(t.seasonNames[season] ?? "");
  }, [open, season, t.seasonNames]);
  const markAll = async (w: boolean) => {
    for (const e of eps) if (e.watched !== w) await db.episodes.update(e.id!, { watched: w, watchedAt: w ? Date.now() : undefined });
    if (eps[0]) await setEpisodeWatched({ ...eps[0], watched: !w }, w).catch(() => {});
    onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} title={`مدیریت فصل ${fa(season)}`}>
      <Field label="نام فصل (اختیاری)">
        <div className="flex gap-2">
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={`فصل ${fa(season)}`} />
          <button
            className="btn btn-soft"
            onClick={async () => {
              const sn = { ...t.seasonNames };
              if (name.trim()) sn[season] = name.trim();
              else delete sn[season];
              await db.titles.update(t.id!, { seasonNames: sn });
              toast("ذخیره شد");
            }}
          >
            ذخیره
          </button>
        </div>
      </Field>
      <div className="mb-3 flex items-center justify-between rounded-2xl bg-surface2 p-3">
        <span className="text-sm font-semibold">افزودن قسمت</span>
        <div className="flex items-center gap-2">
          <Stepper value={add} onChange={setAdd} min={1} max={100} />
          <button
            className="btn btn-primary !px-4"
            onClick={async () => {
              const max = Math.max(0, ...eps.map((e) => e.number));
              await db.episodes.bulkAdd(Array.from({ length: add }, (_, i) => ({ titleId: t.id!, season, number: max + i + 1, watched: false })));
              toast("قسمت‌ها اضافه شد");
              onClose();
            }}
          >
            <Plus size={18} />
          </button>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button className="btn btn-soft" onClick={() => markAll(true)}>همه دیده شد</button>
        <button className="btn btn-soft" onClick={() => markAll(false)}>همه دیده نشد</button>
      </div>
      <button
        className="btn btn-danger mt-2 w-full"
        onClick={async () => {
          onClose();
          if (await confirmDialog({ title: "حذف فصل؟", body: "همه قسمت‌های این فصل حذف می‌شود.", ok: "حذف", danger: true })) {
            await db.episodes.where("[titleId+season]").equals([t.id!, season]).delete();
            onDeleted();
          }
        }}
      >
        <Trash2 size={17} /> حذف فصل
      </button>
    </Sheet>
  );
}

function EpisodeSheet({ open, onClose, ep, all }: { open: boolean; onClose: () => void; ep: Episode | null; all: Episode[] }) {
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [rating, setRating] = useState<number | undefined>();
  useEffect(() => {
    if (ep) {
      setName(ep.name ?? "");
      setNote(ep.note ?? "");
      setRating(ep.rating);
    }
  }, [ep]);
  if (!ep) return <Sheet open={false} onClose={onClose}>{null}</Sheet>;
  return (
    <Sheet open={open} onClose={onClose} title={`فصل ${fa(ep.season)} • قسمت ${fa(ep.number)}`}>
      <Field label="عنوان قسمت">
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="نمره‌ی قسمت">
        <RatingInput value={rating} onChange={setRating} />
      </Field>
      <Field label="یادداشت">
        <textarea className="input min-h-20 resize-none" value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <div className="flex gap-2">
        <button
          className="btn btn-primary flex-1"
          onClick={async () => {
            await db.episodes.update(ep.id!, { name: name.trim() || undefined, note: note.trim() || undefined, rating });
            onClose();
          }}
        >
          ذخیره
        </button>
        <button
          className="btn btn-soft"
          onClick={async () => {
            for (const e of all) if (e.season < ep.season || (e.season === ep.season && e.number <= ep.number)) if (!e.watched) await db.episodes.update(e.id!, { watched: true, watchedAt: Date.now() });
            await setEpisodeWatched({ ...ep, watched: false }, true);
            onClose();
            toast("همه‌ی قسمت‌های قبلی هم دیده شد");
          }}
        >
          تا اینجا دیدم
        </button>
        <button
          className="btn btn-danger"
          onClick={async () => {
            await db.episodes.delete(ep.id!);
            onClose();
          }}
        >
          <Trash2 size={17} />
        </button>
      </div>
    </Sheet>
  );
}

export { saveTitle, scheduleTitle };
