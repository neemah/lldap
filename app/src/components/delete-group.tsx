import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ConfirmDelete } from "@/components/confirm-delete";
import { graphql } from "@/lib/api";
import { DeleteGroup } from "@/lib/queries";
import { groupsQuery } from "@/lib/query-options";

export function DeleteGroupDialog({
  group,
  onClose,
  onDeleted,
}: {
  /** The dialog is closed when it's null. */
  group: { id: number; displayName: string } | null;
  onClose: () => void;
  onDeleted?: () => void;
}) {
  const queryClient = useQueryClient();
  return (
    <ConfirmDelete
      open={group !== null}
      onOpenChange={(open) => !open && onClose()}
      title="Delete group?"
      description={
        <>
          The members of{" "}
          <b className="font-medium text-foreground">{group?.displayName}</b>{" "}
          keep their accounts, but lose what this group gives access to. This
          can’t be undone.
        </>
      }
      confirmLabel="Delete group"
      onConfirm={async () => {
        if (!group) return;
        await graphql(DeleteGroup, { group: group.id });
        toast.success(`Group ${group.displayName} deleted`);
        onDeleted?.();
        await queryClient.invalidateQueries({ queryKey: groupsQuery.queryKey });
        await queryClient.invalidateQueries({ queryKey: ["user"] });
      }}
    />
  );
}
