/**
 * DRAFT wording for the email sent when someone is invited to a team.
 * Pure function. Nothing here sends mail; sending is a separate, approved step.
 */
export interface InvitationEmailInput {
  teamName: string;
  roleLabel: string;
  recipientEmail: string;
  appUrl?: string;
  expiresOn: string; // already formatted, for example "11 December 2026"
}

export interface InvitationEmail {
  subject: string;
  preheader: string;
  text: string;
  html: string;
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function buildInvitationEmail(i: InvitationEmailInput): InvitationEmail {
  const url = i.appUrl || 'https://app.concludo.com.au';
  const team = i.teamName.trim();
  const subject = `${team} has invited you to join their Concludo workspace`;
  const preheader = `Sign in to Concludo to accept. Nothing happens until you do.`;

  const text = [
    `Hello,`,
    ``,
    `${team} has invited you to join their workspace on Concludo as ${i.roleLabel.toLowerCase() === 'administrator' ? 'an administrator' : 'a ' + i.roleLabel.toLowerCase()}.`,
    ``,
    `Joining links your account to ${team}, so you can work on the projects, decisions and actions the team shares.`,
    ``,
    `To respond: sign in at ${url} with this email address (${i.recipientEmail}). The invitation is waiting under the bell at the top of the page. Choose Accept to join, or Decline if it is not for you.`,
    ``,
    `This invitation expires on ${i.expiresOn}. Nobody is added to the team until you accept.`,
    ``,
    `If you were not expecting this, you can ignore this email.`,
    ``,
    `Concludo Pty Ltd, Melbourne, Australia`,
    `Concludo turns every conversation into action.`,
  ].join('\n');

  const html = `<!doctype html>
<html lang="en-AU"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(subject)}</title></head>
<body style="margin:0;background:#F4F6FA;font-family:Inter,Segoe UI,Arial,sans-serif;color:#16263F;">
<span style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F6FA;padding:24px 12px;"><tr><td align="center">
  <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#FFFFFF;border-radius:12px;overflow:hidden;border:1px solid #D9DFE9;">
    <tr><td style="background:#16263F;padding:20px 28px;border-bottom:3px solid #E2B53C;">
      <span style="font-family:Poppins,Arial,sans-serif;font-weight:700;font-size:20px;color:#F4F6FA;letter-spacing:0.01em;">Concludo</span>
    </td></tr>
    <tr><td style="padding:28px;">
      <p style="margin:0 0 6px;font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#5A6478;">Team invitation</p>
      <h1 style="margin:0 0 14px;font-family:Poppins,Arial,sans-serif;font-size:22px;line-height:1.3;color:#16263F;">${esc(team)} has invited you to join their workspace</h1>
      <p style="margin:0 0 14px;font-size:15px;line-height:1.6;">You have been invited as <strong>${esc(i.roleLabel)}</strong>. Joining links your account to ${esc(team)}, so you can work on the projects, decisions and actions the team shares.</p>
      <table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0;"><tr><td style="background:#E2B53C;border-radius:8px;">
        <a href="${esc(url)}" style="display:inline-block;padding:13px 26px;font-weight:700;font-size:15px;color:#16263F;text-decoration:none;">Open Concludo to respond</a>
      </td></tr></table>
      <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#3B4A63;">Sign in with <strong>${esc(i.recipientEmail)}</strong>. Your invitation is waiting under the bell at the top of the page. Choose <strong>Accept</strong> to join, or <strong>Decline</strong> if it is not for you.</p>
      <p style="margin:0;font-size:13px;line-height:1.6;color:#5A6478;">This invitation expires on ${esc(i.expiresOn)}. Nobody is added to the team until you accept. If you were not expecting this, you can ignore this email.</p>
    </td></tr>
    <tr><td style="padding:16px 28px;background:#F4F6FA;border-top:1px solid #D9DFE9;font-size:12px;color:#5A6478;">Concludo Pty Ltd, Melbourne, Australia. Turn every conversation into action.</td></tr>
  </table>
</td></tr></table>
</body></html>`;
  return { subject, preheader, text, html };
}
