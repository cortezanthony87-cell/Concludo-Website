import { describe, expect, it } from 'bun:test';
import {
  PENDING_EXPIRY_MINUTES, canSend, invitationIsSendable, parseInput, roleLabelFor, teamDailyCapReached, withinMinGap,
} from '../../supabase/functions/send-team-invitation/policy';
import { sendInvitationEmail, EMAIL_NOT_SENT_MESSAGE } from '../src/lib/teams/teamClient';
import { readFileSync } from 'node:fs';

const ID = '4b3a7ff1-5a5f-40a9-9b3b-06770d02e679';
const now = new Date('2026-12-09T10:00:00Z');

describe('send-team-invitation rules', () => {
  it('accepts only { invitation_id }', () => {
    expect(parseInput({ invitation_id: ID })).toEqual({ ok: true, invitationId: ID });
    expect(parseInput({ invitation_id: ID, to: 'x@y.com' }).ok).toBe(false);
    expect(parseInput({ invitation_id: ID, subject: 's' }).ok).toBe(false);
    expect(parseInput({ invitation_id: 'nope' }).ok).toBe(false);
    expect(parseInput(null).ok).toBe(false);
    expect(parseInput([ID]).ok).toBe(false);
  });
  it('allows owner and admin only', () => {
    expect(canSend('owner')).toBe(true);
    expect(canSend('admin')).toBe(true);
    expect(canSend('member')).toBe(false);
    expect(canSend('viewer')).toBe(false);
    expect(canSend(undefined)).toBe(false);
  });
  it('refuses accepted, declined and expired invitations', () => {
    const future = '2026-12-12T00:00:00Z';
    expect(invitationIsSendable({ status: 'pending', expires_at: future }, now)).toBe(true);
    expect(invitationIsSendable({ status: 'accepted', expires_at: future }, now)).toBe(false);
    expect(invitationIsSendable({ status: 'pending', expires_at: '2026-12-01T00:00:00Z' }, now)).toBe(false);
  });
  it('10 minute gap and 20 per day', () => {
    expect(withinMinGap(null, now)).toBe(false);
    expect(withinMinGap('2026-12-09T09:55:00Z', now)).toBe(true);
    expect(withinMinGap('2026-12-09T09:49:00Z', now)).toBe(false);
    expect(teamDailyCapReached(19)).toBe(false);
    expect(teamDailyCapReached(20)).toBe(true);
  });
  it('role labels', () => {
    expect(roleLabelFor('admin')).toBe('Administrator');
    expect(roleLabelFor('weird')).toBe('Member');
  });
});

describe('client send', () => {
  it('sends only the invitation id and reports success', async () => {
    let seen: any;
    const sb: any = { functions: { invoke: async (n: string, o: any) => { seen = { n, o }; return { data: { ok: true }, error: null }; } } };
    expect(await sendInvitationEmail(sb, ID)).toEqual({ sent: true });
    expect(seen).toEqual({ n: 'send-team-invitation', o: { body: { invitation_id: ID } } });
  });
  it('failure, error or throw gives sent:false and never throws', async () => {
    const a: any = { functions: { invoke: async () => ({ data: null, error: new Error('x') }) } };
    const b: any = { functions: { invoke: async () => { throw new Error('boom'); } } };
    const c: any = { functions: { invoke: async () => ({ data: { ok: false }, error: null }) } };
    expect(await sendInvitationEmail(a, ID)).toEqual({ sent: false });
    expect(await sendInvitationEmail(b, ID)).toEqual({ sent: false });
    expect(await sendInvitationEmail(c, ID)).toEqual({ sent: false });
  });
  it('fallback message text', () => {
    expect(EMAIL_NOT_SENT_MESSAGE).toBe('Invitation saved, email not sent');
  });
  it('page shows the fallback and never blocks the saved invitation', () => {
    const src = readFileSync(new URL('../src/pages/TeamSettingsPage.tsx', import.meta.url), 'utf8');
    expect(src).toContain('sendInvitationEmail(supabase, res.data.id)');
    expect(src).toContain('sendInvitationEmail(supabase, invId)');
    expect(src).toContain('setInviteError(EMAIL_NOT_SENT_MESSAGE)');
  });
  it('function never logs secrets or recipient', () => {
    const f = readFileSync(new URL('../../supabase/functions/send-team-invitation/index.ts', import.meta.url), 'utf8');
    const logs = f.split('\n').filter((l) => l.includes('console.'));
    for (const l of logs) { expect(l).not.toMatch(/apiKey|EMAIL_API_KEY|email|from\b/i); }
  });
});

describe('v2: overlapping sends', () => {
  const fn = readFileSync(new URL('../../supabase/functions/send-team-invitation/index.ts', import.meta.url), 'utf8');
  it('pending claim expires after 10 minutes', () => {
    expect(PENDING_EXPIRY_MINUTES).toBe(10);
  });
  it('function claims a pending row before it sends, and refuses on a unique violation', () => {
    expect(fn.indexOf("result: 'pending'")).toBeGreaterThan(-1);
    expect(fn.indexOf("result: 'pending'")).toBeLessThan(fn.indexOf("fetch('https://api.resend.com/emails'"));
    expect(fn).toContain("'23505'");
    expect(fn).toContain("pending_expired");
  });
  it('limits are checked after the claim and exclude the claim row', () => {
    expect(fn.indexOf("result: 'pending'")).toBeLessThan(fn.indexOf('withinMinGap('));
    expect(fn).toContain(".neq('id', logId)");
  });
  it('page ignores repeat clicks on resend while one is in flight', () => {
    const src = readFileSync(new URL('../src/pages/TeamSettingsPage.tsx', import.meta.url), 'utf8');
    expect(src).toContain('resendingRef.current.has(invId)');
  });
});
