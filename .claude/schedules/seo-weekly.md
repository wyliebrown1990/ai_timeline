# SEO Automation Retired

The owner retired all SEO automation on 2026-09-28:

- SEO Weekly Digest, including the Codex automation and local fallback launchers.
- Weekly Google Search Console collection.
- Tuesday automatic blog publishing.

Their EventBridge schedules, Lambda invocation permissions, and dedicated
CloudWatch alarms and metric filters have been removed from production and
`infra/template.yaml`. No SEO schedule should be installed or restored.

The GSC OAuth credentials, Serper API key, and obsolete configuration/run-status
parameters have been deleted from SSM. Google reported the GSC refresh token was
already invalid during revocation. The npm OAuth setup/rotation and backfill
shortcuts have been removed. Do not rotate credentials or run legacy SEO Lambda
actions as routine maintenance.

The nonsecret `seo-agent-paused` and `seo-editorial-paused` settings remain `true`
as safeguards for legacy authenticated admin services. They are Standard SSM
parameters, not scheduled jobs. The `seo-editorial-sender-email` setting is still
used by the shared site-alert relay and must not be deleted without migrating
that consumer.

Manual blog publishing, existing posts, the public site, news ingestion, quiz
jobs, and shared operational alerts remain available. Historical SEO database
records and authenticated admin code were retained; no shared Lambda, database,
or site hosting resource was removed.

See `.claude/reference/seo-weekly-digest-retirement.md` for the deployment and
verification record. Re-enabling any retired automation requires a new explicit
owner request.
