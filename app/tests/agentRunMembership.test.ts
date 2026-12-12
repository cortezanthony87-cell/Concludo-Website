import { describe, it, expect } from 'bun:test';
import { readFileSync } from 'node:fs';
import { checkScopeMembership } from '../src/server/scopeMembership';

type Rows = Record<string, Array<Record<string, string>>>;

// Minimal stand-in for the service-role client: .from(t).select().eq()...maybeSingle()
function fakeClient(rows: Rows, failTable?: string, throwTable?: string) {
  return {
    from(table: string) {
      const filters: Array<[string, string]> = [];
      const q: any = {
        select: () => q,
        eq: (c: string, v: string) => { filters.push([c, v]); return q; },
        maybeSingle: async () => {
          if (throwTable === table) throw new Error('network down');
          if (failTable === table) return { data: null, error: { message: 'boom' } };
          const hit = (rows[table] || []).find((r) => filters.every(([c, v]) => r[c] === v));
          return { data: hit ? { id: 'x' } : null, error: null };
        },
      };
      return q;
    },
  };
}

const ME = 'me';
const rows: Rows = {
  team_members: [{ team_id: 't-member', user_id: ME }],
  teams: [{ id: 't-owner', owner_id: ME }, { id: 't-other', owner_id: 'someone' }],
  organization_members: [{ organization_id: 'o-member', user_id: ME }],
  organizations: [{ id: 'o-owner', owner_id: ME }],
};

describe('v40: checkScopeMembership (used by /api/agents/run and POST /api/agents/memory)', () => {
  it('non-member of a team gets 403', async () => {
    const r = await checkScopeMembership(fakeClient(rows), ME, { teamId: 't-other' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.status).toBe(403);
  });
  it('team member passes', async () => {
    expect((await checkScopeMembership(fakeClient(rows), ME, { teamId: 't-member' })).ok).toBe(true);
  });
  it('team owner who is not in team_members still passes (teams.owner_id)', async () => {
    expect((await checkScopeMembership(fakeClient(rows), ME, { teamId: 't-owner' })).ok).toBe(true);
  });
  it('lookup error on team_members returns 403 (fails closed)', async () => {
    const r = await checkScopeMembership(fakeClient(rows, 'team_members'), ME, { teamId: 't-member' });
    expect(r.ok).toBe(false);
  });
  it('lookup error on the owner lookup returns 403', async () => {
    const r = await checkScopeMembership(fakeClient(rows, 'teams'), ME, { teamId: 't-other' });
    expect(r.ok).toBe(false);
  });
  it('a thrown lookup returns 403', async () => {
    const r = await checkScopeMembership(fakeClient(rows, undefined, 'team_members'), ME, { teamId: 't-member' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.status).toBe(403);
  });
  it('organisation: non-member 403, member passes, owner passes, error 403', async () => {
    expect((await checkScopeMembership(fakeClient(rows), ME, { organizationId: 'o-none' })).ok).toBe(false);
    expect((await checkScopeMembership(fakeClient(rows), ME, { organizationId: 'o-member' })).ok).toBe(true);
    expect((await checkScopeMembership(fakeClient(rows), ME, { organizationId: 'o-owner' })).ok).toBe(true);
    expect((await checkScopeMembership(fakeClient(rows, 'organization_members'), ME, { organizationId: 'o-member' })).ok).toBe(false);
  });
  it('both ids: must pass both', async () => {
    expect((await checkScopeMembership(fakeClient(rows), ME, { teamId: 't-member', organizationId: 'o-none' })).ok).toBe(false);
    expect((await checkScopeMembership(fakeClient(rows), ME, { teamId: 't-member', organizationId: 'o-member' })).ok).toBe(true);
  });
  it('a non-string id or a missing user is refused', async () => {
    expect((await checkScopeMembership(fakeClient(rows), ME, { teamId: { $ne: '' } })).ok).toBe(false);
    expect((await checkScopeMembership(fakeClient(rows), undefined, { teamId: 't-member' })).ok).toBe(false);
  });
  it('no team or organisation named: passes (own-data path unchanged)', async () => {
    expect((await checkScopeMembership(fakeClient(rows), ME, {})).ok).toBe(true);
  });
});

describe('v40: both routes call the check before any read or write', () => {
  const src = readFileSync('src/server/apiRouter.ts', 'utf8');
  it('/api/agents/run checks before runAgent and returns the check status', () => {
    const i = src.indexOf("pathname === '/api/agents/run'");
    const block = src.slice(i, src.indexOf("pathname === '/api/agents/activity'"));
    expect(block.indexOf('checkScopeMembership(')).toBeGreaterThan(-1);
    expect(block.indexOf('checkScopeMembership(')).toBeLessThan(block.indexOf('await runAgent'));
    expect(block).toContain('status: scopeCheck.status');
  });
  it('POST /api/agents/memory checks before setAgentMemory', () => {
    const i = src.indexOf("pathname === '/api/agents/memory'");
    const block = src.slice(i, src.indexOf("pathname === '/api/workflows/executions'"));
    expect(block.indexOf('checkScopeMembership(')).toBeGreaterThan(-1);
    expect(block.indexOf('checkScopeMembership(')).toBeLessThan(block.indexOf('await setAgentMemory'));
  });
});
