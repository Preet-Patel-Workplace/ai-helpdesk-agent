// Connects to the PostgreSQL database.

import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

// A pool keeps a few connections open and shares them between requests.
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 5,
  idleTimeoutMillis: 5000,
});

// "snake_case" turns names like createdAt in the code into created_at in the database.
export const db = drizzle(pool, { schema, casing: "snake_case" });

// The type of "db" and also of a transaction, so functions can accept both.
export type Database = NodePgDatabase<typeof schema>;

export { schema };
