/**
 * V3-590 (Sleepy Owl draft, 2026-12-18): a reopened wizard draft lost its
 * answer to 'What does a customer do to become your customer?'.
 *
 * The select primitive keeps a hidden native select for forms. When its value
 * changes it writes the value into that native select and fires a change
 * event; a saved answer arriving before the native options are in place reads
 * back as '' and the primitive reports '' as the new value - so the loaded
 * answer was cleared before the client touched it. No option can carry the
 * empty value, so a choice the client makes is never ''. A change to '' is
 * that echo, never an answer, and is not passed on.
 */
export function chosenSelectValue(value: string): string | null {
  return value === '' ? null : value;
}

/** The handler a select passes on: every choice, never the empty echo. */
export function forwardChosenSelectValue(
  onValueChange: ((value: string) => void) | undefined,
): ((value: string) => void) | undefined {
  if (!onValueChange) return undefined;
  return (value: string) => {
    const chosen = chosenSelectValue(value);
    if (chosen !== null) onValueChange(chosen);
  };
}
