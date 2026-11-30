import { beforeAll, afterAll, test, expect, jest } from "@jest/globals";
import request from "supertest";
import { randomUUID, randomBytes } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readFile, mkdtemp, readdir, unlink, rmdir } from "node:fs/promises";
if (
  !process.env.TEST_DATABASE_URL ||
  !new URL(process.env.TEST_DATABASE_URL).pathname.endsWith("_test")
)
  throw Error("Set TEST_DATABASE_URL to a dedicated database ending in _test");
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.JWT_SECRET = randomBytes(32).toString("hex");
process.env.SMTP_HOST = "mock";
process.env.NODE_ENV = "test";
process.env.STORAGE_DRIVER = "local";
const uploadDir = await mkdtemp(join(tmpdir(), "certrack-test-"));
process.env.UPLOAD_DIR = uploadDir;
const messages = [];
jest.unstable_mockModule("nodemailer", () => ({
  default: {
    createTransport: () => ({
      sendMail: async (m) => {
        messages.push(m);
        return { accepted: [m.to] };
      },
    }),
  },
}));
const { pool } = await import("../src/db.js");
const { app } = await import("../src/server.js");
const { hashToken } = await import("../src/mailer.js");
const http = request(app),
  prefix = randomUUID(),
  password = "CerTrackTest12!",
  accounts = {};
const auth = (method, path, who) =>
  http[method]("/api" + path).set(
    "Authorization",
    "Bearer " + accounts[who].token,
  );
