import { describe, it, expect } from 'bun:test';
import { MemoryRouter } from 'react-router-dom';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { getDeleteMode, toDeleteRequestView, friendlyDeleteRequestError, requestProjectDelete, decideProjectDelete } from '../src/lib/projects/deleteRequests';
import { softDeleteProject } from '../src/lib/projects/projectClient';
import { ProjectDeleteRequestCard } from '../src/components/team/ProjectDeleteRequestCard';
import { ProjectDeleteRequestsStore } from '../src/lib/projects/deleteRequestsStore';

const noop = () => {};
const row = (o: any = {}) => toDeleteRequestView({ id: 'r1', project_id: 'p1', project_title: 'Board report', team_id: 't1', team_name: 'Executive Leadership', requester_email: 'reviewer1@concludo.au', requester_name: 'Reviewer', reason: 'Duplicate', status: 'pending', created_at: '2026-12-04T10:00:00Z', decided_at: null, decision_note: null, perspective: 'owner', ...o });

function fake(role: string | null, extra: any = {}) {
  const calls: any[] = [];
  const c: any = {
    auth: { getUser: async () => ({ data: { user: { id: 'u1' } } }) },
    from: (t: string) => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: extra.head ?? { id: 'p1', team_id: 't1', ownership_type: 'team' }, error: null }) }) }),
      update: (v: any) => { calls.push({ t, update: v }); return { eq: () => ({ is: () => ({ select: async () => ({ data: [{ id: 'p1', title: 'X', team_id: null, ownership_type: 'personal' }], error: null }) }) }) }; },
    }),
    rpc: async (n: string, a: any) => { calls.push({ n, a }); if (n === 'get_team_member_role') return { data: role, error: null }; return { data: { status: 'pending' }, error: extra.rpcError || null }; },
  };
  return { c, calls };
}

describe('who deletes directly', () => {
  it('team owner deletes directly; admin, member and viewer send a request', async () => {
    for (const [role, mode] of [['owner', 'direct'], ['admin', 'request'], ['member', 'request'], ['viewer', 'request'], [null, 'request']] as const) {
      expect(await getDeleteMode(fake(role).c, { team_id: 't1', ownership_type: 'team' }, 'u1')).toBe(mode);
    }
  });
  it('personal projects are always direct', async () => {
    expect(await getDeleteMode(fake('admin').c, { team_id: null, ownership_type: 'personal' }, 'u1')).toBe('direct');
  });
  it('a failed role lookup falls back to asking, never to deleting', async () => {
    const c: any = { rpc: async () => ({ data: null, error: { message: 'x' } }) };
    expect(await getDeleteMode(c, { team_id: 't1', ownership_type: 'team' }, 'u1')).toBe('request');
  });
});

describe('softDeleteProject for team projects', () => {
  it('admin: sends a request and never updates the project', async () => {
    const { c, calls } = fake('admin');
    const r = await softDeleteProject(c, 'p1', 'tidy up');
    expect(r.success).toBe(true);
    expect(r.requested).toBe(true);
    expect(calls.some((x) => x.update)).toBe(false);
    expect(calls.find((x) => x.n === 'request_project_delete').a).toEqual({ p_project_id: 'p1', p_reason: 'tidy up' });
  });
  it('owner: soft deletes directly and sends no request', async () => {
    const { c, calls } = fake('owner');
    const r = await softDeleteProject(c, 'p1');
    expect(r.success).toBe(true);
    expect(r.requested).toBeUndefined();
    expect(calls.some((x) => x.update)).toBe(true);
    expect(calls.some((x) => x.n === 'request_project_delete')).toBe(false);
  });
  it('a duplicate request returns a plain message', async () => {
    const { c } = fake('admin', { rpcError: { message: 'a deletion request is already waiting for the owner' } });
    const r = await softDeleteProject(c, 'p1');
    expect(r.success).toBe(false);
    expect(r.error?.message).toContain('already waiting');
  });
});

describe('server calls and wording', () => {
  it('decide passes approve and note', async () => {
    const { c, calls } = fake('owner');
    await decideProjectDelete(c, 'r1', false, ' keep it ');
    expect(calls[0]).toEqual({ n: 'decide_project_delete', a: { p_request_id: 'r1', p_approve: false, p_note: 'keep it' } });
    await requestProjectDelete(c, 'p1');
    expect(calls[1].a.p_reason).toBe(null);
  });
  it('error text has no dashes', () => {
    for (const m of ['already waiting', 'already been decided', 'only the team owner can decide', 'not allowed', 'authentication', 'boom']) {
      const o = friendlyDeleteRequestError(m);
      expect(o.length).toBeGreaterThan(10);
      expect(/[–—]/.test(o)).toBe(false);
    }
  });
});

