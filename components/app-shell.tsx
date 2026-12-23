import {
  ListTodo,
  NotebookPen,
  Search,
  Settings,
  Timer as TimerIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/router";
import {
  useCallback,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { AuthScreen } from "@/components/auth-screen";
import { CommandPalette } from "@/components/command-palette";
import { useAuth } from "@/components/providers/auth-provider";
import {
  formatClock,
  MODE_LABELS,
  useTimer,
} from "@/components/providers/timer-provider";
import { ThemeToggle } from "@/components/theme-toggle";
import { UserMenu } from "@/components/user-menu";
import { Kbd } from "@/components/ui/kbd";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/", label: "Focus", icon: TimerIcon },
  { href: "/tasks", label: "Tasks", icon: ListTodo },
  { href: "/notes", label: "Notes", icon: NotebookPen },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function LoadingShell() {
  return (
    <div
      className="min-h-dvh grid place-items-center bg-background"
      aria-busy="true"
      aria-label="Loading Focus"
    >
      <div className="flex flex-col items-center gap-3">
        <span className="grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground shadow-sm">
          <span className="size-4 rounded-full border-2 border-current" />
        </span>
        <span className="text-sm text-muted-foreground">Loading Focus…</span>
      </div>
    </div>
  );
}

function Brand() {
  return (
    <Link
      href="/"
      className="flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      aria-label="Focus home"
    >
      <span className="grid size-8 place-items-center rounded-xl bg-primary text-primary-foreground shadow-sm">
        <span className="size-3.5 rounded-full border-2 border-current" />
      </span>
      <span className="text-base font-semibold tracking-tight">Focus</span>
    </Link>
  );
}

function TimerMiniStatus({ onNavigate }: { onNavigate: () => void }) {
  const timer = useTimer();
  const active = timer.running || timer.remainingSec < timer.durationSec;
  const modeClass = timer.mode === "focus" ? "bg-focus" : "bg-break";
  const textClass = timer.mode === "focus" ? "text-focus" : "text-break";

  if (!active) {
    return (
      <button
        type="button"
        onClick={onNavigate}
        className="w-full rounded-xl border border-dashed border-border px-3 py-2.5 text-left text-xs text-muted-foreground transition-colors hover:border-border hover:bg-accent/60 hover:text-foreground"
      >
        <span className="flex items-center gap-2">
          <TimerIcon className="size-3.5" aria-hidden />
          Start a focus session
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onNavigate}
      className="group w-full rounded-xl border border-border bg-card px-3 py-2.5 text-left shadow-sm transition-colors hover:bg-accent/50"
      aria-label={`Open timer, ${MODE_LABELS[timer.mode]}, ${formatClock(timer.remainingSec)} remaining`}
    >
      <span className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-xs font-medium">
          <span className={cn("size-2 rounded-full", modeClass, timer.running && "animate-pulse")} />
          {MODE_LABELS[timer.mode]}
        </span>
        <span className={cn("font-mono text-sm font-semibold tabular-nums", textClass)}>
          {formatClock(timer.remainingSec)}
        </span>
      </span>
      <span className="mt-2 block h-1 overflow-hidden rounded-full bg-muted">
        <span
          className={cn("block h-full rounded-full transition-[width] duration-500", modeClass)}
          style={{ width: `${Math.round(timer.progress * 100)}%` }}
        />
      </span>
    </button>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const pathname = router.pathname === "/404" ? "/404" : router.asPath.split("?")[0] ?? "/";

  const openPalette = useCallback(() => setPaletteOpen(true), []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!user) setPaletteOpen(false);
  }, [user]);

  if (loading) return <LoadingShell />;
  if (!user) {
    return (
      <>
        <AuthScreen />
        <CommandPalette open={false} onOpenChange={setPaletteOpen} />
      </>
    );
  }

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-sidebar-border bg-sidebar md:flex">
        <div className="flex h-16 items-center px-4">
          <Brand />
        </div>

        <div className="px-3 pb-3">
          <button
            type="button"
            onClick={openPalette}
            className="flex h-9 w-full items-center gap-2 rounded-lg border border-sidebar-border bg-background/70 px-2.5 text-sm text-muted-foreground shadow-xs transition-colors hover:bg-background hover:text-foreground"
            aria-label="Open command palette"
          >
            <Search className="size-3.5" aria-hidden />
            <span className="flex-1 text-left">Search…</span>
            <Kbd className="h-5 px-1.5 text-[10px]">⌘K</Kbd>
          </button>
        </div>

        <nav aria-label="Primary" className="flex flex-col gap-1 px-3">
          {NAV_ITEMS.slice(0, 3).map(({ href, label, icon: Icon }) => {
            const active = isActive(pathname, href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                    : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
                )}
              >
                <Icon
                  className={cn("size-4", active && "text-primary")}
                  aria-hidden
                />
                {label}
              </Link>
            );
          })}
        </nav>

        <div className="mt-4 px-3">
          <TimerMiniStatus onNavigate={() => void router.push("/")} />
        </div>

        <div className="mt-auto space-y-1 border-t border-sidebar-border p-3">
          <Link
            href="/settings"
            aria-current={isActive(pathname, "/settings") ? "page" : undefined}
            className={cn(
              "flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium transition-colors",
              isActive(pathname, "/settings")
                ? "bg-sidebar-accent text-sidebar-accent-foreground"
                : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
            )}
          >
            <Settings
              className={cn(
                "size-4",
                isActive(pathname, "/settings") && "text-primary"
              )}
              aria-hidden
            />
            Settings
          </Link>
          <div className="flex items-center justify-between gap-2 px-1 pt-1">
            <ThemeToggle />
            <UserMenu />
          </div>
          <a
            href="https://www.nandan.fyi/projects/productivity"
            target="_blank"
            rel="noopener noreferrer"
            className="block px-1 pt-1 text-[11px] text-muted-foreground transition-colors hover:text-foreground"
          >
            by Nandan Varma
          </a>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-border bg-background/90 px-4 backdrop-blur-md md:hidden">
        <Brand />
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={openPalette}
            className="grid size-9 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            aria-label="Open command palette"
          >
            <Search className="size-4.5" aria-hidden />
          </button>
          <ThemeToggle />
          <UserMenu />
        </div>
      </header>

      <main
        id="main-content"
        className="min-h-dvh pb-24 md:pb-0 md:pl-60"
        tabIndex={-1}
      >
        {children}
      </main>

      {/* Mobile bottom nav */}
      <nav
        aria-label="Primary"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 backdrop-blur-md md:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="grid grid-cols-4">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = isActive(pathname, href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-14 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors",
                  active ? "text-primary" : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="size-4.5" aria-hidden />
                {label}
              </Link>
            );
          })}
        </div>
      </nav>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
    </div>
  );
}
