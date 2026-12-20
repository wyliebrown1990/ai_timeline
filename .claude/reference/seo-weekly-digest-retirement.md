# SEO Automation Retirement

Retired on 2026-09-28 at the owner's request. Scope includes SEO Weekly Digest,
Search Console collection, and Tuesday automatic blog publishing. Manual blog
publishing and the public site must remain available.

## Production Changes

- Deleted Codex automation `seo-weekly-digest` through the app.
- Deleted CloudFormation resources `SeoWeeklyDigestRule` and
  `SeoWeeklyDigestPermission` from stack `ai-timeline-prod` in `us-east-1`.
- Reviewed and executed change set `retire-seo-weekly-digest-20260928` containing
  exactly those two removals. Stack reached `UPDATE_COMPLETE`.
- Verified EventBridge rule `ai-timeline-seo-digest-schedule-prod` is absent and
  the shared ingestion Lambda no longer grants its invocation permission.
- Found no installed `com.letaiexplainai.seo-weekly-digest` launchd job or plist.

The production stack update was derived from the deployed template and retained
all other resources and deployed Lambda code. No backend application deployment
or database deletion was performed. Existing SEO records and legacy authenticated
SEO services remain; this is retirement of scheduled automation, not removal of
the entire SEO administration subsystem. An AWS principal with direct Lambda
invocation privileges can still invoke legacy actions.

## Repository Changes

- Removed the digest resources from `infra/template.yaml` so deployments do not
  recreate them.
- Removed the manual digest launcher and launchd installer/example.
- Removed the automatic digest invocation from the GSC OAuth rotation helper;
  `--run-digest` now fails before credentials or AWS are accessed.
- Updated operational references to mark the digest retired.

## Verification

- No digest resources remain in the CloudFormation resource list.
- No digest EventBridge trigger or Lambda resource-policy permission remains.
- No AI Timeline EventBridge Scheduler schedules were found.
- Homepage and `/blog` both returned HTTP 200.
- All three `gscRunStatus` unit tests passed; `git diff --check` passed.

## Remaining Automation Retirement

The owner subsequently confirmed retirement of GSC collection and Tuesday
editorial publishing. Change set `retire-remaining-seo-automation-20260928`
was reviewed to contain exactly eight additional removals:

- `GscWeeklyIngestRule` and `GscWeeklyIngestPermission`.
- `SeoTuesdayEditorialRule` and `SeoTuesdayEditorialPermission`.
- `GscOperatorActionAlarm` and `GscOperatorActionMetricFilter`.
- `SeoEditorialZeroPublishAlarm` and `SeoEditorialZeroPublishMetricFilter`.

The stack reached `UPDATE_COMPLETE`. Live verification found no SEO/GSC stack
resources, EventBridge rules, invocation permissions, alarms, or metric filters.
Only the shared API, ingestion, and public metadata Lambda functions exist for
this project in the production region. The remaining schedules are daily news
ingestion and the two quiz jobs.

Removed eight SSM parameters: `gsc-oauth-credentials-json`, `gsc-site-url`,
`gsc-last-run`, `serper-api-key`, `serper-pricing-json`,
`seo-editorial-recap-email`, `seo-agent-last-run`, and `seo-editorial-last-run`,
all under `/ai-timeline/prod/`. Google returned `invalid_token` when revocation
of the GSC refresh token was attempted. Secrets were not printed or saved.
Removing the Serper key from AWS is not a provider-side account cancellation
or key revocation; no Serper billing-account change is claimed.

The two nonsecret Standard SSM pause flags remain `true` to prevent legacy
admin automation from mutating content. `seo-editorial-sender-email` remains
because the shared site-alert relay also uses it. npm GSC OAuth and backfill
shortcuts were removed. No local matching Codex/launchd jobs or user crontab
were found.

Authenticated `GET /api/admin/blog` and `GET /api/admin/seo/health` returned 200.
Health confirmed the SEO agent paused and Serper unconfigured/disabled. Both
pause parameters were verified `true`. The public homepage and blog returned
200. No publishing write was needed for verification.

Shared application services, database, historical records, and logs were
preserved. The shared ingestion log group has 30-day retention. Site hosting,
news ingestion, and quiz jobs can still incur charges; this retirement does not
make the AWS account free of charges.

No dedicated digest Lambda, database, log group, IAM role, or paid alarm existed
in the deployed stack. Removing shared infrastructure would affect other site
features. No unrelated working-tree changes were deployed or reverted.
