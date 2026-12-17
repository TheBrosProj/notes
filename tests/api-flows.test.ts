import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetDb } from "./fake-db";

const openaiMock = vi.hoisted(() => ({
  chunks: ["Hello ", "world"] as string[],
  fail: false,
}));

vi.mock("openai", () => {
  class OpenAI {
    chat = {
      completions: {
        create: async () => {
          if (openaiMock.fail) throw new Error("upstream unavailable");
          const chunks = openaiMock.chunks;
          return (async function* () {
            for (const token of chunks) {
              yield { choices: [{ delta: { content: token } }] };
            }
          })();
        },
      },
    };
  }
  return { default: OpenAI };
});

vi.mock("@/lib/firebase-verify", () => ({
  verifyFirebaseIdToken: async (token: string) => {
    const now = Math.floor(Date.now() / 1000);
    if (token === "alice-token") {
      return {
        sub: "alice",
        email: "alice@example.com",
        name: "Alice",
        auth_time: now,
        iat: now,
        exp: now + 3600,
      };
    }
    if (token === "bob-token") {
      return {
        sub: "bob",
        email: "bob@example.com",
        name: "Bob",
        auth_time: now,
        iat: now,
        exp: now + 3600,
      };
    }
    return null;
  },
}));

vi.mock("@/lib/prisma", async () => {
  const db = await import("./fake-db");
  return {
    getPrisma: () => db.fakePrisma,
    ensureUser: db.ensureUser,
  };
});

import tasksIndex from "@/pages/api/tasks";
import taskById from "@/pages/api/tasks/[id]";
import reorderRoute from "@/pages/api/tasks/reorder";
import bulkRoute from "@/pages/api/tasks/bulk";
import notesIndex from "@/pages/api/notes";
import noteById from "@/pages/api/notes/[id]";
import focusSessions from "@/pages/api/focus-sessions";
import aiRoute from "@/pages/api/ai";
import blocklistRoute from "@/pages/api/blocklist/[auth_id]";
import legacyNoteRoute from "@/pages/api/note/[auth_id]";

interface CallOptions {
  method?: string;
  token?: string;
  query?: Record<string, string>;
  body?: unknown;
}

function createRes() {
  const res: any = {
    statusCode: 200,
    headers: {} as Record<string, string>,
    body: undefined as unknown,
    writes: [] as string[],
    headersSent: false,
    writableEnded: false,
    setHeader(name: string, value: string) {
      res.headers[name.toLowerCase()] = value;
    },
    status(code: number) {
      res.statusCode = code;
      return res;
    },
    json(payload: unknown) {
      res.body = payload;
      res.headersSent = true;
      res.writableEnded = true;
      return res;
    },
    write(chunk: string) {
      res.writes.push(chunk);
      res.headersSent = true;
      return true;
    },
    end() {
      res.headersSent = true;
      res.writableEnded = true;
      return res;
    },
  };
  return res;
}

async function call(
  handler: any,
  { method = "GET", token, query = {}, body = {} }: CallOptions = {}
) {
  const req: any = {
    method,
    query,
    body,
    headers: token ? { authorization: "Bearer " + token } : {},
  };
  const res = createRes();
  await handler(req, res);
  return res;
}

const auth = (token = "alice-token") => ({ token });

beforeEach(() => {
  resetDb();
  openaiMock.chunks = ["Hello ", "world"];
  openaiMock.fail = false;
  const testEnv = env as Record<string, any>;
  delete testEnv.E2E_MOCK_AUTH;
  testEnv.OPENAI_API_KEY = "test-key";
  testEnv.AI_RATE_LIMITER = { limit: async () => ({ success: true }) };
});

describe("auth", () => {
  it("rejects missing and invalid tokens with 401", async () => {
    const missing = await call(tasksIndex);
    expect(missing.statusCode).toBe(401);
    expect(missing.body).toEqual({ error: "Unauthorized" });

    const invalid = await call(tasksIndex, auth("invalid-token"));
    expect(invalid.statusCode).toBe(401);
  });

  it("rejects unsupported methods with 405", async () => {
    const res = await call(tasksIndex, { method: "PUT", ...auth() });
    expect(res.statusCode).toBe(405);
    expect(res.body).toEqual({ error: "Method not allowed" });
  });
});

