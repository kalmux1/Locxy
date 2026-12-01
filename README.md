<div align="center">
  <img src="public/icons/locxy-logo.png" alt="Locxy Logo" width="96" height="96" />
  <h1>Locxy — Zero-Knowledge Password Manager</h1>
  <p>
    <strong>End-to-end encrypted web vault (PWA) and Manifest V3 browser extension built with React, TypeScript, Web Crypto (Argon2id + AES-256-GCM), and Firebase.</strong>
  </p>
  <p>
    <a href="https://locxy.vercel.app">Live Web Vault</a> •
    <a href="#cryptographic-architecture">Security Model</a> •
    <a href="#project-structure">Project Structure</a> •
    <a href="#local-development-setup">Local Setup</a> •
    <a href="#contributing">Contributing</a>
  </p>
</div>

---

## Overview

**Locxy** is a client-side, zero-knowledge credential and secrets manager designed so that plaintext passwords, notes, cards, identities, and SSH keys **never leave the user's device**. All key derivation, encryption, and decryption run locally in the browser using the native Web Crypto API and an isolated Argon2id Web Worker. Cloud Firestore stores only opaque AES-256-GCM ciphertexts and initialization vectors (`iv`).

The repository houses both:
1. **Locxy Web App (PWA):** Full-featured offline-capable Progressive Web App deployed at [`https://locxy.vercel.app`](https://locxy.vercel.app).
2. **Locxy Companion Extension (Chrome Manifest V3):** Lightweight browser popup that auto-detects the active tab's domain, matches saved logins, adds new credentials directly to the live encrypted vault, generates strong passwords, and autofills login forms while keeping passwords masked.

---

## Key Features

### Web Application (PWA)
* **Zero-Knowledge Vault:** Stores **Logins**, **Payment Cards**, **Identities**, **Secure Notes**, and **SSH Keys** with folders, favorites, custom fields, master-password reprompt flags, and soft-delete trash recovery.
* **Built-in TOTP Authenticator:** Live 2FA code generation with a visual countdown ring (`TotpRing`).
* **Security & Health Reports:** Audits weak, reused, or aging passwords across decrypted vault items in RAM.
* **Locxy Send:** Encrypted, ephemeral secret sharing (`SendView` / `SendReceiveView`).
* **Encrypted & Portable Backups:** Export/import full Argon2id-encrypted `.json` vault snapshots or portable JSON archives.
* **Command Palette & Keyboard Navigation:** Instant search and navigation via `Ctrl+K` / `Cmd+K`.
* **Offline PWA Support:** Workbox service worker caching with Firestore multi-tab IndexedDB persistence.

### Companion Browser Extension (Manifest V3)
* **Active Domain Detection:** Automatically inspects the active browser tab and pins matching credentials to the top of the vault list.
* **Strict Secret Masking:** Passwords remain masked (`••••••••••`) in the extension UI with one-click **User**, **Pass** (30-second clipboard auto-clear), and **Fill** actions.
* **Direct Vault Creation:** Save new website logins directly from the popup, pre-filled with the current tab's site name and URL, encrypted locally before syncing to Firestore.
* **RAM-Only Key Session:** Exports the unwrapped `VaultKey` JWK exclusively to `chrome.storage.session` (`TRUSTED_CONTEXTS`) and clears it automatically after 15 minutes via `chrome.alarms` or on manual lock.

---

## Cryptographic Architecture

Locxy enforces a strict separation between authentication credentials and vault encryption keys:

```mermaid
flowchart TD
    MP[Master Password] -->|Argon2id Web Worker| MK[Master Key]
    MK -->|AES-256-GCM Unwrap| VK[Symmetric Vault Key in RAM]
    VK -->|AES-256-GCM Encrypt / Decrypt| VI[Vault Item Ciphertext + IV]
    VI <-->|Real-Time Sync| FS[(Cloud Firestore)]
    VK -.->|JWK in chrome.storage.session| EXT[Extension RAM Session]
```

| Security Layer | Implementation | Details |
| :--- | :--- | :--- |
| **Key Derivation (KDF)** | Argon2id (`src/crypto/argon2.worker.ts`) | Executed off the main UI thread inside a dedicated Web Worker to prevent UI blocking. |
| **Key Wrapping** | AES-256-GCM (`src/crypto/engine.ts`) | The random 256-bit `VaultKey` is wrapped by the derived `MasterKey` and stored on `users/{uid}`. |
| **Item Encryption** | AES-256-GCM (`src/crypto/engine.ts`) | Every vault entry generates a fresh cryptographic IV per write (`ciphertext` + `iv`). |
| **Password Generator** | `crypto.getRandomValues` (`src/crypto/generator.ts`) | Rejection-sampled CSPRNG with configurable length, character classes, and ambiguous-character exclusion. |
| **Session Isolation** | RAM-Only State | Web app holds `VaultKey` in Zustand memory (`useVaultStore`); extension holds JWK in `chrome.storage.session` only. |
| **Bot & Abuse Protection** | Firebase App Check | ReCAPTCHA Enterprise enabled on web origins; automatically bypassed inside `chrome-extension://` contexts to satisfy MV3 CSP. |

### Firestore Data Schema

* **User Profile (`users/{userId}`):** Stores KDF parameters, `wrappedVaultKey`, and `vaultKeyIv`.
* **Vault Items (`users/{userId}/items/{itemId}`):**
  ```json
  {
    "id": "uuid-v4",
    "type": "login",
    "folderId": null,
    "favorite": false,
    "ciphertext": "base64-encoded-aes-gcm-ciphertext",
    "iv": "base64-encoded-96-bit-iv",
    "createdAt": 1733047200000,
    "updatedAt": 1733047200000,
    "deletedAt": null
  }
  ```

---

## Tech Stack

* **Frontend Framework:** React 18, TypeScript, Vite 5
* **Styling & UI:** Tailwind CSS v4 (`@tailwindcss/vite`), Lucide React Icons
* **State Management:** Zustand (`src/store/`)
* **Backend & Sync:** Firebase Authentication, Cloud Firestore, Firebase App Check
* **Extension Platform:** Chrome Extensions Manifest V3 (`vite.extension.config.ts`)
* **Deployment & PWA:** Vercel (`vercel.json`), `vite-plugin-pwa` (Workbox)

---

## Project Structure

```text
Locxy/
├── extension/                    # Chrome Extension MV3 static assets & output
│   ├── dist/                     # Compiled extension bundle (load unpacked from here)
│   ├── icons/
│   │   └── locxy-logo.png
│   ├── background.js             # Service worker: auto-lock alarms & autofill routing
│   ├── content.js                # Content script: DOM input detection & credential injection
│   ├── manifest.json             # Manifest V3 permissions, CSP & service worker config
│   └── popup.html                # Extension popup HTML entry
├── public/                       # Static PWA assets
│   ├── icons/locxy-logo.png
│   └── robots.txt
├── src/
│   ├── assets/                   # Bundled brand imagery
│   ├── components/
│   │   ├── layout/               # AppShell, Header, Sidebar, MobileNav, Footer
│   │   ├── ui/                   # Reusable primitives (Button, Input, Modal, Toast, Logo)
│   │   ├── vault/                # ItemList, DetailPane, CopyButton, TotpRing
│   │   │   ├── detail/           # LoginDetail, CardDetail, IdentityDetail, NoteDetail, SshKeyDetail
│   │   │   └── modals/           # ItemModal, FolderModal & type-specific creation forms
│   │   └── CommandPalette.tsx    # Global Ctrl+K / Cmd+K quick switcher
│   ├── crypto/
│   │   ├── argon2.worker.ts      # Off-main-thread Argon2id KDF worker
│   │   ├── engine.ts             # Web Crypto AES-256-GCM key wrap, encrypt & decrypt
│   │   ├── generator.ts          # CSPRNG password & passphrase generator
│   │   └── totp.ts               # RFC 6238 HMAC-SHA1 TOTP implementation
│   ├── extension/                # React + TypeScript source for the extension popup
│   │   ├── chrome.d.ts           # Ambient Chrome MV3 API type declarations
│   │   ├── extension.css         # Popup viewport sizing & keyframe animations
│   │   ├── popup.tsx             # React root mount for extension popup
│   │   └── PopupApp.tsx          # Companion vault, add-login & generator UI
│   ├── hooks/                    # useAuthBootstrap, useVaultSync, useClipboard, useTheme, etc.
│   ├── lib/
│   │   ├── firebase.ts           # Firebase Auth, Firestore persistence & conditional App Check
│   │   └── utils.ts              # Tailwind class merging & helpers
│   ├── services/
│   │   ├── authService.ts        # Sign-up, sign-in, key derivation & master password rotation
│   │   ├── vaultService.ts       # CRUD operations, soft-delete & extension login creation
│   │   ├── healthService.ts      # Password strength & reuse analyzer
│   │   └── importExportService.ts# Encrypted snapshot & portable JSON serialization
│   ├── store/                    # Zustand stores (vault, navigation, modals, toasts, confirm)
│   ├── types/
│   │   └── vault.ts              # Strict TypeScript interfaces for encrypted & decrypted items
│   ├── views/                    # Top-level views (Auth, Vault, Lock, Generator, Reports, Send, Settings)
│   ├── App.tsx
│   ├── index.css                 # Theme tokens & Tailwind configuration
│   └── main.tsx
├── firebase.json                 # Firebase rules & hosting configuration
├── firestore.rules               # Owner-isolated Firestore security rules
├── firestore.indexes.json        # Composite query indexes
├── tsconfig.json
├── vercel.json                   # Vercel SPA rewrite rules
├── vite.config.ts                # Web PWA Vite configuration
└── vite.extension.config.ts      # Chrome Extension Vite build configuration
```

---

## Local Development Setup

### 1. Prerequisites
* **Node.js** `v18+` and **npm** `v9+`
* A **Firebase project** with **Email/Password Authentication** and **Cloud Firestore** enabled
* Google Chrome or any Chromium-based browser (for testing the extension)

### 2. Clone & Install Dependencies

```bash
git clone [https://github.com/kalmux1/Locxy.git](https://github.com/kalmux1/Locxy.git)
cd Locxy
npm install
```

### 3. Configure Environment Variables

Copy `.env.example` to `.env` in the repository root and populate your Firebase project credentials:

```bash
cp .env.example .env
```

```env
VITE_FIREBASE_API_KEY=your_firebase_api_key
VITE_FIREBASE_AUTH_DOMAIN=your_project_id.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your_project_id
VITE_FIREBASE_STORAGE_BUCKET=your_project_id.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=your_messaging_sender_id
VITE_FIREBASE_APP_ID=your_firebase_app_id

# Optional: Firebase App Check (Web App only; skipped automatically in Chrome Extension)
VITE_RECAPTCHA_SITE_KEY=your_recaptcha_enterprise_site_key
VITE_APP_CHECK_DEBUG_TOKEN=true
```

> **Note:** Never commit `.env` to version control. Ensure `.env` and `extension/dist` remain listed in `.gitignore`.

### 4. Deploy Firestore Security Rules

Deploy `firestore.rules` and `firestore.indexes.json` using the Firebase CLI so users can only read and write documents under their own `users/{request.auth.uid}` path:

```bash
npx firebase-tools deploy --only firestore
```

### 5. Run the Web Application

```bash
npm run dev
```
Open `http://localhost:5173` in your browser.

### 6. Build & Load the Chrome Extension

1. Build the extension bundle into `extension/dist`:
   ```bash
   npm run build:extension
   ```
2. Open `chrome://extensions` in Chrome.
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the `Locxy/extension/dist` folder.
5. Pin **Locxy** to your browser toolbar. Whenever you modify files under `src/extension/` or `extension/`, re-run `npm run build:extension` and click the reload icon (`↻`) on the extension card.

---

## Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Starts the Vite development server with HMR for the web PWA. |
| `npm run build` | Runs `tsc --noEmit` type-checking and builds the production web PWA into `dist/`. |
| `npm run build:extension` | Bundles the Manifest V3 Chrome extension popup, scripts, and icons into `extension/dist/`. |

---

## Contributing

Contributions, security audits, and UI improvements are welcome! Please follow these guidelines when submitting changes:

### Workflow
1. **Fork & Branch:** Fork the repository and create a descriptive feature or fix branch from `main`:
   ```bash
   git checkout -b feat/your-feature-name
   ```
2. **Verify Type Safety & Both Builds:** Before opening a Pull Request, confirm that TypeScript compilation, the web PWA build, and the extension build all pass cleanly:
   ```bash
   npm run build && npm run build:extension
   ```
3. **Commit & Open a PR:** Write clear commit messages describing the motivation behind the change and include screenshots or screen recordings for UI updates.

### Security & Architecture Standards for Contributors
* **Zero-Knowledge Guarantee:** Never log, persist to `localStorage`/IndexedDB, or transmit plaintext passwords, decrypted `VaultItemPayload` objects, or raw `MasterKey`/`VaultKey` material over the network.
* **Main-Thread Performance:** Keep Argon2id key derivation inside `src/crypto/argon2.worker.ts` so the UI remains responsive on low-power devices.
* **Extension CSP Compliance:** Chrome Manifest V3 forbids remotely hosted scripts and inline script execution in `extension_pages`. Keep all extension dependencies bundled locally via `vite.extension.config.ts`.
* **Secret Masking in Extension UI:** Do not expose plaintext password toggles inside the extension popup; keep credentials accessible via clipboard copy (with auto-clear) and DOM autofill only.

---

## License & Maintainer

* **License:** See [`LICENSE`](LICENSE) for full terms.
* **Maintainer:** Created and maintained by [**Kalmux**](https://kalmux1.github.io/Kalmux-Portfolio/).
