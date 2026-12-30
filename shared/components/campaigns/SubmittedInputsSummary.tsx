'use client';

import { cn } from '@/lib/utils';
import {
  formatBusinessModel,
  formatBusinessType,
  formatMarketScope,
  type Campaign,
} from '@/shared/types/campaign';
import {
  formatMonthlyRevenue,
  type WizardOptionLabels,
  type WizardPreview,
  type WizardPreviewStep4,
} from '@/shared/types/wizard';
import { useWizardOptionLabels } from '@/shared/components/campaigns/useWizardOptionLabels';

type SummaryMode = 'compact' | 'full';

interface SubmittedInputsSummaryProps {
  campaign: Campaign;
  preview?: WizardPreview | null;
  mode?: SummaryMode;
}

interface SummaryItem {
  label: string;
  value?: string | null;
}

interface SummarySection {
  title: string;
  description: string;
  compactItems: SummaryItem[];
  fullItems: SummaryItem[];
}

function SummaryField({ label, value }: SummaryItem) {
  return (
    <div className="space-y-1">
      <p className="text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">{label}</p>
      <p className="text-sm leading-6 text-foreground">{value || 'Not provided'}</p>
    </div>
  );
}

function normalizeList(values?: string[] | null) {
  const cleaned = (values ?? []).map((value) => value.trim()).filter(Boolean);
  return cleaned.length ? cleaned.join(', ') : null;
}

function normalizeStringOrList(values?: string | string[] | null) {
  if (Array.isArray(values)) {
    return normalizeList(values);
  }

  const cleaned = values?.trim();
  return cleaned ? cleaned : null;
}

function formatSalesChannels(
  labels: WizardOptionLabels,
  market: string | null,
  salesChannels?: { channel: string; rank: number; customName?: string | null }[],
) {
  if (!salesChannels?.length) {
    return null;
  }

  return salesChannels
    .map((item) => `${item.rank}. ${item.channel === 'other' ? item.customName || 'Other' : labels.label('salesChannels', item.channel, market)}`)
    .join(' | ');
}

function formatSocialHandles(
  labels: WizardOptionLabels,
  market: string | null,
  socialHandles?: { platform: string; handle: string }[],
) {
  if (!socialHandles?.length) {
    return null;
  }

  return socialHandles.map((item) => `${labels.label('socialPlatforms', item.platform, market)}: ${item.handle}`).join(' | ');
}

function formatDigitalPresenceLinks(
  labels: WizardOptionLabels,
  market: string | null,
  links?: { type: string; url: string; label?: string | null }[],
) {
  if (!links?.length) {
    return null;
  }

  return links.map((item) => `${labels.label('presenceLinkTypes', item.type, market)}: ${item.label || item.url}`).join(' | ');
}

function formatGoogleAnalyticsConnected(value?: boolean | 'unknown' | null) {
  if (value === true) {
    return 'Connected';
  }

  if (value === false) {
    return 'Not connected';
  }

  if (value === 'unknown') {
    return "Don't know";
  }

  return null;
}

