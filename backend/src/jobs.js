import { expiryReminders } from "./convenience.js";
import { importFeed } from "./showcase.js";
import { flushMail } from "./workflow.js";
import { pool } from "./db.js";
try {
  await expiryReminders();
  await importFeed();
  await flushMail();
} finally {
  await pool.end();
}
