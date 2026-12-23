import { FirebaseError } from "firebase/app";
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from "firebase/auth";
import { ArrowRight, Check, Loader2, Sparkles } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { auth } from "@/lib/firebase";

type Mode = "signin" | "signup";

function googleIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.56c2.09-1.92 3.29-4.75 3.29-8.09Z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.98 0 5.48-.99 7.3-2.68l-3.56-2.76c-.99.66-2.25 1.06-3.74 1.06-2.88 0-5.32-1.94-6.19-4.55H2.13v2.85A11 11 0 0 0 12 23Z"
      />
      <path
        fill="#FBBC05"
        d="M5.81 14.07a6.6 6.6 0 0 1 0-4.14V7.08H2.13a11 11 0 0 0 0 9.84l3.68-2.85Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.07.56 4.21 1.65l3.16-3.16C17.48 2.23 14.98 1 12 1A11 11 0 0 0 2.13 7.08l3.68 2.85C6.68 7.32 9.12 5.38 12 5.38Z"
      />
    </svg>
  );
}

function friendlyAuthError(error: unknown): string {
  if (error instanceof FirebaseError) {
    switch (error.code) {
      case "auth/invalid-credential":
      case "auth/wrong-password":
      case "auth/user-not-found":
        return "Email or password is incorrect.";
      case "auth/email-already-in-use":
        return "An account with this email already exists. Try signing in.";
      case "auth/weak-password":
        return "Password should be at least 6 characters.";
      case "auth/popup-closed-by-user":
      case "auth/cancelled-popup-request":
        return "Sign-in was cancelled.";
      case "auth/popup-blocked":
        return "Your browser blocked the sign-in popup. Allow popups and try again.";
      case "auth/network-request-failed":
        return "Network error. Check your connection and try again.";
      default:
        return error.message;
    }
  }
  if (error instanceof Error) return error.message;
  return "Something went wrong. Please try again.";
}

