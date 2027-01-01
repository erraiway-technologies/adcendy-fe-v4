import { z } from 'zod';
import {
  BUSINESS_MODEL_VALUES,
} from '@/shared/types/campaign';
import {
  AVG_CUSTOMER_RETENTION_VALUES,
  CLOSE_RATE_BAND_VALUES,
  DEAL_VALUE_BAND_VALUES,
  DIGITAL_PRESENCE_LINK_TYPE_VALUES,
  EMAIL_LIST_SIZE_VALUES,
  GROSS_MARGIN_BAND_VALUES,
  MONTHLY_MARKETING_SPEND_VALUES,
  MONTHLY_REVENUE_VALUES,
  MONTHLY_WEBSITE_TRAFFIC_VALUES,
  REPEAT_PURCHASE_FREQUENCY_VALUES,
  SALES_CHANNEL_VALUES,
  SOCIAL_PLATFORM_VALUES,
} from '@/shared/types/wizard';
import { parseAmountText } from '@/shared/types/money';

const tagItemSchema = z.string().trim().min(1, 'Value cannot be empty').max(200, 'Keep each item under 200 characters');

const rankedSalesChannelSchema = z.object({
  channel: z.enum(SALES_CHANNEL_VALUES, {
    error: 'Select a sales channel',
  }),
  rank: z.preprocess(
    (value) => (value === '' || value === null || value === undefined ? undefined : typeof value === 'number' ? value : Number(value)),
    z.number().int('Rank must be a whole number').positive('Rank must be positive'),
  ),
  customName: z.string().trim().max(120, 'Keep custom names under 120 characters').optional().or(z.literal('')),
  // v3 P6: roughly what share of sales this channel brings. Optional.
  salesShare: z.string().trim().max(40).optional().or(z.literal('')),
});

const socialHandleSchema = z.object({
  platform: z.enum(SOCIAL_PLATFORM_VALUES, {
    error: 'Select a platform',
  }),
  handle: z.string().trim().min(1, 'Handle is required').max(120, 'Keep handles under 120 characters'),
});

const digitalPresenceLinkSchema = z.object({
  type: z.enum(DIGITAL_PRESENCE_LINK_TYPE_VALUES, {
    error: 'Select a type',
  }),
  url: z.string().trim().min(1, 'URL is required').max(500, 'Keep URLs under 500 characters').url('Please enter a valid URL'),
  label: z.string().trim().max(120, 'Keep labels under 120 characters').optional().or(z.literal('')),
});

/**
 * An amount as typed, in the campaign currency (v3 P1): digits with optional
 * grouping and up to two decimals, or empty. Whether one is required is up to
 * the step that asks for it.
 */
const amountTextSchema = z
  .string()
  .trim()
  .max(24, 'Keep the amount under 24 characters')
  .refine((value) => value === '' || parseAmountText(value) !== null, 'Enter the amount in digits, e.g. 25000')
  .optional()
  .or(z.literal(''));

const hasAmount = (value: string | undefined) => parseAmountText(value) !== null;

const currentMarketingActivitySchema = z.object({
  channel: z.string().trim().min(1, 'Channel is required').max(120, 'Keep channel under 120 characters'),
  // V3-154: the catalogue channel picked from the list, or "other" with the name typed.
  channelId: z.string().trim().max(120).optional().or(z.literal('')),
  status: z.string().trim().min(1, 'Status is required').max(80, 'Keep status under 80 characters'),
  workingAssessment: z.string().trim().max(80, 'Keep assessment under 80 characters').optional().or(z.literal('')),
  evidence: z.string().trim().max(500, 'Keep evidence under 500 characters').optional().or(z.literal('')),
  monthlySpend: z.string().trim().max(120, 'Keep monthly spend under 120 characters').optional().or(z.literal('')),
  monthlySpendAmount: amountTextSchema,
  timeRunning: z.string().trim().max(120, 'Keep time running under 120 characters').optional().or(z.literal('')),
  reasonStopped: z.string().trim().max(500, 'Keep reason under 500 characters').optional().or(z.literal('')),
  // v3 P6: this channel's share of the marketing spend, as a band.
  shareOfSpend: z.string().trim().max(40).optional().or(z.literal('')),
});

const googleAnalyticsConnectedSchema = z.union([
  z.boolean(),
  z.literal('unknown'),
  z.literal(''),
]);

