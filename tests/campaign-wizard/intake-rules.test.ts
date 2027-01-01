import assert from 'node:assert/strict';
import test from 'node:test';
import {
  childrenAudienceUnflagged,
  listExists,
  questionGroupsForPath,
  sellsViaSettled,
} from '../../shared/components/campaigns/intakeRules.ts';

// Bundle O (wizard review 2026-12-31): the wizard asks what the backend's
// rules read, from the data the backend serves. Each case mirrors the
// backend's property test (bundle-o-intake-rules-v2.spec.ts).

const powerset = <T>(items: readonly T[]): T[][] =>
  Array.from({ length: 2 ** items.length }, (_, mask) => items.filter((_, index) => (mask >> index) & 1));

// As the backend serves it: each sales-channel kind's route kind.
const routeKinds: Record<string, string> = {
  website: 'own_site',
  marketplace: 'marketplace',
  own_shop: 'local_visit_or_listing',
  distributor: 'retail_wholesale',
  wholesale: 'retail_wholesale',
  messaging: 'messaging_social',
  social: 'messaging_social',
  local_listing: 'local_visit_or_listing',
  direct_sales: 'direct_sales',
  field_sales: 'direct_sales',
};
const categories: Record<string, string> = {
  own_website: 'website',
  amazon: 'marketplace',
  wholesale: 'wholesale',
  own_shop: 'own_shop',
  whatsapp: 'messaging',
  google_business: 'local_listing',
  other: 'other',
};

test('V3-687: asks how the business sells exactly when its channels do not settle it', () => {
  const pool = [
    'own_website',
    'amazon',
    'wholesale',
    'own_shop',
    'whatsapp',
    'google_business',
    'retail_store',
    'other',
  ];
  for (const channels of powerset(pool)) {
    for (const websiteTakesOrders of ['yes', 'info_only', 'dont_know', null]) {
      const settled = sellsViaSettled({
        channels,
        categoryOf: (channel) => categories[channel],
        routeKinds,
        websiteTakesOrders,
      });
      const unknown = channels.some((channel) => !routeKinds[categories[channel] ?? channel]);
      const selling = channels.filter((channel) => !(channel === 'own_website' && websiteTakesOrders === 'info_only'));
      assert.equal(settled, !unknown && selling.length > 0, JSON.stringify({ channels, websiteTakesOrders }));
    }
  }
});

test('V3-680: a list exists when its size is given and is not "none"; "Don\'t know" keeps it', () => {
  const noListSizes = ['none', '0', 'zero'];
  for (const size of ['none', '0', 'under_500', 'notSure', '', null, undefined]) {
    const expected = typeof size === 'string' && size !== '' && !noListSizes.includes(size.toLowerCase());
    assert.equal(listExists(size, noListSizes), expected, String(size));
  }
});

test('V3-686: asks about an audience of children one way only, over every age set and flag set', () => {
  const ages = ['under_18', '18_24', '25_34', '35_44', '45_54', '55_plus'];
  const flagSets = [[], ['none'], ['notSure'], ['childrenMinors'], ['healthcare'], ['healthcare', 'childrenMinors']];
  for (const ageRanges of powerset(ages)) {
    for (const flags of flagSets) {
      assert.equal(
        childrenAudienceUnflagged(ageRanges, flags),
        ageRanges.includes('under_18') && !flags.includes('childrenMinors'),
        JSON.stringify({ ageRanges, flags }),
      );
    }
  }
});

test('V3-685: the questions each path asks follow the served table; booking asks booking questions', () => {
  const served = {
    buy_online: ['purchase'],
    book_appointment: ['booking'],
    lead_form: ['lead'],
    other: ['purchase', 'lead'],
  } as Record<string, Array<'purchase' | 'lead' | 'booking'>>;
  assert.deepEqual(questionGroupsForPath('bookAppointment', served), ['booking']);
  assert.deepEqual(questionGroupsForPath('book_appointment', served), ['booking']);
  assert.deepEqual(questionGroupsForPath('leadForm', served), ['lead']);
  assert.deepEqual(questionGroupsForPath('other', served), ['purchase', 'lead']);
  // A path the table does not name asks both sets; no path yet asks every set.
  assert.deepEqual(questionGroupsForPath('something_new', served), ['purchase', 'lead']);
  assert.deepEqual(questionGroupsForPath('', served), ['purchase', 'lead', 'booking']);
});
