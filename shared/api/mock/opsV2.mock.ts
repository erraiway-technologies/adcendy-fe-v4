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
  RunAnomaly,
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

async function delay(ms = 180) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const nowIso = () => new Date().toISOString();

const mockCampaignOverviews: CampaignOverviewV2[] = [
  {
    id: 'cmp-v2-001',
    title: 'North Star CRM Expansion',
    status: 'SUBMITTED_FOR_REVIEW',
    currentStep: 7,
    primaryUrl: 'https://northstarcrm.example.com',
    description: 'B2B SaaS GTM strategy for US + UK expansion.',
    marketLocation: 'United States',
    marketLocations: ['United States', 'United Kingdom'],
    v2FocusName: 'SMB sales automation',
    v2IndustryCategory: 'B2B SaaS',
    v2PrimaryGoal: 'lead_generation',
    v2TargetMarkets: ['United States', 'United Kingdom'],
    v2PrimaryMarket: 'United States',
    updatedAt: '2026-05-16T09:12:00.000Z',
    pipelineRunId: 'run-v2-1001',
    latestRunStatus: 'SUCCEEDED',
  },
  {
    id: 'cmp-v2-002',
    title: 'FitPlus D2C Launch',
    status: 'STRATEGY_GENERATION',
    currentStep: 7,
    primaryUrl: 'https://fitplus.example.com',
    description: 'D2C wellness product launch plan.',
    marketLocation: 'India',
    marketLocations: ['India'],
    v2FocusName: 'Daily wellness bundle',
    v2IndustryCategory: 'Health & Fitness',
    v2PrimaryGoal: 'revenue_growth',
    v2TargetMarkets: ['India'],
    v2PrimaryMarket: 'India',
    reviewErrorCode: null,
    reviewErrorMessage: null,
    reviewErrorAt: null,
    updatedAt: '2026-05-17T08:10:00.000Z',
    pipelineRunId: 'run-v2-1002',
    latestRunStatus: 'RUNNING',
  },
  {
    id: 'cmp-v2-003',
    title: 'OpsPilot Early Draft',
    status: 'WIZARD_DRAFT',
    currentStep: 3,
    marketLocation: 'Canada',
    marketLocations: ['Canada'],
    v2FocusName: 'Operations planning assistant',
    v2IndustryCategory: 'Productivity Tools',
    v2PrimaryGoal: 'awareness',
    v2TargetMarkets: ['Canada'],
    v2PrimaryMarket: 'Canada',
    updatedAt: '2026-05-15T14:42:00.000Z',
  },
];

const mockReviewerTasks: ReviewerTaskDetail[] = [
  {
    // A market whose competitive tiers placed nothing beyond the client's
    // named competitors (backend block R3b).
    id: 'rt-competitors',
    status: 'pending_review',
    clientName: 'Acme Rings',
    pipelineRunId: 'run-v2-1003',
    marketId: 'IN',
    campaignId: 'cmp-v2-003',
    campaignTitle: 'Acme Rings Launch',
    campaignStatus: 'STRATEGY_GENERATION',
    currentStep: 7,
    runStatus: 'BLOCKED_AWAITING_REVIEW',
    currentPhase: 'competitive_tier_review_v2',
    failureMode: 'competitive_empty_tier_selection_required',
    renderedQuestion:
      'Competitive research placed no competitor for Acme Rings in IN beyond the ones the client named (Named Rival). These are the strongest candidates it found: 1. Ringly (ringly.example), id domain:ringly.example; 2. Pulse Band (pulseband.example), id domain:pulseband.example. Which of them should be treated as competitors? Answer with their ids, or go ahead with the client\'s named competitors only.',
    createdAt: '2026-09-12T07:50:00.000Z',
    updatedAt: '2026-09-12T07:50:00.000Z',
    attemptNumber: 1,
    whatWentWrong:
      "Competitive research placed no competitor beyond the ones the client named. Pick the candidates to treat as competitors, or go ahead with the client's named competitors only.",
    currentValuesToFix: {
      namedCompetitors: [{ id: 'domain:named-rival.example', name: 'Named Rival', domain: 'named-rival.example' }],
      unconfirmedNamedCompetitors: [{ id: 'domain:news.example', name: 'Other Rival', domain: 'news.example' }],
      options: [
        {
          id: 'domain:ringly.example',
          name: 'Ringly',
          domain: 'ringly.example',
          score: 50,
          kind: 'adjacent_competitor',
          whyNotPlaced: 'Found in the research, but not judged a competitor.',
        },
        {
          id: 'domain:pulseband.example',
          name: 'Pulse Band',
          domain: 'pulseband.example',
          score: 34,
          kind: 'direct_competitor',
          whyNotPlaced: 'A direct competitor on its own site, but only one independent source confirmed it.',
        },
      ],
    },
    pipelineRestartPhase: 'competitive_grounding_v2',
  },
  {
    id: 'rt-001',
    status: 'PENDING',
    clientName: 'FitPlus',
    pipelineRunId: 'run-v2-1002',
    marketId: 'market-india',
    campaignId: 'cmp-v2-002',
    campaignTitle: 'FitPlus D2C Launch',
    campaignStatus: 'STRATEGY_GENERATION',
    currentStep: 7,
    runStatus: 'RUNNING',
    currentPhase: 'INTELLIGENCE_REVIEW',
    renderedQuestion: 'Is the brand site source reliable enough to proceed?',
    createdAt: '2026-05-17T07:50:00.000Z',
    updatedAt: '2026-05-17T08:05:00.000Z',
    attemptNumber: 1,
    answerSchema: {
      type: 'object',
      properties: {
        isReliable: { type: 'boolean' },
        rationale: { type: 'string' },
      },
      required: ['isReliable', 'rationale'],
    },
    resumeStrategy: {
      mode: 'targeted',
      nextPhases: ['SIGNAL_SYNTHESIS', 'SECTION_GENERATION'],
    },
    questionPayload: {
      sourceDomain: 'fitplus.example.com',
      confidenceScore: 0.62,
      whatWentWrong: 'Low confidence taxonomy classification.',
      currentValuesToFix: { product_type: 'uncertain' },
      exampleAnswerPayload: { confirmedTaxonomyValues: { product_type: 'sauce' } },
      whereAnswerWillBeApplied: ['taxonomy_classification_v2', 'dependent_phases'],
      pipelineRestartPhase: 'taxonomy_classification_v2',
    },
    market: { id: 'market-india', name: 'India' },
    audience: { segment: 'Urban fitness buyers' },
  },
  {
    id: 'rt-002',
    status: 'PENDING',
    clientName: 'North Star CRM',
    pipelineRunId: 'run-v2-1001',
    marketId: 'market-us',
    campaignId: 'cmp-v2-001',
    campaignTitle: 'North Star CRM Expansion',
    campaignStatus: 'SUBMITTED_FOR_REVIEW',
    currentStep: 7,
    runStatus: 'SUCCEEDED',
    currentPhase: 'REVIEW_QUEUE',
    renderedQuestion: 'Confirm if competitor dataset excludes outdated entries.',
    createdAt: '2026-05-16T09:20:00.000Z',
    updatedAt: '2026-05-16T09:35:00.000Z',
    attemptNumber: 1,
    answerSchema: {
      type: 'object',
      properties: {
        approveDataset: { type: 'boolean' },
        note: { type: 'string' },
      },
      required: ['approveDataset'],
    },
    resumeStrategy: {
      mode: 'continue',
      nextPhases: ['SECTION_REVIEW_GATE'],
    },
    questionPayload: { records: 128, staleRecordRatio: 0.04 },
    market: { id: 'market-us', name: 'United States' },
    audience: { segment: 'SMB sales teams' },
  },
];

