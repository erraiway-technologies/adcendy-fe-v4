'use client';

import { useState } from 'react';
import { AlertCircle, Lock } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useEditOpsSectionText, useRewriteOpsSectionPassage } from '@/hooks/useOpsV2';
import type { SectionEditRefusal, SectionEditResult, SectionEditState } from '@/shared/types/opsV2';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

type Selection = { start: number; end: number };

/**
 * V3-482: the reviewer corrects a section's text by hand, or has the model
 * rewrite a passage they choose. Either is saved as a new version under a new
 * review task, after the same checks a generated version gets; a change to a
 * line written from the plan's data is applied wherever it prints (V3-584).
 * Mount it with the review task's id as its
 * key, so each version starts from its own text.
 */
export function SectionTextEditor(props: {
  sectionReviewTaskId: string;
  content: string;
  edit: SectionEditState | null | undefined;
  onSaved: (sectionReviewTaskId: string) => void;
}) {
  const { toast } = useToast();
  const editMutation = useEditOpsSectionText(props.sectionReviewTaskId);
  const rewriteMutation = useRewriteOpsSectionPassage(props.sectionReviewTaskId);
  const [text, setText] = useState(props.content);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [instruction, setInstruction] = useState('');
  const [notes, setNotes] = useState('');
  const [refusals, setRefusals] = useState<SectionEditRefusal[]>([]);
  const edit = props.edit;
  const heldFailures = edit?.heldFailures ?? [];
  const lockedLines = edit?.lockedLines ?? [];
  const available = Boolean(edit?.handEditAvailable);
  const changed = text !== props.content;
  const chosen = selection && !changed ? props.content.slice(selection.start, selection.end) : '';
  const busy = editMutation.isPending || rewriteMutation.isPending;

  const settle = (result: SectionEditResult) => {
    if (result.status === 'refused') {
      setRefusals(result.refusals);
      toast({
        title: 'Not saved',
        description: result.refusals.map((refusal) => refusal.message).join(' '),
        variant: 'destructive',
      });
      return;
    }
    setRefusals([]);
    toast({
      title: 'Saved as a new version',
      description:
        result.hardFailures.length > 0
          ? `It still fails ${result.hardFailures.length} check${result.hardFailures.length === 1 ? '' : 's'}; approval is held until it is fixed.`
          : 'Every check passed. Review the new version and approve it when it reads right.',
    });
    props.onSaved(result.sectionReviewTaskId);
  };

  const fail = (title: string, error: unknown) =>
    toast({
      title,
      description: error instanceof Error ? error.message : 'Unknown error',
      variant: 'destructive',
    });

  const saveEdit = async () => {
    try {
      settle(await editMutation.mutateAsync({ content: text, reviewerNotes: notes.trim() || undefined }));
    } catch (error) {
      fail('Save failed', error);
    }
  };

  const rewritePassage = async () => {
    if (!selection || !chosen.trim() || !instruction.trim()) {
      return;
    }
    try {
      settle(
        await rewriteMutation.mutateAsync({
          passage: chosen,
          start: selection.start,
          instruction: instruction.trim(),
          reviewerNotes: notes.trim() || undefined,
        }),
      );
    } catch (error) {
      fail('Rewrite failed', error);
    }
  };

  return (
    <div className="space-y-4">
      {heldFailures.length > 0 && (
        <div className="space-y-2 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm">
          <p className="flex items-center gap-2 font-medium text-destructive">
            <AlertCircle className="h-4 w-4" />
            Approval is held until {heldFailures.length === 1 ? 'this is' : 'these are'} fixed
          </p>
          <ul className="list-disc space-y-1 pl-5 text-foreground">
            {heldFailures.map((failure, index) => (
              <li key={`${failure.code}-${index}`}>{failure.message ?? failure.code}</li>
            ))}
          </ul>
        </div>
      )}

      {!edit?.editable ? (
        <p className="text-sm text-muted-foreground">
          This version is no longer open for review, so it cannot be edited.
        </p>
      ) : !available ? (
        <p className="text-sm text-muted-foreground">
          {edit?.handEditUnavailableReason ??
            "This version cannot be checked against the lines written from the plan's data, so it cannot be edited by hand. Ask for a change instead."}
        </p>
      ) : (
        <>
          <div className="space-y-2">
            <Label htmlFor="section-text">Section text</Label>
            <Textarea
              id="section-text"
              value={text}
              onChange={(event) => setText(event.target.value)}
              onSelect={(event) => {
                const target = event.currentTarget;
                setSelection(
                  target.selectionEnd > target.selectionStart
                    ? { start: target.selectionStart, end: target.selectionEnd }
                    : null,
                );
              }}
              rows={20}
              className="font-mono text-xs"
            />
            {lockedLines.length > 0 && (
              <details className="text-xs text-muted-foreground">
                <summary className="flex cursor-pointer items-center gap-1">
                  <Lock className="h-3 w-3" />
                  {lockedLines.length} line{lockedLines.length === 1 ? ' is' : 's are'} written from the plan&apos;s
                  data: a change to {lockedLines.length === 1 ? 'it' : 'them'} is applied wherever the same text prints in
                  the kit
                </summary>
                <pre className="mt-2 max-h-[200px] overflow-auto whitespace-pre-wrap rounded-md border border-border bg-background p-2">
                  {lockedLines.join('\n')}
                </pre>
              </details>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="section-edit-notes">Reviewer notes (optional)</Label>
            <Input
              id="section-edit-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="why the text changed"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void saveEdit()} disabled={!changed || busy}>
              {editMutation.isPending ? 'Saving...' : 'Save my edit'}
            </Button>
            <Button variant="outline" onClick={() => setText(props.content)} disabled={!changed || busy}>
              Undo my changes
            </Button>
          </div>

          <div className="space-y-2 rounded-md border border-border bg-background p-3">
            <p className="text-sm font-medium text-foreground">Rewrite a passage with AI</p>
            <p className="text-xs text-muted-foreground">
              {changed
                ? 'Save or undo your own changes first; a rewrite starts from the saved text.'
                : chosen.trim()
                  ? `Selected: "${chosen.length > 160 ? `${chosen.slice(0, 160)}...` : chosen}"`
                  : 'Select the text to rewrite in the box above. Only that text changes; the rest stays exactly as it is.'}
            </p>
            <Input
              value={instruction}
              onChange={(event) => setInstruction(event.target.value)}
              placeholder="What should change in the selected text?"
              disabled={changed}
            />
            <Button
              variant="outline"
              onClick={() => void rewritePassage()}
              disabled={changed || !chosen.trim() || !instruction.trim() || busy}
            >
              {rewriteMutation.isPending ? 'Rewriting...' : 'Rewrite selected text'}
            </Button>
          </div>

          {refusals.length > 0 && (
            <div className="space-y-3 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm">
              {refusals.map((refusal, index) => (
                <div key={`${refusal.code}-${index}`} className="space-y-1">
                  <p className="text-foreground">{refusal.message}</p>
                  {refusal.lines.length > 0 && (
                    <pre className="max-h-[160px] overflow-auto whitespace-pre-wrap rounded border border-border bg-background p-2 text-xs">
                      {refusal.lines.join('\n')}
                    </pre>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
