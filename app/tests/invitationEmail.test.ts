import { describe, it, expect } from 'bun:test';
import { buildInvitationEmail } from '../src/lib/teams/invitationEmail';

const e = buildInvitationEmail({ teamName: 'Executive Leadership', roleLabel: 'Administrator', recipientEmail: 'sam@example.com', expiresOn: '11 December 2026' });

describe('invitation email draft', () => {
  it('names the team in the subject and both bodies', () => {
    expect(e.subject).toContain('Executive Leadership');
    expect(e.text).toContain('an administrator');
    expect(e.html).toContain('Executive Leadership');
  });
  it('has no em or en dashes', () => {
    expect(/[–—]/.test(e.subject + e.text + e.html)).toBe(false);
  });
  it('escapes markup in the team name', () => {
    const x = buildInvitationEmail({ teamName: '<b>X</b> & Co', roleLabel: 'Member', recipientEmail: 'a@b.co', expiresOn: 'x' });
    expect(x.html).not.toContain('<b>X</b>');
    expect(x.html).toContain('&lt;b&gt;X&lt;/b&gt; &amp; Co');
  });
  it('makes no claims about customers, savings or availability', () => {
    expect(/trusted by|free trial|guarantee|save [0-9]/i.test(e.text)).toBe(false);
  });
  it('says nothing happens until accept', () => {
    expect(e.text).toContain('Nobody is added to the team until you accept');
  });
});
