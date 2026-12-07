import { useMutation } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import { focusFirstError } from "@/components/attribute-fields";
import { PasswordField } from "@/components/form-field";
import { emptyPassword, NewPasswordFields } from "@/components/new-password-fields";
import { ErrorAlert, PageHeader } from "@/components/page";
import { Section } from "@/components/section";
import { SubmitButton } from "@/components/submit-button";
import { Button } from "@/components/ui/button";
import { logout } from "@/lib/api";
import {
  checkPassword,
  loadOpaque,
  setPassword,
  WrongPasswordError,
} from "@/lib/opaque";
import { newPasswordErrors } from "@/lib/password";
import { paths } from "@/lib/paths";
import { endSession, type Session } from "@/lib/session";

export function ChangePasswordPage({ session }: { session: Session }) {
  const { userId = "" } = useParams();
  return (
    <>
      <PageHeader title="Change password" />
      <ChangePasswordForm key={userId} userId={userId} session={session} />
    </>
  );
}

function ChangePasswordForm({
  userId,
  session,
}: {
  userId: string;
  session: Session;
}) {
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState("");
  const [password, setPasswordValue] = useState(emptyPassword);
  const [submitted, setSubmitted] = useState(false);
  const isSelf = userId.toLowerCase() === session.userId.toLowerCase();
  const needsCurrent = !session.isAdmin;

  useEffect(() => {
    loadOpaque().catch(() => {});
  }, []);

  const mutation = useMutation({
    mutationFn: async () => {
      if (needsCurrent) await checkPassword(userId, currentPassword);
      await setPassword(userId, password.password);
      // The new password is already set: failing to tell the server must not look like a failure.
      if (isSelf) await logout().catch(() => endSession({ byUser: true }));
    },
    onSuccess: () => {
      if (isSelf) {
        toast.success("Password changed. Log in with the new one.");
      } else {
        toast.success(`Password of ${userId} changed`);
        navigate(paths.user(userId), { replace: true });
      }
    },
  });

  const wrongCurrent = mutation.error instanceof WrongPasswordError;
  const currentError =
    submitted && !currentPassword
      ? "Enter the current password"
      : wrongCurrent
        ? "This is not the current password"
        : undefined;
  const errors = newPasswordErrors(password.password, password.confirmation);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setSubmitted(true);
    const valid =
      (!needsCurrent || currentPassword) &&
      !errors.password &&
      !errors.confirmation;
    if (valid) {
      mutation.mutate(undefined, { onError: () => focusFirstError(form) });
    } else focusFirstError(form);
  }

  return (
    <form noValidate onSubmit={submit} className="max-w-lg space-y-5">
      <Section title={isSelf ? "Your account" : `User ${userId}`}>
        <div className="space-y-5">
          {/* Tells password managers which account to update. */}
          <input
            type="text"
            name="username"
            autoComplete="username"
            value={userId}
            readOnly
            hidden
          />
          {needsCurrent && (
            <PasswordField
              label="Current password"
              name="current-password"
              autoComplete="current-password"
              required
              value={currentPassword}
              onChange={(e) => {
                setCurrentPassword(e.target.value);
                if (wrongCurrent) mutation.reset();
              }}
              error={currentError}
            />
          )}
          <NewPasswordFields
            value={password}
            onChange={setPasswordValue}
            errors={submitted ? errors : {}}
          />
          {isSelf && (
            <p className="text-sm text-muted-foreground">
              You will need to log in again with the new password.
            </p>
          )}
        </div>
      </Section>
      {mutation.error && !wrongCurrent && (
        <ErrorAlert
          title="Could not change the password"
          error={mutation.error}
        />
      )}
      <div className="flex gap-2">
        <SubmitButton pending={mutation.isPending}>Change password</SubmitButton>
        <Button asChild variant="ghost">
          <Link to={paths.user(userId)}>Cancel</Link>
        </Button>
      </div>
    </form>
  );
}
