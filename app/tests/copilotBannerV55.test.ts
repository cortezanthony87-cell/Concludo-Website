import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const css = readFileSync('src/styles/copilot-bright.css', 'utf8');
const page = readFileSync('src/pages/copilot/CopilotPage.tsx', 'utf8');

describe('Copilot slim banner on short thread areas (v55)', () => {
  test('the slim line carries the approved wording, bold first sentence', () => {
    expect(page).toContain('<p className="cp-hero-slim"><strong>Ask about your own records.</strong> Every answer shows where it came from.</p>');
  });
  test('the full banner text is unchanged', () => {
    expect(page).toContain('<h2>Ask about your own records</h2>');
    expect(page).toContain('Copilot reads your saved meetings, decisions, actions, risks and workflow records.');
  });
  test('the slim line is hidden by default and only shown inside the height query', () => {
    expect(css).toMatch(/\.cp-hero-slim \{ display: none; margin: 0; \}/);
    const q = css.slice(css.indexOf('@container cpv'));
    expect(q).toMatch(/\.cp-hero \{ display: none; \}/);
    expect(q).toMatch(/\.cp-hero-slim \{\s*display: block/);
  });
  test('the decision follows the height of the thread area (container query), not the window width', () => {
    expect(css).toMatch(/\.cp-thread \{ container-type: size; container-name: cpv; \}/);
    // thread area 560px border box = 512px content box (24px padding top and bottom)
    expect(css).toMatch(/@container cpv \(max-height: 511\.9px\)/);
    expect(css).not.toMatch(/@media[^{]*max-height[^{]*\{[^}]*cp-hero/);
  });
  test('print keeps the thread laid out normally', () => {
    expect(css).toMatch(/\.cp-thread \{ overflow: visible; padding: 0; container-type: normal; \}/);
  });
  test('the slim line only exists on the new conversation screen', () => {
    const i = page.indexOf('cp-hero-slim');
    expect(page.slice(page.lastIndexOf('messages.length === 0', i), i)).toContain('cp-welcome');
    expect(page.split('cp-hero-slim').length - 1).toBe(1);
  });
});
