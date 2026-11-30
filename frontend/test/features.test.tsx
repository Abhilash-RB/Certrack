// @vitest-environment jsdom
import { afterEach, test, expect, vi } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { Access } from "../src/session-ui";
import { Editor } from "../src/ui";
import { Bell } from "../src/convenience";
import * as data from "../src/data";
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
test("guard redirects missing or wrong-role sessions", async () => {
  vi.spyOn(data, "session").mockReturnValue({
    token: "demo",
    user: {
      id: "1",
      role: "student",
      name: "Test",
      email: "demo@example.test",
    },
  });
  render(
    <MemoryRouter initialEntries={["/teacher"]}>
      <Routes>
        <Route
          path="/teacher"
          element={<Access role="teacher">Private</Access>}
        />
        <Route path="/login" element={<p>Login screen</p>} />
      </Routes>
    </MemoryRouter>,
  );
  expect(await screen.findByText("Login screen")).toBeTruthy();
});
test("request form rejects reversed dates", async () => {
  const save = vi.fn();
  render(
    <Editor
      submit="Submit"
      fields={[
        { key: "start_date", type: "date" },
        { key: "end_date", type: "date" },
      ]}
      onSave={save}
    />,
  );
  fireEvent.change(screen.getByLabelText("Start date"), {
    target: { value: "2027-02-02" },
  });
  fireEvent.change(screen.getByLabelText("End date"), {
    target: { value: "2027-02-01" },
  });
  fireEvent.click(screen.getByRole("button"));
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(save).not.toHaveBeenCalled();
});
test("bell shows unread count, latest items and mark-all action", async () => {
  const api = vi.spyOn(data, "api").mockResolvedValue({
    rows: [
      {
        id: "1",
        title: "Request approved",
        body: "Workshop",
        link: "/student",
      },
    ],
    total: 1,
    unread: 1,
  });
  render(
    <MemoryRouter>
      <Bell />
    </MemoryRouter>,
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "Notifications, 1 unread" }),
  );
  expect(await screen.findByText("Request approved")).toBeTruthy();
  fireEvent.click(screen.getByText("Mark all as read"));
  expect(api).toHaveBeenCalledWith("/notifications/read", "POST");
});
test("demo users share decisions, notifications, tags and restored certificates", async () => {
  const saved = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => saved.get(k) ?? null,
    setItem: (k: string, v: string) => saved.set(k, v),
    removeItem: (k: string) => saved.delete(k),
  });
  try {
    const { demoLogin, demoApi } = await import("../src/demo");
    const login = (role: string, email = role + "@certrack.demo") =>
      demoLogin({ role, email, password: "CerTrackDemo12!" }).user;
    const s = login("student"),
      t = login("teacher"),
      a = login("admin");
    demoApi(s, "/student/certificates", "POST", {
      name: "Demo certificate",
      tags: "SQL, Git",
    });
    const certs = demoApi(
      s,
      "/student/certificates?q=Demo&tag=sql",
      "GET",
    ) as data.RecordItem[];
    expect(certs).toHaveLength(1);
    demoApi(s, "/student/certificates/" + certs[0].id, "DELETE");
    demoApi(a, "/admin/certificates/" + certs[0].id + "/restore", "POST");
    demoApi(s, "/student/requests", "POST", {
      event_name: "Demo workshop",
      start_date: "2027-01-01",
      end_date: "2027-01-09",
    });
    const queue = demoApi(
      t,
      "/teacher/requests?status=pending",
      "GET",
    ) as data.RecordItem[];
    const row = queue.find((r) => r.event_name === "Demo workshop")!;
    expect(row.flags?.length).toBeGreaterThan(0);
    demoApi(t, "/teacher/bulk/approve", "POST", {
      ids: row.id,
      remark: "Good luck",
    });
    expect(
      (demoApi(s, "/notifications", "GET") as { unread: number }).unread,
    ).toBe(2);
    demoApi(s, "/notifications/read", "POST");
    expect(
      (demoApi(s, "/notifications", "GET") as { unread: number }).unread,
    ).toBe(0);
    expect(
      (demoApi(s, "/student/feed/topics", "GET") as { total: number }).total,
    ).toBeGreaterThan(0);
  } finally {
    vi.unstubAllGlobals();
  }
});
test("demo seed powers each role and persists actions across logins", async () => {
  const records = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => records.get(k) ?? null,
    setItem: (k: string, v: string) => records.set(k, v),
  });
  try {
    const { demoLogin, demoApi } = await import("../src/demo");
    const login = (role: string) =>
      demoLogin({
        email: role + "@certrack.demo",
        role,
        password: "CerTrackDemo12!",
      }).user;
    const student = login("student"),
      teacher = login("teacher"),
      admin = login("admin");
    expect(demoApi(student, "/student/certificates", "GET")).toHaveLength(6);
    const requests = demoApi(
      student,
      "/student/requests",
      "GET",
    ) as data.RecordItem[];
    expect(requests).toHaveLength(5);
    expect(demoApi(student, "/student/balance", "GET")).toMatchObject({
      used: 4,
      day_limit: 10,
    });
    expect(demoApi(teacher, "/teacher/students", "GET")).toHaveLength(8);
    expect(
      demoApi(teacher, "/teacher/requests?status=pending", "GET"),
    ).toHaveLength(4);
    expect(demoApi(admin, "/admin/stats", "GET")).toMatchObject({
      students: 120,
      teachers: 14,
      institutes: 3,
      requests_today: 6,
      total_requests: 310,
      pending: 9,
    });
    expect(
      (demoApi(admin, "/admin/analytics", "GET") as data.Analytics).daily,
    ).toHaveLength(120);
    demoApi(
      student,
      "/student/requests/" +
        requests.find((r) => r.status === "pending")!.id +
        "/withdraw",
      "POST",
    );
    expect(
      (
        demoApi(
          login("student"),
          "/student/requests",
          "GET",
        ) as data.RecordItem[]
      ).filter((r) => r.status === "withdrawn"),
    ).toHaveLength(2);
    demoApi(admin, "/admin/institutes", "POST", { name: "Test College" });
    expect(demoApi(login("admin"), "/admin/institutes", "GET")).toHaveLength(4);
  } finally {
    vi.unstubAllGlobals();
  }
});
