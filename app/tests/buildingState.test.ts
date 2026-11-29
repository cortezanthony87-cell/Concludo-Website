import { describe, it, expect } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const studio = readFileSync(resolve(__dirname, '../src/features/meeting-output/studio.js'), 'utf8');
const css = readFileSync(resolve(__dirname, '../src/features/meeting-output/meeting-output.css'), 'utf8');

describe('Build button loading state', () => {
  it('ignores a second click while a build is running', () => {
    expect(studio).toContain('let BUILDING = false;');
    expect(studio).toMatch(/async function generate\(\) \{\s*if \(BUILDING\) return;\s*BUILDING = true;/);
  });
  it('always clears the building flag before the final render', () => {
    expect(studio).toMatch(/BUILDING = false;\s*render\(\);\s*\}/);
  });
  it('disables both Build buttons and shows a spinner while building', () => {
    expect(studio.match(/srcs\.length && !BUILDING \? '' : 'disabled'/g)?.length).toBe(2);
    expect(studio.match(/Building your record/g)?.length).toBeGreaterThanOrEqual(3);
    expect(studio).toContain('cmo-spin');
  });
  it('warns the person not to click again', () => {
    expect(studio).toContain('Please do not click Build again');
    expect(studio).toContain('1 to 2 minutes');
  });
  it('keeps the signal refresh from re-enabling the button mid build', () => {
    expect(studio).toContain('btn.disabled = !srcs.length || BUILDING;');
  });
  it('has spinner styles with a reduced motion fallback', () => {
    expect(css).toContain('@keyframes cmo-spin');
    expect(css).toContain('prefers-reduced-motion');
    expect(css).toContain('.cmo-building-note');
  });
  it('adds no em or en dashes', () => {
    const note = studio.slice(studio.indexOf('function buildingNote'), studio.indexOf('async function generate'));
    expect(note).not.toMatch(/[–—]/);
    expect(css.slice(css.indexOf('Building state'))).not.toMatch(/[–—]/);
  });
});
