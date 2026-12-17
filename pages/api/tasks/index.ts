import { methodNotAllowed, withAuth } from "@/lib/api-auth";
import { taskCreateSchema } from "@/lib/schemas";
import { createTaskForUser, nextTaskPosition, taskInclude } from "@/lib/server/tasks";

export default withAuth(async ({ req, res, prisma, userId }) => {
  if (req.method === "GET") {
    const [tasks, projects] = await Promise.all([
      prisma.task.findMany({
        where: { userId },
        include: taskInclude,
        orderBy: [{ position: "asc" }, { createdAt: "desc" }],
      }),
      prisma.project.findMany({
        where: { userId },
        orderBy: { name: "asc" },
      }),
    ]);
    res.status(200).json({ tasks, projects });
    return;
  }

  if (req.method === "POST") {
    const input = taskCreateSchema.parse(req.body);
    const position = await nextTaskPosition(prisma, userId);
    const task = await createTaskForUser(prisma, userId, input, position);
    res.status(201).json({ task });
    return;
  }

  methodNotAllowed(res, ["GET", "POST"]);
});
