import { describe, it, expect } from 'bun:test';
import { readFileSync } from 'fs';
import { normaliseTitle, isSameAction, findDuplicateAction, DUPLICATE_MESSAGE } from '../src/lib/actions/duplicateGuard';

function fakeSupabase(rows: any[]) {
  const chain: any = {
    select: () => chain, is: () => chain, eq: () => chain,
    limit: () => Promise.resolve({ data: rows, error: null }),
  };
  return { from: () => chain } as any;
}

describe('duplicate guard', () => {
  it('normalises case, spacing and trailing punctuation', () => {
    expect(normaliseTitle('  Log Template;  first customer story. ')).toBe('log template; first customer story');
  });
  it('same title and same date is a duplicate; different date is not', () => {
    const row = { action_title: 'Book the venue', due_date: '2026-12-10' };
    expect(isSameAction(row, { title: 'book the venue', due_date: '2026-12-10' })).toBe(true);
    expect(isSameAction(row, { title: 'Book the venue', due_date: '2026-12-11' })).toBe(false);
    expect(isSameAction({ action_title: 'A', due_date: null }, { title: 'a', due_date: null })).toBe(true);
    expect(isSameAction({ action_title: 'A', due_date: null }, { title: 'a', due_date: '2026-12-10' })).toBe(false);
  });
  it('finds an existing active row and returns nothing when absent', async () => {
    const sb = fakeSupabase([{ id: 'x1', action_title: 'Log template; first customer story', due_date: null }]);
    expect((await findDuplicateAction(sb, { project_id: 'p', title: 'Log template; first customer story' }))?.id).toBe('x1');
    expect(await findDuplicateAction(sb, { project_id: 'p', title: 'Something else' })).toBeNull();
    expect(await findDuplicateAction(sb, { project_id: 'p', title: '   ' })).toBeNull();
  });
  it('message says what the person needs to know', () => {
    expect(DUPLICATE_MESSAGE).toBe('This has already been saved into the Action Hub.');
  });
  it('guard is wired into Review suggestions, the Hub panel and the project view', () => {
    const cand = readFileSync('src/lib/actions/actionCandidates.ts', 'utf8');
    expect(cand).toContain('findDuplicateAction');
    expect(cand).toContain("err.code = 'duplicate'");
    const hub = readFileSync('src/pages/actions/ActionHubPage.tsx', 'utf8');
    expect(hub).toContain("res?.error?.code === 'duplicate'");
    expect(hub).toContain('Already in the Action Hub, not saved again');
    const view = readFileSync('src/components/projects/bright/SavedProjectBrightView.tsx', 'utf8');
    expect(view).toContain('findDuplicateAction');
    expect(view).toContain("res.error.code === 'duplicate'");
  });
});
