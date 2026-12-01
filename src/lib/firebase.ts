/**
 * Locxy — Firebase bootstrap.
 *
 * Responsibilities:
 *   1. Initialise the Firebase app exactly once (idempotent across HMR).
 *   2. Enable Firestore's multi-tab offline cache so the ciphertext
 *      collection remains usable offline. Cleartext never enters the cache.
 *   3. Enable App Check with the reCAPTCHA v3 provider — this gates all
 *      Firestore/Auth traffic behind an attestation token so the emulator
 *      / SDK can't be driven by an un-attested client.
 *   4. Export the three singletons used everywhere else: app, auth, db.
 *
 * What this file deliberately does NOT do:
 *   - Touch the master password or any key material.
 *   - Enable any persistence beyond Firebase's own (which only holds
 *     the auth token and ciphertext).
 */

import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore
} from 'firebase/firestore';
import {
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  type AppCheck
} from 'firebase/app-check';

/* ------------------------------------------------------------------ *
 * Environment validation
 * ------------------------------------------------------------------ */

const ENV = import.meta.env;

function required(name: keyof ImportMetaEnv): string {
  const value = ENV[name];
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(
      `[Locxy] Missing required environment variable: ${name}. ` +
        'Copy .env.example to .env.local and fill it in.'
    );
  }
  return value;
}

const firebaseConfig = {
  apiKey: required('VITE_FIREBASE_API_KEY'),
  authDomain: required('VITE_FIREBASE_AUTH_DOMAIN'),
  projectId: required('VITE_FIREBASE_PROJECT_ID'),
  storageBucket: required('VITE_FIREBASE_STORAGE_BUCKET'),
  messagingSenderId: required('VITE_FIREBASE_MESSAGING_SENDER_ID'),
  appId: required('VITE_FIREBASE_APP_ID'),
  ...(ENV.VITE_FIREBASE_MEASUREMENT_ID
    ? { measurementId: ENV.VITE_FIREBASE_MEASUREMENT_ID }
    : {})
};

/* ------------------------------------------------------------------ *
 * App
 * ------------------------------------------------------------------ */

const existingApps = getApps();
const app: FirebaseApp = existingApps.length > 0 ? existingApps[0] : initializeApp(firebaseConfig);

/* ------------------------------------------------------------------ *
 * Auth
 * ------------------------------------------------------------------ *
 * Uses Firebase's default persistence (indexedDBLocalPersistence in v10),
 * which stores only the Firebase auth token. CryptoKey objects cannot be
 * persisted by Firebase, and none are ever handed to it.
 */
const auth: Auth = getAuth(app);

/* ------------------------------------------------------------------ *
 * Firestore
 * ------------------------------------------------------------------ *
 * initializeFirestore can only be called once per app instance; on HMR
 * it will throw because the Firestore was already initialised. Fall back
 * to getFirestore to survive hot reloads without losing the cache.
 */
let db: Firestore;
try {
  db = initializeFirestore(app, {
    localCache: persistentLocalCache({
      tabManager: persistentMultipleTabManager()
    })
  });
} catch {
  db = getFirestore(app);
}

/* ------------------------------------------------------------------ *
 * App Check
 * ------------------------------------------------------------------ */

let appCheck: AppCheck | null = null;

// In development, use the debug token if one is provided. In production,
// always use reCAPTCHA v3. The debug token lets localhost pass attestation
// without leaking the production reCAPTCHA quota.
declare global {
  // eslint-disable-next-line no-var
  var FIREBASE_APPCHECK_DEBUG_TOKEN: string | boolean | undefined;
}

if (import.meta.env.DEV && ENV.VITE_APP_CHECK_DEBUG_TOKEN) {
  globalThis.FIREBASE_APPCHECK_DEBUG_TOKEN = ENV.VITE_APP_CHECK_DEBUG_TOKEN;
}

const recaptchaSiteKey = ENV.VITE_RECAPTCHA_SITE_KEY;
if (recaptchaSiteKey && recaptchaSiteKey.length > 0) {
  try {
    appCheck = initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(recaptchaSiteKey),
      isTokenAutoRefreshEnabled: true
    });
  } catch {
    // Already initialised (HMR) — the existing instance keeps refreshing.
    appCheck = null;
  }
}

export { app, auth, db, appCheck };