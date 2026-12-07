import { Eye, EyeOff } from "lucide-react";
import { useId, useState, type ComponentProps, type ReactNode } from "react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface FieldProps {
  label: string;
  required?: boolean;
  error?: string;
  hint?: ReactNode;
  className?: string;
}

interface ControlProps {
  id: string;
  required?: boolean;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}

/** A label, a control, and the messages that go with it. */
export function FormField({
  label,
  required,
  error,
  hint,
  className,
  children,
}: FieldProps & { children: (control: ControlProps) => ReactNode }) {
  const id = useId();
  const described = [hint && `${id}-hint`, error && `${id}-error`]
    .filter(Boolean)
    .join(" ");
  return (
    <div className={cn("space-y-2", className)}>
      <Label htmlFor={id}>
        {label}
        {required && (
          <span aria-hidden className="-ml-1 text-destructive">
            *
          </span>
        )}
      </Label>
      {children({
        id,
        required,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": described || undefined,
      })}
      {hint && (
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

export function TextField({
  label,
  required,
  error,
  hint,
  className,
  ...input
}: FieldProps & Omit<ComponentProps<"input">, "id">) {
  return (
    <FormField {...{ label, required, error, hint, className }}>
      {(control) => <Input {...input} {...control} />}
    </FormField>
  );
}

export function PasswordField({
  label,
  required,
  error,
  hint,
  className,
  ...input
}: FieldProps & Omit<ComponentProps<"input">, "id" | "type">) {
  const [visible, setVisible] = useState(false);
  return (
    <FormField {...{ label, required, error, hint, className }}>
      {(control) => (
        <div className="relative">
          <Input
            {...input}
            {...control}
            type={visible ? "text" : "password"}
            autoCapitalize="none"
            spellCheck={false}
            className="pr-10"
          />
          <Button
            variant="ghost"
            size="icon-xs"
            type="button"
            aria-label={visible ? "Hide password" : "Show password"}
            aria-controls={control.id}
            className="absolute top-1/2 right-2 -translate-y-1/2 text-muted-foreground"
            onClick={() => setVisible(!visible)}
          >
            {visible ? <EyeOff /> : <Eye />}
          </Button>
        </div>
      )}
    </FormField>
  );
}
