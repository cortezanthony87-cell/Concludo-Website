import { describe, it, expect } from 'bun:test';
import { readFileSync } from 'fs';
import { groupCandidates, recentlyAdded } from '../src/lib/actions/candidateGroups';

const mk = (id: string, key: string, title: string | null, created: string, date: string | null = '2026-12-03') => ({
  id, sourceKey: key, meetingTitle: title, meetingDate: date, projectTitle: 'Concludo Operations', createdAt: created,
});

describe('candidate groups', () => {
  it('groups by meeting, newest group first, with title and dates', () => {
    const groups = groupCandidates([
      mk('a', 'o1', 'Old meeting', '2026-12-03T04:05:52Z', '2026-12-01'),
      mk('b', 'o2', 'Harbour Lights Charity Dinner planning', '2026-12-03T09:27:25Z'),
      mk('c', 'o2', 'Harbour Lights Charity Dinner planning', '2026-12-03T09:27:26Z'),
    ]);
    expect(groups.length).toBe(2);
    expect(groups[0].title).toBe('Harbour Lights Charity Dinner planning');
    expect(groups[0].items.length).toBe(2);
    expect(groups[0].subtitle).toContain('Meeting 3 Dec 2026');
    expect(groups[0].subtitle).toContain('Project: Concludo Operations');
    expect(groups[1].title).toBe('Old meeting');
  });
  it('falls back to a plain label when the meeting is unknown', () => {
    const g = groupCandidates([mk('a', 'o9', null, '2026-12-03T01:00:00Z', null)]);
    expect(g[0].title).toBe('Untitled meeting or document');
  });
  it('recently added keeps the last 7 days, newest first', () => {
    const now = new Date('2026-12-03T10:00:00Z');
    const out = recentlyAdded(
      [
        { created_at: '2026-11-04T01:00:00Z', n: 'old' },
        { created_at: '2026-12-02T01:00:00Z', n: 'mid' },
        { created_at: '2026-12-03T09:00:00Z', n: 'new' },
        { created_at: null, n: 'none' },
      ] as any,
      now
    ) as any[];
    expect(out.map((r) => r.n)).toEqual(['new', 'mid']);
  });
  it('is wired into the Hub: grouped panel, recently-added toggle, no hard-coded meeting name', () => {
    const hub = readFileSync('src/pages/actions/ActionHubPage.tsx', 'utf8');
    expect(hub).toContain('groupCandidates(candidates)');
    expect(hub).toContain('recently-added-toggle');
    expect(hub).toContain('Select this meeting');
    expect(hub).not.toContain('From: Client check-in meeting');
  });
});
