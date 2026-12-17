"use client";
import { useLiveQuery } from "dexie-react-hooks";
import { Download, ShieldCheck, Trash2, Upload } from "lucide-react";
import { useState } from "react";
import { exportBackup, importBackup, wipeAll } from "@/lib/backup";
import { db } from "@/lib/db";
import { confirmDialog, nav, toast } from "@/lib/nav";
import { pickWeb } from "@/lib/native";
import { rescheduleAll } from "@/lib/notify";
import { useSettings } from "@/lib/settings";
import { fa, jDate } from "@/lib/utils";
import { ScreenHeader, Sheet } from "./ui";

export default function BackupScreen() {
  const s = useSettings();
  const counts = useLiveQuery(async () => ({
    titles: await db.titles.count(),
    episodes: await db.episodes.count(),
    videos: await db.videos.count(),
    links: await db.links.count(),
    subs: await db.subs.count(),
  }), []);
  const [json, setJson] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const doImport = async (mode: "replace" | "merge") => {
    if (!json) return;
    setBusy(true);
    try {
      const r = await importBackup(json, mode);
      await rescheduleAll().catch(() => {});
      toast(`بازیابی شد: ${fa(r.titles)} عنوان، ${fa(r.videos)} ویدیو`);
      setJson(null);
    } catch (e) {
      toast(e instanceof Error ? e.message : "خطا در بازیابی");
    }
    setBusy(false);
  };

  return (
    <div className="flex h-full flex-col">
      <ScreenHeader title="پشتیبان‌گیری" onBack={() => nav.pop()} />
      <div className="scroll min-h-0 flex-1 space-y-3 px-4 pb-10">
        <div className="card anim-up flex items-center gap-4 p-5">
          <span className="grad grid h-14 w-14 place-items-center rounded-2xl text-white"><ShieldCheck size={26} /></span>
          <div>
            <p className="font-extrabold">همه‌چیز روی گوشی شماست</p>
            <p className="mt-0.5 text-xs leading-5 text-muted">آخرین بکاپ: {s.lastBackup ? jDate(s.lastBackup, { year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "هنوز گرفته نشده"}</p>
          </div>
        </div>

        <div className="card anim-up grid grid-cols-3 gap-y-3 p-4 text-center" style={{ "--i": 1 } as React.CSSProperties}>
          {[["عنوان", counts?.titles], ["قسمت", counts?.episodes], ["ویدیو", counts?.videos], ["لینک", counts?.links], ["زیرنویس", counts?.subs]].map(([k, v]) => (
            <div key={k as string}><p className="text-lg font-black">{fa(v as number)}</p><p className="text-[11px] text-muted">{k}</p></div>
          ))}
        </div>

        <button className="btn btn-primary w-full !py-3.5" onClick={async () => { setBusy(true); try { await exportBackup(); toast("بکاپ آماده شد"); } catch { toast("خطا در خروجی گرفتن"); } setBusy(false); }} disabled={busy}>
          <Download size={19} /> خروجی گرفتن (فایل JSON)
        </button>
        <p className="px-1 text-xs leading-6 text-muted">شامل عنوان‌ها، قسمت‌ها، نمره‌ها، یادداشت‌ها، کاورها، لینک‌ها، تاریخچه و محل توقف ویدیوها، زیرنویس‌ها، پلی‌لیست‌ها، بوک‌مارک‌ها، فونت‌ها و تنظیمات. فایل را در Drive یا حافظه نگه دارید.</p>

        <button
          className="btn btn-soft w-full !py-3.5"
          onClick={async () => {
            const f = (await pickWeb("application/json,.json", false))[0];
            if (!f) return;
            try {
              const t = await f.text();
              const o = JSON.parse(t);
              if (o.app !== "watchbox") throw new Error();
              setJson(t);
            } catch {
              toast("فایل پشتیبان معتبر نیست");
            }
          }}
        >
          <Upload size={19} /> وارد کردن از فایل بکاپ
        </button>

        <button
          className="btn btn-danger w-full"
          onClick={async () => {
            if (await confirmDialog({ title: "حذف همه اطلاعات؟", body: "همه عنوان‌ها، تاریخچه و زیرنویس‌ها پاک می‌شود. پیشنهاد می‌کنیم اول بکاپ بگیرید.", ok: "حذف همه", danger: true })) {
              await wipeAll();
              await rescheduleAll().catch(() => {});
              toast("همه‌چیز پاک شد");
            }
          }}
        >
          <Trash2 size={18} /> پاک کردن همه اطلاعات
        </button>
      </div>

      <Sheet open={!!json} onClose={() => setJson(null)} title="نحوه‌ی بازیابی">
        <div className="space-y-2.5">
          <button className="press w-full rounded-2xl bg-surface2 p-4 text-start" disabled={busy} onClick={() => doImport("merge")}>
            <p className="font-bold">ادغام با اطلاعات فعلی</p>
            <p className="mt-1 text-xs leading-5 text-muted">موارد بکاپ به موارد فعلی اضافه می‌شود؛ چیزی حذف نمی‌شود.</p>
          </button>
          <button className="press w-full rounded-2xl bg-red-500/10 p-4 text-start" disabled={busy} onClick={() => doImport("replace")}>
            <p className="font-bold text-red-400">جایگزینی کامل</p>
            <p className="mt-1 text-xs leading-5 text-muted">اطلاعات فعلی پاک و دقیقاً با بکاپ جایگزین می‌شود (برای انتقال به گوشی جدید).</p>
          </button>
        </div>
      </Sheet>
    </div>
  );
}
