import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, errorText, session, type Fields } from "./data";
import { toast } from "sonner";
import { Button, Panel } from "./ui";
export type Page<T> = { rows: T[]; total: number; page: number; limit: number };
type Notice = {
  id: string;
  title: string;
  body: string;
  link: string;
  read_at?: string;
};
export function Pager({
  page,
  set,
  total,
  limit = 20,
}: {
  page: number;
  set: (n: number) => void;
  total: number;
  limit?: number;
}) {
  return total > limit ? (
    <div className="row">
      <Button disabled={page <= 1} onClick={() => set(page - 1)}>
        Previous
      </Button>
      <span>
        {page} / {Math.ceil(total / limit)}
      </span>
      <Button disabled={page * limit >= total} onClick={() => set(page + 1)}>
        Next
      </Button>
    </div>
  ) : null;
}
export function Bell({ full = false }: { full?: boolean }) {
  const [tick, bump] = useState(0),
    [open, set] = useState(false),
    [q, search] = useState(""),
    [page, go] = useState(1),
    [data, load] = useState<(Page<Notice> & { unread: number }) | null>(null),
    [error, err] = useState("");
  useEffect(() => {
    const t = setInterval(() => bump((n) => n + 1), 30000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    let live = true;
    api<Page<Notice> & { unread: number }>(
      "/notifications?" +
        new URLSearchParams({
          q,
          page: String(page),
          limit: full ? "20" : "10",
        }),
    )
      .then((d) => {
        if (live) {
          load(d);
          err("");
        }
      })
      .catch((e) => {
        if (live) err(errorText(e));
      });
    return () => {
      live = false;
    };
  }, [tick, q, page, full]);
  const contents = (
    <>
      {full && (
        <input
          aria-label="Search notifications"
          placeholder="Search notifications"
          value={q}
          onChange={(e) => {
            search(e.target.value);
            go(1);
          }}
        />
      )}
      {error ? (
        <p role="alert">{error}</p>
      ) : !data ? (
        <div className="skeleton" />
      ) : (
        <>
          {data.rows.map((r) => (
            <p key={r.id}>
              <Link to={r.link}>
                <strong>{r.title}</strong>
                <br />
                {r.body}
              </Link>
            </p>
          ))}
          {!data.rows.length && <p>You’re all caught up.</p>}
          <Button
            disabled={!data.unread}
            onClick={async () => {
              try {
                await api("/notifications/read", "POST");
                bump((n) => n + 1);
              } catch (e) {
                toast.error(errorText(e));
              }
            }}
          >
            Mark all as read
          </Button>
          {full && <Pager page={page} set={go} total={data.total} />}
        </>
      )}
      {!full && <Link to="/notifications">View all notifications</Link>}
    </>
  );
  if (full)
    return (
      <main className="wrap stack">
        <Link to={"/" + session()?.user.role}>← Back to portal</Link>
        <h1>Notifications</h1>
        {session()?.demo && <span>Demo mode</span>}
        <Panel>{contents}</Panel>
      </main>
    );
  return (
    <div className="bell">
      <button
        aria-label={"Notifications, " + (data?.unread || 0) + " unread"}
        aria-expanded={open}
        className="liquid-glass"
        onClick={() => set(!open)}
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          aria-hidden="true"
        >
          <path d="M4 17h16l-2-4v-3a6 6 0 0 0-12 0v3zM10 20h4" />
        </svg>
        {!!data?.unread && <small>{data.unread}</small>}
      </button>
      {open && (
        <aside className="bell-list liquid-glass stack">{contents}</aside>
      )}
    </div>
  );
}
export function Expiry({ date }: { date: string }) {
  const days = Math.round(
    (Date.parse(date.slice(0, 10)) -
      Date.parse(new Date().toISOString().slice(0, 10))) /
      86400000,
  );
  return (
    <span
      className={"badge liquid-glass " + (days < 0 ? "rejected" : "pending")}
    >
      {days < 0 ? "Expired" : "Expires in " + days + " days"}
    </span>
  );
}
export async function download(path: string, filename: string, body?: Fields) {
  try {
    const b = await api<Blob>(path, body ? "POST" : "GET", body);
    const url = URL.createObjectURL(b),
      a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (e) {
    toast.error(errorText(e));
  }
}
export function TagInput({ name }: { name: string }) {
  const [tags, set] = useState<string[]>([]),
    [v, type] = useState("");
  function commit() {
    const next = [
      ...new Set([
        ...tags,
        ...v
          .split(",")
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean),
      ]),
    ];
    set(next);
    type("");
  }
  return (
    <>
      <input
        placeholder="Add tags with a comma"
        value={v}
        onChange={(e) => type(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (["Enter", ","].includes(e.key)) {
            e.preventDefault();
            commit();
          }
        }}
      />
      <input
        type="hidden"
        name={name}
        value={[...tags, v.trim()].filter(Boolean).join(",")}
      />
      <span className="row">
        {tags.map((t) => (
          <button
            type="button"
            key={t}
            aria-label={"Remove " + t}
            className="chip liquid-glass"
            onClick={() => set(tags.filter((x) => x !== t))}
          >
            {t} ×
          </button>
        ))}
      </span>
    </>
  );
}
