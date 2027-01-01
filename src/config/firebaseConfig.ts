import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, type Auth } from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import rawAppletConfig from '../../firebase-applet-config.json';

/**
 * ============================================================================
 * FIREBASE CONFIGURATION FOR ABMS - PAID VERSION
 * ============================================================================
 * Option A (Default in AI Studio):
 *   Reads from /firebase-applet-config.json automatically provisioned here.
 *
 * Option B (Standalone / Self-Hosted / Capacitor APK):
 *   Paste your own Firebase Web App config values inside MANUAL_FIREBASE_CONFIG
 *   below (replace empty strings) OR set VITE_FIREBASE_* environment variables.
 *   If neither is configured, ABMS automatically uses localStorage with the
 *   exact same schema so the entire software works offline/locally too.
 * ============================================================================
 */
export const MANUAL_FIREBASE_CONFIG = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
  firestoreDatabaseId: import.meta.env.VITE_FIREBASE_DATABASE_ID || '',
};

const activeConfig = MANUAL_FIREBASE_CONFIG.apiKey
  ? MANUAL_FIREBASE_CONFIG
  : rawAppletConfig;

export const isFirebaseConfigured = Boolean(
  activeConfig &&
    activeConfig.apiKey &&
    activeConfig.projectId &&
    activeConfig.appId &&
    !activeConfig.projectId.includes('remixed-project-id'),
);

let app: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;
let googleProviderInstance: GoogleAuthProvider | null = null;

if (isFirebaseConfigured) {
  try {
    app = initializeApp({
      apiKey: activeConfig.apiKey,
      authDomain: activeConfig.authDomain,
      projectId: activeConfig.projectId,
      storageBucket: activeConfig.storageBucket,
      messagingSenderId: activeConfig.messagingSenderId,
      appId: activeConfig.appId,
    });
    authInstance = getAuth(app);
    const firestoreDbId =
      'firestoreDatabaseId' in activeConfig && typeof activeConfig.firestoreDatabaseId === 'string'
        ? activeConfig.firestoreDatabaseId
        : undefined;
    try {
      const settings = {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      };
      dbInstance = firestoreDbId
        ? initializeFirestore(app, settings, firestoreDbId)
        : initializeFirestore(app, settings);
    } catch {
      dbInstance = firestoreDbId ? getFirestore(app, firestoreDbId) : getFirestore(app);
    }
    googleProviderInstance = new GoogleAuthProvider();
    googleProviderInstance.addScope('https://www.googleapis.com/auth/gmail.send');
    googleProviderInstance.setCustomParameters({ prompt: 'select_account' });
    // Clear in-memory Gmail access token whenever user signs out
    onAuthStateChanged(authInstance, (user) => {
      if (!user) {
        cachedGmailAccessToken = null;
      }
    });
  } catch (err) {
    console.warn('Firebase initialization skipped, falling back to localStorage:', err);
  }
}

// Strictly in-memory Gmail OAuth access token (never stored in localStorage / sessionStorage)
let cachedGmailAccessToken: string | null = null;

export function getCachedGmailToken(): string | null {
  return cachedGmailAccessToken;
}

export function clearCachedGmailToken(): void {
  cachedGmailAccessToken = null;
}

export function setCachedGmailToken(token: string | null): void {
  cachedGmailAccessToken = token;
}

export async function requestGmailSendToken(loginHintEmail?: string): Promise<string> {
  if (!authInstance) {
    throw new Error('Google sign-in is not configured in this environment.');
  }
  const provider = new GoogleAuthProvider();
  provider.addScope('https://www.googleapis.com/auth/gmail.send');
  provider.setCustomParameters({
    prompt: 'consent',
    ...(loginHintEmail ? { login_hint: loginHintEmail } : {}),
  });
  const result = await signInWithPopup(authInstance, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('Gmail permission token was not granted. Please approve Gmail sending.');
  }
  cachedGmailAccessToken = credential.accessToken;
  return credential.accessToken;
}

export const firebaseApp = app;
export const auth = authInstance;
export const db = dbInstance;
export const googleProvider = googleProviderInstance;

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
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid,
      email: auth?.currentUser?.email,
      emailVerified: auth?.currentUser?.emailVerified,
      isAnonymous: auth?.currentUser?.isAnonymous,
      tenantId: auth?.currentUser?.tenantId,
      providerInfo:
        auth?.currentUser?.providerData?.map((provider) => ({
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

export async function testFirebaseConnection(): Promise<boolean> {
  if (!db) return false;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
    return false;
  }
}
