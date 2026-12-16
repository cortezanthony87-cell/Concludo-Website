import { describe, it, expect } from 'bun:test';
import { readFileSync } from 'node:fs';
import JSZip from 'jszip';
import PptxGenJS from 'pptxgenjs';
import {
  buildTimelinePayloadFromActions,
  renderTimelinePptx,
  exportSanitizedPptxBlob,
  sanitizePptxPackageBlob,
  buildTimelineFileName,
} from '../src/lib/outputs/timeline';

const hub = readFileSync(new URL('../src/pages/actions/ActionHubPage.tsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/styles/action-hub.css', import.meta.url), 'utf8');
const mk = (i: number, extra: any = {}): any => ({
  id: `a${i}`, action_title: `Action ${i}`, status: 'not_started', priority: 'high',
  due_date: `2026-11-${String(1 + (i % 25)).padStart(2, '0')}`, user_id: 'u', ownership_type: 'personal', team_id: null,
  project_id: 'p1', projects: { id: 'p1', title: 'Concludo Operations' }, assigned_user_name: 'Anthony, Tax agent', ...extra,
});
const build = async (acts: any[]) => {
  const payload = buildTimelinePayloadFromActions(acts, { viewName: 'v', filterDescription: 'p', projectName: 'Concludo Operations' });
  const { pptx } = await renderTimelinePptx(PptxGenJS, payload);
  const blob = await exportSanitizedPptxBlob(pptx);
  return { payload, zip: await JSZip.loadAsync(await blob.arrayBuffer()) };
};

describe('v50 timeline package', () => {
  it('1. every shadow value is a valid in-range whole number, however many shapes there are', async () => {
    for (const n of [5, 12]) {
      const { zip } = await build(Array.from({ length: n }, (_, i) => mk(i + 1)));
      let seen = 0;
      for (const name of Object.keys(zip.files).filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f))) {
        const xml = await zip.file(name)!.async('string');
        for (const m of xml.matchAll(/<a:outerShdw[^>]*>/g)) {
          for (const a of m[0].matchAll(/(blurRad|dist|dir)="([^"]+)"/g)) {
            seen++;
            const v = Number(a[2]);
            expect(Number.isInteger(v) && v >= 0 && v < 2 ** 31).toBe(true);
          }
        }
      }
      expect(seen).toBeGreaterThan(0);
    }
  });
  it('2. no slide holds Infinity, NaN or exponent numbers in an attribute', async () => {
    const { zip } = await build(Array.from({ length: 8 }, (_, i) => mk(i + 1, { due_date: i % 2 ? null : '2026-11-05' })));
    for (const name of Object.keys(zip.files).filter((f) => /\.xml$/.test(f))) {
      const xml = await zip.file(name)!.async('string');
      expect(/="(?:-?Infinity|NaN|-?\d+(?:\.\d+)?e[+-]\d+)"/i.test(xml)).toBe(false);
    }
  });
  it('3. a NUL or control character in a title never reaches the XML', async () => {
    const { zip } = await build([mk(1, { action_title: 'bad\u0000title\u000bx' }), ...[2, 3, 4, 5].map((i) => mk(i))]);
    for (const name of Object.keys(zip.files).filter((f) => /^ppt\/.*\.xml$/.test(f))) {
      const xml = await zip.file(name)!.async('string');
      expect(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(xml)).toBe(false);
    }
  });
  it('4. a package with an invalid number is refused, not handed over', async () => {
    const z = new JSZip();
    z.file('[Content_Types].xml', '<Types/>');
    z.file('ppt/slides/slide1.xml', '<a:outerShdw blurRad="Infinity"/>');
    const blob = await z.generateAsync({ type: 'blob' });
    await expect(sanitizePptxPackageBlob(blob)).rejects.toThrow(/failed its check/);
  });
  it('5. file name always has project and date parts', () => {
    expect(buildTimelineFileName('Concludo Operations', '2026-12-16')).toBe('Concludo_Timeline_Concludo_Operations_2026_12_16.pptx');
    expect(buildTimelineFileName('Concludo Operations', '')).toMatch(/^Concludo_Timeline_Concludo_Operations_\d{4}_\d{2}_\d{2}\.pptx$/);
    expect(buildTimelineFileName('', 'bad')).toMatch(/^Concludo_Timeline_Actions_\d{4}_\d{2}_\d{2}\.pptx$/);
  });
  it('6. payload carries a YYYY-MM-DD date and the file name built from it has no empty part', () => {
    const p = buildTimelinePayloadFromActions([mk(1)], { viewName: 'v', projectName: 'Concludo Operations' });
    expect(p.exportedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(buildTimelineFileName(p.project, p.exportedOn)).not.toMatch(/__|_\.pptx/);
  });
});

describe('v50 Hub table', () => {
  it('7. the checkbox column is gone from the table (header, rows, colgroup, empty rows)', () => {
    expect(hub).not.toContain('aria-label="Select all"');
    expect(hub).not.toContain('aria-label={`Select task');
    const colgroup = hub.slice(hub.indexOf('<colgroup>'), hub.indexOf('</colgroup>'));
    expect(colgroup.match(/<col /g)!.length).toBe(10);
    expect(hub).not.toContain('colSpan={11}');
    expect(css).toMatch(/\.ach-table td:nth-child\(1\),\s*\.ach-table th:nth-child\(1\)/);
  });
  it('8. the separate candidate review checkboxes are untouched', () => {
    expect(hub).toContain('selectedCandidateIds');
    expect(hub).toContain('checked={!!selectedCandidateIds[c.id]}');
  });
  it('9. a read-only row can still open the Status menu to pick, while status options stay disabled', () => {
    expect(hub).not.toMatch(/disabled=\{!canEdit\.allowed\}\s*\n\s*title=\{canEdit\.reason\}\s*\n\s*onClick=\{\(e\) => \{\s*\n\s*e\.stopPropagation\(\);\s*\n\s*handleToggleMenu\('s-'/);
    expect((hub.match(/disabled=\{!canEdit\.allowed && !showTimelineButton\}/g) || []).length).toBe(2);
    expect((hub.match(/aria-disabled=\{!canEdit\.allowed \? true : undefined\}/g) || []).length).toBe(2);
    expect((hub.match(/if \(canEdit\.allowed\) handleSetStatus\(row, stVal\)/g) || []).length).toBe(4);
    expect(css).toContain('.ach-ddm-item[aria-disabled="true"]');
  });
});
