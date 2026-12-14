/**
 * DRAFT wording for the account deletion confirmation email. Pure function. Nothing here sends mail.
 * Australian English, no dashes in the copy.
 */
export interface DeletionEmailInput { confirmUrl: string; minutes: number; }
export interface DeletionEmail { subject: string; preheader: string; text: string; html: string; }

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function buildDeletionEmail(i: DeletionEmailInput): DeletionEmail {
  const subject = 'Confirm deletion of your Concludo account';
  const preheader = 'Nothing is deleted until you confirm on the next page.';
  const text = [
    'Hello,',
    '',
    'Someone asked to permanently delete the Concludo account linked to this email address.',
    '',
    `To continue, open this link and press the confirm button on the page: ${i.confirmUrl}`,
    '',
    `The link expires in ${i.minutes} minutes and works once. Opening it does not delete anything by itself.`,
    '',
    'If this was not you, do not click the link. Change your password and contact hello@concludo.au.',
    '',
    'Concludo Pty Ltd, Melbourne, Australia',
    'Concludo turns every conversation into action.',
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
      <p style="margin:0 0 6px;font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#5A6478;">Account deletion</p>
      <h1 style="margin:0 0 14px;font-family:Poppins,Arial,sans-serif;font-size:22px;line-height:1.3;color:#16263F;">Confirm deletion of your Concludo account</h1>
      <p style="margin:0 0 14px;font-size:15px;line-height:1.6;">Someone asked to permanently delete the Concludo account linked to this email address. Nothing is deleted until you open the link and press the confirm button on the page.</p>
      <table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0;"><tr><td style="background:#E2B53C;border-radius:8px;">
        <a href="${esc(i.confirmUrl)}" style="display:inline-block;padding:13px 26px;font-weight:700;font-size:15px;color:#16263F;text-decoration:none;">Review and confirm deletion</a>
      </td></tr></table>
      <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#3B4A63;">The link expires in ${i.minutes} minutes and works once. Opening it does not delete anything by itself.</p>
      <p style="margin:0;font-size:13px;line-height:1.6;color:#5A6478;"><strong>If this was not you, do not click the link.</strong> Change your password and contact hello@concludo.au.</p>
    </td></tr>
    <tr><td style="padding:16px 28px;background:#F4F6FA;border-top:1px solid #D9DFE9;font-size:12px;color:#5A6478;">Concludo Pty Ltd, Melbourne, Australia. Turn every conversation into action.</td></tr>
  </table>
</td></tr></table>
</body></html>`;
  return { subject, preheader, text, html };
}
