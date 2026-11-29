import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  name: string;
  picture: string;
  provider: 'google' | 'password' | 'unknown';
}

export class FirebaseAuthError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.name = 'FirebaseAuthError';
  }
}

let cachedApp: App | null = null;

function getFirebaseAdminConfig(): {
  projectId: string;
  clientEmail: string;
  privateKey: string;
} | null {
  const jsonEnv = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (jsonEnv && jsonEnv.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(jsonEnv) as {
        project_id?: string;
        client_email?: string;
        private_key?: string;
      };
      if (parsed.project_id && parsed.client_email && parsed.private_key) {
        return {
          projectId: parsed.project_id,
          clientEmail: parsed.client_email,
          privateKey: parsed.private_key.replace(/\\n/g, '\n'),
        };
      }
    } catch {
      return null;
    }
  }

  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY;

  if (projectId && clientEmail && privateKey) {
    return {
      projectId: projectId.trim(),
      clientEmail: clientEmail.trim(),
      privateKey: privateKey.trim().replace(/^["']|["']$/g, '').replace(/\\n/g, '\n'),
    };
  }
  return null;
}

export function isFirebaseAdminConfigured(): boolean {
  return getFirebaseAdminConfig() !== null;
}

function getFirebaseAdminApp(): App {
  if (cachedApp) return cachedApp;
  const existing = getApps();
  if (existing.length > 0 && existing[0]) {
    cachedApp = existing[0];
    return cachedApp;
  }

  const config = getFirebaseAdminConfig();
  if (!config) {
    throw new FirebaseAuthError(
      503,
      'Firebase Admin is not configured on the server.',
    );
  }

  cachedApp = initializeApp({
    credential: cert({
      projectId: config.projectId,
      clientEmail: config.clientEmail,
      privateKey: config.privateKey,
    }),
  });
  return cachedApp;
}

export type TokenVerifier = (idToken: string) => Promise<VerifiedFirebaseUser>;

export const defaultVerifyFirebaseIdToken: TokenVerifier = async (
  idToken: string,
): Promise<VerifiedFirebaseUser> => {
  const app = getFirebaseAdminApp();
  const decoded = await getAuth(app).verifyIdToken(idToken, true);

  const signInProvider = decoded.firebase?.sign_in_provider;
  const provider: VerifiedFirebaseUser['provider'] =
    signInProvider === 'google.com'
      ? 'google'
      : signInProvider === 'password'
        ? 'password'
        : 'unknown';

  return {
    uid: decoded.uid,
    email: decoded.email ?? '',
    emailVerified: Boolean(decoded.email_verified),
    name: typeof decoded.name === 'string' ? decoded.name : '',
    picture: typeof decoded.picture === 'string' ? decoded.picture : '',
    provider,
  };
};

export function extractIdToken(authHeader: string | undefined): string | null {
  if (!authHeader) return null;
  const match = /^Bearer\s+([A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+)$/i.exec(
    authHeader.trim(),
  );
  return match ? match[1]! : null;
}
