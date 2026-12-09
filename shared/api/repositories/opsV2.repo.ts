import ENV, { createRuntimeRepositoryAdapter } from '@/lib/env';
import type {
  AdminDownloadResponse,
  AdminReviewerAssignmentPayload,
  AdminReviewerAssignmentResult,
  AdminCampaignTriggerType,
  AdminCostsSummary,
  CampaignCostRollup,
  CampaignCostSummary,
  CampaignHealthItem,
  CampaignOverviewV2,
  DeliverableKitFileDownloadQueryV2,
  DeliverableKitFileDownloadV2,
  DeliverableKitReleaseReviewV2,
  GenerateDeliverableKitV2Payload,
  ReleaseDeliverableKitV2Payload,
  ReleasedDeliverableKitV2,
  OpsListFilters,
  QueuedDeliverableKitV2,
  ReviewerOutcomesSummary,
  ReviewerTaskDetail,
  ReviewerTaskItem,
  ReviewerTaskRespondPayload,
  ReviewerTaskRespondResult,
  RunAnomalyReport,
  RunTelemetryAggregate,
  RunTelemetryEvent,
  RunTelemetryPhaseRollup,
  SectionReviewApprovePayload,
  SectionReviewDetail,
  SectionReviewItem,
  SectionRevisionImpactAnalyzePayload,
  SectionRevisionImpactConfirmPayload,
  SectionReviewRevisionPayload,
  SectionEditResult,
  SectionEditTextPayload,
  SectionPassageRewritePayload,
  SectionReviewWorkspaceDetail,
} from '@/shared/types/opsV2';
import { opsV2MockAdapter } from '../mock/opsV2.mock';
import { opsV2RealAdapter } from '../real/opsV2.real';

const adapter = createRuntimeRepositoryAdapter(opsV2MockAdapter, opsV2RealAdapter);

if (ENV.features.apiLogging && typeof window !== 'undefined') {
  console.log('[Ops V2 Repository] Using adapter:', ENV.API.dataSource);
}