function buildSubmittedInputSections(
  campaign: Campaign,
  labels: WizardOptionLabels,
  preview?: WizardPreview | null,
): SummarySection[] {
  const step1 = preview?.steps?.step1;
  const step2 = preview?.steps?.step2;
  const step3 = preview?.steps?.step3;
  const step4 = preview?.steps?.step4 ?? (step3 as WizardPreviewStep4 | undefined);
  const market = step1?.primaryMarket || campaign.v2PrimaryMarket || null;

  return [
    {
      title: 'Classification',
      description: 'What is being marketed and which source the strategy can use.',
      compactItems: [
        { label: 'Campaign Title', value: step1?.title || campaign.name },
        { label: 'Focus', value: step1?.focusName },
        { label: 'Source', value: labels.label('sourceType', step1?.sourceType) },
      ],
      fullItems: [
        { label: 'Campaign Title', value: step1?.title || campaign.name },
        { label: 'Marketing Target', value: labels.label('marketingTargetType', step1?.marketingTargetType) },
        { label: 'Focus Name', value: step1?.focusName },
        { label: 'Source Type', value: labels.label('sourceType', step1?.sourceType) },
        { label: 'Source URL', value: step1?.primaryUrl || null },
        { label: 'Market Location', value: step1?.marketLocation || campaign.city },
      ],
    },
    {
      title: 'Business And Offer',
      description: 'Business identity, offer details, channels, and digital presence.',
      compactItems: [
        { label: 'Business Type', value: formatBusinessType(step2?.businessType || campaign.businessType || null) },
        { label: 'Product / Service', value: normalizeStringOrList(step2?.productOrService) },
        { label: 'Sales Channels', value: formatSalesChannels(labels, market, step2?.salesChannels) },
      ],
      fullItems: [
        { label: 'Business Type', value: formatBusinessType(step2?.businessType || campaign.businessType || null) },
        { label: 'Business Model', value: formatBusinessModel(step2?.businessModel || campaign.businessModel || null) },
        { label: 'What you mainly sell', value: labels.label('offerType', step2?.offerType) },
        { label: 'Market Scope', value: formatMarketScope(step2?.marketScope || campaign.marketScope || null) },
        { label: 'Product Category', value: step2?.productCategory },
        { label: 'Product / Service', value: normalizeStringOrList(step2?.productOrService) },
        { label: 'Most wants to grow', value: step2?.priorityOffering },
        { label: 'Offer Summary', value: step2?.offerSummary },
        { label: 'Price Range', value: step2?.priceRange },
        { label: 'Differentiators', value: normalizeList(step2?.differentiators) },
        { label: 'Sales Channels', value: formatSalesChannels(labels, market, step2?.salesChannels) },
        { label: 'How customers do it', value: labels.list('contactMethods', step2?.contactMethods) },
        { label: 'Social Handles', value: formatSocialHandles(labels, market, step2?.socialHandles) },
        { label: 'Digital Presence Links', value: formatDigitalPresenceLinks(labels, market, step2?.digitalPresenceLinks) },
        { label: 'Business Description', value: step2?.businessDescription },
      ],
    },
    {
      title: 'Goals And Context',
      description: 'Targeting, goals, constraints, and supporting business context.',
      compactItems: [
        { label: 'Target Persona', value: step3?.targetPersona },
        { label: 'Goal', value: labels.label('primaryGoal', step4?.primaryGoal) },
        { label: 'Spend', value: labels.label('monthlyMarketingSpend', step4?.monthlyMarketingSpend) },
      ],
      fullItems: [
        { label: 'Target Persona', value: step3?.targetPersona },
        { label: 'Target Audience', value: step3?.targetAudience },
        { label: 'Language', value: labels.label('language', step3?.language) },
        { label: 'Pain Points', value: normalizeList(step3?.painPoints) },
        { label: 'Desired Outcome', value: step3?.desiredOutcome },
        { label: 'Constraints', value: normalizeList(step4?.constraints) },
        { label: 'Monthly Marketing Spend', value: labels.label('monthlyMarketingSpend', step4?.monthlyMarketingSpend) },
        { label: 'Primary Goal', value: labels.label('primaryGoal', step4?.primaryGoal) },
        { label: 'Marketing Owner', value: labels.label('marketingHandler', step4?.marketingHandler) },
        { label: "What's Working", value: step4?.whatsWorking },
        { label: 'Biggest Frustration', value: step4?.biggestFrustration },
        { label: 'Monthly Revenue', value: formatMonthlyRevenue(step4?.monthlyRevenue) },
        { label: 'Monthly Order Volume', value: normalizeStringOrList(step4?.monthlyOrderVolume) },
        {
          label: 'Paying Customers So Far',
          value: step4?.customersToDate != null && step4.customersToDate !== '' ? String(step4.customersToDate) : null,
        },
        {
          label: 'More Orders You Can Take On',
          value:
            step4?.monthlyCapacity === 'no_limit'
              ? 'No limit'
              : step4?.monthlyCapacity != null && step4.monthlyCapacity !== ''
                ? `${step4.monthlyCapacity} a month`
                : null,
        },
        { label: 'How Most Found You', value: step4?.customersFoundBy },
        { label: 'Revenue, Last 12 Months', value: labels.label('revenueTrend12Months', step4?.revenueTrend12Months) },
        { label: 'Product Cost', value: normalizeStringOrList(step4?.productCost) },
        { label: 'Retention Pattern', value: labels.label('avgCustomerRetention', step4?.avgCustomerRetention) },
        { label: 'Repeat Purchase Frequency', value: labels.label('repeatPurchaseFrequency', step4?.repeatPurchaseFrequency) },
        { label: 'Website Traffic', value: labels.label('monthlyWebsiteTraffic', step4?.monthlyWebsiteTraffic) },
        { label: 'Email List Size', value: labels.label('emailListSize', step4?.emailListSize) },
        { label: 'Google Analytics', value: formatGoogleAnalyticsConnected(step4?.googleAnalyticsConnected) },
        {
          label: 'Closed sales sent to ad platforms',
          value:
            step4?.closedSalesSentToAdPlatforms === true
              ? 'Yes'
              : step4?.closedSalesSentToAdPlatforms === false
                ? 'No'
                : step4?.closedSalesSentToAdPlatforms === 'unknown'
                  ? "Don't know"
                  : null,
        },
        { label: 'Known Competitors', value: normalizeList(step4?.knownCompetitors) },
        { label: 'Additional Context', value: step4?.additionalContext },
      ],
    },
  ];
}

export function SubmittedInputsSummary({
  campaign,
  preview,
  mode = 'compact',
}: SubmittedInputsSummaryProps) {
  const labels = useWizardOptionLabels();
  const sections = buildSubmittedInputSections(campaign, labels, preview);
  const gridClassName =
    mode === 'compact'
      ? 'lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]'
      : 'lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]';

  return (
    <div className="rounded-2xl border border-border bg-muted/10 p-5 sm:p-6">
      <div className={cn('grid gap-6 lg:gap-0', gridClassName)}>
        {sections.map((section, index) => {
          const items = mode === 'compact' ? section.compactItems : section.fullItems;

          return (
            <section
              key={section.title}
              className={cn(
                'space-y-4',
                index > 0 && 'lg:border-l lg:border-border lg:pl-6',
                index < sections.length - 1 && 'lg:pr-6',
              )}
            >
              <div className="space-y-1">
                <h3 className="text-base font-semibold text-foreground">{section.title}</h3>
                <p className="text-sm leading-6 text-muted-foreground">{section.description}</p>
              </div>

              <div className="space-y-4">
                {items.map((item) => (
                  <SummaryField key={`${section.title}-${item.label}`} {...item} />
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
