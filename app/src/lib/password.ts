export const MIN_PASSWORD_LENGTH = 8;

export function newPasswordErrors(
  password: string,
  confirmation: string,
  { optional = false } = {},
): { password?: string; confirmation?: string } {
  if (optional && !password && !confirmation) return {};
  return {
    password:
      [...password].length < MIN_PASSWORD_LENGTH
        ? `Use at least ${MIN_PASSWORD_LENGTH} characters`
        : undefined,
    confirmation:
      password !== confirmation ? "The passwords don’t match" : undefined,
  };
}
