import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
export const auth = getAuth(app);

const DRIVE_READONLY_SCOPE = 'https://www.googleapis.com/auth/drive.readonly';

const provider = new GoogleAuthProvider();
provider.addScope(DRIVE_READONLY_SCOPE);
provider.setCustomParameters({
  prompt: 'select_account consent',
  include_granted_scopes: 'true',
});

let isSigningIn = false;
// Access token is strictly cached in memory only — never persisted to localStorage or sessionStorage.
let cachedAccessToken: string | null = null;

async function verifyDriveScope(accessToken: string): Promise<boolean> {
  try {
    const res = await fetch(
      `https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=${encodeURIComponent(accessToken)}`
    );
    if (!res.ok) return true; // Defer to Drive API if tokeninfo cannot be reached
    const data = (await res.json()) as { scope?: string };
    if (!data.scope) return false;
    const scopes = data.scope.split(/\s+/);
    return (
      scopes.includes(DRIVE_READONLY_SCOPE) ||
      scopes.includes('https://www.googleapis.com/auth/drive')
    );
  } catch {
    return true;
  }
}

export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.();
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.();
    }
  });
};

export const googleSignIn = async (): Promise<{ user: User; accessToken: string }> => {
  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Google Drive access token was not returned. Please grant Drive read permission and try again.');
    }
    const hasDriveScope = await verifyDriveScope(credential.accessToken);
    if (!hasDriveScope) {
      cachedAccessToken = null;
      await auth.signOut();
      throw new Error(
        'Google Drive read permission was not granted. Click "Sign in with Google" again and make sure to check the box for Google Drive access.'
      );
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
};

export const getAccessToken = (): string | null => cachedAccessToken;

export const clearAccessToken = (): void => {
  cachedAccessToken = null;
};

export const logout = async (): Promise<void> => {
  await auth.signOut();
  cachedAccessToken = null;
};
