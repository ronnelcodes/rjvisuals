// Automatic "I got your message" email to the person who filled in a form.
// It never repeats anything they typed except a plain first name and choices from fixed lists,
// so the form cannot be used to send someone else's words. At most one goes to an address per hour.
// Uses the same Cloudflare settings as the notification email. Set AUTO_REPLY to off to stop it.
const replyEsc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
export const firstName = name => { const n = String(name || '').trim().split(/\s+/)[0] || ''; return /^[\p{L}\p{M}'’-]{1,30}$/u.test(n) ? n : ''; };
export const niceDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !Number.isNaN(Date.parse(s)) ? new Date(s + 'T12:00:00Z').toLocaleDateString('en-US', {timeZone:'UTC',weekday:'long',month:'long',day:'numeric',year:'numeric'}) : '';
export const niceTime = s => { const m = /^([01]\d|2[0-3]):([0-5]\d)/.exec(s || ''); return m ? ((+m[1] % 12) || 12) + ':' + m[2] + (+m[1] < 12 ? ' AM' : ' PM') : ''; };
export async function autoReply(env, m) {
  if (String(env.AUTO_REPLY || '').toLowerCase() === 'off' || !env.TURNSTILE_SECRET_KEY || !env.CF_ACCOUNT_ID || !env.CF_EMAIL_API_TOKEN || !env.EMAIL_FROM) return 'off';
  try {
    // m.table is a fixed name from our own code, never user input.
    const recent = await m.db.prepare(`SELECT COUNT(*) AS n FROM ${m.table} WHERE lower(email)=? AND created_at>?`).bind(m.to.toLowerCase(), new Date(Date.now() - 3600e3).toISOString()).first();
    if (recent.n > 1) return 'skipped';
    // Send from the public address when its domain is the one set up for sending. Otherwise send from EMAIL_FROM and point replies at the public address.
    const configured = /<([^>]+)>/.exec(env.EMAIL_FROM)?.[1] || env.EMAIL_FROM.trim(), domain = a => a.split('@')[1]?.toLowerCase();
    const address = m.address && domain(m.address) === domain(configured) ? m.address : configured;
    const hello = m.first ? `Hi ${m.first},` : 'Hello,', rows = (m.rows || []).filter(r => r[1]);
    const foot = m.address ? 'This is an automatic reply so you know your message arrived. Reply to it to reach ' + m.who + '.' : 'This is an automatic reply so you know your message arrived. Replies to it are not read, so please use the contact form on the website.';
    const ignore = 'If you did not send this, you can ignore it.';
    const text = [hello, '', ...m.lines.flatMap(l => [l, '']), ...rows.map(r => r[0] + ': ' + r[1]), ...(rows.length ? [''] : []), m.sign, m.site, '', foot + ' ' + ignore].join('\n');
    const html = `<!doctype html><html lang="en"><body style="margin:0;background:${m.pale};padding:24px 12px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.6;color:${m.ink}"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff"><tr><td style="background:${m.dark};color:#ffffff;padding:20px 28px;font-size:20px;font-weight:bold">${replyEsc(m.brand)}</td></tr><tr><td style="height:5px;background:${m.accent};font-size:0;line-height:0">&nbsp;</td></tr><tr><td style="padding:28px"><p style="margin:0 0 16px">${replyEsc(hello)}</p>${m.lines.map(l => `<p style="margin:0 0 16px">${replyEsc(l)}</p>`).join('')}${rows.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 20px">${rows.map(r => `<tr><td style="padding:9px 12px 9px 0;border-top:1px solid #d9d9d9;width:120px;vertical-align:top">${replyEsc(r[0])}</td><td style="padding:9px 0;border-top:1px solid #d9d9d9;font-weight:bold;vertical-align:top">${replyEsc(r[1])}</td></tr>`).join('')}</table>` : ''}<p style="margin:0">${replyEsc(m.sign)}<br><a href="${m.site}" style="color:${m.ink}">${m.site.replace(/^https:\/\/(www\.)?/, '').replace(/\/$/, '')}</a></p></td></tr><tr><td style="padding:16px 28px 24px;border-top:1px solid #d9d9d9;font-size:13px">${replyEsc(foot)} ${ignore}</td></tr></table></td></tr></table></body></html>`;
    const r = await fetch('https://api.cloudflare.com/client/v4/accounts/' + encodeURIComponent(env.CF_ACCOUNT_ID) + '/email/sending/send', {method:'POST',headers:{Authorization:'Bearer ' + env.CF_EMAIL_API_TOKEN,'Content-Type':'application/json'},body:JSON.stringify({from:{address,name:m.brand},to:m.to,...(m.address ? {reply_to:m.address} : {}),subject:m.subject,text,html}),signal:AbortSignal.timeout(15000)});
    const status = r.ok ? 'sent' : 'failed ' + r.status + ' ' + JSON.stringify(((await r.json().catch(() => ({}))).errors || []).map(e => [e.code, e.message])).slice(0, 200);
    console.log('auto_reply', status); // Shown in the Cloudflare logs. Contains no customer details.
    return status;
  } catch { console.log('auto_reply', 'failed'); return 'failed'; }
}
