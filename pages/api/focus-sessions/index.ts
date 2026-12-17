import { HttpError, methodNotAllowed, withAuth } from "@/lib/api-auth";
import { focusSessionCreateSchema } from "@/lib/schemas";

export default withAuth(async ({ req, res, prisma, userId }) => {
  if (req.method === "GET") {
    const sessions = await prisma.focusSession.findMany({
      where: { userId },
      orderBy: { completedAt: "desc" },
      take: 40,
      include: { task: { select: { id: true, title: true } } },
    });
    res.status(200).json({ sessions });
    return;
  }

  if (req.method === "POST") {
    const input = focusSessionCreateSchema.parse(req.body);
    let taskId: string | null = null;
    if (input.taskId) {
      const task = await prisma.task.findFirst({
        where: { id: input.taskId, userId },
        select: { id: true },
      });
      if (!task) throw new HttpError(400, "Invalid task");
      taskId = task.id;
    }

    const session = await prisma.focusSession.create({
      data: {
        userId,
        mode: input.mode,
        durationMinutes: input.durationMinutes,
        taskId,
      },
      include: { task: { select: { id: true, title: true } } },
    });
    res.status(201).json({ session });
    return;
  }

  methodNotAllowed(res, ["GET", "POST"]);
});
