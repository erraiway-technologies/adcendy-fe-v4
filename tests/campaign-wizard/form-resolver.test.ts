import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { weeklyMetricsSchema } from '../../shared/schemas/weekly.ts';

// V3-475: with zod 4 and a resolver written for zod 3, an invalid form threw
// a ZodError from the resolver instead of returning field errors, so the
// wizard showed no message and Continue did nothing. Every form built on
// zodResolver must get its field errors back.

// The options carry no fields: each resolver is typed to its own schema's
// fields, so one options object for every schema is typed as fitting any.
const resolverOptions = {
  fields: {},
  shouldUseNativeValidation: false,
} as never;

// The shape of the wizard's step schemas: required answers, a defaulted list.
const stepLikeSchema = z.object({
  sellsTo: z.string().trim().min(1, 'Choose who you sell to'),
  offerType: z.string().trim().min(1, 'Choose what you mainly sell'),
  productOrService: z.array(z.string()).default([]),
});

test('an empty step returns a message for each required answer, not a throw', async () => {
  const result = await zodResolver(stepLikeSchema)(
    { sellsTo: '', offerType: '' },
    undefined,
    resolverOptions,
  );
  assert.deepEqual(result.values, {});
  assert.equal(
    (result.errors as Record<string, { message?: string }>).sellsTo?.message,
    'Choose who you sell to',
  );
  assert.equal(
    (result.errors as Record<string, { message?: string }>).offerType?.message,
    'Choose what you mainly sell',
  );
});

test('a complete step returns its values, with defaults applied', async () => {
  const result = await zodResolver(stepLikeSchema)(
    { sellsTo: 'consumers', offerType: 'service' },
    undefined,
    resolverOptions,
  );
  assert.deepEqual(result.errors, {});
  assert.deepEqual(result.values, {
    sellsTo: 'consumers',
    offerType: 'service',
    productOrService: [],
  });
});

test('the weekly form returns its field errors, not a throw', async () => {
  const result = await zodResolver(weeklyMetricsSchema)(
    { spend: -1, impressions: 0, clicks: 0, leads: 0 },
    undefined,
    resolverOptions,
  );
  assert.ok((result.errors as Record<string, unknown>).spend);
});

test('the resolver supports the zod major the app uses', () => {
  const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as {
    dependencies: Record<string, string>;
  };
  const major = (range: string) => Number(/(\d+)/.exec(range)?.[1]);
  // @hookform/resolvers reads zod 4 from 5.0 on.
  if (major(pkg.dependencies.zod) >= 4) {
    assert.ok(major(pkg.dependencies['@hookform/resolvers']) >= 5);
  }
});
