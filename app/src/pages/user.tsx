import { useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { AddMember } from "@/components/add-member";
import { AttributeList } from "@/components/attribute-fields";
import { AttributesForm } from "@/components/attributes-form";
import { DeleteUserDialog } from "@/components/delete-user";
import { MemberList } from "@/components/member-list";
import { ErrorAlert, PageSkeleton, usePageTitle } from "@/components/page";
import { Section } from "@/components/section";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/user-avatar";
import type { GetUserQuery } from "@/gql/graphql";
import { graphql } from "@/lib/api";
import { inFormOrder, toValues } from "@/lib/attributes";
import { paths } from "@/lib/paths";
import { AddUserToGroup, RemoveUserFromGroup, UpdateUser } from "@/lib/queries";
import { groupsQuery, userQuery, userSummaryQuery } from "@/lib/query-options";
import type { Session } from "@/lib/session";

type User = GetUserQuery["user"];

const isIn = (user: { groups: { displayName: string }[] }, group: string) =>
  user.groups.some(({ displayName }) => displayName === group);

export function UserPage({ session }: { session: Session }) {
  const { userId = "" } = useParams();
  const { data, error, refetch } = useQuery(userQuery(userId));
  if (data) {
    return (
      <UserDetails
        // Start over with the unsaved changes when moving to another user.
        key={data.user.id}
        user={data.user}
        schema={data.schema.userSchema.attributes}
        session={session}
      />
    );
  }
  if (error) {
    return (
      <ErrorAlert
        title={`Could not load the user ${userId}`}
        error={error}
        onRetry={() => refetch()}
      />
    );
  }
  return <PageSkeleton />;
}

function UserDetails({
  user,
  schema,
  session,
}: {
  user: User;
  schema: GetUserQuery["schema"]["userSchema"]["attributes"];
  session: Session;
}) {
  const name = user.displayName || user.id;
  usePageTitle(name);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: self } = useQuery(userSummaryQuery(session.userId));
  const [deleting, setDeleting] = useState(false);

  const isSelf = user.id === session.userId;
  const canChangePassword =
    session.isAdmin ||
    isSelf ||
    (self !== undefined &&
      isIn(self.user, "lldap_password_manager") &&
      !isIn(user, "lldap_admin"));
  const values = toValues(user.attributes);
  // What LLDAP keeps track of by itself. The ID is already in the header.
  const isRecord = (attribute: (typeof schema)[number]) =>
    attribute.isHardcoded && attribute.isReadonly;

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <UserAvatar name={name} photo={user.avatar} className="size-14" />
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight break-words">
              {name}
            </h1>
            <p className="font-mono text-sm break-all text-muted-foreground">
              {user.id}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {canChangePassword && (
            <Button asChild variant="outline">
              <Link to={paths.password(user.id)}>
                <KeyRound />
                Change password
              </Link>
            </Button>
          )}
          {session.isAdmin && (
            <Button
              variant="outline"
              className="text-destructive hover:text-destructive"
              onClick={() => setDeleting(true)}
            >
              <Trash2 />
              Delete
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Section title="Details">
          <AttributesForm
            schema={inFormOrder(schema.filter((a) => !isRecord(a)))}
            canEdit={(attribute) =>
              !attribute.isReadonly &&
              (session.isAdmin || (isSelf && attribute.isEditable))
            }
            values={values}
            required={isIn(user, "lldap_admin") ? [] : ["mail"]}
            onSave={async (changes) => {
              const clearsEmail =
                changes.removeAttributes.includes("mail") &&
                !changes.insertAttributes.some(({ name }) => name === "mail");
              await graphql(UpdateUser, {
                user: {
                  id: user.id,
                  // Every user has an email in the database: it can be empty, but not removed.
                  ...(clearsEmail && { email: "" }),
                  ...changes,
                },
              });
              await queryClient.invalidateQueries();
            }}
          />
        </Section>
        <div className="space-y-5">
          <UserGroups user={user} isAdmin={session.isAdmin} />
          <Section title="Record">
            <AttributeList
              schema={schema.filter((a) => isRecord(a) && a.name !== "user_id")}
              values={values}
            />
          </Section>
        </div>
      </div>

      <DeleteUserDialog
        userId={deleting ? user.id : null}
        onClose={() => setDeleting(false)}
        onDeleted={() => navigate(paths.users, { replace: true })}
      />
    </>
  );
}

function UserGroups({ user, isAdmin }: { user: User; isAdmin: boolean }) {
  const queryClient = useQueryClient();
  const groups = useQuery({ ...groupsQuery, enabled: isAdmin });
  const current = new Set(user.groups.map(({ id }) => id));
  return (
    <Section title="Groups">
      <div className="space-y-4">
        <MemberList
          empty="Not in any group."
          members={user.groups.map((group) => ({
            id: group.id,
            name: group.displayName,
            to: isAdmin ? paths.group(group.id) : undefined,
            removeLabel: `Remove from ${group.displayName}`,
            onRemove: isAdmin
              ? async () => {
                  await graphql(RemoveUserFromGroup, {
                    user: user.id,
                    group: group.id,
                  });
                  await queryClient.invalidateQueries();
                }
              : undefined,
          }))}
        />
        {isAdmin && (
          <AddMember
            label="Add to a group"
            searchLabel="Search groups"
            error={groups.error}
            options={groups.data?.groups
              .filter(({ id }) => !current.has(id))
              .map(({ id, displayName }) => ({
                id: String(id),
                name: displayName,
              }))}
            onAdd={async (option) => {
              await graphql(AddUserToGroup, {
                user: user.id,
                group: Number(option.id),
              });
              await queryClient.invalidateQueries();
            }}
          />
        )}
      </div>
    </Section>
  );
}