describe('card', () => {
  const render = (v: any, state: any = 'idle', outcome: any = null) => renderToStaticMarkup(<ProjectDeleteRequestCard request={v} state={state} outcome={outcome} onApprove={noop} onReject={noop} onCancel={noop} onAcknowledge={noop} />);
  it('owner sees who asked, the reason, Approve and Reject', () => {
    const h = render(row());
    expect(h).toContain('reviewer1@concludo.au wants to delete a project');
    expect(h).toContain('Duplicate');
    expect(h).toContain('delete-request-approve');
    expect(h).toContain('delete-request-reject');
    expect(h).not.toContain('delete-request-cancel');
  });
  it('requester waiting can withdraw, with no approve button', () => {
    const h = render(row({ perspective: 'requester' }));
    expect(h).toContain('Waiting for the team owner');
    expect(h).toContain('delete-request-cancel');
    expect(h).not.toContain('delete-request-approve');
  });
  it('requester sees the answer and can acknowledge it', () => {
    const rej = render(row({ perspective: 'requester', status: 'rejected', decision_note: 'Needed for audit' }));
    expect(rej).toContain('Your request was rejected');
    expect(rej).toContain('Needed for audit');
    expect(rej).toContain('delete-request-ack');
    expect(render(row({ perspective: 'requester', status: 'approved' }))).toContain('Your request was approved');
  });
  it('after approval the owner card confirms and offers no more buttons', () => {
    const h = render(row(), 'done', 'approved');
    expect(h).toContain('Project deleted');
    expect(h).not.toContain('delete-request-approve');
  });
  it('no em or en dashes in any state', () => {
    for (const h of [render(row()), render(row({ perspective: 'requester' })), render(row(), 'done', 'rejected'), render(row(), 'error')]) {
      expect(/[–—]/.test(h)).toBe(false);
    }
  });
});

describe('store and bell count', () => {
  function storeWith(list: any[]) {
    const s = new ProjectDeleteRequestsStore();
    const c: any = { rpc: async (n: string) => (n === 'list_project_delete_requests' ? { data: list, error: null } : { data: {}, error: null }) };
    return { s, c };
  }
  const raw = (o: any) => ({ id: 'r1', project_id: 'p1', project_title: 'T', team_id: 't1', team_name: 'Team', requester_email: 'a@x', status: 'pending', created_at: '2026-12-04T00:00:00Z', perspective: 'owner', ...o });
  it('owner pending counts; requester pending does not; requester answer counts', async () => {
    for (const [o, n] of [[{ perspective: 'owner' }, 1], [{ perspective: 'requester' }, 0], [{ perspective: 'requester', status: 'approved' }, 1], [{ perspective: 'requester', status: 'rejected' }, 1]] as const) {
      const { s, c } = storeWith([raw(o)]);
      s.syncUser(c, 'u1');
      await new Promise((r) => setTimeout(r, 10));
      expect(s.getAttentionCount()).toBe(n);
      s.syncUser(null, null);
    }
  });
  it('deciding clears the count', async () => {
    const { s, c } = storeWith([raw({})]);
    s.syncUser(c, 'u1');
    await new Promise((r) => setTimeout(r, 10));
    expect(s.getAttentionCount()).toBe(1);
    await s.decide('r1', true);
    expect(s.getAttentionCount()).toBe(0);
    s.syncUser(null, null);
  });
});

import { ProjectsBrightView } from '../src/components/workspace/bright/ProjectsBrightView';
describe('live Projects list dialog (bright view)', () => {
  const base: any = {
    projects: [{ id: 'p1', title: 'Board pack', ownership_type: 'team', team_id: 't1', created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z', user_id: 'u1' }],
    loading: false, loadError: null, workspaceScope: 'all', setWorkspaceScope: noop, userTeams: [], selectedTeamId: '', setSelectedTeamId: noop,
    onRetry: noop, onDelete: async () => {}, deletingId: null, deleteError: null, setDeleteError: noop, deleteConfirmId: 'p1', setDeleteConfirmId: noop,
    formatDate: (d: any) => String(d), formatTimestamp: (d: any) => String(d),
  };
  const html = (mode: any) => renderToStaticMarkup(<MemoryRouter><ProjectsBrightView {...base} deleteMode={mode} /></MemoryRouter>);
  it('request mode asks to send the request, not to delete', () => {
    const h = html('request');
    expect(h).toContain('Do you want to delete this project?');
    expect(h).toContain('Send request to owner');
    expect(h).toContain('Only the team owner can delete it');
    expect(h).not.toContain('will be moved to Recently deleted');
  });
  it('direct mode keeps the original wording', () => {
    const h = html('direct');
    expect(h).toContain('Delete this project?');
    expect(h).toContain('will be moved to Recently deleted');
    expect(h).not.toContain('Send request to owner');
  });
});

import { readFileSync } from 'node:fs';
describe('v33.2 display fixes', () => {
  it('Team Workspace heading has an explicit light colour on the dark page', () => {
    expect(readFileSync('src/pages/TeamDashboardPage.tsx', 'utf8')).toContain("data-testid=\"team-page-title\" style={{ color: '#f8fafc' }}");
  });
  it('restore message names the team for team projects and stays personal otherwise', () => {
    const src = readFileSync('src/pages/RecentlyDeletedPage.tsx', 'utf8');
    expect(src).toContain('has been restored to its team.');
    expect(src).toContain('has been restored to your active projects.');
  });
});
