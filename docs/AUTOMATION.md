# Automation

Two required workflows plus an error handler are created on the **dedicated** LendLoop instance: not the user's existing n8n. JSON sources in n8n/ and sanitized actual exports in n8n/exported/.

1. Request notification: Convex mutation persists status and unique event, schedules an internal action. The action signs the payload, sends to n8n, which validates exact body and freshness and calls the signed result endpoint. Convex logs one mock notification per event. There are no real email/Slack/Discord deliveries.
2. Overdue reminders: daily 09:00 UTC or manual test trigger. Signed GET pages current overdue active loan references. Loop claims each daily reminder key, logs a mock result and writes back a signed status. Re-running for the same UTC date skips an already-sent claim. Returned loans are skipped.
3. Error handler: sanitizes workflow/execution metadata; n8n execution history exposes failures. Convex outbox exposes attempts and failure state on admin UI. Retry delays 30s, 2m, 10m, 30m; permanent invalid requests are not retried. A local Convex recovery cron revisits stale pending events.

Manual run:

```bash
docker compose exec -T -e N8N_RUNNERS_BROKER_PORT=5691 n8n n8n execute --id=LendLoopDue00001
```

The command's raw output may contain ephemeral signed headers; do not publish raw logs. Use the app's admin activity and n8n execution status for reporting.
