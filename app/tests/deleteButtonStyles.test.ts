import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const panel = readFileSync('src/components/account/DeleteAccountPanel.tsx', 'utf8');
const page = readFileSync('src/pages/DeleteAccountConfirmPage.tsx', 'utf8');
const css = readFileSync('src/styles/delete-account-buttons.css', 'utf8');

describe('delete account button styles (static)', () => {
  test('settings button keeps text, handler and gains the red class', () => {
    expect(panel).toMatch(/className=\{`\$\{quietBtn\} dacct-red`\} onClick=\{\(\) => setPhase\('open'\)\}>Delete my Concludo account<\/button>/);
  });
  test('send and cancel buttons in the panel are unchanged', () => {
    expect(panel).toContain('className={dangerBtn} disabled={phase === \'sending\'} onClick={send}');
    expect(panel).toContain('className={quietBtn} disabled={phase === \'sending\'} onClick={() => setPhase(\'idle\')}>Cancel</button>');
  });
  test('confirm button keeps handler, text, loading label and disabled rule', () => {
    expect(page).toContain('className="btn-secondary dacct-gold"');
    expect(page).toContain('onClick={confirm}');
    expect(page).toContain("'Deleting...' : 'Yes, delete my account permanently'");
    expect(page).toContain("disabled={phase === 'working' || phase === 'blocked' || phase === 'refused'}");
    expect(page).not.toContain('btn-danger');
  });
  test('cancel link is unchanged', () => {
    expect(page).toContain('<Link to="/settings" className="btn-secondary">Cancel</Link>');
  });
  test('css uses the brand colours and has focus rings', () => {
    expect(css).toContain('#B42318');
    expect(css).toContain('#E2B53C');
    expect(css).toContain('#16263F');
    expect(css).toContain('.dacct-gold:focus-visible');
    expect(css).toContain('.dacct-red:focus-visible');
  });
  test('button row has 16px of space above it on all screen sizes', () => {
    expect(css).toMatch(/\.dacct-actions \{\s*margin-top: 16px;/);
    expect(css).not.toMatch(/@media[^{]*\{[^}]*\.dacct-actions[^}]*margin-top/);
  });
});
