import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import * as CE from '../src/lib/intelligence/meetingEngine';

const studio = readFileSync('src/features/meeting-output/studio.js', 'utf8');
const css = readFileSync('src/features/meeting-output/meeting-output.css', 'utf8');

describe('Date status for actions without a date', () => {
  test('options are offered and contain no dashes', () => {
    expect(CE.DUE_STATUS_OPTIONS).toContain('Date not confirmed');
    expect(CE.DUE_STATUS_OPTIONS).toContain('Waiting on others');
    expect(CE.DUE_STATUS_OPTIONS).toContain('Needs more time');
    expect(CE.DUE_STATUS_OPTIONS.join(' ')).not.toMatch(/[–—]/);
  });
  test('a status replaces "No date stated" and never invents a date', () => {
    const m: any = CE.analyseMeeting([{ name: 't', kind: 'transcript', text: 'Anthony: I will send the proposal.\nAlan: Good.' }], { meetingDate: '2026-11-19' });
    const a = m.actions[0];
    expect(a).toBeTruthy();
    a.due = undefined;
    a.dueStatus = 'Waiting on others';
    CE.refresh(m);
    expect(a.due).toBeUndefined();
    expect(a.gaps).toContain('Date status: waiting on others');
    expect(a.gaps).not.toContain('No date stated');
  });
  test('studio wires the select and clears it when a date is set', () => {
    expect(studio).toContain(':dueStatus');
    expect(studio).toContain('CE.DUE_STATUS_OPTIONS');
    expect(studio).toContain('if (x.due) x.dueStatus = undefined');
  });
});

describe('Speaker naming before the record is built', () => {
  test('panel, state and substitution exist', () => {
    expect(studio).toContain('speakerNames');
    expect(studio).toContain('function speakerPanel');
    expect(studio).toContain('applySpeakerNames(allSources())');
    expect(studio).toContain('Leave as');
  });
  test('panel styles are brand colours', () => {
    expect(css).toContain('.cmo .cmo-speakers');
    expect(css).toContain('#E2B53C');
  });
  test('no em or en dashes in new wording', () => {
    const block = studio.slice(studio.indexOf('function speakerPanel'), studio.indexOf('function speakerPanel') + 1400);
    expect(block).not.toMatch(/[–—]/);
  });
});
