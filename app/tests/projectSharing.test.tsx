import { describe, it, expect } from 'bun:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { canShareIntoTeam, toShareableTeams, friendlySharingError, shareProjectWithTeam, makeProjectPersonal } from '../src/lib/teams/projectSharing';
import { ShareWithTeamChoice } from '../src/components/team/ShareWithTeamChoice';
import { ShareProjectPanel } from '../src/components/team/ShareProjectPanel';

const teams = [
  { id: 't2', name: 'Concludo Operations', currentRole: 'admin' as const },
  { id: 't1', name: 'Executive Leadership', currentRole: 'owner' as const },
  { id: 't3', name: 'Read Only Team', currentRole: 'viewer' as const },
];

describe('sharing rules', () => {
  it('viewers cannot share into a team; owner, admin and member can', () => {
    expect(canShareIntoTeam('viewer')).toBe(false);
    expect(['owner', 'admin', 'member'].every(canShareIntoTeam)).toBe(true);
    expect(canShareIntoTeam(null)).toBe(false);
  });
  it('shareable teams exclude viewer teams and are sorted by name', () => {
    expect(toShareableTeams(teams).map((t) => t.name)).toEqual(['Concludo Operations', 'Executive Leadership']);
    expect(toShareableTeams(null)).toEqual([]);
  });
  it('maps server errors to plain language without dashes', () => {
    for (const m of ['only the project owner can share this project', 'not a member of that team with a sharing role', 'team subscription is not active', 'project not found', 'authentication required', 'teammates have added items to this project, so it cannot be made personal', 'boom']) {
      const out = friendlySharingError(m);
      expect(out.length).toBeGreaterThan(10);
      expect(/[–—]/.test(out)).toBe(false);
    }
    expect(friendlySharingError('teammates have added items')).toContain('Teammates have added');
  });
});

describe('server calls', () => {
  const client = (error: any) => { const calls: any[] = []; return { calls, c: { rpc: (n: string, a: any) => { calls.push({ n, a }); return Promise.resolve({ data: {}, error }); }, from: () => { throw new Error('no direct table writes'); } } as any }; };
  it('share calls the server function with project and team only', async () => {
    const { c, calls } = client(null);
    expect((await shareProjectWithTeam(c, 'p1', 't1')).ok).toBe(true);
    expect(calls).toEqual([{ n: 'share_project_with_team', a: { p_project_id: 'p1', p_team_id: 't1' } }]);
  });
  it('make personal calls its function and surfaces a friendly error', async () => {
    const { c, calls } = client({ message: 'teammates have added items to this project' });
    const r = await makeProjectPersonal(c, 'p1');
    expect(r.ok).toBe(false);
    expect(r.error).toContain('Teammates have added');
    expect(calls[0].n).toBe('make_project_personal');
  });
});

describe('New Project choice', () => {
  const noop = () => {};
  it('renders nothing when the person has no team', () => {
    expect(renderToStaticMarkup(<ShareWithTeamChoice teams={[]} value={null} onChange={noop} />)).toBe('');
  });
  it('defaults to Only me and hides the team picker', () => {
    const html = renderToStaticMarkup(<ShareWithTeamChoice teams={toShareableTeams(teams)} value={null} onChange={noop} />);
    expect(html).toContain('Only me');
    expect(html).toContain('Share with a team');
    expect(html).not.toContain('share-team-select');
  });
  it('shows the team picker with team names once Share is chosen', () => {
    const html = renderToStaticMarkup(<ShareWithTeamChoice teams={toShareableTeams(teams)} value="t1" onChange={noop} />);
    expect(html).toContain('share-team-select');
    expect(html).toContain('Executive Leadership');
    expect(html).not.toContain('Read Only Team');
  });
});

describe('saved project panel', () => {
  const noop = () => {};
  const t = toShareableTeams(teams);
  const base = { teams: t, onShare: noop, onMakePersonal: noop };
  it('shows the share button to the owner of a personal project', () => {
    expect(renderToStaticMarkup(<ShareProjectPanel {...base} isShared={false} isOwner />)).toContain('Share this project with a team');
  });
  it('hides everything from non-owners and when there is no team', () => {
    expect(renderToStaticMarkup(<ShareProjectPanel {...base} isShared={false} isOwner={false} />)).toBe('');
    expect(renderToStaticMarkup(<ShareProjectPanel {...base} teams={[]} isShared={false} isOwner />)).toBe('');
  });
  it('shared projects name the team and offer Make personal again', () => {
    const html = renderToStaticMarkup(<ShareProjectPanel {...base} isShared isOwner teamName="Executive Leadership" />);
    expect(html).toContain('Executive Leadership');
    expect(html).toContain('make-personal-button');
  });
  it('Share is enabled on first render with one team (no empty team value)', () => {
    const html = renderToStaticMarkup(<ShareProjectPanel {...base} teams={[t[0]]} isShared={false} isOwner />);
    expect(html).toContain('share-project-button');
    const src = readFileSync('src/components/team/ShareProjectPanel.tsx', 'utf8');
    expect(src).toContain('teams[0]?.id');
    expect(src).not.toContain('useState<string>(teams[0]');
  });
  it('non-owners still see who a project is shared with', () => {
    const html = renderToStaticMarkup(<ShareProjectPanel {...base} isShared isOwner={false} teamName="Executive Leadership" />);
    expect(html).toContain('shared-with-line');
    expect(html).not.toContain('make-personal-button');
  });
  it('team pickers set explicit text and background colours', () => {
    expect(readFileSync('src/components/team/ShareWithTeamChoice.tsx', 'utf8')).toContain("background: '#ffffff', color: '#16263F'");
    expect(readFileSync('src/components/team/ShareProjectPanel.tsx', 'utf8')).toContain("background: '#ffffff', color: '#16263F'");
  });
  it('shows a server error', () => {
    expect(renderToStaticMarkup(<ShareProjectPanel {...base} isShared={false} isOwner error="Nothing was changed." />)).toContain('share-project-error');
  });
});

describe('wiring', () => {
  it('new projects created with a team carry team fields', () => {
    const s = readFileSync('src/lib/outputs/saveMeetingRecord.ts', 'utf8');
    expect(s).toContain("ownership_type: 'team' as const, team_id: options.teamId");
  });
  it('NewProjectPage passes the chosen team to the save', () => {
    const s = readFileSync('src/pages/NewProjectPage.tsx', 'utf8');
    expect(s).toContain('teamId: shareTeamRef.current');
    expect(s).toContain('<ShareWithTeamChoice');
  });
  it('saved project view mounts the sharing section', () => {
    expect(readFileSync('src/components/projects/bright/SavedProjectBrightView.tsx', 'utf8')).toContain('<ProjectSharingSection');
  });
});
