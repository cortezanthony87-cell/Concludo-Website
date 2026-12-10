// send-team-invitation: emails a pending team invitation to its stored address.
// JWT required. Input { invitation_id } only. Owner or admin of the invitation's team only.
// Secrets used by name only: EMAIL_API_KEY, EMAIL_FROM. Values are never logged or returned.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';
import { buildInvitationEmail } from './invitationEmail.ts';
import {
  PENDING_EXPIRY_MINUTES, canSend, formatExpiry, invitationIsSendable, parseInput, roleLabelFor,
  teamDailyCapReached, withinMinGap,
} from './policy.ts';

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

function reply(req: Request, status: number, error?: string): Response {
  return new Response(JSON.stringify(error ? { ok: false, error } : { ok: true }), {
    status,
    headers: { ...cors(req), 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
  if (req.method !== 'POST') return reply(req, 405, 'method_not_allowed');

  const auth = req.headers.get('authorization') || '';
  if (!auth.startsWith('Bearer ')) return reply(req, 401, 'unauthorised');

  let body: unknown;
  try { body = await req.json(); } catch { return reply(req, 400, 'invalid_request'); }
  const input = parseInput(body);
  if (!input.ok) return reply(req, 400, 'invalid_request');
  const invitationId = input.invitationId;

  const url = Deno.env.get('SUPABASE_URL');
  const anon = Deno.env.get('SUPABASE_ANON_KEY');
  const svc = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !anon || !svc) return reply(req, 500, 'server_error');

  const opts = { auth: { autoRefreshToken: false, persistSession: false } };
  const caller = createClient(url, anon, { ...opts, global: { headers: { Authorization: auth } } });
  const service = createClient(url, svc, opts);

  try {
    const { data: u, error: ue } = await caller.auth.getUser();
    if (ue || !u?.user) return reply(req, 401, 'unauthorised');
    const userId = u.user.id;

    // Look up the invitation with the caller's JWT, so database rules apply to the caller.
    const { data: inv } = await caller
      .from('team_invitations')
      .select('id, team_id, email, role, status, expires_at')
      .eq('id', invitationId)
      .maybeSingle();
    if (!inv) return reply(req, 404, 'not_available');

    // Caller must be owner or admin of that team.
    const { data: mem } = await service
      .from('team_members').select('role')
      .eq('team_id', inv.team_id).eq('user_id', userId).maybeSingle();
    if (!canSend(mem?.role)) return reply(req, 404, 'not_available');

    const now = new Date();
    if (!invitationIsSendable(inv, now)) return reply(req, 409, 'not_available');

    // Both secrets must exist. Names only are checked, values are never exposed.
    const apiKey = Deno.env.get('EMAIL_API_KEY');
    const from = Deno.env.get('EMAIL_FROM');
    if (!apiKey || !from) {
      console.log(JSON.stringify({ invitation_id: invitationId, result: 'not_configured' }));
      return reply(req, 503, 'email_not_configured');
    }

    // Claim a send slot first. A partial unique index allows one 'pending' row per invitation,
    // so two overlapping calls cannot both send. Pending rows older than the expiry are released.
    const staleBefore = new Date(now.getTime() - PENDING_EXPIRY_MINUTES * 60 * 1000).toISOString();
    await service.from('team_invitation_email_log')
      .update({ result: 'failed', error_code: 'pending_expired' })
      .eq('invitation_id', invitationId).eq('result', 'pending').lt('sent_at', staleBefore);

    const { data: claim, error: claimErr } = await service
      .from('team_invitation_email_log')
      .insert({ invitation_id: invitationId, team_id: inv.team_id, sent_by: userId, result: 'pending' })
      .select('id').maybeSingle();
    if (claimErr || !claim) {
      const busy = claimErr?.code === '23505';
      console.log(JSON.stringify({ invitation_id: invitationId, result: busy ? 'send_in_progress' : 'error' }));
      return busy ? reply(req, 429, 'rate_limited') : reply(req, 500, 'server_error');
    }
    const logId: string = claim.id;
    const release = async () => { await service.from('team_invitation_email_log').delete().eq('id', logId); };

    // Limits, from the send log (service role only). Checked after the claim, excluding this row.
    const { data: last } = await service
      .from('team_invitation_email_log').select('sent_at')
      .eq('invitation_id', invitationId).eq('result', 'sent').neq('id', logId)
      .order('sent_at', { ascending: false }).limit(1).maybeSingle();
    if (withinMinGap(last?.sent_at ?? null, now)) {
      await release();
      console.log(JSON.stringify({ invitation_id: invitationId, result: 'rate_limited_invitation' }));
      return reply(req, 429, 'rate_limited');
    }
    const since = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
    const { count } = await service
      .from('team_invitation_email_log').select('id', { count: 'exact', head: true })
      .eq('team_id', inv.team_id).gte('sent_at', since).neq('id', logId);
    if (teamDailyCapReached(count ?? 0)) {
      await release();
      console.log(JSON.stringify({ invitation_id: invitationId, result: 'rate_limited_team' }));
      return reply(req, 429, 'rate_limited');
    }

    // Team name and role come from the database, never from the request.
    const { data: team } = await service.from('teams').select('name').eq('id', inv.team_id).maybeSingle();
    if (!team?.name) { await release(); return reply(req, 500, 'server_error'); }
    const mail = buildInvitationEmail({
      teamName: team.name,
      roleLabel: roleLabelFor(inv.role),
      recipientEmail: inv.email,
      expiresOn: formatExpiry(inv.expires_at),
    });

    let result: 'sent' | 'failed' = 'failed';
    let messageId: string | null = null;
    let errorCode: string | null = null;
    try {
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from, to: [inv.email], reply_to: 'hello@concludo.au',
          subject: mail.subject, html: mail.html, text: mail.text,
        }),
      });
      if (r.ok) {
        result = 'sent';
        const j = await r.json().catch(() => null);
        messageId = typeof j?.id === 'string' ? j.id : null;
      } else {
        errorCode = `provider_${r.status}`;
      }
    } catch {
      errorCode = 'network';
    }

    await service.from('team_invitation_email_log')
      .update({ result, provider_message_id: messageId, error_code: errorCode, sent_at: new Date().toISOString() })
      .eq('id', logId);
    console.log(JSON.stringify({ invitation_id: invitationId, result }));
    return result === 'sent' ? reply(req, 200) : reply(req, 502, 'send_failed');
  } catch {
    console.log(JSON.stringify({ invitation_id: invitationId, result: 'error' }));
    return reply(req, 500, 'server_error');
  }
});
