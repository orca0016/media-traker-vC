"use client";
import { useLiveQuery } from "dexie-react-hooks";
import {
  AlertTriangle, ArrowLeft, Bookmark, Captions, ExternalLink, FolderOpen, Heart, Info, ListVideo, Lock, LockOpen, Maximize, Maximize2, Minimize2,
  MoreVertical, Pause, Play, Plus, Repeat, Repeat1, RotateCcw, RotateCw, ScreenShare, Settings, SkipBack, SkipForward, Trash2, Image as ImageIcon, Sun, Volume2,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { db, setEpisodeWatched, touchSession, type Cue, type SubRec } from "@/lib/db";
import { nav, toast } from "@/lib/nav";
import { ML, haptic, isNative, openExternalApp, pickSubtitleFile, pickVideos, screen, sources, srcFor } from "@/lib/native";
import { updateSettings, useSettings } from "@/lib/settings";
import { activeCues, decodeBytes, parseSubs } from "@/lib/subtitles";
import { baseName, cn, fa, fmtTime } from "@/lib/utils";
import { Sheet } from "./ui";
import { SubEditorSheet, SubMenuSheet, type SubCtl } from "./SubtitleSheets";
import { SubStyleEditor, SubText, ensureFonts } from "./SubStyleScreen";
import { VideoInfoSheet } from "./VideoSheets";

type SheetId = null | "speed" | "subs" | "style" | "subEdit" | "info" | "marks" | "queue" | "more" | "orient";
const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3];
const ORIENTS = [
  ["auto", "خودکار (چرخش با سنسور)"],
  ["locked", "قفل روی حالت فعلی"],
  ["landscape", "افقی (خودکار هر دو سمت)"],
  ["landscapeLeft", "افقی — چرخش به چپ"],
  ["landscapeRight", "افقی — چرخش به راست"],
  ["portrait", "عمودی"],
] as const;

const pokeHolder = { fn: () => {} };
function Ctl({ children, onClick, active, label }: { children: React.ReactNode; onClick: () => void; active?: boolean; label: string }) {
  return (
    <button aria-label={label} onClick={() => { haptic("light"); onClick(); pokeHolder.fn(); }} className={cn("press grid h-11 w-11 place-items-center rounded-full", active ? "bg-white/25" : "bg-transparent")}>
      {children}
    </button>
  );
}

