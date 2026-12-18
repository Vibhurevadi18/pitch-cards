/* Login: guests keep playing locally; logging in saves the club to the cloud. */
import { useState } from "react";
import { createPortal } from "react-dom";
import { logIn, logOut, supabase, useAuth, type Provider } from "../cloud";

const PROVIDERS: { id: Provider; label: string }[] = [{ id: "google", label: "Continue with Google" }];

function AccountModal({ onClose }: { onClose: () => void }) {
  const { user, error } = useAuth();
  return (
    <div
      className="modal"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Account"
      onKeyDown={(e) => e.key === "Escape" && onClose()}
    >
      <div className="panel acctmodal" onClick={(e) => e.stopPropagation()}>
        <span className="eyebrow">{user ? "Your account" : "Save your club"}</span>
        {user ? (
          <>
            <p className="muted">
              {user.email}
              <br />
              {error
                ? "Offline: saved on this device, will sync when you are back."
                : "Your club is saved to the cloud."}
            </p>
            <button className="btn big" onClick={() => void Promise.resolve(logOut()).then(onClose)}>
              Log out
            </button>
          </>
        ) : (
          <>
            <p className="muted">
              Log in so you never lose your coins and cards, on any device. Your current progress is kept.
            </p>
            {PROVIDERS.map((p) => (
              <button key={p.id} className="oauth" onClick={() => void logIn(p.id)}>
                {p.label}
              </button>
            ))}
          </>
        )}
        <button className="btn" onClick={onClose}>
          {user ? "Close" : "Keep playing as guest"}
        </button>
      </div>
    </div>
  );
}

/** Header chip, plus a one-line prompt for guests. Renders nothing when Supabase is not configured. */
export function AccountChip() {
  const { user, ready } = useAuth();
  const [open, setOpen] = useState(false);
  if (!supabase || !ready) return null;
  return (
    <>
      <button
        className="iconbtn"
        onClick={() => setOpen(true)}
        aria-label={user ? "Account" : "Log in to save your club"}
        title={user ? "Account" : "Log in"}
      >
        {user ? "☁" : "👤"}
      </button>
      {open && createPortal(<AccountModal onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}

export function GuestPrompt() {
  const { user, ready } = useAuth();
  const [open, setOpen] = useState(false);
  const [hide, setHide] = useState(() => sessionStorage.getItem("tw-hide-login") === "1");
  if (!supabase || !ready || user || hide) return null;
  return (
    <div className="acctbar">
      Playing as guest.
      <button onClick={() => setOpen(true)}>Log in to save your club</button>
      <button
        aria-label="Dismiss"
        onClick={() => {
          sessionStorage.setItem("tw-hide-login", "1");
          setHide(true);
        }}
      >
        ×
      </button>
      {open && createPortal(<AccountModal onClose={() => setOpen(false)} />, document.body)}
    </div>
  );
}
