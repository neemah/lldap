import { useQuery } from "@tanstack/react-query";
import { Ellipsis, KeyRound, Trash2, UserPlus, UserRound, Users } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { DataTable, type Column } from "@/components/data-table";
import { DeleteUserDialog } from "@/components/delete-user";
import { EmptyState, ErrorAlert, PageHeader } from "@/components/page";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { UserAvatar } from "@/components/user-avatar";
import type { ListUsersQuery } from "@/gql/graphql";
import { formatDate } from "@/lib/format";
import { paths } from "@/lib/paths";
import { usersQuery } from "@/lib/query-options";
import type { Session } from "@/lib/session";

type User = ListUsersQuery["users"][number];

const columns: Column<User>[] = [
  {
    id: "user",
    header: "User",
    sortValue: (user) => user.displayName || user.id,
    cell: (user) => (
      <div className="flex items-center gap-3">
        <UserAvatar name={user.displayName || user.id} />
        <div className="min-w-0 leading-tight">
          <Link
            to={paths.user(user.id)}
            className="font-medium underline-offset-4 hover:underline"
          >
            {user.displayName || user.id}
          </Link>
          <div className="font-mono text-xs text-muted-foreground">
            {user.id}
          </div>
        </div>
      </div>
    ),
  },
  {
    id: "email",
    header: "Email",
    sortValue: (user) => user.email,
    cell: (user) => user.email,
    className: "hidden sm:table-cell",
  },
  {
    id: "firstName",
    header: "First name",
    sortValue: (user) => user.firstName,
    cell: (user) => user.firstName,
    className: "hidden lg:table-cell",
  },
  {
    id: "lastName",
    header: "Last name",
    sortValue: (user) => user.lastName,
    cell: (user) => user.lastName,
    className: "hidden lg:table-cell",
  },
  {
    id: "created",
    header: "Created",
    sortValue: (user) => user.creationDate,
    cell: (user) => (
      <span className="text-muted-foreground tabular-nums">
        {formatDate(user.creationDate)}
      </span>
    ),
    className: "hidden md:table-cell",
  },
];

export function UsersPage({ session }: { session: Session }) {
  const { data, error, refetch } = useQuery(usersQuery);
  const [deleting, setDeleting] = useState<string | null>(null);

  const createButton = session.isAdmin && (
    <Button asChild>
      <Link to={paths.createUser}>
        <UserPlus />
        Create user
      </Link>
    </Button>
  );

  return (
    <>
      <PageHeader title="Users" actions={createButton} />
      {error ? (
        <ErrorAlert
          title="Could not load the users"
          error={error}
          onRetry={() => refetch()}
        />
      ) : (
        <DataTable
          rows={data?.users}
          columns={columns}
          rowKey={(user) => user.id}
          defaultSort={{ column: "user", direction: "asc" }}
          searchLabel="Search users"
          searchValues={(user) => [
            user.id,
            user.email,
            user.displayName,
            user.firstName,
            user.lastName,
          ]}
          noun="user"
          empty={
            <EmptyState
              icon={Users}
              title="No users yet"
              description="The people you add here can log in to the services connected to LLDAP."
              action={createButton}
            />
          }
          actions={
            session.isAdmin
              ? (user) => (
                  <UserActions
                    user={user}
                    onDelete={() => setDeleting(user.id)}
                  />
                )
              : undefined
          }
        />
      )}
      <DeleteUserDialog userId={deleting} onClose={() => setDeleting(null)} />
    </>
  );
}

function UserActions({ user, onDelete }: { user: User; onDelete: () => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Actions for ${user.id}`}
        >
          <Ellipsis />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem asChild>
          <Link to={paths.user(user.id)}>
            <UserRound />
            View details
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to={paths.password(user.id)}>
            <KeyRound />
            Change password
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={onDelete}>
          <Trash2 />
          Delete user
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
