import { describe, it, expect } from 'bun:test';
import { readFileSync } from 'fs';

const page = readFileSync('src/pages/actions/ActionHubPage.tsx', 'utf8');
const sidebar = readFileSync('src/components/workspace/WorkspaceSidebar.tsx', 'utf8');

describe('Action Hub plans wiring', () => {
  it('uses the plan helpers for the filter, the strip, the title meta and the Source column', () => {
    expect(page).toContain("from '../../lib/actions/actionPlans'");
    expect(page).toContain('matchesPlanFilter(a as any, planFilter, planCtx)');
    expect(page).toContain('summarisePlans(');
    expect(page).toContain('sourceLabel(row as any)');
    expect(page).not.toContain("<td>{row.source_type || 'Meeting'}</td>");
  });

  it('plan filter is part of the displayed list dependencies', () => {
    expect(page).toMatch(/todayStr, planFilter, planCtx, recentOnly\]\)/);
  });

  it('keeps the shared bucket function for counts', () => {
    expect(page).toContain("from '../../lib/actions/actionBuckets'");
  });

  it('shows no AI badge on the Copilot row until a model is live', () => {
    expect(sidebar).not.toContain('>AI<');
  });

  it('no em or en dash in the new visible strings', () => {
    const added = ['Needs a clearer title', 'Clear plan filter', 'Done when:'];
    for (const t of added) expect(/[–—]/.test(t)).toBe(false);
    expect(/[–—]/.test(page.slice(page.indexOf('Plans strip'), page.indexOf('Saved View Tabs')))).toBe(false);
  });
});
