# ADR 001 — Keep the requested assessment stack

Decision: Next.js and TypeScript, Clerk and Convex, n8n. Keep Convex development database on host rather than introduce Supabase/Postgres as a replacement. The original assignment explicitly requires Clerk and Convex. Dockerize the web and dedicated automation service; loopback-only local communication is sufficient. Production changes are separate; do not deploy the accountless Clerk instance or development Convex binary publicly.
