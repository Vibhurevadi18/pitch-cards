/* Online play. The host creates a room code; the friend joins with it. The host runs the game,
   the guest sends actions.
   Two ways to connect, tried together:
   1. Direct (WebRTC via PeerJS): fastest, but fails on many mobile and home networks (carrier-grade NAT).
   2. Relay (MQTT over a secure WebSocket to a free public broker): works on any network that can open
      a website. Both are tried at once: the relay usually answers first (instant join), and if a direct
      link opens later the game quietly moves onto it. Messages are accepted from either path, and game
      states carry a sequence number, so nothing is lost or replayed out of order during the switch.
   shortcut: the public broker is shared and the topic is only guarded by the 4-letter code, so a stranger
   could read or spam a room; fine for a friendly game, move to a private broker if that ever matters. */
import { useEffect, useRef, useState } from "react";
import type { DataConnection, Peer as PeerT } from "peerjs";
import type { MqttClient } from "mqtt";

const PREFIX = "pitchcards-v1-";
const ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newCode = () => Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) => ALPHA[n % ALPHA.length]).join("");
export type Status = "idle" | "opening" | "waiting" | "connecting" | "connected" | "closed" | "error";
export interface Room<M> {
  status: Status;
  code: string;
  error: string;
  via: "direct" | "relay" | "";
  send: (m: M) => void;
  close: () => void;
}