const monthlyRevenueSchema = z
  .union([
    z.enum(MONTHLY_REVENUE_VALUES),
    z.string().trim().max(120, 'Keep monthly revenue under 120 characters'),
  ])
  .optional()
  .or(z.literal(''));


// A single choice from a backend-served option list. The list is DB-managed,
// so membership is left to the dropdown that offers it rather than pinned here.
const optionAnswerSchema = z.string().trim().max(80, 'Keep this under 80 characters').optional().or(z.literal(''));

export const step1Schema = z.object({
  title: z.string().trim().max(120, 'Keep the title under 120 characters').optional().or(z.literal('')),
  marketingTargetType: z.string().trim().min(1, 'Select what is being marketed'),
  focusName: z.string().trim().min(1, 'Focus name is required').max(240, 'Keep the focus name under 240 characters'),
  sourceType: z.string().trim().min(1, 'Select a source type'),
  primaryUrl: z.string().trim().max(500, 'Keep the URL under 500 characters').optional().or(z.literal('')),
  // One strategy covers one country.
  targetMarkets: z.array(tagItemSchema).min(1, 'Choose the country your customers are in').max(1, 'Choose one country').default([]),
  primaryMarket: z.string().trim().max(120, 'Keep the primary market under 120 characters').optional().or(z.literal('')),
  marketScope: z
    .string()
    .trim()
    .min(1, 'Choose a marketing target location')
    .refine((value) => ['national', 'regional'].includes(value.toLowerCase()), 'Choose a marketing target location'),
  operationalLocations: z.array(tagItemSchema).default([]),
  regionalLanguageExpansionEnabled: z.boolean().default(false),
  regionalLanguages: z.array(tagItemSchema).default([]),
  marketLocation: z.string().trim().max(300, 'Keep the location under 300 characters').optional().or(z.literal('')),
  // v3: every amount in the wizard is in this currency.
  currency: z.string().trim().regex(/^[A-Z]{3}$/, 'Choose the currency you run your business in'),
}).superRefine((value, ctx) => {
  const sourceType = value.sourceType;
  const primaryUrl = value.primaryUrl?.trim() ?? '';

  if (sourceType === 'manual_only' && primaryUrl.length > 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['primaryUrl'],
      message: 'Primary URL must be empty for manual-only source.',
    });
  }

  if (sourceType !== 'manual_only' && primaryUrl.length === 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['primaryUrl'],
      message: 'Primary URL is required unless source type is manual-only.',
    });
  }

  const normalizedScope = value.marketScope.trim().toLowerCase();

  if (normalizedScope === 'regional' && value.operationalLocations.length === 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['operationalLocations'],
      message: 'Add the cities or states this plan targets.',
    });
  }

  if (value.regionalLanguageExpansionEnabled && value.regionalLanguages.length === 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['regionalLanguages'],
      message: 'Add at least one regional language when expansion is enabled.',
    });
  }
});

