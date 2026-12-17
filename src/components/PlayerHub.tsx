"use client";
import { useLiveQuery } from "dexie-react-hooks";
import { Check, ChevronLeft, FolderOpen, Folder, Heart, History, ImageIcon, ListVideo, MoreVertical, Play, Plus, RefreshCw, Search, Trash2, Video, ShieldAlert } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { db, videoKey, type Playlist, type VideoRec } from "@/lib/db";
import { nav, toast, confirmDialog, useNav } from "@/lib/nav";
import { ML, fetchImages, haptic, hasSource, imageStore, isNative, pickVideos, pickWeb, playKeys, scanLibrary, sources, useLibrary } from "@/lib/native";
import { baseName, cn, fa, fmtBytes, fmtTime, relTime } from "@/lib/utils";
import { Chip, Empty, IconBtn, Progress, ScreenHeader, Sheet } from "./ui";
import VideoThumb from "./VideoThumb";
import { VideoInfoSheet } from "./VideoSheets";

interface Item {
  key: string;
  name: string;
  size: number;
  duration: number;
  folder: string;
  uri?: string;
  mediaId?: number;
  added: number;
  rec?: VideoRec;
}

const TABS = [
  { id: "all", label: "همه ویدیوها", icon: Video },
  { id: "folders", label: "پوشه‌ها", icon: Folder },
  { id: "history", label: "تاریخچه", icon: History },
  { id: "fav", label: "بوک‌مارک", icon: Heart },
  { id: "lists", label: "پلی‌لیست", icon: ListVideo },
  { id: "images", label: "تصاویر", icon: ImageIcon },
];

function useLimit(total: number, step = 50) {
  const [n, setN] = useState(step);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => setN(step), [total, step]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver((e) => e[0].isIntersecting && setN((x) => x + step), { rootMargin: "400px" });
    io.observe(el);
    return () => io.disconnect();
  }, [n, step, total]);
  return { n, ref, more: n < total };
}

function VideoRow({ it, i, onPlay, onMore }: { it: Item; i: number; onPlay: () => void; onMore: () => void }) {
  const r = it.rec;
  const dur = it.duration || r?.duration || 0;
  const pct = r && dur ? (r.finished ? 100 : (r.position / dur) * 100) : 0;
  return (
    <div className="anim-up cv flex items-center gap-3" style={{ "--i": i } as React.CSSProperties}>
      <button onClick={onPlay} className="press flex min-w-0 flex-1 items-center gap-3 text-start">
        <VideoThumb thumb={r?.thumb} mediaId={it.mediaId} uri={it.uri} className="aspect-video w-[118px] shrink-0 rounded-xl">
          {dur > 0 && <span dir="ltr" className="absolute bottom-1 start-1 rounded-md bg-black/70 px-1.5 text-[10px] font-bold text-white">{fmtTime(dur)}</span>}
          {r?.finished && <span className="absolute end-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-emerald-500 text-white"><Check size={12} /></span>}
          {pct > 0 && <div className="absolute inset-x-0 bottom-0"><Progress value={pct} className="h-[3px] rounded-none bg-black/40" /></div>}
        </VideoThumb>
        <div className="min-w-0 flex-1">
          <p dir="auto" className="line-clamp-2 text-start text-[13.5px] font-bold leading-5">{r?.displayName || baseName(it.name)}</p>
          <p className="mt-1 truncate text-[11px] text-muted">
            {fmtBytes(it.size)}
            {r && r.position > 5 && !r.finished ? ` • ادامه از ${fmtTime(r.position)}` : ""}
          </p>
          {r && r.lastPlayed > 0 && <p className="text-[11px] text-muted">{relTime(r.lastPlayed)}</p>}
        </div>
      </button>
      <IconBtn className="!bg-transparent !text-muted" onClick={onMore} label="بیشتر"><MoreVertical size={18} /></IconBtn>
    </div>
  );
}

