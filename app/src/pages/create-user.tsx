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
import { emptyPassword, NewPasswordFields } from "@/components/new-password-fields";
import { ErrorAlert, PageHeader, PageSkeleton } from "@/components/page";
import { Section } from "@/components/section";
import { SubmitButton } from "@/components/submit-button";
import { Button } from "@/components/ui/button";
import { graphql } from "@/lib/api";
import {
  filledAttributes,
  inFormOrder,
  validateAttributes,
  type AttributeSchema,
  type AttributeValues,
} from "@/lib/attributes";
import { errorMessage } from "@/lib/format";
import { setPassword } from "@/lib/opaque";
import { newPasswordErrors } from "@/lib/password";
import { paths } from "@/lib/paths";
import { CreateUser } from "@/lib/queries";
import { schemaQuery } from "@/lib/query-options";

const required = ["mail"];

export function CreateUserPage() {
  const { data, error, refetch } = useQuery(schemaQuery("user"));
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
      <PageHeader title="Create user" />
      <CreateUserForm schema={inFormOrder(data.filter((a) => !a.isReadonly))} />
    </>
  );
}

function CreateUserForm({ schema }: { schema: AttributeSchema[] }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [username, setUsername] = useState("");
  const [values, setValues] = useState<AttributeValues>({});
  const [password, setPasswordValue] = useState(emptyPassword);
  const [submitted, setSubmitted] = useState(false);

  const usernameError = username.trim() ? undefined : "Username is required";
  const attributeErrors = validateAttributes(schema, values, required);
  const passwordErrors = newPasswordErrors(
    password.password,
    password.confirmation,
    { optional: true },
  );

  const mutation = useMutation({
    mutationFn: async () => {
      const { createUser } = await graphql(CreateUser, {
        user: {
          id: username.trim(),
          attributes: filledAttributes(schema, values),
        },
      });
      let passwordError: unknown;
      if (password.password) {
        try {
          await setPassword(createUser.id, password.password);
        } catch (e) {
          passwordError = e;
        }
      }
      return { id: createUser.id, passwordError };
    },
    onSuccess: ({ id, passwordError }) => {
      queryClient.invalidateQueries();
      if (passwordError === undefined) {
        toast.success(`User ${id} created`);
        navigate(paths.user(id), { replace: true });
      } else {
        // The user exists now: submitting this form again would only fail.
        toast.error(`User ${id} was created, but without a password`, {
          description: errorMessage(passwordError),
        });
        navigate(paths.password(id), { replace: true });
      }
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (focusIncompleteInput(form)) return;
    setSubmitted(true);
    const valid =
      !usernameError &&
      Object.keys(attributeErrors).length === 0 &&
      !passwordErrors.password &&
      !passwordErrors.confirmation;
    if (valid) mutation.mutate();
    else focusFirstError(form);
  }

  return (
    <form noValidate onSubmit={submit} className="max-w-2xl space-y-5">
      <Section title="Details">
        <div className="space-y-5">
          <TextField
            label="Username"
            name="username"
            required
            autoFocus
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            hint="Used to log in. It can’t be changed later."
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            error={submitted ? usernameError : undefined}
          />
          <AttributeFields
            schema={schema}
            values={values}
            required={required}
            errors={submitted ? attributeErrors : {}}
            onChange={(name, next) =>
              setValues((previous) => ({ ...previous, [name]: next }))
            }
          />
        </div>
      </Section>
      <Section title="Password">
        <div className="space-y-5">
          <NewPasswordFields
            optional
            value={password}
            onChange={setPasswordValue}
            errors={submitted ? passwordErrors : {}}
          />
        </div>
      </Section>
      {mutation.error && (
        <ErrorAlert title="Could not create the user" error={mutation.error} />
      )}
      <div className="flex gap-2">
        <SubmitButton pending={mutation.isPending}>Create user</SubmitButton>
        <Button asChild variant="ghost">
          <Link to={paths.users}>Cancel</Link>
        </Button>
      </div>
    </form>
  );
}
