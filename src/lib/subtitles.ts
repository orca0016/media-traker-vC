import type { Cue } from "./db";

export const ENCODINGS = [
  { id: "auto", label: "خودکار" },
  { id: "utf-8", label: "UTF-8" },
  { id: "windows-1256", label: "Windows-1256 (فارسی/عربی)" },
  { id: "windows-1252", label: "Windows-1252 (لاتین)" },
  { id: "utf-16le", label: "UTF-16" },
];

export function decodeBytes(buf: ArrayBuffer, enc = "auto"): { text: string; enc: string } {
  const u = new Uint8Array(buf);
  let use = enc;
  if (enc === "auto") {
    if (u[0] === 0xff && u[1] === 0xfe) use = "utf-16le";
    else if (u[0] === 0xfe && u[1] === 0xff) use = "utf-16be";
    else {
      try {
        new TextDecoder("utf-8", { fatal: true }).decode(u);
        use = "utf-8";
      } catch {
        use = "windows-1256";
      }
    }
  }
  let text = "";
  try {
    text = new TextDecoder(use).decode(u);
  } catch {
    text = new TextDecoder("utf-8").decode(u);
  }
  return { text: text.replace(/^\uFEFF/, ""), enc: use };
}

const TS = /(?:(\d+):)?(\d+):(\d+)[.,](\d+)/;
function ts(m: RegExpMatchArray) {
  const ms = Number(m[4].padEnd(3, "0").slice(0, 3));
  return Number(m[1] || 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) + ms / 1000;
}

function clean(t: string) {
  return t
    .replace(/\{\\[^}]*\}/g, "")
    .replace(/<\/?[a-zA-Z][^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/\r/g, "")
    .trim();
}

function parseAss(text: string): Cue[] {
  const cues: Cue[] = [];
  let fmt: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (/^Format:/i.test(line) && fmt.length === 0 && /start/i.test(line)) {
      fmt = line.slice(7).split(",").map((s) => s.trim().toLowerCase());
    } else if (/^Dialogue:/i.test(line)) {
      const f = fmt.length ? fmt : ["layer", "start", "end", "style", "name", "marginl", "marginr", "marginv", "effect", "text"];
      const parts = line.slice(9).split(",");
      const ti = f.indexOf("text");
      const si = f.indexOf("start");
      const ei = f.indexOf("end");
      const t = parts.slice(ti).join(",");
      const a = parts[si]?.trim().match(/(\d+):(\d+):(\d+)[.](\d+)/);
      const b = parts[ei]?.trim().match(/(\d+):(\d+):(\d+)[.](\d+)/);
      if (!a || !b) continue;
      const conv = (m: RegExpMatchArray) => Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number("0." + m[4]);
      const txt = clean(t.replace(/\\N/gi, "\n"));
      if (txt) cues.push({ s: conv(a), e: conv(b), t: txt });
    }
  }
  return cues;
}

export function parseSubs(text: string): Cue[] {
  let cues: Cue[] = [];
  if (/\[Events\]/i.test(text) || /^Dialogue:/m.test(text)) {
    cues = parseAss(text);
  } else {
    const blocks = text.replace(/\r/g, "").split(/\n\s*\n/);
    for (const b of blocks) {
      const lines = b.split("\n");
      const i = lines.findIndex((l) => l.includes("-->"));
      if (i < 0) continue;
      const [a, c] = lines[i].split("-->");
      const ma = a.match(TS);
      const mc = c.match(TS);
      if (!ma || !mc) continue;
      const t = clean(lines.slice(i + 1).join("\n"));
      if (t) cues.push({ s: ts(ma), e: ts(mc), t });
    }
  }
  cues.sort((x, y) => x.s - y.s);
  return cues;
}

function fmtSrt(sec: number) {
  if (sec < 0) sec = 0;
  const ms = Math.round(sec * 1000);
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const r = ms % 1000;
  const p = (n: number, l = 2) => String(n).padStart(l, "0");
  return `${p(h)}:${p(m)}:${p(s)},${p(r, 3)}`;
}

export function toSrt(cues: Cue[], offset = 0): string {
  return (
    cues
      .map((c, i) => `${i + 1}\n${fmtSrt(c.s + offset)} --> ${fmtSrt(c.e + offset)}\n${c.t}\n`)
      .join("\n") + "\n"
  );
}

/** cues whose [s,e] contains t (with offset applied) */
export function activeCues(cues: Cue[], t: number, offset: number): Cue[] {
  const x = t - offset;
  let lo = 0;
  let hi = cues.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cues[mid].s <= x) lo = mid + 1;
    else hi = mid;
  }
  const out: Cue[] = [];
  for (let i = lo - 1; i >= 0 && i > lo - 12; i--) {
    if (cues[i].e >= x) out.unshift(cues[i]);
  }
  return out;
}
