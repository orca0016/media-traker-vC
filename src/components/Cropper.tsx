"use client";
import { motion } from "motion/react";
import { Check, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Slider, useBackHandler } from "./ui";
import { cn } from "@/lib/utils";

const RATIOS = [
  { id: "2/3", r: 2 / 3, label: "پوستر ۲:۳", w: 480 },
  { id: "16/9", r: 16 / 9, label: "افقی ۱۶:۹", w: 800 },
  { id: "1/1", r: 1, label: "مربع", w: 600 },
];

export function Cropper({
  source,
  ratios = ["2/3", "16/9", "1/1"],
  initialRatio,
  onCancel,
  onDone,
}: {
  source: File | string;
  ratios?: string[];
  initialRatio?: string;
  onCancel: () => void;
  onDone: (dataUrl: string, ratio: string) => void;
}) {
  useBackHandler(onCancel);
  const opts = RATIOS.filter((r) => ratios.includes(r.id));
  const [ratioId, setRatioId] = useState(initialRatio ?? opts[0].id);
  const ratio = opts.find((r) => r.id === ratioId) ?? opts[0];
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const box = useRef<HTMLDivElement>(null);
  const imgEl = useRef<HTMLImageElement>(null);
  const st = useRef({ x: 0, y: 0, z: 1 });
  const [size, setSize] = useState({ w: 0, h: 0 });

  useEffect(() => {
    const url = typeof source === "string" ? source : URL.createObjectURL(source);
    const i = new Image();
    i.onload = () => setImg(i);
    i.src = url;
    return () => {
      if (typeof source !== "string") URL.revokeObjectURL(url);
    };
  }, [source]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  // frame size
  let fw = Math.min(size.w - 40, (size.h - 20) * ratio.r);
  let fh = fw / ratio.r;
  if (fh > size.h - 20) {
    fh = size.h - 20;
    fw = fh * ratio.r;
  }
  const s0 = img ? Math.max(fw / img.naturalWidth, fh / img.naturalHeight) : 1;

  const apply = useCallback(() => {
    if (!img || !imgEl.current) return;
    const k = s0 * st.current.z;
    const dw = img.naturalWidth * k;
    const dh = img.naturalHeight * k;
    const mx = Math.max(0, (dw - fw) / 2);
    const my = Math.max(0, (dh - fh) / 2);
    st.current.x = Math.max(-mx, Math.min(mx, st.current.x));
    st.current.y = Math.max(-my, Math.min(my, st.current.y));
    imgEl.current.style.transform = `translate3d(${st.current.x}px, ${st.current.y}px, 0) scale(${k})`;
  }, [img, s0, fw, fh]);

  useEffect(() => {
    apply();
  }, [apply, zoom]);

  const ptrs = useRef(new Map<number, { x: number; y: number }>());
  const last = useRef<{ d: number; cx: number; cy: number } | null>(null);

  const metrics = () => {
    const p = [...ptrs.current.values()];
    const cx = p.reduce((a, b) => a + b.x, 0) / p.length;
    const cy = p.reduce((a, b) => a + b.y, 0) / p.length;
    const d = p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0;
    return { cx, cy, d };
  };
  const down = (e: React.PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    last.current = metrics();
  };
  const move = (e: React.PointerEvent) => {
    if (!ptrs.current.has(e.pointerId) || !last.current) return;
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const m = metrics();
    st.current.x += m.cx - last.current.cx;
    st.current.y += m.cy - last.current.cy;
    if (m.d && last.current.d) {
      st.current.z = Math.max(1, Math.min(6, st.current.z * (m.d / last.current.d)));
      setZoom(st.current.z);
    }
    last.current = m;
    apply();
  };
  const up = (e: React.PointerEvent) => {
    ptrs.current.delete(e.pointerId);
    last.current = ptrs.current.size ? metrics() : null;
  };

  const confirm = () => {
    if (!img) return;
    const k = s0 * st.current.z;
    const sw = fw / k;
    const sh = fh / k;
    const sx = img.naturalWidth / 2 - st.current.x / k - sw / 2;
    const sy = img.naturalHeight / 2 - st.current.y / k - sh / 2;
    const c = document.createElement("canvas");
    c.width = ratio.w;
    c.height = Math.round(ratio.w / ratio.r);
    const ctx = c.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
    onDone(c.toDataURL("image/jpeg", 0.86), ratio.id);
  };

  return (
    <motion.div
      className="fixed inset-0 z-[70] flex flex-col bg-black text-white"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
    >
      <div className="safe-top">
        <div className="flex h-14 items-center justify-between px-3">
          <button onClick={onCancel} className="press grid h-10 w-10 place-items-center rounded-full bg-white/10">
            <X size={20} />
          </button>
          <span className="font-bold">برش تصویر</span>
          <button onClick={confirm} className="press grad grid h-10 w-10 place-items-center rounded-full">
            <Check size={20} />
          </button>
        </div>
      </div>
      <div
        ref={box}
        className="relative min-h-0 flex-1 touch-none overflow-hidden"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onWheel={(e) => {
          st.current.z = Math.max(1, Math.min(6, st.current.z * (e.deltaY < 0 ? 1.08 : 0.93)));
          setZoom(st.current.z);
          apply();
        }}
      >
        {img && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            ref={imgEl}
            src={img.src}
            alt=""
            draggable={false}
            className="pointer-events-none absolute left-1/2 top-1/2 max-w-none select-none"
            style={{ width: img.naturalWidth, height: img.naturalHeight, marginLeft: -img.naturalWidth / 2, marginTop: -img.naturalHeight / 2, transformOrigin: "center", willChange: "transform" }}
          />
        )}
        <div
          className="pointer-events-none absolute left-1/2 top-1/2 rounded-xl border-2 border-white/80"
          style={{ width: fw, height: fh, transform: "translate(-50%,-50%)", boxShadow: "0 0 0 9999px rgba(0,0,0,.62)" }}
        >
          <div className="absolute inset-0 grid grid-cols-3 grid-rows-3 opacity-30">
            {Array.from({ length: 9 }).map((_, i) => (
              <div key={i} className="border border-white/40" />
            ))}
          </div>
        </div>
      </div>
      <div className="safe-bottom space-y-3 px-5 pb-4 pt-3">
        <Slider value={zoom} min={1} max={6} step={0.01} onChange={(v) => { st.current.z = v; setZoom(v); }} />
        {opts.length > 1 && (
          <div className="flex justify-center gap-2">
            {opts.map((r) => (
              <button key={r.id} onClick={() => { setRatioId(r.id); st.current = { x: 0, y: 0, z: 1 }; setZoom(1); }} className={cn("press rounded-full px-4 py-1.5 text-[13px] font-semibold", r.id === ratioId ? "grad" : "bg-white/10 text-white/70")}>
                {r.label}
              </button>
            ))}
          </div>
        )}
        <p className="text-center text-xs text-white/50">برای جابه‌جایی بکشید و برای بزرگ‌نمایی دو انگشتی زوم کنید</p>
      </div>
    </motion.div>
  );
}
