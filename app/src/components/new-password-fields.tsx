import { PasswordField } from "@/components/form-field";
import { MIN_PASSWORD_LENGTH, type newPasswordErrors } from "@/lib/password";

export interface NewPassword {
  password: string;
  confirmation: string;
}

export const emptyPassword: NewPassword = { password: "", confirmation: "" };

export function NewPasswordFields({
  value,
  onChange,
  errors,
  optional = false,
}: {
  value: NewPassword;
  onChange: (value: NewPassword) => void;
  errors: ReturnType<typeof newPasswordErrors>;
  optional?: boolean;
}) {
  return (
    <>
      <PasswordField
        label={optional ? "Password" : "New password"}
        name="new-password"
        autoComplete="new-password"
        required={!optional}
        hint={
          optional
            ? "Without a password, the user can’t log in until you set one."
            : errors.password
              ? undefined
              : `At least ${MIN_PASSWORD_LENGTH} characters`
        }
        value={value.password}
        onChange={(e) => onChange({ ...value, password: e.target.value })}
        error={errors.password}
      />
      <PasswordField
        label={optional ? "Confirm password" : "Confirm new password"}
        name="confirm-password"
        autoComplete="new-password"
        required={!optional}
        value={value.confirmation}
        onChange={(e) => onChange({ ...value, confirmation: e.target.value })}
        error={errors.confirmation}
      />
    </>
  );
}
