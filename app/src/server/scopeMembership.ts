// v40: membership check for ids taken from a request body, used where the handler then reads or writes with the service role.
// Fails closed: any lookup error, thrown exception or missing id returns a denial, never a pass.
// A team owner (teams.owner_id) or organisation owner (organizations.owner_id) passes even without a members row.

export type ScopeCheck = { ok: true } | { ok: false; status: 403; error: string };

const DENY_TEAM = 'Access denied: user is not an authorized member of this team';
const DENY_ORG = 'Access denied: user is not an authorized member of this organization';

async function hasRow(query: PromiseLike<{ data: unknown; error: unknown }>): Promise<boolean> {
  const { data, error } = await query;
  if (error) throw new Error('lookup_failed');
  return !!data;
}

export async function checkScopeMembership(
  client: any,
  userId: string | null | undefined,
  scope: { teamId?: unknown; organizationId?: unknown },
): Promise<ScopeCheck> {
  try {
    const { teamId, organizationId } = scope;
    if ((teamId || organizationId) && !userId) return { ok: false, status: 403, error: DENY_TEAM };
    if (teamId) {
      if (typeof teamId !== 'string') return { ok: false, status: 403, error: DENY_TEAM };
      const member = await hasRow(client.from('team_members').select('id').eq('team_id', teamId).eq('user_id', userId).maybeSingle());
      const owner = member || await hasRow(client.from('teams').select('id').eq('id', teamId).eq('owner_id', userId).maybeSingle());
      if (!member && !owner) return { ok: false, status: 403, error: DENY_TEAM };
    }
    if (organizationId) {
      if (typeof organizationId !== 'string') return { ok: false, status: 403, error: DENY_ORG };
      const member = await hasRow(client.from('organization_members').select('id').eq('organization_id', organizationId).eq('user_id', userId).maybeSingle());
      const owner = member || await hasRow(client.from('organizations').select('id').eq('id', organizationId).eq('owner_id', userId).maybeSingle());
      if (!member && !owner) return { ok: false, status: 403, error: DENY_ORG };
    }
    return { ok: true };
  } catch {
    return { ok: false, status: 403, error: 'Access denied: membership could not be verified' };
  }
}