export const opsV2Repository = {
  async listCampaignOverviews(): Promise<CampaignOverviewV2[]> {
    return adapter.listCampaignOverviews();
  },

  async getWizardState(campaignId: string): Promise<Record<string, unknown>> {
    return adapter.getWizardState(campaignId);
  },

  async getWizardOptions(): Promise<Record<string, unknown>> {
    return adapter.getWizardOptions();
  },

  async patchWizardStep(stepNumber: number, payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    return adapter.patchWizardStep(stepNumber, payload);
  },

  async commitWizard(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    return adapter.commitWizard(payload);
  },

  async listReviewerTasks(filters?: OpsListFilters): Promise<ReviewerTaskItem[]> {
    return adapter.listReviewerTasks(filters);
  },

  async getReviewerTask(taskId: string): Promise<ReviewerTaskDetail> {
    return adapter.getReviewerTask(taskId);
  },

  async respondReviewerTask(taskId: string, payload: ReviewerTaskRespondPayload): Promise<ReviewerTaskRespondResult> {
    return adapter.respondReviewerTask(taskId, payload);
  },

  async listSectionReviews(filters?: OpsListFilters): Promise<SectionReviewItem[]> {
    return adapter.listSectionReviews(filters);
  },

  async listSectionReviewsByRun(
    runId: string,
    filters?: { status?: string; marketId?: string; limit?: number },
  ): Promise<SectionReviewItem[]> {
    return adapter.listSectionReviewsByRun(runId, filters);
  },

  async getSectionReviewTask(sectionReviewTaskId: string): Promise<SectionReviewDetail> {
    return adapter.getSectionReviewTask(sectionReviewTaskId);
  },

  async getSectionReviewWorkspace(runId: string): Promise<SectionReviewWorkspaceDetail> {
    return adapter.getSectionReviewWorkspace(runId);
  },

  async startSectionReview(runId: string): Promise<SectionReviewWorkspaceDetail> {
    return adapter.startSectionReview(runId);
  },

  async approveSectionReview(
    sectionReviewTaskId: string,
    payload: SectionReviewApprovePayload,
  ): Promise<SectionReviewDetail> {
    return adapter.approveSectionReview(sectionReviewTaskId, payload);
  },

  async editSectionText(sectionReviewTaskId: string, payload: SectionEditTextPayload): Promise<SectionEditResult> {
    return adapter.editSectionText(sectionReviewTaskId, payload);
  },

  async rewriteSectionPassage(
    sectionReviewTaskId: string,
    payload: SectionPassageRewritePayload,
  ): Promise<SectionEditResult> {
    return adapter.rewriteSectionPassage(sectionReviewTaskId, payload);
  },

  async requestSectionRevision(
    sectionReviewTaskId: string,
    payload: SectionReviewRevisionPayload,
  ): Promise<SectionReviewDetail> {
    return adapter.requestSectionRevision(sectionReviewTaskId, payload);
  },

  async analyzeSectionRevisionImpact(
    sectionReviewTaskId: string,
    payload: SectionRevisionImpactAnalyzePayload,
  ): Promise<Record<string, unknown>> {
    return adapter.analyzeSectionRevisionImpact(sectionReviewTaskId, payload);
  },

  async confirmSectionRevisionImpact(
    analysisId: string,
    payload: SectionRevisionImpactConfirmPayload,
  ): Promise<Record<string, unknown>> {
    return adapter.confirmSectionRevisionImpact(analysisId, payload);
  },

  async assignCampaignReviewer(
    campaignId: string,
    payload: AdminReviewerAssignmentPayload,
  ): Promise<AdminReviewerAssignmentResult> {
    return adapter.assignCampaignReviewer(campaignId, payload);
  },

  async triggerAdminCampaign(
    campaignId: string,
    trigger: AdminCampaignTriggerType,
    payload?: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    return adapter.triggerAdminCampaign(campaignId, trigger, payload);
  },

  async downloadAdminCampaignOutput(
    campaignId: string,
    payload?: Record<string, unknown>,
  ): Promise<AdminDownloadResponse> {
    return adapter.downloadAdminCampaignOutput(campaignId, payload);
  },

  async recreateLatestCommittedRun(campaignId: string): Promise<Record<string, unknown>> {
    return adapter.recreateLatestCommittedRun(campaignId);
  },

  async assembleAdminRunInternalOutput(runId: string): Promise<Record<string, unknown>> {
    return adapter.assembleAdminRunInternalOutput(runId);
  },

  async generateAdminDeliverableKit(
    runId: string,
    payload: GenerateDeliverableKitV2Payload,
  ): Promise<QueuedDeliverableKitV2> {
    return adapter.generateAdminDeliverableKit(runId, payload);
  },

  /** V3-285: the assembled kit and its findings sheet, read before release. */
  async getAdminDeliverableKitReview(
    runId: string,
  ): Promise<DeliverableKitReleaseReviewV2> {
    return adapter.getAdminDeliverableKitReview(runId);
  },

  /** V3-448: a short-lived link to one stored file of the run's kit. */
  async getAdminDeliverableKitFileDownload(
    runId: string,
    query: DeliverableKitFileDownloadQueryV2,
  ): Promise<DeliverableKitFileDownloadV2> {
    return adapter.getAdminDeliverableKitFileDownload(runId, query);
  },

  /** V3-448: every stored file of the run's kit, as one ZIP archive. */
  async downloadAdminDeliverableKitArchive(
    runId: string,
  ): Promise<AdminDownloadResponse> {
    return adapter.downloadAdminDeliverableKitArchive(runId);
  },

  /** V3-285: release the kit read on the sheet to the campaign owner. */
  async releaseAdminDeliverableKit(
    runId: string,
    payload: ReleaseDeliverableKitV2Payload,
  ): Promise<ReleasedDeliverableKitV2> {
    return adapter.releaseAdminDeliverableKit(runId, payload);
  },

  /** What went wrong lately, across runs - the admin anomalies screen. */
  async getRunAnomalies(params?: {
    days?: number;
    severity?: string;
    runId?: string;
  }): Promise<RunAnomalyReport> {
    return adapter.getRunAnomalies(params);
  },

  async getCampaignHealth(params?: { limit?: number; onlyUnhealthy?: boolean }): Promise<CampaignHealthItem[]> {
    return adapter.getCampaignHealth(params);
  },

  async getRunEvents(runId: string): Promise<RunTelemetryEvent[]> {
    return adapter.getRunEvents(runId);
  },

  async getRunPhaseRollups(runId: string): Promise<RunTelemetryPhaseRollup[]> {
    return adapter.getRunPhaseRollups(runId);
  },

  async getRunAggregate(runId: string): Promise<RunTelemetryAggregate> {
    return adapter.getRunAggregate(runId);
  },

  async getReviewerOutcomes(): Promise<ReviewerOutcomesSummary> {
    return adapter.getReviewerOutcomes();
  },

  async getCostsSummary(): Promise<AdminCostsSummary> {
    return adapter.getCostsSummary();
  },

  async listCampaignCostSummaries(): Promise<CampaignCostSummary[]> {
    return adapter.listCampaignCostSummaries();
  },

  async getCampaignCostRollup(campaignId: string): Promise<CampaignCostRollup> {
    return adapter.getCampaignCostRollup(campaignId);
  },
};
