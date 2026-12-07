import type { ReactNode } from "react";
import { Link } from "react-router";
import { RemoveMember } from "@/components/remove-member";

export interface Member {
  id: string | number;
  name: string;
  detail?: string;
  icon?: ReactNode;
  /** Absent when the current user can't open the page of the member. */
  to?: string;
  /** Absent when the current user can't change the membership. */
  onRemove?: () => Promise<unknown>;
  removeLabel: string;
}

/** The groups of a user, or the users of a group. */
export function MemberList({
  members,
  empty,
}: {
  members: Member[];
  empty: string;
}) {
  if (members.length === 0) {
    return <p className="text-sm text-muted-foreground">{empty}</p>;
  }
  return (
    <ul className="divide-y">
      {members.map(
        ({ id, name, detail, icon, to, onRemove, removeLabel }) => (
          <li key={id} className="flex min-h-11 items-center gap-3 py-1.5">
            {icon}
            <div className="min-w-0 flex-1 leading-tight">
              {to ? (
                <Link
                  to={to}
                  className="text-sm font-medium break-words underline-offset-4 hover:underline"
                >
                  {name}
                </Link>
              ) : (
                <span className="text-sm font-medium break-words">{name}</span>
              )}
              {detail && (
                <div className="truncate font-mono text-xs text-muted-foreground">
                  {detail}
                </div>
              )}
            </div>
            {onRemove && <RemoveMember label={removeLabel} onRemove={onRemove} />}
          </li>
        ),
      )}
    </ul>
  );
}
