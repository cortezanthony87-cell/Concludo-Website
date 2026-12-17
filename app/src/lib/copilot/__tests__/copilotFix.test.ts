import { describe, expect, test } from 'bun:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CopilotEngine } from '../copilotEngine';
import { buildEvidence, type RawBundle } from '../evidence';
import { copilotMirrorAllowed, fetchCopilotAccess } from '../copilotAccess';
import { PLAN_PERMISSIONS, FEATURE_TIER_BADGES } from '../../permissions/types';
import { CopilotLockedCard } from '../../../pages/copilot/CopilotLockedCard';
import { handleApiRequest, isLockedServerRoute } from '../../../server/apiRouter';
import { fakeSupabase } from './fakeSupabase';
import { NOW, TODAY, workspace } from './fixtures';

const ask = async (q: string, tables: Record<string, any[]>, user = 'u1') => {
  const fake = fakeSupabase(tables, { user });
  const res = await new CopilotEngine(fake.client).processQuery(q, { userId: user, now: NOW });
  return { res, fake };
};
const src = (p: string) => readFileSync(join(__dirname, '..', '..', '..', p), 'utf8');

const overdueRow = (id: string, title: string, extra: Record<string, any> = {}) => ({
  id, action_title: title, owner_name: 'Sam', due_date: '2026-10-01', status: 'not_started', project_id: 'm2',
  source_output_id: null, created_at: '2026-09-15T00:00:00Z', updated_at: '2026-09-15T00:00:00Z', deleted_at: null, archived_at: null,
  user_id: 'u1', ownership_type: 'personal', ...extra,
});

describe('B3 archived actions never count', () => {
  test('an archived overdue action is not counted or cited (engine)', async () => {
    const t = workspace();
    t.action_tracker = [...t.action_tracker, overdueRow('arch1', 'QA ARCHIVED overdue thing', { archived_at: '2026-10-05T00:00:00Z' })];
    const { res } = await ask('What actions are overdue?', t);
    expect(res.sourceRecords.map((s) => s.id)).not.toContain('arch1');
    const text = JSON.stringify(res.sections) + res.answer;
    expect(text).not.toContain('QA ARCHIVED');
  });
  test('control: the same action, not archived, is counted', async () => {
    const t = workspace();
    t.action_tracker = [...t.action_tracker, overdueRow('live1', 'QA LIVE overdue thing')];
    const { res } = await ask('What actions are overdue?', t);
    expect(res.sourceRecords.map((s) => s.id)).toContain('live1');
  });
  test('evidence builder drops archived and deleted rows even if a read returns them', () => {
    const raw: RawBundle = {
      projects: [], outputs: [], decisions: [], memory: [], files: [], approvals: [], executions: [], incidents: [], truncated: [], failed: [],
      actions: [overdueRow('x1', 'archived', { archived_at: '2026-10-05T00:00:00Z' }), overdueRow('x2', 'deleted', { deleted_at: '2026-10-05T00:00:00Z' }), overdueRow('x3', 'live')],
    } as any;
    const pack = buildEvidence(raw, TODAY, 'u1');
    expect(pack.actions.map((a) => a.id)).toEqual(['x3']);
    expect(pack.actions.filter((a) => a.overdue).length).toBe(1);
  });
  test('the action read asks the database for archived_at is null', () => {
    expect(src('lib/copilot/contextService.ts')).toContain(".is('archived_at', null)");
  });
});

