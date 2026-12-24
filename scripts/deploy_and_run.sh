#!/usr/bin/env bash
set -Eeuo pipefail
cd "$(dirname "$0")/.."
mkdir -p backup
chmod 700 backup
case "${1:-help}" in
  up)
    python3 scripts/local_convex.py start
    docker compose up -d --build
    ;;
  update-backend)
    python3 scripts/local_convex.py stop
    trap 'python3 scripts/local_convex.py start' EXIT
    CONVEX_AGENT_MODE=anonymous npx convex dev --once --typecheck enable
    ;;
  stop|down)
    docker compose stop
    python3 scripts/local_convex.py stop
    ;;
  status)
    docker compose ps
    for port in 3100 3210 3211 5688; do ss -ltn | grep -E ":$port\b" || true; done
    ;;
  logs)
    docker compose logs --tail 100 -f "${2:-web}"
    ;;
  health)
    curl --fail --max-time 5 -s http://localhost:3100/ -o /dev/null && echo 'Web ready'
    curl --fail --max-time 5 -s http://127.0.0.1:3210/version -o /dev/null && echo 'Convex ready'
    curl --fail --max-time 5 -s http://localhost:5688/healthz/readiness -o /dev/null && echo 'n8n ready'
    ;;
  import-workflows)
    # Only the dedicated LendLoop n8n service is affected.
    docker compose exec -T n8n n8n import:workflow --separate --input=/workflows
    docker compose exec -T n8n n8n publish:workflow --id=LendLoopErr00001
    docker compose exec -T n8n n8n publish:workflow --id=LendLoopReq00001
    docker compose exec -T n8n n8n publish:workflow --id=LendLoopDue00001
    docker compose restart n8n
    ;;
  test)
    npm run lint
    npm run typecheck
    npm test
    ;;
  help|*)
    printf 'Usage: %s {up|update-backend|stop|down|status|logs [web|n8n]|health|import-workflows|test}\n' "$0"
    ;;
esac
