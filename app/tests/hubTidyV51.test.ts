import { describe, it, expect } from 'bun:test';
import JSZip from 'jszip';
import PptxGenJS from 'pptxgenjs';
import { DECK_SAMPLE } from '../src/features/meeting-output/deckSample';
import { renderDeckPptx } from '../src/lib/outputs/deck';
import { sanitizePptxPackageBlob } from '../src/lib/outputs/timeline/renderTimelinePptx';
import { fromMeetingRecord, planTimeline, renderTimeline } from '../src/lib/outputs/timeline/timelineDeck';
import {
  DUPLICATE_MESSAGE, ALREADY_IN_HUB_MESSAGE, findDuplicateAction, isSameAction,
} from '../src/lib/actions/duplicateGuard';

// Fake client that records every filter and returns rows that match them.
function recordingClient(rows: any[], userId: string | null = 'u1') {
  const calls: string[] = [];
  let userEq: string | null = null;
  const chain: any = {
    select: () => chain,
    is: (c: string, v: any) => { calls.push(`is:${c}:${v}`); return chain; },
    eq: (c: string, v: any) => { calls.push(`eq:${c}:${v}`); if (c === 'user_id') userEq = v; return chain; },
    limit: () => Promise.resolve({
      data: rows.filter((r) => (!calls.includes('is:archived_at:null') || !r.archived_at) && (!userEq || r.user_id === userEq)),
      error: null,
    }),
  };
  return { calls, client: { from: () => chain, auth: { getSession: async () => ({ data: { session: userId ? { user: { id: userId } } : null } }) } } as any };
}

describe('Hub Tidy item 2: one wording and a pre-check that matches the database rule', () => {
  it('uses one message everywhere', () => {
    expect(DUPLICATE_MESSAGE).toBe('This action is already in your Action Hub.');
    expect(ALREADY_IN_HUB_MESSAGE).toBe(DUPLICATE_MESSAGE);
  });
  it('the older wording is gone from the source', async () => {
    const { readFileSync } = await import('node:fs');
    const { execSync } = await import('node:child_process');
    const hits = execSync("grep -rn 'already been saved into the Action Hub' src || true").toString();
    expect(hits.trim()).toBe('');
    expect(readFileSync('src/lib/actions/duplicateGuard.ts', 'utf8')).toContain('skipped.');
  });
  it('title comparison matches lower(btrim(title)): trailing punctuation is a different title', () => {
    expect(isSameAction({ action_title: '  Send Minutes ', due_date: '2030-01-01' }, { title: 'send minutes', due_date: '2030-01-01' })).toBe(true);
    expect(isSameAction({ action_title: 'Send minutes.', due_date: '2030-01-01' }, { title: 'Send minutes', due_date: '2030-01-01' })).toBe(false);
  });
  it('ignores archived rows, as the index does', async () => {
    const { client } = recordingClient([{ id: 'x', user_id: 'u1', action_title: 'Send minutes', due_date: '2030-01-01', archived_at: '2026-12-01' }]);
    expect(await findDuplicateAction(client, { project_id: 'p1', title: 'Send minutes', due_date: '2030-01-01' })).toBeNull();
  });
  it('only compares the owner\'s own rows (explicit or signed-in user)', async () => {
    const rows = [{ id: 'x', user_id: 'other', action_title: 'Send minutes', due_date: '2030-01-01', archived_at: null }];
    expect(await findDuplicateAction(recordingClient(rows).client, { project_id: 'p1', title: 'Send minutes', due_date: '2030-01-01' })).toBeNull();
    expect(await findDuplicateAction(recordingClient(rows).client, { user_id: 'u1', project_id: 'p1', title: 'Send minutes', due_date: '2030-01-01' })).toBeNull();
    const own = [{ id: 'y', user_id: 'u1', action_title: 'Send minutes', due_date: '2030-01-01', archived_at: null }];
    expect((await findDuplicateAction(recordingClient(own).client, { project_id: 'p1', title: 'Send minutes', due_date: '2030-01-01' }))?.id).toBe('y');
  });
  it('compares inside one project, or both with no project', async () => {
    const a = recordingClient([]); await findDuplicateAction(a.client, { project_id: 'p1', title: 'x' });
    expect(a.calls).toContain('eq:project_id:p1');
    const b = recordingClient([]); await findDuplicateAction(b.client, { project_id: null, title: 'x' });
    expect(b.calls).toContain('is:project_id:null');
  });
});

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const assets = { bg: { cover: PNG, roadmap: PNG, grid: PNG, ridge: PNG, attention: PNG, close: PNG }, logo: PNG, logoAspect: 2.5 };
const BAD = /="(?:-?Infinity|NaN|-?\d+(?:\.\d+)?e[+-]\d+)"/i;
async function scan(blob: Blob) {
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  let n = 0;
  for (const name of Object.keys(zip.files).filter((f) => /^ppt\/.*\.xml$/.test(f))) {
    const xml = await zip.file(name)!.async('string');
    expect(BAD.test(xml)).toBe(false);
    n += [...xml.matchAll(/<a:outerShdw/g)].length;
  }
  return n;
}

