import { useState, useEffect, type ReactNode } from "react";
import { Navigate } from "react-router-dom";
import {
  session,
  storeSession,
  refreshSession,
  api,
  errorText,
  type User,
  type Role,
} from "./data";
import { toast } from "sonner";
export function Access({
  role,
  children,
}: {
  role?: Role;
  children: ReactNode;
}) {
  const [s, set] = useState(() => session()),
    [waiting, wait] = useState(!s && !!session(true));
  useEffect(() => {
    if (waiting) {
      const saved = session(true);
      if (saved && !navigator.onLine) {
        set(saved);
        wait(false);
        return;
      }
      refreshSession(saved?.token)
        .then(set)
        .catch(() => set(null))
        .finally(() => wait(false));
    }
  }, [waiting]);
  if (waiting)
    return (
      <main className="wrap">
        <div className="skeleton" role="status" />
      </main>
    );
  return s && (!role || s.user.role === role) ? (
    <>{children}</>
  ) : (
    <Navigate to="/login" replace />
  );
}
export function VerificationBanner() {
  const [remaining, set] = useState(0),
    [verified, mark] = useState(false);
  useEffect(() => {
    let active = true;
    async function check() {
      try {
        const user = await api<User>("/account");
        const s = session(true);
        if (active && s && user.id === s.user.id && user.email_verified) {
          storeSession({ ...s, user });
          mark(true);
        }
      } catch {
        /* Retry when the portal regains focus. */
      }
    }
    void check();
    window.addEventListener("focus", check);
    return () => {
      active = false;
      window.removeEventListener("focus", check);
    };
  }, []);

  useEffect(() => {
    if (remaining) {
      const t = setTimeout(() => set(remaining - 1), 1000);
      return () => clearTimeout(t);
    }
  }, [remaining]);
  if (verified) return null;
  return (
    <div className="demo-banner liquid-glass">
      Verify your email to submit requests.{" "}
      <button
        disabled={remaining > 0}
        onClick={async () => {
          try {
            await api("/auth/resend", "POST");
            set(60);
            toast.success("Verification email sent");
          } catch (e) {
            toast.error(errorText(e));
          }
        }}
      >
        {remaining ? "Resend in " + remaining + "s" : "Resend email"}
      </button>
    </div>
  );
}
export function useOffline() {
  const [offline, set] = useState(!navigator.onLine);
  useEffect(() => {
    const update = () => set(!navigator.onLine);
    window.addEventListener("offline", update);
    window.addEventListener("online", update);
    return () => {
      window.removeEventListener("offline", update);
      window.removeEventListener("online", update);
    };
  }, []);
  return offline && !session(true)?.demo;
}
export function Offline() {
  const offline = useOffline();
  return offline ? (
    <div role="status" className="demo-banner liquid-glass">
      You're offline · Saved records are read-only.
    </div>
  ) : null;
}
