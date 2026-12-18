'use client';

import type { SectionEvidencePanel as SectionEvidencePanelData } from '@/shared/types/opsV2';

/**
 * V3-549: what a section was written from, beside its text. The figures the
 * section prints that none of its inputs holds come first: they are the ones
 * to check before approving.
 */
export function SectionEvidencePanel({ evidence }: { evidence: SectionEvidencePanelData | null | undefined }) {
  if (!evidence) {
    return <p className="text-sm text-muted-foreground">The inputs this section was written from are not available.</p>;
  }
  return (
    <div className="space-y-4" data-testid="section-evidence-panel">
      <div className="rounded-md border border-border bg-background p-3">
        <p className="text-sm font-medium text-foreground">Figures to check first</p>
        {evidence.figuresNotFound.length > 0 ? (
          <>
            <p className="mt-1 text-xs text-muted-foreground">
              The section prints these, and none of its inputs holds them. Each is worked out by the writer or not
              backed.
            </p>
            <ul className="mt-2 flex flex-wrap gap-2" data-testid="section-evidence-not-found">
              {evidence.figuresNotFound.map((figure) => (
                <li
                  key={figure}
                  className="rounded border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-xs text-foreground"
                >
                  {figure}
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="mt-1 text-xs text-muted-foreground">
            Every sum of money and count over 100 in the section is in its inputs.
          </p>
        )}
      </div>
      <div className="max-h-[520px] space-y-2 overflow-auto pr-1">
        {evidence.groups.map((group) => (
          <details key={group.title} className="rounded-md border border-border bg-background">
            <summary className="cursor-pointer px-3 py-2 text-sm font-medium text-foreground">
              {group.title}{' '}
              <span className="text-xs font-normal text-muted-foreground">({group.items.length + group.more})</span>
            </summary>
            <dl className="space-y-1 px-3 pb-3 text-xs">
              {group.items.map((item, index) => (
                <div key={`${item.label}-${index}`} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-2">
                  <dt className="text-muted-foreground">{item.label}</dt>
                  <dd className="break-words text-foreground">{item.value}</dd>
                </div>
              ))}
              {group.more > 0 ? <p className="pt-1 text-muted-foreground">and {group.more} more not shown</p> : null}
            </dl>
          </details>
        ))}
      </div>
    </div>
  );
}
