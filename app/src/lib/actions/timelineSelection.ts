// Selection of actions for the custom timeline report (Action Hub).
// Pure helpers. The selection lives in page state only: nothing here reads or writes the
// database, and picking never changes an action's status.
import type { ActionRecord } from './types';

export const TIMELINE_MIN_PICKS = 5;
export const TIMELINE_MAX_PICKS = 12;

export const TIMELINE_MESSAGES = {
  none: `Choose at least ${TIMELINE_MIN_PICKS} action items from the Status menu to build a timeline report.`,
  tooFew: (n: number) =>
    `${n} of ${TIMELINE_MAX_PICKS} picked. Choose at least ${TIMELINE_MIN_PICKS} action items to build a timeline report.`,
  ready: (n: number) => `${n} of ${TIMELINE_MAX_PICKS} picked. Ready to build your timeline report.`,
  max: `${TIMELINE_MAX_PICKS} of ${TIMELINE_MAX_PICKS} picked. That is the maximum. Remove one to add another.`,
} as const;

export interface PickResult {
  ids: string[];
  /** True when a pick was refused because the maximum is already reached. */
  refused: boolean;
}

/** Toggle one action. Removing is always allowed. Adding a 13th is refused. */
export function togglePick(current: readonly string[], id: string): PickResult {
  if (current.includes(id)) return { ids: current.filter((x) => x !== id), refused: false };
  if (current.length >= TIMELINE_MAX_PICKS) return { ids: [...current], refused: true };
  return { ids: [...current, id], refused: false };
}

export function canGenerateTimeline(count: number): boolean {
  return count >= TIMELINE_MIN_PICKS && count <= TIMELINE_MAX_PICKS;
}

/** The standing note for a count (empty string when nothing is picked). */
export function timelineSelectionNote(count: number): string {
  if (count <= 0) return '';
  return canGenerateTimeline(count) ? TIMELINE_MESSAGES.ready(count) : TIMELINE_MESSAGES.tooFew(count);
}

/** The note to show when Generate is clicked without a valid selection (null when it may proceed). */
export function blockedGenerateNote(count: number): string | null {
  if (canGenerateTimeline(count)) return null;
  return count <= 0 ? TIMELINE_MESSAGES.none : TIMELINE_MESSAGES.tooFew(count);
}

/**
 * Actions the export receives: exactly the picked ids that still exist in the loaded
 * (readable) list, in the list's own order. Scope and tab filters do not apply.
 */
export function resolvePickedActions(all: readonly ActionRecord[], pickedIds: readonly string[]): ActionRecord[] {
  const set = new Set(pickedIds);
  return all.filter((a) => set.has(a.id));
}
