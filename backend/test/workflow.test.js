import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

// Run against a disposable, seeded database. This creates users and activity records.
const base = process.env.CERTRACK_TEST_API;
test(
  "certificate ownership, concurrent decisions and admin reporting",
  { skip: !base },
  async () => {
    async function call(
      path,
      { method = "GET", body, token, status = 200 } = {},
    ) {
      const response = await fetch(base + path, {
        method,
        headers: {
          ...(body ? { "Content-Type": "application/json" } : {}),
          ...(token ? { Authorization: "Bearer " + token } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      const result = response.status === 204 ? null : await response.json();
      assert.equal(response.status, status, JSON.stringify(result));
      return result;
    }
    async function login(role, email = role + "@certrack.demo") {
      return (
        await call("/auth/login", {
          method: "POST",
          body: { role, email, password: "CerTrackDemo12!" },
        })
      ).token;
    }
    await call("/health");
    await call("/student/profile", { status: 401 });
    const email = randomUUID() + "@example.test",
      signup = {
        name: "Test student",
        email,
        role: "student",
        password: "CerTrackDemo12!",
      };
    await call("/auth/signup", { method: "POST", body: signup, status: 201 });
    await call("/auth/signup", { method: "POST", body: signup, status: 409 });
    const student = await login("student"),
      peer = await login("student", email),
      teacher = await login("teacher"),
      admin = await login("admin");
    await call("/admin/stats", { token: student, status: 403 });
    await call("/student/profile", {
      method: "PUT",
      token: student,
      body: {
        name: "Test student",
        institute: "Northbridge Institute",
        roll_number: "QA-17",
      },
    });
    assert.equal(
      (await call("/student/profile", { token: student })).roll_number,
      "QA-17",
    );
    const cert = await call("/student/certificates", {
      method: "POST",
      token: student,
      body: { name: "Test certificate" },
      status: 201,
    });
    assert(
      (await call("/student/certificates", { token: student })).some(
        (r) => r.id === cert.id,
      ),
    );
    await call("/student/certificates/" + cert.id, {
      method: "DELETE",
      token: peer,
      status: 404,
    });
    await call("/student/certificates/" + cert.id, {
      method: "DELETE",
      token: student,
      status: 204,
    });
    const request = {
      event_name: "Test competition",
      start_date: "2027-01-12",
      end_date: "2027-01-14",
      notes: "Team entry",
      proof: "invitation.pdf",
    };
    await call("/student/requests", {
      method: "POST",
      token: student,
      body: { ...request, end_date: "2027-01-01" },
      status: 400,
    });
    const row = await call("/student/requests", {
      method: "POST",
      token: student,
      body: request,
      status: 201,
    });
    assert.equal(row.status, "pending");
    assert(
      !(await call("/student/requests", { token: peer })).some(
        (r) => r.id === row.id,
      ),
    );
    assert(
      (await call("/teacher/requests?status=pending", { token: teacher })).some(
        (r) => r.id === row.id,
      ),
    );
    await call("/admin/requests/" + row.id + "/notify", {
      method: "POST",
      token: admin,
      status: 404,
    });
    const decisions = await Promise.all(
      [0, 1].map(() =>
        fetch(base + "/teacher/requests/" + row.id + "/approve", {
          method: "POST",
          headers: { Authorization: "Bearer " + teacher },
        }),
      ),
    );
    assert.deepEqual(decisions.map((r) => r.status).sort(), [200, 404]);
    const decided = (await call("/student/requests", { token: student })).find(
      (r) => r.id === row.id,
    );
    assert(decided.decided_at && decided.approver);
    assert.equal(decided.status, "approved");
    const notice = await fetch(base + "/admin/requests/" + row.id + "/notify", {
      method: "POST",
      headers: { Authorization: "Bearer " + admin },
    });
    assert([200, 503].includes(notice.status));
    const page = await call("/admin/requests?status=approved&limit=200", {
      token: admin,
    });
    assert.equal(page.limit, 100);
    assert.equal(page.rows.find((r) => r.id === row.id).mail_sent, notice.ok);
    const { id } = await call("/admin/institutes", {
      method: "POST",
      token: admin,
      body: { name: randomUUID() },
      status: 201,
    });
    await call("/admin/institutes/" + id, {
      token: admin,
      method: "DELETE",
      status: 204,
    });
    assert(
      (await call("/teacher/students", { token: teacher })).some(
        (s) => s.roll_number === "QA-17",
      ),
    );
    assert(
      (await call("/admin/users?role=student", { token: admin })).every(
        (u) => !("password_hash" in u),
      ),
    );
    const stats = await call("/admin/analytics", { token: admin });
    assert(
      stats.active >= 4 &&
        stats.daily.some((p) => p.kind === "certificate_added"),
    );
    assert.equal(
      (await call("/auth/forgot", { method: "POST", body: { email } })).message,
      (
        await call("/auth/forgot", {
          method: "POST",
          body: { email: "missing@example.test" },
        })
      ).message,
    );
  },
);
