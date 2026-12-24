# LendLoop

A neighborhood tool-lending board: borrow what you need, lend what you don't.
This is a technical demonstration using **Next.js App Router, TypeScript, Clerk, Convex, and n8n**. It does not handle payments, real healthcare data, or production messages. Notification delivery is intentionally a logged mock.

## Run the configured development checkout

```bash
cd ~/Dev/lendloop
./scripts/deploy_and_run.sh up
./scripts/deploy_and_run.sh health
```

- App: http://localhost:3100 (use **localhost**, not a different hostname, with Clerk development cookies).
- LendLoop n8n: http://localhost:5688; existing unrelated n8n on 5678 is unchanged.
- Local Convex: http://127.0.0.1:3210, signed HTTP integration API 3211.
- Private test credentials: `backup/credential.txt` (three synthetic users and the n8n owner).
- For Clerk test addresses only, use the development verification code `424242` when prompted. Never enable test mode in production.
- `./scripts/deploy_and_run.sh stop` stops this project only, preserving data.
- `./scripts/deploy_and_run.sh update-backend` applies backend function changes to the local development database; it does not use a Convex cloud deployment.

## Fresh setup (Linux, Node 24 LTS, Docker Compose)

1. Clone the repository, run `npm ci`. The checked-in lockfile pins dependencies.
2. Create a **development** Clerk instance. Accountless development is supported with `npx -y clerk@latest init --framework next --accountless --no-skills --pm npm --yes`. Alternatively, use an owned Clerk development instance and put the publishable and secret keys in `.env.local`. Do not use production keys.
3. Run `node scripts/configure_env.mjs`. This sets the Convex issuer and creates the `convex` JWT template if missing, plus independent directional HMAC secrets. Review [Clerk's Convex integration](https://docs.convex.dev/auth/clerk).
4. Run `CONVEX_AGENT_MODE=anonymous npx convex dev` in terminal A. The initial push can report a missing issuer; the local deployment must first be running. In terminal B run `node scripts/configure_env.mjs` again to merge CLI-generated deployment variables into the private environment, then set the four local deployment variables:
   ```bash
   set -a; source .env; set +a
   for key in CLERK_JWT_ISSUER_DOMAIN CONVEX_TO_N8N_SECRET N8N_TO_CONVEX_SECRET N8N_WEBHOOK_URL; do
     npx convex env set "$key" "${!key}" >/dev/null
   done
   ```
   Wait for Convex functions ready. On Linux run `python3 scripts/local_convex.py capture`, stop terminal A with Ctrl-C, then `python3 scripts/local_convex.py start` to restart the same local database bound only to loopback. The private runtime file contains the local instance secret and is not in Git.
5. Run `docker compose up -d --build`. The web service and dedicated n8n are loopback-only; Convex data remains on the host. When n8n health is ready, run `node --env-file=.env scripts/provision_demo.mjs` to create synthetic users and the dedicated n8n owner, then `node --env-file=.env scripts/seed.mjs` to create a small local demo catalogue and overdue fixture.
6. Run `./scripts/deploy_and_run.sh import-workflows`. The three workflow JSONs are also in `n8n/exported/`, sanitized exports from the running instance.
7. Run `./scripts/deploy_and_run.sh health`. Open the app, sign in with the demo accounts or create an ordinary user.

**Local Convex is the database and backend runtime**, rather than Supabase. Clerk is a hosted development identity provider and needs internet access. No paid services, public tunnels, or external notification channels are required. This development architecture is not a claim of full offline operation.

## Tests

```bash
npm run lint
npm run typecheck
npm test
npm run build
node --env-file=.env node_modules/@playwright/test/cli.js test --reporter=line
```

Browser E2E requires the local deployment, development Clerk keys, synthetic credentials, and Chrome. The password flow uses Clerk's documented development test code for reserved test addresses. The test helper signs in other synthetic users through Clerk's test API, not an application auth bypass. CI runs unit, type and static checks; browser integration is explicitly local unless a test environment is provisioned.

Read [architecture](docs/ARCHITECTURE.md), [database](docs/DATABASE_SCHEMA.md), [security](docs/SECURITY.md), [automation](docs/AUTOMATION.md), [API](docs/API_REFERENCE.md), [test results](docs/TEST_REPORT.md), and [production readiness](docs/PRODUCTION_READINESS.md).

## Credits

Created with AI coding assistance as permitted by the [Fluence technical assignment](https://remotive.com/remote-jobs/software-development/full-stack-developer-2091165). The candidate should review and be able to explain all design decisions before submitting. No employment application or external message is sent by this project.
