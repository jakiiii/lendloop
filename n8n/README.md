# LendLoop workflows

Run the dedicated stack and provision its local owner, then run `../scripts/deploy_and_run.sh import-workflows` from the repository root (or the equivalent CLI commands documented in docs/AUTOMATION.md). The actual sanitized exports are in exported/. Exported active flags are false so importing never silently activates a workflow. Explicitly publish all three workflows after configuration. The error workflow must be published before the two main workflows that reference it. All secrets are read from local environment variables at runtime. Never export credentials.
