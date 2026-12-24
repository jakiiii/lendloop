# Security and privacy

- Clerk provides authentication; Convex validates signed tokens against the configured issuer and audience. The only client-provided identity data is the display-name edit; ownership, role, lender and borrower IDs derive from verified identity and stored records.
- Every protected query/mutation enforces authentication and context-specific ownership or admin access. The public catalogue explicitly projects name and category only.
- All input uses typed Convex validation and domain text/date rules. Approval checks availability within the same transaction that makes the loan and outbox.
- HMAC-SHA256 over method, path (including query string), millisecond timestamp, nonce, and exact JSON body. Separate directional keys; constant-time comparison; five-minute tolerance; replay nonce reservation and expiry. Idempotent write-backs use stable event ID and loan+UTC-date.
- Local runtime binds 3100, 3210, 3211, 5688 to loopback. Production requires TLS and an owned identity instance, not development test mode.
- .env/.env.local, backup, Clerk keyless credentials, and local state are Git-ignored. No secret belongs in browser JS, exported workflow JSON, or source repository. NEXT_PUBLIC keys are intentionally public publishable configuration, not privileged secrets.
- n8n is isolated, code nodes require only crypto; mock uses the minimum references with no email or external notification. Restrict editor access; do not enable broad code-node permissions in shared production.
- This is a take-home demo, not an OWASP certification or penetration-test guarantee. See production readiness for additional controls.
