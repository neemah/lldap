import { useMutation } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import {
  AttributeFields,
  AttributeList,
  focusFirstError,
  focusIncompleteInput,
} from "@/components/attribute-fields";
import { ErrorAlert } from "@/components/page";
import { SubmitButton } from "@/components/submit-button";
import { Button } from "@/components/ui/button";
import {
  attributeChanges,
  validateAttributes,
  type AttributeSchema,
  type AttributeValues,
} from "@/lib/attributes";

interface Props {
  /** The attributes to display, including the ones that can't be changed. */
  schema: AttributeSchema[];
  canEdit: (attribute: AttributeSchema) => boolean;
  /** The current values on the server. */
  values: AttributeValues;
  required: string[];
  /** Saves the changes and loads the new values. */
  onSave: (
    changes: NonNullable<ReturnType<typeof attributeChanges>>,
  ) => Promise<unknown>;
}

/** Edits the attributes of an existing user or group. */
export function AttributesForm({
  schema,
  canEdit,
  values,
  required,
  onSave,
}: Props) {
  // Only what changed: the rest follows the server.
  const [edits, setEdits] = useState<AttributeValues>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const mutation = useMutation({
    mutationFn: onSave,
    onSuccess: () => toast.success("Changes saved"),
  });

  const editable = schema.filter(canEdit);
  const fixed = schema.filter((attribute) => !canEdit(attribute));
  const current = { ...values, ...edits };
  const changes = attributeChanges(editable, values, current);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (focusIncompleteInput(form)) return;
    const found = validateAttributes(editable, current, required);
    setErrors(found);
    if (Object.keys(found).length > 0) focusFirstError(form);
    else if (changes) {
      mutation.mutate(changes, {
        // Keeps what was edited in the meantime.
        onSuccess: () =>
          setEdits((latest) =>
            Object.fromEntries(
              Object.entries(latest).filter(
                ([name, value]) => value !== edits[name],
              ),
            ),
          ),
      });
    }
    else toast.info("There is nothing to save");
  }

  return (
    <div className="space-y-6">
      {editable.length > 0 && (
        <form noValidate onSubmit={submit} className="space-y-5">
          <AttributeFields
            schema={editable}
            values={current}
            required={required}
            errors={errors}
            onChange={(name, next) => {
              setEdits((previous) => ({ ...previous, [name]: next }));
              setErrors(({ [name]: _, ...rest }) => rest);
            }}
          />
          {mutation.error && (
            <ErrorAlert
              title="Could not save the changes"
              error={mutation.error}
            />
          )}
          <div className="flex gap-2">
            <SubmitButton pending={mutation.isPending}>
              Save changes
            </SubmitButton>
            {changes && !mutation.isPending && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setEdits({});
                  setErrors({});
                  mutation.reset();
                }}
              >
                Discard
              </Button>
            )}
          </div>
        </form>
      )}
      {fixed.length > 0 && <AttributeList schema={fixed} values={values} />}
    </div>
  );
}
