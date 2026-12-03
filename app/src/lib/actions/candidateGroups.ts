import { agreedDateLabel } from './decisionToAction';

/**
 * Groups Review suggestions by the meeting (or document) they came from, newest
 * first, so a person can tell which suggestions belong to which transcript.
 */
export interface GroupableCandidate {
  id: string;
  sourceKey: string;
  meetingTitle?: string | null;
  meetingDate?: string | null;
  projectTitle?: string | null;
  createdAt?: string | null;
}

export interface CandidateGroup<T extends GroupableCandidate> {
  key: string;
  title: string;
  subtitle: string;
  newestAt: string;
  items: T[];
}

function savedLabel(iso?: string | null): string | null {
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(iso || '');
  return m ? agreedDateLabel(m[1]) : null;
}

export function groupCandidates<T extends GroupableCandidate>(list: T[]): CandidateGroup<T>[] {
  const map = new Map<string, CandidateGroup<T>>();
  for (const c of list) {
    const key = c.sourceKey || 'unknown';
    let g = map.get(key);
    if (!g) {
      const date = agreedDateLabel(c.meetingDate) || null;
      const saved = savedLabel(c.createdAt);
      const title = (c.meetingTitle || '').trim() || 'Untitled meeting or document';
      const parts = [
        date ? `Meeting ${date}` : null,
        saved ? `Suggested ${saved}` : null,
        c.projectTitle ? `Project: ${c.projectTitle}` : null,
      ].filter(Boolean) as string[];
      g = { key, title, subtitle: parts.join(' · '), newestAt: c.createdAt || '', items: [] };
      map.set(key, g);
    }
    if ((c.createdAt || '') > g.newestAt) g.newestAt = c.createdAt || '';
    g.items.push(c);
  }
  return Array.from(map.values()).sort((a, b) => (a.newestAt < b.newestAt ? 1 : a.newestAt > b.newestAt ? -1 : 0));
}

/** Actions created within the last `days` days, newest first. */
export function recentlyAdded<T extends { created_at?: string | null }>(list: T[], now: Date, days = 7): T[] {
  const cutoff = now.getTime() - days * 86400000;
  return list
    .filter((a) => a.created_at && new Date(a.created_at).getTime() >= cutoff)
    .sort((a, b) => (a.created_at! < b.created_at! ? 1 : -1));
}
