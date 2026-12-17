"use client";
import { useSyncExternalStore } from "react";

export interface SubStyle {
  size: number; // px at 16:9 baseline
  color: string;
  bgOpacity: number; // 0..1
  outline: boolean;
  bottom: number; // % from bottom
  font: string; // vazir | sans | serif | mono | custom font name
  bold: boolean;
  forceRtl: boolean;
  lineHeight: number;
}

import type { PlayerOrientation } from "./orientation";

export interface Settings {
  theme: "dark" | "light" | "system";
  accent: string;
  seekSeconds: number;
  externalUsesInternal: boolean; // open files coming from other apps with our player
  autoResume: boolean;
  orientationMode: PlayerOrientation;
  defaultSpeed: number;
  gestures: boolean;
  keepAwake: boolean;
  finishThreshold: number; // % considered "watched"
  autoMarkEpisode: boolean;
  notifications: boolean;
  haptics: boolean;
  lastBackup: number;
  sub: SubStyle;
}

export const ACCENTS: Record<string, [string, string]> = {
  violet: ["#7c5cff", "#22d3ee"],
  rose: ["#f43f5e", "#fb923c"],
  emerald: ["#10b981", "#22d3ee"],
  amber: ["#f59e0b", "#ef4444"],
  sky: ["#3b82f6", "#a78bfa"],
};

export const DEFAULTS: Settings = {
  theme: "dark",
  accent: "violet",
  seekSeconds: 10,
  externalUsesInternal: true,
  autoResume: true,
  orientationMode: "auto",
  defaultSpeed: 1,
  gestures: true,
  keepAwake: true,
  finishThreshold: 92,
  autoMarkEpisode: true,
  notifications: true,
  haptics: true,
  lastBackup: 0,
  sub: {
    size: 22,
    color: "#ffffff",
    bgOpacity: 0.35,
    outline: true,
    bottom: 9,
    font: "vazir",
    bold: false,
    forceRtl: false,
    lineHeight: 1.5,
  },
};

const KEY = "wb_settings_v1";
let cache: Settings = DEFAULTS;
let loaded = false;
const listeners = new Set<() => void>();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw);
      cache = { ...DEFAULTS, ...p, sub: { ...DEFAULTS.sub, ...(p.sub || {}) } };
    }
  } catch {}
}

export function getSettings(): Settings {
  load();
  return cache;
}

export function updateSettings(patch: Partial<Omit<Settings, "sub">> & { sub?: Partial<SubStyle> }) {
  load();
  cache = { ...cache, ...patch, sub: { ...cache.sub, ...(patch.sub || {}) } };
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {}
  listeners.forEach((l) => l());
}

export function replaceSettings(s: Settings) {
  cache = { ...DEFAULTS, ...s, sub: { ...DEFAULTS.sub, ...(s.sub || {}) } };
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {}
  listeners.forEach((l) => l());
}

export function useSettings(): Settings {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    getSettings,
    () => DEFAULTS,
  );
}
