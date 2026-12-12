import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Personal or Shared actions (v40).
 * Every action is Personal unless its owner chooses to share it with the
 * action's own team. Shared means ownership_type = 'team' with a team_id.
 */
export type ActionVisibility = 'personal' | 'shared';
export type ActionHubScope = 'my' | 'shared_by_me' | 'team' | 'all';

export interface ActionHubScopeOption {
  value: ActionHubScope;
  label: string;
  description: string;
}

/** The four Hub views, in menu order. Labels and descriptions are fixed text. */
export const ACTION_HUB_SCOPE_OPTIONS: ActionHubScopeOption[] = [
  { value: 'my', label: 'My actions', description: 'Actions you own. Personal ones are visible only to you.' },
  { value: 'shared_by_me', label: 'Shared by me', description: 'Actions you have shared with your team.' },
  { value: 'team', label: 'Team actions', description: 'Actions shared with your team, by you and by others.' },
  { value: 'all', label: 'All permitted actions', description: 'Your own actions plus actions shared with you.' },
];

export const DEFAULT_ACTION_HUB_SCOPE: ActionHubScope = 'my';

export function isActionHubScope(value: unknown): value is ActionHubScope {
  return ACTION_HUB_SCOPE_OPTIONS.some((o) => o.value === value);
}

export function scopeOption(scope: ActionHubScope): ActionHubScopeOption {
  return ACTION_HUB_SCOPE_OPTIONS.find((o) => o.value === scope) || ACTION_HUB_SCOPE_OPTIONS[0];
}

/** The team picker only applies to the Team and All views. */
export function scopeUsesTeamPicker(scope: ActionHubScope): boolean {
  return scope === 'team' || scope === 'all';
}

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
 * "shared_by_me" is my own rows that are Shared.
 * "team" shows Shared team rows only, by anyone.
 * "all" is whatever the server permits.
 * teamId (optional) narrows the "team" and "all" views to one team. In "all" it
 * keeps rows that are not Shared (the user's own Personal rows) and Shared rows
 * of that team. A null or 'all' teamId means every team.
 */
export function filterActionsByScope<T extends VisibilityShape>(
  actions: T[],
  scope: ActionHubScope,
  currentUserId: string | null | undefined,
  teamId?: string | null
): T[] {
  const team = teamId && teamId !== 'all' ? teamId : null;
  if (scope === 'my') {
    if (!currentUserId) return [];
    return actions.filter((a) => a.user_id === currentUserId);
  }
  if (scope === 'shared_by_me') {
    if (!currentUserId) return [];
    return actions.filter((a) => a.user_id === currentUserId && visibilityOf(a) === 'shared');
  }
  if (scope === 'team') {
    return actions.filter((a) => visibilityOf(a) === 'shared' && (!team || a.team_id === team));
  }
  if (!team) return actions;
  return actions.filter((a) => visibilityOf(a) !== 'shared' || a.team_id === team);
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
