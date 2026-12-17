import type { PrismaClient } from "@/lib/generated/prisma/client";
import { HttpError } from "@/lib/api-auth";
import type { TaskCreateData } from "@/lib/schemas";

export const taskInclude = {
  subtasks: { orderBy: { position: "asc" as const } },
  project: true,
} as const;

const PROJECT_COLORS = [
  "#dc2626",
  "#ea580c",
  "#d97706",
  "#059669",
  "#0891b2",
  "#2563eb",
  "#7c3aed",
  "#db2777",
];

export function projectColorForName(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return PROJECT_COLORS[hash % PROJECT_COLORS.length] ?? PROJECT_COLORS[0]!;
}

export async function resolveProjectId(
  prisma: PrismaClient,
  userId: string,
  projectName?: string | null,
  projectId?: string | null
): Promise<string | null> {
  if (projectId) {
    const project = await prisma.project.findFirst({
      where: { id: projectId, userId },
      select: { id: true },
    });
    if (!project) throw new HttpError(400, "Invalid project");
    return project.id;
  }

  if (!projectName) return null;
  const name = projectName.trim();
  if (!name) return null;

  const existing = await prisma.project.findFirst({
    where: { userId, name: { equals: name, mode: "insensitive" } },
    select: { id: true },
  });
  if (existing) return existing.id;

  try {
    const created = await prisma.project.create({
      data: { userId, name, color: projectColorForName(name) },
      select: { id: true },
    });
    return created.id;
  } catch {
    const raced = await prisma.project.findFirst({
      where: { userId, name: { equals: name, mode: "insensitive" } },
      select: { id: true },
    });
    return raced?.id ?? null;
  }
}

export async function nextTaskPosition(
  prisma: PrismaClient,
  userId: string
): Promise<number> {
  const result = await prisma.task.aggregate({
    where: { userId },
    _max: { position: true },
  });
  return (result._max.position ?? 0) + 1;
}

export async function createTaskForUser(
  prisma: PrismaClient,
  userId: string,
  input: TaskCreateData,
  position: number
) {
  const projectId = await resolveProjectId(
    prisma,
    userId,
    input.projectName,
    input.projectId
  );

  return prisma.task.create({
    data: {
      userId,
      projectId,
      title: input.title,
      notes: input.notes ?? null,
      priority: input.priority,
      tags: input.tags,
      dueDate: input.dueDate ?? null,
      position,
      subtasks: {
        create: input.subtasks.map((subtask, index) => ({
          title: subtask.title,
          done: subtask.done,
          position: index,
        })),
      },
    },
    include: taskInclude,
  });
}
