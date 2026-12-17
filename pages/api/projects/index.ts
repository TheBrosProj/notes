import { methodNotAllowed, withAuth } from "@/lib/api-auth";
import { projectCreateSchema } from "@/lib/schemas";
import { projectColorForName } from "@/lib/server/tasks";

export default withAuth(async ({ req, res, prisma, userId }) => {
  if (req.method !== "POST") {
    methodNotAllowed(res, ["POST"]);
    return;
  }

  const { name, color } = projectCreateSchema.parse(req.body);
  const existing = await prisma.project.findFirst({
    where: { userId, name: { equals: name, mode: "insensitive" } },
  });
  if (existing) {
    res.status(200).json({ project: existing });
    return;
  }

  const project = await prisma.project.create({
    data: { userId, name, color: color ?? projectColorForName(name) },
  });
  res.status(201).json({ project });
});
