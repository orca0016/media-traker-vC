"use client";
import { useSyncExternalStore } from "react";

export type Tab = "home" | "titles" | "player" | "schedule" | "more";

export type Screen =
  | { name: "title"; id: number }
  | { name: "titleForm"; id?: number }
  | { name: "player"; key: string; queue: string[] }
  | { name: "analytics" }
  | { name: "downloads"; titleId?: number }
  | { name: "settings" }
  | { name: "subStyle" }
  | { name: "backup" }
  | { name: "images"; index: number };

interface NavState {
  tab: Tab;
  stack: Screen[];
  playerTab: string; // sub-tab inside the player hub
  folder: string | null; // folder currently opened in the player hub
}

let state: NavState = { tab: "home", stack: [], playerTab: "all", folder: null };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const set = (p: Partial<NavState>) => {
  state = { ...state, ...p };
  emit();
};

export const nav = {
  get: () => state,
  push: (s: Screen) => set({ stack: [...state.stack, s] }),
  replace: (s: Screen) => set({ stack: [...state.stack.slice(0, -1), s] }),
  pop: () => {
    if (state.stack.length) set({ stack: state.stack.slice(0, -1) });
  },
  popTo: (n: number) => set({ stack: state.stack.slice(0, n) }),
  setTab: (tab: Tab) => set({ tab, stack: [] }),
  setPlayerTab: (playerTab: string) => set({ playerTab }),
  setFolder: (folder: string | null) => set({ folder }),
  openFolder: (folder: string) => set({ tab: "player", stack: [], playerTab: "folders", folder }),
  /** returns true if something was handled (i.e. not at the root) */
  back: (): boolean => {
    if (state.stack.length) {
      nav.pop();
      return true;
    }
    if (state.tab === "player" && state.folder) {
      set({ folder: null });
      return true;
    }
    if (state.tab !== "home") {
      set({ tab: "home" });
      return true;
    }
    return false;
  },
};

export function useNav() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => state,
    () => state,
  );
}

// ---- toast + confirm bus ----
type ToastFn = (msg: string) => void;
let toastFn: ToastFn = () => {};
export const registerToast = (f: ToastFn) => (toastFn = f);
export const toast = (m: string) => toastFn(m);

export interface ConfirmOpts {
  title: string;
  body?: string;
  ok?: string;
  danger?: boolean;
}
let confirmFn: (o: ConfirmOpts) => Promise<boolean> = async () => false;
export const registerConfirm = (f: typeof confirmFn) => (confirmFn = f);
export const confirmDialog = (o: ConfirmOpts) => confirmFn(o);
