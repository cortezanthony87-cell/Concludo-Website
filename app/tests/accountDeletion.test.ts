import { describe, it, expect } from 'bun:test';
import { readFileSync } from 'node:fs';
import { handleRequestDeletion, type RequestDeps } from '../../supabase/functions/request-account-deletion/handler';
import { handleConfirmDeletion, type ConfirmDeps } from '../../supabase/functions/confirm-account-deletion/handler';
import {
  generateToken, sha256Hex, parseConfirmInput, timingSafeEqualStr, tokenState, rateLimited, expiryFrom, type RequestRow,
} from '../../supabase/functions/request-account-deletion/policy';
import { buildDeletionEmail } from '../../supabase/functions/request-account-deletion/deletionEmail';
import { captureDeletionToken } from '../src/lib/account/accountDeletionClient';

const NOW = new Date('2026-12-15T01:00:00Z');
const UID = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const EMAIL = 'owner@example.invalid';
const BEARER = 'Bearer jwt';

function reqDeps(o: Partial<RequestDeps> = {}) {
  const calls: string[] = []; const sent: any[] = []; const inserted: any[] = [];
  const d: RequestDeps = {
    getAuthUser: async () => ({ id: UID, email: EMAIL }),
    countRecentRequests: async () => 0,
    blockers: async () => [],
    voidLiveRequests: async () => { calls.push('void_live'); return true; },
    insertRequest: async (u, h, e) => { calls.push('insert'); inserted.push({ u, h, e }); return 'req1'; },
    voidRequest: async () => { calls.push('void_one'); },
    sendEmail: async (m) => { calls.push('send'); sent.push(m); return true; },
    writeAudit: async (outcome) => { calls.push('audit:' + outcome); },
    now: () => NOW, appUrl: 'https://app.example.invalid', log: () => {},
    ...o,
  };
  return { d, calls, sent, inserted };
}

describe('request-account-deletion', () => {
  it('a/b: uses the JWT user and sends only to the auth record email (no body is read)', async () => {
    const { d, sent, inserted } = reqDeps();
    const r = await handleRequestDeletion('POST', BEARER, d);
    expect(r.status).toBe(200);
    expect(sent.length).toBe(1);
    expect(sent[0].to).toBe(EMAIL);
    expect(inserted[0].u).toBe(UID);
    expect(handleRequestDeletion.length).toBe(3); // method, auth header, deps: nothing else can be passed
  });
  it('requires a verified JWT', async () => {
    expect((await handleRequestDeletion('POST', '', reqDeps().d)).status).toBe(401);
    expect((await handleRequestDeletion('POST', BEARER, reqDeps({ getAuthUser: async () => null }).d)).status).toBe(401);
    expect((await handleRequestDeletion('GET', BEARER, reqDeps().d)).status).toBe(405);
  });
  it('d: stores only a sha256 hash; the raw token appears only in the email link and hashes to the stored value', async () => {
    const { d, sent, inserted } = reqDeps();
    await handleRequestDeletion('POST', BEARER, d);
    const stored = inserted[0].h as string;
    expect(stored).toMatch(/^[0-9a-f]{64}$/);
    const m = /#token=([A-Za-z0-9_-]{43})/.exec(sent[0].text);
    expect(m).not.toBeNull();
    expect(m![1]).not.toBe(stored);
    expect(await sha256Hex(m![1])).toBe(stored);
    expect(inserted[0].e).toBe(new Date(NOW.getTime() + 30 * 60000).toISOString());
  });
  it('d: a newer request voids the older one before inserting', async () => {
    const { d, calls } = reqDeps();
    await handleRequestDeletion('POST', BEARER, d);
    expect(calls.indexOf('void_live')).toBeGreaterThanOrEqual(0);
    expect(calls.indexOf('void_live')).toBeLessThan(calls.indexOf('insert'));
  });
  it('k: the fourth request in an hour is refused (429), nothing sent or stored', async () => {
    const { d, calls } = reqDeps({ countRecentRequests: async () => 3 });
    const r = await handleRequestDeletion('POST', BEARER, d);
    expect(r.status).toBe(429);
    expect(calls).not.toContain('send'); expect(calls).not.toContain('insert');
    expect(rateLimited(2)).toBe(false); expect(rateLimited(3)).toBe(true);
    expect((await handleRequestDeletion('POST', BEARER, reqDeps({ countRecentRequests: async () => 2 }).d)).status).toBe(200);
  });
  it('f: blockers stop the request, nothing sent or stored, an audit row is written', async () => {
    const { d, calls } = reqDeps({ blockers: async () => ['active_plan'] });
    const r = await handleRequestDeletion('POST', BEARER, d);
    expect(r.status).toBe(409);
    expect((r.body as any).messages).toEqual(['Cancel your plan in Billing first.']);
    expect(calls).toEqual(['audit:blocked']);
    const t = await handleRequestDeletion('POST', BEARER, reqDeps({ blockers: async () => ['team_owner_with_members'] }).d);
    expect((t.body as any).messages).toEqual(['Transfer ownership or remove the other members first.']);
  });
  it('fails closed when a lookup fails', async () => {
    const a = reqDeps({ blockers: async () => null });
    expect((await handleRequestDeletion('POST', BEARER, a.d)).status).toBe(403);
    expect(a.calls).not.toContain('send');
    const b = reqDeps({ countRecentRequests: async () => null });
    expect((await handleRequestDeletion('POST', BEARER, b.d)).status).toBe(403);
    expect(b.calls).not.toContain('insert');
  });
  it('m: a failed or unconfigured send voids the token; the email is built in memory only', async () => {
    const f = reqDeps({ sendEmail: async () => false });
    expect((await handleRequestDeletion('POST', BEARER, f.d)).status).toBe(502);
    expect(f.calls).toContain('void_one');
    const n = reqDeps({ sendEmail: async () => 'not_configured' });
    expect((await handleRequestDeletion('POST', BEARER, n.d)).status).toBe(503);
    expect(n.calls).toContain('void_one');
  });
  it('refuses when the auth record has no email', async () => {
    const { d, calls } = reqDeps({ getAuthUser: async () => ({ id: UID, email: null }) });
    expect((await handleRequestDeletion('POST', BEARER, d)).status).toBe(400);
    expect(calls).not.toContain('send');
  });
});

