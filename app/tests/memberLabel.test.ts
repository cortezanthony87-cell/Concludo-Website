import { describe, it, expect } from 'bun:test';
import { readFileSync } from 'node:fs';
import { memberLabel } from '../src/lib/teams/memberLabel';
import { fetchTeamMembers } from '../src/lib/teams/teamClient';

describe('memberLabel', () => {
  it('prefers email, then name, never an id', () => {
    expect(memberLabel({ profiles: { email: ' a@b.co ', full_name: 'A B' } })).toBe('a@b.co');
    expect(memberLabel({ profiles: { email: null, full_name: 'A B' } })).toBe('A B');
    const none = memberLabel({ profiles: null });
    expect(none).toContain('not available');
    expect(/[0-9a-f]{8}-/.test(none)).toBe(false);
  });
  it('team settings view shows only the label, not the user id', () => {
    const s = readFileSync('src/components/workspace/bright/TeamSettingsBrightView.tsx', 'utf8');
    expect(s).toContain('memberLabel(m)');
    expect(s).not.toContain('|| m.user_id');
    expect(s).not.toContain('profiles?.full_name ||');
  });
});

describe('fetchTeamMembers', () => {
  const mk = (rpc: any, profileRows: any[] = []) => ({
    from: (t: string) => t === 'team_members'
      ? { select: () => ({ eq: () => ({ order: async () => ({ data: [{ id: 'm1', user_id: 'u1', role: 'admin' }, { id: 'm2', user_id: 'u2', role: 'owner' }], error: null }) }) }) }
      : { select: () => ({ in: async () => ({ data: profileRows, error: null }) }) },
    rpc,
  }) as any;
  it('uses the server identity function', async () => {
    const r = await fetchTeamMembers(mk(async () => ({ data: [{ user_id: 'u1', email: 'one@x.co', full_name: null }, { user_id: 'u2', email: 'two@x.co', full_name: null }], error: null })), 't');
    expect(r.data?.map((m) => m.profiles?.email)).toEqual(['one@x.co', 'two@x.co']);
  });
  it('falls back to profiles when the function is missing', async () => {
    const r = await fetchTeamMembers(mk(async () => ({ data: null, error: { message: 'function does not exist' } }), [{ id: 'u1', email: 'fb@x.co' }]), 't');
    expect(r.data?.[0].profiles?.email).toBe('fb@x.co');
    expect(r.data?.[1].profiles).toBeNull();
  });
});
