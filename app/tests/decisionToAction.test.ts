import { describe, it, expect } from 'bun:test';
import { readFileSync } from 'fs';
import { buildActionFromDecision, agreedDateLabel, isSectionLabelOwner } from '../src/lib/actions/decisionToAction';

const dec: any = {
  id: 'd1', user_id: 'u', project_id: 'p1',
  decision_title: 'Move the print run to Thursday',
  decision_summary: 'Everyone agreed the printer needs the files a day earlier to hit the flyer deadline.',
  decision_reasoning: null, decision_owner: 'Sam', decision_date: '2026-12-02', source_output_id: 'o1',
};

describe('decision to action', () => {
  it('never invents a due date', () => {
    expect(buildActionFromDecision(dec).due_date).toBeNull();
  });
  it('carries the agreed date, owner and link back to the decision', () => {
    const a = buildActionFromDecision(dec, 'p9');
    expect(a.action_description).toContain('Agreed 2 Dec 2026.');
    expect(a.owner_name).toBe('Sam');
    expect(a.source_type).toBe('decision');
    expect(a.source_id).toBe('d1');
    expect(a.project_id).toBe('p9');
    expect(a.approval_state).toBe('manual');
  });
  it('trims long summaries and handles missing owner or date', () => {
    const a = buildActionFromDecision({ ...dec, decision_summary: 'word '.repeat(200), decision_owner: ' ', decision_date: null });
    expect(a.action_description!.length).toBeLessThan(270);
    expect(a.owner_name).toBeNull();
    expect(a.action_description!.startsWith('Agreed in a meeting.')).toBe(true);
    expect(agreedDateLabel('bad')).toBeNull();
  });
  it('leaves section-heading owners blank but keeps real names', () => {
    expect(buildActionFromDecision({ ...dec, decision_owner: '15. Plan of Attack' }).owner_name).toBeNull();
    expect(buildActionFromDecision({ ...dec, decision_owner: '3) Launch' }).owner_name).toBeNull();
    expect(buildActionFromDecision({ ...dec, decision_owner: 'Anthony' }).owner_name).toBe('Anthony');
    expect(isSectionLabelOwner('Sam')).toBe(false);
  });
  it('is wired into the decision card with a duplicate check', () => {
    const src = readFileSync('src/components/projects/bright/SavedProjectBrightView.tsx', 'utf8');
    expect(src).toContain('Save into Action Hub');
    expect(src).toContain('In Action Hub');
    expect(src).toMatch(/className="sp-btn"\s+data-testid="decision-save-to-hub"/);
    expect(src).toContain("eq('source_id', dec.id)");
  });
});
