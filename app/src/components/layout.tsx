import { useMutation, useQuery } from "@tanstack/react-query";
import {
  ChevronsUpDown,
  FolderTree,
  KeyRound,
  LogOut,
  Menu,
  TableProperties,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router";
import { toast } from "sonner";
import { cn } from "cn";
import logoUrl from "@/assets/logo.svg";
import { Footer } from "@/components/footer";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { UserAvatar } from "@/components/user-avatar";
import { logout } from "@/lib/api";
import { errorMessage } from "@/lib/format";
import { userSummaryQuery } from "@/lib/query-options";
import { paths } from "@/lib/paths";
import type { Session } from "@/lib/session";

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** The start of the addresses of the pages that belong to this item, besides its own. */
  details?: string;
}

const adminNavigation: { title: string; items: NavItem[] }[] = [
  {
    title: "Directory",
    items: [
      { to: paths.users, label: "Users", icon: Users, details: "/user/" },
      {
        to: paths.groups,
        label: "Groups",
        icon: FolderTree,
        details: "/group/",
      },
    ],
  },
  {
    title: "Schema",
    items: [
      {
        to: paths.userAttributes,
        label: "User attributes",
        icon: TableProperties,
      },
      {
        to: paths.groupAttributes,
        label: "Group attributes",
        icon: TableProperties,
      },
    ],
  },
];

function Brand() {
  return (
    <Link
      to="/"
      className="flex items-center gap-2.5 rounded-md font-semibold tracking-tight outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      <img src={logoUrl} alt="" className="size-7" />
      LLDAP
    </Link>
  );
}

function Navigation({
  session,
  onNavigate,
}: {
  session: Session;
  onNavigate?: () => void;
}) {
  const { pathname } = useLocation();
  const profile = paths.user(session.userId);
  const onProfile = pathname.startsWith(profile);
  const sections = [
    ...(session.isAdmin ? adminNavigation : []),
    {
      title: "Account",
      items: [
        {
          to: profile,
          label: "My profile",
          icon: UserRound,
        },
      ],
    },
  ];
  return (
    <nav aria-label="Main" className="flex-1 space-y-6 overflow-y-auto px-3">
      {sections.map(({ title, items }) => (
        <div key={title}>
          <p className="mb-1 px-2.5 text-xs text-muted-foreground">{title}</p>
          <ul className="space-y-0.5">
            {items.map(({ to, label, icon: Icon, details }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    cn(
                      "flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm outline-none hover:bg-accent/60 focus-visible:ring-[3px] focus-visible:ring-ring/50",
                      (isActive ||
                        (details && pathname.startsWith(details) && !onProfile)) &&
                        "bg-accent font-medium text-accent-foreground hover:bg-accent",
                    )
                  }
                >
                  <Icon aria-hidden className="size-4 opacity-70" />
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function UserMenu({
  session,
  onNavigate,
}: {
  session: Session;
  onNavigate?: () => void;
}) {
  const { data } = useQuery(userSummaryQuery(session.userId));
  const name = data?.user.displayName || session.userId;
  const logoutMutation = useMutation({
    mutationFn: logout,
    onError: (error) =>
      toast.error("Could not log out", { description: errorMessage(error) }),
  });
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          className="h-auto w-full justify-start gap-2.5 px-2 py-1.5 text-left font-normal"
        >
          <UserAvatar name={name} photo={data?.user.avatar} />
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate text-sm font-medium">{name}</span>
            <span className="block truncate font-mono text-xs text-muted-foreground">
              {session.userId}
            </span>
          </span>
          <ChevronsUpDown className="text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="top" className="w-52">
        <DropdownMenuItem asChild>
          <Link to={paths.user(session.userId)} onClick={onNavigate}>
            <UserRound />
            My profile
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to={paths.password(session.userId)} onClick={onNavigate}>
            <KeyRound />
            Change password
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => logoutMutation.mutate()}>
          <LogOut />
          Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function SidebarContent(props: { session: Session; onNavigate?: () => void }) {
  return (
    <>
      <div className="px-5 pt-5 pb-6">
        <Brand />
      </div>
      <Navigation {...props} />
      <div className="space-y-3 p-3">
        <div className="px-2">
          <ThemeToggle />
        </div>
        <UserMenu {...props} />
      </div>
    </>
  );
}

export function Layout({ session }: { session: Session }) {
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <a
        href="#main"
        onClick={(e) => {
          // A plain link would be relative to the <base>.
          e.preventDefault();
          document.getElementById("main")?.focus();
        }}
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
      >
        Skip to content
      </a>

      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r bg-sidebar md:flex">
        <SidebarContent session={session} />
      </aside>

      <header className="sticky top-0 z-20 flex items-center justify-between border-b bg-sidebar px-4 py-2.5 md:hidden">
        <Brand />
        <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Open menu">
              <Menu />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-72 gap-0 bg-sidebar">
            <SheetTitle className="sr-only">Menu</SheetTitle>
            <SheetDescription className="sr-only">
              Navigation and account
            </SheetDescription>
            <SidebarContent
              session={session}
              onNavigate={() => setMenuOpen(false)}
            />
          </SheetContent>
        </Sheet>
      </header>

      <div className="flex min-w-0 flex-1 flex-col px-4 md:px-8">
        <main
          id="main"
          tabIndex={-1}
          className="mx-auto w-full max-w-6xl flex-1 py-6 outline-none md:py-8"
        >
          <Outlet />
        </main>
        <div className="mx-auto w-full max-w-6xl py-5">
          <Footer />
        </div>
      </div>
    </div>
  );
}
