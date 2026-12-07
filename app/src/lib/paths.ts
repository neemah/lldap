/** The addresses of the pages. People have bookmarks and the server sends links: keep them stable. */
export const paths = {
  login: "/login",
  resetPassword: "/reset-password/step1",
  users: "/users",
  createUser: "/users/create",
  user: (id: string) => `/user/${encodeURIComponent(id)}`,
  password: (id: string) => `/user/${encodeURIComponent(id)}/password`,
  groups: "/groups",
  createGroup: "/groups/create",
  group: (id: number) => `/group/${id}`,
  userAttributes: "/user-attributes",
  createUserAttribute: "/user-attributes/create",
  groupAttributes: "/group-attributes",
  createGroupAttribute: "/group-attributes/create",
};