export function AuthScreen() {
  const [mode, setMode] = useState<Mode>("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<"email" | "google" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleEmailSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy("email");
    try {
      if (mode === "signup") {
        const credential = await createUserWithEmailAndPassword(
          auth,
          email.trim(),
          password
        );
        if (name.trim()) {
          await updateProfile(credential.user, { displayName: name.trim() });
        }
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setBusy(null);
    }
  }

  async function handleGoogle() {
    setError(null);
    setBusy("google");
    try {
      await signInWithPopup(auth, new GoogleAuthProvider());
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="min-h-dvh grid lg:grid-cols-[1.05fr_1fr] bg-background">
      <section className="relative hidden lg:flex flex-col justify-between overflow-hidden bg-sidebar p-10 xl:p-14 border-r border-border">
        <div className="surface-grid absolute inset-0 opacity-70" aria-hidden />
        <div className="relative flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-xl bg-primary text-primary-foreground shadow-sm">
            <span className="size-3.5 rounded-full border-2 border-current" />
          </span>
          <span className="text-lg font-semibold tracking-tight">Focus</span>
        </div>

        <div className="relative max-w-lg space-y-6">
          <p className="inline-flex items-center gap-2 rounded-full border border-border bg-card/70 px-3 py-1 text-xs font-medium text-muted-foreground">
            <Sparkles className="size-3.5 text-primary" aria-hidden />
            A calmer way to get things done
          </p>
          <h1 className="text-4xl xl:text-5xl font-semibold tracking-[-0.03em] leading-[1.08]">
            Protect your attention.
            <br />
            Let the rest follow.
          </h1>
          <p className="text-base text-muted-foreground max-w-md leading-relaxed">
            One quiet place for focused work: a Pomodoro timer, a task list that
            understands plain language, markdown notes, and an AI assistant that
            helps you think.
          </p>
          <ul className="space-y-3 text-sm">
            {[
              "Focus sessions that survive navigation and keep time in the tab",
              "Quick-add tasks with natural due dates and projects",
              "Markdown notes with autosave, search, and pinning",
              "Summarize notes or turn them into tasks in one click",
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-success/12 text-success">
                  <Check className="size-3" aria-hidden strokeWidth={2.5} />
                </span>
                <span className="text-muted-foreground">{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-muted-foreground">
          Light, dark, and keyboard-first. Press ⌘K anywhere once you&apos;re in.
        </p>
      </section>

      <section className="flex items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-sm space-y-6">
          <div className="flex items-center gap-2.5 lg:hidden">
            <span className="grid size-9 place-items-center rounded-xl bg-primary text-primary-foreground shadow-sm">
              <span className="size-3.5 rounded-full border-2 border-current" />
            </span>
            <span className="text-lg font-semibold tracking-tight">Focus</span>
          </div>

          <Card className="shadow-sm">
            <CardHeader className="gap-1.5">
              <CardTitle className="text-xl tracking-tight">
                {mode === "signin" ? "Welcome back" : "Create your account"}
              </CardTitle>
              <CardDescription>
                {mode === "signin"
                  ? "Sign in to pick up where you left off."
                  : "A few seconds and you're in."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div
                role="tablist"
                aria-label="Authentication mode"
                className="grid grid-cols-2 rounded-lg bg-muted p-1 text-sm"
              >
                {(["signin", "signup"] as const).map((value) => (
                  <button
                    key={value}
                    type="button"
                    role="tab"
                    aria-selected={mode === value}
                    onClick={() => {
                      setMode(value);
                      setError(null);
                    }}
                    className={`h-8 rounded-md font-medium transition-colors ${
                      mode === value
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {value === "signin" ? "Sign in" : "Sign up"}
                  </button>
                ))}
              </div>

              <Button
                type="button"
                variant="outline"
                className="w-full h-10 gap-2"
                onClick={handleGoogle}
                disabled={busy !== null}
              >
                {busy === "google" ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                ) : (
                  googleIcon()
                )}
                Continue with Google
              </Button>

              <div className="flex items-center gap-3 text-xs text-muted-foreground">
                <span className="h-px flex-1 bg-border" />
                or continue with email
                <span className="h-px flex-1 bg-border" />
              </div>

              <form onSubmit={handleEmailSubmit} className="space-y-4">
                {mode === "signup" && (
                  <div className="space-y-1.5">
                    <Label htmlFor="auth-name">Name</Label>
                    <Input
                      id="auth-name"
                      autoComplete="name"
                      placeholder="Ada Lovelace"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      disabled={busy !== null}
                    />
                  </div>
                )}
                <div className="space-y-1.5">
                  <Label htmlFor="auth-email">Email</Label>
                  <Input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    disabled={busy !== null}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="auth-password">Password</Label>
                  <Input
                    id="auth-password"
                    type="password"
                    autoComplete={
                      mode === "signin" ? "current-password" : "new-password"
                    }
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={6}
                    disabled={busy !== null}
                  />
                </div>

                {error && (
                  <p
                    role="alert"
                    aria-live="polite"
                    className="rounded-lg border border-destructive/30 bg-destructive/8 px-3 py-2 text-sm text-destructive"
                  >
                    {error}
                  </p>
                )}

                <Button
                  type="submit"
                  className="w-full h-10 gap-2"
                  disabled={busy !== null}
                >
                  {busy === "email" ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden />
                  ) : null}
                  {mode === "signin" ? "Sign in" : "Create account"}
                  <ArrowRight className="size-4" aria-hidden />
                </Button>
              </form>
            </CardContent>
          </Card>
          <p className="text-center text-xs text-muted-foreground">
            Your notes and tasks are private to your account.
          </p>
          <p className="text-center text-xs text-muted-foreground">
            <a
              href="https://www.nandan.fyi/projects/productivity"
              target="_blank"
              rel="noopener noreferrer"
              className="transition-colors hover:text-foreground"
            >
              by Nandan Varma
            </a>
          </p>
        </div>
      </section>
    </div>
  );
}
