import { readdir, readFile } from "node:fs/promises";
import { neonConfig, Pool } from "@neondatabase/serverless";

neonConfig.webSocketConstructor = WebSocket;

const dir = new URL("../migrations/", import.meta.url);
let file = "connecting";

// Errors are reduced to these two fields because others can carry the connection string.
function report(error: unknown) {
  const { code, message } = (error ?? {}) as { code?: unknown; message?: unknown };
  const detail = typeof code === "string" && /^[0-9A-Z]{5}$/.test(code) ? `${code} ${message}` : "no Postgres error code";
  console.error(`Failed at ${file}: ${detail}`);
  process.exitCode = 1;
}

async function migrate(connectionString: string) {
  const pool = new Pool({ connectionString });
  // Unhandled, these events would print the whole client. The failing query still rejects.
  pool.on("error", () => {});
  try {
    const client = await pool.connect();
    client.on("error", () => {});
    try {
      let applied = 0;
      const names = (await readdir(dir)).filter((name) => name.endsWith(".sql")).sort();
      for (const name of names) {
        file = name;
        await client.query("begin");
        // Held until commit, so a second run waits and then sees the file as applied.
        await client.query("select pg_advisory_xact_lock(hashtext('lockin:migrate'))");
        await client.query("create table if not exists migrations (name text primary key, applied_at timestamptz not null default now())");
        const done = await client.query("select 1 from migrations where name = $1", [name]);
        if (done.rows.length === 0) {
          await client.query(await readFile(new URL(name, dir), "utf8"));
          await client.query("insert into migrations (name) values ($1)", [name]);
        }
        await client.query("commit");
        if (done.rows.length === 0) {
          console.log(`Applied ${name}`);
          applied += 1;
        }
      }
      if (applied === 0) console.log("Nothing to apply");
    } finally {
      // Dropping the connection rolls back a file that failed halfway.
      client.release(true);
    }
  } finally {
    await pool.end();
  }
}

const url = process.env.DATABASE_URL_OWNER;
if (url) {
  await migrate(url).catch(report);
} else {
  console.error("Missing environment variable DATABASE_URL_OWNER. See .env.example.");
  process.exitCode = 1;
}
