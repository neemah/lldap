import { CircleAlert, type LucideIcon } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { errorMessage } from "@/lib/format";

export function usePageTitle(title: string) {
  useEffect(() => {
    document.title = `${title} · LLDAP`;
  }, [title]);
}

export function PageHeader({
  title,
  actions,
}: {
  title: string;
  actions?: ReactNode;
}) {
  usePageTitle(title);
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {actions}
    </div>
  );
}

/** Takes the place of a details page or a form while it's loading. */
export function PageSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="space-y-6">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-80 w-full max-w-2xl rounded-lg" />
    </div>
  );
}

export function ErrorAlert({
  title,
  error,
  onRetry,
}: {
  title?: string;
  error: unknown;
  onRetry?: () => void;
}) {
  return (
    <Alert
      variant="destructive"
      className="border-destructive/30 bg-destructive/5"
    >
      <CircleAlert />
      {title && <AlertTitle>{title}</AlertTitle>}
      <AlertDescription className="break-words whitespace-pre-line">
        {errorMessage(error)}
        {onRetry && (
          <Button
            variant="outline"
            size="sm"
            className="mt-2 text-foreground"
            onClick={onRetry}
          >
            Try again
          </Button>
        )}
      </AlertDescription>
    </Alert>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center rounded-lg border border-dashed px-6 py-14 text-center">
      <Icon className="mb-3 size-6 text-muted-foreground" />
      <h2 className="font-medium">{title}</h2>
      <p className="mt-1 mb-5 max-w-sm text-sm text-muted-foreground">
        {description}
      </p>
      {action}
    </div>
  );
}
