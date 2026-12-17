"use client";
import { useLiveQuery } from "dexie-react-hooks";
import { Trash2, Upload } from "lucide-react";
import { useEffect, type CSSProperties } from "react";
import { db } from "@/lib/db";
import { nav, toast } from "@/lib/nav";
import { pickWeb } from "@/lib/native";
import { DEFAULTS, updateSettings, useSettings, type SubStyle } from "@/lib/settings";
import { baseName, cn, fa } from "@/lib/utils";
import { ScreenHeader, Slider, Toggle } from "./ui";

export const FONT_STACK = (f: string) =>
  f === "vazir" ? '"Vazirmatn Variable", sans-serif' : f === "sans" ? "system-ui, sans-serif" : f === "serif" ? '"Noto Naskh Arabic", Georgia, serif' : f === "mono" ? "ui-monospace, monospace" : `"${f}", "Vazirmatn Variable", sans-serif`;

const loaded = new Set<string>();
export async function ensureFonts() {
  const fonts = await db.fonts.toArray();
  for (const f of fonts) {
    if (loaded.has(f.name)) continue;
    try {
      const ff = new FontFace(f.name, await f.data.arrayBuffer());
      await ff.load();
      document.fonts.add(ff);
      loaded.add(f.name);
    } catch {}
  }
}

export function SubText({ lines, style, scale = 1 }: { lines: string[]; style: SubStyle; scale?: number }) {
  const px = Math.max(12, style.size * scale);
  const o = Math.max(1, px / 14);
  const css: CSSProperties = {
    fontSize: px,
    color: style.color,
    fontFamily: FONT_STACK(style.font),
    fontWeight: style.bold ? 800 : 500,
    lineHeight: style.lineHeight,
    direction: style.forceRtl ? "rtl" : undefined,
    textShadow: style.outline ? `${-o}px 0 #000, ${o}px 0 #000, 0 ${-o}px #000, 0 ${o}px #000, ${o}px ${o}px #000, ${-o}px ${-o}px #000, ${o}px ${-o}px #000, ${-o}px ${o}px #000` : "none",
  };
  return (
    <>
      {lines.map((t, i) => (
        <div key={i} className="sub-text my-0.5" style={css} dir={style.forceRtl ? "rtl" : "auto"}>
          <span style={{ background: `rgba(0,0,0,${style.bgOpacity})`, padding: `${px * 0.08}px ${px * 0.35}px`, borderRadius: px * 0.25, boxDecorationBreak: "clone", WebkitBoxDecorationBreak: "clone" }}>{t}</span>
        </div>
      ))}
    </>
  );
}

