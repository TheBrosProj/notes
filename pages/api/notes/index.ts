import { methodNotAllowed, withAuth } from "@/lib/api-auth";
import { noteCreateSchema } from "@/lib/schemas";

export default withAuth(async ({ req, res, prisma, userId }) => {
  if (req.method === "GET") {
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const notes = await prisma.note.findMany({
      where: {
        userId,
        ...(q
          ? {
              OR: [
                { title: { contains: q, mode: "insensitive" as const } },
                { content: { contains: q, mode: "insensitive" as const } },
              ],
            }
          : {}),
      },
      orderBy: [{ pinned: "desc" }, { updatedAt: "desc" }],
    });
    res.status(200).json({ notes });
    return;
  }

  if (req.method === "POST") {
    const input = noteCreateSchema.parse(req.body);
    const note = await prisma.note.create({
      data: {
        userId,
        title: input.title?.trim() || "Untitled note",
        content: input.content ?? "",
        pinned: input.pinned ?? false,
      },
    });
    res.status(201).json({ note });
    return;
  }

  methodNotAllowed(res, ["GET", "POST"]);
});
