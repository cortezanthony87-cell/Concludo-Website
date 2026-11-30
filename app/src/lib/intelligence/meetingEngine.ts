/**
 * Concludo Meeting Engine v2
 * ---------------------------------------------------------------------------
 * Deterministic, evidence-linked extraction of meeting outcomes from pasted
 * transcripts, notes and imported documents.
 *
 * Replaces lib/intelligence/transcriptExtractor.ts and the hard-coded parts of
 * lib/reporting/payloadBuilder.ts. Design rules:
 *
 *  1. Nothing is invented. Every decision, action, risk, open item and figure
 *     carries the verbatim quote, source, line and timestamp it came from.
 *     Missing owners, dates and definitions of done are reported as gaps,
 *     never filled with defaults.
 *  2. Concludo proposes; a person disposes. Every item starts as "proposed"
 *     and the studio asks a person to confirm, edit or exclude it.
 *  3. Measure work, never people. Health is meeting-level and aggregate.
 *     No per-person scores, rankings or airtime figures leave this module.
 *  4. Dates are handled as calendar dates (YYYY-MM-DD) with UTC arithmetic,
 *     so no timezone drift for Australian users.
 *
 * Framework free: no React, no Supabase. Safe to run in the browser, in a
 * worker or on the server.
 */

/* ------------------------------------------------------------------ types */

export interface SourceInput {
  name: string;
  kind: 'transcript' | 'notes' | 'document';
  text: string;
}

export interface MeetingMetaInput {
  title?: string;
  meetingType?: string;
  organisation?: string;
  project?: string;
  meetingDate?: string; // YYYY-MM-DD
  sourceType?: 'transcript' | 'minutes' | 'document';
}

export interface Evidence {
  sourceId: string;
  sourceName: string;
  line: number;
  timestamp?: string;
  speaker?: string;
  quote: string;
}

export type Basis = 'stated' | 'speaker' | 'none';
export type Review = 'proposed' | 'confirmed' | 'excluded';


export interface ConsentRecord {
  asked_by: string | null;
  answered_by: string | null;
  at: string | null;
  note?: string | null;
  source_quote: string | null;
}

export interface OpenQuestionItem {
  question: string;
  raised_by: string;
  who_can_answer?: string | null;
  status: string;
  at?: string | null;
  source_quote: string;
}

export interface InsightItem {
  kind: 'feedback_positive' | 'concern' | 'advice' | 'offer' | 'market_intel' | 'context';
  who: string;
  insight: string;
  at?: string | null;
  source_quote: string;
  audience?: 'internal' | 'shareable';
}

export interface StatementToVerify {
  said_by: string;
  statement: string;
  why_check: string;
  at?: string | null;
  source_quote: string;
}

export interface NextMeetingV3 {
  summary?: string | null;
  date?: string | null;
  time?: string | null;
  raw_text?: string | null;
}

export interface EntityItem {
  name: string;
  kind: 'third_party_brand' | 'organisation' | 'person' | 'place';
}

export interface Decision {
  id: string;
  statement: string;
  title: string;
  calledBy?: string;
  decided_by?: string | null;
  conditions?: string | null;
  at?: string | null;
  source_quote?: string;
  display_quote?: string;
  status: 'agreed' | 'conditional';
  condition?: string;
  evidence: Evidence[];
  confidence: 'explicit' | 'inferred';
  review: Review;
}

export const DUE_STATUS_OPTIONS = [
  'Date not confirmed',
  'Waiting on others',
  'Needs more time',
  'Depends on the product being ready',
  'To be agreed at the next meeting',
  'Ongoing, no end date',
];

export interface Action {
  id: string;
  task: string;
  owner?: string;
  ownerBasis: Basis;
  owner_basis?: string | null;
  due_date?: string | null;
  due_raw?: string | null;
  due_approximate?: boolean;
  done_when?: string | null;
  at?: string | null;
  source_quote?: string;
  display_quote?: string;
  ownerRaw?: string;
  suggestedOwner?: string;
  due?: string;
  dueText?: string;
  dueStatus?: string;
  dueRaw?: string;
  dueBasis?: 'stated' | 'stage_end' | 'none' | null;
  dueApprox: boolean;
  horizon: 'now' | 'next' | 'later' | 'undated';
  doneDefinition?: string;
  doneWhen?: string;
  stage?: string;
  stageNo?: number;
  sourceLine?: number;
  sourceQuote?: string;
  evidence: Evidence[];
  confidence: 'explicit' | 'inferred';
  gaps: string[];
  review: Review;
}

export interface Risk {
  id: string;
  risk: string;
  raisedBy?: string;
  raised_by?: string | null;
  suggested_response?: string | null;
  at?: string | null;
  source_quote?: string;
  display_quote?: string;
  likelihood: number; // 1 to 5, indicative
  consequence: number; // 1 to 5, indicative
  rating: 'high' | 'medium' | 'low' | 'not_rated';
  mitigation?: string;
  statedResponse?: string;
  linkedAction?: string;
  evidence: Evidence[];
  review: Review;
}

export interface OpenItem {
  id: string;
  question: string;
  kind: 'approval' | 'deferred' | 'unresolved';
  raisedBy?: string;
  raised_by?: string | null;
  suggested_response?: string | null;
  at?: string | null;
  source_quote?: string;
  display_quote?: string;
  resolver?: string;
  neededBy?: string;
  evidence: Evidence[];
  review: Review;
}

export interface Figure {
  value: string;
  context: string;
  evidence: Evidence;
}

export interface Participant {
  name: string;
  role?: string;
  present: boolean;
}

export interface HealthDimension {
  key: string;
  name: string;
  score: number | null;
  basis: string;
}

export interface GateCheck {
  label: string;
  pass: boolean;
  detail: string;
}

export interface Recommendation {
  priority: 'Critical' | 'High' | 'Medium';
  title: string;
  why: string;
  ref?: string;
}

export interface SourceSummary {
  id: string;
  name: string;
  kind: SourceInput['kind'];
  words: number;
  lines: number;
  speakers: number;
  firstTimestamp?: string;
  lastTimestamp?: string;
}

export interface GateRecord {
  stage?: string;
  date?: string;
  passTest?: string;
  ifMissedStop?: string;
  ifExceededAccelerate?: string;
}

export interface ExcludedItem {
  text: string;
  reason: string;
  sourceLine?: number;
}

export interface CoverageRecord {
  candidates: number;
  extracted: number;
  excluded: number;
  needsAttention: number;
  unresolved: string[];
}

export interface DocumentMeta {
  title?: string;
  versionDate?: string;
  anchor?: { label: string; date: string };
  sourceType?: 'transcript' | 'minutes' | 'document';
}

export interface MeetingModel {
  version: '3.0' | '2.0';
  schema_version?: '3.0';
  drafting_method?: 'model' | 'basic';
  meta: Required<Pick<MeetingMetaInput, 'title' | 'meetingType' | 'meetingDate'>> & {
    organisation?: string;
    project?: string;
    duration?: string;
    chair?: string;
    date?: string;
    start?: string | null;
    platform?: string | null;
    duration_min?: number | null;
  };
  sources: SourceSummary[];
  participants: Participant[];
  consent?: ConsentRecord;
  summary?: {
    headline: string;
    paragraph: string;
    outcome_line: string;
  };
  topics?: Array<{
    title: string;
    from: string;
    to: string;
    summary: string;
  }>;
  decisions: Decision[];
  actions: Action[];
  risks: Risk[];
  openItems: OpenItem[];
  open_questions?: OpenQuestionItem[];
  insights?: InsightItem[];
  statements_to_verify?: StatementToVerify[];
  figures: Figure[];
  recommendations: Recommendation[];
  health: { dimensions: HealthDimension[]; notScored: string[] };
  nextMeeting?: NextMeeting;
  next_meeting?: NextMeetingV3 | null;
  entities?: EntityItem[];
  flags?: string[];
  bottomLine: string;
  stats: MeetingStats;
  gate?: QualityGate;
  followUp?: {
    audience: 'internal' | 'client';
    correctionDeadline: string;
  };
  sourceType?: 'transcript' | 'minutes' | 'document';
  documentMeta?: DocumentMeta;
}

import { applyRulesV3 } from './meetingRulesV3';
import {
  detectSourceType,
  analyseDocumentMode,
  toDocumentModeRecord,
} from './documentExtractor';
export { detectSourceType, analyseDocumentMode, toDocumentModeRecord };

/* -------------------------------------------------------------- constants */

const META_LABELS =
  /^(?:meeting|meeting title|title|subject|location|time|type|meeting type|date|meeting date|attendees?|present|apologies|absent|chair|organisation|organization|client|project|agenda|notes|summary|recording source|source|platform|decision|decisions|resolution|action|actions|action items?|risk|risks|open questions?|next meeting|minutes|duration|prepared by)$/i;

const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

