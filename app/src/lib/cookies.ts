import { basePath } from "./base-path";

/**
 * These cookies only remember who is logged in, for display. The actual credentials are in HTTP-only
 * cookies set by the server.
 */
export function setCookie(name: string, value: string, expires: Date) {
  document.cookie = `${name}=${encodeURIComponent(value)}; expires=${expires.toUTCString()}; sameSite=Strict; path=${basePath}/`;
}

export function getCookie(name: string): string | null {
  for (const cookie of document.cookie.split(";")) {
    const separator = cookie.indexOf("=");
    if (cookie.slice(0, separator).trim() !== name) continue;
    const value = cookie.slice(separator + 1).trim();
    if (!value) return null;
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  }
  return null;
}

export function deleteCookie(name: string) {
  setCookie(name, "", new Date(0));
}