async function make(role, key) {
  const email = key + prefix + "@example.test";
  const data = { name: key, email, role, password };
  await http.post("/api/auth/signup").send(data).expect(201);
  const { body } = await http.post("/api/auth/login").send(data).expect(200);
  accounts[key] = { ...body, email, data };
  return body;
}
beforeAll(async () => {
  for (const file of ["schema.sql", "migrations/002_features.sql"])
    await pool.query(
      await readFile(new URL("../" + file, import.meta.url), "utf8"),
    );
  for (const [role, key] of [
    ["student", "student"],
    ["student", "peer"],
    ["teacher", "teacher"],
    ["admin", "admin"],
  ])
    await make(role, key);
}, 30000);
afterAll(async () => {
  await pool.end();
  for (const filename of await readdir(uploadDir))
    await unlink(join(uploadDir, filename));
  await rmdir(uploadDir);
});
test("signup conflict, role mismatch, portal authorization and verification", async () => {
  await http.post("/api/auth/signup").send(accounts.student.data).expect(409);
  await http
    .post("/api/auth/login")
    .send({ ...accounts.student.data, role: "teacher" })
    .expect(401);
  await auth("get", "/teacher/students", "student").expect(403);
  await auth("post", "/student/requests", "student")
    .send({
      event_name: "Workshop",
      start_date: "2027-01-01",
      end_date: "2027-01-01",
    })
    .expect(403);
  const link = messages
    .find(
      (m) =>
        m.to === accounts.student.email && m.subject === "Verify your email",
    )
    .text.split("/")
    .pop();
  await http.post("/api/auth/verify").send({ token: link }).expect(204);
  await http.post("/api/auth/verify").send({ token: link }).expect(400);
});
test("private attachments, bad types and size, owner-only soft delete and restore", async () => {
  await auth("post", "/student/certificates", "student")
    .field("name", "Test")
    .attach("file", Buffer.from("invalid"), {
      filename: "a.png",
      contentType: "image/png",
    })
    .expect(400);
  await auth("post", "/student/certificates", "student")
    .field("name", "Test")
    .attach("file", Buffer.alloc(5242881), {
      filename: "a.pdf",
      contentType: "application/pdf",
    })
    .expect(413);
  const { body: c } = await auth("post", "/student/certificates", "student")
    .field("name", "Test")
    .attach("file", Buffer.from("%PDF-1.4\n%%EOF"), {
      filename: "a.pdf",
      contentType: "application/pdf",
    })
    .expect(201);
  await auth("get", c.file_url, "peer").expect(404);
  await auth("get", c.file_url, "teacher").expect(200);
  await auth("delete", "/student/certificates/" + c.id, "peer").expect(404);
  await auth("delete", "/student/certificates/" + c.id, "student").expect(204);
  expect(
    (await auth("get", "/student/certificates", "student")).body.some(
      (r) => r.id === c.id,
    ),
  ).toBe(false);
  await auth(
    "post",
    "/student/certificates/" + c.id + "/restore",
    "student",
  ).expect(204);
  await auth("get", c.file_url, "student").expect(200);
});
test("decisions are atomic, visible to owner, and only approved requests can be notified", async () => {
  const { body: r } = await auth("post", "/student/requests", "student")
    .send({
      event_name: "Workshop",
      start_date: "2027-01-01",
      end_date: "2027-01-09",
    })
    .expect(201);
  expect(r.flags).toContain("Longer than seven days");
  await auth("post", "/admin/requests/" + r.id + "/notify", "admin").expect(
    404,
  );
  await auth("post", "/teacher/requests/" + r.id + "/reject", "teacher")
    .send({ remark: "" })
    .expect(400);
  const results = await Promise.all(
    [1, 2].map(() =>
      auth("post", "/teacher/requests/" + r.id + "/approve", "teacher").send({
        remark: "Good luck",
      }),
    ),
  );
  expect(results.map((x) => x.status).sort()).toEqual([200, 404]);
  expect(
    (await auth("get", "/student/requests", "peer")).body.some(
      (x) => x.id === r.id,
    ),
  ).toBe(false);
  await auth("post", "/admin/requests/" + r.id + "/notify", "admin").expect(
    200,
  );
});
test("refresh rotation detects reuse and revokes the replacement", async () => {
  const login = await http.post("/api/auth/login").send(accounts.peer.data);
  const cookie = login.headers["set-cookie"][0].split(";")[0];
  const rotated = await http
    .post("/api/auth/refresh")
    .set("Cookie", cookie)
    .expect(200);
  await http.post("/api/auth/refresh").set("Cookie", cookie).expect(401);
  await http
    .post("/api/auth/refresh")
    .set("Cookie", rotated.headers["set-cookie"][0].split(";")[0])
    .expect(401);
});
test("reset tokens expire and can only be used once", async () => {
  const user = accounts.peer.user;
  for (const expired of [true, false]) {
    const token = randomBytes(32).toString("hex");
    await pool.query(
      "INSERT INTO account_tokens VALUES($1,$2,'reset',now()+$3::interval)",
      [hashToken(token), user.id, expired ? "-1 minute" : "30 minutes"],
    );
    await http
      .post("/api/auth/reset")
      .send({ token, password: "NewPassphrase12" })
      .expect(expired ? 400 : 204);
    await http
      .post("/api/auth/reset")
      .send({ token, password: "AnotherPassphrase12" })
      .expect(400);
  }
});
test("department routing, transactional bulk decisions, HOD override and withdrawal", async () => {
  await make("teacher", "hod");
  await make("teacher", "outside");
  const dept = "Engineering " + prefix;
  for (const key of ["student", "teacher", "hod", "outside"])
    await auth("put", "/" + accounts[key].user.role + "/profile", key)
      .send({
        name: key,
        department: key === "outside" ? "Other " + prefix : dept,
      })
      .expect(200);
  await auth("put", "/admin/users/" + accounts.hod.user.id, "admin")
    .send({ action: "hod", value: "true" })
    .expect(204);
  async function create() {
    return (
      await auth("post", "/student/requests", "student")
        .send({
          event_name: prefix,
          type: "Workshop",
          start_date: "2027-09-01",
          end_date: "2027-09-04",
        })
        .expect(201)
    ).body;
  }
  const first = await create(),
    second = await create(),
    third = await create();
  expect(second.flags).toContain("Overlaps another request");
  for (const k of ["teacher", "hod", "outside"]) {
    const list = (
      await auth("get", "/teacher/requests?status=pending", k).expect(200)
    ).body;
    expect(list.some((r) => r.id === first.id)).toBe(k !== "outside");
  }
  await auth(
    "post",
    "/student/requests/" + third.id + "/withdraw",
    "student",
  ).expect(204);
  await auth("post", "/teacher/bulk/approve", "teacher")
    .send({ ids: [first.id, third.id].join(","), remark: "Team permission" })
    .expect(404);
  await auth("post", "/teacher/bulk/approve", "teacher")
    .send({ ids: [first.id, second.id].join(","), remark: "Team permission" })
    .expect(204);
  await auth("post", "/teacher/requests/" + first.id + "/reject", "hod")
    .send({ remark: "Schedule conflict", override: "true" })
    .expect(200);
  await auth("post", "/teacher/requests/" + first.id + "/approve", "hod")
    .send({ override: "true" })
    .expect(404);
  const cal = (
    await auth(
      "get",
      "/teacher/calendar?month=2027-09&limit=31",
      "teacher",
    ).expect(200)
  ).body;
  expect(cal.rows).toHaveLength(4);
  await auth(
    "get",
    "/teacher/students/" + accounts.student.user.id,
    "outside",
  ).expect(404);
  expect(
    (
      await auth(
        "get",
        "/teacher/students/" + accounts.student.user.id,
        "teacher",
      ).expect(200)
    ).body.requests.total,
  ).toBeGreaterThan(1);
});
test("private portfolios, certificate expiry deduplication and PDF downloads", async () => {
  const {
    rows: [{ day }],
  } = await pool.query('SELECT (current_date+7)::date AS "day"');
  const c = (
    await auth("post", "/student/certificates", "student").send({
      name: "Public course",
      tags: "SQL,Git",
      expiry_date: day,
    })
  ).body;
  await http.get("/api/public/verify/" + c.verify_code).expect(404);
  await auth("put", "/student/certificates/" + c.id + "/visibility", "student")
    .send({ value: "true" })
    .expect(204);
  const publicRow = (
    await http.get("/api/public/verify/" + c.verify_code).expect(200)
  ).body;
  expect(Object.keys(publicRow).sort()).toEqual(
    ["name", "holder", "issue_date", "organization"].sort(),
  );
  const username = "s" + prefix.slice(0, 8);
  await auth("put", "/student/portfolio", "student")
    .send({ username, visible: "true" })
    .expect(204);
  expect(
    (await http.get("/api/public/portfolio/" + username)).body.certificates
      .total,
  ).toBe(1);
  const { expiryReminders } = await import("../src/convenience.js");
  await expiryReminders();
  await expiryReminders();
  expect(
    (
      await pool.query(
        "SELECT count(*)::int n FROM reminders_sent WHERE certificate_id=$1",
        [c.id],
      )
    ).rows[0].n,
  ).toBe(1);
  const n = (
    await auth("get", "/notifications?q=certificate&limit=10", "student")
  ).body;
  expect(n.unread).toBeGreaterThan(0);
  await auth("post", "/notifications/read", "student").expect(204);
  const pdf = await auth("post", "/student/resume.pdf", "student")
    .send({ name: "Test Student", skills: "SQL, Git" })
    .expect(200);
  expect(pdf.body.subarray(0, 4).toString()).toBe("%PDF");
  await auth("get", "/admin/export/analytics/csv", "admin").expect(200);
  await auth("get", "/admin/export/users/pdf?role=student", "admin").expect(
    200,
  );
  await auth("get", "/admin/audit?action=export", "admin").expect(200);
});
test("CSV preview and confirm, course bookmarks, suspension and institute restore", async () => {
  const email = "import" + prefix + "@example.test",
    csv = Buffer.from(
      "name,email,institute,department\nSample," +
        email +
        ",Test Institute,Engineering",
    );
  const preview = await auth("post", "/admin/import/preview", "admin")
    .attach("file", csv, "students.csv")
    .expect(200);
  expect(preview.body.rows[0].error).toBe("");
  await auth("post", "/admin/import/confirm", "admin")
    .attach("file", csv, "students.csv")
    .expect(200);
  expect(
    (
      await auth("post", "/admin/import/preview", "admin").attach(
        "file",
        csv,
        "students.csv",
      )
    ).body.rows[0].error,
  ).toBe("Duplicate email");
  const { body: item } = await auth("post", "/admin/feed", "admin")
    .send({
      title: "Demo course",
      type: "Course",
      topic: "Programming",
      link: "https://example.test/" + prefix,
    })
    .expect(201);
  await auth("post", "/student/feed/" + item.id + "/bookmark", "student")
    .send({ value: "true" })
    .expect(204);
  expect(
    (await auth("get", "/student/feed?q=" + prefix, "student")).status,
  ).toBe(200);
  const { body: i } = await auth("post", "/admin/institutes", "admin")
    .send({ name: prefix })
    .expect(201);
  await auth("put", "/admin/institutes/" + i.id, "admin")
    .send({ day_limit: "15", event_types: "Leave, Workshop" })
    .expect(204);
  await auth("delete", "/admin/institutes/" + i.id, "admin").expect(204);
  expect(
    (await auth("get", "/admin/deleted?q=" + prefix, "admin")).body.rows[0].id,
  ).toBe(i.id);
  await auth("post", "/admin/institutes/" + i.id + "/restore", "admin").expect(
    204,
  );
  await auth("put", "/admin/users/" + accounts.outside.user.id, "admin")
    .send({ action: "deactivate" })
    .expect(204);
  await http.post("/api/auth/login").send(accounts.outside.data).expect(401);
});
test("public institutes and contact messages work before login", async () => {
  const directory = await http.get("/api/institutes").expect(200);
  expect(directory.body.stats.institutes).toBe(
    directory.body.institutes.length,
  );
  const email = prefix + "@example.test";
  await http
    .post("/api/contact")
    .send({ name: "QA", email, message: "Campus support question" })
    .expect(201);
  const { rows } = await pool.query(
    "SELECT message FROM contact_messages WHERE email=$1",
    [email],
  );
  expect(rows.map((r) => r.message)).toEqual(["Campus support question"]);
  await pool.query("DELETE FROM contact_messages WHERE email=$1", [email]);
});
