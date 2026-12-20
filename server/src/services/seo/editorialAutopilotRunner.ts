import { getSerperUsageSummary, type SerperUsageSummary } from './serperClient';
import {
  isEditorialPaused,
  getLatestEditorialRunStatus,
  setLatestEditorialRunStatus,
  type SeoEditorialRunStatusRecord,
} from './editorialRunStatus';
import {
  canAutoPublishEditorialOpportunity,
  loadEditorialOpportunityBacklog,
  selectEditorialOpportunities,
  type DeferredEditorialOpportunity,
  type EditorialOpportunity,
} from './editorialOpportunitySelector';
import { sendEditorialRecapEmail } from './editorialEmail';
import {
  processEditorialOpportunity,
  type ProcessEditorialOpportunityResult,
} from './editorialBlogDraft';

const DIGEST_URL = 'https://letaiexplainai.com/admin/seo-insights';
const PROPOSALS_URL = 'https://letaiexplainai.com/admin/seo-insights/proposals';
const PORTFOLIO_URL = 'https://letaiexplainai.com/admin/seo-insights/portfolio';
const DEFAULT_MAX_POSTS = 3;
const DEFAULT_MAX_AUTO_PUBLISH = 3;
const DEFAULT_MIN_PUBLISHED = 1;
const DEFAULT_MAX_CANDIDATES = 8;
const MAX_PERSISTED_SKIPPED_ITEMS = 5;
const MAX_PERSISTED_TITLE_LENGTH = 140;
const MAX_PERSISTED_REASON_LENGTH = 220;

export interface SeoEditorialTuesdayRunOptions {
  dryRun?: boolean;
  force?: boolean;
  maxPosts?: number;
  maxAutoPublish?: number;
  sendTestEmail?: boolean;
  now?: Date;
}

export interface SingleEditorialOpportunityRunOptions {
  opportunityId: string;
  weekStart: string;
  force?: boolean;
}

export interface SeoEditorialTuesdayDecision {
  id: string;
  sourceType: 'proposal' | 'keyword';
  action: 'auto_publish' | 'draft_only' | 'skipped';
  status: 'planned' | 'draft_created' | 'auto_published' | 'skipped' | 'failed';
  title: string;
  reason: string;
  postId?: string | null;
  publicUrl?: string | null;
  adminUrl?: string | null;
  sourceUrl?: string | null;
}

export interface SeoEditorialTuesdayRunSummary {
  status: 'success' | 'warning' | 'failed' | 'skipped';
  startedAt: string;
  completedAt: string;
  weekStart: string | null;
  dryRun: boolean;
  paused: boolean;
  alreadyCompleted: boolean;
  selectedCount: number;
  publishedCount: number;
  draftCount: number;
  skippedCount: number;
  emailedCount: number;
  failedCount: number;
  digestUrl: string;
  errorMessage: string | null;
  serper: SerperUsageSummary | null;
  decisions: SeoEditorialTuesdayDecision[];
}

function toIso(value: Date): string {
  return value.toISOString();
}

function normalizeWeekStart(value: string | null | undefined): string | null {
  return value ? value.slice(0, 10) : null;
}

/**
 * Editorial idempotency key: the Monday (UTC) of the calendar week the run fires in.
 *
 * This is deliberately independent of Google Search Console. Publishing is news-led and
 * does not require GSC (see .claude/schedules/seo-weekly.md). Keying idempotency on the run's
 * own calendar week — rather than GSC's `lastWeekCovered` — means a stalled GSC ingest can no
 * longer freeze the key and make every subsequent Tuesday self-skip as "already completed".
 */
function getEditorialWeekStart(now: Date): string {
  const utcMidnight = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const daysSinceMonday = (utcMidnight.getUTCDay() + 6) % 7; // 0=Sun..6=Sat -> days since Monday
  utcMidnight.setUTCDate(utcMidnight.getUTCDate() - daysSinceMonday);
  return utcMidnight.toISOString().slice(0, 10);
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Unknown error';
}

