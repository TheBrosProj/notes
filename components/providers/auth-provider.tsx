import { signOut as firebaseSignOut, onAuthStateChanged, type User } from "firebase/auth";
import { useQueryClient } from "@tanstack/react-query";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { auth } from "@/lib/firebase";
import {
  MOCK_AUTH_ENABLED,
  MOCK_USER_ID,
  mockUser,
} from "@/lib/client/mock-auth";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const queryClient = useQueryClient();
  const previousUid = useRef<string | null>(null);

  useEffect(() => {
    if (MOCK_AUTH_ENABLED) {
      previousUid.current = MOCK_USER_ID;
      setUser(mockUser);
      setLoading(false);
      return;
    }
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      const nextUid = nextUser?.uid ?? null;
      if (previousUid.current !== nextUid) {
        queryClient.clear();
        previousUid.current = nextUid;
      }
      setUser(nextUser);
      setLoading(false);
    });
    return unsubscribe;
  }, [queryClient]);

  const signOut = useCallback(async () => {
    if (MOCK_AUTH_ENABLED) {
      setUser(null);
      queryClient.clear();
      return;
    }
    await firebaseSignOut(auth);
    queryClient.clear();
  }, [queryClient]);

  const value = useMemo(
    () => ({ user, loading, signOut }),
    [user, loading, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}