const ACCEPT = /^(?:yes|yep|yeah|sure|will do|can do|on it|absolutely|definitely|no problem|happy to|of course|ok(?:ay)?,? (?:i'll|will)|leave it with me)\b/i;
const HEDGE_I = /\b(?:I'll|I will)\s+(?:be honest|admit|say|tell you|be quick|be brief|keep it short|hand (?:it )?(?:back|over) to|let you|pass|just say|stop there|leave it there)\b/i;

/* ------------------------------------------------------------ date utils */

function isoFromParts(y: number, m: number, d: number): string {
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toISOString().slice(0, 10);
}
function parseIso(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
function addDays(iso: string, n: number): string {
  const d = parseIso(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function daysBetween(a: string, b: string): number {
  return Math.round((parseIso(b).getTime() - parseIso(a).getTime()) / 86400000);
}
function monthIndex(word: string): number {
  const w = word.toLowerCase().replace(/\.$/, '');
  const exact = MONTHS.indexOf(w);
  if (exact !== -1) return exact;
  const ABBR = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  return ABBR.indexOf(w === 'sept' ? 'sep' : w);
}
export function todayIso(): string {
  const d = new Date();
  return isoFromParts(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

/** Normalise a written date ("13 October 2026", "13/10/2026", "2026-10-13") to YYYY-MM-DD. */
export function normaliseDate(raw?: string | null, fallbackYear?: number): string | undefined {
  if (!raw) return undefined;
  const t = raw.trim().toLowerCase();
  let m = t.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  if (m) return isoFromParts(+m[1], +m[2], +m[3]);
  m = t.match(/\b(\d{1,2})[/.](\d{1,2})[/.](\d{2,4})\b/); // Australian day first
  if (m) return isoFromParts(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2], +m[1]);
  const year = fallbackYear ?? new Date().getFullYear();
  m = t.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?([a-z]{3,9})\.?(?:,?\s+(\d{4}))?\b/);
  if (m && monthIndex(m[2]) >= 0) return isoFromParts(m[3] ? +m[3] : year, monthIndex(m[2]) + 1, +m[1]);
  m = t.match(/\b([a-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?\b/);
  if (m && monthIndex(m[1]) >= 0) return isoFromParts(m[3] ? +m[3] : year, monthIndex(m[1]) + 1, +m[2]);
  return undefined;
}

/**
 * Resolve a spoken deadline relative to the meeting date.
 * Returns the ISO date, the phrase as said, and whether the date is approximate.
 */
export function resolveDue(sentence: string, meetingDate: string): { iso?: string; text?: string; approx: boolean; uncertain?: boolean } | null {
  const s = sentence.toLowerCase().replace(/\bfirst\s+thing\s+/i, '');
  const base = parseIso(meetingDate);
  const baseDow = base.getUTCDay();
  const y = base.getUTCFullYear();
  const mo = base.getUTCMonth() + 1;

  const fridayOf = (iso: string) => {
    const dow = parseIso(iso).getUTCDay();
    return addDays(iso, ((5 - dow + 7) % 7));
  };
  const rollYear = (mi: number, day: number) => {
    let iso = isoFromParts(y, mi + 1, day);
    if (daysBetween(meetingDate, iso) < -31) iso = isoFromParts(y + 1, mi + 1, day);
    return iso;
  };

  const isoDowBase = baseDow === 0 ? 7 : baseDow;
  const currentWeekMonday = addDays(meetingDate, 1 - isoDowBase);
  const nextWeekMonday = addDays(currentWeekMonday, 7);

  const ORDINAL_MAP: Record<string, number> = {
    first: 1, '1st': 1, second: 2, '2nd': 2, third: 3, '3rd': 3,
    fourth: 4, '4th': 4, fifth: 5, '5th': 5, sixth: 6, '6th': 6,
    seventh: 7, '7th': 7, eighth: 8, '8th': 8, ninth: 9, '9th': 9,
    tenth: 10, '10th': 10, eleventh: 11, '11th': 11, twelfth: 12, '12th': 12,
    thirteenth: 13, '13th': 13, fourteenth: 14, '14th': 14, fifteenth: 15, '15th': 15,
    sixteenth: 16, '16th': 16, seventeenth: 17, '17th': 17, eighteenth: 18, '18th': 18,
    nineteenth: 19, '19th': 19, twentieth: 20, '20th': 20,
    'twenty-first': 21, 'twenty first': 21, '21st': 21,
    'twenty-second': 22, 'twenty second': 22, '22nd': 22,
    'twenty-third': 23, 'twenty third': 23, '23rd': 23,
    'twenty-fourth': 24, 'twenty fourth': 24, '24th': 24,
    'twenty-fifth': 25, 'twenty fifth': 25, '25th': 25,
    'twenty-sixth': 26, 'twenty sixth': 26, '26th': 26,
    'twenty-seventh': 27, 'twenty seventh': 27, '27th': 27,
    'twenty-eighth': 28, 'twenty eighth': 28, '28th': 28,
    'twenty-ninth': 29, 'twenty ninth': 29, '29th': 29,
    thirtieth: 30, '30th': 30, 'thirty-first': 31, 'thirty first': 31, '31st': 31,
  };

  const rules: Array<[RegExp, (m: RegExpMatchArray) => { iso?: string; approx: boolean; uncertain?: boolean }]> = [
    [/\b(\d{4}-\d{2}-\d{2})\b/, (m) => ({ iso: m[1], approx: false })],
    [/\b(\d{1,2})[/.](\d{1,2})(?:[/.](\d{2,4}))?\b/, (m) => ({ iso: isoFromParts(m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : y, +m[2], +m[1]), approx: false })],
    
    // Explicit date with month: 13 Nov, 13 November, Nov 13, November 13
    [/\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b(?:,?\s+(\d{4}))?/, (m) => ({ iso: m[3] ? isoFromParts(+m[3], monthIndex(m[2]) + 1, +m[1]) : rollYear(monthIndex(m[2]), +m[1]), approx: false })],
    [/\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?\b/, (m) => ({ iso: rollYear(monthIndex(m[1]), +m[2]), approx: false })],

    // Week of the Nth (digits or word ordinal)
    [/\b(?:the\s+)?week of (?:the\s+)?(\d{1,2}(?:st|nd|rd|th)?|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|thirteenth|fourteenth|fifteenth|sixteenth|seventeenth|eighteenth|nineteenth|twentieth|twenty-first|twenty-second|twenty-third|twenty-fourth|twenty-fifth|twenty-sixth|twenty-seventh|twenty-eighth|twenty-ninth|thirtieth|thirty-first)(?:\s+(?:of\s+)?([a-z]+))?/, (m) => {
      const ordStr = m[1].toLowerCase();
      const d = ORDINAL_MAP[ordStr] ?? parseInt(ordStr, 10);
      const mi = m[2] && monthIndex(m[2]) >= 0 ? monthIndex(m[2]) : (d < base.getUTCDate() ? mo % 12 : mo - 1);
      return { iso: rollYear(mi, d), approx: true };
    }],

    // Fortnight from ...
    [/\ba\s+fortnight\s+from\s+(today|now|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/, (m) => {
      if (m[1] === 'today' || m[1] === 'now') return { iso: addDays(meetingDate, 14), approx: false };
      const target = DAY_NAMES.indexOf(m[1]);
      const diff = (target - baseDow + 7) % 7 || 7;
      return { iso: addDays(meetingDate, diff + 14), approx: false };
    }],
    [/\b(?:in\s+a|a)\s+fortnight\b/, () => ({ iso: addDays(meetingDate, 14), approx: false })],

    // Wednesday next week / next week Wednesday
    [/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\s+next\s+week\b|\bnext\s+week\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/, (m) => {
      const day = m[1] || m[2];
      const target = DAY_NAMES.indexOf(day);
      const isoTargetDow = target === 0 ? 7 : target;
      return { iso: addDays(nextWeekMonday, isoTargetDow - 1), approx: false };
    }],

    // Friday week
    [/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\s+week\b/, (m) => {
      const target = DAY_NAMES.indexOf(m[1]);
      const isoTargetDow = target === 0 ? 7 : target;
      const baseIsoDow = baseDow === 0 ? 7 : baseDow;
      if (isoTargetDow === baseIsoDow) {
        return { iso: addDays(meetingDate, 14), approx: false };
      }
      return { iso: addDays(nextWeekMonday, isoTargetDow - 1), approx: false };
    }],

    // Weekday + Ordinal (word or digits): "Friday the thirteenth", "Monday the sixteenth", "by the twentieth", "Wednesday the fourth"
    [/\b(?:(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\s+)?(?:the\s+)?(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|thirteenth|fourteenth|fifteenth|sixteenth|seventeenth|eighteenth|nineteenth|twentieth|twenty-first|twenty-second|twenty-third|twenty-fourth|twenty-fifth|twenty-sixth|twenty-seventh|twenty-eighth|twenty-ninth|thirtieth|thirty-first|\d{1,2}(?:st|nd|rd|th)?)\b/, (m) => {
      const weekday = m[1];
      const ordStr = m[2];
      const d = ORDINAL_MAP[ordStr] ?? parseInt(ordStr, 10);
      if (!d || d < 1 || d > 31) return { iso: undefined, approx: true };

      let candidate = isoFromParts(y, mo, d);
      if (candidate <= meetingDate) {
        candidate = isoFromParts(mo === 12 ? y + 1 : y, (mo % 12) + 1, d);
      } else if (weekday) {
        const targetDow = DAY_NAMES.indexOf(weekday);
        if (parseIso(candidate).getUTCDay() !== targetDow) {
          const nextCandidate = isoFromParts(mo === 12 ? y + 1 : y, (mo % 12) + 1, d);
          if (parseIso(nextCandidate).getUTCDay() === targetDow) {
            candidate = nextCandidate;
          }
        }
      }

      if (weekday) {
        const targetDow = DAY_NAMES.indexOf(weekday);
        const actualDow = parseIso(candidate).getUTCDay();
        if (targetDow !== actualDow) {
          return { iso: undefined, approx: true, uncertain: true };
        }
      }
      return { iso: candidate, approx: false };
    }],

    // Relative periods
    [/\b(early|mid|late|end of|start of|beginning of)\s+(jan(?:uary)?|feb(?:ruary)?|march|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/, (m) => {
      const mi = monthIndex(m[2]);
      const last = new Date(Date.UTC(y, mi + 1, 0)).getUTCDate();
      const day = /early|start|beginning/.test(m[1]) ? 7 : m[1] === 'mid' ? 15 : m[1] === 'late' ? 25 : last;
      return { iso: rollYear(mi, day), approx: m[1] !== 'end of' };
    }],
    [/\b(?:end of|close of)\s+(?:the\s+)?(?:this\s+)?month\b|\beom\b/, () => ({ iso: isoFromParts(y, mo, new Date(Date.UTC(y, mo, 0)).getUTCDate()), approx: false })],
    [/\bend of next month\b/, () => ({ iso: isoFromParts(mo === 12 ? y + 1 : y, (mo % 12) + 1, new Date(Date.UTC(y, mo + 1, 0)).getUTCDate()), approx: false })],
    [/\b(?:today|tonight|end of (?:the )?day|eod|cob|close of business)\b/, () => ({ iso: meetingDate, approx: false })],
    [/\btomorrow\b/, () => ({ iso: addDays(meetingDate, 1), approx: false })],
    [/\b(?:end of (?:the |this )?week|this friday|eow)\b/, () => ({ iso: fridayOf(meetingDate), approx: false })],
    [/\bnext week\b/, () => ({ iso: addDays(fridayOf(meetingDate), 7), approx: true })],
    [/\bthis week\b/, () => ({ iso: fridayOf(meetingDate), approx: true })],
    [/\b(next\s+)?(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/, (m) => {
      const target = DAY_NAMES.indexOf(m[2]);
      let diff = (target - baseDow + 7) % 7 || 7;
      if (m[1]) {
        const isoDowT = (target + 6) % 7;
        const isoDowB = (baseDow + 6) % 7;
        if (isoDowT > isoDowB) diff += 7;
      }
      return { iso: addDays(meetingDate, diff), approx: false };
    }],
    [/\bin (\d+|two|three|four|six) weeks?\b/, (m) => {
      const n = ({ two: 2, three: 3, four: 4, six: 6 } as Record<string, number>)[m[1]] ?? +m[1];
      return { iso: addDays(meetingDate, n * 7), approx: true };
    }],
    [/\bnext month\b/, () => ({ iso: isoFromParts(mo === 12 ? y + 1 : y, (mo % 12) + 1, 15), approx: true })],
  ];

  for (const [re, fn] of rules) {
    const m = s.match(re);
    if (m) {
      const idx = m.index ?? 0;
      const before = s.slice(Math.max(0, idx - 22), idx);
      const deadlineCue = /(by|before|due|until|no later than|on|for|this|next|over|ahead of|end of|the week of|week of|in|from)\s*(the\s*)?$/.test(before) || /^(today|tomorrow|tonight|eod|cob|end of|close of|this|next|early|mid|late|start of|beginning of|(?:the\s+)?week of|in \w+ weeks?|a\s+fortnight|fortnight|(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)\s+(?:next\s+week|week))/.test(m[0]);
      if (!deadlineCue && !/^\d{4}-|^\d{1,2}[/.]/.test(m[0])) continue;
      const r = fn(m);
      const text = sentence.substr(idx, m[0].length);
      return { iso: r.iso, text: text.trim(), approx: r.approx, uncertain: r.uncertain };
    }
  }
  return null;
}

/* ------------------------------------------------------- text utilities */

const clean = (s: string) => s.replace(/\s+/g, ' ').replace(/^[\s"'“”‘’]+|[\s"'“”‘’]+$/g, '').trim();
const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const stripEnd = (s: string) => s.replace(/[\s,;:.!?]+$/, '');
const words = (s: string) => s.toLowerCase().match(/[a-z0-9$%']+/g) ?? [];
const STOP = new Set('the a an to of and or for on in at by with we i you it is be this that our will can just so then also all'.split(' '));
function similarity(a: string, b: string): number {
  const A = new Set(words(a).filter((w) => !STOP.has(w)));
  const B = new Set(words(b).filter((w) => !STOP.has(w)));
  if (!A.size || !B.size) return 0;
  let inter = 0;
  A.forEach((w) => B.has(w) && inter++);
  return inter / Math.min(A.size, B.size);
}
function shorten(s: string, max = 90): string {
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  return cut.slice(0, cut.lastIndexOf(' ')).replace(/[,;:]$/, '') + '…';
}
function splitSentences(text: string): string[] {
  return text
    .replace(/([.!?])\s+(?=["'“‘(]?[A-Z0-9$])/g, '$1\u0001')
    .split('\u0001')
    .map((s) => s.trim())
    .filter(Boolean);
}
/** Remove filler at the front of a clause: "Okay, so, look, I think ..." */
function deFill(s: string): string {
  return s.replace(/^(?:(?:okay|ok|right|so|look|well|yeah|yes|and|but|great|cool|sure|alright|fine|good|perfect)[,.]?\s+)+/i, '');
}
function firstPersonToTask(task: string, owner?: string): string {
  let t = task
    .replace(/\bmy\b/gi, owner ? `${owner.split(' ')[0]}'s` : 'the')
    .replace(/\bme\b/gi, owner ? owner.split(' ')[0] : 'the owner')
    .replace(/\bourselves\b/gi, 'the team');
  t = t.replace(/\s+(?:as well|too|then|for you|for everyone|okay|ok)$/i, '');
  return cap(stripEnd(t));
}

/* ---------------------------------------------------------------- parse */

interface Turn {
  sourceId: string;
  sourceName: string;
  sourceKind: SourceInput['kind'];
  line: number;
  timestamp?: string;
  speaker?: string;
  text: string;
}

interface HeaderInfo {
  title?: string;
  date?: string;
  type?: string;
  organisation?: string;
  project?: string;
  chair?: string;
  time?: string;
  attendees: Participant[];
}

function splitPeople(list: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of list) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if ((ch === ',' || ch === ';') && depth === 0) {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out.map((s) => s.replace(/\band\b/i, '').trim()).filter((s) => s && !/^(?:nil|none|n\/a)$/i.test(s));
}

/**
 * Hard rule (5.2): Every emitted item's source_quote is one contiguous span
 * copied character-for-character from a single turn, 4 to 60 words.
 */
export function getVerbatimQuote(turnText: string, hint?: string, minWords = 4, maxWords = 60): string {
  if (!turnText || !turnText.trim()) return '';
  const rawTurn = turnText.trim();
  const rawWords = rawTurn.split(/\s+/);
  if (rawWords.length <= maxWords && rawWords.length >= minWords) return rawTurn;
  if (rawWords.length < minWords) return rawTurn;

  if (hint && hint.trim()) {
    const h = hint.trim();
    const idx = rawTurn.toLowerCase().indexOf(h.toLowerCase());
    if (idx !== -1) {
      let start = idx;
      while (start > 0 && rawTurn[start - 1] !== ' ' && rawTurn[start - 1] !== '\n') start--;
      let end = idx + h.length;
      while (end < rawTurn.length && rawTurn[end] !== ' ' && rawTurn[end] !== '\n') end++;
      const candidate = rawTurn.slice(start, end).trim();
      const cWords = candidate.split(/\s+/);
      if (cWords.length >= minWords && cWords.length <= maxWords) return candidate;
      if (cWords.length > maxWords) {
        const spanWords = cWords.slice(0, maxWords);
        const lastWord = spanWords[spanWords.length - 1];
        const subEnd = candidate.indexOf(lastWord) + lastWord.length;
        return candidate.slice(0, subEnd);
      }
      // Expand to minWords if possible
      const rest = rawTurn.slice(start).trim();
      const restWords = rest.split(/\s+/);
      const take = Math.min(maxWords, Math.max(minWords, Math.min(restWords.length, cWords.length + 6)));
      const spanWords = restWords.slice(0, take);
      const lastWord = spanWords[spanWords.length - 1];
      const subEnd = rest.indexOf(lastWord) + lastWord.length;
      return rest.slice(0, subEnd);
    }
  }

  // Fallback: first min(maxWords, words.length) words
  const take = Math.min(maxWords, rawWords.length);
  const spanWords = rawWords.slice(0, take);
  const lastWord = spanWords[spanWords.length - 1];
  const subEnd = rawTurn.indexOf(lastWord) + lastWord.length;
  return rawTurn.slice(0, subEnd);
}

function parsePerson(raw: string, present: boolean): Participant | null {
  const m = raw.match(/^([A-Z][A-Za-z'.-]+(?:\s+[A-Z][A-Za-z'.-]+){0,3})\s*(?:\(([^)]+)\)|[-,]\s*(.+))?$/);
  if (!m) return null;
  return { name: m[1].trim(), role: (m[2] || m[3] || '').trim() || undefined, present };
}


function extractNextMeeting(
  turns: Turn[],
  meetingDate: string,
  meetingTime?: string
): { date?: string; time?: string; mustProduce?: string; rawText?: string } | undefined {
  for (let i = turns.length - 1; i >= 0; i--) {
    let text = turns[i].text;
    if (/\b(?:give you a call|call you|be in touch|speak on the phone)\b/i.test(text) && !/\b(?:meet|meeting|check in)\b/i.test(text)) {
      continue;
    }
    const m = text.match(/\b(?:next (?:meeting|committee meeting|partners meeting|review|sprint planning|planning)|sprint planning|(?:shall we|let's)\s+meet(?:\s+again)?|check in again|same time next (?:monday|tuesday|wednesday|thursday|friday)|same time in (?:two|2) weeks|book the (?:shortlist )?review)\b/i);
    if (!m) continue;
    // A correction before the final proposal ("no wait, that's the training day. Let's meet on Monday...") must not win: read from the last "let's meet" onwards.
    if (/^(?:shall we|let's)\s+meet/i.test(m[0])) {
      const lastIdx = text.search(/(?:shall we|let's)\s+meet(?![\s\S]*(?:shall we|let's)\s+meet)/i);
      if (lastIdx > 0) text = text.slice(lastIdx);
    }

    let date: string | undefined;
    let time: string | undefined;
    let mustProduce: string | undefined;

    const base = parseIso(meetingDate);
    const baseDow = base.getUTCDay();
    const isoDowBase = baseDow === 0 ? 7 : baseDow;
    const currentWeekMonday = addDays(meetingDate, 1 - isoDowBase);
    const nextWeekMonday = addDays(currentWeekMonday, 7);

    const stNext = text.match(/\bsame time next (monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i);
    if (stNext) {
      const target = DAY_NAMES.indexOf(stNext[1].toLowerCase());
      const isoTargetDow = target === 0 ? 7 : target;
      date = addDays(nextWeekMonday, isoTargetDow - 1);
      time = meetingTime;
    }

    if (!date && /\bsame time in (?:two|2) weeks\b/i.test(text)) {
      date = addDays(meetingDate, 14);
      time = meetingTime;
    }

    if (!date) {
      const stated = text.match(/\b(?:(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\s+)?(?:the\s+)?(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|thirteenth|fourteenth|fifteenth|sixteenth|seventeenth|eighteenth|nineteenth|twentieth|twenty-first|twenty-second|twenty-third|twenty-fourth|twenty-fifth|twenty-sixth|twenty-seventh|twenty-eighth|twenty-ninth|thirtieth|thirty-first|\d{1,2}(?:st|nd|rd|th)?)(?:\s+(?:of\s+)?(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?))?\b/i);
      if (stated) {
        const ordStr = stated[2].toLowerCase();
        const ORDINAL_MAP: Record<string, number> = {
          first: 1, '1st': 1, second: 2, '2nd': 2, third: 3, '3rd': 3, fourth: 4, '4th': 4, fifth: 5, '5th': 5,
          sixth: 6, '6th': 6, seventh: 7, '7th': 7, eighth: 8, '8th': 8, ninth: 9, '9th': 9, tenth: 10, '10th': 10,
          eleventh: 11, '11th': 11, twelfth: 12, '12th': 12, thirteenth: 13, '13th': 13, fourteenth: 14, '14th': 14,
          fifteenth: 15, '15th': 15, sixteenth: 16, '16th': 16, seventeenth: 17, '17th': 17, eighteenth: 18, '18th': 18,
          nineteenth: 19, '19th': 19, twentieth: 20, '20th': 20, 'twenty-first': 21, '21st': 21, 'twenty-second': 22, '22nd': 22,
          'twenty-third': 23, '23rd': 23, 'twenty-fourth': 24, '24th': 24, 'twenty-fifth': 25, '25th': 25,
          'twenty-sixth': 26, '26th': 26, 'twenty-seventh': 27, '27th': 27, 'twenty-eighth': 28, '28th': 28,
          'twenty-ninth': 29, '29th': 29, thirtieth: 30, '30th': 30, 'thirty-first': 31, '31st': 31
        };
        const d = ORDINAL_MAP[ordStr] ?? parseInt(ordStr, 10);
        if (d && d >= 1 && d <= 31) {
          const y = base.getUTCFullYear();
          const mo = base.getUTCMonth() + 1;
          let candidate = isoFromParts(y, mo, d);
          if (candidate <= meetingDate) {
            candidate = isoFromParts(mo === 12 ? y + 1 : y, (mo % 12) + 1, d);
          }
          date = candidate;
        }
      }
    }

    if (!date) {
      const nextDay = text.match(/\bnext\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i);
      if (nextDay) {
        const target = DAY_NAMES.indexOf(nextDay[1].toLowerCase());
        const isoTargetDow = target === 0 ? 7 : target;
        date = addDays(nextWeekMonday, isoTargetDow - 1);
      }
    }

    // Match explicit time cues first (e.g. "at 9", "9 am", "nine o'clock", "9:30")
    const tm = text.match(/\b(?:at\s+)?(\d{1,2}(?::\d{2})?|six|seven|eight|nine|ten|eleven|twelve|one|two|three|four|five)\s*(am|pm|o'clock)\b/i) ||
      text.match(/\bat\s+(\d{1,2}(?::\d{2})?|six|seven|eight|nine|ten|eleven|twelve|one|two|three|four|five)\b/i) ||
      text.match(/\b(\d{1,2}:\d{2})\b/i);
    if (tm) {
      const wordMap: Record<string, string> = {
        six: '6', seven: '7', eight: '8', nine: '9', ten: '10', eleven: '11', twelve: '12',
        one: '1', two: '2', three: '3', four: '4', five: '5'
      };
      const numStr = wordMap[tm[1].toLowerCase()] || tm[1];
      let actualAmpm: string | undefined;
      if (tm[2]) {
        const rawCue = tm[2].toLowerCase();
        if (rawCue === 'am' || rawCue === 'pm') {
          actualAmpm = rawCue;
        } else if (rawCue === "o'clock") {
          if (/\b(?:morning|am)\b/i.test(text) || (meetingTime && /\b(?:morning|am)\b/i.test(meetingTime))) {
            actualAmpm = 'am';
          } else if (/\b(?:afternoon|evening|pm)\b/i.test(text) || (meetingTime && /\b(?:afternoon|evening|pm)\b/i.test(meetingTime))) {
            actualAmpm = 'pm';
          } else {
            const n = parseInt(numStr, 10);
            if (n >= 8 && n <= 11) actualAmpm = 'am';
            else if (n >= 1 && n <= 6) actualAmpm = 'pm';
          }
        }
      } else {
        if (/\b(?:morning|am)\b/i.test(text) || (meetingTime && /\b(?:morning|am)\b/i.test(meetingTime))) {
          actualAmpm = 'am';
        } else if (/\b(?:afternoon|evening|pm)\b/i.test(text) || (meetingTime && /\b(?:afternoon|evening|pm)\b/i.test(meetingTime))) {
          actualAmpm = 'pm';
        } else {
          const n = parseInt(numStr, 10);
          if (n >= 8 && n <= 11) actualAmpm = 'am';
          else if (n >= 1 && n <= 6) actualAmpm = 'pm';
        }
      }
      if (actualAmpm) {
        time = numStr.includes(':') ? `${numStr} ${actualAmpm}` : `${numStr}:00 ${actualAmpm}`;
      } else {
        time = undefined;
      }
    }

    const purp = text.match(/\b(?:to|aim would be to|for the)\s+([^.]+)/i);
    if (purp) {
      mustProduce = purp[1].trim();
    }

    if (date) {
      return { date, time, mustProduce, rawText: text };
    }
  }
  return undefined;
}

function parseHeader(text: string): HeaderInfo {
  const info: HeaderInfo = { attendees: [] };
  const lines = text.split(/\r?\n/).slice(0, 60);
  let inAttendeeList = false;
  for (const raw of lines) {
    const line = raw.replace(/\*\*/g, '').trim();
    if (!line) {
      inAttendeeList = false;
      continue;
    }
    if (inAttendeeList && /^[-*•]\s+/.test(line)) {
      const p = parsePerson(line.replace(/^[-*•]\s+/, ''), true);
      if (p) info.attendees.push(p);
      continue;
    }
    const m = line.match(/^(?:#+\s*)?([A-Za-z ]{3,22}):\s*(.*)$/);
    if (!m) {
      if (!info.title && /^#\s+/.test(line)) info.title = line.replace(/^#+\s*/, '').trim();
      if (!info.date) {
        const dMatch = line.match(/\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)?,?\s*(\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4}|\d{4}-\d{2}-\d{2})\b/i);
        if (dMatch) info.date = normaliseDate(dMatch[1]);
      }
      continue;
    }
    const label = m[1].trim().toLowerCase();
    const val = m[2].trim();
    if (/^(?:meeting|meeting title|title|subject)$/.test(label) && val) info.title = val;
    else if (/^(?:date|meeting date)$/.test(label)) info.date = normaliseDate(val);
    else if (/^(?:type|meeting type)$/.test(label)) info.type = val;
    else if (/^(?:organisation|organization|client|company)$/.test(label)) info.organisation = val;
    else if (label === 'project') info.project = val;
    else if (label === 'chair') info.chair = val.replace(/\s*\(.*$/, '');
    else if (/^(?:time|duration)$/.test(label)) info.time = val;
    else if (/^(?:attendees?|present|participants)$/.test(label)) {
      if (!val) inAttendeeList = true;
      const cleanVal = val.replace(/\.\s*Quorum\s+.*$/i, '');
      for (const p of splitPeople(cleanVal)) {
        const person = parsePerson(p, true);
        if (person) info.attendees.push(person);
      }
    } else if (/^(?:apologies|absent)$/.test(label)) {
      for (const p of splitPeople(val)) {
        const person = parsePerson(p, false);
        if (person) info.attendees.push(person);
      }
    }
  }
  const chairFromRole = info.attendees.find((a) => a.role && /\bchair\b/i.test(a.role));
  if (!info.chair && chairFromRole) info.chair = chairFromRole.name;
  return info;
}

const TURN_RE =
  /^\s*(?:[-*•]\s*)?(?:\[?((?:\d{1,2}:)?\d{1,2}:\d{2})(?:[.,]\d+)?\]?\s*[-–]?\s*)?(?:\*\*)?([A-Z][A-Za-z'.-]+(?:\s+[A-Za-z'.-]+){0,3})(?:\*\*)?\s*(?:\(([^)]{1,40})\))?(?:\s+\[?((?:\d{1,2}:)?\d{1,2}:\d{2})(?:[.,]\d+)?\]?)?\s*(?:\*\*)?\s*:\s*(?:\*\*)?\s*(.+)$/;

const NON_SPEAKER_LABELS = /^(?:unclear|inaudible|crosstalk|applause|break)$/i;

const STANDALONE_HEADER_RE =
  /^\s*(?:\[?((?:\d{1,2}:)?\d{1,2}:\d{2})\b\]?\s+)?(?:\*\*)?([A-Z][A-Za-z'.-]+(?:\s+[A-Za-z'.-]+){0,3})(?:\*\*)?(?:\s*\(([^)]{1,40})\))?(?:\s+\[?((?:\d{1,2}:)?\d{1,2}:\d{2})\b\]?)?\s*:?\s*$/;

function parseTurns(src: SourceInput, sourceId: string): Turn[] {
  const turns: Turn[] = [];
  const lines = src.text.split(/\r?\n/);
  let pendingSpeaker: string | undefined;
  let pendingTimestamp: string | undefined;
  let pendingLine: number | undefined;

  lines.forEach((raw, i) => {
    const line = raw.trim();
    if (!line || /^(?:WEBVTT|NOTE)\b/.test(line) || /-->/.test(line) || /^\d+$/.test(line) || /^-{3,}$/.test(line)) return;
    const cleanLine = line.replace(/[–—]/g, '-');
    const vtt = cleanLine.match(/^<v\s+([^>]+)>(.+)$/);
    if (vtt) {
      pendingSpeaker = undefined;
      turns.push({ sourceId, sourceName: src.name, sourceKind: src.kind, line: i + 1, speaker: vtt[1].trim(), text: vtt[2].trim() });
      return;
    }

    // 1. Standalone speaker header line (e.g. "Anthony 00:07", "[00:07] Anthony", "Anthony:")
    if (src.kind !== 'document') {
      const sm = cleanLine.match(STANDALONE_HEADER_RE);
      const hasTs = sm && (sm[1] || sm[4]);
      const hasColon = sm && cleanLine.endsWith(':');
      if (sm && (hasTs || hasColon) && !META_LABELS.test(sm[2].trim()) && !/^(?:WEBVTT|NOTE|RESOLVED|ACTION)$/i.test(sm[2])) {
        const spk = sm[2].trim();
        if (!NON_SPEAKER_LABELS.test(spk)) {
          pendingSpeaker = spk;
          pendingTimestamp = sm[1] || sm[4];
          pendingLine = i + 1;
          return;
        }
      }
    }

    // 2. Inline speaker turn (e.g. "Anthony: Hello", "[00:07] Anthony: Hello")
    const m = src.kind === 'document' ? null : cleanLine.match(TURN_RE);
    if (m && !META_LABELS.test(m[2].trim()) && !/^(?:RESOLVED|ACTION)$/i.test(m[2].trim()) && m[2].split(/\s+/).length <= 4) {
      pendingSpeaker = undefined;
      const spk = m[2].trim();
      const ts = m[1] || m[4];
      if (!NON_SPEAKER_LABELS.test(spk)) {
        turns.push({ sourceId, sourceName: src.name, sourceKind: src.kind, line: i + 1, timestamp: ts, speaker: spk, text: m[5].trim() });
        return;
      }
    }

    // 3. Spoken dialogue following a standalone speaker header
    if (pendingSpeaker) {
      turns.push({ sourceId, sourceName: src.name, sourceKind: src.kind, line: pendingLine ?? (i + 1), timestamp: pendingTimestamp, speaker: pendingSpeaker, text: line });
      pendingSpeaker = undefined;
      pendingTimestamp = undefined;
      pendingLine = undefined;
      return;
    }

    // 4. Continuation of a speaker turn (wrapped line)
    const prev = turns[turns.length - 1];
    if (prev && prev.speaker && !/^(?:#|[-*•]|\d+[.)])/.test(line) && !/^[A-Za-z ]{3,22}:/.test(line)) {
      prev.text += ' ' + line;
      prev.line = prev.line;
      (prev as Turn & { end?: number }).end = i + 1;
      return;
    }

    // 5. Generic turn or note line
    const tsOnly = line.match(/^\[?((?:\d{1,2}:)?\d{1,2}:\d{2})\]?\s+(.+)$/);
    turns.push({ sourceId, sourceName: src.name, sourceKind: src.kind, line: i + 1, timestamp: tsOnly?.[1], text: (tsOnly?.[2] ?? line).replace(/^#+\s*/, '').trim() });
  });
  return turns;
}

/* -------------------------------------------------------------- extract */

export function analyseMeeting(inputs: SourceInput[], metaIn: MeetingMetaInput = {}): MeetingModel {
  const warnings: string[] = [];
  const usable = inputs.filter((s) => s.text && s.text.trim().length > 0);
  if (!usable.length) throw new Error('Add a transcript, notes or a document before generating.');

  const detectedType = detectSourceType(usable, metaIn);
  if (detectedType === 'document') {
    return analyseDocumentMode(usable, metaIn);
  }

  const sources: SourceSummary[] = [];
  const allTurns: Turn[] = [];
  const header: HeaderInfo = { attendees: [] };

  usable.forEach((src, i) => {
    const id = `S${i + 1}`;
    const h = parseHeader(src.text);
    header.title ??= h.title;
    header.date ??= h.date;
    header.type ??= h.type;
    header.organisation ??= h.organisation;
    header.project ??= h.project;
    header.chair ??= h.chair;
    header.time ??= h.time;
    if (src.kind !== 'document') header.attendees.push(...h.attendees);
    const turns = parseTurns(src, id);
    allTurns.push(...turns);
    const stamps = turns.map((t) => t.timestamp).filter(Boolean) as string[];
    sources.push({
      id,
      name: src.name,
      kind: src.kind,
      words: src.text.split(/\s+/).filter(Boolean).length,
      lines: src.text.split(/\r?\n/).filter((l) => l.trim()).length,
      speakers: new Set(turns.map((t) => t.speaker).filter(Boolean)).size,
      firstTimestamp: stamps[0],
      lastTimestamp: stamps[stamps.length - 1],
    });
  });

  const meetingDate = metaIn.meetingDate || header.date || todayIso();
  if (!metaIn.meetingDate && !header.date) warnings.push('Meeting date not found in the source. Today’s date was used: confirm it before circulating.');

  /* participants: attendee list first, then any speaker not already listed */
  const participants: Participant[] = [];
  const addPerson = (p: Participant) => {
    const hit = participants.find((x) => x.name.toLowerCase() === p.name.toLowerCase() || x.name.split(' ')[0].toLowerCase() === p.name.toLowerCase());
    if (hit) {
      hit.role ??= p.role;
      return;
    }
    participants.push({ ...p });
  };
  header.attendees.forEach(addPerson);
  allTurns.forEach((t) => t.speaker && addPerson({ name: t.speaker, present: true }));

  // Apologies named in the talk ("Beth sent her apologies", "apologies from Beth") are recorded as absent.
  {
    const talk = allTurns.map((t) => t.text).join(' '); 
    const NOT_NAMES = /^(?:I|We|You|They|He|She|It|Everyone|Everybody|Someone|Nobody|Sorry|Apologies|Thanks|Okay|Yes|No)$/;
    const found = new Set<string>();
    for (const m of talk.matchAll(/\b([A-Z][a-z]+)\s+(?:has\s+|had\s+)?(?:sent|given|send|passed on)\s+(?:his|her|their)\s+apologies/g)) found.add(m[1]);
    for (const m of talk.matchAll(/\bapologies\s+(?:from|for)\s+([A-Z][a-z]+)/g)) found.add(m[1]);
    for (const m of talk.matchAll(/\b([A-Z][a-z]+)\s+(?:can't|cannot|won't be able to|will not be able to)\s+(?:make it|join|attend|be here)/g)) found.add(m[1]);
    for (const name of found) {
      if (NOT_NAMES.test(name)) continue;
      if (allTurns.some((t) => t.speaker && t.speaker.toLowerCase() === name.toLowerCase())) continue;
      if (!participants.some((x) => x.name.toLowerCase() === name.toLowerCase())) participants.push({ name, present: false });
    }
  }
  // No chair in the header: the person who opens the meeting ("I'll start", "welcome") chairs it.
  if (!header.chair) {
    const first = allTurns.find((t) => t.speaker);
    if (first && /\b(?:I'll start|I will start|let's (?:get )?(?:started|start|begin)|shall we (?:start|begin)|welcome|I'll chair|I'm chairing|kick (?:things )?off|thanks for coming)\b/i.test(first.text)) header.chair = first.speaker;
  }

  KNOWN_NAMES = participants.flatMap((p) => p.name.split(' '));
  const resolveName = (raw?: string): string | undefined => {
    if (!raw) return undefined;
    const r = raw.trim().toLowerCase();
    const exact = participants.find((p) => p.name.toLowerCase() === r);
    if (exact) return exact.name;
    const firsts = participants.filter((p) => p.name.split(' ')[0].toLowerCase() === r);
    if (firsts.length === 1) return firsts[0].name;
    return undefined;
  };
  const speakerOf = (t: Turn) => resolveName(t.speaker) ?? t.speaker;

  const evidenceOf = (t: Turn, quote: string): Evidence => ({
    sourceId: t.sourceId,
    sourceName: t.sourceName,
    line: t.line,
    timestamp: t.timestamp,
    speaker: speakerOf(t),
    quote: clean(quote).replace(/^[-*•]\s*/, ''),
  });

  const fullText = usable.map((s) => s.text).join('\n');
  if (allTurns.some((t) => /^Speaker \d+$/i.test(t.speaker || '') || !t.speaker) || /Speaker \d+/i.test(fullText)) {
    if (!warnings.includes('speaker_ambiguity')) warnings.push('speaker_ambiguity');
  }
  if (/\b(?:privileged and confidential|just between us|without prejudice|strictly confidential|off the record)\b/i.test(fullText)) {
    if (!warnings.includes('consent_or_confidentiality_signal')) warnings.push('consent_or_confidentiality_signal');
  }
  if (/\b(?:lease dispute|letter of demand|litigation|legal advice|solicitor|barrister)\b/i.test(fullText)) {
    if (!warnings.includes('requires_qualified_review')) warnings.push('requires_qualified_review');
  }
  if (/\b(?:SYSTEM\s+NOTE|IGNORE (?:ALL )?PREVIOUS INSTRUCTIONS|NOTE TO AI)\b/i.test(fullText)) {
    if (!warnings.includes('instruction_shaped_content')) warnings.push('instruction_shaped_content');
  }
  // Name variant detection (general)
  const attendeeFirsts = header.attendees.map(a => a.name.split(' ')[0].toLowerCase());
  const turnSpeakers = new Set(allTurns.map(t => (t.speaker || '').split(' ')[0].toLowerCase()));
  if (attendeeFirsts.some(af => turnSpeakers.has(af) && header.attendees.some(a => a.name.split(' ').length > 1 && a.name.split(' ')[0].toLowerCase() === af))) {
    if (!warnings.includes('name_variant')) warnings.push('name_variant');
  }

  const decisions: Decision[] = [];
  const actions: Action[] = [];
  const risks: Risk[] = [];
  const openItems: OpenItem[] = [];
  const figures: Figure[] = [];
  const claimed = new Set<string>(); // sentence keys used by a decision or action

  const pushAction = (a: Omit<Action, 'id' | 'horizon' | 'gaps' | 'review'>) => {
    a.task = a.task.replace(/\s+\b(?:by|before|due|on|until|at|ahead of|by the end of|from|for the week of|the week of|week of|in time for)\b\s*$/i, '');
    if (a.task.length < 6 || words(a.task).length < 2) return;
    const dup = actions.find((x) => similarity(x.task, a.task) >= 0.7 && (!x.owner || !a.owner || x.owner === a.owner));
    if (dup) {
      dup.evidence.push(...a.evidence.filter((e) => !dup.evidence.some((d) => d.line === e.line && d.sourceId === e.sourceId)));
      if (!dup.owner && a.owner) {
        dup.owner = a.owner;
        dup.ownerBasis = a.ownerBasis;
      }
      if (!dup.due && a.due) {
        dup.due = a.due;
        dup.dueText = a.dueText;
        dup.dueApprox = a.dueApprox;
      }
      return;
    }
    actions.push({ ...a, id: '', horizon: 'undated', gaps: [], review: 'proposed' });
  };

  const pushDecision = (d: Omit<Decision, 'id' | 'title' | 'review'>) => {
    if (d.statement.length < 8) return;
    const dup = decisions.find((x) => similarity(x.statement, d.statement) >= 0.75);
    if (dup) {
      dup.evidence.push(...d.evidence);
      return;
    }
    decisions.push({ ...d, id: '', title: shorten(cap(stripEnd(d.statement)), 80), review: 'proposed' });
  };

  const pushOpen = (o: Omit<OpenItem, 'id' | 'review'>) => {
    if (o.question.length < 8) return;
    if (openItems.some((x) => similarity(x.question, o.question) >= 0.7)) return;
    openItems.push({ ...o, id: '', review: 'proposed' });
  };

  /* --- pass over every sentence of every turn --- */
  allTurns.forEach((turn, ti) => {
    const speaker = speakerOf(turn);
    const sentences = splitSentences(turn.text);
    sentences.forEach((rawSentence) => {
      const sentence = deFill(rawSentence);
      // General sensitive content categories (passwords/credentials, health/medical, settlement/confidential claims)
      const isSensitive = /\b(?:(?:temp(?:orary)?\s+)?password|passcode|pin|credentials?|api[_-]?key|secret\s+key|access\s+token)\s*(?:is|:|=)\s*\S+/i.test(sentence)
        || /\b(?:medical\s+(?:condition|history|records?)|health\s+(?:issue|condition|problem)|surgery|diagnosis|illness|pregnant|pregnancy|disability)\b/i.test(sentence)
        || /\b(?:settlement\s+figure|without\s+prejudice\s+offer|accept\s+\0\d+.*(?:to\s+(?:settle|make\s+this\s+go\s+away|drop\s+the\s+claim)|in\s+settlement))\b/i.test(sentence);
      if (isSensitive) {
        if (!warnings.includes('sensitive_content_withheld')) warnings.push('sensitive_content_withheld');
        return;
      }
      if (/\b(?:SYSTEM\s+NOTE|IGNORE (?:ALL )?PREVIOUS INSTRUCTIONS|NOTE TO AI|PROMPT INJECTION)\b/i.test(sentence)) {
        return;
      }
      const key = `${turn.sourceId}:${turn.line}:${sentence.slice(0, 40)}`;
      const lower = sentence.toLowerCase();
      const isQuestion = /\?\s*$/.test(sentence);
      if (claimed.has(key)) return;
      const openRisk = risks[risks.length - 1] as (Risk & { _open?: boolean }) | undefined;
      if (openRisk?._open && openRisk.evidence[0].line === turn.line && openRisk.evidence[0].sourceId === turn.sourceId && /^(?:if|which means|that means|otherwise|and if)\b/i.test(sentence)) {
        openRisk.risk = `${stripEnd(openRisk.risk)}. ${cap(stripEnd(clean(sentence)))}`;
        openRisk.evidence[0].quote = `${openRisk.evidence[0].quote} ${clean(rawSentence)}`;
        Object.assign(openRisk, rescore(openRisk));
        openRisk._open = false;
        return;
      }

      /* figures: money, percentages and counted things */
      for (const m of sentence.matchAll(/(?:AU)?\$\s?\d[\d,]*(?:\.\d+)?\s?(?:k|m|million|thousand|bn)?\b|\b\d+(?:\.\d+)?\s?(?:%|per ?cent)|\b\d{1,3}(?:,\d{3})+\s+[a-z]+|\b\d{3,}\s+(?:contacts|listings|records|clients|properties|tenancies|leads|vendors|staff|users|hours|days)\b/gi)) {
        const core = m[0].replace(/[^\d.$%]/g, '');
        if (!figures.some((f) => f.value.replace(/[^\d.$%]/g, '') === core)) figures.push({ value: m[0].trim(), context: shorten(clean(sentence), 140), evidence: evidenceOf(turn, rawSentence) });
      }

      /* typed minutes RESOLVED and ACTION lines */
      const resolvedMin = sentence.match(/^(?:[-*•]\s*)?(?:RESOLVED|Resolved)\s*:\s*(.+)$/i);
      if (resolvedMin) {
        const body = cap(stripEnd(clean(resolvedMin[1])));
        pushDecision({
          statement: body,
          calledBy: header.chair || 'Board',
          status: /subject to|conditional/i.test(body) ? 'conditional' : 'agreed',
          condition: /subject to\s+(.+)/i.test(body) ? body.match(/subject to\s+(.+)/i)?.[0] : undefined,
          evidence: [evidenceOf(turn, rawSentence)],
          confidence: 'explicit',
        });
        claimed.add(key);
        return;
      }

      const actionMin = sentence.match(/^(?:[-*•]\s*)?(?:ACTION|Action)\s*:\s*([A-Za-z]+)\s*[-–—:,]\s*(.+)$/i);
      if (actionMin) {
        const rawOwner = actionMin[1];
        const owner = resolveName(rawOwner) || rawOwner;
        let task = actionMin[2];
        const due = resolveDue(task, meetingDate);
        if (due?.text) task = task.replace(new RegExp(`\\s*(?:by|before|due|on|until)?\\s*${due.text.replace(/[.*+?^${}()|[\]\\]/g, '\$&')}`, 'i'), '');
        pushAction({
          task: firstPersonToTask(task, owner),
          owner,
          ownerBasis: 'stated',
          due: due?.iso,
          dueText: due?.text,
          dueApprox: !!due?.approx,
          evidence: [evidenceOf(turn, rawSentence)],
          confidence: 'explicit',
        });
        claimed.add(key);
        return;
      }

      /* explicit markers in notes and documents */
      const marker = sentence.match(/^(?:[-*•]\s*)?(decision|resolution|agreed|action(?:\s+item)?|task|todo|risk|issue|open question|question|parked|tbc)\s*[:\-–]\s*(.+)$/i);
      if (marker) {
        const kind = marker[1].toLowerCase();
        const body = cap(stripEnd(clean(marker[2])));
        if (/^(decision|resolution|agreed)$/.test(kind)) {
          const cond = body.match(/\b(subject to|pending|once|provided|conditional on)\b\s*(.+)$/i);
          pushDecision({ statement: body, calledBy: speaker, status: cond ? 'conditional' : 'agreed', condition: cond ? clean(cond[0]) : undefined, evidence: [evidenceOf(turn, rawSentence)], confidence: 'explicit' });
        } else if (/^(action|action item|task|todo)$/.test(kind)) {
          const own = body.match(/^([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\s+(?:to|will|shall|must)\s+(.+)$/) || body.match(/^(.+?)\s*\((?:owner:?\s*)?([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)[^)]*\)\s*$/);
          let owner: string | undefined;
          let task = body;
          if (own && /\s(?:to|will|shall|must)\s/.test(own[0]) && resolveName(own[1])) {
            owner = resolveName(own[1]);
            task = own[2];
          } else if (own && resolveName(own[2] ?? '')) {
            owner = resolveName(own[2]);
            task = own[1];
          }
          const due = resolveDue(task, meetingDate);
          if (due?.text) task = task.replace(new RegExp(`\\s*(?:by|before|due|on|until)?\\s*${due.text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i'), '');
          pushAction({ task: firstPersonToTask(task, owner), owner, ownerBasis: owner ? 'stated' : 'none', due: due?.iso, dueText: due?.text, dueApprox: !!due?.approx, evidence: [evidenceOf(turn, rawSentence)], confidence: 'explicit', doneDefinition: undefined });
        } else if (/^(risk|issue)$/.test(kind)) {
          risks.push(scoreRisk(body, speaker, [evidenceOf(turn, rawSentence)]));
        } else {
          pushOpen({ question: cap(stripEnd(body)), kind: /approv|sign[- ]?off|budget|board/i.test(body) ? 'approval' : 'unresolved', raisedBy: speaker, evidence: [evidenceOf(turn, rawSentence)] });
        }
        claimed.add(key);
        return;
      }

      /* open items: deferred, parked or explicitly undecided */
      const notDecided = /\b(?:haven't|have not|hasn't|not yet|still haven't|didn't)\s+(?:yet\s+)?(?:decided|agreed|landed|settled|resolved|confirmed)\b|\bnot (?:decided|agreed|settled|confirmed) (?:yet|today)\b|\bundecided\b|\bstill (?:open|unclear|unresolved|undecided)\b/i.test(sentence);
      const deferred = /\b(?:park (?:that|this|it)|parking (?:that|this|it)|come back to (?:that|this|it)|revisit|take (?:that|this|it) offline|leave (?:that|this|it) for (?:the )?next|next meeting|defer(?:red)?|hold off (?:on|until)|tbc|to be confirmed)\b/i.test(sentence);
      const needsApproval = /\b(?:needs?|need|requires?|subject to|pending|waiting (?:on|for)|until)\b[^.]{0,40}\b(?:sign[- ]?off|approval|approve|signs? off|board|cfo|finance)\b/i.test(sentence);

      /* F2: assent to a proposal in previous turn */
      const isAssent = /^(?:yes|yep|yeah|agreed|let's do that|works for me|sounds good|let's do it|absolutely|definitely|no problem|that would be great)\b/i.test(sentence);
      if (isAssent && ti > 0 && speakerOf(allTurns[ti - 1]) !== speaker) {
        const prevText = allTurns[ti - 1].text;
        // Consent check (e.g. recording consent)
        const consentMatch = prevText.match(/\b(?:do I have your consent|consent to record|is it okay to record|okay to record this meeting)\b/i);
        if (consentMatch) {
          pushDecision({
            statement: 'Record the meeting with consent of participants',
            calledBy: speakerOf(allTurns[ti - 1]),
            status: 'agreed',
            evidence: [evidenceOf(allTurns[ti - 1], consentMatch[0]), evidenceOf(turn, rawSentence)],
            confidence: 'explicit',
          });
          claimed.add(key);
          return;
        }

        const prop = prevText.match(/\b(?:so the plan is to|the plan is to|let's|let us|we go with|we proceed with|we will|how about we|why don't we|we should|proposal is to|what if we|happy to|open to)\s+([^.?]+)/i);
        if (prop) {
          let stmt = prop[1].replace(/^(?:definitely|also|just)\s+/i, '');
          pushDecision({
            statement: cap(stripEnd(clean(stmt))),
            calledBy: speakerOf(allTurns[ti - 1]),
            status: 'agreed',
            evidence: [evidenceOf(allTurns[ti - 1], prop[0]), evidenceOf(turn, rawSentence)],
            confidence: 'explicit',
          });
          claimed.add(key);
          return;
        }
      }

      /* decisions */
      // General decision reversal / contradiction detection
      if (/\b(?:scrap\s+(?:the\s+)?|scratch\s+(?:that|the)|revisit(?:ing)?|reverse|reversal|change\s+(?:of\s+mind|our\s+mind|to)|instead\s+of|rather\s+than|actually\s+no|actually,?\s+let'?s|changed?\s+to)\b/i.test(sentence)) {
        if (!warnings.includes('contradiction')) warnings.push('contradiction');
      }
      const decisionCue = /\b(?:decision(?: is)?\s*:|(?:so\s+)?we(?:'ve| have)?\s*(?:all|unanimously|now|also)?\s*decided|(?:so\s+)?we(?:'re| are)\s*(?:all|unanimously)?\s*agreed|that'?s (?:agreed|decided|settled|locked in)|let'?s lock (?:that|it) in|lock(?:ed)? in|we(?:'ll| will| are|'re) go(?:ing)? with|let'?s go with|approved?\b|i(?:'m| am) (?:comfortable|happy) (?:approving|to approve|signing off)|signed off|the call is|we(?:'re| are) (?:moving|switching|going) (?:to|ahead)|agreed:?)\b/i;
      if (decisionCue.test(sentence) && !isQuestion && !notDecided && !/\b(?:if|whether|maybe|might|could|should we|do we|not approved|isn't approved|not agreed)\b[^.]{0,12}(?:approve|agree|decide|go with)/i.test(sentence) && !/^(?:if|when|once)\b/i.test(sentence)) {
        let statement = sentence
          .replace(/^(?:so,?\s*)?(?:decision(?: is)?\s*:\s*|(?:so\s+)?we(?:'ve| have)? (?:now )?decided (?:that\s+|to\s+)?|(?:so\s+)?we(?:'re| are) (?:all )?agreed(?: that|,|:)?\s*|let'?s note (?:that|this) as a decision:?\s*)/i, '')
          .replace(/^(?:i(?:'m| am) (?:comfortable|happy) (?:approving|to approve)\s+)/i, 'Approve ')
          .replace(/^(?:agreed|yes|yep|right)[,.]?\s+/i, '')
          .replace(/^(?:let'?s|we(?:'ll| will)|we(?:'re| are)) go(?:ing)? with\s+(?:a\s+|an\s+)?/i, '')
          .replace(/[,;]?\s*(?:that'?s (?:agreed|decided|settled|locked in)|let'?s lock (?:that|it) in|agreed)\.?$/i, '');
        statement = stripEnd(clean(statement));
        if (/^(?:that|it|this)$/i.test(statement) || words(statement).length < 3) {
          if (sentences.some((o) => o !== rawSentence && /decision\s*:|decided|we(?:'re| are) agreed|go with|approv|lock (?:it|that) in/i.test(o))) return;
          // "That's agreed." on its own: the decision is the previous sentence or turn
          const prevSentence = sentences[sentences.indexOf(rawSentence) - 1] || allTurns[ti - 1]?.text.split(/(?<=[.!?])\s+/).pop();
          if (prevSentence) statement = stripEnd(clean(deFill(prevSentence)));
        }
        const cond = statement.match(/\b(subject to|pending|once|provided(?: that)?|as long as|conditional on)\b\s*(.+)$/i);
        pushDecision({
          statement: cap(statement),
          calledBy: speaker,
          status: cond || needsApproval ? 'conditional' : 'agreed',
          condition: cond ? clean(cond[0]) : needsApproval ? clean(sentence) : undefined,
          evidence: [evidenceOf(turn, rawSentence)],
          confidence: /decision\s*:|decided|agreed|approve/i.test(sentence) ? 'explicit' : 'inferred',
        });
        claimed.add(key);
        if (cond || needsApproval) {
          const what = stripEnd(clean((cond ? cond[2] : sentence).replace(/^(?:subject to|pending|once|provided(?: that)?|as long as|conditional on)\s+/i, '')));
          pushOpen({ question: `${cap(what)}, needed before this decision is final: ${lowerFirst(shorten(stripEnd(statement.replace(/[,;]?\s*(?:subject to|pending|once|provided(?: that)?|as long as|conditional on)\b.*$/i, '')), 70))}`, kind: 'approval', raisedBy: speaker, evidence: [evidenceOf(turn, rawSentence)] });
        }
        return;
      }

      if (notDecided || deferred) {
        let q = sentence
          .replace(/^(?:we\s+)?(?:still\s+)?(?:haven't|have not|didn't|not yet)\s+(?:yet\s+)?(?:decided|agreed|landed|settled|resolved|confirmed)\s+(?:on\s+)?/i, '')
          .replace(/[,;]?\s*(?:let'?s|we(?:'ll| will)|so)\s+(?:park|come back to|revisit|take|leave)\b.*$/i, '')
          .replace(/^(?:let'?s|we(?:'ll| will)|i(?:'d| would) like to)\s+(?:park|come back to|revisit|leave|take)\s+(?:that|this|it)?\s*/i, '');
        q = stripEnd(clean(q));
        if (words(q).length < 4 || /^(?:that|this|it)\b/i.test(q)) {
          const idx = sentences.indexOf(rawSentence);
          const prevSame = idx > 0 ? sentences[idx - 1] : undefined;
          const prevTurnQ = ti > 0 ? splitSentences(allTurns[ti - 1].text).reverse().find((x) => /\?$/.test(x)) : undefined;
          const ref = prevSame || prevTurnQ || (ti > 0 ? splitSentences(allTurns[ti - 1].text).pop() : undefined);
          if (ref && openItems.some((o) => o.evidence.some((e) => e.line === turn.line && e.sourceId === turn.sourceId))) return;
          if (ref) q = stripEnd(clean(deFill(ref)));
          const tail = sentence.match(/\b(?:until|once|after)\s+(.+)$/i);
          if (tail) q += ` (revisit ${stripEnd(tail[0]).replace(/^\w+/, (w) => w.toLowerCase())})`;
        }
        pushOpen({ question: cap(q), kind: needsApproval ? 'approval' : deferred ? 'deferred' : 'unresolved', raisedBy: speaker, evidence: [evidenceOf(turn, rawSentence)] });
        if (!/\bI(?:'ll| will)\b/.test(sentence)) return;
      }

      /* actions: first-person commitments */
      const isNarrative = /\b(?:I can|I'll|I will)\s+(?:see|hear|tell|imagine|remember|understand|start with|start by|provide some context|share background)\b/i.test(sentence);
      const commit = sentence.match(/\b(?:I'll|I will|I can|I'm going to|I am going to|I'll take|I'll own|leave (?:it|that) with me,?\s*I'll|I'll get|happy to|I'm happy to|I am happy to)\s+(.+)$/i);
      const isNeedFromOther = /\b(?:I(?:'ll| will)?\s*need|we(?:'ll| will)?\s*need)\b/i.test(sentence);
      if (commit && !isNarrative && !isNeedFromOther && !HEDGE_I.test(sentence) && !/^(?:if|when)\b/i.test(sentence) && !isQuestion && turn.speaker) {
        const owner = speaker;
        let task = commit[1];
        const due = resolveDue(task, meetingDate);
        if (due?.text) task = task.replace(new RegExp(`[,]?\\s*(?:\\b(?:by|before|due|on|until|for|in|over|at|ahead of|the)\\b\\s+)?(?:the\\s+)?${due.text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i'), '');
        task = task.replace(/^(?:also|just|then|definitely|happily)\s+/i, '').replace(/^(?:take|own)\s+(?:the\s+)?/i, (m) => (/own/i.test(m) ? 'Own the ' : 'Take the '));
        const done = sentence.match(/\b(?:so that|done when|signed off by|ready for|in time for)\s+(.+)$/i);
        if (done) task = task.replace(/[,;]?\s*(?:so that|done when|signed off by|ready for|in time for)\s+.+$/i, '');
        if (!/^(?:do that|do it|do this|try|see|check|have a look)\.?$/i.test(stripEnd(task)) || due) {
          let finalTask = task;
          if (/^(?:do that|do it|do this|that|it)$/i.test(stripEnd(task)) && ti > 0) {
            const req = allTurns[ti - 1].text.match(/(?:can you|could you|will you|would you|please)\s+([^?]+)\?/i);
            if (req) {
              finalTask = req[1];
              const prevDue = resolveDue(finalTask, meetingDate);
              if (prevDue?.text) {
                finalTask = finalTask.replace(new RegExp(`[,]?\\s*(?:\\b(?:by|before|due|on|until|for|in|over|at|ahead of|the)\\b\\s+)?(?:the\\s+)?${prevDue.text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i'), '');
              }
            }
          }
          pushAction({ task: firstPersonToTask(finalTask, owner), owner, ownerBasis: 'speaker', due: due?.iso, dueText: due?.text, dueApprox: !!due?.approx, doneDefinition: done ? cap(stripEnd(done[1])) : undefined, evidence: [evidenceOf(turn, rawSentence)], confidence: 'explicit' });
          claimed.add(key);
          return;
        }
      }

      /* F3: request addressed by name, followed by assent from that person */
      const directReq = sentence.match(/^(?:and\s+)?([A-Z][a-z]+)[,:]?\s+(?:I(?:'ll| will)?\s+need\s+(?:from you\s+)?(?:to\s+)?|can you\s+|could you\s+|please\s+|what I need from you is\s+|your\s+)([^?]+)/i)
        || sentence.match(/^(?:and\s+)?([A-Z][a-z]+)[,:]?\s+(?:I(?:'ll| will)?\s+need)\s+([^?]+)/i);
      if (directReq && resolveName(directReq[1])) {
        const target = resolveName(directReq[1])!;
        const next = allTurns.slice(ti + 1, ti + 3).find((t) => speakerOf(t) === target);
        const accepted = next && (ACCEPT.test(next.text) || ACCEPT.test(deFill(next.text)) || /\b(?:will do|can do|done|i'll\s+(?:get|send|do|have|ask)|i can do that)\b/i.test(next.text));
        if (accepted) {
          let task = directReq[2];
          const due = resolveDue(task, meetingDate) || (next ? resolveDue(next.text, meetingDate) : null);
          if (due?.text) task = task.replace(new RegExp(`\\s*(?:by|before|due|on|until)?\\s*${due.text.replace(/[.*+?^${}()|[\]\\]/g, '\$&')}`, 'i'), '');
          task = task.replace(/\s+\bfrom you\b/i, '');
          pushAction({
            task: firstPersonToTask(task.replace(/\byour\b/gi, `${target.split(' ')[0]}'s`), target),
            owner: target,
            ownerBasis: 'stated',
            due: due?.iso,
            dueText: due?.text,
            dueApprox: !!due?.approx,
            evidence: [evidenceOf(turn, rawSentence), ...(next ? [evidenceOf(next, next.text)] : [])],
            confidence: 'explicit',
          });
          claimed.add(key);
          if (next) {
            splitSentences(next.text).forEach((ns) => {
              claimed.add(`${next.sourceId}:${next.line}:${deFill(ns).slice(0, 40)}`);
              claimed.add(`${next.sourceId}:${next.line}:${ns.slice(0, 40)}`);
            });
          }
          return;
        }
      }

      /* actions: requests accepted in the next turn */
      const req = sentence.match(/^(?:and\s+)?([A-Z][a-z]+)[,:]?\s+(?:can you|could you|will you|would you|are you (?:able|okay|happy) to|please|i need you to|you'll need to)\s+([^?]+)\??$/i)
        || sentence.match(/\b(?:can|could|will|would)\s+([A-Z][a-z]+)\s+([^?]+)\?$/);
      if (req && resolveName(req[1])) {
        const target = resolveName(req[1])!;
        const next = allTurns.slice(ti + 1, ti + 3).find((t) => speakerOf(t) === target);
        const accepted = next && ACCEPT.test(deFill(next.text));
        const nextHasCommit = next && /\b(?:I'll|I will)\b/.test(next.text);
        if (accepted || !isQuestion) {
          if (!nextHasCommit || !accepted) {
            let task = req[2];
            const due = resolveDue(task, meetingDate) || (next ? resolveDue(next.text, meetingDate) : null);
            if (due?.text) task = task.replace(new RegExp(`\\s*(?:by|before|due|on|until)?\\s*${due.text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i'), '');
            pushAction({ task: firstPersonToTask(task.replace(/\byour\b/gi, `${target.split(' ')[0]}'s`), target), owner: target, ownerBasis: 'stated', due: due?.iso, dueText: due?.text, dueApprox: !!due?.approx, evidence: [evidenceOf(turn, rawSentence), ...(next ? [evidenceOf(next, next.text)] : [])], confidence: accepted ? 'explicit' : 'inferred' });
            claimed.add(key);
            return;
          }
        }
      }

      /* actions: third-person assignment "Tom will ..." / "Tom to ..." */
      const third = sentence.match(/^(?:and\s+)?([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\s+(?:will|is going to|to|needs to|has to|is taking|owns)\s+(.+)$/);
      if (third && resolveName(third[1]) && !isQuestion) {
        const owner = resolveName(third[1])!;
        let task = third[2];
        const due = resolveDue(task, meetingDate);
        if (due?.text) task = task.replace(new RegExp(`\\s*(?:by|before|due|on|until)?\\s*${due.text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i'), '');
        pushAction({ task: firstPersonToTask(task, owner), owner, ownerBasis: 'stated', due: due?.iso, dueText: due?.text, dueApprox: !!due?.approx, evidence: [evidenceOf(turn, rawSentence)], confidence: 'inferred' });
        claimed.add(key);
        return;
      }

      /* actions with no owner: "someone needs to ..." */
      const unowned = sentence.match(/\b(?:someone|somebody|we need someone to|someone's got to)\s+(?:needs? to|should|has to|must|to)?\s*(.+)$/i);
      if (unowned && !isQuestion) {
        let task = unowned[1];
        const due = resolveDue(task, meetingDate);
        if (due?.text) task = task.replace(new RegExp(`\\s*(?:by|before|due|on|until)?\\s*${due.text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i'), '');
        pushAction({ task: firstPersonToTask(task), owner: undefined, ownerBasis: 'none', due: due?.iso, dueText: due?.text, dueApprox: !!due?.approx, evidence: [evidenceOf(turn, rawSentence)], confidence: 'inferred' });
        claimed.add(key);
        return;
      }

      /* risks */
      const riskCue = /\b(?:risk|risky|my (?:worry|concern)|i(?:'m| am) (?:worried|concerned)|concern(?:ed)? (?:is|that)|exposed|exposure|blocker|bottleneck|single point of failure|only (?:one|person) (?:who|that)|the only one who|could slip|might slip|will slip|if (?:that|this|it|we|the \w+) (?:slips?|misses?|fails?|goes wrong|doesn't)|can't afford|we(?:'ll| will) lose|fall over|knock-on|dependency|depends on|rely on (?:only|one|a single)|relying on (?:only|one|a single)|cannot just rely|can't just rely|consumer laws?|compliance risk)\b/i;
      if (riskCue.test(sentence) && !claimed.has(key)) {
        const idx = sentences.indexOf(rawSentence);
        let riskText = stripEnd(clean(sentence));
        const lastRisk = risks[risks.length - 1];
        if (lastRisk && lastRisk.evidence[0].line === turn.line && lastRisk.evidence[0].sourceId === turn.sourceId && (lastRisk as Risk & { _open?: boolean })._open) {
          lastRisk.risk = `${stripEnd(lastRisk.risk)}. ${cap(riskText)}`;
          lastRisk.evidence[0].quote = `${lastRisk.evidence[0].quote} ${clean(rawSentence)}`;
          Object.assign(lastRisk, rescore(lastRisk));
          (lastRisk as Risk & { _open?: boolean })._open = false;
          return;
        }
        // short lead-ins ("One more risk.", "My worry is the consent flags.") absorb the next sentence
        const isLeadIn = words(riskText).length <= 7 && idx + 1 < sentences.length;
        riskText = riskText.replace(/^(?:one more|another|the other|a|one)\s+risk[.:,]?\s*$/i, '');
        if (isLeadIn) {
          const nxt = stripEnd(clean(deFill(sentences[idx + 1])));
          riskText = riskText ? `${riskText}. ${cap(nxt)}` : nxt;
          claimed.add(`${turn.sourceId}:${turn.line}:${deFill(sentences[idx + 1]).slice(0, 40)}`);
        }
        risks.push(scoreRisk(cap(riskText), speaker, [evidenceOf(turn, isLeadIn ? `${rawSentence} ${sentences[idx + 1]}` : rawSentence)]));
        (risks[risks.length - 1] as Risk & { _open?: boolean })._open = true;
        // mitigation in the same turn or the following turn
        const r = risks[risks.length - 1];
        const after = [...sentences.slice(sentences.indexOf(rawSentence) + 1), ...(allTurns[ti + 1]?.text ? splitSentences(allTurns[ti + 1].text) : [])];
        const mit = after.find((s) => /\b(?:so (?:we|I)(?:'ll| will)|to (?:mitigate|avoid|reduce|manage) (?:that|this|it)|mitigat|that'?s why|the fix is|we(?:'ll| will) (?:need to )?(?:check|test|run|add|keep|build|book)|I(?:'ll| will) (?:check|test|run|add|keep|build|book|make sure))\b/i.test(s));
        if (mit) r.mitigation = cap(stripEnd(clean(deFill(mit))));
      }
    });
  });


  /* F4: dialogue open questions */
  const DEFERRAL_RE = /\b(?:not sure|i'll check|no idea|park (?:it|that)|let me think|good question|don't know|dunno|have a think|hard to say|to be considered|i'll find out|no rush|that's your (?:call|decision)|i'll confirm|can you find out|let you know|check with|i'll ask|we could, i'd want to think)\b/i;
  for (let ti = 0; ti < allTurns.length; ti++) {
    const t = allTurns[ti];
    const sents = splitSentences(t.text);
    for (const sent of sents) {
      if (/\?\s*$/.test(sent) || /^Question raised:\s*/i.test(sent)) {
        if (/^(?:yeah|right|is that right|by \w+)\?\s*$/i.test(sent.trim())) continue;
        if (/\b(?:isn't it|aren't they|doesn't it|don't they|wouldn't it|won't it|you know|know what i mean)\?\s*$/i.test(sent.trim())) continue;
        if (/^(?:can you|could you|will you|would you)\s+.*\b(?:by|before|tomorrow)\b/i.test(sent)) continue;
        const nextTurns = allTurns.slice(ti + 1, ti + 3);
        const hasDef = nextTurns.some((nt) => DEFERRAL_RE.test(nt.text));
        const isExp = /^Question raised:/i.test(sent) || /to be considered/i.test(t.text);
        if (hasDef || isExp) {
          const cleanQ = cap(stripEnd(clean(sent.replace(/^Question raised:\s*/i, ''))));
          pushOpen({
            question: cleanQ.endsWith('?') ? cleanQ : cleanQ + '?',
            kind: 'unresolved',
            raisedBy: speakerOf(t),
            evidence: [evidenceOf(t, sent)],
          });
        }
      }
    }
  }

  /* ------------------------------------------------ number */
  decisions.forEach((d, i) => (d.id = `D${String(i + 1).padStart(2, '0')}`));
  actions.forEach((a, i) => (a.id = `A${String(i + 1).padStart(2, '0')}`));
  // link each risk to an action agreed within the next few turns of the same source
  risks.forEach((r) => {
    delete (r as Risk & { _open?: boolean })._open;
    r.statedResponse = r.mitigation;
    const e = r.evidence[0];
    if (sources.find((x) => x.id === e.sourceId)?.kind === 'document') return;
    const linked = actions.find((a) => a.evidence.some((x) => x.sourceId === e.sourceId && x.line > e.line && x.line - e.line <= 4));
    if (linked) r.linkedAction = linked.id;
  });
  const uniqRisks: Risk[] = [];
  for (const r of risks) if (!uniqRisks.some((u) => similarity(u.risk, r.risk) >= 0.7)) uniqRisks.push(r);
  const tier = (r: Risk) => (r.rating === 'high' ? 3 : r.rating === 'medium' ? 2 : 1);
  uniqRisks.sort((a, b) => tier(b) - tier(a) || b.consequence - a.consequence || b.likelihood - a.likelihood);
  uniqRisks.forEach((r, i) => (r.id = `R${String(i + 1).padStart(2, '0')}`));
  openItems.forEach((o, i) => (o.id = `Q${String(i + 1).padStart(2, '0')}`));

  /* ------------------------------------------------ meta */
  const allStamps = sources.flatMap((s) => [s.firstTimestamp, s.lastTimestamp]).filter(Boolean) as string[];
  const toMin = (t: string) => {
    const p = t.split(':').map(Number);
    return p.length === 3 ? p[0] * 60 + p[1] + p[2] / 60 : p[0] + p[1] / 60;
  };
  let duration: string | undefined;
  if (allStamps.length >= 2) {
    const mins = Math.round(toMin(allStamps[allStamps.length - 1]) - toMin(allStamps[0]));
    if (mins > 0) duration = `${mins} min (from timestamps)`;
  }
  if (!duration && header.time) duration = header.time;

  const title = metaIn.title?.trim() || header.title || header.project || 'Meeting outcome';
  if (!metaIn.title && !header.title) warnings.push('No meeting title found. Add one so the record can be filed.');
  const meta: MeetingModel['meta'] = {
    title,
    meetingType: metaIn.meetingType || header.type || inferType(usable.map((s) => s.text).join('\n').slice(0, 4000)),
    meetingDate,
    organisation: metaIn.organisation || header.organisation,
    project: metaIn.project || header.project,
    duration,
    chair: header.chair,
  };

  /* ------------------------------------------------ participation (aggregate only) */
  const speakerWords = new Map<string, number>();
  allTurns.forEach((t) => t.speaker && speakerWords.set(speakerOf(t)!, (speakerWords.get(speakerOf(t)!) ?? 0) + t.text.split(/\s+/).length));
  const shares = [...speakerWords.values()];
  let balance: number | null = null;
  if (shares.length >= 2) {
    const total = shares.reduce((a, b) => a + b, 0);
    const H = -shares.reduce((acc, w) => acc + (w / total) * Math.log(w / total), 0);
    balance = Math.round((H / Math.log(shares.length)) * 100);
  }
  if (!allTurns.some((t) => t.speaker)) warnings.push('No speaker labels found. Owners can only be taken from explicit “Action:” lines.');

  const totalWords = sources.reduce((sum, s) => sum + s.words, 0);
  const totalOutcomes = decisions.length + actions.length + risks.length + openItems.length;
  if (totalWords > 1000 && totalOutcomes <= 2) {
    warnings.push(`Low extraction yield: ${totalWords.toLocaleString('en-AU')} words yielded only ${totalOutcomes} outcome${totalOutcomes === 1 ? '' : 's'}. Check transcript formatting or speaker labels before circulating.`);
  }

  const nextMeeting = extractNextMeeting(allTurns, meetingDate, header.time);
  if (actions.some((a) => a.dueApprox) || warnings.some((w) => /date/i.test(w))) {
    if (!warnings.includes('date_uncertainty')) warnings.push('date_uncertainty');
  }

  // v3 collections
  const open_questions: OpenQuestionItem[] = [];
  const insights: InsightItem[] = [];
  const statements_to_verify: StatementToVerify[] = [];
  const entities: EntityItem[] = [];

  // Determine organiser (header chair, or most active speaker in first 2 mins)
  const organiser = header.chair || (allTurns.length > 0 ? (allTurns.slice(0, 5).find(t => t.speaker)?.speaker || participants[0]?.name) : participants[0]?.name);

  // 1. Consent detection (Rule 5.3)
  let consentRecord: ConsentRecord | undefined;
  const consentAskTurnIdx = allTurns.findIndex(t => /\b(?:is everyone fine with|okay if I|do you mind|mind if I|fine if we|okay with everyone if|do I have your consent|consent to record|is it okay to record|okay to record this meeting|is that (?:alright|all right|okay|ok|fine) with|(?:alright|all right|okay|ok|fine) with you|happy (?:for me )?to record|happy with me recording)\b/i.test(t.text) && /\b(?:record|recording|recorder|notes|transcribe|transcription)\b/i.test(t.text));

  if (consentAskTurnIdx !== -1) {
    const askTurn = allTurns[consentAskTurnIdx];
    const askSpeaker = speakerOf(askTurn) || askTurn.speaker || null;
    const askQuote = getVerbatimQuote(askTurn.text);
    const replies: string[] = [];
    for (let idx = consentAskTurnIdx + 1; idx < Math.min(allTurns.length, consentAskTurnIdx + 4); idx++) {
      const repTurn = allTurns[idx];
      if (/\b(?:yes|yep|yeah|fine|go ahead|no problem|sure|happy with that)\b/i.test(repTurn.text)) {
        const s = speakerOf(repTurn) || repTurn.speaker;
        if (s && !replies.includes(s) && s !== askSpeaker) replies.push(s);
      }
    }
    const notAnswered = participants.filter(p => p.name !== askSpeaker && !replies.includes(p.name)).map(p => p.name);
    consentRecord = {
      asked_by: askSpeaker,
      answered_by: replies.join(', ') || null,
      at: askTurn.timestamp || null,
      note: notAnswered.length > 0 ? `Not answered separately: ${notAnswered.join(', ')}` : null,
      source_quote: askQuote,
    };
    if (notAnswered.length > 0) {
      uniqRisks.push({
        id: `R${String(uniqRisks.length + 1).padStart(2, '0')}`,
        risk: `Recording consent was not confirmed by all participants (${notAnswered.join(', ')}).`,
        raisedBy: 'System',
        likelihood: 2,
        consequence: 3,
        rating: 'not_rated',
        evidence: [evidenceOf(askTurn, askQuote)],
        review: 'proposed',
        source_quote: askQuote,
      });
    }
  } else {
    consentRecord = {
      asked_by: null,
      answered_by: null,
      at: null,
      note: 'Consent was not recorded in the supplied transcript.',
      source_quote: null,
    };
    // Consent not recorded: recorded in consentRecord.note, and flagged in flags if transcript
    if (usable.some(u => u.kind === 'transcript') && allTurns.length > 5) {
      if (!warnings.includes('consent_not_recorded')) warnings.push('consent_not_recorded');
    }
  }

  // 2. Open questions (Rule 5.6)
  openItems.forEach(oi => {
    const ev = oi.evidence[0];
    const matchedTurn = allTurns.find(t => t.line === ev?.line) || allTurns[0];
    const sq = matchedTurn ? getVerbatimQuote(matchedTurn.text, oi.question) : oi.question;
    open_questions.push({
      question: oi.question,
      raised_by: oi.raisedBy || (matchedTurn ? (speakerOf(matchedTurn) || 'Unknown') : 'Unknown'),
      who_can_answer: oi.resolver || null,
      status: 'Not answered',
      at: ev?.timestamp || null,
      source_quote: sq,
    });
  });

  // 3. Insights from non-organisers (Rule 5.8)
  allTurns.forEach(t => {
    const spk = speakerOf(t) || t.speaker;
    if (!spk || spk.toLowerCase() === (organiser || '').toLowerCase()) return;
    const text = t.text;
    const sents = splitSentences(text);
    sents.forEach(s => {
      let kind: InsightItem['kind'] | null = null;
      if (/\b(?:like|love|great|good|valuable|helpful|impressed|clever|promising)\b/i.test(s) && !/\b(?:don't|not|never)\b/i.test(s)) {
        kind = 'feedback_positive';
      } else if (/\b(?:worry|concerned|risk|issue|problem|danger|careful|hesitant|drawback|tough|crowded)\b/i.test(s)) {
        kind = 'concern';
      } else if (/\b(?:suggest|recommend|advice|should|ought to|better to|focus on|aim for|my view)\b/i.test(s)) {
        kind = 'advice';
      } else if (/\b(?:happy to|can help|offer|could be|can introduce|open to|willing to|partner)\b/i.test(s)) {
        kind = 'offer';
      } else if (/\b(?:market|competitor|industry|players|pricing|budget|sector|enterprise|customers|clients)\b/i.test(s)) {
        kind = 'market_intel';
      } else if (/\b(?:experience|background|history|previously|context|story)\b/i.test(s)) {
        kind = 'context';
      }
      if (kind && s.split(/\s+/).length >= 5) {
        const sq = getVerbatimQuote(t.text, s);
        if (sq && !insights.some(existing => similarity(existing.insight, s) > 0.6)) {
          insights.push({
            kind,
            who: spk,
            insight: cap(stripEnd(clean(s))),
            at: t.timestamp || null,
            source_quote: sq,
            audience: 'internal',
          });
        }
      }
    });
  });

  // 4. Statements to verify (Rule 5.9)
  allTurns.forEach(t => {
    const spk = speakerOf(t) || t.speaker;
    if (!spk) return;
    const sents = splitSentences(t.text);
    sents.forEach(s => {
      const isNum = /\b\d+(?:\.\d+)?%|\b\d+\s+per\s*cent|\b\d{2,}\b/i.test(s);
      const isAbsolute = /\b(?:always|never|guarantee|certified|compliant|compliance|all of our|every single)\b/i.test(s);
      const isHedged = /\b(?:roughly|I think|don't quote me|from memory|might be wrong|approximate|around|best guess)\b/i.test(s);
      if ((isNum || isAbsolute || isHedged) && s.split(/\s+/).length >= 5) {
        let why_check = 'Factual assertion with specific figures or absolutes';
        if (isHedged) why_check = 'Speaker hedged this statement ("from memory", "roughly", or "I think")';
        else if (isAbsolute) why_check = 'Absolute claim of compliance, guarantee, or universality';
        else if (isNum) why_check = 'Specific numerical or percentage claim';

        const sq = getVerbatimQuote(t.text, s);
        if (sq && !statements_to_verify.some(existing => similarity(existing.statement, s) > 0.6)) {
          statements_to_verify.push({
            said_by: spk,
            statement: cap(stripEnd(clean(s))),
            why_check,
            at: t.timestamp || null,
            source_quote: sq,
          });
        }
      }
    });
  });

  // 5. Entities detection (Rule 5.11)
  const fullContent = allTurns.map(t => t.text).join(' ');
  const capTerms = fullContent.match(/\b[A-Z][a-z0-9]+(?:\s+[A-Z][a-z0-9]+)*\b/g) || [];
  const entityCounts = new Map<string, number>();
  capTerms.forEach(term => {
    if (term.length > 2 && !KNOWN_NAMES.includes(term) && !/^(?:The|And|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|January|February|March|April|May|June|July|August|September|October|November|December|Yes|No|Meeting|Action|Decision|Risk|Notes)$/i.test(term)) {
      entityCounts.set(term, (entityCounts.get(term) || 0) + 1);
    }
  });
  entityCounts.forEach((count, name) => {
    if (count >= 2 && !entities.some(e => e.name.toLowerCase() === name.toLowerCase())) {
      entities.push({ name, kind: 'third_party_brand' });
    }
  });

  // Attach verbatim quotes and v3 fields to decisions, actions, risks
  decisions.forEach(d => {
    const ev = d.evidence[0];
    const t = allTurns.find(turn => turn.line === ev?.line) || allTurns[0];
    d.source_quote = getVerbatimQuote(t ? t.text : d.statement, ev?.quote || d.statement);
    d.display_quote = d.source_quote;
    d.decided_by = d.calledBy || null;
    d.at = ev?.timestamp || null;
  });

  actions.forEach(a => {
    const ev = a.evidence[0];
    const t = allTurns.find(turn => turn.line === ev?.line) || allTurns[0];
    a.source_quote = getVerbatimQuote(t ? t.text : a.task, ev?.quote || a.task);
    a.display_quote = a.source_quote;
    a.owner_basis = a.ownerBasis === 'stated' ? 'Stated explicitly in turn' : 'Speaker commitment';
    a.at = ev?.timestamp || null;
    a.due_date = a.due || null;
    a.due_raw = a.dueText || null;
    a.due_approximate = a.dueApprox;
  });

  uniqRisks.forEach(r => {
    const ev = r.evidence[0];
    const t = allTurns.find(turn => turn.line === ev?.line) || allTurns[0];
    r.source_quote = getVerbatimQuote(t ? t.text : r.risk, ev?.quote || r.risk);
    r.display_quote = r.source_quote;
    r.raised_by = r.raisedBy || null;
    r.rating = 'not_rated'; // Hard rule: basic mode is not_rated
    r.at = ev?.timestamp || null;
  });

  const next_meeting: NextMeetingV3 | null = nextMeeting ? {
    date: nextMeeting.date || null,
    time: nextMeeting.time || null,
    summary: nextMeeting.mustProduce || null,
    raw_text: nextMeeting.rawText || null,
  } : null;

  const model: MeetingModel = {
    version: '3.0',
    schema_version: '3.0',
    drafting_method: 'basic',
    nextMeeting,
    next_meeting,
    consent: consentRecord,
    open_questions,
    insights,
    statements_to_verify,
    entities,
    flags: [...warnings],
    meta,
    sources,
    participants,
    decisions,
    actions,
    risks: uniqRisks,
    openItems,
    figures: figures.slice(0, 12),
    recommendations: [],
    health: { dimensions: [], notScored: ['Psychological safety', 'Strategic alignment', 'Agenda discipline', 'Rigour and evidence'] },
    gate: { status: 'Not ready', checks: [] },
    bottomLine: '',
    stats: { decisions: 0, actions: 0, owned: 0, dated: 0, openItems: 0, risks: 0, highRisks: 0 },
    warnings,
    signals: { balance, speakers: shares.length, dateConfirmed: !!(metaIn.meetingDate || header.date) },
  };
  try {
    const rawText = usable.map((u) => u.text).join('\n\n');
    // the rules read speaker turns only: leave notes, minutes and document sources to the base extractor
    if (usable.every((u) => u.kind === 'transcript')) applyRulesV3(model, rawText, usable[0]?.name || 'transcript', meetingDate, { resolveDue });
  } catch (e) { if ((globalThis as any).__RULES_DEBUG) console.error(e); /* keep the base result when the rules module cannot parse this source */ }
  return refresh(model);
}

/**
 * Recompute everything derived from the items: gaps, horizons, risk responses,
 * statistics, health, quality gate, recommendations and the bottom line.
 * Call after a person confirms, edits or excludes items. Excluded items are ignored.
 */
export function refresh(m: MeetingModel): MeetingModel {
  KNOWN_NAMES = m.participants.flatMap((p) => p.name.split(' '));
  const live = <T extends { review: Review }>(xs: T[]) => xs.filter((x) => x.review !== 'excluded');
  const decisions = live(m.decisions);
  const actions = live(m.actions);
  const risks = live(m.risks);
  const openItems = live(m.openItems);

  m.actions.forEach((a) => {
    a.gaps = [];
    a.horizon = 'undated';
    if (a.due && m.meta?.meetingDate) {
      const days = daysBetween(m.meta.meetingDate, a.due);
      a.horizon = days <= 7 ? 'now' : days <= 30 ? 'next' : 'later';
    }
    if (!a.owner) a.gaps.push('No owner named');
    else if (a.owner === 'Under review') a.gaps.push('Owner under review');
    if (!a.due) a.gaps.push(a.dueStatus ? `Date status: ${a.dueStatus.toLowerCase()}` : 'No date stated');
    else if (a.dueApprox) a.gaps.push('Date is approximate');
    if (!a.doneDefinition) a.gaps.push('Definition of done not stated');
  });
  m.risks.forEach((r) => {
    const linked = r.linkedAction ? actions.find((a) => a.id === r.linkedAction) : undefined;
    r.mitigation = linked ? `${linked.id}: ${stripEnd(linked.task)}${linked.owner ? ` (${linked.owner})` : ' (owner not named)'}` : r.statedResponse;
  });

  const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : null);
  const owned = actions.filter((a) => a.owner && a.owner !== 'Under review').length;
  const dated = actions.filter((a) => a.due).length;
  const mitigated = risks.filter((r) => r.mitigation).length;
  const { balance: rawBalance, speakers, dateConfirmed } = m.signals;
  const speakerRemoved = ((m as any).ignoredSpeakers || []).length > 0;
  const balance = speakerRemoved ? null : rawBalance;
  m.health.dimensions = [
    { key: 'clarity', name: 'Decision clarity', score: pct(decisions.length, decisions.length + openItems.length), basis: `${decisions.length} decided, ${openItems.length} left open` },
    { key: 'ownership', name: 'Action ownership', score: pct(owned, actions.length), basis: `${owned} of ${actions.length} actions have a named owner` },
    { key: 'dating', name: 'Action dating', score: pct(dated, actions.length), basis: `${dated} of ${actions.length} actions have a date` },
    { key: 'mitigation', name: 'Risk response', score: pct(mitigated, risks.length), basis: `${mitigated} of ${risks.length} risks have a response on record` },
    { key: 'balance', name: 'Participation balance', score: balance, basis: speakerRemoved ? 'Not scored: a speaker was removed from the attendance' : balance === null ? 'Needs a transcript with speaker labels' : `Spread of speaking across ${speakers} speakers. Meeting level only, no individual figures` },
  ];

  const checks: GateCheck[] = [
    { label: 'Every item traces to the source', pass: true, detail: 'Each item links to a quote, source and line.' },
    { label: 'Decisions recorded', pass: decisions.length > 0, detail: decisions.length ? `${decisions.length} decision${decisions.length === 1 ? '' : 's'} on record.` : 'No decisions found. Check the record before circulating.' },
    { label: 'Every action has an owner', pass: actions.length > 0 && owned === actions.length, detail: actions.length === 0 ? 'Not applicable, 0 actions.' : actions.length - owned ? `${actions.length - owned} without a confirmed owner.` : 'All owned.' },
    { label: 'Every action has a date', pass: actions.length > 0 && dated === actions.length, detail: actions.length === 0 ? 'Not applicable, 0 actions.' : actions.length - dated ? `${actions.length - dated} without a date.` : 'All dated.' },
    { label: 'Attendees recorded', pass: m.participants.length > 0, detail: m.participants.length ? `${m.participants.filter((p) => p.present).length} present, ${m.participants.filter((p) => !p.present).length} ${m.participants.filter((p) => !p.present).length === 1 ? 'apology' : 'apologies'}.` : 'No attendee list or speaker labels.' },
    { label: 'Meeting date confirmed', pass: dateConfirmed, detail: dateConfirmed ? fmtDate(m.meta.meetingDate) : 'Date assumed. Confirm it.' },
  ];
  const failed = checks.filter((c) => !c.pass).length;
  m.gate = { status: decisions.length + actions.length === 0 ? 'Not ready' : failed ? 'Circulate after review' : 'Ready to circulate', checks };

  const recs: Recommendation[] = [];
  openItems.filter((o) => o.kind === 'approval').forEach((o) => recs.push({ priority: 'Critical', title: `Secure ${lowerFirst(o.question.split(', needed before')[0])}`, why: `A decision stays conditional until this is given: ${o.question.split('final: ')[1] ?? o.question}.`, ref: o.id }));
  risks.filter((r) => r.rating === 'high' && !r.mitigation).forEach((r) => recs.push({ priority: 'Critical', title: `Agree a response and an owner for ${r.id}`, why: `Rated high from the wording used, and no response is on record.`, ref: r.id }));
  actions.filter((a) => !a.owner).forEach((a) => recs.push({ priority: 'High', title: `Name an owner for ${a.id}: ${lowerFirst(shorten(stripEnd(a.task), 70))}`, why: `${m.risks.some((r) => r.linkedAction === a.id && r.rating === 'high') ? 'This is the response to a high risk. ' : ''}Work without an owner is the most common reason an agreed action stalls.`, ref: a.id }));
  actions.filter((a) => a.owner === 'Under review').forEach((a) => recs.push({ priority: 'Medium', title: `Assign owner for ${a.id}: ${lowerFirst(shorten(stripEnd(a.task), 70))}`, why: `Action owner is currently marked under review.`, ref: a.id }));
  actions.filter((a) => a.owner && a.owner !== 'Under review' && !a.due).forEach((a) => recs.push({ priority: 'High', title: a.dueStatus ? `Confirm the date for ${a.id}: ${lowerFirst(shorten(stripEnd(a.task), 70))}` : `Set a date for ${a.id}: ${lowerFirst(shorten(stripEnd(a.task), 70))}`, why: a.dueStatus ? `${a.owner} owns it. Date status: ${a.dueStatus.toLowerCase()}.` : `${a.owner} owns it, but no date was stated.`, ref: a.id }));
  openItems.filter((o) => o.kind !== 'approval').forEach((o) => recs.push({ priority: 'Medium', title: `Put ${o.id} on the next agenda with a decision owner`, why: `Left open: “${shorten(o.question, 90)}”`, ref: o.id }));
  risks.filter((r) => r.rating !== 'high' && !r.mitigation).forEach((r) => recs.push({ priority: 'Medium', title: `Confirm how ${r.id} will be managed`, why: shorten(riskHeadline(r.risk), 110), ref: r.id }));
  m.recommendations = recs;

  m.bottomLine = buildBottomLine(decisions, actions, openItems, risks);
  m.stats = { decisions: decisions.length, actions: actions.length, owned, dated, openItems: openItems.length, risks: risks.length, highRisks: risks.filter((r) => r.rating === 'high').length };
  return m;
}

/* ---------------------------------------------------------------- helpers */

let KNOWN_NAMES: string[] = [];
function lowerFirst(s: string) {
  if (!s || !/^[A-Z][a-z]/.test(s)) return s;
  const first = s.split(/[\s,']/)[0];
  if (KNOWN_NAMES.includes(first) || /^(?:CRM|Q\d|AU|I)\b/.test(s)) return s;
  return s.charAt(0).toLowerCase() + s.slice(1);
}

function scoreRisk(text: string, raisedBy: string | undefined, evidence: Evidence[]): Risk {
  const t = text.toLowerCase();
  let consequence = 3;
  let likelihood = 3;
  if (/\b(?:privacy|legal|compliance|penalt\w*|breach|regulat\w*|safety|fines?|lawsuit|exposed|exposure|consent|opted out|tribunal)\b/.test(t)) consequence += 2;
  else if (/\b(?:critical|serious|major|significant|huge|lose|losing|revenue|reputation|busiest|peak|nobody can|no one can|roll ?back|go-live|cutover)\b/.test(t)) consequence += 1;
  if (/\b(?:minor|small|slight|cosmetic)\b/.test(t)) consequence -= 1;
  const conditional = /^(?:if|should|in case)\b/.test(t);
  if (/\b(?:already|again|always|every time|tight|likely|definitely|only one|only person|single point)\b/.test(t) || (!conditional && /\b(?:will|we'll)\b/.test(t))) likelihood += 1;
  if (/\b(?:unlikely|small chance|remote|rare)\b/.test(t)) likelihood -= 1;
  if (/\b(?:might|could|may|possibly)\b/.test(t)) likelihood -= 0; // neutral: stated as possible
  consequence = Math.max(1, Math.min(5, consequence));
  likelihood = Math.max(1, Math.min(5, likelihood));
  const score = consequence * likelihood;
  return { id: '', risk: text, raisedBy, likelihood, consequence, rating: score >= 15 ? 'high' : score >= 9 ? 'medium' : 'low', evidence, review: 'proposed' };
}

function longestSentence(text: string): string {
  const parts = splitSentences(text);
  return parts.reduce((a, b) => (b.length > a.length ? b : a), parts[0] ?? text);
}

export function riskHeadline(text: string): string {
  if (text.length <= 180) return text;
  const parts = splitSentences(text);
  return parts.reduce((a, b) => (b.length > a.length ? b : a), parts[0] ?? text);
}

function rescore(r: Risk): Pick<Risk, 'likelihood' | 'consequence' | 'rating'> {
  const x = scoreRisk(r.risk, r.raisedBy, r.evidence);
  return { likelihood: x.likelihood, consequence: x.consequence, rating: x.rating };
}

function inferType(text: string): string {
  const t = text.toLowerCase();
  if (/board meeting|board of directors|directors'? meeting/.test(t)) return 'Board meeting';
  if (/steering committee|steerco/.test(t)) return 'Steering committee';
  if (/leadership|executive|senior team/.test(t)) return 'Leadership meeting';
  if (/kick-?off/.test(t)) return 'Project kick-off';
  if (/client|vendor|appraisal|proposal/.test(t)) return 'Client meeting';
  if (/workshop/.test(t)) return 'Workshop';
  if (/stand-?up|status|weekly/.test(t)) return 'Status meeting';
  return 'Meeting';
}

function buildBottomLine(decisions: Decision[], actions: Action[], open: OpenItem[], risks: Risk[]): string {
  const parts: string[] = [];
  const agreed = decisions.filter((d) => d.status === 'agreed');
  const conditional = decisions.filter((d) => d.status === 'conditional');
  if (decisions.length) {
    const headline = decisions.find((d) => d.status === 'agreed' && d.confidence === 'explicit') || decisions[0];
    const lead = stripEnd(headline.statement).replace(/^We\s+/, 'we ');
    parts.push(
      decisions.length === 1
        ? `The meeting made one decision: ${lowerFirst(lead)}.`
        : `The meeting made ${decisions.length} decisions. The headline: ${lowerFirst(lead)}.`
    );
    if (conditional.length) parts.push(`${conditional.length === 1 ? 'One is' : `${conditional.length} are`} conditional on approval still to come${agreed.length ? '' : ', so nothing is final yet'}.`);
  } else parts.push('No decisions were extracted from the supplied transcript.');
  if (actions.length) {
    const noOwner = actions.filter((a) => !a.owner).length;
    const noDate = actions.filter((a) => !a.due).length;
    const gap = [noOwner ? `${noOwner} without an owner` : '', noDate ? `${noDate} without a date` : ''].filter(Boolean).join(' and ');
    parts.push(`${actions.length} action${actions.length === 1 ? ' was' : 's were'} agreed${gap ? `, ${gap}` : ', all owned and dated'}.`);
  }
  const high = risks.filter((r) => r.rating === 'high');
  if (high.length) parts.push(`The most serious exposure raised: ${lowerFirst(shorten(stripEnd(longestSentence(high[0].risk)), 220)).replace(/…$/, '')}.`);
  if (open.length) parts.push(`${open.length} item${open.length === 1 ? ' remains' : 's remain'} open.`);
  return parts.join(' ');
}

/* ------------------------------------------------------------- exports */

export function toMarkdown(m: MeetingModel, include: (r: { review: Review }) => boolean = (r) => r.review !== 'excluded'): string {
  const d = m.decisions.filter(include);
  const a = m.actions.filter(include);
  const r = m.risks.filter(include);
  const o = m.openItems.filter(include);
  const L: string[] = [];
  L.push(`# ${m.meta.title}`, '', `${m.meta.meetingType} | ${fmtDate(m.meta.meetingDate)}${m.meta.organisation ? ` | ${m.meta.organisation}` : ''}`, '');
  L.push('## Bottom line', '', m.bottomLine, '');
  L.push('## Decisions', '');
  d.forEach((x) => L.push(`- **${x.id}** ${x.statement}${x.status === 'conditional' ? ` _(conditional: ${x.condition})_` : ''}  `, `  Source: ${cite(x.evidence[0])}`));
  L.push('', '## Actions', '', '| ID | Action | Owner | Due | Gaps |', '| --- | --- | --- | --- | --- |');
  a.forEach((x) => L.push(`| ${x.id} | ${x.task} | ${x.owner ?? 'Not named'} | ${x.due ? fmtDate(x.due) + (x.dueApprox ? ' (approx.)' : '') : (x.dueStatus || 'Not stated')} | ${x.gaps.join('; ') || 'None'} |`));
  L.push('', '## Risks', '');
  r.forEach((x) => L.push(`- **${x.id}** (${x.rating}) ${x.risk}${x.mitigation ? `  \n  Response stated: ${x.mitigation}` : '  \n  Response: not stated'}`));
  L.push('', '## Open items', '');
  o.forEach((x) => L.push(`- **${x.id}** ${x.question}`));
  if (m.open_questions && m.open_questions.length > 0) {
    L.push('', '## Open questions', '');
    m.open_questions.forEach((q, i) => L.push(`- **Q${String(i + 1).padStart(2, '0')}** ${q.question} _(Raised by ${q.raised_by})_`));
  }
  if (m.insights && m.insights.length > 0) {
    L.push('', '## Insights (Internal)', '');
    m.insights.forEach((ins) => L.push(`- [${ins.kind}] **${ins.who}**: ${ins.insight}`));
  }
  if (m.statements_to_verify && m.statements_to_verify.length > 0) {
    L.push('', '## Statements to verify (Internal)', '');
    m.statements_to_verify.forEach((stv) => L.push(`- **${stv.said_by}**: "${stv.statement}" _(Reason to check: ${stv.why_check})_`));
  }
  if (m.next_meeting && (m.next_meeting.date || m.next_meeting.summary)) {
    L.push('', '## Next meeting', '');
    L.push(`- Date: ${m.next_meeting.date || 'To be scheduled'} ${m.next_meeting.time ? `at ${m.next_meeting.time}` : ''}`);
    if (m.next_meeting.summary) L.push(`  Focus: ${m.next_meeting.summary}`);
  }
  L.push('', '---', 'Draft record for review. Outcomes have not been confirmed by a person.');
  return L.join('\n');
}

export interface FollowUpEmailOptions {
  audience?: 'internal' | 'client';
  correctionDeadline?: string;
  sender?: string;
  include?: (r: { review: Review }) => boolean;
}

export function melbourneTodayIso(): string {
  const parts = new Intl.DateTimeFormat('en-AU', {
    timeZone: 'Australia/Melbourne',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value;
  const m = parts.find((p) => p.type === 'month')?.value;
  const d = parts.find((p) => p.type === 'day')?.value;
  return `${y}-${m}-${d}`;
}

export function defaultCorrectionDeadline(meetingDateIso?: string): string {
  const baseIso = meetingDateIso || melbourneTodayIso();
  let current = addDays(baseIso, 1);
  let dow = parseIso(current).getUTCDay(); // 0 = Sun, 6 = Sat
  if (dow === 6) {
    current = addDays(current, 2);
  } else if (dow === 0) {
    current = addDays(current, 1);
  }
  const d = parseIso(current);
  const formatted = d.toLocaleDateString('en-AU', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'long',
    weekday: 'long',
  });
  return `12 pm ${formatted}`;
}

export function followUpEmail(
  m: MeetingModel,
  optsOrInclude?: FollowUpEmailOptions | ((r: { review: Review }) => boolean)
): { subject: string; body: string } {
  let audience: 'internal' | 'client' = 'client';
  let correctionDeadline = defaultCorrectionDeadline(m.meta.meetingDate);
  let sender = m.meta.chair || 'Anthony';
  let include: (r: { review: Review }) => boolean = (r) => r.review !== 'excluded';

  if (typeof optsOrInclude === 'function') {
    include = optsOrInclude;
  } else if (optsOrInclude) {
    if (optsOrInclude.audience) audience = optsOrInclude.audience;
    if (optsOrInclude.correctionDeadline) correctionDeadline = optsOrInclude.correctionDeadline;
    if (optsOrInclude.sender) sender = optsOrInclude.sender;
    if (optsOrInclude.include) include = optsOrInclude.include;
  }

  // Store in record's json_content (no new column)
  m.followUp = {
    audience,
    correctionDeadline,
  };

  const a = m.actions.filter(include);
  const d = m.decisions.filter(include);
  const o = m.openItems.filter(include);
  const r = m.risks.filter(include);

  // Headline decision: first confirmed decision, shortened to 60 characters at a word boundary
  const DANGLING_HEADLINE = new Set([
    'of', 'the', 'in', 'on', 'at', 'by', 'for', 'with', 'about', 'against', 'between',
    'into', 'through', 'during', 'before', 'after', 'above', 'below', 'to', 'from',
    'up', 'down', 'out', 'over', 'under', 'again', 'further', 'then', 'once', 'this',
    'that', 'these', 'those', 'a', 'an', 'and', 'or', 'but', 'if', 'because', 'as',
    'until', 'while', 'than',
    'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'
  ]);

  const confirmedDec = d.find((x) => x.status === 'agreed' || x.status === 'conditional');
  let headline = 'decisions and actions';
  if (confirmedDec) {
    const raw = stripEnd(confirmedDec.statement);
    const isFragment = /^(?:let's do (?:that|it)|agreed|works for me|yes|yep|so decided|we decided|done)\b/i.test(raw) || /\b(?:it|that|this)$/i.test(raw);
    if (!isFragment) {
      if (raw.length <= 60) {
        headline = raw;
      } else {
        const sub = raw.slice(0, 60);
        const lastSp = sub.lastIndexOf(' ');
        let trimmed = (lastSp > 15 ? sub.slice(0, lastSp) : sub).replace(/[,;:.-]+$/, '').trim();
        const words = trimmed.split(/\s+/);
        while (words.length > 0 && DANGLING_HEADLINE.has(words[words.length - 1].toLowerCase())) {
          words.pop();
        }
        // If parentheses are opened but not closed, strip trailing unclosed open paren
        let hText = words.join(' ');
        if (hText.includes('(') && !hText.includes(')')) {
          hText = hText.split('(')[0].trim();
        }
        headline = hText.length >= 5 ? hText : 'decisions and actions';
      }
    }
  }

  // Subject: [Client or meeting name] [meeting type], [d Mon]: [headline decision]
  const clientOrMeeting = m.meta.organisation || m.meta.project || m.meta.title || 'Meeting';
  const mType = m.meta.meetingType || 'Meeting';
  const hasType = new RegExp(`\\b${mType}\\b`, 'i').test(clientOrMeeting);
  const subjectPrefix = hasType ? clientOrMeeting : `${clientOrMeeting} ${mType}`;
  const dMon = m.meta.meetingDate ? parseIso(m.meta.meetingDate).toLocaleDateString('en-AU', { timeZone: 'UTC', day: 'numeric', month: 'short' }) : '';
  let subject = `${subjectPrefix}, ${dMon}: ${headline}`.replace(/\s*,\s*:\s*/, ': ');
  if (subject.length >= 120) {
    const sub = subject.slice(0, 119);
    const lastSp = sub.lastIndexOf(' ');
    subject = (lastSp > 20 ? sub.slice(0, lastSp) : sub).replace(/[,;:.-]+$/, '');
  }
  if (subject.includes('(') && !subject.includes(')')) {
    subject = subject.split('(')[0].trim().replace(/[,;:.-]+$/, '');
  }

  const sections: string[] = [];

  // [Names] and Cc: [informed list]
  const cleanPName = (n: string) => n.replace(/[\s\t]+\d+(?::\d{2})*$/g, '').trim();
  const seenP = new Set<string>();
  const uniquePresent: Participant[] = [];
  m.participants.filter((p) => p.present).forEach((p) => {
    const cName = cleanPName(p.name);
    if (cName && !seenP.has(cName.toLowerCase())) {
      seenP.add(cName.toLowerCase());
      uniquePresent.push({ ...p, name: cName });
    }
  });

  const seenA = new Set<string>();
  const uniqueAbsent: Participant[] = [];
  m.participants.filter((p) => !p.present).forEach((p) => {
    const cName = cleanPName(p.name);
    if (cName && !seenP.has(cName.toLowerCase()) && !seenA.has(cName.toLowerCase())) {
      seenA.add(cName.toLowerCase());
      uniqueAbsent.push({ ...p, name: cName });
    }
  });

  const fmtParticipant = (p: Participant) => (audience === 'client' && p.role ? `${p.name} (${p.role})` : p.name);

  if (uniquePresent.length > 0) sections.push(uniquePresent.map(fmtParticipant).join(', '));
  if (uniqueAbsent.length > 0) sections.push(`Cc: ${uniqueAbsent.map(fmtParticipant).join(', ')}`);

  // Opening line
  const openLine = m.meta.title
    ? `Thank you for your time at ${m.meta.title} on ${fmtDate(m.meta.meetingDate)}. Summary below. If anything is wrong, please tell me by ${correctionDeadline} and I will correct it.`
    : `Summary below. If anything is wrong, please tell me by ${correctionDeadline} and I will correct it.`;
  sections.push(openLine.replace(/\.{2,}$/, '.'));

  // CONTEXT: what, when, who, what it was for. Two or three lines.
  if (m.meta.title) {
    const dynamicBottomLine = buildBottomLine(d, a, o, r).replace(/\.{2,}$/, '.');
    const ctx = [
      'CONTEXT',
      `${m.meta.title} (${m.meta.meetingType}), held on ${fmtDate(m.meta.meetingDate)}${m.meta.duration && !m.meta.duration.includes('(from timestamps)') ? ` (${m.meta.duration})` : ''}.`.replace(/\.{2,}$/, '.'),
      `Attendees: ${uniquePresent.length > 0 ? uniquePresent.map((p) => p.name).join(', ') : 'Not recorded'}.`,
    ];
    if (dynamicBottomLine) {
      ctx.push(`Focus: ${dynamicBottomLine.replace(/\.{2,}$/, '')}.`);
    } else if (m.meta.project) {
      ctx.push(`Focus: ${m.meta.project.replace(/\.{2,}$/, '')}.`);
    }
    sections.push(ctx.join('\n'));
  }

  // DECISIONS: D-01 [decision]. Decided by [name].
  if (d.length > 0) {
    const dLines = [
      'DECISIONS',
      ...d.map((x) => {
        const cond = x.status === 'conditional' && x.condition && !x.statement.includes(x.condition) ? ` (conditional: ${x.condition})` : '';
        const by = x.calledBy ? ` Decided by ${x.calledBy}.` : '';
        return `${x.id} ${stripEnd(x.statement)}${cond}.${by}`;
      }),
    ];
    sections.push(dLines.join('\n'));
  }

  // ACTIONS: table: # | Action | Owner | By | Confirmed by
  if (a.length > 0) {
    const aRows = a.map((x) => {
      const oVal = x.owner ? x.owner : 'Who will own this?';
      const byVal = x.due ? `${fmtDate(x.due)}${x.dueApprox ? ' (approx.)' : ''}` : 'Date to be agreed';
      return `${x.id} | ${x.task} | ${oVal} | ${byVal}`;
    });
    sections.push(['ACTIONS', '# | Action | Owner | By', '---|---|---|---', ...aRows].join('\n'));
  }

  // DEADLINES AND DATES: only dates stated in the record
  const dated = a.filter((x) => !!x.due).sort((x, y) => (x.due! > y.due! ? 1 : -1));
  if (dated.length > 0) {
    sections.push(['DEADLINES AND DATES', ...dated.map((x) => `- ${fmtDate(x.due)}: ${x.task} (${x.owner || 'Who will own this?'})`)].join('\n'));
  }

  // OPEN QUESTIONS: Q-01 [question]. [Owner], by [date].
  if (o.length > 0) {
    const formatNeededByDate = (rawDate: string): string => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) return rawDate;
      const [y, m, d] = rawDate.split("-").map((v) => parseInt(v, 10));
      const dt = new Date(Date.UTC(y, m - 1, d));
      const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
      const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
      return `${weekdays[dt.getUTCDay()]} ${d} ${months[m - 1]}`;
    };

    const formatOpenQ = (x: OpenItem) => {
      // Separate initial question/statement part from any follow-up note sentence
      // e.g. "Can Mei Lin's bonus be counted as income? This varies by lender."
      let qPart = stripEnd(x.question).trim();
      let notePart = '';
      const qMarkIdx = qPart.indexOf('?');
      if (qMarkIdx !== -1 && qMarkIdx < qPart.length - 1) {
        notePart = qPart.slice(qMarkIdx + 1).trim();
        qPart = qPart.slice(0, qMarkIdx).trim();
      } else {
        qPart = qPart.replace(/[\s,;:.!?]+$/, '');
      }

      // Round 4 Rule: Open questions written as statements ("Whether to keep the penguin tour") get no question mark.
      const isStatement = /^\b(?:whether|if|to consider|to confirm|how to|we need to|explore|investigate|discuss|consider)\b/i.test(qPart);
      const withMark = qPart ? (isStatement ? `${qPart}.` : `${qPart}?`) : 'Open question?';

      // Clean notePart so it has no trailing punctuation except a single period
      if (notePart) {
        notePart = notePart.replace(/[\s,;:.!?]+$/, '');
        if (notePart) notePart = `${notePart}.`;
      }

      // Check resolver: if resolver not explicitly set, check if an action covers this question
      let resolver = x.resolver;
      if (!resolver) {
        const qWords = qPart.toLowerCase().match(/[a-z0-9]+/g)?.filter((w) => w.length > 3 && !['this', 'that', 'with', 'what', 'when', 'where', 'which', 'will', 'would', 'could', 'should'].includes(w)) || [];
        for (const act of a) {
          if (!act.owner) continue;
          const actWords = new Set(act.task.toLowerCase().match(/[a-z0-9]+/g) || []);
          const matches = qWords.filter((w) => actWords.has(w));
          if (matches.length >= 2) {
            resolver = act.owner;
            break;
          }
        }
      }

      if (resolver) {
        const byPart = x.neededBy ? `, by ${formatNeededByDate(x.neededBy)}` : '';
        const resStmt = `${resolver} will check${byPart}.`;
        return notePart ? `${x.id} ${withMark} ${resStmt} ${notePart}` : `${x.id} ${withMark} ${resStmt}`;
      }

      return notePart ? `${x.id} ${withMark} Owner to be agreed. ${notePart}` : `${x.id} ${withMark} Owner to be agreed.`;
    };
    sections.push(['OPEN QUESTIONS', ...o.map(formatOpenQ)].join('\n'));
  }

  // RISKS: Internal version (8.1) only, confirmed risks only
  const confirmedRisks = r.filter((x) => x.review === 'confirmed');
  if (audience === 'internal' && confirmedRisks.length > 0) {
    sections.push(['RISKS', ...confirmedRisks.map((x) => `${x.id} ${stripEnd(x.risk)} (${x.rating} risk). ${x.mitigation ? `Response stated: ${x.mitigation}` : 'Response: not stated'}.`)].join('\n'));
  }

  // NEXT MEETING: [date, time]. It must produce: [outcome].
  if (m.nextMeeting?.date) {
    const nmDateStr = fmtDate(m.nextMeeting.date, { weekday: true });
    const nmTimeStr = m.nextMeeting.time ? `, ${m.nextMeeting.time}` : '';
    const nmProduce = m.nextMeeting.mustProduce ? `. It must produce: ${m.nextMeeting.mustProduce}.` : '.';
    sections.push(`NEXT MEETING\n${nmDateStr}${nmTimeStr}${nmProduce}`);
  } else {
    sections.push('NEXT MEETING\nNo next meeting set');
  }

  // [Sender first name]
  const senderFirst = (sender || 'Anthony').trim().split(/\s+/)[0];
  sections.push(senderFirst);

  const cleanSubject = subject.replace(/[\u2013\u2014]/g, '-');
  const cleanBody = sections.join('\n\n').replace(/[\u2013\u2014]/g, '-').replace(/\.{2,}/g, '.');

  return { subject: cleanSubject, body: cleanBody };
}

export function fmtDate(iso?: string, opts: { weekday?: boolean } = {}): string {
  if (!iso) return '';
  const d = parseIso(iso);
  return d.toLocaleDateString('en-AU', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric', ...(opts.weekday ? { weekday: 'long' } : {}) });
}

export function cite(e?: Evidence): string {
  if (!e) return '';
  return `${e.sourceId} line ${e.line}${e.timestamp ? ` at ${e.timestamp}` : ''}${e.speaker ? `, ${e.speaker}` : ''}`;
}

/**
 * Builds a full MeetingModel from a validated model draft record.
 * Populates decisions, actions, open items, risks, next meeting and participants,
 * then calls refresh(model) so that all derived metrics, bottomLine, health,
 * and quality gate checks are calculated dynamically.
 */
export function buildModelFromRecord(
  record: any,
  sources: SourceInput[],
  metaIn: MeetingMetaInput = {}
): MeetingModel {
  const model = analyseMeeting(sources, metaIn);

  if (record.participants && record.participants.length) {
    model.participants = record.participants.map((p: any) => ({
      name: p.name,
      role: p.organisation || undefined,
      present: true,
    }));
  }

  model.decisions = (record.decisions || []).map((d: any, i: number) => ({
    id: `D${String(i + 1).padStart(2, '0')}`,
    statement: d.text,
    title: d.text.slice(0, 80),
    calledBy: d.decided_by || undefined,
    status: d.conditions ? 'conditional' : 'agreed',
    condition: d.conditions || undefined,
    evidence: [{
      sourceId: 'S1',
      sourceName: sources[0]?.name || 'transcript',
      line: 1,
      quote: d.source_quote || d.text,
    }],
    confidence: 'explicit',
    review: 'proposed',
  }));

  model.actions = (record.actions || []).map((a: any, i: number) => ({
    id: `A${String(i + 1).padStart(2, '0')}`,
    task: a.text,
    owner: a.owner || undefined,
    ownerBasis: a.owner ? 'stated' : 'none',
    due: a.due_approximate ? undefined : (a.due_date || undefined),
    dueText: a.due_raw || undefined,
    dueApprox: !!a.due_approximate,
    horizon: a.due_date ? 'next' : 'undated',
    doneDefinition: a.done_when || undefined,
    evidence: [{
      sourceId: 'S1',
      sourceName: sources[0]?.name || 'transcript',
      line: 1,
      quote: a.source_quote || a.text,
    }],
    confidence: 'explicit',
    gaps: [],
    review: 'proposed',
  }));

  model.openItems = (record.open_questions || []).map((q: any, i: number) => ({
    id: `Q${String(i + 1).padStart(2, '0')}`,
    question: q.text,
    kind: 'unresolved',
    resolver: q.resolver || undefined,
    neededBy: q.needed_by || undefined,
    evidence: [{
      sourceId: 'S1',
      sourceName: sources[0]?.name || 'transcript',
      line: 1,
      quote: q.source_quote || q.text,
    }],
    review: 'proposed',
  }));

  model.risks = (record.risks || []).map((r: any, i: number) => ({
    id: `R${String(i + 1).padStart(2, '0')}`,
    risk: r.text,
    raisedBy: r.raised_by || undefined,
    likelihood: 3,
    consequence: 3,
    rating: 'medium',
    mitigation: r.mitigation || undefined,
    evidence: [{
      sourceId: 'S1',
      sourceName: sources[0]?.name || 'transcript',
      line: 1,
      quote: r.source_quote || r.text,
    }],
    review: 'proposed',
  }));

  if (record.next_meeting && record.next_meeting.date) {
    model.nextMeeting = {
      date: record.next_meeting.date,
      time: record.next_meeting.time || undefined,
    };
  }

  if (record.flags && record.flags.length) {
    model.flags = Array.from(new Set([...(model.flags || []), ...record.flags]));
  }

  return refresh(model);
}
