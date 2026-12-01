import {
  EmailAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  updatePassword,
  type User
} from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';

import { auth, db } from '@/lib/firebase';
import { cryptoEngine } from '@/crypto/engine';
import {
  DEFAULT_KDF_PARAMS,
  type EncryptedBlob,
  type KdfParams,
  type UserProfileRecord
} from '@/types/vault';

export interface AuthSession {
  user: User;
  masterKey: CryptoKey;
  vaultKey: CryptoKey;
  authHash: string;
  profile: UserProfileRecord;
}

async function emailToDocId(email: string): Promise<string> {
  const normalized = email.trim().toLowerCase();
  if (!normalized || !normalized.includes('@')) {
    throw new Error('Please enter a valid email address');
  }
  return cryptoEngine.sha256Hex(normalized);
}

function now(): number {
  return Date.now();
}

async function fetchCredentials(email: string): Promise<{ salt: string; kdf: KdfParams } | null> {
  const id = await emailToDocId(email);
  const snap = await getDoc(doc(db, 'credentials', id));
  if (!snap.exists()) return null;
  const data = snap.data() as { salt?: unknown; kdf?: unknown };
  if (typeof data.salt !== 'string' || typeof data.kdf !== 'object' || data.kdf === null) {
    return null;
  }
  return { salt: data.salt, kdf: data.kdf as KdfParams };
}

async function fetchProfile(userId: string): Promise<UserProfileRecord | null> {
  const snap = await getDoc(doc(db, 'users', userId));
  if (!snap.exists()) return null;
  return snap.data() as UserProfileRecord;
}

function mapAuthError(err: unknown): Error {
  const e = err as { code?: string; message?: string };
  switch (e?.code) {
    case 'auth/invalid-email':
      return new Error('That email address looks invalid');
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return new Error('Incorrect email or master password');
    case 'auth/user-disabled':
      return new Error('This account has been disabled by an administrator');
    case 'auth/too-many-requests':
      return new Error('Too many attempts. Please wait a moment and try again.');
    case 'auth/network-request-failed':
      return new Error('Network error. Check your connection and try again.');
    default:
      return new Error(e?.message ?? 'Authentication failed');
  }
}

/* ================================================================== *
 *  Sign in (supports first-time bootstrap for Firebase-created users)
 * ================================================================== */

export async function signIn(email: string, masterPassword: string): Promise<AuthSession> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail || !normalizedEmail.includes('@')) {
    throw new Error('Please enter a valid email address');
  }
  if (!masterPassword) {
    throw new Error('Please enter your master password');
  }

  const credentials = await fetchCredentials(normalizedEmail);

  // First-time login for an account provisioned in Firebase Console:
  // 1. Authenticate using the initial password set in Firebase Auth.
  // 2. Derive zero-knowledge MasterKey & AuthHash client-side.
  // 3. Rotate Firebase Auth password to AuthHash so raw password is never stored.
  // 4. Write wrapped VaultKey & KDF metadata to Firestore.
  if (!credentials) {
    if (masterPassword.length < 12) {
      throw new Error(
        'Incorrect credentials, or initial master password must be at least 12 characters.'
      );
    }

    let user: User;
    try {
      const credential = await signInWithEmailAndPassword(auth, normalizedEmail, masterPassword);
      user = credential.user;
    } catch (err) {
      throw mapAuthError(err);
    }

    const salt = cryptoEngine.generateSalt(16);
    const kdf: KdfParams = { ...DEFAULT_KDF_PARAMS };

    const { masterKey, authHash } = await cryptoEngine.deriveSessionKeys(
      masterPassword,
      salt,
      kdf
    );

    let vaultKeyExtractable: CryptoKey | null = null;
    let wrapped: EncryptedBlob;
    try {
      vaultKeyExtractable = await cryptoEngine.generateVaultKey();
      wrapped = await cryptoEngine.wrapVaultKey(vaultKeyExtractable, masterKey);
    } finally {
      vaultKeyExtractable = null;
    }

    try {
      await updatePassword(user, authHash);
    } catch (err) {
      throw mapAuthError(err);
    }

    const nowMs = now();
    const emailHash = await emailToDocId(normalizedEmail);
    const profile: UserProfileRecord = {
      salt,
      kdf,
      wrappedVaultKey: wrapped.ciphertext,
      vaultKeyIv: wrapped.iv,
      createdAt: nowMs,
      updatedAt: nowMs
    };

    await setDoc(doc(db, 'credentials', emailHash), {
      salt,
      kdf,
      uid: user.uid,
      createdAt: nowMs,
      updatedAt: nowMs
    });

    await setDoc(doc(db, 'users', user.uid), profile);

    const vaultKey = await cryptoEngine.unwrapVaultKey(wrapped, masterKey);
    return { user, masterKey, vaultKey, authHash, profile };
  }

  // Standard zero-knowledge sign-in for initialized accounts
  const { masterKey, authHash } = await cryptoEngine.deriveSessionKeys(
    masterPassword,
    credentials.salt,
    credentials.kdf
  );

  let user: User;
  try {
    const credential = await signInWithEmailAndPassword(auth, normalizedEmail, authHash);
    user = credential.user;
  } catch (err) {
    throw mapAuthError(err);
  }

  let profile = await fetchProfile(user.uid);
  if (!profile) {
    let vaultKeyExtractable: CryptoKey | null = null;
    let wrapped: EncryptedBlob;
    try {
      vaultKeyExtractable = await cryptoEngine.generateVaultKey();
      wrapped = await cryptoEngine.wrapVaultKey(vaultKeyExtractable, masterKey);
    } finally {
      vaultKeyExtractable = null;
    }

    const nowMs = now();
    profile = {
      salt: credentials.salt,
      kdf: credentials.kdf,
      wrappedVaultKey: wrapped.ciphertext,
      vaultKeyIv: wrapped.iv,
      createdAt: nowMs,
      updatedAt: nowMs
    };

    await setDoc(doc(db, 'users', user.uid), profile);
  }

  const vaultKey = await cryptoEngine.unwrapVaultKey(
    { ciphertext: profile.wrappedVaultKey, iv: profile.vaultKeyIv },
    masterKey
  );

  return { user, masterKey, vaultKey, authHash, profile };
}

