// LNK Imperial Logistics: email the customer their booking receipt (pickup voucher).
// Called from Admin after staff confirm a payment. Only signed-in admins can call it.
// Self-contained (no shared files), so it can be pasted into Supabase > Edge Functions > Deploy a new function.
// Secrets: SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS (see below), SITE_URL (e.g. https://lnkimperial.net)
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

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const CLASS: Record<string, string> = { 'sedan': 'Sedan', 'mini-suv': 'Mini SUV', 'suv': 'SUV', 'space-bus': 'Space Bus', 'bentley-bentayga': 'Bentley Bentayga', 'foton-bus': 'Foton High-Roof Bus' };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const url = Deno.env.get('SUPABASE_URL')!;
  const user = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } }, auth: { persistSession: false } });
  const { data: isAdmin } = await user.rpc('is_admin');
  if (isAdmin !== true) return json({ error: 'Only staff can send receipts.' }, 403);

  const { booking_id } = await req.json().catch(() => ({}));
  const db = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data: b } = await db.from('bookings').select('*').eq('id', booking_id).maybeSingle();
  if (!b) return json({ error: 'Booking not found' }, 404);
  if (b.payment_status !== 'paid' || !b.pickup_code) return json({ error: 'Confirm the payment first.' }, 409);
  if (!b.email) return json({ ok: true, emailSent: false, reason: 'This booking has no email address. Send the receipt on WhatsApp.' });
  if (!emailReady()) return json({ ok: true, emailSent: false, reason: 'Email is not set up yet. Send the receipt on WhatsApp.' });

  const { data: st } = await db.from('website_settings').select('key,value').eq('is_public', true);
  const s = Object.fromEntries((st ?? []).map((r: { key: string; value: string }) => [r.key, r.value]));
  const site = (Deno.env.get('SITE_URL') || '').replace(/\/+$/, '');
  const link = `${site}/receipt/?ref=${encodeURIComponent(b.reference)}&code=${encodeURIComponent(b.pickup_code)}`;
  const model = (String(b.notes || '').match(/Preferred model: ([^·\n]+)/) || [])[1];
  const naira = (k: number | null) => (k ? `₦${Math.round(k / 100).toLocaleString('en-NG')}` : '');
  const row = (k: string, v: unknown) => (v ? `<tr><td style="padding:7px 16px 7px 0;color:#5A6477">${esc(k)}</td><td style="padding:7px 0"><strong>${esc(v)}</strong></td></tr>` : '');
  const html = `<div style="background:#F1F3F7;padding:24px 12px;font-family:Arial,Helvetica,sans-serif;color:#172033">
  <div style="max-width:560px;margin:0 auto;background:#fff;border-radius:14px;overflow:hidden;border:1px solid #E3E6EC">
    <div style="background:#071A35;padding:22px 26px;color:#fff"><div style="font-size:20px"><strong>LNK</strong> <span style="color:#D4AF37;font-style:italic">Imperial</span></div><div style="font-size:11px;letter-spacing:2px;color:#C9D2E3">LOGISTICS LTD</div></div>
    <div style="padding:26px">
      <h1 style="font-size:22px;color:#071A35;margin:0 0 6px">Your car is booked ✓</h1>
      <p>Hello ${esc(String(b.full_name).split(' ')[0])}, we have received your payment. This email is your <strong>booking receipt</strong>.</p>
      <div style="background:#071A35;border-radius:12px;padding:16px 20px;margin:16px 0;color:#fff;text-align:center">
        <div style="font-size:12px;color:#C9D2E3;letter-spacing:1px">PICKUP CODE</div>
        <div style="font-size:32px;letter-spacing:8px;color:#E8C878;font-family:monospace"><strong>${esc(b.pickup_code)}</strong></div>
        <div style="font-size:12px;color:#C9D2E3">Booking reference ${esc(b.reference)}</div>
      </div>
      <table style="font-size:14px;margin:6px 0 16px">${row('Vehicle', `${CLASS[b.vehicle_category] ?? b.vehicle_category}${model ? ` · ${model.trim()}` : ''}`)}${row('Pickup', b.pickup_location)}${row('Destination', b.destination)}${row('Pickup date', `${b.preferred_date ?? ''}${b.preferred_time ? ` at ${String(b.preferred_time).slice(0, 5)}` : ''}`)}${row('Return date', b.return_date)}${row('Amount paid', naira(b.quoted_amount_kobo ?? b.amount_paid_kobo))}</table>
      ${site ? `<p style="text-align:center;margin:20px 0"><a href="${esc(link)}" style="background:#D4AF37;color:#071A35;text-decoration:none;padding:13px 22px;border-radius:999px;font-weight:bold">View / print your booking receipt</a></p>` : ''}
      <p style="background:#F3F6FF;border-radius:10px;padding:12px 14px;font-size:14px"><strong>To collect your vehicle:</strong> show this receipt (on your phone or printed) and a valid photo ID at our office. Our staff will check your pickup code.</p>
    </div>
    <div style="background:#F7F8FA;padding:16px 26px;font-size:12px;color:#5A6477">LNK Imperial Logistics Ltd · ${esc(s.address || 'Ibadan, Oyo State')}<br>${esc(s.phone_primary || '07075127282')} · ${esc(s.phone_secondary || '09114741712')}${s.email ? ` · ${esc(s.email)}` : ''}</div>
  </div></div>`;
  const ok = await sendMail(b.email, `Booking receipt ${b.reference}: your car is booked`, html, s.email || undefined);
  if (!ok) { return json({ ok: true, emailSent: false, reason: 'The email could not be sent. Send the receipt on WhatsApp.' }); }
  await db.from('bookings').update({ confirmation_email_sent_at: new Date().toISOString() }).eq('id', b.id);
  return json({ ok: true, emailSent: true });
});
