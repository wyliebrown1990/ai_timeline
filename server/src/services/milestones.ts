import { prisma } from '../db';
import type {
  MilestoneCategory,
  CreateMilestoneDto,
  UpdateMilestoneDto,
  MilestoneResponse,
  Source,
  MilestoneLayeredContent,
} from '../../../src/types/milestone';

/**
 * Pagination options for list queries
 */
interface PaginationOptions {
  skip: number;
  limit: number;
}

/**
 * Options for milestone queries (Sprint 47)
 */
interface MilestoneQueryOptions extends PaginationOptions {
  includeContributors?: boolean;
}

/**
 * Key figure contributor info for milestone response (Sprint 47)
 */
export interface KeyFigureContributor {
  keyFigure: {
    id: string;
    canonicalName: string;
    shortBio: string;
    role: string;
    primaryOrg?: string | null;
    imageUrl?: string | null;
  };
  contributionType?: string | null;
}

/**
 * Extended milestone response with key figures (Sprint 47)
 */
export interface MilestoneWithContributors extends MilestoneResponse {
  keyFigures?: KeyFigureContributor[];
}

/**
 * Paginated response structure
 */
interface PaginatedResult {
  milestones: MilestoneWithContributors[];
  total: number;
}

/**
 * Raw milestone record from database (arrays stored as JSON strings in SQLite)
 */
interface MilestoneRecord {
  id: string;
  title: string;
  description: string;
  date: Date;
  category: string;
  significance: number;
  era: string | null;
  organization: string | null;
  contributors: string;
  sourceUrl: string | null;
  imageUrl: string | null;
  tags: string;
  sources: string;
  createdAt: Date;
  updatedAt: Date;
  // Layered content fields (Sprint 8.5)
  tldr: string | null;
  simpleExplanation: string | null;
  businessImpact: string | null;
  technicalDepth: string | null;
  historicalContext: string | null;
  whyItMattersToday: string | null;
  commonMisconceptions: string | null;
  // Prerequisite concepts (Sprint LEarn-1)
  prerequisiteConceptIds: string | null;
}

/**
 * Milestone record with included key figures (Sprint 47)
 */
interface MilestoneRecordWithKeyFigures extends MilestoneRecord {
  keyFigures?: Array<{
    contributionType: string | null;
    keyFigure: {
      id: string;
      canonicalName: string;
      shortBio: string;
      role: string;
      primaryOrg: string | null;
      imageUrl: string | null;
    };
  }>;
}

/**
 * Parse JSON string safely, returning default if parsing fails
 */
function parseJsonArray<T>(jsonString: string, defaultValue: T[] = []): T[] {
  try {
    const parsed = JSON.parse(jsonString);
    return Array.isArray(parsed) ? parsed : defaultValue;
  } catch {
    return defaultValue;
  }
}

/**
 * Get all milestones with pagination
 * Optionally includes linked key figures (Sprint 47)
 */
export async function getAll(options: MilestoneQueryOptions): Promise<PaginatedResult> {
  const includeKeyFigures = options.includeContributors ?? false;

  const [milestones, total] = await Promise.all([
    prisma.milestone.findMany({
      skip: options.skip,
      take: options.limit,
      orderBy: { date: 'asc' },
      include: includeKeyFigures
        ? {
            keyFigures: {
              include: {
                keyFigure: {
                  select: {
                    id: true,
                    canonicalName: true,
                    shortBio: true,
                    role: true,
                    primaryOrg: true,
                    imageUrl: true,
                  },
                },
              },
            },
          }
        : undefined,
    }),
    prisma.milestone.count(),
  ]);

  return {
    milestones: milestones.map((m) =>
      formatMilestoneResponse(m as MilestoneRecord, includeKeyFigures ? (m as MilestoneRecordWithKeyFigures).keyFigures : undefined)
    ),
    total,
  };
}

/**
 * Get a single milestone by ID
 */
