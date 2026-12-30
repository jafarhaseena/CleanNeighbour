import { useEffect } from 'react';
import {
  auth,
  getCurrentIdToken,
  logOut,
  onAuthStateChanged,
  signInWithGoogle,
} from './lib/firebase.ts';

declare global {
  interface Window {
    CNAuthBridge?: {
      signInWithGoogle: () => Promise<{ uid: string; email: string; name: string }>;
      logOut: () => Promise<void>;
      getIdToken: (forceRefresh?: boolean) => Promise<string | null>;
      getUser: () => Promise<{ uid: string; email: string; name: string } | null>;
    };
  }
}

export default function App() {
  useEffect(() => {
    window.CNAuthBridge = {
      signInWithGoogle: async () => {
        const cred = await signInWithGoogle();
        return {
          uid: cred.user.uid,
          email: cred.user.email ?? '',
          name: cred.user.displayName ?? '',
        };
      },
      logOut: async () => {
        await logOut();
      },
      getIdToken: (forceRefresh = false) => getCurrentIdToken(forceRefresh),
      getUser: async () => {
        await auth.authStateReady();
        const u = auth.currentUser;
        if (!u) return null;
        return {
          uid: u.uid,
          email: u.email ?? '',
          name: u.displayName ?? '',
        };
      },
    };

    const unsubscribe = onAuthStateChanged(auth, () => {
      // Keep Firebase auth state hydrated in parent shell
    });

    return () => {
      unsubscribe();
      delete window.CNAuthBridge;
    };
  }, []);

  return (
    <iframe
      src="/CleanNeighbour/index.html"
      title="CleanNeighbour — Community Waste Collection Website"
      className="h-screen w-screen border-0 block"
    />
  );
}
