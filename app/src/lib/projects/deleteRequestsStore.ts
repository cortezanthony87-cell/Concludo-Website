import { useEffect, useSyncExternalStore } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { useAuth } from '../auth/AuthContext';
import {
  ackProjectDeleteRequest,
  cancelProjectDeleteRequest,
  decideProjectDelete,
  friendlyDeleteRequestError,
  listProjectDeleteRequests,
  toDeleteRequestView,
  type DeleteRequestView,
} from './deleteRequests';

export type DeleteRowState = 'idle' | 'working' | 'done' | 'error';
export interface DeleteRequestRow {
  view: DeleteRequestView;
  state: DeleteRowState;
  /** Set once the owner has answered, so the card can say what happened. */
  outcome: 'approved' | 'rejected' | 'cancelled' | null;
  error: string | null;
}

export const PROJECT_DELETE_DECIDED_EVENT = 'concludo:project-delete-decided';
const POLL_MS = 60_000;

/**
 * One shared list of project deletion requests. The owner sees requests waiting for them.
 * A requester sees their own pending requests and any answer they have not read yet.
 * The bell count and the Notifications Centre both read from here.
 */
export class ProjectDeleteRequestsStore {
  private rows: DeleteRequestRow[] = [];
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
  /** What the bell counts: requests the owner must decide, and answers the requester has not read. */
  getAttentionCount = () =>
    this.rows.filter((r) => r.state !== 'done' && (
      (r.view.perspective === 'owner' && r.view.status === 'pending') ||
      (r.view.perspective === 'requester' && (r.view.status === 'approved' || r.view.status === 'rejected'))
    )).length;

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
    const res = await listProjectDeleteRequests(this.client);
    if (res.error || !Array.isArray(res.data)) return;
    const incoming = (res.data as Record<string, any>[]).map(toDeleteRequestView);
    const done = this.rows.filter((r) => r.state === 'done');
    const doneIds = new Set(done.map((d) => d.view.id));
    const fresh: DeleteRequestRow[] = incoming
      .filter((v) => !doneIds.has(v.id))
      .map((view) => {
        const prev = this.rows.find((p) => p.view.id === view.id);
        return { view, state: prev?.state === 'error' ? 'error' : 'idle', outcome: null, error: prev?.error ?? null };
      });
    this.rows = [...done, ...fresh];
    this.emit();
  }

  private set(id: string, patch: Partial<DeleteRequestRow>) {
    this.rows = this.rows.map((r) => (r.view.id === id ? { ...r, ...patch } : r));
    this.emit();
  }

  async decide(id: string, approve: boolean, note?: string) {
    if (!this.client) return;
    this.busy = true;
    this.set(id, { state: 'working', error: null });
    const res = await decideProjectDelete(this.client, id, approve, note);
    this.busy = false;
    if (res.error) return this.set(id, { state: 'error', error: friendlyDeleteRequestError(res.error.message) });
    this.set(id, { state: 'done', outcome: approve ? 'approved' : 'rejected' });
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(PROJECT_DELETE_DECIDED_EVENT));
  }

  async cancel(id: string) {
    if (!this.client) return;
    this.busy = true;
    this.set(id, { state: 'working', error: null });
    const res = await cancelProjectDeleteRequest(this.client, id);
    this.busy = false;
    if (res.error) return this.set(id, { state: 'error', error: friendlyDeleteRequestError(res.error.message) });
    this.set(id, { state: 'done', outcome: 'cancelled' });
  }

  /** The requester has read the answer. Clears it from the bell for good. */
  async acknowledge(id: string) {
    if (!this.client) return;
    this.set(id, { state: 'done', outcome: null });
    await ackProjectDeleteRequest(this.client, id);
  }

  dismiss(id: string) {
    this.rows = this.rows.filter((r) => r.view.id !== id);
    this.emit();
  }
}

export const projectDeleteRequestsStore = new ProjectDeleteRequestsStore();

export function useProjectDeleteRequests() {
  const { supabase, user } = useAuth();
  useEffect(() => {
    projectDeleteRequestsStore.syncUser(supabase, user?.id || null);
  }, [supabase, user?.id]);
  useSyncExternalStore(projectDeleteRequestsStore.subscribe, projectDeleteRequestsStore.getVersion, () => 0);
  return {
    rows: projectDeleteRequestsStore.getRows(),
    attentionCount: projectDeleteRequestsStore.getAttentionCount(),
    decide: (id: string, approve: boolean, note?: string) => projectDeleteRequestsStore.decide(id, approve, note),
    cancel: (id: string) => projectDeleteRequestsStore.cancel(id),
    acknowledge: (id: string) => projectDeleteRequestsStore.acknowledge(id),
    refresh: () => projectDeleteRequestsStore.refresh(),
  };
}
