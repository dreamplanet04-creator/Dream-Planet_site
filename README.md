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

## Accounts & sign-in (local phase)

The header has a **Sign in** button (and a `/login` page) wired to a browser-only auth
layer — no backend or API keys are required yet.

- `src/lib/auth.ts` — local accounts + session in `localStorage`. Passwords are salted and
  hashed before they are stored, but treat this as replaceable plumbing: real
  authentication must be validated on a server.
- `src/hooks/use-auth.ts` — `useAuth()` session subscription used by the header and `/login`.
- `src/components/site/AuthForm.tsx` — email/password sign in & create-account form.
- `src/components/site/AuthButton.tsx` — header button, auth dialog and avatar menu.
- `src/routes/login.tsx` — full-page sign in / account view.

**Sign in with Google:** without keys, "Continue with Google" signs in to a local demo
Google account so the whole flow can be tested. To switch to real Google OAuth, copy
`.env.example` to `.env`, paste an OAuth **Web application** client id into
`VITE_GOOGLE_CLIENT_ID`, add your dev origin to the client's authorized JavaScript origins,
and restart `npm run dev`. The Google Identity Services popup then returns the real profile
(only the profile is persisted locally — access tokens stay in memory).

To replace local auth with a real service later, swap the exported functions in
`src/lib/auth.ts` (`signUp`, `signIn`, `signOut`, `signInWithGoogle`, `getSession`,
`subscribe`) — the UI only depends on those.
