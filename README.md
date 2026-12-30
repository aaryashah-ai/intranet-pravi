# Pravi Intranet

ATS (recruitment), HRMS (leave) and IAM Permissions (people) for Pravi Research, and the public careers pages. Next.js (App Router), React,
TypeScript and Tailwind CSS. All data comes from the backend, `intranet-pravi-backend`.

## Run it

1. Start the backend on port 8000. Its `deployment/README.md` shows how, and how to get Google sign-in values and
   create your own account.
2. Copy `.env.example` to `.env.local`.
3. Run `npm install`, then `npm run dev`, and open http://localhost:3000. Use `localhost`, not `127.0.0.1`: Google
   sign-in depends on the exact address.

Other commands: `npm run build`, `npm start`, `npm run lint`, `npm run typecheck`.

## How it talks to the backend

- The browser only calls this site. `next.config.ts` forwards `/api` and `/accounts` to `BACKEND_URL`, so the
  session cookie stays first-party.
- `src/shared/api/client.ts` makes every request. It adds the CSRF token, turns errors into sentences and notices when a
  session has ended.
- `src/shared/api/recruitment.ts`, `people.ts`, `leave.ts` and `notifications.ts` hold one function per backend address,
  and turn its answers into the types in `src/shared/lib/types.ts`.
- `src/shared/store/app-store.tsx` loads people, settings, jobs and candidates after sign-in. After a change it reads the
  candidate again. Read it with `useApp()`.
- What someone may do comes from their powers (`src/shared/lib/access.ts`), never from a role name. This only tidies the
  screen: the backend checks every request again.

## Where to change things

| To change | Edit |
| --- | --- |
| Logo | Replace `public/pravi-logo.png` (tab icon: `src/app/icon.png`) |
| Colours, fonts, spacing | `src/app/styles/tokens.css` |
| Colour of initials | `src/app/styles/avatars.css` |
| Dropdown choices, names of the rounds, first questions | `src/shared/config/options.ts` |
| Login page text and error messages | `src/features/login/login-page.tsx` |
| Links in the top bar | `src/shared/lib/navigation.ts` |
| Stages and steps of a job | `src/shared/lib/stages.ts` |
| Buttons for a candidate at each step | `src/features/recruitment/use-actions.tsx` |
| Wording and links of the to-do list | `src/features/recruitment/todo-text.ts` |
| Cards on the landing page | `PORTALS` in `src/features/home/home-page.tsx` |
| Public careers pages | `src/app/careers`, `src/features/careers`, `src/app/styles/careers.css` |

## Folders

- `src/app`: one small file per URL
- `src/features`: the screens and their pop-ups (`hrms` is leave). Open a pop-up with `openDialog(<SomeDialog />)`
- `src/features/shell`: top bar, phone tabs and notifications
- `src/shared/ui`: buttons, fields, tables and pop-ups
- `src/shared/api`: backend calls
- `src/shared/lib`: types, rules and formatting
- `src/app/styles`: the Pravi theme, one file per area

`src/app/styles` is loaded after Tailwind and wins over its utilities. Some rules match class names such as `rounded-*` or
`border`, so keep those classes when you edit a shared component.

UI components are adapted from Prestige UI; see `THIRD_PARTY_LICENSES.md`.
