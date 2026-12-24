// Sends an email to staff when a booking or contact enquiry is inserted.
// Trigger: Supabase Dashboard → Database → Webhooks → create two webhooks
//   (INSERT on public.bookings, INSERT on public.contact_enquiries) → type "Supabase Edge Functions"
//   → notify-new-request, and add HTTP header  x-webhook-secret: <NOTIFY_WEBHOOK_SECRET>
// Self-contained (no shared files), so it can be pasted into Supabase > Edge Functions > Deploy a new function.
// Email goes out from the company mailbox over SMTP (secrets below), to ADMIN_NOTIFY_EMAIL or website_settings.admin_notify_email.
// If not configured, the function does nothing — bookings are still saved and visible in the admin dashboard.
// Vehicle-hire customers also get a "Booking received: how to pay" email with the bank details.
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

const adminClient = () => createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const ngn = (kobo: number | null) => kobo ? `₦${(kobo / 100).toLocaleString('en-NG')}` : '';
const row = (k: string, v: unknown) => v ? `<tr><td style="padding:6px 16px 6px 0;color:#5A6477">${esc(k)}</td><td style="padding:6px 0"><strong>${esc(v)}</strong></td></tr>` : '';

function shell(title: string, body: string, s: Record<string, string>) {
  return `<div style="background:#F7F8FA;padding:24px 12px;font-family:Arial,Helvetica,sans-serif;color:#172033">
  <div style="max-width:560px;margin:0 auto;background:#fff;border-radius:14px;overflow:hidden;border:1px solid #E3E6EC">
    <div style="background:#071A35;padding:22px 26px;color:#fff"><div style="font-size:20px"><strong>LNK</strong> <span style="color:#D4AF37;font-style:italic">Imperial</span></div><div style="font-size:11px;letter-spacing:2px;color:#C9D2E3">LOGISTICS LTD</div></div>
    <div style="padding:26px"><h1 style="font-size:22px;color:#071A35;margin:0 0 14px">${esc(title)}</h1>${body}</div>
    <div style="background:#F7F8FA;padding:16px 26px;font-size:12px;color:#5A6477">LNK Imperial Logistics Ltd · ${esc(s.address || 'Ibadan, Oyo State')}<br>${esc(s.phone_primary || '07075127282')} · ${esc(s.phone_secondary || '09114741712')}${s.email ? ` · ${esc(s.email)}` : ''}</div>
  </div></div>`;
}

function tripRows(b: Record<string, any>, vehicleName: string) {
  return `<table style="font-size:14px;margin:6px 0 18px">${row('Reference', b.reference)}${row('Vehicle', vehicleName)}${row('Pickup', b.pickup_location)}${row('Destination', b.destination)}${row('Pickup date', b.preferred_date)}${row('Pickup time', b.preferred_time ? String(b.preferred_time).slice(0, 5) : '')}${row('Return date', b.return_date)}${row('Amount', ngn(b.quoted_amount_kobo))}</table>`;
}

const VEHICLE_NAMES: Record<string, string> = { 'sedan': 'Sedan', 'mini-suv': 'Mini SUV', 'suv': 'SUV', 'space-bus': 'Space Bus', 'bentley-bentayga': 'Bentley Bentayga', 'foton-bus': 'Foton High-Roof Bus', 'not-sure': 'To be advised' };


async function customerPaymentEmail(r: Record<string, any>) {
  if (r.service_type !== 'vehicle-hiring' || !r.email || !emailReady()) return;
  const { data: st } = await adminClient().from('website_settings').select('key,value').eq('is_public', true);
  const s = Object.fromEntries((st ?? []).map((x: { key: string; value: string }) => [x.key, x.value]));
  if (!s.bank_account_number) return;
  const html = shell('Booking received: how to pay', `
    <p>Hello ${esc(String(r.full_name).split(' ')[0])},</p>
    <p>Thank you for booking with LNK Imperial Logistics. To secure your vehicle, please pay by bank transfer:</p>
    <div style="background:#071A35;color:#fff;border-radius:12px;padding:16px 20px;margin:12px 0 18px">
      <div style="font-size:12px;color:#C9D2E3">Bank</div><div style="font-size:16px"><strong>${esc(s.bank_name)}</strong></div>
      <div style="font-size:12px;color:#C9D2E3;margin-top:8px">Account number</div><div style="font-size:22px;letter-spacing:1px;color:#E8C878"><strong>${esc(s.bank_account_number)}</strong></div>
      <div style="font-size:12px;color:#C9D2E3;margin-top:8px">Account name</div><div style="font-size:16px"><strong>${esc(s.bank_account_name)}</strong></div>
      <div style="font-size:12px;color:#C9D2E3;margin-top:8px">Transfer description</div><div style="font-size:16px"><strong>${esc(r.reference)}</strong></div>
    </div>
    ${tripRows(r, VEHICLE_NAMES[r.vehicle_category] ?? r.vehicle_category)}
    <p>After paying, <strong>upload your transfer receipt</strong> on the booking page. Once we confirm your payment, we send you your <strong>booking receipt</strong> with a pickup code. Show it with a valid ID at our office to collect your car.</p>`, s);
  await sendMail(r.email, `Booking received: ${r.reference}. How to pay`, html, s.email || undefined);
}

