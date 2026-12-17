import { auth } from "@/lib/firebase";
import { MOCK_AUTH_ENABLED, MOCK_AUTH_TOKEN } from "@/lib/client/mock-auth";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.name = "ApiError";
  }
}

export interface Project {
  id: string;
  name: string;
  color: string;
  createdAt: string;
}

export interface Subtask {
  id: string;
  title: string;
  done: boolean;
  position: number;
}

export type TaskPriority = "low" | "medium" | "high";

export interface Task {
  id: string;
  userId: string;
  projectId: string | null;
  title: string;
  notes: string | null;
  priority: TaskPriority;
  tags: string[];
  dueDate: string | null;
  completedAt: string | null;
  position: number;
  createdAt: string;
  updatedAt: string;
  subtasks: Subtask[];
  project: Project | null;
}

export interface Note {
  id: string;
  userId: string;
  title: string;
  content: string;
  source: string | null;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export type TimerMode = "focus" | "short_break" | "long_break";

export interface FocusSession {
  id: string;
  userId: string;
  taskId: string | null;
  mode: TimerMode;
  durationMinutes: number;
  completedAt: string;
  task: { id: string; title: string } | null;
}

export async function getAuthToken(): Promise<string | null> {
  if (MOCK_AUTH_ENABLED) return MOCK_AUTH_TOKEN;
  const user = auth.currentUser;
  if (!user) return null;
  try {
    return await user.getIdToken();
  } catch {
    return null;
  }
}

export async function apiFetch<T>(
  input: string,
  init: RequestInit = {}
): Promise<T> {
  const token = await getAuthToken();
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(input, { ...init, headers });
  if (!response.ok) {
    let message = response.statusText || "Request failed";
    try {
      const data = (await response.json()) as {
        error?: string;
        issues?: { message: string }[];
      };
      if (data.error) message = data.error;
      if (data.issues?.length) {
        message = `${message}: ${data.issues.map((issue) => issue.message).join(", ")}`;
      }
    } catch {
      // keep status text
    }
    throw new ApiError(response.status, message);
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export async function streamAi(
  body: { action: "summarize" | "tasks"; text: string },
  onToken: (token: string) => void,
  signal?: AbortSignal
): Promise<string> {
  const token = await getAuthToken();
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch("/api/ai", {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal,
  });

  if (!response.ok) {
    let message = response.statusText || "Request failed";
    try {
      const data = (await response.json()) as { error?: string };
      if (data.error) message = data.error;
    } catch {
      // keep status text
    }
    throw new ApiError(response.status, message);
  }

  if (!response.body) {
    const text = await response.text();
    onToken(text);
    return text;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let full = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    const chunk = decoder.decode(value, { stream: true });
    if (chunk) {
      full += chunk;
      onToken(chunk);
    }
  }
  const tail = decoder.decode();
  if (tail) {
    full += tail;
    onToken(tail);
  }
  return full;
}

export function formatApiError(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "Something went wrong";
}
