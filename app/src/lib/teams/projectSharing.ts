import type { SupabaseClient } from '@supabase/supabase-js';
import type { TeamRole } from './types';

/** A team the person can share a project into. Viewers can read but not add projects. */
export interface ShareableTeam {
  id: string;
  name: string;
  role: TeamRole;
}

export const SHARE_ROLES: TeamRole[] = ['owner', 'admin', 'member'];

export function canShareIntoTeam(role: string | null | undefined): boolean {
  return !!role && (SHARE_ROLES as string[]).includes(role);
}

export function toShareableTeams(teams: Array<{ id: string; name: string; currentRole: TeamRole }> | null | undefined): ShareableTeam[] {
  return (teams || [])
    .filter((t) => canShareIntoTeam(t.currentRole))
    .map((t) => ({ id: t.id, name: t.name, role: t.currentRole }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function friendlySharingError(message: string | null | undefined): string {
  const m = (message || '').toLowerCase();
  if (m.includes('teammates have added')) return 'Teammates have added items to this project, so it cannot be made personal again.';
  if (m.includes('not the owner') || m.includes('only the project owner')) return 'Only the person who created this project can change who it is shared with.';
  if (m.includes('not a member') || m.includes('role')) return 'You need to be an owner, admin or member of that team to share a project into it.';
  if (m.includes('subscription') || m.includes('seat')) return 'This team plan is not active yet, so projects cannot be shared into it.';
  if (m.includes('not found') || m.includes('deleted')) return 'This project could not be found. Reload the page and try again.';
  if (m.includes('authentication') || m.includes('jwt')) return 'Your session has expired. Sign in again and retry.';
  return 'The project could not be shared right now. Nothing was changed. Please try again.';
}

export interface ShareResult {
  ok: boolean;
  error?: string;
}

/** Move a project (and its decisions, actions and lessons) into a team. Server enforced. */
export async function shareProjectWithTeam(supabase: SupabaseClient, projectId: string, teamId: string): Promise<ShareResult> {
  const { error } = await supabase.rpc('share_project_with_team', { p_project_id: projectId, p_team_id: teamId });
  return error ? { ok: false, error: friendlySharingError(error.message) } : { ok: true };
}

/** Return a shared project to the owner only. Server enforced. */
export async function makeProjectPersonal(supabase: SupabaseClient, projectId: string): Promise<ShareResult> {
  const { error } = await supabase.rpc('make_project_personal', { p_project_id: projectId });
  return error ? { ok: false, error: friendlySharingError(error.message) } : { ok: true };
}
