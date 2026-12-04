import type { SupabaseClient } from '@supabase/supabase-js';

export type DeleteRequestStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';

export interface DeleteRequestView {
  id: string;
  projectId: string;
  projectTitle: string;
  teamId: string;
  teamName: string;
  requesterLabel: string;
  reason: string | null;
  status: DeleteRequestStatus;
  createdAt: string;
  decidedAt: string | null;
  decisionNote: string | null;
  /** owner: I decide this one. requester: I asked for it. */
  perspective: 'owner' | 'requester';
}

export type DeleteMode = 'direct' | 'request';

export function toDeleteRequestView(r: Record<string, any>): DeleteRequestView {
  const email = typeof r.requester_email === 'string' ? r.requester_email.trim() : '';
  const name = typeof r.requester_name === 'string' ? r.requester_name.trim() : '';
  return {
    id: String(r.id),
    projectId: String(r.project_id),
    projectTitle: (r.project_title || 'Untitled project') as string,
    teamId: String(r.team_id),
    teamName: (r.team_name || 'your team') as string,
    requesterLabel: email || name || 'A teammate',
    reason: r.reason || null,
    status: r.status as DeleteRequestStatus,
    createdAt: r.created_at,
    decidedAt: r.decided_at || null,
    decisionNote: r.decision_note || null,
    perspective: r.perspective === 'owner' ? 'owner' : 'requester',
  };
}

export function friendlyDeleteRequestError(message: string | undefined): string {
  const m = (message || '').toLowerCase();
  if (m.includes('already waiting')) return 'A deletion request for this project is already waiting for the team owner.';
  if (m.includes('already been decided')) return 'This request has already been answered.';
  if (m.includes('only the team owner')) return 'Only the team owner can do that.';
  if (m.includes('not allowed')) return 'Your role on this team cannot ask to delete this project.';
  if (m.includes('authentication')) return 'Please sign in again.';
  return 'Something went wrong. Please try again.';
}

/** Team projects can be deleted directly only by the team owner. Everyone else sends a request. */
export async function getDeleteMode(
  supabase: SupabaseClient,
  project: { team_id?: string | null; ownership_type?: string | null },
  userId: string | null | undefined,
): Promise<DeleteMode> {
  if (project.ownership_type !== 'team' || !project.team_id || !userId) return 'direct';
  try {
    const { data, error } = await supabase.rpc('get_team_member_role', { p_team_id: project.team_id, p_user_id: userId });
    if (error) return 'request';
    return data === 'owner' ? 'direct' : 'request';
  } catch {
    return 'request';
  }
}

export async function requestProjectDelete(supabase: SupabaseClient, projectId: string, reason?: string) {
  return supabase.rpc('request_project_delete', { p_project_id: projectId, p_reason: reason?.trim() || null });
}
export async function decideProjectDelete(supabase: SupabaseClient, requestId: string, approve: boolean, note?: string) {
  return supabase.rpc('decide_project_delete', { p_request_id: requestId, p_approve: approve, p_note: note?.trim() || null });
}
export async function cancelProjectDeleteRequest(supabase: SupabaseClient, requestId: string) {
  return supabase.rpc('cancel_project_delete_request', { p_request_id: requestId });
}
export async function ackProjectDeleteRequest(supabase: SupabaseClient, requestId: string) {
  return supabase.rpc('ack_project_delete_request', { p_request_id: requestId });
}
export async function listProjectDeleteRequests(supabase: SupabaseClient) {
  return supabase.rpc('list_project_delete_requests');
}
