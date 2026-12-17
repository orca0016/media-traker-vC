// Generates Android launcher icons from assets/logo.svg + assets/fg.svg
import sharp from "sharp";
import { readFileSync, mkdirSync, writeFileSync, rmSync, readdirSync } from "node:fs";

const res = "android/app/src/main/res";
const full = readFileSync("assets/logo.svg");
const fg = readFileSync("assets/fg.svg");
const dens = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };

for (const [d, s] of Object.entries(dens)) {
  const dir = `${res}/mipmap-${d}`;
  mkdirSync(dir, { recursive: true });
  const r = Math.round(s * 0.22);
  const sq = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}"><rect width="${s}" height="${s}" rx="${r}"/></svg>`);
  const ci = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}"><circle cx="${s / 2}" cy="${s / 2}" r="${s / 2}"/></svg>`);
  const base = await sharp(full).resize(s * 4, s * 4).resize(s, s).png().toBuffer();
  await sharp(base).composite([{ input: sq, blend: "dest-in" }]).png().toFile(`${dir}/ic_launcher.png`);
  await sharp(base).composite([{ input: ci, blend: "dest-in" }]).png().toFile(`${dir}/ic_launcher_round.png`);
  const f = Math.round((s * 108) / 48);
  await sharp(fg).resize(f, f).png().toFile(`${dir}/ic_launcher_foreground.png`);
}
writeFileSync(`${res}/values/ic_launcher_background.xml`, `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#0F0F1A</color>\n</resources>\n`);

// splash: remove stock png splashes, use a layer-list
for (const d of readdirSync(res).filter((x) => x.startsWith("drawable"))) {
  try { rmSync(`${res}/${d}/splash.png`); } catch {}
}
writeFileSync(`${res}/drawable/splash.xml`, `<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
    <item><color android:color="#0B0B10"/></item>
    <item android:gravity="center" android:width="180dp" android:height="180dp">
        <bitmap android:src="@mipmap/ic_launcher_foreground" android:gravity="fill"/>
    </item>
</layer-list>
`);
// notification small icon (monochrome)
writeFileSync(`${res}/drawable/ic_stat_icon.xml`, `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">
    <path android:fillColor="#FFFFFFFF" android:pathData="M12,2C6.48,2 2,6.48 2,12s4.48,10 10,10 10,-4.48 10,-10S17.52,2 12,2zM10,16.5v-9l6,4.5 -6,4.5z"/>
</vector>
`);
console.log("icons generated");