const mockSectionReviewDetails: Record<string, SectionReviewDetail> = {
  'sr-001': {
    id: 'sr-001',
    status: 'PENDING',
    pipelineRunId: 'run-v2-1001',
    marketId: 'market-us',
    campaignId: 'cmp-v2-001',
    campaignTitle: 'North Star CRM Expansion',
    campaignStatus: 'SUBMITTED_FOR_REVIEW',
    currentStep: 7,
    runStatus: 'SUCCEEDED',
    sectionId: 'audience_insights',
    sectionTitle: 'Audience Insights',
    revisionCount: 1,
    latestRevisionSummary: 'Need tighter ICP segmentation detail.',
    createdAt: '2026-05-16T09:45:00.000Z',
    updatedAt: '2026-05-16T10:12:00.000Z',
    renderedQuestion: 'Does the section satisfy specificity and anti-redundancy constraints?',
    answerSchema: {
      type: 'object',
      properties: {
        accept: { type: 'boolean' },
        note: { type: 'string' },
      },
      required: ['accept'],
    },
    sectionContent: {
      title: 'Audience Insights',
      bullets: [
        'Primary ICP: 10-50 seat SMB with founder-led sales.',
        'Highest urgency in pipeline visibility and rep ramp-time.',
      ],
    },
    generationValidationStatus: 'PASSED_WITH_WARNINGS',
    outputConstraintOutcome: 'PASS',
    redundancyOutcome: 'MINOR_OVERLAP',
    revisionRequests: [
      {
        id: 'rr-001',
        instruction: 'Add segment-level objections and buying triggers.',
        reviewerNotes: 'Need explicit objections per segment.',
        status: 'APPLIED',
        createdAt: '2026-05-16T09:58:00.000Z',
        updatedAt: '2026-05-16T10:05:00.000Z',
      },
    ],
    approvalGate: {
      selectedSectionCount: 6,
      approvedSectionCount: 4,
      outputAssemblyBlocked: true,
    },
  },
  'sr-002': {
    id: 'sr-002',
    status: 'PENDING',
    pipelineRunId: 'run-v2-1002',
    marketId: 'market-india',
    campaignId: 'cmp-v2-002',
    campaignTitle: 'FitPlus D2C Launch',
    campaignStatus: 'STRATEGY_GENERATION',
    currentStep: 7,
    runStatus: 'RUNNING',
    sectionId: 'channel_mix',
    sectionTitle: 'Channel Mix',
    revisionCount: 0,
    latestRevisionSummary: null,
    createdAt: '2026-05-17T08:07:00.000Z',
    updatedAt: '2026-05-17T08:20:00.000Z',
    renderedQuestion: 'Are channel recommendations aligned with budget and conversion path?',
    answerSchema: {
      type: 'object',
      properties: {
        approve: { type: 'boolean' },
        reason: { type: 'string' },
      },
      required: ['approve'],
    },
    sectionContent: {
      title: 'Channel Mix',
      paragraphs: [
        'Prioritize Instagram reels and WhatsApp re-engagement in first 30 days.',
      ],
    },
    generationValidationStatus: 'PENDING',
    outputConstraintOutcome: 'PENDING',
    redundancyOutcome: 'PENDING',
    revisionRequests: [],
    approvalGate: {
      selectedSectionCount: 5,
      approvedSectionCount: 1,
      outputAssemblyBlocked: true,
    },
  },
};

const mockWorkspaceInputsByRun: Record<string, unknown> = {
  'run-v2-1001': {
    businessContext: {
      website: 'https://northstarcrm.example.com',
      category: 'B2B SaaS',
      targetMarkets: ['United States', 'United Kingdom'],
    },
    offer: {
      focusProduct: 'SMB sales automation',
      primaryGoal: 'lead_generation',
    },
    audience: {
      primarySegment: 'Founder-led SMB sales teams (10-50 seats)',
      buyingCommittee: ['Founder', 'Head of Sales'],
    },
  },
  'run-v2-1002': {
    businessContext: {
      website: 'https://fitplus.example.com',
      category: 'Health & Fitness',
      targetMarkets: ['India'],
    },
    offer: {
      focusProduct: 'Daily wellness bundle',
      primaryGoal: 'revenue_growth',
    },
    audience: {
      primarySegment: 'Urban fitness buyers',
      ageRange: '22-40',
    },
  },
};