export const step2Schema = z.object({
  businessName: z.string().trim().max(240, 'Keep the business name under 240 characters').optional().or(z.literal('')),
  industryCategory: z.string().trim().min(1, 'Industry category is required'),
  businessType: z.string().trim().max(160, 'Keep the business type under 160 characters').optional().or(z.literal('')),
  // v3: derived by the backend from who the business sells to and how.
  businessModel: z.enum(BUSINESS_MODEL_VALUES).optional(),
  sellsTo: z.string().trim().min(1, 'Choose who you sell to'),
  // V3-687: derived from the sales channels; asked on step 4 only when they
  // do not settle it (the step 4 handler requires it then). An older draft's
  // step 2 answer is kept.
  sellsVia: z.string().trim().max(40).optional().or(z.literal('')),
  // V3-474: what the business mainly sells.
  offerType: z.string().trim().min(1, 'Choose what you mainly sell'),
  audienceModel: z.string().trim().min(1, 'Audience model is required'),
  lifecycleStage: z.string().trim().min(1, 'Lifecycle stage is required'),
  businessDescription: z.string().trim().min(1, 'Business description is required').max(1000, 'Keep the description under 1000 characters'),
  productCategory: z.string().trim().min(1, 'Product category is required').max(160, 'Keep the category under 160 characters'),
  productOrService: z.array(tagItemSchema).min(1, 'Add at least one product or service').max(10, 'Add up to 10 items').default([]),
  // V3-359: optional - the product or service the business most wants to grow.
  priorityOffering: z.string().trim().max(240, 'Keep this under 240 characters').optional().or(z.literal('')),
  offerSummary: z.string().trim().max(500, 'Keep the offer summary under 500 characters').optional().or(z.literal('')),
  // v3: two amounts. A draft from before them keeps its free-text range,
  // which still saves; the step asks for the amounts instead.
  priceRange: z.string().trim().max(120, 'Keep the price range under 120 characters').optional().or(z.literal('')),
  priceRangeLow: amountTextSchema,
  priceRangeHigh: amountTextSchema,
  differentiators: z.array(tagItemSchema).max(10, 'Add up to 10 differentiators').default([]),
  trustSignals: z.array(tagItemSchema).max(20, 'Add up to 20 trust signals').default([]),
  // V3-542: a business with no reviews, press or certifications yet says so.
  trustSignalsNoneYet: z.boolean().default(false),
  // V3-521: the products each trust signal is for, or all of them.
  trustSignalProducts: z
    .array(z.object({ signal: z.string(), products: z.array(z.string()), allProducts: z.boolean().optional() }))
    .default([]),
  sensitiveCategoryFlags: z.array(tagItemSchema).min(1, 'Add at least one sensitive category flag').max(20, 'Add up to 20 flags').default([]),
  // Before V3-451 step 5: one list; an older draft still carries it.
  complianceSensitiveClaims: z.array(tagItemSchema).max(20, 'Add up to 20 compliance claims').default([]),
  // V3-451 step 5: the client's claims by status.
  claimsNeverSay: z.array(tagItemSchema).max(20, 'Add up to 20 claims').default([]),
  disclaimersAlwaysShow: z.array(tagItemSchema).max(20, 'Add up to 20 lines').default([]),
  claimsWithProof: z
    .array(
      z.object({
        claim: z.string().trim().min(1, 'Write the claim').max(300, 'Keep the claim under 300 characters'),
        proof: z.string().trim().max(300, 'Keep the proof under 300 characters').optional().or(z.literal('')),
      }),
    )
    .max(20, 'Add up to 20 claims')
    .default([]),
  // v3 P6: cheaper, about the same or premium against competitors.
  pricePosition: z.string().trim().max(40).optional().or(z.literal('')),
  salesChannels: z.array(rankedSalesChannelSchema).default([]),
  // Required by the step 4 submit handler, not here: this form backs step 2
  // too, which would then refuse to save over a step 4 question.
  primaryConversionPath: z.string().trim().max(120, 'Keep this under 120 characters').optional().or(z.literal('')),
  // Asked where the path leaves it open (get in touch, book an appointment): how customers do it.
  contactMethods: z.array(z.string()).default([]),
  // V3-672: asked where the listed channels raise them - whether the website
  // takes orders, whether buyers finish ordering in chat, and which listed
  // channels the plan covers. Required by the step 4 submit handler.
  websiteTakesOrders: z.string().trim().max(40).optional().or(z.literal('')),
  chatClose: z.string().trim().max(40).optional().or(z.literal('')),
  planChannels: z.array(z.string()).default([]),
  socialHandles: z.array(socialHandleSchema).default([]),
  digitalPresenceLinks: z.array(digitalPresenceLinkSchema).default([]),
}).superRefine((value, ctx) => {
  // This form backs steps 2 and 4, so a draft with only its older free-text
  // range still saves step 4; step 2 asks for the two amounts.
  const hasRangeAmounts = hasAmount(value.priceRangeLow) && hasAmount(value.priceRangeHigh);
  if (!hasRangeAmounts && !value.priceRange?.trim()) {
    for (const path of ['priceRangeLow', 'priceRangeHigh'] as const) {
      if (!hasAmount(value[path])) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message: 'Enter your lowest and highest price' });
      }
    }
  }
  if (hasRangeAmounts && parseAmountText(value.priceRangeHigh)! < parseAmountText(value.priceRangeLow)!) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['priceRangeHigh'],
      message: 'The highest price cannot be below the lowest',
    });
  }

  const regulatedFlags = [
    'health',
    'wellness',
    'supplement',
    'finance',
    'financial',
    'legal',
    'education',
    'security',
    'compliance',
    'alcohol',
    'tobacco',
    'restricted',
  ];
  const requiresComplianceClaims = value.sensitiveCategoryFlags.some((flag) => {
    const normalized = flag.trim().toLowerCase();
    return regulatedFlags.some((keyword) => normalized.includes(keyword));
  });

  const claimListsGiven =
    value.complianceSensitiveClaims.length +
    value.claimsNeverSay.length +
    value.disclaimersAlwaysShow.length +
    value.claimsWithProof.length;
  if (requiresComplianceClaims && claimListsGiven === 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['claimsNeverSay'],
      message: 'For the regulated flag(s), add at least one claim you never make, one line you always show, or one claim with its proof.',
    });
  }

  if (value.salesChannels.length === 0) {
    return;
  }

  const ranks = value.salesChannels.map((item) => item.rank);
  const uniqueRanks = new Set(ranks).size === ranks.length;
  const expectedRanks = Array.from({ length: value.salesChannels.length }, (_, index) => index + 1);
  const sequential = expectedRanks.every((rank) => ranks.includes(rank));
  const uniqueChannels = new Set(value.salesChannels.map((item) => `${item.channel}:${item.customName?.trim() || ''}`)).size === value.salesChannels.length;

  if (!uniqueRanks || !sequential) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['salesChannels'],
      message: 'Ranks must be unique and sequential starting at 1.',
    });
  }

  if (!uniqueChannels) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['salesChannels'],
      message: 'Duplicate sales channels are not allowed.',
    });
  }
});

