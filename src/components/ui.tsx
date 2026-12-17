"use client";
import { AnimatePresence, motion, useDragControls } from "motion/react";
import { ChevronRight, Search, Star, X } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { registerConfirm, registerToast, type ConfirmOpts } from "@/lib/nav";
import { cn, fa, ratingColor } from "@/lib/utils";
import { haptic } from "@/lib/native";

const EASE = [0.2, 0.8, 0.2, 1] as const;

// ---------- back-button aware sheet stack ----------
const sheetStack: (() => void)[] = [];
export function closeTopSheet(): boolean {
  const f = sheetStack[sheetStack.length - 1];
  if (!f) return false;
  f();
  return true;
}

export function useBackHandler(fn: () => void) {
  const r = useRef(fn);
  r.current = fn;
  useEffect(() => {
    const f = () => r.current();
    sheetStack.push(f);
    return () => {
      const i = sheetStack.indexOf(f);
      if (i >= 0) sheetStack.splice(i, 1);
    };
  }, []);
}

export function Sheet({
  open,
  onClose,
  title,
  children,
  tall,
  z = 50,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  tall?: boolean;
  z?: number;
}) {
  const controls = useDragControls();
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const f = () => closeRef.current();
    sheetStack.push(f);
    return () => {
      const i = sheetStack.indexOf(f);
      if (i >= 0) sheetStack.splice(i, 1);
    };
  }, [open]);
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0" style={{ zIndex: z }}>
          <motion.div
            className="absolute inset-0 bg-black/55"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            onClick={onClose}
          />
          <motion.div
            className={cn("absolute inset-x-0 bottom-0 mx-auto flex w-full max-w-[640px] flex-col rounded-t-[28px] bg-surface text-fg shadow-2xl", tall ? "h-[88%]" : "max-h-[88%]")}
            style={{ willChange: "transform", direction: "rtl" }}
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ duration: 0.3, ease: EASE }}
            drag="y"
            dragControls={controls}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.7 }}
            onDragEnd={(_, i) => {
              if (i.offset.y > 110 || i.velocity.y > 600) onClose();
            }}
          >
            <div className="flex shrink-0 touch-none flex-col items-center pt-2.5" onPointerDown={(e) => controls.start(e)}>
              <div className="h-1.5 w-10 rounded-full bg-muted/40" />
              {title && (
                <div className="flex w-full items-center justify-between px-5 pb-1 pt-3">
                  <h3 className="text-[17px] font-bold">{title}</h3>
                  <button onClick={onClose} className="press grid h-8 w-8 place-items-center rounded-full bg-surface2 text-muted">
                    <X size={16} />
                  </button>
                </div>
              )}
            </div>
            <div className="scroll safe-bottom min-h-0 flex-1 px-5 pb-5 pt-2">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

