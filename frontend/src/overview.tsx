import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  Award,
  CalendarDays,
  CheckCheck,
  Clock,
  Users,
  ArrowUpRight,
  FileText,
} from "lucide-react";
import {
  api,
  errorText,
  type RecordItem,
  type User,
  type Analytics,
} from "./data";
import { Panel, RequestCard, useChange, Button, label } from "./ui";
import { Decision } from "./workflow";
type Balance = { used: number; day_limit: number };
export function Ring({
  value,
  max,
  caption,
}: {
  value: number;
  max: number;
  caption?: string;
}) {
  const radius = 23;
  return (
    <span className="ring">
      <svg width="56" height="56" viewBox="0 0 56 56" aria-hidden="true">
        <circle
          cx="28"
          cy="28"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeOpacity=".16"
          strokeWidth="3"
        />
        <circle
          cx="28"
          cy="28"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          pathLength="100"
          strokeDasharray={
            Math.max(0, Math.min(100, (100 * value) / Math.max(max, 1))) +
            " 100"
          }
          transform="rotate(-90 28 28)"
        />
      </svg>
      {caption && <small>{caption}</small>}
    </span>
  );
}
export function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}
export function dayDiff(date?: string) {
  return date
    ? Math.round(
        (Date.parse(date.slice(0, 10)) -
          Date.parse(new Date().toISOString().slice(0, 10))) /
          86400000,
      )
    : NaN;
}
function Metric({
  title,
  value,
  icon,
}: {
  title: string;
  value: number;
  icon: ReactNode;
}) {
  return (
    <Panel>
      {icon}
      <small>{title}</small>
      <strong className="metric">{value}</strong>
    </Panel>
  );
}
type Summary = {
  requests: RecordItem[];
  certs?: RecordItem[];
  balance?: Balance;
  approved?: RecordItem[];
  students?: number;
  rejected?: number;
  stats?: Record<string, number>;
  analytics?: Analytics;
};
async function summary(user: User): Promise<Summary> {
  if (user.role === "student") {
    const [requests, certs, balance] = await Promise.all([
      api<RecordItem[]>("/student/requests"),
      api<RecordItem[]>("/student/certificates"),
      api<Balance>("/student/balance"),
    ]);
    return { requests, certs, balance };
  }
  if (user.role === "teacher") {
    const [requests, approved, rejected, students] = await Promise.all([
      api<RecordItem[]>("/teacher/requests?status=pending"),
      api<RecordItem[]>("/teacher/requests?status=approved"),
      api<RecordItem[]>("/teacher/requests?status=rejected"),
      api<RecordItem[]>("/teacher/students"),
    ]);
    return {
      requests,
      approved,
      rejected: rejected.length,
      students: students.length,
    };
  }
  const [stats, analytics, page] = await Promise.all([
    api<Record<string, number>>("/admin/stats"),
    api<Analytics>("/admin/analytics"),
    api<{ rows: RecordItem[] }>("/admin/requests?page=1&limit=5"),
  ]);
  return { requests: page.rows, stats, analytics };
}
export function Overview({ user }: { user: User }) {
  const { version, change } = useChange(),
    [data, set] = useState<Summary>(),
    [error, err] = useState(""),
    [retry, again] = useState(0);
  useEffect(() => {
    let live = true;
    err("");
    summary(user)
      .then((v) => {
        if (live) set(v);
      })
      .catch((e) => {
        if (live) err(errorText(e));
      });
    return () => {
      live = false;
    };
  }, [user.id, user.role, version, retry]);
  if (error)
    return (
      <Panel>
        <p role="alert">{error}</p>
        <Button onClick={() => again((n) => n + 1)}>Retry</Button>
      </Panel>
    );
  if (!data)
    return (
      <div className="skeleton" aria-label="Loading overview" role="status" />
    );
  const {
    requests,
    certs = [],
    balance,
    approved = [],
    stats,
    analytics,
  } = data;
  const now = new Date(),
    hour = now.getHours(),
    greeting = hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening";
  const expiring = certs.filter(
      (r) => dayDiff(r.expiry_date) >= 0 && dayDiff(r.expiry_date) <= 30,
    ),
    declined = requests.filter((r) => r.status === "rejected" && r.remark);
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  const week = approved.filter(
    (r) =>
      r.start_date! <= sunday.toISOString().slice(0, 10) &&
      r.end_date! >= monday.toISOString().slice(0, 10),
  );
  const activity = [
    ...certs.map((c) => ({ id: c.id, name: c.name, date: c.created_at })),
    ...requests.map((r) => ({
      id: r.id,
      name: r.event_name + " · " + r.status,
      date: r.decided_at || r.created_at,
    })),
  ]
    .sort((a, b) => (b.date || "").localeCompare(a.date || ""))
    .slice(0, 6);
  return (
    <div className="stack">
      <h2>
        Good {greeting}, {user.name.replace(/^Dr\.\s*/, "").split(" ")[0]}.
      </h2>
      {balance ? (
        <>
          <div className="overview-metrics">
            <Metric
              title="Certificates"
              value={certs.length}
              icon={<Award />}
            />
            <Metric
              title="Pending requests"
              value={requests.filter((r) => r.status === "pending").length}
              icon={<Clock />}
            />
            <Metric
              title="Approved requests"
              value={requests.filter((r) => r.status === "approved").length}
              icon={<CheckCheck />}
            />
            <Metric
              title="Leave days left"
              value={Math.max(0, balance.day_limit - balance.used)}
              icon={<Ring value={balance.used} max={balance.day_limit} />}
            />
          </div>
          <Panel>
            <div className="row spread">
              <div>
                <small>🔥 Activity streak</small>
                <strong className="metric" style={{ fontSize: '28px' }}>
                  {(() => {
                    const dates = new Set(
                      [...certs.map(c => c.created_at?.slice(0, 10)),
                       ...requests.map(r => r.created_at?.slice(0, 10))]
                        .filter(Boolean)
                    );
                    let streak = 0;
                    const d = new Date();
                    for (let i = 0; i < 365; i++) {
                      const check = new Date(d);
                      check.setDate(check.getDate() - i);
                      if (dates.has(check.toISOString().slice(0, 10))) streak++;
                      else if (i > 0) break;
                    }
                    return streak + (streak === 1 ? ' day' : ' days');
                  })()}
                </strong>
              </div>
              <small>Keep uploading certificates and submitting requests!</small>
            </div>
          </Panel>
          <div className="row">
            {[
              ["Add certificate", "certificates?new=1"],
              ["New request", "requests?new=1"],
              ["Build resume", "resume"],
            ].map(([title, path]) => (
              <Link
                key={path}
                className="button liquid-glass"
                to={"/student/" + path}
              >
                {title}
                <ArrowUpRight size={16} />
              </Link>
            ))}
          </div>
          <div className="overview-pair">
            <Panel>
              <h3>Needs attention</h3>
              {expiring.map((c) => (
                <p key={c.id}>
                  <Link to="/student/certificates">
                    {c.name} · Expires in {dayDiff(c.expiry_date)} days
                  </Link>
                </p>
              ))}
              {declined.map((r) => (
                <p key={r.id}>
                  <Link to="/student/requests">
                    {r.event_name} · {r.remark}
                  </Link>
                </p>
              ))}
              {!expiring.length && !declined.length && (
                <p>You’re all caught up.</p>
              )}
            </Panel>
            <Panel>
              <h3>Recent activity</h3>
              {activity.length ? (
                activity.map((r) => (
                  <p key={r.id}>
                    {r.name} <small>{r.date?.slice(0, 10)}</small>
                  </p>
                ))
              ) : (
                <p>Your certificates and requests will appear here.</p>
              )}
            </Panel>
          </div>
        </>
      ) : stats && analytics ? (
        <>
          <div className="stats">
            {Object.entries(stats).map(([k, v]) => (
              <Metric key={k} title={label(k)} value={v} icon={<FileText />} />
            ))}
          </div>
          <Panel>
            <h3>Requests per day</h3>
            <Sparkline
              points={analytics.daily
                .filter((p) => p.kind === "request_created")
                .map((p) => p.value)}
            />
          </Panel>
          <h3>Latest requests</h3>
          {requests.length ? (
            requests.map((r) => <RequestCard key={r.id} r={r} />)
          ) : (
            <Panel>
              <p>No requests yet.</p>
            </Panel>
          )}
        </>
      ) : (
        <>
          <div className="overview-metrics">
            <Metric title="Pending" value={requests.length} icon={<Clock />} />
            <Metric
              title="Approved this month"
              value={
                approved.filter(
                  (r) =>
                    r.decided_at?.slice(0, 7) === now.toISOString().slice(0, 7),
                ).length
              }
              icon={<CheckCheck />}
            />
            <Metric
              title="Rejected"
              value={data.rejected || 0}
              icon={<CalendarDays />}
            />
            <Metric
              title="Students"
              value={data.students || 0}
              icon={<Users />}
            />
          </div>
          <h3>Oldest pending requests</h3>
          {requests.length ? (
            [...requests]
              .sort((a, b) =>
                (a.created_at || "").localeCompare(b.created_at || ""),
              )
              .slice(0, 3)
              .map((r) => (
                <RequestCard key={r.id} r={r}>
                  {(["approve", "reject"] as const).map((action) => (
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
              ))
          ) : (
            <Panel>
              <p>No requests awaiting review.</p>
            </Panel>
          )}
          <Panel>
            <h3>Away this week</h3>
            {week.length ? (
              week.map((r) => (
                <p key={r.id}>
                  {r.student} · {r.start_date} – {r.end_date}
                </p>
              ))
            ) : (
              <p>No approved leave this week.</p>
            )}
          </Panel>
        </>
      )}
    </div>
  );
}
function Sparkline({ points }: { points: number[] }) {
  if (!points.length) return <p>No request activity yet.</p>;
  const max = Math.max(1, ...points);
  return (
    <svg
      width="100%"
      height="64"
      viewBox="0 0 300 64"
      preserveAspectRatio="none"
      role="img"
      aria-label={"Requests per day: " + points.join(", ")}
    >
      <polyline
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        vectorEffect="non-scaling-stroke"
        points={points
          .map(
            (v, i) =>
              (i * 300) / Math.max(1, points.length - 1) +
              "," +
              (60 - (v / max) * 54),
          )
          .join(" ")}
      />
    </svg>
  );
}
