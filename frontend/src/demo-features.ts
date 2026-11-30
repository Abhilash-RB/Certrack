import { demoKey } from "./demo/seed";
import type { Store, Owned } from "./demo";
import type { User, Fields } from "./data";
export const unhandled = Symbol("legacy-operation");
const uuid = () => crypto.randomUUID(),
  now = () => new Date().toISOString();
const eventTypes = [
  "Hackathon",
  "Competition",
  "Conference",
  "Workshop",
  "Sports",
  "Leave",
  "Other",
];
const roles = [
  {
    name: "Software engineer",
    skills: ["Programming", "Algorithms", "Git", "SQL"],
    certificates: ["CS50 Certificate"],
    courses: ["CS50x", "Git foundations", "Intro to SQL"],
  },
  {
    name: "Data analyst",
    skills: ["Python", "SQL", "Statistics"],
    certificates: ["Google Data Analytics Professional Certificate"],
    courses: ["Machine Learning Crash Course", "Intro to SQL", "Python basics"],
  },
  {
    name: "Frontend developer",
    skills: ["HTML", "CSS", "JavaScript"],
    certificates: ["Responsive Web Design Certification"],
    courses: [
      "Learn web development",
      "Responsive Web Design",
      "Accessibility fundamentals",
    ],
  },
];
export function eligibleTeachers(db: Store, owner: string) {
  const teachers = db.users.filter(
      (u) => u.role === "teacher" && u.is_active !== false,
    ),
    department = db.profiles[owner]?.department?.toLowerCase(),
    matched = teachers.filter(
      (t) =>
        department &&
        db.profiles[t.id]?.department?.toLowerCase() === department,
    );
  return matched.length ? matched : teachers;
}
export function notice(
  db: Store,
  id: string,
  title: string,
  body: string,
  link: string,
) {
  (db.notices ??= []).unshift({
    id: uuid(),
    user_id: id,
    title,
    body,
    link,
    created_at: now(),
    read_at: "",
  });
}
export function demoFeatures(
  db: Store,
  user: User,
  url: URL,
  method: string,
  b: Fields,
  save: () => void,
): unknown {
  const [, role, kind, id, action] = url.pathname.split("/"),
    q = url.searchParams,
    profile = db.profiles[user.id],
    needle = (q.get("q") || "").toLowerCase();
  function done(v: unknown = null) {
    save();
    return v;
  }
  function paged<T>(rows: T[]) {
    const list = rows.filter((r) =>
        JSON.stringify(r).toLowerCase().includes(needle),
      ),
      page = Number(q.get("page") || 1),
      limit = Math.min(100, Number(q.get("limit") || 20));
    return {
      rows: list.slice((page - 1) * limit, page * limit),
      total: list.length,
      page,
      limit,
    };
  }
  if (role === "notifications") {
    const notices = (db.notices || []).filter((n) => n.user_id === user.id);
    if (kind === "read") {
      notices.forEach((n) => (n.read_at = now()));
      return done();
    }
    return {
      ...paged(notices),
      unread: notices.filter((n) => !n.read_at).length,
    };
  }
  if (role !== user.role) return unhandled;
  if (kind === "roles") return paged(roles);
  if (kind === "balance") {
    const yr = new Date().getFullYear(),
      start = Date.parse(yr + "-01-01"),
      end = Date.parse(yr + "-12-31");
    const used = db.requests
        .filter((r) => r.user_id === user.id && r.status === "approved")
        .reduce(
          (a, r) =>
            a +
            Math.max(
              0,
              (Math.min(end, Date.parse(r.end_date!)) -
                Math.max(start, Date.parse(r.start_date!))) /
                86400000 +
                1,
            ),
          0,
        ),
      inst = db.institutes.find((i) => i.name === profile.institute);
    return {
      used,
      day_limit: inst?.day_limit ?? 10,
      event_types: inst?.event_types || eventTypes,
    };
  }
  if (kind === "portfolio") {
    if (method === "PUT") {
      if (b.visible === "true" && !/^[a-z0-9_-]{3,32}$/.test(b.username))
        throw Error(
          "Choose a username with 3–32 letters, numbers, hyphens or underscores",
        );
      profile.username = b.username;
      profile.visible = b.visible;
      return done();
    }
    return {
      username: profile.username,
      portfolio_public: profile.visible === "true",
    };
  }
  if (kind === "feed") {
    db.feed ??= [
      {
        id: "demo-course",
        title: "CS50x",
        type: "Course",
        topic: "Programming",
        source: "Harvard University",
        link: "https://cs50.harvard.edu/x/",
        deadline: "",
      },
      {
        id: "demo-contest",
        title: "Programming contests",
        type: "Contest",
        topic: "Programming",
        source: "Codeforces",
        link: "https://codeforces.com/contests",
        deadline: "",
      },
    ];
    if (id === "topics")
      return paged(
        [...new Set(db.feed.map((r) => r.topic).filter(Boolean))].map(
          (topic) => ({ topic }),
        ),
      );
    const pins = ((db.pins ??= {})[user.id] ??= []);
    if (method === "GET")
      return paged(
        db.feed
          .filter(
            (r) =>
              (!q.get("type") || r.type === q.get("type")) &&
              (!q.get("topic") || r.topic === q.get("topic")) &&
              (role === "admin" ||
                !r.deadline ||
                r.type === "Course" ||
                r.deadline >= now().slice(0, 10)),
          )
          .map((r) => ({ ...r, bookmarked: pins.includes(r.id) })),
      );
    if (role === "student" && action === "bookmark") {
      db.pins[user.id] =
        b.value === "true"
          ? [...new Set([...pins, id])]
          : pins.filter((k) => k !== id);
      return done();
    }
    if (role === "admin") {
      if (method === "DELETE") db.feed = db.feed.filter((r) => r.id !== id);
      else if (!/^https?:\/\//i.test(b.link))
        throw Error("Use an HTTP or HTTPS link");
      else if (id)
        Object.assign(
          db.feed.find((r) => r.id === id)!,
          b,
        );
      else db.feed.push({ ...b, id: uuid() });
      return done();
    }
  }
  if (kind === "certificates" && action === "visibility") {
    const c = db.certificates.find((r) => r.user_id === user.id && r.id === id);
    if (!c) throw Error("Certificate missing");
    c.is_public = b.value === "true";
    return done();
  }
  if (
    (kind === "certificates" || kind === "institutes") &&
    (method === "DELETE" || action === "restore")
  ) {
    const deleted = (db.deleted ??= []),
      type = kind === "institutes" ? "institute" : "certificate",
      rows = kind === "institutes" ? db.institutes : db.certificates;
    if (method === "DELETE") {
      const index = rows.findIndex(
        (r) =>
          r.id === id && (role === "admin" || (r as Owned).user_id === user.id),
      );
      if (index < 0) throw Error("Record missing");
      deleted.unshift({ kind: type, row: rows.splice(index, 1)[0] });
    } else {
      const idx = deleted.findIndex(
        (d) =>
          d.kind === type &&
          d.row.id === id &&
          (role === "admin" || (d.row as Owned).user_id === user.id),
      );
      if (idx < 0) throw Error("Deleted record missing");
      rows.push(deleted.splice(idx, 1)[0].row as Owned);
    }
    return done();
  }
  if (role === "admin") {
    if (kind === "deleted")
      return paged((db.deleted || []).map((d) => ({ ...d.row, kind: d.kind })));
    if (kind === "audit")
      return paged(
        [...db.events]
          .reverse()
          .filter(
            (e) =>
              (!q.get("action") || e.kind.includes(q.get("action")!)) &&
              (!q.get("date") || e.at.startsWith(q.get("date")!)),
          )
          .map((e, i) => ({
            id: i,
            action: e.kind,
            entity: "demo",
            actor: db.profiles[e.user_id]?.name,
            created_at: e.at,
          }))
          .filter((e) => !q.get("actor") || e.actor?.includes(q.get("actor")!)),
      );
    if (kind === "users" && id) {
      const u = db.users.find((u) => u.id === id);
      if (!u) throw Error("User missing");
      if (b.action === "reset")
        throw Error("Password reset email requires the live API.");
      if (b.action === "hod") u.is_hod = b.value === "true";
      if (b.action === "institute") db.profiles[id].institute = b.value;
      if (b.action === "deactivate" || b.action === "reactivate")
        u.is_active = b.action === "reactivate";
      return done();
    }
    if (kind === "institutes" && method === "PUT") {
      const r = db.institutes.find((r) => r.id === id);
      if (!r) throw Error("Institute missing");
      r.day_limit = Number(b.day_limit);
      r.event_types = b.event_types.split(",").map((t) => t.trim());
      return done();
    }
    if (kind === "import" || kind === "export")
      throw Error("Connect to the live API to import or export records.");
  }
  if (kind === "resume.pdf")
    throw Error("Connect to the live API to download a typeset PDF.");
  if (role === "student" && kind === "requests" && action === "withdraw") {
    const r = db.requests.find(
      (r) => r.id === id && r.user_id === user.id && r.status === "pending",
    );
    if (!r) throw Error("Pending request missing");
    r.status = "withdrawn";
    for (const t of eligibleTeachers(db, user.id))
      notice(db, t.id, "Request withdrawn", r.event_name!, "/teacher");
    return done();
  }
  if (role === "teacher") {
    const visible = (r: Owned) =>
      eligibleTeachers(db, r.user_id).some((u) => u.id === user.id);
    if (kind === "students" && id) {
      if (!eligibleTeachers(db, id).some((t) => t.id === user.id))
        throw Error("Student unavailable");
      return {
        profile: db.profiles[id],
        certificates: paged(db.certificates.filter((r) => r.user_id === id)),
        requests: paged(db.requests.filter((r) => r.user_id === id)),
      };
    }
    if (kind === "calendar") {
      const month = q.get("month") || now().slice(0, 7),
        rows = [];
      for (let i = 1; i <= 31; i++) {
        const day = month + "-" + String(i).padStart(2, "0"),
          hits = db.requests.filter(
            (r) =>
              visible(r) &&
              r.status === "approved" &&
              r.start_date! <= day &&
              r.end_date! >= day,
          );
        if (hits.length)
          rows.push({
            day,
            count: hits.length,
            names: hits.map((r) => db.profiles[r.user_id].name).join(", "),
          });
      }
      return paged(rows);
    }
    if (method === "POST" && (kind === "requests" || kind === "bulk")) {
      const ids = kind === "bulk" ? b.ids.split(",") : [id],
        decision = kind === "bulk" ? id : action,
        override = b.override === "true";
      if (decision === "reject" && !b.remark?.trim())
        throw Error("A rejection reason is required");
      const selected = ids.map((id) => db.requests.find((r) => r.id === id));
      for (const r of selected) {
        if (
          !r ||
          !visible(r) ||
          (!override && r.status !== "pending") ||
          (override &&
            (!user.is_hod ||
              r.overridden_at ||
              r.status === "pending" ||
              r.status === "withdrawn" ||
              r.approver === user.name ||
              db.profiles[r.user_id].department !== profile.department))
        )
          throw Error("Request unavailable");
      }
      for (const r of selected as Owned[]) {
        r.status = decision === "approve" ? "approved" : "rejected";
        r.remark = b.remark;
        r.approver = user.name;
        r.decided_at = now();
        if (override) r.overridden_at = now();
        notice(
          db,
          r.user_id,
          "Request " + r.status,
          r.event_name + " · " + (b.remark || ""),
          "/student?tab=Leave%20%2F%20event%20requests",
        );
        db.events.push({
          kind: "request_" + r.status,
          user_id: user.id,
          at: now(),
        });
      }
      return done();
    }
  }
  return unhandled;
}
export function demoPublic(path: string) {
  const db = JSON.parse(
    localStorage.getItem(demoKey) || "null",
  ) as Store | null;
  if (!db) throw Error("Public record unavailable offline");
  const url = new URL(path, "https://demo.local"),
    [, , kind, key] = url.pathname.split("/");
  if (kind === "verify") {
    const c = db.certificates.find((c) => c.verify_code === key && c.is_public);
    if (c)
      return {
        name: c.name,
        holder: db.profiles[c.user_id].name,
        issue_date: c.issue_date,
        organization: c.organization,
      };
  } else {
    const owner = Object.entries(db.profiles).find(
      ([, p]) => p.username === key && p.visible === "true",
    );
    if (owner) {
      const [id, p] = owner,
        rows = db.certificates
          .filter((c) => c.user_id === id && c.is_public)
          .filter((c) =>
            (c.name || "")
              .toLowerCase()
              .includes((url.searchParams.get("q") || "").toLowerCase()),
          )
          .map((c) => ({
            name: c.name,
            organization: c.organization,
            issue_date: c.issue_date,
            verify_code: c.verify_code,
          }));
      const page = Number(url.searchParams.get("page") || 1);
      return {
        profile: {
          name: p.name,
          bio: p.bio,
          skills: p.skills,
          github: p.github,
          linkedin: p.linkedin,
        },
        certificates: {
          rows: rows.slice((page - 1) * 20, page * 20),
          total: rows.length,
          limit: 20,
          page,
        },
      };
    }
  }
  throw Error("Public record unavailable offline");
}
