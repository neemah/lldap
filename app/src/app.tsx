import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router";
import { Layout } from "@/components/layout";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ApiError } from "@/lib/api";
import { basePath } from "@/lib/base-path";
import { paths } from "@/lib/paths";
import { hasLoggedOut, useSession } from "@/lib/session";
import { AttributesPage } from "@/pages/attributes";
import { ChangePasswordPage } from "@/pages/change-password";
import { CreateAttributePage } from "@/pages/create-attribute";
import { CreateGroupPage } from "@/pages/create-group";
import { CreateUserPage } from "@/pages/create-user";
import { GroupPage } from "@/pages/group";
import { GroupsPage } from "@/pages/groups";
import { LoginPage } from "@/pages/login";
import {
  ChooseNewPasswordPage,
  RequestPasswordResetPage,
} from "@/pages/reset-password";
import { UserPage } from "@/pages/user";
import { UsersPage } from "@/pages/users";

function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          // Fail when offline, rather than wait and send a change much later. LLDAP can also be on
          // a network that the browser doesn't consider online.
          mutations: { networkMode: "always" },
          queries: {
            networkMode: "always",
            // Only network failures can get better by themselves.
            retry: (count, error) =>
              count < 2 && error instanceof ApiError && error.status === 0,
          },
        },
      }),
  );
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

function AuthenticatedRoutes() {
  const session = useSession();
  const { pathname, search } = useLocation();
  if (!session) {
    const from = hasLoggedOut() ? undefined : pathname + search;
    return <Navigate to={paths.login} state={{ from }} replace />;
  }
  const home = session.isAdmin ? paths.users : paths.user(session.userId);
  return (
    <Routes>
      <Route element={<Layout session={session} />}>
        <Route index element={<Navigate to={home} replace />} />
        {/* The server decides who can read: not only administrators. */}
        <Route path="/users" element={<UsersPage session={session} />} />
        <Route path="/user/:userId" element={<UserPage session={session} />} />
        <Route
          path="/user/:userId/password"
          element={<ChangePasswordPage session={session} />}
        />
        <Route path="/groups" element={<GroupsPage session={session} />} />
        <Route
          path="/group/:groupId"
          element={<GroupPage session={session} />}
        />
        <Route
          path="/user-attributes"
          element={<AttributesPage key="user" kind="user" session={session} />}
        />
        <Route
          path="/group-attributes"
          element={<AttributesPage key="group" kind="group" session={session} />}
        />
        {session.isAdmin && (
          <>
            <Route path="/users/create" element={<CreateUserPage />} />
            <Route path="/groups/create" element={<CreateGroupPage />} />
            <Route
              path="/user-attributes/create"
              element={<CreateAttributePage key="user" kind="user" />}
            />
            <Route
              path="/group-attributes/create"
              element={<CreateAttributePage key="group" kind="group" />}
            />
          </>
        )}
        <Route path="*" element={<Navigate to={home} replace />} />
      </Route>
    </Routes>
  );
}

export function App() {
  const session = useSession();
  return (
    <BrowserRouter basename={basePath || "/"}>
      {/* Each user starts with an empty cache. */}
      <QueryProvider key={session?.userId ?? ""}>
        <TooltipProvider>
          <Routes>
            <Route path={paths.login} element={<LoginPage />} />
            <Route
              path={paths.resetPassword}
              element={<RequestPasswordResetPage />}
            />
            <Route
              path="/reset-password/step2/:token"
              element={<ChooseNewPasswordPage />}
            />
            <Route path="*" element={<AuthenticatedRoutes />} />
          </Routes>
        </TooltipProvider>
      </QueryProvider>
      <Toaster />
    </BrowserRouter>
  );
}
