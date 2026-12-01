import { getActionBucket, ActionBucketItem } from './actionBuckets';

/**
 * Plans: actions that came from one imported plan document, grouped so the
 * Hub can show a plan, its stages and how much of it is done.
 *
 * Nothing here writes to the database. It reads fields the import already
 * stored (provenance.document_name and the description lines "Stage:",
 * "Done when:", "Stated timing:" and "Source:").
 */

export interface PlanActionLike extends ActionBucketItem {
  action_title: string;
  action_description?: string | null;
  source_type?: string | null;
  provenance?: Record<string, unknown> | null;
}

export interface PlanFields {
  planKey: string | null;
  planLabel: string | null;
  ref: string | null;
  stage: string | null;
  doneWhen: string | null;
  statedTiming: string | null;
}

export interface PlanStageSummary {
  stage: string;
  total: number;
  completed: number;
  overdue: number;
}

export interface PlanSummary {
  planKey: string;
  planLabel: string;
  total: number;
  completed: number;
  overdue: number;
  dueToday: number;
  unscheduled: number;
  stages: PlanStageSummary[];
}

const REF_RE = /^\|\s*([A-Z]\d{2})\s*\|/;

/** "Concludo_Action_Plan_v1.docx" becomes "Concludo Action Plan v1". */
export function planLabelFromName(name: string): string {
  return name
    .replace(/\.[A-Za-z0-9]{2,5}$/, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function descLine(desc: string | null | undefined, label: string): string | null {
  if (!desc) return null;
  const m = desc.match(new RegExp('^' + label + ':\\s*(.+)$', 'mi'));
  return m ? m[1].trim() : null;
}

export function parsePlanFields(row: PlanActionLike): PlanFields {
  const prov = (row.provenance || null) as Record<string, unknown> | null;
  const docName = prov && typeof prov.document_name === 'string' ? prov.document_name : null;
  const quote = prov && typeof prov.quote === 'string' ? prov.quote : '';
  const refM = quote.match(REF_RE);
  const isPlan = row.source_type === 'imported_document' && !!docName;
  return {
    planKey: isPlan ? docName : null,
    planLabel: isPlan && docName ? planLabelFromName(docName) : null,
    ref: refM ? refM[1] : null,
    stage: descLine(row.action_description, 'Stage'),
    doneWhen: descLine(row.action_description, 'Done when'),
    statedTiming: descLine(row.action_description, 'Stated timing'),
  };
}

/** Plain-words label for the Source column. */
export function sourceLabel(row: PlanActionLike): string {
  const t = row.source_type || '';
  if (t === 'imported_document') {
    const f = parsePlanFields(row);
    return f.planLabel ? `Plan: ${f.planLabel}` : 'Imported document';
  }
  if (t === 'meeting_output') return 'Meeting output';
  if (t === 'calendar') return 'Calendar';
  if (t === 'email') return 'Email';
  if (t === 'other') return 'Manual';
  return t ? t.replace(/_/g, ' ') : 'Meeting';
}

/**
 * A title that cannot stand alone, for example "Deliver it to others" or
 * "Decide and record each (A20)". The Hub marks these so they get fixed.
 */
export function isUnclearTitle(title: string): boolean {
  const t = (title || '').trim();
  if (!t) return true;
  if (/\([A-Z]\d{2}\)\s*\.?$/.test(t)) return true;
  const words = t.replace(/[.;:]+$/, '').split(/\s+/).filter(Boolean);
  if (/gate review$/i.test(t.replace(/[.;:]+$/, ''))) return false;
  if (words.length <= 3) return true;
  if (words.length <= 6 && /\b(it|them|each|this|that|these|those)\b/i.test(t)) return true;
  return false;
}

export function summarisePlans(rows: PlanActionLike[], now: Date = new Date()): PlanSummary[] {
  const plans = new Map<string, PlanSummary>();
  const stageIndex = new Map<string, Map<string, PlanStageSummary>>();
  const stageOrder = new Map<string, string[]>();

  for (const row of rows) {
    const f = parsePlanFields(row);
    if (!f.planKey || !f.planLabel) continue;
    let p = plans.get(f.planKey);
    if (!p) {
      p = {
        planKey: f.planKey,
        planLabel: f.planLabel,
        total: 0,
        completed: 0,
        overdue: 0,
        dueToday: 0,
        unscheduled: 0,
        stages: [],
      };
      plans.set(f.planKey, p);
      stageIndex.set(f.planKey, new Map());
      stageOrder.set(f.planKey, []);
    }
    const bucket = getActionBucket(row, now);
    p.total += 1;
    if (bucket === 'Completed') p.completed += 1;
    if (bucket === 'Overdue') p.overdue += 1;
    if (bucket === 'Due today') p.dueToday += 1;
    if (!row.due_date && bucket !== 'Completed') p.unscheduled += 1;

    const stageName = f.stage || 'No stage stated';
    const sIdx = stageIndex.get(f.planKey)!;
    let s = sIdx.get(stageName);
    if (!s) {
      s = { stage: stageName, total: 0, completed: 0, overdue: 0 };
      sIdx.set(stageName, s);
      stageOrder.get(f.planKey)!.push(stageName);
    }
    s.total += 1;
    if (bucket === 'Completed') s.completed += 1;
    if (bucket === 'Overdue') s.overdue += 1;
  }

  const out: PlanSummary[] = [];
  for (const [key, p] of plans) {
    const sIdx = stageIndex.get(key)!;
    p.stages = stageOrder.get(key)!.map((n) => sIdx.get(n)!);
    out.push(p);
  }
  return out.sort((a, b) => b.total - a.total);
}

export function matchesPlanFilter(
  row: PlanActionLike,
  filter: { planKey: string; stage?: string | null } | null
): boolean {
  if (!filter) return true;
  const f = parsePlanFields(row);
  if (f.planKey !== filter.planKey) return false;
  if (filter.stage && (f.stage || 'No stage stated') !== filter.stage) return false;
  return true;
}
