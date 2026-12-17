import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Globe,
  Loader2,
  LogOut,
  Monitor,
  Moon,
  Plus,
  Puzzle,
  Sun,
  Trash2,
  User,
} from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/auth-provider";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { apiFetch, formatApiError } from "@/lib/client/api";
import { cn } from "@/lib/utils";

function normalizeDomain(raw: string): string | null {
  let value = raw.trim().toLowerCase();
  if (!value) return null;
  try {
    const url = new URL(value.includes("://") ? value : "https://" + value);
    value = url.hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
  if (!/^[a-z0-9.-]+$/.test(value) || !value.includes(".")) return null;
  return value;
}

function AppearanceCard() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const current = mounted ? theme ?? "system" : "system";

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <CardTitle className="text-base">Appearance</CardTitle>
        <CardDescription>Choose how Focus looks on this device.</CardDescription>
      </CardHeader>
      <CardContent>
        <div
          role="group"
          aria-label="Theme"
          className="grid grid-cols-3 gap-2"
        >
          {(
            [
              { value: "light", label: "Light", icon: Sun },
              { value: "dark", label: "Dark", icon: Moon },
              { value: "system", label: "System", icon: Monitor },
            ] as const
          ).map(({ value, label, icon: Icon }) => {
            const active = current === value;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={active}
                onClick={() => setTheme(value)}
                className={cn(
                  "flex min-h-12 flex-col items-center justify-center gap-1 rounded-lg border px-3 py-2 text-xs font-medium transition-colors",
                  active
                    ? "border-primary bg-primary/8 text-foreground"
                    : "border-border text-muted-foreground hover:bg-accent/60 hover:text-foreground"
                )}
              >
                <Icon className={cn("size-4", active && "text-primary")} aria-hidden />
                {label}
              </button>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

function BlocklistCard({ userId }: { userId: string }) {
  const queryClient = useQueryClient();
  const [input, setInput] = useState("");
  const [inputError, setInputError] = useState<string | null>(null);
  const queryKey = ["blocklist", userId];

  const blocklistQuery = useQuery({
    queryKey,
    queryFn: () => apiFetch<string[]>("/api/blocklist/" + userId),
  });

  const updateBlocklist = useMutation({
    mutationFn: (blocklist: string[]) =>
      apiFetch<string[]>("/api/blocklist/" + userId, {
        method: "PUT",
        body: JSON.stringify({ blocklist }),
      }),
    onMutate: async (next) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<string[]>(queryKey);
      queryClient.setQueryData(queryKey, next);
      return { previous };
    },
    onError: (error, _next, context) => {
      if (context?.previous) queryClient.setQueryData(queryKey, context.previous);
      toast.error(formatApiError(error));
    },
    onSuccess: (next) => queryClient.setQueryData(queryKey, next),
  });

  function addDomain(event: FormEvent) {
    event.preventDefault();
    const domain = normalizeDomain(input);
    if (!domain) {
      setInputError("Enter a valid domain, like example.com");
      return;
    }
    setInputError(null);
    const existing = blocklistQuery.data ?? [];
    if (existing.includes(domain)) {
      setInputError("That site is already on the list.");
      return;
    }
    updateBlocklist.mutate([...existing, domain]);
    setInput("");
  }

  const list = blocklistQuery.data ?? [];

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <div className="flex items-center gap-2">
          <span className="grid size-8 place-items-center rounded-lg bg-muted text-muted-foreground">
            <Puzzle className="size-4" aria-hidden />
          </span>
          <div>
            <CardTitle className="text-base">Browser extension</CardTitle>
            <CardDescription>
              Distracting-site blocklist, used by the companion Chrome extension.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="rounded-lg border border-border bg-muted/40 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
          The blocklist is mainly useful with the{" "}
          <a
            href="https://github.com/TheBrosProj/extension"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-foreground underline underline-offset-2"
          >
            TheBrosProj/extension
          </a>{" "}
          browser extension, which reads and writes this list through the API. It
          isn&apos;t required for the rest of Focus.
        </p>

        <form onSubmit={addDomain} className="space-y-1.5">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Globe
                className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <Input
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  setInputError(null);
                }}
                placeholder="example.com"
                aria-label="Add site to blocklist"
                aria-invalid={Boolean(inputError)}
                aria-describedby={inputError ? "blocklist-error" : undefined}
                className="h-9 pl-8 text-sm"
                maxLength={253}
              />
            </div>
            <Button
              type="submit"
              variant="outline"
              className="h-9 gap-1.5 shrink-0"
              disabled={!input.trim() || updateBlocklist.isPending}
            >
              <Plus className="size-4" aria-hidden />
              Add
            </Button>
          </div>
          {inputError && (
            <p id="blocklist-error" role="alert" className="text-xs text-destructive">
              {inputError}
            </p>
          )}
        </form>

        {blocklistQuery.isLoading ? (
          <div className="space-y-2" aria-label="Loading blocklist">
            <Skeleton className="h-9 w-full rounded-lg" />
            <Skeleton className="h-9 w-full rounded-lg" />
          </div>
        ) : blocklistQuery.isError ? (
          <div role="alert" className="flex items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/8 p-3 text-sm">
            <span>{formatApiError(blocklistQuery.error)}</span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void blocklistQuery.refetch()}
            >
              Retry
            </Button>
          </div>
        ) : list.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
            No sites blocked yet.
          </p>
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {list.map((domain) => (
              <li key={domain} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                <span className="truncate">{domain}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() =>
                    updateBlocklist.mutate(list.filter((item) => item !== domain))
                  }
                  disabled={updateBlocklist.isPending}
                  aria-label={"Remove " + domain + " from blocklist"}
                  className="text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="size-3.5" aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export function SettingsView() {
  const { user, signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  if (!user) return null;

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <header className="mb-6 flex flex-col gap-1">
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-[-0.02em]">Settings</h1>
        <p className="text-sm text-muted-foreground">
          Account, appearance, and extension preferences.
        </p>
      </header>

      <div className="space-y-5">
        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="text-base">Account</CardTitle>
            <CardDescription>Signed in with Firebase Auth.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-secondary text-secondary-foreground">
                <User className="size-4" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">
                  {user.displayName || "Your account"}
                </p>
                <p className="truncate text-xs text-muted-foreground">{user.email}</p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              className="gap-1.5"
              onClick={() => {
                setSigningOut(true);
                void signOut().finally(() => setSigningOut(false));
              }}
              disabled={signingOut}
            >
              {signingOut ? (
                <Loader2 className="size-4 animate-spin" aria-hidden />
              ) : (
                <LogOut className="size-4" aria-hidden />
              )}
              Sign out
            </Button>
          </CardContent>
        </Card>

        <AppearanceCard />
        <BlocklistCard userId={user.uid} />
      </div>
    </div>
  );
}
