// Shared email template helpers (the deployed functions carry their own copies and send over SMTP).
export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

const ngn = (kobo: number | null) => kobo ? `₦${(kobo / 100).toLocaleString('en-NG')}` : '';
const row = (k: string, v: unknown) => v ? `<tr><td style="padding:6px 16px 6px 0;color:#5A6477">${esc(k)}</td><td style="padding:6px 0"><strong>${esc(v)}</strong></td></tr>` : '';

export function shell(title: string, body: string, s: Record<string, string>) {
  return `<div style="background:#F7F8FA;padding:24px 12px;font-family:Arial,Helvetica,sans-serif;color:#172033">
  <div style="max-width:560px;margin:0 auto;background:#fff;border-radius:14px;overflow:hidden;border:1px solid #E3E6EC">
    <div style="background:#071A35;padding:22px 26px;color:#fff"><div style="font-size:20px"><strong>LNK</strong> <span style="color:#D4AF37;font-style:italic">Imperial</span></div><div style="font-size:11px;letter-spacing:2px;color:#C9D2E3">LOGISTICS LTD</div></div>
    <div style="padding:26px"><h1 style="font-size:22px;color:#071A35;margin:0 0 14px">${esc(title)}</h1>${body}</div>
    <div style="background:#F7F8FA;padding:16px 26px;font-size:12px;color:#5A6477">LNK Imperial Logistics Ltd · ${esc(s.address || 'Ibadan, Oyo State')}<br>${esc(s.phone_primary || '07075127282')} · ${esc(s.phone_secondary || '09114741712')}${s.email ? ` · ${esc(s.email)}` : ''}</div>
  </div></div>`;
}

export function tripRows(b: Record<string, any>, vehicleName: string) {
  return `<table style="font-size:14px;margin:6px 0 18px">${row('Reference', b.reference)}${row('Vehicle', vehicleName)}${row('Pickup', b.pickup_location)}${row('Destination', b.destination)}${row('Pickup date', b.preferred_date)}${row('Pickup time', b.preferred_time ? String(b.preferred_time).slice(0, 5) : '')}${row('Return date', b.return_date)}${row('Amount', ngn(b.quoted_amount_kobo))}</table>`;
}

export const VEHICLE_NAMES: Record<string, string> = { 'sedan': 'Sedan', 'mini-suv': 'Mini SUV', 'suv': 'SUV', 'space-bus': 'Space Bus', 'bentley-bentayga': 'Bentley Bentayga', 'foton-bus': 'Foton High-Roof Bus', 'not-sure': 'To be advised' };
