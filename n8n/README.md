# LendLoop workflows

Run the dedicated stack and provision its local owner, then run `../scripts/deploy_and_run.sh import-workflows` from the repository root (or the equivalent CLI commands documented in docs/AUTOMATION.md). The actual sanitized exports are in exported/. Exported active flags are false so importing never silently activates a workflow. Explicitly publish the two required workflows after configuration; the error workflow is referenced in their settings. All secrets are read from local environment variables at runtime. Never export credentials.
