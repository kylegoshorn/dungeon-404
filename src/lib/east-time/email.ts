// The daily East Time summary contains aggregate counts only. No student data, tracking pixels,
// or externally hosted images. Plain text is preserved for email clients that do not display HTML.
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

export const longDate = (date: string) => new Date(date + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })

export function notificationText(team: { id: string; name: string }, date: string, counts: { enrolled: number; submitted: number }, origin: string, signer: string) {
  const portal = new URL('/east-time/portal', origin)
  if (portal.protocol !== 'https:' && !(portal.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(portal.hostname))) throw new Error('East Time email requires a secure portal URL')
  portal.searchParams.set('team', team.id)
  portal.searchParams.set('date', date)
  const link = portal.href, day = longDate(date), missing = Math.max(0, counts.enrolled - counts.submitted)
  const subject = `${team.name} — East Time Daily Report — ${day}`
  const body = `Hello ${team.name},\n\nToday’s East Time reports are available for review.\n\nStudents enrolled: ${counts.enrolled}\nReports submitted: ${counts.submitted}\nNo report submitted: ${missing}\n\nView today’s East Time reports (sign-in required):\n\n${link}\n\nYou can also review previous reports through your East Time account.\n\nThank you,\n${signer}\n\nAutomatically generated through Dungeon 404.`
  const h = escapeHtml
  const metric = (label: string, value: number, color: string) => `<td width="33%" align="center" valign="top" style="padding:14px 4px;background:#f7f3ed;border:3px solid #ffffff;"><div style="font-size:29px;line-height:1.2;font-weight:bold;color:${color};">${value}</div><div style="font-size:12px;line-height:1.5;font-weight:bold;color:#514a46;">${label}</div></td>`
  const htmlBody = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;padding:0;background-color:#f5f2ed;color:#292522;font-family:Arial,Helvetica,sans-serif;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f5f2ed;"><tr><td align="center" style="padding:16px 8px;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#ffffff;border:1px solid #e6ddd5;border-radius:10px;">
<tr><td style="background-color:#8c1515;color:#ffffff;padding:24px 26px;border-bottom:5px solid #b69b74;border-radius:9px 9px 0 0;">
<div style="font-size:12px;letter-spacing:2px;font-weight:bold;color:#f5ded8;">EAST TIME &nbsp;|&nbsp; DAILY REPORT</div>
<h1 style="font-family:Georgia,serif;font-size:30px;line-height:1.2;margin:9px 0 6px;font-weight:normal;color:#ffffff;">${h(team.name)}</h1>
<div style="font-size:14px;color:#fff0e8;">${h(day)}</div></td></tr>
<tr><td style="padding:23px 24px;">
<p style="font-size:16px;line-height:1.5;margin:0 0 17px;">Today's East Time reports are ready to review.</p>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr>${metric('Enrolled',counts.enrolled,'#554941')}${metric('Submitted',counts.submitted,'#17623b')}${metric('Not submitted',missing,'#8c1515')}</tr></table>
<p style="font-size:14px;line-height:1.55;margin:18px 0;color:#514a46;">Sign in to your East Time staff portal to review today's individual student reports and previous submissions.</p>
<table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 auto;"><tr><td align="center" bgcolor="#8c1515" style="border-radius:6px;"><a href="${h(link)}" style="display:inline-block;color:#ffffff;background-color:#8c1515;text-decoration:none;font-weight:bold;font-size:16px;padding:14px 24px;border-radius:6px;">View East Time reports &rarr;</a></td></tr></table>
<p style="text-align:center;font-size:12px;color:#6d635e;margin:9px 0 22px;">Staff sign-in required</p>
<p style="font-size:14px;line-height:1.6;margin:0;">Thank you,<br><strong>${h(signer)}</strong></p>
</td></tr>
<tr><td style="padding:14px 24px;border-top:1px solid #e6ddd5;background-color:#faf8f4;color:#70645f;font-size:12px;line-height:1.5;border-radius:0 0 9px 9px;">Automated East Time summary &middot; Dungeon 404<br>Only submission counts are shown in this email. Individual reports are available to authorized staff in the portal.</td></tr>
</table></td></tr></table></body></html>`
  return { subject, body, htmlBody, link }
}
