import type { NextApiRequest, NextApiResponse } from "next";
import { requireFirebaseUser } from "@/lib/api-auth";
import { getPrisma } from "@/lib/prisma";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const { auth_id } = req.query;
  const user = await requireFirebaseUser(req, res, auth_id as string);
  if (!user) return;

  const prisma = getPrisma();
  try {
    // get todos
    if (req.method === "GET") {
      const todos = await prisma.todos.findMany({
        where: { user_id: user.sub },
      });
      return res.status(200).json(todos);
    }

    // create todo
    if (req.method === "POST") {
      const { details, state } = req.body ?? {};
      if (typeof details !== "string") {
        return res.status(400).json({ error: "details is required" });
      }
      const newTodo = await prisma.todos.create({
        data: {
          user_id: user.sub,
          details,
          state: typeof state === "string" ? state : null,
        },
      });
      return res.status(201).json(newTodo);
    }

    // delete todo
    if (req.method === "DELETE") {
      const { todo_id } = req.body ?? {};
      const todoId = parseInt(String(todo_id), 10);
      if (Number.isNaN(todoId)) {
        return res.status(400).json({ error: "todo_id is required" });
      }
      const result = await prisma.todos.deleteMany({
        where: { id: todoId, user_id: user.sub },
      });
      if (result.count === 0) {
        return res.status(404).json({ error: "Todo not found" });
      }
      return res.status(204).end();
    }

    // update todo state
    if (req.method === "PUT") {
      const { todo_id, state } = req.body ?? {};
      const todoId = parseInt(String(todo_id), 10);
      if (Number.isNaN(todoId) || typeof state !== "string") {
        return res.status(400).json({ error: "todo_id and state are required" });
      }
      const result = await prisma.todos.updateMany({
        where: { id: todoId, user_id: user.sub },
        data: { state },
      });
      if (result.count === 0) {
        return res.status(404).json({ error: "Todo not found" });
      }
      const updatedTodo = await prisma.todos.findFirst({
        where: { id: todoId, user_id: user.sub },
      });
      return res.status(200).json(updatedTodo);
    }

    return res.status(405).end();
  } catch (error) {
    console.error("Error handling todos", error);
    return res.status(500).end();
  } finally {
    await prisma.$disconnect().catch(() => {});
  }
}
