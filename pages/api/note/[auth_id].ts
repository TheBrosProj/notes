import { HttpError, methodNotAllowed, withAuth } from "@/lib/api-auth";
import { legacyNoteCreateSchema } from "@/lib/schemas";

// Compatibility endpoint for TheBrosProj/extension ("Send to Notes").
export default withAuth(async ({ req, res, prisma, userId }) => {
  const authId = typeof req.query.auth_id === "string" ? req.query.auth_id : "";
  if (authId !== userId) {
    throw new HttpError(403, "Forbidden");
  }

  if (req.method === "POST") {
    const { details, src } = legacyNoteCreateSchema.parse(req.body);
    const firstLine = details.split("\n")[0]?.trim() ?? "";
    const title = firstLine ? firstLine.slice(0, 80) : "Note from extension";
    const note = await prisma.note.create({
      data: { userId, title, content: details, source: src ?? null },
    });
    res.status(201).json({ note });
    return;
  }

  if (req.method === "GET") {
    const notes = await prisma.note.findMany({
      where: { userId },
      orderBy: { updatedAt: "desc" },
    });
    res.status(200).json(
      notes.map((note) => ({
        id: note.id,
        details: note.content,
        src: note.source,
      }))
    );
    return;
  }

  methodNotAllowed(res, ["GET", "POST"]);
});
