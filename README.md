# Creative Reference Studio

i have some refrence images of competitor business , use it for refrence and add make more creative kind of pages and all

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/d7becef2-7518-4f8d-8f38-ce1cdff19231).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Accounts & sign-in

The header has a **Sign in** button (and a `/login` page) wired to the Website auth layer.
Google and Email/Password sign-in both use Firebase Authentication. Every Website enquiry,
experience, review and concierge form requires sign-in: signed-out visitors get the existing auth
modal, and protected submissions send a fresh Firebase ID token as `Authorization: Bearer <token>`.

- `src/lib/firebase.ts` — lazily creates the Website's single Firebase app/Auth instance from
  the public `VITE_FIREBASE_*` Web config (`dream-planet-6d8c4`) and reuses it.
- `src/lib/auth.ts` — Google (`GoogleAuthProvider` + `signInWithPopup`) and email/password
  Firebase authentication, persisted through `onAuthStateChanged`; `requestIdToken()` mints a
  fresh ID token for protected writes. When Firebase config is absent, the old browser-local
  email/password store remains as a development fallback. Website auth is separate from CRM
  admin auth.
- `src/hooks/use-auth.ts` — `useAuth()` session/readiness subscription used across the Website.
- `src/hooks/use-auth-gate.ts` + `src/components/site/AuthGateProvider.tsx` — shared
  `requireAuth` gate that opens the existing auth modal and continues the original action.
- `src/components/site/AuthDialog.tsx` — the existing sign-in / create-account modal, shared by
  the header and the gate.
- `src/components/site/ProtectedForm.tsx` — hides protected forms until sign-in and keeps an
  open form's values mounted while re-authentication is requested.
- `src/components/site/AuthForm.tsx` — Google button plus email/password sign in & create-account.
- `src/components/site/AuthButton.tsx` — header button, auth dialog and avatar/account menu.
- `src/routes/login.tsx` — full-page sign in / account view.

**Firebase setup:** copy `.env.example` to `.env` and fill the public Firebase Web App values
(`VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`,
`VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_APP_ID`). In Firebase Console enable
Authentication → Sign-in method → Google and Email/Password, and list `http://localhost:8080`
(and your deployed origin) under Authentication → Settings → Authorized domains. These are public
browser values — never place an OAuth client secret or Firebase Admin credential in a `VITE_`
variable. Restart `npm run dev` after changing `.env`.

## Backend API

The Website talks to the single backend kept at the repository root (`Dream-Planet/backend`).
Copy `.env.example` to `.env` and point the Website at it:

```env
VITE_API_BASE_URL=http://localhost:5000/api
```

`src/lib/api.ts` exports `API_BASE_URL` and `apiUrl(path)` built from that variable (defaulting
to `http://localhost:5000/api`), so every frontend request targets the root backend.

Authenticated writes go through `apiPostAuthenticated` / `apiPostBinaryAuthenticated` in
`src/lib/api/client.ts`, which reject with `UNAUTHENTICATED` when no Firebase ID token is
available. To replace auth later, swap the exported functions in `src/lib/auth.ts`
(`signUp`, `signIn`, `signOut`, `signInWithGoogle`, `getSession`, `getAuthReady`,
`subscribe`, `requestIdToken`).
