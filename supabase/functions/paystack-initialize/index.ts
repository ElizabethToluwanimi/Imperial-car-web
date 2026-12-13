// POST { booking_reference, phone, email }
// Starts a Paystack payment for a CONFIRMED booking whose amount was set by staff.
// The amount always comes from the database — never from the browser.
// Inactive until PAYSTACK_SECRET_KEY is set AND website_settings.paystack_enabled = 'true'.
import { adminClient, corsHeaders, json, paymentsEnabled, paystack } from '../_shared/common.ts';

const normPhone = (p: string) => String(p ?? '').replace(/[\s\-().]/g, '').replace(/^\+?234/, '0');

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const db = adminClient();
  if (!(await paymentsEnabled(db))) {
    return json({ error: 'Online payment is not enabled. Payment arrangements will be communicated after your booking enquiry.' }, 503);
  }

  let body: { booking_reference?: string; phone?: string; email?: string };
  try { body = await req.json(); } catch { return json({ error: 'Invalid request' }, 400); }
  const ref = String(body.booking_reference ?? '').trim().toUpperCase();
  if (!/^LNK-\d{6}-[A-Z0-9]{5}$/.test(ref)) return json({ error: 'Invalid booking reference' }, 400);

  const { data: booking } = await db.from('bookings')
    .select('id, reference, phone, email, status, quoted_amount_kobo, payment_status')
    .eq('reference', ref).maybeSingle();

  // Same generic message for "not found" and "phone mismatch" so references can't be probed.
  if (!booking || normPhone(booking.phone) !== normPhone(body.phone ?? '')) return json({ error: 'Booking not found' }, 404);
  if (booking.status !== 'confirmed') return json({ error: 'This booking has not been confirmed for payment yet.' }, 409);
  if (!booking.quoted_amount_kobo) return json({ error: 'No amount has been set for this booking yet.' }, 409);
  if (booking.payment_status === 'paid') return json({ error: 'This booking has already been paid.' }, 409);

  const email = String(body.email ?? booking.email ?? '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return json({ error: 'A valid email address is required for card payments.' }, 400);

  // Duplicate prevention: reuse a recent pending transaction for the same booking & amount.
  const since = new Date(Date.now() - 30 * 60 * 1000).toISOString();
  const { data: pending } = await db.from('payment_transactions')
    .select('reference, authorization_url, amount_kobo')
    .eq('booking_id', booking.id).eq('status', 'initialized').eq('amount_kobo', booking.quoted_amount_kobo)
    .gte('created_at', since).order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (pending?.authorization_url) return json({ authorization_url: pending.authorization_url, reference: pending.reference });

  const payRef = `${booking.reference}-P${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const { error: insErr } = await db.from('payment_transactions').insert({
    booking_id: booking.id, reference: payRef, amount_kobo: booking.quoted_amount_kobo, currency: 'NGN', status: 'initialized',
  });
  if (insErr) return json({ error: 'Could not start payment' }, 500);

  try {
    const init = await paystack('/transaction/initialize', {
      method: 'POST',
      body: JSON.stringify({
        email, amount: booking.quoted_amount_kobo, currency: 'NGN', reference: payRef,
        callback_url: Deno.env.get('PAYSTACK_CALLBACK_URL') ?? undefined,
        metadata: { booking_reference: booking.reference },
      }),
    });
    await db.from('payment_transactions').update({ authorization_url: init.data.authorization_url, access_code: init.data.access_code }).eq('reference', payRef);
    await db.from('bookings').update({ payment_status: 'awaiting_payment' }).eq('id', booking.id).neq('payment_status', 'paid');
    return json({ authorization_url: init.data.authorization_url, reference: payRef });
  } catch (e) {
    await db.from('payment_transactions').update({ status: 'failed', last_event: { init_error: String(e) } }).eq('reference', payRef);
    return json({ error: 'Payment could not be started. Please contact us.' }, 502);
  }
});