describe('Hub Tidy item 4: every PowerPoint the app makes is checked', () => {
  it('Meeting output deck has no invalid number, in blob and node outputs', async () => {
    const r = await renderDeckPptx(PptxGenJS as any, DECK_SAMPLE as any, {}, 'blob');
    await scan(r.data as Blob);
    const nb = await renderDeckPptx(PptxGenJS as any, DECK_SAMPLE as any, {}, 'nodebuffer');
    expect(Buffer.isBuffer(nb.data)).toBe(true);
    expect((nb.data as Buffer).slice(0, 2).toString()).toBe('PK');
    const u8 = await renderDeckPptx(PptxGenJS as any, DECK_SAMPLE as any, {}, 'uint8array');
    expect(u8.data instanceof Uint8Array).toBe(true);
  });
  it('Meeting output timeline has valid shadows however many actions it has', async () => {
    for (const n of [4, 14]) {
      const rec: any = {
        meeting: { title: 'T', client_or_project: 'Client', date: '2026-11-16' },
        actions: Array.from({ length: n }, (_, i) => ({ id: `A${i}`, action: `Action ${i}`, owner: { status: 'stated', name: 'Alex' }, due_date: `2026-11-${String(17 + (i % 10)).padStart(2, '0')}`, due_date_status: 'stated' })),
        open_questions: [],
      };
      const input = fromMeetingRecord(rec, { nextMeeting: { date: '2026-12-02', timeLabel: '2:00 pm' } });
      const plan = planTimeline(input);
      const pptx = renderTimeline(PptxGenJS, input, plan, assets);
      const blob = await sanitizePptxPackageBlob(await pptx.write({ outputType: 'blob', compression: true }) as Blob);
      expect(await scan(blob)).toBeGreaterThan(0);
    }
  });
  it('the guard refuses a package with an invalid number and strips control characters', async () => {
    const mk = async (xml: string) => {
      const z = new JSZip();
      z.file('[Content_Types].xml', '<Types/>');
      z.file('ppt/slides/slide1.xml', xml);
      return await z.generateAsync({ type: 'blob' });
    };
    await expect(sanitizePptxPackageBlob(await mk('<a:outerShdw blurRad="Infinity"/>'))).rejects.toThrow(/invalid number/);
    await expect(sanitizePptxPackageBlob(await mk('<a:outerShdw dist="1.8e+99"/>'))).rejects.toThrow(/invalid number/);
    await expect(sanitizePptxPackageBlob(await mk('<a:outerShdw dir="NaN"/>'))).rejects.toThrow(/invalid number/);
    const ok = await sanitizePptxPackageBlob(await mk('<a:t>A\u0000B</a:t>'));
    const xml = await (await JSZip.loadAsync(await ok.arrayBuffer())).file('ppt/slides/slide1.xml')!.async('string');
    expect(xml).toBe('<a:t>AB</a:t>');
  });
  it('the deck node outputs also go through the guard (source check)', async () => {
    const { readFileSync } = await import('node:fs');
    const s = readFileSync('src/lib/outputs/deck/renderPptx.ts', 'utf8');
    expect(s).toContain('sanitizePptxPackageBlob(new Blob(');
    expect(s).not.toContain('NO_BORDER');
  });
});
