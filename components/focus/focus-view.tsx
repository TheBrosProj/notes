import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Coffee,
  History,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Timer as TimerIcon,
  Armchair,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useMemo } from "react";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/auth-provider";
import {
  formatClock,
  MODE_LABELS,
  useTimer,
} from "@/components/providers/timer-provider";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  apiFetch,
  formatApiError,
  type FocusSession,
  type Task,
  type TimerMode,
} from "@/lib/client/api";
import { cn } from "@/lib/utils";

const MODE_META: Record<
  TimerMode,
  { icon: typeof TimerIcon; accent: string; soft: string }
> = {
  focus: {
    icon: TimerIcon,
    accent: "text-focus",
    soft: "bg-focus/10 text-focus",
  },
  short_break: {
    icon: Coffee,
    accent: "text-break",
    soft: "bg-break/12 text-break",
  },
  long_break: {
    icon: Armchair,
    accent: "text-break",
    soft: "bg-break/12 text-break",
  },
};

function startOfToday(now: Date): Date {
  const date = new Date(now);
  date.setHours(0, 0, 0, 0);
  return date;
}

function formatSessionTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
}

function TimerRing() {
  const timer = useTimer();
  const meta = MODE_META[timer.mode];
  const ringColor = timer.mode === "focus" ? "var(--focus)" : "var(--break)";
  const radius = 132;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - timer.progress);
  const dots = Math.max(1, timer.settings.longBreakInterval);
  const filledDots = timer.completedFocusCount % dots;
  const currentRound = Math.floor(timer.completedFocusCount / dots) + 1;

  return (
    <div className="relative mx-auto flex size-[248px] sm:size-[300px] items-center justify-center">
      <svg
        viewBox="0 0 300 300"
        className="absolute inset-0 size-full -rotate-90"
        aria-hidden="true"
      >
        <circle
          cx="150"
          cy="150"
          r={radius}
          fill="none"
          stroke="var(--muted)"
          strokeWidth="10"
        />
        <circle
          cx="150"
          cy="150"
          r={radius}
          fill="none"
          stroke={ringColor}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-[stroke-dashoffset] duration-500 ease-out"
        />
      </svg>
      <div className="relative flex flex-col items-center gap-1 text-center">
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium",
            meta.soft
          )}
        >
          <meta.icon className="size-3.5" aria-hidden />
          {MODE_LABELS[timer.mode]}
        </span>
        <span
          className="font-mono text-[3.5rem] sm:text-7xl font-semibold tabular-nums tracking-tight leading-none py-2"
          role="timer"
          aria-live="off"
          aria-label={`${formatClock(timer.remainingSec)} remaining`}
        >
          {formatClock(timer.remainingSec)}
        </span>
        <div
          className="flex items-center gap-1.5"
          aria-label={`Round ${currentRound}, ${filledDots} of ${dots} focus sessions completed this cycle`}
        >
          {Array.from({ length: dots }).map((_, index) => (
            <span
              key={index}
              className={cn(
                "size-1.5 rounded-full transition-colors",
                index < filledDots ? "bg-focus" : "bg-border"
              )}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

export function FocusView() {
  const timer = useTimer();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const reducedMotion = useReducedMotion();

  const tasksQuery = useQuery({
    queryKey: ["tasks"],
    queryFn: () => apiFetch<{ tasks: Task[]; projects: unknown[] }>("/api/tasks"),
    enabled: Boolean(user),
  });

  const sessionsQuery = useQuery({
    queryKey: ["focus-sessions"],
    queryFn: () => apiFetch<{ sessions: FocusSession[] }>("/api/focus-sessions"),
    enabled: Boolean(user),
  });

  const openTasks = useMemo(
    () => (tasksQuery.data?.tasks ?? []).filter((task) => !task.completedAt),
    [tasksQuery.data?.tasks]
  );

  const sessions = useMemo(
    () => sessionsQuery.data?.sessions ?? [],
    [sessionsQuery.data?.sessions]
  );
  const todaySessions = useMemo(() => {
    const cutoff = startOfToday(new Date()).getTime();
    return sessions.filter(
      (session) =>
        session.mode === "focus" &&
        new Date(session.completedAt).getTime() >= cutoff
    );
  }, [sessions]);

  const todayMinutes = todaySessions.reduce(
    (total, session) => total + session.durationMinutes,
    0
  );

  const selectedTaskExists = openTasks.some((task) => task.id === timer.taskId);
  useEffect(() => {
    if (timer.taskId && tasksQuery.data && !selectedTaskExists) {
      timer.setTaskId(null);
    }
  }, [timer, tasksQuery.data, selectedTaskExists]);

  // Keyboard shortcuts: Space, R, S, 1/2/3
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      const isTyping =
        tag === "input" ||
        tag === "textarea" ||
        tag === "select" ||
        target?.isContentEditable;
      if (isTyping) return;
      if (document.querySelector('[role="dialog"]')) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      if (event.key === " ") {
        if (tag === "button" || tag === "a") return;
        event.preventDefault();
        timer.toggle();
        return;
      }
      const key = event.key.toLowerCase();
      if (key === "r") {
        event.preventDefault();
        timer.reset();
        toast.success("Timer reset");
      } else if (key === "s") {
        event.preventDefault();
        timer.skip();
      } else if (key === "1") {
        timer.switchMode("focus");
      } else if (key === "2") {
        timer.switchMode("short_break");
      } else if (key === "3") {
        timer.switchMode("long_break");
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [timer]);

  async function toggleNotifications(enabled: boolean) {
    if (!enabled) {
      timer.updateSettings({ notificationsEnabled: false });
      return;
    }
    if (timer.notificationPermission === "unsupported") {
      toast.error("Notifications aren't supported in this browser.");
      return;
    }
    const permission = await timer.requestNotifications();
    if (permission === "denied") {
      toast.error("Notifications are blocked. Allow them in your browser settings.");
    } else if (permission === "granted") {
      toast.success("Notifications enabled");
    }
  }

  function adjustSetting(
    key: "focusMinutes" | "shortBreakMinutes" | "longBreakMinutes" | "longBreakInterval",
    value: string,
    min: number,
    max: number
  ) {
    const parsed = Number.parseInt(value, 10);
    if (Number.isNaN(parsed)) return;
    timer.updateSettings({ [key]: Math.min(max, Math.max(min, parsed)) });
  }

  const activeTask = openTasks.find((task) => task.id === timer.taskId) ?? null;
  const reveal = reducedMotion
    ? {}
    : { initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 } };

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <header className="mb-6 flex flex-col gap-1 sm:mb-8">
        <p className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
          {new Date().toLocaleDateString([], {
            weekday: "long",
            month: "long",
            day: "numeric",
          })}
        </p>
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-[-0.02em]">
          Focus
        </h1>
        <p className="text-sm text-muted-foreground">
          One thing at a time. Your timer keeps running while you move around the app.
        </p>
      </header>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <motion.section
          {...reveal}
          transition={{ duration: 0.25, ease: "easeOut" }}
          aria-label="Focus timer"
          className="space-y-5"
        >
          <Card className="gap-0 overflow-hidden shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3 sm:px-6">
              <div
                className="flex items-center gap-1 rounded-lg bg-muted p-1"
                role="group"
                aria-label="Timer mode"
              >
                {(Object.keys(MODE_LABELS) as TimerMode[]).map((mode) => {
                  const meta = MODE_META[mode];
                  const active = timer.mode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      aria-pressed={active}
                      onClick={() => timer.switchMode(mode)}
                      className={cn(
                        "inline-flex min-h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors sm:text-sm",
                        active
                          ? "bg-background text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <meta.icon
                        className={cn("size-3.5", active && meta.accent)}
                        aria-hidden
                      />
                      {MODE_LABELS[mode]}
                    </button>
                  );
                })}
              </div>
              <span className="text-xs text-muted-foreground">
                {timer.running
                  ? timer.mode === "focus"
                    ? "Deep work in progress"
                    : "Resting"
                  : timer.remainingSec < timer.durationSec
                    ? "Paused"
                    : "Ready when you are"}
              </span>
            </div>

            <CardContent className="flex flex-col items-center px-4 py-7 sm:px-6 sm:py-9">
              <TimerRing />

              <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                <Button
                  type="button"
                  size="lg"
                  onClick={timer.toggle}
                  className="h-12 min-w-36 gap-2 rounded-full px-6 text-base shadow-sm"
                >
                  {timer.running ? (
                    <Pause className="size-5" aria-hidden />
                  ) : (
                    <Play className="size-5" aria-hidden />
                  )}
                  {timer.running ? "Pause" : timer.remainingSec < timer.durationSec ? "Resume" : "Start"}
                </Button>
                <Button
                  type="button"
                  size="icon-lg"
                  variant="outline"
                  className="size-12 rounded-full"
                  onClick={() => {
                    timer.reset();
                    toast.success("Timer reset");
                  }}
                  aria-label="Reset timer"
                  title="Reset timer (R)"
                >
                  <RotateCcw className="size-4.5" aria-hidden />
                </Button>
                <Button
                  type="button"
                  size="icon-lg"
                  variant="outline"
                  className="size-12 rounded-full"
                  onClick={timer.skip}
                  aria-label="Skip to next session"
                  title="Skip (S)"
                >
                  <SkipForward className="size-4.5" aria-hidden />
                </Button>
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <Kbd>Space</Kbd> Start / pause
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Kbd>R</Kbd> Reset
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Kbd>S</Kbd> Skip
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Kbd>1</Kbd>–<Kbd>3</Kbd> Mode
                </span>
              </div>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Card className="py-4 shadow-xs">
              <CardContent className="px-4">
                <p className="text-xs font-medium text-muted-foreground">Focused today</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums tracking-tight">
                  {formatDuration(todayMinutes)}
                </p>
              </CardContent>
            </Card>
            <Card className="py-4 shadow-xs">
              <CardContent className="px-4">
                <p className="text-xs font-medium text-muted-foreground">Sessions today</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums tracking-tight">
                  {todaySessions.length}
                </p>
              </CardContent>
            </Card>
            <Card className="py-4 shadow-xs">
              <CardContent className="px-4">
                <p className="text-xs font-medium text-muted-foreground">Cycle</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums tracking-tight">
                  {timer.completedFocusCount % timer.settings.longBreakInterval} /{" "}
                  {timer.settings.longBreakInterval}
                </p>
              </CardContent>
            </Card>
          </div>
        </motion.section>

        <motion.aside
          {...reveal}
          transition={{ duration: 0.25, ease: "easeOut", delay: 0.04 }}
          className="space-y-5"
          aria-label="Timer settings"
        >
          <Card className="shadow-sm">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Timer</CardTitle>
              <CardDescription>
                Tune your rhythm. Changes apply to the next session.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="focus-task" className="text-xs text-muted-foreground">
                  Focus on (optional)
                </Label>
                <Select
                  value={timer.taskId ?? "none"}
                  onValueChange={(value) =>
                    timer.setTaskId(value === "none" ? null : String(value))
                  }
                >
                  <SelectTrigger id="focus-task" className="w-full">
                    <SelectValue>
                      {(value: unknown) => {
                        if (!value || value === "none") return "No task selected";
                        const task = openTasks.find((t) => t.id === value);
                        return task?.title ?? "No task selected";
                      }}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No task selected</SelectItem>
                    {openTasks.map((task) => (
                      <SelectItem key={task.id} value={task.id}>
                        {task.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {activeTask && (
                  <p className="text-xs text-muted-foreground">
                    Completed focus sessions will be linked to this task.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="focus-minutes" className="text-xs">
                    Focus (min)
                  </Label>
                  <Input
                    id="focus-minutes"
                    type="number"
                    min={1}
                    max={120}
                    value={timer.settings.focusMinutes}
                    onChange={(e) =>
                      adjustSetting("focusMinutes", e.target.value, 1, 120)
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="short-break-minutes" className="text-xs">
                    Short break
                  </Label>
                  <Input
                    id="short-break-minutes"
                    type="number"
                    min={1}
                    max={60}
                    value={timer.settings.shortBreakMinutes}
                    onChange={(e) =>
                      adjustSetting("shortBreakMinutes", e.target.value, 1, 60)
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="long-break-minutes" className="text-xs">
                    Long break
                  </Label>
                  <Input
                    id="long-break-minutes"
                    type="number"
                    min={1}
                    max={90}
                    value={timer.settings.longBreakMinutes}
                    onChange={(e) =>
                      adjustSetting("longBreakMinutes", e.target.value, 1, 90)
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="long-break-interval" className="text-xs">
                    Long break every
                  </Label>
                  <Input
                    id="long-break-interval"
                    type="number"
                    min={2}
                    max={12}
                    value={timer.settings.longBreakInterval}
                    onChange={(e) =>
                      adjustSetting("longBreakInterval", e.target.value,2, 12)
                    }
                  />
                </div>
              </div>

              <div className="space-y-3 pt-1">
                <label className="flex items-center justify-between gap-3 text-sm">
                  <span>Auto-start breaks</span>
                  <Switch
                    checked={timer.settings.autoStartBreaks}
                    onCheckedChange={(checked) =>
                      timer.updateSettings({ autoStartBreaks: Boolean(checked) })
                    }
                    aria-label="Auto-start breaks"
                  />
                </label>
                <label className="flex items-center justify-between gap-3 text-sm">
                  <span>Auto-start focus</span>
                  <Switch
                    checked={timer.settings.autoStartFocus}
                    onCheckedChange={(checked) =>
                      timer.updateSettings({ autoStartFocus: Boolean(checked) })
                    }
                    aria-label="Auto-start focus"
                  />
                </label>
                <label className="flex items-center justify-between gap-3 text-sm">
                  <span>Gentle sound</span>
                  <Switch
                    checked={timer.settings.soundEnabled}
                    onCheckedChange={(checked) =>
                      timer.updateSettings({ soundEnabled: Boolean(checked) })
                    }
                    aria-label="Gentle completion sound"
                  />
                </label>
                <label className="flex items-center justify-between gap-3 text-sm">
                  <span>Notifications</span>
                  <Switch
                    checked={
                      timer.settings.notificationsEnabled &&
                      timer.notificationPermission === "granted"
                    }
                    onCheckedChange={(checked) => void toggleNotifications(Boolean(checked))}
                    disabled={timer.notificationPermission === "unsupported"}
                    aria-label="Session notifications"
                  />
                </label>
                {timer.notificationPermission === "denied" && (
                  <p className="text-xs text-muted-foreground">
                    Notifications are blocked in your browser settings.
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        </motion.aside>
      </div>

      <motion.section
        {...reveal}
        transition={{ duration: 0.25, ease: "easeOut", delay: 0.08 }}
        aria-label="Session history"
        className="mt-5"
      >
        <Card className="shadow-sm">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">Session history</CardTitle>
                <CardDescription>Recent focus blocks and breaks.</CardDescription>
              </div>
              <History className="size-4 text-muted-foreground" aria-hidden />
            </div>
          </CardHeader>
          <CardContent>
            {sessionsQuery.isLoading ? (
              <div className="space-y-2" aria-label="Loading session history">
                {[0, 1, 2].map((item) => (
                  <Skeleton key={item} className="h-11 w-full rounded-lg" />
                ))}
              </div>
            ) : sessionsQuery.isError ? (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/8 px-4 py-3 text-sm"
              >
                <span>{formatApiError(sessionsQuery.error)}</span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    void queryClient.invalidateQueries({ queryKey: ["focus-sessions"] })
                  }
                >
                  Retry
                </Button>
              </div>
            ) : sessions.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border py-8 text-center">
                <TimerIcon className="size-6 text-muted-foreground/60" aria-hidden />
                <p className="text-sm font-medium">No sessions yet</p>
                <p className="text-xs text-muted-foreground">
                  Finish a focus block and it will show up here.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {sessions.slice(0, 12).map((session) => {
                  const meta = MODE_META[session.mode];
                  return (
                    <li
                      key={session.id}
                      className="flex items-center gap-3 py-2.5 text-sm"
                    >
                      <span
                        className={cn(
                          "grid size-8 shrink-0 place-items-center rounded-lg",
                          meta.soft
                        )}
                      >
                        <meta.icon className="size-4" aria-hidden />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">
                          {MODE_LABELS[session.mode]}
                          {session.task ? (
                            <span className="font-normal text-muted-foreground">
                              {" "}
                              · {session.task.title}
                            </span>
                          ) : null}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {formatSessionTime(session.completedAt)} ·{" "}
                          {formatDuration(session.durationMinutes)}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </motion.section>
    </div>
  );
}
