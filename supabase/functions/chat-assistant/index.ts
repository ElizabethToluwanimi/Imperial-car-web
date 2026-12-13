// AI answers for the website chat assistant (optional layer).
// Secrets: ANTHROPIC_API_KEY (required). Optional: CHAT_MODEL (default claude-haiku-5-5).
// Deploy: supabase functions deploy chat-assistant   then set chatAI: true in public/assets/js/config.js
// The model only sees public business information and is told never to invent prices or availability.
import { adminClient, corsHeaders, json } from '../_shared/common.ts';

const hits = new Map<string, { n: number; t: number }>();   // best-effort rate limit per IP (per instance)
function limited(ip: string) {
  const now = Date.now(); const h = hits.get(ip);
  if (!h || now - h.t > 60_000) { hits.set(ip, { n: 1, t: now }); return false; }
  h.n++; return h.n > 12;   // 12 messages per minute per visitor
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const key = Deno.env.get('ANTHROPIC_API_KEY');
  if (!key) return json({ error: 'AI chat not configured' }, 503);
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
  if (limited(ip)) return json({ error: 'Too many messages, please wait a moment.' }, 429);

  let body: { messages?: { role: string; content: string }[] };
  try { body = await req.json(); } catch { return json({ error: 'Invalid request' }, 400); }
  const messages = (body.messages ?? [])
    .filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .slice(-10)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 800) }));
  while (messages.length && messages[0].role !== 'user') messages.shift();
  if (!messages.length || messages[messages.length - 1].role !== 'user') return json({ error: 'No question' }, 400);

  // Live public business facts
  const db = adminClient();
  const [{ data: settings }, { data: vehicles }, { data: prices }] = await Promise.all([
    db.from('website_settings').select('key,value').eq('is_public', true),
    db.from('vehicle_categories').select('name,type_label,description,passenger_capacity,price_amount,price_unit,price_display').eq('is_active', true).order('sort_order'),
    db.from('route_prices').select('vehicle_class,route,price_min,price_max').eq('is_active', true).order('sort_order'),
  ]);
  const routeList = (prices ?? []).map((r) => `- ${r.vehicle_class}: ${r.route}: ₦${Number(r.price_min).toLocaleString('en-NG')}${r.price_max ? ` – ₦${Number(r.price_max).toLocaleString('en-NG')}` : ''} per trip`).join('\n');
  const st = Object.fromEntries((settings ?? []).map((r) => [r.key, r.value]));
  const fleet = (vehicles ?? []).map((v) => `- ${v.name}${v.type_label ? ` (${v.type_label})` : ''}${v.passenger_capacity ? `, ${v.passenger_capacity} seats` : ''}${v.price_amount ? `, ₦${Number(v.price_amount).toLocaleString('en-NG')} ${v.price_unit}` : (v.price_display ? `, ${v.price_display}` : ', price on request')}`).join('\n');

  const system = `You are "LNK Assistant", the friendly website assistant for LNK Imperial Logistics Ltd in Ibadan, Nigeria.
Answer briefly (2–5 short sentences), warmly and in plain English. Nigerian customers may write in Pidgin; reply in simple English.
ONLY use the facts below. Never invent prices, availability, opening hours, discounts, coverage areas, delivery times, company history or policies.
If something is not listed, say the team will confirm it and suggest sending a request at /book/ or messaging on WhatsApp.
A booking request is NOT a confirmed reservation; the team confirms availability, price and payment details. No payment is taken on the website.
Do not collect personal details in chat; direct people to the booking form or WhatsApp. Stay on topic (LNK's services); politely decline unrelated requests.

FACTS
Services: vehicle hiring (personal, business, family, group, events, airport runs; driver on request), freight trucking (goods/cargo, collection and delivery arranged per request), car detailing (interior, exterior, full detailing, maintenance cleans), supply chain services (transport coordination, goods movement, corporate/staff transport).
Address: ${st.address ?? 'Block 3, Jeje Bus Stop, Beside Total Gas Station, Ife-Ibadan Express Road, Alakia, Ibadan, Oyo State'}
Phones: ${st.phone_primary ?? '07075127282'}, ${st.phone_secondary ?? '09114741712'}. WhatsApp: +${st.whatsapp_number ?? '2347075127282'}. Email: ${st.email ?? 'info@lnkimperial.net'}
${st.opening_hours ? `Opening hours: ${st.opening_hours}` : 'Opening hours: not published — ask the team.'}
Social: Facebook, Instagram (@lnk_imperiallogistics), TikTok (@lnkimperial.logis).
Vehicles currently listed:
${fleet || '- saloon cars, SUVs, luxury vehicles, family minivans, passenger buses (details on request)'}
Vehicle classes: Sedan = 2012–2015 Toyota Camry/Avalon, Hyundai Elantra/Sonata, Honda Accord/Civic and similar. Mini SUV = Toyota RAV4/Venza, Honda CR-V, Hyundai Tucson/Santa Fe and similar. SUV = Toyota Highlander/Prado, Lexus GX460, Kia Sorento and similar. Space Bus = Toyota Sienna, Honda Odyssey, Kia Carnival and similar.
Route price list from Ibadan, per trip (final price confirmed on booking):
${routeList || '- not published; quote on request'}`;

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: Deno.env.get('CHAT_MODEL') ?? 'claude-haiku-5-5', max_tokens: 350, system, messages }),
  });
  if (!res.ok) { console.error('anthropic', res.status, await res.text()); return json({ error: 'AI unavailable' }, 502); }
  const out = await res.json();
  const reply = (out.content ?? []).filter((c: { type: string }) => c.type === 'text').map((c: { text: string }) => c.text).join('\n').trim();
  return json({ reply: reply || 'Our team will be happy to help — please send a request or message us on WhatsApp.' });
});
