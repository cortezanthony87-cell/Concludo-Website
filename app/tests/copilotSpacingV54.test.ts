import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const css = readFileSync('src/styles/copilot-bright.css', 'utf8');
const page = readFileSync('src/pages/copilot/CopilotPage.tsx', 'utf8');
const rule = (sel: string) => {
  const i = css.indexOf(sel + ' {');
  if (i < 0) return '';
  return css.slice(i, css.indexOf('}', i));
};

describe('Copilot spacing (v54)', () => {
  test('the panel is sized by the shell, not by a fixed 100vh calc', () => {
    expect(css).not.toMatch(/height:\s*calc\(100vh - 60px\)/);
    expect(rule('.cp')).toMatch(/flex:\s*1 1 0/);
    expect(rule('.cp')).not.toMatch(/min-height:\s*560px/);
  });
  test('the bare <main> padding from connectivity-bright.css is reset on the panel', () => {
    expect(rule('.cp-main')).toMatch(/padding:\s*0;/);
  });
  test('cards are packed to the top and equal height so labels and titles line up', () => {
    expect(rule('.cp-card')).toMatch(/align-content:\s*start/);
    expect(rule('.cp-cards')).toMatch(/align-items:\s*stretch/);
  });
  test('on mobile the panel stops above the fixed bottom bar', () => {
    expect(css).toMatch(/max-width: 899px[\s\S]*?\.main-content-area:has\(\.cp\)[^}]*padding-bottom: calc\(62px/);
  });
  test('the container-width answer layout from v52 is still there', () => {
    expect(css).toMatch(/container-type: inline-size/);
    expect(css).toMatch(/@container cpt \(max-width: 980px\)/);
  });
  test('conversation list cannot spin forever and does not rebuild the client on every profile refresh', () => {
    expect(page).toMatch(/took too long/);
    expect(page).toMatch(/\[userId, orgId, profTeamId, supabase\]/);
    expect(page).toMatch(/loadSeq/);
    expect(page).toMatch(/Could not load conversations\./);
  });
});
