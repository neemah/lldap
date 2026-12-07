import { callServer, callWithSession } from "./api";
import { startSession, type Session } from "./session";

/**
 * Passwords never leave the browser: both sides run the OPAQUE protocol, the browser through a WASM
 * build of the same Rust code as the server.
 */
async function load() {
  const module = await import("../../opaque/pkg/lldap_frontend_opaque.js");
  await module.default();
  return module;
}

let loaded: ReturnType<typeof load> | null = null;

/** Can be called early, so that the module is ready when the user submits the form. */
export function loadOpaque() {
  loaded ??= load().catch((error) => {
    loaded = null;
    throw new Error("Could not load the encryption module.", { cause: error });
  });
  return loaded;
}

export class WrongPasswordError extends Error {}

/** Runs the part of the login that proves the password is right. */
async function proveLogin(username: string, password: string) {
  const { OpaqueLogin } = await loadOpaque();
  const login = new OpaqueLogin(username, password);
  const response = await callServer("/auth/opaque/login/start", login.request);
  try {
    return login.finish(response);
  } catch (error) {
    // The details only make sense to a developer.
    console.error("OPAQUE login failed:", error);
    throw new WrongPasswordError("Invalid username or password");
  }
}

export async function login(
  username: string,
  password: string,
): Promise<Session> {
  const proof = await proveLogin(username, password);
  const response = await callServer("/auth/opaque/login/finish", proof);
  return startSession(JSON.parse(response).token);
}

/** Checks a password without opening a new session. */
export async function checkPassword(username: string, password: string) {
  await proveLogin(username, password);
}

/**
 * Sets a new password. With a password reset token, there's no session to renew, only a short-lived
 * cookie that allows this very operation.
 */
export async function setPassword(
  username: string,
  password: string,
  { withResetToken = false } = {},
) {
  const call = withResetToken ? callServer : callWithSession;
  const { OpaqueRegistration } = await loadOpaque();
  const registration = new OpaqueRegistration(username, password);
  const response = await call(
    "/auth/opaque/register/start",
    registration.request,
  );
  await call("/auth/opaque/register/finish", registration.finish(response));
}
