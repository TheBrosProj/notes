import { env } from "cloudflare:workers";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client";

/**
 * Create a Prisma client for a single request, backed by the Hyperdrive binding.
 * Call `await prisma.$disconnect()` when the request finishes.
 */
export function getPrisma() {
  const adapter = new PrismaPg({
    connectionString: env.HYPERDRIVE.connectionString,
  });
  return new PrismaClient({ adapter });
}

export const createUser = async (
  prisma: PrismaClient,
  email: string,
  uid: string
) => {
  try {
    const user = await prisma.users.create({
      data: {
        user_id: uid,
        email: email,
        last_online: new Date(),
        blocklist: [],
      },
    });
    return user;
  } catch (error) {
    console.error("Error creating user:", error);
    throw error;
  }
};
