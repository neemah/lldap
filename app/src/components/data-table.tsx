import { ArrowDown, ArrowUp, ChevronsUpDown, Search, X } from "lucide-react";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { searchRows, sortRows, type Sort } from "@/lib/table";

const PAGE_SIZE = 50;

export interface Column<Row> {
  id: string;
  header: string;
  /** The text to sort by. Columns without it can't be sorted. */
  sortValue?: (row: Row) => string;
  cell: (row: Row) => ReactNode;
  className?: string;
}

interface Props<Row> {
  /** Undefined while loading. */
  rows: Row[] | undefined;
  columns: Column<Row>[];
  rowKey: (row: Row) => string | number;
  defaultSort: Sort;
  searchValues: (row: Row) => string[];
  searchLabel: string;
  /** "user" -> "1 user", "2 users" */
  noun: string;
  /** Shown when there are no rows at all, as opposed to no search results. */
  empty: ReactNode;
  actions?: (row: Row) => ReactNode;
}

export function DataTable<Row>({
  rows,
  columns,
  rowKey,
  defaultSort,
  searchValues,
  searchLabel,
  noun,
  empty,
  actions,
}: Props<Row>) {
  // In the URL, so that it's still there when coming back from a details page.
  const [params, setParams] = useSearchParams();
  const search = params.get("q") ?? "";
  const searchRef = useRef<HTMLInputElement>(null);
  const [sort, setSort] = useState(defaultSort);
  const [page, setPage] = useState(0);

  const visible = useMemo(() => {
    const found = searchRows(rows ?? [], searchValues, search);
    const value = columns.find((c) => c.id === sort.column)?.sortValue;
    return value ? sortRows(found, value, sort.direction) : found;
    // The callbacks are the same for a given table.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, search, sort]);

  const pageCount = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  // The list can shrink under us, e.g. after a deletion.
  const currentPage = Math.min(page, pageCount - 1);
  const pageRows = visible.slice(
    currentPage * PAGE_SIZE,
    (currentPage + 1) * PAGE_SIZE,
  );

  function updateSearch(value: string) {
    setPage(0);
    setParams(value ? { q: value } : {}, { replace: true });
  }

  function toggleSort(column: string) {
    setPage(0);
    setSort((previous) => ({
      column,
      direction:
        previous.column === column && previous.direction === "asc"
          ? "desc"
          : "asc",
    }));
  }

  if (rows?.length === 0) return empty;

  const count = search ? `${visible.length} of ${rows?.length ?? 0}` : visible.length;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-4">
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            ref={searchRef}
            type="text"
            aria-label={searchLabel}
            placeholder={searchLabel}
            value={search}
            onChange={(e) => updateSearch(e.target.value)}
            className="bg-card pr-9 pl-9"
          />
          {search && (
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label="Clear search"
              className="absolute top-1/2 right-1.5 -translate-y-1/2"
              onClick={() => {
                updateSearch("");
                searchRef.current?.focus();
              }}
            >
              <X />
            </Button>
          )}
        </div>
        {rows && (
          <p
            aria-live="polite"
            className="shrink-0 text-sm text-muted-foreground tabular-nums"
          >
            {count} {rows.length === 1 ? noun : `${noun}s`}
          </p>
        )}
      </div>

      <div className="overflow-hidden rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/60 hover:bg-muted/60">
              {columns.map((column) => {
                const active = sort.column === column.id;
                const Icon = !active
                  ? ChevronsUpDown
                  : sort.direction === "asc"
                    ? ArrowUp
                    : ArrowDown;
                return (
                  <TableHead
                    key={column.id}
                    aria-sort={
                      !active
                        ? undefined
                        : sort.direction === "asc"
                          ? "ascending"
                          : "descending"
                    }
                    className={cn("px-4 text-muted-foreground", column.className)}
                  >
                    {column.sortValue ? (
                      <button
                        type="button"
                        onClick={() => toggleSort(column.id)}
                        className={cn(
                          "-mx-1 inline-flex items-center gap-1.5 rounded-sm px-1 py-0.5 outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50",
                          active && "text-foreground",
                        )}
                      >
                        {column.header}
                        <Icon
                          className={cn("size-3.5", !active && "opacity-40")}
                        />
                      </button>
                    ) : (
                      column.header
                    )}
                  </TableHead>
                );
              })}
              {actions && (
                <TableHead className="w-12">
                  <span className="sr-only">Actions</span>
                </TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {!rows &&
              Array.from({ length: 6 }, (_, i) => (
                <TableRow key={i} className="hover:bg-transparent">
                  {columns.map((column) => (
                    <TableCell
                      key={column.id}
                      className={cn("h-14 px-4", column.className)}
                    >
                      <Skeleton className="h-4 w-2/3" />
                    </TableCell>
                  ))}
                  {actions && <TableCell />}
                </TableRow>
              ))}
            {pageRows.map((row) => (
              <TableRow key={rowKey(row)}>
                {columns.map((column) => (
                  <TableCell
                    key={column.id}
                    className={cn("h-14 px-4", column.className)}
                  >
                    {column.cell(row)}
                  </TableCell>
                ))}
                {actions && (
                  <TableCell className="pr-3 text-right">
                    {actions(row)}
                  </TableCell>
                )}
              </TableRow>
            ))}
            {rows && visible.length === 0 && (
              <TableRow className="hover:bg-transparent">
                <TableCell
                  colSpan={columns.length + 1}
                  className="h-32 text-center whitespace-normal text-muted-foreground"
                >
                  <p>
                    No {noun} matches “{search}”.
                  </p>
                  <Button
                    variant="link"
                    onClick={() => {
                      updateSearch("");
                      searchRef.current?.focus();
                    }}
                  >
                    Clear search
                  </Button>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {pageCount > 1 && (
        <nav
          aria-label="Pages"
          className="flex items-center justify-end gap-3 text-sm"
        >
          <span className="text-muted-foreground tabular-nums">
            Page {currentPage + 1} of {pageCount}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={currentPage === 0}
            onClick={() => setPage(currentPage - 1)}
          >
            Previous
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={currentPage === pageCount - 1}
            onClick={() => setPage(currentPage + 1)}
          >
            Next
          </Button>
        </nav>
      )}
    </div>
  );
}
