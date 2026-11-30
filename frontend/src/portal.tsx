import {
  LayoutDashboard,
  Award,
  CalendarDays,
  BookOpen,
  FileText,
  UserRound,
  Clock,
  CheckCheck,
  XCircle,
  Users,
  School,
  ChartLine,
  History,
  Archive,
  List,
  LogOut,
} from "lucide-react";
import { initials } from "./overview";
import { Overview } from "./overview";
import { resetDemo } from "./demo";
import { DeleteDialog } from "./components/ui/alert-dialog";
import { toast } from "sonner";
import { Feed } from "./showcase";
import { VerificationBanner } from "./session-ui";
import { Audit, Deleted, Calendar, StudentDetail } from "./power";
import { Bell } from "./convenience";
import { Decision } from "./workflow";
import { useState, useEffect, lazy, Suspense } from "react";
import {
  Link,
  Navigate,
  useParams,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import { Brand } from "./brand";
import {
  signOut,
  session,
  storeSession,
  type User,
  type RecordItem,
} from "./data";
import { Button, Empty, Loader, RequestCard, Table, useChange } from "./ui";
import {
  Certificates,
  Profile,
  StudentRequests,
  Courses,
  Resume,
} from "./student";
const Admin = lazy(() =>
  import("./admin").then((m) => ({
    default: ({ tab }: { tab: string }) => {
      const View =
        {
          "Courses and contests": () => <Feed admin />,
          "Audit log": Audit,
          "Recently deleted": Deleted,
          Dashboard: m.Dashboard,
          "All requests": m.AllRequests,
          Institutes: m.Institutes,
          Users: m.Users,
          Analytics: m.AnalyticsPage,
        }[tab] || m.Dashboard;
      return <View />;
    },
  })),
);
const tabs = {
  student: [
    "Overview",
    "Certificates",
    "Leave / event requests",
    "Courses and contests",
    "Resume builder",
    "Profile",
  ],
  teacher: [
    "Overview",
    "Pending",
    "Approved",
    "Rejected",
    "Students",
    "Calendar",
    "Profile",
  ],
  admin: [
    "Overview",
    "All requests",
    "Institutes",
    "Users",
    "Analytics",
    "Audit log",
    "Recently deleted",
    "Courses and contests",
    "Profile",
  ],
};
const tabInfo = {
  Overview: [LayoutDashboard, "Your recent activity and next steps."],
  Certificates: [
    Award,
    "Manage credentials, verification links and expiry dates.",
  ],
  "Leave / event requests": [
    CalendarDays,
    "Track your balance and follow each decision.",
  ],
  "Courses and contests": [
    BookOpen,
    "Browse learning opportunities and upcoming competitions.",
  ],
  "Resume builder": [FileText, "Build your resume from your academic record."],
  Profile: [UserRound, "Manage your personal and academic details."],
  Pending: [Clock, "Review requests awaiting a decision."],
  Approved: [CheckCheck, "Browse approved leave and event requests."],
  Rejected: [XCircle, "Review declined requests and decision notes."],
  Students: [Users, "Explore student records in your department."],
  Calendar: [CalendarDays, "See approved absences by date."],
  "All requests": [List, "Monitor requests and notify students."],
  Institutes: [School, "Maintain institutes and their leave policies."],
  Users: [Users, "Manage accounts and teaching roles."],
  Analytics: [ChartLine, "Explore activity and approval trends."],
  "Audit log": [History, "Inspect recent administrative activity."],
  "Recently deleted": [Archive, "Review records available for restoration."],
} as const;
const slug = (tab: string) =>
  ({
    "Leave / event requests": "requests",
    "Resume builder": "resume",
    "Courses and contests": "courses",
    "All requests": "requests",
  })[tab] || tab.toLowerCase().replaceAll(" ", "-");
function Queue({ status }: { status: string }) {
  const { version, change } = useChange();
  const [filters, set] = useState({ q: "", from: "", to: "", type: "" }),
    [selected, select] = useState<string[]>([]);
  return (
    <>
      <div className="form-grid">
        {Object.entries(filters).map(([k, v]) => (
          <label key={k}>
            {
              { q: "Student name", from: "From", to: "To", type: "Event type" }[
                k as keyof typeof filters
              ]
            }
            <input
              type={k === "from" || k === "to" ? "date" : "text"}
              value={v}
              onChange={(e) => {
                set({ ...filters, [k]: e.target.value });
                select([]);
              }}
            />
          </label>
        ))}
      </div>
      <Loader<RecordItem[]>
        path={
          "/teacher/requests?" + new URLSearchParams({ status, ...filters })
        }
        version={version}
      >
        {(rows) =>
          rows.length ? (
            <div className="queue-grid">
              {rows.map((r) => (
                <RequestCard key={r.id} r={r}>
                  {status === "pending" && (
                    <label>
                      <input
                        type="checkbox"
                        aria-label={"Select " + r.event_name}
                        checked={selected.includes(r.id)}
                        onChange={(e) =>
                          select(
                            e.target.checked
                              ? [...selected, r.id]
                              : selected.filter((id) => id !== r.id),
                          )
                        }
                      />
                    </label>
                  )}
                  {r.can_override && (
                    <Decision
                      override
                      action={status === "approved" ? "reject" : "approve"}
                      onDecide={(remark) =>
                        change(
                          "/teacher/requests/" +
                            r.id +
                            "/" +
                            (status === "approved" ? "reject" : "approve"),
                          "POST",
                          { remark, override: "true" },
                          "Decision updated",
                        )
                      }
                    />
                  )}{" "}
                  {status === "pending" &&
                    (["approve", "reject"] as const).map((action) => (
                      <Decision
                        key={action}
                        action={action}
                        onDecide={(remark) =>
                          change(
                            "/teacher/requests/" + r.id + "/" + action,
                            "POST",
                            { remark },
                            "Decision saved",
                          )
                        }
                      />
                    ))}
                </RequestCard>
              ))}
            </div>
          ) : (
            <Empty>
              {status === "pending"
                ? "You’re all caught up. New requests will appear here."
                : "No " + status + " requests yet."}
            </Empty>
          )
        }
      </Loader>
      {status === "pending" && !!selected.length && (
        <div className="bulk liquid-glass row">
          <span>{selected.length} selected</span>
          {(["approve", "reject"] as const).map((a) => (
            <Decision
              key={a}
              action={a}
              onDecide={async (remark) => {
                const ok = await change(
                  "/teacher/bulk/" + a,
                  "POST",
                  { ids: selected.join(","), remark },
                  "Bulk decision saved",
                );
                if (ok) select([]);
                return ok;
              }}
            />
          ))}
        </div>
      )}
    </>
  );
}
function QuickSearch({ role }: { role: string }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
      if (e.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, []);

  if (!open) return null;

  const items = (tabs[role as keyof typeof tabs] || []).map((t) => ({
    label: t,
    path: "/" + role + "/" + slug(t),
    icon: tabInfo[t as keyof typeof tabInfo]?.[0],
    desc: String(tabInfo[t as keyof typeof tabInfo]?.[1] || ""),
  }));

  const filtered = query
    ? items.filter((i) => i.label.toLowerCase().includes(query.toLowerCase()))
    : items;

  return (
    <>
      <div className="overlay" onClick={() => setOpen(false)} />
      <div className="dialog quick-search" role="dialog" aria-label="Quick navigation">
        <input
          autoFocus
          placeholder="Search pages… (Esc to close)"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && filtered.length) {
              navigate(filtered[0].path);
              setOpen(false);
              setQuery("");
            }
          }}
        />
        <div className="stack" style={{ marginTop: "12px", gap: "4px" }}>
          {filtered.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.label}
                to={item.path}
                onClick={() => { setOpen(false); setQuery(""); }}
                className="quick-search-item"
              >
                {Icon && <Icon size={16} />}
                <div>
                  <strong>{item.label}</strong>
                  <small>{item.desc}</small>
                </div>
              </Link>
            );
          })}
          {!filtered.length && <p>No matching pages.</p>}
        </div>
      </div>
    </>
  );
}

