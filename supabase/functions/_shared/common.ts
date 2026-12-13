// Shared helpers for LNK Imperial Logistics Edge Functions (Deno runtime)
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

export const corsHeaders = {
  'Access-Control-Allow-Origin': Deno.env.get('SITE_ORIGIN') ?? '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
};

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

// Service-role client: ONLY inside Edge Functions. Never ship this key to the browser.
export const adminClient = () =>
  createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });

export async function paymentsEnabled(db: ReturnType<typeof adminClient>): Promise<boolean> {
  if (!Deno.env.get('PAYSTACK_SECRET_KEY')) return false;
  const { data } = await db.from('website_settings').select('value').eq('key', 'paystack_enabled').maybeSingle();
  return data?.value === 'true';
}

export async function paystack(path: string, init: RequestInit = {}) {
  const res = await fetch(`https://api.paystack.co${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${Deno.env.get('PAYSTACK_SECRET_KEY')}`,
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.status === false) throw new Error(body.message ?? `Paystack HTTP ${res.status}`);
  return body;
}

// Verify a transaction with Paystack and record the result idempotently.
export async function verifyAndRecord(db: ReturnType<typeof adminClient>, reference: string) {
  const { data: txn, error } = await db.from('payment_transactions').select('*').eq('reference', reference).maybeSingle();
  if (error || !txn) return { ok: false, reason: 'unknown_reference' } as const;
  if (txn.status === 'success') return { ok: true, status: 'success', alreadyRecorded: true } as const;

  const v = await paystack(`/transaction/verify/${encodeURIComponent(reference)}`);
  const d = v.data;
  const amountMatches = Number(d.amount) === Number(txn.amount_kobo) && String(d.currency).toUpperCase() === txn.currency;
  const status = d.status === 'success' && amountMatches ? 'success'
    : d.status === 'success' && !amountMatches ? 'failed'
    : d.status === 'abandoned' ? 'abandoned'
    : d.status === 'reversed' ? 'reversed'
    : d.status === 'failed' ? 'failed' : 'initialized';

  // Only move forward from a non-final state (prevents duplicate processing)
  const { data: updated } = await db.from('payment_transactions')
    .update({
      status, channel: d.channel ?? null, paystack_transaction_id: d.id ?? null,
      paid_at: status === 'success' ? (d.paid_at ?? new Date().toISOString()) : null,
      last_event: { verified_at: new Date().toISOString(), gateway_response: d.gateway_response, amount: d.amount, currency: d.currency, amount_matches: amountMatches },
    })
    .eq('id', txn.id).neq('status', 'success')
    .select('id').maybeSingle();

  if (updated && status === 'success') {
    await db.from('bookings').update({ payment_status: 'paid' }).eq('id', txn.booking_id);
  } else if (updated && status === 'failed') {
    await db.from('bookings').update({ payment_status: 'failed' }).eq('id', txn.booking_id).neq('payment_status', 'paid');
  }
  return { ok: true, status, amountMatches } as const;
}
