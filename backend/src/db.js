import "dotenv/config";
import pg from "pg";
pg.types.setTypeParser(1082, (value) => value);
if (!process.env.DATABASE_URL)
  throw new Error("Set DATABASE_URL in backend/.env");
export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 20,
});
export async function transaction(work) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
export function logEvent(db, id, kind) {
  return db.query("INSERT INTO analytics_events(user_id,kind) VALUES($1,$2)", [
    id,
    kind,
  ]);
}