async function liveRow(token: string, over: Partial<RequestRow> = {}): Promise<RequestRow> {
  return { id: 'r1', user_id: UID, token_hash: await sha256Hex(token), created_at: NOW.toISOString(),
    expires_at: new Date(NOW.getTime() + 30 * 60000).toISOString(), used_at: null, voided_at: null, ...over };
}
function confDeps(row: RequestRow | null | 'error', o: Partial<ConfirmDeps> = {}) {
  const calls: string[] = []; let deletedFor: string | null = null;
  const d: ConfirmDeps = {
    getAuthUser: async () => ({ id: UID }),
    findRequestByHash: async () => row,
    blockers: async () => [],
    listStoragePaths: async () => [{ bucket: 'project-files', path: `${UID}/a.pdf` }],
    markUsed: async () => { calls.push('markUsed'); return true; },
    deleteUserData: async (u) => { calls.push('delete'); deletedFor = u; return { ok: true, counts: {} }; },
    removeStorage: async (items) => { calls.push('storage'); return items.length; },
    writeAudit: async (outcome) => { calls.push('audit:' + outcome); },
    now: () => NOW, log: () => {},
    ...o,
  };
  return { d, calls, get deletedFor() { return deletedFor; } };
}

describe('confirm-account-deletion', () => {
  it('deletes only the JWT user, then removes storage after the database delete', async () => {
    const t = generateToken(); const c = confDeps(await liveRow(t));
    const r = await handleConfirmDeletion('POST', BEARER, { token: t }, c.d);
    expect(r.status).toBe(200);
    expect(c.deletedFor).toBe(UID);
    expect(c.calls).toEqual(['markUsed', 'delete', 'storage']);
  });
  it('a: a body user id or email is refused and nothing is deleted', async () => {
    const t = generateToken(); const c = confDeps(await liveRow(t));
    for (const body of [{ token: t, user_id: OTHER }, { token: t, email: 'x@example.invalid' }, { user_id: OTHER }, null, 'x', [], { token: 'short' }]) {
      const r = await handleConfirmDeletion('POST', BEARER, body, c.d);
      expect(r.status).toBe(400);
    }
    expect(c.calls).toEqual([]);
  });
  it('c: a GET (link open, scanner, preview) deletes nothing', async () => {
    const t = generateToken(); const c = confDeps(await liveRow(t));
    expect((await handleConfirmDeletion('GET', BEARER, { token: t }, c.d)).status).toBe(405);
    expect(c.calls).toEqual([]);
  });
  it('c: the confirm page calls the delete only from the button handler, never on load (static check)', () => {
    const src = readFileSync(new URL('../src/pages/DeleteAccountConfirmPage.tsx', import.meta.url), 'utf8');
    const effect = /useEffect\(\(\) => \{[\s\S]*?\}, \[\]\);/.exec(src)![0];
    expect(effect).not.toContain('confirmAccountDeletion');
    expect(src).toContain('onClick={confirm}');
    expect(src.match(/confirmAccountDeletion\(/g)!.length).toBe(1);
  });
  it('d: single use, a second confirm with the same token is refused', async () => {
    const t = generateToken(); const used = await liveRow(t, { used_at: NOW.toISOString() });
    const c = confDeps(used);
    expect((await handleConfirmDeletion('POST', BEARER, { token: t }, c.d)).status).toBe(400);
    expect(c.calls).toEqual([]);
  });
  it('d: expires at 30 minutes, voided tokens are refused', async () => {
    const t = generateToken();
    const base = await liveRow(t);
    expect(tokenState(base, new Date(NOW.getTime() + 29 * 60000 + 59000))).toBe('live');
    expect(tokenState(base, new Date(NOW.getTime() + 30 * 60000))).toBe('expired');
    expect(expiryFrom(NOW)).toBe(base.expires_at);
    const exp = confDeps(base, { now: () => new Date(NOW.getTime() + 31 * 60000) });
    expect((await handleConfirmDeletion('POST', BEARER, { token: t }, exp.d)).status).toBe(400);
    const voided = confDeps(await liveRow(t, { voided_at: NOW.toISOString() }));
    expect((await handleConfirmDeletion('POST', BEARER, { token: t }, voided.d)).status).toBe(400);
    expect(exp.calls.concat(voided.calls)).toEqual([]);
  });
  it('d: an unknown token is refused', async () => {
    const c = confDeps(null);
    expect((await handleConfirmDeletion('POST', BEARER, { token: generateToken() }, c.d)).status).toBe(400);
    expect(c.calls).toEqual([]);
  });
  it('e: confirm while signed in as a different user is refused, nothing changes, token not consumed', async () => {
    const t = generateToken(); const c = confDeps(await liveRow(t), { getAuthUser: async () => ({ id: OTHER }) });
    const r = await handleConfirmDeletion('POST', BEARER, { token: t }, c.d);
    expect(r.status).toBe(403);
    expect(c.calls).toEqual(['audit:refused']);
  });
  it('f: blockers at confirm stop everything', async () => {
    const t = generateToken(); const c = confDeps(await liveRow(t), { blockers: async () => ['team_owner_with_members'] });
    expect((await handleConfirmDeletion('POST', BEARER, { token: t }, c.d)).status).toBe(409);
    expect(c.calls).toEqual(['audit:blocked']);
  });
  it('fails closed: lookup errors refuse and nothing runs', async () => {
    const t = generateToken();
    const a = confDeps('error'); expect((await handleConfirmDeletion('POST', BEARER, { token: t }, a.d)).status).toBe(403);
    const b = confDeps(await liveRow(t), { blockers: async () => null }); expect((await handleConfirmDeletion('POST', BEARER, { token: t }, b.d)).status).toBe(403);
    const s = confDeps(await liveRow(t), { listStoragePaths: async () => null }); expect((await handleConfirmDeletion('POST', BEARER, { token: t }, s.d)).status).toBe(500);
    expect(a.calls.concat(b.calls, s.calls)).toEqual([]);
  });
  it('a lost race on the token (already marked used) deletes nothing', async () => {
    const t = generateToken(); const c = confDeps(await liveRow(t), { markUsed: async () => false });
    expect((await handleConfirmDeletion('POST', BEARER, { token: t }, c.d)).status).toBe(400);
    expect(c.calls).toEqual([]);
  });
  it('a failed database delete returns a generic message, writes a failed audit row, removes no files', async () => {
    const t = generateToken(); const c = confDeps(await liveRow(t), { deleteUserData: async () => ({ ok: false }) });
    const r = await handleConfirmDeletion('POST', BEARER, { token: t }, c.d);
    expect(r.status).toBe(500);
    expect(JSON.stringify(r.body)).not.toContain('delete_failed');
    expect(c.calls).toEqual(['markUsed', 'audit:failed']);
  });
});

describe('policy and wording', () => {
  it('token shape, strict input and constant-time compare', async () => {
    const t = generateToken();
    expect(t).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(generateToken()).not.toBe(t);
    expect(parseConfirmInput({ token: t }).ok).toBe(true);
    expect(parseConfirmInput({ token: t, x: 1 }).ok).toBe(false);
    expect(timingSafeEqualStr('abc', 'abc')).toBe(true);
    expect(timingSafeEqualStr('abc', 'abd')).toBe(false);
    expect(timingSafeEqualStr('abc', 'abcd')).toBe(false);
  });
  it('email: required wording, no dashes, token only in the link', () => {
    const m = buildDeletionEmail({ confirmUrl: 'https://app.example.invalid/account/delete#token=T', minutes: 30 });
    expect(m.subject).toBe('Confirm deletion of your Concludo account');
    for (const part of [m.text, m.html, m.subject]) expect(part).not.toMatch(/[\u2013\u2014]/);
    for (const part of [m.text, m.html]) expect(part).toContain('If this was not you');
    expect(m.text).toContain('expires in 30 minutes and works once');
    expect(m.text).toContain('Change your password and contact hello@concludo.au.');
    expect(m.text).toContain('Concludo turns every conversation into action.');
  });
  it('client: the token is read from the fragment once and removed from the address bar', () => {
    const store = new Map<string, string>(); let cleared = 0;
    const st = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } };
    const t = generateToken();
    expect(captureDeletionToken({ hash: `#token=${t}` }, st, () => { cleared++; })).toBe(t);
    expect(cleared).toBe(1);
    expect(captureDeletionToken({ hash: '' }, st, () => { cleared++; })).toBe(t); // after sign-in redirect
    expect(captureDeletionToken({ hash: '#token=bad' }, { getItem: () => null, setItem: () => {} }, () => {})).toBeNull();
  });
  it('new UI and email files have no em or en dashes', () => {
    for (const f of ['../src/components/account/DeleteAccountPanel.tsx', '../src/pages/DeleteAccountConfirmPage.tsx',
      '../../supabase/functions/request-account-deletion/deletionEmail.ts']) {
      expect(readFileSync(new URL(f, import.meta.url), 'utf8')).not.toMatch(/[\u2013\u2014]/);
    }
  });
});
