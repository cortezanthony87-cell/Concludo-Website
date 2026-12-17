import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { checkClientFeatureDisplay } from '../permissions/usePermissions';
import type { PlanType } from '../permissions/types';

/**
 * Who may use Copilot: Pro, Team and the 14-day trial, plus admin.
 * Starter does not get it. "Enterprise" is not a Concludo plan.
 *
 * The database function public.can_use_feature('concludo_copilot') is the
 * source of truth. The plan mirror in permissions/types.ts is used only while
 * the answer is loading, or if the call itself fails.
 */
export const COPILOT_FEATURE = 'concludo_copilot' as const;

export type CopilotAccessState = 'unchecked' | 'allowed' | 'locked';

type RpcClient = {
  rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }>;
};

/** Plan mirror: display cue only. */
export function copilotMirrorAllowed(profile: { plan?: string | null; role?: string | null } | null | undefined): boolean {
  if (!profile) return false;
  if (profile.role === 'admin' || profile.plan === 'admin') return true;
  const plan = ((profile.plan as PlanType) || 'free_preview') as PlanType;
  return checkClientFeatureDisplay(plan, COPILOT_FEATURE).isAllowed;
}

/**
 * Ask the database. Returns true or false when it answers with a boolean,
 * and null when it could not answer (error, network, anything else), so a
 * caller can fall back to the mirror.
 */
export async function fetchCopilotAccess(supabase: RpcClient | null | undefined, userId: string | null | undefined): Promise<boolean | null> {
  if (!supabase || !userId) return null;
  try {
    const { data, error } = await supabase.rpc('can_use_feature', { p_user_id: userId, p_feature_key: COPILOT_FEATURE });
    if (error) return null;
    return typeof data === 'boolean' ? data : null;
  } catch {
    return null;
  }
}

const cache = new Map<string, Promise<boolean | null>>();

export function resetCopilotAccessCache(): void {
  cache.clear();
}

export function useCopilotAccess(): { state: CopilotAccessState; allowed: boolean; checked: boolean } {
  const { user, profile, supabase } = useAuth() as any;
  const userId: string | null = user?.id ?? null;
  const [answer, setAnswer] = useState<{ userId: string; value: boolean | null } | null>(null);

  useEffect(() => {
    if (!userId || !supabase) return;
    let live = true;
    let p = cache.get(userId);
    if (!p) {
      p = fetchCopilotAccess(supabase, userId).then((v) => {
        // Do not keep a failed answer: the next mount asks again.
        if (v === null) cache.delete(userId);
        return v;
      });
      cache.set(userId, p);
    }
    p.then((value) => { if (live) setAnswer({ userId, value }); });
    return () => { live = false; };
  }, [userId, supabase]);

  const mirror = copilotMirrorAllowed(profile);
  const checked = !!answer && answer.userId === userId && answer.value !== null;
  const allowed = checked ? (answer as { value: boolean | null }).value === true : mirror;
  // 'unchecked' means: no database answer yet. The page waits for the answer
  // unless the call failed (value null), in which case the mirror decides.
  const settled = !!answer && answer.userId === userId;
  const state: CopilotAccessState = !settled ? 'unchecked' : allowed ? 'allowed' : 'locked';
  return { state, allowed, checked };
}
