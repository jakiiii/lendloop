# LendLoop

**Borrow what you need. Lend what you don’t.**

LendLoop is a neighborhood tool-sharing platform that lets people discover available tools, request to borrow them for a specific period, and manage the complete lending lifecycle. It was built as a technical take-home assignment for **Fluence International, Inc.**

The project demonstrates a secure full-stack application with real-time data, server-side authorization, transactional business logic, and reliable workflow automation.

> **Release status:** Tested local development application. Notification workflows use a logged mock delivery provider, as permitted by the assignment. No production deployment or external email delivery is enabled.

---

## Table of contents

- [Features](#features)
- [Technology stack](#technology-stack)
- [System architecture](#system-architecture)
- [Getting started](#getting-started)
- [Automation workflows](#automation-workflows)
- [Security and reliability](#security-and-reliability)
- [Testing and quality assurance](#testing-and-quality-assurance)
- [Project structure](#project-structure)
- [Production considerations](#production-considerations)
- [Documentation](#documentation)

## Features

| Area             | Capabilities                                                                                                    |
| ---------------- | --------------------------------------------------------------------------------------------------------------- |
| Public catalogue | Browse available tools without an account; only tool names and categories are exposed.                          |
| Identity         | Clerk sign-in, registration and verified sessions; server-side user and role management.                        |
| Tool management  | Create, edit and archive personal listings; search by name, filter by category and view availability.           |
| Borrowing        | Submit date-based requests, approve or decline incoming requests, and cancel pending requests.                  |
| Loan management  | Track active loans, due dates and returns; prevent overlapping approved bookings and duplicate loans.           |
| Administration   | Manage listings, view loans and community members, assign Trusted Lender status and review automation activity. |
| Notifications    | Automated request-status notifications, daily overdue reminders, retry handling and an activity inbox.          |
| User experience  | Responsive dashboard and catalogue, accessible form controls, loading states and feedback.                      |

### User roles

LendLoop has two authorization roles: **User** and **Admin**. A regular user can lend their own tools or borrow tools from other members. Separate lender and borrower demo accounts are provided for testing both sides of the workflow.

| Demo account  | Purpose                                                              |
| ------------- | -------------------------------------------------------------------- |
| Lender        | List tools and approve or decline incoming requests.                 |
| Borrower      | Request tools, track requests and mark loans as returned.            |
| Administrator | Review and manage the platform, listings, loans and trusted lenders. |

## Technology stack

| Layer                | Technology                               | Responsibility                                                    |
| -------------------- | ---------------------------------------- | ----------------------------------------------------------------- |
| Frontend             | Next.js 16.5.3, React 19.3.1, TypeScript | App Router, responsive interfaces and reactive views              |
| Authentication       | Clerk                                    | Sign-in, registration and verified user sessions                  |
| Backend and database | Convex 1.52.0                            | Typed schema, queries, mutations, transactions and scheduled jobs |
| Workflow automation  | n8n 2.41.6                               | Webhook notifications, daily reminders and error handling         |
| Styling              | Tailwind CSS, CSS, Lucide                | Consistent visual design and accessible components                |
| Testing              | Vitest, convex-test, Playwright          | Domain, authorization and browser integration tests               |
| Deployment           | Docker, Docker Compose                   | Isolated web application and automation services                  |
| CI                   | GitHub Actions                           | Lint, type checking, automated tests and dependency review        |

The application uses the assignment's required Next.js, TypeScript, Clerk, Convex and n8n stack without substituting other authentication or database platforms.

## System architecture

LendLoop follows a modular, domain-oriented architecture. Each business context has a clear responsibility, with authorization and business rules enforced in Convex rather than delegated to the presentation layer.

```mermaid
flowchart TB
    U[Community member or administrator] --> W[Next.js web application]
    W <--> C[Clerk identity provider]
    W <-->|Authenticated queries and mutations| B[Convex backend]
    B --> D[(Local Convex database)]
    B --> O[Transactional outbox]
    O -->|Signed request webhook| N[n8n]
    N -->|Signed status and reminder write-back| B
    S[Daily scheduler] --> N
    N --> M[Logged mock notification]
```

**Domain boundaries:** identity, catalogue, borrowing, loans, administration, and automation. A UTC date-range value object centralizes booking invariants. Framework handlers follow idiomatic TypeScript and Convex conventions; business rules are separate from presentation components.

See [architecture](docs/ARCHITECTURE.md) and [database schema](docs/DATABASE_SCHEMA.md) for the implementation details.

## Getting started

### Prerequisites

- Linux development environment
- Node.js 24 LTS and npm
- Docker Engine with Docker Compose
- Python 3 for the local Convex management utility
- A Clerk development instance or accountless development credentials
- Internet access for initial dependency installation and Clerk authentication

### 1. Clone and install

```bash
git clone https://github.com/jakiiii/lendloop.git
cd lendloop
npm ci
```

### 2. Configure Clerk and the local environment

For a temporary accountless development instance:

```bash
npx -y clerk@latest init --framework next --accountless --no-skills --pm npm --yes
node scripts/configure_env.mjs
```

Alternatively, configure an owned Clerk development instance and place its publishable and secret keys in `.env.local` before running `configure_env.mjs`. The script configures the Convex JWT template and independent directional HMAC keys.

See [`.env.example`](.env.example) and the [Clerk–Convex integration guide](https://docs.convex.dev/auth/clerk).

### 3. Initialize the local Convex deployment

In **terminal A**, start the development backend:

```bash
CONVEX_AGENT_MODE=anonymous npx convex dev
```

After Convex starts, open **terminal B** in the repository. Merge the generated deployment configuration and set the required backend environment variables:

```bash
node scripts/configure_env.mjs
set -a; source .env; set +a
for key in CLERK_JWT_ISSUER_DOMAIN CONVEX_TO_N8N_SECRET N8N_TO_CONVEX_SECRET N8N_WEBHOOK_URL; do
  npx convex env set "$key" "${!key}" >/dev/null
done
```

Use Bash for the indirect environment variable expansion above. Wait until Convex reports that its functions are ready, then capture the private runtime configuration:

```bash
python3 scripts/local_convex.py capture
```

Stop terminal A with Ctrl-C. Restart the same local deployment with loopback-only binding:

```bash
python3 scripts/local_convex.py start
```

> A first-time Convex push may report a missing Clerk issuer until the environment variables have been configured. Keep the local backend running while completing that configuration.

### 4. Start the web and automation services

```bash
docker compose up -d --build
```

Once n8n is ready, provision the synthetic users and a dedicated local n8n owner, seed the demonstration catalogue, and import the workflows:

```bash
node --env-file=.env scripts/provision_demo.mjs
node --env-file=.env scripts/seed.mjs
./scripts/deploy_and_run.sh import-workflows
./scripts/deploy_and_run.sh health
```

### Service URLs

| Service                       | Address                                        |
| ----------------------------- | ---------------------------------------------- |
| LendLoop application          | [http://localhost:3100](http://localhost:3100) |
| Dedicated n8n editor          | [http://localhost:5688](http://localhost:5688) |
| Convex development backend    | http://127.0.0.1:3210                          |
| Signed Convex integration API | http://127.0.0.1:3211                          |

Use the exact application hostname **localhost** with Clerk development cookies.

The provisioning script saves the three synthetic user accounts and n8n owner credentials to `backup/credential.txt`. For Clerk's reserved development test email addresses only, the verification code is `424242`. This is Clerk's documented test flow, not a production authentication bypass.

### Everyday development commands

| Command                                      | Purpose                                      |
| -------------------------------------------- | -------------------------------------------- |
| `./scripts/deploy_and_run.sh up`             | Start Convex and Docker services             |
| `./scripts/deploy_and_run.sh health`         | Verify service availability                  |
| `./scripts/deploy_and_run.sh status`         | Inspect running services                     |
| `./scripts/deploy_and_run.sh logs web`       | Follow application logs                      |
| `./scripts/deploy_and_run.sh logs n8n`       | Follow automation logs                       |
| `./scripts/deploy_and_run.sh update-backend` | Apply updated Convex functions locally       |
| `./scripts/deploy_and_run.sh stop`           | Stop only LendLoop services, preserving data |

For a previously configured checkout, `up` is sufficient; no account provisioning is necessary on every restart.

## Automation workflows

Three n8n workflows are included as importable JSON and as sanitized exports from the verified running instance.

| Workflow                                                       | Trigger                              | Behaviour                                                                                                  |
| -------------------------------------------------------------- | ------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| [Request notification](n8n/exported/request-notification.json) | Convex webhook                       | Verify the signed event, process the mock notification, and record the result through a signed write-back. |
| [Overdue reminders](n8n/exported/overdue-reminders.json)       | Daily at 09:00 UTC or manual trigger | Fetch paginated overdue loans, claim one reminder per loan per UTC day, and record delivery.               |
| [Error handler](n8n/exported/error-handler.json)               | Workflow error                       | Make processing failures visible with sanitized workflow metadata.                                         |

The workflow sources contain no literal API keys or credentials. Import and publish the error handler before the two dependent workflows using the provided management script.

To manually run the overdue workflow:

```bash
docker compose exec -T -e N8N_RUNNERS_BROKER_PORT=5691 n8n \
  n8n execute --id=LendLoopDue00001
```

The workflow uses a logged mock notification; it does not send real emails. Full contract details are in [AUTOMATION.md](docs/AUTOMATION.md).

## Security and reliability

- **Verified authentication:** Clerk JWTs are validated by Convex against the configured issuer and audience.
- **Server-side authorization:** Role, ownership and resource permissions are derived from authenticated identity and stored records, not client-supplied role fields.
- **Data minimization:** Anonymous catalogue queries return names and categories only. Notification payloads contain only necessary references.
- **Transactional lending:** Date validation, overlap checks, request approval, loan creation and outbox persistence happen within server-side transactions.
- **Secure integration:** HMAC-SHA256, directional secrets, timestamp validation, replay protection and signed result callbacks.
- **Idempotent delivery:** Unique event identifiers and daily reminder keys prevent duplicate records; transient failures are retried with backoff.
- **Safe local configuration:** Loopback-only services, persistent data, Git-ignored environment files and private credentials.

See [SECURITY.md](docs/SECURITY.md) for the threat boundaries and [PRODUCTION_READINESS.md](docs/PRODUCTION_READINESS.md) for remaining production work.

## Testing and quality assurance

Run the standard checks:

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

For browser integration tests against the running local development environment:

```bash
node --env-file=.env node_modules/@playwright/test/cli.js test --reporter=line
```

Browser tests use the synthetic credentials, Clerk's development testing support and locally installed Chrome. The CI workflow runs the static and unit checks; the verified E2E workflow was executed against the configured local environment.

### Verified development release

| Verification                                                      | Result                                         |
| ----------------------------------------------------------------- | ---------------------------------------------- |
| Unit and backend tests                                            | 24/24 passed                                   |
| Browser end-to-end tests                                          | 6/6 passed                                     |
| Responsive layout checks                                          | 39 passed at mobile, tablet and desktop widths |
| ESLint and TypeScript                                             | Passed                                         |
| Production build and Docker build                                 | Passed                                         |
| Fresh clone install and regression checks                         | Passed                                         |
| Signed automation, duplicate reminder prevention and outage retry | Verified                                       |
| Production npm dependency audit                                   | Zero reported vulnerabilities at audit time    |

See the [consolidated SQA report](docs/TEST_REPORT.md) for the actual test scope, findings, fixes and limitations. These are local verification results, not a production security certification.

## Project structure

```text
lendloop/
├── src/
│   ├── app/                # Next.js routes and layouts
│   ├── components/         # Shared UI and workspace shell
│   └── features/           # Domain-specific presentation modules
├── convex/
│   ├── domain/             # Business value objects
│   ├── lib/                # Shared authorization and signing
│   ├── schema.ts           # Typed database schema
│   └── ...                 # Queries, mutations, actions and HTTP routes
├── n8n/
│   ├── exported/           # Sanitized, verified workflow exports
│   └── ...                 # Workflow source JSON
├── tests/
│   ├── backend.test.ts     # Domain and backend regression tests
│   └── e2e/                # Playwright browser tests
├── docs/                   # Architecture, API, security and QA reports
├── scripts/                # Local setup, runtime and verification
├── .github/workflows/      # Continuous integration
├── .env.example            # Environment template, no secrets
├── Dockerfile
└── docker-compose.yml
```

The local `backup/` directory, actual environment files, generated build files and development credentials are excluded from Git.

## Production considerations

This release is intended for assessment and local development. A production implementation would use an owned Clerk instance with test mode disabled, a supported Convex production deployment, managed secret storage, TLS, operational monitoring, rate limiting, automated backup and restore testing, and a verified transactional notification provider. Real email delivery and production load testing are deliberately not claimed here.

## Documentation

| Document                                             | Contents                                                     |
| ---------------------------------------------------- | ------------------------------------------------------------ |
| [Architecture](docs/ARCHITECTURE.md)                 | System design, domain boundaries and architectural decisions |
| [Database schema](docs/DATABASE_SCHEMA.md)           | Collections, relationships and indexes                       |
| [API reference](docs/API_REFERENCE.md)               | Convex functions and signed HTTP endpoints                   |
| [Security](docs/SECURITY.md)                         | Authorization, privacy and transport controls                |
| [Automation](docs/AUTOMATION.md)                     | Workflow imports, retries and idempotency                    |
| [SQA report](docs/TEST_REPORT.md)                    | Verified tests, issues and resolutions                       |
| [Production readiness](docs/PRODUCTION_READINESS.md) | Deployment and operational next steps                        |

## Assignment context

Developed for the [Fluence International, Inc. technical take-home assignment](https://remotive.com/remote-jobs/software-development/full-stack-developer-2091165), with AI-assisted development as permitted by the brief. The repository includes implementation, tests, workflow exports and architectural reasoning for technical review.
