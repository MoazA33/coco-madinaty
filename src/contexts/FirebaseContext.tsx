import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  getFirebaseAuth,
  getGoogleProvider,
  ensureBootstrappedAdminProfile,
  firebaseProjectId,
  isAuthReady,
} from '../firebase';

interface FirebaseContextValue {
  authUser: User | null;
  authReady: boolean;
  isFirebaseAdmin: boolean;
  projectId: string;
  signInWithGoogle: () => Promise<User | null>;
  signOutFirebase: () => Promise<void>;
  isConfigured: boolean;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

export function FirebaseProvider({ children }: { children: ReactNode }) {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [configured, setConfigured] = useState(false);

  useEffect(() => {
    const authInstance = getFirebaseAuth();
    if (!authInstance || !isAuthReady()) {
      setAuthReady(true);
      setConfigured(false);
      return;
    }
    setConfigured(true);
    const unsubscribe = onAuthStateChanged(authInstance, (user) => {
      setAuthUser(user);
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  const signInWithGoogle = useCallback(async () => {
    const provider = getGoogleProvider();
    const authInstance = getFirebaseAuth();
    if (!provider || !authInstance) return null;
    const result = await signInWithPopup(authInstance, provider);
    if (result.user) {
      await ensureBootstrappedAdminProfile().catch(() => undefined);
    }
    return result.user;
  }, []);

  const signOutFirebase = useCallback(async () => {
    const authInstance = getFirebaseAuth();
    if (!authInstance) return;
    await signOut(authInstance);
  }, []);

  const isFirebaseAdmin = Boolean(
    authUser?.emailVerified &&
      authUser.email?.toLowerCase() === 'drmona1877@gmail.com'
  );

  return (
    <FirebaseContext.Provider
      value={{
        authUser,
        authReady,
        isFirebaseAdmin,
        projectId: firebaseProjectId,
        signInWithGoogle,
        signOutFirebase,
        isConfigured: configured,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
}

export function useFirebase() {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase must be used inside FirebaseProvider');
  }
  return ctx;
}
