import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Personal or Shared actions (v40).
 * Every action is Personal unless its owner chooses to share it with the
 * action's own team. Shared means ownership_type = 'team' with a team_id.
 */
export type ActionVisibility = 'personal' | 'shared';
export type ActionHubScope = 'my' | 'team' | 'all';

export const SHARE_ASSIGNEE_CONFIRM = "This shows the assignee's name to your team.";

interface VisibilityShape {
  ownership_type?: string | null;
  team_id?: string | null;
  user_id?: string | null;
}

/** Shared only when stored as a team row with a team id. Anything else is Personal. */
export function visibilityOf(action: VisibilityShape): ActionVisibility {
  return action.ownership_type === 'team' && !!action.team_id ? 'shared' : 'personal';
}

export function visibilityLabel(action: VisibilityShape): 'Personal' | 'Shared' {
  return visibilityOf(action) === 'shared' ? 'Shared' : 'Personal';
}

/** The choice is offered only when the project belongs to a team. */
export function canChooseVisibility(project: { ownership_type?: string | null; team_id?: string | null } | null | undefined): boolean {
  return !!project && project.ownership_type === 'team' && !!project.team_id;
}

/** Default is always Personal. Shared only when explicitly chosen for a team project. */
export function resolveSaveOwnership(
  choice: ActionVisibility | undefined,
  project: { ownership_type?: string | null; team_id?: string | null } | null | undefined
): { ownership_type: 'personal' | 'team'; team_id: string | null } {
  if (choice === 'shared' && canChooseVisibility(project)) {
    return { ownership_type: 'team', team_id: project!.team_id as string };
  }
  return { ownership_type: 'personal', team_id: null };
}

/**
 * Hub scopes. "my" filters user_id explicitly (it does not rely on RLS alone).
 * "team" shows shared team rows only. "all" is whatever the server permits.
 */
export function filterActionsByScope<T extends VisibilityShape>(
  actions: T[],
  scope: ActionHubScope,
  currentUserId: string | null | undefined
): T[] {
  if (scope === 'my') {
    if (!currentUserId) return [];
    return actions.filter((a) => a.user_id === currentUserId);
  }
  if (scope === 'team') {
    return actions.filter((a) => visibilityOf(a) === 'shared');
  }
  return actions;
}

/** Owner-only switch, done by the server function so it is audited. */
export async function setActionVisibility(
  supabase: SupabaseClient,
  actionId: string,
  visibility: ActionVisibility
): Promise<{ error: Error | null }> {
  const { error } = await supabase.rpc('set_action_visibility', {
    p_action_id: actionId,
    p_visibility: visibility,
  });
  return { error: error ? new Error(error.message) : null };
}
