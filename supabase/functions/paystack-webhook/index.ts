// Paystack webhook receiver. Configure in Paystack Dashboard → Settings → API Keys & Webhooks:
//   https://<project-ref>.supabase.co/functions/v1/paystack-webhook
// Deploy with --no-verify-jwt (Paystack does not send a Supabase JWT); authenticity is checked
// with the x-paystack-signature HMAC-SHA512 header instead, then re-verified with Paystack's API.
import { adminClient, verifyAndRecord } from '../_shared/common.ts';

async function hmacSha512Hex(secret: string, payload: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-512' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function timingSafeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  const secret = Deno.env.get('PAYSTACK_SECRET_KEY');
  if (!secret) return new Response('Payments not configured', { status: 503 });

  const raw = await req.text();
  const signature = req.headers.get('x-paystack-signature') ?? '';
  const expected = await hmacSha512Hex(secret, raw);
  if (!timingSafeEqual(signature, expected)) return new Response('Invalid signature', { status: 401 });

  let event: { event?: string; data?: { reference?: string } };
  try { event = JSON.parse(raw); } catch { return new Response('Bad payload', { status: 400 }); }

  const reference = event.data?.reference;
  if (reference && ['charge.success', 'charge.failed', 'refund.processed'].includes(event.event ?? '')) {
    try {
      // Never trust the webhook body alone: verify the transaction server-to-server.
      await verifyAndRecord(adminClient(), reference);
    } catch (e) {
      console.error('verify failed', reference, e);
      return new Response('Retry later', { status: 500 }); // Paystack will retry
    }
  }
  return new Response('ok', { status: 200 });
});
