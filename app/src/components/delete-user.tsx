import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ConfirmDelete } from "@/components/confirm-delete";
import { graphql } from "@/lib/api";
import { DeleteUser } from "@/lib/queries";
import { usersQuery } from "@/lib/query-options";

export function DeleteUserDialog({
  userId,
  onClose,
  onDeleted,
}: {
  /** The dialog is closed when it's null. */
  userId: string | null;
  onClose: () => void;
  onDeleted?: () => void;
}) {
  const queryClient = useQueryClient();
  return (
    <ConfirmDelete
      open={userId !== null}
      onOpenChange={(open) => !open && onClose()}
      title="Delete user?"
      description={
        <>
          <b className="font-medium text-foreground">{userId}</b> will lose
          access to every service connected to LLDAP. This can’t be undone.
        </>
      }
      confirmLabel="Delete user"
      onConfirm={async () => {
        if (userId === null) return;
        await graphql(DeleteUser, { user: userId });
        toast.success(`User ${userId} deleted`);
        onDeleted?.();
        await queryClient.invalidateQueries({ queryKey: usersQuery.queryKey });
        await queryClient.invalidateQueries({ queryKey: ["group"] });
      }}
    />
  );
}
