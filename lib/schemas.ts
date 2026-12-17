import { z } from "zod";

export const taskPrioritySchema = z.enum(["low", "medium", "high"]);
export type TaskPriority = z.infer<typeof taskPrioritySchema>;

export const timerModeSchema = z.enum(["focus", "short_break", "long_break"]);
export type TimerMode = z.infer<typeof timerModeSchema>;

const isoDateSchema = z
  .string()
  .refine((value) => !Number.isNaN(Date.parse(value)), "Invalid date")
  .transform((value) => new Date(value));

const tagSchema = z.string().trim().min(1).max(30);

export const subtaskSchema = z.object({
  title: z.string().trim().min(1, "Subtask title is required").max(200),
  done: z.boolean().optional().default(false),
});

export const taskCreateSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(300),
  notes: z.string().max(10000).nullable().optional(),
  priority: taskPrioritySchema.optional().default("medium"),
  dueDate: isoDateSchema.nullable().optional(),
  tags: z.array(tagSchema).max(10).optional().default([]),
  projectId: z.string().nullable().optional(),
  projectName: z.string().trim().min(1).max(60).nullable().optional(),
  subtasks: z.array(subtaskSchema).max(50).optional().default([]),
});
export type TaskCreateInput = z.input<typeof taskCreateSchema>;
export type TaskCreateData = z.output<typeof taskCreateSchema>;

export const taskUpdateSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(300).optional(),
  notes: z.string().max(10000).nullable().optional(),
  priority: taskPrioritySchema.optional(),
  dueDate: isoDateSchema.nullable().optional(),
  tags: z.array(tagSchema).max(10).optional(),
  projectId: z.string().nullable().optional(),
  projectName: z.string().trim().min(1).max(60).nullable().optional(),
  completed: z.boolean().optional(),
  subtasks: z.array(subtaskSchema).max(50).optional(),
});
export type TaskUpdateInput = z.input<typeof taskUpdateSchema>;
export type TaskUpdateData = z.output<typeof taskUpdateSchema>;

export const reorderSchema = z.object({
  ids: z.array(z.string().min(1)).max(500),
});

export const bulkTasksSchema = z.object({
  tasks: z.array(taskCreateSchema).min(1).max(25),
});

export const projectCreateSchema = z.object({
  name: z.string().trim().min(1).max(60),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "Invalid color")
    .optional(),
});

export const noteCreateSchema = z.object({
  title: z.string().trim().max(200).optional(),
  content: z.string().max(200000).optional(),
  pinned: z.boolean().optional(),
});

export const noteUpdateSchema = z.object({
  title: z.string().trim().max(200).optional(),
  content: z.string().max(200000).optional(),
  pinned: z.boolean().optional(),
});

export const focusSessionCreateSchema = z.object({
  mode: timerModeSchema,
  durationMinutes: z.number().int().min(1).max(240),
  taskId: z.string().nullable().optional(),
});

export const aiRequestSchema = z.object({
  action: z.enum(["summarize", "tasks"]),
  text: z.string().trim().min(1, "Text is required").max(12000),
});

export const blocklistSchema = z.object({
  blocklist: z.array(z.string().trim().min(1).max(253)).max(500),
});

export const legacyNoteCreateSchema = z.object({
  details: z.string().min(1).max(200000),
  src: z.string().max(2000).nullable().optional(),
});
