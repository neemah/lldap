import { useQuery } from "@tanstack/react-query";
import { FolderPlus, FolderTree, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { DataTable, type Column } from "@/components/data-table";
import { DeleteGroupDialog } from "@/components/delete-group";
import { EmptyState, ErrorAlert, PageHeader } from "@/components/page";
import { Button } from "@/components/ui/button";
import type { ListGroupsQuery } from "@/gql/graphql";
import { formatDate } from "@/lib/format";
import { paths } from "@/lib/paths";
import { groupsQuery } from "@/lib/query-options";
import type { Session } from "@/lib/session";

type Group = ListGroupsQuery["groups"][number];

const columns: Column<Group>[] = [
  {
    id: "name",
    header: "Group",
    sortValue: (group) => group.displayName,
    cell: (group) => (
      <Link
        to={paths.group(group.id)}
        className="font-medium underline-offset-4 hover:underline"
      >
        {group.displayName}
      </Link>
    ),
  },
  {
    id: "created",
    header: "Created",
    sortValue: (group) => group.creationDate,
    cell: (group) => (
      <span className="text-muted-foreground tabular-nums">
        {formatDate(group.creationDate)}
      </span>
    ),
  },
];

export function GroupsPage({ session }: { session: Session }) {
  const { data, error, refetch } = useQuery(groupsQuery);
  const [deleting, setDeleting] = useState<Group | null>(null);

  const createButton = session.isAdmin && (
    <Button asChild>
      <Link to={paths.createGroup}>
        <FolderPlus />
        Create group
      </Link>
    </Button>
  );

  return (
    <>
      <PageHeader title="Groups" actions={createButton} />
      {error ? (
        <ErrorAlert
          title="Could not load the groups"
          error={error}
          onRetry={() => refetch()}
        />
      ) : (
        <DataTable
          rows={data?.groups}
          columns={columns}
          rowKey={(group) => group.id}
          defaultSort={{ column: "name", direction: "asc" }}
          searchLabel="Search groups"
          searchValues={(group) => [group.displayName]}
          noun="group"
          empty={
            <EmptyState
              icon={FolderTree}
              title="No groups yet"
              description="Services can use groups to decide who has access to what."
              action={createButton}
            />
          }
          actions={
            session.isAdmin
              ? (group) => (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Delete ${group.displayName}`}
                    title={`Delete ${group.displayName}`}
                    className="text-muted-foreground hover:text-destructive"
                    onClick={() => setDeleting(group)}
                  >
                    <Trash2 />
                  </Button>
                )
              : undefined
          }
        />
      )}
      <DeleteGroupDialog group={deleting} onClose={() => setDeleting(null)} />
    </>
  );
}
