import { describe, expect, test } from 'bun:test';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// Old display strings that must not appear in the built front end.
// Third-party product descriptions and the "AI" catalogue category are kept on purpose and are not listed here.
const OLD = [
  'Populate With AI', 'Populate Hub With AI', 'Improve with AI', 'Request AI', 'Pending AI',
  'AI Suggestions', 'AI suggestions', 'AI proposals', 'AI Proposals', 'AI proposal queue', 'AI proposals awaiting approval',
  'All AI proposals have been reviewed', 'Review AI-generated values', 'AI-inferred',
  'Effortless Workspace AI', 'Advisory AI', 'AI & Automation Context', 'AI safety preprocessing',
  'AI Agents', 'AI agents', 'Run an AI agent', 'AI agent workflow builder', 'Concludo AI Agent',
  'Meeting AI Agent', 'AI Agent Runtime', 'Invoke AI Agent', 'Consider running AI enrichment',
  'AI-Generated External Message with Approval', 'AI External Message with Approval',
  'Drafts customer updates via AI agent', 'Used by AI agents', 'Approved AI update', 'Smart Scan Active',
  'Concludo Intelligence (Australian English)', 'Intelligent Automation',
];
const NEW = [
  'Fill from your records', 'Request a suggestion', 'Not available yet',
  'Works with your Workspace', 'Suggestion queue', 'Suggestions awaiting approval', 'Run a Concludo agent',
  'Pending suggestions',
];
const dist = join(import.meta.dir, '..', 'dist', 'assets');
const built = existsSync(dist);
const bundle = built
  ? readdirSync(dist).filter((f) => f.endsWith('.js')).map((f) => readFileSync(join(dist, f), 'utf8')).join('\n')
  : '';

describe('Wording sweep v53 (built bundle)', () => {
  test('a built bundle exists (run vite build first)', () => {
    expect(built).toBe(true);
  });
  for (const s of OLD) {
    test(`old string absent: ${s}`, () => {
      if (!built) return;
      expect(bundle.includes(s)).toBe(false);
    });
  }
  for (const s of NEW) {
    test(`new string present: ${s}`, () => {
      if (!built) return;
      expect(bundle.includes(s)).toBe(true);
    });
  }
  test('old strings are also absent from the source text (comments ignored), including code not in the client bundle', () => {
    const root = join(import.meta.dir, '..', 'src');
    const hits: string[] = [];
    const walk = (d: string) => {
      for (const e of readdirSync(d, { withFileTypes: true })) {
        const p = join(d, e.name);
        if (e.isDirectory()) { if (e.name !== '__tests__') walk(p); continue; }
        if (!/\.(ts|tsx)$/.test(e.name) || /\.test\./.test(e.name) || e.name === 'reportAssets.ts') continue;
        const t = readFileSync(p, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
        for (const s of OLD) if (t.includes(s)) hits.push(`${p.replace(root, 'src')}: ${s}`);
      }
    };
    walk(root);
    expect(hits).toEqual([]);
  });
  test('the three Knowledge Hub buttons are disabled with the reason', () => {
    const src = readFileSync(join(import.meta.dir, '..', 'src/pages/crm/OrganisationKnowledgeHubPage.tsx'), 'utf8');
    expect((src.match(/title="Not available yet"/g) || []).length).toBe(3);
    expect(src.includes('setShowEnrichModal(true)')).toBe(false);
  });
});
