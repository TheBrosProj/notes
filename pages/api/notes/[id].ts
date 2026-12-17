import { HttpError, methodNotAllowed, withAuth } from "@/lib/api-auth";
import { noteUpdateSchema } from "@/lib/schemas";

export default withAuth(async ({ req, res, prisma, userId }) => {
  const id = typeof req.query.id === "string" ? req.query.id : "";
  if (!id) {
    res.status(400).json({ error: "Note id is required" });
    return;
  }

  if (req.method === "GET") {
    const note = await prisma.note.findFirst({ where: { id, userId } });
    if (!note) throw new HttpError(404, "Note not found");
    res.status(200).json({ note });
    return;
  }

  if (req.method === "PATCH") {
    const input = noteUpdateSchema.parse(req.body);
    const existing = await prisma.note.findFirst({ where: { id, userId } });
    if (!existing) throw new HttpError(404, "Note not found");

    const note = await prisma.note.update({
      where: { id: existing.id },
      data: {
        ...(input.title !== undefined
          ? { title: input.title.trim() || "Untitled note" }
          : {}),
        ...(input.content !== undefined ? { content: input.content } : {}),
        ...(input.pinned !== undefined ? { pinned: input.pinned } : {}),
      },
    });
    res.status(200).json({ note });
    return;
  }

  if (req.method === "DELETE") {
    const result = await prisma.note.deleteMany({ where: { id, userId } });
    if (result.count === 0) throw new HttpError(404, "Note not found");
    res.status(204).end();
    return;
  }

  methodNotAllowed(res, ["GET", "PATCH", "DELETE"]);
});
