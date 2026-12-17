import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckSquare,
  FilePlus2,
  FileText,
  ListTodo,
  Moon,
  NotebookPen,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Settings,
  Sun,
  Timer,
} from "lucide-react";
import { useTheme } from "next-themes";
import { useRouter } from "next/router";
import { useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/auth-provider";
import {
  MODE_LABELS,
  useTimer,
} from "@/components/providers/timer-provider";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  apiFetch,
  formatApiError,
  type Note,
  type Task,
} from "@/lib/client/api";

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CommandPalette({ open, onOpenChange }: CommandPaletteProps) {
  const router = useRouter();
  const { user, signOut } = useAuth();
  const timer = useTimer();
  const { resolvedTheme, setTheme } = useTheme();
  const queryClient = useQueryClient();
  const [creatingNote, setCreatingNote] = useState(false);

  const tasksQuery = useQuery({
    queryKey: ["tasks"],
    queryFn: () => apiFetch<{ tasks: Task[] }>("/api/tasks"),
    enabled: Boolean(user),
  });
  const notesQuery = useQuery({
    queryKey: ["notes"],
    queryFn: () => apiFetch<{ notes: Note[] }>("/api/notes"),
    enabled: Boolean(user),
  });

  const close = () => onOpenChange(false);
  const go = (href: string) => {
    close();
    void router.push(href);
  };

  async function createNote() {
    if (creatingNote) return;
    setCreatingNote(true);
    try {
      const { note } = await apiFetch<{ note: Note }>("/api/notes", {
        method: "POST",
        body: JSON.stringify({ title: "Untitled note", content: "" }),
      });
      queryClient.setQueryData<{ notes: Note[] }>(["notes"], (previous) => ({
        notes: [note, ...(previous?.notes ?? [])],
      }));
      close();
      void router.push(`/notes?note=${note.id}`);
    } catch (error) {
      toast.error(formatApiError(error));
    } finally {
      setCreatingNote(false);
    }
  }

  const tasks = (tasksQuery.data?.tasks ?? []).slice(0, 12);
  const notes = (notesQuery.data?.notes ?? []).slice(0, 12);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="top-[10%] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-xl"
      >
        <DialogTitle className="sr-only">Command palette</DialogTitle>
        <DialogDescription className="sr-only">
          Search for a command, task, or note.
        </DialogDescription>
        <Command className="rounded-xl! bg-popover">
          <CommandInput placeholder="Search commands, tasks, and notes…" autoFocus />
          <CommandList className="max-h-[min(60vh,420px)] p-1">
            <CommandEmpty>No results found.</CommandEmpty>

            <CommandGroup heading="Go to">
              <CommandItem value="go focus timer" onSelect={() => go("/")}>
                <Timer className="size-4" aria-hidden />
                Focus timer
                <CommandShortcut>⌘1</CommandShortcut>
              </CommandItem>
              <CommandItem value="go tasks todo" onSelect={() => go("/tasks")}>
                <ListTodo className="size-4" aria-hidden />
                Tasks
                <CommandShortcut>⌘2</CommandShortcut>
              </CommandItem>
              <CommandItem value="go notes markdown" onSelect={() => go("/notes")}>
                <NotebookPen className="size-4" aria-hidden />
                Notes
                <CommandShortcut>⌘3</CommandShortcut>
              </CommandItem>
              <CommandItem value="go settings preferences" onSelect={() => go("/settings")}>
                <Settings className="size-4" aria-hidden />
                Settings
              </CommandItem>
            </CommandGroup>

            <CommandSeparator />

            <CommandGroup heading="Actions">
              <CommandItem
                value={timer.running ? "pause focus timer" : "start focus timer"}
                onSelect={() => {
                  timer.toggle();
                  toast.success(
                    timer.running
                      ? "Timer paused"
                      : `${MODE_LABELS[timer.mode]} timer started`
                  );
                  close();
                }}
              >
                {timer.running ? (
                  <Pause className="size-4" aria-hidden />
                ) : (
                  <Play className="size-4" aria-hidden />
                )}
                {timer.running ? "Pause timer" : "Start timer"}
                <CommandShortcut>Space</CommandShortcut>
              </CommandItem>
              <CommandItem
                value="reset timer"
                onSelect={() => {
                  timer.reset();
                  toast.success("Timer reset");
                  close();
                }}
              >
                <RotateCcw className="size-4" aria-hidden />
                Reset timer
              </CommandItem>
              <CommandItem
                value="new task add task"
                onSelect={() => go("/tasks?new=1")}
              >
                <Plus className="size-4" aria-hidden />
                New task
              </CommandItem>
              <CommandItem
                value="new note create note"
                onSelect={() => void createNote()}
                disabled={creatingNote}
              >
                <FilePlus2 className="size-4" aria-hidden />
                New note
              </CommandItem>
              <CommandItem
                value="toggle theme light dark appearance"
                onSelect={() => {
                  setTheme(resolvedTheme === "dark" ? "light" : "dark");
                  close();
                }}
              >
                {resolvedTheme === "dark" ? (
                  <Sun className="size-4" aria-hidden />
                ) : (
                  <Moon className="size-4" aria-hidden />
                )}
                Switch to {resolvedTheme === "dark" ? "light" : "dark"} theme
              </CommandItem>
              <CommandItem
                value="sign out log out"
                onSelect={() => {
                  close();
                  void signOut().then(() => router.push("/"));
                }}
              >
                <CheckSquare className="size-4" aria-hidden />
                Sign out
              </CommandItem>
            </CommandGroup>

            {tasks.length > 0 && (
              <>
                <CommandSeparator />
                <CommandGroup heading="Tasks">
                  {tasks.map((task) => (
                    <CommandItem
                      key={task.id}
                      value={`task ${task.title} ${task.project?.name ?? ""}`}
                      onSelect={() => go(`/tasks?task=${task.id}`)}
                    >
                      <CheckSquare className="size-4" aria-hidden />
                      <span className="truncate">{task.title}</span>
                      {task.project && (
                        <span className="ml-auto text-xs text-muted-foreground">
                          {task.project.name}
                        </span>
                      )}
                    </CommandItem>
                  ))}
                </CommandGroup>
              </>
            )}

            {notes.length > 0 && (
              <>
                <CommandSeparator />
                <CommandGroup heading="Notes">
                  {notes.map((note) => (
                    <CommandItem
                      key={note.id}
                      value={`note ${note.title} ${note.content.slice(0, 80)}`}
                      onSelect={() => go(`/notes?note=${note.id}`)}
                    >
                      <FileText className="size-4" aria-hidden />
                      <span className="truncate">{note.title}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </>
            )}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
