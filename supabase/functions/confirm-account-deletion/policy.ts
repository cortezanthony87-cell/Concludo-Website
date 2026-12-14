// Pure rules for account deletion. No Deno or network imports, so they can be unit tested.
// This file is identical in request-account-deletion and confirm-account-deletion.
export const LINK_TTL_MINUTES = 30;
export const MAX_REQUESTS_PER_HOUR = 3;

export type BlockerCode =
  | 'active_plan' | 'team_owner_with_members' | 'organisation_owner_with_members' | 'legal_hold_active';

export const BLOCKER_MESSAGES: Record<BlockerCode, string> = {
  active_plan: 'Cancel your plan in Billing first.',
  team_owner_with_members: 'Transfer ownership or remove the other members first.',
  organisation_owner_with_members: 'Transfer ownership of your organisation or remove the other members first.',
  legal_hold_active: 'A legal hold applies to your organisation. Contact hello@concludo.au.',
};

export function blockerMessages(codes: string[]): string[] {
  return codes.map((c) => BLOCKER_MESSAGES[c as BlockerCode] ?? 'This account cannot be deleted yet. Contact hello@concludo.au.');
}

/** A raw token is 32 random bytes, base64url, 43 characters. Only its sha256 is ever stored. */
export function generateToken(): string {
  const b = new Uint8Array(32);
  crypto.getRandomValues(b);
  let s = '';
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

/** Confirm accepts { token } only. Anything else, including an id or email, is refused. */
export function parseConfirmInput(body: unknown): { ok: true; token: string } | { ok: false } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok: false };
  const keys = Object.keys(body as Record<string, unknown>);
  if (keys.length !== 1 || keys[0] !== 'token') return { ok: false };
  const t = (body as Record<string, unknown>).token;
  if (typeof t !== 'string' || !TOKEN_RE.test(t)) return { ok: false };
  return { ok: true, token: t };
}

export async function sha256Hex(s: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Constant-time string comparison (length is not secret here: both sides are fixed-length hex or uuid). */
export function timingSafeEqualStr(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  const n = Math.max(x.length, y.length);
  for (let i = 0; i < n; i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

export interface RequestRow {
  id: string; user_id: string; token_hash: string;
  created_at?: string; expires_at: string; used_at: string | null; voided_at: string | null;
}
export type TokenState = 'live' | 'used' | 'voided' | 'expired';
export function tokenState(row: RequestRow, now: Date): TokenState {
  if (row.used_at) return 'used';
  if (row.voided_at) return 'voided';
  if (new Date(row.expires_at).getTime() <= now.getTime()) return 'expired';
  return 'live';
}

export function rateLimited(requestsInLastHour: number): boolean {
  return requestsInLastHour >= MAX_REQUESTS_PER_HOUR;
}

export function expiryFrom(now: Date): string {
  return new Date(now.getTime() + LINK_TTL_MINUTES * 60 * 1000).toISOString();
}

export const GENERIC_SENT_MESSAGE =
  `We have emailed a confirmation link to your registered email. It expires in ${LINK_TTL_MINUTES} minutes.`;
export const GENERIC_CONFIRM_FAILURE = 'We could not complete this request. Nothing was changed.';
