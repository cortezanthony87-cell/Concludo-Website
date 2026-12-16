import { describe, it, expect } from 'bun:test';
import { readFileSync } from 'node:fs';
import {
  togglePick,
  canGenerateTimeline,
  timelineSelectionNote,
  blockedGenerateNote,
  resolvePickedActions,
  TIMELINE_MESSAGES,
  TIMELINE_MIN_PICKS,
  TIMELINE_MAX_PICKS,
} from '../src/lib/actions/timelineSelection';
import { filterActionsByScope } from '../src/lib/actions/actionVisibility';
import { buildTimelinePayloadFromActions } from '../src/lib/outputs/timeline';

const ME = 'user-me';
const OTHER = 'user-other';
const mk = (i: number, extra: any = {}): any => ({
  id: `a${i}`,
  action_title: `Action ${i}`,
  status: 'not_started',
  priority: 'high',
  due_date: `2026-12-${String(10 + (i % 15)).padStart(2, '0')}`,
  user_id: ME,
  ownership_type: 'personal',
  team_id: null,
  project_id: 'p1',
  projects: { id: 'p1', title: 'Proj' },
  ...extra,
});
const all = Array.from({ length: 20 }, (_, i) => mk(i + 1));
const pick = (n: number) => {
  let ids: string[] = [];
  for (let i = 1; i <= n; i++) ids = togglePick(ids, `a${i}`).ids;
  return ids;
};

describe('Hub timeline picker', () => {
  it('1. 4 picks block generating and show the count note', () => {
    expect(canGenerateTimeline(4)).toBe(false);
    expect(timelineSelectionNote(4)).toBe('4 of 12 picked. Choose at least 5 action items to build a timeline report.');
    expect(blockedGenerateNote(4)).toBe('4 of 12 picked. Choose at least 5 action items to build a timeline report.');
  });
  it('2. 0 picks: click shows the choose-at-least-5 note and no standing note', () => {
    expect(timelineSelectionNote(0)).toBe('');
    expect(blockedGenerateNote(0)).toBe('Choose at least 5 action items from the Status menu to build a timeline report.');
  });
  it('3. 5 picks allow generating', () => {
    expect(TIMELINE_MIN_PICKS).toBe(5);
    expect(canGenerateTimeline(5)).toBe(true);
    expect(blockedGenerateNote(5)).toBeNull();
    expect(timelineSelectionNote(5)).toBe('5 of 12 picked. Ready to build your timeline report.');
  });
  it('4. 12 picks allow generating', () => {
    expect(TIMELINE_MAX_PICKS).toBe(12);
    expect(pick(12)).toHaveLength(12);
    expect(canGenerateTimeline(12)).toBe(true);
    expect(timelineSelectionNote(12)).toBe('12 of 12 picked. Ready to build your timeline report.');
  });
  it('5. a 13th pick is refused with the maximum message, and the list is unchanged', () => {
    const twelve = pick(12);
    const r = togglePick(twelve, 'a13');
    expect(r.refused).toBe(true);
    expect(r.ids).toEqual(twelve);
    expect(TIMELINE_MESSAGES.max).toBe('12 of 12 picked. That is the maximum. Remove one to add another.');
  });
  it('6. removing a pick at the maximum is allowed and frees a place', () => {
    const twelve = pick(12);
    const r = togglePick(twelve, 'a3');
    expect(r.refused).toBe(false);
    expect(r.ids).toHaveLength(11);
    expect(togglePick(r.ids, 'a13').ids).toHaveLength(12);
  });
  it('7. picking never changes the action records (status, priority, due date)', () => {
    const before = JSON.stringify(all);
    let ids: string[] = [];
    for (const a of all.slice(0, 7)) ids = togglePick(ids, a.id).ids;
    resolvePickedActions(all, ids);
    expect(JSON.stringify(all)).toBe(before);
  });
  it('8. clear selection empties the picks', () => {
    expect(pick(7).length).toBe(7);
    // Clearing is replacing the list with an empty one, as the page does.
    const cleared: string[] = [];
    expect(timelineSelectionNote(cleared.length)).toBe('');
    expect(canGenerateTimeline(cleared.length)).toBe(false);
  });
  it('9. picks survive a scope change and a pick outside the current scope still counts', () => {
    const rows = [
      mk(1), mk(2), mk(3),
      mk(4, { user_id: OTHER, ownership_type: 'team', team_id: 't1' }),
      mk(5, { user_id: OTHER, ownership_type: 'team', team_id: 't1' }),
      mk(6, { user_id: ME, ownership_type: 'team', team_id: 't1' }),
    ];
    const ids = ['a1', 'a4', 'a5', 'a6', 'a2'];
    const mine = filterActionsByScope(rows, 'my', ME, null).map((r: any) => r.id);
    expect(mine).not.toContain('a4');
    // The picked set is resolved from the full readable list, not the scoped list.
    expect(resolvePickedActions(rows, ids).map((r) => r.id).sort()).toEqual([...ids].sort());
    const teamScope = filterActionsByScope(rows, 'team', ME, null).map((r: any) => r.id);
    expect(teamScope).not.toContain('a1');
    expect(resolvePickedActions(rows, ids)).toHaveLength(5);
  });
  it('10. the export receives exactly the picked ids', () => {
    const ids = ['a2', 'a5', 'a7', 'a9', 'a11', 'a13'];
    const picked = resolvePickedActions(all, ids);
    expect(picked.map((a) => a.id).sort()).toEqual([...ids].sort());
    const payload = buildTimelinePayloadFromActions(picked as any, { viewName: 'Picked actions', filterDescription: 'chosen in the Action Hub' });
    expect(payload.actions.map((a) => a.id).sort()).toEqual([...ids].sort());
  });
  it('11. a pick for an action no longer in the readable list is dropped from the count', () => {
    const picked = resolvePickedActions(all.slice(0, 5), ['a1', 'a2', 'a3', 'a4', 'a5', 'a99']);
    expect(picked).toHaveLength(5);
  });
});

describe('Hub timeline picker wiring (source checks)', () => {
  const page = readFileSync(new URL('../src/pages/actions/ActionHubPage.tsx', import.meta.url), 'utf8');
  it('12. the Status menu has a divider and the two labels, in both table and card layouts', () => {
    expect((page.match(/ach-ddm-sep/g) || []).length).toBe(2);
    expect((page.match(/Remove from timeline report/g) || []).length).toBe(2);
    expect((page.match(/Build with timeline report/g) || []).length).toBe(2);
  });
  it('13. the Generate button no longer disables on an empty view and exports only picks', () => {
    expect(page).not.toMatch(/disabled=\{displayedActions\.length === 0\}\s*\n\s*title=\{\s*\n?\s*displayedActions\.length === 0\s*\n?\s*\? 'No actions in this view'/);
    expect(page).toContain('actions={timelinePickedActions}');
    expect(page).not.toContain('actions={displayedActions}');
  });
  it('14. the fixed floating scrollbar is gone and the note is a status region', () => {
    expect(page).not.toContain('className="ach-floating-scrollbar"');
    expect(page).toContain('role="status"');
  });
  it('15. picking writes nothing: the picker helpers do not import a database client', () => {
    const lib = readFileSync(new URL('../src/lib/actions/timelineSelection.ts', import.meta.url), 'utf8');
    expect(lib).not.toMatch(/supabase|fetch\(|localStorage/);
  });
  it('16. no em or en dashes in the new user-facing text', () => {
    const lib = readFileSync(new URL('../src/lib/actions/timelineSelection.ts', import.meta.url), 'utf8');
    expect(lib).not.toMatch(/[\u2013\u2014]/);
  });
});
