import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { chosenSelectValue, forwardChosenSelectValue } from '../../lib/select-value.ts';

// V3-590: a reopened draft showed 'Choose one' for an answer it had saved
// ('buy_online'): the select primitive echoed '' when the loaded value reached
// its hidden native select before the options, and the form took the echo.

test('regression: the empty echo after a saved answer loads does not clear it', () => {
  let formValue = 'buy_online';
  const onChange = forwardChosenSelectValue((value) => {
    formValue = value;
  });
  assert.ok(onChange);
  onChange('');
  assert.equal(formValue, 'buy_online');
  onChange('subscribe');
  assert.equal(formValue, 'subscribe');
});

test('property: every non-empty choice is passed on unchanged, the empty value never', () => {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz_0123456789 -';
  let seed = 7;
  const next = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (let i = 0; i < 5000; i += 1) {
    const length = Math.floor(next() * 12);
    const value = Array.from({ length }, () => alphabet[Math.floor(next() * alphabet.length)]).join('');
    const received: string[] = [];
    forwardChosenSelectValue((v) => received.push(v))?.(value);
    assert.deepEqual(received, value === '' ? [] : [value]);
    assert.equal(chosenSelectValue(value), value === '' ? null : value);
  }
});

test('the shared select passes its changes through the filter', () => {
  const source = readFileSync(new URL('../../components/ui/select.tsx', import.meta.url), 'utf8');
  assert.match(source, /onValueChange=\{forwardChosenSelectValue\(onValueChange\)\}/);
  // The caller's handler is taken out of the props, so only the filtered one reaches the primitive.
  assert.match(source, /function Select\(\{\s*onValueChange,\s*\.\.\.props/);
});

test('no select option offers the empty value (the filter would hide it)', () => {
  const wizard = readFileSync(new URL('../../shared/components/campaigns/CampaignWizardModal.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(wizard, /<SelectItem[^>]*value=(""|\{''\}|\{""\})/);
});
