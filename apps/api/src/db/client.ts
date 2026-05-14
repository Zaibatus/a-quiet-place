import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

export type Db = ReturnType<typeof makeDb>;

export function makeDb(connectionString: string) {
  const sql = postgres(connectionString, { max: 1 });
  return drizzle(sql, { schema });
}