export function SubStyleEditor({ compact }: { compact?: boolean }) {
  const { sub } = useSettings();
  const fonts = useLiveQuery(() => db.fonts.toArray(), []);
  useEffect(() => {
    ensureFonts();
  }, [fonts]);
  const set = (p: Partial<SubStyle>) => updateSettings({ sub: p });
  const base = [
    ["vazir", "وزیرمتن"],
    ["sans", "سیستم"],
    ["serif", "سریف"],
    ["mono", "مونو"],
  ];
  const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
    <div className="py-2.5">
      <div className="mb-1 flex items-center justify-between text-[13px] font-semibold">{label}</div>
      {children}
    </div>
  );
  return (
    <div className={cn("divide-y divide-line", compact && "text-sm")}>
      <Row label={`اندازه: ${fa(sub.size)}`}><Slider value={sub.size} min={12} max={48} onChange={(v) => set({ size: v })} /></Row>
      <Row label={`فاصله از پایین: ${fa(sub.bottom)}٪`}><Slider value={sub.bottom} min={2} max={60} onChange={(v) => set({ bottom: v })} /></Row>
      <Row label={`شفافیت پس‌زمینه: ${fa(Math.round(sub.bgOpacity * 100))}٪`}><Slider value={sub.bgOpacity} min={0} max={1} step={0.05} onChange={(v) => set({ bgOpacity: v })} /></Row>
      <Row label={`فاصله خطوط: ${fa(sub.lineHeight)}`}><Slider value={sub.lineHeight} min={1} max={2.2} step={0.1} onChange={(v) => set({ lineHeight: v })} /></Row>
      <Row label="رنگ">
        <div className="flex flex-wrap items-center gap-2">
          {["#ffffff", "#fde047", "#67e8f9", "#86efac", "#fca5a5", "#d8b4fe"].map((c) => (
            <button key={c} onClick={() => set({ color: c })} className={cn("press h-8 w-8 rounded-full border-2", sub.color === c ? "border-accent" : "border-line")} style={{ background: c }} />
          ))}
          <input type="color" value={sub.color} onChange={(e) => set({ color: e.target.value })} className="h-8 w-10 rounded-lg border-0 bg-transparent" />
        </div>
      </Row>
      <Row label="فونت">
        <div className="flex flex-wrap gap-2">
          {[...base, ...(fonts ?? []).map((f) => [f.name, f.name])].map(([id, label]) => (
            <button key={id} onClick={() => set({ font: id })} className={cn("press rounded-xl px-3 py-2 text-[13px]", sub.font === id ? "grad text-white" : "bg-surface2")} style={{ fontFamily: FONT_STACK(id) }}>
              {label}
            </button>
          ))}
          <button
            className="press flex items-center gap-1.5 rounded-xl border border-dashed border-line px-3 py-2 text-[13px] font-semibold text-accent"
            onClick={async () => {
              const f = (await pickWeb(".ttf,.otf,.woff,.woff2,font/*", false))[0];
              if (!f) return;
              const name = baseName(f.name);
              await db.fonts.put({ name, data: f });
              await ensureFonts();
              set({ font: name });
              toast("فونت اضافه شد");
            }}
          >
            <Upload size={14} /> افزودن فونت
          </button>
        </div>
        {(fonts?.length ?? 0) > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {fonts!.map((f) => (
              <button key={f.name} className="press flex items-center gap-1 rounded-lg bg-red-500/10 px-2 py-1 text-[11px] text-red-400" onClick={async () => { await db.fonts.delete(f.name); if (sub.font === f.name) set({ font: "vazir" }); }}>
                <Trash2 size={11} /> {f.name}
              </button>
            ))}
          </div>
        )}
      </Row>
      <div className="flex items-center justify-between py-3"><span className="text-[13px] font-semibold">حاشیه (Outline)</span><Toggle value={sub.outline} onChange={(v) => set({ outline: v })} /></div>
      <div className="flex items-center justify-between py-3"><span className="text-[13px] font-semibold">متن ضخیم</span><Toggle value={sub.bold} onChange={(v) => set({ bold: v })} /></div>
      <div className="flex items-center justify-between py-3"><span className="text-[13px] font-semibold">اجبار راست‌به‌چپ</span><Toggle value={sub.forceRtl} onChange={(v) => set({ forceRtl: v })} /></div>
      <div className="py-3"><button className="btn btn-soft w-full" onClick={() => updateSettings({ sub: DEFAULTS.sub })}>بازگردانی پیش‌فرض</button></div>
    </div>
  );
}

export default function SubStyleScreen() {
  const { sub } = useSettings();
  return (
    <div className="flex h-full flex-col">
      <ScreenHeader title="استایل زیرنویس" onBack={() => nav.pop()} />
      <div className="scroll min-h-0 flex-1 px-4 pb-10">
        <div className="relative mb-4 grid h-44 place-items-end overflow-hidden rounded-3xl p-2" style={{ background: "linear-gradient(160deg,#1f2937,#0f172a 60%,#312e81)" }}>
          <div className="absolute inset-x-3 text-center" style={{ bottom: `${sub.bottom}%` }}>
            <SubText lines={["این یک نمونه زیرنویس است.", "Sample subtitle line 2"]} style={sub} scale={0.9} />
          </div>
        </div>
        <div className="card px-4"><SubStyleEditor /></div>
      </div>
    </div>
  );
}
