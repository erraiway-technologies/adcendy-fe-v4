'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';
import {
  buildClaimConflictHoldAnswer,
  CLAIM_CONFLICT_TEXT_MAX_LENGTH,
  type ClaimConflictHoldAnswer,
  type ClaimConflictHoldModel,
  type ClaimDecision,
} from './claimConflictHold';

type ClaimConflictHoldFormProps = {
  model: ClaimConflictHoldModel;
  /** The task no longer takes an answer. */
  readOnly: boolean;
  pending: boolean;
  /** Why the backend refused the last answer, in its own words. */
  refusal: string | null;
  onSubmit: (answer: ClaimConflictHoldAnswer) => void;
};

/**
 * The client-claim conflict (V3-471): statements by or about the client that
 * cannot both be true are kept out of the plan and the kit. The reviewer
 * chooses which one the kit uses, both, or neither, with the reason.
 */
export function ClaimConflictHoldForm({ model, readOnly, pending, refusal, onSubmit }: ClaimConflictHoldFormProps) {
  const [decision, setDecision] = useState<ClaimDecision | null>(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const disabled = readOnly || pending;

  const submit = () => {
    const built = buildClaimConflictHoldAnswer({ decision, reason, choices: model.choices });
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
        <CardTitle>Check A Client Claim</CardTitle>
        <CardDescription>
          These statements about {model.clientName ?? 'this client'} cannot both be true, so neither is used in the plan
          or the kit until you decide.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {model.claims.length > 0 ? (
          <ul className="space-y-2">
            {model.claims.map((claim) => (
              <li key={`${claim.side}:${claim.value}`} className="rounded-xl border border-border p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{claim.source}</p>
                <p className="mt-1 text-sm text-foreground">&ldquo;{claim.value}&rdquo;</p>
              </li>
            ))}
            {model.listingSays ? (
              <li className="rounded-xl border border-border p-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Google listing</p>
                <p className="mt-1 text-sm text-foreground">{model.listingSays}</p>
              </li>
            ) : null}
          </ul>
        ) : (
          <p className="rounded-xl border border-border p-3 text-sm text-foreground">{model.diagnosis}</p>
        )}

        <RadioGroup
          value={decision ?? undefined}
          onValueChange={(value) => {
            setError(null);
            setDecision(value as ClaimDecision);
          }}
          disabled={disabled}
          className="gap-3"
        >
          {model.choices.map((choice) => (
            <div key={choice.decision} className="flex items-start gap-2">
              <RadioGroupItem value={choice.decision} id={`claim-conflict-${choice.decision}`} className="mt-0.5" />
              <Label htmlFor={`claim-conflict-${choice.decision}`} className="flex flex-col items-start gap-0.5">
                <span>{choice.label}</span>
                <span className="text-xs font-normal text-muted-foreground">{choice.description}</span>
              </Label>
            </div>
          ))}
        </RadioGroup>

        <div className="space-y-1.5">
          <Label htmlFor="claim-conflict-reason">Reason</Label>
          <Textarea
            id="claim-conflict-reason"
            value={reason}
            disabled={disabled}
            maxLength={CLAIM_CONFLICT_TEXT_MAX_LENGTH}
            placeholder="Why, and where it comes from: the client said so, the site was updated, the listing counts one branch."
            onChange={(event) => {
              setError(null);
              setReason(event.target.value);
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
            Your decision and reason are kept on the run. The narrative and section selection then run again with it.
          </p>
          <Button type="button" disabled={disabled} onClick={submit}>
            {pending ? 'Submitting…' : 'Submit'}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
