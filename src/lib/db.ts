import Dexie, { type Table } from "dexie";

export type TitleType = "series" | "anime" | "movie";
export type Status = "planned" | "watching" | "completed" | "paused" | "dropped";

export interface Title {
  id?: number;
  type: TitleType;
  name: string;
  originalName?: string;
  year?: number;
  genres: string[];
  status: Status;
  airing: boolean;
  airDay: number; // JS getDay(): 0=Sunday … 6=Saturday
  airTime: string; // "HH:MM"
  airStart?: string; // YYYY-MM-DD
  airEnd?: string;
  remind: boolean;
  rating?: number; // 0..10
  review: string;
  notes: string;
  cover?: string; // data URL
  favorite: boolean;
  epDuration: number; // minutes per episode / movie length
  seasonNames: Record<number, string>;
  createdAt: number;
  updatedAt: number;
  finishedAt?: number;
}

export interface Episode {
  id?: number;
  titleId: number;
  season: number;
  number: number;
  name?: string;
  watched: boolean;
  watchedAt?: number;
  rating?: number;
  note?: string;
}

export interface LinkItem {
  id?: number;
  titleId?: number | null; // null => global library
  name: string;
  url: string;
  note?: string;
  favorite?: boolean;
  createdAt: number;
}

export interface VideoRec {
  key: string; // name|size
  name: string;
  displayName?: string;
  uri?: string;
  mediaId?: number;
  size: number;
  duration: number;
  position: number;
  lastPlayed: number;
  added: number;
  folder: string;
  thumb?: string;
  favorite: boolean;
  finished: boolean;
  playCount: number;
  titleId?: number;
  episodeId?: number;
  subOffset?: number;
  speed?: number;
}

export interface Cue {
  s: number;
  e: number;
  t: string;
}

export interface SubRec {
  id?: number;
  videoKey: string;
  name: string;
  cues: Cue[];
}

export interface Playlist {
  id?: number;
  name: string;
  keys: string[];
  createdAt: number;
}

export interface Bookmark {
  id?: number;
  videoKey: string;
  time: number;
  label: string;
  createdAt: number;
}

export interface Session {
  id: string; // day|videoKey
  day: string;
  videoKey: string;
  seconds: number;
}

export interface FontRec {
  name: string;
  data: Blob;
}

class AppDB extends Dexie {
  titles!: Table<Title, number>;
  episodes!: Table<Episode, number>;
  links!: Table<LinkItem, number>;
  videos!: Table<VideoRec, string>;
  subs!: Table<SubRec, number>;
  playlists!: Table<Playlist, number>;
  bookmarks!: Table<Bookmark, number>;
  sessions!: Table<Session, string>;
  fonts!: Table<FontRec, string>;

  constructor() {
    super("watchbox");
    this.version(1).stores({
      titles: "++id, status, type, airing, updatedAt",
      episodes: "++id, titleId, [titleId+season], watchedAt",
      links: "++id, titleId",
      videos: "key, lastPlayed, folder, favorite",
      subs: "++id, videoKey",
      playlists: "++id",
      bookmarks: "++id, videoKey",
      sessions: "id, day, videoKey",
      fonts: "name",
    });
  }
}

export const db = new AppDB();

export const STATUS_LABEL: Record<Status, string> = {
  planned: "می‌خواهم ببینم",
  watching: "در حال دیدن",
  completed: "تمام شده",
  paused: "متوقف",
  dropped: "رها شده",
};
export const TYPE_LABEL: Record<TitleType, string> = { series: "سریال", anime: "انیمه", movie: "فیلم" };

export function newTitle(p: Partial<Title> = {}): Title {
  const now = Date.now();
  return {
    type: "series",
    name: "",
    genres: [],
    status: "planned",
    airing: false,
    airDay: 6,
    airTime: "21:00",
    remind: true,
    review: "",
    notes: "",
    favorite: false,
    epDuration: 45,
    seasonNames: {},
    createdAt: now,
    updatedAt: now,
    ...p,
  };
}

export async function saveTitle(t: Title): Promise<number> {
  t.updatedAt = Date.now();
  if (t.id) {
    await db.titles.put(t);
    return t.id;
  }
  return (await db.titles.add(t)) as number;
}

export async function deleteTitle(id: number) {
  await db.transaction("rw", db.titles, db.episodes, db.links, db.videos, async () => {
    await db.titles.delete(id);
    await db.episodes.where("titleId").equals(id).delete();
    await db.links.where("titleId").equals(id).delete();
    await db.videos.where("key").notEqual("").modify((v) => {
      if (v.titleId === id) {
        delete v.titleId;
        delete v.episodeId;
      }
    });
  });
}

/** Mark an episode (un)watched and keep title status consistent. */
export async function setEpisodeWatched(ep: Episode, watched: boolean) {
  if (!ep.id) return;
  await db.episodes.update(ep.id, { watched, watchedAt: watched ? Date.now() : undefined });
  const t = await db.titles.get(ep.titleId);
  if (!t) return;
  const all = await db.episodes.where("titleId").equals(ep.titleId).toArray();
  const done = all.filter((e) => e.watched).length;
  let status = t.status;
  if (done === all.length && all.length > 0) status = "completed";
  else if (done > 0 && (status === "planned" || status === "completed")) status = "watching";
  else if (done === 0 && status === "watching") status = "planned";
  await db.titles.update(ep.titleId, {
    status,
    updatedAt: Date.now(),
    finishedAt: status === "completed" ? t.finishedAt ?? Date.now() : undefined,
  });
}

export async function addSeason(titleId: number, season: number, count: number) {
  const rows: Episode[] = [];
  for (let i = 1; i <= count; i++) rows.push({ titleId, season, number: i, watched: false });
  await db.episodes.bulkAdd(rows);
  await db.titles.update(titleId, { updatedAt: Date.now() });
}

export function videoKey(name: string, size: number) {
  return `${name}|${size}`;
}

export async function touchSession(videoKey: string, seconds: number) {
  if (seconds <= 0) return;
  const d = new Date();
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const id = `${day}|${videoKey}`;
  await db.transaction("rw", db.sessions, async () => {
    const cur = await db.sessions.get(id);
    if (cur) await db.sessions.update(id, { seconds: cur.seconds + seconds });
    else await db.sessions.add({ id, day, videoKey, seconds });
  });
}
