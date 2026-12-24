/* LNK Imperial Logistics: booking receipt / pickup voucher page (/receipt/?ref=...&code=...) */
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const wrap = $('[data-receipt]'), find = $('[data-receipt-find]');
  if (!wrap) return;
  const params = new URLSearchParams(location.search);
  const CLASS = { 'sedan': 'Sedan', 'mini-suv': 'Mini SUV', 'suv': 'SUV', 'space-bus': 'Space Bus', 'bentley-bentayga': 'Bentley Bentayga', 'foton-bus': 'Foton High-Roof Bus', 'not-sure': 'To be advised' };
  const naira = k => k ? `₦${Math.round(k / 100).toLocaleString('en-NG')}` : '—';
  const day = d => d ? new Date(d + (d.length === 10 ? 'T12:00:00' : '')).toLocaleDateString('en-NG', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }) : '—';
  const logo = (document.querySelector('.brand img') || {}).src || '';

  function showFind(msg) {
    wrap.innerHTML = msg ? `<div class="receipt-error">${msg}</div>` : '';
    find.hidden = false;
    if (params.get('ref')) find.elements.ref.value = params.get('ref');
  }
  find.addEventListener('submit', e => {
    e.preventDefault();
    const u = new URL(location.href);
    u.searchParams.set('ref', find.elements.ref.value.trim().toUpperCase());
    u.searchParams.set('code', find.elements.code.value.trim().toUpperCase());
    location.href = u.href;
  });

  async function load() {
    const ref = (params.get('ref') || '').trim(), code = (params.get('code') || '').trim();
    if (!ref || !code) return showFind('');
    if (!window.LNK || !window.LNK.configured) return showFind('Receipts are not available right now. Please call us.');
    try {
      const r = await window.LNK.rest('rpc/get_booking_receipt', { method: 'POST', body: { p_reference: ref, p_code: code } });
      if (!r || !r.reference) return showFind('We could not find a confirmed booking with that reference and pickup code. Please check them, or call us.');
      render(r);
    } catch (e) { showFind('We could not load your receipt just now. Please check your connection and try again.'); }
  }

  function render(r) {
    const model = (String(r.notes || '').match(/Preferred model: ([^·\n]+)/) || [])[1];
    const colour = (String(r.notes || '').match(/Preferred colour: ([^·\n]+)/) || [])[1];
    const rows = [
      ['Customer', r.full_name], ['Phone', r.phone],
      ['Vehicle', `${CLASS[r.vehicle_category] || r.vehicle_category || '—'}${model ? ` · ${model.trim()}` : ''}${colour ? ` · ${colour.trim()}` : ''}`],
      ['Pickup', `${r.pickup_location || '—'}`], ['Destination', r.destination || '—'],
      ['Pickup date', `${day(r.preferred_date)}${r.preferred_time ? ` at ${String(r.preferred_time).slice(0, 5)}` : ''}`],
      ['Return date', day(r.return_date)], ['Passengers', r.passengers || '—'], ['Driver', r.driver_required || '—'],
    ];
    document.title = `Booking receipt ${r.reference} | LNK Imperial Logistics Ltd`;
    wrap.innerHTML = `<article class="receipt">
      <header class="receipt__head">
        ${logo ? `<img src="${esc(logo)}" alt="LNK Imperial Logistics Ltd" class="receipt__logo">` : ''}
        <div><strong>LNK Imperial Logistics Ltd</strong><span>${esc(wrap.dataset.address)}</span><span>${esc(wrap.dataset.phones)} · ${esc(wrap.dataset.email)}</span></div>
      </header>
      <div class="receipt__title"><h1>Booking receipt</h1><span class="receipt__paid">PAID</span></div>
      <div class="receipt__codes">
        <div><span>Booking reference</span><strong>${esc(r.reference)}</strong></div>
        <div class="receipt__pickup"><span>Pickup code</span><strong>${esc(r.pickup_code)}</strong></div>
      </div>
      <dl class="receipt__rows">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      <div class="receipt__total"><div><span>Amount paid</span><strong>${naira(r.amount_kobo)}</strong></div><div><span>Paid by</span><strong>${esc(r.payer_name || r.full_name)}</strong></div><div><span>Confirmed</span><strong>${day((r.paid_at || '').slice(0, 10))}</strong></div></div>
      <div class="receipt__note"><strong>To collect your vehicle:</strong> show this receipt (on your phone or printed) and a valid photo ID at our office. Our staff will check the pickup code. Please keep this receipt until your hire is completed.</div>
      ${r.status === 'completed' ? '<div class="receipt__done">This hire has been completed.</div>' : ''}
      <footer class="receipt__foot">Issued ${day((r.issued_at || '').slice(0, 10))} · Thank you for choosing LNK Imperial Logistics.</footer>
    </article>
    <div class="receipt-actions"><button class="btn btn--navy" type="button" onclick="window.print()">Print or save as PDF</button> <a class="btn btn--outline" href="${(window.LNKpageUrl ? window.LNKpageUrl('track/') : '/track/')}?ref=${encodeURIComponent(r.reference)}">Track this booking</a></div>`;
  }
  load();
})();
