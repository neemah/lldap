import { Plus, Upload, X } from "lucide-react";
import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  attributeLabel,
  formatDateTime,
  fromDateTimeInput,
  toDateTimeInput,
  type AttributeSchema,
} from "@/lib/attributes";
import { errorMessage } from "@/lib/format";
import { readJpeg } from "@/lib/jpeg";

interface InputProps {
  type: AttributeSchema["attributeType"];
  value: string;
  onChange: (value: string) => void;
  id?: string;
  "aria-label"?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}

function PhotoInput({ value, onChange, id, ...aria }: Omit<InputProps, "type">) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="min-w-0 flex-1 space-y-2">
      <div className="flex items-center gap-3">
        {value && (
          <img
            src={`data:image/jpeg;base64,${value}`}
            alt="Current picture"
            className="size-16 rounded-lg border object-cover"
          />
        )}
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg"
          hidden
          onChange={async (event) => {
            const file = event.target.files?.[0];
            // So that choosing the same file again is still a change.
            event.target.value = "";
            if (!file) return;
            try {
              onChange(await readJpeg(file));
              setError(null);
            } catch (e) {
              setError(errorMessage(e));
            }
          }}
        />
        <Button
          id={id}
          {...aria}
          type="button"
          variant="outline"
          size="sm"
          onClick={() => fileRef.current?.click()}
        >
          <Upload />
          {value ? "Replace" : "Choose a JPEG"}
        </Button>
        {value && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setError(null);
              onChange("");
            }}
          >
            Clear
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

function AttributeInput({ type, value, onChange, ...control }: InputProps) {
  switch (type) {
    case "JPEG_PHOTO":
      return <PhotoInput value={value} onChange={onChange} {...control} />;
    case "DATE_TIME":
      return (
        <div className="flex flex-1 items-center gap-2">
          <Input
            {...control}
            type="datetime-local"
            step={1}
            max="9999-12-31T23:59:59"
            value={toDateTimeInput(value)}
            onChange={(e) => onChange(fromDateTimeInput(e.target.value))}
          />
          <span className="text-sm text-muted-foreground">UTC</span>
        </div>
      );
    default:
      return (
        <Input
          {...control}
          type="text"
          inputMode={type === "INTEGER" ? "numeric" : undefined}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      );
  }
}

function AttributeField({
  attribute,
  values,
  onChange,
  required,
  error,
}: {
  attribute: AttributeSchema;
  values: string[];
  onChange: (values: string[]) => void;
  required: boolean;
  error?: string;
}) {
  const id = useId();
  const { name, attributeType, isList, isHardcoded } = attribute;
  // The label of a custom attribute differs from the name to use in LDAP.
  const title = isHardcoded ? undefined : name;
  const label = attributeLabel(name);
  const described = {
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? `${id}-error` : undefined,
  };
  const labelContent = (
    <>
      {label}
      {required && (
        <span aria-hidden className="-ml-1 text-destructive">
          *
        </span>
      )}
    </>
  );
  return (
    <div
      className="space-y-2"
      role={isList ? "group" : undefined}
      aria-labelledby={isList ? `${id}-label` : undefined}
    >
      {isList ? (
        <div
          id={`${id}-label`}
          title={title}
          className="text-sm leading-none font-medium"
        >
          {labelContent}
        </div>
      ) : (
        <Label htmlFor={id} title={title}>
          {labelContent}
        </Label>
      )}
      {isList ? (
        <>
          {values.map((value, index) => (
            <div key={index} className="flex items-center gap-2">
              <AttributeInput
                {...described}
                aria-label={`${label}, value ${index + 1}`}
                type={attributeType}
                value={value}
                onChange={(next) => onChange(values.with(index, next))}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Remove value ${index + 1} of ${label}`}
                onClick={() => onChange(values.toSpliced(index, 1))}
              >
                <X />
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onChange([...values, ""])}
          >
            <Plus />
            Add value
          </Button>
        </>
      ) : (
        <AttributeInput
          {...described}
          id={id}
          type={attributeType}
          value={values[0] ?? ""}
          onChange={(next) => onChange(next ? [next] : [])}
        />
      )}
      {error && (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

export function AttributeFields({
  schema,
  values,
  onChange,
  required = [],
  errors,
}: {
  schema: AttributeSchema[];
  values: Record<string, string[]>;
  onChange: (name: string, values: string[]) => void;
  required?: string[];
  errors: Record<string, string>;
}) {
  return schema.map((attribute) => (
    <AttributeField
      key={attribute.name}
      attribute={attribute}
      values={values[attribute.name] ?? []}
      onChange={(next) => onChange(attribute.name, next)}
      required={required.includes(attribute.name)}
      error={errors[attribute.name]}
    />
  ));
}

/** The attributes that can't be changed. */
export function AttributeList({
  schema,
  values,
}: {
  schema: AttributeSchema[];
  values: Record<string, string[]>;
}) {
  return (
    <dl className="space-y-4 text-sm">
      {schema.map(({ name, attributeType }) => (
        <div key={name}>
          <dt className="text-muted-foreground">{attributeLabel(name)}</dt>
          {(values[name] ?? []).map((value, index) => (
            <dd key={index} className="mt-0.5 break-words">
              {attributeType === "JPEG_PHOTO" ? (
                <img
                  src={`data:image/jpeg;base64,${value}`}
                  alt={attributeLabel(name)}
                  className="size-16 rounded-lg border object-cover"
                />
              ) : attributeType === "DATE_TIME" ? (
                <span className="tabular-nums">{formatDateTime(value)}</span>
              ) : name === "uuid" ? (
                <span className="font-mono text-xs break-all">{value}</span>
              ) : (
                value
              )}
            </dd>
          ))}
          {!values[name]?.length && (
            <dd className="mt-0.5 text-muted-foreground">Not set</dd>
          )}
        </div>
      ))}
    </dl>
  );
}

/**
 * A half-typed date reads as empty, which would erase the previous one. Focuses the field, if any.
 */
export function focusIncompleteInput(form: HTMLFormElement): boolean {
  const incomplete = [...form.querySelectorAll("input")].find(
    (input) => input.validity.badInput,
  );
  incomplete?.reportValidity();
  return incomplete !== undefined;
}

/** After the errors are displayed, moves to the first one. */
export function focusFirstError(form: HTMLFormElement) {
  requestAnimationFrame(() =>
    form.querySelector<HTMLElement>("[aria-invalid=true]")?.focus(),
  );
}