function clampCap(value: number | undefined, fallback: number, max: number): number {
  if (value === undefined) return fallback;
  if (!Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(max, Math.floor(value)));
}

function selectedDecision(opportunity: EditorialOpportunity): SeoEditorialTuesdayDecision {
  return {
    id: opportunity.id,
    sourceType: opportunity.sourceType,
    action: opportunity.action,
    status: 'planned',
    title: opportunity.title,
    reason: 'Selected for Tuesday editorial automation; drafting/publishing remains gated by the next implementation slice.',
    sourceUrl: buildSourceUrl(opportunity.sourceType),
  };
}

function buildSourceUrl(sourceType: SeoEditorialTuesdayDecision['sourceType']): string {
  return sourceType === 'keyword' ? PORTFOLIO_URL : PROPOSALS_URL;
}

function processedDecision(result: ProcessEditorialOpportunityResult): SeoEditorialTuesdayDecision {
  return {
    id: result.id,
    sourceType: result.sourceType,
    action: result.status === 'skipped_by_gate' ? 'skipped' : result.action,
    status: result.status === 'skipped_by_gate' ? 'skipped' : result.status,
    title: result.title,
    reason: result.reason,
    postId: result.postId,
    publicUrl: result.publicUrl,
    adminUrl: result.adminUrl,
    sourceUrl: buildSourceUrl(result.sourceType),
  };
}

function deferredDecision(row: DeferredEditorialOpportunity): SeoEditorialTuesdayDecision {
  return {
    id: row.id,
    sourceType: row.sourceType,
    action: 'skipped',
    status: 'skipped',
    title: row.title,
    reason: row.reason,
    sourceUrl: buildSourceUrl(row.sourceType),
  };
}

function truncateForStatus(value: string, maxLength: number): string {
  if (value.length <= maxLength) {
    return value;
  }

  return `${value.slice(0, maxLength - 1)}…`;
}

function toPersistedItem(decision: SeoEditorialTuesdayDecision): SeoEditorialRunStatusRecord['items'][number] {
  return {
    id: decision.id,
    sourceType: decision.sourceType,
    action: decision.status === 'auto_published'
      ? 'auto_published'
      : decision.status === 'draft_created'
        ? 'draft_for_review'
        : 'skipped_by_gate',
    title: truncateForStatus(decision.title, MAX_PERSISTED_TITLE_LENGTH),
    publicUrl: decision.status === 'auto_published' ? decision.publicUrl ?? null : null,
    adminUrl: decision.adminUrl ?? null,
    sourceUrl: decision.sourceUrl ?? buildSourceUrl(decision.sourceType),
    reason: truncateForStatus(decision.reason, MAX_PERSISTED_REASON_LENGTH),
  };
}

function buildPersistedItems(
  decisions: SeoEditorialTuesdayDecision[],
): SeoEditorialRunStatusRecord['items'] {
  const actioned = decisions
    .filter((decision) => decision.status !== 'skipped')
    .map(toPersistedItem);
  const skipped = decisions
    .filter((decision) => decision.status === 'skipped')
    .slice(0, MAX_PERSISTED_SKIPPED_ITEMS)
    .map(toPersistedItem);

  return [...actioned, ...skipped];
}

async function processSelectedSequentially(input: {
  opportunities: EditorialOpportunity[];
  weekStart: string;
  force: boolean;
  maxCreatedPosts: number;
  maxAutoPublish: number;
  minPublished: number;
}): Promise<SeoEditorialTuesdayDecision[]> {
  const decisions: SeoEditorialTuesdayDecision[] = [];
  let createdCount = 0;
  let publishedCount = 0;

  for (const opportunity of input.opportunities) {
    const effectiveOpportunity: EditorialOpportunity = (
      publishedCount < input.minPublished
      && publishedCount < input.maxAutoPublish
      && opportunity.action === 'draft_only'
      && canAutoPublishEditorialOpportunity(opportunity)
    )
      ? { ...opportunity, action: 'auto_publish' }
      : opportunity;
    const result = await processEditorialOpportunity(effectiveOpportunity, {
      weekStart: input.weekStart,
      force: input.force,
    });
    const decision = processedDecision(result);
    decisions.push(decision);

    if (decision.status === 'auto_published') {
      createdCount += 1;
      publishedCount += 1;
    } else if (decision.status === 'draft_created') {
      createdCount += 1;
    }

    if (createdCount >= input.maxCreatedPosts && publishedCount >= input.minPublished) {
      break;
    }
  }

  return decisions;
}

