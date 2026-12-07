const pad = (n: number) => String(n).padStart(2, "0");

/** "2024-03-31", in the local time zone. */
export function formatDate(rfc3339: string): string {
  const date = new Date(rfc3339);
  if (Number.isNaN(date.getTime())) return "Invalid date";
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** "Ada Lovelace" -> "AL", "admin" -> "A" */
export function initials(name: string): string {
  const words = name.split(/[\s._-]+/).filter(Boolean);
  const picked = words.length > 1 ? [words[0], words[words.length - 1]] : words;
  return picked.map((word) => [...(word ?? "")][0]?.toUpperCase()).join("");
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
