import { describe, it, expect } from 'bun:test';
import { resolveTableDue } from '../src/lib/intelligence/documentExtractor';

describe('Due dates written without a year roll forward from the document date', () => {
  const anchor = '2026-11-02';

  it('23 Jan in a 2 Nov 2026 plan is 23 Jan 2027, not 2026', () => {
    expect(resolveTableDue('23 Jan', 2026, anchor).date).toBe('2027-01-23');
  });

  it('dates near or after the document date keep the document year', () => {
    expect(resolveTableDue('8 Nov', 2026, anchor).date).toBe('2026-11-08');
    expect(resolveTableDue('1 Nov', 2026, anchor).date).toBe('2026-11-01');
    expect(resolveTableDue('24 Dec', 2026, anchor).date).toBe('2026-12-24');
    expect(resolveTableDue('26 Oct', 2026, anchor).date).toBe('2026-10-26');
  });

  it('a year stated in the cell is never changed', () => {
    expect(resolveTableDue('23 Jan 2026', 2026, anchor).date).toBe('2026-01-23');
  });

  it('end of month and month only also roll forward', () => {
    expect(resolveTableDue('end of Jan', 2026, anchor).date).toBe('2027-01-31');
    expect(resolveTableDue('Feb', 2026, anchor).date).toBe('2027-02');
  });

  it('without an anchor the old behaviour is unchanged', () => {
    expect(resolveTableDue('23 Jan', 2026).date).toBe('2026-01-23');
    expect(resolveTableDue('15 May', null, anchor).date).toBeNull();
  });
});
