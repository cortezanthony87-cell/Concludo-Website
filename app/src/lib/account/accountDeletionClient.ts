import type { SupabaseClient } from '@supabase/supabase-js';

export type RequestDeletionResult =
  | { status: 'sent'; message: string }
  | { status: 'blocked'; messages: string[] }
  | { status: 'rate_limited' }
  | { status: 'not_configured' }
  | { status: 'error' };

export type ConfirmDeletionResult =
  | { status: 'deleted' }
  | { status: 'blocked' }
  | { status: 'refused' }
  | { status: 'error' };

const TOKEN_KEY = 'concludo_account_deletion_token';
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

/** Reads the token from the URL fragment once, keeps it in sessionStorage for this tab and removes it from the address bar. */
export function captureDeletionToken(loc: { hash: string }, store: Pick<Storage, 'getItem' | 'setItem'>, clearHash: () => void): string | null {
  const m = /(?:^#|&)token=([^&]+)/.exec(loc.hash || '');
  if (m && TOKEN_RE.test(m[1])) {
    store.setItem(TOKEN_KEY, m[1]);
    clearHash();
    return m[1];
  }
  const kept = store.getItem(TOKEN_KEY);
  return kept && TOKEN_RE.test(kept) ? kept : null;
}
export function forgetDeletionToken(store: Pick<Storage, 'removeItem'>): void { store.removeItem(TOKEN_KEY); }

async function errorBody(error: unknown): Promise<{ status?: number; body?: any }> {
  const ctx = (error as { context?: Response } | null)?.context;
  if (!ctx || typeof ctx.json !== 'function') return {};
  try { return { status: ctx.status, body: await ctx.json() }; } catch { return { status: ctx.status }; }
}

/** Step 1. Sends no id and no email: the server uses the signed-in account only. */
export async function requestAccountDeletion(supabase: SupabaseClient): Promise<RequestDeletionResult> {
  try {
    const { data, error } = await supabase.functions.invoke('request-account-deletion', { body: {} });
    if (!error && (data as any)?.ok === true) return { status: 'sent', message: String((data as any).message || '') };
    const e = await errorBody(error);
    if (e.status === 409 && Array.isArray(e.body?.messages)) return { status: 'blocked', messages: e.body.messages as string[] };
    if (e.status === 429) return { status: 'rate_limited' };
    if (e.status === 503) return { status: 'not_configured' };
    return { status: 'error' };
  } catch { return { status: 'error' }; }
}

/** Step 3. Called only from the confirm button, never on page load. */
export async function confirmAccountDeletion(supabase: SupabaseClient, token: string): Promise<ConfirmDeletionResult> {
  try {
    const { data, error } = await supabase.functions.invoke('confirm-account-deletion', { body: { token } });
    if (!error && (data as any)?.ok === true) return { status: 'deleted' };
    const e = await errorBody(error);
    if (e.status === 409) return { status: 'blocked' };
    if (e.status === 400 || e.status === 403) return { status: 'refused' };
    return { status: 'error' };
  } catch { return { status: 'error' }; }
}
