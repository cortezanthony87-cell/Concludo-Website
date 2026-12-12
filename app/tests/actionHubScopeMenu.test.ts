import { describe, it, expect } from 'bun:test';
import { readFileSync } from 'node:fs';
import {
  ACTION_HUB_SCOPE_OPTIONS,
  DEFAULT_ACTION_HUB_SCOPE,
  filterActionsByScope,
  isActionHubScope,
  scopeOption,
  scopeUsesTeamPicker,
} from '../src/lib/actions/actionVisibility';

const ME = 'user-me';
const OTHER = 'user-other';
const T1 = 'team-1';
const T2 = 'team-2';

const rows = [
  { id: 'a', user_id: ME, ownership_type: 'personal', team_id: null },
  { id: 'b', user_id: ME, ownership_type: 'team', team_id: T1 },
  { id: 'c', user_id: OTHER, ownership_type: 'team', team_id: T1 },
  { id: 'd', user_id: ME, ownership_type: 'team', team_id: T2 },
  { id: 'e', user_id: OTHER, ownership_type: 'team', team_id: T2 },
];
const ids = (l: { id: string }[]) => l.map((r) => r.id);

describe('Hub scope menu (v41)', () => {
  it('1. has exactly the four options, in order, with the agreed labels', () => {
    expect(ACTION_HUB_SCOPE_OPTIONS.map((o) => o.label)).toEqual([
      'My actions',
      'Shared by me',
      'Team actions',
      'All permitted actions',
    ]);
    expect(ACTION_HUB_SCOPE_OPTIONS.map((o) => o.value)).toEqual(['my', 'shared_by_me', 'team', 'all']);
    expect(DEFAULT_ACTION_HUB_SCOPE).toBe('my');
  });

  it('2. descriptions are the agreed text and contain no em or en dashes', () => {
    expect(scopeOption('my').description).toBe('Actions you own. Personal ones are visible only to you.');
    expect(scopeOption('shared_by_me').description).toBe('Actions you have shared with your team.');
    expect(scopeOption('team').description).toBe('Actions shared with your team, by you and by others.');
    expect(scopeOption('all').description).toBe('Your own actions plus actions shared with you.');
    for (const o of ACTION_HUB_SCOPE_OPTIONS) {
      expect(`${o.label}${o.description}`).not.toMatch(/[\u2013\u2014]/);
    }
  });

  it('3. isActionHubScope accepts only the four values', () => {
    for (const o of ACTION_HUB_SCOPE_OPTIONS) expect(isActionHubScope(o.value)).toBe(true);
    expect(isActionHubScope('everything')).toBe(false);
    expect(isActionHubScope(null)).toBe(false);
  });

  it('4. Shared by me = my own rows that are Shared', () => {
    expect(ids(filterActionsByScope(rows, 'shared_by_me', ME))).toEqual(['b', 'd']);
    expect(filterActionsByScope(rows, 'shared_by_me', null)).toEqual([]);
    expect(filterActionsByScope(rows, 'shared_by_me', OTHER).map((r) => r.id)).toEqual(['c', 'e']);
  });

  it('5. Shared by me never includes Personal rows or other people\'s Shared rows', () => {
    const out = filterActionsByScope(rows, 'shared_by_me', ME);
    expect(out.every((r) => r.user_id === ME && r.ownership_type === 'team')).toBe(true);
  });

  it('6. existing scopes are unchanged without a team', () => {
    expect(ids(filterActionsByScope(rows, 'my', ME))).toEqual(['a', 'b', 'd']);
    expect(ids(filterActionsByScope(rows, 'team', ME))).toEqual(['b', 'c', 'd', 'e']);
    expect(filterActionsByScope(rows, 'all', ME).length).toBe(5);
    expect(filterActionsByScope(rows, 'my', null)).toEqual([]);
  });

  it('7. team picker narrows Team and All, and treats "all" as no filter', () => {
    expect(ids(filterActionsByScope(rows, 'team', ME, T1))).toEqual(['b', 'c']);
    expect(ids(filterActionsByScope(rows, 'team', ME, 'all'))).toEqual(['b', 'c', 'd', 'e']);
    expect(ids(filterActionsByScope(rows, 'all', ME, T1))).toEqual(['a', 'b', 'c']);
    expect(ids(filterActionsByScope(rows, 'all', ME, null))).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it('8. team picker has no effect on My actions or Shared by me', () => {
    expect(ids(filterActionsByScope(rows, 'my', ME, T1))).toEqual(['a', 'b', 'd']);
    expect(ids(filterActionsByScope(rows, 'shared_by_me', ME, T1))).toEqual(['b', 'd']);
    expect(scopeUsesTeamPicker('my')).toBe(false);
    expect(scopeUsesTeamPicker('shared_by_me')).toBe(false);
    expect(scopeUsesTeamPicker('team')).toBe(true);
    expect(scopeUsesTeamPicker('all')).toBe(true);
  });

  it('9. Hub wiring: one dropdown, no cycling button, no scope tabs, fixed view block', () => {
    const hub = readFileSync(new URL('../src/pages/actions/ActionHubPage.tsx', import.meta.url), 'utf8');
    expect(hub).not.toContain('Toggle action scope');
    expect(hub).not.toContain("setScope('team');\n");
    expect(hub).toContain('ach-scope-select');
    expect(hub).toContain('ACTION_HUB_SCOPE_OPTIONS.map');
    expect(hub).toContain('Viewing: ');
    expect(hub).toContain('Timezone: Australia/Melbourne');
    expect(hub).not.toContain('Team actions (shared only)');
    // the team picker is only rendered for 2 or more teams
    expect(hub).toContain('userTeams.length >= 2');
    expect(hub).toContain('Team: All my teams');
    // the scope is remembered for the session
    expect(hub).toContain('concludo_action_hub_scope');
  });

  it('10. status tabs are unchanged and are not tied to the scope', () => {
    const hub = readFileSync(new URL('../src/pages/actions/ActionHubPage.tsx', import.meta.url), 'utf8');
    const tabs = hub.slice(hub.indexOf('className="ach-tabs"'), hub.indexOf('{/* Toolbar */}'));
    for (const label of ['Due today', 'Overdue', 'Upcoming', 'Unscheduled', 'Completed', 'Generate timeline']) {
      expect(tabs).toContain(label);
    }
    expect(tabs).not.toContain('All permitted actions');
    expect(tabs).not.toContain('setScope');
  });

  it('11. layout rules: scrollbar gutter, fixed heights, no sideways page scroll', () => {
    const css = readFileSync(new URL('../src/styles/action-hub.css', import.meta.url), 'utf8');
    expect(css).toContain('scrollbar-gutter: stable');
    expect(css).toMatch(/\.ach-view\s*\{[^}]*height: 62px/);
    expect(css).toMatch(/\.ach-scope-select\s*\{[^}]*width: 232px/);
    expect(css).toMatch(/\.ach-table-wrapper\s*\{[^}]*min-width: 0/);
    expect(css.slice(css.indexOf('Hub scope menu (v41)'))).not.toMatch(/[\u2013\u2014]/);
  });
});
