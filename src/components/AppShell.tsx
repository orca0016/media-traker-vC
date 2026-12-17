"use client";
import { AnimatePresence, motion } from "motion/react";
import { CalendarDays, Clapperboard, Home as HomeIcon, LayoutGrid, PlayCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { nav, useNav, type Screen, type Tab } from "@/lib/nav";
import { getSettings, useSettings, ACCENTS } from "@/lib/settings";
import { handleLaunchUri, ML, scanLibrary, isNative, haptic } from "@/lib/native";
import { listenNotifications, rescheduleAll } from "@/lib/notify";
import { db } from "@/lib/db";
import { cn } from "@/lib/utils";
import { Hosts, closeTopSheet } from "./ui";
import HomeTab from "./HomeTab";
import TitlesTab from "./TitlesTab";
import PlayerHub from "./PlayerHub";
import ScheduleTab from "./ScheduleTab";
import MoreTab from "./MoreTab";
import TitleDetail from "./TitleDetail";
import TitleForm from "./TitleForm";
import Player from "./Player";
import Analytics from "./Analytics";
import Downloads from "./Downloads";
import SettingsScreen from "./SettingsScreen";
import SubStyleScreen from "./SubStyleScreen";
import BackupScreen from "./BackupScreen";
import ImageViewer from "./ImageViewer";

const TABS: { id: Tab; label: string; icon: typeof HomeIcon }[] = [
  { id: "home", label: "خانه", icon: HomeIcon },
  { id: "titles", label: "فیلم و سریال", icon: Clapperboard },
  { id: "player", label: "پلیر", icon: PlayCircle },
  { id: "schedule", label: "جدول", icon: CalendarDays },
  { id: "more", label: "بیشتر", icon: LayoutGrid },
];

function StackScreen({ s }: { s: Screen }) {
  switch (s.name) {
    case "title":
      return <TitleDetail id={s.id} />;
    case "titleForm":
      return <TitleForm id={s.id} />;
    case "player":
      return <Player startKey={s.key} queue={s.queue} />;
    case "analytics":
      return <Analytics />;
    case "downloads":
      return <Downloads titleId={s.titleId} />;
    case "settings":
      return <SettingsScreen />;
    case "subStyle":
      return <SubStyleScreen />;
    case "backup":
      return <BackupScreen />;
    case "images":
      return <ImageViewer index={s.index} />;
  }
}

export default function AppShell() {
  const [mounted, setMounted] = useState(false);
  const n = useNav();
  const settings = useSettings();
  const visited = useRef(new Set<Tab>(["home"]));
  visited.current.add(n.tab);

  // theme + accent
  useEffect(() => {
    const apply = () => {
      let t = settings.theme;
      if (t === "system") t = window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
      document.documentElement.dataset.theme = t;
      const [a, b] = ACCENTS[settings.accent] ?? ACCENTS.violet;
      document.documentElement.style.setProperty("--accent", a);
      document.documentElement.style.setProperty("--accent2", b);
      if (Capacitor.isNativePlatform()) {
        import("@capacitor/status-bar").then(({ StatusBar, Style }) => {
          StatusBar.setStyle({ style: t === "dark" ? Style.Dark : Style.Light }).catch(() => {});
          StatusBar.setBackgroundColor({ color: t === "dark" ? "#0b0b10" : "#f4f4f9" }).catch(() => {});
          StatusBar.setOverlaysWebView({ overlay: false }).catch(() => {});
        });
      }
    };
    apply();
    if (settings.theme === "system") {
      const mq = window.matchMedia("(prefers-color-scheme: light)");
      mq.addEventListener("change", apply);
      return () => mq.removeEventListener("change", apply);
    }
  }, [settings.theme, settings.accent]);

  // boot
  useEffect(() => {
    setMounted(true);
    db.open().catch(() => {});
    scanLibrary(false);
    rescheduleAll().catch(() => {});
    listenNotifications((id) => {
      nav.setTab("home");
      nav.push({ name: "title", id });
      nav.push({ name: "downloads", titleId: id });
    });

    if (!isNative()) return;
    let handles: { remove: () => void }[] = [];
    (async () => {
      const { App } = await import("@capacitor/app");
      const bb = await App.addListener("backButton", () => {
        if (closeTopSheet()) return;
        if (!nav.back()) App.minimizeApp();
      });
      handles.push(bb);
      const consume = async () => {
        const r = await ML.consumeLaunch();
        if (r.uri) handleLaunchUri(r.uri);
      };
      handles.push(await ML.addListener("videoIntent", consume));
      consume();
    })();
    return () => handles.forEach((h) => h.remove());
  }, []);

  // web: Escape/back
  useEffect(() => {
    if (isNative()) return;
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !closeTopSheet()) nav.back();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  if (!mounted) {
    return (
      <div className="fixed inset-0 grid place-items-center bg-bg">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon.svg" alt="" className="h-20 w-20 rounded-[22px]" />
      </div>
    );
  }

  const covered = n.stack.length > 0;
  return (
    <div className="fixed inset-0 flex flex-col bg-bg text-fg" style={{ fontSize: 15 }}>
      <main className="relative min-h-0 flex-1 overflow-hidden">
        {TABS.map((t) =>
          visited.current.has(t.id) ? (
            <div key={t.id} className={cn("absolute inset-0", n.tab === t.id ? "anim-fade" : "hidden")} aria-hidden={n.tab !== t.id}>
              {t.id === "home" && <HomeTab />}
              {t.id === "titles" && <TitlesTab />}
              {t.id === "player" && <PlayerHub />}
              {t.id === "schedule" && <ScheduleTab />}
              {t.id === "more" && <MoreTab />}
            </div>
          ) : null,
        )}
      </main>

      <nav className={cn("safe-bottom relative z-10 shrink-0 border-t border-line bg-surface/95", covered && "pointer-events-none")}>
        <div className="flex h-[62px] items-stretch px-1">
          {TABS.map((t) => {
            const active = n.tab === t.id;
            const I = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => {
                  if (!active) haptic("light");
                  nav.setTab(t.id);
                }}
                className="press relative flex flex-1 flex-col items-center justify-center gap-0.5"
              >
                <span className={cn("grid h-8 w-14 place-items-center rounded-full transition-all duration-300", active ? "grad scale-100 text-white shadow-lg" : "scale-95 text-muted")} style={{ transitionTimingFunction: "var(--ease)" }}>
                  <I size={21} strokeWidth={active ? 2.4 : 2} />
                </span>
                <span className={cn("text-[10.5px] font-bold transition-colors", active ? "text-fg" : "text-muted")}>{t.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <AnimatePresence initial={false}>
        {n.stack.map((s, i) => {
          const isPlayer = s.name === "player" || s.name === "images";
          return (
            <motion.div
              key={`${i}-${s.name}`}
              className={cn("fixed inset-0 flex flex-col bg-bg", isPlayer ? "z-[40]" : "z-30")}
              initial={isPlayer ? { opacity: 0, scale: 0.96 } : { x: "-100%" }}
              animate={isPlayer ? { opacity: 1, scale: 1 } : { x: 0 }}
              exit={isPlayer ? { opacity: 0, scale: 0.98 } : { x: "-100%" }}
              transition={{ duration: isPlayer ? 0.22 : 0.3, ease: [0.2, 0.8, 0.2, 1] }}
              style={{ willChange: "transform" }}
            >
              <StackScreen s={s} />
            </motion.div>
          );
        })}
      </AnimatePresence>
      <Hosts />
    </div>
  );
}

export { getSettings };
