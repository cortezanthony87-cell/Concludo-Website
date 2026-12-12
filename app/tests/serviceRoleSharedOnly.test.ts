import { describe, it, expect } from 'bun:test';
import { readFileSync } from 'node:fs';
import { KnowledgeEngine } from '../src/lib/knowledge/knowledgeEngine';
import { DigitalTwinEngine } from '../src/lib/strategic/digitalTwinEngine';
import { StrategicService } from '../src/lib/strategic/strategicService';
import { getPredictiveAnalysis } from '../src/lib/predictive/predictiveService';

// Recording fake client: every chained call is logged per table. No network.
function fake() {
  const calls: Record<string, string[]> = {};
  const client: any = {
    from(table: string) {
      const log = (calls[table] ||= []);
      log.push(`from(${table})`);
      const b: any = new Proxy(function () {}, {
        get(_t, prop: string) {
          if (prop === 'then') return (res: any) => res({ data: [], error: null, count: 0 });
          if (prop === 'maybeSingle' || prop === 'single') return async () => ({ data: { id: 'x', owner_id: 'u1' }, error: null });
          return (...args: any[]) => { log.push(`${prop}(${args.map((a) => JSON.stringify(a)).join(',')})`); return b; };
        },
      });
      return b;
    },
    rpc: async () => ({ data: null, error: null }),
  };
  return { client, calls };
}
const actionCalls = (calls: Record<string, string[]>) => (calls['action_tracker'] || []).join(' | ');
async function swallow(fn: () => Promise<any>) { try { await fn(); } catch { /* only the recorded queries matter */ } }

describe('v40 service-role readers: own rows plus Shared only', () => {
  it('knowledgeEngine team scope filters ownership_type = team', async () => {
    const { client, calls } = fake();
    await swallow(() => new KnowledgeEngine(client).syncKnowledgeGraph({ userId: 'u1', teamId: 't1', organizationId: null } as any));
    const s = actionCalls(calls);
    expect(s).toContain('eq("team_id","t1")');
    expect(s).toContain('eq("ownership_type","team")');
  });
  it('knowledgeEngine organisation scope reads own rows or Shared rows, never all members', async () => {
    const { client, calls } = fake();
    await swallow(() => new KnowledgeEngine(client).syncKnowledgeGraph({ userId: 'u1', teamId: null, organizationId: 'o1' } as any));
    const s = actionCalls(calls);
    expect(s).not.toContain('in("user_id"');
    if (s.includes('or(')) expect(s).toContain('user_id.eq.u1');
  });
  it('digitalTwinEngine team scope filters ownership_type = team', async () => {
    const { client, calls } = fake();
    await swallow(() => DigitalTwinEngine.computeDigitalTwin(client, 'u1', null, 't1'));
    expect(actionCalls(calls)).toContain('eq("ownership_type","team")');
  });
  it('digitalTwinEngine organisation team branch filters ownership_type = team', () => {
    const src = readFileSync('src/lib/strategic/digitalTwinEngine.ts', 'utf8');
    expect(src).toContain("actionQuery.in('team_id', teamIds).eq('ownership_type', 'team')");
  });
  it('strategicService.createScenario team scope filters ownership_type = team', async () => {
    const { client, calls } = fake();
    await swallow(() => (StrategicService as any).createScenario(client, 'u1', 'x', 'delivery_slowdown', {}, 'd', null, 't1'));
    expect(actionCalls(calls)).toContain('eq("ownership_type","team")');
  });
  it('predictiveService is currently stopped by the generator guard before any read (documented, not a filter test)', async () => {
    const { client, calls } = fake();
    await swallow(() => getPredictiveAnalysis({ scope: 'team', scopeId: 't1', userId: 'u1' }, client));
    expect(Object.keys(calls).length).toBe(0);
  });
  it('predictiveService organisation scope never reads other members\' rows unconditionally', () => {
    const src = readFileSync('src/lib/predictive/predictiveService.ts', 'utf8');
    expect(src).toContain('user_id.eq.${options.userId},and(ownership_type.eq.team');
    expect(src).not.toContain("actionsQuery = actionsQuery.in('user_id', orgMemberIds)");
    expect(src).toContain("actionsQuery.eq('team_id', options.scopeId).eq('ownership_type', 'team')");
  });
  it('agentRunner: every team or organisation action read carries ownership_type = team', () => {
    const src = readFileSync('src/lib/agents/agentRunner.ts', 'utf8');
    const reads = src.match(/(actionQuery|query) = \1\.eq\('(team_id|organization_id)', params\.\w+\)[^;]*;/g) || [];
    const actionReads = reads.filter((l) => l.startsWith('actionQuery') || src.indexOf(l) > src.indexOf('executeActionAccountability'));
    const checked = actionReads.filter((l) => l.includes(".eq('ownership_type', 'team')"));
    expect(checked.length).toBe(5); // accountability(1), project intelligence(2), risk(1), report(1)
    // No action_tracker read by team or organisation without the filter:
    const bare = src.split('\n').filter((l) => /actionQuery = actionQuery\.eq\('(team_id|organization_id)'/.test(l) && !l.includes('ownership_type'));
    expect(bare.length).toBe(0);
  });
  it('apiRouter scenario simulation and strategicService org/team branches are Shared only', () => {
    const r = readFileSync('src/server/apiRouter.ts', 'utf8');
    expect(r).toContain("aQuery = aQuery.eq('team_id', requestedTeamId).eq('ownership_type', 'team')");
    expect(r).toContain("aQuery = aQuery.eq('organization_id', requestedOrgId).eq('ownership_type', 'team')");
    const s = readFileSync('src/lib/strategic/strategicService.ts', 'utf8');
    expect(s).toContain("aQuery = aQuery.eq('team_id', teamId).eq('ownership_type', 'team')");
  });
  it('individual scope still filters by the signed-in user', async () => {
    const { client, calls } = fake();
    await swallow(() => DigitalTwinEngine.computeDigitalTwin(client, 'u1', null, null));
    expect(actionCalls(calls)).toContain('eq("user_id","u1")');
  });
});