async function persistRunStatus(summary: SeoEditorialTuesdayRunSummary): Promise<void> {
  if (summary.dryRun || summary.status === 'skipped') {
    return;
  }

  const record: SeoEditorialRunStatusRecord = {
    status: summary.paused ? 'paused' : summary.status === 'failed' ? 'failed' : summary.status === 'warning' ? 'warning' : 'success',
    startedAt: summary.startedAt,
    completedAt: summary.completedAt,
    weekStart: summary.weekStart ? `${summary.weekStart}T00:00:00.000Z` : null,
    publishedCount: summary.publishedCount,
    draftCount: summary.draftCount,
    skippedCount: summary.skippedCount,
    emailStatus: summary.emailedCount > 0 ? 'sent' : summary.errorMessage ? 'failed' : 'not_attempted',
    digestUrl: summary.digestUrl,
    errorMessage: summary.errorMessage,
    items: buildPersistedItems(summary.decisions),
  };

  await setLatestEditorialRunStatus(record);
}

export async function runSingleEditorialOpportunity(
  options: SingleEditorialOpportunityRunOptions,
): Promise<ProcessEditorialOpportunityResult> {
  const backlog = await loadEditorialOpportunityBacklog();
  const selection = selectEditorialOpportunities({
    ...backlog,
    maxPosts: DEFAULT_MAX_POSTS,
    maxAutoPublish: DEFAULT_MAX_AUTO_PUBLISH,
  });

  const opportunity = selection.selected.find((row) => row.id === options.opportunityId);
  if (!opportunity) {
    const deferred = selection.deferred.find((row) => row.id === options.opportunityId);
    if (deferred) {
      throw new Error(`Opportunity ${options.opportunityId} is currently deferred: ${deferred.reason}`);
    }
    throw new Error(`Opportunity ${options.opportunityId} is not currently selected for Tuesday editorial automation.`);
  }

  return processEditorialOpportunity(opportunity, {
    weekStart: options.weekStart,
    force: options.force ?? true,
  });
}

