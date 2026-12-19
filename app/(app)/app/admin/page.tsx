'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowRight,
  Inbox,
  OctagonAlert,
  Receipt,
  RefreshCcw,
  Sparkles,
  Stethoscope,
  TrendingUp,
  TriangleAlert,
  Workflow,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '@/features/auth/useAuth';
import { useAdminCampaigns } from '@/hooks/useAdminReview';
import {
  useOpsCampaignCostSummaries,
  useOpsCampaignHealth,
  useOpsReviewerTasks,
  useOpsRunAnomalies,
  useOpsSectionReviews,
} from '@/hooks/useOpsV2';
import { aiUsageRepository, jobsRepository } from '@/shared/api/repositories';
import { billingReportsRepository } from '@/shared/api/repositories/billingReports.repo';
import { queryKeys } from '@/shared/api/queryKeys';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ReviewStatusBadge } from '@/shared/components/reviews/ReviewStatusBadge';
import { isResearchSetupReviewItem } from '@/shared/components/ops/researchSetupReview';
import { REVIEW_INBOX_HREF } from '@/shared/components/layout/adminNavigation';
import { formatAdminCampaignStatus } from '@/shared/types/campaign';
import { currentIndiaMonth, type MoneyLine } from '@/shared/types/billingReports';
import { formatMinorAmount } from '@/shared/payments/razorpay';
import { cn } from '@/lib/utils';

/**
 * The staff dashboard (operator 2026-12-19): where an administrator lands
 * after signing in or clicking the logo. Two questions, in this order - what
 * needs me now (reviews waiting, runs blocked, campaigns stuck, run problems,
 * failed jobs), and how the business is doing this month (revenue, orders,
 * spend). Every figure links to the page that holds it.
 */

const ANOMALY_WINDOW_DAYS = 7;
const SPEND_WINDOW_DAYS = 14;
const INBOX_LIMIT = 200;

function usd(value?: number | null) {
  return typeof value === 'number'
    ? value.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 })
    : '—';
}

function moneyLines(lines: readonly MoneyLine[] | undefined, pick: (line: MoneyLine) => number): string {
  if (!lines) return '—';
  if (lines.length === 0) return 'No sales yet';
  return lines.map((line) => formatMinorAmount({ amountMinor: pick(line), currency: line.currency })).join(' · ');
}

function formatCreated(value: string): string {
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value));
}

function count(value: number | undefined, loading: boolean): string {
  if (loading) return '…';
  return typeof value === 'number' ? value.toLocaleString('en-IN') : '—';
}

function AttentionTile({
  href,
  icon: Icon,
  label,
  value,
  detail,
  tone,
  testId,
}: {
  href: string;
  icon: LucideIcon;
  label: string;
  value: string;
  detail: string;
  tone: 'calm' | 'warn' | 'alert';
  testId: string;
}) {
  return (
    <Link href={href} data-testid={testId} className="group block">
      <Card
        className={cn(
          'h-full border-border bg-card transition-colors group-hover:border-primary/40',
          tone === 'alert' && 'border-destructive/40',
          tone === 'warn' && 'border-amber-500/40',
        )}
      >
        <CardContent className="flex h-full flex-col gap-3 p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">{label}</p>
            <Icon
              className={cn(
                'h-4 w-4 text-muted-foreground',
                tone === 'alert' && 'text-destructive',
                tone === 'warn' && 'text-amber-500',
              )}
            />
          </div>
          <p className="text-3xl font-semibold text-foreground">{value}</p>
          <p className="text-xs text-muted-foreground">{detail}</p>
          <span className="mt-auto inline-flex items-center gap-1 text-xs font-medium text-primary opacity-80 group-hover:opacity-100">
            Open <ArrowRight className="h-3 w-3" />
          </span>
        </CardContent>
      </Card>
    </Link>
  );
}

