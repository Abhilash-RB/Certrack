import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  Award,
  CalendarDays,
  CheckCheck,
  Paperclip,
  Bell,
  ChartNoAxesColumn,
  Menu,
  X,
  Mail,
  QrCode,
  ArrowUpRight,
} from "lucide-react";
import { Brand } from "./brand";
import { api, errorText } from "./data";
import { toast } from "sonner";
export const sections = [
  ["home", "Home"],
  ["features", "Features"],
  ["how-it-works", "How It Works"],
  ["institutes", "Institutes"],
  ["contact", "Contact"],
];
const features = [
  [
    Award,
    "Certificate vault",
    "Keep credentials, dates and verification links together.",
  ],
  [
    CalendarDays,
    "Leave and event requests",
    "Submit event dates and follow each decision.",
  ],
  [
    CheckCheck,
    "One-tap approvals",
    "Review requests and return a decision with a note.",
  ],
  [
    Paperclip,
    "Proof uploads",
    "Attach private evidence to certificates and requests.",
  ],
  [
    Bell,
    "Smart reminders",
    "See expiring credentials and new decisions in time.",
  ],
  [
    ChartNoAxesColumn,
    "Analytics",
    "Track participation, approvals and institute activity.",
  ],
] as const;
const fallback = {
  institutes: [
    "Northbridge Institute",
    "Lakeview College",
    "Crestwood University",
  ],
  stats: { certificates: 146, approved: 212, institutes: 3 },
};
function jump(id: string) {
  document
    .getElementById(id)
    ?.scrollIntoView({
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
      block: "start",
    });
}
export function LandingNav() {
  const [active, set] = useState("home"),
    [open, menu] = useState(false);
  const { hash, key } = useLocation();
  useEffect(() => {
    const id = hash.slice(1);
    if (id && sections.some(([s]) => s === id)) {
      const frame = requestAnimationFrame(() => jump(id));
      return () => cancelAnimationFrame(frame);
    }
  }, [hash, key]);
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries)
          if (entry.isIntersecting) set(entry.target.id);
      },
      { rootMargin: "-5% 0px -60%" },
    );
    sections.forEach(([id]) => {
      const e = document.getElementById(id);
      if (e) observer.observe(e);
    });
    return () => observer.disconnect();
  }, []);
  return (
    <>
      <button
        className="menu-toggle liquid-glass"
        aria-label="Landing navigation"
        aria-expanded={open}
        onClick={() => menu(!open)}
      >
        {open ? <X /> : <Menu />}
      </button>
      <nav
        aria-label="Main navigation"
        className={open ? "landing-links expanded" : "landing-links"}
        onKeyDown={(e) => {
          if (e.key === "Escape") menu(false);
        }}
      >
        {sections.map(([id, name]) => (
          <Link
            key={id}
            to={"/#" + id}
            className={active === id ? "active" : ""}
            aria-current={active === id ? "location" : undefined}
            onClick={() => {
              menu(false);
              if (hash === "#" + id) jump(id);
            }}
          >
            {name}
          </Link>
        ))}
      </nav>
    </>
  );
}
export function Footer() {
  return (
    <footer className="wrap">
      <Brand />
      <nav aria-label="Explore CerTrack">
        {sections.slice(1).map(([id, name]) => (
          <Link key={id} to={"/#" + id}>
            {name}
          </Link>
        ))}
      </nav>
      <small>© {new Date().getFullYear()} CerTrack</small>
    </footer>
  );
}
function Counters({ stats }: { stats: typeof fallback.stats }) {
  const ref = useRef<HTMLDivElement>(null),
    [fraction, set] = useState(0);
  useEffect(() => {
    let frame = 0;
    const obs = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      obs.disconnect();
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
        set(1);
        return;
      }
      const start = performance.now();
      function tick(now: number) {
        const f = Math.min(1, (now - start) / 850);
        set(f);
        if (f < 1) frame = requestAnimationFrame(tick);
      }
      frame = requestAnimationFrame(tick);
    });
    obs.observe(ref.current!);
    return () => {
      obs.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);
  return (
    <div className="landing-stats" ref={ref}>
      {[
        [stats.certificates, "Certificates tracked"],
        [stats.approved, "Requests approved"],
        [stats.institutes, "Institutes"],
      ].map(([n, title]) => (
        <div key={title}>
          <strong>{Math.round(Number(n) * fraction).toLocaleString()}</strong>
          <p>{title}</p>
        </div>
      ))}
    </div>
  );
}
export function LandingSections() {
  const [data, load] = useState<typeof fallback | null>(null),
    [busy, wait] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let live = true;
    api<typeof fallback>("/institutes")
      .then((v) => {
        if (live) load(v);
      })
      .catch(() => {
        if (live) load(fallback);
      });
    const obs = new IntersectionObserver((entries) =>
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add("revealed");
          obs.unobserve(e.target);
        }
      }),
    );
    container.current
      ?.querySelectorAll("section")
      .forEach((el) => obs.observe(el));
    return () => {
      live = false;
      obs.disconnect();
    };
  }, []);
  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    wait(true);
    try {
      await api(
        "/contact",
        "POST",
        Object.fromEntries(new FormData(form)) as Record<string, string>,
      );
      toast.success("Your message has been received.");
      form.reset();
    } catch (e) {
      if (e instanceof TypeError) {
        toast.success(
          "Demo submission complete. Your message stayed on this device.",
        );
        form.reset();
      } else toast.error(errorText(e));
    } finally {
      wait(false);
    }
  }
  return (
    <div className="landing-sections wrap" ref={container}>
      <section className="scroll-mt-24" id="features">
        <h2>Everything in one quiet place.</h2>
        <div className="role-grid">
          {features.map(([Icon, title, copy]) => (
            <article key={title} className="panel liquid-glass">
              <Icon />
              <h3>{title}</h3>
              <p>{copy}</p>
            </article>
          ))}
        </div>
      </section>
      <section className="scroll-mt-24" id="how-it-works">
        <h2>Three roles. One flow.</h2>
        <ol className="flow-steps">
          {[
            "Student submits",
            "Teacher reviews",
            "Admin notifies",
            "Record stays searchable",
          ].map((x, i) => (
            <li key={x}>
              <span className="liquid-glass">{i + 1}</span>
              {x}
            </li>
          ))}
        </ol>
        <div className="role-grid">
          {[
            [
              "Student",
              "Record certificates and event dates.",
              "Follow approvals and reminders.",
            ],
            [
              "Teacher",
              "Review proof and leave balances.",
              "Approve or explain a decision.",
            ],
            [
              "Admin",
              "Manage institutes and accounts.",
              "Notify students and track outcomes.",
            ],
          ].map(([role, a, b]) => (
            <article key={role} className="panel liquid-glass">
              <h3>{role}</h3>
              <ul>
                <li>{a}</li>
                <li>{b}</li>
              </ul>
            </article>
          ))}
        </div>
      </section>
      <section className="scroll-mt-24" id="institutes">
        <h2>Trusted by institutes that value order.</h2>
        {data ? (
          <>
            <div className="chips">
              {data.institutes.map((i) => (
                <span key={i} className="chip liquid-glass">
                  {i}
                </span>
              ))}
            </div>
            <Counters stats={data.stats} />
          </>
        ) : (
          <div className="skeleton" />
        )}
      </section>
      <section className="scroll-mt-24" id="contact">
        <h2>Reach us.</h2>
        <div className="panel liquid-glass contact-layout">
          <form onSubmit={send}>
            <label>
              Name
              <input name="name" required maxLength={150} />
            </label>
            <label>
              Email
              <input type="email" name="email" required maxLength={254} />
            </label>
            <label>
              Message
              <textarea name="message" required maxLength={4000} />
            </label>
            <button className="liquid-glass" disabled={busy}>
              Send message <ArrowUpRight size={16} />
            </button>
          </form>
          <aside>
            <Mail />
            <a
              href={
                "mailto:" +
                (import.meta.env.VITE_SUPPORT_EMAIL ||
                  "support@certrack.example")
              }
            >
              {import.meta.env.VITE_SUPPORT_EMAIL || "support@certrack.example"}
            </a>
            <QrCode />
            <Link to="/qr">Open login QR code</Link>
          </aside>
        </div>
      </section>
      <section className="row spread">
        <h2>Ready to rise?</h2>
        <Link to="/signup" className="button liquid-glass">
          Get Started
        </Link>
      </section>
    </div>
  );
}
