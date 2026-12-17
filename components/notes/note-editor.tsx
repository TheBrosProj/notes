import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Bold,
  CheckSquare,
  Code2,
  Eye,
  Heading2,
  Italic,
  Link2,
  List,
  ListPlus,
  Loader2,
  PenLine,
  Pin,
  PinOff,
  Quote,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { AiPanel, type AiAction } from "@/components/notes/ai-panel";
import { MarkdownPreview } from "@/components/notes/markdown-preview";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  apiFetch,
  formatApiError,
  type Note,
} from "@/lib/client/api";
import { cn } from "@/lib/utils";

type FormatAction =
  | "bold"
  | "italic"
  | "heading"
  | "list"
  | "checklist"
  | "quote"
  | "code"
  | "link";

const FORMAT_BUTTONS: {
  action: FormatAction;
  label: string;
  icon: typeof Bold;
}[] = [
  { action: "bold", label: "Bold", icon: Bold },
  { action: "italic", label: "Italic", icon: Italic },
  { action: "heading", label: "Heading", icon: Heading2 },
  { action: "list", label: "Bulleted list", icon: List },
  { action: "checklist", label: "Task list", icon: CheckSquare },
  { action: "quote", label: "Quote", icon: Quote },
  { action: "code", label: "Inline code", icon: Code2 },
  { action: "link", label: "Link", icon: Link2 },
];

interface NoteEditorProps {
  note: Note;
  onBack: () => void;
  onDeleted: (id: string) => void;
}

interface NotePayload {
  title: string;
  content: string;
  pinned: boolean;
}

