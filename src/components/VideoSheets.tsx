"use client";
import { AnimatePresence } from "motion/react";
import { useLiveQuery } from "dexie-react-hooks";
import { Check, Heart, ImagePlus, ListPlus, RotateCcw, Trash2, ExternalLink, Link2, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { db, type VideoRec } from "@/lib/db";
import { confirmDialog, toast } from "@/lib/nav";
import { openExternalApp, pickImage, sources } from "@/lib/native";
import { baseName, fa, fmtBytes, fmtTime } from "@/lib/utils";
import { Cropper } from "./Cropper";
import { Field, Sheet } from "./ui";
import VideoThumb from "./VideoThumb";

export function PlaylistPicker({ open, onClose, videoKey }: { open: boolean; onClose: () => void; videoKey: string }) {
  const lists = useLiveQuery(() => db.playlists.toArray(), []);
  const [name, setName] = useState("");
  return (
    <Sheet open={open} onClose={onClose} title="افزودن به پلی‌لیست" z={80}>
      <div className="mb-3 flex gap-2">
        <input className="input" placeholder="پلی‌لیست جدید…" value={name} onChange={(e) => setName(e.target.value)} />
        <button
          className="btn btn-primary"
          onClick={async () => {
            if (!name.trim()) return;
            await db.playlists.add({ name: name.trim(), keys: [videoKey], createdAt: Date.now() });
            setName("");
            toast("پلی‌لیست ساخته شد");
            onClose();
          }}
        >
          <Plus size={18} />
        </button>
      </div>
      <div className="space-y-2">
        {lists?.map((l) => {
          const has = l.keys.includes(videoKey);
          return (
            <button
              key={l.id}
              className="press flex w-full items-center gap-3 rounded-2xl bg-surface2 p-3.5 text-start font-semibold"
              onClick={async () => {
                await db.playlists.update(l.id!, { keys: has ? l.keys.filter((k) => k !== videoKey) : [...l.keys, videoKey] });
                toast(has ? "از پلی‌لیست حذف شد" : "اضافه شد");
              }}
            >
              <span className="flex-1">{l.name}</span>
              <span className="text-xs text-muted">{fa(l.keys.length)} ویدیو</span>
              <span className={has ? "grad grid h-6 w-6 place-items-center rounded-full text-white" : "h-6 w-6 rounded-full border border-line"}>{has && <Check size={14} />}</span>
            </button>
          );
        })}
        {lists?.length === 0 && <p className="py-4 text-center text-sm text-muted">هنوز پلی‌لیستی ندارید.</p>}
      </div>
    </Sheet>
  );
}

function LinkEpisode({ rec }: { rec: VideoRec }) {
  const titles = useLiveQuery(() => db.titles.filter((t) => t.type !== "movie").toArray(), []);
  const eps = useLiveQuery(() => (rec.titleId ? db.episodes.where("titleId").equals(rec.titleId).toArray() : []), [rec.titleId]);
  return (
    <Field label="پیوند به قسمت (با اتمام ویدیو، قسمت دیده‌شده می‌شود)">
      <div className="grid grid-cols-2 gap-2">
        <select
          className="input"
          value={rec.titleId ?? ""}
          onChange={(e) => db.videos.update(rec.key, { titleId: e.target.value ? Number(e.target.value) : undefined, episodeId: undefined })}
        >
          <option value="">— بدون پیوند —</option>
          {titles?.map((t) => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </select>
        <select
          className="input"
          disabled={!rec.titleId}
          value={rec.episodeId ?? ""}
          onChange={(e) => db.videos.update(rec.key, { episodeId: e.target.value ? Number(e.target.value) : undefined })}
        >
          <option value="">قسمت…</option>
          {eps
            ?.sort((a, b) => a.season - b.season || a.number - b.number)
            .map((e) => (
              <option key={e.id} value={e.id}>ف{e.season} ق{e.number}</option>
            ))}
        </select>
      </div>
    </Field>
  );
}

export function VideoInfoSheet({
  open,
  onClose,
  vkey,
  currentFrame,
  z = 60,
  onRemoved,
}: {
  open: boolean;
  onClose: () => void;
  vkey: string;
  currentFrame?: () => string | null;
  z?: number;
  onRemoved?: () => void;
}) {
  const rec = useLiveQuery(() => db.videos.get(vkey), [vkey]);
  const [name, setName] = useState("");
  const [crop, setCrop] = useState<File | string | null>(null);
  const [pl, setPl] = useState(false);
  useEffect(() => {
    if (open && rec) setName(rec.displayName ?? baseName(rec.name));
  }, [open, rec?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!rec) return <Sheet open={false} onClose={onClose}>{null}</Sheet>;

  return (
    <>
      <Sheet open={open} onClose={onClose} title="اطلاعات فایل" z={z} tall>
        <div className="mb-4 flex gap-3">
          <VideoThumb thumb={rec.thumb} mediaId={rec.mediaId} uri={rec.uri} className="aspect-video w-36 shrink-0 rounded-2xl" />
          <div className="min-w-0 text-xs leading-6 text-muted">
            <p dir="ltr" className="break-all text-start">{rec.name}</p>
            <p>حجم: {fmtBytes(rec.size)} • مدت: <span dir="ltr">{fmtTime(rec.duration)}</span></p>
            <p>تعداد پخش: {fa(rec.playCount)}</p>
          </div>
        </div>
        <Field label="نام نمایشی">
          <div className="flex gap-2">
            <input className="input" dir="auto" value={name} onChange={(e) => setName(e.target.value)} />
            <button className="btn btn-primary" onClick={async () => { await db.videos.update(rec.key, { displayName: name.trim() || undefined }); toast("نام ذخیره شد"); }}>ذخیره</button>
          </div>
        </Field>

        <Field label="تصویر بندانگشتی (تامبنیل)">
          <div className="grid grid-cols-2 gap-2">
            <button className="btn btn-soft" onClick={async () => { const f = await pickImage(); if (f) setCrop(f); }}><ImagePlus size={17} /> از گالری</button>
            <button
              className="btn btn-soft"
              disabled={!currentFrame}
              onClick={() => {
                const f = currentFrame?.();
                if (f) setCrop(f);
                else toast("فریم در دسترس نیست");
              }}
            >
              از روی ویدیو
            </button>
          </div>
          {rec.thumb && <button className="mt-2 text-xs font-semibold text-red-400" onClick={() => db.videos.update(rec.key, { thumb: undefined })}>حذف تامبنیل دلخواه</button>}
        </Field>

        <LinkEpisode rec={rec} />

        <div className="grid grid-cols-2 gap-2">
          <button className="btn btn-soft" onClick={() => db.videos.update(rec.key, { favorite: !rec.favorite })}>
            <Heart size={17} fill={rec.favorite ? "#f43f5e" : "none"} color={rec.favorite ? "#f43f5e" : "currentColor"} /> {rec.favorite ? "نشان‌شده" : "بوک‌مارک"}
          </button>
          <button className="btn btn-soft" onClick={() => setPl(true)}><ListPlus size={17} /> پلی‌لیست</button>
          <button className="btn btn-soft" onClick={() => db.videos.update(rec.key, { position: 0, finished: false })}><RotateCcw size={17} /> ریست پیشرفت</button>
          <button
            className="btn btn-soft"
            onClick={() => {
              const u = sources.get(rec.key)?.uri ?? rec.uri;
              if (u) openExternalApp(u);
              else toast("این فایل مسیر قابل اشتراک ندارد");
            }}
          >
            <ExternalLink size={17} /> پلیر دیگر
          </button>
        </div>
        <button
          className="btn btn-danger mt-2 w-full"
          onClick={async () => {
            if (await confirmDialog({ title: "حذف از تاریخچه؟", body: "فایل اصلی حذف نمی‌شود؛ فقط سابقه، زیرنویس و بوک‌مارک‌ها پاک می‌شوند.", ok: "حذف", danger: true })) {
              await db.videos.delete(rec.key);
              await db.subs.where("videoKey").equals(rec.key).delete();
              await db.bookmarks.where("videoKey").equals(rec.key).delete();
              onClose();
              onRemoved?.();
            }
          }}
        >
          <Trash2 size={17} /> حذف سابقه
        </button>
        <p className="mt-3 flex items-center gap-1.5 text-[11px] text-muted"><Link2 size={12} /> کلید فایل: نام + حجم؛ با جابه‌جایی فایل، سابقه‌اش حفظ می‌شود.</p>
      </Sheet>
      <PlaylistPicker open={pl} onClose={() => setPl(false)} videoKey={rec.key} />
      <AnimatePresence>
        {crop && (
          <Cropper
            source={crop}
            ratios={["16/9"]}
            onCancel={() => setCrop(null)}
            onDone={async (d) => {
              await db.videos.update(rec.key, { thumb: d });
              setCrop(null);
              toast("تامبنیل ذخیره شد");
            }}
          />
        )}
      </AnimatePresence>
    </>
  );
}
