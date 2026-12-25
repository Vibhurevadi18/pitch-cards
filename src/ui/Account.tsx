/* Login: guests keep playing locally; logging in saves the club to the cloud. */
import { useState } from "react";
import { createPortal } from "react-dom";
import { ask } from "./kit";
import { useGame } from "../store";
import { cloudEnabled, logIn, logOut, resolve, useAuth, type Provider } from "../cloud";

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
            <button
              className="btn big"
              onClick={() =>
                void logOut().then((ok) => {
                  if (ok) return onClose();
                  ask({
                    title: "Not saved yet",
                    text: "Your latest progress has not reached your account. Check your internet and try again.",
                    yes: "Log out anyway",
                    no: "Stay logged in",
                    onYes: () => void logOut(true).then(onClose),
                  });
                })
              }
            >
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
  if (!cloudEnabled || !ready) return null;
  return (
    <>
      <button
        className={`iconbtn acctbtn ${user ? "" : "guest"}`}
        onClick={() => setOpen(true)}
        aria-label={user ? "Account" : "Log in to save your club"}
        title={user ? "Account" : "Log in"}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21c1-5 4-7 8-7s7 2 8 7" />
        </svg>
      </button>
      {open && createPortal(<AccountModal onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}

export function GuestPrompt() {
  const { user, ready } = useAuth();
  const [open, setOpen] = useState(false);
  const [hide, setHide] = useState(() => sessionStorage.getItem("tw-hide-login") === "1");
  if (!cloudEnabled || !ready || user || hide) return null;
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

/** One line in the manager profile: is this club safe, and how to get it on another device. */
export function SaveLine() {
  const { user, ready, error } = useAuth();
  if (!cloudEnabled || !ready) return null;
  if (user)
    return (
      <p className="saveline">
        {error
          ? "Offline: saved on this device, will sync when you are back."
          : "Saved to your account on every device."}
      </p>
    );
  return (
    <p className="saveline">
      Saved on this device only.{" "}
      <button type="button" onClick={() => void logIn("google")}>
        Log in with Google
      </button>{" "}
      to keep your club, or bring back the one you have.
    </p>
  );
}

const clubLine = (s: Record<string, unknown>) => {
  const p = s.profile as { name?: string; club?: string } | undefined;
  return `${p?.club || p?.name || "Unnamed club"} · ${(s.club as unknown[] | undefined)?.length ?? 0} cards · ${Number(s.coins ?? 0).toLocaleString()} coins`;
};

/** Shown when this device's club and the account's club both have progress: pick one, the other is backed up. */
export function SyncChoice() {
  const conflict = useAuth((s) => s.conflict);
  if (!conflict) return null;
  const here = useGame.getState();
  return createPortal(
    <div className="modal" role="dialog" aria-modal="true" aria-label="Choose your club">
      <div className="panel acctmodal">
        <span className="eyebrow">Two clubs found</span>
        <p className="muted">
          This device has a club, and your account has {conflict.save ? "a saved club" : "no saved club"}. Which do you
          want to keep? The other is backed up on this device.
        </p>
        <p>
          <b>This device:</b> {clubLine({ ...here })}
          {conflict.save && (
            <>
              <br />
              <b>Your account:</b> {clubLine(conflict.save)}
            </>
          )}
        </p>
        <button className="btn go big" onClick={() => void resolve("device")}>
          Keep this device's club
        </button>
        <button className="btn big" onClick={() => void resolve("account")}>
          {conflict.save ? "Use my account's club" : "Start fresh"}
        </button>
      </div>
    </div>,
    document.body,
  );
}
