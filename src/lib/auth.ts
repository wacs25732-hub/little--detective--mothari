import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
const FIRESTORE_DATABASE_ID =
  (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId ||
  'ai-studio-822bc1fc-8829-4095-8096-9109e2a2b61f';
export const db = getFirestore(app, FIRESTORE_DATABASE_ID);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/gmail.send',
] as const;

// Standard member Google sign-in provider (profile & email only)
const memberProvider = new GoogleAuthProvider();
memberProvider.setCustomParameters({ prompt: 'select_account' });

// Admin Google provider with Drive, Sheets & Gmail Send scopes
const adminProvider = new GoogleAuthProvider();
adminProvider.addScope('https://www.googleapis.com/auth/spreadsheets');
adminProvider.addScope('https://www.googleapis.com/auth/drive.file');
adminProvider.addScope('https://www.googleapis.com/auth/gmail.send');

// Dedicated Gmail notifications provider (least-privilege send-only scope)
const gmailProvider = new GoogleAuthProvider();
gmailProvider.addScope('https://www.googleapis.com/auth/gmail.send');
gmailProvider.setCustomParameters({ prompt: 'select_account' });

let isSigningIn = false;
let pendingMemberSignIn: Promise<User> | null = null;
let pendingAdminSignIn: Promise<{ user: User; accessToken: string } | null> | null = null;
let pendingGmailConnect: Promise<{ user: User; accessToken: string; email: string }> | null = null;

// Cache Workspace OAuth access tokens strictly in memory (cleared on sign-out)
let cachedAccessToken: string | null = null;
let cachedGmailToken: string | null = null;
let cachedGmailEmail: string | null = null;

export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken || '');
    } else if (!isSigningIn) {
      cachedAccessToken = null;
      cachedGmailToken = null;
      cachedGmailEmail = null;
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
        cachedGmailToken = credential.accessToken;
        cachedGmailEmail = result.user.email || cachedGmailEmail;
      }
      return { user: result.user, accessToken: cachedAccessToken || '' };
    } finally {
      isSigningIn = false;
      pendingAdminSignIn = null;
    }
  })();
  return pendingAdminSignIn;
};

export const connectGmailAlerts = async (): Promise<{
  user: User;
  accessToken: string;
  email: string;
}> => {
  if (pendingGmailConnect) {
    return pendingGmailConnect;
  }
  pendingGmailConnect = (async () => {
    try {
      isSigningIn = true;
      const result = await signInWithPopup(auth, gmailProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (!credential?.accessToken) {
        throw new Error('Failed to get Gmail access token from Google Sign-In');
      }
      cachedGmailToken = credential.accessToken;
      cachedGmailEmail = result.user.email || '';
      return {
        user: result.user,
        accessToken: credential.accessToken,
        email: result.user.email || '',
      };
    } finally {
      isSigningIn = false;
      pendingGmailConnect = null;
    }
  })();
  return pendingGmailConnect;
};

export const getAccessToken = async (): Promise<string | null> => {
  return cachedAccessToken;
};

export const getGmailAccessToken = (): { token: string | null; email: string | null } => {
  return { token: cachedGmailToken, email: cachedGmailEmail };
};

export const disconnectGmailAlerts = () => {
  cachedGmailToken = null;
  cachedGmailEmail = null;
};

export const logout = async () => {
  await auth.signOut();
  cachedAccessToken = null;
  cachedGmailToken = null;
  cachedGmailEmail = null;
};
