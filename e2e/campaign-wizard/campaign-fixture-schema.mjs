import { z } from 'zod';

const nonEmpty = z.string().trim().min(1);
const boundedText = (maximum) => nonEmpty.max(maximum);
const optionalTextMax = (maximum) => z.string().trim().max(maximum).default('');
const boundedStringList = (maximum) => z.array(boundedText(maximum));

const step1Schema = z
  .object({
    title: optionalTextMax(120),
    marketingTargetType: z.enum([
      'whole_business',
      'product_or_service',
      'launch',
      'market_expansion',
      'specific_audience',
      'other',
    ]),
    focusName: boundedText(240),
    sourceType: z.enum(['website', 'digital_presence_only', 'manual_only']),
    primaryUrl: optionalTextMax(500),
    targetMarkets: boundedStringList(12).min(1).max(4),
    // v3: every amount in the fixture is in this currency.
    // Any ISO 4217 currency the backend lists (v3 P4).
    currency: z.string().regex(/^[A-Z]{3}$/),
    primaryMarket: optionalTextMax(12),
    marketScope: z.enum(['local', 'regional', 'national', 'international', 'global']),
    operationalLocations: boundedStringList(160).default([]),
    regionalLanguageExpansionEnabled: z.boolean().default(false),
    regionalLanguages: boundedStringList(40).default([]),
    marketLocation: optionalTextMax(300),
  })
  .strict()
  .superRefine((value, context) => {
    if (value.sourceType === 'manual_only' && value.primaryUrl) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['primaryUrl'],
        message: 'primaryUrl must be empty when sourceType is manual_only',
      });
    }
    if (value.sourceType !== 'manual_only' && !value.primaryUrl) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['primaryUrl'],
        message: 'primaryUrl is required unless sourceType is manual_only',
      });
    }
    if (value.primaryUrl) {
      const parsed = z.string().url().safeParse(value.primaryUrl);
      if (!parsed.success) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['primaryUrl'],
          message: 'primaryUrl must be a valid URL',
        });
      }
    }
    if (value.targetMarkets.length > 1 && !value.primaryMarket) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['primaryMarket'],
        message: 'primaryMarket is required for multiple target markets',
      });
    }
    if (value.primaryMarket && !value.targetMarkets.includes(value.primaryMarket)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['primaryMarket'],
        message: 'primaryMarket must be included in targetMarkets',
      });
    }
    if (['local', 'regional'].includes(value.marketScope) && value.operationalLocations.length === 0) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['operationalLocations'],
        message: 'operationalLocations is required for local/regional scope',
      });
    }
    if (value.regionalLanguageExpansionEnabled && value.regionalLanguages.length === 0) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['regionalLanguages'],
        message: 'regionalLanguages is required when regional expansion is enabled',
      });
    }
  });

const step2Schema = z
  .object({
    businessName: optionalTextMax(240),
    // v3 (V3-40): one of the eighteen industries.
    industryCategory: z.enum([
      'local_retail', 'ecommerce_d2c', 'beauty_personal_care', 'fashion_apparel',
      'food_beverage_brands', 'restaurants_cafes', 'healthcare_clinics', 'wellness_fitness',
      'education_edtech', 'real_estate', 'financial_services_fintech', 'saas_digital',
      'professional_services', 'coaching_consulting', 'travel_hospitality', 'home_services',
      'manufacturing_b2b', 'other',
    ]),
    // v3: who the business sells to and how; the backend derives the model.
    sellsTo: z.enum(['consumers', 'businesses', 'both']),
    // V3-687: no longer asked on step 2. Answered on step 4 only when the
    // sales channels do not settle it; otherwise derived from them.
    sellsVia: z.enum(['own_channel', 'marketplaces', 'partners', 'mix']).optional(),
    // V3-474: what the business mainly sells.
    offerType: z.enum(['physical', 'software', 'service', 'digital']),
    audienceModel: z.enum(['single_sided', 'b2b2c', 'marketplace_platform', 'multi_sided', 'unknown']),
    lifecycleStage: z.enum(['pre_launch', 'launch', 'growth', 'scaling', 'mature']),
    businessDescription: boundedText(1000),
    productCategory: boundedText(160),
    productsServices: boundedStringList(200).min(1).max(10),
    offerSummary: optionalTextMax(500),
    // v3: the lowest and highest price, as amounts.
    priceRangeLow: z.number().nonnegative(),
    priceRangeHigh: z.number().nonnegative(),
    differentiators: boundedStringList(200).max(10).default([]),
    sensitiveCategoryFlags: boundedStringList(120).min(1).max(20),
    complianceSensitiveClaims: boundedStringList(200).max(20).default([]),
    // V3-451 step 5: the claims by status.
    claimsNeverSay: boundedStringList(300).max(20).default([]),
    disclaimersAlwaysShow: boundedStringList(300).max(20).default([]),
    claimsWithProof: z
      .array(z.object({ claim: boundedText(300), proof: z.string().trim().max(300).nullable() }).strict())
      .max(20)
      .default([]),
    // v3 P6, optional: the newer questions a fixture may answer.
    pricePosition: z.enum(['cheaper', 'about_same', 'premium', 'unknown']).optional(),
    // V3-359: the product or service the business most wants to grow.
    priorityOffering: optionalTextMax(240),
  })
  .strict();

