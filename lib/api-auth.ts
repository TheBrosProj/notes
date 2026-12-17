import type { NextApiRequest, NextApiResponse } from "next";
import {
  verifyFirebaseIdToken,
  type FirebaseIdTokenPayload,
} from "./firebase-verify";

export function getBearerToken(req: NextApiRequest): string | null {
  const header = req.headers.authorization;
  if (!header) return null;
  const [scheme, token] = header.split(" ");
  if (scheme !== "Bearer" || !token) return null;
  return token;
}

/**
 * Verifies the Firebase ID token in the Authorization header.
 * Returns the verified token payload, or sends a 401/403 response and returns null.
 */
export async function requireFirebaseUser(
  req: NextApiRequest,
  res: NextApiResponse,
  authId?: string
): Promise<FirebaseIdTokenPayload | null> {
  const token = getBearerToken(req);
  if (!token) {
    res.status(401).json({ error: "Unauthorized" });
    return null;
  }

  const user = await verifyFirebaseIdToken(token);
  if (!user) {
    res.status(401).json({ error: "Unauthorized" });
    return null;
  }

  if (authId !== undefined && user.sub !== authId) {
    res.status(403).json({ error: "Forbidden" });
    return null;
  }

  return user;
}