export function Portal({ user, demo }: { user: User; demo: boolean }) {
  const [student, pick] = useState("");
  const [name, setName] = useState(user.name),
    [search] = useSearchParams(),
    navigate = useNavigate();
  const options = tabs[user.role],
    segment = useParams()["*"] || "",
    saved = sessionStorage.getItem("certrack.tab." + user.role);
  const legacy = search.get("tab"),
    tab =
      options.find((t) => slug(t) === segment) ||
      options.find((t) => t === legacy) ||
      options.find((t) => !segment && !legacy && slug(t) === saved) ||
      "Overview";
  useEffect(() => {
    if (segment === slug(tab))
      sessionStorage.setItem("certrack.tab." + user.role, segment);
  }, [segment, tab, user.role]);
  if (segment !== slug(tab))
    return <Navigate replace to={"/" + user.role + "/" + slug(tab)} />;
  function updateName(name: string) {
    setName(name);
    const s = session();
    if (s) storeSession({ ...s, user: { ...s.user, name } });
  }
  async function endSession(all = false) {
    try {
      await signOut(all);
    } catch {
      toast.error(
        all
          ? "Signed out here. Reconnect to revoke sessions on other devices."
          : "Signed out on this device.",
      );
    } finally {
      navigate("/login", { replace: true });
    }
  }
  let view;
  if (tab === "Overview") view = <Overview user={user} />;
  else if (user.role === "admin" && tab === "Profile")
    view = (
      <section className="panel liquid-glass">
        <div className="row">
          <span className="avatar large">{initials(name)}</span>
          <div>
            <h2>{name}</h2>
            <p>{user.email}</p>
            <p>Administrator</p>
          </div>
        </div>
      </section>
    );
  else if (user.role === "admin")
    view = (
      <Suspense fallback={<div className="skeleton" />}>
        <Admin tab={tab} />
      </Suspense>
    );
  else if (tab === "Profile")
    view = <Profile role={user.role} onName={updateName} />;
  else if (user.role === "teacher")
    view =
      tab === "Calendar" ? (
        <Calendar />
      ) : tab === "Students" ? (
        <Loader<RecordItem[]> path="/teacher/students">
          {(rows) => (
            <Table
              rows={rows}
              onRow={pick}
              columns={[
                "name",
                "roll_number",
                "degree",
                "branch",
                "certificates",
                "requests",
              ]}
            />
          )}
        </Loader>
      ) : (
        <Queue key={tab} status={tab.toLowerCase()} />
      );
  else {
    const View =
      {
        Certificates: Certificates,
        "Leave / event requests": StudentRequests,
        "Courses and contests": Courses,
        "Resume builder": Resume,
      }[tab] || Certificates;
    view = <View />;
  }
  return (
    <>
      <header className="topbar">
        <Brand />
        <nav className="tabs" aria-label={user.role + " portal"}>
          {options.map((t) => {
            const Icon = tabInfo[t as keyof typeof tabInfo][0];
            return (
              <Link
                key={t}
                aria-current={t === tab ? "page" : undefined}
                to={"/" + user.role + "/" + slug(t)}
              >
                <Icon size={15} />
                {t}
              </Link>
            );
          })}
        </nav>
        <div className="actions">
          <button
            className="liquid-glass kbd-hint-btn"
            onClick={() => {
              window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }));
            }}
            aria-label="Quick search"
            style={{ padding: '6px 12px', fontSize: '13px', gap: '4px' }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
            <span className="kbd-hint">⌘K</span>
          </button>
          <Bell />
          <span className="avatar" aria-hidden="true">
            {initials(name)}
          </span>
          <span className="account-name">{name}</span>
          <Button onClick={() => void endSession()}>
            <LogOut size={15} /> Log out
          </Button>
        </div>
      </header>
      <main className="portal wrap">
        {!demo && user.email_verified === false && <VerificationBanner />}
        {demo && (
          <details className="demo-banner liquid-glass">
            <summary>Demo mode</summary>
            <DeleteDialog
              name="demo data"
              action="Reset demo data"
              disabled={false}
              description="Restore the sample records for all three demo roles on this device."
              onDelete={() => {
                void resetDemo()
                  .then(() => location.reload())
                  .catch(() => toast.error("Unable to reset demo data"));
              }}
            />
          </details>
        )}
        <header className="page-heading">
          <div className="row spread">
            <h1>{tab}</h1>
            {user.role === "student" &&
              ["Certificates", "Leave / event requests"].includes(tab) && (
                <Link className="button liquid-glass" to={"?new=1"}>
                  <FileText size={15} />
                  {tab === "Certificates" ? "Add certificate" : "New request"}
                </Link>
              )}
          </div>
          <p>{tabInfo[tab as keyof typeof tabInfo][1]}</p>
        </header>
        {view}
        {(tab === "Profile" ||
          (user.role === "admin" && tab === "Overview")) && (
          <Button onClick={() => void endSession(true)}>
            Log out of all devices
          </Button>
        )}
        {student && <StudentDetail id={student} close={() => pick("")} />}
      </main>
      <QuickSearch role={user.role} />
    </>
  );
}
