import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * One rule for every route into the Action Hub (decision button, Review
 * suggestions, project view): an action is a duplicate when an active
 * (not deleted) row already exists in the same project with the same title
 * and the same due date (both empty counts as the same).
 */
export const DUPLICATE_MESSAGE = 'This has already been saved into the Action Hub.';

export function normaliseTitle(t?: string | null): string {
  return (t || '')
    .toLowerCase()
    .replace(/[\s ]+/g, ' ')
    .replace(/[.;:,!\s]+$/g, '')
    .trim();
}

function normaliseDue(d?: string | null): string {
  return (d || '').slice(0, 10);
}

export interface DuplicateProbe {
  project_id?: string | null;
  title: string;
  due_date?: string | null;
}

export function isSameAction(
  row: { action_title?: string | null; due_date?: string | null },
  probe: DuplicateProbe
): boolean {
  return (
    normaliseTitle(row.action_title) === normaliseTitle(probe.title) &&
    normaliseDue(row.due_date) === normaliseDue(probe.due_date)
  );
}

export async function findDuplicateAction(
  supabase: SupabaseClient,
  probe: DuplicateProbe
): Promise<{ id: string; action_title: string } | null> {
  if (!normaliseTitle(probe.title)) return null;
  let q = supabase
    .from('action_tracker')
    .select('id, action_title, due_date')
    .is('deleted_at', null);
  q = probe.project_id ? q.eq('project_id', probe.project_id) : q.is('project_id', null);
  const { data, error } = await q.limit(2000);
  if (error || !data) return null;
  const hit = (data as any[]).find((r) => isSameAction(r, probe));
  return hit ? { id: hit.id, action_title: hit.action_title } : null;
}

/**
 * Finish Hub: the database now refuses a second live action with the same
 * owner, title and due date (unique index action_tracker_no_live_duplicate).
 * A save that hits it must never show a raw database error, and the existing
 * row must stay as it is.
 */
export const ALREADY_IN_HUB_MESSAGE = 'This action is already in your Action Hub.';
export const DUPLICATE_INDEX_NAME = 'action_tracker_no_live_duplicate';

export function isDuplicateIndexError(err: any): boolean {
  if (!err || err.code !== '23505') return false;
  const text = `${err.message || ''} ${err.details || ''} ${err.hint || ''}`;
  return text.includes(DUPLICATE_INDEX_NAME);
}

export interface BulkInsertResult<T> {
  inserted: T[];
  skipped: number;
  error: { message: string; code?: string } | null;
}

/**
 * Bulk path: try one insert; if the unique index rejects the batch, save the
 * rows one at a time, skip the ones that are already in the Hub and count them.
 * Any other error stops the run and is returned with whatever was saved.
 */
export async function insertActionsSkippingDuplicates<T extends Record<string, any>>(
  supabase: SupabaseClient,
  records: T[]
): Promise<BulkInsertResult<T>> {
  if (records.length === 0) return { inserted: [], skipped: 0, error: null };
  const bulk = await supabase.from('action_tracker').insert(records as any);
  if (!bulk.error) return { inserted: records, skipped: 0, error: null };
  if (!isDuplicateIndexError(bulk.error)) {
    return { inserted: [], skipped: 0, error: { message: bulk.error.message, code: bulk.error.code } };
  }
  const inserted: T[] = [];
  let skipped = 0;
  for (const rec of records) {
    const one = await supabase.from('action_tracker').insert(rec as any);
    if (!one.error) {
      inserted.push(rec);
    } else if (isDuplicateIndexError(one.error)) {
      skipped += 1;
    } else {
      return { inserted, skipped, error: { message: one.error.message, code: one.error.code } };
    }
  }
  return { inserted, skipped, error: null };
}

export function skippedNote(skipped: number): string {
  return skipped > 0
    ? ` ${skipped} ${skipped === 1 ? 'action was' : 'actions were'} already in your Action Hub and ${skipped === 1 ? 'was' : 'were'} skipped.`
    : '';
}
