import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { App } from "./app";
import { deleteCookie } from "./lib/cookies";
import { endSession, startSession } from "./lib/session";

const opaque = vi.hoisted(() => ({
  loadOpaque: vi.fn(async () => {}),
  login: vi.fn(),
  checkPassword: vi.fn(async () => {}),
  setPassword: vi.fn(async () => {}),
  WrongPasswordError: class extends Error {},
}));
vi.mock("./lib/opaque", () => opaque);

const attribute = (name: string, options = {}) => ({
  name,
  attributeType: "STRING",
  isList: false,
  isVisible: true,
  isEditable: true,
  isHardcoded: true,
  isReadonly: false,
  ...options,
});
const userSchema = {
  attributes: [
    attribute("mail"),
    attribute("display_name"),
    attribute("badge", { isEditable: false, isHardcoded: false }),
    attribute("uuid", { isEditable: false, isReadonly: true }),
  ],
};
const ada = {
  id: "ada",
  displayName: "Ada",
  avatar: null,
  groups: [{ id: 4, displayName: "vpn" }],
  attributes: [
    { name: "mail", value: ["ada@example.com"] },
    { name: "badge", value: ["B-12"] },
  ],
};

let requests: { operation: string; variables: Record<string, unknown> }[];
let replies: Record<string, object>;

function open(path: string, groups: string[] | null = []) {
  if (groups) {
    const exp = Date.now() / 1000 + 3600;
    startSession(`.${btoa(JSON.stringify({ user: "ada", groups, exp }))}.`);
  }
  history.replaceState(null, "", path);
  render(<App />);
  return userEvent.setup();
}

beforeEach(() => {
  endSession();
  deleteCookie("user_id");
  vi.clearAllMocks();
  requests = [];
  replies = {
    GetUserSummary: { user: ada },
    GetUser: { user: ada, schema: { userSchema } },
    GetUserSchema: { schema: { userSchema } },
    ListGroups: { groups: [] },
    ListUsers: { users: [] },
    UpdateUser: { updateUser: { ok: true } },
    CreateUser: { createUser: { id: "ada" } },
  };
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (url === "/settings") return Response.json({ password_reset_enabled: false });
    if (url !== "/api/graphql") return new Response("", { status: 401 });
    const { query, variables } = JSON.parse(String(init.body));
    const operation = /(?:query|mutation) (\w+)/.exec(query)?.[1] ?? "";
    requests.push({ operation, variables });
    return Response.json({ data: replies[operation] });
  });
});

const sent = (operation: string) =>
  requests.find((request) => request.operation === operation)?.variables;

it("sends visitors to the login page, then back where they wanted to go", async () => {
  const user = open("/group/4?x=1", null);
  await user.type(await screen.findByLabelText("Username"), "ada");
  expect(location.pathname).toBe("/login");
  expect(screen.queryByText("Forgot your password?")).not.toBeInTheDocument();
  opaque.login.mockImplementation(async () => {
    const claims = { user: "ada", groups: [], exp: Date.now() / 1000 + 60 };
    startSession(`.${btoa(JSON.stringify(claims))}.`);
  });
  await user.type(screen.getByLabelText("Password"), "secret{Enter}");
  await waitFor(() => expect(location.pathname).toBe("/group/4"));
  expect(opaque.login).toHaveBeenCalledWith("ada", "secret");
});

it("only lets users edit what the schema allows, in their own profile", async () => {
  const user = open("/");
  const email = await screen.findByLabelText(/^Email/);
  expect(location.pathname).toBe("/user/ada");
  expect(screen.queryByLabelText("Badge")).not.toBeInTheDocument();
  expect(screen.getByText("B-12")).toBeInTheDocument();
  expect(screen.queryByText("Users")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Add to a group" })).toBeNull();

  await user.clear(email);
  await user.click(screen.getByRole("button", { name: "Save changes" }));
  expect(screen.getByText("Email is required")).toBeInTheDocument();
  await user.type(email, "new@example.com");
  await user.click(screen.getByRole("button", { name: "Save changes" }));
  await waitFor(() =>
    expect(sent("UpdateUser")).toEqual({
      user: {
        id: "ada",
        removeAttributes: ["mail"],
        insertAttributes: [{ name: "mail", value: ["new@example.com"] }],
      },
    }),
  );
});

it("lets administrators edit everything that isn't read-only", async () => {
  open("/user/ada", ["lldap_admin"]);
  expect(await screen.findByLabelText("Badge")).toHaveValue("B-12");
  expect(screen.queryByLabelText("UUID")).not.toBeInTheDocument();
  const navigation = screen.getByRole("navigation", { name: "Main" });
  expect(within(navigation).getByText("Group attributes")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Delete" })).toBeInTheDocument();
});

it("keeps what is edited while a save is running", async () => {
  const user = open("/user/ada", ["lldap_admin"]);
  const reply = fetch;
  let finishSave = () => {};
  const saving = new Promise<void>((resolve) => (finishSave = resolve));
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const response = await reply(url, init);
    if (String(init?.body).includes("mutation UpdateUser")) await saving;
    return response;
  });
  const email = await screen.findByLabelText(/^Email/);
  await user.clear(email);
  await user.type(email, "new@example.com");
  await user.click(screen.getByRole("button", { name: "Save changes" }));
  await user.type(screen.getByLabelText("Badge"), "-34");
  finishSave();
  await screen.findByText("Changes saved");
  expect(screen.getByLabelText("Badge")).toHaveValue("B-12-34");
  // The saved field follows the server again.
  await waitFor(() => expect(email).toHaveValue("ada@example.com"));
});

it("keeps the creation pages for administrators", async () => {
  open("/users/create");
  await waitFor(() => expect(location.pathname).toBe("/user/ada"));
});

it("creates a user, then asks again for a password that could not be set", async () => {
  const user = open("/users/create", ["lldap_admin"]);
  opaque.setPassword.mockRejectedValueOnce(new Error("Offline"));
  await user.type(await screen.findByLabelText(/^Username/), " ada ");
  await user.type(screen.getByLabelText(/^Email/), "ada@example.com");
  await user.type(screen.getByLabelText("Password"), "long-enough");
  await user.type(screen.getByLabelText("Confirm password"), "long-enough");
  await user.click(screen.getByRole("button", { name: "Create user" }));
  await waitFor(() => expect(location.pathname).toBe("/user/ada/password"));
  expect(sent("CreateUser")).toEqual({
    user: {
      id: "ada",
      attributes: [{ name: "mail", value: ["ada@example.com"] }],
    },
  });
});

it("checks the current password of users before changing it", async () => {
  const user = open("/user/ada/password");
  opaque.checkPassword.mockRejectedValueOnce(new opaque.WrongPasswordError());
  await user.type(await screen.findByLabelText(/^Current password/), "wrong");
  await user.type(screen.getByLabelText(/^New password/), "long-enough");
  await user.type(screen.getByLabelText(/^Confirm new/), "long-enough");
  const submit = screen.getByRole("button", { name: "Change password" });
  await user.click(submit);
  await screen.findByText("This is not the current password");
  expect(opaque.setPassword).not.toHaveBeenCalled();
  await user.click(submit);
  await waitFor(() => expect(location.pathname).toBe("/login"));
  expect(opaque.setPassword).toHaveBeenCalledWith("ada", "long-enough");
});
