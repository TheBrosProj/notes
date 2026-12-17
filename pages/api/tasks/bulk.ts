import { methodNotAllowed, withAuth } from "@/lib/api-auth";
import { bulkTasksSchema } from "@/lib/schemas";
import { createTaskForUser, nextTaskPosition } from "@/lib/server/tasks";

export default withAuth(async ({ req, res, prisma, userId }) => {
  if (req.method !== "POST") {
    methodNotAllowed(res, ["POST"]);
    return;
  }

  const { tasks: inputs } = bulkTasksSchema.parse(req.body);
  let position = await nextTaskPosition(prisma, userId);
  const tasks = [];
  for (const input of inputs) {
    tasks.push(await createTaskForUser(prisma, userId, input, position));
    position += 1;
  }

  res.status(201).json({ tasks });
});
