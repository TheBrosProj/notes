import { createRemoteJWKSet, jwtVerify } from "jose";
import { firebaseProjectId } from "./firebase-config";

// Firebase ID tokens are signed by Google's securetoken service. Verify them
// directly with its public JWKS instead of the Admin SDK (which cannot run on Workers).
const jwks = createRemoteJWKSet(
  new URL(
    "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"
  )
);

export interface FirebaseIdTokenPayload {
  sub: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
  auth_time: number;
  iat?: number;
  exp?: number;
}

export async function verifyFirebaseIdToken(
  token: string
): Promise<FirebaseIdTokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, jwks, {
      issuer: `https://securetoken.google.com/${firebaseProjectId}`,
      audience: firebaseProjectId,
      algorithms: ["RS256"],
    });

    const now = Math.floor(Date.now() / 1000);
    if (
      typeof payload.sub !== "string" ||
      payload.sub.length === 0 ||
      payload.sub.length > 128
    ) {
      return null;
    }
    if (typeof payload.auth_time !== "number" || payload.auth_time > now) {
      return null;
    }
    if (typeof payload.iat !== "number" || payload.iat > now) {
      return null;
    }
    if (typeof payload.exp !== "number" || payload.exp <= now) {
      return null;
    }

    return payload as unknown as FirebaseIdTokenPayload;
  } catch {
    return null;
  }
}
