import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router";
import { AddMember } from "@/components/add-member";
import { AttributeList } from "@/components/attribute-fields";
import { AttributesForm } from "@/components/attributes-form";
import { DeleteGroupDialog } from "@/components/delete-group";
import { MemberList } from "@/components/member-list";
import { ErrorAlert, PageHeader, PageSkeleton } from "@/components/page";
import { Section } from "@/components/section";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/user-avatar";
import type { GetGroupQuery } from "@/gql/graphql";
import { graphql } from "@/lib/api";
import { inFormOrder, toValues } from "@/lib/attributes";
import { paths } from "@/lib/paths";
import { AddUserToGroup, RemoveUserFromGroup, UpdateGroup } from "@/lib/queries";
import { groupQuery, usersQuery } from "@/lib/query-options";
import type { Session } from "@/lib/session";

type Group = GetGroupQuery["group"];

/** The server doesn't allow to rename the group of the administrators. */
const ADMIN_GROUP_ID = 1;

export function GroupPage({ session }: { session: Session }) {
  const { groupId = "" } = useParams();
  if (!/^\d+$/.test(groupId)) return <Navigate to="/" replace />;
  return <GroupLoader id={Number(groupId)} session={session} />;
}

function GroupLoader({ id, session }: { id: number; session: Session }) {
  const { data, error, refetch } = useQuery(groupQuery(id));
  if (data) {
    return (
      <GroupDetails
        // Start over with the unsaved changes when moving to another group.
        key={id}
        group={data.group}
        schema={data.schema.groupSchema.attributes}
        session={session}
      />
    );
  }
  if (error) {
    return (
      <ErrorAlert
        title="Could not load the group"
        error={error}
        onRetry={() => refetch()}
      />
    );
  }
  return <PageSkeleton />;
}

function GroupDetails({
  group,
  schema,
  session,
}: {
  group: Group;
  schema: GetGroupQuery["schema"]["groupSchema"]["attributes"];
  session: Session;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [deleting, setDeleting] = useState(false);
  const values = toValues(group.attributes);
  // What LLDAP keeps track of by itself.
  const isRecord = (attribute: (typeof schema)[number]) =>
    attribute.isHardcoded && attribute.isReadonly;

  return (
    <>
      <PageHeader
        title={group.displayName}
        actions={
          session.isAdmin && (
            <Button
              variant="outline"
              className="text-destructive hover:text-destructive"
              onClick={() => setDeleting(true)}
            >
              <Trash2 />
              Delete
            </Button>
          )
        }
      />
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-5">
          <Section title="Details">
            <AttributesForm
              schema={inFormOrder(schema.filter((a) => !isRecord(a)))}
              canEdit={(attribute) =>
                session.isAdmin &&
                !attribute.isReadonly &&
                !(group.id === ADMIN_GROUP_ID && attribute.name === "display_name")
              }
              values={values}
              required={["display_name"]}
              onSave={async (changes) => {
                await graphql(UpdateGroup, {
                  group: { id: group.id, ...changes },
                });
                await queryClient.invalidateQueries();
              }}
            />
          </Section>
          <GroupMembers group={group} isAdmin={session.isAdmin} />
        </div>
        <Section title="Record">
          <AttributeList schema={schema.filter(isRecord)} values={values} />
        </Section>
      </div>
      <DeleteGroupDialog
        group={deleting ? group : null}
        onClose={() => setDeleting(false)}
        onDeleted={() => navigate(paths.groups, { replace: true })}
      />
    </>
  );
}

function GroupMembers({ group, isAdmin }: { group: Group; isAdmin: boolean }) {
  const queryClient = useQueryClient();
  const users = useQuery({ ...usersQuery, enabled: isAdmin });
  const current = new Set(group.users.map(({ id }) => id));
  return (
    <Section title="Members">
      <div className="space-y-4">
        <MemberList
          empty="This group has no members."
          members={group.users.map((user) => {
            const name = user.displayName || user.id;
            return {
              id: user.id,
              name,
              detail: user.id,
              icon: <UserAvatar name={name} />,
              to: paths.user(user.id),
              removeLabel: `Remove ${name} from the group`,
              onRemove: isAdmin
                ? async () => {
                    await graphql(RemoveUserFromGroup, {
                      user: user.id,
                      group: group.id,
                    });
                    await queryClient.invalidateQueries();
                  }
                : undefined,
            };
          })}
        />
        {isAdmin && (
          <AddMember
            label="Add a member"
            searchLabel="Search users"
            error={users.error}
            options={users.data?.users
              .filter(({ id }) => !current.has(id))
              .map(({ id, displayName }) => ({
                id,
                name: displayName || id,
                detail: id,
              }))}
            onAdd={async (option) => {
              await graphql(AddUserToGroup, {
                user: option.id,
                group: group.id,
              });
              await queryClient.invalidateQueries();
            }}
          />
        )}
      </div>
    </Section>
  );
}