export default function PlayerHub() {
  const n = useNav();
  const tab = n.playerTab;
  const folder = n.folder;
  const lib = useLibrary();
  const recs = useLiveQuery(() => db.videos.toArray(), []);
  const lists = useLiveQuery(() => db.playlists.toArray(), []);
  const [q, setQ] = useState("");
  const [info, setInfo] = useState<string | null>(null);
  const [openList, setOpenList] = useState<number | null>(null);
  const [newPl, setNewPl] = useState(false);
  const [plName, setPlName] = useState("");
  const [images, setImages] = useState<typeof imageStore.items>(imageStore.items);
  const [imgBusy, setImgBusy] = useState(false);

  const recMap = useMemo(() => new Map((recs ?? []).map((r) => [r.key, r])), [recs]);

  const items = useMemo(() => {
    const m = new Map<string, Item>();
    for (const l of lib.items) {
      const key = videoKey(l.name, l.size);
      m.set(key, { key, name: l.name, size: l.size, duration: l.duration ?? 0, folder: l.folder, uri: l.uri, mediaId: l.id, added: l.added * 1000, rec: recMap.get(key) });
    }
    for (const r of recs ?? []) {
      if (m.has(r.key)) continue;
      if (r.uri || sources.has(r.key)) m.set(r.key, { key: r.key, name: r.name, size: r.size, duration: r.duration, folder: r.folder || "فایل‌های انتخابی", uri: r.uri, mediaId: r.mediaId, added: r.added, rec: r });
    }
    return [...m.values()];
  }, [lib.items, recs, recMap]);

  const itemMap = useMemo(() => new Map(items.map((i) => [i.key, i])), [items]);

  const play = async (it: Item, queue: Item[]) => {
    haptic("light");
    const rec = recMap.get(it.key);
    if (!sources.has(it.key) && !(it.uri || rec?.uri)) {
      toast("فایل در دسترس نیست؛ دوباره انتخابش کنید");
      const keys = await pickVideos();
      if (keys.includes(it.key)) playKeys(it.key, [it.key]);
      return;
    }
    for (const x of queue) if (x.uri && !sources.has(x.key)) sources.set(x.key, { uri: x.uri, mediaId: x.mediaId });
    if (!sources.has(it.key) && (it.uri || rec?.uri)) sources.set(it.key, { uri: it.uri || rec?.uri });
    const exists = await db.videos.get(it.key);
    if (!exists) await db.videos.put({ key: it.key, name: it.name, uri: it.uri, mediaId: it.mediaId, size: it.size, duration: it.duration, position: 0, lastPlayed: 0, added: it.added, folder: it.folder, favorite: false, finished: false, playCount: 0 });
    playKeys(it.key, queue.map((x) => x.key));
  };

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    const base = (list: Item[]) => (s ? list.filter((i) => (i.rec?.displayName ?? i.name).toLowerCase().includes(s)) : list);
    if (tab === "all") return base(items);
    if (tab === "folders" && folder) return base(items.filter((i) => i.folder === folder));
    if (tab === "history")
      return base(
        [...(recs ?? [])]
          .filter((r) => r.lastPlayed > 0)
          .sort((a, b) => b.lastPlayed - a.lastPlayed)
          .map((r) => itemMap.get(r.key) ?? { key: r.key, name: r.name, size: r.size, duration: r.duration, folder: r.folder, uri: r.uri, mediaId: r.mediaId, added: r.added, rec: r }),
      );
    if (tab === "fav") return base(items.filter((i) => i.rec?.favorite));
    return [];
  }, [items, tab, folder, q, recs, itemMap]);

  const folders = useMemo(() => {
    const m = new Map<string, Item[]>();
    for (const i of items) m.set(i.folder, [...(m.get(i.folder) ?? []), i]);
    return [...m.entries()].sort((a, b) => b[1].length - a[1].length);
  }, [items]);

  const lim = useLimit(filtered.length);

  const loadImages = async () => {
    setImgBusy(true);
    try {
      if (isNative()) {
        const r = await fetchImages();
        imageStore.items = r.map((x) => ({ id: x.id, uri: x.uri, name: x.name }));
      } else {
        const files = await pickWeb("image/*", true);
        imageStore.items = [...imageStore.items, ...files.map((f) => ({ uri: URL.createObjectURL(f), name: f.name, web: true }))];
      }
      setImages([...imageStore.items]);
    } catch {
      toast("دسترسی به تصاویر داده نشد");
    }
    setImgBusy(false);
  };

  const plOpen = lists?.find((l) => l.id === openList);
  const showSearch = tab === "all" || tab === "history" || tab === "fav" || (tab === "folders" && folder);
  const title = tab === "folders" && folder ? folder.split("/").filter(Boolean).pop() || folder : "پلیر";

  return (
    <div className="flex h-full flex-col">
      <ScreenHeader
        title={title ?? "پلیر"}
        sub={tab === "folders" && folder ? folder : `${fa(items.length)} ویدیو`}
        onBack={tab === "folders" && folder ? () => nav.setFolder(null) : undefined}
        right={
          <>
            {isNative() && (
              <IconBtn onClick={() => scanLibrary(true)} label="بروزرسانی"><RefreshCw size={18} className={lib.status === "loading" ? "animate-spin" : ""} /></IconBtn>
            )}
            <IconBtn
              active
              onClick={async () => {
                const keys = await pickVideos();
                if (keys.length) toast(`${fa(keys.length)} فایل اضافه شد`);
                if (keys.length === 1) {
                  const r = await db.videos.get(keys[0]);
                  if (r) playKeys(keys[0], keys);
                }
              }}
              label="انتخاب فایل"
            >
              <FolderOpen size={20} />
            </IconBtn>
          </>
        }
      />
      <div className="scroll flex shrink-0 gap-2 px-4 pb-2">
        {TABS.map((t) => (
          <Chip key={t.id} active={tab === t.id} onClick={() => { nav.setPlayerTab(t.id); if (t.id !== "folders") nav.setFolder(null); setOpenList(null); }}>
            <span className="flex items-center gap-1.5"><t.icon size={14} />{t.label}</span>
          </Chip>
        ))}
      </div>
      {showSearch && (
        <div className="relative px-4 pb-2">
          <Search size={17} className="pointer-events-none absolute start-7 top-1/2 -translate-y-[60%] text-muted" />
          <input className="input !py-2.5 ps-10" placeholder="جستجوی ویدیو…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      )}

      <div className="scroll min-h-0 flex-1 px-4 pb-6">
        {(tab === "all" || (tab === "folders" && !folder)) && isNative() && lib.status === "denied" && (
          <div className="card anim-up mb-3 flex items-center gap-3 p-4">
            <ShieldAlert className="shrink-0 text-amber-400" />
            <p className="flex-1 text-[13px] leading-6">برای نمایش ویدیوهای گوشی، دسترسی به رسانه لازم است.</p>
            <div className="flex shrink-0 flex-col gap-1"><button className="btn btn-primary !px-4 !py-2 text-[13px]" onClick={() => scanLibrary(true)}>اجازه</button><button className="text-[11px] text-muted" onClick={() => ML.openDefaultSettings().catch(() => {})}>تنظیمات مجوز</button></div>
          </div>
        )}

        {(tab === "all" || tab === "history" || tab === "fav" || (tab === "folders" && folder)) && (
          <>
            {filtered.length === 0 ? (
              <Empty
                icon={tab === "history" ? <History size={32} /> : tab === "fav" ? <Heart size={32} /> : <Video size={32} />}
                title={tab === "history" ? "تاریخچه‌ای نیست" : tab === "fav" ? "بوک‌مارکی ندارید" : "ویدیویی پیدا نشد"}
                desc={tab === "all" ? (isNative() ? "اجازه دسترسی بدهید یا با دکمه پوشه، فایل انتخاب کنید." : "با دکمه‌ی پوشه یک ویدیو انتخاب کنید.") : "ویدیوهایی که پخش کنید اینجا با محل توقف نمایش داده می‌شوند."}
              />
            ) : (
              <div className="space-y-3">
                {filtered.slice(0, lim.n).map((it, i) => (
                  <VideoRow key={it.key} it={it} i={i} onPlay={() => play(it, filtered)} onMore={() => setInfo(it.key)} />
                ))}
                {lim.more && <div ref={lim.ref} className="h-10" />}
              </div>
            )}
          </>
        )}

        {tab === "folders" && !folder && (
          folders.length === 0 ? (
            <Empty icon={<Folder size={32} />} title="پوشه‌ای نیست" desc="پس از اجازه دسترسی، پوشه‌های ویدیو اینجا نمایش داده می‌شوند." />
          ) : (
            <div className="space-y-2.5">
              {folders.map(([f, list], i) => (
                <button key={f} onClick={() => nav.setFolder(f)} className="press card anim-up cv flex w-full items-center gap-3 p-3 text-start" style={{ "--i": i } as React.CSSProperties}>
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-accent/15 text-accent"><Folder size={21} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-bold">{f.split("/").filter(Boolean).pop() || f}</span>
                    <span dir="ltr" className="block truncate text-start text-[11px] text-muted">{f}</span>
                  </span>
                  <span className="text-xs font-bold text-muted">{fa(list.length)}</span>
                  <ChevronLeft size={16} className="text-muted" />
                </button>
              ))}
            </div>
          )
        )}

        {tab === "lists" && !plOpen && (
          <>
            <button className="btn btn-soft mb-3 w-full" onClick={() => setNewPl(true)}><Plus size={18} /> پلی‌لیست جدید</button>
            {lists?.length === 0 && <Empty icon={<ListVideo size={32} />} title="پلی‌لیستی ندارید" desc="از منوی ⋮ هر ویدیو می‌توانید آن را به پلی‌لیست اضافه کنید." />}
            <div className="space-y-2.5">
              {lists?.map((l: Playlist, i) => (
                <button key={l.id} onClick={() => setOpenList(l.id!)} className="press card anim-up flex w-full items-center gap-3 p-3.5 text-start" style={{ "--i": i } as React.CSSProperties}>
                  <span className="grad grid h-11 w-11 place-items-center rounded-2xl text-white"><ListVideo size={20} /></span>
                  <span className="flex-1"><span className="block font-bold">{l.name}</span><span className="text-xs text-muted">{fa(l.keys.length)} ویدیو</span></span>
                  <ChevronLeft size={16} className="text-muted" />
                </button>
              ))}
            </div>
          </>
        )}
        {tab === "lists" && plOpen && (
          <div>
            <div className="mb-3 flex items-center gap-2">
              <button className="press grid h-9 w-9 place-items-center rounded-full bg-surface" onClick={() => setOpenList(null)}><ChevronLeft size={18} className="rotate-180" /></button>
              <h3 className="flex-1 truncate text-lg font-extrabold">{plOpen.name}</h3>
              <button
                className="btn btn-primary !px-4 !py-2 text-[13px]"
                disabled={!plOpen.keys.length}
                onClick={() => {
                  const q2 = plOpen.keys.map((k) => itemMap.get(k)).filter(Boolean) as Item[];
                  if (q2[0]) play(q2[0], q2);
                  else toast("فایل‌ها در دسترس نیستند");
                }}
              >
                <Play size={15} fill="#fff" /> پخش
              </button>
              <IconBtn
                className="!text-red-400"
                onClick={async () => {
                  if (await confirmDialog({ title: "حذف پلی‌لیست؟", ok: "حذف", danger: true })) {
                    await db.playlists.delete(plOpen.id!);
                    setOpenList(null);
                  }
                }}
                label="حذف"
              >
                <Trash2 size={17} />
              </IconBtn>
            </div>
            <div className="space-y-3">
              {plOpen.keys.map((k, i) => {
                const it = itemMap.get(k);
                if (!it) return null;
                const q2 = plOpen.keys.map((x) => itemMap.get(x)).filter(Boolean) as Item[];
                return (
                  <div key={k} className="flex items-center gap-1">
                    <div className="min-w-0 flex-1"><VideoRow it={it} i={i} onPlay={() => play(it, q2)} onMore={() => setInfo(k)} /></div>
                    <IconBtn className="!bg-transparent !text-muted" onClick={() => db.playlists.update(plOpen.id!, { keys: plOpen.keys.filter((x) => x !== k) })} label="حذف"><Trash2 size={16} /></IconBtn>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === "images" && (
          <>
            {images.length === 0 ? (
              <Empty icon={<ImageIcon size={32} />} title="گالری تصاویر" desc={isNative() ? "تصاویر گوشی را اینجا ببینید." : "تصاویری انتخاب کنید."} action={<button className="btn btn-primary" onClick={loadImages} disabled={imgBusy}>{isNative() ? "نمایش تصاویر" : "انتخاب تصویر"}</button>} />
            ) : (
              <>
                <div className="mb-3 flex justify-end"><button className="btn btn-soft !py-1.5 text-xs" onClick={loadImages}><RefreshCw size={14} /> بروزرسانی</button></div>
                <div className="grid grid-cols-3 gap-1.5">
                  {images.slice(0, 300).map((im, i) => (
                    <button key={im.uri} onClick={() => nav.push({ name: "images", index: i })} className="press">
                      <VideoThumb type="image" mediaId={im.id} uri={im.uri} thumb={im.web ? im.uri : undefined} className="aspect-square rounded-xl" />
                    </button>
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </div>

      <Sheet open={newPl} onClose={() => setNewPl(false)} title="پلی‌لیست جدید">
        <input className="input mb-3" autoFocus placeholder="نام پلی‌لیست" value={plName} onChange={(e) => setPlName(e.target.value)} />
        <button
          className="btn btn-primary w-full"
          onClick={async () => {
            if (!plName.trim()) return;
            await db.playlists.add({ name: plName.trim(), keys: [], createdAt: Date.now() });
            setPlName("");
            setNewPl(false);
          }}
        >
          ساخت
        </button>
      </Sheet>
      {info && <VideoInfoSheet open onClose={() => setInfo(null)} vkey={info} />}
    </div>
  );
}
