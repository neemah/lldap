/**
 * The path LLDAP is served under, without the trailing slash: "" or e.g. "/lldap".
 * It comes from the <base> tag, which the server fills in from `http_url`.
 */
export const basePath = new URL(document.baseURI).pathname.replace(/\/+$/, "");
