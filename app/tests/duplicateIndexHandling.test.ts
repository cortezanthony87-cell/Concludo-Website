import { describe, it, expect } from 'bun:test';
import { readFileSync } from 'fs';
import {
  ALREADY_IN_HUB_MESSAGE, DUPLICATE_INDEX_NAME, isDuplicateIndexError,
  insertActionsSkippingDuplicates, skippedNote,
} from '../src/lib/actions/duplicateGuard';
import { saveAction } from '../src/lib/actions/actionClient';
import { importActionBatch } from '../src/lib/actions/actionImport';

const dupErr = { code: '23505', message: `duplicate key value violates unique constraint "${DUPLICATE_INDEX_NAME}"` };

// Fake client: rejects a row when its title was already stored (the unique index).
function fakeDb(existing: string[] = []) {
  const stored = new Set(existing.map((t) => t.toLowerCase()));
  const calls: any[] = [];
  const client: any = {
    auth: { getUser: async () => ({ data: { user: { id: 'u1' } }, error: null }) },
    from: (table: string) => ({
      insert: (payload: any) => {
        const rows = Array.isArray(payload) ? payload : [payload];
        calls.push({ table, n: rows.length });
        const run = () => {
          if (table !== 'action_tracker') return { data: null, error: null };
          const seen = new Set<string>();
          for (const r of rows) {
            const k = String(r.action_title).toLowerCase();
            if (stored.has(k) || seen.has(k)) return { data: null, error: dupErr };
            seen.add(k);
          }
          rows.forEach((r) => stored.add(String(r.action_title).toLowerCase()));
          return { data: rows[0], error: null };
        };
        let memo: any;
        const once = () => (memo ??= run());
        return {
          then: (a: any, b: any) => Promise.resolve().then(once).then(a, b),
          select: () => ({ single: () => Promise.resolve().then(once) }),
        };
      },
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }), is: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }) }),
      delete: () => ({ eq: async () => ({ error: null }) }),
    }),
  };
  return { client, stored, calls };
}

describe('Finish Hub: duplicate index handling (B1)', () => {
  it('recognises only the 23505 on the guard index', () => {
    expect(isDuplicateIndexError(dupErr)).toBe(true);
    expect(isDuplicateIndexError({ code: '23505', message: 'duplicate key value violates unique constraint "action_tracker_pkey"' })).toBe(false);
    expect(isDuplicateIndexError({ code: '42501', message: DUPLICATE_INDEX_NAME })).toBe(false);
    expect(isDuplicateIndexError(null)).toBe(false);
  });
  it('message text is exactly as briefed', () => {
    expect(ALREADY_IN_HUB_MESSAGE).toBe('This action is already in your Action Hub.');
  });
  it('manual create: shows the friendly message with code "duplicate", never the raw error', async () => {
    const { client } = fakeDb(['Book the venue']);
    const res = await saveAction(client, { action_title: 'Book the venue' } as any);
    expect(res.data).toBeNull();
    expect(res.error?.message).toBe(ALREADY_IN_HUB_MESSAGE);
    expect((res.error as any).code).toBe('duplicate');
    expect(res.error?.message).not.toContain('violates');
  });
  it('manual create: a new title still saves', async () => {
    const { client } = fakeDb(['Book the venue']);
    const res = await saveAction(client, { action_title: 'Order the catering' } as any);
    expect(res.error).toBeNull();
  });
  it('bulk: skips rows already in the Hub, saves the rest, counts the skipped', async () => {
    const { client, stored } = fakeDb(['Existing one']);
    const out = await insertActionsSkippingDuplicates(client, [
      { action_title: 'Existing one' }, { action_title: 'New one' }, { action_title: 'new one' }, { action_title: 'Another' },
    ]);
    expect(out.error).toBeNull();
    expect(out.inserted.map((r) => r.action_title)).toEqual(['New one', 'Another']);
    expect(out.skipped).toBe(2);
    expect(stored.has('another')).toBe(true);
  });
  it('bulk: one clean insert when nothing is a duplicate', async () => {
    const { client, calls } = fakeDb();
    const out = await insertActionsSkippingDuplicates(client, [{ action_title: 'A' }, { action_title: 'B' }]);
    expect(out.skipped).toBe(0);
    expect(out.inserted.length).toBe(2);
    expect(calls.filter((c) => c.table === 'action_tracker').length).toBe(1);
  });
  it('bulk: a non-duplicate error stops the run and is returned', async () => {
    const client: any = { from: () => ({ insert: async () => ({ error: { code: '42501', message: 'permission denied' } }) }) };
    const out = await insertActionsSkippingDuplicates(client, [{ action_title: 'A' }]);
    expect(out.error?.message).toBe('permission denied');
    expect(out.inserted.length).toBe(0);
  });
  it('skipped note wording', () => {
    expect(skippedNote(0)).toBe('');
    expect(skippedNote(1)).toContain('1 action was already in your Action Hub');
    expect(skippedNote(3)).toContain('3 actions were already in your Action Hub');
  });
  it('import register: reports how many were skipped and still imports the rest', async () => {
    const { client } = fakeDb(['Existing one']);
    const rows: any[] = [
      { action: 'Existing one', owner: '', due_date: '', stage: '', due_text: '', done_when: '', origin: '', plan_source_line: '', evidence: '' },
      { action: 'Fresh one', owner: '', due_date: '', stage: '', due_text: '', done_when: '', origin: '', plan_source_line: '', evidence: '' },
    ];
    const res = await importActionBatch(client, 'u1', rows, null, 'plan.csv', 'csv text');
    expect(res.success).toBe(true);
    expect(res.count).toBe(1);
    expect(res.skipped).toBe(1);
    expect(res.warning).toContain('already in your Action Hub');
  });
  it('wired into every insert path and the screens that show the result', () => {
    const imp = readFileSync('src/lib/actions/actionImport.ts', 'utf8');
    expect(imp).toContain('insertActionsSkippingDuplicates');
    const doc = readFileSync('src/lib/actions/documentActionAgent.ts', 'utf8');
    expect(doc).toContain('insertActionsSkippingDuplicates');
    expect(doc).toContain('insertedIds.has(savedId)');
    const client = readFileSync('src/lib/actions/actionClient.ts', 'utf8');
    expect(client).toContain('isDuplicateIndexError(error)');
    const hub = readFileSync('src/pages/actions/ActionHubPage.tsx', 'utf8');
    expect(hub).toContain("showToast(saveErr.message || 'Could not save the action.')");
    const proj = readFileSync('src/pages/ProjectDetailPage.tsx', 'utf8');
    expect(proj).toContain("(quick.error as any)?.code === 'duplicate'");
    const view = readFileSync('src/components/projects/bright/SavedProjectBrightView.tsx', 'utf8');
    expect(view).toContain('setAddActionError');
  });
  it('no em or en dashes in the new code', () => {
    for (const f of ['src/lib/actions/duplicateGuard.ts']) {
      expect(/[\u2013\u2014]/.test(readFileSync(f, 'utf8'))).toBe(false);
    }
  });
});
