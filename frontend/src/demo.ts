import { demoKey, seedDemo } from "./demo/seed";
import {
  demoFeatures,
  unhandled,
  notice,
  eligibleTeachers,
} from "./demo-features";
import type { User, RecordItem, Fields, Point, Session } from "./data";
export type Owned = RecordItem & { user_id: string };
export type Store = {
  notices?: Fields[];
  feed?: Fields[];
  pins?: Record<string, string[]>;
  deleted?: { kind: string; row: Owned | RecordItem }[];
  users: User[];
  profiles: Record<string, Fields>;
  certificates: Owned[];
  requests: Owned[];
  institutes: RecordItem[];
  events: { kind: string; user_id: string; at: string }[];
};
const key = demoKey;
const now = () => new Date().toISOString();
const uid = () => crypto.randomUUID();
function save(db: Store) {
  localStorage.setItem(key, JSON.stringify(db));
}
function database(): Store {
  const existing = localStorage.getItem(key);
  if (existing) return JSON.parse(existing);
  const db = seedDemo();
  save(db);
  return db;
}
export async function resetDemo() {
  await (await import("./demo/files")).removeFiles();
  save(seedDemo());
}
export function demoLogin(body: Fields): Session {
  const db = database(),
    user = db.users.find(
      (u) =>
        u.email === body.email.trim().toLowerCase() && u.role === body.role,
    );
  if (!user || user.is_active === false || body.password !== "CerTrackDemo12!")
    throw new Error(
      "API unreachable. Use the demo credentials below to explore offline.",
    );
  db.events.push({ kind: "login", user_id: user.id, at: now() });
  save(db);
  const claims = { ...user, exp: Math.floor(Date.now() / 1000) + 604800 };
  const payload = btoa(
    Array.from(new TextEncoder().encode(JSON.stringify(claims)), (c) =>
      String.fromCharCode(c),
    ).join(""),
  );
  return { token: "demo." + payload + ".local", user, demo: true };
}
function counts(values: string[]): Point[] {
  const map = new Map<string, number>();
  values.forEach((v) => map.set(v, (map.get(v) || 0) + 1));
  return [...map]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([label, value]) => ({ label, value }));
}
export function demoApi(
  user: User,
  path: string,
  method: string,
  b: Fields = {},
): unknown {
  const db = database(),
    url = new URL(path, "https://demo.local"),
    [, role, kind, id, action] = url.pathname.split("/"),
    q = url.searchParams;
  const extra = demoFeatures(db, user, url, method, b, () => save(db));
  if (extra !== unhandled) return extra;
  if (role !== user.role) throw new Error("Role does not have access");
  const own = (row: Owned) => row.user_id === user.id;
  const event = (kind: string) =>
    db.events.push({ kind, user_id: user.id, at: now() });
  const finish = (value: unknown) => {
    save(db);
    return value;
  };
  const requests = db.requests.map((r) => ({
    ...r,
    student: db.profiles[r.user_id]?.name,
  }));
  if (kind === "profile") {
    if (method === "PUT") {
      db.profiles[user.id] = { ...db.profiles[user.id], ...b };
      db.users.find((u) => u.id === user.id)!.name = b.name;
      return finish(b);
    }
    return db.profiles[user.id];
  }
  if (role === "student" && kind === "certificates") {
    if (method === "GET")
      return db.certificates
        .filter(own)
        .filter(
          (r) =>
            (r.name + " " + r.organization)
              .toLowerCase()
              .includes((q.get("q") || "").toLowerCase()) &&
            (!q.get("tag") || r.tags?.includes(q.get("tag")!)),
        );
    if (method === "DELETE")
      db.certificates = db.certificates.filter((r) => !(r.id === id && own(r)));
    else {
      db.certificates.unshift({
        ...b,
        tags: (b.tags || "")
          .split(",")
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean),
        verify_code: uid(),
        id: uid(),
        user_id: user.id,
        created_at: now(),
      });
      event("certificate_added");
    }
    return finish(null);
  }
  if (kind === "requests") {
    if (role === "student") {
      if (method === "GET") return requests.filter(own);
      if (
        !b.event_name?.trim() ||
        !b.start_date ||
        !b.end_date ||
        b.end_date < b.start_date
      )
        throw new Error("Check your event name and dates");
      db.requests.unshift({
        ...b,
        id: uid(),
        user_id: user.id,
        status: "pending",
        created_at: now(),
      });
      const r = db.requests[0],
        days =
          1 + (Date.parse(b.end_date) - Date.parse(b.start_date)) / 86400000;
      r.flags = [
        ...(days > 7 ? ["Longer than seven days"] : []),
        ...(requests.some(
          (other) =>
            own(other) &&
            other.status !== "rejected" &&
            other.start_date! <= b.end_date &&
            other.end_date! >= b.start_date,
        )
          ? ["Overlaps another request"]
          : []),
      ];
      const balance = demoFeatures(
        db,
        user,
        new URL("https://demo.local/student/balance"),
        "GET",
        {},
        () => {},
      ) as { used: number; day_limit: number };
      r.balance_warning = balance.used + days > balance.day_limit;
      for (const t of eligibleTeachers(db, user.id))
        notice(db, t.id, "New request", b.event_name, "/teacher");
      event("request_created");
      return finish(null);
    }
    if (method === "GET") {
      const filtered = requests.filter(
        (r) => !q.get("status") || r.status === q.get("status"),
      );
      if (role === "teacher")
        return filtered
          .filter(
            (r) =>
              eligibleTeachers(db, r.user_id).some((t) => t.id === user.id) &&
              r.student
                ?.toLowerCase()
                .includes((q.get("q") || "").toLowerCase()) &&
              (!q.get("type") || r.type === q.get("type")) &&
              (!q.get("from") || r.end_date! >= q.get("from")!) &&
              (!q.get("to") || r.start_date! <= q.get("to")!),
          )
          .map((r) => ({
            ...r,
            can_override:
              !!user.is_hod &&
              r.approver !== user.name &&
              r.status !== "pending" &&
              !r.overridden_at &&
              db.profiles[user.id].department ===
                db.profiles[r.user_id].department,
          }));
      const page = Number(q.get("page") || 1),
        limit = Math.min(100, Number(q.get("limit") || 20));
      return {
        rows: filtered.slice((page - 1) * limit, page * limit),
        total: filtered.length,
        page,
        limit,
      };
    }
    const row = db.requests.find((r) => r.id === id);
    if (role === "admin" && row?.status === "approved" && action === "notify") {
      row.mail_sent = true;
      return finish(null);
    }
    if (
      role === "teacher" &&
      row?.status === "pending" &&
      (action === "approve" || action === "reject")
    ) {
      row.status = action === "approve" ? "approved" : "rejected";
      row.approver = db.profiles[user.id].name;
      row.decided_at = now();
      event("request_" + row.status);
      return finish(null);
    }
    throw new Error("Request is no longer available for this action");
  }
  if (role === "teacher" && kind === "students")
    return db.users
      .filter(
        (u) =>
          u.role === "student" &&
          eligibleTeachers(db, u.id).some((t) => t.id === user.id),
      )
      .map((u) => ({
        ...u,
        ...db.profiles[u.id],
        certificates: db.certificates.filter((r) => r.user_id === u.id).length,
        requests: requests.filter((r) => r.user_id === u.id).length,
      }));
  if (role === "admin") {
    if (kind === "users")
      return db.users.filter((u) => u.role === q.get("role"));
    if (kind === "institutes") {
      if (method === "GET") return db.institutes;
      if (method === "POST") {
        if (db.institutes.some((i) => i.name === b.name.trim()))
          throw new Error("Institute already exists");
        db.institutes.push({ id: uid(), name: b.name.trim() });
      } else db.institutes = db.institutes.filter((i) => i.id !== id);
      return finish(null);
    }
    if (kind === "stats")
      return {
        institutes: db.institutes.length,
        students: 105 + db.users.filter((u) => u.role === "student").length,
        teachers: db.users.filter((u) => u.role === "teacher").length,
        requests_today: requests.filter(
          (r) => r.created_at?.slice(0, 10) === now().slice(0, 10),
        ).length,
        total_requests: 285 + requests.length,
        pending: requests.filter((r) => r.status === "pending").length,
      };
    if (kind === "analytics") {
      const firstDay = new Date(Date.now() - 29 * 86400000)
        .toISOString()
        .slice(0, 10);
      const daily = [
        "signup",
        "login",
        "certificate_added",
        "request_created",
      ].flatMap((kind) =>
        counts(
          db.events
            .filter((e) => e.kind === kind && e.at.slice(0, 10) >= firstDay)
            .map((e) => e.at.slice(0, 10)),
        ).map((p) => ({ ...p, kind })),
      );
      return {
        daily,
        monthly: counts(
          db.events
            .filter((e) => e.kind === "signup")
            .map((e) => e.at.slice(0, 7)),
        ),
        top: counts(
          db.users
            .filter((u) => u.role === "student")
            .map((u) => db.profiles[u.id].institute)
            .filter(Boolean),
        )
          .sort((a, b) => b.value - a.value)
          .slice(0, 10),
        breakdown: counts(requests.map((r) => r.status!)),
        active: new Set(
          db.events
            .filter((e) => Date.parse(e.at) > Date.now() - 604800000)
            .map((e) => e.user_id),
        ).size,
      };
    }
  }
  throw new Error("Unknown demo operation");
}
