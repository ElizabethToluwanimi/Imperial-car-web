// LNK Imperial Logistics: booking reminder emails. Run every 15 minutes (Supabase > Integrations > Cron).
// Sends each reminder once per booking: pickup day, return tomorrow, 2 hours left, 1 hour left, overdue.
// Staff also get one email listing newly overdue vehicles.
// Self-contained, so it can be pasted into Supabase > Edge Functions > Deploy a new function.
// Secrets: SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS (see below), SITE_URL, ADMIN_NOTIFY_EMAIL (optional), CRON_SECRET
import { createClient } from 'npm:@supabase/supabase-js@2';
import { SMTPClient } from 'https://deno.land/x/denomailer@1.6.0/mod.ts';

// ---- Email: sent from the company's own mailbox (Namecheap Private Email) over SMTP port 465 (SSL) ----
// Supabase blocks ports 25 and 587 for Edge Functions, so port 465 is used.
// Secrets (Supabase > Edge Functions > Secrets): SMTP_HOST = mail.privateemail.com, SMTP_PORT = 465,
//   SMTP_USER = info@lnkimperial.net, SMTP_PASS = that mailbox's password (type it only into Supabase, never share it).
const emailReady = () => Boolean(Deno.env.get('SMTP_HOST') && Deno.env.get('SMTP_USER') && Deno.env.get('SMTP_PASS'));
async function sendMail(to: string | string[], subject: string, html: string, replyTo?: string): Promise<boolean> {
  const user = Deno.env.get('SMTP_USER')!;
  const list = (Array.isArray(to) ? to : String(to).split(',')).map((x) => x.trim()).filter(Boolean);
  if (!list.length) return false;
  const client = new SMTPClient({ connection: { hostname: Deno.env.get('SMTP_HOST')!, port: Number(Deno.env.get('SMTP_PORT') || 465), tls: true, auth: { username: user, password: Deno.env.get('SMTP_PASS')! } } });
  try {
    await client.send({ from: `${Deno.env.get('SMTP_FROM_NAME') || 'LNK Imperial Logistics'} <${user}>`, to: list, subject, html, content: 'auto', ...(replyTo && replyTo.toLowerCase() !== user.toLowerCase() ? { replyTo } : {}) });
    return true;
  } catch (e) { console.error('Email failed:', e); return false; }
  finally { try { await client.close(); } catch { /* already closed */ } }
}
// ---- end email ----

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const CLASS: Record<string, string> = { 'sedan': 'Sedan', 'mini-suv': 'Mini SUV', 'suv': 'SUV', 'space-bus': 'Space Bus', 'bentley-bentayga': 'Bentley Bentayga', 'foton-bus': 'Foton High-Roof Bus' };
const lagos = (d: Date, opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-NG', { timeZone: 'Africa/Lagos', ...opts }).format(d);
const lagosDay = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(d); // YYYY-MM-DD
const lagosHour = (d: Date) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Lagos', hour: '2-digit', hour12: false }).format(d));
const when = (d: Date) => lagos(d, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

Deno.serve(async (req) => {
  const secret = Deno.env.get('CRON_SECRET');
  if (secret && req.headers.get('x-cron-secret') !== secret && req.headers.get('Authorization') !== `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`) return new Response('Forbidden', { status: 403 });
  if (!emailReady()) return new Response('Email not configured — skipped', { status: 200 });
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const site = (Deno.env.get('SITE_URL') || '').replace(/\/+$/, '');
  const { data: st } = await db.from('website_settings').select('key,value').eq('is_public', true);
  const s = Object.fromEntries((st ?? []).map((r: { key: string; value: string }) => [r.key, r.value]));
  const fee = Number(s.late_fee_per_hour || 0);
  const now = new Date(), today = lagosDay(now), tomorrow = lagosDay(new Date(now.getTime() + 864e5));

  const { data: rows } = await db.from('bookings').select('*').eq('service_type', 'vehicle-hiring').eq('payment_status', 'paid').in('status', ['confirmed', 'on_hire']).not('email', 'is', null).limit(500);
  const send = async (to: string | string[], subject: string, title: string, body: string) => {
    const html = `<div style="background:#F1F3F7;padding:24px 12px;font-family:Arial,Helvetica,sans-serif;color:#172033"><div style="max-width:560px;margin:0 auto;background:#fff;border-radius:14px;overflow:hidden;border:1px solid #E3E6EC">
      <div style="background:#071A35;padding:20px 26px;color:#fff"><strong>LNK</strong> <span style="color:#D4AF37;font-style:italic">Imperial</span> <span style="font-size:11px;letter-spacing:2px;color:#C9D2E3">LOGISTICS LTD</span></div>
      <div style="padding:24px 26px"><h1 style="font-size:21px;color:#071A35;margin:0 0 10px">${esc(title)}</h1>${body}</div>
      <div style="background:#F7F8FA;padding:14px 26px;font-size:12px;color:#5A6477">LNK Imperial Logistics Ltd · ${esc(s.address || 'Ibadan')}<br>${esc(s.phone_primary || '07075127282')} · ${esc(s.phone_secondary || '09114741712')}</div></div></div>`;
    return await sendMail(to, subject, html, s.email || undefined);
  };
  const track = (b: any) => site ? `<p style="margin:18px 0"><a href="${site}/track/?ref=${encodeURIComponent(b.reference)}" style="background:#D4AF37;color:#071A35;text-decoration:none;padding:12px 20px;border-radius:999px;font-weight:bold">Track your booking</a></p>` : '';
  const car = (b: any) => `${CLASS[b.vehicle_category] ?? b.vehicle_category}${b.assigned_vehicle ? ` (${b.assigned_vehicle})` : ''}`;
  let sent = 0; const overdueNow: any[] = [];

  for (const b of rows ?? []) {
    const log = { ...(b.reminders_sent || {}) };
    const first = String(b.full_name).split(' ')[0];
    const due = b.due_back_at ? new Date(b.due_back_at) : null;
    const left = due ? (due.getTime() - now.getTime()) / 36e5 : null; // hours
    let r: [string, string, string, string] | null = null; // [key, subject, title, body]
    if (b.status === 'confirmed' && b.preferred_date === today && lagosHour(now) >= 7 && !log.pickup_day)
      r = ['pickup_day', `Today is your pickup: ${b.reference}`, 'Your pickup is today', `<p>Hello ${esc(first)}, this is a reminder that your ${esc(car(b))} pickup is <strong>today${b.preferred_time ? ` at ${String(b.preferred_time).slice(0, 5)}` : ''}</strong> at ${esc(b.pickup_location || 'our office')}.</p><p>Please bring your booking receipt (pickup code <strong>${esc(b.pickup_code)}</strong>) and a valid photo ID.</p>`];
    else if (b.status === 'on_hire' && due && left! < 0 && !log.overdue) {
      r = ['overdue', `Your vehicle is overdue: ${b.reference}`, 'Your vehicle is overdue', `<p>Hello ${esc(first)}, your ${esc(car(b))} was due back <strong>${esc(when(due))}</strong>.</p>${fee ? `<p>Late returns are charged <strong>₦${fee.toLocaleString('en-NG')} per extra hour</strong>.</p>` : ''}<p>Please return the vehicle as soon as possible, or call us on ${esc(s.phone_primary || '07075127282')} to extend your hire.</p>`];
      overdueNow.push(b);
    } else if (b.status === 'on_hire' && due && left! >= 0 && left! <= 1.05 && !log.due_1h)
      r = ['due_1h', `1 hour left: please return your vehicle (${b.reference})`, 'About 1 hour left', `<p>Hello ${esc(first)}, your ${esc(car(b))} is due back at <strong>${esc(when(due))}</strong>, in about an hour.</p>${fee ? `<p>After that, late returns are charged ₦${fee.toLocaleString('en-NG')} per extra hour.</p>` : ''}`];
    else if (b.status === 'on_hire' && due && left! > 1.05 && left! <= 2.05 && !log.due_2h && !log.due_1h)
      r = ['due_2h', `2 hours left on your hire (${b.reference})`, 'About 2 hours left', `<p>Hello ${esc(first)}, your ${esc(car(b))} is due back at <strong>${esc(when(due))}</strong>, in about 2 hours.</p><p>Need more time? Call us on ${esc(s.phone_primary || '07075127282')} to extend.</p>`];
    else if (b.status === 'on_hire' && due && !b.hire_hours && lagosDay(due) === tomorrow && lagosHour(now) >= 9 && !log.return_tomorrow)
      r = ['return_tomorrow', `Return reminder: your vehicle is due tomorrow (${b.reference})`, 'Your return is tomorrow', `<p>Hello ${esc(first)}, your ${esc(car(b))} is due back <strong>tomorrow, ${esc(when(due))}</strong>.</p><p>Want to keep it longer? Call us on ${esc(s.phone_primary || '07075127282')}.</p>`];
    if (!r) continue;
    const ok = await send(b.email, r[1], r[2], r[3] + track(b) + `<p style="font-size:13px;color:#5A6477">Booking reference: ${esc(b.reference)}</p>`);
    if (ok) { log[r[0]] = now.toISOString(); await db.from('bookings').update({ reminders_sent: log }).eq('id', b.id); sent++; }
  }
  // one staff email for vehicles that just became overdue
  const { data: ne } = await db.from('website_settings').select('value').eq('key', 'admin_notify_email').maybeSingle();
  const staff = Deno.env.get('ADMIN_NOTIFY_EMAIL') || ne?.value || '';
  if (overdueNow.length && staff) {
    await send(staff.split(',').map((x: string) => x.trim()), `Overdue: ${overdueNow.length} vehicle${overdueNow.length > 1 ? 's' : ''} not returned`, 'Vehicles overdue',
      `<ul>${overdueNow.map((b) => `<li><strong>${esc(b.reference)}</strong>: ${esc(b.full_name)} (${esc(b.phone)}), ${esc(car(b))}, due ${esc(when(new Date(b.due_back_at)))}</li>`).join('')}</ul><p>Open Admin → Hire tracker for details.</p>`);
  }
  return new Response(JSON.stringify({ checked: rows?.length ?? 0, sent }), { headers: { 'Content-Type': 'application/json' } });
});
