import type { NextApiRequest, NextApiResponse } from "next";
import { requireFirebaseUser } from "@/lib/api-auth";
import { createUser, getPrisma } from "@/lib/prisma";

// create user entry in database from the verified Firebase ID token
const createUserHandler = async (req: NextApiRequest, res: NextApiResponse) => {
  const tokenUser = await requireFirebaseUser(req, res);
  if (!tokenUser) return;

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  if (!tokenUser.email) {
    return res.status(400).json({ error: "Token has no email" });
  }

  const prisma = getPrisma();
  try {
    const user = await createUser(prisma, tokenUser.email, tokenUser.sub);
    return res.status(201).json(user);
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === "P2002") {
      return res.status(409).json({ error: "User already exists" });
    }
    console.error("Error creating user:", error);
    return res.status(500).json({ error: "Error creating user" });
  } finally {
    await prisma.$disconnect().catch(() => {});
  }
};

export default createUserHandler;
