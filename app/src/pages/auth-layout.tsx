import type { ReactNode } from "react";
import logoUrl from "@/assets/logo.svg";
import { Footer } from "@/components/footer";
import { usePageTitle } from "@/components/page";
import { ThemeToggle } from "@/components/theme-toggle";

/** The frame of the pages that don't need a session. */
export function AuthLayout({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  usePageTitle(title);
  return (
    <div className="relative flex min-h-dvh flex-col px-4">
      <div className="absolute top-4 right-4">
        <ThemeToggle />
      </div>
      <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
        <div className="mb-6 flex items-center gap-3">
          <img src={logoUrl} alt="" className="size-9" />
          <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        </div>
        <div className="rounded-xl border bg-card p-6 shadow-xs">
          {children}
        </div>
      </main>
      <div className="mx-auto py-5">
        <Footer />
      </div>
    </div>
  );
}
