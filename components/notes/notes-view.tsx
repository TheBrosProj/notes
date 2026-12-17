import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  FilePlus2,
  FileText,
  Loader2,
  Pin,
  Search,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useRouter } from "next/router";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/components/providers/auth-provider";
import { NoteEditor, NoteEditorSkeleton } from "@/components/notes/note-editor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  apiFetch,
  formatApiError,
  type Note,
} from "@/lib/client/api";
import { cn } from "@/lib/utils";

export function formatRelativeTime(iso: string): string {
  const date = new Date(iso);
  const diff = Date.now() - date.getTime();
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (diff < minute) return "Just now";
  if (diff < hour) return Math.floor(diff / minute) + "m ago";
  if (diff < day) return Math.floor(diff / hour) + "h ago";
  if (diff < 7 * day) return Math.floor(diff / day) + "d ago";
  return date.toLocaleDateString([], { month: "short", day: "numeric" });
}

function noteSnippet(content: string): string {
  const plain = content
    .replace(/[#>*_`[\]()-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return plain || "No content yet";
}

export function NotesView() {
  const { user } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const reducedMotion = useReducedMotion();
  const [search, setSearch] = useState("");

  const selectedId =
    typeof router.query.note === "string" ? router.query.note : null;

  const selectNote = (id: string | null) => {
    void router.replace(
      { pathname: "/notes", query: id ? { note: id } : {} },
      undefined,
      { shallow: true }
    );
  };

  const notesQuery = useQuery({
    queryKey: ["notes"],
    queryFn: () => apiFetch<{ notes: Note[] }>("/api/notes"),
    enabled: Boolean(user),
  });

  const createNote = useMutation({
    mutationFn: () =>
      apiFetch<{ note: Note }>("/api/notes", {
        method: "POST",
        body: JSON.stringify({ title: "Untitled note", content: "" }),
      }),
    onSuccess: ({ note }) => {
      queryClient.setQueryData<{ notes: Note[] }>(["notes"], (previous) => ({
        notes: [note, ...(previous?.notes ?? []).filter((item) => item.id !== note.id)],
      }));
      selectNote(note.id);
    },
    onError: (error) => toast.error(formatApiError(error)),
  });

  const notes = useMemo(() => notesQuery.data?.notes ?? [], [notesQuery.data?.notes]);
  const selectedNote = selectedId
    ? notes.find((note) => note.id === selectedId) ?? null
    : null;

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return notes;
    return notes.filter(
      (note) =>
        note.title.toLowerCase().includes(query) ||
        note.content.toLowerCase().includes(query)
    );
  }, [notes, search]);

  const pinnedNotes = filtered.filter((note) => note.pinned);
  const otherNotes = filtered.filter((note) => !note.pinned);
  const reveal = reducedMotion
    ? {}
    : { initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 } };

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <header className="mb-5 flex flex-col gap-1">
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-[-0.02em]">Notes</h1>
        <p className="text-sm text-muted-foreground">
          Markdown notes that save themselves. Search, pin, summarize, or turn them into tasks.
        </p>
      </header>

      <motion.div
        {...reveal}
        transition={{ duration: 0.22, ease: "easeOut" }}
        className="flex min-h-[70dvh] overflow-hidden rounded-xl border border-border bg-card shadow-sm"
      >
        <aside
          className={cn(
            "flex w-full shrink-0 flex-col border-r border-border md:w-80 lg:w-96",
            selectedId && "hidden md:flex"
          )}
        >
          <div className="space-y-2.5 border-b border-border p-3">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
                  aria-hidden
                />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search notes…"
                  aria-label="Search notes"
                  className="h-9 pl-8 text-sm"
                />
              </div>
              <Button
                type="button"
                size="sm"
                className="h-9 gap-1.5 shrink-0"
                onClick={() => createNote.mutate()}
                disabled={createNote.isPending}
              >
                {createNote.isPending ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                ) : (
                  <FilePlus2 className="size-4" aria-hidden />
                )}
                New
              </Button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto">
            {notesQuery.isLoading ? (
              <div className="space-y-2 p-3" aria-label="Loading notes">
                {[0, 1, 2, 3].map((item) => (
                  <div key={item} className="space-y-2 rounded-lg p-2">
                    <Skeleton className="h-4 w-2/3" />
                    <Skeleton className="h-3 w-full" />
                  </div>
                ))}
              </div>
            ) : notesQuery.isError ? (
              <div role="alert" className="m-3 space-y-3 rounded-lg border border-destructive/30 bg-destructive/8 p-4 text-sm">
                <div>
                  <p className="font-medium">Couldn&apos;t load notes</p>
                  <p className="text-muted-foreground">
                    {formatApiError(notesQuery.error)}
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void notesQuery.refetch()}
                >
                  Retry
                </Button>
              </div>
            ) : notes.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-3 px-6 py-12 text-center">
                <span className="grid size-12 place-items-center rounded-2xl bg-muted text-muted-foreground">
                  <FileText className="size-5" aria-hidden />
                </span>
                <div className="space-y-1">
                  <p className="font-medium">No notes yet</p>
                  <p className="text-sm text-muted-foreground">
                    Capture a thought, a meeting, or a plan.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => createNote.mutate()}
                  disabled={createNote.isPending}
                >
                  <FilePlus2 className="size-4" aria-hidden />
                  Write your first note
                </Button>
              </div>
            ) : filtered.length === 0 ? (
              <div className="px-6 py-12 text-center text-sm text-muted-foreground">
                No notes match “{search.trim()}”.
              </div>
            ) : (
              <div className="p-2">
                {pinnedNotes.length > 0 && (
                  <div className="mb-2">
                    <p className="px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Pinned
                    </p>
                    <ul className="space-y-0.5">
                      {pinnedNotes.map((note) => (
                        <NoteListItem
                          key={note.id}
                          note={note}
                          selected={note.id === selectedId}
                          onSelect={() => selectNote(note.id)}
                        />
                      ))}
                    </ul>
                  </div>
                )}
                {otherNotes.length > 0 && (
                  <div>
                    {pinnedNotes.length > 0 && (
                      <p className="px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Notes
                      </p>
                    )}
                    <ul className="space-y-0.5">
                      {otherNotes.map((note) => (
                        <NoteListItem
                          key={note.id}
                          note={note}
                          selected={note.id === selectedId}
                          onSelect={() => selectNote(note.id)}
                        />
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>

        <section
          className={cn(
            "min-w-0 flex-1 flex-col",
            selectedId ? "flex" : "hidden md:flex"
          )}
          aria-label="Note editor"
        >
          {selectedId ? (
            notesQuery.isLoading ? (
              <NoteEditorSkeleton />
            ) : selectedNote ? (
              <NoteEditor
                key={selectedNote.id}
                note={selectedNote}
                onBack={() => selectNote(null)}
                onDeleted={() => selectNote(null)}
              />
            ) : notesQuery.isError ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
                <p className="text-sm text-muted-foreground">
                  Couldn&apos;t load this note.
                </p>
                <Button type="button" variant="outline" size="sm" onClick={() => selectNote(null)}>
                  Back to notes
                </Button>
              </div>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
                <FileText className="size-8 text-muted-foreground/50" aria-hidden />
                <p className="font-medium">Note not found</p>
                <p className="text-sm text-muted-foreground">
                  It may have been deleted.
                </p>
                <Button type="button" variant="outline" size="sm" onClick={() => selectNote(null)}>
                  Back to notes
                </Button>
              </div>
            )
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-10 text-center">
              <span className="grid size-14 place-items-center rounded-2xl bg-muted text-muted-foreground">
                <FileText className="size-6" aria-hidden />
              </span>
              <div className="max-w-xs space-y-1">
                <p className="font-medium">Select a note to start reading</p>
                <p className="text-sm text-muted-foreground">
                  Or create a new one. Everything autosaves as you type.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => createNote.mutate()}
                disabled={createNote.isPending}
              >
                <FilePlus2 className="size-4" aria-hidden />
                New note
              </Button>
            </div>
          )}
        </section>
      </motion.div>
    </div>
  );
}

function NoteListItem({
  note,
  selected,
  onSelect,
}: {
  note: Note;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        aria-current={selected ? "true" : undefined}
        className={cn(
          "w-full rounded-lg px-2.5 py-2.5 text-left transition-colors",
          selected
            ? "bg-accent text-accent-foreground"
            : "hover:bg-accent/60"
        )}
      >
        <span className="flex items-center gap-1.5">
          {note.pinned && <Pin className="size-3 shrink-0 text-primary" aria-hidden />}
          <span className="min-w-0 flex-1 truncate text-sm font-medium">
            {note.title || "Untitled note"}
          </span>
          <span className="shrink-0 text-[11px] text-muted-foreground">
            {formatRelativeTime(note.updatedAt)}
          </span>
        </span>
        <span className="mt-1 block truncate text-xs text-muted-foreground">
          {noteSnippet(note.content)}
        </span>
      </button>
    </li>
  );
}
