'use client';

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Controller, useFieldArray, useForm, type FieldErrors, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  AlertTriangle,
  Check,
  CircleHelp,
  Plus,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { TrustSignalProductsField } from './TrustSignalProductsField';
import { normalizeTrustSignalProducts } from './trustSignalProducts';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { useLastCampaign } from '@/hooks/useLastCampaign';
import { useToast } from '@/hooks/use-toast';
import { SearchableSelect } from '@/shared/components/campaigns/SearchableSelect';
import { AiProcessingNotice } from '@/shared/legal/AiProcessingNotice';
import { usePublicLegalDocuments } from '@/shared/legal/useLegalCatalogue';
import { ChipToggleGroup, OptionSelect } from '@/shared/components/campaigns/WizardChoiceFields';
import { routeQuestionAsks, routeQuestionsFor } from '@/shared/components/campaigns/routeQuestions';
import {
  childrenAudienceUnflagged,
  listExists,
  questionGroupsForPath,
  sellsViaSettled,
  UNSPLIT_RETAIL_CHANNEL,
} from '@/shared/components/campaigns/intakeRules';
import { ApiError } from '@/shared/api/errors';
import { queryKeys } from '@/shared/api/queryKeys';
import { campaignsRepository, legalRepository, wizardRepository } from '@/shared/api/repositories';
import { createIdempotencyKey } from '@/shared/run/idempotency';
import { campaignPlanRouteForDraft, WIZARD_DRAFT_LIMIT_CODE } from '@/shared/payments/campaign-entitlement';
import { resolveLegalErrorMessage } from '@/shared/legal/legal-error';
import {
  areWizardRequiredConsentsSatisfied,
  buildConsentToggleState,
  getWizardConsents,
  resolveConsentAction,
  type ConsentToggleState,
} from '@/shared/legal/legal-flow-utils';
import { useConsentCatalogue } from '@/shared/legal/useLegalCatalogue';
import { MoneyInput } from '@/shared/components/campaigns/MoneyInput';
import {
  amountTextFromSaved,
  formatMoney,
  toMoneyAnswer,
} from '@/shared/types/money';
import {
  economicsStepAnswersSchema,
  goalsStepAnswersSchema,
  step1Schema,
  step2Schema,
  step3Schema,
  type Step1FormData,
  type Step2FormData,
  type Step3FormData,
} from '@/shared/schemas/wizard';
import {
  formatBusinessModel,
  formatBusinessType,
  formatMarketScope,
} from '@/shared/types/campaign';
import type { LegalConsentType } from '@/shared/types/legal';
import {
  createWizardOptionLabels,
  formatMonthlyRevenue,
  type DigitalPresenceLink,
  type RankedSalesChannel,
  type SocialHandle,
  type WizardFieldOptionV2,
  type WizardOptionLabels,
  type WizardOptionsResponseV2,
  CLOSE_RATE_BAND_OPTIONS,
  GROSS_MARGIN_BAND_OPTIONS,
  MONTHLY_MARKETING_SPEND_VALUES,
  normalizeCreativeCapabilities,
  toCurrentWizardValue,
  toggleCreativeCapability,
  withCurrentPresenceLinks,
} from '@/shared/types/wizard';

type WizardModalStep = 1 | 2 | 3 | 4 | 5 | 6 | 7;

interface CampaignWizardModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCommitSuccess: (href: string) => void;
  campaignId?: string | null;
  initialStep: WizardModalStep;
}

const OPTIONAL_SELECT_VALUE = '__empty__';

/**
 * Conversion paths that end in a conversation (v3 P2). Sales capacity, the
 * typical deal value, the enquiry rate and the sales cycle are asked on
 * these; order value and order volume on the rest. Mirrors the backend's
 * LEAD_GENERATION_PATHS_V2.
 */
const LEAD_GENERATION_PATHS = new Set(['lead_form', 'book_call', 'book_demo', 'whatsapp']);

/** V3-451: the paths that leave how the customer does it open, so it is asked. */
const CONTACT_METHOD_PATHS = new Set(['lead_form', 'book_appointment']);

const EMPTY_STEP_1_VALUES: Step1FormData = {
  title: '',
  marketingTargetType: '',
  focusName: '',
  sourceType: '',
  primaryUrl: '',
  targetMarkets: [],
  primaryMarket: '',
  marketScope: '',
  operationalLocations: [],
  regionalLanguageExpansionEnabled: false,
  regionalLanguages: [],
  marketLocation: '',
  currency: '',
};

const EMPTY_STEP_2_VALUES: Step2FormData = {
  businessName: '',
  industryCategory: '',
  businessType: '',
  businessModel: undefined,
  sellsTo: '',
  sellsVia: '',
  offerType: '',
  audienceModel: '',
  lifecycleStage: '',
  businessDescription: '',
  productCategory: '',
  productOrService: [],
  priorityOffering: '',
  offerSummary: '',
  priceRange: '',
  priceRangeLow: '',
  priceRangeHigh: '',
  differentiators: [],
  trustSignals: [],
  trustSignalsNoneYet: false,
  trustSignalProducts: [],
  sensitiveCategoryFlags: [],
  complianceSensitiveClaims: [],
  claimsNeverSay: [],
  disclaimersAlwaysShow: [],
  claimsWithProof: [],
  salesChannels: [],
  primaryConversionPath: '',
  contactMethods: [],
  websiteTakesOrders: '',
  chatClose: '',
  planChannels: [],
  socialHandles: [],
  digitalPresenceLinks: [],
};

// Deal value and gross margin start unset rather than pre-filled: a default
// band is a guess wearing an answer, which is the failure the free-text
// `not_sure` field produced on the last run. The select shows its placeholder
// and validation asks for a real choice.
const EMPTY_STEP_3_VALUES: Step3FormData = {
  primaryTargetSegment: '',
  targetPersona: '',
  targetAudience: '',
  audienceSegments: [],
  language: '',
  reportLanguage: '',
  painPoints: [],
  desiredOutcome: '',
  decisionProcess: '',
  buyerRoles: [],
  constraints: [],
  monthlyMarketingSpend: undefined,
  paidMediaBudgetRange: '',
  monthlyMarketingBudget: '',
  paidAdsShare: '',
  primaryGoal: '',
  marketingHandler: '',
  contentCapacity: '',
  marketingHoursPerWeek: '',
  creativeCapabilities: [],
  salesCapacity: '',
  currentMarketingActivity: [],
  pastMarketing: '',
  whatsWorking: '',
  biggestFrustration: '',
  knownCompetitorStatus: '',
  channelsToAvoid: [],
  channelsStronglyPreferred: [],
  executionConstraints: [],
  // An optional consent is given only by ticking it.
  dataConsentOptIn: false,
  monthlyRevenue: '',
  averageOrderValue: '',
  averageContractValue: '',
  averageOrderValueAmount: '',
  typicalDealValue: '',
  monthlyRevenueAmount: '',
  grossMarginPercentage: '',
  dealValueBand: undefined,
  grossMarginBand: undefined,
  closeRateBand: 'not_tracked',
  paybackWindow: '',
  monthlyOrderVolume: '',
  customersToDate: '',
  monthlyCapacity: '',
  customersFoundBy: '',
  revenueTrend12Months: '',
  productCost: '',
  monthlyOrdersPerSubscriber: '',
  monthlyChurnRate: '',
  avgCustomerRetention: '',
  repeatPurchaseFrequency: '',
  salesCycleLength: '',
  googleAnalyticsConnected: '',
  closedSalesSentToAdPlatforms: '',
  monthlyWebsiteTraffic: '',
  emailListSize: '',
  knownCompetitors: [],
  additionalContext: '',
  ageRanges: [],
  childrenAudience: '',
  genderSkew: '',
  buyingTriggers: [],
  peakSeasons: [],
  currentOffers: [],
  existingAssets: [],
  whatsappListSize: '',
  smsListSize: '',
  communitySize: '',
  emailListConsent: '',
  smsListConsent: '',
  whatsappListConsent: '',
  customerAcquisitionCost: '',
  subscriptionOffered: '',
  subscriptionMode: '',
  subscriberMonths: '',
};

const WIZARD_STEPS: Array<{ step: WizardModalStep; label: string; hint: string }> = [
  { step: 1, label: 'Focus', hint: 'Focus' },
  { step: 2, label: 'Business', hint: 'Business' },
  { step: 3, label: 'Audience', hint: 'Audience' },
  { step: 4, label: 'Channels', hint: 'Channels' },
  { step: 5, label: 'Goals', hint: 'Goals' },
  { step: 6, label: 'Economics', hint: 'Economics' },
  { step: 7, label: 'Review', hint: 'Review & Consent' },
];

// Which consents the wizard asks for, and which are required, come from the
// Backend's consent catalogue. Unset consents read as not given.
const DEFAULT_WIZARD_CONSENT_STATE: ConsentToggleState = {};

// The wizard's step-7 `dataConsentOptIn` answer records the same choice as
// this consent, so the two are kept in step.
const BENCHMARK_CONSENT_TYPE: LegalConsentType = 'BENCHMARK_DATA';

/** "PRIVACY_PROCESSING" -> "wizard-consent-privacy-processing" (the E2E page object's ids). */
function wizardConsentTestId(consentType: LegalConsentType): string {
  return `wizard-consent-${consentType.toLowerCase().replace(/_/g, '-')}`;
}

type WizardStringOption = {
  value: string;
  label: string;
  canonicalToken?: string;
  sourceValue?: string;
};

// One strategy covers one country, and research runs for the whole of it.
// Which countries can be chosen is the Backend's to say: it serves them as
// `fieldOptions.targetMarkets` (ISO 3166-1 alpha-2 codes, e.g. GB).
// Each carries the currency its businesses usually run in (v3 P4), offered
// first when the country is picked; the client can change it.
type WizardCountryOption = { value: string; label: string; defaultCurrency?: string };

/** The served country a saved value names, matched by code or by name; '' when none. */
function toWizardCountryCode(value: string | null | undefined, options: WizardCountryOption[]): string {
  const token = (value ?? '').trim().toLowerCase().replace(/\./g, '');
  if (!token) return '';
  return (
    options.find((option) => option.value.toLowerCase() === token || option.label.toLowerCase() === token)?.value ?? ''
  );
}

// Where inside the one country this plan is aimed. Regional asks which
// cities or states; the backend treats the old "local" the same as regional.
const WIZARD_MARKET_SCOPES = ['national', 'regional'] as const;

function getWizardMarketScopeLabel(scope: string, countryLabel: string) {
  return scope === 'national'
    ? `National — across ${countryLabel}`
    : 'Regional — specific cities or states';
}

const MARKETING_TARGET_DESCRIPTIONS: Record<string, string> = {
  whole_business: 'A business, brand, or store as a whole',
  product_or_service: 'One specific product or service',
  launch: 'A new launch or release',
  market_expansion: 'Taking the business into a new country',
  specific_audience: 'Focused on one audience segment',
  other: 'Any other strategy focus',
};

const SOURCE_TYPE_DESCRIPTIONS: Record<string, string> = {
  website: 'Use a site or landing page',
  digital_presence_only: 'Use social, listing, or profile links only',
  manual_only: 'No source URL, rely on typed inputs',
};

const WIZARD_MONO_STYLE: React.CSSProperties = {
  fontFamily: '"Geist Mono", "Courier New", monospace',
};
// Headings: the homepage's Outfit (the name is kept from the serif it replaced).
const WIZARD_SERIF_STYLE: React.CSSProperties = {
  fontFamily: 'var(--font-outfit)',
  fontFeatureSettings: '"kern" 1, "liga" 1',
  textRendering: 'optimizeLegibility',
};
// The dusk tokens (app/globals.css .dark), set here too because the wizard
// opens in a portal outside the app's wrapper.
const WIZARD_CONTRAST_THEME = {
  '--background': '#232323',
  '--foreground': '#F5F5F4',
  '--card': '#282828',
  '--card-foreground': '#F5F5F4',
  '--popover': '#2B2B2B',
  '--popover-foreground': '#F5F5F4',
  '--primary': '#FFFFFF',
  '--primary-foreground': '#1E1E1E',
  '--secondary': '#363636',
  '--secondary-foreground': '#F5F5F4',
  '--muted': '#2E2E2E',
  '--muted-foreground': '#A6A6A2',
  '--accent': '#363636',
  '--accent-foreground': '#FFFFFF',
  '--border': 'rgba(255, 255, 255, 0.1)',
  '--input': 'rgba(255, 255, 255, 0.14)',
  '--ring': 'rgba(255, 255, 255, 0.4)',
} as React.CSSProperties;

function WizardSectionCard({
  eyebrow,
  title,
  description,
  children,
  className,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('overflow-hidden rounded-[18px] border border-white/15 bg-[#2A2A2A] shadow-[0_1px_0_rgba(50,56,65,0.03)]', className)}>
      <div className="border-b border-white/10 px-6 py-5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/60">{eyebrow}</p>
        <div className="mt-1.5">
          <div className="flex items-center gap-2">
            <h3 className="text-[17px] font-semibold tracking-[-0.02em] text-white/90">{title}</h3>
            {description ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    className="inline-flex h-5 w-5 items-center justify-center rounded-full text-white/60 transition hover:text-white/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/25"
                    aria-label={`More information about ${title}`}
                  >
                    <CircleHelp className="h-4 w-4" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top" sideOffset={8} className="max-w-[260px] rounded-lg bg-[#2A2A2A] px-3 py-2 text-xs leading-5 text-white/90">
                  {description}
                </TooltipContent>
              </Tooltip>
            ) : null}
          </div>
        </div>
      </div>
      <div className="space-y-5 px-6 py-5">{children}</div>
    </section>
  );
}

function SummaryField({
  label,
  value,
  className,
}: {
  label: string;
  value?: string | null;
  className?: string;
}) {
  return (
    <div className={cn('space-y-1', className)}>
      <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-white/60">{label}</p>
      <p className={cn('text-[14px] leading-6 text-white/90', !value && 'italic text-white/40')}>{value || 'Not provided'}</p>
    </div>
  );
}

function wizardFieldTestId(field: string) {
  return `campaign-wizard-${field}`;
}

function FieldLabel({
  label,
  helper,
  required,
  className,
}: {
  label: string;
  helper?: string;
  required?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('flex items-center gap-1.5', className)}>
      <p className="text-[14px] font-semibold leading-6 text-white/90">
        {label}
        {required ? <span className="ml-1 text-white/90">*</span> : null}
      </p>
      {helper ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              className="inline-flex h-4 w-4 items-center justify-center rounded-full text-white/60 transition hover:text-white/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/25"
              aria-label={`More information about ${label}`}
            >
              <CircleHelp className="h-3.5 w-3.5" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="top" sideOffset={6} className="max-w-[220px] rounded-lg bg-[#2A2A2A] px-2.5 py-2 text-xs leading-5 text-white/90">
            {helper}
          </TooltipContent>
        </Tooltip>
      ) : null}
    </div>
  );
}

