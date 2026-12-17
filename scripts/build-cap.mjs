// Builds the static (offline) bundle for Capacitor and syncs it into android/.
// Usage: npm run android:build
import { execSync } from "node:child_process";
import { cpSync, existsSync, renameSync, rmSync } from "node:fs";

const api = "src/app/api";
const tmp = "src/app/__api_disabled";
const hadApi = existsSync(api);

try {
  if (hadApi) renameSync(api, tmp);
  rmSync("out", { recursive: true, force: true });
  execSync("npx next build", {
    stdio: "inherit",
    env: { ...process.env, CAP_BUILD: "1" },
  });
} finally {
  if (hadApi && existsSync(tmp)) renameSync(tmp, api);
}

// Next writes the export into distDir (.next-cap); Capacitor expects ./out
rmSync("out", { recursive: true, force: true });
cpSync(".next-cap", "out", { recursive: true });
for (const d of ["cache", "server", "types", "diagnostics", "build", "dev"]) rmSync(`out/${d}`, { recursive: true, force: true });

if (!existsSync("android")) execSync("npx cap add android", { stdio: "inherit" });
execSync("npx cap sync android", { stdio: "inherit" });
console.log("\n✅ Done. Now run: npx cap open android  (build the APK from Android Studio)");
