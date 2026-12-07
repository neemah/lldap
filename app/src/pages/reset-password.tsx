import { useMutation, useQuery } from "@tanstack/react-query";
import { LoaderCircle } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import { focusFirstError } from "@/components/attribute-fields";
import { TextField } from "@/components/form-field";
import { emptyPassword, NewPasswordFields } from "@/components/new-password-fields";
import { ErrorAlert } from "@/components/page";
import { SubmitButton } from "@/components/submit-button";
import { Button } from "@/components/ui/button";
import { redeemResetToken, requestPasswordReset } from "@/lib/api";
import { setPassword } from "@/lib/opaque";
import { newPasswordErrors } from "@/lib/password";
import { paths } from "@/lib/paths";
import { settingsQuery } from "@/lib/query-options";
import { endSession } from "@/lib/session";
import { AuthLayout } from "./auth-layout";

function Loading({ children }: { children: ReactNode }) {
  return (
    <p
      role="status"
      className="flex items-center gap-2 text-sm text-muted-foreground"
    >
      <LoaderCircle className="size-4 animate-spin" />
      {children}
    </p>
  );
}

/** Asks for the email with the link to the second step. */
export function RequestPasswordResetPage() {
  const { data: settings } = useQuery(settingsQuery);
  const [username, setUsername] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const mutation = useMutation({
    mutationFn: () => requestPasswordReset(username.trim()),
  });
  if (settings && !settings.password_reset_enabled) {
    return <Navigate to={paths.login} replace />;
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (username.trim()) mutation.mutate();
  }

  return (
    <AuthLayout title="Reset your password">
      {mutation.isSuccess ? (
        <div className="space-y-5">
          <p role="status" className="text-sm">
            If an account matches <b className="font-medium">{username.trim()}</b>,
            we sent it an email with a link to choose a new password.
          </p>
          <Button asChild variant="outline" className="w-full">
            <Link to={paths.login}>Back to login</Link>
          </Button>
        </div>
      ) : (
        <form noValidate onSubmit={submit} className="space-y-5">
          {mutation.error && <ErrorAlert error={mutation.error} />}
          <TextField
            label="Username or email"
            name="username"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            autoFocus
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            error={
              submitted && !username.trim()
                ? "Enter your username or email"
                : undefined
            }
          />
          <SubmitButton pending={mutation.isPending} className="w-full">
            Send the link
          </SubmitButton>
          <Button asChild variant="ghost" className="w-full">
            <Link to={paths.login}>Back to login</Link>
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}

/** Opened from the email. */
export function ChooseNewPasswordPage() {
  const { token = "" } = useParams();
  const { data, error } = useQuery({
    queryKey: ["password-reset", token],
    queryFn: () => redeemResetToken(token),
    // The server forgets the token as soon as it's checked: a second call would always fail.
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false,
    refetchOnMount: false,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
  });
  return (
    <AuthLayout title="Choose a new password">
      {data ? (
        <NewPasswordForm userId={data.userId} />
      ) : error ? (
        <div className="space-y-5">
          <ErrorAlert title="This link doesn’t work" error={error} />
          <Button asChild variant="outline" className="w-full">
            <Link to={paths.resetPassword}>Ask for a new link</Link>
          </Button>
        </div>
      ) : (
        <Loading>Checking the link…</Loading>
      )}
    </AuthLayout>
  );
}

function NewPasswordForm({ userId }: { userId: string }) {
  const navigate = useNavigate();
  const [password, setPasswordValue] = useState(emptyPassword);
  const [submitted, setSubmitted] = useState(false);
  const errors = newPasswordErrors(password.password, password.confirmation);
  const mutation = useMutation({
    mutationFn: () =>
      setPassword(userId, password.password, { withResetToken: true }),
    onSuccess: () => {
      toast.success("Password changed. Log in with the new one.");
      navigate(paths.login, { replace: true });
      endSession({ byUser: true });
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
    if (errors.password || errors.confirmation) {
      focusFirstError(event.currentTarget);
    } else mutation.mutate();
  }

  return (
    <form noValidate onSubmit={submit} className="space-y-5">
      <p className="text-sm text-muted-foreground">
        For the account{" "}
        <span className="font-mono text-foreground">{userId}</span>
      </p>
      {mutation.error && (
        <ErrorAlert
          title="Could not change the password"
          error={mutation.error}
        />
      )}
      {/* Tells password managers which account to update. */}
      <input
        type="text"
        name="username"
        autoComplete="username"
        value={userId}
        readOnly
        hidden
      />
      <NewPasswordFields
        value={password}
        onChange={setPasswordValue}
        errors={submitted ? errors : {}}
      />
      <SubmitButton pending={mutation.isPending} className="w-full">
        Change password
      </SubmitButton>
    </form>
  );
}
