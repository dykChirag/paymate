import fs from "node:fs";
import path from "node:path";

let loaded = false;

/**
 * Next reads env files from apps/customer. Credentials live in the repo root
 * .env.local, so load that file into process.env for Node route handlers.
 * Existing variables are left unchanged.
 */
export function loadRootEnv(): void {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (loaded && process.env.SMTP_HOST && process.env.DATABASE_URL && process.env.AWS_ACCESS_KEY_ID) return;
  loaded = true;

  const candidates = [
    path.resolve(process.cwd(), ".env.local"),
    path.resolve(process.cwd(), "../../.env.local"),
  ];

  for (const file of candidates) {
    if (!fs.existsSync(/*turbopackIgnore: true*/ file)) continue;
    applyEnvFile(fs.readFileSync(/*turbopackIgnore: true*/ file, "utf8"));
  }
}

function applyEnvFile(text: string): void {
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key) || process.env[key]) continue;
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith("'") && value.endsWith("'")) ||
      (value.startsWith('"') && value.endsWith('"'))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}