/* ================================================================== *
 *  Unlock (already signed in, but vault is locked)
 * ================================================================== */

export async function unlock(masterPassword: string): Promise<AuthSession> {
  const user = auth.currentUser;
  if (!user) throw new Error('Not signed in');

  const profile = await fetchProfile(user.uid);
  if (!profile) {
    throw new Error('Vault profile is missing. Please sign out and sign in again.');
  }

  const { masterKey, authHash } = await cryptoEngine.deriveSessionKeys(
    masterPassword,
    profile.salt,
    profile.kdf
  );

  try {
    const credential = EmailAuthProvider.credential(user.email ?? '', authHash);
    await reauthenticateWithCredential(user, credential);
  } catch (err) {
    throw mapAuthError(err);
  }

  const vaultKey = await cryptoEngine.unwrapVaultKey(
    { ciphertext: profile.wrappedVaultKey, iv: profile.vaultKeyIv },
    masterKey
  );

  return { user, masterKey, vaultKey, authHash, profile };
}

/* ================================================================== *
 *  Change master password
 * ================================================================== */

export async function changeMasterPassword(
  oldMasterPassword: string,
  newMasterPassword: string
): Promise<AuthSession> {
  const user = auth.currentUser;
  if (!user?.email) throw new Error('Not signed in');

  if (newMasterPassword.length < 12) {
    throw new Error('New master password must be at least 12 characters');
  }
  if (newMasterPassword === oldMasterPassword) {
    throw new Error('New master password must differ from the current one');
  }

  const profile = await fetchProfile(user.uid);
  if (!profile) throw new Error('Vault profile is missing');

  const oldDerived = await cryptoEngine.deriveSessionKeys(
    oldMasterPassword,
    profile.salt,
    profile.kdf
  );

  try {
    const credential = EmailAuthProvider.credential(user.email, oldDerived.authHash);
    await reauthenticateWithCredential(user, credential);
  } catch (err) {
    throw mapAuthError(err);
  }

  const vaultKeyExtractable = await cryptoEngine.unwrapVaultKeyExtractable(
    { ciphertext: profile.wrappedVaultKey, iv: profile.vaultKeyIv },
    oldDerived.masterKey
  );

  const newSalt = cryptoEngine.generateSalt(16);
  const kdf: KdfParams = { ...DEFAULT_KDF_PARAMS };

  const newDerived = await cryptoEngine.deriveSessionKeys(
    newMasterPassword,
    newSalt,
    kdf
  );

  const wrapped = await cryptoEngine.wrapVaultKey(vaultKeyExtractable, newDerived.masterKey);

  const nowMs = now();
  const newProfile: UserProfileRecord = {
    salt: newSalt,
    kdf,
    wrappedVaultKey: wrapped.ciphertext,
    vaultKeyIv: wrapped.iv,
    createdAt: profile.createdAt,
    updatedAt: nowMs
  };

  const emailHash = await emailToDocId(user.email);

  await setDoc(doc(db, 'users', user.uid), newProfile);
  await setDoc(doc(db, 'credentials', emailHash), {
    salt: newSalt,
    kdf,
    uid: user.uid,
    createdAt: profile.createdAt,
    updatedAt: nowMs
  });

  await updatePassword(user, newDerived.authHash);

  const vaultKey = await cryptoEngine.unwrapVaultKey(wrapped, newDerived.masterKey);

  return {
    user,
    masterKey: newDerived.masterKey,
    vaultKey,
    authHash: newDerived.authHash,
    profile: newProfile
  };
}

export async function signOut(): Promise<void> {
  await firebaseSignOut(auth);
}

export function observeAuthState(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}

export function getCurrentUser(): User | null {
  return auth.currentUser;
}

export { fetchProfile };