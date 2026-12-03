import type { DecisionRecord } from '../decisions/types';
import type { CreateActionInput } from './types';

/**
 * Builds the Action Hub record for a decision the meeting agreed.
 *
 * A decision is not a deadline. The agreed date goes in the description and
 * due_date stays empty, so the Hub never shows an invented due date. The
 * person can add a due date in the Hub afterwards.
 */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const DECISION_SOURCE_TYPE = 'decision';
const SUMMARY_MAX = 240;

export function agreedDateLabel(raw?: string | null): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw || '');
  if (!m) return null;
  const month = MONTHS[Number(m[2]) - 1];
  if (!month) return null;
  return `${Number(m[3])} ${month} ${m[1]}`;
}

function trimTo(text: string, max: number): string {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}...`;
}

/**
 * Imported plan decisions carry a section heading such as "15. Plan of Attack"
 * as their owner. That is a label, not a person, so it is left blank and the
 * person assigns a real owner in the Hub.
 */
export function isSectionLabelOwner(owner: string): boolean {
  return /^\s*\d+\s*[.)]/.test(owner);
}

export function buildActionFromDecision(dec: DecisionRecord, projectId?: string | null): CreateActionInput {
  const date = agreedDateLabel(dec.decision_date);
  const lead = date ? `Agreed ${date}.` : 'Agreed in a meeting.';
  const summary = dec.decision_summary ? ` ${trimTo(dec.decision_summary, SUMMARY_MAX)}` : '';
  const rawOwner = (dec.decision_owner || '').trim();
  const owner = isSectionLabelOwner(rawOwner) ? '' : rawOwner;
  return {
    project_id: projectId ?? dec.project_id ?? null,
    action_title: trimTo(dec.decision_title || 'Agreed decision', 200),
    action_description: `${lead}${summary}`,
    owner_name: owner || null,
    due_date: null,
    status: 'not_started',
    source_type: DECISION_SOURCE_TYPE,
    source_id: dec.id,
    source_output_id: dec.source_output_id ?? null,
    approval_state: 'manual',
  };
}
