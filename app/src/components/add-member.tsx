import { useMutation } from "@tanstack/react-query";
import { LoaderCircle, Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { errorMessage } from "@/lib/format";
import { searchRows } from "@/lib/table";

const MAX_OPTIONS = 50;

export interface Option {
  id: string;
  name: string;
  detail?: string;
}

interface Props {
  label: string;
  searchLabel: string;
  /** Undefined while loading. */
  options: Option[] | undefined;
  /** Why the options could not be loaded. */
  error: unknown;
  onAdd: (option: Option) => Promise<unknown>;
}

/** A button that opens a searchable list, to add a user to a group or the other way around. */
export function AddMember({
  label,
  searchLabel,
  options,
  error,
  onAdd,
}: Props) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const mutation = useMutation({
    mutationFn: onAdd,
    onError: (e, option) =>
      toast.error(`Could not add ${option.name}`, {
        description: errorMessage(e),
      }),
  });
  const found = searchRows(
    options ?? [],
    (option) => [option.name, option.detail ?? ""],
    search,
  );
  const hidden = found.length - MAX_OPTIONS;
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setSearch("");
      }}
    >
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" disabled={mutation.isPending}>
          {mutation.isPending ? (
            <LoaderCircle className="animate-spin" />
          ) : (
            <Plus />
          )}
          {label}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-0">
        <Command shouldFilter={false} label={searchLabel}>
          <CommandInput
            placeholder={searchLabel}
            value={search}
            onValueChange={setSearch}
          />
          <CommandList>
            <CommandEmpty>
              {error
                ? errorMessage(error)
                : !options
                  ? "Loading…"
                  : search
                    ? "Nothing found"
                    : "Nothing left to add"}
            </CommandEmpty>
            {found.length > 0 && (
              <CommandGroup>
                {found.slice(0, MAX_OPTIONS).map((option) => (
                  <CommandItem
                    key={option.id}
                    value={option.id}
                    onSelect={() => {
                      setOpen(false);
                      mutation.mutate(option);
                    }}
                  >
                    <span className="truncate">{option.name}</span>
                    {option.detail && (
                      <span className="ml-auto truncate font-mono text-xs text-muted-foreground">
                        {option.detail}
                      </span>
                    )}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {hidden > 0 && (
              <p className="px-3 pb-3 text-xs text-muted-foreground">
                {hidden} more. Type to narrow the list.
              </p>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
