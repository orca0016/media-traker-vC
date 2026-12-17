"use client";
import { Captions, Clock, FileUp, Paintbrush, Pencil, Plus, Save, Share2, Trash2, Search, Crosshair } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Cue } from "@/lib/db";
import { saveText } from "@/lib/backup";
import { toast } from "@/lib/nav";
import { ENCODINGS, toSrt } from "@/lib/subtitles";
import { baseName, fa, fmtTime } from "@/lib/utils";
import { Sheet, Toggle } from "./ui";

export interface SubCtl {
  cues: Cue[];
  name: string;
  on: boolean;
  offset: number;
  enc: string;
  hasRaw: boolean;
  setOn: (v: boolean) => void;
  setOffset: (v: number) => void;
  load: () => Promise<void>;
  remove: () => void;
  reencode: (e: string) => void;
  setCues: (c: Cue[]) => void;
}

export function SubMenuSheet({ open, onClose, ctl, onStyle, onEdit }: { open: boolean; onClose: () => void; ctl: SubCtl; onStyle: () => void; onEdit: () => void }) {
  const adj = (d: number) => ctl.setOffset(Math.round((ctl.offset + d) * 100) / 100);
  return (
    <Sheet open={open} onClose={onClose} title="زیرنویس" z={80}>
      <div className="mb-3 flex items-center justify-between rounded-2xl bg-surface2 p-3.5">
        <div className="min-w-0">
          <p className="text-sm font-bold">نمایش زیرنویس</p>
          <p dir="auto" className="truncate text-start text-xs text-muted">{ctl.cues.length ? `${ctl.name} • ${fa(ctl.cues.length)} خط` : "زیرنویسی بارگذاری نشده"}</p>
        </div>
        <Toggle value={ctl.on} onChange={ctl.setOn} />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button className="btn btn-primary" onClick={() => ctl.load()}><FileUp size={17} /> انتخاب فایل</button>
        <button className="btn btn-soft" onClick={onStyle}><Paintbrush size={17} /> استایل</button>
        <button className="btn btn-soft" disabled={!ctl.cues.length} onClick={onEdit}><Pencil size={17} /> ویرایش</button>
        <button className="btn btn-danger" disabled={!ctl.cues.length} onClick={ctl.remove}><Trash2 size={17} /> حذف</button>
      </div>
      <p className="mt-2 px-1 text-[11px] leading-5 text-muted">فرمت‌های SRT، VTT و ASS/SSA پشتیبانی می‌شود. زیرنویس‌ها (soft-sub) برای همین ویدیو ذخیره می‌شوند.</p>

      <div className="mt-4 rounded-2xl bg-surface2 p-3.5">
        <div className="mb-2 flex items-center justify-between">
          <span className="flex items-center gap-2 text-sm font-bold"><Clock size={16} /> تأخیر / تقدم زمانی</span>
          <span dir="ltr" className="rounded-lg bg-surface px-2.5 py-1 text-sm font-black tabular-nums" style={{ color: ctl.offset === 0 ? undefined : "var(--accent)" }}>
            {ctl.offset > 0 ? "+" : ""}{ctl.offset.toFixed(2)}s
          </span>
        </div>
        <div className="grid grid-cols-7 gap-1.5" dir="ltr">
          {[-1, -0.5, -0.1].map((d) => <button key={d} className="press rounded-xl bg-surface py-2.5 text-xs font-bold" onClick={() => adj(d)}>{d}</button>)}
          <button className="press rounded-xl bg-surface py-2.5 text-xs font-bold text-accent" onClick={() => ctl.setOffset(0)}>0</button>
          {[0.1, 0.5, 1].map((d) => <button key={d} className="press rounded-xl bg-surface py-2.5 text-xs font-bold" onClick={() => adj(d)}>+{d}</button>)}
        </div>
        <p className="mt-2 text-[11px] leading-5 text-muted">اگر زیرنویس دیرتر از صدا می‌آید عدد را منفی کنید؛ اگر زودتر می‌آید مثبت.</p>
      </div>

      {ctl.hasRaw && (
        <div className="mt-3 rounded-2xl bg-surface2 p-3.5">
          <p className="mb-2 flex items-center gap-2 text-sm font-bold"><Captions size={16} /> کدگذاری (اگر حروف خراب است)</p>
          <select className="input" value={ctl.enc} onChange={(e) => ctl.reencode(e.target.value)}>
            {ENCODINGS.map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}
          </select>
        </div>
      )}
    </Sheet>
  );
}

