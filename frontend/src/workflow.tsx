import { useState, useEffect, useRef, type ReactNode } from "react";
import { useParams, Link } from "react-router-dom";
import { api, errorText, type RecordItem } from "./data";
import { toast } from "sonner";
import { Brand } from "./brand";
export function Modal({
  title,
  children,
  close,
  drawer = false,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  drawer?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={close}
      aria-label={title}
      className={
        "feature-dialog liquid-glass" + (drawer ? " detail-drawer" : "")
      }
    >
      <div className="row spread">
        <h3>{title}</h3>
        <button onClick={close} aria-label="Close dialog">
          ×
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function Thumbnail({ path, name }: { path: string; name: string }) {
  const [src, set] = useState("");
  useEffect(() => {
    let active = true,
      url = "";
    api<Blob>(path)
      .then((b) => {
        if (active) {
          url = URL.createObjectURL(b);
          set(url);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [path]);
  return src ? <img src={src} width="112" alt={name + " thumbnail"} /> : null;
}
export function Proof({
  r,
  thumbnail = false,
}: {
  r: RecordItem;
  thumbnail?: boolean;
}) {
  const [open, set] = useState(false),
    [url, setUrl] = useState(""),
    [error, setError] = useState("");
  useEffect(() => {
    if (!open && !(thumbnail && r.file_type?.startsWith("image/"))) return;
    let live = true,
      object = "";
    api<Blob>(r.file_url!)
      .then((b) => {
        if (live) {
          object = URL.createObjectURL(b);
          setUrl(object);
        }
      })
      .catch((e) => {
        if (live) setError(errorText(e));
      });
    return () => {
      live = false;
      if (object) URL.revokeObjectURL(object);
      setUrl("");
    };
  }, [r.file_url, r.file_type, open, thumbnail]);
  return (
    <>
      <button className="liquid-glass" onClick={() => set(true)}>
        {thumbnail && url && r.file_type?.startsWith("image/") && (
          <img width="48" alt="" src={url} />
        )}{" "}
        Preview {r.file_name}
      </button>
      {open && (
        <Modal title={r.file_name || "Attachment"} close={() => set(false)}>
          {error ? (
            <p role="alert">{error}</p>
          ) : url ? (
            <>
              {r.file_type === "application/pdf" ? (
                <iframe title="PDF preview" src={url} />
              ) : (
                <img alt={r.file_name} src={url} />
              )}
              <a
                className="button liquid-glass"
                download={r.file_name}
                href={url}
              >
                Download
              </a>
            </>
          ) : (
            <div className="skeleton" />
          )}
        </Modal>
      )}
    </>
  );
}
export function Decision({
  action,
  override = false,
  onDecide,
}: {
  action: "approve" | "reject";
  override?: boolean;
  onDecide: (remark: string) => Promise<boolean>;
}) {
  const [open, set] = useState(false),
    [remark, note] = useState(""),
    [busy, wait] = useState(false),
    title =
      (override ? "Override · " : "") +
      (action === "approve" ? "Approve" : "Reject");
  return (
    <>
      <button className="liquid-glass" onClick={() => set(true)}>
        {title}
      </button>
      {open && (
        <Modal title={title} close={() => set(false)}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              wait(true);
              try {
                if (await onDecide(remark.trim())) set(false);
              } finally {
                wait(false);
              }
            }}
          >
            <label>
              {action === "reject" ? "Reason required" : "Optional note"}
              <textarea
                required={action === "reject"}
                value={remark}
                onChange={(e) => note(e.target.value)}
              />
            </label>
            <button
              className="liquid-glass"
              disabled={busy || (action === "reject" && !remark.trim())}
            >
              Confirm decision
            </button>
          </form>
        </Modal>
      )}
    </>
  );
}
export function TokenPage({ verify = false }: { verify?: boolean }) {
  const { token } = useParams(),
    [password, set] = useState(""),
    [done, finish] = useState(false),
    [busy, wait] = useState(false);
  return (
    <main className="auth-screen">
      <section className="auth-card liquid-glass">
        <Brand />
        <h1>{verify ? "Verify your email." : "Reset your password."}</h1>
        {done ? (
          <p role="status">
            {verify
              ? "Your email is verified."
              : "Your password has been updated."}
          </p>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              wait(true);
              try {
                await api(verify ? "/auth/verify" : "/auth/reset", "POST", {
                  token: token || "",
                  password,
                });
                finish(true);
              } catch (e) {
                toast.error(errorText(e));
              } finally {
                wait(false);
              }
            }}
          >
            {!verify && (
              <label>
                New password
                <input
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  required
                  value={password}
                  onChange={(e) => set(e.target.value)}
                />
                <small>
                  Use at least eight characters. A long, unique passphrase works
                  well.
                </small>
              </label>
            )}
            <button disabled={busy} className="liquid-glass">
              {verify ? "Verify address" : "Save password"}
            </button>
          </form>
        )}
        <Link to="/login">Back to login</Link>
      </section>
    </main>
  );
}
