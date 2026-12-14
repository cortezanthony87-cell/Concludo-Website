// request-account-deletion: emails a one-time confirmation link to the account's registered email.
// verify_jwt true. No id or email is read from the request. Nothing is deleted here.
// Secrets used by name only: EMAIL_API_KEY, EMAIL_FROM. Values are never logged or returned.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { handleRequestDeletion, type RequestDeps } from './handler.ts';
import { sha256Hex } from './policy.ts';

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

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
  const url = Deno.env.get('SUPABASE_URL');
  const anon = Deno.env.get('SUPABASE_ANON_KEY');
  const svc = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const respond = (status: number, body: Record<string, unknown>) =>
    new Response(JSON.stringify(body), {
      status, headers: { ...cors(req), 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  if (!url || !anon || !svc) return respond(500, { ok: false, error: 'server_error' });

  const auth = req.headers.get('authorization') || '';
  const opts = { auth: { autoRefreshToken: false, persistSession: false } };
  const caller = createClient(url, anon, { ...opts, global: { headers: { Authorization: auth } } });
  const service = createClient(url, svc, opts);

  const deps: RequestDeps = {
    async getAuthUser() {
      const { data, error } = await caller.auth.getUser();
      if (error || !data?.user) return null;
      // Email comes from the auth record, never from the request.
      const { data: rec } = await service.auth.admin.getUserById(data.user.id);
      return { id: data.user.id, email: rec?.user?.email ?? null };
    },
    async countRecentRequests(userId, sinceIso) {
      const { count, error } = await service.from('account_deletion_requests')
        .select('id', { count: 'exact', head: true }).eq('user_id', userId).gte('created_at', sinceIso);
      return error ? null : (count ?? 0);
    },
    async blockers(userId) {
      const { data, error } = await service.rpc('account_deletion_blockers', { p_uid: userId });
      return error || !Array.isArray(data) ? null : (data as string[]);
    },
    async voidLiveRequests(userId, nowIso) {
      const { error } = await service.from('account_deletion_requests').update({ voided_at: nowIso })
        .eq('user_id', userId).is('used_at', null).is('voided_at', null);
      return !error;
    },
    async insertRequest(userId, tokenHash, expiresAtIso) {
      const { data, error } = await service.from('account_deletion_requests')
        .insert({ user_id: userId, token_hash: tokenHash, expires_at: expiresAtIso }).select('id').single();
      return error || !data ? null : (data.id as string);
    },
    async voidRequest(id, nowIso) {
      await service.from('account_deletion_requests').update({ voided_at: nowIso }).eq('id', id);
    },
    async sendEmail(m) {
      const apiKey = Deno.env.get('EMAIL_API_KEY');
      const from = Deno.env.get('EMAIL_FROM');
      if (!apiKey || !from) return 'not_configured';
      try {
        const r = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ from, to: [m.to], reply_to: 'hello@concludo.au', subject: m.subject, html: m.html, text: m.text }),
        });
        return r.ok;
      } catch { return false; }
    },
    async writeAudit(outcome, userId) {
      await service.from('account_deletion_audit').insert({
        user_hash: await sha256Hex(userId), requested_at: new Date().toISOString(), row_counts: {}, outcome,
      });
    },
    now: () => new Date(),
    appUrl: 'https://app.concludo.com.au',
    log: (code) => console.log(JSON.stringify({ fn: 'request-account-deletion', result: code })),
  };

  try {
    const res = await handleRequestDeletion(req.method, auth, deps);
    return respond(res.status, res.body);
  } catch {
    console.log(JSON.stringify({ fn: 'request-account-deletion', result: 'error' }));
    return respond(500, { ok: false, error: 'server_error' });
  }
});
