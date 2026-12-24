# Architecture

LendLoop is a modular full-stack system, not a collection of unnecessary microservices.

```mermaid
flowchart LR
  B[Browser / Next.js] --> C[Clerk identity]
  B --> V[Local Convex queries and mutations]
  C --> V
  V --> D[(Local Convex SQLite storage)]
  V --> O[Transactional outbox]
  O --> N[Dedicated n8n webhook]
  N -->|Signed write-back| V
  N -->|Daily schedule / signed reads| V
```

## Bounded contexts

- Identity: Clerk authentication; Convex user provisioning and authorization. Public registration can only create normal users. Internal bootstrap grants admin.
- Catalogue: own listing CRUD, structured category and condition, availability projection, admin archive.
- Borrowing: request aggregation, lender decisions, cancellation, overlap and duplicate checks; approval atomically creates loan and outbox.
- Loans: participant-scoped visibility, returns, overdue detection and recent reminder history.
- Administration: admin-only trust, listing and loan oversight, delivery status.
- Automation: transactional outbox, signed transport, replay tracking, idempotent notifications, reminder claims and scheduled recovery.

Backend functions are grouped in `convex/` by context; domain date-range value object resides in `convex/domain/` independently of UI/persistence. Shared access and signing utilities live in `convex/lib/`. UI views are feature-bounded in `src/features/`; component primitives and shell are shared. Framework handlers remain small idiomatic functions, with object-oriented encapsulation where it improves invariant clarity instead of wrapping every Convex operation in classes. Convex mutations enforce domain operations server-side; reactive queries deliver views to React.

## Decisions

Identity comes from the verified Clerk JWT, never form-submitted owner IDs. Use Convex serializable transactions to prevent double booking. Archive, never cascade-delete history. Keep notification data minimal and perform side effects out of transaction. Use development-only local Convex with loopback binding, and isolated n8n; the Next.js standalone build runs in Docker. See ADR and production notes for limits.
