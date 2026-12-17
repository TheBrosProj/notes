import type { NextApiRequest, NextApiResponse } from "next";
import { requireFirebaseUser } from "@/lib/api-auth";
import { getPrisma } from "@/lib/prisma";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const { auth_id } = req.query;
  const user = await requireFirebaseUser(req, res, auth_id as string);
  if (!user) return;

  const prisma = getPrisma();
  try {
    // get notes
    if (req.method === "GET") {
      const notes = await prisma.notes.findMany({
        where: { user_id: user.sub },
      });
      return res.status(200).json(notes);
    }

    // add new note
    if (req.method === "POST") {
      const { details, src } = req.body ?? {};
      if (typeof details !== "string") {
        return res.status(400).json({ error: "details is required" });
      }
      const newNote = await prisma.notes.create({
        data: {
          user_id: user.sub,
          details,
          src: typeof src === "string" ? src : null,
        },
      });
      return res.status(201).json(newNote);
    }

    // update note
    if (req.method === "PUT") {
      const { note_id, details, src } = req.body ?? {};
      const noteId = parseInt(String(note_id), 10);
      if (Number.isNaN(noteId) || typeof details !== "string") {
        return res.status(400).json({ error: "note_id and details are required" });
      }
      const result = await prisma.notes.updateMany({
        where: { id: noteId, user_id: user.sub },
        data: { details, src: typeof src === "string" ? src : null },
      });
      if (result.count === 0) {
        return res.status(404).json({ error: "Note not found" });
      }
      const updatedNote = await prisma.notes.findFirst({
        where: { id: noteId, user_id: user.sub },
      });
      return res.status(200).json(updatedNote);
    }

    // delete note
    if (req.method === "DELETE") {
      const { note_id } = req.body ?? {};
      const noteId = parseInt(String(note_id), 10);
      if (Number.isNaN(noteId)) {
        return res.status(400).json({ error: "note_id is required" });
      }
      const result = await prisma.notes.deleteMany({
        where: { id: noteId, user_id: user.sub },
      });
      if (result.count === 0) {
        return res.status(404).json({ error: "Note not found" });
      }
      return res.status(204).end();
    }

    return res.status(405).end();
  } catch (error) {
    console.error("Error handling notes", error);
    return res.status(500).end();
  } finally {
    await prisma.$disconnect().catch(() => {});
  }
}
