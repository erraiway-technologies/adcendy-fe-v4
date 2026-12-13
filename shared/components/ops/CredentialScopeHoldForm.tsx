'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';
import {
  buildCredentialScopeHoldAnswer,
  CREDENTIAL_SCOPE_NOTES_MAX_LENGTH,
  type CredentialScopeChoice,
  type CredentialScopeHoldAnswer,
  type CredentialScopeHoldModel,
} from './credentialScopeHold';

type CredentialScopeHoldFormProps = {
  model: CredentialScopeHoldModel;
  /** The task no longer takes an answer. */
  readOnly: boolean;
  pending: boolean;
  /** Why the backend refused the last answer, in its own words. */
  refusal: string | null;
  onSubmit: (answer: CredentialScopeHoldAnswer) => void;
};

/**
 * The credential-scope hold (V3-481 g, V3-496): a licence or certificate
 * backs only the products it covers. For each credential the reviewer says
 * which of the client's products it covers - every one, some, or none named.
 */
export function CredentialScopeHoldForm({ model, readOnly, pending, refusal, onSubmit }: CredentialScopeHoldFormProps) {
  const [choices, setChoices] = useState<Record<string, CredentialScopeChoice | undefined>>({});
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const disabled = readOnly || pending;

  const setChoice = (credential: string, choice: CredentialScopeChoice) => {
    setError(null);
    setChoices((current) => ({ ...current, [credential]: choice }));
  };

  const submit = () => {
    const built = buildCredentialScopeHoldAnswer({ model, choices, notes });
    if ('error' in built) {
      setError(built.error);
      return;
    }
    setError(null);
    onSubmit(built.answer);
  };

  return (
    <Card className="border-white/14 bg-card">
      <CardHeader>
        <CardTitle>Which Products Does Each Credential Cover?</CardTitle>
        <CardDescription>
          {model.clientName ?? 'This client'} gave these credentials without saying which products they cover. Copy
          about a product can cite a credential only for the products you tick here.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {model.credentials.map((credential, index) => {
          const choice = choices[credential];
          const covers = choice?.kind === 'some' ? choice.covers : [];
          return (
            <div key={credential} className="space-y-3 rounded-xl border border-border p-3">
              <p className="text-sm font-semibold text-foreground">&ldquo;{credential}&rdquo;</p>
              <RadioGroup
                value={choice?.kind}
                onValueChange={(value) =>
                  setChoice(credential, value === 'some' ? { kind: 'some', covers } : { kind: value as 'all' | 'none' })
                }
                disabled={disabled}
                className="gap-2"
              >
                {[
                  { value: 'all', label: 'Every product', hint: 'It is about the business as a whole.' },
                  { value: 'some', label: 'These products', hint: 'Tick each product it covers.' },
                  {
                    value: 'none',
                    label: 'No named product',
                    hint: 'It is used only in copy about the business, never beside a product.',
                  },
                ].map((option) => (
                  <div key={option.value} className="flex items-start gap-2">
                    <RadioGroupItem
                      value={option.value}
                      id={`credential-${index}-${option.value}`}
                      className="mt-0.5"
                    />
                    <Label
                      htmlFor={`credential-${index}-${option.value}`}
                      className="flex flex-col items-start gap-0.5"
                    >
                      <span>{option.label}</span>
                      <span className="text-xs font-normal text-muted-foreground">{option.hint}</span>
                    </Label>
                  </div>
                ))}
              </RadioGroup>
              {choice?.kind === 'some' ? (
                <ul className="grid gap-2 pl-6 sm:grid-cols-2">
                  {model.offerings.map((product) => (
                    <li key={product} className="flex items-center gap-2">
                      <Checkbox
                        id={`credential-${index}-product-${product}`}
                        checked={covers.includes(product)}
                        disabled={disabled}
                        onCheckedChange={(checked) =>
                          setChoice(credential, {
                            kind: 'some',
                            covers: checked ? [...covers, product] : covers.filter((entry) => entry !== product),
                          })
                        }
                      />
                      <Label htmlFor={`credential-${index}-product-${product}`} className="font-normal">
                        {product}
                      </Label>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          );
        })}

        <div className="space-y-1.5">
          <Label htmlFor="credential-scope-notes">Notes (optional)</Label>
          <Textarea
            id="credential-scope-notes"
            value={notes}
            disabled={disabled}
            maxLength={CREDENTIAL_SCOPE_NOTES_MAX_LENGTH}
            placeholder="Where the answer comes from: the client confirmed it, the licence names the products."
            onChange={(event) => {
              setError(null);
              setNotes(event.target.value);
            }}
          />
        </div>

        {refusal ? (
          <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-3">
            <p className="text-sm font-semibold text-destructive">The answer was refused</p>
            <p className="mt-1 text-sm text-foreground">{refusal}</p>
          </div>
        ) : null}
        {error ? <p className="text-sm text-destructive">{error}</p> : null}

        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">
            Your answer is kept on the run. Section selection then runs again with it.
          </p>
          <Button type="button" disabled={disabled} onClick={submit}>
            {pending ? 'Submitting…' : 'Submit'}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