// ---------- toast + confirm ----------
export function Hosts() {
  const [toasts, setToasts] = useState<{ id: number; msg: string }[]>([]);
  const [conf, setConf] = useState<{ o: ConfirmOpts; res: (v: boolean) => void } | null>(null);
  useEffect(() => {
    let n = 0;
    registerToast((msg) => {
      const id = ++n;
      setToasts((t) => [...t.slice(-2), { id, msg }]);
      setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 2400);
    });
    registerConfirm((o) => new Promise((res) => setConf({ o, res })));
  }, []);
  const close = (v: boolean) => {
    conf?.res(v);
    setConf(null);
  };
  return (
    <>
      <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[90] flex flex-col items-center gap-2 px-6">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10 }}
              transition={{ duration: 0.25, ease: EASE }}
              className="rounded-2xl bg-fg px-4 py-2.5 text-sm font-medium text-bg shadow-xl"
            >
              {t.msg}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
      <AnimatePresence>
        {conf && (
          <div className="fixed inset-0 z-[95] grid place-items-center px-8">
            <motion.div className="absolute inset-0 bg-black/60" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => close(false)} />
            <motion.div
              className="relative w-full max-w-sm rounded-3xl bg-surface p-6 shadow-2xl"
              initial={{ opacity: 0, scale: 0.9, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.22, ease: EASE }}
            >
              <h3 className="text-lg font-bold">{conf.o.title}</h3>
              {conf.o.body && <p className="mt-2 text-sm leading-6 text-muted">{conf.o.body}</p>}
              <div className="mt-5 flex gap-2">
                <button className="btn btn-soft flex-1" onClick={() => close(false)}>
                  انصراف
                </button>
                <button className={cn("btn flex-1", conf.o.danger ? "btn-danger" : "btn-primary")} onClick={() => close(true)}>
                  {conf.o.ok ?? "تأیید"}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}

// ---------- basic controls ----------
export function ScreenHeader({ title, onBack, right, sub }: { title: string; onBack?: () => void; right?: ReactNode; sub?: string }) {
  return (
    <div className="safe-top shrink-0 bg-bg/90">
      <div className="flex h-14 items-center gap-2 px-3">
        {onBack && (
          <button onClick={onBack} className="press grid h-10 w-10 place-items-center rounded-full bg-surface" aria-label="بازگشت">
            <ChevronRight size={22} />
          </button>
        )}
        <div className="min-w-0 flex-1 px-1">
          <h1 className="truncate text-[19px] font-extrabold leading-tight">{title}</h1>
          {sub && <p className="truncate text-xs text-muted">{sub}</p>}
        </div>
        {right}
      </div>
    </div>
  );
}

export function IconBtn({ children, onClick, active, className, label }: { children: ReactNode; onClick?: () => void; active?: boolean; className?: string; label?: string }) {
  return (
    <button
      aria-label={label}
      onClick={() => {
        haptic("light");
        onClick?.();
      }}
      className={cn("press grid h-10 w-10 shrink-0 place-items-center rounded-full", active ? "grad text-white" : "bg-surface text-fg", className)}
    >
      {children}
    </button>
  );
}

export function Toggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      role="switch"
      aria-checked={value}
      onClick={() => {
        haptic("light");
        onChange(!value);
      }}
      className={cn("relative h-7 w-12 shrink-0 overflow-hidden rounded-full transition-colors duration-200", value ? "grad" : "bg-surface2")}
      style={{ direction: "ltr" }}
    >
      <span className="absolute left-0 top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform duration-200" style={{ transform: `translateX(${value ? 22 : 2}px)`, transitionTimingFunction: "var(--ease)" }} />
    </button>
  );
}

