import { useSyncExternalStore } from "react";
import { deleteCookie, getCookie, setCookie } from "./cookies";

export interface Session {
  userId: string;
  /** Only decides what to display: the server checks the permissions of every request. */
  isAdmin: boolean;
}

interface JwtClaims {
  user: string;
  groups: string[];
  /** In seconds since the epoch. */
  exp: number;
}

export function parseJwt(token: string): JwtClaims {
  const payload = token.split(".")[1];
  if (!payload) throw new Error("Invalid session token");
  const binary = atob(payload.replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}

function readSession(): Session | null {
  const userId = getCookie("user_id");
  const isAdmin = getCookie("is_admin");
  return userId !== null && isAdmin !== null
    ? { userId, isAdmin: isAdmin === "true" }
    : null;
}

let session = readSession();
let loggedOut = false;
const listeners = new Set<() => void>();

function update(next: Session | null) {
  session = next;
  listeners.forEach((notify) => notify());
}

export function startSession(token: string): Session {
  loggedOut = false;
  const claims = parseJwt(token);
  const expires = new Date(claims.exp * 1000);
  const next = {
    userId: claims.user,
    isAdmin: claims.groups.includes("lldap_admin"),
  };
  setCookie("user_id", next.userId, expires);
  setCookie("is_admin", String(next.isAdmin), expires);
  if (session?.userId !== next.userId || session.isAdmin !== next.isAdmin) {
    update(next);
  }
  return next;
}

/** Whether the user chose to leave, so the next one shouldn't land on the same page. */
export function hasLoggedOut() {
  return loggedOut;
}

export function endSession({ byUser = false } = {}) {
  loggedOut = byUser;
  deleteCookie("user_id");
  deleteCookie("is_admin");
  update(null);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSession(): Session | null {
  return useSyncExternalStore(subscribe, () => session);
}
