import { env } from "cloudflare:workers";
import type { NextApiRequest, NextApiResponse } from "next";
import { ZodError } from "zod";
import {
  verifyFirebaseIdToken,
  type FirebaseIdTokenPayload,
} from "./firebase-verify";
import { ensureUser, getPrisma } from "./prisma";
import type { PrismaClient } from "./generated/prisma/client";

export const E2E_MOCK_TOKEN = "e2e-mock-token";

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function getBearerToken(req: NextApiRequest): string | null {
  const header = req.headers.authorization;
  if (!header) return null;
  const [scheme, token] = header.split(" ");
  if (scheme !== "Bearer" || !token) return null;
  return token;
}

function e2eMockEnabled(): boolean {
  const bindings = env as unknown as Record<string, unknown>;
  return bindings.E2E_MOCK_AUTH === "1";
}

function mockTokenPayload(): FirebaseIdTokenPayload {
  const now = Math.floor(Date.now() / 1000);
  return {
    sub: "e2e-user",
    email: "e2e@example.com",
    name: "Alex Rivera",
    auth_time: now,
    iat: now,
    exp: now + 3600,
  };
}

/** Verifies the Firebase ID token in the Authorization header, or sends 401. */
export async function authenticate(
  req: NextApiRequest,
  res: NextApiResponse
): Promise<FirebaseIdTokenPayload | null> {
  const token = getBearerToken(req);
  if (!token) {
    res.status(401).json({ error: "Unauthorized" });
    return null;
  }
  if (token === E2E_MOCK_TOKEN && e2eMockEnabled()) {
    return mockTokenPayload();
  }
  const user = await verifyFirebaseIdToken(token);
  if (!user) {
    res.status(401).json({ error: "Unauthorized" });
    return null;
  }
  return user;
}

export function methodNotAllowed(res: NextApiResponse, allowed: string[]) {
  res.setHeader("Allow", allowed.join(", "));
  return res.status(405).json({ error: "Method not allowed" });
}

export interface ApiContext {
  req: NextApiRequest;
  res: NextApiResponse;
  user: FirebaseIdTokenPayload;
  userId: string;
  prisma: PrismaClient;
  dbUser: Awaited<ReturnType<typeof ensureUser>>;
}

type ApiHandler = (ctx: ApiContext) => Promise<void> | void;

/**
 * Wraps an API route: verifies the Firebase ID token, ensures the user row
 * exists, handles zod validation errors, and disconnects Prisma afterwards.
 */
export function withAuth(handler: ApiHandler) {
  return async function apiHandler(req: NextApiRequest, res: NextApiResponse) {
    const user = await authenticate(req, res);
    if (!user) return;

    const prisma = getPrisma();
    try {
      const dbUser = await ensureUser(prisma, {
        sub: user.sub,
        email: user.email,
        name: user.name,
      });
      await handler({ req, res, user, userId: user.sub, prisma, dbUser });
    } catch (error) {
      if (error instanceof HttpError) {
        res.status(error.status).json({ error: error.message });
        return;
      }
      if (error instanceof ZodError) {
        res.status(400).json({
          error: "Invalid input",
          issues: error.issues.map((issue) => ({
            path: issue.path.join("."),
            message: issue.message,
          })),
        });
        return;
      }
      console.error("API error:", error);
      if (!res.headersSent) {
        res.status(500).json({ error: "Internal server error" });
      } else if (!res.writableEnded) {
        res.end();
      }
    } finally {
      await prisma.$disconnect().catch(() => {});
    }
  };
}