export default function AdminDashboardPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const [campaignId, setCampaignId] = useState('');
  const month = currentIndiaMonth();

  const tasksQuery = useOpsReviewerTasks(
    { status: 'pending_review', sortBy: 'updatedAt', sortOrder: 'desc', limit: INBOX_LIMIT },
    isAdmin,
  );
  const sectionsQuery = useOpsSectionReviews(
    { status: 'pending_review', sortBy: 'updatedAt', sortOrder: 'desc', limit: INBOX_LIMIT },
    isAdmin,
  );
  const healthQuery = useOpsCampaignHealth({ onlyUnhealthy: true, limit: 100 }, isAdmin);
  const anomaliesQuery = useOpsRunAnomalies({ days: ANOMALY_WINDOW_DAYS }, isAdmin);
  const jobStatsQuery = useQuery({
    queryKey: queryKeys.jobs.stats(SPEND_WINDOW_DAYS),
    queryFn: () => jobsRepository.getJobStats(SPEND_WINDOW_DAYS),
    enabled: isAdmin,
  });
  const aiUsageQuery = useQuery({
    queryKey: queryKeys.aiUsage.summary(SPEND_WINDOW_DAYS),
    queryFn: () => aiUsageRepository.getAiUsageSummary({ days: SPEND_WINDOW_DAYS }),
    enabled: isAdmin,
  });
  const revenueQuery = useQuery({
    queryKey: ['billingReports', 'overview', month, month],
    queryFn: () => billingReportsRepository.overview({ from: month, to: month }),
    enabled: isAdmin,
  });
  const providerSpendQuery = useOpsCampaignCostSummaries(isAdmin);
  const campaignsQuery = useAdminCampaigns({ pageSize: 6 }, isAdmin);

  if (isLoading) {
    return <div className="p-6 text-sm text-muted-foreground">Loading the dashboard...</div>;
  }

  if (!isAdmin) {
    return (
      <div className="p-6">
        <Card className="border-destructive/40 bg-destructive/5">
          <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
            <AlertCircle className="h-10 w-10 text-destructive" />
            <div className="space-y-1">
              <p className="text-lg font-semibold">Permission denied</p>
              <p className="text-sm text-muted-foreground">The dashboard is only available to administrators.</p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const tasks = tasksQuery.data ?? [];
  const plannedReviews = tasks.filter(isResearchSetupReviewItem).length;
  const blockers = tasks.length - plannedReviews;
  const sections = sectionsQuery.data?.length ?? 0;
  const reviewsWaiting = plannedReviews + sections;
  const unhealthy = healthQuery.data?.length;
  const critical = anomaliesQuery.data?.counts.critical ?? 0;
  const degraded = anomaliesQuery.data?.counts.degraded ?? 0;
  const failedJobs = jobStatsQuery.data?.failed;
  const revenue = revenueQuery.data;
  const ordersThisMonth = revenue?.totals.reduce((sum, line) => sum + line.orders, 0);
  const providerSpend = providerSpendQuery.data?.reduce((sum, row) => sum + (row.totalCostUsd ?? 0), 0);

  const refreshAll = () => {
    void Promise.all([
      tasksQuery.refetch(),
      sectionsQuery.refetch(),
      healthQuery.refetch(),
      anomaliesQuery.refetch(),
      jobStatsQuery.refetch(),
      aiUsageQuery.refetch(),
      revenueQuery.refetch(),
      providerSpendQuery.refetch(),
      campaignsQuery.refetch(),
    ]);
  };
  const today = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
  const monthName = new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

  return (
    <div className="space-y-8 p-4 sm:p-6" data-testid="admin-dashboard">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <p className="text-sm text-muted-foreground">{today}</p>
          <h1 className="font-space-grotesk text-3xl font-bold text-foreground">Dashboard</h1>
          <p className="text-muted-foreground">What needs you now, and how the business is doing this month.</p>
        </div>
        <Button variant="outline" size="sm" onClick={refreshAll}>
          <RefreshCcw className="mr-2 h-4 w-4" />
          Refresh
        </Button>
      </div>

      <section className="space-y-3" aria-labelledby="needs-attention">
        <h2 id="needs-attention" className="text-sm font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          Needs attention
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <AttentionTile
            href={REVIEW_INBOX_HREF}
            icon={Inbox}
            label="Reviews waiting"
            value={count(reviewsWaiting, tasksQuery.isLoading || sectionsQuery.isLoading)}
            detail={`${plannedReviews} planned approvals · ${sections} strategy sections`}
            tone={reviewsWaiting > 0 ? 'warn' : 'calm'}
            testId="dashboard-reviews-waiting"
          />
          <AttentionTile
            href={REVIEW_INBOX_HREF}
            icon={OctagonAlert}
            label="Runs blocked"
            value={count(blockers, tasksQuery.isLoading)}
            detail="Runs held until someone answers what went wrong"
            tone={blockers > 0 ? 'alert' : 'calm'}
            testId="dashboard-runs-blocked"
          />
          <AttentionTile
            href="/admin/health"
            icon={Stethoscope}
            label="Stuck & failing"
            value={count(unhealthy, healthQuery.isLoading)}
            detail="Campaigns whose run is stuck or ended in an error"
            tone={(unhealthy ?? 0) > 0 ? 'alert' : 'calm'}
            testId="dashboard-stuck"
          />
          <AttentionTile
            href="/admin/anomalies"
            icon={TriangleAlert}
            label="Runs stopped"
            value={count(anomaliesQuery.data ? critical : undefined, anomaliesQuery.isLoading)}
            detail={`Last ${ANOMALY_WINDOW_DAYS} days · ${degraded.toLocaleString('en-IN')} more ran on worse data`}
            tone={critical > 0 ? 'alert' : degraded > 0 ? 'warn' : 'calm'}
            testId="dashboard-run-problems"
          />
          <AttentionTile
            href="/admin/jobs"
            icon={Workflow}
            label="Failed jobs"
            value={count(failedJobs, jobStatsQuery.isLoading)}
            detail={`Background jobs that failed, last ${SPEND_WINDOW_DAYS} days`}
            tone={(failedJobs ?? 0) > 0 ? 'warn' : 'calm'}
            testId="dashboard-failed-jobs"
          />
        </div>
      </section>

      <section className="space-y-3" aria-labelledby="business">
        <h2 id="business" className="text-sm font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          Business · {monthName}
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <AttentionTile
            href="/admin/revenue"
            icon={TrendingUp}
            label="Net revenue"
            value={revenueQuery.isLoading ? '…' : moneyLines(revenue?.totals, (line) => line.netMinor)}
            detail={
              revenue && revenue.totals.length > 0
                ? `Gross ${moneyLines(revenue.totals, (line) => line.grossMinor)}, less refunds`
                : 'Nothing charged this month yet'
            }
            tone="calm"
            testId="dashboard-net-revenue"
          />
          <AttentionTile
            href="/admin/orders"
            icon={Receipt}
            label="Orders"
            value={count(ordersThisMonth, revenueQuery.isLoading)}
            detail={`${revenue?.clientCount ?? 0} paying clients this month`}
            tone="calm"
            testId="dashboard-orders"
          />
          <AttentionTile
            href="/admin/ai"
            icon={Sparkles}
            label="AI spend"
            value={aiUsageQuery.isLoading ? '…' : usd(aiUsageQuery.data?.totalCost)}
            detail={`${count(aiUsageQuery.data?.totalCalls, false)} model calls, last ${SPEND_WINDOW_DAYS} days`}
            tone="calm"
            testId="dashboard-ai-spend"
          />
          <AttentionTile
            href="/admin/costs"
            icon={Receipt}
            label="Data provider spend"
            value={providerSpendQuery.isLoading ? '…' : usd(providerSpend)}
            detail={`Search, crawl and keyword data across ${providerSpendQuery.data?.length ?? 0} campaigns`}
            tone="calm"
            testId="dashboard-provider-spend"
          />
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Card className="border-border bg-card">
          <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
            <div className="space-y-1">
              <CardTitle className="text-lg">Recent campaigns</CardTitle>
              <CardDescription>The newest client campaigns and where each one stands.</CardDescription>
            </div>
            <Link href="/admin/campaigns">
              <Button variant="ghost" size="sm">
                All campaigns
                <ArrowRight className="ml-1 h-4 w-4" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="space-y-2">
            {campaignsQuery.isLoading ? (
              <p className="text-sm text-muted-foreground">Loading campaigns...</p>
            ) : campaignsQuery.error ? (
              <p className="text-sm text-destructive">
                {campaignsQuery.error instanceof Error ? campaignsQuery.error.message : 'Failed to load campaigns.'}
              </p>
            ) : (campaignsQuery.data ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">No campaigns yet.</p>
            ) : (
              (campaignsQuery.data ?? []).map((campaign) => (
                <div
                  key={campaign.id}
                  className="flex flex-col gap-2 rounded-lg border border-border bg-background px-4 py-3 md:flex-row md:items-center md:justify-between"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="truncate font-medium">{campaign.title}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {[campaign.ownerEmail, `created ${formatCreated(campaign.createdAt)}`].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <ReviewStatusBadge status={campaign.status} label={formatAdminCampaignStatus(campaign.status)} />
                    <Link href={`/admin/campaigns/${campaign.id}`}>
                      <Button variant="ghost" size="sm">
                        Details
                      </Button>
                    </Link>
                    <Link href={`/admin/campaigns/${campaign.id}/review`}>
                      <Button variant="ghost" size="sm">
                        Review
                      </Button>
                    </Link>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="h-fit border-border bg-card">
          <CardHeader>
            <CardTitle className="text-lg">Open a campaign</CardTitle>
            <CardDescription>Go straight to a campaign&apos;s review state by its ID.</CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                if (campaignId.trim()) router.push(`/admin/campaigns/${campaignId.trim()}/review`);
              }}
            >
              <div className="space-y-2">
                <Label htmlFor="campaign-id">Campaign ID</Label>
                <Input
                  id="campaign-id"
                  value={campaignId}
                  onChange={(event) => setCampaignId(event.target.value)}
                  placeholder="Paste a campaign ID"
                />
              </div>
              <Button type="submit" disabled={!campaignId.trim()} className="w-full">
                Open review state
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
