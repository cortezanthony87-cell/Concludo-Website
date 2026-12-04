import { useEffect, useSyncExternalStore } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { useAuth } from '../auth/AuthContext';
import { acceptInvitation, declineInvitation, fetchMyInvitations } from './teamClient';
import { friendlyInvitationError, toInvitationView, type InvitationView } from './invitationView';

export type InvitationRowState = 'pending' | 'working' | 'accepted' | 'declined' | 'error';
export interface InvitationRow {
  view: InvitationView;
  state: InvitationRowState;
  error: string | null;
}

export const TEAM_JOINED_EVENT = 'concludo:team-joined';
const POLL_MS = 60_000;

/**
 * One shared list of the signed-in person's team invitations. The bell count, the
 * Notifications Centre and the page banner all read from here, so they always agree.
 */
export class PendingInvitationsStore {
  private rows: InvitationRow[] = [];
  private client: SupabaseClient | null = null;
  private userId: string | null = null;
  private listeners = new Set<() => void>();
  private version = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private busy = false;

  subscribe = (l: () => void) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };
  getVersion = () => this.version;
  getRows = () => this.rows;
  /** Invitations still waiting for an answer. This is what the bell counts. */
  getPendingCount = () => this.rows.filter((r) => r.state === 'pending' || r.state === 'working' || r.state === 'error').length;

  private emit() {
    this.version += 1;
    this.listeners.forEach((l) => l());
  }

  syncUser(client: SupabaseClient | null, userId: string | null) {
    if (userId === this.userId && client === this.client) return;
    this.stop();
    this.client = client;
    this.userId = userId;
    this.rows = [];
    this.emit();
    if (client && userId) {
      void this.refresh();
      this.timer = setInterval(() => void this.refresh(), POLL_MS);
      if (typeof window !== 'undefined') window.addEventListener('focus', this.onFocus);
    }
  }

  private onFocus = () => void this.refresh();

  private stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (typeof window !== 'undefined') window.removeEventListener('focus', this.onFocus);
  }

  async refresh() {
    if (!this.client || !this.userId || this.busy) return;
    const res = await fetchMyInvitations(this.client);
    if (!res.data) return;
    const incoming = res.data.map((r) => toInvitationView(r));
    const finished = this.rows.filter((r) => r.state === 'accepted' || r.state === 'declined');
    const finishedIds = new Set(finished.map((f) => f.view.id));
    const fresh: InvitationRow[] = incoming
      .filter((v) => !finishedIds.has(v.id))
      .map((view) => {
        const prev = this.rows.find((p) => p.view.id === view.id);
        return { view, state: prev?.state === 'error' ? 'error' : 'pending', error: prev?.error ?? null };
      });
    this.rows = [...finished, ...fresh];
    this.emit();
  }

  private set(id: string, patch: Partial<InvitationRow>) {
    this.rows = this.rows.map((r) => (r.view.id === id ? { ...r, ...patch } : r));
    this.emit();
  }

  async accept(id: string) {
    if (!this.client) return;
    this.busy = true;
    this.set(id, { state: 'working', error: null });
    const res = await acceptInvitation(this.client, id);
    this.busy = false;
    if (res.error) return this.set(id, { state: 'error', error: friendlyInvitationError(res.error.message) });
    this.set(id, { state: 'accepted', error: null });
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(TEAM_JOINED_EVENT));
  }

  async decline(id: string) {
    if (!this.client) return;
    this.busy = true;
    this.set(id, { state: 'working', error: null });
    const res = await declineInvitation(this.client, id);
    this.busy = false;
    if (res.error) return this.set(id, { state: 'error', error: friendlyInvitationError(res.error.message) });
    this.set(id, { state: 'declined', error: null });
  }

  dismiss(id: string) {
    this.rows = this.rows.filter((r) => r.view.id !== id);
    this.emit();
  }
}

export const pendingInvitationsStore = new PendingInvitationsStore();

export function usePendingInvitations() {
  const { supabase, user } = useAuth();
  useEffect(() => {
    pendingInvitationsStore.syncUser(supabase, user?.id || null);
  }, [supabase, user?.id]);
  useSyncExternalStore(pendingInvitationsStore.subscribe, pendingInvitationsStore.getVersion, () => 0);
  return {
    rows: pendingInvitationsStore.getRows(),
    pendingCount: pendingInvitationsStore.getPendingCount(),
    accept: (id: string) => pendingInvitationsStore.accept(id),
    decline: (id: string) => pendingInvitationsStore.decline(id),
    dismiss: (id: string) => pendingInvitationsStore.dismiss(id),
  };
}