export function SubEditorSheet({ open, onClose, ctl, getTime, seek }: { open: boolean; onClose: () => void; ctl: SubCtl; getTime: () => number; seek: (t: number) => void }) {
  const [draft, setDraft] = useState<Cue[]>([]);
  const [q, setQ] = useState("");
  const [n, setN] = useState(30);
  const [shift, setShift] = useState("0");
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setDraft(ctl.cues.map((c) => ({ ...c })));
      setQ("");
      setN(30);
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    const all = draft.map((c, i) => ({ c, i }));
    return s ? all.filter((r) => r.c.t.toLowerCase().includes(s)) : all;
  }, [draft, q]);

  const upd = (i: number, p: Partial<Cue>) => setDraft((d) => d.map((c, k) => (k === i ? { ...c, ...p } : c)));
  const nowT = () => Math.max(0, Math.round((getTime() - ctl.offset) * 100) / 100);

  const jump = () => {
    const t = getTime() - ctl.offset;
    const idx = draft.findIndex((c) => c.e >= t);
    if (idx >= 0) {
      setQ("");
      setN(Math.max(n, idx + 10));
      setTimeout(() => (listRef.current?.querySelector(`[data-i="${idx}"]`) as HTMLElement | null)?.scrollIntoView({ block: "center", behavior: "smooth" }), 60);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="ویرایش زیرنویس" tall z={85}>
      <div className="mb-3 flex gap-2">
        <div className="relative flex-1">
          <Search size={16} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted" />
          <input className="input !py-2.5 ps-9" placeholder="جستجو در متن…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <button className="btn btn-soft !px-3" onClick={jump} aria-label="رفتن به خط فعلی"><Crosshair size={18} /></button>
        <button className="btn btn-soft !px-3" onClick={() => setDraft((d) => [...d, { s: nowT(), e: nowT() + 2, t: "" }].sort((a, b) => a.s - b.s))} aria-label="افزودن"><Plus size={18} /></button>
      </div>

      <div className="mb-3 flex items-center gap-2 rounded-2xl bg-surface2 p-2.5">
        <span className="ps-1 text-xs font-semibold">جابه‌جایی همه (ثانیه)</span>
        <input dir="ltr" className="input !w-20 !py-1.5 text-center" inputMode="decimal" value={shift} onChange={(e) => setShift(e.target.value)} />
        <button className="btn btn-primary !px-3 !py-2 text-xs" onClick={() => { const d = parseFloat(shift) || 0; setDraft((x) => x.map((c) => ({ ...c, s: Math.max(0, c.s + d), e: Math.max(0, c.e + d) }))); setShift("0"); }}>اعمال</button>
        {ctl.offset !== 0 && (
          <button className="btn btn-soft !px-3 !py-2 text-xs" onClick={() => { const d = ctl.offset; setDraft((x) => x.map((c) => ({ ...c, s: Math.max(0, c.s + d), e: Math.max(0, c.e + d) }))); ctl.setOffset(0); toast("تأخیر دائمی شد"); }}>ثابت‌کردن تأخیر</button>
        )}
      </div>

      <div ref={listRef} className="space-y-2">
        {rows.slice(0, n).map(({ c, i }) => (
          <div key={i} data-i={i} className="rounded-2xl bg-surface2 p-2.5">
            <div className="mb-2 flex items-center gap-1.5" dir="ltr">
              <span className="w-8 text-[11px] font-bold text-muted">#{i + 1}</span>
              <button className="press rounded-lg bg-surface px-2 py-1 text-[11px] font-bold" onClick={() => seek(c.s + ctl.offset)}>{fmtTime(c.s)}</button>
              <input className="w-[68px] rounded-lg bg-surface px-1.5 py-1 text-center text-xs tabular-nums outline-none" inputMode="decimal" value={String(Math.round(c.s * 100) / 100)} onChange={(e) => upd(i, { s: parseFloat(e.target.value) || 0 })} />
              <button className="press rounded-lg bg-surface px-1.5 py-1 text-[10px] text-accent" onClick={() => upd(i, { s: nowT() })}>● شروع</button>
              <span className="text-muted">→</span>
              <input className="w-[68px] rounded-lg bg-surface px-1.5 py-1 text-center text-xs tabular-nums outline-none" inputMode="decimal" value={String(Math.round(c.e * 100) / 100)} onChange={(e) => upd(i, { e: parseFloat(e.target.value) || 0 })} />
              <button className="press rounded-lg bg-surface px-1.5 py-1 text-[10px] text-accent" onClick={() => upd(i, { e: nowT() })}>● پایان</button>
              <button className="press ms-auto text-red-400" onClick={() => setDraft((d) => d.filter((_, k) => k !== i))}><Trash2 size={15} /></button>
            </div>
            <textarea dir="auto" className="w-full resize-none rounded-xl bg-surface p-2.5 text-[14px] leading-6 outline-none" rows={Math.min(4, c.t.split("\n").length + 0)} value={c.t} onChange={(e) => upd(i, { t: e.target.value })} />
          </div>
        ))}
        {rows.length > n && <button className="btn btn-soft w-full" onClick={() => setN(n + 40)}>نمایش بیشتر ({fa(rows.length - n)})</button>}
        {rows.length === 0 && <p className="py-8 text-center text-sm text-muted">خطی وجود ندارد</p>}
      </div>

      <div className="sticky bottom-0 -mx-5 mt-4 flex gap-2 bg-surface px-5 pb-1 pt-3">
        <button className="btn btn-primary flex-1" onClick={() => { ctl.setCues(draft.filter((c) => c.t.trim()).sort((a, b) => a.s - b.s)); toast("زیرنویس ذخیره شد"); onClose(); }}><Save size={17} /> ذخیره</button>
        <button className="btn btn-soft" onClick={() => saveText(`${baseName(ctl.name || "subtitle")}.srt`, toSrt(draft), "application/x-subrip")}><Share2 size={17} /> SRT</button>
      </div>
    </Sheet>
  );
}