describe('B6 teammate Shared actions are labelled Shared', () => {
  const t = () => {
    const w = workspace();
    w.action_tracker = [
      ...w.action_tracker,
      overdueRow('own-personal', 'QA own personal', { user_id: 'u1', ownership_type: 'personal' }),
      overdueRow('own-shared', 'QA own shared', { user_id: 'u1', ownership_type: 'team' }),
      overdueRow('mate-shared', 'QA teammate shared', { user_id: 'u2', ownership_type: 'team' }),
    ];
    return w;
  };
  test("a teammate's Shared action is marked shared", async () => {
    const { res } = await ask('What actions are overdue?', t());
    const get = (id: string) => res.sourceRecords.find((s) => s.id === id);
    expect(get('mate-shared')?.shared).toBe(true);
  });
  test('own Personal and own Shared actions carry no extra label', async () => {
    const { res } = await ask('What actions are overdue?', t());
    const get = (id: string) => res.sourceRecords.find((s) => s.id === id);
    expect(get('own-personal')).toBeTruthy();
    expect(get('own-personal')?.shared).toBeFalsy();
    expect(get('own-shared')?.shared).toBeFalsy();
  });
  test('no viewer id means nothing is labelled shared', () => {
    const raw = { projects: [], outputs: [], decisions: [], memory: [], files: [], approvals: [], executions: [], incidents: [], truncated: [], failed: [], actions: [overdueRow('m', 'm', { user_id: 'u2', ownership_type: 'team' })] } as any;
    expect(buildEvidence(raw, TODAY).actions[0].shared).toBe(false);
    expect(buildEvidence(raw, TODAY, 'u1').actions[0].shared).toBe(true);
  });
  test('the answer view prints Shared next to the source', () => {
    const v = src('pages/copilot/CopilotResponseView.tsx');
    expect(v).toContain('>Shared</span>');
    expect(v).toContain("s.shared ? ' | Shared'");
  });
});

describe('B1 plan gate', () => {
  const allowed = (plan: string) => (PLAN_PERMISSIONS as any)[plan]?.includes('concludo_copilot');
  test('Pro, Pro trial, Team and admin have Copilot', () => {
    for (const p of ['pro', 'pro_trial', 'pro_subscription', 'pro_subscription_trial', 'team', 'admin']) expect(allowed(p)).toBe(true);
  });
  test('Starter, Starter trial, free preview and "enterprise" do not', () => {
    for (const p of ['starter', 'starter_trial', 'free_preview', 'enterprise']) expect(allowed(p)).toBe(false);
  });
  test('the badge says Included in Pro and no Enterprise badge remains for Copilot', () => {
    expect(FEATURE_TIER_BADGES.concludo_copilot).toBe('Included in Pro');
  });
  test('mirror: starter locked, pro and trial allowed, admin role allowed, no profile locked', () => {
    expect(copilotMirrorAllowed({ plan: 'starter' })).toBe(false);
    expect(copilotMirrorAllowed({ plan: 'pro_subscription' })).toBe(true);
    expect(copilotMirrorAllowed({ plan: 'pro_subscription_trial' })).toBe(true);
    expect(copilotMirrorAllowed({ plan: 'team' })).toBe(true);
    expect(copilotMirrorAllowed({ plan: 'starter', role: 'admin' })).toBe(true);
    expect(copilotMirrorAllowed({ plan: 'enterprise' })).toBe(false);
    expect(copilotMirrorAllowed(null)).toBe(false);
  });
  test('database answer wins: asks can_use_feature for concludo_copilot; null on error or non-boolean', async () => {
    const calls: any[] = [];
    const rpc = (v: any, err: any = null) => ({ rpc: (fn: string, args: any) => { calls.push({ fn, args }); return Promise.resolve({ data: v, error: err }); } });
    expect(await fetchCopilotAccess(rpc(true), 'u1')).toBe(true);
    expect(calls[0]).toEqual({ fn: 'can_use_feature', args: { p_user_id: 'u1', p_feature_key: 'concludo_copilot' } });
    expect(await fetchCopilotAccess(rpc(false), 'u1')).toBe(false);
    expect(await fetchCopilotAccess(rpc(null, { message: 'x' }), 'u1')).toBe(null);
    expect(await fetchCopilotAccess(rpc('yes'), 'u1')).toBe(null);
    expect(await fetchCopilotAccess({ rpc: () => Promise.reject(new Error('net')) }, 'u1')).toBe(null);
    expect(await fetchCopilotAccess(null, 'u1')).toBe(null);
  });
  test('the locked page shows Included in Pro and an upgrade link, not a blank page', () => {
    const html = renderToStaticMarkup(React.createElement(MemoryRouter, null, React.createElement(CopilotLockedCard)));
    expect(html).toContain('Included in Pro');
    expect(html).toContain('href="/pricing"');
    expect(html).toContain('Upgrade to Pro');
    expect(html).not.toContain('Enterprise');
  });
  test('route, menu and mobile button are all gated by the same check', () => {
    expect(src('pages/copilot/CopilotPage.tsx')).toContain("access.state === 'locked'");
    expect(src('components/workspace/WorkspaceSidebar.tsx')).toContain("if (destination.path === '/copilot') return copilotAllowed;");
    expect(src('components/WorkspaceLayout.tsx')).toContain('copilotAccess.allowed &&');
    expect(src('components/workspace/WorkspaceSidebar.tsx')).not.toContain("'enterprise'");
  });
});

