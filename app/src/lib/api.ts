import type { TypedDocumentString } from "@/gql/graphql";
import { basePath } from "./base-path";
import { endSession, startSession, type Session } from "./session";

export class ApiError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

/** Calls the server and returns the body of the response. `body` is sent as is. */
export async function callServer(
  path: string,
  body?: string,
): Promise<string> {
  let response: Response;
  try {
    response = await fetch(basePath + path, {
      method: body === undefined ? "GET" : "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body,
    });
  } catch {
    throw new ApiError("Could not reach the server. Check your connection.", 0);
  }
  const text = await response.text();
  if (!response.ok) {
    throw new ApiError(
      // The server wraps its messages in backquotes, e.g. "Not found: `reason`".
      text.replaceAll("`", "") || `${response.status} ${response.statusText}`,
      response.status,
    );
  }
  return text;
}

export async function getSettings(): Promise<{
  password_reset_enabled: boolean;
}> {
  return JSON.parse(await callServer("/settings"));
}

export async function requestPasswordReset(usernameOrEmail: string) {
  await callServer(
    `/auth/reset/step1/${encodeURIComponent(usernameOrEmail)}`,
    "",
  );
}

/** Exchanges the token of the email for a short-lived cookie that allows to set the password. */
export async function redeemResetToken(
  token: string,
): Promise<{ userId: string }> {
  const path = `/auth/reset/step2/${encodeURIComponent(token)}`;
  return JSON.parse(await callServer(path));
}

let refreshing: Promise<Session> | null = null;

/** Gets a new session from the long-lived refresh token, if there is one. */
export function refreshSession(): Promise<Session> {
  // Concurrent requests share the same refresh.
  refreshing ??= callServer("/auth/refresh")
    .then((response) => startSession(JSON.parse(response).token))
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

export async function logout() {
  try {
    await callServer("/auth/logout");
  } catch (error) {
    // Already logged out as far as the server is concerned.
    if (!(error instanceof ApiError && error.status === 401)) throw error;
  }
  endSession({ byUser: true });
}

/**
 * Calls an endpoint that requires a session. Sessions last a day: when one is over, try to renew it
 * once before sending the user to the login page.
 */
export async function callWithSession(
  path: string,
  body?: string,
): Promise<string> {
  try {
    return await callServer(path, body);
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 401)) throw error;
    try {
      await refreshSession();
    } catch (refreshError) {
      if (refreshError instanceof ApiError && refreshError.status === 401) {
        endSession();
        throw new ApiError("Your session has expired, please log in again.", 401);
      }
      throw refreshError;
    }
    return callServer(path, body);
  }
}

export async function graphql<Result, Variables>(
  query: TypedDocumentString<Result, Variables>,
  ...[variables]: Variables extends Record<string, never> ? [] : [Variables]
): Promise<Result> {
  const response = JSON.parse(
    await callWithSession(
      "/api/graphql",
      JSON.stringify({ query: query.toString(), variables }),
    ),
  ) as { data?: Result | null; errors?: { message: string }[] };
  if (response.errors?.length) {
    throw new Error(response.errors.map((e) => e.message).join("\n"));
  }
  if (!response.data) throw new Error("The server sent an empty response.");
  return response.data;
}
