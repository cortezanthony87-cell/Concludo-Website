// confirm-account-deletion: permanently deletes the signed-in user's account after a valid email token.
// verify_jwt true. Input { token } only. The user id comes from the verified JWT only.
// The database work runs in one transaction inside delete_user_data(), which also removes the auth user.
// Storage files are removed afterwards (best effort, count logged). No email, token or content is logged.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { handleConfirmDeletion, type ConfirmDeps } from './handler.ts';
import { sha256Hex, type RequestRow } from './policy.ts';

const ORIGINS = ['https://app.concludo.com.au', 'https://connect.concludo.au', 'https://www.concludo.au'];
function cors(req: Request): Record<string, string> {
  const o = req.headers.get('origin') || '';
  return {
    'Access-Control-Allow-Origin': ORIGINS.includes(o) ? o : ORIGINS[0],
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
}
const BUCKET = 'project-files';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
  const respond = (status: number, body: Record<string, unknown>) =>
    new Response(JSON.stringify(body), {
      status, headers: { ...cors(req), 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  const url = Deno.env.get('SUPABASE_URL');
  const anon = Deno.env.get('SUPABASE_ANON_KEY');
  const svc = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !anon || !svc) return respond(500, { ok: false, error: 'server_error' });

  const auth = req.headers.get('authorization') || '';
  const opts = { auth: { autoRefreshToken: false, persistSession: false } };
  const caller = createClient(url, anon, { ...opts, global: { headers: { Authorization: auth } } });
  const service = createClient(url, svc, opts);

  async function walk(prefix: string, depth: number, out: { bucket: string; path: string }[]): Promise<boolean> {
    const { data, error } = await service.storage.from(BUCKET).list(prefix, { limit: 1000 });
    if (error) return false;
    for (const it of data ?? []) {
      const p = `${prefix}/${it.name}`;
      if (it.id) out.push({ bucket: BUCKET, path: p });
      else if (depth < 4 && !(await walk(p, depth + 1, out))) return false;
    }
    return true;
  }

  const deps: ConfirmDeps = {
    async getAuthUser() {
      const { data, error } = await caller.auth.getUser();
      return error || !data?.user ? null : { id: data.user.id };
    },
    async findRequestByHash(hash) {
      const { data, error } = await service.from('account_deletion_requests')
        .select('id, user_id, token_hash, created_at, expires_at, used_at, voided_at').eq('token_hash', hash).maybeSingle();
      if (error) return 'error';
      return (data as RequestRow | null) ?? null;
    },
    async blockers(userId) {
      const { data, error } = await service.rpc('account_deletion_blockers', { p_uid: userId });
      return error || !Array.isArray(data) ? null : (data as string[]);
    },
    async listStoragePaths(userId) {
      const out: { bucket: string; path: string }[] = [];
      return (await walk(userId, 0, out)) ? out : null;
    },
    async markUsed(requestId, nowIso) {
      const { data, error } = await service.from('account_deletion_requests').update({ used_at: nowIso })
        .eq('id', requestId).is('used_at', null).is('voided_at', null).select('id');
      return !error && Array.isArray(data) && data.length === 1;
    },
    async deleteUserData(userId, requestedAtIso) {
      const { data, error } = await service.rpc('delete_user_data', { p_uid: userId, p_requested_at: requestedAtIso });
      if (error) return { ok: false };
      return { ok: true, counts: data as Record<string, number> };
    },
    async removeStorage(items) {
      if (items.length === 0) return 0;
      const { data, error } = await service.storage.from(BUCKET).remove(items.map((i) => i.path));
      return error ? 0 : (data?.length ?? 0);
    },
    async writeAudit(outcome, userId) {
      await service.from('account_deletion_audit').insert({
        user_hash: await sha256Hex(userId), row_counts: {}, outcome,
      });
    },
    now: () => new Date(),
    log: (code) => console.log(JSON.stringify({ fn: 'confirm-account-deletion', result: code })),
  };

  let body: unknown = null;
  try { body = await req.json(); } catch { body = null; }
  try {
    const res = await handleConfirmDeletion(req.method, auth, body, deps);
    return respond(res.status, res.body);
  } catch {
    console.log(JSON.stringify({ fn: 'confirm-account-deletion', result: 'error' }));
    return respond(500, { ok: false, error: 'server_error' });
  }
});