export const step3Schema = z.object({
  primaryTargetSegment: z.string().trim().min(1, 'Primary target segment is required').max(160, 'Keep this under 160 characters'),
  targetPersona: z.string().trim().min(1, 'Target persona is required').max(500, 'Keep the target persona under 500 characters'),
  targetAudience: z.string().trim().max(700, 'Keep the target audience under 700 characters').optional().or(z.literal('')),
  audienceSegments: z.array(tagItemSchema).max(10, 'Add up to 10 audience segments').default([]),
  // The wizard no longer asks; research runs in English.
  language: z.string().trim().optional().or(z.literal('')),
  reportLanguage: z.string().trim().max(80, 'Keep report language under 80 characters').optional().or(z.literal('')),
  painPoints: z.array(tagItemSchema).min(1, 'Add at least one pain point').default([]),
  desiredOutcome: z.string().trim().min(1, 'Desired outcome is required').max(300, 'Keep the desired outcome under 300 characters'),
  decisionProcess: z.string().trim().min(1, 'Decision process is required').max(500, 'Keep this under 500 characters'),
  buyerRoles: z.array(tagItemSchema).max(10, 'Add up to 10 buyer roles').default([]),
  // v3 P6. Age and who buys more are asked of consumer businesses.
  ageRanges: z.array(tagItemSchema).max(6).default([]),
  // V3-686: "yes" - the business is aimed at under-18s (adds the children
  // category). Asked when the ages include under 18 and step 2 lacks it.
  childrenAudience: z.enum(['yes']).optional().or(z.literal('')),
  genderSkew: z.string().trim().max(40).optional().or(z.literal('')),
  buyingTriggers: z.array(tagItemSchema).max(10, 'Add up to 10 buying triggers').default([]),
  peakSeasons: z.array(tagItemSchema).max(12).default([]),
  currentOffers: z.array(tagItemSchema).max(10, 'Add up to 10 offers').default([]),
  existingAssets: z.array(tagItemSchema).max(6).default([]),
  whatsappListSize: z.string().trim().max(40).optional().or(z.literal('')),
  // V3-158: the audiences the business owns, and each list's consent (UK/EU).
  smsListSize: z.string().trim().max(40).optional().or(z.literal('')),
  communitySize: z.string().trim().max(40).optional().or(z.literal('')),
  emailListConsent: z.string().trim().max(40).optional().or(z.literal('')),
  smsListConsent: z.string().trim().max(40).optional().or(z.literal('')),
  whatsappListConsent: z.string().trim().max(40).optional().or(z.literal('')),
  customerAcquisitionCost: amountTextSchema,
  subscriptionOffered: z.enum(['yes', 'no']).optional().or(z.literal('')),
  // V3-672: whether an offered subscription is the main model or an add-on.
  subscriptionMode: z.string().trim().max(40).optional().or(z.literal('')),
  subscriberMonths: z
    .string()
    .trim()
    .regex(/^\d{0,3}$/, 'Enter whole months, e.g. 8')
    .optional()
    .or(z.literal('')),
  constraints: z.array(tagItemSchema).default([]),
  // The band answer before v3; the budget below replaces it.
  monthlyMarketingSpend: z.enum(MONTHLY_MARKETING_SPEND_VALUES).optional(),
  // v3: everything spent on marketing a month, and the share that goes to
  // ads. Required by the step 5 submit handler, for the reason given below.
  monthlyMarketingBudget: amountTextSchema,
  paidAdsShare: optionAnswerSchema,
  // A band now, required by the step 5 submit handler through
  // `goalsStepAnswersSchema` rather than here. A draft from before the dropdown
  // loads its free text as unselected, and a requirement in this schema would
  // then block the step 6 save too - this form backs both steps, and
  // handleSubmit runs the whole resolver.
  paidMediaBudgetRange: z.string().trim().max(120, 'Keep this under 120 characters').optional().or(z.literal('')),
  primaryGoal: z.string().trim().min(1, 'Primary goal is required'),
  marketingHandler: z.string().trim().min(1, 'Marketing handler is required'),
  contentCapacity: z.string().trim().min(1, 'Content capacity is required'),
  // Wizard v2.1 capacity questions. Optional here and on the backend, required
  // by the step 5 submit handler - for the same reason as the paid budget.
  marketingHoursPerWeek: optionAnswerSchema,
  creativeCapabilities: z.array(tagItemSchema).max(10, 'Choose up to 10').default([]),
  salesCapacity: z.string().trim().max(120, 'Keep this under 120 characters').optional().or(z.literal('')),
  currentMarketingActivity: z.array(currentMarketingActivitySchema).default([]),
  pastMarketing: z.string().trim().max(1200, 'Keep this under 1200 characters').optional().or(z.literal('')),
  whatsWorking: z.string().trim().max(1200, 'Keep this under 1200 characters').optional().or(z.literal('')),
  biggestFrustration: z.string().trim().max(1200, 'Keep this under 1200 characters').optional().or(z.literal('')),
  knownCompetitorStatus: z.string().trim().min(1, 'Known competitor status is required'),
  knownCompetitors: z.array(tagItemSchema).default([]),
  channelsToAvoid: z.array(tagItemSchema).default([]),
  channelsStronglyPreferred: z.array(tagItemSchema).default([]),
  executionConstraints: z.array(tagItemSchema).default([]),
  dataConsentOptIn: z.boolean().default(false),
  monthlyRevenue: monthlyRevenueSchema,
  averageOrderValue: z.string().trim().max(120, 'Keep this under 120 characters').optional().or(z.literal('')),
  averageContractValue: z.string().trim().max(120, 'Keep this under 120 characters').optional().or(z.literal('')),
  // v3 amounts. One of the deal or order value is required by the step 6
  // handler; the deal value band is derived from it by the backend.
  averageOrderValueAmount: amountTextSchema,
  typicalDealValue: amountTextSchema,
  monthlyRevenueAmount: amountTextSchema,
  grossMarginPercentage: z.string().trim().max(120, 'Keep this under 120 characters').optional().or(z.literal('')),
  // Bands, asked at the end of intake. Deal value and margin carry no opt-out:
  // the free-text fields above shipped `not_sure` on the last run, and the
  // unit economics model is built on exactly these two numbers.
  // Optional in the schema, required when step 6 is submitted. This form backs
  // both step 5 and step 6, so a schema-level requirement on a step 6 field
  // blocks step 5 from saving at all - handleSubmit runs the whole resolver.
  // The check lives in the step 6 handler, beside the rule it replaces.
  dealValueBand: z.enum(DEAL_VALUE_BAND_VALUES).optional(),
  grossMarginBand: z.enum(GROSS_MARGIN_BAND_VALUES).optional(),
  // Optional by design: a pre-CRM client has no honest answer, and the model
  // sweeps this as a sensitivity axis rather than assuming a figure.
  closeRateBand: z.enum(CLOSE_RATE_BAND_VALUES).default('not_tracked'),
  // Wizard v2.1. Required by the step 6 handler through
  // `economicsStepAnswersSchema`, for the reason given for the bands above.
  paybackWindow: optionAnswerSchema,
  monthlyOrderVolume: z.string().trim().max(120, 'Keep this under 120 characters').optional().or(z.literal('')),
  // Step 20: paying customers so far (a whole number) and how most found you.
  customersToDate: z
    .string()
    .trim()
    .regex(/^\d*$/, 'Enter a whole number, or leave it blank')
    .optional()
    .or(z.literal('')),
  customersFoundBy: z.string().trim().max(200, 'Keep this under 200 characters').optional().or(z.literal('')),
  // V3-669: revenue over the last 12 months; optional, options from the wizard config.
  revenueTrend12Months: z.string().trim().max(40).optional().or(z.literal('')),
  // V3-352: how many more orders a month you can take on - a number, or "no limit".
  monthlyCapacity: z
    .string()
    .trim()
    .regex(/^(\d[\d,]*|no[\s_-]*limit)?$/i, 'Enter a whole number, or "no limit", or leave it blank')
    .optional()
    .or(z.literal('')),
  productCost: z.string().trim().max(120, 'Keep this under 120 characters').optional().or(z.literal('')),
  monthlyOrdersPerSubscriber: z.string().trim().max(120, 'Keep this under 120 characters').optional().or(z.literal('')),
  monthlyChurnRate: z.string().trim().max(120, 'Keep this under 120 characters').optional().or(z.literal('')),
  avgCustomerRetention: z.enum(AVG_CUSTOMER_RETENTION_VALUES).optional().or(z.literal('')),
  repeatPurchaseFrequency: z.enum(REPEAT_PURCHASE_FREQUENCY_VALUES).optional().or(z.literal('')),
  salesCycleLength: z.string().trim().max(120, 'Keep this under 120 characters').optional().or(z.literal('')),
  googleAnalyticsConnected: googleAnalyticsConnectedSchema.default(''),
  // Step 14: whether closed sales go back to the ad platforms (yes / no / don't know).
  closedSalesSentToAdPlatforms: googleAnalyticsConnectedSchema.default(''),
  monthlyWebsiteTraffic: z.enum(MONTHLY_WEBSITE_TRAFFIC_VALUES).optional().or(z.literal('')),
  emailListSize: z.enum(EMAIL_LIST_SIZE_VALUES).optional().or(z.literal('')),
  additionalContext: z.string().trim().max(1200, 'Keep this under 1200 characters').optional().or(z.literal('')),
}).superRefine((value, ctx) => {
  const knownStatus = value.knownCompetitorStatus.trim().toLowerCase();
  if (knownStatus === 'provided' && value.knownCompetitors.length === 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['knownCompetitors'],
      message: 'Add at least one known competitor when status is provided.',
    });
  }
});

