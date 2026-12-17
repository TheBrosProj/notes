import { env } from "cloudflare:workers";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client";

/**
 * Create a Prisma client for a single request, backed by the Hyperdrive binding.
 * Hyperdrive query caching is disabled on the Cloudflare Hyperdrive configuration.
 * Call `await prisma.$disconnect()` when the request finishes.
 */
export function getPrisma() {
  const adapter = new PrismaPg({
    connectionString: env.HYPERDRIVE.connectionString,
  });
  return new PrismaClient({ adapter });
}

export interface TokenUser {
  sub: string;
  email?: string;
  name?: string;
}

export async function ensureUser(prisma: PrismaClient, tokenUser: TokenUser) {
  const email = tokenUser.email ?? "";
  const name = tokenUser.name ?? null;
  return prisma.user.upsert({
    where: { id: tokenUser.sub },
    create: { id: tokenUser.sub, email, name },
    update: {
      ...(email ? { email } : {}),
      ...(name ? { name } : {}),
    },
  });
}