const step3Schema = z
  .object({
    primaryTargetSegment: boundedText(160),
    targetPersona: boundedText(500),
    targetAudience: optionalTextMax(700),
    audienceSegments: boundedStringList(200).max(10).default([]),
    language: z.enum(['english', 'hindi', 'regional_other', 'mixed', 'unknown']),
    reportLanguage: z.enum(['', 'english', 'hindi', 'regional_other']).default(''),
    painPoints: boundedStringList(200).min(1),
    desiredOutcome: boundedText(300),
    decisionProcess: boundedText(500),
    buyerRoles: boundedStringList(120).max(10).default([]),
    ageRanges: z.array(z.enum(['under_18', '18_24', '25_34', '35_44', '45_54', '55_plus'])).optional(),
    // V3-686: asked when the ages include under 18 and step 2 lacks the children category.
    childrenAudience: z.enum(['yes']).optional(),
    genderSkew: z.enum(['mostly_women', 'mostly_men', 'even', 'unknown']).optional(),
    buyingTriggers: boundedStringList(200).max(10).optional(),
  })
  .strict();

const salesChannelSchema = z
  .object({
    // v3 (V3-43): every channel any market lists; the market's own list
    // decides which the wizard offers.
    channel: z.enum([
      'own_website',
      'amazon',
      'flipkart',
      'meesho',
      'myntra',
      'nykaa',
      'quick_commerce',
      'ebay',
      'etsy',
      'tiktok_shop',
      'instagram',
      'whatsapp',
      // V3-674: "Retail store" split into the business's own shop and shops
      // that stock it. retail_store stays until each fixture that lists it
      // says which one it is (the wizard no longer offers it).
      'own_shop',
      'wholesale',
      'retail_store',
      'justdial',
      'google_business',
      'facebook',
      'other_marketplace',
      'direct_sales',
      'other',
    ]),
    rank: z.number().int().positive(),
    customName: optionalTextMax(120),
    salesShare: z.enum(['under_10', '10_30', '30_60', 'over_60']).optional(),
  })
  .strict();

const socialHandleSchema = z
  .object({
    // v3 (V3-43): every platform any market offers; LinkedIn only when
    // selling to businesses.
    platform: z.enum([
      'instagram', 'facebook', 'youtube', 'twitter', 'tiktok', 'pinterest', 'threads', 'snapchat', 'linkedin',
    ]),
    handle: boundedText(120),
  })
  .strict();

const digitalPresenceSchema = z
  .object({
    // v3 (V3-43): the presence-link types, social profiles being handles.
    type: z.enum([
      'amazon',
      'marketplace_listing',
      'google_business',
      'google_reviews',
      'trustpilot',
      'zomato_swiggy',
      'practo',
      'app_store',
      'other',
    ]),
    url: z.string().trim().url().max(500),
    label: optionalTextMax(120),
  })
  .strict();

