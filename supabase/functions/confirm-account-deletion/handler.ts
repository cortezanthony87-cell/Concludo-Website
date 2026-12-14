// confirm-account-deletion: pure confirm handler with injected dependencies (testable without Deno).
// JWT required. Input { token } only. The caller must be the same user who requested deletion.
import {
  GENERIC_CONFIRM_FAILURE, parseConfirmInput, sha256Hex, timingSafeEqualStr, tokenState, type RequestRow,
} from './policy.ts';

export interface AuthUser { id: string }
export interface ConfirmDeps {
  getAuthUser(authHeader: string): Promise<AuthUser | null>;
  findRequestByHash(hash: string): Promise<RequestRow | null | 'error'>;
  blockers(userId: string): Promise<string[] | null>;
  listStoragePaths(userId: string): Promise<{ bucket: string; path: string }[] | null>;
  markUsed(requestId: string, nowIso: string): Promise<boolean>;      // atomic: only if still unused and unvoided
  deleteUserData(userId: string, requestedAtIso: string | null): Promise<{ ok: boolean; counts?: Record<string, number> }>;
  removeStorage(items: { bucket: string; path: string }[]): Promise<number>; // returns count removed
  writeAudit(outcome: 'blocked' | 'failed' | 'refused', userId: string): Promise<void>;
  now(): Date;
  log(code: string): void;
}
export interface HandlerResult { status: number; body: Record<string, unknown> }

const refuse = (deps: ConfirmDeps, code: string, status = 400): HandlerResult => {
  deps.log(code);
  return { status, body: { ok: false, error: 'not_available', message: GENERIC_CONFIRM_FAILURE } };
};

export async function handleConfirmDeletion(
  method: string, authHeader: string, body: unknown, deps: ConfirmDeps,
): Promise<HandlerResult> {
  if (method !== 'POST') return { status: 405, body: { ok: false, error: 'method_not_allowed' } };
  if (!authHeader.startsWith('Bearer ')) return { status: 401, body: { ok: false, error: 'unauthorised' } };
  const user = await deps.getAuthUser(authHeader);
  if (!user) return { status: 401, body: { ok: false, error: 'unauthorised' } };

  const input = parseConfirmInput(body);
  if (!input.ok) return refuse(deps, 'bad_input');

  const hash = await sha256Hex(input.token);
  const row = await deps.findRequestByHash(hash);
  if (row === 'error') return refuse(deps, 'lookup_failed', 403);
  if (!row || !timingSafeEqualStr(row.token_hash, hash)) return refuse(deps, 'unknown_token');

  const now = deps.now();
  const state = tokenState(row, now);
  if (state !== 'live') return refuse(deps, `token_${state}`);

  // Link opened while signed in as someone else: refuse, change nothing, do not consume the token.
  if (!timingSafeEqualStr(row.user_id, user.id)) {
    await deps.writeAudit('refused', user.id);
    return refuse(deps, 'wrong_user', 403);
  }

  // Blockers are checked again here. Nothing changes if blocked.
  const bl = await deps.blockers(user.id);
  if (bl === null) return refuse(deps, 'blocker_lookup_failed', 403);
  if (bl.length > 0) {
    await deps.writeAudit('blocked', user.id);
    deps.log('blocked');
    return { status: 409, body: { ok: false, error: 'blocked', blockers: bl } };
  }

  // Collect storage paths first. Files are removed only after the database delete has committed.
  const files = await deps.listStoragePaths(user.id);
  if (files === null) return refuse(deps, 'storage_list_failed', 500);

  if (!(await deps.markUsed(row.id, now.toISOString()))) return refuse(deps, 'token_race');

  const res = await deps.deleteUserData(user.id, row.created_at ?? null);
  if (!res.ok) {
    await deps.writeAudit('failed', user.id);
    return refuse(deps, 'delete_failed', 500);
  }
  let removed = 0;
  try { removed = await deps.removeStorage(files); } catch { deps.log('storage_remove_failed'); }
  deps.log(`completed storage_removed=${removed}/${files.length}`);
  return { status: 200, body: { ok: true } };
}
