import assert from 'node:assert/strict';
import test from 'node:test';
import { routeQuestionAsks, routeQuestionsFor } from '../../shared/components/campaigns/routeQuestions.ts';

// V3-672: the route questions a client is asked follow the channels listed,
// the same rule the backend enforces at commit.
const options = [
  { value: 'own_website', category: 'website' },
  { value: 'amazon', category: 'marketplace' },
  { value: 'retail_store', category: 'retail' },
  { value: 'whatsapp', category: 'messaging' },
  { value: 'instagram', category: 'social' },
  { value: 'google_business', category: 'local_listing' },
  { value: 'direct_sales', category: 'direct_sales' },
];

test('asks each route question exactly when a listed channel raises it, over every pair of channels', () => {
  for (const first of options) {
    for (const second of [null, ...options]) {
      const channels = [{ channel: first.value }, ...(second ? [{ channel: second.value }] : [])];
      const kinds = new Set([first.category, second?.category]);
      const asks = routeQuestionAsks(channels, options);
      assert.equal(asks.websiteTakesOrders, kinds.has('website'));
      assert.equal(asks.chatClose, kinds.has('messaging') || kinds.has('social'));
      assert.equal(asks.planChannels, Boolean(second) && second?.value !== first.value);
    }
  }
});

test('reads an earlier draft generic "website" as a website', () => {
  assert.equal(routeQuestionAsks([{ channel: 'website' }], options).websiteTakesOrders, true);
});

test('saves an answer only where its question is asked, and plans only listed channels', () => {
  const answers = { websiteTakesOrders: 'yes', chatClose: 'no', planChannels: ['own_website', 'amazon', 'gone'] };
  assert.deepEqual(routeQuestionsFor([{ channel: 'amazon' }], options, answers), {
    websiteTakesOrders: undefined,
    chatClose: undefined,
    planChannels: undefined,
  });
  assert.deepEqual(routeQuestionsFor([{ channel: 'own_website' }, { channel: 'amazon' }], options, answers), {
    websiteTakesOrders: 'yes',
    chatClose: undefined,
    planChannels: ['own_website', 'amazon'],
  });
});
