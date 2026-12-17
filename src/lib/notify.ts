"use client";
import { Capacitor } from "@capacitor/core";
import { db, type Title } from "./db";
import { getSettings } from "./settings";
import { dayStr, nextOccurrence } from "./utils";

const native = () => typeof window !== "undefined" && Capacitor.isNativePlatform();

export async function notifPermission(request = true): Promise<boolean> {
  if (!native()) return false;
  const { LocalNotifications } = await import("@capacitor/local-notifications");
  let p = await LocalNotifications.checkPermissions();
  if (p.display !== "granted" && request) p = await LocalNotifications.requestPermissions();
  return p.display === "granted";
}

async function ensureChannel() {
  const { LocalNotifications } = await import("@capacitor/local-notifications");
  try {
    await LocalNotifications.createChannel({
      id: "episodes",
      name: "قسمت‌های جدید",
      description: "یادآوری پخش قسمت جدید سریال‌ها",
      importance: 4,
      vibration: true,
      visibility: 1,
    });
  } catch {}
}

function nid(t: Title) {
  return 1000 + (t.id as number);
}

export async function scheduleTitle(t: Title) {
  if (!native() || !t.id) return;
  const { LocalNotifications } = await import("@capacitor/local-notifications");
  await LocalNotifications.cancel({ notifications: [{ id: nid(t) }] }).catch(() => {});
  const today = dayStr();
  const expired = t.airEnd && t.airEnd < today;
  if (!getSettings().notifications || !t.airing || !t.remind || expired) return;
  if (!(await notifPermission(true))) return;
  await ensureChannel();
  let from = new Date();
  if (t.airStart && t.airStart > today) from = new Date(t.airStart + "T00:00:00");
  const at = nextOccurrence(t.airDay, t.airTime, from);
  await LocalNotifications.schedule({
    notifications: [
      {
        id: nid(t),
        title: `🎬 قسمت جدید ${t.name}`,
        body: "قسمت جدید منتشر شد؛ برو دانلودش کن!",
        channelId: "episodes",
        schedule: { at, every: "week", allowWhileIdle: true },
        extra: { titleId: t.id },
      },
    ],
  });
}

export async function cancelTitle(id: number) {
  if (!native()) return;
  const { LocalNotifications } = await import("@capacitor/local-notifications");
  await LocalNotifications.cancel({ notifications: [{ id: 1000 + id }] }).catch(() => {});
}

export async function rescheduleAll() {
  if (!native()) return;
  const titles = await db.titles.toArray();
  const today = dayStr();
  for (const t of titles) {
    if (t.airing && t.airEnd && t.airEnd < today) {
      await db.titles.update(t.id!, { airing: false });
      await cancelTitle(t.id!);
      continue;
    }
    await scheduleTitle(t);
  }
}

export async function testNotification() {
  if (!native()) return false;
  if (!(await notifPermission(true))) return false;
  const { LocalNotifications } = await import("@capacitor/local-notifications");
  await ensureChannel();
  await LocalNotifications.schedule({
    notifications: [
      {
        id: 999,
        title: "🎬 اعلان آزمایشی",
        body: "اعلان‌ها درست کار می‌کنند.",
        channelId: "episodes",
        schedule: { at: new Date(Date.now() + 4000), allowWhileIdle: true },
      },
    ],
  });
  return true;
}

export async function listenNotifications(onOpen: (titleId: number) => void) {
  if (!native()) return;
  const { LocalNotifications } = await import("@capacitor/local-notifications");
  LocalNotifications.addListener("localNotificationActionPerformed", (e) => {
    const id = e.notification.extra?.titleId;
    if (id) onOpen(Number(id));
  });
}
