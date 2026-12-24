# Database schema

Convex typed documents and validators; schema source is `convex/schema.ts`.

| Collection        | Purpose                                                              | Main indexes                                    |
| ----------------- | -------------------------------------------------------------------- | ----------------------------------------------- |
| users             | Verified issuer+subject, display name, role, trusted status          | identitySubject, role                           |
| tools             | Owner, name, category, condition, description, active/archive status | owner, category, status                         |
| borrowRequests    | Tool, borrower, lender, date-only UTC range, state                   | borrower, lender, tool+status                   |
| loans             | One approved request, tool and participants, dates and state         | request, borrower, lender, tool, status+dueDate |
| automationEvents  | Outbox, recipient ref, type, status, attempts, next retry            | status                                          |
| notifications     | Logged mock notification                                             | event, recipient                                |
| reminders         | Daily claim and result                                               | deterministic key, loan                         |
| integrationNonces | Short-lived replay protection                                        | nonce, expiry                                   |
| auditLogs         | Sensitive administrative and lifecycle operations                    | actor                                           |

Referential data is preserved on archive. No payment, real addresses, email addresses, or other direct user-contact details are stored in Convex profile documents. All day calculations use UTC; the end date is inclusive. Required states are enforced by mutations.
