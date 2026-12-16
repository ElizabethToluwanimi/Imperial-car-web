// Sends an email to staff when a booking or contact enquiry is inserted.
// Trigger: Supabase Dashboard → Database → Webhooks → create two webhooks
//   (INSERT on public.bookings, INSERT on public.contact_enquiries) → type "Supabase Edge Functions"
//   → notify-new-request, and add HTTP header  x-webhook-secret: <NOTIFY_WEBHOOK_SECRET>
// Email provider: Resend (https://resend.com). Requires RESEND_API_KEY, NOTIFY_FROM_EMAIL and
// either ADMIN_NOTIFY_EMAIL secret or website_settings.admin_notify_email.
// If not configured, the function does nothing — bookings are still saved and visible in the admin dashboard.
// Vehicle-hire customers also get a "Booking received: how to pay" email with the bank details.
import { adminClient } from '../_shared/common.ts';
import { emailConfigured, esc, sendEmail, shell, tripRows, VEHICLE_NAMES } from '../_shared/email.ts';

async function customerPaymentEmail(r: Record<string, any>) {
  if (r.service_type !== 'vehicle-hiring' || !r.email || !emailConfigured()) return;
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
  try { await sendEmail(r.email, `Booking received: ${r.reference}. How to pay`, html, s.email || undefined); } catch (e) { console.error(e); }
}

Deno.serve(async (req) => {
  const secret = Deno.env.get('NOTIFY_WEBHOOK_SECRET');
  if (!secret || req.headers.get('x-webhook-secret') !== secret) return new Response('Unauthorized', { status: 401 });

  const apiKey = Deno.env.get('RESEND_API_KEY');
  const from = Deno.env.get('NOTIFY_FROM_EMAIL');
  let to = Deno.env.get('ADMIN_NOTIFY_EMAIL') ?? '';
  if (!to) {
    const { data } = await adminClient().from('website_settings').select('value').eq('key', 'admin_notify_email').maybeSingle();
    to = data?.value ?? '';
  }
  const payload = await req.json();
  if (payload.table === 'bookings' && payload.type !== 'UPDATE') await customerPaymentEmail(payload.record ?? {});
  if (!apiKey || !from || !to) return new Response('Staff notifications not configured — skipped', { status: 200 });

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
    const sent = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ from, to: to.split(',').map((x) => x.trim()), subject: subj, html: body }) });
    return new Response(sent.ok ? 'Sent' : 'Email failed', { status: sent.ok ? 200 : 502 });
  }
  const subject = isBooking ? `New booking request ${r.reference} — ${r.service_type}` : `New website enquiry ${r.reference} — ${r.category}`;
  const rows = Object.entries(r)
    .filter(([k, v]) => v !== null && v !== '' && !['id', 'admin_notes', 'updated_at', 'quoted_amount_kobo', 'payment_status', 'payment_method', 'payer_name', 'payment_reported_at', 'payment_confirmed_at', 'confirmation_email_sent_at', 'receipt_path', 'amount_paid_kobo', 'pickup_code', 'receipt_issued_at'].includes(k))
    .map(([k, v]) => `<tr><td style="padding:4px 12px 4px 0;color:#5A6477">${esc(k.replace(/_/g, ' '))}</td><td style="padding:4px 0"><strong>${esc(v)}</strong></td></tr>`).join('');
  const html = `<div style="font-family:Arial,sans-serif;color:#172033"><h2 style="color:#071A35">${esc(subject)}</h2><table>${rows}</table>
    <p>Open the admin dashboard to review and update the status.</p></div>`;

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to: to.split(',').map((s) => s.trim()), subject, html }),
  });
  if (!res.ok) { console.error('email failed', await res.text()); return new Response('Email failed', { status: 502 }); }
  return new Response('sent', { status: 200 });
});
