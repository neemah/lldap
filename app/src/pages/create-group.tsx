import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";
import {
  AttributeFields,
  focusFirstError,
  focusIncompleteInput,
} from "@/components/attribute-fields";
import { TextField } from "@/components/form-field";
import { ErrorAlert, PageHeader, PageSkeleton } from "@/components/page";
import { Section } from "@/components/section";
import { SubmitButton } from "@/components/submit-button";
import { Button } from "@/components/ui/button";
import { graphql } from "@/lib/api";
import {
  filledAttributes,
  validateAttributes,
  type AttributeSchema,
  type AttributeValues,
} from "@/lib/attributes";
import { paths } from "@/lib/paths";
import { CreateGroup } from "@/lib/queries";
import { schemaQuery } from "@/lib/query-options";

export function CreateGroupPage() {
  const { data, error, refetch } = useQuery(schemaQuery("group"));
  if (error && !data) {
    return (
      <ErrorAlert
        title="Could not load the attributes"
        error={error}
        onRetry={() => refetch()}
      />
    );
  }
  if (!data) return <PageSkeleton />;
  return (
    <>
      <PageHeader title="Create group" />
      <CreateGroupForm
        schema={data.filter((a) => !a.isReadonly && a.name !== "display_name")}
      />
    </>
  );
}

function CreateGroupForm({ schema }: { schema: AttributeSchema[] }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [values, setValues] = useState<AttributeValues>({});
  const [submitted, setSubmitted] = useState(false);
  const nameError = name.trim() ? undefined : "Name is required";
  const attributeErrors = validateAttributes(schema, values, []);

  const mutation = useMutation({
    mutationFn: () =>
      graphql(CreateGroup, {
        group: {
          displayName: name.trim(),
          attributes: filledAttributes(schema, values),
        },
      }),
    onSuccess: ({ createGroupWithDetails: group }) => {
      queryClient.invalidateQueries();
      toast.success(`Group ${group.displayName} created`);
      navigate(paths.group(group.id), { replace: true });
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (focusIncompleteInput(form)) return;
    setSubmitted(true);
    if (!nameError && Object.keys(attributeErrors).length === 0) {
      mutation.mutate();
    } else focusFirstError(form);
  }

  return (
    <form noValidate onSubmit={submit} className="max-w-2xl space-y-5">
      <Section title="Details">
        <div className="space-y-5">
          <TextField
            label="Name"
            name="name"
            required
            autoFocus
            autoComplete="off"
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={submitted ? nameError : undefined}
          />
          <AttributeFields
            schema={schema}
            values={values}
            errors={submitted ? attributeErrors : {}}
            onChange={(attribute, next) =>
              setValues((previous) => ({ ...previous, [attribute]: next }))
            }
          />
        </div>
      </Section>
      {mutation.error && (
        <ErrorAlert title="Could not create the group" error={mutation.error} />
      )}
      <div className="flex gap-2">
        <SubmitButton pending={mutation.isPending}>Create group</SubmitButton>
        <Button asChild variant="ghost">
          <Link to={paths.groups}>Cancel</Link>
        </Button>
      </div>
    </form>
  );
}