const requiredAnswerSchema = (message: string) =>
  z.string({ error: message }).trim().min(1, message);

/**
 * Step 5 answers the form requires before it saves. The backend keeps the
 * capacity questions optional so a draft begun before them still commits; the
 * form still asks every one. Checked by the step 5 submit handler, not by
 * `step3Schema`, which also runs when step 6 is submitted.
 */
export const goalsStepAnswersSchema = z.object({
  monthlyMarketingBudget: z
    .string({ error: 'Enter your total monthly marketing budget; 0 is fine.' })
    .refine(hasAmount, 'Enter your total monthly marketing budget; 0 is fine.'),
  paidAdsShare: requiredAnswerSchema('Choose how much of the budget goes to paid ads.'),
  marketingHoursPerWeek: requiredAnswerSchema('Choose how many hours a week you can give marketing.'),
  creativeCapabilities: z
    .array(z.string(), { error: 'Choose what your team can make, or "None of these".' })
    .min(1, 'Choose what your team can make, or "None of these".')
    .refine(
      (values) => !(values.includes('none') && values.length > 1),
      '"None of these" cannot be combined with other choices.',
    ),
});

/** Step 6 answers the form requires before it saves - see `goalsStepAnswersSchema`. */
export const economicsStepAnswersSchema = z
  .object({
    paybackWindow: requiredAnswerSchema(
      'Choose how long you can wait to earn back what it costs to win a customer.',
    ),
    typicalDealValue: z.string().optional(),
    averageOrderValueAmount: z.string().optional(),
  })
  .refine((value) => hasAmount(value.typicalDealValue) || hasAmount(value.averageOrderValueAmount), {
    path: ['typicalDealValue'],
    message: 'Enter what a typical deal or order is worth.',
  });

export const step4Schema = z.object({
  confirmFocus: z.boolean().optional(),
  confirmBusiness: z.boolean().optional(),
  confirmAudience: z.boolean().optional(),
  confirmGoals: z.boolean().optional(),
  readyToGenerate: z.boolean().optional(),
  dataConsentOptIn: z.boolean().optional(),
});

export type Step1FormData = z.infer<typeof step1Schema>;
export type Step2FormData = z.infer<typeof step2Schema>;
export type Step3FormData = z.infer<typeof step3Schema>;
