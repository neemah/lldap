import { beforeEach, describe, expect, it, vi } from "vitest";
import { callWithSession, graphql, logout } from "./api";
import { getCookie } from "./cookies";
import { ListUsers } from "./queries";
import { endSession, hasLoggedOut, parseJwt, startSession } from "./session";

const base64Url = (value: object) =>
  btoa(
    String.fromCharCode(...new TextEncoder().encode(JSON.stringify(value))),
  )
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");

const jwt = (user: string, groups: string[] = []) =>
  `header.${base64Url({ user, groups, exp: Date.now() / 1000 + 3600 })}.signature`;

type Reply = [status: number, body: string];

/** Replies to each address with the given responses, one after the other. */
function mockServer(replies: Record<string, Reply[]>) {
  const calls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      calls.push(url);
      const reply = replies[url]?.shift();
      if (!reply) throw new Error(`Unexpected call to ${url}`);
      return new Response(reply[1], { status: reply[0] });
    }),
  );
  return calls;
}

beforeEach(() => endSession());

describe("session", () => {
  it("reads non-ASCII tokens", () => {
    expect(parseJwt(jwt("жанна>?")).user).toBe("жанна>?");
  });

  it("only makes members of lldap_admin administrators", () => {
    expect(startSession(jwt("ada", ["lldap_admin"])).isAdmin).toBe(true);
    expect(startSession(jwt("ada", ["lldap_password_manager"])).isAdmin).toBe(
      false,
    );
    expect(getCookie("is_admin")).toBe("false");
  });
});

describe("callWithSession", () => {
  it("renews the session once and tries again", async () => {
    const calls = mockServer({
      "/x": [[401, ""], [200, "done"]],
      "/auth/refresh": [[200, JSON.stringify({ token: jwt("ada") })]],
    });
    expect(await callWithSession("/x")).toBe("done");
    expect(calls).toEqual(["/x", "/auth/refresh", "/x"]);
    expect(getCookie("user_id")).toBe("ada");
  });

  it("shares the renewal between concurrent calls", async () => {
    const calls = mockServer({
      "/x": [[401, ""], [200, "x"]],
      "/y": [[401, ""], [200, "y"]],
      "/auth/refresh": [[200, JSON.stringify({ token: jwt("ada") })]],
    });
    await Promise.all([callWithSession("/x"), callWithSession("/y")]);
    expect(calls.filter((url) => url === "/auth/refresh")).toHaveLength(1);
  });

  it("ends the session when it can't be renewed", async () => {
    startSession(jwt("ada"));
    mockServer({ "/x": [[401, ""]], "/auth/refresh": [[401, ""]] });
    await expect(callWithSession("/x")).rejects.toThrow("session has expired");
    expect(getCookie("user_id")).toBeNull();
    expect(hasLoggedOut()).toBe(false);
  });

  it("keeps the session when a permission is missing", async () => {
    startSession(jwt("ada"));
    mockServer({
      "/x": [[401, ""], [401, "Not allowed"]],
      "/auth/refresh": [[200, JSON.stringify({ token: jwt("ada") })]],
    });
    await expect(callWithSession("/x")).rejects.toThrow("Not allowed");
    expect(getCookie("user_id")).toBe("ada");
  });
});

it("reports the GraphQL errors", async () => {
  const body = { data: null, errors: [{ message: "Nope" }] };
  mockServer({ "/api/graphql": [[200, JSON.stringify(body)]] });
  await expect(graphql(ListUsers)).rejects.toThrow("Nope");
});

it("stays logged in when the logout fails", async () => {
  startSession(jwt("ada"));
  mockServer({ "/auth/logout": [[500, "Broken"], [200, ""]] });
  await expect(logout()).rejects.toThrow("Broken");
  expect(getCookie("user_id")).toBe("ada");
  await logout();
  expect(getCookie("user_id")).toBeNull();
  expect(hasLoggedOut()).toBe(true);
});