const mockStartedRuns = new Set<string>();

function getSectionReviewList(): SectionReviewItem[] {
  return Object.values(mockSectionReviewDetails).map((detail) => ({
    id: detail.id,
    status: detail.status,
    pipelineRunId: detail.pipelineRunId ?? null,
    marketId: detail.marketId ?? null,
    campaignId: detail.campaignId ?? null,
    campaignTitle: detail.campaignTitle ?? null,
    campaignStatus: detail.campaignStatus ?? null,
    currentStep: detail.currentStep ?? null,
    runStatus: detail.runStatus ?? null,
    sectionId: detail.sectionId ?? null,
    sectionTitle: detail.sectionTitle ?? null,
    revisionCount: detail.revisionCount ?? null,
    latestRevisionSummary: detail.latestRevisionSummary ?? null,
    createdAt: detail.createdAt ?? null,
    updatedAt: detail.updatedAt ?? null,
  }));
}

function getSectionWorkspace(runId: string): SectionReviewWorkspaceDetail {
  const sections = Object.values(mockSectionReviewDetails)
    .filter((detail) => detail.pipelineRunId === runId)
    .map((detail) => ({
      ...detail,
      sectionReviewTaskId: detail.id,
    }));

  const primary = sections[0];

  return {
    runId,
    status: mockStartedRuns.has(runId) ? 'IN_REVIEW' : 'PENDING_REVIEW',
    campaignId: primary?.campaignId ?? null,
    campaignTitle: primary?.campaignTitle ?? null,
    campaignStatus: primary?.campaignStatus ?? null,
    marketId: primary?.marketId ?? null,
    reviewerId: mockStartedRuns.has(runId) ? 'reviewer-mock-001' : null,
    reviewerName: mockStartedRuns.has(runId) ? 'Mock Reviewer' : null,
    reviewerEmail: mockStartedRuns.has(runId) ? 'reviewer@adcendy.com' : null,
    startedAt: mockStartedRuns.has(runId) ? nowIso() : null,
    updatedAt: nowIso(),
    inputs: mockWorkspaceInputsByRun[runId] ?? null,
    sections,
  };
}

const mockCampaignHealth: CampaignHealthItem[] = [
  {
    campaignId: 'cmp-v2-001',
    campaignTitle: 'North Star CRM Expansion',
    campaignStatus: 'SUBMITTED_FOR_REVIEW',
    currentStep: 7,
    pipelineRunId: 'run-v2-1001',
    latestRunStatus: 'SUCCEEDED',
    currentPhase: 'REVIEW_QUEUE',
    stuckState: 'NO',
    stuckPhaseName: null,
    stuckReason: null,
    stuckSince: null,
    hasError: false,
    errorSource: null,
    errorMessage: null,
    errorAt: null,
    updatedAt: '2026-05-16T10:12:00.000Z',
  },
  {
    campaignId: 'cmp-v2-002',
    campaignTitle: 'FitPlus D2C Launch',
    campaignStatus: 'STRATEGY_GENERATION',
    currentStep: 7,
    pipelineRunId: 'run-v2-1002',
    latestRunStatus: 'RUNNING',
    currentPhase: 'INTELLIGENCE_REVIEW',
    stuckState: 'YES',
    stuckPhaseName: 'INTELLIGENCE_REVIEW',
    stuckReason: 'Awaiting reviewer task response',
    stuckSince: '2026-05-17T08:05:00.000Z',
    hasError: false,
    errorSource: null,
    errorMessage: null,
    errorAt: null,
    updatedAt: '2026-05-17T08:20:00.000Z',
  },
];

const mockRunEvents: Record<string, RunTelemetryEvent[]> = {
  'run-v2-1001': [
    {
      id: 'ev-1001-1',
      runId: 'run-v2-1001',
      phaseName: 'INTAKE',
      eventType: 'PHASE_STARTED',
      status: 'RUNNING',
      message: 'Intake phase started.',
      createdAt: '2026-05-16T09:10:00.000Z',
      payload: null,
    },
    {
      id: 'ev-1001-2',
      runId: 'run-v2-1001',
      phaseName: 'SECTION_REVIEW_GATE',
      eventType: 'PHASE_COMPLETED',
      status: 'SUCCEEDED',
      message: 'Section review gate queued.',
      createdAt: '2026-05-16T10:00:00.000Z',
      payload: null,
    },
  ],
  'run-v2-1002': [
    {
      id: 'ev-1002-1',
      runId: 'run-v2-1002',
      phaseName: 'INTELLIGENCE_REVIEW',
      eventType: 'TASK_BLOCKED',
      status: 'RUNNING',
      message: 'Blocked on reviewer task rt-001.',
      createdAt: '2026-05-17T08:06:00.000Z',
      payload: { taskId: 'rt-001' },
    },
  ],
};

const mockRunRollups: Record<string, RunTelemetryPhaseRollup[]> = {
  'run-v2-1001': [
    {
      phaseName: 'INTAKE',
      status: 'SUCCEEDED',
      attempts: 1,
      startedAt: '2026-05-16T09:10:00.000Z',
      completedAt: '2026-05-16T09:14:00.000Z',
      durationMs: 240000,
    },
    {
      phaseName: 'SECTION_REVIEW_GATE',
      status: 'SUCCEEDED',
      attempts: 1,
      startedAt: '2026-05-16T09:55:00.000Z',
      completedAt: '2026-05-16T10:00:00.000Z',
      durationMs: 300000,
    },
  ],
  'run-v2-1002': [
    {
      phaseName: 'INTELLIGENCE_REVIEW',
      status: 'RUNNING',
      attempts: 1,
      startedAt: '2026-05-17T08:00:00.000Z',
      completedAt: null,
      durationMs: null,
      errorMessage: null,
    },
  ],
};

