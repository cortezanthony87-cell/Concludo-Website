import { describe, it, expect } from 'bun:test';
import {
  parsePlanFields,
  sourceLabel,
  isUnclearTitle,
  summarisePlans,
  matchesPlanFilter,
  planLabelFromName,
} from '../src/lib/actions/actionPlans';

const now = new Date('2026-12-01T00:00:00Z');

function plan(over: Record<string, unknown> = {}) {
  return {
    action_title: 'Day 90 gate review.',
    action_description:
      'Stage: Days 61 to 90: first paid Workspace accounts\nDone when: Gate scored and recorded\nSource: "| D08 | Day 90 gate review. |"',
    source_type: 'imported_document',
    provenance: {
      document_name: 'Concludo_Action_Plan_v1.docx',
      quote: '| D08 | Day 90 gate review. | Anthony | 23 Jan | Gate scored and recorded | ☐ |',
    },
    status: 'not_started',
    due_date: '2027-01-23',
    ...over,
  } as any;
}

describe('plans', () => {
  it('reads plan, reference, stage and done-when from an imported action', () => {
    const f = parsePlanFields(plan());
    expect(f.planKey).toBe('Concludo_Action_Plan_v1.docx');
    expect(f.planLabel).toBe('Concludo Action Plan v1');
    expect(f.ref).toBe('D08');
    expect(f.stage).toBe('Days 61 to 90: first paid Workspace accounts');
    expect(f.doneWhen).toBe('Gate scored and recorded');
  });

  it('a non-imported action has no plan', () => {
    const f = parsePlanFields({ action_title: 'Call Sam', source_type: 'other' } as any);
    expect(f.planKey).toBeNull();
    expect(f.ref).toBeNull();
  });

  it('labels sources in plain words', () => {
    expect(sourceLabel(plan())).toBe('Plan: Concludo Action Plan v1');
    expect(sourceLabel({ action_title: 'x', source_type: 'meeting_output' } as any)).toBe('Meeting output');
    expect(sourceLabel({ action_title: 'x', source_type: 'other' } as any)).toBe('Manual');
    expect(sourceLabel({ action_title: 'x', source_type: null } as any)).toBe('Meeting');
  });

  it('flags titles that cannot stand alone', () => {
    expect(isUnclearTitle('Deliver it to others')).toBe(true);
    expect(isUnclearTitle('Decide and record each (A20)')).toBe(true);
    expect(isUnclearTitle('Confirm Pro and above stays (G01)')).toBe(true);
    expect(isUnclearTitle('Day 90 gate review.')).toBe(false);
    expect(isUnclearTitle('Gate review')).toBe(false);
    expect(isUnclearTitle('Send the one-page brief to a Victorian commercial lawyer and obtain a written fixed-fee quote')).toBe(false);
  });

  it('summarises a plan with counts that match the shared bucket rule', () => {
    const rows = [
      plan(),
      plan({ action_title: 'Open Starter, Pro and Team at the founding rate', due_date: '2026-12-25' }),
      plan({ action_title: 'Convert the 5 design partners with a price conversation', due_date: '2026-11-08' }),
      plan({ action_title: 'Hire the first employee at the trigger', due_date: null }),
      plan({ action_title: 'Finish the security checklist evidence pack', due_date: '2026-11-05', status: 'completed' }),
      { action_title: 'Call Sam about the venue', source_type: 'other', status: 'not_started', due_date: '2026-11-01' },
    ] as any[];
    const out = summarisePlans(rows, now);
    expect(out.length).toBe(1);
    const p = out[0];
    expect(p.total).toBe(5);
    expect(p.completed).toBe(1);
    expect(p.overdue).toBe(1);
    expect(p.unscheduled).toBe(1);
    expect(p.stages.length).toBe(1);
    expect(p.stages[0].total).toBe(5);
  });

  it('filters rows by plan and stage', () => {
    const a = plan();
    const b = plan({ action_description: 'Stage: Year 2: build the Team and Enterprise motion' });
    const filter = { planKey: 'Concludo_Action_Plan_v1.docx', stage: 'Year 2: build the Team and Enterprise motion' };
    expect(matchesPlanFilter(a, filter)).toBe(false);
    expect(matchesPlanFilter(b, filter)).toBe(true);
    expect(matchesPlanFilter(a, null)).toBe(true);
  });

  it('turns file names into labels', () => {
    expect(planLabelFromName('Concludo_Action_Plan_v1.docx')).toBe('Concludo Action Plan v1');
  });
});