const step4Schema = z
  .object({
    salesChannels: z.array(salesChannelSchema).min(1),
    // V3-451 step 4: WhatsApp is how a customer gets in touch, not a path.
    primaryConversionPath: z.enum([
      'buy_online',
      'subscribe',
      'lead_form',
      'book_demo',
      'book_call',
      'book_appointment',
      'retail_visit',
      'app_signup',
      'other',
    ]),
    contactMethods: z.array(z.enum(['website', 'phone', 'message'])).optional(),
    // V3-672: asked where the listed channels raise them.
    websiteTakesOrders: z.enum(['yes', 'info_only', 'dont_know']).optional(),
    chatClose: z.enum(['yes', 'no', 'dont_know']).optional(),
    planChannels: z.array(z.string().min(1)).optional(),
    trustSignals: boundedStringList(200).max(20).default([]),
    // V3-542: 'none yet' answers the trust-signals question.
    trustSignalsNoneYet: z.boolean().optional(),
    socialHandles: z.array(socialHandleSchema).default([]),
    digitalPresenceLinks: z.array(digitalPresenceSchema).default([]),
    googleAnalyticsConnected: z.union([z.boolean(), z.literal('unknown'), z.literal('')]).default(''),
    monthlyWebsiteTraffic: z
      .enum(['', 'under_500', '500_2000', '2000_10000', '10000_50000', '50000_250000', '250000_1000000', '1000000_plus'])
      .default(''),
    emailListSize: z
      .enum(['', 'none', 'under_500', '500_2000', '2000_10000', '10000_50000', '50000_250000', '250000_plus'])
      .default(''),
    whatsappListSize: z.enum(['none', 'under_500', '500_2000', '2000_10000', '10000_plus', 'unknown']).optional(),
    // V3-158: the other owned audiences, and each list's consent where the market asks it.
    smsListSize: z.enum(['none', 'under_500', '500_2000', '2000_10000', '10000_plus', 'notSure']).optional(),
    communitySize: z.enum(['none', 'under_500', '500_2000', '2000_10000', '10000_plus', 'notSure']).optional(),
    emailListConsent: z.enum(['yes', 'no', 'notSure']).optional(),
    smsListConsent: z.enum(['yes', 'no', 'notSure']).optional(),
    whatsappListConsent: z.enum(['yes', 'no', 'notSure']).optional(),
    // V3-521: the products each trust signal is for, or all of them.
    trustSignalProducts: z
      .array(
        z
          .object({
            signal: boundedText(200),
            products: z.array(z.string().trim().min(1)).default([]),
            allProducts: z.boolean().optional(),
          })
          .strict(),
      )
      .optional(),
    // Step 14: whether closed sales go back to the ad platforms.
    closedSalesSentToAdPlatforms: z.union([z.boolean(), z.literal('unknown')]).optional(),
    existingAssets: z
      .array(z.enum(['creators', 'community', 'email_automation', 'referral_programme', 'loyalty_programme', 'none']))
      .optional(),
  })
  .strict();

const activitySchema = z
  .object({
    channel: boundedText(120),
    // V3-154: a catalogue channel id picked from the list; absent, the name is typed under Other.
    channelId: z.string().trim().min(1).max(120).optional(),
    status: z.enum(['active', 'paused', 'discontinued']),
    workingAssessment: z.enum(['', 'clearly_working', 'unclear', 'not_working', 'unknown']).default(''),
    evidence: optionalTextMax(500),
    monthlySpendAmount: z.number().nonnegative().optional(),
    shareOfSpend: z.enum(['under_10', '10_30', '30_60', 'over_60']).optional(),
    timeRunning: optionalTextMax(120),
    reasonStopped: optionalTextMax(500),
  })
  .strict();