export function NoteEditor({ note, onBack, onDeleted }: NoteEditorProps) {
  const queryClient = useQueryClient();
  const noteId = note.id;
  const [title, setTitle] = useState(note.title);
  const [content, setContent] = useState(note.content);
  const [pinned, setPinned] = useState(note.pinned);
  const [mode, setMode] = useState<"write" | "preview">("write");
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [aiAction, setAiAction] = useState<AiAction | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const saveTimerRef = useRef<number | null>(null);

  const lastSavedRef = useRef<NotePayload>({
    title: note.title,
    content: note.content,
    pinned: note.pinned,
  });
  const latestRef = useRef<NotePayload>({
    title: note.title,
    content: note.content,
    pinned: note.pinned,
  });

  const currentPayload: NotePayload = useMemo(
    () => ({
      title: title.trim() || "Untitled note",
      content,
      pinned,
    }),
    [title, content, pinned]
  );

  useEffect(() => {
    latestRef.current = currentPayload;
  }, [currentPayload]);

  const saveNow = useCallback(
    async (payload: NotePayload) => {
      setSaveStatus("saving");
      setSaveError(null);
      try {
        const { note: saved } = await apiFetch<{ note: Note }>(
          "/api/notes/" + noteId,
          {
            method: "PATCH",
            body: JSON.stringify(payload),
          }
        );
        lastSavedRef.current = payload;
        queryClient.setQueryData<{ notes: Note[] }>(["notes"], (previous) =>
          previous
            ? {
                notes: previous.notes.map((item) =>
                  item.id === saved.id ? saved : item
                ),
              }
            : previous
        );
        setSaveStatus("saved");
      } catch (err) {
        setSaveError(formatApiError(err));
        setSaveStatus("error");
      }
    },
    [noteId, queryClient]
  );

  // Debounced autosave.
  useEffect(() => {
    const saved = lastSavedRef.current;
    if (
      currentPayload.title === saved.title &&
      currentPayload.content === saved.content &&
      currentPayload.pinned === saved.pinned
    ) {
      return;
    }
    setSaveStatus("saving");
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      void saveNow(currentPayload);
    }, 800);
    return () => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [currentPayload, saveNow]);

  // Flush any unsaved edits when leaving the note.
  useEffect(() => {
    return () => {
      const payload = latestRef.current;
      const saved = lastSavedRef.current;
      if (
        payload.title !== saved.title ||
        payload.content !== saved.content ||
        payload.pinned !== saved.pinned
      ) {
        void apiFetch("/api/notes/" + noteId, {
          method: "PATCH",
          body: JSON.stringify(payload),
        })
          .then(() => queryClient.invalidateQueries({ queryKey: ["notes"] }))
          .catch(() => {});
      }
    };
  }, [noteId, queryClient]);

  function wrapSelection(before: string, after: string, placeholder: string) {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const start = textarea.selectionStart ?? content.length;
    const end = textarea.selectionEnd ?? content.length;
    const selected = content.slice(start, end) || placeholder;
    const next = content.slice(0, start) + before + selected + after + content.slice(end);
    setContent(next);
    const cursorStart = start + before.length;
    const cursorEnd = cursorStart + selected.length;
    window.requestAnimationFrame(() => {
      textarea.focus();
      textarea.setSelectionRange(cursorStart, cursorEnd);
    });
  }

  function prefixLines(prefix: string) {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const start = textarea.selectionStart ?? content.length;
    const end = textarea.selectionEnd ?? content.length;
    const lineStart = content.lastIndexOf("\n", start - 1) + 1;
    const lineEndIndex = content.indexOf("\n", end);
    const lineEnd = lineEndIndex === -1 ? content.length : lineEndIndex;
    const block = content.slice(lineStart, lineEnd) || "List item";
    const already = block
      .split("\n")
      .every((line) => line.trimStart().startsWith(prefix.trim()));
    const nextBlock = block
      .split("\n")
      .map((line) =>
        already ? line.replace(prefix, "") : prefix + line.replace(/^\s+/, "")
      )
      .join("\n");
    const next = content.slice(0, lineStart) + nextBlock + content.slice(lineEnd);
    setContent(next);
    window.requestAnimationFrame(() => {
      textarea.focus();
      textarea.setSelectionRange(lineStart, lineStart + nextBlock.length);
    });
  }

  function runFormat(action: FormatAction) {
    switch (action) {
      case "bold":
        wrapSelection("**", "**", "bold text");
        break;
      case "italic":
        wrapSelection("*", "*", "italic text");
        break;
      case "heading":
        prefixLines("## ");
        break;
      case "list":
        prefixLines("- ");
        break;
      case "checklist":
        prefixLines("- [ ] ");
        break;
      case "quote":
        prefixLines("> ");
        break;
      case "code":
        wrapSelection("`", "`", "code");
        break;
      case "link":
        wrapSelection("[", "](https://)", "link text");
        break;
    }
  }

  function startAi(action: AiAction) {
    if (!content.trim()) {
      toast.error("Add some content to the note first.");
      return;
    }
    setAiAction(action);
  }

  function insertSummary(summary: string) {
    setContent((previous) =>
      previous.trim()
        ? previous.trimEnd() + "\n\n---\n\n### Summary\n\n" + summary.trim()
        : "### Summary\n\n" + summary.trim()
    );
    setMode("write");
  }

  async function handleDelete() {
    setDeleting(true);
    try {
      await apiFetch<void>("/api/notes/" + noteId, { method: "DELETE" });
      lastSavedRef.current = latestRef.current;
      queryClient.setQueryData<{ notes: Note[] }>(["notes"], (previous) =>
        previous
          ? { notes: previous.notes.filter((item) => item.id !== noteId) }
          : previous
      );
      toast.success("Note deleted");
      onDeleted(noteId);
    } catch (err) {
      toast.error(formatApiError(err));
    } finally {
      setDeleting(false);
    }
  }

  const words = content.trim() ? content.trim().split(/\s+/).length : 0;
  const aiText = (title.trim() ? "# " + title.trim() + "\n\n" : "") + content;

  return (
    <div className="flex h-full min-h-[70dvh] min-w-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2.5 sm:px-4">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="md:hidden"
          onClick={onBack}
          aria-label="Back to notes list"
        >
          <ArrowLeft className="size-4" aria-hidden />
        </Button>

        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Untitled note"
          aria-label="Note title"
          className="min-w-0 flex-1 bg-transparent text-base font-semibold tracking-tight outline-none placeholder:text-muted-foreground"
          maxLength={200}
        />

        <div
          className="flex items-center gap-1 text-xs text-muted-foreground"
          aria-live="polite"
        >
          {saveStatus === "saving" && (
            <>
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
              <span className="hidden sm:inline">Saving…</span>
            </>
          )}
          {saveStatus === "saved" && <span>Saved</span>}
          {saveStatus === "error" && (
            <button
              type="button"
              onClick={() => void saveNow(latestRef.current)}
              className="text-destructive underline underline-offset-2"
              title={saveError ?? undefined}
            >
              Save failed · retry
            </button>
          )}
        </div>

        <div className="flex items-center gap-0.5">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => setPinned((value) => !value)}
            aria-label={pinned ? "Unpin note" : "Pin note"}
            aria-pressed={pinned}
            title={pinned ? "Unpin note" : "Pin note"}
          >
            {pinned ? (
              <PinOff className="size-4" aria-hidden />
            ) : (
              <Pin className="size-4" aria-hidden />
            )}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => startAi("summarize")}
            className="gap-1.5 px-2 text-xs"
            title="Summarize note with AI"
          >
            <Sparkles className="size-3.5" aria-hidden />
            <span className="hidden lg:inline">Summarize</span>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => startAi("tasks")}
            className="gap-1.5 px-2 text-xs"
            title="Turn note into tasks"
          >
            <ListPlus className="size-3.5" aria-hidden />
            <span className="hidden lg:inline">To tasks</span>
          </Button>
          {confirmDelete ? (
            <div className="ml-1 flex items-center gap-1">
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => void handleDelete()}
                disabled={deleting}
              >
                {deleting && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
                Confirm
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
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
              size="icon-sm"
              onClick={() => setConfirmDelete(true)}
              aria-label="Delete note"
              title="Delete note"
              className="text-muted-foreground hover:text-destructive"
            >
              <Trash2 className="size-4" aria-hidden />
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/30 px-3 py-1.5 sm:px-4">
        <div
          role="tablist"
          aria-label="Editor mode"
          className="flex items-center gap-1 rounded-md bg-muted p-0.5"
        >
          {(
            [
              { value: "write", label: "Write", icon: PenLine },
              { value: "preview", label: "Preview", icon: Eye },
            ] as const
          ).map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={mode === value}
              onClick={() => setMode(value)}
              className={cn(
                "inline-flex min-h-7 items-center gap-1.5 rounded px-2.5 text-xs font-medium transition-colors",
                mode === value
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Icon className="size-3.5" aria-hidden />
              {label}
            </button>
          ))}
        </div>

        {mode === "write" && (
          <div
            className="flex flex-wrap items-center gap-0.5"
            role="toolbar"
            aria-label="Markdown formatting"
          >
            {FORMAT_BUTTONS.map(({ label, icon: Icon, action }) => (
              <Button
                key={label}
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => runFormat(action)}
                aria-label={label}
                title={label}
                className="size-7 text-muted-foreground hover:text-foreground"
              >
                <Icon className="size-3.5" aria-hidden />
              </Button>
            ))}
          </div>
        )}

        <span className="ml-auto text-[11px] tabular-nums text-muted-foreground">
          {words} {words === 1 ? "word" : "words"}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto">
        {mode === "write" ? (
          <Textarea
            ref={textareaRef}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
                e.preventDefault();
                void saveNow(latestRef.current);
              }
            }}
            placeholder="Write in markdown… Use the toolbar for quick formatting."
            aria-label="Note content"
            className="min-h-[50dvh] w-full resize-none rounded-none border-0 bg-transparent px-4 py-4 font-mono text-sm leading-relaxed shadow-none focus-visible:ring-0 sm:px-6"
          />
        ) : (
          <div className="px-4 py-5 sm:px-6">
            <MarkdownPreview content={content} />
          </div>
        )}
      </div>

      <AiPanel
        action={aiAction}
        text={aiText.slice(0, 12000)}
        onClose={() => setAiAction(null)}
        onInsertSummary={insertSummary}
      />
    </div>
  );
}

export function NoteEditorSkeleton() {
  return (
    <div className="flex-1 space-y-4 p-4 sm:p-6" aria-label="Loading note">
      <Skeleton className="h-6 w-1/2" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-11/12" />
      <Skeleton className="h-4 w-4/5" />
    </div>
  );
}
