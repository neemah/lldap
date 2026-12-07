import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Minus, Plus, TableProperties, Trash2, TriangleAlert } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { toast } from "sonner";
import { ConfirmDelete } from "@/components/confirm-delete";
import { DataTable, type Column } from "@/components/data-table";
import { EmptyState, ErrorAlert, PageHeader } from "@/components/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { graphql } from "@/lib/api";
import {
  describeAttribute,
  invalidNameCharacters,
  typeLabels,
  type AttributeSchema,
  type EntityKind,
} from "@/lib/attributes";
import { paths } from "@/lib/paths";
import { DeleteGroupAttribute, DeleteUserAttribute } from "@/lib/queries";
import { schemaQuery } from "@/lib/query-options";
import type { Session } from "@/lib/session";

function YesNo({ value }: { value: boolean }) {
  const Icon = value ? Check : Minus;
  return (
    <>
      <Icon
        aria-hidden
        className={value ? "size-4 text-primary" : "size-4 text-muted-foreground"}
      />
      <span className="sr-only">{value ? "Yes" : "No"}</span>
    </>
  );
}

function AttributeName({
  kind,
  attribute,
}: {
  kind: EntityKind;
  attribute: AttributeSchema;
}) {
  const { ldapName, aliases } = describeAttribute(kind, attribute);
  const invalid = attribute.isHardcoded
    ? []
    : invalidNameCharacters(attribute.name);
  return (
    <div className="leading-tight whitespace-normal">
      <span className="font-mono text-[0.8125rem] font-medium break-all">
        {ldapName}
      </span>
      {aliases.length > 0 && (
        <div className="mt-0.5 text-xs text-muted-foreground">
          Also <span className="font-mono">{aliases.join(", ")}</span>
        </div>
      )}
      {invalid.length > 0 && (
        <div className="mt-1 flex items-start gap-1.5 text-xs text-destructive">
          <TriangleAlert aria-hidden className="size-3.5 shrink-0" />
          LDAP doesn’t allow these characters in a name: {invalid.join(" ")}
        </div>
      )}
    </div>
  );
}

const columnsFor = (kind: EntityKind): Column<AttributeSchema>[] => [
  {
    id: "name",
    header: "Attribute",
    sortValue: (attribute) => describeAttribute(kind, attribute).ldapName,
    cell: (attribute) => <AttributeName kind={kind} attribute={attribute} />,
  },
  {
    id: "type",
    header: "Type",
    sortValue: (attribute) => typeLabels[attribute.attributeType],
    cell: (attribute) => (
      <div className="leading-tight">
        {typeLabels[attribute.attributeType]}
        {attribute.isList && (
          <div className="text-xs text-muted-foreground">Multiple values</div>
        )}
      </div>
    ),
  },
  {
    id: "visible",
    header: "Visible to users",
    cell: (attribute) => <YesNo value={attribute.isVisible} />,
    className: "hidden md:table-cell",
  },
  {
    id: "editable",
    header: "Editable by users",
    cell: (attribute) => <YesNo value={attribute.isEditable} />,
    className: "hidden md:table-cell",
  },
  {
    id: "origin",
    header: "Origin",
    sortValue: (attribute) => (attribute.isHardcoded ? "Built-in" : "Custom"),
    cell: (attribute) =>
      attribute.isHardcoded ? (
        <span className="text-muted-foreground">Built-in</span>
      ) : (
        <Badge variant="secondary">Custom</Badge>
      ),
    className: "hidden sm:table-cell",
  },
];

const tableColumns = {
  user: columnsFor("user"),
  // Only administrators can edit groups.
  group: columnsFor("group").filter(({ id }) => id !== "editable"),
};

export function AttributesPage({
  kind,
  session,
}: {
  kind: EntityKind;
  session: Session;
}) {
  const queryClient = useQueryClient();
  const { data, error, refetch } = useQuery(schemaQuery(kind));
  const [deleting, setDeleting] = useState<string | null>(null);
  // Sorting by origin keeps the order of the names.
  const rows = useMemo(
    () =>
      data?.toSorted((a, b) =>
        describeAttribute(kind, a).ldapName.localeCompare(
          describeAttribute(kind, b).ldapName,
        ),
      ),
    [data, kind],
  );

  const createButton = session.isAdmin && (
    <Button asChild>
      <Link
        to={
          kind === "user"
            ? paths.createUserAttribute
            : paths.createGroupAttribute
        }
      >
        <Plus />
        Create attribute
      </Link>
    </Button>
  );

  return (
    <>
      <PageHeader
        title={kind === "user" ? "User attributes" : "Group attributes"}
        actions={createButton}
      />
      {error ? (
        <ErrorAlert
          title="Could not load the attributes"
          error={error}
          onRetry={() => refetch()}
        />
      ) : (
        <DataTable
          rows={rows}
          columns={tableColumns[kind]}
          rowKey={(attribute) => attribute.name}
          // The custom ones first: they are the ones that can change.
          defaultSort={{ column: "origin", direction: "desc" }}
          searchLabel="Search attributes"
          searchValues={(attribute) => {
            const { ldapName, aliases } = describeAttribute(kind, attribute);
            return [attribute.name, ldapName, ...aliases];
          }}
          noun="attribute"
          empty={
            <EmptyState
              icon={TableProperties}
              title="No attributes"
              description={`Attributes are the details that LLDAP keeps about each ${kind}.`}
              action={createButton}
            />
          }
          actions={
            session.isAdmin
              ? (attribute) =>
                  !attribute.isHardcoded && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Delete ${attribute.name}`}
                      title={`Delete ${attribute.name}`}
                      className="text-muted-foreground hover:text-destructive"
                      onClick={() => setDeleting(attribute.name)}
                    >
                      <Trash2 />
                    </Button>
                  )
              : undefined
          }
        />
      )}
      <ConfirmDelete
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete attribute?"
        description={
          <>
            Every {kind} will lose its value of{" "}
            <b className="font-medium text-foreground">{deleting}</b>. This
            can’t be undone.
          </>
        }
        confirmLabel="Delete attribute"
        onConfirm={async () => {
          if (deleting === null) return;
          await (kind === "user"
            ? graphql(DeleteUserAttribute, { name: deleting })
            : graphql(DeleteGroupAttribute, { name: deleting }));
          await queryClient.invalidateQueries();
          toast.success(`Attribute ${deleting} deleted`);
        }}
      />
    </>
  );
}