export function Segmented<T extends string>({ value, onChange, options, className }: { value: T; onChange: (v: T) => void; options: { id: T; label: string }[]; className?: string }) {
  const idx = Math.max(0, options.findIndex((o) => o.id === value));
  return (
    <div className={cn("relative flex rounded-2xl bg-surface2 p-1", className)}>
      <div
        className="grad absolute inset-y-1 rounded-xl shadow transition-transform duration-300"
        style={{ width: `calc((100% - 8px) / ${options.length})`, insetInlineStart: 4, transform: `translateX(${-idx * 100}%)`, transitionTimingFunction: "var(--ease)" }}
      />
      {options.map((o) => (
        <button key={o.id} onClick={() => onChange(o.id)} className={cn("relative z-10 flex-1 rounded-xl py-2 text-[13px] font-semibold transition-colors", value === o.id ? "text-white" : "text-muted")}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Chip({ active, children, onClick, className }: { active?: boolean; children: ReactNode; onClick?: () => void; className?: string }) {
  return (
    <button onClick={onClick} className={cn("press shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition-colors", active ? "grad text-white" : "bg-surface2 text-muted", className)}>
      {children}
    </button>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="mb-3.5 block">
      <span className="mb-1.5 block px-1 text-[13px] font-semibold text-muted">{label}</span>
      {children}
      {hint && <span className="mt-1 block px-1 text-xs text-muted">{hint}</span>}
    </label>
  );
}

export function Slider({ value, min, max, step = 1, onChange, className }: { value: number; min: number; max: number; step?: number; onChange: (v: number) => void; className?: string }) {
  const p = ((value - min) / (max - min)) * 100;
  return <input type="range" className={className} min={min} max={max} step={step} value={value} style={{ "--p": `${p}%` } as CSSProperties} onChange={(e) => onChange(Number(e.target.value))} />;
}

export function Stepper({ value, onChange, min = 0, max = 999, step = 1, suffix }: { value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; suffix?: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-surface2 p-1">
      <button className="press grid h-9 w-9 place-items-center rounded-xl bg-surface text-lg font-bold" onClick={() => onChange(Math.max(min, value - step))}>
        −
      </button>
      <span className="min-w-12 text-center text-[15px] font-bold tabular-nums">
        {fa(value)} {suffix}
      </span>
      <button className="press grid h-9 w-9 place-items-center rounded-xl bg-surface text-lg font-bold" onClick={() => onChange(Math.min(max, value + step))}>
        +
      </button>
    </div>
  );
}

export function Progress({ value, className }: { value: number; className?: string }) {
  return (
    <div className={cn("h-1.5 overflow-hidden rounded-full bg-surface2", className)}>
      <div className="grad h-full rounded-full transition-[width] duration-500" style={{ width: `${Math.max(0, Math.min(100, value))}%`, transitionTimingFunction: "var(--ease)" }} />
    </div>
  );
}

export function Empty({ icon, title, desc, action }: { icon: ReactNode; title: string; desc?: string; action?: ReactNode }) {
  return (
    <div className="anim-up flex flex-col items-center px-8 py-16 text-center">
      <div className="mb-4 grid h-20 w-20 place-items-center rounded-3xl bg-surface2 text-muted">{icon}</div>
      <h3 className="text-base font-bold">{title}</h3>
      {desc && <p className="mt-1.5 max-w-xs text-sm leading-6 text-muted">{desc}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-2.5 mt-6 flex items-center justify-between px-1">
      <h2 className="text-[15px] font-extrabold">{children}</h2>
      {right}
    </div>
  );
}

export function Row({ icon, title, sub, right, onClick, danger }: { icon?: ReactNode; title: string; sub?: string; right?: ReactNode; onClick?: () => void; danger?: boolean }) {
  const C = onClick ? "button" : "div";
  return (
    <C onClick={onClick} className={cn("flex w-full items-center gap-3 px-4 py-3.5 text-start", onClick && "press")}>
      {icon && <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl", danger ? "bg-red-500/15 text-red-400" : "bg-surface2 text-accent")}>{icon}</span>}
      <span className="min-w-0 flex-1">
        <span className={cn("block text-[15px] font-semibold", danger && "text-red-400")}>{title}</span>
        {sub && <span className="mt-0.5 block text-xs leading-5 text-muted">{sub}</span>}
      </span>
      {right}
    </C>
  );
}

export function Cover({ src, name, className, ratio = "2/3" }: { src?: string; name: string; className?: string; ratio?: string }) {
  return (
    <div className={cn("relative overflow-hidden bg-surface2", className)} style={{ aspectRatio: ratio }}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" draggable={false} />
      ) : (
        <div className="grad grid h-full w-full place-items-center text-3xl font-black text-white/90 opacity-80">{name.trim().charAt(0) || "؟"}</div>
      )}
    </div>
  );
}

export function RatingBadge({ value, size = 36 }: { value?: number; size?: number }) {
  if (value === undefined || value === null) return null;
  return (
    <div className="grid place-items-center rounded-full font-extrabold tabular-nums text-white shadow-md" style={{ width: size, height: size, background: ratingColor(value), fontSize: size * 0.36 }}>
      {fa(value)}
    </div>
  );
}

export function RatingInput({ value, onChange }: { value?: number; onChange: (v?: number) => void }) {
  const v = value ?? 0;
  return (
    <div className="rounded-2xl bg-surface2 p-4">
      <div className="mb-1 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Star size={20} fill={value ? ratingColor(value) : "none"} color={value ? ratingColor(value) : "var(--muted)"} />
          <span className="text-3xl font-black tabular-nums" style={{ color: value !== undefined ? ratingColor(value) : "var(--muted)" }}>
            {value !== undefined ? fa(value) : "—"}
          </span>
          <span className="text-sm text-muted">/ ۱۰</span>
        </div>
        {value !== undefined && (
          <button className="press text-xs font-semibold text-muted" onClick={() => onChange(undefined)}>
            پاک کردن
          </button>
        )}
      </div>
      <Slider value={v} min={0} max={10} step={0.5} onChange={(x) => onChange(x === 0 ? undefined : x)} />
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder: string }) {
  return <label className="search-input"><Search size={18} aria-hidden="true" /><input value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} aria-label={placeholder} /></label>;
}