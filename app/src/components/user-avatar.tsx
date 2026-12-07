import { cn } from "cn";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { initials } from "@/lib/format";

interface Props {
  name: string;
  /** Base64-encoded JPEG. */
  photo?: string | null;
  className?: string;
}

/** Decorative: always goes next to the name of the user. */
export function UserAvatar({ name, photo, className }: Props) {
  return (
    <Avatar aria-hidden className={cn("size-8", className)}>
      {photo && (
        <AvatarImage
          src={`data:image/jpeg;base64,${photo}`}
          alt=""
          className="object-cover"
        />
      )}
      <AvatarFallback className="bg-accent text-xs font-medium text-accent-foreground">
        {initials(name)}
      </AvatarFallback>
    </Avatar>
  );
}
