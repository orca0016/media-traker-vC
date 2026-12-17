"use client";
import { AnimatePresence } from "motion/react";
import { Check, ImagePlus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { addSeason, db, newTitle, saveTitle, STATUS_LABEL, TYPE_LABEL, type Status, type Title, type TitleType } from "@/lib/db";
import { nav, toast } from "@/lib/nav";
import { pickImage } from "@/lib/native";
import { scheduleTitle } from "@/lib/notify";
import { cn, DAY_NAMES, DAY_ORDER, parseGenres } from "@/lib/utils";
import { Cropper } from "./Cropper";
import { Field, IconBtn, RatingInput, ScreenHeader, Segmented, Stepper, Toggle } from "./ui";

export default function TitleForm({ id }: { id?: number }) {
  const [t, setT] = useState<Title>(newTitle());
  const [genres, setGenres] = useState("");
  const [ready, setReady] = useState(!id);
  const [crop, setCrop] = useState<File | string | null>(null);
  const [seasons, setSeasons] = useState(1);
  const [perSeason, setPerSeason] = useState(12);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!id) return;
    db.titles.get(id).then((x) => {
      if (x) {
        setT(x);
        setGenres(x.genres.join("، "));
      }
      setReady(true);
    });
  }, [id]);

  const up = (p: Partial<Title>) => setT((o) => ({ ...o, ...p }));

  const pick = async () => {
    const f = await pickImage();
    if (f) setCrop(f);
  };

  const save = async () => {
    if (!t.name.trim()) return toast("نام را وارد کنید");
    setSaving(true);
    const toSave: Title = { ...t, name: t.name.trim(), genres: parseGenres(genres) };
    if (toSave.type === "movie") {
      toSave.airing = false;
    }
    if (toSave.status === "completed" && !toSave.finishedAt) toSave.finishedAt = Date.now();
    const newId = await saveTitle(toSave);
    if (!id && toSave.type !== "movie") {
      for (let s = 1; s <= seasons; s++) if (perSeason > 0) await addSeason(newId, s, perSeason);
    }
    await scheduleTitle({ ...toSave, id: newId }).catch(() => {});
    setSaving(false);
    toast(id ? "ذخیره شد" : "عنوان ساخته شد");
    if (id) nav.pop();
    else nav.replace({ name: "title", id: newId });
  };

  if (!ready) return null;
  const isMovie = t.type === "movie";

  return (
    <div className="flex h-full flex-col">
      <ScreenHeader
        title={id ? "ویرایش" : "عنوان جدید"}
        onBack={() => nav.pop()}
        right={
          <IconBtn active onClick={save} label="ذخیره">
            <Check size={21} />
          </IconBtn>
        }
      />
      <div className="scroll min-h-0 flex-1 px-4 pb-10 pt-1">
        <div className="anim-up mb-5 flex gap-4">
          <button onClick={pick} className="press relative w-[116px] shrink-0 overflow-hidden rounded-2xl bg-surface2" style={{ aspectRatio: "2/3" }}>
            {t.cover ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={t.cover} alt="" className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-muted">
                <ImagePlus size={28} />
                <span className="px-2 text-center text-xs font-semibold">افزودن کاور</span>
              </div>
            )}
            {t.cover && <span className="absolute inset-x-0 bottom-0 bg-black/55 py-1 text-center text-[11px] font-semibold text-white">تغییر</span>}
          </button>
          <div className="min-w-0 flex-1">
            <Field label="نوع">
              <Segmented<TitleType> value={t.type} onChange={(v) => up({ type: v, epDuration: v === "movie" ? 110 : 45 })} options={(Object.keys(TYPE_LABEL) as TitleType[]).map((k) => ({ id: k, label: TYPE_LABEL[k] }))} />
            </Field>
            <Field label="نام">
              <input className="input" value={t.name} onChange={(e) => up({ name: e.target.value })} placeholder="مثلاً Breaking Bad" />
            </Field>
            {t.cover && (
              <div className="flex gap-2">
                <button className="btn btn-soft !px-3 !py-2 text-xs" onClick={() => setCrop(t.cover!)}>برش دوباره</button>
                <button className="btn btn-danger !px-3 !py-2 text-xs" onClick={() => up({ cover: undefined })}><Trash2 size={14} /></button>
              </div>
            )}
          </div>
        </div>

        <div className="anim-up" style={{ "--i": 1 } as React.CSSProperties}>
          <Field label="نام اصلی / انگلیسی">
            <input className="input" dir="auto" value={t.originalName ?? ""} onChange={(e) => up({ originalName: e.target.value })} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="سال">
              <input className="input" inputMode="numeric" value={t.year ?? ""} onChange={(e) => up({ year: Number(e.target.value.replace(/\D/g, "").slice(0, 4)) || undefined })} placeholder="2024" />
            </Field>
            <Field label={isMovie ? "مدت (دقیقه)" : "مدت هر قسمت (دقیقه)"}>
              <input className="input" inputMode="numeric" value={t.epDuration} onChange={(e) => up({ epDuration: Number(e.target.value.replace(/\D/g, "")) || 0 })} />
            </Field>
          </div>
          <Field label="ژانرها" hint="با ویرگول جدا کنید">
            <input className="input" value={genres} onChange={(e) => setGenres(e.target.value)} placeholder="اکشن، درام، علمی‌تخیلی" />
          </Field>
          <Field label="وضعیت">
            <div className="flex flex-wrap gap-2">
              {(Object.keys(STATUS_LABEL) as Status[]).map((s) => (
                <button key={s} onClick={() => up({ status: s })} className={cn("press rounded-full px-3.5 py-2 text-[13px] font-semibold", t.status === s ? "grad text-white" : "bg-surface2 text-muted")}>
                  {STATUS_LABEL[s]}
                </button>
              ))}
            </div>
          </Field>
          <Field label="نمره من">
            <RatingInput value={t.rating} onChange={(v) => up({ rating: v })} />
          </Field>
        </div>

        {!id && !isMovie && (
          <div className="card mb-4 mt-2 p-4">
            <h3 className="mb-3 text-sm font-bold">فصل‌ها و قسمت‌ها</h3>
            <div className="flex items-center justify-between py-1.5">
              <span className="text-sm">تعداد فصل</span>
              <Stepper value={seasons} onChange={setSeasons} min={0} max={30} />
            </div>
            <div className="flex items-center justify-between py-1.5">
              <span className="text-sm">قسمت در هر فصل</span>
              <Stepper value={perSeason} onChange={setPerSeason} min={1} max={500} />
            </div>
            <p className="mt-1 text-xs text-muted">بعداً می‌توانید فصل یا قسمت اضافه و کم کنید.</p>
          </div>
        )}

        {!isMovie && (
          <div className="card mb-4 mt-2 p-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold">در حال پخش است؟</h3>
                <p className="mt-0.5 text-xs text-muted">برای قسمت جدید، اعلان هفتگی بگیرید</p>
              </div>
              <Toggle value={t.airing} onChange={(v) => up({ airing: v })} />
            </div>
            {t.airing && (
              <div className="anim-up mt-4">
                <span className="mb-1.5 block px-1 text-[13px] font-semibold text-muted">روز پخش</span>
                <div className="mb-3 flex flex-wrap gap-1.5">
                  {DAY_ORDER.map((d) => (
                    <button key={d} onClick={() => up({ airDay: d })} className={cn("press rounded-xl px-3 py-2 text-xs font-bold", t.airDay === d ? "grad text-white" : "bg-surface2 text-muted")}>
                      {DAY_NAMES[d]}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="ساعت اعلان">
                    <input type="time" className="input" value={t.airTime} onChange={(e) => up({ airTime: e.target.value })} />
                  </Field>
                  <div className="flex items-end justify-between pb-3.5">
                    <span className="text-sm font-semibold">اعلان</span>
                    <Toggle value={t.remind} onChange={(v) => up({ remind: v })} />
                  </div>
                  <Field label="شروع پخش">
                    <input type="date" className="input" value={t.airStart ?? ""} onChange={(e) => up({ airStart: e.target.value || undefined })} />
                  </Field>
                  <Field label="پایان پخش">
                    <input type="date" className="input" value={t.airEnd ?? ""} onChange={(e) => up({ airEnd: e.target.value || undefined })} />
                  </Field>
                </div>
              </div>
            )}
          </div>
        )}

        <Field label="یادداشت و توضیحات (احتیاطی)">
          <textarea className="input min-h-28 resize-none leading-7" value={t.notes} onChange={(e) => up({ notes: e.target.value })} placeholder="مثلاً: بهتره با زیرنویس X ببینم، قسمت ۵ سانسور شده…" />
        </Field>
        <Field label="نقد و نظر شخصی">
          <textarea className="input min-h-24 resize-none leading-7" value={t.review} onChange={(e) => up({ review: e.target.value })} />
        </Field>

        <button className="btn btn-primary mt-2 w-full" disabled={saving} onClick={save}>
          {id ? "ذخیره تغییرات" : "ساخت"}
        </button>
      </div>

      <AnimatePresence>
        {crop && (
          <Cropper
            source={crop}
            onCancel={() => setCrop(null)}
            onDone={(d) => {
              up({ cover: d });
              setCrop(null);
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
