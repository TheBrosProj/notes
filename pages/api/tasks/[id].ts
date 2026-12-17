import type { Prisma } from "@/lib/generated/prisma/client";
import { HttpError, methodNotAllowed, withAuth } from "@/lib/api-auth";
import { taskUpdateSchema } from "@/lib/schemas";
import { resolveProjectId, taskInclude } from "@/lib/server/tasks";

export default withAuth(async ({ req, res, prisma, userId }) => {
  const id = typeof req.query.id === "string" ? req.query.id : "";
  if (!id) {
    res.status(400).json({ error: "Task id is required" });
    return;
  }

  if (req.method === "PATCH") {
    const input = taskUpdateSchema.parse(req.body);
    const existing = await prisma.task.findFirst({ where: { id, userId } });
    if (!existing) {
      throw new HttpError(404, "Task not found");
    }

    const data: Prisma.TaskUpdateInput = {};
    if (input.title !== undefined) data.title = input.title;
    if (input.notes !== undefined) data.notes = input.notes;
    if (input.priority !== undefined) data.priority = input.priority;
    if (input.dueDate !== undefined) data.dueDate = input.dueDate;
    if (input.tags !== undefined) data.tags = input.tags;
    if (input.completed !== undefined) {
      data.completedAt = input.completed ? new Date() : null;
    }
    if (input.projectId !== undefined || input.projectName !== undefined) {
      const projectId = await resolveProjectId(
        prisma,
        userId,
        input.projectName,
        input.projectId
      );
      data.project = projectId
        ? { connect: { id: projectId } }
        : { disconnect: true };
    }
    if (input.subtasks !== undefined) {
      data.subtasks = {
        deleteMany: {},
        create: input.subtasks.map((subtask, index) => ({
          title: subtask.title,
          done: subtask.done,
          position: index,
        })),
      };
    }

    const task = await prisma.task.update({
      where: { id: existing.id },
      data,
      include: taskInclude,
    });
    res.status(200).json({ task });
    return;
  }

  if (req.method === "DELETE") {
    const result = await prisma.task.deleteMany({ where: { id, userId } });
    if (result.count === 0) {
      throw new HttpError(404, "Task not found");
    }
    res.status(204).end();
    return;
  }

  methodNotAllowed(res, ["PATCH", "DELETE"]);
});
