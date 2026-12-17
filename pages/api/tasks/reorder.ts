import { HttpError, methodNotAllowed, withAuth } from "@/lib/api-auth";
import { reorderSchema } from "@/lib/schemas";

export default withAuth(async ({ req, res, prisma, userId }) => {
  if (req.method !== "POST") {
    methodNotAllowed(res, ["POST"]);
    return;
  }

  const { ids } = reorderSchema.parse(req.body);
  const uniqueIds = [...new Set(ids)];
  if (uniqueIds.length !== ids.length) {
    throw new HttpError(400, "Duplicate task ids");
  }
  if (uniqueIds.length === 0) {
    res.status(200).json({ ok: true });
    return;
  }

  const owned = await prisma.task.findMany({
    where: { id: { in: uniqueIds }, userId },
    select: { id: true },
  });
  if (owned.length !== uniqueIds.length) {
    throw new HttpError(404, "One or more tasks were not found");
  }

  await prisma.$transaction(
    uniqueIds.map((id, index) =>
      prisma.task.updateMany({
        where: { id, userId },
        data: { position: index },
      })
    )
  );

  res.status(200).json({ ok: true });
});
