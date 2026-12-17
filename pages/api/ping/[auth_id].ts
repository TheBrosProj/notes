import type { NextApiRequest, NextApiResponse } from "next";
import { requireFirebaseUser } from "@/lib/api-auth";
import { getPrisma } from "@/lib/prisma";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const { auth_id } = req.query;
  const user = await requireFirebaseUser(req, res, auth_id as string);
  if (!user) return;

  if (req.method !== "GET") {
    return res.status(405).end();
  }

  const prisma = getPrisma();
  try {
    const user_data = await prisma.users.update({
      where: { user_id: user.sub },
      data: { last_online: new Date() },
    });
    return res.status(200).json(user_data);
  } catch (error) {
    console.error("Error updating time", error);
    return res.status(500).end();
  } finally {
    await prisma.$disconnect().catch(() => {});
  }
}