const mockRunAggregates: Record<string, RunTelemetryAggregate> = {
  'run-v2-1001': {
    runId: 'run-v2-1001',
    status: 'SUCCEEDED',
    currentPhase: 'COMPLETED',
    startedAt: '2026-05-16T09:10:00.000Z',
    completedAt: '2026-05-16T10:04:00.000Z',
    durationMs: 3240000,
    totalPhases: 8,
    completedPhases: 8,
    failedPhases: 0,
    blockedPhases: 0,
    summary: null,
  },
  'run-v2-1002': {
    runId: 'run-v2-1002',
    status: 'RUNNING',
    currentPhase: 'INTELLIGENCE_REVIEW',
    startedAt: '2026-05-17T08:00:00.000Z',
    completedAt: null,
    durationMs: null,
    totalPhases: 8,
    completedPhases: 4,
    failedPhases: 0,
    blockedPhases: 1,
    summary: null,
  },
};

function applyOpsFilters<T extends { status?: string | null; pipelineRunId?: string | null; marketId?: string | null; createdAt?: string | null; updatedAt?: string | null }>(
  items: T[],
  filters?: OpsListFilters,
) {
  const filtered = items.filter((item) => {
    if (filters?.status && (item.status ?? '').toUpperCase() !== filters.status.toUpperCase()) {
      return false;
    }

    if (filters?.pipelineRunId && item.pipelineRunId !== filters.pipelineRunId) {
      return false;
    }

    if (filters?.marketId && item.marketId !== filters.marketId) {
      return false;
    }

    return true;
  });

  const sortBy = filters?.sortBy ?? 'updatedAt';
  const sortOrder = filters?.sortOrder ?? 'desc';

  filtered.sort((left, right) => {
    const leftValue = left[sortBy] ?? '';
    const rightValue = right[sortBy] ?? '';
    const compare = `${leftValue}`.localeCompare(`${rightValue}`);
    return sortOrder === 'asc' ? compare : -compare;
  });

  if (filters?.limit && filters.limit > 0) {
    return filtered.slice(0, filters.limit);
  }

  return filtered;
}

