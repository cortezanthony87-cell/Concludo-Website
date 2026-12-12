import { describe, it, expect } from 'bun:test';
import { readFileSync } from 'node:fs';
import {
  visibilityOf,
  visibilityLabel,
  canChooseVisibility,
  resolveSaveOwnership,
  filterActionsByScope,
  setActionVisibility,
  SHARE_ASSIGNEE_CONFIRM,
} from '../src/lib/actions/actionVisibility';
import { saveAction } from '../src/lib/actions/actionClient';

const ME = 'user-me';
const OTHER = 'user-other';
const TEAM = 'team-1';

function fakeSupabase(project: any) {
  const inserted: any[] = [];
  const rpcCalls: any[] = [];
  const chain = (table: string): any => {
    const c: any = {
      select: () => c,
      eq: () => c,
      is: () => c,
      maybeSingle: async () => ({ data: table === 'projects' ? project : null, error: null }),
      single: async () => ({ data: { id: 'new-action', ...(inserted[inserted.length - 1] || {}) }, error: null }),
      insert: (row: any) => {
        if (table === 'action_tracker') inserted.push(row);
        return c;
      },
      then: (res: any) => res({ data: null, error: null }),
    };
    return c;
  };
  return {
    inserted,
    rpcCalls,
    client: {
      auth: { getUser: async () => ({ data: { user: { id: ME } }, error: null }) },
      from: (t: string) => chain(t),
      rpc: async (fn: string, args: any) => {
        rpcCalls.push({ fn, args });
        return { error: null };
      },
    } as any,
  };
}

describe('v40 Personal or Shared actions', () => {
  it('1. Personal is the default; Shared needs a team row with a team id', () => {
    expect(visibilityOf({ ownership_type: 'personal', team_id: null })).toBe('personal');
    expect(visibilityOf({ ownership_type: 'personal', team_id: TEAM })).toBe('personal');
    expect(visibilityOf({ ownership_type: 'team', team_id: null })).toBe('personal');
    expect(visibilityOf({ ownership_type: 'team', team_id: TEAM })).toBe('shared');
    expect(visibilityLabel({})).toBe('Personal');
    expect(visibilityLabel({ ownership_type: 'team', team_id: TEAM })).toBe('Shared');
  });

  it('2. the choice is offered only when the project has a team', () => {
    expect(canChooseVisibility(null)).toBe(false);
    expect(canChooseVisibility({ ownership_type: 'personal', team_id: null })).toBe(false);
    expect(canChooseVisibility({ ownership_type: 'team', team_id: TEAM })).toBe(true);
  });

  it('3. resolveSaveOwnership defaults to Personal and never shares without a team project', () => {
    const teamProject = { ownership_type: 'team', team_id: TEAM };
    expect(resolveSaveOwnership(undefined, teamProject)).toEqual({ ownership_type: 'personal', team_id: null });
    expect(resolveSaveOwnership('personal', teamProject)).toEqual({ ownership_type: 'personal', team_id: null });
    expect(resolveSaveOwnership('shared', teamProject)).toEqual({ ownership_type: 'team', team_id: TEAM });
    expect(resolveSaveOwnership('shared', { ownership_type: 'personal', team_id: null })).toEqual({ ownership_type: 'personal', team_id: null });
    expect(resolveSaveOwnership('shared', null)).toEqual({ ownership_type: 'personal', team_id: null });
  });

  it('4. scope filters: My uses user_id explicitly, Team shows shared rows only', () => {
    const rows = [
      { id: 'a', user_id: ME, ownership_type: 'personal', team_id: null },
      { id: 'b', user_id: ME, ownership_type: 'team', team_id: TEAM },
      { id: 'c', user_id: OTHER, ownership_type: 'team', team_id: TEAM },
      { id: 'd', user_id: OTHER, ownership_type: 'personal', team_id: null, assigned_user_id: ME },
    ];
    expect(filterActionsByScope(rows, 'my', ME).map((r) => r.id)).toEqual(['a', 'b']);
    expect(filterActionsByScope(rows, 'my', null)).toEqual([]);
    expect(filterActionsByScope(rows, 'team', ME).map((r) => r.id)).toEqual(['b', 'c']);
    expect(filterActionsByScope(rows, 'all', ME).length).toBe(4);
  });

  it('5. saveAction saves Personal by default, even in a team project', async () => {
    const f = fakeSupabase({ ownership_type: 'team', team_id: TEAM });
    await saveAction(f.client, { action_title: 'Plain action', project_id: 'p1' });
    expect(f.inserted[0].ownership_type).toBe('personal');
    expect(f.inserted[0].team_id).toBeNull();
  });

  it('6. saveAction no longer turns a passed team_id into a Shared action', async () => {
    const f = fakeSupabase({ ownership_type: 'team', team_id: TEAM });
    await saveAction(f.client, { action_title: 'With team id', project_id: 'p1', team_id: TEAM });
    expect(f.inserted[0].ownership_type).toBe('personal');
  });

  it('7. saveAction shares only when asked and the project has a team', async () => {
    const f = fakeSupabase({ ownership_type: 'team', team_id: TEAM });
    await saveAction(f.client, { action_title: 'Shared one', project_id: 'p1', visibility: 'shared' });
    expect(f.inserted[0].ownership_type).toBe('team');
    expect(f.inserted[0].team_id).toBe(TEAM);
    const g = fakeSupabase({ ownership_type: 'personal', team_id: null });
    await saveAction(g.client, { action_title: 'No team', project_id: 'p2', visibility: 'shared' });
    expect(g.inserted[0].ownership_type).toBe('personal');
  });

  it('8. setActionVisibility calls the audited server function with the right arguments', async () => {
    const f = fakeSupabase(null);
    const r = await setActionVisibility(f.client, 'act-1', 'personal');
    expect(r.error).toBeNull();
    expect(f.rpcCalls).toEqual([{ fn: 'set_action_visibility', args: { p_action_id: 'act-1', p_visibility: 'personal' } }]);
  });

  it('9. Hub wiring: explicit scope filter, Team actions tab, label and assignee confirm', () => {
    const hub = readFileSync(new URL('../src/pages/actions/ActionHubPage.tsx', import.meta.url), 'utf8');
    expect(hub).toContain('filterActionsByScope(actions, scope, user?.id, teamFilterId)');
    expect(hub).not.toContain('a.user_id === user.id || a.assigned_user_id === user.id');
    expect(hub).toContain('ACTION_HUB_SCOPE_OPTIONS');
    expect(readFileSync(new URL('../src/lib/actions/actionVisibility.ts', import.meta.url), 'utf8')).toContain("label: 'Team actions'");
    expect(hub).toContain('action-visibility-label');
    expect(hub).toContain('SHARE_ASSIGNEE_CONFIRM');
    expect(SHARE_ASSIGNEE_CONFIRM).toBe("This shows the assignee's name to your team.");
  });

  it('10. approveCandidate passes Personal unless Shared was chosen', () => {
    const src = readFileSync(new URL('../src/lib/actions/actionCandidates.ts', import.meta.url), 'utf8');
    expect(src).toContain("visibility: overrides?.visibility === 'shared' ? 'shared' : 'personal'");
  });

  it('11. no em or en dashes in the new files', () => {
    const files = ['../src/lib/actions/actionVisibility.ts'];
    for (const f of files) {
      const t = readFileSync(new URL(f, import.meta.url), 'utf8');
      expect(/[\u2013\u2014]/.test(t)).toBe(false);
    }
  });
});
