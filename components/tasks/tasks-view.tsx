import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarClock,
  Check,
  CheckSquare,
  Clock,
  Flag,
  GripVertical,
  Inbox,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  ArrowUp,
  ArrowDown,
  Trash2,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useRouter } from "next/router";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
} from "react";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/auth-provider";
import { TaskDialog, type TaskSavePayload } from "@/components/tasks/task-dialog";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ApiError,
  apiFetch,
  formatApiError,
  type Project,
  type Task,
  type TaskPriority,
} from "@/lib/client/api";
import { parseQuickAdd } from "@/lib/natural-date";
import { cn } from "@/lib/utils";

interface TasksResponse {
  tasks: Task[];
  projects: Project[];
}

type TaskView = "today" | "upcoming" | "all" | "completed";

const VIEWS: { value: TaskView; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "upcoming", label: "Upcoming" },
  { value: "all", label: "All" },
  { value: "completed", label: "Completed" },
];

function startOfDay(date: Date): Date {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  return next;
}

function endOfDay(date: Date): Date {
  const next = new Date(date);
  next.setHours(23, 59, 59, 999);
  return next;
}

function formatDueDate(iso: string, completed: boolean): { label: string; overdue: boolean } {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return { label: "", overdue: false };
  const now = new Date();
  const today = startOfDay(now);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const dateDay = startOfDay(date);

  const timeLabel =
    date.getHours() === 23 && date.getMinutes() === 59
      ? ""
      : ` ${date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;

  if (dateDay.getTime() === today.getTime()) {
    return { label: `Today${timeLabel}`, overdue: !completed && date.getTime() < now.getTime() };
  }
  if (dateDay.getTime() === tomorrow.getTime()) {
    return { label: `Tomorrow${timeLabel}`, overdue: false };
  }
  const sameYear = date.getFullYear() === now.getFullYear();
  const label = date.toLocaleDateString([], {
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
  });
  return {
    label: `${label}${timeLabel}`,
    overdue: !completed && date.getTime() < now.getTime(),
  };
}

const PRIORITY_STYLES: Record<TaskPriority, string> = {
  high: "bg-primary/10 text-primary",
  medium: "bg-warning/12 text-warning",
  low: "bg-muted text-muted-foreground",
};

function priorityLabel(priority: TaskPriority): string {
  if (priority === "high") return "High";
  if (priority === "low") return "Low";
  return "Medium";
}

function mergeProject(list: Project[], project: Project | null): Project[] {
  if (!project) return list;
  if (list.some((item) => item.id === project.id)) return list;
  return [...list, project].sort((a, b) => a.name.localeCompare(b.name));
}

export function TasksView() {
  const { user } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const reducedMotion = useReducedMotion();
  const quickAddRef = useRef<HTMLInputElement>(null);

  const [quickAdd, setQuickAdd] = useState("");
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const queryView = typeof router.query.view === "string" ? router.query.view : "today";
  const activeView: TaskView = VIEWS.some((view) => view.value === queryView)
    ? (queryView as TaskView)
    : "today";
  const projectFilter =
    typeof router.query.project === "string" ? router.query.project : "";

  const tasksQuery = useQuery({
    queryKey: ["tasks"],
    queryFn: () => apiFetch<TasksResponse>("/api/tasks"),
    enabled: Boolean(user),
  });

  const tasks = useMemo(() => tasksQuery.data?.tasks ?? [], [tasksQuery.data?.tasks]);
  const projects = useMemo(
    () => tasksQuery.data?.projects ?? [],
    [tasksQuery.data?.projects]
  );

  const setCache = (updater: (previous: TasksResponse) => TasksResponse) => {
    queryClient.setQueryData<TasksResponse>(["tasks"], (previous) =>
      previous ? updater(previous) : previous
    );
  };

  const setView = (view: TaskView) => {
    const query: Record<string, string> = {};
    if (view !== "today") query.view = view;
    if (projectFilter) query.project = projectFilter;
    void router.replace({ pathname: "/tasks", query }, undefined, { shallow: true });
  };

  const setProjectFilter = (projectId: string) => {
    const query: Record<string, string> = {};
    if (activeView !== "today") query.view = activeView;
    if (projectId) query.project = projectId;
    void router.replace({ pathname: "/tasks", query }, undefined, { shallow: true });
  };

  // Focus quick add when navigated via ?new=1 (command palette).
  useEffect(() => {
    if (!router.isReady) return;
    if (router.query.new === "1") {
      quickAddRef.current?.focus();
      const query = { ...router.query };
      delete query.new;
      void router.replace({ pathname: "/tasks", query }, undefined, { shallow: true });
    }
  }, [router]);

  // Open task dialog when navigated via ?task=id (command palette).
  useEffect(() => {
    if (!router.isReady) return;
    if (typeof router.query.task === "string") {
      setEditingTaskId(router.query.task);
      const query = { ...router.query };
      delete query.task;
      void router.replace({ pathname: "/tasks", query }, undefined, { shallow: true });
    }
  }, [router]);

  const createTask = useMutation({
    mutationFn: (payload: TaskSavePayload) =>
      apiFetch<{ task: Task }>("/api/tasks", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onMutate: async (payload) => {
      await queryClient.cancelQueries({ queryKey: ["tasks"] });
      const previous = queryClient.getQueryData<TasksResponse>(["tasks"]);
      const tempId = `temp-${crypto.randomUUID()}`;
      const now = new Date().toISOString();
      const project =
        projects.find(
          (item) => item.name.toLowerCase() === (payload.projectName ?? "").toLowerCase()
        ) ?? null;
      const optimistic: Task = {
        id: tempId,
        userId: user?.uid ?? "",
        projectId: project?.id ?? null,
        title: payload.title,
        notes: payload.notes,
        priority: payload.priority,
        tags: payload.tags,
        dueDate: payload.dueDate,
        completedAt: null,
        position: Math.max(0, ...tasks.map((task) => task.position)) + 1,
        createdAt: now,
        updatedAt: now,
        subtasks: [],
        project,
      };
      setCache((prev) => ({ ...prev, tasks: [...prev.tasks, optimistic] }));
      return { previous, tempId };
    },
    onError: (error, _payload, context) => {
      if (context?.previous) queryClient.setQueryData(["tasks"], context.previous);
      toast.error(formatApiError(error));
    },
    onSuccess: ({ task }, _payload, context) => {
      setCache((prev) => ({
        tasks: prev.tasks.map((item) => (item.id === context?.tempId ? task : item)),
        projects: mergeProject(prev.projects, task.project),
      }));
    },
  });

  const patchTask = useMutation({
    mutationFn: ({
      id,
      body,
    }: {
      id: string;
      body: object;
      optimistic: (task: Task) => Task;
      previous?: TasksResponse;
    }) =>
      apiFetch<{ task: Task }>(`/api/tasks/${id}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      }),
    onMutate: async ({ id, optimistic }) => {
      await queryClient.cancelQueries({ queryKey: ["tasks"] });
      const previous = queryClient.getQueryData<TasksResponse>(["tasks"]);
      setCache((prev) => ({
        ...prev,
        tasks: prev.tasks.map((task) => (task.id === id ? optimistic(task) : task)),
      }));
      return { previous };
    },
    onError: (error, _variables, context) => {
      if (context?.previous) queryClient.setQueryData(["tasks"], context.previous);
      toast.error(formatApiError(error));
    },
    onSuccess: ({ task }) => {
      setCache((prev) => ({
        tasks: prev.tasks.map((item) => (item.id === task.id ? task : item)),
        projects: mergeProject(prev.projects, task.project),
      }));
    },
  });

  const deleteTask = useMutation({
    mutationFn: (id: string) =>
      apiFetch<void>(`/api/tasks/${id}`, { method: "DELETE" }),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: ["tasks"] });
      const previous = queryClient.getQueryData<TasksResponse>(["tasks"]);
      setCache((prev) => ({
        ...prev,
        tasks: prev.tasks.filter((task) => task.id !== id),
      }));
      return { previous };
    },
    onError: (error, _id, context) => {
      if (context?.previous) queryClient.setQueryData(["tasks"], context.previous);
      toast.error(formatApiError(error));
    },
    onSuccess: () => toast.success("Task deleted"),
  });

  const reorderTasks = useMutation({
    mutationFn: (ids: string[]) =>
      apiFetch<{ ok: true }>("/api/tasks/reorder", {
        method: "POST",
        body: JSON.stringify({ ids }),
      }),
    onMutate: async (ids) => {
      await queryClient.cancelQueries({ queryKey: ["tasks"] });
      const previous = queryClient.getQueryData<TasksResponse>(["tasks"]);
      setCache((prev) => ({
        ...prev,
        tasks: prev.tasks.map((task) => {
          const index = ids.indexOf(task.id);
          return index === -1 ? task : { ...task, position: index };
        }),
      }));
      return { previous };
    },
    onError: (error, _ids, context) => {
      if (context?.previous) queryClient.setQueryData(["tasks"], context.previous);
      toast.error(formatApiError(error));
    },
  });

  const filteredByProject = useMemo(
    () =>
      tasks.filter((task) => !projectFilter || task.projectId === projectFilter),
    [tasks, projectFilter]
  );

  const counts = useMemo(() => {
    const now = new Date();
    const endToday = endOfDay(now).getTime();
    const result: Record<TaskView, number> = {
      today: 0,
      upcoming: 0,
      all: 0,
      completed: 0,
    };
    for (const task of filteredByProject) {
      if (task.completedAt) {
        result.completed += 1;
      } else {
        result.all += 1;
        if (task.dueDate) {
          const due = new Date(task.dueDate).getTime();
          if (due <= endToday) result.today += 1;
          else result.upcoming += 1;
        }
      }
    }
    return result;
  }, [filteredByProject]);

  const visibleTasks = useMemo(() => {
    const now = new Date();
    const endToday = endOfDay(now).getTime();
    const list = filteredByProject.filter((task) => {
      if (activeView === "completed") return Boolean(task.completedAt);
      if (task.completedAt) return false;
      if (activeView === "all") return true;
      if (!task.dueDate) return false;
      const due = new Date(task.dueDate).getTime();
      if (activeView === "today") return due <= endToday;
      return due > endToday;
    });

    return [...list].sort((a, b) => {
      if (activeView === "completed") {
        return (
          new Date(b.completedAt ?? 0).getTime() -
          new Date(a.completedAt ?? 0).getTime()
        );
      }
      if (activeView === "all") {
        return a.position - b.position || a.createdAt.localeCompare(b.createdAt);
      }
      return (
        new Date(a.dueDate ?? 0).getTime() - new Date(b.dueDate ?? 0).getTime() ||
        a.position - b.position
      );
    });
  }, [filteredByProject, activeView]);

  const parsed = useMemo(() => parseQuickAdd(quickAdd), [quickAdd]);
  const hasParsedMeta = Boolean(
    quickAdd.trim() &&
      (parsed.dueDate || parsed.projectName || parsed.tags.length > 0 || parsed.priority !== "medium")
  );

  function submitQuickAdd(event: FormEvent) {
    event.preventDefault();
    if (!quickAdd.trim()) return;
    const payload: TaskSavePayload = {
      title: parsed.title,
      notes: null,
      priority: parsed.priority,
      dueDate: parsed.dueDate ? parsed.dueDate.toISOString() : null,
      projectName: parsed.projectName,
      tags: parsed.tags,
      subtasks: [],
    };
    createTask.mutate(payload);
    setQuickAdd("");
  }

  function toggleTask(task: Task, completed: boolean) {
    const completedAt = completed ? new Date().toISOString() : null;
    patchTask.mutate({
      id: task.id,
      body: { completed },
      optimistic: (current) => ({ ...current, completedAt }),
    });
  }

  function toggleSubtask(task: Task, index: number) {
    const subtasks = task.subtasks.map((subtask, i) =>
      i === index ? { ...subtask, done: !subtask.done } : subtask
    );
    if (task.id.startsWith("temp-")) return;
    patchTask.mutate({
      id: task.id,
      body: {
        subtasks: subtasks.map((subtask) => ({
          title: subtask.title,
          done: subtask.done,
        })),
      },
      optimistic: (current) => ({ ...current, subtasks }),
    });
  }

  async function saveTask(id: string, payload: TaskSavePayload) {
    const project =
      projects.find(
        (item) => item.name.toLowerCase() === (payload.projectName ?? "").toLowerCase()
      ) ??
      (payload.projectName
        ? {
            id: `temp-project-${payload.projectName}`,
            name: payload.projectName,
            color: "#dc2626",
            createdAt: new Date().toISOString(),
          }
        : null);
    try {
      await patchTask.mutateAsync({
        id,
        body: payload,
        optimistic: (current) => ({
          ...current,
          title: payload.title,
          notes: payload.notes,
          priority: payload.priority,
          dueDate: payload.dueDate,
          projectName: undefined,
          projectId: project?.id ?? null,
          project,
          tags: payload.tags,
          subtasks: payload.subtasks.map((subtask, index) => ({
            id: `temp-${index}`,
            title: subtask.title,
            done: subtask.done,
            position: index,
          })),
        } as Task),
      });
    } catch (error) {
      throw new Error(formatApiError(error), { cause: error });
    }
  }

  async function removeTask(id: string) {
    await queryClient.cancelQueries({ queryKey: ["tasks"] });
    const previous = queryClient.getQueryData<TasksResponse>(["tasks"]);
    try {
      await apiFetch<void>(`/api/tasks/${id}`, { method: "DELETE" });
      setCache((prev) => ({
        ...prev,
        tasks: prev.tasks.filter((task) => task.id !== id),
      }));
      toast.success("Task deleted");
    } catch (error) {
      if (previous) queryClient.setQueryData(["tasks"], previous);
      toast.error(formatApiError(error));
      throw error;
    }
  }

  const canReorder = activeView === "all";
  const reorderIds = visibleTasks.map((task) => task.id);

  function moveTask(id: string, direction: -1 | 1) {
    const index = reorderIds.indexOf(id);
    const target = index + direction;
    if (index === -1 || target < 0 || target >= reorderIds.length) return;
    const next = [...reorderIds];
    const [item] = next.splice(index, 1);
    if (item) next.splice(target, 0, item);
    reorderTasks.mutate(next);
  }

  function handleDrop(event: DragEvent<HTMLLIElement>, targetId: string) {
    event.preventDefault();
    const sourceId = draggedId ?? event.dataTransfer.getData("text/plain");
    setDragOverId(null);
    setDraggedId(null);
    if (!sourceId || sourceId === targetId) return;
    const from = reorderIds.indexOf(sourceId);
    const to = reorderIds.indexOf(targetId);
    if (from === -1 || to === -1) return;
    const next = [...reorderIds];
    const [item] = next.splice(from, 1);
    if (item) next.splice(to, 0, item);
    reorderTasks.mutate(next);
  }

  const editingTask = editingTaskId
    ? tasks.find((task) => task.id === editingTaskId) ?? null
    : null;
  const reveal = reducedMotion
    ? {}
    : { initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 } };

  const error = tasksQuery.error;
  const isAuthError = error instanceof ApiError && error.status === 401;

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <header className="mb-6 flex flex-col gap-1">
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-[-0.02em]">Tasks</h1>
        <p className="text-sm text-muted-foreground">
          Capture it quickly. Type a due date in plain language — like{" "}
          <span className="font-medium text-foreground">tomorrow 5pm</span>,{" "}
          <span className="font-medium text-foreground">#Work</span>, or{" "}
          <span className="font-medium text-foreground">!high</span>.
        </p>
      </header>

      <motion.form
        {...reveal}
        transition={{ duration: 0.22, ease: "easeOut" }}
        onSubmit={submitQuickAdd}
        className="mb-6"
      >
        <label htmlFor="quick-add" className="sr-only">
          Quick add task
        </label>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Plus
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              id="quick-add"
              ref={quickAddRef}
              value={quickAdd}
              onChange={(e) => setQuickAdd(e.target.value)}
              placeholder="Add a task… e.g. Pay rent tomorrow 5pm #Work !high @errand"
              className="h-10 pl-9 text-sm shadow-xs"
              autoComplete="off"
              maxLength={300}
            />
          </div>
          <Button
            type="submit"
            className="h-10 gap-1.5 px-4 shrink-0"
            disabled={!quickAdd.trim() || createTask.isPending}
          >
            {createTask.isPending ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <Plus className="size-4" aria-hidden />
            )}
            Add
          </Button>
        </div>
        {hasParsedMeta && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs" aria-live="polite">
            <span className="text-muted-foreground">Detected:</span>
            {parsed.dueDate && (
              <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 font-medium">
                <CalendarClock className="size-3" aria-hidden />
                {formatDueDate(parsed.dueDate.toISOString(), false).label}
              </span>
            )}
            {parsed.priority !== "medium" && (
              <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium", PRIORITY_STYLES[parsed.priority])}>
                <Flag className="size-3" aria-hidden />
                {priorityLabel(parsed.priority)}
              </span>
            )}
            {parsed.projectName && (
              <span className="rounded-full bg-secondary px-2 py-0.5 font-medium">
                #{parsed.projectName}
              </span>
            )}
            {parsed.tags.map((tag) => (
              <span key={tag} className="rounded-full bg-secondary px-2 py-0.5 text-muted-foreground">
                @{tag}
              </span>
            ))}
          </div>
        )}
      </motion.form>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Task views"
          className="flex flex-wrap items-center gap-1 rounded-lg bg-muted p-1"
        >
          {VIEWS.map((view) => {
            const active = activeView === view.value;
            return (
              <button
                key={view.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setView(view.value)}
                className={cn(
                  "inline-flex min-h-8 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {view.label}
                <span className="text-[11px] tabular-nums text-muted-foreground">
                  {counts[view.value]}
                </span>
              </button>
            );
          })}
        </div>

        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="sr-only sm:not-sr-only">Project</span>
          <select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="h-8 rounded-lg border border-input bg-background px-2 text-xs text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
            aria-label="Filter by project"
          >
            <option value="">All projects</option>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <motion.div
        {...reveal}
        transition={{ duration: 0.22, ease: "easeOut", delay: 0.03 }}
      >
        {tasksQuery.isLoading ? (
          <Card className="shadow-sm">
            <CardContent className="space-y-3 p-4">
              {[0, 1, 2, 3].map((item) => (
                <div key={item} className="flex items-center gap-3">
                  <Skeleton className="size-5 rounded-md" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-4 w-2/3" />
                    <Skeleton className="h-3 w-1/3" />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        ) : tasksQuery.isError ? (
          <Card className="border-destructive/30 shadow-sm">
            <CardContent
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 p-5 text-sm"
            >
              <div>
                <p className="font-medium">
                  {isAuthError ? "Your session expired" : "Couldn't load tasks"}
                </p>
                <p className="text-muted-foreground">
                  {formatApiError(tasksQuery.error)}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                onClick={() => void tasksQuery.refetch()}
                disabled={tasksQuery.isFetching}
              >
                {tasksQuery.isFetching && (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                )}
                Retry
              </Button>
            </CardContent>
          </Card>
        ) : visibleTasks.length === 0 ? (
          <Card className="border-dashed shadow-none">
            <CardContent className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
              <span className="grid size-12 place-items-center rounded-2xl bg-muted text-muted-foreground">
                {activeView === "completed" ? (
                  <Check className="size-5" aria-hidden />
                ) : activeView === "upcoming" ? (
                  <CalendarClock className="size-5" aria-hidden />
                ) : (
                  <Inbox className="size-5" aria-hidden />
                )}
              </span>
              <div className="space-y-1">
                <p className="font-medium">
                  {activeView === "today"
                    ? "Nothing due today"
                    : activeView === "upcoming"
                      ? "No upcoming tasks"
                      : activeView === "all"
                        ? "No open tasks"
                        : "No completed tasks yet"}
                </p>
                <p className="text-sm text-muted-foreground">
                  {activeView === "completed"
                    ? "Finished tasks will appear here."
                    : activeView === "upcoming"
                      ? "Add a due date like “next friday” to see it here."
                      : "Add a task above to get started."}
                </p>
              </div>
              {activeView !== "completed" && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => quickAddRef.current?.focus()}
                >
                  <Plus className="size-4" aria-hidden />
                  Add a task
                </Button>
              )}
            </CardContent>
          </Card>
        ) : (
          <Card className="shadow-sm overflow-hidden">
            <ul role="list" className="divide-y divide-border">
              {visibleTasks.map((task) => {
                const completed = Boolean(task.completedAt);
                const due = task.dueDate ? formatDueDate(task.dueDate, completed) : null;
                const doneSubtasks = task.subtasks.filter((subtask) => subtask.done).length;
                const draggable = canReorder && !completed && !task.id.startsWith("temp-");
                return (
                  <li
                    key={task.id}
                    draggable={draggable}
                    onDragStart={(event) => {
                      if (!draggable) return;
                      setDraggedId(task.id);
                      event.dataTransfer.effectAllowed = "move";
                      event.dataTransfer.setData("text/plain", task.id);
                    }}
                    onDragOver={(event) => {
                      if (!draggable && !canReorder) return;
                      event.preventDefault();
                      if (draggedId && draggedId !== task.id) setDragOverId(task.id);
                    }}
                    onDragLeave={() => {
                      if (dragOverId === task.id) setDragOverId(null);
                    }}
                    onDrop={(event) => {
                      if (!canReorder) return;
                      handleDrop(event, task.id);
                    }}
                    onDragEnd={() => {
                      setDraggedId(null);
                      setDragOverId(null);
                    }}
                    className={cn(
                      "group flex items-start gap-2.5 px-3 py-3 sm:px-4 transition-colors",
                      draggedId === task.id && "opacity-50",
                      dragOverId === task.id && "border-t-2 border-t-primary",
                      completed && "bg-muted/30"
                    )}
                  >
                    {canReorder && (
                      <span
                        className={cn(
                          "mt-1 hidden sm:flex text-muted-foreground/50",
                          draggable ? "cursor-grab active:cursor-grabbing" : "opacity-30"
                        )}
                        title={draggable ? "Drag to reorder" : undefined}
                        aria-hidden
                      >
                        <GripVertical className="size-4" />
                      </span>
                    )}

                    <Checkbox
                      checked={completed}
                      onCheckedChange={(checked) => toggleTask(task, Boolean(checked))}
                      aria-label={
                        completed
                          ? `Mark ${task.title} as not completed`
                          : `Mark ${task.title} as completed`
                      }
                      className="mt-0.5"
                    />

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingTaskId(task.id)}
                        className={cn(
                          "block max-w-full text-left text-sm font-medium leading-snug transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded",
                          completed && "text-muted-foreground line-through"
                        )}
                      >
                        {task.title}
                      </button>

                      {(due ||
                        task.priority === "high" ||
                        task.project ||
                        task.tags.length > 0 ||
                        task.subtasks.length > 0) && (
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                          {due && (
                            <span
                              className={cn(
                                "inline-flex items-center gap-1",
                                due.overdue ? "font-medium text-primary" : "text-muted-foreground"
                              )}
                            >
                              <Clock className="size-3" aria-hidden />
                              {due.overdue ? `Overdue · ${due.label}` : due.label}
                            </span>
                          )}
                          {task.priority === "high" && (
                            <span
                              className={cn(
                                "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-medium",
                                PRIORITY_STYLES[task.priority]
                              )}
                            >
                              <Flag className="size-3" aria-hidden />
                              High
                            </span>
                          )}
                          {task.project && (
                            <span className="inline-flex items-center gap-1 text-muted-foreground">
                              <span
                                className="size-2 rounded-full"
                                style={{ backgroundColor: task.project.color }}
                                aria-hidden
                              />
                              {task.project.name}
                            </span>
                          )}
                          {task.tags.map((tag) => (
                            <span key={tag} className="text-muted-foreground">
                              #{tag}
                            </span>
                          ))}
                          {task.subtasks.length > 0 && (
                            <span className="inline-flex items-center gap-1 text-muted-foreground">
                              <CheckSquare className="size-3" aria-hidden />
                              {doneSubtasks}/{task.subtasks.length}
                            </span>
                          )}
                        </div>
                      )}

                      {task.subtasks.length > 0 && (
                        <ul className="space-y-1 pt-0.5">
                          {task.subtasks.map((subtask, index) => (
                            <li key={`${task.id}-${subtask.id}`} className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={subtask.done}
                                onChange={() => toggleSubtask(task, index)}
                                disabled={completed}
                                aria-label={`Mark subtask ${subtask.title} as ${subtask.done ? "not done" : "done"}`}
                                className="size-3.5 accent-[var(--primary)]"
                              />
                              <span
                                className={cn(
                                  "text-xs",
                                  subtask.done && "text-muted-foreground line-through"
                                )}
                              >
                                {subtask.title}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <DropdownMenu>
                      <DropdownMenuTrigger
                        className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground opacity-100 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100 sm:focus-visible:opacity-100 hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        aria-label={`Task actions for ${task.title}`}
                      >
                        <MoreHorizontal className="size-4" aria-hidden />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-44">
                        <DropdownMenuItem onClick={() => setEditingTaskId(task.id)}>
                          <Pencil className="size-4" aria-hidden />
                          Edit
                        </DropdownMenuItem>
                        {canReorder && !completed && (
                          <>
                            <DropdownMenuItem
                              onClick={() => moveTask(task.id, -1)}
                              disabled={reorderIds.indexOf(task.id) === 0}
                            >
                              <ArrowUp className="size-4" aria-hidden />
                              Move up
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => moveTask(task.id, 1)}
                              disabled={reorderIds.indexOf(task.id) === reorderIds.length - 1}
                            >
                              <ArrowDown className="size-4" aria-hidden />
                              Move down
                            </DropdownMenuItem>
                          </>
                        )}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          variant="destructive"
                          onClick={() => deleteTask.mutate(task.id)}
                        >
                          <Trash2 className="size-4" aria-hidden />
                          Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </li>
                );
              })}
            </ul>
          </Card>
        )}
      </motion.div>

      {activeView === "all" && visibleTasks.length > 1 && (
        <p className="mt-3 text-xs text-muted-foreground">
          Tip: drag tasks to reorder, or use the task menu&apos;s Move up / Move down
          actions with a keyboard.
        </p>
      )}

      <TaskDialog
        task={editingTask}
        projects={projects}
        open={Boolean(editingTask)}
        onOpenChange={(open) => {
          if (!open) setEditingTaskId(null);
        }}
        onSave={saveTask}
        onDelete={removeTask}
      />
    </div>
  );
}
