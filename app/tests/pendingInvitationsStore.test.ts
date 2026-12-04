import { describe, it, expect } from 'bun:test';
import { readFileSync } from 'node:fs';
import { PendingInvitationsStore } from '../src/lib/teams/pendingInvitationsStore';

function client(rows: any[], acceptErr?: string) {
  return {
    rpc: async (name: string) => {
      if (name === 'list_my_team_invitations') return { data: rows, error: null };
      if (name === 'accept_team_invitation') return acceptErr ? { data: null, error: { message: acceptErr } } : { data: { id: 'm' }, error: null };
      if (name === 'decline_or_revoke_team_invitation') return { data: true, error: null };
      return { data: null, error: { message: 'x' } };
    },
  } as any;
}
const row = { id: 'i1', team_id: 't1', role: 'admin', expires_at: new Date(Date.now() + 5 * 86400000).toISOString(), team_name: 'Exec' };

describe('pending invitations store', () => {
  it('counts pending invitations for the bell, and clears on accept', async () => {
    const s = new PendingInvitationsStore();
    s.syncUser(client([row]), 'u1');
    await s.refresh();
    expect(s.getPendingCount()).toBe(1);
    await s.accept('i1');
    expect(s.getPendingCount()).toBe(0);
    expect(s.getRows()[0].state).toBe('accepted');
    s.syncUser(null, null);
  });
  it('keeps the count and shows a readable error when accept fails', async () => {
    const s = new PendingInvitationsStore();
    s.syncUser(client([row], 'The Team subscription is not active'), 'u1');
    await s.refresh();
    await s.accept('i1');
    expect(s.getPendingCount()).toBe(1);
    expect(s.getRows()[0].error).toContain('plan is not active');
    s.syncUser(null, null);
  });
  it('decline clears the count', async () => {
    const s = new PendingInvitationsStore();
    s.syncUser(client([row]), 'u1');
    await s.refresh();
    await s.decline('i1');
    expect(s.getPendingCount()).toBe(0);
    s.syncUser(null, null);
  });
});

describe('wiring', () => {
  it('bell count includes team invitations and the Invitations tab glows', () => {
    const l = readFileSync('src/components/WorkspaceLayout.tsx', 'utf8');
    expect(l).toContain('accountNotifs.unreadCount + teamInvites.pendingCount');
    const m = readFileSync('src/components/collaboration/NotificationCentreModal.tsx', 'utf8');
    expect(m).toContain('invitations-tab-badge');
    expect(m).toContain('notif-team-invitations');
  });
});
