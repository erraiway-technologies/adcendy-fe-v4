'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';
import {
  buildClaimStatusHoldAnswer,
  CLAIM_STATUS_CHOICES,
  CLAIM_STATUS_NOTES_MAX_LENGTH,
  CLAIM_STATUS_TEXT_MAX_LENGTH,
  type ClaimStatus,
  type ClaimStatusEntry,
  type ClaimStatusHoldAnswer,
  type ClaimStatusHoldModel,
} from './claimStatusHold';

type ClaimStatusHoldFormProps = {
  model: ClaimStatusHoldModel;
  /** The task no longer takes an answer. */
  readOnly: boolean;
  pending: boolean;
  /** Why the backend refused the last answer, in its own words. */
  refusal: string | null;
  onSubmit: (answer: ClaimStatusHoldAnswer) => void;
};

/**
 * The claim-status hold (V3-451 step 5, V3-496): the client's claims were
 * listed under one mixed question, so none is used until each has a status.
 */
export function ClaimStatusHoldForm({ model, readOnly, pending, refusal, onSubmit }: ClaimStatusHoldFormProps) {
  const [entries, setEntries] = useState<Record<string, ClaimStatusEntry | undefined>>({});
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const disabled = readOnly || pending;

  const setEntry = (claim: string, entry: ClaimStatusEntry) => {
    setError(null);
    setEntries((current) => ({ ...current, [claim]: entry }));
  };

  const submit = () => {
    const built = buildClaimStatusHoldAnswer({ model, entries, notes });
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
        <CardTitle>Give Each Claim A Status</CardTitle>
        <CardDescription>
          {model.clientName ?? 'The client'} listed these claims under one question that mixed claims it makes, claims
          to avoid and disclaimers, so none is used until each has a status.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {model.claims.map((claim, index) => {
          const entry = entries[claim];
          return (
            <div key={claim} className="space-y-3 rounded-xl border border-border p-3">
              <p className="text-sm text-foreground">&ldquo;{claim}&rdquo;</p>
              <RadioGroup
                value={entry?.status}
                onValueChange={(value) => setEntry(claim, { status: value as ClaimStatus, proof: entry?.proof })}
                disabled={disabled}
                className="gap-2"
              >
                {CLAIM_STATUS_CHOICES.map((choice) => (
                  <div key={choice.status} className="flex items-start gap-2">
                    <RadioGroupItem value={choice.status} id={`claim-${index}-${choice.status}`} className="mt-0.5" />
                    <Label htmlFor={`claim-${index}-${choice.status}`} className="flex flex-col items-start gap-0.5">
                      <span>{choice.label}</span>
                      <span className="text-xs font-normal text-muted-foreground">{choice.description}</span>
                    </Label>
                  </div>
                ))}
              </RadioGroup>
              {entry?.status === 'with_proof' ? (
                <div className="space-y-1.5 pl-6">
                  <Label htmlFor={`claim-${index}-proof`}>The proof the client names (optional)</Label>
                  <Input
                    id={`claim-${index}-proof`}
                    value={entry.proof ?? ''}
                    disabled={disabled}
                    maxLength={CLAIM_STATUS_TEXT_MAX_LENGTH}
                    placeholder="For example: a published study, a registration number."
                    onChange={(event) => setEntry(claim, { status: 'with_proof', proof: event.target.value })}
                  />
                </div>
              ) : null}
            </div>
          );
        })}

        <div className="space-y-1.5">
          <Label htmlFor="claim-status-notes">Notes (optional)</Label>
          <Textarea
            id="claim-status-notes"
            value={notes}
            disabled={disabled}
            maxLength={CLAIM_STATUS_NOTES_MAX_LENGTH}
            placeholder="Where the statuses come from: the client's answer, a compliance review."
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
            The statuses are kept on the run. The narrative and section selection then run again with them.
          </p>
          <Button type="button" disabled={disabled} onClick={submit}>
            {pending ? 'Submitting…' : 'Submit'}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