export async function runSeoEditorialTuesday(
  options: SeoEditorialTuesdayRunOptions = {},
): Promise<SeoEditorialTuesdayRunSummary> {
  const now = options.now ?? new Date();
  const startedAt = toIso(now);
  const dryRun = options.dryRun ?? false;
  // Idempotency key is the run's own editorial calendar week, not GSC state. Set it up front so
  // failure summaries carry it too.
  const weekStart: string = getEditorialWeekStart(now);
  let paused = false;
  let serper: SerperUsageSummary | null = null;

  try {
    const [pausedState, latestRun, serperSummary] = await Promise.all([
      isEditorialPaused(),
      getLatestEditorialRunStatus(),
      getSerperUsageSummary(now),
    ]);
    paused = pausedState;
    serper = serperSummary;

    if (
      !dryRun &&
      !options.force &&
      latestRun?.status === 'success' &&
      normalizeWeekStart(latestRun.weekStart) === weekStart
    ) {
      return {
        status: 'skipped',
        startedAt,
        completedAt: toIso(options.now ?? new Date()),
        weekStart,
        dryRun,
        paused,
        alreadyCompleted: true,
        selectedCount: 0,
        publishedCount: 0,
        draftCount: 0,
        skippedCount: 0,
        emailedCount: 0,
        failedCount: 0,
        digestUrl: DIGEST_URL,
        errorMessage: null,
        serper,
        decisions: [],
      };
    }

    const maxPosts = clampCap(options.maxPosts, DEFAULT_MAX_POSTS, DEFAULT_MAX_POSTS);
    const maxAutoPublish = clampCap(options.maxAutoPublish, DEFAULT_MAX_AUTO_PUBLISH, DEFAULT_MAX_AUTO_PUBLISH);
    const backlog = await loadEditorialOpportunityBacklog();
    const selection = selectEditorialOpportunities({
      ...backlog,
      maxPosts: paused ? 0 : maxPosts,
      maxAutoPublish,
      maxCandidates: paused ? 0 : DEFAULT_MAX_CANDIDATES,
    });
    const processed = dryRun || paused
      ? selection.selected.map(selectedDecision)
      : await processSelectedSequentially({
          opportunities: selection.selected,
          weekStart,
          force: options.force ?? false,
          maxCreatedPosts: maxPosts,
          maxAutoPublish,
          minPublished: DEFAULT_MIN_PUBLISHED,
        });
    const deferred = selection.deferred.map(deferredDecision);
    const pausedDecision: SeoEditorialTuesdayDecision[] = paused
      ? [{
          id: 'seo-editorial-paused',
          sourceType: 'proposal',
          action: 'skipped',
          status: 'skipped',
          title: 'Tuesday editorial autopilot paused',
          reason: 'Pause switch is enabled; no drafts, posts, proposal mutations, or emails were created.',
          sourceUrl: PROPOSALS_URL,
        }]
      : [];

    const summary: SeoEditorialTuesdayRunSummary = {
      status: 'success',
      startedAt,
      completedAt: toIso(options.now ?? new Date()),
      weekStart,
      dryRun,
      paused,
      alreadyCompleted: false,
      selectedCount: selection.selected.length,
      publishedCount: processed.filter((decision) => decision.status === 'auto_published').length,
      draftCount: processed.filter((decision) => decision.status === 'draft_created').length,
      skippedCount: deferred.length + pausedDecision.length + processed.filter((decision) => decision.status === 'skipped').length,
      emailedCount: 0,
      failedCount: processed.filter((decision) => decision.status === 'failed').length,
      digestUrl: DIGEST_URL,
      errorMessage: processed.some((decision) => decision.status === 'failed')
        ? 'One or more Tuesday editorial opportunities failed.'
        : null,
      serper,
      decisions: [
        ...processed,
        ...deferred,
        ...pausedDecision,
      ],
    };

    if (summary.failedCount > 0) {
      summary.status = summary.publishedCount > 0 || summary.draftCount > 0 ? 'warning' : 'failed';
    }

    if (!dryRun || options.sendTestEmail) {
      const emailResult = await sendEditorialRecapEmail(summary);
      summary.emailedCount = emailResult.sent ? 1 : 0;
      if (!emailResult.sent) {
        summary.errorMessage = emailResult.errorMessage;
        if (!dryRun) {
          summary.status = 'warning';
        }
      }
    }

    // Observability guard: the whole point of this runner is to publish at least one post per
    // active week. If an active (non-paused, non-dry) run publishes nothing, emit a stable,
    // greppable marker so CloudWatch can alarm instead of the failure going silent for weeks.
    if (!dryRun && !paused && summary.publishedCount === 0) {
      console.warn(
        `[SEO Editorial Tuesday] OPERATOR ACTION: active run for week ${weekStart} published 0 posts ` +
          `(selected=${summary.selectedCount}, drafts=${summary.draftCount}, ` +
          `skipped=${summary.skippedCount}, failed=${summary.failedCount}). Investigate ${DIGEST_URL}`,
      );
    }

    await persistRunStatus(summary);
    return summary;
  } catch (error) {
    const summary: SeoEditorialTuesdayRunSummary = {
      status: 'failed',
      startedAt,
      completedAt: toIso(options.now ?? new Date()),
      weekStart,
      dryRun,
      paused,
      alreadyCompleted: false,
      selectedCount: 0,
      publishedCount: 0,
      draftCount: 0,
      skippedCount: 0,
      emailedCount: 0,
      failedCount: 1,
      digestUrl: DIGEST_URL,
      errorMessage: getErrorMessage(error),
      serper,
      decisions: [],
    };
    await persistRunStatus(summary);
    throw error;
  }
}
