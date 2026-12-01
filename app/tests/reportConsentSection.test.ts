import { describe, it, expect } from 'bun:test';
import { readFileSync } from 'fs';

const src = readFileSync(new URL('../src/features/meeting-output/studio.js', import.meta.url), 'utf8');

describe('Full report shows consent and statements to verify', () => {
  it('has a recording consent block in the attendance column', () => {
    expect(src).toContain('function consentHtml(m)');
    expect(src).toContain('${consentHtml(m)}<div class="d-lead">Sources</div>');
    expect(src).toContain('No recording consent request was found in this source.');
  });
  it('adds a statements to verify section only when there are statements', () => {
    expect(src).toContain("H('4a', 'Statements to verify'");
    expect(src).toContain('if (stvItems.length) b.push(');
  });
});
