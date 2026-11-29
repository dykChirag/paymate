import { Pool } from "pg";
import { loadRootEnv } from "./load-root-env";
let pool: Pool | null = null;
export function getPool(): Pool {
  loadRootEnv();
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) throw new Error("DATABASE_URL is not set");
  pool ??= new Pool({ connectionString, max: 3 });
  return pool;
}
