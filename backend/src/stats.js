import { sendMail } from "./mailer.js";
import { audit } from "./workflow.js";
import { pool, transaction } from "./db.js";

export function installAdmin(
  api,
  { route, fail, field, requestsSQL, ordered },
) {
  const list = async (sql, params = []) => (await pool.query(sql, params)).rows;
  api.get(
    "/admin/stats",
    route(async (req, res) =>
      res.json(
        (
          await list(`SELECT
   (SELECT count(*)::int FROM institutes WHERE deleted_at IS NULL) institutes,
   (SELECT count(*)::int FROM users WHERE role='student') students,
   (SELECT count(*)::int FROM users WHERE role='teacher') teachers,
   count(*) FILTER(WHERE created_at >= current_date)::int requests_today,
   count(*)::int total_requests,count(*) FILTER(WHERE status='pending')::int pending FROM leave_requests`)
        )[0],
      ),
    ),
  );
  api.get(
    "/admin/requests",
    route(async (req, res) => {
      function positive(value, fallback, max) {
        if (value === undefined) return fallback;
        if (
          typeof value !== "string" ||
          !/^\d+$/.test(value) ||
          Number(value) < 1
        )
          fail(400, "Invalid pagination");
        return Math.min(Number(value), max);
      }
      const limit = positive(req.query.limit, 20, 100),
        page = positive(req.query.page, 1, 1000000),
        status = req.query.status || "";
      if (
        !["", "pending", "approved", "rejected", "withdrawn"].includes(status)
      )
        fail(400, "Invalid status");
      const where = " WHERE ($1='' OR r.status=$1)";
      const rows = await list(
        requestsSQL + where + ordered + " LIMIT $2 OFFSET $3",
        [status, limit, (page - 1) * limit],
      );
      const [{ total }] = await list(
        "SELECT count(*)::int total FROM leave_requests r" + where,
        [status],
      );
      res.json({ rows, total, page, limit });
    }),
  );
  api.post(
    "/admin/requests/:id/notify",
    route(async (req, res) => {
      const row = await transaction(async (db) => {
        const {
          rows: [r],
        } = await db.query(
          "SELECT r.*,u.email FROM leave_requests r JOIN users u ON u.id=r.user_id WHERE r.id=$1 AND status='approved' FOR UPDATE OF r",
          [req.params.id],
        );
        if (!r) fail(404, "Approved request missing");
        if (r.mail_sent) return r;
        if (
          !(await sendMail(
            r.email,
            "Approved request notification",
            [r.event_name, r.remark].filter(Boolean).join(" — "),
          ))
        )
          fail(503, "Email delivery unavailable");
        await db.query(
          "UPDATE leave_requests SET mail_sent=true,mail_sent_at=now() WHERE id=$1",
          [r.id],
        );
        await audit(db, req, "notify", "request", r.id);
        return { ...r, mail_sent: true };
      });
      res.json(row);
    }),
  );
  api.get(
    "/admin/users",
    route(async (req, res) => {
      const role = req.query.role || "student";
      if (!["student", "teacher", "admin"].includes(role))
        fail(400, "Invalid role");
      res.json(
        await list(
          "SELECT u.id,u.name,u.role,u.email,u.created_at,u.is_active,t.is_hod FROM users u LEFT JOIN teacher_profiles t ON t.user_id=u.id WHERE role=$1 ORDER BY name",
          [role],
        ),
      );
    }),
  );
  api.get(
    "/admin/institutes",
    route(async (req, res) =>
      res.json(
        await list(
          "SELECT * FROM institutes WHERE deleted_at IS NULL ORDER BY name",
        ),
      ),
    ),
  );
  api.post(
    "/admin/institutes",
    route(async (req, res) =>
      res
        .status(201)
        .json(
          (
            await list("INSERT INTO institutes(name) VALUES($1) RETURNING *", [
              field(req.body, "name", true),
            ])
          )[0],
        ),
    ),
  );
  api.delete(
    "/admin/institutes/:id",
    route(async (req, res) => {
      const result = await pool.query(
        "UPDATE institutes SET deleted_at=now() WHERE id=$1 AND deleted_at IS NULL",
        [req.params.id],
      );
      if (!result.rowCount) fail(404, "Institute missing");
      await audit(pool, req, "delete", "institute", req.params.id);
      res.sendStatus(204);
    }),
  );
  api.get(
    "/admin/analytics",
    route(async (req, res) => {
      const [daily, monthly, top, breakdown, [activity]] = await Promise.all([
        list(`SELECT to_char(created_at,'YYYY-MM-DD') label,kind,count(*)::int value FROM analytics_events
    WHERE kind IN ('signup','login','certificate_added','request_created') GROUP BY 1,2 ORDER BY 1`),
        list(
          "SELECT to_char(created_at,'YYYY-MM') label,count(*)::int value FROM analytics_events WHERE kind='signup' GROUP BY 1 ORDER BY 1",
        ),
        list(
          "SELECT details->>'institute' label,count(*)::int value FROM student_profiles WHERE coalesce(details->>'institute','')<>'' GROUP BY 1 ORDER BY 2 DESC,1 LIMIT 10",
        ),
        list(
          "SELECT status label,count(*)::int value FROM leave_requests GROUP BY status",
        ),
        list(
          "SELECT count(DISTINCT user_id)::int active FROM analytics_events WHERE created_at>=now()-interval '7 days'",
        ),
      ]);
      res.json({ daily, monthly, top, breakdown, active: activity.active });
    }),
  );
}
