// Staff confirm a vehicle-hire payment (after checking the bank app) and the customer is emailed
// "Your car is booked". Called from Admin → Bookings → "Confirm payment & email customer".
// Only signed-in admins can call it: the caller's login token is checked against public.is_admin().
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { adminClient, corsHeaders, json } from '../_shared/common.ts';
import { emailConfigured, esc, sendEmail, shell, tripRows, VEHICLE_NAMES } from '../_shared/email.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  // 1. The caller must be a signed-in admin
  const auth = req.headers.get('Authorization') ?? '';
  const userClient = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  const { data: isAdmin, error: authErr } = await userClient.rpc('is_admin');
  if (authErr || isAdmin !== true) return json({ error: 'Only staff can confirm bookings.' }, 403);

  const { booking_id, amount_naira, resend } = await req.json().catch(() => ({}));
  if (!booking_id) return json({ error: 'booking_id is required' }, 400);
  const db = adminClient();
  const { data: b, error } = await db.from('bookings').select('*').eq('id', booking_id).maybeSingle();
  if (error || !b) return json({ error: 'Booking not found' }, 404);
  if (b.status === 'cancelled') return json({ error: 'This booking was cancelled.' }, 409);
  if (!b.email) return json({ error: 'This booking has no email address. Contact the customer by phone or WhatsApp.' }, 409);

  // 2. Mark paid + confirmed (idempotent: a second click does not change the confirmation time)
  const update: Record<string, unknown> = { payment_status: 'paid', status: ['completed', 'on_hire'].includes(b.status) ? b.status : 'confirmed' };
  if (!b.payment_confirmed_at) update.payment_confirmed_at = new Date().toISOString();
  const amt = Number(amount_naira);
  if (amount_naira !== undefined && amount_naira !== null && amount_naira !== '') {
    if (!isFinite(amt) || amt <= 0) return json({ error: 'Enter a valid amount' }, 400);
    update.quoted_amount_kobo = Math.round(amt * 100);
  }
  const { data: nb, error: upErr } = await db.from('bookings').update(update).eq('id', b.id).select('*').single();
  if (upErr) return json({ error: upErr.message }, 500);

  // 3. Email the customer (once, unless staff ask to resend)
  if (nb.confirmation_email_sent_at && !resend) return json({ ok: true, emailSent: false, alreadySent: true, booking: nb });
  if (!emailConfigured()) return json({ ok: true, emailSent: false, reason: 'Email is not set up yet (RESEND_API_KEY / NOTIFY_FROM_EMAIL). The booking is confirmed; please tell the customer by phone or WhatsApp.', booking: nb });

  const { data: st } = await db.from('website_settings').select('key,value').eq('is_public', true);
  const s = Object.fromEntries((st ?? []).map((r: { key: string; value: string }) => [r.key, r.value]));
  const first = String(nb.full_name).split(' ')[0];
  const html = shell('Your car is booked ✓', `
    <p>Hello ${esc(first)},</p>
    <p>We have received your payment and your vehicle booking is <strong>confirmed</strong>.</p>
    ${tripRows(nb, VEHICLE_NAMES[nb.vehicle_category] ?? nb.vehicle_category)}
    <p>Our team will contact you before your pickup time with the driver and vehicle details. If anything changes, reply to this email or call/WhatsApp us on ${esc(s.phone_primary || '07075127282')} and quote your reference <strong>${esc(nb.reference)}</strong>.</p>
    <p>Thank you for choosing LNK Imperial Logistics.</p>`, s);
  try {
    await sendEmail(nb.email, `Your car is booked: ${nb.reference}`, html, s.email || undefined);
  } catch (e) {
    console.error(e);
    return json({ ok: true, emailSent: false, reason: 'The booking is confirmed but the email could not be sent. Please tell the customer by phone or WhatsApp.', booking: nb });
  }
  const { data: done } = await db.from('bookings').update({ confirmation_email_sent_at: new Date().toISOString() }).eq('id', b.id).select('*').single();
  return json({ ok: true, emailSent: true, booking: done ?? nb });
});
