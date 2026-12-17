import type { NextApiRequest, NextApiResponse } from "next";
import { requireFirebaseUser } from "@/lib/api-auth";
import { getPrisma } from "@/lib/prisma";

const handler = async (req: NextApiRequest, res: NextApiResponse) => {
  const { auth_id } = req.query;
  const user = await requireFirebaseUser(req, res, auth_id as string);
  if (!user) return;

  const prisma = getPrisma();
  try {
    if (req.method === "GET") {
      const dbUser = await prisma.users.findUnique({
        where: { user_id: user.sub },
      });
      if (!dbUser) {
        return res.status(404).json({ error: "User not found" });
      }
      return res.status(200).json(dbUser.blocklist);
    }

    if (req.method === "PUT") {
      const blocklist = req.body?.blocklist;
      if (!Array.isArray(blocklist) || !blocklist.every((item) => typeof item === "string")) {
        return res.status(400).json({ error: "blocklist must be an array of strings" });
      }
      const updatedUser = await prisma.users.update({
        where: { user_id: user.sub },
        data: { blocklist },
      });
      return res.status(200).json(updatedUser);
    }

    if (req.method === "DELETE") {
      const { item } = req.body ?? {};
      if (typeof item !== "string") {
        return res.status(400).json({ error: "item is required" });
      }
      const dbUser = await prisma.users.findUnique({
        where: { user_id: user.sub },
      });
      if (!dbUser) {
        return res.status(404).json({ error: "User not found" });
      }
      const updatedBlocklist = dbUser.blocklist.filter((entry) => entry !== item);
      const updatedUser = await prisma.users.update({
        where: { user_id: user.sub },
        data: { blocklist: updatedBlocklist },
      });
      return res.status(200).json(updatedUser);
    }

    return res.status(405).json({ error: "Method not allowed" });
  } catch (error) {
    console.error("Error handling blocklist", error);
    return res.status(500).json({ error: "Internal server error" });
  } finally {
    await prisma.$disconnect().catch(() => {});
  }
};

export default handler;
