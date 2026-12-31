import "server-only";
import { neon, type NeonQueryFunction, type NeonQueryPromise } from "@neondatabase/serverless";
import { env } from "@/lib/env";

export type Sql = NeonQueryFunction<false, false>;

let connection: Sql | undefined;

// Runs the queries in one transaction that row security sees as this owner's.
export async function asOwner(owner: string, build: (sql: Sql) => NeonQueryPromise<false, false>[]): Promise<unknown[][]> {
  if (!owner) throw new Error("asOwner needs an owner");
  const sql = (connection ??= neon(env.databaseUrl()));
  const [, ...results] = await sql.transaction([sql`select set_config('app.user_id', ${owner}, true)`, ...build(sql)]);
  return results;
}