const step5Schema = z
  .object({
    primaryGoal: z.enum([
      'revenue_growth',
      'new_customers',
      'leads',
      'awareness',
      'launch',
      'repeat_purchase_retention',
      'footfall',
      'market_expansion',
      'other',
    ]),
    // v3: the whole monthly budget as an amount, and the share on paid ads.
    monthlyMarketingBudget: z.number().nonnegative(),
    paidAdsShare: z.enum(['none', 'under_quarter', 'about_half', 'most', 'all']),
    marketingHandler: z.enum(['founder_led', 'in_house_marketer', 'in_house_team', 'agency', 'freelancer', 'nobody_yet']),
    contentCapacity: z.enum(['none', 'low', 'medium', 'high', 'unknown']),
    // Wizard v2.1. Optional on the backend, but the wizard form will not save
    // step 5 without them, so a fixture that reaches the browser needs all three.
    marketingHoursPerWeek: z.enum([
      'underFive',
      'fiveToTen',
      'tenToTwenty',
      'twentyToForty',
      'fortyPlus',
      'unknown',
    ]),
    creativeCapabilities: z
      .array(z.enum(['video', 'photography', 'copywriting', 'design', 'none']))
      .min(1),
    deliveryDeadline: z.enum([
      'withinThreeMonths',
      'withinSixMonths',
      'noFixedDeadline',
      'unknown',
    ]),
    salesCapacity: optionalTextMax(120),
    currentMarketingActivity: z.array(activitySchema).default([]),
    pastMarketing: optionalTextMax(1200),
    whatsWorking: optionalTextMax(1200),
    biggestFrustration: optionalTextMax(1200),
    knownCompetitorStatus: z.enum(['provided', 'none_known', 'unknown']),
    knownCompetitors: boundedStringList(200).default([]),
    constraints: boundedStringList(200).default([]),
    channelsToAvoid: boundedStringList(100).default([]),
    channelsStronglyPreferred: boundedStringList(100).default([]),
    executionConstraints: boundedStringList(200).default([]),
    additionalContext: optionalTextMax(1200),
    peakSeasons: boundedStringList(40).max(12).optional(),
    currentOffers: boundedStringList(200).max(10).optional(),
  })
  .strict()
  .superRefine((value, context) => {
    if (value.knownCompetitorStatus === 'provided' && value.knownCompetitors.length === 0) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['knownCompetitors'],
        message: 'knownCompetitors is required when knownCompetitorStatus is provided',
      });
    }
  });

const step6Schema = z
  .object({
    // v3 amounts; the backend derives the deal value band from them.
    averageOrderValueAmount: z.number().nonnegative().optional(),
    typicalDealValue: z.number().nonnegative().optional(),
    monthlyRevenueAmount: z.number().nonnegative().optional(),
    grossMarginPercentage: optionalTextMax(120),
    monthlyOrderVolume: optionalTextMax(120),
    productCost: optionalTextMax(120),
    monthlyOrdersPerSubscriber: optionalTextMax(120),
    monthlyChurnRate: optionalTextMax(120),
    avgCustomerRetention: z.enum(['', 'one_time_buyers', 'some_repeat', 'mostly_repeat']).default(''),
    customerAcquisitionCost: z.number().nonnegative().optional(),
    // Step 20 (V3-348): paying customers so far, and how most found the business.
    customersToDate: z.number().int().nonnegative().optional(),
    customersFoundBy: optionalTextMax(200),
    // V3-669: revenue over the last 12 months; optional.
    revenueTrend12Months: z.enum(['risen', 'flat', 'fallen', 'dont_know', 'under_12_months']).optional(),
    // V3-352: how many more orders a month the business could take on.
    monthlyCapacity: z.union([z.number().int().nonnegative(), z.literal('no_limit')]).optional(),
    subscriptionOffered: z.boolean().optional(),
    subscriberMonths: z.number().int().positive().max(240).optional(),
    // V3-672: the subscription is the main offer or an add-on.
    subscriptionMode: z.enum(['main', 'addon', 'dont_know']).optional(),
    repeatPurchaseFrequency: z.enum(['', 'never', 'every_few_months', 'monthly', 'weekly']).default(''),
    salesCycleLength: optionalTextMax(120),
    // The margin band the unit economics are built on, with no opt-out - the
    // rule this replaces read "use not_sure when unknown", and every fixture
    // duly answered not_sure.
    grossMarginBand: z.enum([
      'under_20_percent',
      'from_20_to_40_percent',
      'from_40_to_60_percent',
      'from_60_to_80_percent',
      'above_80_percent',
    ]),
    // A pre-CRM client has no honest answer, so this one keeps an opt-out and
    // the model sweeps it as a sensitivity axis instead of assuming a figure.
    closeRateBand: z
      .enum([
        'under_5_percent',
        'from_5_to_15_percent',
        'from_15_to_30_percent',
        'from_30_to_50_percent',
        'above_50_percent',
        'not_tracked',
      ])
      .default('not_tracked'),
    // Wizard v2.1. Optional on the backend, required by the form before step 6
    // saves - "Don't know" (unknown) is always on offer.
    paybackWindow: z.enum([
      'firstOrder',
      'withinThreeMonths',
      'withinSixMonths',
      'withinTwelveMonths',
      'longerThanTwelveMonths',
      'unknown',
    ]),
  })
  .strict();