const ICE: RTCIceServer[] = [
  { urls: ["stun:stun.cloudflare.com:3478", "stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
];
const BROKERS = ["wss://broker.emqx.io:8084/mqtt", "wss://broker.hivemq.com:8884/mqtt"];
const JOIN_WAIT = 25000,
  RELAY_EVERY = 50;
type Ctl = { __: "ping" | "pong" | "bye" };
const isCtl = (d: unknown): d is Ctl => typeof d === "object" && d !== null && "__" in d;

/** Connect to the first public broker that answers. */
async function relay(): Promise<MqttClient> {
  const { default: mqtt } = await import("mqtt");
  for (const url of BROKERS) {
    const c = mqtt.connect(url, { connectTimeout: 8000, reconnectPeriod: 2000, clean: true });
    const ok = await new Promise<boolean>((res) => {
      c.once("connect", () => res(true));
      c.once("error", () => res(false));
      setTimeout(() => res(c.connected), 9000);
    });
    if (ok) return c;
    c.end(true);
  }
  throw new Error("relay unreachable");
}

/** role "host": open a room and wait for one friend. role "guest": join `code`. */
export function useRoom<M>(
  role: "host" | "guest" | null,
  joinCode: string,
  onMessage: (m: M) => void,
  onConnect?: () => void,
): Room<M> {
  const [status, setStatus] = useState<Status>("idle");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [via, setVia] = useState<Room<M>["via"]>("");
  const sendRef = useRef<(m: M) => void>(() => {});
  const closeRef = useRef<() => void>(() => {});
  const handler = useRef(onMessage);
  handler.current = onMessage;
  const connected = useRef(onConnect);
  connected.current = onConnect;

  useEffect(() => {
    if (!role) return;
    let dead = false,
      active: "direct" | "relay" | null = null;
    let peer: PeerT | null = null,
      dc: DataConnection | null = null,
      mq: MqttClient | null = null,
      flush: ReturnType<typeof setInterval> | undefined;
    const roomCode = role === "host" ? newCode() : joinCode.toUpperCase();
    const topic = `deadline-day/${PREFIX}${roomCode}`,
      up = `${topic}/up`,
      down = `${topic}/down`;
    const fail = (e: string) => {
      if (!dead && !active) {
        setError(e);
        setStatus("error");
      }
    };
    const go = (how: "direct" | "relay") => {
      if (dead || active) return false;
      active = how;
      setVia(how);
      setStatus("connected");
      connected.current?.();
      return true;
    };
    const deliver = (d: unknown) => {
      if (!dead && !isCtl(d)) handler.current(d as M);
    };

    // relay sends: the host only ever sends whole game states, so keeping just the newest one per tick is safe
    let pending: M | null = null;
    const pub = (t: string, m: unknown) => mq?.publish(t, JSON.stringify(m));
    sendRef.current = (m: M) => {
      if (active === "direct") {
        if (dc?.open) dc.send(m);
      } else if (active === "relay") {
        if (role === "host") pending = m;
        else pub(up, m);
      }
    };
    flush = setInterval(() => {
      if (pending && active === "relay") {
        pub(down, pending);
        pending = null;
      }
    }, RELAY_EVERY);

    const wireDirect = (c: DataConnection) => {
      dc = c;
      c.on("open", () => {
        if (go("direct") || dead) return;
        active = "direct";
        setVia("direct");
      }); // upgrade from the relay
      c.on("data", deliver);
      c.on("close", () => {
        if (!dead && active === "direct") setStatus("closed");
      });
    };

    setStatus("opening");
    setError("");
    setCode(roomCode);
    (async () => {
      const { default: Peer } = await import("peerjs");
      if (dead) return;
      if (role === "host") {
        peer = new Peer(PREFIX + roomCode, { debug: 0, config: { iceServers: ICE } });
        peer.on("connection", (c) => {
          if (dc) {
            c.close();
            return;
          }
          wireDirect(c);
        });
        peer.on("error", () => {
          /* the relay still works */
        });
      } else {
        peer = new Peer({ debug: 0, config: { iceServers: ICE } });
        peer.on("open", () => {
          if (!dead) wireDirect(peer!.connect(PREFIX + roomCode, { reliable: true, serialization: "json" }));
        });
        peer.on("error", () => {
          /* fall back to the relay */
        });
      }
    })();

    (async () => {
      try {
        mq = await relay();
      } catch {
        if (role === "host") fail("Couldn't open a room");
        else fail("Couldn't reach the game server");
        return;
      }
      if (dead) {
        mq.end(true);
        return;
      }
      mq.subscribe(role === "host" ? up : down);
      mq.on("message", (_t, buf) => {
        let d: unknown;
        try {
          d = JSON.parse(buf.toString());
        } catch {
          return;
        }
        if (role === "host") {
          if (isCtl(d) && d.__ === "ping") {
            if (!active) go("relay");
            if (active === "relay") pub(down, { __: "pong" });
            return;
          }
          if (isCtl(d) && d.__ === "bye") {
            if (active === "relay") setStatus("closed");
            return;
          }
          deliver(d);
        } else {
          if (isCtl(d) && d.__ === "pong") {
            if (!active) go("relay");
            return;
          }
          if (isCtl(d) && d.__ === "bye") {
            if (active === "relay") setStatus("closed");
            return;
          }
          deliver(d);
        }
      });
      if (role === "host") {
        if (!dead) setStatus((s) => (s === "opening" ? "waiting" : s));
        return;
      }
      setStatus((s) => (s === "opening" ? "connecting" : s));
      // knock on the relay until the host answers (the direct link races alongside)
      const start = Date.now();
      const knock = () => {
        if (dead || active) return;
        if (Date.now() - start > JOIN_WAIT) {
          fail("No room with that code, or the host closed it");
          return;
        }
        pub(up, { __: "ping" });
        setTimeout(knock, 1000);
      };
      knock();
    })();

    closeRef.current = () => {
      if (active === "relay") pub(role === "host" ? down : up, { __: "bye" });
      dc?.close();
      peer?.destroy();
      mq?.end();
    };
    return () => {
      closeRef.current();
      dead = true;
      clearInterval(flush);
      setStatus("idle");
      setVia("");
    };
  }, [role, joinCode]);

  return { status, code, error, via, send: (m: M) => sendRef.current(m), close: () => closeRef.current() };
}