describe('B2 and B5 wording', () => {
  test('no AI wording on the checkout, executive and nav copy tied to Copilot', () => {
    const c = src('pages/CheckoutPage.tsx');
    expect(c).not.toContain('Copilot AI Assistant');
    expect(c).not.toContain('Copilot intelligence and briefings');
    expect(c).toContain('✓ Concludo Copilot<');
    expect(c).toContain('Copilot answers from your records.');
    expect(src('pages/strategic/ExecutiveCommandCenterPage.tsx')).not.toContain('Unified Copilot & Decision Assistant Engine');
    expect(src('lib/collaboration/collaborationStore.ts')).not.toContain('AI Copilot Assistance');
  });
  test('menu tooltip is the approved sentence', () => {
    expect(src('lib/workspace/workspaceNav.ts')).toContain("'Ask questions about your saved meetings, decisions, actions and risks. Every answer shows where it came from.'");
  });
});

describe('B7 locked server routes', () => {
  const guard = () => new Proxy({}, { get(_t, prop) { throw new Error(`admin client touched: ${String(prop)}`); } }) as any;
  const routes: Array<[string, string]> = [
    ['POST', '/api/copilot/chat'], ['POST', '/api/copilot/query'],
    ['GET', '/api/copilot/conversations'], ['POST', '/api/copilot/conversations'], ['DELETE', '/api/copilot/conversations/abc'],
    ['GET', '/api/copilot/prompts'], ['POST', '/api/copilot/prompts'], ['DELETE', '/api/copilot/prompts/abc'],
    ['POST', '/api/copilot/decision-assistant'], ['POST', '/api/copilot/action-assistant'], ['POST', '/api/copilot/risk-assistant'],
    ['POST', '/api/copilot/executive-assistant'], ['POST', '/api/copilot/knowledge-assistant'],
    ['GET', '/api/copilot/briefing'], ['POST', '/api/copilot/briefing'], ['POST', '/api/copilot/execute-request'],
    ['POST', '/api/strategic/scenarios/simulate'],
  ];
  for (const [method, url] of routes) {
    test(`${method} ${url} returns 403 Not available and reads nothing`, async () => {
      const res = await handleApiRequest({ method, url, headers: { authorization: 'Bearer x' }, body: { query: 'x' } } as any, { adminClient: guard() });
      expect(res.status).toBe(403);
      expect((res.body as any).error).toBe('Not available');
    });
  }
  test('with a query string and absolute URL the lock still holds', async () => {
    const res = await handleApiRequest({ method: 'POST', url: 'https://app.concludo.com.au/api/copilot/chat?x=1', headers: {}, body: {} } as any, { adminClient: guard() });
    expect(res.status).toBe(403);
  });
  test('the lock matches only Copilot and the simulate route', () => {
    expect(isLockedServerRoute('/api/copilot/chat')).toBe(true);
    expect(isLockedServerRoute('/api/strategic/scenarios/simulate')).toBe(true);
    expect(isLockedServerRoute('/api/permissions/matrix')).toBe(false);
    expect(isLockedServerRoute('/api/copilotx')).toBe(false);
  });
  test('an unrelated public route still answers', async () => {
    const res = await handleApiRequest({ method: 'GET', url: '/api/permissions/matrix', headers: {} } as any, { adminClient: guard() });
    expect(res.status).toBe(200);
  });
});
