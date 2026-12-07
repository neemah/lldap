import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useId, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";
import { focusFirstError } from "@/components/attribute-fields";
import { FormField, TextField } from "@/components/form-field";
import { ErrorAlert, PageHeader } from "@/components/page";
import { Section } from "@/components/section";
import { SubmitButton } from "@/components/submit-button";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { graphql } from "@/lib/api";
import {
  attributeNameError,
  typeLabels,
  type AttributeSchema,
  type EntityKind,
} from "@/lib/attributes";
import { paths } from "@/lib/paths";
import { CreateGroupAttribute, CreateUserAttribute } from "@/lib/queries";

type AttributeType = AttributeSchema["attributeType"];

function CheckboxField({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="flex items-start gap-3">
      <Checkbox
        id={id}
        aria-describedby={`${id}-hint`}
        checked={checked}
        onCheckedChange={(next) => onChange(next === true)}
      />
      <div className="space-y-1">
        <Label htmlFor={id}>{label}</Label>
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      </div>
    </div>
  );
}

export function CreateAttributePage({ kind }: { kind: EntityKind }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [attributeType, setAttributeType] = useState<AttributeType>("STRING");
  const [isList, setIsList] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const [isEditable, setIsEditable] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const nameError = attributeNameError(name.trim());
  const listPath = kind === "user" ? paths.userAttributes : paths.groupAttributes;

  const mutation = useMutation({
    mutationFn: async () => {
      const attribute = {
        name: name.trim(),
        attributeType,
        isList,
        isVisible,
        isEditable,
      };
      await (kind === "user"
        ? graphql(CreateUserAttribute, attribute)
        : graphql(CreateGroupAttribute, attribute));
    },
    onSuccess: () => {
      queryClient.invalidateQueries();
      toast.success(`Attribute ${name.trim()} created`);
      navigate(listPath, { replace: true });
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
    if (nameError) focusFirstError(event.currentTarget);
    else mutation.mutate();
  }

  return (
    <>
      <PageHeader title={`Create ${kind} attribute`} />
      <form noValidate onSubmit={submit} className="max-w-2xl space-y-5">
        <Section title="Attribute">
          <div className="space-y-5">
            <TextField
              label="Name"
              name="name"
              required
              autoFocus
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              hint="The name in LDAP. Letters, digits and dashes only."
              value={name}
              onChange={(e) => setName(e.target.value)}
              error={submitted ? nameError : undefined}
            />
            <FormField label="Type">
              {({ required: _, ...control }) => (
                <Select
                  value={attributeType}
                  onValueChange={(next) =>
                    setAttributeType(next as AttributeType)
                  }
                >
                  <SelectTrigger {...control} className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(typeLabels).map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </FormField>
            <CheckboxField
              label="Multiple values"
              hint={`Each ${kind} can have several values, for example phone numbers.`}
              checked={isList}
              onChange={setIsList}
            />
            <CheckboxField
              label="Visible to users"
              hint="Otherwise, only administrators see it in LLDAP."
              checked={isVisible}
              onChange={(next) => {
                setIsVisible(next);
                // Nobody can edit what they don't see.
                if (!next) setIsEditable(false);
              }}
            />
            {kind === "user" && (
              <CheckboxField
                label="Editable by users"
                hint="Users can change it in their own profile."
                checked={isEditable}
                onChange={(next) => {
                  setIsEditable(next);
                  if (next) setIsVisible(true);
                }}
              />
            )}
          </div>
        </Section>
        {mutation.error && (
          <ErrorAlert
            title="Could not create the attribute"
            error={mutation.error}
          />
        )}
        <div className="flex gap-2">
          <SubmitButton pending={mutation.isPending}>
            Create attribute
          </SubmitButton>
          <Button asChild variant="ghost">
            <Link to={listPath}>Cancel</Link>
          </Button>
        </div>
      </form>
    </>
  );
}
