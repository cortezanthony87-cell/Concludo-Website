import { describe, it, expect } from 'bun:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { TeamInvitationCard } from '../src/components/team/TeamInvitationCard';
import { toInvitationView } from '../src/lib/teams/invitationView';
import { acceptInvitation, declineInvitation, fetchMyInvitations } from '../src/lib/teams/teamClient';

const view = toInvitationView(
  { id: 'inv-1', team_id: 't-1', role: 'admin', expires_at: new Date(Date.now() + 5 * 86_400_000).toISOString(), team_name: 'Executive Leadership', invited_by_name: 'Anthony' },
  new Date()
);
const noop = () => {};
const render = (state: any, err?: string) =>
  renderToStaticMarkup(<TeamInvitationCard invitation={view} state={state} errorMessage={err} onAccept={noop} onDecline={noop} onOpenTeam={noop} onDismiss={noop} />);

describe('TeamInvitationCard', () => {
  it('pending: shows team, inviter, role and both choices', () => {
    const html = render('pending');
    expect(html).toContain('Anthony invited you to join Executive Leadership');
    expect(html).toContain('Administrator.');
    expect(html).toContain('data-testid="team-invitation-accept"');
    expect(html).toContain('data-testid="team-invitation-decline"');
  });
  it('accepted: confirms the link and offers Open team, no accept button', () => {
    const html = render('accepted');
    expect(html).toContain('You have joined Executive Leadership');
    expect(html).toContain('team-invitation-open');
    expect(html).not.toContain('team-invitation-accept"');
  });
  it('declined: confirms and offers Close only', () => {
    const html = render('declined');
    expect(html).toContain('Invitation declined');
    expect(html).toContain('team-invitation-dismiss');
    expect(html).not.toContain('team-invitation-decline"');
  });
  it('error: shows a readable message and keeps both choices', () => {
    const html = render('error', 'This team plan is not active yet.');
    expect(html).toContain('team-invitation-error');
    expect(html).toContain('team-invitation-accept');
  });
  it('uses no em or en dashes in any state', () => {
    for (const s of ['pending', 'working', 'accepted', 'declined', 'error']) expect(/[–—]/.test(render(s, 'x'))).toBe(false);
  });
});

function fakeClient(rpcImpl: (name: string, args: any) => Promise<any>) {
  const calls: any[] = [];
  const fromCalls: string[] = [];
  const c: any = {
    rpc: (name: string, args: any) => { calls.push({ name, args }); return rpcImpl(name, args); },
    from: (t: string) => { fromCalls.push(t); throw new Error('direct table access is not allowed in accept or decline'); },
    auth: { getUser: async () => ({ data: { user: { email: 'a@b.co' } }, error: null }) },
  };
  return { c, calls, fromCalls };
}

describe('team client invitation functions', () => {
  it('accept calls the server function and never writes team_members directly', async () => {
    const { c, calls, fromCalls } = fakeClient(async () => ({ data: { id: 'm1', role: 'admin' }, error: null }));
    const res = await acceptInvitation(c, 'inv-1');
    expect(calls[0]).toEqual({ name: 'accept_team_invitation', args: { p_invitation_id: 'inv-1' } });
    expect(fromCalls.length).toBe(0);
    expect(res.error).toBeNull();
  });
  it('accept passes the server error through', async () => {
    const { c } = fakeClient(async () => ({ data: null, error: { message: 'The Team subscription is not active' } }));
    const res = await acceptInvitation(c, 'inv-1');
    expect(res.error?.message).toContain('not active');
  });
  it('decline calls the server function', async () => {
    const { c, calls } = fakeClient(async () => ({ data: true, error: null }));
    const res = await declineInvitation(c, 'inv-1');
    expect(calls[0].name).toBe('decline_or_revoke_team_invitation');
    expect(res.data).toBe(true);
  });
  it('fetchMyInvitations uses the list function when installed', async () => {
    const { c } = fakeClient(async () => ({ data: [{ id: 'i', team_id: 't', role: 'member', expires_at: 'x', team_name: 'Ops' }], error: null }));
    const res = await fetchMyInvitations(c);
    expect(res.data?.[0].team_name).toBe('Ops');
  });
});

describe('wiring', () => {
  it('the host is mounted in the workspace layout so every page shows invitations', () => {
    const src = readFileSync('src/components/WorkspaceLayout.tsx', 'utf8');
    expect(src).toContain('PendingInvitationsHost');
    expect(src.indexOf('<PendingInvitationsHost />')).toBeLessThan(src.indexOf('<Outlet />'));
  });
  it('the Team page refreshes when an invitation is accepted', () => {
    const src = readFileSync('src/pages/TeamDashboardPage.tsx', 'utf8');
    expect(src).toContain("'concludo:team-joined'");
  });
});
