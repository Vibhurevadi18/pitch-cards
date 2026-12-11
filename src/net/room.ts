/* Online play, peer to peer (WebRTC via PeerJS). The host creates a room code; the friend
   joins with it. PeerJS's free public server only introduces the two browsers; game data
   then flows directly between them. The host runs the game, the guest sends actions. */
import { useEffect, useRef, useState } from "react";
import type { DataConnection, Peer as PeerT } from "peerjs";

const PREFIX = "pitchcards-v1-";
const ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newCode = () => Array.from({ length: 4 }, () => ALPHA[Math.floor(Math.random() * ALPHA.length)]).join("");
export type Status = "idle" | "opening" | "waiting" | "connecting" | "connected" | "closed" | "error";

export interface Room<M> { status: Status; code: string; error: string; send: (m: M) => void; close: () => void }

/** role "host": open a room and wait for one friend. role "guest": join `code`. */
export function useRoom<M>(role: "host" | "guest" | null, joinCode: string, onMessage: (m: M) => void, onConnect?: () => void): Room<M> {
  const [status, setStatus] = useState<Status>("idle");
  const [code, setCode] = useState(""); const [error, setError] = useState("");
  const conn = useRef<DataConnection | null>(null); const peer = useRef<PeerT | null>(null);
  const handler = useRef(onMessage); handler.current = onMessage;
  const connected = useRef(onConnect); connected.current = onConnect;

  useEffect(() => {
    if (!role) return;
    let dead = false;
    const wire = (c: DataConnection) => {
      conn.current = c;
      c.on("open", () => { if (!dead) { setStatus("connected"); connected.current?.(); } });
      c.on("data", (d) => handler.current(d as M));
      c.on("close", () => !dead && setStatus("closed"));
      c.on("error", (e) => { if (!dead) { setError(String(e)); setStatus("error"); } });
    };
    (async () => {
      setStatus("opening"); setError("");
      const { default: Peer } = await import("peerjs");
      if (dead) return;
      if (role === "host") {
        const open = (tries: number) => {
          const c = newCode(); const p = new Peer(PREFIX + c, { debug: 0 }); peer.current = p;
          p.on("open", () => { if (!dead) { setCode(c); setStatus("waiting"); } });
          p.on("connection", (dc) => { if (conn.current) { dc.close(); return; } wire(dc); });
          p.on("error", (e: { type?: string }) => {
            if (e.type === "unavailable-id" && tries < 5) { p.destroy(); open(tries + 1); return; }
            if (!dead) { setError(e.type ?? String(e)); setStatus("error"); }
          });
        };
        open(0);
      } else {
        const p = new Peer({ debug: 0 }); peer.current = p; setCode(joinCode);
        p.on("open", () => { if (dead) return; setStatus("connecting"); wire(p.connect(PREFIX + joinCode.toUpperCase(), { reliable: true, serialization: "json" })); });
        p.on("error", (e: { type?: string }) => { if (!dead) { setError(e.type === "peer-unavailable" ? "No room with that code" : e.type ?? String(e)); setStatus("error"); } });
      }
    })();
    return () => { dead = true; conn.current?.close(); peer.current?.destroy(); conn.current = null; peer.current = null; setStatus("idle"); };
  }, [role, joinCode]);

  return {
    status, code, error,
    send: (m: M) => { if (conn.current?.open) conn.current.send(m); },
    close: () => { conn.current?.close(); peer.current?.destroy(); },
  };
}