Deno.serve(async (req) => {
  const secret = Deno.env.get('NOTIFY_WEBHOOK_SECRET');
  if (!secret || req.headers.get('x-webhook-secret') !== secret) return new Response('Unauthorized', { status: 401 });

  let to = Deno.env.get('ADMIN_NOTIFY_EMAIL') ?? '';
  if (!to) {
    const { data } = await adminClient().from('website_settings').select('value').eq('key', 'admin_notify_email').maybeSingle();
    to = data?.value ?? '';
  }
  const payload = await req.json();
  if (payload.table === 'bookings' && payload.type !== 'UPDATE') await customerPaymentEmail(payload.record ?? {});
  if (!emailReady() || !to) return new Response('Staff notifications not configured — skipped', { status: 200 });

  const r = payload.record ?? {};
  const isBooking = payload.table === 'bookings';

  // Booking updated: only alert staff when a customer has just uploaded a payment receipt
  if (payload.type === 'UPDATE') {
    const old = payload.old_record ?? {};
    if (!isBooking || r.payment_status !== 'payment_submitted' || (old.payment_status === 'payment_submitted' && old.receipt_path === r.receipt_path)) return new Response('Ignored', { status: 200 });
    let proof = '';
    if (r.receipt_path) { const { data } = await adminClient().storage.from('payment-receipts').createSignedUrl(r.receipt_path, 60 * 60 * 24 * 3); proof = data?.signedUrl ?? ''; }
    const amt = r.amount_paid_kobo ? `₦${Math.round(r.amount_paid_kobo / 100).toLocaleString('en-NG')}` : 'an amount';
    const subj = `Payment receipt uploaded: ${r.reference} (${amt})`;
    const body = `<div style="font-family:Arial,sans-serif;color:#172033"><h2 style="color:#071A35">${esc(subj)}</h2>
      <p><strong>${esc(r.full_name)}</strong> (${esc(r.phone)}) says they paid <strong>${esc(amt)}</strong> from an account named <strong>${esc(r.payer_name)}</strong> for booking <strong>${esc(r.reference)}</strong>.</p>
      ${proof ? `<p><a href="${esc(proof)}">Open the uploaded receipt</a> (link works for 3 days)</p>` : ''}
      <p><strong>Next:</strong> check the bank app for a transfer with reference ${esc(r.reference)}. If the money is there, open Admin → Bookings → ${esc(r.reference)} and click <em>Confirm payment &amp; issue receipt</em>.</p></div>`;
    const sent = await sendMail(to, subj, body);
    return new Response(sent ? 'Sent' : 'Email failed', { status: sent ? 200 : 502 });
  }
  const subject = isBooking ? `New booking request ${r.reference} — ${r.service_type}` : `New website enquiry ${r.reference} — ${r.category}`;
  const rows = Object.entries(r)
    .filter(([k, v]) => v !== null && v !== '' && !['id', 'admin_notes', 'updated_at', 'quoted_amount_kobo', 'payment_status', 'payment_method', 'payer_name', 'payment_reported_at', 'payment_confirmed_at', 'confirmation_email_sent_at', 'receipt_path', 'amount_paid_kobo', 'pickup_code', 'receipt_issued_at'].includes(k))
    .map(([k, v]) => `<tr><td style="padding:4px 12px 4px 0;color:#5A6477">${esc(k.replace(/_/g, ' '))}</td><td style="padding:4px 0"><strong>${esc(v)}</strong></td></tr>`).join('');
  const html = `<div style="font-family:Arial,sans-serif;color:#172033"><h2 style="color:#071A35">${esc(subject)}</h2><table>${rows}</table>
    <p>Open the admin dashboard to review and update the status.</p></div>`;

  const ok = await sendMail(to, subject, html);
  if (!ok) { return new Response('Email failed', { status: 502 }); }
  return new Response('sent', { status: 200 });
});