const step7Schema = z
  .object({
    confirmFocus: z.literal(true),
    confirmBusiness: z.literal(true),
    confirmAudience: z.literal(true),
    confirmGoals: z.literal(true),
    confirmEconomics: z.literal(true),
    readyToGenerate: z.literal(true),
    dataConsentOptIn: z.boolean(),
    privacyProcessingConsent: z.literal(true),
    aiProcessingConsent: z.literal(true),
  })
  .strict();

export const campaignFixtureSchema = z
  .object({
    fixtureVersion: z.literal('1.0'),
    fixtureStatus: z.enum(['placeholder', 'ready']),
    slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    displayName: nonEmpty,
    wizard: z
      .object({
        step1: step1Schema,
        step2: step2Schema,
        step3: step3Schema,
        step4: step4Schema,
        step5: step5Schema,
        step6: step6Schema,
        step7: step7Schema,
      })
      .strict(),
  })
  .strict()
  .superRefine((fixture, context) => {
    const { step1, step2, step3, step4, step5, step6 } = fixture.wizard;

    // CampaignWizardModal refuses to open the commit confirmation without one
    // of these two, and bounces the wizard back to step 6 instead. Catch it
    // here: a fixture that reaches the browser fails ~40s in, on a missing
    // dialog heading that never names the actual cause.
    if (step6.typicalDealValue === undefined && step6.averageOrderValueAmount === undefined) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['wizard', 'step6', 'typicalDealValue'],
        message:
          'step6 requires typicalDealValue or averageOrderValueAmount; the wizard cannot be committed without one',
      });
    }
    if (step2.priceRangeHigh < step2.priceRangeLow) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['wizard', 'step2', 'priceRangeHigh'],
        message: 'priceRangeHigh cannot be below priceRangeLow',
      });
    }
    // "none" means none of these. The wizard clears it when another capability
    // is picked, so a fixture combining them could not be entered as written.
    if (step5.creativeCapabilities.includes('none') && step5.creativeCapabilities.length > 1) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['wizard', 'step5', 'creativeCapabilities'],
        message: 'creativeCapabilities cannot combine "none" with other capabilities',
      });
    }
    if (step1.marketingTargetType !== 'whole_business' && !step2.businessName) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['wizard', 'step2', 'businessName'],
        message: 'businessName is required when the focus is not whole_business',
      });
    }
    if (
      ['b2b2c', 'marketplace_platform', 'multi_sided'].includes(step2.audienceModel) &&
      step3.audienceSegments.length === 0
    ) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['wizard', 'step3', 'audienceSegments'],
        message: 'audienceSegments is required for multi-sided audience models',
      });
    }
    // v3 P2: buyer roles are asked of businesses that sell to businesses, and
    // sales capacity on the paths that end in a conversation.
    if (step2.sellsTo === 'businesses' && step3.buyerRoles.length === 0) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['wizard', 'step3', 'buyerRoles'],
        message: 'buyerRoles is required when selling to businesses',
      });
    }
    if (
      ['lead_form', 'book_demo', 'book_call'].includes(step4.primaryConversionPath) &&
      !step5.salesCapacity
    ) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['wizard', 'step5', 'salesCapacity'],
        message: 'salesCapacity is required on the paths that end in a conversation',
      });
    }
    // V3-451 step 4: how the customer does it, where the path leaves it open.
    if (
      ['lead_form', 'book_appointment'].includes(step4.primaryConversionPath) &&
      (step4.contactMethods ?? []).length === 0
    ) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['wizard', 'step4', 'contactMethods'],
        message: 'contactMethods is required when the customer gets in touch or books an appointment',
      });
    }
    if (step1.sourceType === 'manual_only' && step4.trustSignals.length === 0 && step4.trustSignalsNoneYet !== true) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['wizard', 'step4', 'trustSignals'],
        message: 'trustSignals or trustSignalsNoneYet is required for manual_only source',
      });
    }
    const ranks = step4.salesChannels.map((channel) => channel.rank);
    const expected = step4.salesChannels.map((_, index) => index + 1);
    if (
      new Set(ranks).size !== ranks.length ||
      expected.some((rank) => !ranks.includes(rank))
    ) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['wizard', 'step4', 'salesChannels'],
        message: 'sales channel ranks must be unique and sequential from 1',
      });
    }
  });

export function formatFixtureIssues(issues) {
  return issues.map((issue) => ({
    path: issue.path.join('.'),
    code: issue.code,
    message: issue.message,
  }));
}
