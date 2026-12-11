import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);

// Standard member Google sign-in provider (profile & email only)
const memberProvider = new GoogleAuthProvider();
memberProvider.setCustomParameters({ prompt: 'select_account' });

// Admin Google provider with Drive & Sheets scopes
const adminProvider = new GoogleAuthProvider();
adminProvider.addScope('https://www.googleapis.com/auth/spreadsheets');
adminProvider.addScope('https://www.googleapis.com/auth/drive.file');

let isSigningIn = false;
let pendingMemberSignIn: Promise<User> | null = null;
let pendingAdminSignIn: Promise<{ user: User; accessToken: string } | null> | null = null;
let cachedAccessToken: string | null = sessionStorage.getItem('google_sheets_token');

export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken || '');
    } else if (!isSigningIn) {
      cachedAccessToken = null;
      sessionStorage.removeItem('google_sheets_token');
      if (onAuthFailure) onAuthFailure();
    }
  });
};

export const memberGoogleSignIn = async (): Promise<User> => {
  if (pendingMemberSignIn) {
    return pendingMemberSignIn;
  }
  pendingMemberSignIn = (async () => {
    try {
      isSigningIn = true;
      const result = await signInWithPopup(auth, memberProvider);
      return result.user;
    } finally {
      isSigningIn = false;
      pendingMemberSignIn = null;
    }
  })();
  return pendingMemberSignIn;
};

export const googleSignIn = async (): Promise<{ user: User; accessToken: string } | null> => {
  if (pendingAdminSignIn) {
    return pendingAdminSignIn;
  }
  pendingAdminSignIn = (async () => {
    try {
      isSigningIn = true;
      const result = await signInWithPopup(auth, adminProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (credential?.accessToken) {
        cachedAccessToken = credential.accessToken;
        sessionStorage.setItem('google_sheets_token', cachedAccessToken);
      }
      return { user: result.user, accessToken: cachedAccessToken || '' };
    } finally {
      isSigningIn = false;
      pendingAdminSignIn = null;
    }
  })();
  return pendingAdminSignIn;
};

export const getAccessToken = async (): Promise<string | null> => {
  if (!cachedAccessToken) {
    cachedAccessToken = sessionStorage.getItem('google_sheets_token');
  }
  return cachedAccessToken;
};

export const logout = async () => {
  await auth.signOut();
  cachedAccessToken = null;
  sessionStorage.removeItem('google_sheets_token');
};
