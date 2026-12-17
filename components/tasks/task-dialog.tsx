import { Loader2, Plus, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { Project, Task, TaskPriority } from "@/lib/client/api";
import { cn } from "@/lib/utils";

export interface TaskSavePayload {
  title: string;
  notes: string | null;
  priority: TaskPriority;
  dueDate: string | null;
  projectName: string | null;
  tags: string[];
  subtasks: { title: string; done: boolean }[];
}

interface TaskDialogProps {
  task: Task | null;
  projects: Project[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (id: string, payload: TaskSavePayload) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

const PRIORITIES: { value: TaskPriority; label: string; className: string }[] = [
  { value: "low", label: "Low", className: "text-muted-foreground" },
  { value: "medium", label: "Medium", className: "text-warning" },
  { value: "high", label: "High", className: "text-primary" },
];

export function TaskDialog({
  task,
  projects,
  open,
  onOpenChange,
  onSave,
  onDelete,
}: TaskDialogProps) {
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [priority, setPriority] = useState<TaskPriority>("medium");
  const [dueLocal, setDueLocal] = useState("");
  const [projectName, setProjectName] = useState("");
  const [tags, setTags] = useState("");
  const [subtasks, setSubtasks] = useState<{ title: string; done: boolean }[]>([]);
  const [newSubtask, setNewSubtask] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!task || !open) return;
    setTitle(task.title);
    setNotes(task.notes ?? "");
    setPriority(task.priority);
    setDueLocal(toLocalInput(task.dueDate));
    setProjectName(task.project?.name ?? "");
    setTags(task.tags.join(", "));
    setSubtasks(task.subtasks.map((subtask) => ({ title: subtask.title, done: subtask.done })));
    setNewSubtask("");
    setError(null);
    setConfirmDelete(false);
  }, [task, open]);

  if (!task) return null;

  function addSubtask() {
    const value = newSubtask.trim();
    if (!value) return;
    setSubtasks((previous) => [...previous, { title: value, done: false }]);
    setNewSubtask("");
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!task) return;
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError("Give this task a title.");
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const parsedTags = [
        ...new Set(
          tags
            .split(",")
            .map((tag) => tag.trim().replace(/^#/, ""))
            .filter(Boolean)
        ),
      ].slice(0, 10);

      await onSave(task.id, {
        title: trimmedTitle,
        notes: notes.trim() ? notes : null,
        priority,
        dueDate: dueLocal ? new Date(dueLocal).toISOString() : null,
        projectName: projectName.trim() || null,
        tags: parsedTags,
        subtasks: subtasks
          .map((subtask) => ({ title: subtask.title.trim(), done: subtask.done }))
          .filter((subtask) => subtask.title.length > 0),
      });
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save task.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!task) return;
    setDeleting(true);
    setError(null);
    try {
      await onDelete(task.id);
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete task.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit task</DialogTitle>
          <DialogDescription>
            Changes save when you press Save. Subtasks, due dates, and project can all be edited here.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="task-title">Title</Label>
            <Input
              id="task-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={300}
              required
              autoFocus
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="task-notes">Notes</Label>
            <Textarea
              id="task-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional details or context…"
              rows={3}
              maxLength={10000}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="task-due">Due date</Label>
              <Input
                id="task-due"
                type="datetime-local"
                value={dueLocal}
                onChange={(e) => setDueLocal(e.target.value)}
              />
              {dueLocal && (
                <button
                  type="button"
                  className="text-xs text-muted-foreground underline-offset-2 hover:underline"
                  onClick={() => setDueLocal("")}
                >
                  Clear due date
                </button>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="task-project">Project</Label>
              <Input
                id="task-project"
                list="task-projects"
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                placeholder="None"
                maxLength={60}
              />
              <datalist id="task-projects">
                {projects.map((project) => (
                  <option key={project.id} value={project.name} />
                ))}
              </datalist>
              <p className="text-xs text-muted-foreground">
                Type a new name to create a project.
              </p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="task-priority">Priority</Label>
              <select
                id="task-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
              >
                {PRIORITIES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="task-tags">Tags</Label>
              <Input
                id="task-tags"
                value={tags}
                onChange={(e) => setTags(e.target.value)}
                placeholder="deep-work, admin"
              />
              <p className="text-xs text-muted-foreground">Comma separated.</p>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Subtasks</Label>
            <div className="space-y-1.5">
              {subtasks.map((subtask, index) => (
                <div key={index} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={subtask.done}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setSubtasks((previous) =>
                        previous.map((item, i) =>
                          i === index ? { ...item, done: checked } : item
                        )
                      );
                    }}
                    className="size-4 accent-[var(--primary)]"
                    aria-label={`Subtasks: mark ${subtask.title} complete`}
                  />
                  <span
                    className={cn(
                      "flex-1 text-sm",
                      subtask.done && "line-through text-muted-foreground"
                    )}
                  >
                    {subtask.title}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove subtask ${subtask.title}`}
                    onClick={() =>
                      setSubtasks((previous) => previous.filter((_, i) => i !== index))
                    }
                  >
                    <X className="size-3.5" aria-hidden />
                  </Button>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <Input
                value={newSubtask}
                onChange={(e) => setNewSubtask(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addSubtask();
                  }
                }}
                placeholder="Add a subtask"
                maxLength={200}
                aria-label="New subtask"
              />
              <Button type="button" variant="outline" onClick={addSubtask} className="gap-1.5">
                <Plus className="size-4" aria-hidden />
                Add
              </Button>
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-destructive/30 bg-destructive/8 px-3 py-2 text-sm text-destructive"
            >
              {error}
            </p>
          )}

          <DialogFooter className="gap-2">
            {confirmDelete ? (
              <div className="mr-auto flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="destructive"
                  onClick={() => void handleDelete()}
                  disabled={deleting}
                >
                  {deleting && <Loader2 className="size-4 animate-spin" aria-hidden />}
                  Confirm delete
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setConfirmDelete(false)}
                  disabled={deleting}
                >
                  Cancel
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                variant="ghost"
                className="mr-auto text-destructive hover:text-destructive"
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 className="size-4" aria-hidden />
                Delete
              </Button>
            )}
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving || deleting} className="gap-1.5">
              {saving && <Loader2 className="size-4 animate-spin" aria-hidden />}
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
