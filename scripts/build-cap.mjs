import { execSync } from "node:child_process";
import { existsSync, renameSync, rmSync } from "node:fs";

const api = "src/app/api";
const temporary = "src/app/__api_disabled";
if (existsSync(temporary)) throw new Error("Temporary API directory already exists");
const hadApi = existsSync(api);
try {
  if (hadApi) renameSync(api, temporary);
  rmSync("out", { recursive: true, force: true });
  execSync("npx next build", {
    stdio: "inherit",
    env: { ...process.env, CAP_BUILD: "1" },
  });
} finally {
  if (hadApi && existsSync(temporary)) renameSync(temporary, api);
}

if (!existsSync("out/index.html")) throw new Error("Next.js did not produce out/index.html");
if (!existsSync("android")) execSync("npx cap add android", { stdio: "inherit" });
execSync("npx cap sync android", { stdio: "inherit" });
execSync("node scripts/setup-native.mjs", { stdio: "inherit" });
