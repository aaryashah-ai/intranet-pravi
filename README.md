# Pravi Intranet frontend

Next.js App Router, React, TypeScript, and Tailwind CSS 4. The app is split by business feature
under `src/features/`, with shared network and UI primitives under `src/shared/`.

## Local setup

Use Node 22. Copy `.env.example` to `.env.local`, install packages with `npm install`, then run
`npm run dev`. Django should be available at the configured `BACKEND_URL`.

The Next.js server forwards `/api`, `/accounts`, and `/static` to Django. This keeps browser
requests same-origin for Django session cookies and CSRF checks.