describe("tasks flows", () => {
  it("creates, lists, updates, reorders, and deletes tasks scoped to the verified user", async () => {
    const created = await call(tasksIndex, {
      method: "POST",
      ...auth(),
      body: {
        title: "Pay rent",
        priority: "high",
        dueDate: new Date(Date.now() + 86_400_000).toISOString(),
        projectName: "Work",
        tags: ["errand"],
        subtasks: [{ title: "Transfer funds", done: false }],
      },
    });
    expect(created.statusCode).toBe(201);
    const task = created.body.task;
    expect(task.title).toBe("Pay rent");
    expect(task.priority).toBe("high");
    expect(task.project.name).toBe("Work");
    expect(task.tags).toEqual(["errand"]);
    expect(task.subtasks).toHaveLength(1);

    const second = await call(tasksIndex, {
      method: "POST",
      ...auth(),
      body: { title: "Second task", projectName: "Work" },
    });
    expect(second.statusCode).toBe(201);
    const secondTask = second.body.task;
    expect(secondTask.project.id).toBe(task.project.id);

    const aliceList = await call(tasksIndex, auth());
    expect(aliceList.statusCode).toBe(200);
    expect(aliceList.body.tasks).toHaveLength(2);
    expect(aliceList.body.projects).toHaveLength(1);

    const bobList = await call(tasksIndex, auth("bob-token"));
    expect(bobList.body.tasks).toHaveLength(0);

    const bobUpdate = await call(taskById, {
      method: "PATCH",
      token: "bob-token",
      query: { id: task.id },
      body: { title: "Hijacked" },
    });
    expect(bobUpdate.statusCode).toBe(404);

    const updated = await call(taskById, {
      method: "PATCH",
      ...auth(),
      query: { id: task.id },
      body: {
        completed: true,
        subtasks: [{ title: "Transfer funds", done: true }],
      },
    });
    expect(updated.statusCode).toBe(200);
    expect(updated.body.task.completedAt).toBeTruthy();
    expect(updated.body.task.subtasks[0].done).toBe(true);

    const reordered = await call(reorderRoute, {
      method: "POST",
      ...auth(),
      body: { ids: [secondTask.id, task.id] },
    });
    expect(reordered.statusCode).toBe(200);

    const listAfterReorder = await call(tasksIndex, auth());
    expect(listAfterReorder.body.tasks[0].id).toBe(secondTask.id);

    const deleted = await call(taskById, {
      method: "DELETE",
      ...auth(),
      query: { id: task.id },
    });
    expect(deleted.statusCode).toBe(204);

    const afterDelete = await call(tasksIndex, auth());
    expect(afterDelete.body.tasks).toHaveLength(1);
  });

  it("validates input and supports bulk task creation", async () => {
    const bad = await call(tasksIndex, {
      method: "POST",
      ...auth(),
      body: { title: "   " },
    });
    expect(bad.statusCode).toBe(400);

    const bulk = await call(bulkRoute, {
      method: "POST",
      ...auth(),
      body: {
        tasks: [
          { title: "Draft outline", priority: "high" },
          { title: "Send email", projectName: "Inbox zero" },
        ],
      },
    });
    expect(bulk.statusCode).toBe(201);
    expect(bulk.body.tasks).toHaveLength(2);
    expect(bulk.body.tasks[1].project.name).toBe("Inbox zero");
  });
});

describe("notes flows", () => {
  it("creates, autosaves, searches, pins, and deletes notes", async () => {
    const created = await call(notesIndex, {
      method: "POST",
      ...auth(),
      body: { title: "Meeting notes", content: "Discuss roadmap" },
    });
    expect(created.statusCode).toBe(201);
    const noteId = created.body.note.id;

    const saved = await call(noteById, {
      method: "PATCH",
      ...auth(),
      query: { id: noteId },
      body: { content: "Discuss roadmap and pricing needle", pinned: true },
    });
    expect(saved.statusCode).toBe(200);
    expect(saved.body.note.pinned).toBe(true);

    const search = await call(notesIndex, {
      ...auth(),
      query: { q: "needle" },
    });
    expect(search.statusCode).toBe(200);
    expect(search.body.notes).toHaveLength(1);
    expect(search.body.notes[0].id).toBe(noteId);

    const otherUser = await call(notesIndex, auth("bob-token"));
    expect(otherUser.body.notes).toHaveLength(0);

    const bobDelete = await call(noteById, {
      method: "DELETE",
      token: "bob-token",
      query: { id: noteId },
    });
    expect(bobDelete.statusCode).toBe(404);

    const deleted = await call(noteById, {
      method: "DELETE",
      ...auth(),
      query: { id: noteId },
    });
    expect(deleted.statusCode).toBe(204);
  });
});

