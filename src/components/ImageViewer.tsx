"use client";
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import { useRef, useState } from "react";
import { imageSrc, imageStore } from "@/lib/native";
import { nav } from "@/lib/nav";
import { fa } from "@/lib/utils";

export default function ImageViewer({ index }: { index: number }) {
  const items = imageStore.items;
  const [i, setI] = useState(index);
  const [ui, setUi] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [drag, setDrag] = useState({ x: 0, y: 0 });
  const st = useRef({ x: 0, y: 0, ox: 0, oy: 0, moved: false, last: 0, down: false });
  const it = items[i];

  const go = (d: number) => {
    setI((v) => Math.max(0, Math.min(items.length - 1, v + d)));
    setZoom(1);
    setDrag({ x: 0, y: 0 });
  };

  return (
    <div className="relative flex-1 select-none overflow-hidden bg-black text-white" style={{ touchAction: "none" }}>
      {it && (
        <div
          className="absolute inset-0 grid place-items-center"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            st.current = { ...st.current, x: e.clientX, y: e.clientY, ox: drag.x, oy: drag.y, moved: false, down: true };
          }}
          onPointerMove={(e) => {
            const s = st.current;
            if (!s.down) return;
            const dx = e.clientX - s.x;
            const dy = e.clientY - s.y;
            if (Math.abs(dx) + Math.abs(dy) > 8) s.moved = true;
            if (zoom > 1 || s.moved) setDrag({ x: s.ox + dx, y: zoom > 1 ? s.oy + dy : 0 });
          }}
          onPointerUp={(e) => {
            const s = st.current;
            s.down = false;
            const dx = e.clientX - s.x;
            if (s.moved && zoom === 1) {
              if (Math.abs(dx) > 70) go(dx < 0 ? 1 : -1);
              else setDrag({ x: 0, y: 0 });
              return;
            }
            if (s.moved) return;
            const now = Date.now();
            if (now - s.last < 300) {
              setZoom(zoom > 1 ? 1 : 2.5);
              setDrag({ x: 0, y: 0 });
            } else setUi((u) => !u);
            s.last = now;
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={it.uri}
            src={imageSrc(it)}
            alt=""
            draggable={false}
            className="anim-fade max-h-full max-w-full object-contain"
            style={{ transform: `translate3d(${drag.x}px, ${drag.y}px, 0) scale(${zoom})`, transition: st.current.down ? "none" : "transform .3s var(--ease)", willChange: "transform" }}
          />
        </div>
      )}
      <div className={"absolute inset-x-0 top-0 z-10 bg-gradient-to-b from-black/80 to-transparent safe-top transition-opacity duration-300 " + (ui ? "opacity-100" : "pointer-events-none opacity-0")}>
        <div className="flex items-center gap-3 p-3">
          <button className="press grid h-10 w-10 place-items-center rounded-full bg-white/15" onClick={() => nav.pop()}><ArrowLeft size={21} /></button>
          <div className="min-w-0 flex-1">
            <p dir="auto" className="truncate text-start text-sm font-bold">{it?.name}</p>
            <p className="text-start text-[11px] text-white/60">{fa(i + 1)} / {fa(items.length)}</p>
          </div>
          <button className="press grid h-10 w-10 place-items-center rounded-full bg-white/15 disabled:opacity-30" disabled={i === 0} onClick={() => go(-1)}><ChevronLeft size={20} /></button>
          <button className="press grid h-10 w-10 place-items-center rounded-full bg-white/15 disabled:opacity-30" disabled={i >= items.length - 1} onClick={() => go(1)}><ChevronRight size={20} /></button>
        </div>
      </div>
    </div>
  );
}
