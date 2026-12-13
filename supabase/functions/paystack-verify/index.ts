// GET ?reference=LNK-XXXXXX-XXXXX-PXXXXXXXX
// Called from the payment callback page to show the result. Verification happens server-side.
import { adminClient, corsHeaders, json, paymentsEnabled, verifyAndRecord } from '../_shared/common.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const db = adminClient();
  if (!(await paymentsEnabled(db))) return json({ error: 'Online payment is not enabled.' }, 503);
  const reference = new URL(req.url).searchParams.get('reference') ?? '';
  if (!/^LNK-\d{6}-[A-Z0-9]{5}-P[A-Z0-9]{8}$/.test(reference)) return json({ error: 'Invalid reference' }, 400);
  try {
    const r = await verifyAndRecord(db, reference);
    if (!r.ok) return json({ error: 'Payment not found' }, 404);
    return json({ status: r.status });
  } catch {
    return json({ error: 'Could not verify payment right now' }, 502);
  }
});
