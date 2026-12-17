export const cn = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

export const fa = (n: number | string | undefined | null) =>
  n === undefined || n === null || n === "" ? "" : Number(n).toLocaleString("fa-IR", { maximumFractionDigits: 1 });

/** 3725 -> 1:02:05 */
export function fmtTime(sec: number) {
  if (!isFinite(sec) || sec < 0) sec = 0;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  return `${h > 0 ? h + ":" : ""}${mm}:${String(s).padStart(2, "0")}`;
}

/** seconds -> "۲ ساعت و ۵ دقیقه" */
export function fmtDur(sec: number) {
  const m = Math.round(sec / 60);
  if (m < 1) return sec > 0 ? "کمتر از ۱ دقیقه" : "۰ دقیقه";
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return `${fa(r)} دقیقه`;
  if (r === 0) return `${fa(h)} ساعت`;
  return `${fa(h)} ساعت و ${fa(r)} دقیقه`;
}

export function fmtBytes(b: number) {
  if (!b) return "—";
  const u = ["B", "KB", "MB", "GB"];
  let i = 0;
  while (b >= 1024 && i < u.length - 1) {
    b /= 1024;
    i++;
  }
  return `${b.toFixed(i > 1 ? 1 : 0)} ${u[i]}`;
}

export const DAY_NAMES = ["یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه", "شنبه"]; // by getDay()
export const DAY_ORDER = [6, 0, 1, 2, 3, 4, 5]; // Persian week starts on Saturday

export function jDate(v?: number | string | Date | null, opts?: Intl.DateTimeFormatOptions) {
  if (v === undefined || v === null || v === "") return "";
  const d = typeof v === "string" ? new Date(v + "T00:00:00") : new Date(v);
  return new Intl.DateTimeFormat("fa-IR-u-ca-persian", opts ?? { year: "numeric", month: "long", day: "numeric" }).format(d);
}

export function dayStr(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function relTime(ts: number) {
  const diff = Date.now() - ts;
  const m = Math.floor(diff / 60000);
  if (m < 1) return "همین الان";
  if (m < 60) return `${fa(m)} دقیقه پیش`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${fa(h)} ساعت پیش`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${fa(d)} روز پیش`;
  return jDate(ts);
}

export function ratingColor(r?: number) {
  if (r === undefined || r === null) return "var(--muted)";
  if (r >= 8) return "#22c55e";
  if (r >= 6) return "#84cc16";
  if (r >= 4) return "#f59e0b";
  return "#ef4444";
}

export function baseName(name: string) {
  return name.replace(/\.[^.]+$/, "");
}

export function parseGenres(s: string) {
  return s
    .split(/[,،]/)
    .map((x) => x.trim())
    .filter(Boolean);
}

/** Next date (local) when the given weekday/time occurs, at or after `from`. */
export function nextOccurrence(day: number, time: string, from = new Date()) {
  const [h, m] = time.split(":").map(Number);
  const d = new Date(from);
  d.setHours(h || 0, m || 0, 0, 0);
  let add = (day - d.getDay() + 7) % 7;
  if (add === 0 && d.getTime() <= from.getTime()) add = 7;
  d.setDate(d.getDate() + add);
  return d;
}
