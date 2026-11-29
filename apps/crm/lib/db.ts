import postgres from "postgres";
import { existsSync } from "node:fs";
import path from "node:path";

let pool: ReturnType<typeof postgres> | undefined;
export function database() {
  if (pool) return pool;
  if (!process.env.DATABASE_URL) {
    for (const dir of [process.cwd(), path.resolve(process.cwd(), "../..")]) {
      for (const file of [".env.local", ".env"]) {
        const candidate = path.join(dir, file);
        if (existsSync(candidate)) process.loadEnvFile(candidate);
      }
      if (process.env.DATABASE_URL) break;
    }
  }
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Missing DATABASE_URL");
  pool = postgres(url, {
    max: 4,
    prepare: false,
    connect_timeout: 12,
    idle_timeout: 20,
    onnotice: () => {},
  });
  return pool;
}
