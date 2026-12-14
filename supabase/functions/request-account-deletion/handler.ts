// request-account-deletion: pure request handler with injected dependencies (testable without Deno).
// JWT required. The user id AND the destination email come only from the verified auth record.
// No request body field is read at all.
import {
  GENERIC_SENT_MESSAGE, expiryFrom, generateToken, rateLimited, sha256Hex, blockerMessages, LINK_TTL_MINUTES,
} from './policy.ts';
import { buildDeletionEmail } from './deletionEmail.ts';

export interface AuthUser { id: string; email: string | null }
export interface RequestDeps {
  getAuthUser(authHeader: string): Promise<AuthUser | null>;
  countRecentRequests(userId: string, sinceIso: string): Promise<number | null>;
  blockers(userId: string): Promise<string[] | null>;          // null = lookup failed
  voidLiveRequests(userId: string, nowIso: string): Promise<boolean>;
  insertRequest(userId: string, tokenHash: string, expiresAtIso: string): Promise<string | null>; // id
  voidRequest(id: string, nowIso: string): Promise<void>;
  sendEmail(m: { to: string; subject: string; text: string; html: string }): Promise<boolean | 'not_configured'>;
  writeAudit(outcome: 'blocked' | 'failed' | 'refused', userId: string): Promise<void>; // hashes inside
  now(): Date;
  appUrl: string;
  log(code: string): void;
}
export interface HandlerResult { status: number; body: Record<string, unknown> }

export async function handleRequestDeletion(
  method: string, authHeader: string, deps: RequestDeps,
): Promise<HandlerResult> {
  if (method !== 'POST') return { status: 405, body: { ok: false, error: 'method_not_allowed' } };
  if (!authHeader.startsWith('Bearer ')) return { status: 401, body: { ok: false, error: 'unauthorised' } };
  const user = await deps.getAuthUser(authHeader);
  if (!user) return { status: 401, body: { ok: false, error: 'unauthorised' } };
  const email = user.email;
  if (!email) { deps.log('no_email_on_record'); return { status: 400, body: { ok: false, error: 'no_email' } }; }

  const now = deps.now();
  const since = new Date(now.getTime() - 60 * 60 * 1000).toISOString();
  const recent = await deps.countRecentRequests(user.id, since);
  if (recent === null) { deps.log('rate_lookup_failed'); return { status: 403, body: { ok: false, error: 'refused' } }; }
  if (rateLimited(recent)) { deps.log('rate_limited'); return { status: 429, body: { ok: false, error: 'rate_limited' } }; }

  const bl = await deps.blockers(user.id);
  if (bl === null) { deps.log('blocker_lookup_failed'); return { status: 403, body: { ok: false, error: 'refused' } }; }
  if (bl.length > 0) {
    await deps.writeAudit('blocked', user.id);
    deps.log('blocked');
    return { status: 409, body: { ok: false, error: 'blocked', blockers: bl, messages: blockerMessages(bl) } };
  }

  const token = generateToken();
  const hash = await sha256Hex(token);
  if (!(await deps.voidLiveRequests(user.id, now.toISOString()))) {
    deps.log('void_failed'); return { status: 500, body: { ok: false, error: 'server_error' } };
  }
  const id = await deps.insertRequest(user.id, hash, expiryFrom(now));
  if (!id) { deps.log('insert_failed'); return { status: 500, body: { ok: false, error: 'server_error' } }; }

  const mail = buildDeletionEmail({
    confirmUrl: `${deps.appUrl}/account/delete#token=${token}`, minutes: LINK_TTL_MINUTES,
  });
  const sent = await deps.sendEmail({ to: email, subject: mail.subject, text: mail.text, html: mail.html });
  if (sent === 'not_configured') {
    await deps.voidRequest(id, now.toISOString());
    deps.log('not_configured');
    return { status: 503, body: { ok: false, error: 'email_not_configured' } };
  }
  if (!sent) {
    await deps.voidRequest(id, now.toISOString());
    deps.log('send_failed');
    return { status: 502, body: { ok: false, error: 'send_failed' } };
  }
  deps.log('sent');
  return { status: 200, body: { ok: true, message: GENERIC_SENT_MESSAGE } };
}
