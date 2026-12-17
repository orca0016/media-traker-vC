"use client";
import { Capacitor } from "@capacitor/core";
import { db } from "./db";
import { getSettings, replaceSettings, updateSettings } from "./settings";

const TABLES = ["titles", "episodes", "links", "videos", "subs", "playlists", "bookmarks", "sessions"] as const;

function blobToB64(b: Blob): Promise<string> {
  return new Promise((res) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.readAsDataURL(b);
  });
}

export async function buildBackup(): Promise<string> {
  const data: Record<string, unknown> = {};
  for (const t of TABLES) data[t] = await db.table(t).toArray();
  const fonts = await db.fonts.toArray();
  data.fonts = await Promise.all(fonts.map(async (f) => ({ name: f.name, data: await blobToB64(f.data) })));
  return JSON.stringify({ app: "watchbox", version: 1, exportedAt: Date.now(), settings: getSettings(), data });
}

export async function saveText(filename: string, text: string, mime = "application/json") {
  if (Capacitor.isNativePlatform()) {
    const { Filesystem, Directory, Encoding } = await import("@capacitor/filesystem");
    const { Share } = await import("@capacitor/share");
    const w = await Filesystem.writeFile({ path: filename, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
    await Share.share({ title: filename, files: [w.uri], dialogTitle: "ذخیره / اشتراک‌گذاری" });
    return;
  }
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export async function exportBackup() {
  const json = await buildBackup();
  const d = new Date();
  const name = `watchbox-backup-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}.json`;
  await saveText(name, json);
  updateSettings({ lastBackup: Date.now() });
}

async function b64ToBlob(u: string): Promise<Blob> {
  return await (await fetch(u)).blob();
}

/** mode "replace" wipes everything first; "merge" appends with re-mapped ids. */
export async function importBackup(json: string, mode: "replace" | "merge"): Promise<{ titles: number; videos: number }> {
  const obj = JSON.parse(json);
  if (obj.app !== "watchbox" || !obj.data) throw new Error("فایل پشتیبان معتبر نیست");
  const d = obj.data as Record<string, any[]>;
  const fonts = await Promise.all((d.fonts || []).map(async (f: any) => ({ name: f.name, data: await b64ToBlob(f.data) })));

  await db.transaction("rw", db.tables, async () => {
    if (mode === "replace") {
      for (const t of db.tables) await t.clear();
      for (const t of TABLES) if (d[t]?.length) await db.table(t).bulkPut(d[t]);
      if (fonts.length) await db.fonts.bulkPut(fonts);
      return;
    }
    const map = new Map<number, number>();
    for (const t of d.titles || []) {
      const old = t.id;
      delete t.id;
      map.set(old, (await db.titles.add(t)) as number);
    }
    await db.episodes.bulkAdd((d.episodes || []).map((e: any) => ({ ...e, id: undefined, titleId: map.get(e.titleId) ?? e.titleId })));
    await db.links.bulkAdd((d.links || []).map((l: any) => ({ ...l, id: undefined, titleId: l.titleId ? map.get(l.titleId) ?? null : null })));
    for (const v of d.videos || []) {
      const cur = await db.videos.get(v.key);
      const nv = { ...v, titleId: v.titleId ? map.get(v.titleId) : undefined };
      if (!cur || (cur.lastPlayed ?? 0) < (v.lastPlayed ?? 0)) await db.videos.put(nv);
    }
    await db.subs.bulkAdd((d.subs || []).map((s: any) => ({ ...s, id: undefined })));
    await db.playlists.bulkAdd((d.playlists || []).map((p: any) => ({ ...p, id: undefined })));
    await db.bookmarks.bulkAdd((d.bookmarks || []).map((b: any) => ({ ...b, id: undefined })));
    await db.sessions.bulkPut(d.sessions || []);
    if (fonts.length) await db.fonts.bulkPut(fonts);
  });
  if (mode === "replace" && obj.settings) replaceSettings(obj.settings);
  return { titles: (d.titles || []).length, videos: (d.videos || []).length };
}

export async function wipeAll() {
  await db.transaction("rw", db.tables, async () => {
    for (const t of db.tables) await t.clear();
  });
}
