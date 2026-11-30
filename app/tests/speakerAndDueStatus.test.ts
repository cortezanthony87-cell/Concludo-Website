import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'fs';
import * as CE from '../src/lib/intelligence/meetingEngine';

const DASH = new RegExp('[' + String.fromCharCode(8211, 8212) + ']');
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

describe('Speaker naming in the Review step', () => {
  test('card shows quotes, applies names to the record and keeps quotes verbatim', () => {
    expect(studio).toContain('function speakerCard');
    expect(studio).toContain('Who is who?');
    expect(studio).toContain("act === 'apply-speakers'");
    expect(studio).toContain("k === 'quote'");
    expect(studio).toContain('Leave as');
  });
  test('names are not asked for before the build', () => {
    expect(studio).not.toContain('applySpeakerNames');
    expect(studio).not.toContain('Who is speaking?');
  });
  test('panel styles are brand colours', () => {
    expect(css).toContain('.cmo .cmo-speakers');
    expect(css).toContain('#E2B53C');
  });
  test('no em or en dashes in new wording', () => {
    const at = studio.indexOf('function speakerCard');
    expect(studio.slice(at, at + 2400)).not.toMatch(DASH);
  });
});

describe('Removing a speaker who was only background noise', () => {
  test('card offers a Not in the meeting tick and the handler removes attendance, owners and the balance score', () => {
    expect(studio).toContain('data-speaker-ignore');
    expect(studio).toContain('Not in the meeting');
    expect(studio).toContain("S.model.participants = (S.model.participants || []).filter((pp) => !ignored.includes(pp.name))");
    expect(studio).toContain("S.ignoredSpeakers = [];");
    expect(css).toContain('cmo-speaker-ignore');
    expect(studio).not.toMatch(DASH);
  });
  test('participation balance is not scored once a speaker is removed', () => {
    const m: any = CE.analyseMeeting([{ name: 't', kind: 'transcript', text: 'Anthony: I will send the proposal on Friday.\nAlan: Good, thanks for that.\nSpeaker C: hmm.' }], { meetingDate: '2026-11-19' });
    m.ignoredSpeakers = ['Speaker C'];
    CE.refresh(m);
    const d = m.health.dimensions.find((x: any) => x.key === 'balance');
    expect(d.score).toBeNull();
    expect(d.basis).toContain('removed from the attendance');
  });
});