function StepTrail({
  step,
}: {
  step: WizardModalStep;
}) {
  return (
    <div className="flex items-start">
      {WIZARD_STEPS.map((wizardStep, index) => {
        const isComplete = wizardStep.step < step;
        const isActive = wizardStep.step === step;

        return (
          <div key={wizardStep.step} className="flex min-w-0 flex-1 items-start">
            <div className="flex min-w-[48px] flex-col items-center gap-3 text-center">
              <div
                className={cn(
                  'flex h-9 w-9 items-center justify-center rounded-full border text-[11px] font-semibold transition',
                  isComplete
                    ? 'border-white/50 bg-white/20 text-white/90'
                    : isActive
                      ? 'border-white/50 bg-white/20 text-white/90 ring-[4px] ring-white/25'
                      : 'border-white/15 bg-[#2A2A2A] text-white/60',
                )}
              >
                {isComplete ? <Check className="h-4 w-4" /> : `0${wizardStep.step}`}
              </div>
              <p
                style={WIZARD_MONO_STYLE}
                className={cn('text-[10px] font-semibold uppercase tracking-[0.08em]', isActive || isComplete ? 'text-white/90' : 'text-white/50')}
              >
                {wizardStep.label}
              </p>
            </div>
            {index < WIZARD_STEPS.length - 1 ? (
              <div className="mt-[18px] h-[1.5px] flex-1 bg-white/10" />
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

function SectionDivider() {
  return <div className="border-t border-white/10" />;
}

function ReviewSection({
  title,
  description,
  filledLabel,
  onEdit,
  children,
  confirmationId,
  confirmationLabel,
  checked,
  onCheckedChange,
}: {
  title: string;
  description: string;
  filledLabel: string;
  onEdit: () => void;
  children: ReactNode;
  confirmationId?: string;
  confirmationLabel?: string;
  checked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
}) {
  return (
    <Card data-testid={`campaign-wizard-review-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`} className="rounded-[18px] border-border/80 bg-card/95 shadow-none">
      <CardHeader className="flex flex-row items-start justify-between gap-4 px-6 py-5">
        <div className="space-y-1">
          <CardTitle className="text-[17px] font-semibold text-foreground">{title}</CardTitle>
          <CardDescription className="text-[14px] leading-6 text-foreground/80">{description}</CardDescription>
        </div>
        <div className="flex items-center gap-3">
          <p className="text-[14px] text-foreground/80">{filledLabel}</p>
          <Button type="button" variant="outline" size="sm" className="rounded-xl border-border/80 bg-card/95 px-4" onClick={onEdit}>
            Edit
          </Button>
        </div>
      </CardHeader>
      <CardContent className="border-t border-border/60 px-6 py-6">
        {children}
      </CardContent>
      {confirmationId && confirmationLabel && onCheckedChange ? (
        <CardFooter className="px-6 pb-5 pt-0">
          <div className="flex w-full items-start gap-4 rounded-2xl border border-border/80 bg-card/95 p-4">
            <Checkbox
              data-testid={confirmationId}
              id={confirmationId}
              checked={checked}
              onCheckedChange={(next) => onCheckedChange(next === true)}
              className="mt-1"
            />
            <div className="space-y-1">
              <label htmlFor={confirmationId} className="cursor-pointer text-sm font-medium text-foreground/90">
                {confirmationLabel}
              </label>
            </div>
          </div>
        </CardFooter>
      ) : null}
    </Card>
  );
}

function countFilled(values: Array<string | number | boolean | null | undefined | unknown[]>) {
  return values.reduce<number>((count, value) => {
    if (Array.isArray(value)) {
      return value.length ? count + 1 : count;
    }

    if (typeof value === 'boolean') {
      return value ? count + 1 : count;
    }

    return value ? count + 1 : count;
  }, 0);
}

function ReviewGrid({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div className="grid gap-x-8 gap-y-5 md:grid-cols-2">
      {children}
    </div>
  );
}

function CheckSummaryCard({
  id,
  checked,
  onCheckedChange,
  label,
}: {
  id: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label: string;
}) {
  return (
    <div className="flex w-full items-start gap-4 rounded-2xl border border-border/80 bg-card/95 p-4">
      <Checkbox
        id={id}
        checked={checked}
        onCheckedChange={(next) => onCheckedChange(next === true)}
        className="mt-1"
      />
      <div className="space-y-1">
        <label htmlFor={id} className="cursor-pointer text-sm font-medium text-foreground/90">
          {label}
        </label>
      </div>
    </div>
  );
}

function ReviewLoadingCard() {
  return (
    <Card className="h-40 animate-pulse rounded-[18px] border-border/80 bg-card/95 shadow-none" />
  );
}

function StepFooter({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div className="border-t border-white/10 bg-[rgba(9,10,12,0.92)] px-7 py-5">
      <div className="mx-auto flex w-full max-w-[920px] justify-end gap-3">
        {children}
      </div>
    </div>
  );
}

function GhostFooterSpacer() {
  return <div className="h-1" />;
}

function OptionBullet({ selected }: { selected: boolean }) {
  return (
    <span
      className={cn(
        'mt-1 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-[1.5px] bg-[#2A2A2A] transition',
        selected ? 'border-white/55' : 'border-white/15',
      )}
    >
      <span
        className={cn(
          'h-2.5 w-2.5 rounded-full transition',
          selected ? 'bg-white/85' : 'bg-transparent',
        )}
      />
    </span>
  );
}

function EmptyDashedAction({
  children,
  onClick,
}: {
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-[48px] w-full items-center justify-center rounded-2xl border border-dashed border-white/15 bg-[#2A2A2A] text-[15px] font-medium text-white/60 transition hover:border-white/45 hover:text-white/90"
    >
      {children}
    </button>
  );
}

function FilledCounterLabel({
  current,
  total,
}: {
  current: number;
  total: number;
}) {
  return <>{`${current}/${total} filled`}</>;
}

function SelectFieldWrapper({ children }: { children: ReactNode }) {
  return <div className="space-y-2">{children}</div>;
}

function FieldTextArea({
  children,
}: {
  children: ReactNode;
}) {
  return <div className="space-y-2">{children}</div>;
}

function FieldInput({
  children,
}: {
  children: ReactNode;
}) {
  return <div className="space-y-2">{children}</div>;
}

function FooterButtonRow({
  children,
}: {
  children: ReactNode;
}) {
  return <StepFooter>{children}</StepFooter>;
}

function QuietHint({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <p className="text-[13px] leading-6 text-white/60">{children}</p>
  );
}

function SoftNotice({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div className="rounded-2xl bg-[rgba(14,15,18,0.86)] px-4 py-3 text-[14px] leading-6 text-white/60">
      {children}
    </div>
  );
}

function FixedCheckboxRow({
  id,
  checked,
  onCheckedChange,
  label,
  tone = 'default',
}: {
  id: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label: ReactNode;
  /** Consents sit on a lighter row, apart from the confirmations. */
  tone?: 'default' | 'consent';
}) {
  return (
    <div
      className={cn(
        'flex w-full items-start gap-4 rounded-2xl border p-4',
        tone === 'consent' ? 'border-white/20 bg-white/[0.08]' : 'border-white/15 bg-[#2A2A2A]',
      )}
    >
      <Checkbox data-testid={id} id={id} checked={checked} onCheckedChange={(next) => onCheckedChange(next === true)} className="mt-1" />
      <label htmlFor={id} className="cursor-pointer text-sm font-medium text-white/90">
        {label}
      </label>
    </div>
  );
}

/**
 * A consent's name, linked to its details when the backend gives a page for
 * them. It opens in a new tab so the wizard stays as it is; a link inside the
 * label does not tick the box.
 */
function ConsentLabel({
  label,
  required,
  detailsUrl,
}: {
  label: string;
  required: boolean;
  detailsUrl?: string | null;
}) {
  const suffix = ` consent (${required ? 'required' : 'optional'})`;
  if (!detailsUrl) {
    return (
      <>
        {label}
        {suffix}
      </>
    );
  }
  return (
    <>
      <a
        href={detailsUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="underline decoration-white/40 underline-offset-4 hover:decoration-white"
      >
        {label}
      </a>
      {suffix}
    </>
  );
}

function ReviewSectionStack({
  children,
}: {
  children: ReactNode;
}) {
  return <div className="space-y-5">{children}</div>;
}

function InlineDivider() {
  return <div className="border-t border-white/10" />;
}

function StepPage({
  children,
}: {
  children: ReactNode;
}) {
  return <div className="mt-6 space-y-5">{children}</div>;
}

function ReviewContentWrap({
  children,
}: {
  children: ReactNode;
}) {
  return <div className="space-y-5">{children}</div>;
}

function ReviewFooter({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div className="border-t border-white/10 bg-[rgba(9,10,12,0.92)] px-7 py-5">
      <div className="mx-auto flex w-full max-w-[920px] justify-end gap-3">{children}</div>
    </div>
  );
}

function InlineMutedLabel({
  children,
}: {
  children: ReactNode;
}) {
  return <p className="text-[14px] leading-6 text-white/60">{children}</p>;
}

function RequiredAsterisk() {
  return <span className="ml-1 text-white/90">*</span>;
}

function LabelText({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

function OptionLabelDescription({
  label,
  description,
}: {
  label: string;
  description?: string;
}) {
  return (
    <div className="min-w-0 space-y-1.5">
      <p className="text-[15px] font-semibold leading-[1.35] text-foreground">{label}</p>
      {description ? <p className="max-w-[22ch] text-[14px] leading-[1.55] text-foreground/80">{description}</p> : null}
    </div>
  );
}

function ReviewConfirmCard({
  id,
  checked,
  onCheckedChange,
  label,
  tone,
}: {
  id: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label: ReactNode;
  tone?: 'default' | 'consent';
}) {
  return <FixedCheckboxRow id={id} checked={checked} onCheckedChange={onCheckedChange} label={label} tone={tone} />;
}

function FinalConfirmationCard({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <Card className="rounded-[18px] border-white/15 bg-[#2A2A2A] shadow-none">
      {children}
    </Card>
  );
}

function LightHeaderRow({
  children,
}: {
  children: ReactNode;
}) {
  return <div className="space-y-3">{children}</div>;
}

function MutedSummaryText({
  children,
}: {
  children: ReactNode;
}) {
  return <span className="text-white/60">{children}</span>;
}

function CompactCardContent({
  children,
}: {
  children: ReactNode;
}) {
  return <div className="space-y-4">{children}</div>;
}

function TightDivider() {
  return <div className="border-t border-white/10" />;
}

function GhostSecondaryText({
  children,
}: {
  children: ReactNode;
}) {
  return <p className="text-[14px] leading-6 text-white/60">{children}</p>;
}

function ReviewStat({
  children,
}: {
  children: ReactNode;
}) {
  return <span>{children}</span>;
}

function LightStepHeader({
  children,
}: {
  children: ReactNode;
}) {
  return <div className="space-y-4">{children}</div>;
}

function ReviewTopRow({
  children,
}: {
  children: ReactNode;
}) {
  return <div className="space-y-5">{children}</div>;
}

function OptionCardContent({
  children,
  density = 'default',
}: {
  children: ReactNode;
  density?: 'default' | 'compact' | 'inline' | 'list';
}) {
  return (
    <div
      className={cn(
        'grid items-start',
        density === 'inline' ? 'grid-cols-[18px_minmax(0,1fr)] gap-x-3' : 'grid-cols-[20px_minmax(0,1fr)] gap-x-4',
      )}
    >
      {children}
    </div>
  );
}

function DarkPrimaryButton({
  children,
  className,
  ...props
}: React.ComponentProps<typeof Button>) {
  return (
    <Button
      className={cn(
        'rounded-2xl border border-white/50 bg-white px-6 text-[#1E1E1E] hover:bg-[#E9E9E6]',
        className,
      )}
      {...props}
    >
      {children}
    </Button>
  );
}

function LightOutlineButton({
  children,
  className,
  ...props
}: React.ComponentProps<typeof Button>) {
  return (
    <Button
      variant="outline"
      className={cn(
        'rounded-2xl border-white/35 bg-[#2A2A2A] px-6 text-white/90 hover:border-white/50 hover:bg-[#2A2A2A] hover:text-white/90',
        className,
      )}
      {...props}
    >
      {children}
    </Button>
  );
}

function SmallEditButton({
  children,
  className,
  ...props
}: React.ComponentProps<typeof Button>) {
  return (
    <Button
      variant="outline"
      size="sm"
      className={cn(
        'rounded-xl border-white/30 bg-[#2A2A2A] px-4 text-white/90 hover:bg-[#2A2A2A]',
        className,
      )}
      {...props}
    >
      {children}
    </Button>
  );
}

function ReviewNotProvidedText({
  children,
}: {
  children: ReactNode;
}) {
  return <span className="italic text-foreground/55">{children}</span>;
}

function ReviewTitle({
  children,
}: {
  children: ReactNode;
}) {
    return <>{children}</>;
}

function ReviewDesc({
  children,
}: {
  children: ReactNode;
}) {
  return <>{children}</>;
}

function ReviewFilled({
  children,
}: {
  children: ReactNode;
}) {
  return <>{children}</>;
}

function ReviewEdit({
  children,
}: {
  children: ReactNode;
}) {
  return <>{children}</>;
}

function ReviewSectionHeader({
  children,
}: {
  children: ReactNode;
}) {
  return <>{children}</>;
}

function ReviewBody({
  children,
}: {
  children: ReactNode;
}) {
  return <>{children}</>;
}

function ReviewCheckbox({
  children,
}: {
  children: ReactNode;
}) {
  return <>{children}</>;
}

function ReviewFooterAction({
  children,
}: {
  children: ReactNode;
}) {
  return <>{children}</>;
}

function FinalIconWrap({
  children,
}: {
  children: ReactNode;
}) {
  return <div className="rounded-xl border border-border/80 bg-muted/60 p-2">{children}</div>;
}

function MutedHelper({
  children,
}: {
  children: ReactNode;
}) {
  return <p className="text-[14px] leading-6 text-foreground/80">{children}</p>;
}

function SubtleNote({
  children,
}: {
  children: ReactNode;
}) {
  return <div className="rounded-2xl bg-muted/60 px-4 py-3 text-[14px] leading-6 text-foreground/80">{children}</div>;
}

function EmptyActionButton({
  children,
  onClick,
}: {
  children: ReactNode;
  onClick: () => void;
}) {
  return <EmptyDashedAction onClick={onClick}>{children}</EmptyDashedAction>;
}

function FieldMeta({
  error,
}: {
  error?: string;
}) {
  if (!error) {
    return null;
  }

  return (
    <div className="space-y-1">
      <p role="alert" className="text-xs leading-5 text-destructive">
        {error}
      </p>
    </div>
  );
}

function TagInputField({
  fieldKey,
  label,
  helper,
  required,
  placeholder,
  footnote,
  values,
  pendingValue,
  onPendingChange,
  onAdd,
  onRemove,
  error,
  className,
}: {
  fieldKey: string;
  label: string;
  helper?: string;
  required?: boolean;
  placeholder: string;
  footnote?: string;
  values: string[];
  pendingValue: string;
  onPendingChange: (value: string) => void;
  onAdd: () => void;
  onRemove: (index: number) => void;
  error?: string;
  className?: string;
}) {
  return (
    <div className={cn('space-y-3', className)}>
      <div className="space-y-1">
        <FieldLabel label={label} helper={helper} required={required} />
        <FieldMeta error={error} />
      </div>

      {values.length ? (
        <div className="flex flex-wrap gap-2">
          {values.map((value, index) => (
            <Badge key={`${label}-${value}-${index}`} variant="secondary" className="gap-2 rounded-full border border-border/80 bg-card/95 px-3 py-1 text-foreground/90 shadow-none">
              <span className="max-w-[220px] truncate">{value}</span>
              <button
                type="button"
                onClick={() => onRemove(index)}
                className="rounded-full text-foreground/75 transition hover:text-foreground/90"
                aria-label={`Remove ${value}`}
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
        </div>
      ) : null}

      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          data-testid={wizardFieldTestId(fieldKey)}
          className="h-[46px] rounded-[12px] border-border/80 bg-card/95 px-4 text-[15px] text-foreground shadow-none placeholder:text-foreground/60"
          value={pendingValue}
          onChange={(event) => onPendingChange(event.target.value)}
          placeholder={placeholder}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              event.stopPropagation();
              onAdd();
            }
          }}
        />
        <LightOutlineButton type="button" onClick={onAdd} className="h-[46px] px-5 sm:w-auto">
          <Plus className="mr-2 h-4 w-4" />
          Add
        </LightOutlineButton>
      </div>
      {footnote ? <p className="text-[13px] leading-6 text-foreground/80">{footnote}</p> : null}
    </div>
  );
}

function SelectCardGroup<T extends string>({
  fieldKey,
  label,
  value,
  options,
  onChange,
  helper,
  required,
  error,
  columnsClassName = 'md:grid-cols-3',
  density = 'default',
}: {
  fieldKey: string;
  label: string;
  value?: T;
  options: Array<{ value: T; label: string; description?: string }>;
  onChange: (value: T) => void;
  helper?: string;
  required?: boolean;
  error?: string;
  columnsClassName?: string;
  density?: 'default' | 'compact' | 'inline' | 'list';
}) {
  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <FieldLabel label={label} helper={helper} required={required} />
        <FieldMeta error={error} />
      </div>
      <div className={cn('grid items-start gap-3', columnsClassName)}>
        {options.map((option) => {
          const isSelected = value === option.value;

          return (
            <button
              key={option.value}
              data-testid={`${wizardFieldTestId(fieldKey)}-${option.value}`}
              aria-pressed={isSelected}
              type="button"
              onClick={() => onChange(option.value)}
              className={cn(
                'rounded-2xl border bg-[#2A2A2A] text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30',
                density === 'inline'
                  ? 'px-4 py-4'
                  : density === 'list'
                    ? 'px-4 py-3.5'
                  : density === 'compact'
                    ? 'px-5 py-4'
                    : 'px-5 py-[18px]',
                isSelected
                  ? 'border-white/55 shadow-[0_8px_18px_rgba(50,56,65,0.06)]'
                  : 'border-white/15 hover:border-white/45',
              )}
            >
              <OptionCardContent density={density}>
                <OptionBullet selected={isSelected} />
                <div className={cn('min-w-0 space-y-1.5', density !== 'default' && 'space-y-1')}>
                  <p
                    className={cn(
                      'font-semibold text-foreground',
                      density === 'inline' ? 'text-[14px] leading-[1.3]' : density === 'list' ? 'text-[15px] leading-[1.3]' : 'text-[15px] leading-[1.35]',
                    )}
                  >
                    {option.label}
                  </p>
                  {option.description ? (
                    <p
                      className={cn(
                        'text-foreground/80',
                        density === 'inline' ? 'text-[13px] leading-[1.45]' : density === 'list' ? 'text-[14px] leading-[1.45]' : 'text-[14px] leading-[1.55]',
                      )}
                    >
                      {option.description}
                    </p>
                  ) : null}
                </div>
              </OptionCardContent>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function moveToNextWizardField(event: KeyboardEvent<HTMLElement>) {
  if (
    event.key !== 'Enter' ||
    event.shiftKey ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.nativeEvent.isComposing
  ) {
    return;
  }

  const target = event.target as HTMLElement | null;
  const currentField = target?.closest('input, textarea, [role="combobox"]') as HTMLElement | null;
  const form = currentField?.closest('form');

  if (!currentField || !form) {
    return;
  }

  event.preventDefault();

  const fields = Array.from(
    form.querySelectorAll<HTMLElement>(
      'input:not([type="hidden"]):not([disabled]), textarea:not([disabled]), [role="combobox"]:not([disabled])',
    ),
  ).filter((field) => field.offsetParent !== null && field.getAttribute('aria-hidden') !== 'true');

  const currentIndex = fields.findIndex((field) => field === currentField);
  if (currentIndex === -1 || currentIndex >= fields.length - 1) {
    return;
  }

  fields[currentIndex + 1]?.focus();
}

function getFieldOptions(
  wizardOptions: WizardOptionsResponseV2 | undefined,
  fieldKey: string,
) {
  const rawOptions = wizardOptions?.fieldOptions?.[fieldKey];

  if (!Array.isArray(rawOptions)) {
    return [];
  }

  return rawOptions;
}

type StringFieldOptionsConfig = {
  /**
   * Which backend field becomes the option value. The canonical token is the
   * snake_case form (`notSure` -> `not_sure`); `value` keeps the backend's own
   * spelling, for fields whose contract is the camelCase value itself.
   */
  valueFrom?: 'canonicalToken' | 'value';
};

/** A preview step's field, for the answers its type does not list yet. */
function previewValue(step: unknown, key: string): unknown {
  return step && typeof step === 'object' ? (step as Record<string, unknown>)[key] : undefined;
}

/**
 * A field's options as the backend serves them, labels included (V3-03):
 * there is no local list, so until the options load the list is empty.
 */
function getStringFieldOptions(
  wizardOptions: WizardOptionsResponseV2 | undefined,
  fieldKey: string,
  { valueFrom = 'canonicalToken' }: StringFieldOptionsConfig = {},
): WizardStringOption[] {
  return getFieldOptions(wizardOptions, fieldKey)
    .filter((option): option is WizardFieldOptionV2 & { value: string } => typeof option.value === 'string')
    .map((option) => ({
      value: valueFrom === 'value' ? option.value : option.canonicalToken || option.value,
      label: option.label || option.value,
      canonicalToken: option.canonicalToken,
      sourceValue: option.value,
    }));
}

function getBooleanFieldOptions(
  wizardOptions: WizardOptionsResponseV2 | undefined,
  fieldKey: string,
): WizardFieldOptionV2[] {
  return getFieldOptions(wizardOptions, fieldKey)
    .filter((option): option is WizardFieldOptionV2 & { value: boolean } => typeof option.value === 'boolean')
    .map((option) => ({
      value: option.value,
      label: option.label || String(option.value),
      canonicalToken: option.canonicalToken,
    }));
}

function normalizeStringOptionValue(value: unknown, options: WizardStringOption[]) {
  const normalizedValue = normalizeString(typeof value === 'string' ? value : undefined);
  if (!normalizedValue) {
    return '';
  }

  // Until the options load, a saved answer is kept as saved: matching it
  // against no list would clear it, and the next save would send the blank.
  if (!options.length) {
    return normalizedValue;
  }

  const matchingOption = options.find(
    (option) =>
      option.value === normalizedValue ||
      option.canonicalToken === normalizedValue ||
      option.sourceValue === normalizedValue,
  );

  return matchingOption?.value ?? '';
}

function getDefaultStringOptionValue(options: WizardStringOption[], preferredValue?: string) {
  if (preferredValue) {
    const normalizedPreferredValue = normalizeStringOptionValue(preferredValue, options);
    if (normalizedPreferredValue) {
      return normalizedPreferredValue;
    }
  }

  return options[0]?.value ?? '';
}

function getDefaultBooleanOptionValue(options: WizardFieldOptionV2[], preferredValue: boolean) {
  if (options.some((option) => option.value === preferredValue)) {
    return preferredValue;
  }

  const firstBoolean = options.find((option) => typeof option.value === 'boolean');
  return typeof firstBoolean?.value === 'boolean' ? firstBoolean.value : preferredValue;
}

function normalizeString(value?: string | null) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : '';
}

function normalizeOptionalString(value?: string | null) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function normalizeNullableString(value?: string | null) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function validateSourceUrl(sourceType: string | undefined, rawUrl: string | undefined) {
  const normalizedUrl = rawUrl?.trim() || '';

  if (sourceType === 'manual_only') {
    return { valid: true, normalizedUrl: '' };
  }

  if (!normalizedUrl) {
    return {
      valid: false,
      normalizedUrl,
      message: 'A source URL is required for this source type.',
    };
  }

  try {
    new URL(normalizedUrl);
  } catch {
    return {
      valid: false,
      normalizedUrl,
      message: 'Please enter a valid URL.',
    };
  }

  return { valid: true, normalizedUrl };
}

function getTopLevelErrorFields<TFieldValues extends Record<string, unknown>>(
  errors: FieldErrors<TFieldValues>,
) {
  return Object.keys(errors) as Array<keyof TFieldValues>;
}

function normalizeListItems(items?: unknown) {
  if (Array.isArray(items)) {
    return items
      .map((item) => (typeof item === 'string' ? item.trim() : ''))
      .filter(Boolean);
  }

  if (typeof items === 'string') {
    const normalized = items.trim();
    return normalized ? [normalized] : [];
  }

  return [];
}

function normalizeCurrentMarketingActivityItems(
  items: unknown,
  statusOptions: WizardStringOption[],
  assessmentOptions: WizardStringOption[],
): Step3FormData['currentMarketingActivity'] {
  if (!Array.isArray(items)) {
    return [];
  }

  return items
    .map((item) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        return null;
      }

      const entry = item as Record<string, unknown>;
      const channel = normalizeString(typeof entry.channel === 'string' ? entry.channel : '');
      const status = normalizeStringOptionValue(entry.status, statusOptions);
      const workingAssessment = normalizeStringOptionValue(entry.workingAssessment, assessmentOptions);

      if (!channel && !status) {
        return null;
      }

      return {
        channel,
        channelId: normalizeString(typeof entry.channelId === 'string' ? entry.channelId : ''),
        status: status || '',
        workingAssessment,
        evidence: normalizeString(typeof entry.evidence === 'string' ? entry.evidence : ''),
        monthlySpend: normalizeString(typeof entry.monthlySpend === 'string' ? entry.monthlySpend : ''),
        monthlySpendAmount: amountTextFromSaved(entry.monthlySpendAmount),
        timeRunning: normalizeString(typeof entry.timeRunning === 'string' ? entry.timeRunning : ''),
        reasonStopped: normalizeString(typeof entry.reasonStopped === 'string' ? entry.reasonStopped : ''),
        shareOfSpend: normalizeString(typeof entry.shareOfSpend === 'string' ? entry.shareOfSpend : ''),
      };
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item));
}

function isAudienceSegmentsRequired(audienceModel: unknown) {
  return audienceModel === 'b2b2c' || audienceModel === 'marketplace_platform' || audienceModel === 'multi_sided';
}

function isBuyerRolesRequired({
  businessModel,
  audienceModel,
  decisionProcess,
  sellsTo,
}: {
  businessModel: unknown;
  audienceModel: unknown;
  decisionProcess: string;
  sellsTo?: unknown;
}) {
  // v3: required of businesses that sell to businesses; selling to both
  // shows the question and requires neither it nor the consumer ones.
  if (typeof sellsTo === 'string' && sellsTo) {
    return sellsTo === 'businesses';
  }
  const normalizedDecisionProcess = decisionProcess.trim().toLowerCase();
  const committeeLikeDecision = /committee|approval|approver|sign[-\s]?off|procurement|stakeholder/.test(normalizedDecisionProcess);
  const businessModelRequiresRoles = businessModel === 'B2B';
  const audienceModelRequiresRoles = audienceModel === 'b2b2c' || audienceModel === 'marketplace_platform';

  return businessModelRequiresRoles || audienceModelRequiresRoles || committeeLikeDecision;
}

type PrimaryConversionPathValue = string;

function normalizePrimaryConversionPath(
  value: unknown,
  options: WizardStringOption[],
): PrimaryConversionPathValue | '' {
  return normalizeStringOptionValue(value, options);
}

type GoogleAnalyticsConnectedValue = Step3FormData['googleAnalyticsConnected'];

function normalizeGoogleAnalyticsConnected(value: unknown): GoogleAnalyticsConnectedValue {
  if (typeof value === 'boolean') {
    return value;
  }

  if (typeof value === 'string') {
    const normalizedValue = value.trim().toLowerCase();
    if (normalizedValue === 'true') {
      return true;
    }

    if (normalizedValue === 'false') {
      return false;
    }

    if (normalizedValue === 'unknown' || normalizedValue === 'not_sure') {
      return 'unknown';
    }
  }

  return '';
}

function toGoogleAnalyticsSelectValue(value: GoogleAnalyticsConnectedValue) {
  if (value === true) {
    return 'true';
  }

  if (value === false) {
    return 'false';
  }

  if (value === 'unknown') {
    return 'unknown';
  }

  return '';
}

function fromGoogleAnalyticsSelectValue(value: string): GoogleAnalyticsConnectedValue {
  if (value === 'true') {
    return true;
  }

  if (value === 'false') {
    return false;
  }

  if (value === 'unknown') {
    return 'unknown';
  }

  return '';
}

function formatYesNoUnknown(value: boolean | 'unknown' | null | undefined) {
  if (value === true) return 'Yes';
  if (value === false) return 'No';
  if (value === 'unknown') return "Don't know";
  return null;
}

function formatGoogleAnalyticsConnected(value: boolean | 'unknown' | null | undefined) {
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

function inferPrimaryConversionPathFromSalesChannels(channels?: RankedSalesChannel[]): PrimaryConversionPathValue {
  const primaryChannel = normalizeSalesChannels(channels)[0]?.channel;
  if (!primaryChannel) {
    return 'other';
  }

  if (primaryChannel === 'whatsapp') {
    return 'whatsapp';
  }

  if (primaryChannel === 'retail_store') {
    return 'retail_visit';
  }

  if (primaryChannel === 'direct_sales') {
    return 'book_call';
  }

  return 'buy_online';
}

function normalizeSalesChannels(channels?: RankedSalesChannel[]) {
  return (channels ?? [])
    .map((item) => ({
      channel: item.channel,
      rank: typeof item.rank === 'number' ? item.rank : Number(item.rank),
      customName: normalizeString(item.customName),
      salesShare: normalizeString(item.salesShare) || null,
    }))
    .filter((item) => item.channel);
}

function coerceSocialHandles(value: unknown): SocialHandle[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item) => {
      if (!item || typeof item !== 'object') {
        return null;
      }

      const platform = normalizeString((item as { platform?: string }).platform);
      const handle = normalizeString((item as { handle?: string }).handle);

      if (!platform && !handle) {
        return null;
      }

      return {
        platform: platform as SocialHandle['platform'],
        handle,
      };
    })
    .filter(Boolean) as SocialHandle[];
}

function coerceDigitalPresenceLinks(value: unknown): DigitalPresenceLink[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item) => {
      if (!item || typeof item !== 'object') {
        return null;
      }

      const type = normalizeString((item as { type?: string }).type);
      const url = normalizeString((item as { url?: string }).url);
      const label = normalizeString((item as { label?: string | null }).label);

      if (!type && !url && !label) {
        return null;
      }

      return {
        type: type as DigitalPresenceLink['type'],
        url,
        label: label || '',
      };
    })
    .filter(Boolean) as DigitalPresenceLink[];
}

/** The channels in rank order, each with its share of sales when given (v3 P6). */
function formatRankedSalesChannels(
  channels: RankedSalesChannel[] | undefined,
  optionLabels: WizardOptionLabels,
  market: string | null,
) {
  const normalizedChannels = normalizeSalesChannels(channels);
  if (!normalizedChannels.length) {
    return null;
  }

  return normalizedChannels
    .map((item) => {
      const name =
        item.channel === 'other'
          ? item.customName || 'Other'
          : item.channel === UNSPLIT_RETAIL_CHANNEL
            ? // V3-674: no market offers it now, so it has no served label.
              'Retail store (type not stated)'
            : optionLabels.label('salesChannels', item.channel, market);
      const share = optionLabels.label('salesShare', item.salesShare);
      return `${item.rank}. ${name}${share ? ` (${share} of sales)` : ''}`;
    })
    .join(' | ');
}

function formatStringList(values?: string[] | null) {
  const cleaned = normalizeListItems(values);
  return cleaned.length ? cleaned.join(', ') : null;
}

function formatStringOrList(value?: string | string[] | null) {
  const cleaned = normalizeListItems(value);
  return cleaned.length ? cleaned.join(', ') : null;
}

function formatCurrentMarketingActivity(
  activities:
    | Array<{
        channel?: string | null;
        status?: string | null;
        workingAssessment?: string | null;
        shareOfSpend?: string | null;
        monthlySpendAmount?: unknown;
      }>
    | null
    | undefined,
  optionLabels: WizardOptionLabels,
  showMoney: (value: unknown) => string | null,
) {
  if (!activities?.length) {
    return null;
  }

  const cleaned = activities
    .map((activity) => {
      const channel = normalizeString(activity.channel ?? '');
      const status = optionLabels.label('currentMarketingActivityStatus', activity.status);
      const assessment = optionLabels.label('currentMarketingActivityAssessment', activity.workingAssessment);
      const share = optionLabels.label('shareOfSpend', activity.shareOfSpend);
      // The monthly spend is an answer like the others; the review left it out.
      const spend = showMoney(activity.monthlySpendAmount);

      if (!channel) {
        return '';
      }

      return `${channel}${status ? ` (${status})` : ''}${assessment ? ` - ${assessment}` : ''}${spend ? `, ${spend} a month` : ''}${share ? `, ${share} of spend` : ''}`;
    })
    .filter(Boolean);

  return cleaned.length ? cleaned.join(', ') : null;
}

function getFocusNameLabel(sourceType?: Step1FormData['marketingTargetType']) {
  if (sourceType === 'product_or_service') {
    return 'Product or service focus';
  }

  if (sourceType === 'launch') {
    return 'Launch focus';
  }

  if (sourceType === 'specific_audience') {
    return 'Audience focus';
  }

  if (sourceType === 'market_expansion') {
    return 'Expansion focus';
  }

  if (sourceType === 'other') {
    return 'Marketing focus name';
  }

  return 'Business focus name';
}

function getFocusNameHelper(sourceType?: Step1FormData['marketingTargetType']) {
  if (sourceType === 'product_or_service') {
    return 'Name the product or service being marketed.';
  }

  if (sourceType === 'launch') {
    return 'Name the launch campaign, offer, or release focus.';
  }

  if (sourceType === 'specific_audience') {
    return 'Name the audience segment this campaign targets.';
  }

  if (sourceType === 'market_expansion') {
    return 'Name the market expansion focus for this campaign.';
  }

  if (sourceType === 'other') {
    return 'Add a short name that best describes this campaign focus.';
  }

  return 'Name the whole business or brand being marketed.';
}

function getSourceUrlLabel(sourceType?: string) {
  if (sourceType === 'digital_presence_only') {
    return 'Digital presence URL';
  }

  return 'Website / landing page URL';
}

/** V3-677: the Review section an issue's "Edit" link reopens, by step. */
const REVIEW_SECTION_BY_STEP = {
  1: 'focus',
  2: 'business',
  3: 'audience',
  4: 'channels',
  5: 'goals',
  6: 'economics',
} as const;

/** V3-676: a "What this plan covers" line, its bold label kept. */
function renderPlanScopeLine(line: string) {
  const text = line.replace(/^-\s*/, '');
  const match = /^\*\*(.+?)\*\*\s*(.*)$/.exec(text);
  return match ? (
    <>
      <strong>{match[1]}</strong> {match[2]}
    </>
  ) : (
    text
  );
}

function getSalesChannelsErrorMessage(error: unknown) {
  if (!error || typeof error !== 'object') {
    return undefined;
  }

  const fieldError = error as { message?: string; root?: { message?: string } };
  return fieldError.message || fieldError.root?.message;
}

function getArrayFieldError(error: unknown) {
  if (!error || typeof error !== 'object') {
    return undefined;
  }

  return (error as { message?: string }).message;
}

export function resolveWizardStep(currentStep: number | null | undefined): WizardModalStep {
  if (!currentStep || currentStep <= 1) {
    return 1;
  }

  if (currentStep === 2) {
    return 2;
  }

  if (currentStep === 3) {
    return 3;
  }

  if (currentStep === 4) {
    return 4;
  }

  if (currentStep === 5) {
    return 5;
  }

  if (currentStep === 6) {
    return 6;
  }

  return 7;
}

export function resolveWizardResumeStep(lastCompletedStep: number | null | undefined): WizardModalStep {
  if (!lastCompletedStep || lastCompletedStep <= 0) {
    return 1;
  }

  if (lastCompletedStep >= 7) {
    return 7;
  }

  return (lastCompletedStep + 1) as WizardModalStep;
}

export function CampaignWizardModal({
  open,
  onOpenChange,
  onCommitSuccess,
  campaignId,
  initialStep,
}: CampaignWizardModalProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { setLastCampaignId } = useLastCampaign();
  const { toast } = useToast();

  const [activeCampaignId, setActiveCampaignId] = useState<string | null>(campaignId ?? null);
  const [step, setStep] = useState<WizardModalStep>(initialStep);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [showConflictDialog, setShowConflictDialog] = useState(false);
  const [showCommitConfirmDialog, setShowCommitConfirmDialog] = useState(false);

  const [confirmFocus, setConfirmFocus] = useState(false);
  const [confirmBusiness, setConfirmBusiness] = useState(false);
  const [confirmAudience, setConfirmAudience] = useState(false);
  const [confirmGoals, setConfirmGoals] = useState(false);
  const [confirmEconomics, setConfirmEconomics] = useState(false);
  // V3-676: step 4 has its own section and confirmation on Review.
  const [confirmChannels, setConfirmChannels] = useState(false);
  const [readyToGenerate, setReadyToGenerate] = useState(false);
  const [wizardConsentState, setWizardConsentState] = useState<ConsentToggleState>(DEFAULT_WIZARD_CONSENT_STATE);
  const [isSyncingConsent, setIsSyncingConsent] = useState(false);

  const [operationalLocationDraft, setOperationalLocationDraft] = useState('');
  const [differentiatorDraft, setDifferentiatorDraft] = useState('');
  const [trustSignalDraft, setTrustSignalDraft] = useState('');
  const [productOrServiceDraft, setProductOrServiceDraft] = useState('');
  const [sensitiveFlagDraft, setSensitiveFlagDraft] = useState('');
  const [complianceClaimDraft, setComplianceClaimDraft] = useState('');
  const [neverSayDraft, setNeverSayDraft] = useState('');
  const [alwaysShowDraft, setAlwaysShowDraft] = useState('');
  const [audienceSegmentDraft, setAudienceSegmentDraft] = useState('');
  const [constraintDraft, setConstraintDraft] = useState('');
  const [channelsToAvoidDraft, setChannelsToAvoidDraft] = useState('');
  const [channelsPreferredDraft, setChannelsPreferredDraft] = useState('');
  const [painPointDraft, setPainPointDraft] = useState('');
  const [buyerRoleDraft, setBuyerRoleDraft] = useState('');
  const [competitorDraft, setCompetitorDraft] = useState('');

  const step1VersionRef = useRef<number>(0);
  const step2VersionRef = useRef<number>(0);
  const step2HydrationRef = useRef<string | null>(null);
  const step3VersionRef = useRef<number>(0);
  const step4VersionRef = useRef<number>(0);
  const step5VersionRef = useRef<number>(0);
  const step6VersionRef = useRef<number>(0);
  const step1SnapshotRef = useRef<Step1FormData>(EMPTY_STEP_1_VALUES);
  const step3SnapshotRef = useRef<Step3FormData>(EMPTY_STEP_3_VALUES);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const isDismissClosingRef = useRef(false);
  const autoCreatedDraftIdRef = useRef<string | null>(null);
  const hasSavedStep1Ref = useRef(Boolean(campaignId));
  const consentPersistedStateRef = useRef<ConsentToggleState>(DEFAULT_WIZARD_CONSENT_STATE);
  const commitIdempotencyKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (open) {
      isDismissClosingRef.current = false;
    }
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }

    setActiveCampaignId(campaignId ?? null);
    setStep(initialStep);
    setErrorMessage(null);
    setSuccessMessage(null);
    setConfirmFocus(false);
    setConfirmBusiness(false);
    setConfirmAudience(false);
    setConfirmGoals(false);
    setConfirmEconomics(false);
    setConfirmChannels(false);
    setReadyToGenerate(false);
    const resetConsentState = { ...DEFAULT_WIZARD_CONSENT_STATE };
    setWizardConsentState(resetConsentState);
    consentPersistedStateRef.current = resetConsentState;
    setIsSyncingConsent(false);
    setShowCommitConfirmDialog(false);
    autoCreatedDraftIdRef.current = null;
    hasSavedStep1Ref.current = Boolean(campaignId);
  }, [campaignId, initialStep, open]);

  useEffect(() => {
    if (!successMessage) {
      return;
    }

    toast({
      description: successMessage,
    });
  }, [successMessage, toast]);

  useEffect(() => {
    if (!errorMessage) {
      return;
    }

    toast({
      variant: 'destructive',
      description: errorMessage,
    });
  }, [errorMessage, toast]);

  useEffect(() => {
    if (!open) {
      return;
    }

    const frame = requestAnimationFrame(() => {
      scrollContainerRef.current?.scrollTo({
        top: 0,
        left: 0,
        behavior: 'auto',
      });
    });

    return () => cancelAnimationFrame(frame);
  }, [open, step]);

  const syncWizardUrl = (nextCampaignId: string, nextStep: WizardModalStep) => {
    router.replace(`/app/campaigns?draftCampaignId=${nextCampaignId}&wizardStep=${nextStep}`);
  };

  const { data: campaign } = useQuery({
    queryKey: activeCampaignId ? queryKeys.campaigns.detail(activeCampaignId) : ['campaigns', 'wizard-modal-idle'],
    queryFn: () => campaignsRepository.getCampaign(activeCampaignId as string),
    enabled: Boolean(activeCampaignId),
    retry: false,
    refetchOnWindowFocus: false,
  });

  const { data: preview, isLoading: previewLoading } = useQuery({
    queryKey: activeCampaignId ? queryKeys.wizard.preview(activeCampaignId) : ['wizard', 'preview-idle'],
    queryFn: () => wizardRepository.getPreview(activeCampaignId as string),
    enabled: Boolean(activeCampaignId) && step === 7,
  });

  const { data: wizardState } = useQuery({
    queryKey: activeCampaignId ? queryKeys.wizard.state(activeCampaignId) : ['wizard', 'state-idle'],
    queryFn: () => wizardRepository.getWizardState(activeCampaignId as string),
    enabled: Boolean(activeCampaignId),
    refetchOnWindowFocus: false,
  });

  // V3-676 / V3-677: the commit's own checks, read-only, asked again whenever
  // Review opens after an edit (the state version is in the key).
  const { data: reviewCheck } = useQuery({
    queryKey: activeCampaignId
      ? ['wizard', 'review-check', activeCampaignId, wizardState?.version ?? 0]
      : ['wizard', 'review-check-idle'],
    queryFn: () => wizardRepository.getReviewCheck(activeCampaignId as string),
    enabled: Boolean(activeCampaignId) && step === 7,
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
  });

  const { data: wizardOptions } = useQuery({
    queryKey: queryKeys.wizard.options(activeCampaignId ?? undefined),
    queryFn: () => wizardRepository.getWizardOptions(),
    enabled: open,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const consentCatalogueQuery = useConsentCatalogue();
  // V3-63: AI processing is stated before generating, with the policy link.
  const publicLegalDocumentsQuery = usePublicLegalDocuments();
  const privacyPolicyUrl =
    publicLegalDocumentsQuery.data?.find((document) => document.documentType === 'PRIVACY_POLICY')?.url ?? null;
  const consentCatalogue = useMemo(() => consentCatalogueQuery.data ?? [], [consentCatalogueQuery.data]);
  const { data: consentRecords } = useQuery({
    queryKey: queryKeys.legal.consentsMe(),
    queryFn: () => legalRepository.getMyConsents(),
    enabled: open,
    staleTime: 60 * 1000,
    refetchOnWindowFocus: false,
  });
  // V3-63: the consents the product needs were given at sign-up; the last
  // step shows its optional ones, and a required one only to an account that
  // has not given it.
  const wizardConsents = useMemo(
    () => getWizardConsents(consentCatalogue, consentRecords),
    [consentCatalogue, consentRecords],
  );

  const marketingTargetTypeOptions = useMemo(
    () => getStringFieldOptions(wizardOptions, 'marketingTargetType'),
    [wizardOptions],
  );
  const sourceTypeOptions = useMemo(
    () => getStringFieldOptions(wizardOptions, 'sourceType'),
    [wizardOptions],
  );
  const marketScopeOptions = useMemo(
    () => getStringFieldOptions(wizardOptions, 'marketScope'),
    [wizardOptions],
  );
  // No local fallback: a country the Backend does not serve cannot be chosen.
  const targetMarketOptions = useMemo<WizardCountryOption[]>(
    () =>
      getFieldOptions(wizardOptions, 'targetMarkets')
        .filter((option): option is WizardFieldOptionV2 & { value: string } => typeof option.value === 'string')
        .map((option) => ({
          value: option.value,
          label: option.label || option.value,
          defaultCurrency: option.defaultCurrency,
        })),
    [wizardOptions],
  );
  // v3 V3-40: eighteen industries, each with a hint; no local fallback.
  const industryCategoryOptions = useMemo(() => {
    const hints = new Map(
      getFieldOptions(wizardOptions, 'industryCategory').map((option) => [
        option.canonicalToken || String(option.value),
        option.hint,
      ]),
    );
    return getStringFieldOptions(wizardOptions, 'industryCategory').map((option) => ({
      ...option,
      hint: hints.get(option.value),
    }));
  }, [wizardOptions]);
  const audienceModelOptions = useMemo(
    () => getStringFieldOptions(wizardOptions, 'audienceModel'),
    [wizardOptions],
  );
  const lifecycleStageOptions = useMemo(
    () => getStringFieldOptions(wizardOptions, 'lifecycleStage'),
    [wizardOptions],
  );
  const sensitiveCategoryFlagOptions = useMemo(
    () => getStringFieldOptions(wizardOptions, 'sensitiveCategoryFlags'),
    [wizardOptions],
  );
  const languageOptions = useMemo(
    () => getStringFieldOptions(wizardOptions, 'language'),
    [wizardOptions],
  );
  const reportLanguageOptions = useMemo(
    () => getStringFieldOptions(wizardOptions, 'reportLanguage'),
    [wizardOptions],
  );
  const primaryConversionPathOptions = useMemo(
    () => getStringFieldOptions(wizardOptions, 'primaryConversionPath'),
    [wizardOptions],
  );
  const primaryGoalOptions = useMemo(
    () => getStringFieldOptions(wizardOptions, 'primaryGoal'),
    [wizardOptions],
  );
  const marketingHandlerOptions = useMemo(
    () => getStringFieldOptions(wizardOptions, 'marketingHandler'),
    [wizardOptions],
  );
  const contentCapacityOptions = useMemo(
    () => getStringFieldOptions(wizardOptions, 'contentCapacity'),
    [wizardOptions],
  );
  // The paid budget's bands are snake_case already, so the canonical token is
  // the value to send. The capacity and payback questions send the backend's
  // camelCase values, which their canonical tokens would turn into snake_case.
  const sellsToOptions = useMemo(
    () => getStringFieldOptions(wizardOptions, 'sellsTo'),
    [wizardOptions],
  );
  const sellsViaOptions = useMemo(
    () => getStringFieldOptions(wizardOptions, 'sellsVia'),
    [wizardOptions],
  );
  // V3-474: what the business mainly sells.
  const offerTypeOptions = useMemo(
    () => getStringFieldOptions(wizardOptions, 'offerType'),
    [wizardOptions],
  );
  const currencyOptions = useMemo(
    () => getStringFieldOptions(wizardOptions, 'currency', { valueFrom: 'value' }),
    [wizardOptions],
  );
  const paidAdsShareOptions = useMemo(
    () => getStringFieldOptions(wizardOptions, 'paidAdsShare'),
    [wizardOptions],
  );
  const paidMediaBudgetRangeOptions = useMemo(
    () => getStringFieldOptions(wizardOptions, 'paidMediaBudgetRange'),
    [wizardOptions],
  );
  const marketingHoursPerWeekOptions = useMemo(
    () => getStringFieldOptions(wizardOptions, 'marketingHoursPerWeek', { valueFrom: 'value' }),
    [wizardOptions],
  );
  const creativeCapabilityOptions = useMemo(
    () => getStringFieldOptions(wizardOptions, 'creativeCapabilities', { valueFrom: 'value' }),
    [wizardOptions],
  );
  const paybackWindowOptions = useMemo(
    () => getStringFieldOptions(wizardOptions, 'paybackWindow', { valueFrom: 'value' }),
    [wizardOptions],
  );
  const knownCompetitorStatusOptions = useMemo(
    () => getStringFieldOptions(wizardOptions, 'knownCompetitorStatus'),
    [wizardOptions],
  );
  const currentMarketingActivityStatusOptions = useMemo(
    () => getStringFieldOptions(wizardOptions, 'currentMarketingActivityStatus'),
    [wizardOptions],
  );
  // V3-154: the channel catalogue, by name, with "Other" for a channel it does not have.
  const currentMarketingActivityChannelOptions = useMemo(
    () => getStringFieldOptions(wizardOptions, 'currentMarketingActivityChannel'),
    [wizardOptions],
  );
  const currentMarketingActivityAssessmentOptions = useMemo(
    () => getStringFieldOptions(wizardOptions, 'currentMarketingActivityAssessment'),
    [wizardOptions],
  );
  const dataConsentOptInOptions = useMemo(
    () => getBooleanFieldOptions(wizardOptions, 'dataConsentOptIn'),
    [wizardOptions],
  );

  // Every answer by the label the backend serves for it (V3-03): the review
  // reads its labels from here, never from a local list.
  const optionLabels = useMemo(() => createWizardOptionLabels(wizardOptions), [wizardOptions]);

  const stepVersion = wizardState?.version;
  const step1Data = useMemo(
    () => ({ data: (wizardState?.steps?.step1 ?? {}) as Record<string, unknown>, version: stepVersion }),
    [stepVersion, wizardState?.steps?.step1],
  );
  const step2Data = useMemo(
    () => ({ data: (wizardState?.steps?.step2 ?? {}) as Record<string, unknown>, version: stepVersion }),
    [stepVersion, wizardState?.steps?.step2],
  );
  const step3Data = useMemo(
    () => ({ data: (wizardState?.steps?.step3 ?? {}) as Record<string, unknown>, version: stepVersion }),
    [stepVersion, wizardState?.steps?.step3],
  );
  const step4Data = useMemo(
    () => ({ data: (wizardState?.steps?.step4 ?? {}) as Record<string, unknown>, version: stepVersion }),
    [stepVersion, wizardState?.steps?.step4],
  );
  const step5Data = useMemo(
    () => ({ data: (wizardState?.steps?.step5 ?? {}) as Record<string, unknown>, version: stepVersion }),
    [stepVersion, wizardState?.steps?.step5],
  );
  const step6Data = useMemo(
    () => ({ data: (wizardState?.steps?.step6 ?? {}) as Record<string, unknown>, version: stepVersion }),
    [stepVersion, wizardState?.steps?.step6],
  );
  const step7Data = useMemo(
    () => ({ data: (wizardState?.steps?.step7 ?? {}) as Record<string, unknown>, version: stepVersion }),
    [stepVersion, wizardState?.steps?.step7],
  );

  const step1Form = useForm<Step1FormData>({
    // V3-475: the form holds the schema's output; the resolver validates the raw input.
    resolver: zodResolver(step1Schema) as unknown as Resolver<Step1FormData>,
    defaultValues: EMPTY_STEP_1_VALUES,
  });

  const step2Form = useForm<Step2FormData>({
    resolver: zodResolver(step2Schema) as unknown as Resolver<Step2FormData>,
    defaultValues: EMPTY_STEP_2_VALUES,
  });

  const step3Form = useForm<Step3FormData>({
    resolver: zodResolver(step3Schema) as unknown as Resolver<Step3FormData>,
    defaultValues: EMPTY_STEP_3_VALUES,
  });

  const {
    fields: salesChannelFields,
    append: appendSalesChannel,
    remove: removeSalesChannel,
  } = useFieldArray({
    control: step2Form.control,
    name: 'salesChannels',
  });

  const {
    fields: socialHandleFields,
    append: appendSocialHandle,
    remove: removeSocialHandle,
  } = useFieldArray({
    control: step2Form.control,
    name: 'socialHandles',
  });

  // V3-451 step 5: each claim with the proof the client names.
  const {
    fields: claimWithProofFields,
    append: appendClaimWithProof,
    remove: removeClaimWithProof,
  } = useFieldArray({
    control: step2Form.control,
    name: 'claimsWithProof',
  });

  const {
    fields: digitalPresenceFields,
    append: appendDigitalPresence,
    remove: removeDigitalPresence,
  } = useFieldArray({
    control: step2Form.control,
    name: 'digitalPresenceLinks',
  });

  const {
    fields: currentMarketingActivityFields,
    append: appendCurrentMarketingActivity,
    remove: removeCurrentMarketingActivity,
  } = useFieldArray({
    control: step3Form.control,
    name: 'currentMarketingActivity',
  });

  useEffect(() => {
    if (!open) {
      return;
    }

    const hydrated = {
      ...DEFAULT_WIZARD_CONSENT_STATE,
      ...buildConsentToggleState(consentRecords ?? [], consentCatalogue),
    };
    setWizardConsentState(hydrated);
    consentPersistedStateRef.current = hydrated;
    step3Form.setValue('dataConsentOptIn', hydrated[BENCHMARK_CONSENT_TYPE] === true, {
      shouldDirty: false,
      shouldValidate: false,
    });
    step3SnapshotRef.current = {
      ...step3SnapshotRef.current,
      dataConsentOptIn: hydrated[BENCHMARK_CONSENT_TYPE] === true,
    };
  }, [consentCatalogue, consentRecords, open, step3Form]);

  const watchedMarketingTargetType = step1Form.watch('marketingTargetType');
  const watchedSourceType = step1Form.watch('sourceType');
  // V3-32: the country was changed after it was saved. Later answers are
  // kept as given, and the client is told so here and on the steps that hold
  // them - for this campaign only.
  const [countryChangeState, setCountryChangeState] = useState<{
    campaignId: string | null;
    from: string;
    to: string;
  } | null>(null);
  const countryChange = countryChangeState?.campaignId === activeCampaignId ? countryChangeState : null;
  const [currencyChangeNotice, setCurrencyChangeNotice] = useState<string | null>(null);
  const watchedTargetMarkets = step1Form.watch('targetMarkets') ?? [];
  const selectedCountryCode = toWizardCountryCode(watchedTargetMarkets[0], targetMarketOptions);
  // Every amount in the wizard is in this currency, chosen on step 1. The
  // step 1 form is filled only on step 1, so a draft resumed on a later step
  // reads the saved currency - or, for a draft saved before it was asked, the
  // saved country's - as step 1 itself would. Without this every amount field
  // was disabled, and saving dropped the amounts.
  const savedStep1 = (step1Data?.data ?? {}) as Record<string, unknown>;
  const savedCurrency = normalizeString(savedStep1.currency as string | undefined).toUpperCase();
  const savedCountryCode = toWizardCountryCode(
    normalizeString(savedStep1.primaryMarket as string | undefined) ||
      normalizeListItems(savedStep1.targetMarkets)[0],
    targetMarketOptions,
  );
  const campaignCurrency =
    step1Form.watch('currency') ||
    savedCurrency ||
    targetMarketOptions.find((option) => option.value === savedCountryCode)?.defaultCurrency ||
    null;
  // A money answer as the review shows it: a saved one carries its currency;
  // one still being typed is in the campaign currency.
  const showMoney = (value: unknown): string | null =>
    typeof value === 'string'
      ? formatMoney(toMoneyAnswer(value, campaignCurrency))
      : formatMoney(value as { amount?: number; currency?: string } | null | undefined);
  const showPriceRange = (step: { priceRange?: string; priceRangeLow?: unknown; priceRangeHigh?: unknown } | null | undefined) => {
    const low = showMoney(step?.priceRangeLow);
    const high = showMoney(step?.priceRangeHigh);
    return low && high ? (low === high ? low : `${low} to ${high}`) : step?.priceRange;
  };
  const selectedCountryLabel =
    targetMarketOptions.find((option) => option.value === selectedCountryCode)?.label ?? 'your country';
  const watchedOperationalLocations = step1Form.watch('operationalLocations') ?? [];
  const watchedMarketScope = step1Form.watch('marketScope');
  const watchedDifferentiators = step2Form.watch('differentiators') ?? [];
  const watchedTrustSignals = step2Form.watch('trustSignals') ?? [];
  const watchedProductOrService = step2Form.watch('productOrService') ?? [];
  const watchedSensitiveCategoryFlags = step2Form.watch('sensitiveCategoryFlags') ?? [];
  const watchedComplianceSensitiveClaims = step2Form.watch('complianceSensitiveClaims') ?? [];
  const watchedClaimsNeverSay = step2Form.watch('claimsNeverSay') ?? [];
  const watchedDisclaimersAlwaysShow = step2Form.watch('disclaimersAlwaysShow') ?? [];
  const watchedSalesChannels = step2Form.watch('salesChannels') ?? [];
  const watchedAudienceSegments = step3Form.watch('audienceSegments') ?? [];
  const watchedPainPoints = step3Form.watch('painPoints') ?? [];
  const watchedBuyerRoles = step3Form.watch('buyerRoles') ?? [];
  // v3 P6: the new questions' lists, served with their labels.
  const pricePositionOptions = getStringFieldOptions(wizardOptions, 'pricePosition');
  const ageRangeOptions = getStringFieldOptions(wizardOptions, 'ageRanges');
  const genderSkewOptions = getStringFieldOptions(wizardOptions, 'genderSkew');
  const salesShareOptions = getStringFieldOptions(wizardOptions, 'salesShare');
  const shareOfSpendOptions = getStringFieldOptions(wizardOptions, 'shareOfSpend');
  const whatsappListSizeOptions = getStringFieldOptions(wizardOptions, 'whatsappListSize');
  const smsListSizeOptions = getStringFieldOptions(wizardOptions, 'smsListSize');
  const communitySizeOptions = getStringFieldOptions(wizardOptions, 'communitySize');
  const listConsentOptions = getStringFieldOptions(wizardOptions, 'emailListConsent');
  const existingAssetOptions = getStringFieldOptions(wizardOptions, 'existingAssets');
  const monthlyWebsiteTrafficOptions = getStringFieldOptions(wizardOptions, 'monthlyWebsiteTraffic');
  const emailListSizeOptions = getStringFieldOptions(wizardOptions, 'emailListSize');
  const avgCustomerRetentionOptions = getStringFieldOptions(wizardOptions, 'avgCustomerRetention');
  const repeatPurchaseFrequencyOptions = getStringFieldOptions(wizardOptions, 'repeatPurchaseFrequency');
  const revenueTrend12MonthsOptions = getStringFieldOptions(wizardOptions, 'revenueTrend12Months');
  const [buyingTriggerDraft, setBuyingTriggerDraft] = useState('');
  const [currentOfferDraft, setCurrentOfferDraft] = useState('');
  const watchedBuyingTriggers = step3Form.watch('buyingTriggers') ?? [];
  const watchedCurrentOffers = step3Form.watch('currentOffers') ?? [];
  const watchedSubscriptionOffered = step3Form.watch('subscriptionOffered');
  // V3-686: under-18 buyers with no children category on step 2 - asked here.
  const watchedChildrenAudience = step3Form.watch('childrenAudience');
  const asksChildrenAudience = childrenAudienceUnflagged(step3Form.watch('ageRanges'), watchedSensitiveCategoryFlags);
  // V3-52: the shares need not add up to 100%; a total whose bands' lower
  // ends already pass it gets a word, never a block.
  const shareLowerEnd: Record<string, number> = { under_10: 0, '10_30': 10, '30_60': 30, over_60: 60 };
  const salesShareTotal = (step2Form.watch('salesChannels') ?? []).reduce(
    (sum, row) => sum + (shareLowerEnd[row.salesShare ?? ''] ?? 0),
    0,
  );
  // V3-154: each row's channel choice decides whether its name is typed.
  const currentMarketingActivityValues = step3Form.watch('currentMarketingActivity');
  const shareOfSpendTotal = (step3Form.watch('currentMarketingActivity') ?? []).reduce(
    (sum, row) => sum + (shareLowerEnd[row.shareOfSpend ?? ''] ?? 0),
    0,
  );
  const watchedDecisionProcess = step3Form.watch('decisionProcess') ?? '';
  const watchedAudienceModel = step2Form.watch('audienceModel');
  const watchedBusinessModel = step2Form.watch('businessModel');
  const watchedSellsTo = step2Form.watch('sellsTo');
  // v3 V3-43: the campaign market's own lists - a curated market's, or the
  // global ones - and empty until the backend serves them. The market is the
  // one picked on step 1, or the saved one when the wizard resumes on a later
  // step.
  const campaignMarketCode =
    selectedCountryCode ||
    toWizardCountryCode(
      normalizeString((step1Data?.data as Record<string, unknown> | undefined)?.primaryMarket as string | undefined),
      targetMarketOptions,
    );
  const marketList =
    wizardOptions?.marketLists?.[campaignMarketCode] ?? wizardOptions?.marketLists?.global ?? null;
  const salesChannelOptions = marketList?.salesChannels ?? [];
  // LinkedIn only for a business that sells to businesses.
  const socialPlatformOptions = (marketList?.socialPlatforms ?? []).filter(
    (option) => !('businessOnly' in option && option.businessOnly) || watchedSellsTo !== 'consumers',
  );
  const presenceLinkTypeOptions = marketList?.presenceLinkTypes ?? [];
  const competitorPlaceholder = marketList?.competitorPlaceholder ?? 'e.g. Mamaearth, Practo, Zoho';
  const watchedConversionPath = step2Form.watch('primaryConversionPath');
  // V3-451: what the customer does and how they do it are two questions;
  // the how is asked where the path leaves it open (get in touch, book an
  // appointment). The events, record step and page close follow it.
  const asksHowCustomersDoIt = CONTACT_METHOD_PATHS.has(watchedConversionPath ?? '');
  const contactMethodOptions = getStringFieldOptions(wizardOptions, 'contactMethods');
  // V3-672: the route questions the listed channels raise.
  const routeAsks = routeQuestionAsks(watchedSalesChannels, salesChannelOptions);
  // V3-687: how the business mainly sells, asked only when its ranked
  // channels do not settle it (a channel of unknown kind, or none that sells).
  const watchedWebsiteTakesOrders = step2Form.watch('websiteTakesOrders');
  const asksSellsVia =
    watchedSalesChannels.length > 0 &&
    !sellsViaSettled({
      channels: watchedSalesChannels.map((row) => row.channel),
      categoryOf: (channel) => salesChannelOptions.find((option) => option.value === channel)?.category,
      routeKinds: wizardOptions?.salesChannelRouteKinds,
      websiteTakesOrders: watchedWebsiteTakesOrders,
    });
  // V3-674: a row saved as "Retail store" before it was split.
  const unsplitRetailChoices = (['own_shop', 'wholesale'] as const).map((value) => ({
    value,
    label: salesChannelOptions.find((option) => option.value === value)?.label ?? value.replace(/_/g, ' '),
  }));
  const websiteTakesOrdersOptions = getStringFieldOptions(wizardOptions, 'websiteTakesOrders');
  const chatCloseOptions = getStringFieldOptions(wizardOptions, 'chatClose');
  const subscriptionModeOptions = getStringFieldOptions(wizardOptions, 'subscriptionMode');
  const planChannelOptions = routeAsks.listed.map((channel) => ({
    value: channel,
    label:
      watchedSalesChannels.find((row) => row.channel === channel && row.customName?.trim())?.customName?.trim() ??
      salesChannelOptions.find((option) => option.value === channel)?.label ??
      channel,
  }));
  // What this client is asked follows its shape (v3 P2): business-buyer
  // questions unless it sells only to consumers, lead-generation questions on
  // the paths that end in a conversation, purchase questions on the rest.
  // Before the path is chosen every question shows.
  const asksBusinessBuyerQuestions = watchedSellsTo !== 'consumers';
  // v3 P6: age and who buys more are asked of a business selling to
  // consumers, alone or beside businesses; the WhatsApp list in India.
  const asksConsumerQuestions = watchedSellsTo !== 'businesses';
  // V3-158: the lists a business owns are asked in every market; each list's
  // marketing consent where a target market requires it (UK, EU, EEA).
  const consentRules = wizardOptions?.listConsentRules ?? {};
  const asksConsentFor = (list: 'email' | 'sms' | 'whatsapp') =>
    watchedTargetMarkets.some((market) => {
      const entry = consentRules[String(market).toUpperCase()];
      return !entry || entry[list] === 'required';
    });
  // V3-680: and only for a list that exists - a size given that is not
  // "none" ("Don't know" keeps the question); the backend reads the same rule.
  const noListSizes = wizardOptions?.listConsentNoListSizes;
  const asksEmailConsent = asksConsentFor('email') && listExists(step3Form.watch('emailListSize'), noListSizes);
  const asksSmsConsent = asksConsentFor('sms') && listExists(step3Form.watch('smsListSize'), noListSizes);
  const asksWhatsappConsent =
    asksConsentFor('whatsapp') && listExists(step3Form.watch('whatsappListSize'), noListSizes);
  const asksListConsent = asksEmailConsent || asksSmsConsent || asksWhatsappConsent;
  const isLeadGenerationPath = LEAD_GENERATION_PATHS.has(watchedConversionPath ?? '');
  // V3-685: the money questions each path asks, from how its sale closes - one
  // table the backend serves (before a path is chosen, every set shows).
  const questionGroups = questionGroupsForPath(watchedConversionPath, wizardOptions?.conversionPathQuestionGroups);
  const asksLeadGenerationQuestions = questionGroups.includes('lead');
  const asksBookingQuestions = Boolean(watchedConversionPath) && questionGroups.includes('booking');
  const asksPurchaseQuestions = questionGroups.includes('purchase') || asksBookingQuestions;
  const audienceSegmentsRequired = isAudienceSegmentsRequired(watchedAudienceModel);
  const buyerRolesRequired = isBuyerRolesRequired({
    businessModel: watchedBusinessModel,
    audienceModel: watchedAudienceModel,
    decisionProcess: watchedDecisionProcess,
    sellsTo: watchedSellsTo,
  });
  const watchedConstraints = step3Form.watch('constraints') ?? [];
  const watchedChannelsToAvoid = step3Form.watch('channelsToAvoid') ?? [];
  const watchedChannelsStronglyPreferred = step3Form.watch('channelsStronglyPreferred') ?? [];
  const watchedCompetitors = step3Form.watch('knownCompetitors') ?? [];
  const watchedKnownCompetitorStatus = step3Form.watch('knownCompetitorStatus');
  // V2 wizard must persist each step; local-only preview mode is disabled.
  const uiPreviewMode = false;

  useEffect(() => {
    if (!open || step !== 1 || !activeCampaignId) {
      return;
    }

    const savedData = (step1Data?.data ?? {}) as Record<string, unknown>;
    const isFreshAutoCreatedDraft =
      activeCampaignId !== null &&
      activeCampaignId === autoCreatedDraftIdRef.current &&
      !hasSavedStep1Ref.current &&
      campaign?.currentStep === 0 &&
      Object.keys(savedData).length === 0;

    // No answer is preselected (v3 rule 5); a website already given is the
    // one inference, since it says where to read from.
    const hasEnteredUrl = Boolean(
      normalizeString(savedData.primaryUrl as string | undefined) ||
        normalizeString(savedData.websiteUrl as string | undefined) ||
        (!isFreshAutoCreatedDraft ? campaign?.website || '' : ''),
    );
    const inferredSourceType =
      normalizeStringOptionValue(savedData.sourceType, sourceTypeOptions) ||
      (hasEnteredUrl ? normalizeStringOptionValue('website', sourceTypeOptions) : '');
    const inferredProductOrService = normalizeListItems(savedData.productOrService as string[] | string | undefined);
    const inferredMarketingTargetType =
      normalizeStringOptionValue(savedData.marketingTargetType, marketingTargetTypeOptions) ||
      (inferredProductOrService.length
        ? normalizeStringOptionValue('product_or_service', marketingTargetTypeOptions)
        : '');
    const inferredMarketScope =
      normalizeStringOptionValue(savedData.marketScope, marketScopeOptions) ||
      normalizeStringOptionValue(campaign?.marketScope, marketScopeOptions);
    // Older drafts may hold several markets, names instead of codes, or a
    // city. Keep the first one that is a supported country; otherwise the
    // client picks again.
    const savedCountryCode =
      [
        normalizeString(savedData.primaryMarket as string | undefined),
        ...normalizeListItems(savedData.targetMarkets),
        normalizeString(savedData.marketLocation as string | undefined),
      ]
        .map((entry) => toWizardCountryCode(entry, targetMarketOptions))
        .find((code) => Boolean(code)) ?? '';

    const nextValues: Step1FormData = {
      title: normalizeString(savedData.title as string | undefined) || (isFreshAutoCreatedDraft ? '' : campaign?.name) || '',
      marketingTargetType: inferredMarketingTargetType,
      focusName:
        normalizeString(savedData.focusName as string | undefined) ||
        inferredProductOrService[0] ||
        normalizeString(savedData.title as string | undefined) ||
        (isFreshAutoCreatedDraft ? '' : campaign?.name) ||
        '',
      sourceType: inferredSourceType,
      primaryUrl:
        inferredSourceType === 'manual_only'
          ? ''
          : normalizeString(savedData.primaryUrl as string | undefined) ||
            normalizeString(savedData.websiteUrl as string | undefined) ||
            (isFreshAutoCreatedDraft ? '' : campaign?.website) ||
            '',
      targetMarkets: savedCountryCode ? [savedCountryCode] : [],
      primaryMarket: savedCountryCode,
      marketScope: inferredMarketScope === 'local'
        ? 'regional'
        : (WIZARD_MARKET_SCOPES as readonly string[]).includes(inferredMarketScope)
          ? inferredMarketScope
          : '',
      operationalLocations: (() => {
        const savedLocations = normalizeListItems(savedData.operationalLocations);
        if (savedLocations.length) {
          return savedLocations;
        }
        const marketLocation = normalizeString(savedData.marketLocation as string | undefined) || (isFreshAutoCreatedDraft ? '' : campaign?.city) || '';
        return marketLocation ? [marketLocation] : [];
      })(),
      regionalLanguageExpansionEnabled: Boolean(savedData.regionalLanguageExpansionEnabled),
      regionalLanguages: normalizeListItems(savedData.regionalLanguages),
      marketLocation: normalizeString(savedData.marketLocation as string | undefined) || (isFreshAutoCreatedDraft ? '' : campaign?.city) || '',
      currency:
        normalizeString(savedData.currency as string | undefined) ||
        targetMarketOptions.find((option) => option.value === savedCountryCode)?.defaultCurrency ||
        '',
    };

    step1SnapshotRef.current = nextValues;
    step1Form.reset(nextValues);

    if (step1Data?.version !== undefined) {
      step1VersionRef.current = step1Data.version;
    }
  }, [
    activeCampaignId,
    campaign,
    marketScopeOptions,
    marketingTargetTypeOptions,
    open,
    sourceTypeOptions,
    step,
    step1Data,
    targetMarketOptions,
  ]);

  useEffect(() => {
    if (!open || (step !== 2 && step !== 4) || !activeCampaignId) {
      return;
    }

    const savedData = (step2Data?.data ?? {}) as Record<string, unknown>;
    const legacyStep1Data = (step1Data?.data ?? {}) as Record<string, unknown>;
    const savedChannelsData = (step4Data?.data ?? {}) as Record<string, unknown>;
    // A link saved under an older type loads as its current one (v3 A7,
    // V3-75): a social profile as that platform's handle.
    const {
      socialHandles: nextSocialHandles,
      digitalPresenceLinks: nextDigitalPresenceLinks,
    } = withCurrentPresenceLinks(
      coerceDigitalPresenceLinks(savedChannelsData.digitalPresenceLinks),
      coerceSocialHandles(savedChannelsData.socialHandles),
      (legacyType) =>
        optionLabels.find('socialPlatforms', legacyType) ??
        optionLabels.find('salesChannels', legacyType) ??
        legacyType,
    );
    const industryCategoryCandidate =
      normalizeString(savedData.industryCategory as string | undefined) ||
      normalizeString(savedData.businessType as string | undefined) ||
      normalizeString(legacyStep1Data.businessType as string | undefined) ||
      normalizeString(campaign?.businessType as string | undefined);
    const normalizedIndustryCategory = industryCategoryOptions.length
      ? normalizeStringOptionValue(industryCategoryCandidate, industryCategoryOptions)
      : industryCategoryCandidate;
    const normalizedAudienceModel =
      normalizeStringOptionValue(savedData.audienceModel, audienceModelOptions) ||
      getDefaultStringOptionValue(audienceModelOptions, 'single_sided');
    const normalizedLifecycleStage =
      normalizeStringOptionValue(savedData.lifecycleStage, lifecycleStageOptions) || '';
    // As answered: a path guessed from the sales channels would be an answer
    // the client never gave (v3 rule 5).
    const normalizedPrimaryConversionPath =
      normalizePrimaryConversionPath(savedChannelsData.primaryConversionPath, primaryConversionPathOptions) || '';

    // The saved answers are applied again when the option lists arrive. Once
    // the client has started typing, only newer saved answers may replace what
    // they typed: on Ridgeline (E2E) the business name was overwritten after it
    // had been filled in.
    const step2Hydration = `${activeCampaignId}:${step2Data?.version ?? 'none'}:${step4Data?.version ?? 'none'}`;
    if (step2Form.formState.isDirty && step2HydrationRef.current === step2Hydration) {
      return;
    }
    step2HydrationRef.current = step2Hydration;

    step2Form.reset({
      // The business is named by the step-1 focus, not by the campaign's
      // title: "Ridgeline spring sales push" was being offered as the name of
      // the business.
      businessName:
        normalizeString(savedData.businessName as string | undefined) ||
        normalizeString(step1SnapshotRef.current.focusName),
      industryCategory: normalizedIndustryCategory,
      businessType:
        normalizeString(savedData.businessType as string | undefined) ||
        normalizeString(savedData.industryCategory as string | undefined) ||
        normalizeString(legacyStep1Data.businessType as string | undefined) ||
        normalizeString(campaign?.businessType as string | undefined) ||
        '',
      businessModel:
        (savedData.businessModel as Step2FormData['businessModel']) ||
        (legacyStep1Data.businessModel as Step2FormData['businessModel']) ||
        campaign?.businessModel ||
        undefined,
      // The backend hands an older draft's model back as the shape it implies.
      sellsTo: normalizeStringOptionValue(savedData.sellsTo, sellsToOptions),
      // V3-687: an older draft's step 2 answer, else the one step 4 asked.
      sellsVia:
        normalizeStringOptionValue(savedData.sellsVia, sellsViaOptions) ||
        normalizeStringOptionValue(savedChannelsData.sellsVia as string | undefined, sellsViaOptions),
      offerType: normalizeStringOptionValue(savedData.offerType, offerTypeOptions),
      audienceModel: normalizedAudienceModel,
      lifecycleStage: normalizedLifecycleStage,
      businessDescription:
        normalizeString(savedData.businessDescription as string | undefined) ||
        normalizeString(legacyStep1Data.businessDescription as string | undefined),
      productCategory:
        normalizeString(savedData.productCategory as string | undefined) ||
        normalizeString(legacyStep1Data.productCategory as string | undefined),
      productOrService:
        (() => {
          const nextValue =
            savedData.productsServices ??
            savedData.productOrService ??
            legacyStep1Data.productsServices ??
            legacyStep1Data.productOrService;
          const normalized = normalizeListItems(nextValue as string[] | string | undefined);
          if (normalized.length) {
            return normalized;
          }
          const fallbackFocus = normalizeString(step1SnapshotRef.current.focusName);
          return fallbackFocus ? [fallbackFocus] : [];
        })(),
      priorityOffering: normalizeString(savedData.priorityOffering as string | undefined),
      offerSummary: normalizeString(savedData.offerSummary as string | undefined),
      priceRange:
        normalizeString(savedData.priceRange as string | undefined) ||
        normalizeString(legacyStep1Data.priceRange as string | undefined),
      priceRangeLow: amountTextFromSaved(savedData.priceRangeLow),
      priceRangeHigh: amountTextFromSaved(savedData.priceRangeHigh),
      differentiators: normalizeListItems(savedData.differentiators as string[] | undefined),
      trustSignals: normalizeListItems(
        (savedChannelsData.trustSignals as string[] | string | undefined) ??
          (savedData.trustSignals as string[] | string | undefined),
      ),
      trustSignalsNoneYet:
        (savedChannelsData.trustSignalsNoneYet ?? savedData.trustSignalsNoneYet) === true,
      trustSignalProducts: normalizeTrustSignalProducts(
        savedChannelsData.trustSignalProducts ?? savedData.trustSignalProducts,
        normalizeListItems(
          (savedChannelsData.trustSignals as string[] | string | undefined) ??
            (savedData.trustSignals as string[] | string | undefined),
        ),
        normalizeListItems(savedData.productOrService as string[] | undefined),
      ),
      sensitiveCategoryFlags: normalizeListItems(savedData.sensitiveCategoryFlags as string[] | undefined),
      complianceSensitiveClaims: normalizeListItems(savedData.complianceSensitiveClaims as string[] | undefined),
      claimsNeverSay: normalizeListItems(savedData.claimsNeverSay as string[] | undefined),
      disclaimersAlwaysShow: normalizeListItems(savedData.disclaimersAlwaysShow as string[] | undefined),
      claimsWithProof: (Array.isArray(savedData.claimsWithProof) ? savedData.claimsWithProof : [])
        .map((entry) => (entry && typeof entry === 'object' ? (entry as Record<string, unknown>) : {}))
        .map((entry) => ({
          claim: normalizeString(entry.claim as string | undefined),
          proof: normalizeString(entry.proof as string | undefined),
        }))
        .filter((entry) => entry.claim.length > 0),
      pricePosition: normalizeString(savedData.pricePosition as string | undefined),
      salesChannels: normalizeSalesChannels(savedChannelsData.salesChannels as RankedSalesChannel[] | undefined).map(
        (row) => ({ ...row, salesShare: row.salesShare ?? '' }),
      ) as Step2FormData['salesChannels'],
      primaryConversionPath: normalizedPrimaryConversionPath,
      contactMethods: normalizeListItems(savedChannelsData.contactMethods as string[] | undefined),
      websiteTakesOrders: normalizeString(savedChannelsData.websiteTakesOrders as string | undefined),
      chatClose: normalizeString(savedChannelsData.chatClose as string | undefined),
      planChannels: normalizeListItems(savedChannelsData.planChannels as string[] | undefined),
      socialHandles: nextSocialHandles as Step2FormData['socialHandles'],
      digitalPresenceLinks: nextDigitalPresenceLinks as Step2FormData['digitalPresenceLinks'],
    });

    if (step2Data?.version !== undefined) {
      step2VersionRef.current = step2Data.version;
    }

    if (step4Data?.version !== undefined) {
      step4VersionRef.current = step4Data.version;
    }
  }, [
    activeCampaignId,
    audienceModelOptions,
    sellsToOptions,
    sellsViaOptions,
    offerTypeOptions,
    campaign,
    industryCategoryOptions,
    lifecycleStageOptions,
    open,
    optionLabels,
    primaryConversionPathOptions,
    step,
    step1Data,
    step2Data,
    step2Form,
    step4Data,
  ]);

  useEffect(() => {
    const targetMarkets = step1Form.getValues('targetMarkets') ?? [];
    const primaryMarket = normalizeString(step1Form.getValues('primaryMarket') ?? '');

    if (!targetMarkets.length) {
      if (primaryMarket) {
        step1Form.setValue('primaryMarket', '', {
          shouldDirty: false,
          shouldValidate: true,
        });
      }
      return;
    }

    if (targetMarkets.length === 1) {
      if (primaryMarket !== targetMarkets[0]) {
        step1Form.setValue('primaryMarket', targetMarkets[0], {
          shouldDirty: false,
          shouldValidate: true,
        });
      }
      return;
    }

    if (primaryMarket && !targetMarkets.includes(primaryMarket)) {
      step1Form.setValue('primaryMarket', '', {
        shouldDirty: false,
        shouldValidate: true,
      });
    }
  }, [step1Form, watchedTargetMarkets]);

  useEffect(() => {
    if (!open || (step !== 3 && step !== 4 && step !== 5 && step !== 6 && step !== 7) || !activeCampaignId) {
      return;
    }

    const savedAudienceData = (step3Data?.data ?? {}) as Record<string, unknown>;
    const savedChannelsData = (step4Data?.data ?? {}) as Record<string, unknown>;
    const savedGoalsData = (step5Data?.data ?? {}) as Record<string, unknown>;
    const savedEconomicsData = (step6Data?.data ?? {}) as Record<string, unknown>;
    const savedFinalData = (step7Data?.data ?? {}) as Record<string, unknown>;
    const legacyStep2Data = (step2Data?.data ?? {}) as Record<string, unknown>;
    const nextConstraints = normalizeListItems(savedGoalsData.constraints as string[] | undefined);
    const normalizedLanguage =
      normalizeStringOptionValue(savedAudienceData.language, languageOptions) ||
      getDefaultStringOptionValue(languageOptions);
    const normalizedReportLanguage = normalizeStringOptionValue(savedAudienceData.reportLanguage, reportLanguageOptions);
    // A goal, owner or band saved under an older name loads as its current
    // value (V3-75, V3-77), so it matches an option instead of loading blank.
    const current = (field: string, value: unknown) =>
      typeof value === 'string' ? toCurrentWizardValue(field, value) : value;
    const normalizedPrimaryGoal =
      normalizeStringOptionValue(current('primaryGoal', savedGoalsData.primaryGoal), primaryGoalOptions) ||
      normalizeStringOptionValue(current('primaryGoal', legacyStep2Data.primaryGoal), primaryGoalOptions) ||
      '';
    const normalizedMarketingHandler =
      normalizeStringOptionValue(current('marketingHandler', savedGoalsData.marketingHandler), marketingHandlerOptions) ||
      normalizeStringOptionValue(current('marketingHandler', legacyStep2Data.marketingHandler), marketingHandlerOptions) ||
      '';
    const savedMonthlyMarketingSpend = [savedGoalsData.monthlyMarketingSpend, legacyStep2Data.monthlyMarketingSpend]
      .map((value) => current('monthlyMarketingSpend', value))
      .find((value): value is Step3FormData['monthlyMarketingSpend'] & string =>
        (MONTHLY_MARKETING_SPEND_VALUES as readonly unknown[]).includes(value),
      );
    const normalizedContentCapacity =
      normalizeStringOptionValue(savedGoalsData.contentCapacity, contentCapacityOptions) || '';
    const normalizedKnownCompetitors = normalizeListItems(savedGoalsData.knownCompetitors as string[] | undefined);
    const normalizedKnownCompetitorStatus =
      normalizeStringOptionValue(savedGoalsData.knownCompetitorStatus, knownCompetitorStatusOptions) ||
      (normalizedKnownCompetitors.length
        ? normalizeStringOptionValue('provided', knownCompetitorStatusOptions)
        : '');
    const normalizedDataConsentOptIn = getDefaultBooleanOptionValue(
      dataConsentOptInOptions,
      savedFinalData.dataConsentOptIn === true,
    );
    const nextValues: Step3FormData = {
      primaryTargetSegment: normalizeString(savedAudienceData.primaryTargetSegment as string | undefined),
      targetPersona: normalizeString(savedAudienceData.targetPersona as string | undefined),
      targetAudience: normalizeString(savedAudienceData.targetAudience as string | undefined),
      audienceSegments: normalizeListItems(savedAudienceData.audienceSegments as string[] | undefined),
      language: normalizedLanguage,
      reportLanguage: normalizedReportLanguage,
      painPoints: normalizeListItems(savedAudienceData.painPoints as string[] | undefined),
      desiredOutcome: normalizeString(savedAudienceData.desiredOutcome as string | undefined),
      decisionProcess: normalizeString(savedAudienceData.decisionProcess as string | undefined),
      buyerRoles: normalizeListItems(savedAudienceData.buyerRoles as string[] | undefined),
      // "Constraints" and "Execution constraints" were two questions for one
      // list (the backend joins them). Older drafts may hold both.
      constraints: Array.from(
        new Set([
          ...(nextConstraints.length ? nextConstraints : normalizeListItems(legacyStep2Data.constraints as string[] | undefined)),
          ...normalizeListItems(savedGoalsData.executionConstraints as string[] | undefined),
        ]),
      ),
      // A saved band the list no longer holds loads unanswered rather than
      // failing the step's validation.
      monthlyMarketingSpend: savedMonthlyMarketingSpend,
      // A draft from before the dropdown may hold free text here. It loads
      // unselected so the client picks a band, rather than being mapped to one
      // on their behalf - and never from the monthly spend, which is the whole
      // marketing budget rather than the paid-ads part.
      paidMediaBudgetRange: normalizeStringOptionValue(savedGoalsData.paidMediaBudgetRange, paidMediaBudgetRangeOptions),
      monthlyMarketingBudget: amountTextFromSaved(savedGoalsData.monthlyMarketingBudget),
      paidAdsShare: normalizeStringOptionValue(savedGoalsData.paidAdsShare, paidAdsShareOptions),
      primaryGoal: normalizedPrimaryGoal,
      marketingHandler: normalizedMarketingHandler,
      contentCapacity: normalizedContentCapacity,
      marketingHoursPerWeek: normalizeStringOptionValue(savedGoalsData.marketingHoursPerWeek, marketingHoursPerWeekOptions),
      creativeCapabilities: normalizeCreativeCapabilities(
        (Array.isArray(savedGoalsData.creativeCapabilities) ? savedGoalsData.creativeCapabilities : [])
          .map((value) => normalizeStringOptionValue(value, creativeCapabilityOptions)),
        creativeCapabilityOptions.length ? creativeCapabilityOptions.map((option) => option.value) : undefined,
      ),
      salesCapacity: normalizeString(savedGoalsData.salesCapacity as string | undefined),
      currentMarketingActivity: normalizeCurrentMarketingActivityItems(
        savedGoalsData.currentMarketingActivity,
        currentMarketingActivityStatusOptions,
        currentMarketingActivityAssessmentOptions,
      ),
      pastMarketing: normalizeString(savedGoalsData.pastMarketing as string | undefined),
      whatsWorking:
        normalizeString(savedGoalsData.whatsWorking as string | undefined) ||
        normalizeString(legacyStep2Data.whatsWorking as string | undefined),
      biggestFrustration:
        normalizeString(savedGoalsData.biggestFrustration as string | undefined) ||
        normalizeString(legacyStep2Data.biggestFrustration as string | undefined),
      knownCompetitorStatus: normalizedKnownCompetitorStatus,
      channelsToAvoid: normalizeListItems(savedGoalsData.channelsToAvoid as string[] | undefined),
      channelsStronglyPreferred: normalizeListItems(savedGoalsData.channelsStronglyPreferred as string[] | undefined),
      executionConstraints: [],
      dataConsentOptIn: normalizedDataConsentOptIn,
      monthlyRevenue: (savedEconomicsData.monthlyRevenue as Step3FormData['monthlyRevenue']) || '',
      averageOrderValue: normalizeString(savedEconomicsData.averageOrderValue as string | undefined),
      averageContractValue: normalizeString(savedEconomicsData.averageContractValue as string | undefined),
      averageOrderValueAmount: amountTextFromSaved(savedEconomicsData.averageOrderValueAmount),
      typicalDealValue: amountTextFromSaved(savedEconomicsData.typicalDealValue),
      monthlyRevenueAmount: amountTextFromSaved(savedEconomicsData.monthlyRevenueAmount),
      grossMarginPercentage: normalizeString(savedEconomicsData.grossMarginPercentage as string | undefined),
      dealValueBand: savedEconomicsData.dealValueBand as Step3FormData['dealValueBand'],
      grossMarginBand: savedEconomicsData.grossMarginBand as Step3FormData['grossMarginBand'],
      closeRateBand:
        (savedEconomicsData.closeRateBand as Step3FormData['closeRateBand']) ?? 'not_tracked',
      paybackWindow: normalizeStringOptionValue(savedEconomicsData.paybackWindow, paybackWindowOptions),
      monthlyOrderVolume:
        typeof savedEconomicsData.monthlyOrderVolume === 'number'
          ? String(savedEconomicsData.monthlyOrderVolume)
          : normalizeString(savedEconomicsData.monthlyOrderVolume as string | undefined),
      customersToDate:
        typeof savedEconomicsData.customersToDate === 'number'
          ? String(savedEconomicsData.customersToDate)
          : normalizeString(savedEconomicsData.customersToDate as string | undefined),
      monthlyCapacity:
        typeof savedEconomicsData.monthlyCapacity === 'number'
          ? String(savedEconomicsData.monthlyCapacity)
          : savedEconomicsData.monthlyCapacity === 'no_limit'
            ? 'no limit'
            : normalizeString(savedEconomicsData.monthlyCapacity as string | undefined),
      customersFoundBy: normalizeString(savedEconomicsData.customersFoundBy as string | undefined),
      revenueTrend12Months: normalizeString(savedEconomicsData.revenueTrend12Months as string | undefined),
      productCost:
        typeof savedEconomicsData.productCost === 'number'
          ? String(savedEconomicsData.productCost)
          : normalizeString(savedEconomicsData.productCost as string | undefined),
      monthlyOrdersPerSubscriber: normalizeString(savedEconomicsData.monthlyOrdersPerSubscriber as string | undefined),
      monthlyChurnRate: normalizeString(savedEconomicsData.monthlyChurnRate as string | undefined),
      avgCustomerRetention: (savedEconomicsData.avgCustomerRetention as Step3FormData['avgCustomerRetention']) || '',
      repeatPurchaseFrequency: (savedEconomicsData.repeatPurchaseFrequency as Step3FormData['repeatPurchaseFrequency']) || '',
      salesCycleLength: normalizeString(savedEconomicsData.salesCycleLength as string | undefined),
      googleAnalyticsConnected: normalizeGoogleAnalyticsConnected(savedChannelsData.googleAnalyticsConnected),
      closedSalesSentToAdPlatforms: normalizeGoogleAnalyticsConnected(savedChannelsData.closedSalesSentToAdPlatforms),
      monthlyWebsiteTraffic: (savedChannelsData.monthlyWebsiteTraffic as Step3FormData['monthlyWebsiteTraffic']) || '',
      emailListSize: (savedChannelsData.emailListSize as Step3FormData['emailListSize']) || '',
      knownCompetitors: normalizedKnownCompetitors,
      additionalContext: normalizeString(savedGoalsData.additionalContext as string | undefined),
      // v3 P6.
      ageRanges: normalizeListItems(savedAudienceData.ageRanges as string[] | undefined),
      childrenAudience: savedAudienceData.childrenAudience === 'yes' ? 'yes' : '',
      genderSkew: normalizeString(savedAudienceData.genderSkew as string | undefined),
      buyingTriggers: normalizeListItems(savedAudienceData.buyingTriggers as string[] | undefined),
      peakSeasons: normalizeListItems(savedGoalsData.peakSeasons as string[] | undefined),
      currentOffers: normalizeListItems(savedGoalsData.currentOffers as string[] | undefined),
      existingAssets: normalizeListItems(savedChannelsData.existingAssets as string[] | undefined),
      whatsappListSize: normalizeString(savedChannelsData.whatsappListSize as string | undefined),
      smsListSize: normalizeString(savedChannelsData.smsListSize as string | undefined),
      communitySize: normalizeString(savedChannelsData.communitySize as string | undefined),
      emailListConsent: normalizeString(savedChannelsData.emailListConsent as string | undefined),
      smsListConsent: normalizeString(savedChannelsData.smsListConsent as string | undefined),
      whatsappListConsent: normalizeString(savedChannelsData.whatsappListConsent as string | undefined),
      customerAcquisitionCost: amountTextFromSaved(savedEconomicsData.customerAcquisitionCost),
      subscriptionOffered:
        savedEconomicsData.subscriptionOffered === true
          ? 'yes'
          : savedEconomicsData.subscriptionOffered === false
            ? 'no'
            : '',
      subscriptionMode: normalizeString(savedEconomicsData.subscriptionMode as string | undefined),
      subscriberMonths:
        typeof savedEconomicsData.subscriberMonths === 'number' ? String(savedEconomicsData.subscriberMonths) : '',
    };

    step3SnapshotRef.current = nextValues;
    step3Form.reset(nextValues);

    if (step3Data?.version !== undefined) {
      step3VersionRef.current = step3Data.version;
    }

    if (step4Data?.version !== undefined) {
      step4VersionRef.current = step4Data.version;
    }

    if (step5Data?.version !== undefined) {
      step5VersionRef.current = step5Data.version;
    }

    if (step6Data?.version !== undefined) {
      step6VersionRef.current = step6Data.version;
    }

  }, [
    activeCampaignId,
    contentCapacityOptions,
    creativeCapabilityOptions,
    currentMarketingActivityAssessmentOptions,
    currentMarketingActivityStatusOptions,
    dataConsentOptInOptions,
    knownCompetitorStatusOptions,
    languageOptions,
    marketingHandlerOptions,
    marketingHoursPerWeekOptions,
    open,
    paidMediaBudgetRangeOptions,
    paidAdsShareOptions,
    paybackWindowOptions,
    primaryGoalOptions,
    reportLanguageOptions,
    step,
    step2Data,
    step3Data,
    step4Data,
    step5Data,
    step6Data,
    step7Data,
  ]);

  const addListItem = (
    values: string[],
    draftValue: string,
    setDraftValue: (value: string) => void,
    onChange: (nextValues: string[]) => void,
  ) => {
    const normalized = draftValue.trim();
    if (!normalized) {
      return;
    }

    onChange([...values, normalized]);
    setDraftValue('');
  };

  const removeListItem = (
    values: string[],
    index: number,
    onChange: (nextValues: string[]) => void,
  ) => {
    onChange(values.filter((_, itemIndex) => itemIndex !== index));
  };

  const syncConsentChange = async (consentType: LegalConsentType, nextChecked: boolean) => {
    const previousChecked = consentPersistedStateRef.current[consentType] === true;
    const action = resolveConsentAction(previousChecked, nextChecked);
    if (action === 'none') {
      return;
    }

    setIsSyncingConsent(true);

    try {
      if (action === 'give') {
        await legalRepository.giveConsent({
          consentType,
          source: 'WIZARD',
          campaignId: activeCampaignId ?? undefined,
        });
      } else {
        await legalRepository.withdrawConsent({
          consentType,
          source: 'WIZARD',
          campaignId: activeCampaignId ?? undefined,
        });
      }

      consentPersistedStateRef.current = {
        ...consentPersistedStateRef.current,
        [consentType]: nextChecked,
      };
      await queryClient.invalidateQueries({ queryKey: queryKeys.legal.consentsMe() });
    } catch (error: unknown) {
      setWizardConsentState((previousState) => ({
        ...previousState,
        [consentType]: previousChecked,
      }));
      setErrorMessage(resolveLegalErrorMessage(error, 'Failed to update consent.'));
    } finally {
      setIsSyncingConsent(false);
    }
  };

  const handleWizardConsentToggle = (consentType: LegalConsentType, nextChecked: boolean) => {
    setWizardConsentState((previousState) => ({
      ...previousState,
      [consentType]: nextChecked,
    }));
    if (consentType === BENCHMARK_CONSENT_TYPE) {
      step3Form.setValue('dataConsentOptIn', nextChecked, {
        shouldDirty: true,
        shouldValidate: false,
      });
      step3SnapshotRef.current = {
        ...step3SnapshotRef.current,
        dataConsentOptIn: nextChecked,
      };
    }
    void syncConsentChange(consentType, nextChecked);
  };

  const persistPendingConsentChanges = async () => {
    for (const { consentType } of wizardConsents) {
      const persistedChecked = consentPersistedStateRef.current[consentType] === true;
      const currentChecked = wizardConsentState[consentType] === true;
      if (persistedChecked === currentChecked) {
        continue;
      }

      if (currentChecked) {
        await legalRepository.giveConsent({
          consentType,
          source: 'WIZARD',
          campaignId: activeCampaignId ?? undefined,
        });
      } else {
        await legalRepository.withdrawConsent({
          consentType,
          source: 'WIZARD',
          campaignId: activeCampaignId ?? undefined,
        });
      }

      consentPersistedStateRef.current = {
        ...consentPersistedStateRef.current,
        [consentType]: currentChecked,
      };
    }
  };

  const redirectToPlanForEntitlementError = (error: unknown) => {
    if (!(error instanceof ApiError) || error.status !== 402) {
      return false;
    }
    setSuccessMessage(null);
    onOpenChange(false);
    // V3-371: after paying, checkout brings the client back to this draft.
    router.push(campaignPlanRouteForDraft(activeCampaignId));
    return true;
  };

  const createOrSaveStep1Mutation = useMutation({
    mutationFn: async (data: Step1FormData) => {
      const normalizedTargetMarkets = normalizeListItems(data.targetMarkets);
      const normalizedOperationalLocations = normalizeListItems(data.operationalLocations);
      const normalizedPrimaryMarket =
        normalizeString(data.primaryMarket) ||
        (normalizedTargetMarkets.length === 1 ? normalizedTargetMarkets[0] : '');
      const normalizedMarketLocation =
        normalizedPrimaryMarket ||
        normalizedTargetMarkets[0] ||
        normalizeString(data.marketLocation) ||
        '';
      const step1Payload = {
        title: normalizeString(data.title),
        marketingTargetType: data.marketingTargetType,
        focusName: normalizeString(data.focusName),
        sourceType: data.sourceType,
        primaryUrl: data.sourceType === 'manual_only' ? null : normalizeNullableString(data.primaryUrl),
        targetMarkets: normalizedTargetMarkets,
        primaryMarket: normalizedPrimaryMarket || null,
        marketScope: data.marketScope,
        operationalLocations: normalizedOperationalLocations,
        // The wizard no longer asks about languages: research runs in English.
        regionalLanguageExpansionEnabled: false,
        regionalLanguages: [],
        marketLocation: normalizedMarketLocation,
        currency: data.currency,
      };

      step1SnapshotRef.current = {
        ...data,
        primaryUrl: step1Payload.primaryUrl || '',
        targetMarkets: normalizedTargetMarkets,
        primaryMarket: normalizedPrimaryMarket,
        operationalLocations: normalizedOperationalLocations,
        regionalLanguages: [],
        marketLocation: normalizedMarketLocation,
      };
      let nextCampaignId = activeCampaignId;

      if (!nextCampaignId) {
        const draftCampaign = await campaignsRepository.createDraftCampaign();
        nextCampaignId = draftCampaign.id;
        autoCreatedDraftIdRef.current = draftCampaign.id;
      }

      if (!nextCampaignId) {
        throw new Error('Campaign not found.');
      }

      await wizardRepository.saveStep(nextCampaignId, 'STEP_1', {
        data: step1Payload,
        version: step1VersionRef.current,
      });

      // Keep campaign-list title in sync with Step 1 so drafts don't stay as "Untitled Campaign".
      const syncedCampaignTitle =
        normalizeString(step1Payload.title) ||
        normalizeString(step1Payload.focusName) ||
        'Untitled Campaign';
      const syncedMarketLocation =
        normalizeString(step1Payload.primaryMarket || '') ||
        normalizeString(step1Payload.marketLocation || '') ||
        (step1Payload.targetMarkets?.[0] ?? '').trim();
      try {
        await campaignsRepository.updateCampaign(nextCampaignId, {
          title: syncedCampaignTitle,
          marketLocation: syncedMarketLocation || undefined,
          websiteUrl: step1Payload.primaryUrl ?? null,
        });
      } catch {
        // Non-blocking: wizard Step 1 is already persisted via v2 wizard API.
      }

      return { campaignId: nextCampaignId };
    },
    onSuccess: async ({ campaignId: nextCampaignId }) => {
      hasSavedStep1Ref.current = true;
      autoCreatedDraftIdRef.current = null;
      setLastCampaignId(nextCampaignId);
      setActiveCampaignId(nextCampaignId);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.campaigns.list() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.wizard.state(nextCampaignId) }),
      ]);
      setStep(2);
      syncWizardUrl(nextCampaignId, 2);
      setErrorMessage(null);
      setSuccessMessage('Step 1 saved successfully.');
    },
    onError: (error: unknown) => {
      if (redirectToPlanForEntitlementError(error)) return;
      // V3-371: the open-draft cap, not a save conflict.
      const draftLimit = error instanceof ApiError && error.code === WIZARD_DRAFT_LIMIT_CODE;
      if (error instanceof ApiError && error.status === 409 && !draftLimit) {
        setShowConflictDialog(true);
      }
      setSuccessMessage(null);
      setErrorMessage(error instanceof Error ? error.message : 'Failed to save campaign classification.');
    },
  });

  const saveStep2Mutation = useMutation({
    mutationFn: async (data: Step2FormData) => {
      if (!activeCampaignId) {
        throw new Error('Campaign not found.');
      }

      return wizardRepository.saveStep(activeCampaignId, 'STEP_2', {
        data: {
          businessName: normalizeNullableString(data.businessName),
          industryCategory: normalizeNullableString(data.industryCategory),
          businessType: normalizeNullableString(data.businessType) ?? normalizeNullableString(data.industryCategory),
          // v3: the shape; the backend derives the business model.
          sellsTo: data.sellsTo,
          // V3-687: no longer asked on this step; an older draft's answer is kept.
          sellsVia: normalizeNullableString(data.sellsVia) ?? undefined,
          offerType: data.offerType,
          audienceModel: data.audienceModel,
          lifecycleStage: data.lifecycleStage,
          businessDescription: normalizeString(data.businessDescription),
          productCategory: normalizeString(data.productCategory),
          productOrService: normalizeListItems(data.productOrService),
          productsServices: normalizeListItems(data.productOrService),
          priorityOffering: normalizeString(data.priorityOffering),
          offerSummary: normalizeString(data.offerSummary),
          priceRange: normalizeString(data.priceRange),
          priceRangeLow: toMoneyAnswer(data.priceRangeLow, campaignCurrency),
          priceRangeHigh: toMoneyAnswer(data.priceRangeHigh, campaignCurrency),
          differentiators: normalizeListItems(data.differentiators),
          sensitiveCategoryFlags: normalizeListItems(data.sensitiveCategoryFlags),
          complianceSensitiveClaims: normalizeListItems(data.complianceSensitiveClaims),
          claimsNeverSay: normalizeListItems(data.claimsNeverSay),
          disclaimersAlwaysShow: normalizeListItems(data.disclaimersAlwaysShow),
          claimsWithProof: (data.claimsWithProof ?? [])
            .map((entry) => ({ claim: entry.claim.trim(), proof: entry.proof?.trim() ? entry.proof.trim() : null }))
            .filter((entry) => entry.claim.length > 0),
          pricePosition: normalizeNullableString(data.pricePosition),
        },
        version: step2VersionRef.current,
      });
    },
    onSuccess: async () => {
      if (!activeCampaignId) {
        return;
      }

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.wizard.state(activeCampaignId) }),
      ]);
      setStep(3);
      syncWizardUrl(activeCampaignId, 3);
      setErrorMessage(null);
      setSuccessMessage('Step 2 saved successfully.');
    },
    onError: (error: unknown) => {
      if (redirectToPlanForEntitlementError(error)) return;
      if (error instanceof ApiError && error.status === 409) {
        setShowConflictDialog(true);
      }
      setSuccessMessage(null);
      setErrorMessage(error instanceof Error ? error.message : 'Failed to save business and offer details.');
    },
  });

  const buildAudienceStepPayload = (data: Step3FormData) => ({
    primaryTargetSegment: normalizeString(data.primaryTargetSegment),
    targetPersona: normalizeString(data.targetPersona),
    targetAudience: normalizeNullableString(data.targetAudience),
    audienceSegments: normalizeListItems(data.audienceSegments),
    painPoints: normalizeListItems(data.painPoints),
    desiredOutcome: normalizeString(data.desiredOutcome),
    decisionProcess: normalizeString(data.decisionProcess),
    buyerRoles: normalizeListItems(data.buyerRoles),
    // v3 P6: age and who buys more only where they were asked.
    ageRanges: asksConsumerQuestions ? normalizeListItems(data.ageRanges) : [],
    // V3-686: only while the question is asked (under 18 listed, no children category).
    childrenAudience:
      asksConsumerQuestions &&
      data.childrenAudience === 'yes' &&
      childrenAudienceUnflagged(data.ageRanges, step2Form.getValues('sensitiveCategoryFlags'))
        ? 'yes'
        : undefined,
    genderSkew: asksConsumerQuestions ? normalizeNullableString(data.genderSkew) : null,
    buyingTriggers: normalizeListItems(data.buyingTriggers),
  });

  const buildChannelsStepPayload = (step2Values: Step2FormData, step3Values: Step3FormData) => ({
    salesChannels: normalizeSalesChannels(step2Values.salesChannels),
    // V3-687: asked only when the channels do not settle how the business sells.
    sellsVia: asksSellsVia ? normalizeNullableString(step2Values.sellsVia) ?? undefined : undefined,
    primaryConversionPath:
      normalizePrimaryConversionPath(step2Values.primaryConversionPath, primaryConversionPathOptions) || undefined,
    contactMethods:
      CONTACT_METHOD_PATHS.has(
        normalizePrimaryConversionPath(step2Values.primaryConversionPath, primaryConversionPathOptions),
      )
        ? normalizeListItems(step2Values.contactMethods)
        : [],
    // V3-672: each route answer only where its question was asked.
    ...routeQuestionsFor(step2Values.salesChannels, salesChannelOptions, {
      websiteTakesOrders: step2Values.websiteTakesOrders,
      chatClose: step2Values.chatClose,
      planChannels: step2Values.planChannels,
    }),
    socialHandles: step2Values.socialHandles
      .map((item) => ({
        platform: item.platform,
        handle: normalizeString(item.handle),
      }))
      .filter((item) => item.platform && item.handle),
    digitalPresenceLinks: step2Values.digitalPresenceLinks
      .map((item) => ({
        type: item.type,
        url: normalizeString(item.url),
        label: normalizeNullableString(item.label),
      }))
      .filter((item) => item.type && item.url),
    trustSignals: normalizeListItems(step2Values.trustSignals),
    // V3-542: sent only while no signal is listed.
    trustSignalsNoneYet:
      step2Values.trustSignalsNoneYet === true && normalizeListItems(step2Values.trustSignals).length === 0
        ? true
        : undefined,
    trustSignalProducts: normalizeTrustSignalProducts(
      step2Values.trustSignalProducts,
      normalizeListItems(step2Values.trustSignals),
      normalizeListItems(step2Values.productOrService),
    ),
    googleAnalyticsConnected:
      step3Values.googleAnalyticsConnected === ''
        ? undefined
        : step3Values.googleAnalyticsConnected,
    closedSalesSentToAdPlatforms:
      step3Values.closedSalesSentToAdPlatforms === ''
        ? undefined
        : step3Values.closedSalesSentToAdPlatforms,
    monthlyWebsiteTraffic: step3Values.monthlyWebsiteTraffic || null,
    emailListSize: step3Values.emailListSize || null,
    // V3-158: the audiences the business owns, in every market; consent where asked.
    whatsappListSize: step3Values.whatsappListSize || null,
    smsListSize: step3Values.smsListSize || null,
    communitySize: step3Values.communitySize || null,
    emailListConsent: asksEmailConsent ? step3Values.emailListConsent || null : null,
    smsListConsent: asksSmsConsent ? step3Values.smsListConsent || null : null,
    whatsappListConsent: asksWhatsappConsent ? step3Values.whatsappListConsent || null : null,
    existingAssets: normalizeListItems(step3Values.existingAssets),
  });

  const buildGoalsStepPayload = (data: Step3FormData) => {
    const normalizedCompetitors = normalizeListItems(data.knownCompetitors);
    const resolvedKnownCompetitorStatus =
      normalizeStringOptionValue(data.knownCompetitorStatus, knownCompetitorStatusOptions) ||
      (normalizedCompetitors.length
        ? normalizeStringOptionValue('provided', knownCompetitorStatusOptions)
        : '');

    return {
      primaryGoal: normalizeStringOptionValue(data.primaryGoal, primaryGoalOptions),
      // v3: the budget as an amount with its paid-ads share; the band
      // answers of an older draft are left as they are.
      monthlyMarketingBudget: toMoneyAnswer(data.monthlyMarketingBudget, campaignCurrency),
      paidAdsShare: normalizeStringOptionValue(data.paidAdsShare, paidAdsShareOptions) || undefined,
      marketingHandler: normalizeStringOptionValue(data.marketingHandler, marketingHandlerOptions),
      contentCapacity: normalizeStringOptionValue(data.contentCapacity, contentCapacityOptions),
      marketingHoursPerWeek:
        normalizeStringOptionValue(data.marketingHoursPerWeek, marketingHoursPerWeekOptions) || undefined,
      creativeCapabilities: normalizeListItems(data.creativeCapabilities),
      salesCapacity: normalizeNullableString(data.salesCapacity),
      currentMarketingActivity: (data.currentMarketingActivity ?? [])
        .map((activity) => ({
          channel: normalizeString(activity.channel),
          channelId: normalizeNullableString(activity.channelId),
          status: normalizeStringOptionValue(activity.status, currentMarketingActivityStatusOptions),
          workingAssessment:
            normalizeStringOptionValue(
              activity.workingAssessment,
              currentMarketingActivityAssessmentOptions,
            ) || null,
          evidence: normalizeNullableString(activity.evidence),
          monthlySpend: normalizeNullableString(activity.monthlySpend),
          monthlySpendAmount: toMoneyAnswer(activity.monthlySpendAmount, campaignCurrency),
          timeRunning: normalizeNullableString(activity.timeRunning),
          reasonStopped: normalizeNullableString(activity.reasonStopped),
          shareOfSpend: normalizeNullableString(activity.shareOfSpend),
        }))
        .filter((activity) => activity.channel && activity.status),
      pastMarketing: normalizeNullableString(data.pastMarketing),
      whatsWorking: normalizeNullableString(data.whatsWorking),
      biggestFrustration: normalizeNullableString(data.biggestFrustration),
      knownCompetitorStatus: resolvedKnownCompetitorStatus,
      knownCompetitors:
        resolvedKnownCompetitorStatus === 'provided' && normalizedCompetitors.length
          ? normalizedCompetitors
          : undefined,
      constraints: normalizeListItems(data.constraints),
      channelsToAvoid: normalizeListItems(data.channelsToAvoid),
      channelsStronglyPreferred: normalizeListItems(data.channelsStronglyPreferred),
      executionConstraints: [],
      additionalContext: normalizeNullableString(data.additionalContext),
      // v3 P6.
      peakSeasons: normalizeListItems(data.peakSeasons),
      currentOffers: normalizeListItems(data.currentOffers),
    };
  };

  const buildEconomicsStepPayload = (data: Step3FormData) => ({
    // v3 amounts; the backend derives the deal value band from them.
    averageOrderValueAmount: toMoneyAnswer(data.averageOrderValueAmount, campaignCurrency),
    typicalDealValue: toMoneyAnswer(data.typicalDealValue, campaignCurrency),
    monthlyRevenueAmount: toMoneyAnswer(data.monthlyRevenueAmount, campaignCurrency),
    grossMarginPercentage: normalizeNullableString(data.grossMarginPercentage),
    grossMarginBand: data.grossMarginBand,
    closeRateBand: data.closeRateBand ?? 'not_tracked',
    paybackWindow: normalizeStringOptionValue(data.paybackWindow, paybackWindowOptions) || undefined,
    monthlyOrderVolume: normalizeNullableString(data.monthlyOrderVolume),
    customersToDate: normalizeNullableString(data.customersToDate),
    monthlyCapacity: normalizeNullableString(data.monthlyCapacity),
    customersFoundBy: normalizeNullableString(data.customersFoundBy),
    revenueTrend12Months: data.revenueTrend12Months || null,
    productCost: normalizeNullableString(data.productCost),
    monthlyOrdersPerSubscriber: normalizeNullableString(data.monthlyOrdersPerSubscriber),
    monthlyChurnRate: normalizeNullableString(data.monthlyChurnRate),
    avgCustomerRetention: data.avgCustomerRetention || null,
    repeatPurchaseFrequency: data.repeatPurchaseFrequency || null,
    salesCycleLength: normalizeNullableString(data.salesCycleLength),
    // v3 P6: today's cost to win a customer, and how long subscribers stay.
    customerAcquisitionCost: toMoneyAnswer(data.customerAcquisitionCost, campaignCurrency),
    subscriptionOffered: data.subscriptionOffered === 'yes' ? true : data.subscriptionOffered === 'no' ? false : undefined,
    subscriptionMode: data.subscriptionOffered === 'yes' ? data.subscriptionMode || null : null,
    subscriberMonths:
      data.subscriptionOffered === 'yes' && /^\d+$/.test(data.subscriberMonths ?? '')
        ? Number(data.subscriberMonths)
        : undefined,
  });

  const saveAudienceStepMutation = useMutation({
    mutationFn: async (data: Step3FormData) => {
      if (!activeCampaignId) {
        throw new Error('Campaign not found.');
      }

      step3SnapshotRef.current = {
        ...data,
      };

      return wizardRepository.saveStep(activeCampaignId, 'STEP_3', {
        data: buildAudienceStepPayload(data),
        version: step3VersionRef.current,
      });
    },
    onSuccess: async (result) => {
      if (!activeCampaignId) {
        return;
      }

      if (result?.version !== undefined) {
        step3VersionRef.current = result.version;
      }

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.wizard.state(activeCampaignId) }),
      ]);
      setStep(4);
      syncWizardUrl(activeCampaignId, 4);
      setErrorMessage(null);
      setSuccessMessage('Step 3 saved successfully.');
    },
    onError: (error: unknown) => {
      if (redirectToPlanForEntitlementError(error)) return;
      if (error instanceof ApiError && error.status === 409) {
        setShowConflictDialog(true);
      }
      setSuccessMessage(null);
      setErrorMessage(error instanceof Error ? error.message : 'Failed to save audience details.');
    },
  });

  const saveStep4Mutation = useMutation({
    mutationFn: async (data: Step2FormData) => {
      if (!activeCampaignId) {
        throw new Error('Campaign not found.');
      }

      return wizardRepository.saveStep(activeCampaignId, 'STEP_4', {
        data: buildChannelsStepPayload(data, step3Form.getValues()),
        version: step4VersionRef.current,
      });
    },
    onSuccess: async (result) => {
      if (!activeCampaignId) {
        return;
      }

      if (result?.version !== undefined) {
        step4VersionRef.current = result.version;
      }

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.wizard.state(activeCampaignId) }),
      ]);
      setStep(5);
      syncWizardUrl(activeCampaignId, 5);
      setErrorMessage(null);
      setSuccessMessage('Step 4 saved successfully.');
    },
    onError: (error: unknown) => {
      if (redirectToPlanForEntitlementError(error)) return;
      if (error instanceof ApiError && error.status === 409) {
        setShowConflictDialog(true);
      }
      setSuccessMessage(null);
      setErrorMessage(error instanceof Error ? error.message : 'Failed to save channels and digital presence.');
    },
  });

  const saveStep5Mutation = useMutation({
    mutationFn: async (data: Step3FormData) => {
      if (!activeCampaignId) {
        throw new Error('Campaign not found.');
      }

      step3SnapshotRef.current = {
        ...data,
      };

      return wizardRepository.saveStep(activeCampaignId, 'STEP_5', {
        data: buildGoalsStepPayload(data),
        version: step5VersionRef.current,
      });
    },
    onSuccess: async (result) => {
      if (!activeCampaignId) {
        return;
      }

      if (result?.version !== undefined) {
        step5VersionRef.current = result.version;
      }

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.wizard.state(activeCampaignId) }),
      ]);
      setStep(6);
      syncWizardUrl(activeCampaignId, 6);
      setErrorMessage(null);
      setSuccessMessage('Step 5 saved successfully.');
    },
    onError: (error: unknown) => {
      if (redirectToPlanForEntitlementError(error)) return;
      if (error instanceof ApiError && error.status === 409) {
        setShowConflictDialog(true);
      }
      setSuccessMessage(null);
      setErrorMessage(error instanceof Error ? error.message : 'Failed to save goals.');
    },
  });

  const saveStep6Mutation = useMutation({
    mutationFn: async (data: Step3FormData) => {
      if (!activeCampaignId) {
        throw new Error('Campaign not found.');
      }

      step3SnapshotRef.current = {
        ...data,
      };

      return wizardRepository.saveStep(activeCampaignId, 'STEP_6', {
        data: buildEconomicsStepPayload(data),
        version: step6VersionRef.current,
      });
    },
    onSuccess: async (result) => {
      if (!activeCampaignId) {
        return;
      }

      if (result?.version !== undefined) {
        step6VersionRef.current = result.version;
      }

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.wizard.state(activeCampaignId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.wizard.preview(activeCampaignId) }),
      ]);
      setStep(7);
      syncWizardUrl(activeCampaignId, 7);
      setErrorMessage(null);
      setSuccessMessage('Step 6 saved successfully.');
    },
    onError: (error: unknown) => {
      if (redirectToPlanForEntitlementError(error)) return;
      if (error instanceof ApiError && error.status === 409) {
        setShowConflictDialog(true);
      }
      setSuccessMessage(null);
      setErrorMessage(error instanceof Error ? error.message : 'Failed to save economics.');
    },
  });

  const commitMutation = useMutation({
    mutationFn: async () => {
      if (!activeCampaignId) {
        throw new Error('Campaign not found.');
      }

      if (!areWizardRequiredConsentsSatisfied(wizardConsentState, consentCatalogue)) {
        throw new Error('STRATEGY_CONSENT_REQUIRED_V2');
      }

      await persistPendingConsentChanges();

      const idempotencyKey =
        commitIdempotencyKeyRef.current ??
        createIdempotencyKey(`wizard-commit-${activeCampaignId}`);
      commitIdempotencyKeyRef.current = idempotencyKey;

      return wizardRepository.commitAndGenerate(activeCampaignId, {
        version: wizardState?.version,
        confirmFocus,
        confirmBusiness,
        confirmAudience,
        confirmGoals,
        confirmEconomics,
        readyToGenerate,
        dataConsentOptIn: wizardConsentState[BENCHMARK_CONSENT_TYPE] === true,
      }, idempotencyKey);
    },
    onSuccess: async (result) => {
      if (!activeCampaignId) {
        return;
      }

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.campaigns.list() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.wizard.state(activeCampaignId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.wizard.preview(activeCampaignId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.legal.consentsMe() }),
      ]);
      commitIdempotencyKeyRef.current = null;
      const returnedRunId = result.run?.runId ?? result.pipelineRunId;
      onCommitSuccess(
        returnedRunId
          ? `/app/campaigns/${activeCampaignId}/runs/${returnedRunId}`
          : `/app/campaigns/${activeCampaignId}/overview`,
      );
    },
    onError: (error: unknown) => {
      if (redirectToPlanForEntitlementError(error)) return;
      if (error instanceof ApiError && error.status === 409) {
        commitIdempotencyKeyRef.current = null;
        setConfirmFocus(false);
        setConfirmBusiness(false);
        setConfirmAudience(false);
        setConfirmGoals(false);
        setConfirmEconomics(false);
        setConfirmChannels(false);
        setReadyToGenerate(false);
        setShowCommitConfirmDialog(false);
        setShowConflictDialog(true);
      }
      setSuccessMessage(null);
      setErrorMessage(resolveLegalErrorMessage(error, 'Failed to submit campaign.'));
    },
  });

  const previewStep1 = preview?.steps?.step1;
  const previewStep2 = preview?.steps?.step2;
  const previewStep3 = preview?.steps?.step3;
  const previewStep4 = preview?.steps?.step4;
  const localPreviewStep1 = {
    ...step1SnapshotRef.current,
    ...step1Form.getValues(),
  };
  const localPreviewStep2 = step2Form.getValues();
  const localPreviewStep3 = {
    ...step3SnapshotRef.current,
    ...step3Form.getValues(),
  };
  const localPreviewStep4 = localPreviewStep3;
  // The answers skipped or not known, from the backend (v3 P2).
  const intakeGaps = uiPreviewMode ? [] : (preview?.gaps ?? []);
  const effectivePreviewStep1 = uiPreviewMode ? localPreviewStep1 : previewStep1;
  const effectivePreviewStep2 = uiPreviewMode ? localPreviewStep2 : previewStep2;
  const effectivePreviewStep3 = uiPreviewMode ? localPreviewStep3 : previewStep3;
  const effectivePreviewStep4 = uiPreviewMode
    ? localPreviewStep4
    : (previewStep4 ?? (previewStep3 as typeof previewStep4));

  const classificationComplete = Boolean(
    effectivePreviewStep1?.marketingTargetType &&
      effectivePreviewStep1?.focusName &&
      effectivePreviewStep1?.sourceType &&
      (effectivePreviewStep1?.sourceType === 'manual_only' || effectivePreviewStep1?.primaryUrl) &&
      effectivePreviewStep1?.targetMarkets?.length &&
      effectivePreviewStep1?.marketScope
  );
  const offerComplete = Boolean(
    (effectivePreviewStep2?.industryCategory || effectivePreviewStep2?.businessType) &&
      effectivePreviewStep2?.businessModel &&
      effectivePreviewStep2?.audienceModel &&
      effectivePreviewStep2?.lifecycleStage &&
      effectivePreviewStep2?.businessDescription &&
      effectivePreviewStep2?.productCategory &&
      normalizeListItems(effectivePreviewStep2?.productOrService as string[] | string | undefined).length > 0 &&
      ((effectivePreviewStep2?.priceRangeLow && effectivePreviewStep2?.priceRangeHigh) ||
        effectivePreviewStep2?.priceRange),
  );
  const audienceComplete = Boolean(
    effectivePreviewStep3?.primaryTargetSegment &&
      effectivePreviewStep3?.targetPersona &&
      effectivePreviewStep3?.painPoints?.length &&
      effectivePreviewStep3?.desiredOutcome &&
      effectivePreviewStep3?.decisionProcess
  );
  const channelsComplete = Boolean(
    effectivePreviewStep2?.salesChannels?.length,
  );
  const goalsComplete = Boolean(
    ((effectivePreviewStep4?.monthlyMarketingBudget && effectivePreviewStep4?.paidAdsShare) ||
      (effectivePreviewStep4?.monthlyMarketingSpend && effectivePreviewStep4?.paidMediaBudgetRange)) &&
      effectivePreviewStep4?.primaryGoal &&
      effectivePreviewStep4?.marketingHandler &&
      effectivePreviewStep4?.contentCapacity &&
      effectivePreviewStep4?.knownCompetitorStatus
  );
  const economicsComplete = Boolean(
    effectivePreviewStep4?.averageOrderValueAmount ||
      effectivePreviewStep4?.typicalDealValue ||
      effectivePreviewStep4?.monthlyRevenueAmount ||
      effectivePreviewStep4?.averageOrderValue ||
      effectivePreviewStep4?.averageContractValue ||
      effectivePreviewStep4?.monthlyRevenue ||
      effectivePreviewStep4?.monthlyOrderVolume ||
      effectivePreviewStep4?.customersToDate != null ||
      effectivePreviewStep4?.monthlyCapacity != null ||
      effectivePreviewStep4?.customersFoundBy ||
      effectivePreviewStep4?.productCost ||
      effectivePreviewStep4?.avgCustomerRetention ||
      effectivePreviewStep4?.repeatPurchaseFrequency,
  );
  const requiredConsentsAccepted = areWizardRequiredConsentsSatisfied(wizardConsentState, consentCatalogue);
  const requiredConsentLabels = wizardConsents.filter((item) => item.required).map((item) => item.label);
  const allConfirmed =
    confirmFocus &&
    confirmBusiness &&
    confirmAudience &&
    confirmGoals &&
    confirmEconomics &&
    confirmChannels &&
    readyToGenerate &&
    requiredConsentsAccepted &&
    // V3-677: an answer the commit would refuse is fixed first.
    !(reviewCheck?.issues ?? []).some((issue) => issue.severity === 'error');

  const firstIncompleteSection = !classificationComplete
    ? 1
    : !offerComplete
      ? 2
      : !audienceComplete
        ? 3
        : !channelsComplete
          ? 4
          : !goalsComplete
            ? 5
            : !economicsComplete
              ? 6
              : null;

  const primaryActionLabel = isSyncingConsent
    ? 'Saving Consent...'
    : commitMutation.isPending
      ? 'Generating...'
      : uiPreviewMode
        ? 'Preview Only'
        : allConfirmed
          ? 'Generate Strategy'
          : firstIncompleteSection
            ? 'Fix Missing Inputs'
            : 'Confirm Inputs';

  const openPreviewSectionEditor = (
    targetStep: 1 | 2 | 3 | 4 | 5 | 6,
    section: 'focus' | 'business' | 'audience' | 'channels' | 'goals' | 'economics',
  ) => {
    if (section === 'channels') {
      setConfirmChannels(false);
    } else if (section === 'focus') {
      setConfirmFocus(false);
    } else if (section === 'business') {
      setConfirmBusiness(false);
    } else if (section === 'audience') {
      setConfirmAudience(false);
    } else if (section === 'goals') {
      setConfirmGoals(false);
    } else if (section === 'economics') {
      setConfirmEconomics(false);
    }

    setStep(targetStep);
    if (activeCampaignId) {
      syncWizardUrl(activeCampaignId, targetStep);
    }
  };

  const handlePreviewPrimaryAction = async () => {
    if (uiPreviewMode) {
      onOpenChange(false);
      return;
    }

    if (allConfirmed) {
      const wizardSteps = wizardState?.steps;
      const requiredStepKeys = ['step1', 'step2', 'step3', 'step4', 'step5', 'step6'] as const;
      const missingStepKey = requiredStepKeys.find((key) => !wizardSteps?.[key]);
      if (missingStepKey) {
        const stepNumber = Number(missingStepKey.replace('step', ''));
        setErrorMessage(`Step ${stepNumber} is missing. Complete all wizard steps before commit.`);
        setStep(stepNumber as WizardModalStep);
        if (activeCampaignId) {
          syncWizardUrl(activeCampaignId, stepNumber as WizardModalStep);
        }
        return;
      }

      const targetMarkets = Array.isArray((wizardSteps?.step1 as Record<string, unknown> | null)?.targetMarkets)
        ? ((wizardSteps?.step1 as Record<string, unknown>).targetMarkets as unknown[])
        : [];
      if (targetMarkets.length > 4) {
        setErrorMessage('Maximum 4 target markets are allowed for a single generation run.');
        setStep(1);
        if (activeCampaignId) {
          syncWizardUrl(activeCampaignId, 1);
        }
        return;
      }

      const sensitiveFlags = Array.isArray((wizardSteps?.step2 as Record<string, unknown> | null)?.sensitiveCategoryFlags)
        ? ((wizardSteps?.step2 as Record<string, unknown>).sensitiveCategoryFlags as unknown[])
        : [];
      if (sensitiveFlags.length === 0) {
        setErrorMessage('Step 2 requires at least one sensitive category flag.');
        setStep(2);
        if (activeCampaignId) {
          syncWizardUrl(activeCampaignId, 2);
        }
        return;
      }

      const step6Data = (wizardSteps?.step6 as Record<string, unknown> | null) ?? null;
      const hasAovOrAcvAtState = Boolean(
        step6Data?.averageOrderValueAmount ||
          step6Data?.typicalDealValue ||
          step6Data?.dealValueBand ||
          normalizeString((step6Data?.averageOrderValue as string | undefined) ?? '') ||
          normalizeString((step6Data?.averageContractValue as string | undefined) ?? ''),
      );
      if (!hasAovOrAcvAtState) {
        setErrorMessage('Step 6 needs what a typical deal or order is worth.');
        setStep(6);
        if (activeCampaignId) {
          syncWizardUrl(activeCampaignId, 6);
        }
        return;
      }

      setShowCommitConfirmDialog(true);
      return;
    }

    if (firstIncompleteSection) {
      setStep(firstIncompleteSection);
      if (activeCampaignId) {
        syncWizardUrl(activeCampaignId, firstIncompleteSection);
      }
      return;
    }

    if (!requiredConsentsAccepted) {
      setErrorMessage(
        resolveLegalErrorMessage(
          new Error('STRATEGY_CONSENT_REQUIRED_V2'),
          'Strategy generation requires required consents.',
        ),
      );
      return;
    }

    setErrorMessage('Confirm each section, consents, and mark the campaign ready to generate.');
  };

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen) {
      isDismissClosingRef.current = true;
      setErrorMessage(null);

      const draftCampaignId = autoCreatedDraftIdRef.current;
      if (draftCampaignId && !hasSavedStep1Ref.current) {
        autoCreatedDraftIdRef.current = null;
        void campaignsRepository.deleteCampaign(draftCampaignId)
          .then(() => queryClient.invalidateQueries({ queryKey: queryKeys.campaigns.list() }))
          .catch(() => undefined);
      }
    }
    onOpenChange(nextOpen);
  };

  const isCreateMode = !campaignId && step === 1;
  const activeStepMeta = WIZARD_STEPS.find((item) => item.step === step) ?? WIZARD_STEPS[0];
  const wizardInputClassName =
    'h-[46px] rounded-[12px] border-white/15 bg-[#2A2A2A] px-4 text-[15px] text-white/90 shadow-none transition-[border-color,box-shadow,background-color] placeholder:text-white/45 focus-visible:border-white/55 focus-visible:ring-2 focus-visible:ring-white/30';
  const wizardRowControlClassName =
    'h-[46px] rounded-[12px] border-white/15 bg-[#2A2A2A] shadow-none transition-[border-color,box-shadow,background-color] focus-visible:border-white/55 focus-visible:ring-0';
  const wizardTextareaClassName =
    'min-h-[88px] rounded-[12px] border-white/15 bg-[#2A2A2A] px-4 py-3 text-[15px] text-white/90 shadow-none transition-[border-color,box-shadow,background-color] placeholder:text-white/45 focus-visible:border-white/55 focus-visible:ring-2 focus-visible:ring-white/30';
  const modalTitle =
    step === 1
      ? isCreateMode
        ? 'Focus'
        : 'Focus'
      : step === 2
        ? 'Business'
      : step === 3
        ? 'Audience'
        : step === 4
          ? 'Channels & Presence'
          : step === 5
            ? 'Goals & Context'
            : step === 6
              ? 'Economics'
              : 'Review & Consent';

  const modalDescription =
    step === 1
      ? 'Define what is being marketed, how we should classify it, and the market you want to reach.'
      : step === 2
        ? 'Capture the business identity, source URL, and offer details.'
      : step === 3
        ? 'Describe who this campaign should speak to, what they care about, and the outcome you want.'
      : step === 4
          ? 'Capture distribution channels, digital footprint, and analytics readiness.'
          : step === 5
            ? 'Set business goals, spend, and constraints the strategy should respect.'
            : step === 6
              ? 'Add economic context so downstream planning can be calibrated.'
              : 'Review every section before strategy generation starts.';

  const contentClassName =
    'w-[min(1040px,calc(100vw-2rem))] max-w-none overflow-hidden rounded-[24px] border-white/15 bg-[#2A2A2A] p-0 shadow-[0_28px_90px_rgba(0,0,0,0.55)] backdrop-blur-[3px] sm:w-[min(1040px,calc(100vw-3rem))]';
  const shellInnerClassName = 'mx-auto w-full max-w-[920px]';
  const currentFormId =
    step === 1
      ? 'campaign-wizard-step-1'
      : step === 2
        ? 'campaign-wizard-step-2'
        : step === 3
          ? 'campaign-wizard-step-3'
          : step === 4
            ? 'campaign-wizard-step-4'
            : step === 5
              ? 'campaign-wizard-step-5'
              : step === 6
                ? 'campaign-wizard-step-6'
            : undefined;

  const audienceFilledCount = countFilled([
    effectivePreviewStep3?.primaryTargetSegment,
    effectivePreviewStep3?.targetPersona,
    effectivePreviewStep3?.targetAudience,
    effectivePreviewStep3?.audienceSegments,
    effectivePreviewStep3?.desiredOutcome,
    effectivePreviewStep3?.painPoints,
    effectivePreviewStep3?.decisionProcess,
    effectivePreviewStep3?.buyerRoles,
  ]);
  // V3-676: the step 4 answers the Channels section shows.
  const channelsFilledCount = countFilled([
    effectivePreviewStep2?.salesChannels,
    effectivePreviewStep2?.primaryConversionPath,
    effectivePreviewStep2?.contactMethods,
    effectivePreviewStep2?.websiteTakesOrders,
    effectivePreviewStep2?.planChannels,
    effectivePreviewStep2?.socialHandles,
    effectivePreviewStep2?.digitalPresenceLinks,
    previewValue(effectivePreviewStep4, 'trustSignals') as string[] | undefined,
  ]);
  const goalsFilledCount = countFilled([
    showMoney(effectivePreviewStep4?.monthlyMarketingBudget) ?? effectivePreviewStep4?.monthlyMarketingSpend,
    effectivePreviewStep4?.paidAdsShare ?? effectivePreviewStep4?.paidMediaBudgetRange,
    effectivePreviewStep4?.primaryGoal,
    effectivePreviewStep4?.marketingHandler,
    effectivePreviewStep4?.contentCapacity,
    effectivePreviewStep4?.marketingHoursPerWeek,
    effectivePreviewStep4?.creativeCapabilities,
    effectivePreviewStep4?.salesCapacity,
    effectivePreviewStep4?.currentMarketingActivity,
    effectivePreviewStep4?.pastMarketing,
    effectivePreviewStep4?.knownCompetitorStatus,
    effectivePreviewStep4?.constraints,
    effectivePreviewStep4?.channelsToAvoid,
    effectivePreviewStep4?.channelsStronglyPreferred,
    effectivePreviewStep4?.executionConstraints,
    effectivePreviewStep4?.whatsWorking,
    effectivePreviewStep4?.biggestFrustration,
    effectivePreviewStep4?.knownCompetitors,
    effectivePreviewStep4?.additionalContext,
  ]);
  const classificationFilledCount = countFilled([
    effectivePreviewStep1?.title,
    effectivePreviewStep1?.marketingTargetType,
    effectivePreviewStep1?.focusName,
    effectivePreviewStep1?.sourceType,
    effectivePreviewStep1?.primaryUrl,
    effectivePreviewStep1?.targetMarkets,
    effectivePreviewStep1?.primaryMarket,
    effectivePreviewStep1?.marketScope,
    effectivePreviewStep1?.operationalLocations,
  ]);
  const businessFilledCount = countFilled([
    effectivePreviewStep2?.businessName,
    effectivePreviewStep2?.industryCategory || effectivePreviewStep2?.businessType,
    effectivePreviewStep2?.businessModel,
    effectivePreviewStep2?.audienceModel,
    effectivePreviewStep2?.lifecycleStage,
    effectivePreviewStep2?.businessDescription,
    effectivePreviewStep2?.productCategory,
    normalizeListItems(effectivePreviewStep2?.productOrService as string[] | string | undefined),
    showPriceRange(effectivePreviewStep2),
    effectivePreviewStep2?.offerSummary,
    effectivePreviewStep2?.differentiators,
    effectivePreviewStep2?.sensitiveCategoryFlags,
    effectivePreviewStep2?.complianceSensitiveClaims,
    effectivePreviewStep2?.claimsNeverSay,
    effectivePreviewStep2?.disclaimersAlwaysShow,
    effectivePreviewStep2?.claimsWithProof,
  ]);
  const audienceStepFieldNames: Array<keyof Step3FormData> = [
    'primaryTargetSegment',
    'targetPersona',
    'targetAudience',
    'audienceSegments',
    'painPoints',
    'desiredOutcome',
    'decisionProcess',
    'buyerRoles',
  ];

  const handleStep4Invalid = (errors: FieldErrors<Step3FormData>) => {
    const invalidFields = getTopLevelErrorFields(errors);

    if (invalidFields.some((fieldName) => audienceStepFieldNames.includes(fieldName))) {
      setErrorMessage('Some audience fields are incomplete. Fix the highlighted fields before continuing to review.');
      setStep(3);
      if (activeCampaignId) {
        syncWizardUrl(activeCampaignId, 3);
      }
      return;
    }

    setErrorMessage('Fix the highlighted fields before continuing to review.');
  };

  return (
    <>
      <Dialog open={open} onOpenChange={handleClose}>
        <DialogContent position="top" showCloseButton={false} className={contentClassName} style={WIZARD_CONTRAST_THEME}>
          <div className="relative flex max-h-[calc(100vh-2rem)] flex-col text-white/90 font-[family:var(--font-dm-sans)]">
            <button
              type="button"
              onClick={() => handleClose(false)}
              aria-label="Close wizard"
              className="absolute right-4 top-4 z-[80] inline-flex h-9 w-9 items-center justify-center rounded-md border border-white/20 bg-[#2A2A2A] text-white/85 transition hover:bg-[rgba(16,18,22,0.96)] hover:text-white/95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/35"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_70%_at_50%_-12%,rgba(255,255,255,0.06)_0%,rgba(11,13,16,0)_68%)]" />
            <div className="shrink-0 px-7 pb-6 pt-10 relative z-10">
              <div className={shellInnerClassName}>
                <DialogHeader className="space-y-5 pr-8">
                  <div className="space-y-3">
                    <Badge
                      variant="secondary"
                      style={WIZARD_MONO_STYLE}
                      className="w-fit rounded-full border border-white/35 bg-white/15 px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-white/90 shadow-none"
                    >
                      {`Step ${step} / ${activeStepMeta.hint}`}
                    </Badge>
                    <DialogTitle
                      style={WIZARD_SERIF_STYLE}
                      className="text-[38px] leading-[0.98] font-medium tracking-[-0.03em] text-white/95"
                    >
                      {modalTitle}
                    </DialogTitle>
                    <DialogDescription className="max-w-[680px] text-[15px] leading-8 text-white/60">
                      {modalDescription}
                    </DialogDescription>
                  </div>

                  <StepTrail step={step} />
                </DialogHeader>
              </div>
            </div>

            <div
              ref={scrollContainerRef}
              className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-7 pb-6 relative z-10"
            >
              <div className={shellInnerClassName}>
                {countryChange && (step === 4 || step === 5) ? (
                  <div
                    className="mb-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-300"
                    role="status"
                    data-testid="wizard-country-change-reminder"
                  >
                    These answers were given for {countryChange.from}. Check that each still applies to{' '}
                    {countryChange.to}
                    {step === 4
                      ? ': your sales channels, social handles and links.'
                      : ': your known competitors.'}
                  </div>
                ) : null}
                {step === 1 ? (
              <form
                id="campaign-wizard-step-1"
                data-testid="campaign-wizard-step-1"
                onSubmit={step1Form.handleSubmit(async (data) => {
                  if (isDismissClosingRef.current) {
                    return;
                  }
                  const sourceValidation = validateSourceUrl(data.sourceType, data.primaryUrl);
                  if (!sourceValidation.valid) {
                    step1Form.setError('primaryUrl', {
                      type: 'manual',
                      message: sourceValidation.message,
                    });
                    return;
                  }
                  setErrorMessage(null);
                  setSuccessMessage(null);
                  try {
                    await createOrSaveStep1Mutation.mutateAsync(data);
                  } catch {
                    // Errors are handled in mutation onError to keep UI stable.
                  }
                })}
                onKeyDown={moveToNextWizardField}
                className="space-y-5"
              >
                <WizardSectionCard
                  eyebrow="Campaign setup"
                  title="Name this campaign"
                  description="Give the campaign a title that makes it easy to identify later."
                >
                  <div className="space-y-2">
                    <FieldLabel label="Campaign title" />
                    <Input
                      data-testid={wizardFieldTestId('title')}
                      className={wizardInputClassName}
                      placeholder="e.g. Summer sale push for GlowSkin"
                      {...step1Form.register('title')}
                    />
                    <FieldMeta error={step1Form.formState.errors.title?.message} />
                  </div>
                </WizardSectionCard>

                <WizardSectionCard eyebrow="Classification" title="Define what is being marketed" description="Choose the scope and define the market focus for this campaign.">
                  <Controller
                    name="marketingTargetType"
                    control={step1Form.control}
                    render={({ field }) => (
                      <SelectCardGroup
                        fieldKey="marketingTargetType"
                        label="What is being marketed?"
                        required
                        value={field.value}
                        onChange={field.onChange}
                        columnsClassName="grid-cols-1 sm:grid-cols-3"
                        options={marketingTargetTypeOptions.map((option) => ({
                          value: option.value,
                          label: option.label,
                          description: MARKETING_TARGET_DESCRIPTIONS[option.value],
                        }))}
                        error={step1Form.formState.errors.marketingTargetType?.message}
                      />
                    )}
                  />

                  <InlineDivider />

                  <div className="space-y-2">
                    <FieldLabel label={getFocusNameLabel(watchedMarketingTargetType)} helper={getFocusNameHelper(watchedMarketingTargetType)} required />
                    <Input
                      data-testid={wizardFieldTestId('focusName')}
                      className={wizardInputClassName}
                      placeholder={
                        watchedMarketingTargetType === 'product_or_service'
                          ? 'e.g. Hydrafacial consultation'
                          : watchedMarketingTargetType === 'launch'
                            ? 'e.g. Summer launch in Mumbai'
                            : watchedMarketingTargetType === 'specific_audience'
                              ? 'e.g. B2B founders in health tech'
                              : watchedMarketingTargetType === 'market_expansion'
                                ? 'e.g. US market expansion'
                                : 'e.g. Acme Skin Clinic'
                      }
                      {...step1Form.register('focusName')}
                    />
                    <FieldMeta error={step1Form.formState.errors.focusName?.message} />
                  </div>

                </WizardSectionCard>

                <WizardSectionCard
                  eyebrow="Market"
                  title="Where your customers are"
                  description="One strategy covers one country. We research the whole country; where you sell inside it shapes the plan."
                >
                  <div className="space-y-2">
                    <FieldLabel label="Which country are your customers in?" required />
                    <SearchableSelect
                      value={selectedCountryCode}
                      options={targetMarketOptions}
                      placeholder="Select country"
                      searchPlaceholder="Search countries"
                      emptyText="No country by that name."
                      testId={wizardFieldTestId('targetMarkets')}
                      className={wizardInputClassName}
                      onChange={(value) => {
                        if (value === selectedCountryCode) {
                          return;
                        }
                        const defaultCurrencyOf = (code: string) =>
                          targetMarketOptions.find((option) => option.value === code)?.defaultCurrency;
                        step1Form.setValue('targetMarkets', [value], {
                          shouldDirty: true,
                          shouldValidate: true,
                        });
                        step1Form.setValue('primaryMarket', value, { shouldDirty: true });
                        // Offer the country's usual currency, unless the
                        // client already chose another one.
                        const currentCurrency = step1Form.getValues('currency');
                        const nextDefault = defaultCurrencyOf(value);
                        if (
                          nextDefault &&
                          (!currentCurrency || currentCurrency === defaultCurrencyOf(selectedCountryCode))
                        ) {
                          step1Form.setValue('currency', nextDefault, { shouldDirty: true, shouldValidate: true });
                        }
                        // V3-32: against the country saved before, not the
                        // one picked a moment ago; back to it, no notice.
                        const savedCode = toWizardCountryCode(
                          step1SnapshotRef.current.targetMarkets?.[0],
                          targetMarketOptions,
                        );
                        const labelOf = (code: string) =>
                          targetMarketOptions.find((option) => option.value === code)?.label ?? code;
                        setCountryChangeState(
                          savedCode && savedCode !== value
                            ? { campaignId: activeCampaignId, from: labelOf(savedCode), to: labelOf(value) }
                            : null,
                        );
                      }}
                    />
                    {countryChange ? (
                      <div
                        className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-300"
                        role="status"
                        data-testid="wizard-country-change-notice"
                      >
                        <p className="font-medium">
                          You changed the country from {countryChange.from} to {countryChange.to}.
                        </p>
                        <p className="mt-1">
                          Your answers on the next steps were given for {countryChange.from} and have not been changed.
                          Please check and update them for {countryChange.to}: sales channels, social handles and links
                          (step 4), and known competitors (step 5).
                        </p>
                      </div>
                    ) : null}
                    <FieldMeta error={getArrayFieldError(step1Form.formState.errors.targetMarkets)} />
                  </div>

                  <div className="space-y-2">
                    <FieldLabel
                      label="Which currency do you run your business in?"
                      helper="Every amount in the next steps is in this currency."
                      required
                    />
                    <Controller
                      name="currency"
                      control={step1Form.control}
                      render={({ field }) => (
                        <SearchableSelect
                          value={field.value}
                          options={currencyOptions}
                          placeholder="Select currency"
                          searchPlaceholder="Search currencies"
                          emptyText="No currency by that name."
                          testId={wizardFieldTestId('currency')}
                          className={wizardInputClassName}
                          onChange={(value) => {
                            // V3-32: amounts already given keep their numbers.
                            if (field.value && value !== field.value) {
                              setCurrencyChangeNotice(
                                `Amounts you have already entered keep their numbers and are read in ${value} when you save.`,
                              );
                            }
                            field.onChange(value);
                          }}
                        />
                      )}
                    />
                    {currencyChangeNotice ? (
                      <p className="text-sm text-amber-700 dark:text-amber-400" role="status" data-testid="wizard-currency-change-notice">
                        {currencyChangeNotice}
                      </p>
                    ) : null}
                    <FieldMeta error={step1Form.formState.errors.currency?.message} />
                  </div>

                  <InlineDivider />

                  <div className="space-y-2">
                    <FieldLabel label="Marketing target location" required />
                    <Controller
                      name="marketScope"
                      control={step1Form.control}
                      render={({ field }) => (
                        <Select onValueChange={field.onChange} value={field.value || undefined}>
                          <SelectTrigger data-testid={wizardFieldTestId('marketScope')} className={wizardInputClassName}>
                            <SelectValue placeholder="Select marketing location" />
                          </SelectTrigger>
                          <SelectContent>
                            {WIZARD_MARKET_SCOPES.map((scope) => (
                              <SelectItem key={scope} value={scope}>
                                {getWizardMarketScopeLabel(scope, selectedCountryLabel)}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    />
                    <FieldMeta error={step1Form.formState.errors.marketScope?.message} />
                  </div>

                  {(watchedMarketScope || '').toLowerCase() === 'regional' ? (
                    <>
                      <InlineDivider />
                      <TagInputField
                        fieldKey="operationalLocations"
                        label="Which cities or states?"
                        helper={`The places this plan is aimed at. Research still covers all of ${selectedCountryLabel}.`}
                        required
                        footnote="Press Enter or click Add after each place."
                        placeholder="e.g. Bengaluru, Pune, Maharashtra"
                        values={watchedOperationalLocations}
                        pendingValue={operationalLocationDraft}
                        onPendingChange={setOperationalLocationDraft}
                        onAdd={() => addListItem(watchedOperationalLocations, operationalLocationDraft, setOperationalLocationDraft, (nextValues) => {
                          step1Form.setValue('operationalLocations', nextValues, {
                            shouldDirty: true,
                            shouldValidate: true,
                          });
                        })}
                        onRemove={(index) => removeListItem(watchedOperationalLocations, index, (nextValues) => {
                          step1Form.setValue('operationalLocations', nextValues, {
                            shouldDirty: true,
                            shouldValidate: true,
                          });
                        })}
                        error={getArrayFieldError(step1Form.formState.errors.operationalLocations)}
                      />
                    </>
                  ) : null}
                </WizardSectionCard>

                <WizardSectionCard
                  eyebrow="Source"
                  title="Choose the source we should trust"
                  description="Choose the source type and add the page we should use as the primary reference for this campaign."
                >
                  <Controller
                    name="sourceType"
                    control={step1Form.control}
                    render={({ field }) => (
                      <SelectCardGroup
                        fieldKey="sourceType"
                        label="What source should we use?"
                        required
                        value={field.value}
                        onChange={field.onChange}
                        columnsClassName="grid-cols-1"
                        density="list"
                        options={sourceTypeOptions.map((option) => ({
                          value: option.value,
                          label: option.label,
                          description: SOURCE_TYPE_DESCRIPTIONS[option.value],
                        }))}
                        error={step1Form.formState.errors.sourceType?.message}
                      />
                    )}
                  />

                  {watchedSourceType !== 'manual_only' ? (
                    <div className="space-y-2">
                      <FieldLabel label={getSourceUrlLabel(watchedSourceType)} helper="Use the page that best explains the business or offer." required />
                      <Input
                        data-testid={wizardFieldTestId('primaryUrl')}
                        className={wizardInputClassName}
                        placeholder="https://example.com"
                        {...step1Form.register('primaryUrl')}
                      />
                      <FieldMeta error={step1Form.formState.errors.primaryUrl?.message} />
                    </div>
                  ) : (
                    <SubtleNote>
                      Manual-only mode selected. Step 2 will rely on your typed business context instead of a source URL.
                    </SubtleNote>
                  )}
                </WizardSectionCard>

                </form>
              ) : null}

                {step === 2 ? (
              <form
                id="campaign-wizard-step-2"
                data-testid="campaign-wizard-step-2"
                onSubmit={step2Form.handleSubmit(async (data) => {
                  if (isDismissClosingRef.current) {
                    return;
                  }

                  const marketingTargetType = step1SnapshotRef.current.marketingTargetType;
                  const focusName = normalizeString(step1SnapshotRef.current.focusName);
                  const businessName = normalizeString(data.businessName);
                  const requiresBusinessName =
                    marketingTargetType !== 'whole_business' ||
                    (focusName.length > 0 && businessName.length > 0 && focusName.toLowerCase() !== businessName.toLowerCase());

                  if (requiresBusinessName && businessName.length === 0) {
                    step2Form.setError('businessName', {
                      type: 'manual',
                      message: 'Business name is required for this focus setup.',
                    });
                    setErrorMessage('Add business name before continuing.');
                    return;
                  }

                  setErrorMessage(null);
                  setSuccessMessage(null);
                  try {
                    await saveStep2Mutation.mutateAsync(data);
                  } catch {
                    // Errors are handled in mutation onError to keep UI stable.
                  }
                })}
                onKeyDown={moveToNextWizardField}
                className="space-y-5"
              >
                <WizardSectionCard
                  eyebrow="Business identity"
                  title="Describe the business we are analysing"
                  description="Capture the business identity details we should use when analysing this campaign."
                >
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <FieldLabel label="Business name" helper="Required when focus is not whole-business or when focus name differs." />
                      <Input data-testid={wizardFieldTestId('businessName')} className={wizardInputClassName} placeholder="e.g. EFourNine Coaching & Consulting" {...step2Form.register('businessName')} />
                      <FieldMeta error={step2Form.formState.errors.businessName?.message} />
                    </div>

                    <div className="space-y-2">
                      <FieldLabel label="Industry category" required />
                      <Controller
                        name="industryCategory"
                        control={step2Form.control}
                        render={({ field }) => (
                          <SearchableSelect
                            value={field.value}
                            options={industryCategoryOptions}
                            placeholder="Select industry"
                            searchPlaceholder="Search industries"
                            emptyText="No industry by that name. Pick Other."
                            testId={wizardFieldTestId('industryCategory')}
                            className={wizardInputClassName}
                            onChange={(value) => {
                              field.onChange(value);
                              step2Form.setValue('businessType', value as Step2FormData['businessType'], {
                                shouldDirty: true,
                                shouldValidate: true,
                              });
                            }}
                          />
                        )}
                      />
                      <FieldMeta error={step2Form.formState.errors.industryCategory?.message} />
                    </div>

                    {(
                      [
                        ['sellsTo', 'Who do you sell to?', 'Select who you sell to', sellsToOptions],
                        ['offerType', 'What do you mainly sell?', 'Choose one', offerTypeOptions],
                      ] as const
                    ).map(([name, label, placeholder, options]) => (
                      <div key={name} className="space-y-2">
                        <FieldLabel label={label} required />
                        <Controller
                          name={name}
                          control={step2Form.control}
                          render={({ field }) => (
                            <Select onValueChange={field.onChange} value={field.value || undefined}>
                              <SelectTrigger data-testid={wizardFieldTestId(name)} className={wizardInputClassName}>
                                <SelectValue placeholder={placeholder} />
                              </SelectTrigger>
                              <SelectContent>
                                {options.map((option) => (
                                  <SelectItem key={option.value} value={option.value}>
                                    {option.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          )}
                        />
                        <FieldMeta error={step2Form.formState.errors[name]?.message} />
                      </div>
                    ))}

                    <div className="space-y-2">
                      <FieldLabel label="Audience model" required />
                      <Controller
                        name="audienceModel"
                        control={step2Form.control}
                        render={({ field }) => (
                          <Select onValueChange={field.onChange} value={field.value}>
                            <SelectTrigger data-testid={wizardFieldTestId('audienceModel')} className={wizardInputClassName}>
                              <SelectValue placeholder="Select audience model" />
                            </SelectTrigger>
                            <SelectContent>
                              {audienceModelOptions.map((option) => (
                                <SelectItem key={option.value} value={option.value}>
                                  {option.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      />
                      <FieldMeta error={step2Form.formState.errors.audienceModel?.message} />
                    </div>

                    <div className="space-y-2 sm:col-span-2">
                      <FieldLabel label="Lifecycle stage" required />
                      <Controller
                        name="lifecycleStage"
                        control={step2Form.control}
                        render={({ field }) => (
                          <Select onValueChange={field.onChange} value={field.value}>
                            <SelectTrigger data-testid={wizardFieldTestId('lifecycleStage')} className={wizardInputClassName}>
                              <SelectValue placeholder="Select lifecycle stage" />
                            </SelectTrigger>
                            <SelectContent>
                              {lifecycleStageOptions.map((option) => (
                                <SelectItem key={option.value} value={option.value}>
                                  {option.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      />
                      <FieldMeta error={step2Form.formState.errors.lifecycleStage?.message} />
                    </div>
                  </div>

                  <InlineDivider />

                  <div className="space-y-2">
                    <FieldLabel label="Business description" required />
                    <Textarea
                      data-testid={wizardFieldTestId('businessDescription')}
                      placeholder="Explain what the business does, who it serves, and how customers usually buy."
                      {...step2Form.register('businessDescription')}
                      className={cn(wizardTextareaClassName, 'min-h-[120px]')}
                    />
                    <FieldMeta error={step2Form.formState.errors.businessDescription?.message} />
                  </div>
                </WizardSectionCard>

                <WizardSectionCard
                  eyebrow="Offer"
                  title="Describe the offer and positioning"
                  description="Capture the commercial details we should use when framing the strategy."
                >
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <FieldLabel label="Product category" required />
                      <Input data-testid={wizardFieldTestId('productCategory')} className={wizardInputClassName} placeholder="e.g. Skincare, CRM software, home decor" {...step2Form.register('productCategory')} />
                      <FieldMeta error={step2Form.formState.errors.productCategory?.message} />
                    </div>

                    <div className="space-y-2">
                      <TagInputField
                        fieldKey="productsServices"
                        label="Product or service"
                        required
                        helper="Add one offering per item."
                        footnote="Press Enter or click Add after each product/service."
                        placeholder="e.g. Hydrafacial package, Sales CRM"
                        values={watchedProductOrService}
                        pendingValue={productOrServiceDraft}
                        onPendingChange={setProductOrServiceDraft}
                        onAdd={() => addListItem(watchedProductOrService, productOrServiceDraft, setProductOrServiceDraft, (nextValues) => {
                          step2Form.setValue('productOrService', nextValues, {
                            shouldDirty: true,
                            shouldValidate: true,
                          });
                        })}
                        onRemove={(index) => removeListItem(watchedProductOrService, index, (nextValues) => {
                          step2Form.setValue('productOrService', nextValues, {
                            shouldDirty: true,
                            shouldValidate: true,
                          });
                        })}
                        error={getArrayFieldError(step2Form.formState.errors.productOrService)}
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <FieldLabel
                      label="Which product or service do you most want to grow?"
                      helper="The one that matters most for revenue or margin. Optional; we use it to decide which searches to build for first."
                    />
                    <Input
                      data-testid={wizardFieldTestId('priorityOffering')}
                      className={cn(wizardInputClassName, 'max-w-[480px]')}
                      list="wizard-priority-offering-options"
                      placeholder="e.g. one of the products above"
                      {...step2Form.register('priorityOffering')}
                    />
                    <datalist id="wizard-priority-offering-options">
                      {watchedProductOrService.map((item) => (
                        <option key={item} value={item} />
                      ))}
                    </datalist>
                    <FieldMeta error={step2Form.formState.errors.priorityOffering?.message} />
                  </div>

                  <InlineDivider />

                  <div className="space-y-2">
                    <FieldLabel label="What do your products cost?" helper="Your lowest and highest price." required />
                    <div className="grid max-w-[480px] gap-3 sm:grid-cols-2">
                      {(['priceRangeLow', 'priceRangeHigh'] as const).map((name) => (
                        <div key={name} className="space-y-1">
                          <Controller
                            name={name}
                            control={step2Form.control}
                            render={({ field }) => (
                              <MoneyInput
                                testId={wizardFieldTestId(name)}
                                className={wizardInputClassName}
                                currency={campaignCurrency}
                                placeholder={name === 'priceRangeLow' ? 'Lowest' : 'Highest'}
                                value={field.value ?? ''}
                                onChange={field.onChange}
                                onBlur={field.onBlur}
                                invalid={Boolean(step2Form.formState.errors[name])}
                              />
                            )}
                          />
                          <FieldMeta error={step2Form.formState.errors[name]?.message} />
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <FieldLabel
                      label="How do your prices compare with competitors?"
                      helper="We fetch their prices; this is the position you mean to hold."
                    />
                    <Controller
                      name="pricePosition"
                      control={step2Form.control}
                      render={({ field }) => (
                        <OptionSelect
                          testId={wizardFieldTestId('pricePosition')}
                          className={cn(wizardInputClassName, 'max-w-[480px]')}
                          placeholder="Select position"
                          options={pricePositionOptions}
                          value={field.value}
                          onChange={field.onChange}
                        />
                      )}
                    />
                  </div>

                  <InlineDivider />

                  <div className="space-y-2">
                    <FieldLabel label="Offer summary" />
                    <Textarea
                      data-testid={wizardFieldTestId('offerSummary')}
                      placeholder="Optional summary of the offer, positioning, or buyer promise."
                      {...step2Form.register('offerSummary')}
                      className={cn(wizardTextareaClassName, 'min-h-[104px]')}
                    />
                    <FieldMeta error={step2Form.formState.errors.offerSummary?.message} />
                  </div>

                  <TagInputField
                    fieldKey="differentiators"
                    label="Differentiators"
                    helper="Add what makes this offer easier to choose."
                    footnote="Press Enter or click Add to save each differentiator"
                    placeholder="e.g. Fast onboarding, premium ingredients, 24x7 support"
                    values={watchedDifferentiators}
                    pendingValue={differentiatorDraft}
                    onPendingChange={setDifferentiatorDraft}
                    onAdd={() => addListItem(watchedDifferentiators, differentiatorDraft, setDifferentiatorDraft, (nextValues) => {
                      step2Form.setValue('differentiators', nextValues, {
                        shouldDirty: true,
                        shouldValidate: true,
                      });
                    })}
                    onRemove={(index) => removeListItem(watchedDifferentiators, index, (nextValues) => {
                      step2Form.setValue('differentiators', nextValues, {
                        shouldDirty: true,
                        shouldValidate: true,
                      });
                    })}
                    error={getArrayFieldError(step2Form.formState.errors.differentiators)}
                  />

                  <InlineDivider />

                  {sensitiveCategoryFlagOptions.length ? (
                    <div className="space-y-3">
                      <div className="space-y-1">
                        <FieldLabel label="Sensitive category flags" helper="Use backend-provided options." required />
                        <FieldMeta error={getArrayFieldError(step2Form.formState.errors.sensitiveCategoryFlags)} />
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {sensitiveCategoryFlagOptions.map((option) => {
                          const checked = watchedSensitiveCategoryFlags.includes(option.value);
                          const toggleSensitiveFlag = () => {
                            const nextValues = checked
                              ? watchedSensitiveCategoryFlags.filter((value) => value !== option.value)
                              : [...watchedSensitiveCategoryFlags, option.value];
                            step2Form.setValue('sensitiveCategoryFlags', nextValues, {
                              shouldDirty: true,
                              shouldValidate: true,
                            });
                          };
                          return (
                            <div
                              key={option.value}
                              data-testid={`${wizardFieldTestId('sensitiveCategoryFlags')}-${option.value}`}
                              role="button"
                              aria-pressed={checked}
                              tabIndex={0}
                              onClick={toggleSensitiveFlag}
                              onKeyDown={(event) => {
                                if (event.key === 'Enter' || event.key === ' ') {
                                  event.preventDefault();
                                  toggleSensitiveFlag();
                                }
                              }}
                              className={cn(
                                'flex items-center gap-3 rounded-xl border px-3 py-2 text-left text-sm transition',
                                'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/35',
                                checked
                                  ? 'border-white/55 bg-white/10 text-foreground'
                                  : 'border-border/70 bg-card/95 text-foreground/85 hover:border-white/45',
                              )}
                            >
                              <span
                                aria-hidden
                                className={cn(
                                  'flex h-4 w-4 items-center justify-center rounded border',
                                  checked
                                    ? 'border-primary bg-primary text-primary-foreground'
                                    : 'border-border/80 bg-transparent',
                                )}
                              >
                                {checked ? <Check className="h-3 w-3" /> : null}
                              </span>
                              <span>{option.label}</span>
                            </div>
                          );
                        })}
                      </div>
                      <p className="text-[13px] leading-6 text-foreground/80">
                        At least one flag is required. Pick &ldquo;None&rdquo; or &ldquo;Don&rsquo;t know&rdquo; when no category applies.
                      </p>
                    </div>
                  ) : (
                    <TagInputField
                      fieldKey="sensitiveCategoryFlags"
                      label="Sensitive category flags"
                      helper="Use backend-defined risk/compliance category values."
                      required
                      footnote={`At least one flag is required. Pick "None" or "Don't know" when no category applies.`}
                      placeholder='e.g. none, unknown, health_claims, financial_advice'
                      values={watchedSensitiveCategoryFlags}
                      pendingValue={sensitiveFlagDraft}
                      onPendingChange={setSensitiveFlagDraft}
                      onAdd={() => addListItem(watchedSensitiveCategoryFlags, sensitiveFlagDraft, setSensitiveFlagDraft, (nextValues) => {
                        step2Form.setValue('sensitiveCategoryFlags', nextValues, {
                          shouldDirty: true,
                          shouldValidate: true,
                        });
                      })}
                      onRemove={(index) => removeListItem(watchedSensitiveCategoryFlags, index, (nextValues) => {
                        step2Form.setValue('sensitiveCategoryFlags', nextValues, {
                          shouldDirty: true,
                          shouldValidate: true,
                        });
                      })}
                      error={getArrayFieldError(step2Form.formState.errors.sensitiveCategoryFlags)}
                    />
                  )}

                  <InlineDivider />

                  {watchedComplianceSensitiveClaims.length > 0 ? (
                    <TagInputField
                      fieldKey="complianceSensitiveClaims"
                      label="Claims from your earlier answer"
                      helper="This question is now three lists below. Add each claim to the list it belongs in, then remove it here."
                      placeholder=""
                      values={watchedComplianceSensitiveClaims}
                      pendingValue={complianceClaimDraft}
                      onPendingChange={setComplianceClaimDraft}
                      onAdd={() => undefined}
                      onRemove={(index) => removeListItem(watchedComplianceSensitiveClaims, index, (nextValues) => {
                        step2Form.setValue('complianceSensitiveClaims', nextValues, {
                          shouldDirty: true,
                          shouldValidate: true,
                        });
                      })}
                      error={getArrayFieldError(step2Form.formState.errors.complianceSensitiveClaims)}
                    />
                  ) : null}

                  <TagInputField
                    fieldKey="claimsNeverSay"
                    label="Claims you never make"
                    helper="Claims your marketing must never make, in any wording."
                    footnote="Add only if your category has claims you must avoid."
                    placeholder="e.g. cures acne, guaranteed returns"
                    values={watchedClaimsNeverSay}
                    pendingValue={neverSayDraft}
                    onPendingChange={setNeverSayDraft}
                    onAdd={() => addListItem(watchedClaimsNeverSay, neverSayDraft, setNeverSayDraft, (nextValues) => {
                      step2Form.setValue('claimsNeverSay', nextValues, {
                        shouldDirty: true,
                        shouldValidate: true,
                      });
                    })}
                    onRemove={(index) => removeListItem(watchedClaimsNeverSay, index, (nextValues) => {
                      step2Form.setValue('claimsNeverSay', nextValues, {
                        shouldDirty: true,
                        shouldValidate: true,
                      });
                    })}
                    error={getArrayFieldError(step2Form.formState.errors.claimsNeverSay)}
                  />

                  <TagInputField
                    fieldKey="disclaimersAlwaysShow"
                    label="Lines you always show"
                    helper="Disclaimers your copy must carry, word for word. They are printed on every landing page."
                    placeholder="e.g. Results vary by person"
                    values={watchedDisclaimersAlwaysShow}
                    pendingValue={alwaysShowDraft}
                    onPendingChange={setAlwaysShowDraft}
                    onAdd={() => addListItem(watchedDisclaimersAlwaysShow, alwaysShowDraft, setAlwaysShowDraft, (nextValues) => {
                      step2Form.setValue('disclaimersAlwaysShow', nextValues, {
                        shouldDirty: true,
                        shouldValidate: true,
                      });
                    })}
                    onRemove={(index) => removeListItem(watchedDisclaimersAlwaysShow, index, (nextValues) => {
                      step2Form.setValue('disclaimersAlwaysShow', nextValues, {
                        shouldDirty: true,
                        shouldValidate: true,
                      });
                    })}
                    error={getArrayFieldError(step2Form.formState.errors.disclaimersAlwaysShow)}
                  />

                  <div className="space-y-2" data-testid={wizardFieldTestId('claimsWithProof')}>
                    <FieldLabel
                      label="Claims you make only with proof"
                      helper="Each claim with the proof you can show for it - a study, a certificate, a test report. A claim with no proof named is not used."
                    />
                    {claimWithProofFields.map((field, index) => (
                      <div key={field.id} className="grid gap-2 md:grid-cols-[1fr_1fr_auto]">
                        <Input
                          data-testid={wizardFieldTestId(`claimsWithProof.${index}.claim`)}
                          className={wizardInputClassName}
                          placeholder="e.g. Clinically tested"
                          {...step2Form.register(`claimsWithProof.${index}.claim`)}
                        />
                        <Input
                          data-testid={wizardFieldTestId(`claimsWithProof.${index}.proof`)}
                          className={wizardInputClassName}
                          placeholder="e.g. Lab report, 2024, 120 children"
                          {...step2Form.register(`claimsWithProof.${index}.proof`)}
                        />
                        <Button type="button" variant="ghost" onClick={() => removeClaimWithProof(index)}>
                          Remove
                        </Button>
                        {step2Form.formState.errors.claimsWithProof?.[index]?.claim?.message ||
                        step2Form.formState.errors.claimsWithProof?.[index]?.proof?.message ? (
                          <p className="text-xs text-destructive md:col-span-3">
                            {step2Form.formState.errors.claimsWithProof?.[index]?.claim?.message ||
                              step2Form.formState.errors.claimsWithProof?.[index]?.proof?.message}
                          </p>
                        ) : null}
                      </div>
                    ))}
                    <Button
                      type="button"
                      variant="outline"
                      data-testid={wizardFieldTestId('claimsWithProof.add')}
                      onClick={() => appendClaimWithProof({ claim: '', proof: '' })}
                    >
                      Add a claim with its proof
                    </Button>
                  </div>
                </WizardSectionCard>

                <SubtleNote>
                  Channels and digital footprint fields are captured in Step 4 to match the backend step contract.
                </SubtleNote>

                </form>
              ) : null}

                {step === 3 ? (
              <form
                id="campaign-wizard-step-3"
                data-testid="campaign-wizard-step-3"
                onSubmit={async (event) => {
                  event.preventDefault();
                  if (isDismissClosingRef.current) {
                    return;
                  }

                  const valid = await step3Form.trigger([
                    'primaryTargetSegment',
                    'targetPersona',
                    'targetAudience',
                    'audienceSegments',
                    'painPoints',
                    'desiredOutcome',
                    'decisionProcess',
                    'buyerRoles',
                  ]);

                  if (!valid) {
                    setErrorMessage('Fix the highlighted audience fields before continuing.');
                    return;
                  }

                  const step2AudienceModel = step2Form.getValues('audienceModel');
                  const step2BusinessModel = step2Form.getValues('businessModel');
                  const nextValues = step3Form.getValues();
                  const normalizedAudienceSegments = normalizeListItems(nextValues.audienceSegments);
                  const normalizedBuyerRoles = normalizeListItems(nextValues.buyerRoles);
                  const audienceSegmentsAreRequired = isAudienceSegmentsRequired(step2AudienceModel);
                  const buyerRolesAreRequired = isBuyerRolesRequired({
                    businessModel: step2BusinessModel,
                    audienceModel: step2AudienceModel,
                    decisionProcess: nextValues.decisionProcess ?? '',
                    sellsTo: step2Form.getValues('sellsTo'),
                  });

                  if (audienceSegmentsAreRequired && normalizedAudienceSegments.length === 0) {
                    step3Form.setError('audienceSegments', {
                      type: 'manual',
                      message: 'Add at least one audience segment for the selected audience model.',
                    });
                    setErrorMessage('Audience segments are required for this audience model.');
                    return;
                  }

                  if (buyerRolesAreRequired && normalizedBuyerRoles.length === 0) {
                    step3Form.setError('buyerRoles', {
                      type: 'manual',
                      message: 'Add at least one buyer role for this buying context.',
                    });
                    setErrorMessage('Buyer roles are required for this buying context.');
                    return;
                  }

                  step3SnapshotRef.current = {
                    ...nextValues,
                  };
                  setErrorMessage(null);
                  setSuccessMessage(null);

                  if (!activeCampaignId) {
                    setErrorMessage('Campaign not found.');
                    return;
                  }

                  try {
                    await saveAudienceStepMutation.mutateAsync(nextValues);
                  } catch {
                    // Errors are handled in mutation onError to keep UI stable.
                  }
                }}
                onKeyDown={moveToNextWizardField}
                className="space-y-5"
              >
                <WizardSectionCard
                  eyebrow="Audience"
                  title="Describe who this campaign should reach"
                  description="Capture the persona, audience cues, pain points, and the outcome that should shape the messaging."
                >
                  <div className="space-y-2">
                    <FieldLabel label="Primary target segment" required />
                    <Input
                      data-testid={wizardFieldTestId('primaryTargetSegment')}
                      className={wizardInputClassName}
                      placeholder="e.g. Founder-led service businesses in the US"
                      {...step3Form.register('primaryTargetSegment')}
                    />
                    <FieldMeta error={step3Form.formState.errors.primaryTargetSegment?.message} />
                  </div>

                  <InlineDivider />

                  <div className="space-y-2">
                    <FieldLabel label="Target persona" required />
                    <Textarea
                      data-testid={wizardFieldTestId('targetPersona')}
                      placeholder="e.g. Founders of small D2C brands who need repeatable growth without building a large team"
                      {...step3Form.register('targetPersona')}
                      className={wizardTextareaClassName}
                    />
                    <FieldMeta error={step3Form.formState.errors.targetPersona?.message} />
                  </div>

                  <InlineDivider />

                  <div className="space-y-2">
                    <div className="space-y-2">
                      <FieldLabel label="Broader target audience" />
                      <Textarea
                        data-testid={wizardFieldTestId('targetAudience')}
                        placeholder="Optional broader audience description beyond the core persona"
                        {...step3Form.register('targetAudience')}
                        className={wizardTextareaClassName}
                      />
                      <FieldMeta error={step3Form.formState.errors.targetAudience?.message} />
                    </div>

                  </div>

                  <InlineDivider />

                  <TagInputField
                    fieldKey="audienceSegments"
                    label="Audience segments"
                    helper={audienceSegmentsRequired ? 'Required for selected audience model.' : 'Optional segments under the primary target.'}
                    required={audienceSegmentsRequired}
                    footnote={audienceSegmentsRequired ? 'Add at least one segment. Press Enter or click Add.' : 'Press Enter or click Add after each segment'}
                    placeholder="e.g. Founder-led agencies, boutique consultancies"
                    values={watchedAudienceSegments}
                    pendingValue={audienceSegmentDraft}
                    onPendingChange={setAudienceSegmentDraft}
                    onAdd={() => addListItem(watchedAudienceSegments, audienceSegmentDraft, setAudienceSegmentDraft, (nextValues) => {
                      step3Form.setValue('audienceSegments', nextValues, {
                        shouldDirty: true,
                        shouldValidate: true,
                      });
                    })}
                    onRemove={(index) => removeListItem(watchedAudienceSegments, index, (nextValues) => {
                      step3Form.setValue('audienceSegments', nextValues, {
                        shouldDirty: true,
                        shouldValidate: true,
                      });
                    })}
                    error={getArrayFieldError(step3Form.formState.errors.audienceSegments)}
                  />

                  <InlineDivider />

                  <div className="space-y-2">
                    <FieldLabel label="Desired outcome" required />
                    <Textarea
                      data-testid={wizardFieldTestId('desiredOutcome')}
                      placeholder="e.g. Generate more qualified consult calls from people ready to buy this month"
                      {...step3Form.register('desiredOutcome')}
                      className={wizardTextareaClassName}
                    />
                    <FieldMeta error={step3Form.formState.errors.desiredOutcome?.message} />
                  </div>

                  <InlineDivider />

                  <div className="space-y-2">
                    <FieldLabel label="Decision process" required />
                    <Textarea
                      data-testid={wizardFieldTestId('decisionProcess')}
                      placeholder="e.g. Founder decides after one consult call, with finance sign-off before payment."
                      {...step3Form.register('decisionProcess')}
                      className={wizardTextareaClassName}
                    />
                    <FieldMeta error={step3Form.formState.errors.decisionProcess?.message} />
                  </div>

                  <InlineDivider />

                  <TagInputField
                    fieldKey="painPoints"
                    label="Pain points"
                    helper="Add at least one customer frustration or need."
                    required
                    footnote="Press Enter or click Add after each pain point"
                    placeholder="e.g. Wants fast delivery without paying premium shipping"
                    values={watchedPainPoints}
                    pendingValue={painPointDraft}
                    onPendingChange={setPainPointDraft}
                    onAdd={() => addListItem(watchedPainPoints, painPointDraft, setPainPointDraft, (nextValues) => {
                      step3Form.setValue('painPoints', nextValues, {
                        shouldDirty: true,
                        shouldValidate: true,
                      });
                    })}
                    onRemove={(index) => removeListItem(watchedPainPoints, index, (nextValues) => {
                      step3Form.setValue('painPoints', nextValues, {
                        shouldDirty: true,
                        shouldValidate: true,
                      });
                    })}
                    error={getArrayFieldError(step3Form.formState.errors.painPoints)}
                  />

                  {asksConsumerQuestions ? (
                  <>
                  <InlineDivider />

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2 sm:col-span-2">
                      <FieldLabel label="How old are your buyers?" helper="Pick every age group that buys." />
                      <Controller
                        name="ageRanges"
                        control={step3Form.control}
                        render={({ field }) => (
                          <ChipToggleGroup
                            testId={wizardFieldTestId('ageRanges')}
                            options={ageRangeOptions}
                            value={field.value ?? []}
                            onChange={field.onChange}
                          />
                        )}
                      />
                      {asksChildrenAudience ? (
                        <div
                          className="space-y-2 rounded-lg border border-amber-500/40 p-3"
                          data-testid="wizard-children-audience"
                        >
                          <p className="text-sm text-foreground/90">
                            You picked Under 18. Marketing aimed at children is checked more carefully, and the plan
                            runs those checks only if it knows. Is this business aimed at under-18s?
                          </p>
                          <div className="flex flex-wrap gap-2">
                            <Button
                              type="button"
                              size="sm"
                              variant={watchedChildrenAudience === 'yes' ? 'default' : 'outline'}
                              data-testid="wizard-children-audience-yes"
                              onClick={() => step3Form.setValue('childrenAudience', 'yes', { shouldDirty: true })}
                            >
                              Yes, it is aimed at under-18s
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              data-testid="wizard-children-audience-no"
                              onClick={() => {
                                step3Form.setValue(
                                  'ageRanges',
                                  (step3Form.getValues('ageRanges') ?? []).filter((age) => age !== 'under_18'),
                                  { shouldDirty: true },
                                );
                                step3Form.setValue('childrenAudience', '', { shouldDirty: true });
                              }}
                            >
                              No, take Under 18 out of the age groups
                            </Button>
                          </div>
                          <SubtleNote>
                            {watchedChildrenAudience === 'yes'
                              ? 'Noted: the plan treats this as an audience of children.'
                              : 'If you leave this, a reviewer will ask before research starts.'}
                          </SubtleNote>
                        </div>
                      ) : null}
                    </div>
                    <div className="space-y-2">
                      <FieldLabel label="Who buys more?" />
                      <Controller
                        name="genderSkew"
                        control={step3Form.control}
                        render={({ field }) => (
                          <OptionSelect
                            testId={wizardFieldTestId('genderSkew')}
                            className={wizardInputClassName}
                            placeholder="Select"
                            options={genderSkewOptions}
                            value={field.value}
                            onChange={field.onChange}
                          />
                        )}
                      />
                    </div>
                  </div>
                  </>
                  ) : null}

                  <InlineDivider />

                  <TagInputField
                    fieldKey="buyingTriggers"
                    label="What makes them buy now?"
                    helper="Moments that tip a buyer: a season, payday, a festival, a life event."
                    footnote="Press Enter or click Add after each one"
                    placeholder="e.g. Wedding season, payday, new job"
                    values={watchedBuyingTriggers}
                    pendingValue={buyingTriggerDraft}
                    onPendingChange={setBuyingTriggerDraft}
                    onAdd={() => addListItem(watchedBuyingTriggers, buyingTriggerDraft, setBuyingTriggerDraft, (nextValues) => {
                      step3Form.setValue('buyingTriggers', nextValues, { shouldDirty: true, shouldValidate: true });
                    })}
                    onRemove={(index) => removeListItem(watchedBuyingTriggers, index, (nextValues) => {
                      step3Form.setValue('buyingTriggers', nextValues, { shouldDirty: true, shouldValidate: true });
                    })}
                    error={getArrayFieldError(step3Form.formState.errors.buyingTriggers)}
                  />

                  {asksBusinessBuyerQuestions ? (
                  <>
                  <InlineDivider />

                  <TagInputField
                    fieldKey="buyerRoles"
                    label="Buyer roles"
                    helper={buyerRolesRequired ? 'Required for this buying context.' : 'Optional stakeholders involved in buying decisions.'}
                    required={buyerRolesRequired}
                    footnote={buyerRolesRequired ? 'Add at least one role. Press Enter or click Add.' : 'Press Enter or click Add after each role'}
                    placeholder="e.g. Founder, COO, Finance Manager"
                    values={watchedBuyerRoles}
                    pendingValue={buyerRoleDraft}
                    onPendingChange={setBuyerRoleDraft}
                    onAdd={() => addListItem(watchedBuyerRoles, buyerRoleDraft, setBuyerRoleDraft, (nextValues) => {
                      step3Form.setValue('buyerRoles', nextValues, {
                        shouldDirty: true,
                        shouldValidate: true,
                      });
                    })}
                    onRemove={(index) => removeListItem(watchedBuyerRoles, index, (nextValues) => {
                      step3Form.setValue('buyerRoles', nextValues, {
                        shouldDirty: true,
                        shouldValidate: true,
                      });
                    })}
                    error={getArrayFieldError(step3Form.formState.errors.buyerRoles)}
                  />
                  </>
                  ) : null}
                </WizardSectionCard>

                </form>
              ) : null}

                {step === 4 ? (
              <form
                id="campaign-wizard-step-4"
                data-testid="campaign-wizard-step-4"
                onSubmit={async (event) => {
                  event.preventDefault();
                  if (isDismissClosingRef.current) {
                    return;
                  }
                  const valid = await step2Form.trigger([
                    'salesChannels',
                    'primaryConversionPath',
                    'socialHandles',
                    'digitalPresenceLinks',
                    'trustSignals',
                  ]);
                  if (!valid) {
                    setErrorMessage('Fix Step 4 issues before continuing.');
                    return;
                  }
                  // v3: no conversion path is assumed; the client picks one.
                  if (!step2Form.getValues('primaryConversionPath')) {
                    step2Form.setError('primaryConversionPath', {
                      type: 'manual',
                      message: 'Choose what a customer does to become a customer.',
                    });
                    setErrorMessage('Choose what a customer does to become your customer.');
                    return;
                  }
                  if ((step2Form.getValues('salesChannels') ?? []).length === 0) {
                    step2Form.setError('salesChannels', {
                      type: 'manual',
                      message: 'Add at least one sales channel.',
                    });
                    setErrorMessage('At least one sales channel is required.');
                    return;
                  }
                  const selectedPrimaryConversionPath = normalizeString(step2Form.getValues('primaryConversionPath') as string | undefined);
                  if (!selectedPrimaryConversionPath) {
                    step2Form.setError('primaryConversionPath', {
                      type: 'manual',
                      message: 'Choose what a customer does to become your customer.',
                    });
                    setErrorMessage('Choose what a customer does to become your customer.');
                    return;
                  }
                  // V3-451: where the path leaves it open, the client says
                  // how the customer does it.
                  if (
                    CONTACT_METHOD_PATHS.has(selectedPrimaryConversionPath) &&
                    (step2Form.getValues('contactMethods') ?? []).length === 0
                  ) {
                    step2Form.setError('contactMethods', {
                      type: 'manual',
                      message: 'Pick every way customers do it.',
                    });
                    setErrorMessage('Choose how customers do it.');
                    return;
                  }
                  // V3-674: a "Retail store" row from before the split says
                  // whether it is the business's own shop or shops that stock it.
                  const unsplitIndex = (step2Form.getValues('salesChannels') ?? []).findIndex(
                    (row) => row.channel === UNSPLIT_RETAIL_CHANNEL,
                  );
                  if (unsplitIndex >= 0) {
                    step2Form.setError(`salesChannels.${unsplitIndex}.channel`, {
                      type: 'manual',
                      message: 'Say whether this is your own shop or shops that stock you.',
                    });
                    setErrorMessage('"Retail store" is now two choices: say which one it is.');
                    return;
                  }
                  // V3-687: asked only when the channels do not settle it.
                  if (asksSellsVia && !normalizeString(step2Form.getValues('sellsVia'))) {
                    step2Form.setError('sellsVia', { type: 'manual', message: 'Choose how you mainly sell.' });
                    setErrorMessage('Choose how you mainly sell.');
                    return;
                  }
                  // V3-672: the route questions the listed channels raise.
                  const asked = routeQuestionAsks(step2Form.getValues('salesChannels'), salesChannelOptions);
                  const routeAnswers = routeQuestionsFor(step2Form.getValues('salesChannels'), salesChannelOptions, {
                    websiteTakesOrders: step2Form.getValues('websiteTakesOrders'),
                    chatClose: step2Form.getValues('chatClose'),
                    planChannels: step2Form.getValues('planChannels'),
                  });
                  const missingRouteAnswers: Array<['websiteTakesOrders' | 'chatClose' | 'planChannels', string]> = [];
                  if (asked.websiteTakesOrders && !routeAnswers.websiteTakesOrders) {
                    missingRouteAnswers.push(['websiteTakesOrders', 'Say whether your website takes orders.']);
                  }
                  if (asked.chatClose && !routeAnswers.chatClose) {
                    missingRouteAnswers.push(['chatClose', 'Say whether buyers finish ordering or paying in chat.']);
                  }
                  if (asked.planChannels && (routeAnswers.planChannels ?? []).length === 0) {
                    missingRouteAnswers.push(['planChannels', 'Pick the channels this plan should cover.']);
                  }
                  if (missingRouteAnswers.length > 0) {
                    for (const [field, message] of missingRouteAnswers) {
                      step2Form.setError(field, { type: 'manual', message });
                    }
                    setErrorMessage(missingRouteAnswers[0][1]);
                    return;
                  }
                  setErrorMessage(null);
                  setSuccessMessage(null);
                  try {
                    await saveStep4Mutation.mutateAsync(step2Form.getValues());
                  } catch {
                    // Errors are handled in mutation onError to keep UI stable.
                  }
                }}
                onKeyDown={moveToNextWizardField}
                className="space-y-5"
              >
                <WizardSectionCard
                  eyebrow="Distribution"
                  title="Confirm channels and presence signals"
                  description="This step maps directly to the backend channels step and saves sales-channel ranking plus digital footprint inputs."
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <FieldLabel label="Ranked sales channels" required />
                      <Button
                        data-testid="campaign-wizard-add-salesChannel"
                        type="button"
                        variant="outline"
                        size="sm"
                        className="rounded-xl border-border/80 bg-card/95"
                        onClick={() => appendSalesChannel({ channel: 'own_website', rank: salesChannelFields.length + 1, customName: '' })}
                      >
                        <Plus className="mr-2 h-4 w-4" />
                        Add channel
                      </Button>
                    </div>
                    {/* V3-684: what the rank and the share mean, in view rather than in a tooltip. */}
                    <SubtleNote>
                      Rank 1 is the channel that brings the most sales today. Add each channel&rsquo;s share of sales if
                      you know it, and leave the share blank if you don&rsquo;t.
                    </SubtleNote>
                    <FieldMeta error={getSalesChannelsErrorMessage(step2Form.formState.errors.salesChannels)} />

                    {salesChannelFields.length ? (
                      salesChannelFields.map((field, index) => {
                        const selectedChannel = watchedSalesChannels[index]?.channel;
                        const showCustomName = selectedChannel === 'other';

                        return (
                          <div key={field.id} className="grid items-center gap-2 rounded-xl border border-border/80 bg-muted/60 p-4 lg:grid-cols-[minmax(0,1.7fr)_96px_46px]">
                            <Controller
                              name={`salesChannels.${index}.channel`}
                              control={step2Form.control}
                              render={({ field: controllerField }) => (
                                <Select
                                  onValueChange={(value) => {
                                    controllerField.onChange(value);
                                    if (value !== 'other') {
                                      step2Form.setValue(`salesChannels.${index}.customName`, '', {
                                        shouldDirty: true,
                                        shouldValidate: true,
                                      });
                                    }
                                  }}
                                  value={controllerField.value}
                                >
                                  <SelectTrigger data-testid={wizardFieldTestId(`salesChannels.${index}.channel`)} className={cn(wizardRowControlClassName, 'px-4 text-[15px] text-foreground')}>
                                    <SelectValue placeholder="Select channel" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {salesChannelOptions.map((option) => (
                                      <SelectItem key={option.value} value={option.value}>
                                        {option.label}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              )}
                            />

                            <Input
                              data-testid={wizardFieldTestId(`salesChannels.${index}.rank`)}
                              className={cn(wizardRowControlClassName, 'px-4 text-[15px] text-foreground text-center [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none')}
                              type="number"
                              min={1}
                              placeholder="Rank"
                              {...step2Form.register(`salesChannels.${index}.rank`, {
                                valueAsNumber: true,
                                setValueAs: (value) => (value === '' ? undefined : Number(value)),
                              })}
                            />

                            <Button type="button" variant="outline" size="icon" className={cn(wizardRowControlClassName, 'w-[46px] shrink-0')} onClick={() => removeSalesChannel(index)}>
                              <X className="h-4 w-4" />
                            </Button>

                            {selectedChannel === UNSPLIT_RETAIL_CHANNEL ? (
                              <div
                                className="space-y-2 rounded-lg border border-amber-500/40 p-3 lg:col-span-3"
                                data-testid={wizardFieldTestId(`salesChannels.${index}.unsplitRetail`)}
                              >
                                <p className="text-sm text-foreground/90">
                                  You chose &ldquo;Retail store&rdquo; before it became two choices. Which is it?
                                </p>
                                <div className="flex flex-wrap gap-2">
                                  {unsplitRetailChoices.map((choice) => (
                                    <Button
                                      key={choice.value}
                                      type="button"
                                      variant="outline"
                                      size="sm"
                                      onClick={() =>
                                        step2Form.setValue(`salesChannels.${index}.channel`, choice.value, {
                                          shouldDirty: true,
                                          shouldValidate: true,
                                        })
                                      }
                                    >
                                      {choice.label}
                                    </Button>
                                  ))}
                                </div>
                              </div>
                            ) : null}

                            {showCustomName ? (
                              <div className="lg:col-span-2">
                                <Input data-testid={wizardFieldTestId(`salesChannels.${index}.customName`)} className={wizardInputClassName} placeholder="Custom channel name" {...step2Form.register(`salesChannels.${index}.customName`)} />
                              </div>
                            ) : null}

                            <div className="lg:col-span-3 max-w-[280px]">
                              <Controller
                                name={`salesChannels.${index}.salesShare`}
                                control={step2Form.control}
                                render={({ field: shareField }) => (
                                  <OptionSelect
                                    testId={wizardFieldTestId(`salesChannels.${index}.salesShare`)}
                                    className={wizardInputClassName}
                                    placeholder="Share of sales (optional)"
                                    options={salesShareOptions}
                                    value={shareField.value}
                                    onChange={shareField.onChange}
                                  />
                                )}
                              />
                            </div>

                            <div className="lg:col-span-3">
                              <FieldMeta
                                error={
                                  step2Form.formState.errors.salesChannels?.[index]?.channel?.message ||
                                  step2Form.formState.errors.salesChannels?.[index]?.rank?.message ||
                                  step2Form.formState.errors.salesChannels?.[index]?.customName?.message
                                }
                              />
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <EmptyActionButton onClick={() => appendSalesChannel({ channel: 'own_website', rank: 1, customName: '' })}>
                        <Plus className="mr-2 h-4 w-4" />
                        Add channel
                      </EmptyActionButton>
                    )}
                    {asksSellsVia ? (
                      <div className="space-y-2">
                        <FieldLabel
                          label="How do you mainly sell?"
                          required
                          helper="Your channels above do not settle it, so tell us where most sales happen."
                        />
                        <Controller
                          name="sellsVia"
                          control={step2Form.control}
                          render={({ field }) => (
                            <OptionSelect
                              testId={wizardFieldTestId('sellsVia')}
                              className={wizardInputClassName}
                              placeholder="Choose one"
                              options={sellsViaOptions}
                              value={field.value}
                              onChange={field.onChange}
                            />
                          )}
                        />
                        <FieldMeta error={step2Form.formState.errors.sellsVia?.message} />
                      </div>
                    ) : null}
                    {salesShareTotal > 100 ? (
                      <p className="text-sm text-amber-700 dark:text-amber-400" role="status" data-testid="wizard-sales-share-warning">
                        These shares add up to more than 100%. Rough is fine, but check they make sense together.
                      </p>
                    ) : null}
                  </div>

                  <InlineDivider />

                  <div className="space-y-2">
                    <FieldLabel label="What does a customer do to become your customer?" required />
                    <Controller
                      name="primaryConversionPath"
                      control={step2Form.control}
                      render={({ field }) => (
                        <Select onValueChange={field.onChange} value={field.value || undefined}>
                          <SelectTrigger data-testid={wizardFieldTestId('primaryConversionPath')} className={wizardInputClassName}>
                            <SelectValue placeholder="Choose one" />
                          </SelectTrigger>
                          <SelectContent>
                            {primaryConversionPathOptions.map((option) => (
                              <SelectItem key={option.value} value={option.value}>
                                {option.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    />
                    {/* V3-684: the hint, not the answer just chosen again. */}
                    <SubtleNote>The moment someone becomes a customer. How they do it comes next.</SubtleNote>
                    <FieldMeta error={step2Form.formState.errors.primaryConversionPath?.message} />
                  </div>

                  {asksHowCustomersDoIt ? (
                    <div className="space-y-2">
                      <FieldLabel
                        label="How do they do it?"
                        required
                        helper="Pick every way customers do it. What to track and what each page needs follow from it."
                      />
                      <Controller
                        name="contactMethods"
                        control={step2Form.control}
                        render={({ field }) => (
                          <ChipToggleGroup
                            testId={wizardFieldTestId('contactMethods')}
                            options={contactMethodOptions}
                            value={field.value ?? []}
                            onChange={(value) => {
                              field.onChange(value);
                              step2Form.clearErrors('contactMethods');
                            }}
                          />
                        )}
                      />
                      <FieldMeta error={step2Form.formState.errors.contactMethods?.message} />
                    </div>
                  ) : null}

                  {routeAsks.websiteTakesOrders ? (
                    <div className="space-y-2">
                      <FieldLabel
                        label="Does your website take orders?"
                        required
                        helper="Can customers order and pay on it, or does it only give information?"
                      />
                      <Controller
                        name="websiteTakesOrders"
                        control={step2Form.control}
                        render={({ field }) => (
                          <OptionSelect
                            testId={wizardFieldTestId('websiteTakesOrders')}
                            className={wizardInputClassName}
                            placeholder="Select"
                            options={websiteTakesOrdersOptions}
                            value={field.value}
                            onChange={(value) => {
                              field.onChange(value);
                              step2Form.clearErrors('websiteTakesOrders');
                            }}
                          />
                        )}
                      />
                      <FieldMeta error={step2Form.formState.errors.websiteTakesOrders?.message} />
                    </div>
                  ) : null}

                  {routeAsks.chatClose ? (
                    <div className="space-y-2">
                      <FieldLabel
                        label="Do buyers finish ordering or paying in chat?"
                        required
                        helper="On WhatsApp or Instagram messages, instead of checking out on your site. A number only for questions is a no."
                      />
                      <Controller
                        name="chatClose"
                        control={step2Form.control}
                        render={({ field }) => (
                          <OptionSelect
                            testId={wizardFieldTestId('chatClose')}
                            className={wizardInputClassName}
                            placeholder="Select"
                            options={chatCloseOptions}
                            value={field.value}
                            onChange={(value) => {
                              field.onChange(value);
                              step2Form.clearErrors('chatClose');
                            }}
                          />
                        )}
                      />
                      <FieldMeta error={step2Form.formState.errors.chatClose?.message} />
                    </div>
                  ) : null}

                  {routeAsks.planChannels ? (
                    <div className="space-y-2">
                      <FieldLabel
                        label="Which channels should this plan cover?"
                        required
                        helper="Pick the ones you want us to plan. The others are named in the plan as outside it."
                      />
                      <Controller
                        name="planChannels"
                        control={step2Form.control}
                        render={({ field }) => (
                          <ChipToggleGroup
                            testId={wizardFieldTestId('planChannels')}
                            options={planChannelOptions}
                            value={(field.value ?? []).filter((channel) => routeAsks.listed.includes(channel))}
                            onChange={(value) => {
                              field.onChange(value);
                              step2Form.clearErrors('planChannels');
                            }}
                          />
                        )}
                      />
                      <FieldMeta error={step2Form.formState.errors.planChannels?.message} />
                    </div>
                  ) : null}

                  <InlineDivider />

                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <FieldLabel label="Social handles" />
                        <p className="text-xs leading-5 text-foreground/75">Add active profile handles if relevant.</p>
                      </div>
                      <Button
                        data-testid="campaign-wizard-add-socialHandle"
                        type="button"
                        variant="outline"
                        size="sm"
                        className="rounded-xl border-border/80 bg-card/95"
                        onClick={() => appendSocialHandle({ platform: 'instagram', handle: '' })}
                      >
                        <Plus className="mr-2 h-4 w-4" />
                        Add handle
                      </Button>
                    </div>

                    {socialHandleFields.length ? (
                      socialHandleFields.map((field, index) => (
                        <div key={field.id} className="grid gap-3 rounded-xl border border-border/80 bg-muted/60 p-3 lg:grid-cols-[180px_minmax(0,1fr)_auto]">
                          <Controller
                            name={`socialHandles.${index}.platform`}
                            control={step2Form.control}
                            render={({ field: controllerField }) => (
                              <Select onValueChange={controllerField.onChange} value={controllerField.value}>
                                <SelectTrigger data-testid={wizardFieldTestId(`socialHandles.${index}.platform`)} className={wizardInputClassName}>
                                  <SelectValue placeholder="Platform" />
                                </SelectTrigger>
                                <SelectContent>
                                  {socialPlatformOptions.map((option) => (
                                    <SelectItem key={option.value} value={option.value}>
                                      {option.label}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            )}
                          />

                          <Input data-testid={wizardFieldTestId(`socialHandles.${index}.handle`)} className={wizardInputClassName} placeholder="@yourbrand or channel name" {...step2Form.register(`socialHandles.${index}.handle`)} />

                          <Button type="button" variant="outline" size="icon" className="h-11 w-11 rounded-xl border-border/80 bg-card/95" onClick={() => removeSocialHandle(index)}>
                            <X className="h-4 w-4" />
                          </Button>

                          <FieldMeta
                            error={
                              step2Form.formState.errors.socialHandles?.[index]?.platform?.message ||
                              step2Form.formState.errors.socialHandles?.[index]?.handle?.message
                            }
                          />
                        </div>
                      ))
                    ) : (
                      <SubtleNote>No social handles added.</SubtleNote>
                    )}
                  </div>

                  <InlineDivider />

                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <FieldLabel label="Digital presence links" />
                        <p className="text-xs leading-5 text-foreground/75">Add URLs for marketplaces, profiles, or listings.</p>
                      </div>
                      <Button
                        data-testid="campaign-wizard-add-digitalPresenceLink"
                        type="button"
                        variant="outline"
                        size="sm"
                        className="rounded-xl border-border/80 bg-card/95"
                        onClick={() => appendDigitalPresence({ type: 'other', url: '', label: '' })}
                      >
                        <Plus className="mr-2 h-4 w-4" />
                        Add link
                      </Button>
                    </div>

                    {digitalPresenceFields.length ? (
                      digitalPresenceFields.map((field, index) => (
                        <div key={field.id} className="grid gap-3 rounded-xl border border-border/80 bg-muted/60 p-3 lg:grid-cols-[180px_minmax(0,1fr)]">
                          <Controller
                            name={`digitalPresenceLinks.${index}.type`}
                            control={step2Form.control}
                            render={({ field: controllerField }) => (
                              <Select onValueChange={controllerField.onChange} value={controllerField.value}>
                                <SelectTrigger data-testid={wizardFieldTestId(`digitalPresenceLinks.${index}.type`)} className={wizardInputClassName}>
                                  <SelectValue placeholder="Type" />
                                </SelectTrigger>
                                <SelectContent>
                                  {presenceLinkTypeOptions.map((option) => (
                                    <SelectItem key={option.value} value={option.value}>
                                      {option.label}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            )}
                          />

                          <Input data-testid={wizardFieldTestId(`digitalPresenceLinks.${index}.url`)} className={wizardInputClassName} placeholder="https://example.com/profile" {...step2Form.register(`digitalPresenceLinks.${index}.url`)} />
                          <div className="grid gap-3 lg:col-span-2 lg:grid-cols-[minmax(0,1fr)_auto]">
                            <Input data-testid={wizardFieldTestId(`digitalPresenceLinks.${index}.label`)} className={wizardInputClassName} placeholder="Optional label" {...step2Form.register(`digitalPresenceLinks.${index}.label`)} />
                            <Button type="button" variant="outline" size="icon" className="h-11 w-11 rounded-xl border-border/80 bg-card/95" onClick={() => removeDigitalPresence(index)}>
                              <X className="h-4 w-4" />
                            </Button>
                          </div>

                          <FieldMeta
                            error={
                              step2Form.formState.errors.digitalPresenceLinks?.[index]?.type?.message ||
                              step2Form.formState.errors.digitalPresenceLinks?.[index]?.url?.message ||
                              step2Form.formState.errors.digitalPresenceLinks?.[index]?.label?.message
                            }
                          />
                        </div>
                      ))
                    ) : (
                      <SubtleNote>No digital links added.</SubtleNote>
                    )}
                  </div>

                  <InlineDivider />

                  <TagInputField
                    fieldKey="trustSignals"
                    label="Trust signals"
                    helper="Add credibility signals customers can verify."
                    placeholder="e.g. 4.9-star Google rating, ISO certified, featured in Economic Times"
                    values={watchedTrustSignals}
                    pendingValue={trustSignalDraft}
                    onPendingChange={setTrustSignalDraft}
                    onAdd={() => addListItem(watchedTrustSignals, trustSignalDraft, setTrustSignalDraft, (nextValues) => {
                      step2Form.setValue('trustSignals', nextValues, {
                        shouldDirty: true,
                        shouldValidate: true,
                      });
                    })}
                    onRemove={(index) => removeListItem(watchedTrustSignals, index, (nextValues) => {
                      step2Form.setValue('trustSignals', nextValues, {
                        shouldDirty: true,
                        shouldValidate: true,
                      });
                    })}
                    error={getArrayFieldError(step2Form.formState.errors.trustSignals)}
                  />

                  {watchedTrustSignals.length === 0 ? (
                    <CheckSummaryCard
                      id="trust-signals-none-yet"
                      checked={step2Form.watch('trustSignalsNoneYet') === true}
                      onCheckedChange={(next) =>
                        step2Form.setValue('trustSignalsNoneYet', next, { shouldDirty: true, shouldValidate: true })
                      }
                      label="None yet - we don't have reviews, ratings, press, certifications or awards to point to"
                    />
                  ) : null}

                  <TrustSignalProductsField
                    signals={watchedTrustSignals}
                    products={watchedProductOrService}
                    value={normalizeTrustSignalProducts(
                      step2Form.watch('trustSignalProducts'),
                      watchedTrustSignals,
                      watchedProductOrService,
                    )}
                    onChange={(next) =>
                      step2Form.setValue('trustSignalProducts', next, { shouldDirty: true, shouldValidate: true })
                    }
                  />

                  <InlineDivider />

                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-2">
                      <FieldLabel label="Monthly website traffic" />
                      <Controller
                        name="monthlyWebsiteTraffic"
                        control={step3Form.control}
                        render={({ field }) => (
                          <Select onValueChange={(value) => field.onChange(value === OPTIONAL_SELECT_VALUE ? '' : value)} value={field.value || ''}>
                            <SelectTrigger data-testid={wizardFieldTestId('monthlyWebsiteTraffic')} className={wizardInputClassName}>
                              <SelectValue placeholder="Select traffic" />
                            </SelectTrigger>
                            <SelectContent>
                              {monthlyWebsiteTrafficOptions.map((option) => (
                                <SelectItem key={option.value} value={option.value}>
                                  {option.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      />
                      <FieldMeta error={step3Form.formState.errors.monthlyWebsiteTraffic?.message} />
                    </div>

                    <div className="space-y-2">
                      <FieldLabel label="Email list size" />
                      <Controller
                        name="emailListSize"
                        control={step3Form.control}
                        render={({ field }) => (
                          <Select onValueChange={(value) => field.onChange(value === OPTIONAL_SELECT_VALUE ? '' : value)} value={field.value || ''}>
                            <SelectTrigger data-testid={wizardFieldTestId('emailListSize')} className={wizardInputClassName}>
                              <SelectValue placeholder="Select size" />
                            </SelectTrigger>
                            <SelectContent>
                              {emailListSizeOptions.map((option) => (
                                <SelectItem key={option.value} value={option.value}>
                                  {option.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      />
                      <FieldMeta error={step3Form.formState.errors.emailListSize?.message} />
                    </div>
                    <div className="space-y-2">
                      <FieldLabel label="WhatsApp list size" helper="Customers who agreed to receive your WhatsApp messages." />
                      <Controller
                        name="whatsappListSize"
                        control={step3Form.control}
                        render={({ field }) => (
                          <OptionSelect
                            testId={wizardFieldTestId('whatsappListSize')}
                            className={wizardInputClassName}
                            placeholder="Select"
                            options={whatsappListSizeOptions}
                            value={field.value}
                            onChange={field.onChange}
                          />
                        )}
                      />
                    </div>
                    <div className="space-y-2">
                      <FieldLabel label="Texting list size" helper="Customers who agreed to receive your texts." />
                      <Controller
                        name="smsListSize"
                        control={step3Form.control}
                        render={({ field }) => (
                          <OptionSelect
                            testId={wizardFieldTestId('smsListSize')}
                            className={wizardInputClassName}
                            placeholder="Select"
                            options={smsListSizeOptions}
                            value={field.value}
                            onChange={field.onChange}
                          />
                        )}
                      />
                    </div>
                    <div className="space-y-2">
                      <FieldLabel label="Community size" helper="Members of a community you run (a group, forum or server)." />
                      <Controller
                        name="communitySize"
                        control={step3Form.control}
                        render={({ field }) => (
                          <OptionSelect
                            testId={wizardFieldTestId('communitySize')}
                            className={wizardInputClassName}
                            placeholder="Select"
                            options={communitySizeOptions}
                            value={field.value}
                            onChange={field.onChange}
                          />
                        )}
                      />
                    </div>
                    {asksListConsent ? (
                      <>
                    {asksEmailConsent ? (
                    <div className="space-y-2">
                      <FieldLabel label="Email list: agreed to marketing?" helper="Where you sell, a list can be messaged only when its members agreed." />
                      <Controller
                        name="emailListConsent"
                        control={step3Form.control}
                        render={({ field }) => (
                          <OptionSelect
                            testId={wizardFieldTestId('emailListConsent')}
                            className={wizardInputClassName}
                            placeholder="Select"
                            options={listConsentOptions}
                            value={field.value}
                            onChange={field.onChange}
                          />
                        )}
                      />
                    </div>
                    ) : null}
                    {asksSmsConsent ? (
                    <div className="space-y-2">
                      <FieldLabel label="Texting list: agreed to marketing?" helper="Answer if you have a texting list." />
                      <Controller
                        name="smsListConsent"
                        control={step3Form.control}
                        render={({ field }) => (
                          <OptionSelect
                            testId={wizardFieldTestId('smsListConsent')}
                            className={wizardInputClassName}
                            placeholder="Select"
                            options={listConsentOptions}
                            value={field.value}
                            onChange={field.onChange}
                          />
                        )}
                      />
                    </div>
                    ) : null}
                    {asksWhatsappConsent ? (
                    <div className="space-y-2">
                      <FieldLabel label="WhatsApp list: agreed to marketing?" helper="Answer if you have a WhatsApp list." />
                      <Controller
                        name="whatsappListConsent"
                        control={step3Form.control}
                        render={({ field }) => (
                          <OptionSelect
                            testId={wizardFieldTestId('whatsappListConsent')}
                            className={wizardInputClassName}
                            placeholder="Select"
                            options={listConsentOptions}
                            value={field.value}
                            onChange={field.onChange}
                          />
                        )}
                      />
                    </div>
                    ) : null}
                      </>
                    ) : null}
                  </div>

                  <div className="space-y-2">
                    <FieldLabel
                      label="What do you already have running?"
                      helper="We build on these rather than recommend them from scratch."
                    />
                    <Controller
                      name="existingAssets"
                      control={step3Form.control}
                      render={({ field }) => (
                        <ChipToggleGroup
                          testId={wizardFieldTestId('existingAssets')}
                          options={existingAssetOptions}
                          exclusiveValue="none"
                          value={field.value ?? []}
                          onChange={field.onChange}
                        />
                      )}
                    />
                  </div>

                  <div className="mt-4 flex items-start justify-between gap-4 rounded-xl border border-border/80 bg-muted/60 p-4">
                    <div className="space-y-1">
                      <p className="text-sm font-medium text-foreground/90">Google Analytics connected</p>
                      <p className="text-xs leading-5 text-foreground/75">Turn this on only if analytics is already set up.</p>
                    </div>
                    <Controller
                      name="googleAnalyticsConnected"
                      control={step3Form.control}
                      render={({ field }) => (
                        <Select
                          onValueChange={(value) => field.onChange(fromGoogleAnalyticsSelectValue(value))}
                          value={toGoogleAnalyticsSelectValue(field.value)}
                        >
                          <SelectTrigger data-testid={wizardFieldTestId('googleAnalyticsConnected')} className="h-11 min-w-[190px] rounded-xl border-border/80 bg-card/95 text-sm text-foreground">
                            <SelectValue placeholder="Select status" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="true">Connected</SelectItem>
                            <SelectItem value="false">Not connected</SelectItem>
                            <SelectItem value="unknown">{"Don't know"}</SelectItem>
                          </SelectContent>
                        </Select>
                      )}
                    />
                  </div>

                  <div className="mt-4 flex items-start justify-between gap-4 rounded-xl border border-border/80 bg-muted/60 p-4">
                    <div className="space-y-1">
                      <p className="text-sm font-medium text-foreground/90">Closed sales sent back to your ad platforms</p>
                      <p className="text-xs leading-5 text-foreground/75">
                        If your sales close after an enquiry or a booking: do you send the ones that became sales back to
                        Google or Meta (an offline-conversion upload or a CRM link)? It decides whether ads can bid on sales
                        or only on enquiries.
                      </p>
                    </div>
                    <Controller
                      name="closedSalesSentToAdPlatforms"
                      control={step3Form.control}
                      render={({ field }) => (
                        <Select
                          onValueChange={(value) => field.onChange(fromGoogleAnalyticsSelectValue(value))}
                          value={toGoogleAnalyticsSelectValue(field.value)}
                        >
                          <SelectTrigger data-testid={wizardFieldTestId('closedSalesSentToAdPlatforms')} className="h-11 min-w-[190px] rounded-xl border-border/80 bg-card/95 text-sm text-foreground">
                            <SelectValue placeholder="Select" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="true">Yes</SelectItem>
                            <SelectItem value="false">No</SelectItem>
                            <SelectItem value="unknown">{"Don't know"}</SelectItem>
                          </SelectContent>
                        </Select>
                      )}
                    />
                  </div>
                </WizardSectionCard>
              </form>
            ) : null}

                {step === 5 ? (
              <form
                id="campaign-wizard-step-5"
                data-testid="campaign-wizard-step-5"
                onSubmit={step3Form.handleSubmit(
                  async (data) => {
                    if (isDismissClosingRef.current) {
                      return;
                    }
                    // Asked by the form, optional on the backend so a draft
                    // begun before these questions still commits. Checked
                    // here rather than in step3Schema, which also runs on
                    // step 6.
                    // Asked on the paths that end in a conversation, and
                    // required there by the backend too.
                    if (isLeadGenerationPath && !data.salesCapacity?.trim()) {
                      step3Form.setError('salesCapacity', {
                        type: 'manual',
                        message: 'Say how many leads your team can handle.',
                      });
                      setErrorMessage('Answer the highlighted questions before continuing.');
                      return;
                    }
                    const goalsAnswers = goalsStepAnswersSchema.safeParse(data);
                    if (!goalsAnswers.success) {
                      for (const issue of goalsAnswers.error.issues) {
                        step3Form.setError(issue.path[0] as keyof Step3FormData, {
                          type: 'manual',
                          message: issue.message,
                        });
                      }
                      setSuccessMessage(null);
                      setErrorMessage('Answer the highlighted questions before continuing.');
                      return;
                    }
                    setErrorMessage(null);
                    setSuccessMessage(null);
                    try {
                      await saveStep5Mutation.mutateAsync(data);
                    } catch {
                      // Errors are handled in mutation onError to keep UI stable.
                    }
                  },
                  handleStep4Invalid,
                )}
                onKeyDown={moveToNextWizardField}
                className="space-y-5"
              >
                <WizardSectionCard
                  eyebrow="Goals"
                  title="Define the goal and operating guardrails"
                  description="Set the business objective, practical constraints, and context the strategy should respect."
                >
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <FieldLabel
                        label="Total monthly marketing budget"
                        helper="Everything you spend on marketing each month, ads included. 0 is fine."
                        required
                      />
                      <Controller
                        name="monthlyMarketingBudget"
                        control={step3Form.control}
                        render={({ field }) => (
                          <MoneyInput
                            testId={wizardFieldTestId('monthlyMarketingBudget')}
                            className={wizardInputClassName}
                            currency={campaignCurrency}
                            placeholder="e.g. 50000"
                            value={field.value ?? ''}
                            onChange={field.onChange}
                            onBlur={field.onBlur}
                            invalid={Boolean(step3Form.formState.errors.monthlyMarketingBudget)}
                          />
                        )}
                      />
                      <FieldMeta error={step3Form.formState.errors.monthlyMarketingBudget?.message} />
                    </div>

                    <div className="space-y-2">
                      <FieldLabel label="Primary goal" required />
                      <Controller
                        name="primaryGoal"
                        control={step3Form.control}
                        render={({ field }) => (
                          <Select onValueChange={field.onChange} value={field.value}>
                            <SelectTrigger data-testid={wizardFieldTestId('primaryGoal')} className={wizardInputClassName}>
                              <SelectValue placeholder="Select goal" />
                            </SelectTrigger>
                            <SelectContent>
                              {primaryGoalOptions.map((option) => (
                                <SelectItem key={option.value} value={option.value}>
                                  {option.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      />
                      <FieldMeta error={step3Form.formState.errors.primaryGoal?.message} />
                    </div>
                  </div>

                  <div className="max-w-full space-y-2 sm:max-w-[calc(50%-0.5rem)]">
                    <FieldLabel label="Who handles marketing?" required />
                    <Controller
                      name="marketingHandler"
                      control={step3Form.control}
                      render={({ field }) => (
                        <Select onValueChange={field.onChange} value={field.value}>
                          <SelectTrigger data-testid={wizardFieldTestId('marketingHandler')} className={wizardInputClassName}>
                            <SelectValue placeholder="Select owner" />
                          </SelectTrigger>
                          <SelectContent>
                            {marketingHandlerOptions.map((option) => (
                              <SelectItem key={option.value} value={option.value}>
                                {option.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    />
                    <FieldMeta error={step3Form.formState.errors.marketingHandler?.message} />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <FieldLabel
                        label="Of which, paid ads"
                        helper="How much of that budget goes to ads."
                        required
                      />
                      <Controller
                        name="paidAdsShare"
                        control={step3Form.control}
                        render={({ field }) => (
                          <Select onValueChange={field.onChange} value={field.value || undefined}>
                            <SelectTrigger data-testid={wizardFieldTestId('paidAdsShare')} className={wizardInputClassName}>
                              <SelectValue placeholder="Select share" />
                            </SelectTrigger>
                            <SelectContent>
                              {paidAdsShareOptions.map((option) => (
                                <SelectItem key={option.value} value={option.value}>
                                  {option.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      />
                      <FieldMeta error={step3Form.formState.errors.paidAdsShare?.message} />
                    </div>

                    <div className="space-y-2">
                      <FieldLabel label="Content capacity" required />
                      <Controller
                        name="contentCapacity"
                        control={step3Form.control}
                        render={({ field }) => (
                          <Select onValueChange={field.onChange} value={field.value}>
                            <SelectTrigger data-testid={wizardFieldTestId('contentCapacity')} className={wizardInputClassName}>
                              <SelectValue placeholder="Select capacity" />
                            </SelectTrigger>
                            <SelectContent>
                              {contentCapacityOptions.map((option) => (
                                <SelectItem key={option.value} value={option.value}>
                                  {option.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      />
                      <FieldMeta error={step3Form.formState.errors.contentCapacity?.message} />
                    </div>

                    <div className="space-y-2">
                      <FieldLabel label="How many hours a week can you or your team give marketing?" required />
                      <Controller
                        name="marketingHoursPerWeek"
                        control={step3Form.control}
                        render={({ field }) => (
                          <Select onValueChange={field.onChange} value={field.value ?? ''}>
                            <SelectTrigger data-testid={wizardFieldTestId('marketingHoursPerWeek')} className={wizardInputClassName}>
                              <SelectValue placeholder="Select hours" />
                            </SelectTrigger>
                            <SelectContent>
                              {marketingHoursPerWeekOptions.map((option) => (
                                <SelectItem key={option.value} value={option.value}>
                                  {option.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      />
                      <FieldMeta error={step3Form.formState.errors.marketingHoursPerWeek?.message} />
                    </div>

                    <div className="space-y-3 sm:col-span-2">
                      <div className="space-y-1">
                        <FieldLabel label="What can your team make in-house?" helper="Pick everything that applies." required />
                        <FieldMeta error={getArrayFieldError(step3Form.formState.errors.creativeCapabilities)} />
                      </div>
                      <Controller
                        name="creativeCapabilities"
                        control={step3Form.control}
                        render={({ field }) => {
                          const selectedCapabilities = field.value ?? [];
                          return (
                            <div className="grid gap-2 sm:grid-cols-3">
                              {creativeCapabilityOptions.map((option) => {
                                const selected = selectedCapabilities.includes(option.value);
                                return (
                                  <button
                                    key={option.value}
                                    type="button"
                                    data-testid={`${wizardFieldTestId('creativeCapabilities')}-${option.value}`}
                                    aria-pressed={selected}
                                    onClick={() => field.onChange(toggleCreativeCapability(selectedCapabilities, option.value))}
                                    className={cn(
                                      'flex items-center gap-3 rounded-xl border px-3 py-2 text-left text-sm transition',
                                      'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/35',
                                      selected
                                        ? 'border-white/55 bg-white/10 text-foreground'
                                        : 'border-border/70 bg-card/95 text-foreground/85 hover:border-white/45',
                                    )}
                                  >
                                    <span
                                      aria-hidden
                                      className={cn(
                                        'flex h-4 w-4 items-center justify-center rounded border',
                                        selected
                                          ? 'border-primary bg-primary text-primary-foreground'
                                          : 'border-border/80 bg-transparent',
                                      )}
                                    >
                                      {selected ? <Check className="h-3 w-3" /> : null}
                                    </span>
                                    <span>{option.label}</span>
                                  </button>
                                );
                              })}
                            </div>
                          );
                        }}
                      />
                    </div>

                    <div className="space-y-2 sm:col-span-2">
                      <FieldLabel label="When is your business busiest?" helper="Pick every peak season, or None." />
                      <Controller
                        name="peakSeasons"
                        control={step3Form.control}
                        render={({ field }) => (
                          <ChipToggleGroup
                            testId={wizardFieldTestId('peakSeasons')}
                            options={marketList?.peakSeasons ?? []}
                            exclusiveValue="none"
                            value={field.value ?? []}
                            onChange={field.onChange}
                          />
                        )}
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <TagInputField
                        fieldKey="currentOffers"
                        label="Offers and promotions running now"
                        helper="Discounts, bundles, trials, subscription deals - including ones only on WhatsApp."
                        footnote="Press Enter or click Add after each one"
                        placeholder="e.g. 10% off the first order"
                        values={watchedCurrentOffers}
                        pendingValue={currentOfferDraft}
                        onPendingChange={setCurrentOfferDraft}
                        onAdd={() => addListItem(watchedCurrentOffers, currentOfferDraft, setCurrentOfferDraft, (nextValues) => {
                          step3Form.setValue('currentOffers', nextValues, { shouldDirty: true, shouldValidate: true });
                        })}
                        onRemove={(index) => removeListItem(watchedCurrentOffers, index, (nextValues) => {
                          step3Form.setValue('currentOffers', nextValues, { shouldDirty: true, shouldValidate: true });
                        })}
                        error={getArrayFieldError(step3Form.formState.errors.currentOffers)}
                      />
                    </div>

                    {isLeadGenerationPath ? (
                    <div className="space-y-2">
                      <FieldLabel label="Sales capacity" helper="How many leads your team can handle." required />
                      <Input
                        data-testid={wizardFieldTestId('salesCapacity')}
                        className={wizardInputClassName}
                        placeholder="e.g. 2 SDRs + founder call support"
                        {...step3Form.register('salesCapacity')}
                      />
                      <FieldMeta error={step3Form.formState.errors.salesCapacity?.message} />
                    </div>
                    ) : null}

                    <div className="space-y-2">
                      <FieldLabel label="Known competitor status" required />
                      <Controller
                        name="knownCompetitorStatus"
                        control={step3Form.control}
                        render={({ field }) => (
                          <Select onValueChange={field.onChange} value={field.value}>
                            <SelectTrigger data-testid={wizardFieldTestId('knownCompetitorStatus')} className={wizardInputClassName}>
                              <SelectValue placeholder="Select status" />
                            </SelectTrigger>
                            <SelectContent>
                              {knownCompetitorStatusOptions.map((option) => (
                                <SelectItem key={option.value} value={option.value}>
                                  {option.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      />
                      <FieldMeta error={step3Form.formState.errors.knownCompetitorStatus?.message} />
                    </div>
                  </div>

                  <InlineDivider />

                  <TagInputField
                    fieldKey="constraints"
                    label="Constraints"
                    helper="Limits the strategy should respect: team size, timeline, stock, budget rules."
                    footnote="Press Enter or click Add after each constraint"
                    placeholder="e.g. Small team, limited stock, weekends only"
                    values={watchedConstraints}
                    pendingValue={constraintDraft}
                    onPendingChange={setConstraintDraft}
                    onAdd={() => addListItem(watchedConstraints, constraintDraft, setConstraintDraft, (nextValues) => {
                      step3Form.setValue('constraints', nextValues, {
                        shouldDirty: true,
                        shouldValidate: true,
                      });
                    })}
                    onRemove={(index) => removeListItem(watchedConstraints, index, (nextValues) => {
                      step3Form.setValue('constraints', nextValues, {
                        shouldDirty: true,
                        shouldValidate: true,
                      });
                    })}
                    error={getArrayFieldError(step3Form.formState.errors.constraints)}
                  />

                  <InlineDivider />

                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <FieldLabel label="Current marketing activity" />
                        <p className="text-xs leading-5 text-foreground/75">Add channels that are currently active, paused, or discontinued.</p>
                      </div>
                      <Button
                        data-testid="campaign-wizard-add-currentMarketingActivity"
                        type="button"
                        variant="outline"
                        size="sm"
                        className="rounded-xl border-border/80 bg-card/95"
                        onClick={() =>
                          appendCurrentMarketingActivity({
                            channel: '',
                            channelId: '',
                            status: '',
                            workingAssessment: '',
                            evidence: '',
                            monthlySpend: '',
                            monthlySpendAmount: '',
                            timeRunning: '',
                            reasonStopped: '',
                            shareOfSpend: '',
                          })
                        }
                      >
                        <Plus className="mr-2 h-4 w-4" />
                        Add activity
                      </Button>
                    </div>

                    {shareOfSpendTotal > 100 ? (
                      <p className="text-sm text-amber-700 dark:text-amber-400" role="status" data-testid="wizard-share-of-spend-warning">
                        These shares of spend add up to more than 100%. Rough is fine, but check they make sense together.
                      </p>
                    ) : null}

                    {currentMarketingActivityFields.length ? (
                      currentMarketingActivityFields.map((field, index) => (
                        <div key={field.id} className="space-y-3 rounded-xl border border-border/80 bg-muted/60 p-3">
                          <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_180px_180px_auto]">
                            {currentMarketingActivityChannelOptions.length ? (
                              <div className="space-y-2">
                                <Controller
                                  name={`currentMarketingActivity.${index}.channelId`}
                                  control={step3Form.control}
                                  render={({ field: controllerField }) => (
                                    <Select
                                      // A channel saved before the list read as typed: shown as "Other".
                                      value={
                                        controllerField.value ||
                                        (step3Form.getValues(`currentMarketingActivity.${index}.channel`) ? 'other' : '')
                                      }
                                      onValueChange={(value) => {
                                        controllerField.onChange(value);
                                        const option = currentMarketingActivityChannelOptions.find(
                                          (entry) => entry.value === value,
                                        );
                                        step3Form.setValue(
                                          `currentMarketingActivity.${index}.channel`,
                                          value === 'other' ? '' : (option?.label ?? ''),
                                          { shouldDirty: true },
                                        );
                                      }}
                                    >
                                      <SelectTrigger
                                        data-testid={wizardFieldTestId(`currentMarketingActivity.${index}.channelId`)}
                                        className={wizardInputClassName}
                                      >
                                        <SelectValue placeholder="Choose the channel" />
                                      </SelectTrigger>
                                      <SelectContent>
                                        {currentMarketingActivityChannelOptions.map((option) => (
                                          <SelectItem key={option.value} value={option.value}>
                                            {option.label}
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  )}
                                />
                                {(currentMarketingActivityValues?.[index]?.channelId ||
                                  (currentMarketingActivityValues?.[index]?.channel ? 'other' : '')) === 'other' ? (
                                  <Input
                                    data-testid={wizardFieldTestId(`currentMarketingActivity.${index}.channel`)}
                                    className={wizardInputClassName}
                                    placeholder="Name the channel"
                                    {...step3Form.register(`currentMarketingActivity.${index}.channel`)}
                                  />
                                ) : (
                                  // The listed channel's name, kept registered so the row holds it.
                                  <input type="hidden" {...step3Form.register(`currentMarketingActivity.${index}.channel`)} />
                                )}
                              </div>
                            ) : (
                              <Input
                                data-testid={wizardFieldTestId(`currentMarketingActivity.${index}.channel`)}
                                className={wizardInputClassName}
                                placeholder="Channel (e.g. Google Ads, SEO, Instagram)"
                                {...step3Form.register(`currentMarketingActivity.${index}.channel`)}
                              />
                            )}
                            <Controller
                              name={`currentMarketingActivity.${index}.status`}
                              control={step3Form.control}
                              render={({ field: controllerField }) => (
                                <Select onValueChange={controllerField.onChange} value={controllerField.value}>
                                  <SelectTrigger data-testid={wizardFieldTestId(`currentMarketingActivity.${index}.status`)} className={wizardInputClassName}>
                                    <SelectValue placeholder="Status" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {currentMarketingActivityStatusOptions.map((option) => (
                                      <SelectItem key={option.value} value={option.value}>
                                        {option.label}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              )}
                            />
                            <Controller
                              name={`currentMarketingActivity.${index}.workingAssessment`}
                              control={step3Form.control}
                              render={({ field: controllerField }) => (
                                <Select
                                  onValueChange={(value) =>
                                    controllerField.onChange(value === OPTIONAL_SELECT_VALUE ? '' : value)
                                  }
                                  value={controllerField.value || ''}
                                >
                                  <SelectTrigger data-testid={wizardFieldTestId(`currentMarketingActivity.${index}.workingAssessment`)} className={wizardInputClassName}>
                                    <SelectValue placeholder="Assessment" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {currentMarketingActivityAssessmentOptions.map((option) => (
                                      <SelectItem key={option.value} value={option.value}>
                                        {option.label}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              )}
                            />
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              className="h-11 w-11 rounded-xl border-border/80 bg-card/95"
                              onClick={() => removeCurrentMarketingActivity(index)}
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          </div>

                          <Textarea
                            data-testid={wizardFieldTestId(`currentMarketingActivity.${index}.evidence`)}
                            placeholder="Evidence (optional): what performance signal supports this status?"
                            {...step3Form.register(`currentMarketingActivity.${index}.evidence`)}
                            className={wizardTextareaClassName}
                          />

                          <div className="grid gap-3 lg:grid-cols-3">
                            <Controller
                              name={`currentMarketingActivity.${index}.monthlySpendAmount`}
                              control={step3Form.control}
                              render={({ field }) => (
                                <MoneyInput
                                  testId={wizardFieldTestId(`currentMarketingActivity.${index}.monthlySpendAmount`)}
                                  className={wizardInputClassName}
                                  currency={campaignCurrency}
                                  placeholder="Monthly spend (optional)"
                                  value={field.value ?? ''}
                                  onChange={field.onChange}
                                  onBlur={field.onBlur}
                                />
                              )}
                            />
                            <Input
                              data-testid={wizardFieldTestId(`currentMarketingActivity.${index}.timeRunning`)}
                              className={wizardInputClassName}
                              placeholder="Time running (optional)"
                              {...step3Form.register(`currentMarketingActivity.${index}.timeRunning`)}
                            />
                            <Input
                              data-testid={wizardFieldTestId(`currentMarketingActivity.${index}.reasonStopped`)}
                              className={wizardInputClassName}
                              placeholder="Reason stopped (optional)"
                              {...step3Form.register(`currentMarketingActivity.${index}.reasonStopped`)}
                            />
                            <Controller
                              name={`currentMarketingActivity.${index}.shareOfSpend`}
                              control={step3Form.control}
                              render={({ field: shareField }) => (
                                <OptionSelect
                                  testId={wizardFieldTestId(`currentMarketingActivity.${index}.shareOfSpend`)}
                                  className={wizardInputClassName}
                                  placeholder="Share of spend (optional)"
                                  options={shareOfSpendOptions}
                                  value={shareField.value}
                                  onChange={shareField.onChange}
                                />
                              )}
                            />
                          </div>

                          <FieldMeta
                            error={
                              step3Form.formState.errors.currentMarketingActivity?.[index]?.channel?.message ||
                              step3Form.formState.errors.currentMarketingActivity?.[index]?.status?.message ||
                              step3Form.formState.errors.currentMarketingActivity?.[index]?.workingAssessment?.message ||
                              step3Form.formState.errors.currentMarketingActivity?.[index]?.evidence?.message ||
                              step3Form.formState.errors.currentMarketingActivity?.[index]?.monthlySpendAmount?.message ||
                              step3Form.formState.errors.currentMarketingActivity?.[index]?.timeRunning?.message ||
                              step3Form.formState.errors.currentMarketingActivity?.[index]?.reasonStopped?.message
                            }
                          />
                        </div>
                      ))
                    ) : (
                      <SubtleNote>No activity records added.</SubtleNote>
                    )}
                  </div>

                  <InlineDivider />

                  <div className="space-y-2">
                    <FieldLabel label="What&apos;s working?" />
                    <Textarea
                      data-testid={wizardFieldTestId('whatsWorking')}
                      placeholder="Optional context about what already brings interest, leads, or sales"
                      {...step3Form.register('whatsWorking')}
                      className={wizardTextareaClassName}
                    />
                    <FieldMeta error={step3Form.formState.errors.whatsWorking?.message} />
                  </div>

                  <InlineDivider />

                  <div className="space-y-2">
                    <FieldLabel label="Biggest frustration" />
                    <Textarea
                      data-testid={wizardFieldTestId('biggestFrustration')}
                      placeholder="Optional note about the biggest blocker in marketing or growth"
                      {...step3Form.register('biggestFrustration')}
                      className={wizardTextareaClassName}
                    />
                    <FieldMeta error={step3Form.formState.errors.biggestFrustration?.message} />
                  </div>

                  <InlineDivider />

                  <div className="space-y-2">
                    <FieldLabel label="Past marketing" />
                    <Textarea
                      data-testid={wizardFieldTestId('pastMarketing')}
                      placeholder="Optional summary of past experiments, channels, and outcomes"
                      {...step3Form.register('pastMarketing')}
                      className={wizardTextareaClassName}
                    />
                    <FieldMeta error={step3Form.formState.errors.pastMarketing?.message} />
                  </div>

                  <InlineDivider />

                  <TagInputField
                    fieldKey="knownCompetitors"
                    label="Known competitors"
                    helper="Add one competitor at a time."
                    footnote="Press Enter or click Add after each competitor"
                    placeholder={competitorPlaceholder}
                    values={watchedCompetitors}
                    pendingValue={competitorDraft}
                    onPendingChange={setCompetitorDraft}
                    onAdd={() => addListItem(watchedCompetitors, competitorDraft, setCompetitorDraft, (nextValues) => {
                      step3Form.setValue('knownCompetitors', nextValues, {
                        shouldDirty: true,
                        shouldValidate: true,
                      });
                    })}
                    onRemove={(index) => removeListItem(watchedCompetitors, index, (nextValues) => {
                      step3Form.setValue('knownCompetitors', nextValues, {
                        shouldDirty: true,
                        shouldValidate: true,
                      });
                    })}
                    required={watchedKnownCompetitorStatus === 'provided'}
                    error={getArrayFieldError(step3Form.formState.errors.knownCompetitors)}
                  />

                  <InlineDivider />

                  <TagInputField
                    fieldKey="channelsToAvoid"
                    label="Channels to avoid"
                    helper="Pick from the list below. Type a channel only if the list does not have it."
                    footnote="Press Enter or click Add after a typed channel"
                    placeholder="A channel the list does not have"
                    values={watchedChannelsToAvoid}
                    pendingValue={channelsToAvoidDraft}
                    onPendingChange={setChannelsToAvoidDraft}
                    onAdd={() => addListItem(watchedChannelsToAvoid, channelsToAvoidDraft, setChannelsToAvoidDraft, (nextValues) => {
                      step3Form.setValue('channelsToAvoid', nextValues, {
                        shouldDirty: true,
                        shouldValidate: true,
                      });
                    })}
                    onRemove={(index) => removeListItem(watchedChannelsToAvoid, index, (nextValues) => {
                      step3Form.setValue('channelsToAvoid', nextValues, {
                        shouldDirty: true,
                        shouldValidate: true,
                      });
                    })}
                    error={getArrayFieldError(step3Form.formState.errors.channelsToAvoid)}
                  />
                  {/* V3-675: picked from the channel catalogue the backend serves; a typed name that
                      matches no channel is held for a reviewer at intake review, never dropped. */}
                  {currentMarketingActivityChannelOptions.length ? (
                    <Select
                      key={`channelsToAvoid-${watchedChannelsToAvoid.length}`}
                      onValueChange={(value) => {
                        const option = currentMarketingActivityChannelOptions.find((entry) => entry.value === value);
                        if (option && !watchedChannelsToAvoid.includes(option.label)) {
                          step3Form.setValue('channelsToAvoid', [...watchedChannelsToAvoid, option.label], {
                            shouldDirty: true,
                            shouldValidate: true,
                          });
                        }
                      }}
                    >
                      <SelectTrigger data-testid={wizardFieldTestId('channelsToAvoid.pick')} className={wizardInputClassName}>
                        <SelectValue placeholder="Add a channel from the list" />
                      </SelectTrigger>
                      <SelectContent>
                        {currentMarketingActivityChannelOptions
                          .filter((option) => option.value !== 'other' && !watchedChannelsToAvoid.includes(option.label))
                          .map((option) => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  ) : null}

                  <InlineDivider />

                  <TagInputField
                    fieldKey="channelsStronglyPreferred"
                    label="Channels strongly preferred"
                    helper="Pick from the list below. Type a channel only if the list does not have it."
                    footnote="Press Enter or click Add after a typed channel"
                    placeholder="A channel the list does not have"
                    values={watchedChannelsStronglyPreferred}
                    pendingValue={channelsPreferredDraft}
                    onPendingChange={setChannelsPreferredDraft}
                    onAdd={() => addListItem(watchedChannelsStronglyPreferred, channelsPreferredDraft, setChannelsPreferredDraft, (nextValues) => {
                      step3Form.setValue('channelsStronglyPreferred', nextValues, {
                        shouldDirty: true,
                        shouldValidate: true,
                      });
                    })}
                    onRemove={(index) => removeListItem(watchedChannelsStronglyPreferred, index, (nextValues) => {
                      step3Form.setValue('channelsStronglyPreferred', nextValues, {
                        shouldDirty: true,
                        shouldValidate: true,
                      });
                    })}
                    error={getArrayFieldError(step3Form.formState.errors.channelsStronglyPreferred)}
                  />
                  {/* V3-675: picked from the channel catalogue the backend serves; a typed name that
                      matches no channel is held for a reviewer at intake review, never dropped. */}
                  {currentMarketingActivityChannelOptions.length ? (
                    <Select
                      key={`channelsStronglyPreferred-${watchedChannelsStronglyPreferred.length}`}
                      onValueChange={(value) => {
                        const option = currentMarketingActivityChannelOptions.find((entry) => entry.value === value);
                        if (option && !watchedChannelsStronglyPreferred.includes(option.label)) {
                          step3Form.setValue('channelsStronglyPreferred', [...watchedChannelsStronglyPreferred, option.label], {
                            shouldDirty: true,
                            shouldValidate: true,
                          });
                        }
                      }}
                    >
                      <SelectTrigger data-testid={wizardFieldTestId('channelsStronglyPreferred.pick')} className={wizardInputClassName}>
                        <SelectValue placeholder="Add a channel from the list" />
                      </SelectTrigger>
                      <SelectContent>
                        {currentMarketingActivityChannelOptions
                          .filter((option) => option.value !== 'other' && !watchedChannelsStronglyPreferred.includes(option.label))
                          .map((option) => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  ) : null}

                  <InlineDivider />

                  <div className="space-y-2">
                    <FieldLabel label="Additional context" />
                    <Textarea
                      data-testid={wizardFieldTestId('additionalContext')}
                      placeholder="Share seasonality, offline context, team constraints, or anything else that matters."
                      {...step3Form.register('additionalContext')}
                      className={wizardTextareaClassName}
                    />
                    <FieldMeta error={step3Form.formState.errors.additionalContext?.message} />
                  </div>
                </WizardSectionCard>

                </form>
              ) : null}

                {step === 6 ? (
              <form
                id="campaign-wizard-step-6"
                data-testid="campaign-wizard-step-6"
                onSubmit={step3Form.handleSubmit(async (data) => {
                  if (isDismissClosingRef.current) {
                    return;
                  }
                  // The margin band, and (below) a deal or order amount the
                  // backend derives the deal value band from. The free-text
                  // rule before them was satisfied by "not_sure", which is how
                  // the number the plan is built on arrived empty.
                  let missingBand = false;
                  if (!data.grossMarginBand) {
                    step3Form.setError('grossMarginBand', {
                      type: 'manual',
                      message: 'Select the band your gross margin falls in.',
                    });
                    missingBand = true;
                  }
                  // Asked by the form, optional on the backend - see step 5.
                  const economicsAnswers = economicsStepAnswersSchema.safeParse(data);
                  if (!economicsAnswers.success) {
                    for (const issue of economicsAnswers.error.issues) {
                      step3Form.setError(issue.path[0] as keyof Step3FormData, {
                        type: 'manual',
                        message: issue.message,
                      });
                    }
                  }
                  if (missingBand || !economicsAnswers.success) {
                    const missing = [
                      missingBand ? 'the gross margin band' : null,
                      economicsAnswers.success
                        ? null
                        : 'what a typical deal or order is worth, and how long you can wait to earn back what it costs to win a customer',
                    ].filter(Boolean);
                    setErrorMessage(`Step 6 needs ${missing.join(' and ')}.`);
                    return;
                  }
                  setErrorMessage(null);
                  setSuccessMessage(null);
                  try {
                    await saveStep6Mutation.mutateAsync(data);
                  } catch {
                    // Errors are handled in mutation onError to keep UI stable.
                  }
                })}
                onKeyDown={moveToNextWizardField}
                className="space-y-5"
              >
                <WizardSectionCard
                  eyebrow="Economics"
                  title="Add commercial context"
                  description="This step maps to backend economics inputs and helps downstream output calibration."
                >
                  <div className="grid gap-4 lg:grid-cols-2">
                    {(
                      [
                        [
                          'averageOrderValueAmount',
                          asksBookingQuestions ? 'Average booking value' : 'Average order value',
                          asksBookingQuestions ? 'What a typical booking is worth.' : 'What a typical order is worth.',
                          asksPurchaseQuestions,
                        ],
                        ['typicalDealValue', 'Typical deal value', 'What a typical closed deal is worth.', asksLeadGenerationQuestions],
                      ] as const
                    ).filter(([, , , asked]) => asked).map(([name, label, helper]) => (
                      <div key={name} className="space-y-2">
                        <FieldLabel
                          label={label}
                          helper={asksPurchaseQuestions && asksLeadGenerationQuestions ? `${helper} Give this or the other.` : helper}
                          required={!(asksPurchaseQuestions && asksLeadGenerationQuestions)}
                        />
                        <Controller
                          name={name}
                          control={step3Form.control}
                          render={({ field }) => (
                            <MoneyInput
                              testId={wizardFieldTestId(name)}
                              className={wizardInputClassName}
                              currency={campaignCurrency}
                              value={field.value ?? ''}
                              onChange={field.onChange}
                              onBlur={field.onBlur}
                              invalid={Boolean(step3Form.formState.errors[name])}
                            />
                          )}
                        />
                        <FieldMeta error={step3Form.formState.errors[name]?.message} />
                      </div>
                    ))}
                    <div className="space-y-2">
                      <FieldLabel
                        label="Gross margin percentage"
                        helper="What you keep of each sale after the cost of the goods, packaging, shipping, payment fees, marketplace fees and returns, before marketing. Margin is not markup: selling for 100 what costs 60 is a 40% margin."
                      />
                      <Input data-testid={wizardFieldTestId('grossMarginPercentage')} className={wizardInputClassName} placeholder="e.g. 42%" {...step3Form.register('grossMarginPercentage')} />
                      <FieldMeta error={step3Form.formState.errors.grossMarginPercentage?.message} />
                    </div>
                    <div className="space-y-2">
                      <FieldLabel
                        label="Roughly what gross margin do you keep on that?"
                        helper="Revenue minus what it costs you to deliver, before marketing. If you don't know, choose Don't know: we will ask for the exact figure before research starts (the percentage field above says what to take off)."
                        required
                      />
                      <Controller
                        name="grossMarginBand"
                        control={step3Form.control}
                        render={({ field }) => (
                          <Select onValueChange={field.onChange} value={field.value ?? ''}>
                            <SelectTrigger data-testid={wizardFieldTestId('grossMarginBand')} className={wizardInputClassName}>
                              <SelectValue placeholder="Select a range" />
                            </SelectTrigger>
                            <SelectContent>
                              {GROSS_MARGIN_BAND_OPTIONS.map((option) => (
                                <SelectItem key={option.value} value={option.value}>
                                  {option.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      />
                      <FieldMeta error={step3Form.formState.errors.grossMarginBand?.message} />
                    </div>
                    {asksLeadGenerationQuestions || asksBookingQuestions ? (
                    <div className="space-y-2">
                      <FieldLabel
                        label={
                          asksBookingQuestions && !asksLeadGenerationQuestions
                            ? 'Of the bookings you take, how many are kept?'
                            : 'Of the enquiries you get, how many become customers?'
                        }
                        helper={
                          asksBookingQuestions && !asksLeadGenerationQuestions
                            ? 'Kept means the customer turned up. If you do not track this yet, say so - we will model a range instead of assuming a number.'
                            : 'If you do not track this yet, say so - we will model a range instead of assuming a number.'
                        }
                      />
                      <Controller
                        name="closeRateBand"
                        control={step3Form.control}
                        render={({ field }) => (
                          <Select onValueChange={field.onChange} value={field.value ?? 'not_tracked'}>
                            <SelectTrigger data-testid={wizardFieldTestId('closeRateBand')} className={wizardInputClassName}>
                              <SelectValue placeholder="Select a range" />
                            </SelectTrigger>
                            <SelectContent>
                              {CLOSE_RATE_BAND_OPTIONS.map((option) => (
                                <SelectItem key={option.value} value={option.value}>
                                  {option.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      />
                      <FieldMeta error={step3Form.formState.errors.closeRateBand?.message} />
                    </div>
                    ) : null}
                    <div className="space-y-2">
                      <FieldLabel
                        label="How long can you wait to earn back what it costs to win a customer?"
                        required
                      />
                      <p className="text-[13px] leading-6 text-foreground/80">
                        For example, if winning a customer costs ₹1,000, how long until their orders have paid that back?
                      </p>
                      <Controller
                        name="paybackWindow"
                        control={step3Form.control}
                        render={({ field }) => (
                          <Select onValueChange={field.onChange} value={field.value ?? ''}>
                            <SelectTrigger data-testid={wizardFieldTestId('paybackWindow')} className={wizardInputClassName}>
                              <SelectValue placeholder="Select a timeframe" />
                            </SelectTrigger>
                            <SelectContent>
                              {paybackWindowOptions.map((option) => (
                                <SelectItem key={option.value} value={option.value}>
                                  {option.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      />
                      <FieldMeta error={step3Form.formState.errors.paybackWindow?.message} />
                    </div>
                    <div className="space-y-2">
                      <FieldLabel label="Monthly revenue" helper="Roughly what the business makes a month. A rough figure is fine." />
                      <Controller
                        name="monthlyRevenueAmount"
                        control={step3Form.control}
                        render={({ field }) => (
                          <MoneyInput
                            testId={wizardFieldTestId('monthlyRevenueAmount')}
                            className={wizardInputClassName}
                            currency={campaignCurrency}
                            value={field.value ?? ''}
                            onChange={field.onChange}
                            onBlur={field.onBlur}
                            invalid={Boolean(step3Form.formState.errors.monthlyRevenueAmount)}
                          />
                        )}
                      />
                      <FieldMeta error={step3Form.formState.errors.monthlyRevenueAmount?.message} />
                    </div>
                    <div className="space-y-2">
                      <FieldLabel
                        label="What does a new customer cost you today?"
                        helper="Marketing spend per new customer, if you know it. Leave it blank if not."
                      />
                      <Controller
                        name="customerAcquisitionCost"
                        control={step3Form.control}
                        render={({ field }) => (
                          <MoneyInput
                            testId={wizardFieldTestId('customerAcquisitionCost')}
                            className={wizardInputClassName}
                            currency={campaignCurrency}
                            value={field.value ?? ''}
                            onChange={field.onChange}
                            onBlur={field.onBlur}
                            invalid={Boolean(step3Form.formState.errors.customerAcquisitionCost)}
                          />
                        )}
                      />
                      <FieldMeta error={step3Form.formState.errors.customerAcquisitionCost?.message} />
                    </div>
                    {asksPurchaseQuestions ? (
                    <div className="space-y-2">
                      <FieldLabel label={asksBookingQuestions ? 'Bookings a month' : 'Monthly order volume'} />
                      <Input
                        data-testid={wizardFieldTestId('monthlyOrderVolume')}
                        className={wizardInputClassName}
                        placeholder={asksBookingQuestions ? 'e.g. 60-90 bookings a month' : 'e.g. 80-140 orders per month'}
                        {...step3Form.register('monthlyOrderVolume')}
                      />
                      <FieldMeta error={step3Form.formState.errors.monthlyOrderVolume?.message} />
                    </div>
                    ) : null}
                    <div className="space-y-2">
                      <FieldLabel label="Paying customers so far" />
                      <Input
                        data-testid={wizardFieldTestId('customersToDate')}
                        className={wizardInputClassName}
                        inputMode="numeric"
                        placeholder="e.g. 4 (0 if none yet)"
                        {...step3Form.register('customersToDate')}
                      />
                      <FieldMeta error={step3Form.formState.errors.customersToDate?.message} />
                    </div>
                    <div className="space-y-2">
                      <FieldLabel label="How did most of them find you?" />
                      <Input
                        data-testid={wizardFieldTestId('customersFoundBy')}
                        className={wizardInputClassName}
                        placeholder="e.g. friends and former colleagues, LinkedIn posts"
                        {...step3Form.register('customersFoundBy')}
                      />
                      <FieldMeta error={step3Form.formState.errors.customersFoundBy?.message} />
                    </div>
                    {effectivePreviewStep2?.lifecycleStage !== 'preLaunch' && revenueTrend12MonthsOptions.length > 0 ? (
                    <div className="space-y-2">
                      <FieldLabel label="How has your revenue changed over the last 12 months?" />
                      <Controller
                        name="revenueTrend12Months"
                        control={step3Form.control}
                        render={({ field }) => (
                          <Select onValueChange={(value) => field.onChange(value === OPTIONAL_SELECT_VALUE ? '' : value)} value={field.value || ''}>
                            <SelectTrigger data-testid={wizardFieldTestId('revenueTrend12Months')} className={wizardInputClassName}>
                              <SelectValue placeholder="Select (optional)" />
                            </SelectTrigger>
                            <SelectContent>
                              {revenueTrend12MonthsOptions.map((option) => (
                                <SelectItem key={option.value} value={option.value}>
                                  {option.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      />
                      <FieldMeta error={step3Form.formState.errors.revenueTrend12Months?.message} />
                    </div>
                    ) : null}
                    <div className="space-y-2">
                      <FieldLabel
                        label={
                          asksBookingQuestions
                            ? 'How many more bookings a month could you take on?'
                            : 'How many more orders a month could you take on?'
                        }
                      />
                      <Input
                        data-testid={wizardFieldTestId('monthlyCapacity')}
                        className={wizardInputClassName}
                        placeholder={
                          asksBookingQuestions
                            ? 'Before your calendar or staff run out - e.g. 40, or no limit'
                            : 'Before stock, delivery or people run out - e.g. 300, or no limit'
                        }
                        {...step3Form.register('monthlyCapacity')}
                      />
                      <FieldMeta error={step3Form.formState.errors.monthlyCapacity?.message} />
                    </div>
                    <div className="space-y-2">
                      <FieldLabel label="Product cost" />
                      <Input
                        data-testid={wizardFieldTestId('productCost')}
                        className={wizardInputClassName}
                        placeholder="e.g. INR 250-450 per unit"
                        {...step3Form.register('productCost')}
                      />
                      <FieldMeta error={step3Form.formState.errors.productCost?.message} />
                    </div>
                    {/* V3-679: subscription questions only for a business that offers one; a value an
                        earlier draft saved stays shown and kept. */}
                    {watchedSubscriptionOffered === 'yes' || normalizeString(step3Form.watch('monthlyOrdersPerSubscriber')) ? (
                    <div className="space-y-2">
                      <FieldLabel label="Monthly orders per subscriber" />
                      <Input data-testid={wizardFieldTestId('monthlyOrdersPerSubscriber')} className={wizardInputClassName} placeholder="e.g. 2.3" {...step3Form.register('monthlyOrdersPerSubscriber')} />
                      <FieldMeta error={step3Form.formState.errors.monthlyOrdersPerSubscriber?.message} />
                    </div>
                    ) : null}
                    {watchedSubscriptionOffered === 'yes' || normalizeString(step3Form.watch('monthlyChurnRate')) ? (
                    <div className="space-y-2">
                      <FieldLabel label="Monthly churn rate" />
                      <Input data-testid={wizardFieldTestId('monthlyChurnRate')} className={wizardInputClassName} placeholder="e.g. 4.5%" {...step3Form.register('monthlyChurnRate')} />
                      <FieldMeta error={step3Form.formState.errors.monthlyChurnRate?.message} />
                    </div>
                    ) : null}
                    <div className="space-y-2">
                      <FieldLabel label="Customer retention pattern" />
                      <Controller
                        name="avgCustomerRetention"
                        control={step3Form.control}
                        render={({ field }) => (
                          <Select onValueChange={(value) => field.onChange(value === OPTIONAL_SELECT_VALUE ? '' : value)} value={field.value || ''}>
                            <SelectTrigger data-testid={wizardFieldTestId('avgCustomerRetention')} className={wizardInputClassName}>
                              <SelectValue placeholder="Select pattern" />
                            </SelectTrigger>
                            <SelectContent>
                              {avgCustomerRetentionOptions.map((option) => (
                                <SelectItem key={option.value} value={option.value}>
                                  {option.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      />
                      <FieldMeta error={step3Form.formState.errors.avgCustomerRetention?.message} />
                    </div>
                    <div className="space-y-2">
                      <FieldLabel label="Do customers subscribe?" helper="A plan they pay for every month or year." />
                      <Controller
                        name="subscriptionOffered"
                        control={step3Form.control}
                        render={({ field }) => (
                          <OptionSelect
                            testId={wizardFieldTestId('subscriptionOffered')}
                            className={wizardInputClassName}
                            placeholder="Select"
                            options={[
                              { value: 'yes', label: 'Yes' },
                              { value: 'no', label: 'No' },
                            ]}
                            value={field.value}
                            onChange={field.onChange}
                          />
                        )}
                      />
                    </div>
                    {watchedSubscriptionOffered === 'yes' ? (
                    <div className="space-y-2">
                      <FieldLabel label="How many months does a subscriber stay?" helper="A typical subscriber, in whole months." />
                      <Input
                        data-testid={wizardFieldTestId('subscriberMonths')}
                        className={wizardInputClassName}
                        inputMode="numeric"
                        placeholder="e.g. 8"
                        {...step3Form.register('subscriberMonths')}
                      />
                      <FieldMeta error={step3Form.formState.errors.subscriberMonths?.message} />
                    </div>
                    ) : null}
                    {watchedSubscriptionOffered === 'yes' ? (
                    <div className="space-y-2">
                      <FieldLabel
                        label="Is the subscription your main way of selling?"
                        helper="Or an add-on, like subscribe-and-save beside one-off orders."
                      />
                      <Controller
                        name="subscriptionMode"
                        control={step3Form.control}
                        render={({ field }) => (
                          <OptionSelect
                            testId={wizardFieldTestId('subscriptionMode')}
                            className={wizardInputClassName}
                            placeholder="Select"
                            options={subscriptionModeOptions}
                            value={field.value}
                            onChange={field.onChange}
                          />
                        )}
                      />
                    </div>
                    ) : null}
                    <div className="space-y-2">
                      <FieldLabel label="Repeat purchase frequency" />
                      <Controller
                        name="repeatPurchaseFrequency"
                        control={step3Form.control}
                        render={({ field }) => (
                          <Select onValueChange={(value) => field.onChange(value === OPTIONAL_SELECT_VALUE ? '' : value)} value={field.value || ''}>
                            <SelectTrigger data-testid={wizardFieldTestId('repeatPurchaseFrequency')} className={wizardInputClassName}>
                              <SelectValue placeholder="Select frequency" />
                            </SelectTrigger>
                            <SelectContent>
                              {repeatPurchaseFrequencyOptions.map((option) => (
                                <SelectItem key={option.value} value={option.value}>
                                  {option.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      />
                      <FieldMeta error={step3Form.formState.errors.repeatPurchaseFrequency?.message} />
                    </div>
                    {asksLeadGenerationQuestions || asksBookingQuestions ? (
                    <div className="space-y-2">
                      <FieldLabel
                        label={
                          asksBookingQuestions && !asksLeadGenerationQuestions
                            ? 'Time from first contact to the appointment'
                            : 'Sales cycle length'
                        }
                      />
                      <Input
                        data-testid={wizardFieldTestId('salesCycleLength')}
                        className={wizardInputClassName}
                        placeholder={asksBookingQuestions && !asksLeadGenerationQuestions ? 'e.g. 3 days' : 'e.g. 14 days'}
                        {...step3Form.register('salesCycleLength')}
                      />
                      <FieldMeta error={step3Form.formState.errors.salesCycleLength?.message} />
                    </div>
                    ) : null}
                  </div>
                </WizardSectionCard>
              </form>
            ) : null}

                {step === 7 ? (
              <div data-testid="campaign-wizard-step-7" className="space-y-5">
                {previewLoading ? (
                  <div className="space-y-4">
                    <ReviewLoadingCard />
                    <ReviewLoadingCard />
                  </div>
                ) : uiPreviewMode || preview ? (
                  <>
                    <ReviewSectionStack>
                      <ReviewSection
                        title="Focus"
                        description="Campaign framing, what is being marketed, source type, and target market."
                        filledLabel={`${classificationFilledCount}/10 filled`}
                        onEdit={() => openPreviewSectionEditor(1, 'focus')}
                        confirmationId="wizard-confirm-focus"
                        confirmationLabel="I confirm this focus setup is accurate"
                        checked={confirmFocus}
                        onCheckedChange={setConfirmFocus}
                      >
                        <ReviewGrid>
                          <SummaryField label="Campaign title" value={effectivePreviewStep1?.title || campaign?.name || preview?.campaign?.title} />
                          <SummaryField label="Marketing target" value={optionLabels.label('marketingTargetType', effectivePreviewStep1?.marketingTargetType)} />
                          <SummaryField label="Focus name" value={effectivePreviewStep1?.focusName} />
                          <SummaryField label="Source type" value={optionLabels.label('sourceType', effectivePreviewStep1?.sourceType)} />
                          <SummaryField label="Source URL" value={effectivePreviewStep1?.primaryUrl || null} />
                          <SummaryField label="Country" value={targetMarketOptions.find((option) => option.value === toWizardCountryCode(effectivePreviewStep1?.targetMarkets?.[0], targetMarketOptions))?.label ?? formatStringList(effectivePreviewStep1?.targetMarkets)} />
                          <SummaryField label="Marketing target location" value={formatMarketScope(effectivePreviewStep1?.marketScope || campaign?.marketScope || null)} />
                          <SummaryField label="Cities or states" value={formatStringList(effectivePreviewStep1?.operationalLocations)} />
                        </ReviewGrid>
                      </ReviewSection>

                      <ReviewSection
                        title="Business"
                        description="Business identity and offer details used for strategy generation."
                        filledLabel={`${businessFilledCount}/13 filled`}
                        onEdit={() => openPreviewSectionEditor(2, 'business')}
                        confirmationId="wizard-confirm-business"
                        confirmationLabel="I confirm this business setup is accurate"
                        checked={confirmBusiness}
                        onCheckedChange={setConfirmBusiness}
                      >
                        <ReviewGrid>
                          <SummaryField label="Business name" value={effectivePreviewStep2?.businessName} />
                          <SummaryField
                            label="Industry category"
                            value={
                              effectivePreviewStep2?.industryCategory
                                ? optionLabels.label('industryCategory', effectivePreviewStep2.industryCategory)
                                : formatBusinessType(effectivePreviewStep2?.businessType || campaign?.businessType || null)
                            }
                          />
                          <SummaryField
                            label="Who you sell to"
                            value={optionLabels.label('sellsTo', effectivePreviewStep2?.sellsTo)}
                          />
                          <SummaryField
                            label="What you mainly sell"
                            value={optionLabels.label('offerType', effectivePreviewStep2?.offerType)}
                          />
                          <SummaryField label="Business model" value={formatBusinessModel(effectivePreviewStep2?.businessModel || campaign?.businessModel || null)} />
                          <SummaryField label="Audience model" value={optionLabels.label('audienceModel', effectivePreviewStep2?.audienceModel)} />
                          <SummaryField label="Lifecycle stage" value={optionLabels.label('lifecycleStage', effectivePreviewStep2?.lifecycleStage)} />
                          <SummaryField label="Source URL" value={effectivePreviewStep1?.primaryUrl || null} />
                          <SummaryField label="Product category" value={effectivePreviewStep2?.productCategory} />
                          <SummaryField label="Product or service" value={formatStringOrList(effectivePreviewStep2?.productOrService as string[] | string | undefined)} />
                          <SummaryField label="Price range" value={showPriceRange(effectivePreviewStep2)} />
                          <SummaryField label="Price position" value={optionLabels.label('pricePosition', previewValue(effectivePreviewStep2, 'pricePosition'))} />
                          <SummaryField label="Most wants to grow" value={effectivePreviewStep2?.priorityOffering} />
                          <SummaryField label="Offer summary" value={effectivePreviewStep2?.offerSummary} />
                          <SummaryField label="Differentiators" value={formatStringList(effectivePreviewStep2?.differentiators)} />
                          <SummaryField label="Sensitive category flags" value={optionLabels.list('sensitiveCategoryFlags', effectivePreviewStep2?.sensitiveCategoryFlags)} />
                          {normalizeListItems(effectivePreviewStep2?.complianceSensitiveClaims).length > 0 ? (
                            <SummaryField label="Claims from your earlier answer, not yet sorted" value={formatStringList(effectivePreviewStep2?.complianceSensitiveClaims)} className="md:col-span-2" />
                          ) : null}
                          <SummaryField label="Claims never to make" value={formatStringList(effectivePreviewStep2?.claimsNeverSay)} className="md:col-span-2" />
                          <SummaryField label="Lines always shown" value={formatStringList(effectivePreviewStep2?.disclaimersAlwaysShow)} className="md:col-span-2" />
                          <SummaryField
                            label="Claims made only with proof"
                            value={formatStringList(
                              (effectivePreviewStep2?.claimsWithProof ?? []).map((entry) =>
                                entry.proof ? `${entry.claim} (proof: ${entry.proof})` : `${entry.claim} (no proof named: not used)`,
                              ),
                            )}
                            className="md:col-span-2"
                          />
                          <SummaryField label="Business description" value={effectivePreviewStep2?.businessDescription} className="md:col-span-2" />
                        </ReviewGrid>
                      </ReviewSection>

                      <ReviewSection
                        title="Audience"
                        description="Segment, persona, pain points, and buying context."
                        filledLabel={`${audienceFilledCount}/10 filled`}
                        onEdit={() => openPreviewSectionEditor(3, 'audience')}
                        confirmationId="wizard-confirm-audience"
                        confirmationLabel="I confirm this audience setup is accurate"
                        checked={confirmAudience}
                        onCheckedChange={setConfirmAudience}
                      >
                        <ReviewGrid>
                          <SummaryField label="Primary target segment" value={effectivePreviewStep3?.primaryTargetSegment} />
                          <SummaryField label="Target persona" value={effectivePreviewStep3?.targetPersona} />
                          <SummaryField label="Target audience" value={effectivePreviewStep3?.targetAudience} />
                          <SummaryField label="Audience segments" value={formatStringList(effectivePreviewStep3?.audienceSegments)} />
                          <SummaryField label="Desired outcome" value={effectivePreviewStep3?.desiredOutcome} />
                          <SummaryField label="Pain points" value={formatStringList(effectivePreviewStep3?.painPoints)} />
                          <SummaryField label="Decision process" value={effectivePreviewStep3?.decisionProcess} />
                          <SummaryField label="Buyer roles" value={formatStringList(effectivePreviewStep3?.buyerRoles)} />
                          <SummaryField label="Age groups" value={optionLabels.list('ageRanges', previewValue(effectivePreviewStep3, 'ageRanges'))} />
                          <SummaryField label="Who buys more" value={optionLabels.label('genderSkew', previewValue(effectivePreviewStep3, 'genderSkew'))} />
                          <SummaryField label="Buying triggers" value={formatStringList(previewValue(effectivePreviewStep3, 'buyingTriggers') as string[] | undefined)} />
                        </ReviewGrid>
                      </ReviewSection>

                      <ReviewSection
                        title="Channels"
                        description="Where you sell, what a customer does, and what this plan covers."
                        filledLabel={`${channelsFilledCount}/8 filled`}
                        onEdit={() => openPreviewSectionEditor(4, 'channels')}
                        confirmationId="wizard-confirm-channels"
                        confirmationLabel="I confirm these channel answers are accurate"
                        checked={confirmChannels}
                        onCheckedChange={setConfirmChannels}
                      >
                        <ReviewGrid>
                          <SummaryField label="Sales channels" value={formatRankedSalesChannels(effectivePreviewStep2?.salesChannels, optionLabels, campaignMarketCode)} className="md:col-span-2" />
                          <SummaryField label="What a customer does" value={optionLabels.label('primaryConversionPath', effectivePreviewStep2?.primaryConversionPath)} />
                          <SummaryField label="How they do it" value={optionLabels.list('contactMethods', effectivePreviewStep2?.contactMethods)} />
                          <SummaryField label="Your website takes orders" value={optionLabels.label('websiteTakesOrders', effectivePreviewStep2?.websiteTakesOrders)} />
                          <SummaryField label="Sales finished in chat" value={optionLabels.label('chatClose', effectivePreviewStep2?.chatClose)} />
                          <SummaryField
                            label="Channels this plan covers"
                            value={formatStringList(
                              (effectivePreviewStep2?.planChannels ?? []).map(
                                (channel) => salesChannelOptions.find((option) => option.value === channel)?.label ?? channel,
                              ),
                            )}
                          />
                          <SummaryField
                            label="Social handles"
                            value={formatStringList(
                              (effectivePreviewStep2?.socialHandles ?? []).map(
                                (entry) =>
                                  `${socialPlatformOptions.find((option) => option.value === entry.platform)?.label ?? entry.platform}: ${entry.handle}`,
                              ),
                            )}
                          />
                          <SummaryField
                            label="Presence links"
                            value={formatStringList(
                              (effectivePreviewStep2?.digitalPresenceLinks ?? []).map(
                                (entry) =>
                                  `${presenceLinkTypeOptions.find((option) => option.value === entry.type)?.label ?? entry.type}: ${entry.url}`,
                              ),
                            )}
                            className="md:col-span-2"
                          />
                          <SummaryField label="Trust signals" value={formatStringList(previewValue(effectivePreviewStep4, 'trustSignals') as string[] | undefined)} className="md:col-span-2" />
                        </ReviewGrid>
                        {reviewCheck?.planScope ? (
                          <div className="mt-4 space-y-2 rounded-xl border border-border/80 p-3" data-testid="wizard-review-plan-scope">
                            <p className="text-sm font-medium text-foreground/90">{reviewCheck.planScope.title}</p>
                            <ul className="space-y-1">
                              {reviewCheck.planScope.lines.map((line) => (
                                <li key={line} className="text-sm text-foreground/80">
                                  {renderPlanScopeLine(line)}
                                </li>
                              ))}
                            </ul>
                          </div>
                        ) : null}
                      </ReviewSection>

                      <ReviewSection
                        title="Goals & Context"
                        description="Budget, constraints, goals, and supporting context."
                        filledLabel={`${goalsFilledCount}/20 filled`}
                        onEdit={() => openPreviewSectionEditor(5, 'goals')}
                        confirmationId="wizard-confirm-goals"
                        confirmationLabel="I confirm these goals and context inputs look right"
                        checked={confirmGoals}
                        onCheckedChange={setConfirmGoals}
                      >
                        <ReviewGrid>
                          <SummaryField
                            label="Total monthly marketing budget"
                            value={
                              showMoney(effectivePreviewStep4?.monthlyMarketingBudget) ??
                              optionLabels.label('monthlyMarketingSpend', effectivePreviewStep4?.monthlyMarketingSpend)
                            }
                          />
                          <SummaryField
                            label="Of which, paid ads"
                            value={
                              optionLabels.find('paidAdsShare', effectivePreviewStep4?.paidAdsShare) ??
                              optionLabels.label('paidMediaBudgetRange', effectivePreviewStep4?.paidMediaBudgetRange)
                            }
                          />
                          <SummaryField label="Primary goal" value={optionLabels.label('primaryGoal', effectivePreviewStep4?.primaryGoal)} />
                          <SummaryField label="Marketing owner" value={optionLabels.label('marketingHandler', effectivePreviewStep4?.marketingHandler)} />
                          <SummaryField label="Content capacity" value={optionLabels.label('contentCapacity', effectivePreviewStep4?.contentCapacity)} />
                          <SummaryField label="Hours a week for marketing" value={optionLabels.label('marketingHoursPerWeek', effectivePreviewStep4?.marketingHoursPerWeek)} />
                          <SummaryField label="Made in-house" value={optionLabels.list('creativeCapabilities', effectivePreviewStep4?.creativeCapabilities)} />
                          <SummaryField label="Sales capacity" value={effectivePreviewStep4?.salesCapacity} />
                          <SummaryField label="Peak seasons" value={optionLabels.list('peakSeasons', previewValue(effectivePreviewStep4, 'peakSeasons'), campaignMarketCode)} />
                          <SummaryField label="Offers running now" value={formatStringList(previewValue(effectivePreviewStep4, 'currentOffers') as string[] | undefined)} />
                          <SummaryField label="Current marketing activity" value={formatCurrentMarketingActivity(effectivePreviewStep4?.currentMarketingActivity, optionLabels, showMoney)} className="md:col-span-2" />
                          <SummaryField label="Past marketing" value={effectivePreviewStep4?.pastMarketing} className="md:col-span-2" />
                          <SummaryField label="Known competitor status" value={optionLabels.label('knownCompetitorStatus', effectivePreviewStep4?.knownCompetitorStatus)} />
                          <SummaryField label="Constraints" value={formatStringList(effectivePreviewStep4?.constraints)} />
                          <SummaryField label="Channels to avoid" value={formatStringList(effectivePreviewStep4?.channelsToAvoid)} />
                          <SummaryField label="Channels strongly preferred" value={formatStringList(effectivePreviewStep4?.channelsStronglyPreferred)} />
                          <SummaryField label="What's working" value={effectivePreviewStep4?.whatsWorking} />
                          <SummaryField label="Biggest frustration" value={effectivePreviewStep4?.biggestFrustration} />
                          <SummaryField label="Known competitors" value={formatStringList(effectivePreviewStep4?.knownCompetitors)} />
                          <SummaryField label="Additional context" value={effectivePreviewStep4?.additionalContext} className="md:col-span-2" />
                        </ReviewGrid>
                      </ReviewSection>

                      <ReviewSection
                        title="Economics"
                        description="Revenue and unit economics context."
                        filledLabel={economicsComplete ? 'Economics added' : 'Optional but recommended'}
                        onEdit={() => openPreviewSectionEditor(6, 'economics')}
                        confirmationId="wizard-confirm-economics"
                        confirmationLabel="I confirm these economics inputs look right"
                        checked={confirmEconomics}
                        onCheckedChange={setConfirmEconomics}
                      >
                        <ReviewGrid>
                          <SummaryField
                            label="Average order value"
                            value={showMoney(effectivePreviewStep4?.averageOrderValueAmount) ?? effectivePreviewStep4?.averageOrderValue}
                          />
                          <SummaryField
                            label="Typical deal value"
                            value={showMoney(effectivePreviewStep4?.typicalDealValue) ?? effectivePreviewStep4?.averageContractValue}
                          />
                          <SummaryField label="Gross margin %" value={effectivePreviewStep4?.grossMarginPercentage} />
                          <SummaryField
                            label="Monthly revenue"
                            value={showMoney(effectivePreviewStep4?.monthlyRevenueAmount) ?? formatMonthlyRevenue(effectivePreviewStep4?.monthlyRevenue)}
                          />
                          <SummaryField label="Monthly order volume" value={effectivePreviewStep4?.monthlyOrderVolume} />
                          <SummaryField
                            label="Paying customers so far"
                            value={effectivePreviewStep4?.customersToDate != null ? String(effectivePreviewStep4.customersToDate) : null}
                          />
                          <SummaryField label="How most of them found you" value={effectivePreviewStep4?.customersFoundBy} />
                          <SummaryField label="Revenue, last 12 months" value={optionLabels.label('revenueTrend12Months', effectivePreviewStep4?.revenueTrend12Months)} />
                          <SummaryField label="Product cost" value={effectivePreviewStep4?.productCost} />
                          <SummaryField label="Orders per subscriber" value={effectivePreviewStep4?.monthlyOrdersPerSubscriber} />
                          <SummaryField label="Monthly churn rate" value={effectivePreviewStep4?.monthlyChurnRate} />
                          <SummaryField label="Retention" value={optionLabels.label('avgCustomerRetention', effectivePreviewStep4?.avgCustomerRetention)} />
                          <SummaryField label="Repeat frequency" value={optionLabels.label('repeatPurchaseFrequency', effectivePreviewStep4?.repeatPurchaseFrequency)} />
                          <SummaryField label="Sales cycle length" value={effectivePreviewStep4?.salesCycleLength} />
                          <SummaryField label="Time to earn back a customer's cost" value={optionLabels.label('paybackWindow', effectivePreviewStep4?.paybackWindow)} />
                          <SummaryField label="Website traffic" value={optionLabels.label('monthlyWebsiteTraffic', effectivePreviewStep4?.monthlyWebsiteTraffic)} />
                          <SummaryField label="Email list size" value={optionLabels.label('emailListSize', effectivePreviewStep4?.emailListSize)} />
                          <SummaryField label="WhatsApp list size" value={optionLabels.label('whatsappListSize', previewValue(effectivePreviewStep4, 'whatsappListSize'))} />
                          <SummaryField label="Texting list size" value={optionLabels.label('smsListSize', previewValue(effectivePreviewStep4, 'smsListSize'))} />
                          <SummaryField label="Community size" value={optionLabels.label('communitySize', previewValue(effectivePreviewStep4, 'communitySize'))} />
                          {asksListConsent ? (
                            <>
                              {asksEmailConsent ? (
                                <SummaryField label="Email list consent" value={optionLabels.label('emailListConsent', previewValue(effectivePreviewStep4, 'emailListConsent'))} />
                              ) : null}
                              {asksSmsConsent ? (
                                <SummaryField label="Texting list consent" value={optionLabels.label('smsListConsent', previewValue(effectivePreviewStep4, 'smsListConsent'))} />
                              ) : null}
                              {asksWhatsappConsent ? (
                                <SummaryField label="WhatsApp list consent" value={optionLabels.label('whatsappListConsent', previewValue(effectivePreviewStep4, 'whatsappListConsent'))} />
                              ) : null}
                            </>
                          ) : null}
                          <SummaryField label="Already running" value={optionLabels.list('existingAssets', previewValue(effectivePreviewStep4, 'existingAssets'))} />
                          <SummaryField label="Cost to win a customer" value={showMoney(previewValue(effectivePreviewStep4, 'customerAcquisitionCost'))} />
                          <SummaryField
                            label="Customers subscribe"
                            value={(() => {
                              const offered = previewValue(effectivePreviewStep4, 'subscriptionOffered');
                              const months = previewValue(effectivePreviewStep4, 'subscriberMonths');
                              if (offered === true) {
                                return typeof months === 'number' ? `Yes, for about ${months} months` : 'Yes';
                              }
                              return offered === false ? 'No' : null;
                            })()}
                          />
                          <SummaryField label="Google Analytics" value={formatGoogleAnalyticsConnected(effectivePreviewStep4?.googleAnalyticsConnected as boolean | 'unknown' | undefined)} />
                          <SummaryField label="Closed sales sent to ad platforms" value={formatYesNoUnknown(effectivePreviewStep4?.closedSalesSentToAdPlatforms as boolean | 'unknown' | undefined)} />
                        </ReviewGrid>
                      </ReviewSection>

                      {reviewCheck && (reviewCheck.issues.length > 0 || reviewCheck.holds.length > 0) ? (
                        <FinalConfirmationCard>
                          <CardHeader>
                            <CardTitle className="text-lg">Check before you generate</CardTitle>
                            <CardDescription>
                              The same checks run when you generate. Fix what you can now; anything left is asked
                              before research starts.
                            </CardDescription>
                          </CardHeader>
                          <CardContent>
                            <ul className="space-y-2" data-testid="wizard-review-check">
                              {reviewCheck.issues.map((issue) => (
                                <li
                                  key={`${issue.code}.${issue.field ?? ''}`}
                                  className="flex items-center justify-between gap-3 rounded-xl border border-white/10 px-3 py-2"
                                >
                                  <span className="text-sm text-white/90">
                                    {issue.message}
                                    {issue.severity === 'error' ? (
                                      <MutedSummaryText> · Needed before you can generate</MutedSummaryText>
                                    ) : null}
                                  </span>
                                  {issue.step && issue.step >= 1 && issue.step <= 6 ? (
                                    <LightOutlineButton
                                      type="button"
                                      onClick={() =>
                                        openPreviewSectionEditor(
                                          issue.step as 1 | 2 | 3 | 4 | 5 | 6,
                                          REVIEW_SECTION_BY_STEP[issue.step as 1 | 2 | 3 | 4 | 5 | 6],
                                        )
                                      }
                                    >
                                      Edit step {issue.step}
                                    </LightOutlineButton>
                                  ) : null}
                                </li>
                              ))}
                              {reviewCheck.holds.map((hold) => (
                                <li key={hold.kind} className="rounded-xl border border-white/10 px-3 py-2 text-sm text-white/90">
                                  {hold.message}
                                </li>
                              ))}
                            </ul>
                          </CardContent>
                        </FinalConfirmationCard>
                      ) : null}

                      {intakeGaps.length > 0 ? (
                        <FinalConfirmationCard>
                          <CardHeader>
                            <CardTitle className="text-lg">What we don&rsquo;t know yet</CardTitle>
                            <CardDescription>
                              You skipped these or answered &ldquo;Don&rsquo;t know&rdquo;. The plan will say where it
                              works without them. Answer any now, or generate as it is.
                            </CardDescription>
                          </CardHeader>
                          <CardContent>
                            <ul className="space-y-2" data-testid="wizard-review-gaps">
                              {intakeGaps.map((gap) => (
                                <li
                                  key={`${gap.step}.${gap.field}`}
                                  className="flex items-center justify-between gap-3 rounded-xl border border-white/10 px-3 py-2"
                                >
                                  <span className="text-sm text-white/90">
                                    {gap.label}
                                    <MutedSummaryText>
                                      {gap.reason === 'unknown' ? ' · Don’t know' : ' · Not answered'}
                                    </MutedSummaryText>
                                  </span>
                                  <LightOutlineButton
                                    type="button"
                                    onClick={() => {
                                      setStep(gap.step as WizardModalStep);
                                      if (activeCampaignId) {
                                        syncWizardUrl(activeCampaignId, gap.step as WizardModalStep);
                                      }
                                    }}
                                  >
                                    Answer
                                  </LightOutlineButton>
                                </li>
                              ))}
                            </ul>
                          </CardContent>
                        </FinalConfirmationCard>
                      ) : null}

                      <FinalConfirmationCard>
                        <CardHeader>
                          <div className="flex items-start gap-3">
                            <FinalIconWrap>
                              <ShieldCheck className="h-5 w-5 text-white/90" />
                            </FinalIconWrap>
                            <div className="space-y-1">
                              <CardTitle className="text-lg">Final Confirmation</CardTitle>
                              <CardDescription>One last check before strategy generation starts.</CardDescription>
                            </div>
                          </div>
                        </CardHeader>
                        <CardContent className="space-y-4">
                          <ReviewConfirmCard
                            id="wizard-ready-to-generate"
                            checked={readyToGenerate}
                            onCheckedChange={setReadyToGenerate}
                            label="I have reviewed the setup and am ready to generate strategy"
                          />
                          <AiProcessingNotice privacyPolicyUrl={privacyPolicyUrl} />
                          {consentCatalogueQuery.isLoading ? (
                            <p className="text-xs text-muted-foreground">Loading consents...</p>
                          ) : null}
                          {consentCatalogueQuery.isError ? (
                            <p className="text-xs text-destructive">Consents could not be loaded. Please refresh.</p>
                          ) : null}
                          {wizardConsents.map((consent) => (
                            <ReviewConfirmCard
                              key={consent.consentType}
                              id={wizardConsentTestId(consent.consentType)}
                              checked={wizardConsentState[consent.consentType] === true}
                              onCheckedChange={(checked) => handleWizardConsentToggle(consent.consentType, checked)}
                              tone="consent"
                              label={
                                <ConsentLabel
                                  label={consent.label}
                                  required={consent.required}
                                  detailsUrl={consent.detailsUrl}
                                />
                              }
                            />
                          ))}
                          {isSyncingConsent ? (
                            <p className="text-xs text-muted-foreground">Saving consent preference...</p>
                          ) : null}
                          {!requiredConsentsAccepted && requiredConsentLabels.length > 0 ? (
                            <p className="text-xs text-destructive">
                              {requiredConsentLabels.join(' and ')} consent{requiredConsentLabels.length === 1 ? ' is' : ' are'} required to generate strategy.
                            </p>
                          ) : null}
                        </CardContent>
                      </FinalConfirmationCard>

                    </ReviewSectionStack>
                  </>
                ) : (
                  <Card className="rounded-2xl border-border/80 bg-card/95 shadow-none">
                    <CardContent className="py-12 text-center">
                      <p className="text-sm text-foreground/75">
                        No preview data is available yet. Complete the setup steps to review campaign readiness.
                      </p>
                    </CardContent>
                  </Card>
                )}
              </div>
            ) : null}
              </div>
            </div>

            <div className="shrink-0">
              {step === 1 ? (
                <StepFooter>
                  <LightOutlineButton type="button" onClick={() => onOpenChange(false)}>
                    Cancel
                  </LightOutlineButton>
                  <DarkPrimaryButton form={currentFormId} type="submit" disabled={createOrSaveStep1Mutation.isPending}>
                    {createOrSaveStep1Mutation.isPending ? 'Saving...' : 'Continue'}
                  </DarkPrimaryButton>
                </StepFooter>
              ) : null}

              {step === 2 ? (
                <StepFooter>
                  <LightOutlineButton
                    type="button"
                    onClick={() => {
                      setStep(1);
                      if (activeCampaignId) {
                        syncWizardUrl(activeCampaignId, 1);
                      }
                    }}
                  >
                    Back
                  </LightOutlineButton>
                  <DarkPrimaryButton form={currentFormId} type="submit" disabled={saveStep2Mutation.isPending}>
                    {saveStep2Mutation.isPending ? 'Saving...' : 'Continue'}
                  </DarkPrimaryButton>
                </StepFooter>
              ) : null}

              {step === 3 ? (
                <StepFooter>
                  <LightOutlineButton
                    type="button"
                    onClick={() => {
                      setStep(2);
                      if (activeCampaignId) {
                        syncWizardUrl(activeCampaignId, 2);
                      }
                    }}
                  >
                    Back
                  </LightOutlineButton>
                  <DarkPrimaryButton form={currentFormId} type="submit">
                    Continue
                  </DarkPrimaryButton>
                </StepFooter>
              ) : null}

              {step === 4 ? (
                <StepFooter>
                  <LightOutlineButton
                    type="button"
                    onClick={() => {
                      setStep(3);
                      if (activeCampaignId) {
                        syncWizardUrl(activeCampaignId, 3);
                      }
                    }}
                  >
                    Back
                  </LightOutlineButton>
                  <DarkPrimaryButton form={currentFormId} type="submit" disabled={saveStep4Mutation.isPending}>
                    {saveStep4Mutation.isPending ? 'Saving...' : 'Continue'}
                  </DarkPrimaryButton>
                </StepFooter>
              ) : null}

              {step === 5 ? (
                <StepFooter>
                  <LightOutlineButton
                    type="button"
                    onClick={() => {
                      setStep(4);
                      if (activeCampaignId) {
                        syncWizardUrl(activeCampaignId, 4);
                      }
                    }}
                  >
                    Back
                  </LightOutlineButton>
                  <DarkPrimaryButton form={currentFormId} type="submit" disabled={saveStep5Mutation.isPending}>
                    {saveStep5Mutation.isPending ? 'Saving...' : 'Continue'}
                  </DarkPrimaryButton>
                </StepFooter>
              ) : null}

              {step === 6 ? (
                <StepFooter>
                  <LightOutlineButton
                    type="button"
                    onClick={() => {
                      setStep(5);
                      if (activeCampaignId) {
                        syncWizardUrl(activeCampaignId, 5);
                      }
                    }}
                  >
                    Back
                  </LightOutlineButton>
                  <DarkPrimaryButton form={currentFormId} type="submit" disabled={saveStep6Mutation.isPending}>
                    {saveStep6Mutation.isPending ? 'Saving...' : 'Review'}
                  </DarkPrimaryButton>
                </StepFooter>
              ) : null}

              {step === 7 ? (
                <ReviewFooter>
                  <LightOutlineButton
                    type="button"
                    onClick={() => {
                      setStep(6);
                      if (activeCampaignId) {
                        syncWizardUrl(activeCampaignId, 6);
                      }
                    }}
                  >
                    Back
                  </LightOutlineButton>
                  <DarkPrimaryButton onClick={handlePreviewPrimaryAction} disabled={commitMutation.isPending || isSyncingConsent}>
                    {primaryActionLabel}
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </DarkPrimaryButton>
                </ReviewFooter>
              ) : null}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={showConflictDialog} onOpenChange={setShowConflictDialog}>
        <AlertDialogContent className="border-white/15 bg-[#2A2A2A] text-white/90 shadow-[0_28px_90px_rgba(0,0,0,0.55)]">
          <AlertDialogHeader>
            <AlertDialogTitle style={WIZARD_SERIF_STYLE} className="text-[30px] leading-[0.98] font-medium tracking-[-0.03em] text-white/95">
              Campaign Updated Elsewhere
            </AlertDialogTitle>
            <AlertDialogDescription className="text-white/60">
              This campaign was updated in another session. Close this dialog and reopen the campaign to continue from the latest saved step.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction
              className="border border-white/50 bg-white text-[#1E1E1E] hover:bg-[#E9E9E6]"
              onClick={() => {
                setShowConflictDialog(false);
                onOpenChange(false);
              }}
            >
              Close Wizard
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={showCommitConfirmDialog} onOpenChange={setShowCommitConfirmDialog}>
        <AlertDialogContent className="max-w-[560px] border-white/35 bg-[#2A2A2A] text-white/90 shadow-[0_28px_90px_rgba(0,0,0,0.55)]">
          <AlertDialogHeader className="items-center text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full border border-white/35 bg-white/20 text-white/90 shadow-sm">
              <AlertTriangle className="h-7 w-7" />
            </div>
            <AlertDialogTitle
              style={WIZARD_SERIF_STYLE}
              className="text-[38px] leading-[0.98] font-medium tracking-[-0.03em] text-white/95"
            >
              Generate Strategy?
            </AlertDialogTitle>
            <AlertDialogDescription className="max-w-[440px] text-[17px] leading-8 text-white/60">
              Once you confirm, this wizard will be committed and you will not be able to make further changes here. Do you want to continue?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="mt-2 flex w-full flex-row items-center justify-between sm:justify-between">
            <AlertDialogCancel
              disabled={commitMutation.isPending}
              className="min-w-[120px] border-white/30 bg-[#2A2A2A] text-white/90 hover:bg-[#2A2A2A]"
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={commitMutation.isPending}
              className="min-w-[140px] border border-white/50 bg-white text-[#1E1E1E] hover:bg-[#E9E9E6]"
              onClick={(event) => {
                event.preventDefault();
                commitMutation.mutate(undefined, {
                  onSuccess: () => {
                    setShowCommitConfirmDialog(false);
                  },
                });
              }}
            >
              {commitMutation.isPending ? 'Generating...' : 'Confirm'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
