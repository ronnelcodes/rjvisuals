const reply = (message, status = 200) => new Response(message, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
import { autoReply, firstName, niceDate, niceTime } from './_reply.mjs';
export async function onRequestPost(context) {
  const { request, env } = context;
  try {
    const form = await request.formData();
    if (form.get('company')) return reply('Request received.');
    const fields = ['gallery','client_name','email','phone','print_selections','delivery_preference','notes'];
    const data = Object.fromEntries(fields.map(name => [name, String(form.get(name) || '').trim()]));
    if (!data.gallery || !data.client_name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email) || !data.print_selections || !['Local pickup','Shipping','Not sure yet'].includes(data.delivery_preference) || Object.values(data).some(value => value.length > 4000)) return reply('Complete every required field and check your email address.', 400);
    const token = form.get('cf-turnstile-response');
    if (!token || !env.TURNSTILE_SECRET_KEY) return reply('Complete the security check and try again.', 400);
    const verification = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ secret: env.TURNSTILE_SECRET_KEY, response: token }) });
    if (!(await verification.json()).success) return reply('Security check failed. Please try again.', 400);
    await env.CONTACT_DB.prepare('CREATE TABLE IF NOT EXISTS rjvisuals_print_orders (id INTEGER PRIMARY KEY AUTOINCREMENT, created_at TEXT, gallery TEXT, client_name TEXT, email TEXT, phone TEXT, print_selections TEXT, delivery_preference TEXT, notes TEXT, email_status TEXT)').run();
    const inserted = await env.CONTACT_DB.prepare('INSERT INTO rjvisuals_print_orders (created_at,gallery,client_name,email,phone,print_selections,delivery_preference,notes,email_status) VALUES (?,?,?,?,?,?,?,?,?)').bind(new Date().toISOString(), ...fields.map(name => data[name]), 'pending').run();
    let status = 'not sent';
    try {
      const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${env.CF_ACCOUNT_ID}/email/sending/send`, { method: 'POST', headers: { Authorization: `Bearer ${env.CF_EMAIL_API_TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify({from:env.EMAIL_FROM,to:env.NOTIFY_EMAIL,subject:'RJ Visuals print request',text:fields.map(name => `${name}: ${data[name]}`).join('\n')}) });
      const result = await response.json().catch(() => ({}));
      status = response.ok && result.success !== false ? 'sent' : 'failed';
    } catch { status = 'failed'; }
    await env.CONTACT_DB.prepare('UPDATE rjvisuals_print_orders SET email_status=? WHERE id=?').bind(status, inserted.meta.last_row_id).run();
    const send = autoReply(env, {db:env.CONTACT_DB,table:'rjvisuals_print_orders',to:data.email,first:firstName(data.client_name),address:'hello@rjvisuals.online',who:'me',brand:'RJ Visuals',site:'https://www.rjvisuals.online/',subject:'I’ve got your print request',dark:'#293B46',accent:'#B66A50',ink:'#252525',pale:'#F8F4EE',sign:'Ronnel, RJ Visuals',
      lines:['Thank you for choosing prints. I have your request.','I’ll go through your selections and write back with pricing. Nothing is ordered or charged until you approve the price and pay.'],rows:[['Delivery',data.delivery_preference]]});
    if (context.waitUntil) context.waitUntil(send); else await send;
    return reply('Request received.');
  } catch (error) {
    console.error('Print request failed', error?.message);
    return reply('Your request could not be saved. Please try again.', 503);
  }
}
