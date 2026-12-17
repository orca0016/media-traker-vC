"use client";
import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import { useSyncExternalStore } from "react";
import { db, videoKey, type VideoRec } from "./db";
import { getSettings } from "./settings";
import { nav, toast } from "./nav";

export const isNative = () => typeof window !== "undefined" && Capacitor.isNativePlatform();

export interface PickedFile {
  uri: string;
  name: string;
  size: number;
}
export interface MediaItem {
  id: number;
  uri: string;
  name: string;
  size: number;
  added: number;
  folder: string;
  duration?: number;
}

interface MediaLibraryPlugin {
  checkAccess(o: { type: string }): Promise<{ granted: boolean }>;
  getMedia(o: { type: "video" | "image" }): Promise<{ items: MediaItem[] }>;
  getThumbnail(o: { uri: string; id: number; type: string; width?: number; height?: number }): Promise<{ data: string }>;
  getInfo(o: { uri: string }): Promise<{ name: string; size: number }>;
  pickFiles(o: { mimeTypes?: string[]; multiple?: boolean }): Promise<{ files: PickedFile[] }>;
  setOrientation(o: { mode: string }): Promise<void>;
  setImmersive(o: { enabled: boolean }): Promise<void>;
  keepAwake(o: { enabled: boolean }): Promise<void>;
  setBrightness(o: { value: number }): Promise<void>;
  openExternal(o: { uri: string; mime?: string; title?: string }): Promise<void>;
  openDefaultSettings(): Promise<void>;
  consumeLaunch(): Promise<{ uri?: string; mime?: string }>;
  addListener(ev: "videoIntent", cb: () => void): Promise<PluginListenerHandle>;
}

export const ML = registerPlugin<MediaLibraryPlugin>("MediaLibrary");

// ---------- playback sources (in-memory) ----------
export interface Source {
  uri?: string;
  file?: File;
  mediaId?: number;
}
export const sources = new Map<string, Source>();
const objectUrls = new Map<string, string>();

export function srcFor(key: string): string | undefined {
  const s = sources.get(key);
  if (s?.file) {
    let u = objectUrls.get(key);
    if (!u) {
      u = URL.createObjectURL(s.file);
      objectUrls.set(key, u);
    }
    return u;
  }
  const uri = s?.uri;
  if (!uri) return undefined;
  return isNative() ? Capacitor.convertFileSrc(uri) : uri;
}

export function hasSource(key: string, rec?: VideoRec) {
  return sources.has(key) || !!rec?.uri;
}

// ---------- web file picking fallback ----------
export function pickWeb(accept: string, multiple: boolean): Promise<File[]> {
  return new Promise((resolve) => {
    const i = document.createElement("input");
    i.type = "file";
    i.accept = accept;
    i.multiple = multiple;
    i.style.display = "none";
    document.body.appendChild(i);
    let done = false;
    const finish = (f: File[]) => {
      if (done) return;
      done = true;
      i.remove();
      resolve(f);
    };
    i.onchange = () => finish(Array.from(i.files || []));
    i.addEventListener("cancel", () => finish([]));
    i.click();
  });
}

export async function pickImage(): Promise<File | null> {
  const f = await pickWeb("image/*", false);
  return f[0] ?? null;
}

export async function pickSubtitleFile(): Promise<{ name: string; bytes: ArrayBuffer } | null> {
  if (isNative()) {
    const r = await ML.pickFiles({ mimeTypes: ["*/*"], multiple: false });
    const f = r.files[0];
    if (!f) return null;
    const bytes = await (await fetch(Capacitor.convertFileSrc(f.uri))).arrayBuffer();
    return { name: f.name, bytes };
  }
  const f = (await pickWeb(".srt,.vtt,.ass,.ssa,text/plain", false))[0];
  return f ? { name: f.name, bytes: await f.arrayBuffer() } : null;
}

// ---------- video records ----------
export async function ensureRec(p: { name: string; size: number; uri?: string; mediaId?: number; duration?: number; folder?: string; added?: number }): Promise<VideoRec> {
  const key = videoKey(p.name, p.size);
  const cur = await db.videos.get(key);
  if (cur) {
    const patch: Partial<VideoRec> = {};
    if (p.uri && cur.uri !== p.uri) patch.uri = p.uri;
    if (p.mediaId && cur.mediaId !== p.mediaId) patch.mediaId = p.mediaId;
    if (p.duration && !cur.duration) patch.duration = p.duration;
    if (Object.keys(patch).length) await db.videos.update(key, patch);
    return { ...cur, ...patch };
  }
  const rec: VideoRec = {
    key,
    name: p.name,
    uri: p.uri,
    mediaId: p.mediaId,
    size: p.size,
    duration: p.duration ?? 0,
    position: 0,
    lastPlayed: 0,
    added: p.added ? p.added * 1000 : Date.now(),
    folder: p.folder ?? "",
    favorite: false,
    finished: false,
    playCount: 0,
  };
  await db.videos.put(rec);
  return rec;
}

