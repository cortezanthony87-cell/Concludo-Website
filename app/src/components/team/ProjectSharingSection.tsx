import React, { useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { fetchUserTeams } from '../../lib/teams/teamClient';
import { toShareableTeams, shareProjectWithTeam, makeProjectPersonal, type ShareableTeam } from '../../lib/teams/projectSharing';
import { ShareProjectPanel } from './ShareProjectPanel';

interface Props {
  supabase: SupabaseClient;
  projectId: string;
  projectOwnerId: string;
  ownershipType?: string | null;
  teamId?: string | null;
  onChanged: () => Promise<void> | void;
}

/** Loads the person's teams and wires the share panel to the server functions. */
export const ProjectSharingSection: React.FC<Props> = ({ supabase, projectId, projectOwnerId, ownershipType, teamId, onChanged }) => {
  const [teams, setTeams] = useState<ShareableTeam[]>([]);
  const [allNames, setAllNames] = useState<Record<string, string>>({});
  const [roles, setRoles] = useState<Record<string, string>>({});
  const [me, setMe] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    (async () => {
      const [{ data: u }, t] = await Promise.all([supabase.auth.getUser(), fetchUserTeams(supabase)]);
      if (!live) return;
      setMe(u?.user?.id ?? null);
      setTeams(toShareableTeams(t.data));
      setRoles(Object.fromEntries((t.data || []).map((x) => [x.id, String((x as any).currentRole || '')])));
      setAllNames(Object.fromEntries((t.data || []).map((x) => [x.id, x.name])));
    })().catch(() => {});
    return () => { live = false; };
  }, [supabase]);

  const run = async (fn: () => Promise<{ ok: boolean; error?: string }>) => {
    setBusy(true);
    setError(null);
    const r = await fn();
    if (!r.ok) setError(r.error || 'Nothing was changed.');
    else await onChanged();
    setBusy(false);
  };

  const isShared = ownershipType === 'team' && !!teamId;
  return (
    <ShareProjectPanel
      isShared={isShared}
      teamName={teamId ? allNames[teamId] : null}
      teams={teams}
      isOwner={isShared ? !!teamId && roles[teamId] === 'owner' : !!me && me === projectOwnerId}
      busy={busy}
      error={error}
      onShare={(id) => run(() => shareProjectWithTeam(supabase, projectId, id))}
      onMakePersonal={() => run(() => makeProjectPersonal(supabase, projectId))}
    />
  );
};