describe("focus sessions and blocklist", () => {
  it("logs focus sessions and scopes history to the user", async () => {
    const createdTask = await call(tasksIndex, {
      method: "POST",
      ...auth(),
      body: { title: "Write report" },
    });
    const taskId = createdTask.body.task.id;

    const logged = await call(focusSessions, {
      method: "POST",
      ...auth(),
      body: { mode: "focus", durationMinutes: 25, taskId },
    });
    expect(logged.statusCode).toBe(201);
    expect(logged.body.session.task.title).toBe("Write report");

    const history = await call(focusSessions, auth());
    expect(history.body.sessions).toHaveLength(1);
    const bobHistory = await call(focusSessions, auth("bob-token"));
    expect(bobHistory.body.sessions).toHaveLength(0);

    const invalid = await call(focusSessions, {
      method: "POST",
      ...auth(),
      body: { mode: "focus", durationMinutes: 0 },
    });
    expect(invalid.statusCode).toBe(400);
  });

  it("keeps the blocklist API for the extension with auth and normalization", async () => {
    const empty = await call(blocklistRoute, {
      ...auth(),
      query: { auth_id: "alice" },
    });
    expect(empty.statusCode).toBe(200);
    expect(empty.body).toEqual([]);

    const updated = await call(blocklistRoute, {
      method: "PUT",
      ...auth(),
      query: { auth_id: "alice" },
      body: { blocklist: ["https://www.Example.com/path", "example.com"] },
    });
    expect(updated.statusCode).toBe(200);
    expect(updated.body).toEqual(["example.com"]);

    const forbidden = await call(blocklistRoute, {
      ...auth(),
      query: { auth_id: "bob" },
    });
    expect(forbidden.statusCode).toBe(403);

    const badDomain = await call(blocklistRoute, {
      method: "PUT",
      ...auth(),
      query: { auth_id: "alice" },
      body: { blocklist: ["not a domain!"] },
    });
    expect(badDomain.statusCode).toBe(400);

    const removed = await call(blocklistRoute, {
      method: "DELETE",
      ...auth(),
      query: { auth_id: "alice" },
      body: { item: "example.com" },
    });
    expect(removed.statusCode).toBe(200);
    expect(removed.body).toEqual([]);
  });

  it("accepts extension note capture with the verified user", async () => {
    const res = await call(legacyNoteRoute, {
      method: "POST",
      ...auth(),
      query: { auth_id: "alice" },
      body: { details: "Captured from extension\nMore", src: "https://example.com" },
    });
    expect(res.statusCode).toBe(201);
    expect(res.body.note.title).toBe("Captured from extension");
    expect(res.body.note.source).toBe("https://example.com");

    const mismatch = await call(legacyNoteRoute, {
      method: "POST",
      ...auth(),
      query: { auth_id: "bob" },
      body: { details: "Nope" },
    });
    expect(mismatch.statusCode).toBe(403);
  });
});

describe("AI route", () => {
  it("requires auth and validates input", async () => {
    const unauth = await call(aiRoute, {
      method: "POST",
      body: { action: "summarize", text: "hello" },
    });
    expect(unauth.statusCode).toBe(401);

    const invalid = await call(aiRoute, {
      method: "POST",
      ...auth(),
      body: { action: "summarize", text: " " },
    });
    expect(invalid.statusCode).toBe(400);
  });

  it("enforces the Workers rate limit per user", async () => {
    let keySeen = "";
    (env as Record<string, any>).AI_RATE_LIMITER = {
      limit: async ({ key }: { key: string }) => {
        keySeen = key;
        return { success: false };
      },
    };
    const res = await call(aiRoute, {
      method: "POST",
      ...auth(),
      body: { action: "summarize", text: "Some note text" },
    });
    expect(res.statusCode).toBe(429);
    expect(res.headers["retry-after"]).toBe("60");
    expect(res.body.error).toMatch(/rate limit/i);
    expect(keySeen).toBe("alice");
  });

  it("streams summary chunks from OpenAI", async () => {
    const res = await call(aiRoute, {
      method: "POST",
      ...auth(),
      body: { action: "summarize", text: "Lots of note content" },
    });
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toContain("text/plain");
    expect(res.writes.join("")).toBe("Hello world");
    expect(res.writableEnded).toBe(true);
  });

  it("returns a clean 502 when OpenAI fails", async () => {
    openaiMock.fail = true;
    const res = await call(aiRoute, {
      method: "POST",
      ...auth(),
      body: { action: "tasks", text: "Some note content" },
    });
    expect(res.statusCode).toBe(502);
    expect(res.body.error).toMatch(/unavailable/i);
  });
});