export const opsV2MockAdapter = {
  async listCampaignOverviews(): Promise<CampaignOverviewV2[]> {
    await delay();
    return mockCampaignOverviews;
  },

  async getWizardState(campaignId: string): Promise<Record<string, unknown>> {
    await delay(120);
    return {
      campaignId,
      status: 'in_progress',
      version: 2,
      lastCompletedStep: 7,
      updatedAt: nowIso(),
      steps: {
        step1: { title: 'Sample', sourceType: 'website' },
      },
    };
  },

  async getWizardOptions(): Promise<Record<string, unknown>> {
    await delay(120);
    return {
      wizardVersion: 'v2',
      fieldOptions: {},
      stepDefinitions: [],
    };
  },

  async patchWizardStep(_stepNumber: number, payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    await delay(140);
    return {
      ok: true,
      payload,
      updatedAt: nowIso(),
    };
  },

  async commitWizard(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    await delay(160);
    return {
      commitAccepted: true,
      generationTriggered: true,
      payload,
      updatedAt: nowIso(),
    };
  },

  async listReviewerTasks(filters?: OpsListFilters): Promise<ReviewerTaskItem[]> {
    await delay();
    return applyOpsFilters(mockReviewerTasks, filters);
  },

  async getReviewerTask(taskId: string): Promise<ReviewerTaskDetail> {
    await delay();
    return (
      mockReviewerTasks.find((task) => task.id === taskId) ?? {
        id: taskId,
        status: 'UNKNOWN',
      }
    );
  },

  async respondReviewerTask(taskId: string, _payload: ReviewerTaskRespondPayload): Promise<ReviewerTaskRespondResult> {
    await delay(220);
    const task = mockReviewerTasks.find((item) => item.id === taskId);
    if (task) {
      task.status = 'ANSWERED';
      task.updatedAt = nowIso();
      task.runStatus = 'RUNNING';
      task.currentPhase = 'SECTION_REVIEW_GATE';
    }

    return {
      resumeOutcome: 'RESUMED',
      resumedPhases: ['SIGNAL_SYNTHESIS', 'SECTION_REVIEW_GATE'],
      updatedTask: task ?? null,
    };
  },

  async listSectionReviews(filters?: OpsListFilters): Promise<SectionReviewItem[]> {
    await delay();
    return applyOpsFilters(getSectionReviewList(), filters);
  },

  async listSectionReviewsByRun(runId: string, filters?: { status?: string; marketId?: string; limit?: number }): Promise<SectionReviewItem[]> {
    await delay();
    const runScoped = getSectionReviewList().filter((item) => item.pipelineRunId === runId);
    return applyOpsFilters(runScoped, {
      status: filters?.status,
      marketId: filters?.marketId,
      limit: filters?.limit,
      sortBy: 'updatedAt',
      sortOrder: 'desc',
    });
  },

  async getSectionReviewTask(sectionReviewTaskId: string): Promise<SectionReviewDetail> {
    await delay();
    return (
      mockSectionReviewDetails[sectionReviewTaskId] ?? {
        id: sectionReviewTaskId,
        status: 'UNKNOWN',
        revisionRequests: [],
      }
    );
  },

  async getSectionReviewWorkspace(runId: string): Promise<SectionReviewWorkspaceDetail> {
    await delay();
    return getSectionWorkspace(runId);
  },

  async startSectionReview(runId: string): Promise<SectionReviewWorkspaceDetail> {
    await delay(220);
    mockStartedRuns.add(runId);
    Object.values(mockSectionReviewDetails).forEach((detail) => {
      if (detail.pipelineRunId === runId) {
        detail.status = 'IN_REVIEW';
        detail.updatedAt = nowIso();
      }
    });
    return getSectionWorkspace(runId);
  },

  async approveSectionReview(sectionReviewTaskId: string, payload: SectionReviewApprovePayload): Promise<SectionReviewDetail> {
    await delay(220);
    const detail = mockSectionReviewDetails[sectionReviewTaskId];
    if (detail) {
      detail.status = 'APPROVED';
      detail.updatedAt = nowIso();
      if (detail.approvalGate) {
        detail.approvalGate.approvedSectionCount = (detail.approvalGate.approvedSectionCount ?? 0) + 1;
        detail.approvalGate.outputAssemblyBlocked =
          (detail.approvalGate.approvedSectionCount ?? 0) < (detail.approvalGate.selectedSectionCount ?? 0);
      }
      if (payload.reviewerNotes) {
        detail.revisionRequests.push({
          id: `rr-note-${Date.now()}`,
          instruction: 'Approved',
          reviewerNotes: payload.reviewerNotes,
          status: 'COMMENT',
          createdAt: nowIso(),
          updatedAt: nowIso(),
        });
      }
      return detail;
    }

    return {
      id: sectionReviewTaskId,
      status: 'APPROVED',
      revisionRequests: [],
    };
  },

  async editSectionText(sectionReviewTaskId: string, payload: SectionEditTextPayload): Promise<SectionEditResult> {
    await delay(200);
    const detail = mockSectionReviewDetails[sectionReviewTaskId];
    if (detail) {
      detail.sectionContent = payload.content;
      detail.updatedAt = nowIso();
    }
    return { status: 'saved', sectionReviewTaskId, hardFailures: [] };
  },

  async rewriteSectionPassage(
    sectionReviewTaskId: string,
    payload: SectionPassageRewritePayload,
  ): Promise<SectionEditResult> {
    await delay(400);
    const detail = mockSectionReviewDetails[sectionReviewTaskId];
    const content = typeof detail?.sectionContent === 'string' ? detail.sectionContent : '';
    if (!detail || content.slice(payload.start, payload.start + payload.passage.length) !== payload.passage) {
      return {
        status: 'refused',
        refusals: [
          {
            code: 'passage_not_found',
            message: 'The chosen text is not where it was in the section; reload the section and choose it again.',
            lines: [payload.passage],
          },
        ],
      };
    }
    detail.sectionContent =
      content.slice(0, payload.start) + `${payload.passage} (rewritten)` + content.slice(payload.start + payload.passage.length);
    detail.updatedAt = nowIso();
    return { status: 'saved', sectionReviewTaskId, hardFailures: [] };
  },

  async requestSectionRevision(sectionReviewTaskId: string, payload: SectionReviewRevisionPayload): Promise<SectionReviewDetail> {
    await delay(240);
    const detail = mockSectionReviewDetails[sectionReviewTaskId];
    if (detail) {
      detail.status = 'REVISION_REQUESTED';
      detail.revisionCount = (detail.revisionCount ?? 0) + 1;
      detail.latestRevisionSummary = payload.instruction;
      detail.updatedAt = nowIso();
      detail.revisionRequests.unshift({
        id: `rr-${Date.now()}`,
        instruction: payload.instruction,
        reviewerNotes: payload.reviewerNotes ?? null,
        status: 'REQUESTED',
        createdAt: nowIso(),
        updatedAt: nowIso(),
      });
      return detail;
    }

    return {
      id: sectionReviewTaskId,
      status: 'REVISION_REQUESTED',
      revisionRequests: [],
    };
  },

  async analyzeSectionRevisionImpact(
    sectionReviewTaskId: string,
    payload: SectionRevisionImpactAnalyzePayload,
  ): Promise<Record<string, unknown>> {
    await delay(220);
    return {
      analysisId: `impact-${sectionReviewTaskId}-${Date.now()}`,
      sectionReviewTaskId,
      instruction: payload.instruction,
      requestedByUserId: 'reviewer-mock-001',
      impactedSectionReviewTaskIds: Object.values(mockSectionReviewDetails)
        .filter((item) => item.pipelineRunId === mockSectionReviewDetails[sectionReviewTaskId]?.pipelineRunId)
        .map((item) => item.id)
        .filter((id) => id !== sectionReviewTaskId),
      status: 'ANALYZED',
      createdAt: nowIso(),
    };
  },

  async confirmSectionRevisionImpact(
    analysisId: string,
    payload: SectionRevisionImpactConfirmPayload,
  ): Promise<Record<string, unknown>> {
    await delay(220);
    return {
      analysisId,
      decision: payload.decision,
      selectedScopeKeys: payload.selectedScopeKeys ?? [],
      status: payload.decision === 'confirm_apply' ? 'APPLIED' : 'CANCELLED',
      updatedAt: nowIso(),
    };
  },

  async assignCampaignReviewer(
    campaignId: string,
    payload: AdminReviewerAssignmentPayload,
  ): Promise<AdminReviewerAssignmentResult> {
    await delay(180);
    return {
      campaignId,
      assigneeUserId: payload.assigneeUserId,
      activeRunCount: 1,
      reviewerTaskCount: 1,
      sectionReviewTaskCount: 3,
    };
  },

  async triggerAdminCampaign(
    campaignId: string,
    trigger: AdminCampaignTriggerType,
    payload?: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    await delay(220);
    return {
      campaignId,
      trigger,
      payload: payload ?? {},
      status: 'QUEUED',
      queuedAt: nowIso(),
    };
  },

  async downloadAdminCampaignOutput(
    campaignId: string,
    _payload?: Record<string, unknown>,
  ): Promise<AdminDownloadResponse> {
    await delay(220);
    const pdfContent = `%PDF-1.4
1 0 obj
<< /Type /Catalog /Pages 2 0 R >>
endobj
2 0 obj
<< /Type /Pages /Count 1 /Kids [3 0 R] >>
endobj
3 0 obj
<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 144] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>
endobj
4 0 obj
<< /Length 54 >>
stream
BT /F1 18 Tf 36 96 Td (Mock output for ${campaignId}) Tj ET
endstream
endobj
5 0 obj
<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>
endobj
trailer
<< /Root 1 0 R >>
%%EOF`;

    return {
      blob: new Blob([pdfContent], {
        type: 'application/pdf',
      }),
      filename: `${campaignId}-output.pdf`,
      contentType: 'application/pdf',
    };
  },

  async recreateLatestCommittedRun(campaignId: string): Promise<Record<string, unknown>> {
    await delay(220);
    return {
      campaignId,
      status: 'QUEUED',
      action: 'recreate-latest-commit',
      queuedAt: nowIso(),
    };
  },

  async assembleAdminRunInternalOutput(runId: string): Promise<Record<string, unknown>> {
    await delay(220);
    return {
      runId,
      status: 'QUEUED',
      action: 'assemble-internal-output',
      queuedAt: nowIso(),
    };
  },

  async generateAdminDeliverableKit(
    runId: string,
    _payload: GenerateDeliverableKitV2Payload,
  ): Promise<QueuedDeliverableKitV2> {
    await delay(220);
    void _payload.notifyOwner;
    const kitGenerationId = crypto.randomUUID();
    return {
      pipelineRunId: runId,
      kitGenerationId,
      jobId: `deliverable-kit-${kitGenerationId}`,
      jobName: 'admin-deliverable-kit-assembly-v2',
      status: 'queued',
      statusUrl: `/api/v2/pipeline/runs/${runId}`,
      telemetryUrl: `/api/v2/telemetry/runs/${runId}/aggregate`,
    };
  },

  async getAdminDeliverableKitReview(
    runId: string,
  ): Promise<DeliverableKitReleaseReviewV2> {
    await delay(160);
    return {
      pipelineRunId: runId,
      state: 'awaiting_release',
      outputMode: 'complete_kit',
      kitGenerationId: 'mock-kit-1',
      assembledAt: new Date().toISOString(),
      releasedAt: null,
      findingCount: 1,
      notCheckableCount: 0,
      documents: [
        {
          deliverableKey: 'strategy_document',
          market: 'US',
          title: 'Strategy Document',
          files: [
            { format: 'pdf', fileName: 'strategy-document-us.pdf', contentType: 'application/pdf', sizeBytes: 240000 },
            { format: 'markdown', fileName: 'strategy-document-us.md', contentType: 'text/markdown', sizeBytes: null },
            { format: 'notion', fileName: 'strategy-document-us.notion.md', contentType: 'text/markdown', sizeBytes: null },
          ],
        },
        {
          deliverableKey: 'action_plan',
          market: 'US',
          title: 'Action Plan',
          files: [
            { format: 'pdf', fileName: 'action-plan-us.pdf', contentType: 'application/pdf', sizeBytes: 180000 },
            { format: 'markdown', fileName: 'action-plan-us.md', contentType: 'text/markdown', sizeBytes: null },
            { format: 'notion', fileName: 'action-plan-us.notion.md', contentType: 'text/markdown', sizeBytes: null },
            { format: 'csv', fileName: 'action-plan-us.csv', contentType: 'text/csv', sizeBytes: 13000 },
          ],
        },
      ],
      sheetMarkdown: [
        '# Kit check',
        '',
        `Run ${runId}, kit mock-kit-1.`,
        '',
        '1 finding. None held the kit; each is for you to read before the client does.',
        '',
        '## 2. One plan state (1)',
        '',
        '- **channel_state_disagrees** (V3-150, strategy_document, US): the plan starts Email Marketing now; this line says it already runs. Line: "with email automation already in place"',
        '',
      ].join('\n'),
    };
  },

  async getAdminDeliverableKitFileDownload(
    runId: string,
    query: DeliverableKitFileDownloadQueryV2,
  ): Promise<DeliverableKitFileDownloadV2> {
    await delay(120);
    const extension = query.format === 'pdf' ? 'pdf' : query.format === 'csv' ? 'csv' : query.format === 'notion' ? 'notion.md' : 'md';
    const fileName = `${query.deliverableKey.replace(/_/g, '-')}-${query.market.toLowerCase()}.${extension}`;
    return {
      fileName,
      contentType: 'application/octet-stream',
      url: `https://example.com/mock-kit/${runId}/${fileName}`,
      expiresAt: new Date(Date.now() + 900_000).toISOString(),
    };
  },

  async downloadAdminDeliverableKitArchive(
    runId: string,
  ): Promise<AdminDownloadResponse> {
    await delay(200);
    return {
      blob: new Blob([`Mock kit archive for ${runId}`], { type: 'application/zip' }),
      filename: `mock-kit-${runId.slice(-8)}.zip`,
      contentType: 'application/zip',
    };
  },

  async releaseAdminDeliverableKit(
    runId: string,
    payload: ReleaseDeliverableKitV2Payload,
  ): Promise<ReleasedDeliverableKitV2> {
    await delay(220);
    return {
      pipelineRunId: runId,
      state: 'released',
      kitGenerationId: payload.kitGenerationId ?? 'mock-kit-1',
      releasedAt: new Date().toISOString(),
      publishedDocumentCount: 2,
      ownerNotified: true,
    };
  },

  async getRunAnomalies(params?: {
    days?: number;
    severity?: string;
    runId?: string;
  }): Promise<RunAnomalyReport> {
    // One of each severity, so the screen can be read without a live stack.
    const now = new Date().toISOString();
    const anomalies: RunAnomaly[] = [
      {
        id: 'run:run_v2_demo_a',
        severity: 'critical',
        source: 'run',
        code: 'RUN_STRANDED_NO_LIVE_JOB_V2',
        title: 'The run stopped during gap_analysis_v2',
        detail:
          'This run stopped during gap_analysis_v2 and no worker held it afterwards, so nothing was going to finish it.',
        pipelineRunId: 'run_v2_demo_a',
        campaignId: 'campaign_demo_a',
        phaseName: 'gap_analysis_v2',
        marketId: 'IN',
        provider: null,
        operation: null,
        occurredAt: now,
        nextStep:
          'No worker was holding this run. Retry it from the phase named above; the work before it is kept.',
      },
      {
        id: 'provider:demo_b',
        severity: 'degraded',
        source: 'provider',
        code: 'DATAFORSEO_UNAVAILABLE',
        title: 'dataforseo keyword_metrics came back degraded',
        detail: 'timeout of 10000ms exceeded',
        pipelineRunId: 'run_v2_demo_b',
        campaignId: null,
        phaseName: null,
        marketId: 'IN',
        provider: 'dataforseo',
        operation: 'keyword_metrics',
        occurredAt: now,
        nextStep:
          'A provider call failed or timed out. Check whether the run continued on worse data.',
      },
      {
        id: 'provider:demo_c',
        severity: 'handled',
        source: 'provider',
        code: 'PROVIDER_ACQUISITION_SUPPRESSED_V2',
        title: 'serpapi search came back degraded',
        detail: 'This pass applies diagnostic levers to what the run already collected.',
        pipelineRunId: 'run_v2_demo_b',
        campaignId: null,
        phaseName: null,
        marketId: 'IN',
        provider: 'serpapi',
        operation: 'search',
        occurredAt: now,
        nextStep: null,
      },
    ];
    const filtered = params?.severity
      ? anomalies.filter((entry) => entry.severity === params.severity)
      : anomalies;
    return {
      windowDays: params?.days ?? 7,
      generatedAt: now,
      counts: {
        critical: filtered.filter((e) => e.severity === 'critical').length,
        degraded: filtered.filter((e) => e.severity === 'degraded').length,
        handled: filtered.filter((e) => e.severity === 'handled').length,
      },
      groups: filtered.map((entry) => ({
        code: entry.code,
        severity: entry.severity,
        count: 1,
        firstSeenAt: entry.occurredAt,
        lastSeenAt: entry.occurredAt,
        runCount: entry.pipelineRunId ? 1 : 0,
        sample: entry,
      })),
      anomalies: filtered,
    };
  },

  async getCampaignHealth(params?: { limit?: number; onlyUnhealthy?: boolean }): Promise<CampaignHealthItem[]> {
    await delay();
    let items = mockCampaignHealth;
    if (params?.onlyUnhealthy) {
      items = items.filter((item) => item.hasError || (item.stuckState ?? '').toUpperCase() === 'YES');
    }
    if (params?.limit && params.limit > 0) {
      return items.slice(0, params.limit);
    }
    return items;
  },

  async getRunEvents(runId: string): Promise<RunTelemetryEvent[]> {
    await delay(120);
    return mockRunEvents[runId] ?? [];
  },

  async getRunPhaseRollups(runId: string): Promise<RunTelemetryPhaseRollup[]> {
    await delay(120);
    return mockRunRollups[runId] ?? [];
  },

  async getRunAggregate(runId: string): Promise<RunTelemetryAggregate> {
    await delay(120);
    return (
      mockRunAggregates[runId] ?? {
        runId,
        status: 'UNKNOWN',
      }
    );
  },

  async getReviewerOutcomes(): Promise<ReviewerOutcomesSummary> {
    await delay(120);
    return {
      approvedCount: 14,
      revisionRequestedCount: 5,
      pendingCount: 3,
      medianTurnaroundMinutes: 47,
    };
  },

  async getCostsSummary(): Promise<AdminCostsSummary> {
    await delay(120);
    return {
      totalCost: 129.42,
      totalTokens: 2483912,
      totalCalls: 421,
    };
  },

  async listCampaignCostSummaries(): Promise<CampaignCostSummary[]> {
    await delay(120);
    return [
      { campaignId: 'camp_chakr', campaignTitle: 'Chakr Innovation', runCount: 4, calls: 950, totalCostUsd: 33.93, lastRunAt: '2026-08-16T10:49:22.166Z' },
      { campaignId: 'camp_fuzzy', campaignTitle: 'Fuzzy AI', runCount: 2, calls: 450, totalCostUsd: 33.22, lastRunAt: '2026-08-14T09:17:35.163Z' },
    ];
  },

  async getCampaignCostRollup(campaignId: string): Promise<CampaignCostRollup> {
    await delay(140);
    // Shaped after a real run: DataForSEO dominates and is the only provider
    // still partly estimated, FireCrawl bills per credit rather than per call,
    // and the free providers report a measured zero rather than nothing.
    return {
      campaignId,
      campaignTitle: 'Chakr Innovation',
      // Two attempts, because that is the case the run breakdown exists for:
      // a campaign re-run after a reviewer block, where the second attempt
      // reused stored domain data but had to re-buy SERP. Figures are the
      // recorded ones from runs y7zwpnga and hxikfrk7.
      runCount: 2,
      totals: { calls: 796, actualCostUsd: 8.9877, estimatedCostUsd: 8.2002, totalCostUsd: 17.1879 },
      byProvider: [
        { provider: 'dataforseo', calls: 290, actualCostUsd: 3.9130, estimatedCostUsd: 6.2002, totalCostUsd: 10.1132 },
        { provider: 'firecrawl', calls: 205, actualCostUsd: 1.2800, estimatedCostUsd: 2.0000, totalCostUsd: 3.2800 },
        { provider: 'serpapi', calls: 103, actualCostUsd: 2.5750, estimatedCostUsd: 0, totalCostUsd: 2.5750 },
        { provider: 'llm', calls: 87, actualCostUsd: 1.2097, estimatedCostUsd: 0, totalCostUsd: 1.2097 },
        { provider: 'pagespeed', calls: 37, actualCostUsd: 0.0100, estimatedCostUsd: 0, totalCostUsd: 0.0100 },
        { provider: 'meta', calls: 74, actualCostUsd: 0, estimatedCostUsd: 0, totalCostUsd: 0 },
      ],
      byOperation: [
        { provider: 'dataforseo', operation: 'ranked_keywords', calls: 34, actualCostUsd: 0.6976, estimatedCostUsd: 0, totalCostUsd: 0.6976, unitsConsumed: { unit: 'task', quantity: 34 } },
        { provider: 'serpapi', operation: 'search', calls: 61, actualCostUsd: 1.5250, estimatedCostUsd: 0, totalCostUsd: 1.5250, unitsConsumed: { unit: 'search', quantity: 61 } },
        { provider: 'firecrawl', operation: 'competitive_homepage_scrape', calls: 52, actualCostUsd: 0.8320, estimatedCostUsd: 0, totalCostUsd: 0.8320, unitsConsumed: { unit: 'credit', quantity: 260 } },
        { provider: 'pagespeed', operation: 'pagespeed_mobile_funnel_quality', calls: 37, actualCostUsd: 0.0100, estimatedCostUsd: 0, totalCostUsd: 0.0100, unitsConsumed: { unit: 'call', quantity: 37 } },
      ],
      byRun: [
        {
          pipelineRunId: 'run_v2_1786963832974_hxikfrk7',
          status: 'BLOCKED_AWAITING_REVIEW',
          createdAt: '2026-08-17T10:50:32.974Z',
          calls: 401, actualCostUsd: 4.4527, estimatedCostUsd: 3.9183, totalCostUsd: 8.3710,
          byProvider: [
            { provider: 'dataforseo', calls: 153, actualCostUsd: 1.1181, estimatedCostUsd: 3.9183, totalCostUsd: 5.0364 },
            { provider: 'firecrawl', calls: 87, actualCostUsd: 1.3920, estimatedCostUsd: 0, totalCostUsd: 1.3920 },
            { provider: 'serpapi', calls: 50, actualCostUsd: 1.2500, estimatedCostUsd: 0, totalCostUsd: 1.2500 },
            { provider: 'llm', calls: 52, actualCostUsd: 0.6826, estimatedCostUsd: 0, totalCostUsd: 0.6826 },
            { provider: 'pagespeed', calls: 19, actualCostUsd: 0.0100, estimatedCostUsd: 0, totalCostUsd: 0.0100 },
            { provider: 'meta', calls: 40, actualCostUsd: 0, estimatedCostUsd: 0, totalCostUsd: 0 },
          ],
          byPhase: [
            { phase: 'competitive_evidence_collection_v2', calls: 245, actualCostUsd: 2.4610, estimatedCostUsd: 3.3100, totalCostUsd: 5.7710 },
            { phase: 'competitive_candidate_verification_v2', calls: 60, actualCostUsd: 1.0450, estimatedCostUsd: 0.2083, totalCostUsd: 1.2533 },
            { phase: 'serp_competitor_identification_v2', calls: 50, actualCostUsd: 0.6200, estimatedCostUsd: 0.4000, totalCostUsd: 1.0200 },
            { phase: 'gap_analysis_v2', calls: 32, actualCostUsd: 0.2867, estimatedCostUsd: 0, totalCostUsd: 0.2867 },
            { phase: 'section_generation_v2', calls: 14, actualCostUsd: 0.0400, estimatedCostUsd: 0, totalCostUsd: 0.0400 },
          ],
        },
        {
          pipelineRunId: 'run_v2_1786877362162_y7zwpnga',
          status: 'BLOCKED_AWAITING_REVIEW',
          createdAt: '2026-08-16T10:49:22.166Z',
          calls: 395, actualCostUsd: 4.5350, estimatedCostUsd: 4.2819, totalCostUsd: 8.8169,
          byProvider: [
            { provider: 'dataforseo', calls: 137, actualCostUsd: 0.7949, estimatedCostUsd: 4.2819, totalCostUsd: 5.0768 },
            { provider: 'firecrawl', calls: 118, actualCostUsd: 1.8880, estimatedCostUsd: 0, totalCostUsd: 1.8880 },
            { provider: 'serpapi', calls: 53, actualCostUsd: 1.3250, estimatedCostUsd: 0, totalCostUsd: 1.3250 },
            { provider: 'llm', calls: 35, actualCostUsd: 0.5271, estimatedCostUsd: 0, totalCostUsd: 0.5271 },
            { provider: 'meta', calls: 34, actualCostUsd: 0, estimatedCostUsd: 0, totalCostUsd: 0 },
            { provider: 'pagespeed', calls: 18, actualCostUsd: 0, estimatedCostUsd: 0, totalCostUsd: 0 },
          ],
          byPhase: [
            { phase: 'competitive_evidence_collection_v2', calls: 238, actualCostUsd: 2.6800, estimatedCostUsd: 3.6019, totalCostUsd: 6.2819 },
            { phase: 'competitive_candidate_verification_v2', calls: 48, actualCostUsd: 0.8250, estimatedCostUsd: 0.4800, totalCostUsd: 1.3050 },
            { phase: 'serp_competitor_identification_v2', calls: 53, actualCostUsd: 0.7800, estimatedCostUsd: 0.2000, totalCostUsd: 0.9800 },
            { phase: 'gap_analysis_v2', calls: 41, actualCostUsd: 0.2200, estimatedCostUsd: 0, totalCostUsd: 0.2200 },
            { phase: 'outside_a_phase', calls: 15, actualCostUsd: 0.0300, estimatedCostUsd: 0, totalCostUsd: 0.0300 },
          ],
        },
      ],
      collectedDataReuse: {
        observationsCollected: 270,
        timesServedToLaterRuns: 99,
        note: 'Counts reuse of data this campaign collected.',
      },
    };
  },
};
