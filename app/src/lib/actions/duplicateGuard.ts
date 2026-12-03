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
