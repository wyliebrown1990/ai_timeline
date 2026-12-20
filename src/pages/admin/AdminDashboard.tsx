import { useEffect, useState, useCallback } from 'react';
import { BarChart3, ClipboardCheck, Clock, Newspaper, Plus, Rss, TrendingUp } from 'lucide-react';
import { Link } from 'react-router-dom';
import { MilestoneCategory } from '../../types/milestone';
import { categoryLabels } from '../../utils/timelineUtils';
import {
  milestonesApi,
  reviewApi,
  sourcesApi,
  type MilestoneDashboardStats,
  type QueueCounts,
  type NewsSource,
} from '../../services/api';
import { IngestionMonitoringPanel } from '../../components/admin/IngestionMonitoringPanel';

/**
 * Admin dashboard with overview statistics and quick actions
 */
export function AdminDashboard() {
  const [milestoneStats, setMilestoneStats] = useState<MilestoneDashboardStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [reviewCounts, setReviewCounts] = useState<QueueCounts | null>(null);
  const [sources, setSources] = useState<NewsSource[]>([]);

  const loadReviewCounts = useCallback(async () => {
    try {
      const counts = await reviewApi.getCounts();
      setReviewCounts(counts);
    } catch (error) {
      console.error('Failed to load review counts:', error);
    }
  }, []);

  const loadSources = useCallback(async () => {
    try {
      const response = await sourcesApi.getAll();
      setSources(response.data);
    } catch (error) {
      console.error('Failed to load sources:', error);
    }
  }, []);

  const loadMilestoneStats = useCallback(async () => {
    try {
      const response = await milestonesApi.getDashboardStats();
      setMilestoneStats(response.data);
    } catch (error) {
      console.error('Failed to load milestone stats:', error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMilestoneStats();
    loadReviewCounts();
    loadSources();
  }, [loadMilestoneStats, loadReviewCounts, loadSources]);

  // Stats are aggregated server-side so they are not limited by list pagination caps
  const total = milestoneStats?.total ?? 0;
  const byCategory: Record<string, number> = {
    ...Object.fromEntries(Object.values(MilestoneCategory).map((cat) => [cat, 0])),
    ...(milestoneStats?.byCategory ?? {}),
  };
  const categoriesInUse = Object.values(byCategory).filter((count) => count > 0).length;
  const recentMilestones = milestoneStats?.recentlyAdded ?? [];
  const showStat = !isLoading && milestoneStats !== null;

  return (
    <div data-testid="admin-dashboard" className="space-y-6">
      {/* Page header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
          <p className="mt-1 text-sm text-gray-500">
            Overview of your AI timeline milestones
          </p>
        </div>
        <Link
          to="/admin/milestones/new"
          data-testid="create-milestone-btn"
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors"
        >
          <Plus className="h-4 w-4" />
          Add Milestone
        </Link>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total milestones */}
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <div className="flex items-center gap-4">
            <div className="flex-shrink-0 p-3 bg-blue-100 rounded-lg">
              <BarChart3 className="h-6 w-6 text-blue-600" />
            </div>
            <div>
              <p className="text-sm font-medium text-gray-500">Total Milestones</p>
              <p className="text-2xl font-bold text-gray-900">
                {showStat ? total : '—'}
              </p>
            </div>
          </div>
        </div>

        {/* Recent additions */}
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <div className="flex items-center gap-4">
            <div className="flex-shrink-0 p-3 bg-green-100 rounded-lg">
              <TrendingUp className="h-6 w-6 text-green-600" />
            </div>
            <div>
              <p className="text-sm font-medium text-gray-500">Added (30 days)</p>
              <p className="text-2xl font-bold text-gray-900">
                {showStat ? milestoneStats.addedLast30Days : '—'}
              </p>
            </div>
          </div>
        </div>

        {/* Categories covered */}
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <div className="flex items-center gap-4">
            <div className="flex-shrink-0 p-3 bg-purple-100 rounded-lg">
              <BarChart3 className="h-6 w-6 text-purple-600" />
            </div>
            <div>
              <p className="text-sm font-medium text-gray-500">Categories</p>
              <p className="text-2xl font-bold text-gray-900">
                {showStat ? categoriesInUse : '—'}
              </p>
            </div>
          </div>
        </div>

        {/* Time span */}
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <div className="flex items-center gap-4">
            <div className="flex-shrink-0 p-3 bg-orange-100 rounded-lg">
              <Clock className="h-6 w-6 text-orange-600" />
            </div>
            <div>
              <p className="text-sm font-medium text-gray-500">Time Span</p>
              <p className="text-2xl font-bold text-gray-900">
                {showStat && milestoneStats.earliestYear !== null && milestoneStats.latestYear !== null
                  ? `${milestoneStats.earliestYear} - ${milestoneStats.latestYear}`
                  : '—'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Review Queue and Pipeline Status */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Pending Review */}
        <Link
          to="/admin/review"
          className="bg-white rounded-xl border border-gray-200 p-6 hover:border-blue-300 hover:shadow-sm transition-all"
        >
          <div className="flex items-center gap-4">
            <div className="flex-shrink-0 p-3 bg-amber-100 rounded-lg">
              <ClipboardCheck className="h-6 w-6 text-amber-600" />
            </div>
            <div>
              <p className="text-sm font-medium text-gray-500">Pending Review</p>
              <p className="text-2xl font-bold text-gray-900">
                {reviewCounts?.total ?? '—'}
              </p>
            </div>
          </div>
          <div className="mt-4 text-sm text-blue-600 font-medium">
            Go to Review Queue →
          </div>
        </Link>

        {/* Published This Week */}
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <div className="flex items-center gap-4">
            <div className="flex-shrink-0 p-3 bg-green-100 rounded-lg">
              <Newspaper className="h-6 w-6 text-green-600" />
            </div>
            <div>
              <p className="text-sm font-medium text-gray-500">Published This Week</p>
              <p className="text-2xl font-bold text-gray-900">
                {reviewCounts?.publishedThisWeek ?? '—'}
              </p>
            </div>
          </div>
        </div>

        {/* Active Sources */}
        <Link
          to="/admin/sources"
          className="bg-white rounded-xl border border-gray-200 p-6 hover:border-blue-300 hover:shadow-sm transition-all"
        >
          <div className="flex items-center gap-4">
            <div className="flex-shrink-0 p-3 bg-purple-100 rounded-lg">
              <Rss className="h-6 w-6 text-purple-600" />
            </div>
            <div>
              <p className="text-sm font-medium text-gray-500">Active Sources</p>
              <p className="text-2xl font-bold text-gray-900">
                {sources.filter(s => s.isActive).length}
              </p>
            </div>
          </div>
          <div className="mt-4 text-sm text-blue-600 font-medium">
            Manage Sources →
          </div>
        </Link>
      </div>

      {/* Ingestion Pipeline Monitoring (Sprint 32.10) */}
      <IngestionMonitoringPanel />

      {/* Two column layout */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Category breakdown */}
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">
            Milestones by Category
          </h2>
          <div className="space-y-3">
            {Object.entries(byCategory).map(([category, count]) => {
              const percentage = total > 0 ? (count / total) * 100 : 0;
              return (
                <div key={category}>
                  <div className="flex items-center justify-between text-sm mb-1">
                    <span className="text-gray-600">
                      {categoryLabels[category as MilestoneCategory] ?? category}
                    </span>
                    <span className="font-medium text-gray-900">{count}</span>
                  </div>
                  <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-500 rounded-full transition-all duration-500"
                      style={{ width: `${percentage}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Recent milestones */}
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-gray-900">
              Recently Added
            </h2>
            <Link
              to="/admin/milestones"
              className="text-sm text-blue-600 hover:text-blue-700"
            >
              View all
            </Link>
          </div>
          {isLoading ? (
            <div className="space-y-3">
              {[...Array(5)].map((_, i) => (
                <div key={i} className="animate-pulse">
                  <div className="h-4 bg-gray-200 rounded w-3/4 mb-2" />
                  <div className="h-3 bg-gray-100 rounded w-1/2" />
                </div>
              ))}
            </div>
          ) : recentMilestones.length > 0 ? (
            <ul className="space-y-3">
              {recentMilestones.map((milestone) => (
                <li key={milestone.id}>
                  <Link
                    to={`/admin/milestones/${milestone.id}/edit`}
                    className="block hover:bg-gray-50 -mx-2 px-2 py-2 rounded-lg transition-colors"
                  >
                    <p className="font-medium text-gray-900 truncate">
                      {milestone.title}
                    </p>
                    <p className="text-sm text-gray-500">
                      {new Date(milestone.date).toLocaleDateString()} •{' '}
                      {categoryLabels[milestone.category as MilestoneCategory] ?? milestone.category}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-gray-500 text-center py-8">
              No milestones yet.{' '}
              <Link to="/admin/milestones/new" className="text-blue-600 hover:underline">
                Create one
              </Link>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

export default AdminDashboard;
