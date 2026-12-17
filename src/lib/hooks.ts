"use client";
import { useLiveQuery } from "dexie-react-hooks";
import { useMemo } from "react";
import { db, type Episode, type Title } from "./db";

export function useTitles(): Title[] | undefined {
  return useLiveQuery(() => db.titles.toArray(), []);
}

export interface Prog {
  total: number;
  done: number;
  next?: Episode;
  last?: Episode;
}

export function useProgress(): Map<number, Prog> {
  const eps = useLiveQuery(() => db.episodes.toArray(), []);
  return useMemo(() => {
    const m = new Map<number, Prog>();
    if (!eps) return m;
    const sorted = [...eps].sort((a, b) => a.season - b.season || a.number - b.number);
    for (const e of sorted) {
      let p = m.get(e.titleId);
      if (!p) m.set(e.titleId, (p = { total: 0, done: 0 }));
      p.total++;
      if (e.watched) {
        p.done++;
        p.last = e;
      } else if (!p.next) p.next = e;
    }
    return m;
  }, [eps]);
}

export const epLabel = (e?: Episode) => (e ? `فصل ${e.season} • قسمت ${e.number}` : "");

export function useVideos() {
  return useLiveQuery(() => db.videos.toArray(), []);
}
