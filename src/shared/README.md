# Frontend module boundaries

- `app/` owns Next.js routes, layouts, metadata, and global styling.
- `features/<domain>/` owns user-facing workflows grouped by business capability.
- `shared/api/` owns the same-origin API client and generated API types when added.
- `shared/ui/` owns reusable presentation components; keep domain rules out of it.
- `shared/lib/` and `shared/config/` hold small cross-feature utilities and configuration.

Do not fetch PostgreSQL data from the browser. Browser requests go through the `/api` proxy to
Django; authorization and business rules stay in the backend.
