import { useMutation, useQuery } from "@tanstack/react-query";
import { LoaderCircle } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useLocation } from "react-router";
import { PasswordField, TextField } from "@/components/form-field";
import { ErrorAlert } from "@/components/page";
import { SubmitButton } from "@/components/submit-button";
import { refreshSession } from "@/lib/api";
import { loadOpaque, login } from "@/lib/opaque";
import { paths } from "@/lib/paths";
import { settingsQuery } from "@/lib/query-options";
import { hasLoggedOut, useSession } from "@/lib/session";
import { AuthLayout } from "./auth-layout";

export function LoginPage() {
  const session = useSession();
  const location = useLocation();
  const [checkingSession, setCheckingSession] = useState(
    !session && !hasLoggedOut(),
  );
  const { data: settings } = useQuery(settingsQuery);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const mutation = useMutation({
    mutationFn: () => login(username.trim(), password),
  });

  useEffect(() => {
    // The session may be over, but the browser can still be remembered.
    if (!hasLoggedOut()) {
      refreshSession()
        .catch(() => {})
        .finally(() => setCheckingSession(false));
    }
    loadOpaque().catch(() => {});
  }, []);

  if (session) {
    const from = (location.state as { from?: string } | null)?.from;
    return <Navigate to={from ?? "/"} replace />;
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (username.trim() && password) mutation.mutate();
  }

  if (checkingSession) {
    return (
      <div className="grid min-h-dvh place-items-center">
        <LoaderCircle
          role="status"
          aria-label="Loading"
          className="size-6 animate-spin text-muted-foreground"
        />
      </div>
    );
  }

  return (
    <AuthLayout title="Log in to LLDAP">
      <form noValidate onSubmit={submit} className="space-y-5">
        {mutation.error && <ErrorAlert error={mutation.error} />}
        <TextField
          label="Username"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          autoFocus
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          error={
            submitted && !username.trim() ? "Enter your username" : undefined
          }
        />
        <PasswordField
          label="Password"
          name="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={submitted && !password ? "Enter your password" : undefined}
        />
        <SubmitButton pending={mutation.isPending} className="w-full">
          Log in
        </SubmitButton>
        {settings?.password_reset_enabled && (
          <p className="text-center text-sm">
            <Link
              to={paths.resetPassword}
              className="text-primary underline-offset-4 hover:underline"
            >
              Forgot your password?
            </Link>
          </p>
        )}
      </form>
    </AuthLayout>
  );
}
