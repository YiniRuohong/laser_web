import { readFile } from "node:fs/promises";
import path from "node:path";

import { loadEnv } from "./env";
import { getPool } from "./pool";

const env = loadEnv();
const pool = getPool(env);
const migration = await readFile(
  path.join(new URL("..", import.meta.url).pathname, "migrations", "0001_initial.sql"),
  "utf8",
);

await pool.query(migration);
await pool.end();
console.log("[laser-api] migrations applied");
