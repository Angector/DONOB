import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const required = [
  "package.json",
  "next.config.ts",
  "app/page.tsx",
  "app/globals.css",
  "lib/supabase.ts",
  "supabase/config.toml",
  "supabase/migrations/0001_init.sql",
  "supabase/functions/academic-search/index.ts",
  "supabase/functions/research-assistant/index.ts",
  ".github/workflows/deploy.yml"
];
const missing = required.filter((file) => !existsSync(resolve(file)));
if (missing.length) {
  console.error("Missing required project files:", missing.join(", "));
  process.exit(1);
}
const packageJson = JSON.parse(readFileSync("package.json", "utf8"));
if (!packageJson.scripts?.build || !packageJson.scripts?.typecheck) {
  console.error("Build and typecheck scripts must exist.");
  process.exit(1);
}
const envExample = readFileSync(".env.example", "utf8");
if (/sk-[A-Za-z0-9]{12,}|eyJ[A-Za-z0-9_-]{20,}/.test(envExample)) {
  console.error("A secret-like value appears in .env.example.");
  process.exit(1);
}
console.log(`Project structure check passed (${required.length} core files).`);
