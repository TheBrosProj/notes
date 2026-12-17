import { useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  ClipboardCopy,
  ListPlus,
  Loader2,
  RefreshCw,
  Sparkles,
  TriangleAlert,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { MarkdownPreview } from "@/components/notes/markdown-preview";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import {
  apiFetch,
  formatApiError,
  streamAi,
} from "@/lib/client/api";

export type AiAction = "summarize" | "tasks";

interface AiPanelProps {
  action: AiAction | null;
  text: string;
  onClose: () => void;
  onInsertSummary: (summary: string) => void;
}

function parseTaskLines(output: string): string[] {
  return output
    .split("\n")
    .map((line) =>
      line
        .replace(/^\s*(?:[-*]|\d+[.)])\s*/, "")
        .replace(/^["']+|["']+$/g, "")
        .trim()
    )
    .filter((line) => line.length > 0 && line.length <= 140)
    .slice(0, 20);
}

export function AiPanel({ action, text, onClose, onInsertSummary }: AiPanelProps) {
  const queryClient = useQueryClient();
  const [output, setOutput] = useState("");
  const [status, setStatus] = useState<"idle" | "streaming" | "done" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [addingTasks, setAddingTasks] = useState(false);
  const [tasksAdded, setTasksAdded] = useState(false);
  const runIdRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  const start = useCallback(
    async (nextAction: AiAction) => {
      const runId = runIdRef.current + 1;
      runIdRef.current = runId;
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setOutput("");
      setError(null);
      setStatus("streaming");
      setTasksAdded(false);
      try {
        await streamAi(
          { action: nextAction, text },
          (token) => {
            if (runIdRef.current !== runId) return;
            setOutput((previous) => previous + token);
          },
          controller.signal
        );
        if (runIdRef.current === runId) setStatus("done");
      } catch (err) {
        if (controller.signal.aborted) return;
        if (runIdRef.current !== runId) return;
        setError(formatApiError(err));
        setStatus("error");
      }
    },
    [text]
  );

  useEffect(() => {
    if (!action) {
      abortRef.current?.abort();
      abortRef.current = null;
      setOutput("");
      setError(null);
      setStatus("idle");
      return;
    }
    void start(action);
    return () => {
      abortRef.current?.abort();
    };
  }, [action, start]);

  const taskLines = useMemo(() => parseTaskLines(output), [output]);
  const open = action !== null;
  const title = action === "tasks" ? "Turn note into tasks" : "Summarize note";
  const taskCountLabel = "task" + (taskLines.length === 1 ? "" : "s");

  async function copyOutput() {
    try {
      await navigator.clipboard.writeText(output);
      toast.success("Copied to clipboard");
    } catch {
      toast.error("Could not copy to clipboard");
    }
  }

  async function addTasks() {
    if (taskLines.length === 0) return;
    setAddingTasks(true);
    try {
      await apiFetch<{ tasks: unknown[] }>("/api/tasks/bulk", {
        method: "POST",
        body: JSON.stringify({
          tasks: taskLines.map((line) => ({
            title: line,
            priority: "medium",
            tags: [],
            subtasks: [],
          })),
        }),
      });
      await queryClient.invalidateQueries({ queryKey: ["tasks"] });
      setTasksAdded(true);
      toast.success("Added " + taskLines.length + " " + taskCountLabel);
    } catch (err) {
      toast.error(formatApiError(err));
    } finally {
      setAddingTasks(false);
    }
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 p-0 sm:max-w-md"
      >
        <SheetHeader className="border-b border-border p-4 pr-10">
          <div className="flex items-center gap-2">
            <span className="grid size-8 place-items-center rounded-lg bg-primary/10 text-primary">
              <Sparkles className="size-4" aria-hidden />
            </span>
            <div>
              <SheetTitle className="text-base">{title}</SheetTitle>
              <SheetDescription className="text-xs">
                {action === "tasks"
                  ? "AI reads the note and suggests actionable tasks."
                  : "A concise summary of the current note."}
              </SheetDescription>
            </div>
          </div>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto p-4">
          {status === "error" ? (
            <div
              role="alert"
              className="flex flex-col items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/8 p-4 text-sm"
            >
              <div className="flex items-start gap-2">
                <TriangleAlert className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
                <div>
                  <p className="font-medium text-destructive">AI request failed</p>
                  <p className="mt-0.5 text-muted-foreground">{error}</p>
                </div>
              </div>
              {action && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void start(action)}
                  className="gap-1.5"
                >
                  <RefreshCw className="size-3.5" aria-hidden />
                  Try again
                </Button>
              )}
            </div>
          ) : action === "tasks" ? (
            <div className="space-y-4">
              {status === "streaming" && taskLines.length === 0 ? (
                <div className="space-y-2" aria-label="Generating tasks">
                  {[0, 1, 2].map((item) => (
                    <Skeleton key={item} className="h-8 w-full rounded-lg" />
                  ))}
                  <p className="flex items-center gap-2 pt-1 text-xs text-muted-foreground">
                    <Loader2 className="size-3.5 animate-spin" aria-hidden />
                    Reading the note…
                  </p>
                </div>
              ) : (
                <>
                  <p className="text-xs text-muted-foreground">
                    {status === "streaming"
                      ? "Extracting tasks as the response streams in…"
                      : "Suggested " + taskLines.length + " " + taskCountLabel + " from this note."}
                  </p>
                  <ul className="space-y-2" aria-live="polite">
                    {taskLines.map((line, index) => (
                      <li
                        key={String(index) + "-" + line}
                        className="flex items-start gap-2.5 rounded-lg border border-border bg-background/60 px-3 py-2 text-sm"
                      >
                        <CheckCircle2
                          className="mt-0.5 size-4 shrink-0 text-success"
                          aria-hidden
                        />
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          ) : status === "streaming" && !output ? (
            <div className="space-y-2" aria-label="Generating summary">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
              <p className="flex items-center gap-2 pt-1 text-xs text-muted-foreground">
                <Loader2 className="size-3.5 animate-spin" aria-hidden />
                Summarizing…
              </p>
            </div>
          ) : (
            <div className="rounded-lg border border-border bg-background/60 p-4" aria-live="polite">
              <MarkdownPreview content={output} />
              {status === "streaming" && (
                <span className="inline-block h-4 w-1.5 animate-pulse bg-primary align-middle" aria-hidden />
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border p-4">
          {action === "summarize" && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void copyOutput()}
                disabled={!output || status === "streaming"}
                className="gap-1.5"
              >
                <ClipboardCopy className="size-3.5" aria-hidden />
                Copy
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  onInsertSummary(output);
                  onClose();
                }}
                disabled={!output || status === "streaming"}
                className="gap-1.5"
              >
                Insert into note
              </Button>
            </>
          )}
          {action === "tasks" && (
            <Button
              type="button"
              size="sm"
              onClick={() => void addTasks()}
              disabled={
                status === "streaming" ||
                taskLines.length === 0 ||
                addingTasks ||
                tasksAdded
              }
              className="gap-1.5"
            >
              {addingTasks ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden />
              ) : tasksAdded ? (
                <CheckCircle2 className="size-3.5" aria-hidden />
              ) : (
                <ListPlus className="size-3.5" aria-hidden />
              )}
              {tasksAdded
                ? "Tasks added"
                : "Add " + taskLines.length + " " + taskCountLabel}
            </Button>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
