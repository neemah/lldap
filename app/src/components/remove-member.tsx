import { useMutation } from "@tanstack/react-query";
import { LoaderCircle, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/format";

export function RemoveMember({
  label,
  onRemove,
}: {
  label: string;
  onRemove: () => Promise<unknown>;
}) {
  const mutation = useMutation({
    mutationFn: onRemove,
    onError: (error) =>
      toast.error("Could not update the group", {
        description: errorMessage(error),
      }),
  });
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={label}
      title={label}
      disabled={mutation.isPending}
      onClick={() => mutation.mutate()}
    >
      {mutation.isPending ? <LoaderCircle className="animate-spin" /> : <X />}
    </Button>
  );
}
