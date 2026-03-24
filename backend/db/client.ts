// PostgreSQL client for auth (users). Uses DATABASE_URL from env.
declare const require: (id: string) => any;
declare const process: { cwd: () => string; env: Record<string, string | undefined> };

const path = require("path");
const { Pool } = require("pg");

let pool: any = null;

export function getPool(): any {
  if (pool) return pool;
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not set. Add it to .env for local dev or set in Render.");
  }
  pool = new Pool({ connectionString: url });
  return pool;
}

export async function query(text: string, params?: any[]): Promise<any> {
  const p = getPool();
  return p.query(text, params);
}