export default function Player({ startKey, queue }: { startKey: string; queue: string[] }) {
  const s = useSettings();
  const [key, setKey] = useState(startKey);
  const [q, setQ] = useState<string[]>(queue);
  const rec = useLiveQuery(() => db.videos.get(key), [key]);
  const vref = useRef<HTMLVideoElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [src, setSrc] = useState<string>();
  const [playing, setPlaying] = useState(false);
  const [cur, setCur] = useState(0);
  const [dur, setDur] = useState(0);
  const [buffering, setBuffering] = useState(true);
  const [err, setErr] = useState(false);
  const [ui, setUi] = useState(true);
  const [locked, setLocked] = useState(false);
  const [speed, setSpeed] = useState(s.defaultSpeed);
  const [fit, setFit] = useState<"contain" | "cover" | "fill">("contain");
  const [sheet, setSheet] = useState<SheetId>(null);
  const [hud, setHud] = useState<{ text: string; id: number } | null>(null);
  const [flash, setFlash] = useState<{ side: "l" | "r"; text: string; id: number } | null>(null);
  const [scrub, setScrub] = useState<number | null>(null);
  const [orient, setOrient] = useState("auto");
  const [immersive, setImmersive] = useState(true);
  const [dim, setDim] = useState(0);
  const [repeat, setRepeat] = useState<"off" | "one" | "all">("off");
  const [box, setBox] = useState({ w: 360, h: 640 });

  // subtitles
  const [subRec, setSubRec] = useState<SubRec | null>(null);
  const [subOn, setSubOn] = useState(true);
  const [subOffset, setSubOffsetState] = useState(0);
  const [enc, setEnc] = useState("auto");
  const [lines, setLines] = useState<string[]>([]);
  const rawRef = useRef<{ name: string; bytes: ArrayBuffer } | null>(null);

  // refs for latest values
  const keyRef = useRef(key);
  keyRef.current = key;
  const curRef = useRef(0);
  const durRef = useRef(0);
  const startPos = useRef(0);
  const pending = useRef(0);
  const ticks = useRef(0);
  const finished = useRef(false);
  const thumbTried = useRef(false);
  const sRef = useRef(s);
  sRef.current = s;
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hudTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const g = useRef({ x0: 0, y0: 0, t0: 0, mode: "" as "" | "h" | "v", val: 0, side: "l" as "l" | "r" | "c", lastTap: 0, lastSide: "c" as "l" | "r" | "c", timer: null as ReturnType<typeof setTimeout> | null, seekTo: 0 });
  const bright = useRef(0.5);
  const uiRef = useRef(true);
  uiRef.current = ui;

  const showHud = useCallback((text: string) => {
    setHud({ text, id: Date.now() });
    if (hudTimer.current) clearTimeout(hudTimer.current);
    hudTimer.current = setTimeout(() => setHud(null), 900);
  }, []);

  // ---------- persistence ----------
  const saveNow = useCallback((k: string) => {
    const d = durRef.current;
    const p = curRef.current;
    if (!d || !isFinite(d)) return;
    const done = (p / d) * 100 >= sRef.current.finishThreshold;
    db.videos.update(k, { position: p, duration: d, lastPlayed: Date.now(), finished: done }).catch(() => {});
  }, []);
  const flush = useCallback((k: string) => {
    if (pending.current > 0) {
      touchSession(k, pending.current).catch(() => {});
      pending.current = 0;
    }
  }, []);

  // ---------- load a video ----------
  useEffect(() => {
    let dead = false;
    const k = key;
    (async () => {
      setErr(false);
      setBuffering(true);
      setCur(0);
      setDur(0);
      curRef.current = 0;
      durRef.current = 0;
      finished.current = false;
      thumbTried.current = false;
      const r = await db.videos.get(k);
      if (!sources.has(k) && r?.uri) sources.set(k, { uri: r.uri, mediaId: r.mediaId });
      if (dead) return;
      setSrc(srcFor(k));
      startPos.current = sRef.current.autoResume && r && !r.finished && r.position > 5 ? Math.max(0, r.position - 2) : 0;
      setSpeed(r?.speed ?? sRef.current.defaultSpeed);
      setSubOffsetState(r?.subOffset ?? 0);
      const sub = await db.subs.where("videoKey").equals(k).first();
      if (dead) return;
      setSubRec(sub ?? null);
      rawRef.current = null;
      setEnc("auto");
      db.videos.update(k, { lastPlayed: Date.now(), playCount: (r?.playCount ?? 0) + 1 }).catch(() => {});
    })();
    return () => {
      dead = true;
      saveNow(k);
      flush(k);
    };
  }, [key, saveNow, flush]);

  // ---------- global enter/exit ----------
  useEffect(() => {
    ensureFonts();
    screen.immersive(true);
    if (sRef.current.keepAwake) screen.awake(true);
    const m = sRef.current.orientationMode;
    if (m !== "auto") {
      setOrient(m);
      screen.orientation(m);
    }
    const vis = () => document.hidden && (saveNow(keyRef.current), flush(keyRef.current));
    document.addEventListener("visibilitychange", vis);
    const ro = new ResizeObserver(() => boxRef.current && setBox({ w: boxRef.current.clientWidth, h: boxRef.current.clientHeight }));
    boxRef.current && ro.observe(boxRef.current);
    return () => {
      document.removeEventListener("visibilitychange", vis);
      ro.disconnect();
      screen.immersive(false);
      screen.awake(false);
      screen.orientation("auto");
      screen.brightness(-1);
    };
  }, [saveNow, flush]);

  useEffect(() => {
    if (vref.current) vref.current.playbackRate = speed;
  }, [speed, src]);

  // periodic tick while playing
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      pending.current += 1;
      ticks.current += 1;
      if (ticks.current % 3 === 0) saveNow(keyRef.current);
      if (pending.current >= 15) flush(keyRef.current);
      const d = durRef.current;
      if (!finished.current && d && (curRef.current / d) * 100 >= sRef.current.finishThreshold) {
        finished.current = true;
        db.videos.get(keyRef.current).then(async (r) => {
          if (r?.episodeId && sRef.current.autoMarkEpisode) {
            const ep = await db.episodes.get(r.episodeId);
            if (ep && !ep.watched) {
              await setEpisodeWatched(ep, true);
              toast(`فصل ${fa(ep.season)} • قسمت ${fa(ep.number)} دیده‌شده ثبت شد ✓`);
            }
          }
        });
      }
    }, 1000);
    return () => clearInterval(id);
  }, [playing, saveNow, flush]);

  // auto thumbnail
  useEffect(() => {
    if (cur > 3 && rec && !rec.thumb && !rec.mediaId && !thumbTried.current) {
      thumbTried.current = true;
      const f = frame(320);
      if (f) db.videos.update(rec.key, { thumb: f }).catch(() => {});
    }
  }, [cur, rec]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- controls visibility ----------
  const poke = useCallback(() => {
    setUi(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setUi(false), 3800);
  }, []);
  useEffect(() => {
    if (!playing || sheet) {
      if (hideTimer.current) clearTimeout(hideTimer.current);
      if (sheet) setUi(true);
    } else poke();
  }, [playing, sheet, poke]);

  // ---------- subtitle lines ----------
  const cues: Cue[] = subRec?.cues ?? [];
  useEffect(() => {
    const tick = () => {
      const v = vref.current;
      if (!v || !cues.length || !subOn) return setLines((p) => (p.length ? [] : p));
      const a = activeCues(cues, v.currentTime, subOffset).map((c) => c.t);
      setLines((p) => (p.length === a.length && p.every((x, i) => x === a[i]) ? p : a));
    };
    tick();
    if (!playing) return;
    const id = setInterval(tick, 90);
    return () => clearInterval(id);
  }, [cues, subOn, subOffset, playing, cur]);

  // ---------- helpers ----------
  function frame(w = 640): string | null {
    const v = vref.current;
    if (!v || !v.videoWidth) return null;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = Math.round((w * v.videoHeight) / v.videoWidth);
    try {
      c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
      return c.toDataURL("image/jpeg", 0.8);
    } catch {
      return null;
    }
  }
  const seekTo = (t: number) => {
    const v = vref.current;
    if (!v) return;
    v.currentTime = Math.max(0, Math.min(durRef.current || v.duration || 0, t));
    setCur(v.currentTime);
    curRef.current = v.currentTime;
  };
  const seekBy = (d: number) => seekTo((vref.current?.currentTime ?? 0) + d);
  const toggle = () => {
    const v = vref.current;
    if (!v) return;
    if (v.paused) v.play().catch(() => {});
    else v.pause();
  };
  const idx = q.indexOf(key);
  const go = (d: number, wrap = false) => {
    let n = idx + d;
    if (n < 0 || n >= q.length) {
      if (!wrap) return false;
      n = (n + q.length) % q.length;
    }
    setKey(q[n]);
    return true;
  };
  const setSubOffset = (v: number) => {
    setSubOffsetState(v);
    db.videos.update(keyRef.current, { subOffset: v }).catch(() => {});
  };

  const applyOrient = (m: string) => {
    setOrient(m);
    screen.orientation(m);
    showHud(ORIENTS.find((o) => o[0] === m)?.[1] ?? m);
  };

  // ---------- subtitle controller ----------
  const persistSub = async (name: string, cs: Cue[]) => {
    await db.subs.where("videoKey").equals(keyRef.current).delete();
    const rec2: SubRec = { videoKey: keyRef.current, name, cues: cs };
    rec2.id = (await db.subs.add(rec2)) as number;
    setSubRec(rec2);
  };
  const decodeApply = async (raw: { name: string; bytes: ArrayBuffer }, encId: string) => {
    const { text, enc: used } = decodeBytes(raw.bytes, encId);
    const cs = parseSubs(text);
    if (!cs.length) return toast("زیرنویس معتبری در فایل پیدا نشد");
    setEnc(encId === "auto" ? used : encId);
    await persistSub(raw.name, cs);
    setSubOn(true);
    toast(`${fa(cs.length)} خط زیرنویس بارگذاری شد`);
  };
  const ctl: SubCtl = {
    cues,
    name: subRec?.name ?? "",
    on: subOn,
    offset: subOffset,
    enc,
    hasRaw: !!rawRef.current,
    setOn: setSubOn,
    setOffset: setSubOffset,
    load: async () => {
      const f = await pickSubtitleFile();
      if (!f) return;
      rawRef.current = f;
      await decodeApply(f, "auto");
    },
    remove: async () => {
      await db.subs.where("videoKey").equals(keyRef.current).delete();
      setSubRec(null);
      rawRef.current = null;
    },
    reencode: (e) => rawRef.current && decodeApply(rawRef.current, e),
    setCues: (c) => subRec && persistSub(subRec.name, c),
  };

  // ---------- gestures ----------
  const onDown = (e: React.PointerEvent) => {
    const r = boxRef.current!.getBoundingClientRect();
    const x = e.clientX - r.left;
    const gg = g.current;
    gg.x0 = e.clientX;
    gg.y0 = e.clientY;
    gg.t0 = Date.now();
    gg.mode = "";
    gg.side = x < r.width / 3 ? "l" : x > (r.width * 2) / 3 ? "r" : "c";
    gg.val = 0;
    gg.seekTo = vref.current?.currentTime ?? 0;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    const gg = g.current;
    if (!gg.t0 || locked || !s.gestures) return;
    const dx = e.clientX - gg.x0;
    const dy = e.clientY - gg.y0;
    if (!gg.mode && Math.max(Math.abs(dx), Math.abs(dy)) > 16) {
      gg.mode = Math.abs(dx) > Math.abs(dy) ? "h" : "v";
      gg.val = gg.mode === "v" ? (gg.x0 < boxRef.current!.getBoundingClientRect().left + box.w / 2 ? bright.current : vref.current?.volume ?? 1) : 0;
    }
    if (gg.mode === "h") {
      const t = Math.max(0, Math.min(durRef.current, gg.seekTo + (dx / box.w) * 120));
      g.current.val = t;
      showHud(`${fmtTime(t)}  (${dx >= 0 ? "+" : "−"}${fmtTime(Math.abs(t - gg.seekTo))})`);
    } else if (gg.mode === "v") {
      const leftSide = gg.x0 < boxRef.current!.getBoundingClientRect().left + box.w / 2;
      const nv = Math.max(0, Math.min(1, gg.val - dy / (box.h * 0.8)));
      if (leftSide) {
        bright.current = Math.max(0.03, nv);
        if (isNative()) screen.brightness(bright.current);
        else setDim(1 - bright.current);
        showHud(`☀ ${fa(Math.round(nv * 100))}٪`);
      } else {
        if (vref.current) vref.current.volume = nv;
        showHud(`🔊 ${fa(Math.round(nv * 100))}٪`);
      }
    }
  };
  const onUp = () => {
    const gg = g.current;
    if (!gg.t0) return;
    const wasMode = gg.mode;
    gg.t0 = 0;
    if (wasMode === "h") return seekTo(gg.val);
    if (wasMode === "v") return;
    if (locked) return setUi((u) => !u);
    const now = Date.now();
    const dbl = now - gg.lastTap < 320 && (gg.lastSide === gg.side || gg.timer === null);
    if (dbl) {
      if (gg.timer) clearTimeout(gg.timer);
      gg.timer = null;
      gg.lastTap = now;
      gg.lastSide = gg.side;
      const sec = s.seekSeconds;
      if (gg.side === "c") {
        toggle();
        haptic("light");
      } else {
        seekBy(gg.side === "r" ? sec : -sec);
        haptic("light");
        setFlash((f) => ({ side: gg.side as "l" | "r", text: `${gg.side === "r" ? "+" : "−"}${fa(sec)}`, id: (f?.id ?? 0) + 1 }));
        setTimeout(() => setFlash(null), 600);
      }
      return;
    }
    gg.lastTap = now;
    gg.lastSide = gg.side;
    if (gg.timer) clearTimeout(gg.timer);
    gg.timer = setTimeout(() => {
      gg.timer = null;
      if (uiRef.current) setUi(false);
      else poke();
    }, 300);
  };

  const onEnded = () => {
    setPlaying(false);
    if (repeat === "one") {
      seekTo(0);
      vref.current?.play().catch(() => {});
      return;
    }
    const moved = go(1, repeat === "all");
    if (!moved) setUi(true);
  };

  // ---------- derived ----------
  const subScale = Math.min(box.w, (box.h * 16) / 9) / 560;
  const shown = scrub ?? cur;
  const title = rec?.displayName || baseName(rec?.name ?? "");
  const marks = useLiveQuery(() => db.bookmarks.where("videoKey").equals(key).toArray(), [key]);
  const qRecs = useLiveQuery(() => db.videos.bulkGet(q), [q]);
  const fitLabel = { contain: "متناسب با صفحه", cover: "پر کردن صفحه (برش)", fill: "کشیده" };
  const pctDur = dur ? (shown / dur) * 100 : 0;

  pokeHolder.fn = poke;

  return (
    <div ref={boxRef} className="player-root relative min-h-0 flex-1 select-none overflow-hidden bg-black text-white" style={{ touchAction: "none" }}>
      <video
        ref={vref}
        src={src}
        className="absolute inset-0 h-full w-full bg-black"
        style={{ objectFit: fit }}
        autoPlay
        playsInline
        preload="auto"
        onLoadedMetadata={(e) => {
          const v = e.currentTarget;
          durRef.current = v.duration;
          setDur(v.duration);
          v.playbackRate = speed;
          if (startPos.current > 0 && startPos.current < v.duration - 3) {
            v.currentTime = startPos.current;
            toast(`ادامه از ${fmtTime(startPos.current)}`);
          }
          startPos.current = 0;
          if (rec && !rec.duration) db.videos.update(rec.key, { duration: v.duration }).catch(() => {});
        }}
        onTimeUpdate={(e) => {
          const t = e.currentTarget.currentTime;
          curRef.current = t;
          setCur(t);
        }}
        onPlay={() => setPlaying(true)}
        onPause={() => {
          setPlaying(false);
          saveNow(keyRef.current);
          flush(keyRef.current);
        }}
        onWaiting={() => setBuffering(true)}
        onPlaying={() => setBuffering(false)}
        onCanPlay={() => setBuffering(false)}
        onEnded={onEnded}
        onError={() => {
          setErr(true);
          setBuffering(false);
        }}
      />
      {dim > 0 && <div className="pointer-events-none absolute inset-0 bg-black" style={{ opacity: dim * 0.85 }} />}

      {/* subtitles */}
      {lines.length > 0 && (
        <div className="pointer-events-none absolute inset-x-0 z-[5] flex flex-col items-center px-[6%]" style={{ bottom: `${ui && !locked ? Math.max(s.sub.bottom, 20) : s.sub.bottom}%`, transition: "bottom .25s var(--ease)" }}>
          <SubText lines={lines} style={s.sub} scale={subScale} />
        </div>
      )}

      {/* gesture layer */}
      <div className="absolute inset-0 z-10" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} />

      {/* double-tap flashes */}
      {flash && (
        <div key={flash.id} className={cn("pointer-events-none absolute inset-y-0 z-[11] grid w-[36%] place-items-center", flash.side === "l" ? "left-0" : "right-0")}>
          <div className="anim-pop flex flex-col items-center gap-1 rounded-full bg-white/20 px-6 py-5 backdrop-blur-sm">
            {flash.side === "l" ? <RotateCcw size={26} /> : <RotateCw size={26} />}
            <span className="text-sm font-black">{flash.text} ثانیه</span>
          </div>
        </div>
      )}
      {hud && (
        <div key={hud.id} className="pointer-events-none absolute inset-x-0 top-[18%] z-[12] flex justify-center">
          <div className="anim-pop rounded-2xl bg-black/65 px-5 py-2.5 text-[15px] font-bold backdrop-blur-sm" style={{ direction: "rtl" }}>{hud.text}</div>
        </div>
      )}
      {buffering && !err && src && (
        <div className="pointer-events-none absolute inset-0 z-[11] grid place-items-center">
          <div className="h-12 w-12 animate-spin rounded-full border-[3px] border-white/20 border-t-white" />
        </div>
      )}

      {(err || !src) && (
        <div className="absolute inset-0 z-[30] grid place-items-center bg-black/85 px-8 text-center" style={{ direction: "rtl" }}>
          <div>
            <AlertTriangle className="mx-auto mb-3 text-amber-400" size={40} />
            <h3 className="text-lg font-extrabold">{src ? "پخش این ویدیو ممکن نیست" : "فایل در دسترس نیست"}</h3>
            <p className="mx-auto mt-2 max-w-xs text-sm leading-6 text-white/65">
              {src ? "ممکن است فرمت یا کدک (مثل HEVC/MKV) توسط پلیر داخلی پشتیبانی نشود. می‌توانید با یک پلیر دیگر باز کنید." : "فایل جابه‌جا یا حذف شده؛ دوباره از بخش پلیر انتخابش کنید."}
            </p>
            <div className="mt-5 flex justify-center gap-2">
              {src && <button className="btn btn-primary" onClick={() => { const u = sources.get(key)?.uri ?? rec?.uri; u ? openExternalApp(u) : toast("مسیر فایل در دسترس نیست"); }}><ExternalLink size={17} /> پلیر دیگر</button>}
              <button className="btn btn-soft !bg-white/15 !text-white" onClick={() => nav.pop()}>بازگشت</button>
            </div>
          </div>
        </div>
      )}

      {/* locked */}
      {locked && (
        <div className={cn("pointer-events-none absolute inset-0 z-20 flex items-center justify-start px-5 transition-opacity duration-300", ui ? "opacity-100" : "opacity-0")}>
          <button className="pointer-events-auto press grid h-14 w-14 place-items-center rounded-full bg-white/20 backdrop-blur" onClick={() => { setLocked(false); poke(); }} aria-label="باز کردن قفل"><Lock size={24} /></button>
        </div>
      )}

      {/* controls */}
      {!locked && (
        <div className={cn("pointer-events-none absolute inset-0 z-20 flex flex-col justify-between transition-opacity duration-300", ui ? "opacity-100" : "opacity-0 [&_*]:!pointer-events-none")}>
          <div className="pointer-events-auto bg-gradient-to-b from-black/80 to-transparent pb-8 safe-top">
            <div className="flex items-center gap-1 px-2 pt-2">
              <Ctl label="بازگشت" onClick={() => nav.pop()}><ArrowLeft size={24} /></Ctl>
              <div className="min-w-0 flex-1 px-1">
                <p dir="auto" className="truncate text-start text-[15px] font-bold">{title}</p>
                {q.length > 1 && <p className="text-start text-[11px] text-white/60">{idx + 1} / {q.length}</p>}
              </div>
              <Ctl label="زیرنویس" active={subOn && cues.length > 0} onClick={() => setSheet("subs")}><Captions size={23} /></Ctl>
              <Ctl label="بیشتر" onClick={() => setSheet("more")}><MoreVertical size={22} /></Ctl>
            </div>
          </div>

          <div className="pointer-events-none flex items-center justify-center gap-5 sm:gap-8">
            <button className="pointer-events-auto press grid h-12 w-12 place-items-center rounded-full bg-black/35 disabled:opacity-30" disabled={q.length < 2} onClick={() => go(-1, true)} aria-label="قبلی"><SkipBack size={22} fill="#fff" /></button>
            <button className="pointer-events-auto press relative grid h-12 w-12 place-items-center rounded-full bg-black/35" onClick={() => { seekBy(-s.seekSeconds); poke(); }} aria-label="عقب"><RotateCcw size={26} /><span className="absolute text-[9px] font-black">{s.seekSeconds}</span></button>
            <button className="pointer-events-auto press grid h-[68px] w-[68px] place-items-center rounded-full bg-white/90 text-black shadow-xl" onClick={() => { haptic("medium"); toggle(); }} aria-label="پخش/توقف">
              {playing ? <Pause size={32} fill="#000" /> : <Play size={32} fill="#000" className="ms-1" />}
            </button>
            <button className="pointer-events-auto press relative grid h-12 w-12 place-items-center rounded-full bg-black/35" onClick={() => { seekBy(s.seekSeconds); poke(); }} aria-label="جلو"><RotateCw size={26} /><span className="absolute text-[9px] font-black">{s.seekSeconds}</span></button>
            <button className="pointer-events-auto press grid h-12 w-12 place-items-center rounded-full bg-black/35 disabled:opacity-30" disabled={q.length < 2} onClick={() => go(1, true)} aria-label="بعدی"><SkipForward size={22} fill="#fff" /></button>
          </div>

          <div className="pointer-events-auto bg-gradient-to-t from-black/85 to-transparent px-4 pb-3 pt-8 safe-bottom">
            <div className="flex items-center gap-3">
              <span className="w-12 text-center text-[12px] font-bold tabular-nums">{fmtTime(shown)}</span>
              <input
                type="range"
                min={0}
                max={dur || 1}
                step={0.1}
                value={Math.min(shown, dur || 1)}
                style={{ "--p": `${pctDur}%` } as React.CSSProperties}
                onPointerDown={() => setScrub(cur)}
                onChange={(e) => {
                  const t = Number(e.target.value);
                  if (scrub !== null) setScrub(t);
                  else seekTo(t);
                  poke();
                }}
                onPointerUp={() => {
                  if (scrub !== null) seekTo(scrub);
                  setScrub(null);
                }}
                onPointerCancel={() => setScrub(null)}
              />
              <span className="w-12 text-center text-[12px] font-bold tabular-nums text-white/70">{fmtTime(dur)}</span>
            </div>
            <div className="mt-1 flex items-center justify-between">
              <div className="flex items-center">
                <Ctl label="قفل لمس" onClick={() => { setLocked(true); setUi(false); showHud("صفحه قفل شد"); }}><LockOpen size={21} /></Ctl>
                <Ctl label="چرخش" onClick={() => setSheet("orient")}><ScreenShare size={21} /></Ctl>
                <Ctl label="اندازه تصویر" onClick={() => { const n = fit === "contain" ? "cover" : fit === "cover" ? "fill" : "contain"; setFit(n); showHud(fitLabel[n]); }}><Maximize size={21} /></Ctl>
              </div>
              <button className="press rounded-full bg-white/15 px-4 py-1.5 text-[13px] font-black tabular-nums" onClick={() => { setSheet("speed"); poke(); }}>{speed}x</button>
              <div className="flex items-center">
                <Ctl label="بوک‌مارک" onClick={() => setSheet("marks")}><Bookmark size={21} fill={marks?.length ? "#fff" : "none"} /></Ctl>
                <Ctl label="لیست" onClick={() => setSheet("queue")}><ListVideo size={22} /></Ctl>
                <Ctl label="تمام‌صفحه" onClick={() => { setImmersive(!immersive); screen.immersive(!immersive); }}>{immersive ? <Minimize2 size={21} /> : <Maximize2 size={21} />}</Ctl>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ---------- sheets ---------- */}
      <Sheet open={sheet === "speed"} onClose={() => setSheet(null)} title="سرعت پخش" z={80}>
        <div className="grid grid-cols-5 gap-2" dir="ltr">
          {SPEEDS.map((x) => (
            <button key={x} onClick={() => { setSpeed(x); db.videos.update(key, { speed: x }); setSheet(null); showHud(`سرعت ${x}x`); }} className={cn("press rounded-2xl py-3 text-sm font-black", speed === x ? "grad text-white" : "bg-surface2")}>{x}</button>
          ))}
        </div>
        <button className="btn btn-soft mt-3 w-full" onClick={() => { updateSettings({ defaultSpeed: speed }); toast(`سرعت پیش‌فرض ${speed}x شد`); }}>ذخیره به‌عنوان سرعت پیش‌فرض</button>
      </Sheet>

      <SubMenuSheet open={sheet === "subs"} onClose={() => setSheet(null)} ctl={ctl} onStyle={() => setSheet("style")} onEdit={() => setSheet("subEdit")} />
      <Sheet open={sheet === "style"} onClose={() => setSheet("subs")} title="استایل زیرنویس" z={85}><SubStyleEditor compact /></Sheet>
      <SubEditorSheet open={sheet === "subEdit"} onClose={() => setSheet("subs")} ctl={ctl} getTime={() => vref.current?.currentTime ?? 0} seek={seekTo} />

      <Sheet open={sheet === "orient"} onClose={() => setSheet(null)} title="چرخش صفحه" z={80}>
        <div className="space-y-2">
          {ORIENTS.map(([id, label]) => (
            <button key={id} onClick={() => { applyOrient(id); setSheet(null); }} className={cn("press flex w-full items-center justify-between rounded-2xl p-3.5 text-start font-semibold", orient === id ? "grad text-white" : "bg-surface2")}>
              {label}
            </button>
          ))}
          <button className="btn btn-soft w-full" onClick={() => { updateSettings({ orientationMode: orient === "portrait" ? "portrait" : orient === "auto" || orient === "locked" ? "auto" : "landscape" }); toast("به‌عنوان پیش‌فرض ذخیره شد"); }}>
            ذخیره به‌عنوان پیش‌فرض پلیر
          </button>
        </div>
      </Sheet>

      <Sheet open={sheet === "marks"} onClose={() => setSheet(null)} title="بوک‌مارک‌ها" z={80}>
        <div className="mb-3 grid grid-cols-2 gap-2">
          <button className="btn btn-primary" onClick={async () => { await db.bookmarks.add({ videoKey: key, time: vref.current?.currentTime ?? 0, label: "", createdAt: Date.now() }); toast("بوک‌مارک شد"); }}><Plus size={17} /> این لحظه</button>
          <button className="btn btn-soft" onClick={() => db.videos.update(key, { favorite: !rec?.favorite })}><Heart size={17} fill={rec?.favorite ? "#f43f5e" : "none"} color={rec?.favorite ? "#f43f5e" : "currentColor"} /> کل ویدیو</button>
        </div>
        <div className="space-y-2">
          {[...(marks ?? [])].sort((a, b) => a.time - b.time).map((m) => (
            <div key={m.id} className="flex items-center gap-2 rounded-2xl bg-surface2 p-2.5">
              <button className="press rounded-xl bg-surface px-3 py-2 text-sm font-black tabular-nums" dir="ltr" onClick={() => { seekTo(m.time); setSheet(null); }}>{fmtTime(m.time)}</button>
              <input className="input !bg-surface !py-2" placeholder="برچسب…" defaultValue={m.label} onBlur={(e) => db.bookmarks.update(m.id!, { label: e.target.value })} />
              <button className="press p-2 text-red-400" onClick={() => db.bookmarks.delete(m.id!)}><Trash2 size={17} /></button>
            </div>
          ))}
          {marks?.length === 0 && <p className="py-6 text-center text-sm text-muted">بوک‌مارکی برای این ویدیو نیست.</p>}
        </div>
      </Sheet>

      <Sheet open={sheet === "queue"} onClose={() => setSheet(null)} title="فایل‌های لیست پخش" z={80}>
        <div className="mb-3 grid grid-cols-2 gap-2">
          <button className="btn btn-soft" disabled={!rec?.folder} onClick={() => { if (rec?.folder) nav.openFolder(rec.folder); }}><FolderOpen size={17} /> رفتن به پوشه</button>
          <button className="btn btn-soft" onClick={async () => { const ks = await pickVideos(); if (ks.length) { setQ((o) => [...o, ...ks.filter((k) => !o.includes(k))]); setKey(ks[0]); setSheet(null); } }}><Plus size={17} /> فایل دیگر</button>
        </div>
        <div className="space-y-1.5">
          {q.map((k, i) => {
            const r = qRecs?.[i];
            return (
              <button key={k} onClick={() => { setKey(k); setSheet(null); }} className={cn("press flex w-full items-center gap-3 rounded-2xl p-3 text-start", k === key ? "grad text-white" : "bg-surface2")}>
                <span className="w-6 text-center text-xs font-black opacity-70">{fa(i + 1)}</span>
                <span dir="auto" className="flex-1 truncate text-start text-sm font-semibold">{r?.displayName || baseName(r?.name ?? k.split("|")[0])}</span>
                {r?.finished && <span className="text-xs">✓</span>}
              </button>
            );
          })}
        </div>
      </Sheet>

      <Sheet open={sheet === "more"} onClose={() => setSheet(null)} title="گزینه‌ها" z={80}>
        <div className="grid grid-cols-2 gap-2">
          <button className="btn btn-soft" onClick={() => setSheet("info")}><Info size={17} /> اطلاعات و ویرایش</button>
          <button className="btn btn-soft" onClick={() => setRepeat(repeat === "off" ? "all" : repeat === "all" ? "one" : "off")}>
            {repeat === "one" ? <Repeat1 size={17} /> : <Repeat size={17} />} تکرار: {repeat === "off" ? "خاموش" : repeat === "all" ? "همه" : "یک‌فایل"}
          </button>
          <button className="btn btn-soft" onClick={() => { const f = frame(); if (!f) return toast("فریم در دسترس نیست"); db.videos.update(key, { thumb: f }); toast("فریم فعلی تامبنیل شد"); setSheet(null); }}><ImageIcon size={17} /> فریم → تامبنیل</button>
          <button className="btn btn-soft" disabled={!rec?.folder} onClick={() => rec?.folder && nav.openFolder(rec.folder)}><FolderOpen size={17} /> پوشه فایل</button>
          <button className="btn btn-soft" onClick={() => { const u = sources.get(key)?.uri ?? rec?.uri; if (u) { vref.current?.pause(); openExternalApp(u); } else toast("این فایل مسیر قابل اشتراک ندارد"); }}><ExternalLink size={17} /> پلیر دیگر</button>
          <button className="btn btn-soft" onClick={() => nav.push({ name: "settings" })}><Settings size={17} /> تنظیمات پلیر</button>
        </div>
        <div className="mt-3 flex items-center gap-3 rounded-2xl bg-surface2 p-3.5 text-sm text-muted">
          <Sun size={16} /> کشیدن عمودی سمت چپ = روشنایی <Volume2 size={16} className="ms-2" /> سمت راست = صدا
        </div>
      </Sheet>

      {sheet === "info" && (
        <VideoInfoSheet open onClose={() => setSheet(null)} vkey={key} currentFrame={() => frame()} z={85} onRemoved={() => nav.pop()} />
      )}
    </div>
  );
}

export { ML };