export async function pickVideos(): Promise<string[]> {
  const keys: string[] = [];
  if (isNative()) {
    const r = await ML.pickFiles({ mimeTypes: ["video/*", "application/x-matroska"], multiple: true });
    for (const f of r.files) {
      const rec = await ensureRec({ name: f.name, size: f.size, uri: f.uri });
      sources.set(rec.key, { uri: f.uri });
      keys.push(rec.key);
    }
  } else {
    const files = await pickWeb("video/*,.mkv", true);
    for (const f of files) {
      const rec = await ensureRec({ name: f.name, size: f.size });
      sources.set(rec.key, { file: f });
      keys.push(rec.key);
    }
  }
  return keys;
}

// ---------- library store (MediaStore scan) ----------
interface LibState {
  status: "idle" | "loading" | "ready" | "denied" | "unsupported";
  items: MediaItem[];
}
let lib: LibState = { status: "idle", items: [] };
const libListeners = new Set<() => void>();
const setLib = (s: LibState) => {
  lib = s;
  libListeners.forEach((l) => l());
};
export const useLibrary = () =>
  useSyncExternalStore(
    (cb) => {
      libListeners.add(cb);
      return () => libListeners.delete(cb);
    },
    () => lib,
    () => lib,
  );

export async function scanLibrary(ask = true) {
  if (!isNative()) {
    setLib({ status: "unsupported", items: [] });
    return;
  }
  if (!ask) {
    try {
      const a = await ML.checkAccess({ type: "video" });
      if (!a.granted) {
        setLib({ status: "denied", items: [] });
        return;
      }
    } catch {}
  }
  setLib({ ...lib, status: "loading" });
  try {
    const r = await ML.getMedia({ type: "video" });
    for (const it of r.items) {
      sources.set(videoKey(it.name, it.size), { uri: it.uri, mediaId: it.id });
    }
    setLib({ status: "ready", items: r.items });
  } catch {
    setLib({ status: "denied", items: [] });
    if (ask) toast("دسترسی رسانه داده نشد. در صورت نمایش‌ندادن پنجره، مجوز را از تنظیمات برنامه فعال کنید.");
  }
}

export async function fetchImages(): Promise<MediaItem[]> {
  if (!isNative()) return [];
  const r = await ML.getMedia({ type: "image" });
  return r.items;
}

// ---------- thumbnails (lazy, throttled) ----------
const thumbCache = new Map<string, string>();
let active = 0;
const queue: (() => void)[] = [];
function pump() {
  while (active < 3 && queue.length) {
    active++;
    queue.shift()!();
  }
}
export function getNativeThumb(uri: string, id: number, type: "video" | "image", w = 320, h = 180): Promise<string> {
  const k = `${type}:${id}:${w}`;
  const hit = thumbCache.get(k);
  if (hit) return Promise.resolve(hit);
  return new Promise((resolve, reject) => {
    queue.push(() => {
      ML.getThumbnail({ uri, id, type, width: w, height: h })
        .then((r) => {
          thumbCache.set(k, r.data);
          resolve(r.data);
        })
        .catch(reject)
        .finally(() => {
          active--;
          pump();
        });
    });
    pump();
  });
}

// ---------- opening videos ----------
export async function playKeys(key: string, queueKeys: string[]) {
  nav.push({ name: "player", key, queue: queueKeys.length ? queueKeys : [key] });
}

export async function openExternalApp(uri: string) {
  try {
    await ML.openExternal({ uri, mime: "video/*", title: "باز کردن با…" });
  } catch {
    toast("برنامه‌ای برای باز کردن پیدا نشد");
  }
}

export async function handleLaunchUri(uri: string) {
  if (!getSettings().externalUsesInternal) {
    await openExternalApp(uri);
    return;
  }
  let name = decodeURIComponent(uri.split("/").pop() || "video");
  let size = 0;
  try {
    const info = await ML.getInfo({ uri });
    name = info.name;
    size = info.size;
  } catch {}
  const rec = await ensureRec({ name, size, uri });
  sources.set(rec.key, { uri });
  nav.setTab("player");
  nav.push({ name: "player", key: rec.key, queue: [rec.key] });
}

// ---------- screen helpers ----------
export const screen = {
  orientation: (mode: string) => (isNative() ? ML.setOrientation({ mode }).catch(() => {}) : Promise.resolve()),
  immersive: (enabled: boolean) => (isNative() ? ML.setImmersive({ enabled }).catch(() => {}) : Promise.resolve()),
  awake: (enabled: boolean) => (isNative() ? ML.keepAwake({ enabled }).catch(() => {}) : Promise.resolve()),
  brightness: (value: number) => (isNative() ? ML.setBrightness({ value }).catch(() => {}) : Promise.resolve()),
};

export async function haptic(kind: "light" | "medium" = "light") {
  if (!isNative() || !getSettings().haptics) return;
  try {
    const { Haptics, ImpactStyle } = await import("@capacitor/haptics");
    await Haptics.impact({ style: kind === "light" ? ImpactStyle.Light : ImpactStyle.Medium });
  } catch {}
}

// ---------- image gallery store (shared with ImageViewer) ----------
export interface GalleryImage {
  id?: number;
  uri: string;
  name: string;
  web?: boolean;
}
export const imageStore: { items: GalleryImage[] } = { items: [] };
export function imageSrc(i: GalleryImage) {
  return i.web || !isNative() ? i.uri : Capacitor.convertFileSrc(i.uri);
}
