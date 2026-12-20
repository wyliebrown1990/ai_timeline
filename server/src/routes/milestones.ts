import { Router } from 'express';
import * as milestonesController from '../controllers/milestones';
import * as prerequisiteController from '../controllers/prerequisites';
import { requireAdmin } from '../middleware/auth';

const router = Router();

/**
 * Milestone API routes
 * All routes are prefixed with /api/milestones
 *
 * Note: Specific routes (search, filter, tags, category, year) must come
 * BEFORE the :id route to avoid Express matching them as IDs
 */

// GET /api/milestones - List all milestones with pagination
router.get('/', milestonesController.getAllMilestones);

// GET /api/milestones/search - Search milestones by query
router.get('/search', milestonesController.searchMilestones);

// GET /api/milestones/filter - Advanced filtering
router.get('/filter', milestonesController.filterMilestones);

// GET /api/milestones/tags - Get all unique tags
router.get('/tags', milestonesController.getTags);

// GET /api/milestones/stats - Aggregate dashboard stats (Admin only)
router.get('/stats', requireAdmin, milestonesController.getDashboardStats);

// GET /api/milestones/export - Export milestones as JSON or CSV (Sprint TD-4)
router.get('/export', milestonesController.exportMilestones);

// GET /api/milestones/category/:category - Filter milestones by category
router.get('/category/:category', milestonesController.getMilestonesByCategory);

// GET /api/milestones/year/:year - Filter milestones by year
router.get('/year/:year', milestonesController.getMilestonesByYear);

// GET /api/milestones/:id - Get a single milestone by ID
router.get('/:id', milestonesController.getMilestoneById);

// GET /api/milestones/:id/linked-persons - Get linked person contributors (Sprint KPC-3)
router.get('/:id/linked-persons', milestonesController.getContributors);

// GET /api/milestones/:id/linked-terms - Get linked glossary terms (Sprint SEO-3)
router.get('/:id/linked-terms', milestonesController.getLinkedTerms);

// Sprint LEarn-1: Prerequisite concept routes
// GET /api/milestones/:id/prerequisites - Get prerequisite concepts for a milestone
router.get('/:id/prerequisites', prerequisiteController.getMilestonePrerequisites);

// GET /api/milestones/:id/prerequisites/full - Get all prerequisites (including nested)
router.get('/:id/prerequisites/full', prerequisiteController.getFullMilestonePrerequisites);

// POST /api/milestones - Create a new milestone (Admin only)
router.post('/', requireAdmin, milestonesController.createMilestone);

// PUT /api/milestones/:id - Update an existing milestone (Admin only)
router.put('/:id', requireAdmin, milestonesController.updateMilestone);

// DELETE /api/milestones/:id - Delete a milestone (Admin only)
router.delete('/:id', requireAdmin, milestonesController.deleteMilestone);

// Sprint KPC-3: Person contributor management (Admin only)
// POST /api/milestones/:id/linked-persons - Add a person contributor
router.post('/:id/linked-persons', requireAdmin, milestonesController.addContributor);

// DELETE /api/milestones/:id/linked-persons/:personId - Remove a person contributor
router.delete('/:id/linked-persons/:personId', requireAdmin, milestonesController.removeContributor);

// GET /api/milestones/:id/with-contributors - Get milestone with linked contributors (Admin only)
router.get('/:id/with-contributors', requireAdmin, milestonesController.getMilestoneWithContributors);

// PUT /api/milestones/:id/prerequisites - Update prerequisite concepts (Admin only)
router.put('/:id/prerequisites', requireAdmin, prerequisiteController.updateMilestonePrerequisites);

// Sprint SEO-3: Glossary term links management (Admin only)
// POST /api/milestones/:id/linked-terms - Add a glossary term link
router.post('/:id/linked-terms', requireAdmin, milestonesController.addLinkedTerm);

// DELETE /api/milestones/:id/linked-terms/:termId - Remove a glossary term link
router.delete('/:id/linked-terms/:termId', requireAdmin, milestonesController.removeLinkedTerm);

export default router;