export async function getById(id: string): Promise<MilestoneResponse | null> {
  const milestone = await prisma.milestone.findUnique({
    where: { id },
  });

  return milestone ? formatMilestoneResponse(milestone as MilestoneRecord) : null;
}

/**
 * Create a new milestone
 */
export async function create(data: CreateMilestoneDto): Promise<MilestoneResponse> {
  const milestone = await prisma.milestone.create({
    data: {
      ...(data.id && { id: data.id }), // Use custom ID if provided
      title: data.title,
      description: data.description,
      date: new Date(data.date),
      category: data.category,
      significance: data.significance,
      era: data.era || null,
      organization: data.organization || null,
      contributors: JSON.stringify(data.contributors ?? []),
      sourceUrl: data.sourceUrl || null,
      imageUrl: data.imageUrl || null,
      tags: JSON.stringify(data.tags ?? []),
      sources: JSON.stringify(data.sources ?? []),
    },
  });

  return formatMilestoneResponse(milestone as MilestoneRecord);
}

/**
 * Update an existing milestone
 */
export async function update(
  id: string,
  data: UpdateMilestoneDto
): Promise<MilestoneResponse | null> {
  try {
    const updateData: Record<string, unknown> = {};

    if (data.title !== undefined) updateData.title = data.title;
    if (data.description !== undefined) updateData.description = data.description;
    if (data.date !== undefined) updateData.date = new Date(data.date);
    if (data.category !== undefined) updateData.category = data.category;
    if (data.significance !== undefined) updateData.significance = data.significance;
    if (data.era !== undefined) updateData.era = data.era || null;
    if (data.organization !== undefined) updateData.organization = data.organization || null;
    if (data.contributors !== undefined) updateData.contributors = JSON.stringify(data.contributors);
    if (data.sourceUrl !== undefined) updateData.sourceUrl = data.sourceUrl || null;
    if (data.imageUrl !== undefined) updateData.imageUrl = data.imageUrl || null;
    if (data.tags !== undefined) updateData.tags = JSON.stringify(data.tags);
    if (data.sources !== undefined) updateData.sources = JSON.stringify(data.sources);

    const milestone = await prisma.milestone.update({
      where: { id },
      data: updateData,
    });

    return formatMilestoneResponse(milestone as MilestoneRecord);
  } catch {
    return null;
  }
}

/**
 * Delete a milestone by ID
 */
