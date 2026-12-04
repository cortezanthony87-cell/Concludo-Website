import { describe, it, expect } from 'bun:test';
import { toInvitationView, daysLeft, friendlyInvitationError, roleExplainer } from '../src/lib/teams/invitationView';

const NOW = new Date('2026-12-04T09:00:00Z');

describe('invitation view', () => {
  it('builds a view from an RPC row', () => {
    const v = toInvitationView({ id: 'i1', team_id: 't1', role: 'admin', expires_at: '2026-12-11T06:13:49Z', team_name: 'Executive Leadership', invited_by_name: 'Anthony' }, NOW);
    expect(v.teamName).toBe('Executive Leadership');
    expect(v.roleLabel).toBe('Administrator');
    expect(v.invitedByName).toBe('Anthony');
    expect(v.daysLeft).toBe(7);
    expect(v.expiringSoon).toBe(false);
  });
  it('falls back to the joined team name, then a neutral label', () => {
    expect(toInvitationView({ id: 'i', team_id: 't', role: 'member', expires_at: '2026-12-05T00:00:00Z', teams: { id: 't', name: 'Ops' } }, NOW).teamName).toBe('Ops');
    expect(toInvitationView({ id: 'i', team_id: 't', role: 'member', expires_at: '2026-12-05T00:00:00Z' }, NOW).teamName).toBe('a Concludo workspace');
  });
  it('flags invitations expiring within two days and never goes negative', () => {
    expect(toInvitationView({ id: 'i', team_id: 't', role: 'viewer', expires_at: '2026-12-05T09:00:00Z' }, NOW).expiringSoon).toBe(true);
    expect(daysLeft('2026-12-01T00:00:00Z', NOW)).toBe(0);
    expect(daysLeft('not a date', NOW)).toBe(0);
  });
  it('treats an unknown role as member', () => {
    expect(toInvitationView({ id: 'i', team_id: 't', role: 'owner', expires_at: '2026-12-08T00:00:00Z' }, NOW).role).toBe('member');
  });
  it('maps database errors to plain language without dashes', () => {
    const msgs = ['The Team subscription is not active', 'All paid Team seats are allocated', 'Invitation is not available', 'Invitation email does not match the authenticated account', 'Authentication required', 'boom'];
    for (const m of msgs) {
      const out = friendlyInvitationError(m);
      expect(out.length).toBeGreaterThan(20);
      expect(/[–—]/.test(out)).toBe(false);
    }
    expect(friendlyInvitationError('The Team subscription is not active')).toContain('plan is not active');
  });
  it('explains each role in one sentence', () => {
    for (const r of ['admin', 'member', 'viewer']) expect(roleExplainer(r).endsWith('.')).toBe(true);
  });
});
