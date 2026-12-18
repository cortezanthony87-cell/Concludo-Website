import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const css = readFileSync('src/styles/copilot-bright.css', 'utf8');
const page = readFileSync('src/pages/copilot/CopilotPage.tsx', 'utf8');
const cardsAt = css.indexOf('/* Compact starter cards (v56)');
const compactCards = css.slice(cardsAt, css.indexOf('}\n', css.indexOf('.cp-card .cp-card-d', cardsAt)) + 2);
const boxAt = css.indexOf('@container cpm');
const compactBox = css.slice(boxAt, css.indexOf('}\n', css.indexOf('.cp-hint-short { display: inline;', boxAt)) + 2);

describe('Copilot compact mode on short windows (v56)', () => {
  test('card descriptions stay in the page as a tooltip and as the accessible description', () => {
    expect(page).toContain('title={s.d}');
    expect(page).toContain('aria-describedby={`cp-card-d-${s.id}`}');
    expect(page).toContain('<span className="cp-card-d" id={`cp-card-d-${s.id}`}>{s.d}</span>');
  });
  test('every starter has an id for the description link', () => {
    const block = page.slice(page.indexOf('const STARTERS'), page.indexOf('const STAGES'));
    expect(block.match(/\{ id: '/g)?.length).toBe(4);
  });
  test('the description is hidden only inside the short thread query, with tighter padding and gap', () => {
    expect(compactCards).toMatch(/\.cp-card \.cp-card-d \{ display: none; \}/);
    expect(compactCards).toMatch(/\.cp-card \{ padding: 8px 12px; \}/);
    expect(compactCards).toContain('@container cpv (max-height: 511.9px)');
    expect(compactCards).toMatch(/\.cp-cards \{ gap: 10px; \}/);
    expect(css.slice(0, cardsAt)).not.toMatch(/\.cp-card-d \{ display: none/);
  });
  test('the thread trigger of v55 is unchanged', () => {
    expect(css).toMatch(/@container cpv \(max-height: 511\.9px\)/);
    expect(css).toMatch(/\.cp-thread \{ container-type: size; container-name: cpv; \}/);
  });
  test('the question box is compact by the height of the panel, not the thread', () => {
    expect(css).toMatch(/\.cp-main \{ container-type: size; container-name: cpm; \}/);
    expect(css).toMatch(/@container cpm \(max-height: 799\.9px\)/);
    // 800 stays below 844, the panel height at which the thread is 560 with the full composer, so no flip-flop
    expect(799.9).toBeLessThan(844);
  });
  test('compact question box starts at about 40px and the compact flag reaches the script', () => {
    expect(compactBox).toMatch(/\.cp-composer \{ --cp-compact: 1; \}/);
    expect(compactBox).toMatch(/\.cp-compose-row textarea \{ min-height: 40px; padding: 9px 14px; \}/);
  });
  test('compact hint is the short form and the full hint is unchanged', () => {
    expect(page).toContain('Enter to send, Shift and Enter for a new line. Copilot proposes. A person approves. It never sends or runs anything itself.');
    expect(page).toContain('<span className="cp-hint-short">Copilot proposes. A person approves.</span>');
    expect(css).toMatch(/\.cp-hint-short \{ display: none; \}/);
    expect(compactBox).toMatch(/\.cp-hint-full \{ display: none; \}/);
    expect(compactBox).toMatch(/\.cp-hint-short \{ display: inline; \}/);
  });
  test('the box grows with typing only when compact, up to the existing max height', () => {
    expect(page).toContain("cs.getPropertyValue('--cp-compact').trim() !== '1'");
    expect(page).toContain('if (el.rows !== 2) el.rows = 2;');
    expect(page).toContain('Math.min(el.scrollHeight + border, max)');
    expect(page).toContain('parseFloat(cs.maxHeight) || 160');
    expect(css).toMatch(/\.cp-compose-row textarea \{ flex: 1; min-height: 52px; max-height: 160px;/);
  });
  test('the box is refitted on typing and when the panel size changes', () => {
    expect(page).toContain('useLayoutEffect(() => { fitInput(); }, [input, fitInput]);');
    expect(page).toContain("closest('.cp-main')");
    expect(page).toContain('new ResizeObserver(() => fitInput())');
  });
  test('print leaves the panel as a normal block', () => {
    expect(css).toMatch(/\.cp-main \{ container-type: normal; \}/);
  });
  test('the tall-window rules of the cards and the box are untouched', () => {
    expect(css).toMatch(/\.cp-card \{ text-align: left; padding: 16px;/);
    expect(css).toMatch(/\.cp-cards \{ display: grid; gap: 12px;/);
    expect(css).toMatch(/\.cp-composer \{ padding: 12px 24px 16px;/);
  });
});