export async function remove(id: string): Promise<boolean> {
  try {
    await prisma.milestone.delete({
      where: { id },
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Get milestones by category with pagination
 */
export async function getByCategory(
  category: MilestoneCategory,
  options: PaginationOptions
): Promise<PaginatedResult> {
  const [milestones, total] = await Promise.all([
    prisma.milestone.findMany({
      where: { category },
      skip: options.skip,
      take: options.limit,
      orderBy: { date: 'asc' },
    }),
    prisma.milestone.count({
      where: { category },
    }),
  ]);

  return {
    milestones: milestones.map((m) => formatMilestoneResponse(m as MilestoneRecord)),
    total,
  };
}

/**
 * Get milestones by year with pagination
 */
export async function getByYear(
  year: number,
  options: PaginationOptions
): Promise<PaginatedResult> {
  const startDate = new Date(`${year}-01-01`);
  const endDate = new Date(`${year + 1}-01-01`);

  const [milestones, total] = await Promise.all([
    prisma.milestone.findMany({
      where: {
        date: {
          gte: startDate,
          lt: endDate,
        },
      },
      skip: options.skip,
      take: options.limit,
      orderBy: { date: 'asc' },
    }),
    prisma.milestone.count({
      where: {
        date: {
          gte: startDate,
          lt: endDate,
        },
      },
    }),
  ]);

  return {
    milestones: milestones.map((m) => formatMilestoneResponse(m as MilestoneRecord)),
    total,
  };
}

/**
 * Search query options
 */
interface SearchOptions extends PaginationOptions {
  query: string;
}

/**
 * Filter options for advanced filtering
 */
export interface FilterOptions {
  categories?: MilestoneCategory[];
  significanceLevels?: number[];
  dateStart?: Date;
  dateEnd?: Date;
  tags?: string[];
  subjectSlug?: string;
  includeSubjectChildren?: boolean;
  /** Filter by organization name (case-insensitive partial match) - Sprint TD-2 */
  organization?: string;
}

/**
 * Search result with highlighting info
 */
interface SearchResult extends MilestoneResponse {
  matchedFields: string[];
  snippet?: string;
}

/**
 * Search milestones by query string
 * Searches in title, description, organization, tags, and contributors
 */
export async function search(
  options: SearchOptions
): Promise<{ results: SearchResult[]; total: number }> {
  const { query, skip, limit } = options;
  const searchTerm = query.toLowerCase().trim();

  if (!searchTerm) {
    return { results: [], total: 0 };
  }

  // SQLite uses LIKE for text search
  const allMilestones = await prisma.milestone.findMany({
    where: {
      OR: [
        { title: { contains: searchTerm } },
        { description: { contains: searchTerm } },
        { organization: { contains: searchTerm } },
        { tags: { contains: searchTerm } },
        { contributors: { contains: searchTerm } },
      ],
    },
    orderBy: { date: 'desc' },
  });

  // Score and enhance results with match info
  const scoredResults = allMilestones.map((m) => {
    const record = m as MilestoneRecord;
    const formatted = formatMilestoneResponse(record);
    const matchedFields: string[] = [];
    let score = 0;

    // Check which fields matched and assign scores
    if (record.title.toLowerCase().includes(searchTerm)) {
      matchedFields.push('title');
      score += 10; // Title matches are most important
    }
    if (record.description.toLowerCase().includes(searchTerm)) {
      matchedFields.push('description');
      score += 5;
    }
    if (record.organization?.toLowerCase().includes(searchTerm)) {
      matchedFields.push('organization');
      score += 3;
    }
    if (record.tags.toLowerCase().includes(searchTerm)) {
      matchedFields.push('tags');
      score += 2;
    }
    if (record.contributors.toLowerCase().includes(searchTerm)) {
      matchedFields.push('contributors');
      score += 2;
    }

    // Create snippet from description
    let snippet: string | undefined;
    const descLower = record.description.toLowerCase();
    const matchIndex = descLower.indexOf(searchTerm);
    if (matchIndex !== -1) {
      const start = Math.max(0, matchIndex - 50);
      const end = Math.min(record.description.length, matchIndex + searchTerm.length + 50);
      snippet = (start > 0 ? '...' : '') +
        record.description.slice(start, end) +
        (end < record.description.length ? '...' : '');
    }

    return {
      ...formatted,
      matchedFields,
      snippet,
      _score: score,
    };
  });

  // Sort by score (descending)
  scoredResults.sort((a, b) => b._score - a._score);

  // Paginate
  const paginatedResults = scoredResults.slice(skip, skip + limit);

  // Remove internal score field
  const results = paginatedResults.map(({ _score, ...rest }) => rest);

  return {
    results,
    total: scoredResults.length,
  };
}

/**
 * Helper: Get all descendant subjects (children, grandchildren, etc.)
 * Used for subject filtering with includeSubjectChildren option
 */
async function getSubjectDescendants(
  subjectId: string
): Promise<{ id: string }[]> {
  const descendants: { id: string }[] = [];
  const queue: string[] = [subjectId];

  while (queue.length > 0) {
    const currentId = queue.shift()!;
    const children = await prisma.subject.findMany({
      where: { parentId: currentId },
      select: { id: true },
    });

    descendants.push(...children);
    queue.push(...children.map((c) => c.id));
  }

  return descendants;
}

/**
 * Get milestones with advanced filtering
 * Optionally includes linked key figures (Sprint 47)
 * Supports subject filtering via ContentSubject table (Sprint Subj-4)
 */
export async function getFiltered(
  filters: FilterOptions,
  options: MilestoneQueryOptions
): Promise<PaginatedResult> {
  const where: Record<string, unknown> = {};
  const includeKeyFigures = options.includeContributors ?? false;

  // Subject filter - get milestone IDs that match the subject
  if (filters.subjectSlug) {
    const subject = await prisma.subject.findUnique({
      where: { slug: filters.subjectSlug },
    });

    if (subject) {
      // Get subject IDs to query (including children if requested)
      let subjectIds = [subject.id];

      if (filters.includeSubjectChildren) {
        // Get all descendant subjects
        const descendants = await getSubjectDescendants(subject.id);
        subjectIds = [...subjectIds, ...descendants.map((d) => d.id)];
      }

      // Get milestone IDs that have these subjects
      const milestoneLinks = await prisma.contentSubject.findMany({
        where: {
          subjectId: { in: subjectIds },
          contentType: 'milestone',
        },
        select: { contentId: true },
        distinct: ['contentId'],
      });

      const milestoneIds = milestoneLinks.map((l) => l.contentId);

      if (milestoneIds.length === 0) {
        // No milestones match this subject
        return { milestones: [], total: 0 };
      }

      where.id = { in: milestoneIds };
    } else {
      // Subject not found, return empty
      return { milestones: [], total: 0 };
    }
  }

  // Category filter
  if (filters.categories && filters.categories.length > 0) {
    where.category = { in: filters.categories };
  }

  // Significance filter
  if (filters.significanceLevels && filters.significanceLevels.length > 0) {
    where.significance = { in: filters.significanceLevels };
  }

  // Date range filter
  if (filters.dateStart || filters.dateEnd) {
    where.date = {};
    if (filters.dateStart) {
      (where.date as Record<string, Date>).gte = filters.dateStart;
    }
    if (filters.dateEnd) {
      (where.date as Record<string, Date>).lte = filters.dateEnd;
    }
  }

  // Organization filter - Sprint TD-2: SEO landing pages
  // Case-insensitive partial match on organization field
  if (filters.organization) {
    where.organization = {
      contains: filters.organization,
      mode: 'insensitive',
    };
  }

  const [milestones, total] = await Promise.all([
    prisma.milestone.findMany({
      where,
      skip: options.skip,
      take: options.limit,
      orderBy: { date: 'desc' },
      include: includeKeyFigures
        ? {
            keyFigures: {
              include: {
                keyFigure: {
                  select: {
                    id: true,
                    canonicalName: true,
                    shortBio: true,
                    role: true,
                    primaryOrg: true,
                    imageUrl: true,
                  },
                },
              },
            },
          }
        : undefined,
    }),
    prisma.milestone.count({ where }),
  ]);

  // Filter by tags in application code (since tags is a JSON string)
  let filteredMilestones = milestones;
  if (filters.tags && filters.tags.length > 0) {
    filteredMilestones = milestones.filter((m) => {
      const milestoneTags = parseJsonArray<string>((m as MilestoneRecord).tags);
      return filters.tags!.some((tag) =>
        milestoneTags.some((t) => t.toLowerCase() === tag.toLowerCase())
      );
    });
  }

  return {
    milestones: filteredMilestones.map((m) =>
      formatMilestoneResponse(m as MilestoneRecord, includeKeyFigures ? (m as MilestoneRecordWithKeyFigures).keyFigures : undefined)
    ),
    total: filters.tags && filters.tags.length > 0 ? filteredMilestones.length : total,
  };
}

/**
 * Get all unique tags from milestones
 */
export async function getAllTags(): Promise<{ tag: string; count: number }[]> {
  const milestones = await prisma.milestone.findMany({
    select: { tags: true },
  });

  const tagCounts = new Map<string, number>();

  milestones.forEach((m) => {
    const tags = parseJsonArray<string>(m.tags as string);
    tags.forEach((tag) => {
      const normalizedTag = tag.trim();
      if (normalizedTag) {
        tagCounts.set(normalizedTag, (tagCounts.get(normalizedTag) || 0) + 1);
      }
    });
  });

  return Array.from(tagCounts.entries())
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count);
}

/**
 * Extended milestone response with optional layered content
 */
interface MilestoneResponseWithLayered extends MilestoneResponse {
  layeredContent?: MilestoneLayeredContent;
}

/**
 * Build layered content object if any fields are present
 * Returns undefined if no layered content fields are populated
 */
function buildLayeredContent(milestone: MilestoneRecord): MilestoneLayeredContent | undefined {
  // Check if any layered content field is present
  const hasLayeredContent =
    milestone.tldr ||
    milestone.simpleExplanation ||
    milestone.businessImpact ||
    milestone.technicalDepth ||
    milestone.historicalContext ||
    milestone.whyItMattersToday ||
    milestone.commonMisconceptions;

  if (!hasLayeredContent) {
    return undefined;
  }

  return {
    tldr: milestone.tldr || '',
    simpleExplanation: milestone.simpleExplanation || '',
    businessImpact: milestone.businessImpact || '',
    technicalDepth: milestone.technicalDepth || '',
    historicalContext: milestone.historicalContext || '',
    whyItMattersToday: milestone.whyItMattersToday || '',
    commonMisconceptions: milestone.commonMisconceptions || '',
  };
}

/**
 * Extended response combining layered content and key figures (Sprint 47)
 */
interface FullMilestoneResponse extends MilestoneResponseWithLayered, MilestoneWithContributors {}

/**
 * Format a Prisma milestone record to API response format
 * Handles JSON string deserialization for array fields
 * Includes layered content if available
 * Optionally includes key figures (Sprint 47)
 */
function formatMilestoneResponse(
  milestone: MilestoneRecord,
  keyFigures?: MilestoneRecordWithKeyFigures['keyFigures']
): FullMilestoneResponse {
  const response: FullMilestoneResponse = {
    id: milestone.id,
    title: milestone.title,
    description: milestone.description,
    date: milestone.date.toISOString(),
    category: milestone.category as MilestoneCategory,
    significance: milestone.significance,
    era: milestone.era,
    organization: milestone.organization,
    contributors: parseJsonArray<string>(milestone.contributors),
    sourceUrl: milestone.sourceUrl,
    imageUrl: milestone.imageUrl,
    tags: parseJsonArray<string>(milestone.tags),
    sources: parseJsonArray<Source>(milestone.sources),
    prerequisiteConceptIds: parseJsonArray<string>(milestone.prerequisiteConceptIds || '[]'),
    createdAt: milestone.createdAt.toISOString(),
    updatedAt: milestone.updatedAt.toISOString(),
  };

  // Add layered content if any fields are populated
  const layeredContent = buildLayeredContent(milestone);
  if (layeredContent) {
    response.layeredContent = layeredContent;
  }

  // Add key figures if included (Sprint 47)
  if (keyFigures && keyFigures.length > 0) {
    response.keyFigures = keyFigures.map((kf) => ({
      keyFigure: {
        id: kf.keyFigure.id,
        canonicalName: kf.keyFigure.canonicalName,
        shortBio: kf.keyFigure.shortBio,
        role: kf.keyFigure.role,
        primaryOrg: kf.keyFigure.primaryOrg,
        imageUrl: kf.keyFigure.imageUrl,
      },
      contributionType: kf.contributionType,
    }));
  }

  return response;
}

// =============================================================================
// Sprint KPC-3: Contributor Management Functions
// =============================================================================

/**
 * Person contributor info for milestone response (Sprint KPC-3)
 */
export interface PersonContributor {
  id: string;
  canonicalName: string;
  slug: string;
  imageUrl: string | null;
  role: string;
  currentRole: string | null;
  contributionType: string | null;
}

/**
 * Get contributors for a milestone (linked persons)
 */
export async function getContributors(milestoneId: string): Promise<PersonContributor[]> {
  const contributors = await prisma.milestoneContributor.findMany({
    where: { milestoneId, personId: { not: null } },
    include: {
      person: {
        select: {
          id: true,
          canonicalName: true,
          slug: true,
          imageUrl: true,
          role: true,
          currentRole: true,
        },
      },
    },
    orderBy: { id: 'asc' },
  });

  return contributors
    .filter((c) => c.person !== null)
    .map((c) => ({
      id: c.person!.id,
      canonicalName: c.person!.canonicalName,
      slug: c.person!.slug,
      imageUrl: c.person!.imageUrl,
      role: c.person!.role,
      currentRole: c.person!.currentRole,
      contributionType: c.contributionType,
    }));
}

/**
 * Add a person as a contributor to a milestone
 */
export async function addContributor(
  milestoneId: string,
  personId: string,
  contributionType: string = 'mentioned'
): Promise<{ success: boolean; error?: string }> {
  try {
    // Check if link already exists
    const existing = await prisma.milestoneContributor.findFirst({
      where: { milestoneId, personId },
    });

    if (existing) {
      return { success: false, error: 'Contributor already linked to this milestone' };
    }

    await prisma.milestoneContributor.create({
      data: {
        milestoneId,
        personId,
        contributionType,
      },
    });

    return { success: true };
  } catch (error) {
    console.error('Error adding contributor:', error);
    return { success: false, error: 'Failed to add contributor' };
  }
}

/**
 * Remove a person contributor from a milestone
 */
export async function removeContributor(
  milestoneId: string,
  personId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const existing = await prisma.milestoneContributor.findFirst({
      where: { milestoneId, personId },
    });

    if (!existing) {
      return { success: false, error: 'Contributor not found on this milestone' };
    }

    await prisma.milestoneContributor.delete({
      where: { id: existing.id },
    });

    return { success: true };
  } catch (error) {
    console.error('Error removing contributor:', error);
    return { success: false, error: 'Failed to remove contributor' };
  }
}

/**
 * Update a contributor's contribution type
 */
export async function updateContributorType(
  milestoneId: string,
  personId: string,
  contributionType: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const existing = await prisma.milestoneContributor.findFirst({
      where: { milestoneId, personId },
    });

    if (!existing) {
      return { success: false, error: 'Contributor not found on this milestone' };
    }

    await prisma.milestoneContributor.update({
      where: { id: existing.id },
      data: { contributionType },
    });

    return { success: true };
  } catch (error) {
    console.error('Error updating contributor type:', error);
    return { success: false, error: 'Failed to update contribution type' };
  }
}

/**
 * Get milestone by ID with linked person contributors (Sprint KPC-3)
 */
export async function getByIdWithContributors(id: string): Promise<(MilestoneResponse & { linkedContributors: PersonContributor[] }) | null> {
  const milestone = await prisma.milestone.findUnique({
    where: { id },
    include: {
      keyFigures: {
        where: { personId: { not: null } },
        include: {
          person: {
            select: {
              id: true,
              canonicalName: true,
              slug: true,
              imageUrl: true,
              role: true,
              currentRole: true,
            },
          },
        },
      },
    },
  });

  if (!milestone) return null;

  const formatted = formatMilestoneResponse(milestone as MilestoneRecord);

  const linkedContributors: PersonContributor[] = milestone.keyFigures
    .filter((kf) => kf.person !== null)
    .map((kf) => ({
      id: kf.person!.id,
      canonicalName: kf.person!.canonicalName,
      slug: kf.person!.slug,
      imageUrl: kf.person!.imageUrl,
      role: kf.person!.role,
      currentRole: kf.person!.currentRole,
      contributionType: kf.contributionType,
    }));

  return { ...formatted, linkedContributors };
}

// =============================================================================
// Sprint SEO-3: Linked Glossary Terms
// =============================================================================

/**
 * Glossary term linked to a milestone
 */
export interface MilestoneLinkedTerm {
  id: string;
  term: string;
  slug: string | null;
  shortDefinition: string;
  category: string;
  relevanceNote: string | null;
}

/**
 * Get glossary terms linked to a milestone
 */
export async function getLinkedTerms(milestoneId: string): Promise<MilestoneLinkedTerm[]> {
  const links = await prisma.milestoneGlossaryTerm.findMany({
    where: { milestoneId },
    include: {
      glossaryTerm: {
        select: {
          id: true,
          term: true,
          slug: true,
          shortDefinition: true,
          category: true,
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  return links.map((link) => ({
    id: link.glossaryTerm.id,
    term: link.glossaryTerm.term,
    slug: link.glossaryTerm.slug,
    shortDefinition: link.glossaryTerm.shortDefinition,
    category: link.glossaryTerm.category,
    relevanceNote: link.relevanceNote,
  }));
}

/**
 * Add a glossary term link to a milestone
 */
export async function addLinkedTerm(
  milestoneId: string,
  glossaryTermId: string,
  relevanceNote: string | null
): Promise<{ success: boolean; error?: string }> {
  try {
    // Check if link already exists
    const existing = await prisma.milestoneGlossaryTerm.findUnique({
      where: {
        milestoneId_glossaryTermId: { milestoneId, glossaryTermId },
      },
    });

    if (existing) {
      return { success: false, error: 'Term is already linked to this milestone' };
    }

    // Check if glossary term exists
    const term = await prisma.glossaryTerm.findUnique({
      where: { id: glossaryTermId },
    });

    if (!term) {
      return { success: false, error: 'Glossary term not found' };
    }

    await prisma.milestoneGlossaryTerm.create({
      data: {
        milestoneId,
        glossaryTermId,
        relevanceNote,
      },
    });

    return { success: true };
  } catch (error) {
    console.error('Error adding linked term:', error);
    return { success: false, error: 'Failed to add linked term' };
  }
}

/**
 * Remove a glossary term link from a milestone
 */
export async function removeLinkedTerm(
  milestoneId: string,
  glossaryTermId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const existing = await prisma.milestoneGlossaryTerm.findUnique({
      where: {
        milestoneId_glossaryTermId: { milestoneId, glossaryTermId },
      },
    });

    if (!existing) {
      return { success: false, error: 'Linked term not found on this milestone' };
    }

    await prisma.milestoneGlossaryTerm.delete({
      where: { id: existing.id },
    });

    return { success: true };
  } catch (error) {
    console.error('Error removing linked term:', error);
    return { success: false, error: 'Failed to remove linked term' };
  }
}

/**
 * Aggregate milestone stats for the admin dashboard.
 * Computed in the database so counts stay accurate regardless of list pagination caps.
 */
export interface MilestoneDashboardStats {
  total: number;
  addedLast30Days: number;
  byCategory: Record<string, number>;
  earliestYear: number | null;
  latestYear: number | null;
  recentlyAdded: Array<{ id: string; title: string; date: string; category: string; createdAt: string }>;
}

export async function getDashboardStats(): Promise<MilestoneDashboardStats> {
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const [total, addedLast30Days, categoryGroups, dateRange, recent] = await Promise.all([
    prisma.milestone.count(),
    prisma.milestone.count({ where: { createdAt: { gte: thirtyDaysAgo } } }),
    prisma.milestone.groupBy({ by: ['category'], _count: { _all: true } }),
    prisma.milestone.aggregate({ _min: { date: true }, _max: { date: true } }),
    prisma.milestone.findMany({
      orderBy: { createdAt: 'desc' },
      take: 5,
      select: { id: true, title: true, date: true, category: true, createdAt: true },
    }),
  ]);

  const byCategory: Record<string, number> = {};
  for (const group of categoryGroups) {
    byCategory[group.category] = group._count._all;
  }

  return {
    total,
    addedLast30Days,
    byCategory,
    earliestYear: dateRange._min.date ? dateRange._min.date.getUTCFullYear() : null,
    latestYear: dateRange._max.date ? dateRange._max.date.getUTCFullYear() : null,
    recentlyAdded: recent.map((m) => ({
      id: m.id,
      title: m.title,
      date: m.date.toISOString(),
      category: m.category,
      createdAt: m.createdAt.toISOString(),
    })),
  };
}
