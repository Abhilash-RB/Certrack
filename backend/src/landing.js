import { z } from "zod";
import rateLimit from "express-rate-limit";
import { pool } from "./db.js";
export function installLanding(api, route) {
  api.get(
    "/institutes",
    route(async (req, res) => {
      const institutes = (
        await pool.query(
          "SELECT name FROM institutes WHERE deleted_at IS NULL ORDER BY name",
        )
      ).rows.map((r) => r.name);
      const {
        rows: [stats],
      } = await pool.query(
        "SELECT (SELECT count(*)::int FROM certificates WHERE deleted_at IS NULL) certificates,count(*) FILTER(WHERE status='approved')::int approved FROM leave_requests",
      );
      res.json({
        institutes,
        stats: { ...stats, institutes: institutes.length },
      });
    }),
  );
  api.post(
    "/contact",
    rateLimit({
      limit: 10,
      windowMs: 900000,
      message: { error: "Please try again later." },
    }),
    route(async (req, res) => {
      const { name, email, message } = z
        .object({
          name: z.string().trim().min(1).max(150),
          email: z.email().max(254),
          message: z.string().trim().min(1).max(4000),
        })
        .parse(req.body);
      await pool.query(
        "INSERT INTO contact_messages(name,email,message) VALUES($1,$2,$3)",
        [name, email, message],
      );
      res.status(201).json({ received: true });
    }),
  );
}
