import type { User } from "firebase/auth";

// Explicit test-only auth path, enabled only when the app is built with
// NEXT_PUBLIC_E2E_MOCK_AUTH=1 and the Worker is built with E2E_MOCK_AUTH=1.
export const MOCK_AUTH_ENABLED = process.env.NEXT_PUBLIC_E2E_MOCK_AUTH === "1";
export const MOCK_AUTH_TOKEN = "e2e-mock-token";
export const MOCK_USER_ID = "e2e-user";
export const MOCK_USER_EMAIL = "e2e@example.com";
export const MOCK_USER_NAME = "Alex Rivera";

export const mockUser = {
  uid: MOCK_USER_ID,
  email: MOCK_USER_EMAIL,
  displayName: MOCK_USER_NAME,
  emailVerified: true,
  isAnonymous: false,
  providerData: [],
  metadata: {},
  refreshToken: "",
  tenantId: null,
  phoneNumber: null,
  photoURL: null,
  providerId: "firebase",
  getIdToken: async () => MOCK_AUTH_TOKEN,
  getIdTokenResult: async () => ({}),
  reload: async () => {},
  delete: async () => {},
  toJSON: () => ({}),
} as unknown as User;
