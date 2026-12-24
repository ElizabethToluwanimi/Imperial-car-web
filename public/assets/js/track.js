/* LNK Imperial Logistics: Track my booking (/track/?ref=...)
   Booking reference + phone number -> status, live countdown (pickup / return / overdue), receipt, payment upload. */
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const form = $('[data-track-form]'), out = $('[data-track-out]'), msg = $('.track-msg');
  if (!form) return;
  const CLASS = { 'sedan': 'Sedan', 'mini-suv': 'Mini SUV', 'suv': 'SUV', 'space-bus': 'Space Bus', 'bentley-bentayga': 'Bentley Bentayga', 'foton-bus': 'Foton High-Roof Bus', 'not-sure': 'To be advised' };
  const SERVICE = { 'vehicle-hiring': 'Vehicle hire', 'freight-logistics': 'Freight trucking', 'car-detailing': 'Car detailing', 'supply-chain': 'Supply chain', 'general': 'General enquiry' };
  const naira = k => `₦${Math.round(k / 100).toLocaleString('en-NG')}`;
  const lagosAt = (date, time) => new Date(`${date}T${(time || '08:00').slice(0, 5)}:00+01:00`);
  const fmt = d => d.toLocaleString('en-NG', { timeZone: 'Africa/Lagos', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  const fmtDay = d => new Date(`${d}T12:00:00+01:00`).toLocaleDateString('en-NG', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  const pageUrl = p => (window.LNKpageUrl ? window.LNKpageUrl(p) : `/${p}`);
  let timer = null, skew = 0;

  // remember the last booking on this device only (convenience; nothing is sent anywhere)
  const params = new URLSearchParams(location.search);
  try { const last = JSON.parse(localStorage.getItem('lnk-track') || 'null'); if (last && (!params.get('ref') || params.get('ref').toUpperCase() === last.ref)) { form.elements.ref.value = last.ref; form.elements.phone.value = last.phone; } } catch (e) { /* storage unavailable */ }
  if (params.get('ref')) form.elements.ref.value = params.get('ref').toUpperCase();

  form.addEventListener('submit', e => { e.preventDefault(); lookup(); });
  if (form.elements.ref.value && form.elements.phone.value) lookup();

  async function lookup() {
    const ref = form.elements.ref.value.trim().toUpperCase(), phone = form.elements.phone.value.trim();
    msg.className = 'track-msg'; msg.textContent = '';
    if (!/^LNK-[A-Z0-9-]{4,}$/.test(ref)) { msg.className = 'track-msg err'; msg.textContent = 'Please enter your booking reference, e.g. LNK-261224-AB12C.'; return; }
    if (phone.replace(/\D/g, '').length < 10) { msg.className = 'track-msg err'; msg.textContent = 'Please enter the phone number you booked with.'; return; }
    if (!window.LNK || !window.LNK.configured) { msg.className = 'track-msg err'; msg.textContent = 'Tracking is not available right now. Please call us.'; return; }
    const btn = $('button', form); btn.disabled = true; btn.textContent = 'Checking…';
    try {
      const b = await window.LNK.rest('rpc/track_booking', { method: 'POST', body: { p_reference: ref, p_phone: phone } });
      if (!b || !b.reference) { out.innerHTML = ''; msg.className = 'track-msg err'; msg.textContent = 'We could not find a booking with that reference and phone number. Please check both and try again.'; return; }
      try { localStorage.setItem('lnk-track', JSON.stringify({ ref, phone })); } catch (e) { /* ignore */ }
      skew = b.server_now ? Date.parse(b.server_now) - Date.now() : 0;
      render(b, phone);
    } catch (e) { msg.className = 'track-msg err'; msg.textContent = 'We could not check your booking just now. Please check your connection and try again.'; }
    finally { btn.disabled = false; btn.textContent = 'Track booking'; }
  }

  const span = ms => {
    const m = Math.max(0, Math.floor(ms / 60000)), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mm = m % 60;
    return d ? `${d}d ${h}h ${mm}m` : h ? `${h}h ${mm}m` : `${mm}m`;
  };

  function render(b, phone) {
    clearInterval(timer);
    const hire = b.service_type === 'vehicle-hiring';
    const notes = String(b.notes || '');
    const model = (notes.match(/Preferred model: ([^·\n]+)/) || [])[1];
    const trip = (notes.match(/Trip: ([^·\n]+)/) || [])[1];
    const web = notes.match(/Website price: ₦([\d,]+) \(([^)]+)\)/);
    const paid = b.payment_status === 'paid';
    const st = b.status;
    // timeline
    const steps = hire ? [
      ['Booked', true, ''],
      [b.payment_status === 'payment_submitted' ? 'Receipt received, being checked' : paid ? 'Payment confirmed' : 'Waiting for payment', paid, b.payment_status !== 'paid'],
      ['Car ready for pickup', paid && st !== 'cancelled', paid && st === 'confirmed'],
      ['On hire', st === 'on_hire' || st === 'completed', st === 'on_hire'],
      ['Returned', st === 'completed', false],
    ] : [['Request received', true, ''], ['Being reviewed', ['under_review', 'confirmed', 'completed'].includes(st), st === 'new' || st === 'under_review'], ['Confirmed', ['confirmed', 'completed'].includes(st), st === 'confirmed'], ['Completed', st === 'completed', false]];
    const rows = [
      ['Service', SERVICE[b.service_type] || b.service_type],
      hire && ['Vehicle', `${CLASS[b.vehicle_category] || b.vehicle_category || '—'} · ${b.assigned_vehicle || (model ? model.trim() : 'any model')}`],
      hire && trip && ['Trip', trip.trim()],
      ['Pickup', `${b.pickup_location || '—'}`],
      ['Pickup date', `${b.preferred_date ? fmtDay(b.preferred_date) : '—'}${b.preferred_time ? `, ${String(b.preferred_time).slice(0, 5)}` : ''}`],
      hire && (b.hire_hours ? ['Hire length', `${b.hire_hours} hour${b.hire_hours > 1 ? 's' : ''} (from handover)`] : ['Return', `${b.return_date ? fmtDay(b.return_date) : '—'}, ${String(b.return_time || b.default_return_time || '18:00').slice(0, 5)}`]),
      hire && (b.amount_kobo || web) && ['Amount', b.amount_kobo ? naira(b.amount_kobo) : `₦${web[1]}`],
    ].filter(Boolean);

    out.innerHTML = `<article class="track-card">
      <header class="track-card__head"><div><span>Booking</span><strong>${esc(b.reference)}</strong></div><span class="track-status s-${esc(st)}">${esc(st === 'on_hire' ? 'On hire' : st.replace('_', ' '))}</span></header>
      ${st === 'cancelled' ? '<div class="track-banner bad">This booking was cancelled. Please contact us if you have questions.</div>' : ''}
      <ol class="track-steps">${steps.map(([label, done, now]) => `<li class="${done ? 'done' : ''}${now ? ' now' : ''}"><i></i><span>${esc(label)}</span></li>`).join('')}</ol>
      <div class="track-clock" data-clock hidden></div>
      <dl class="track-rows">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      <div data-track-pay></div>
      <div class="btn-row track-actions">
        ${b.pickup_code ? `<a class="btn btn--navy" href="${pageUrl('receipt/')}?ref=${encodeURIComponent(b.reference)}&code=${encodeURIComponent(b.pickup_code)}">View booking receipt</a>` : ''}
        <a class="btn btn--outline" href="tel:07075127282">Call us</a>
        <a class="btn btn--whatsapp" href="${window.LNK.waLink('hiring', `Hello LNK Imperial Logistics Ltd. I'm checking on my booking ${b.reference}.`)}" target="_blank" rel="noopener">WhatsApp</a>
      </div>
    </article>`;

    // still waiting for payment: show bank details + receipt upload right here
    if (hire && ['awaiting_payment', 'failed'].includes(b.payment_status) && st !== 'cancelled' && window.LNKpaymentBlock) {
      const quote = web ? { kind: 'exact', total: Number(web[1].replace(/,/g, '')), breakdown: web[2], trip: (trip || '').trim() } : null;
      window.LNKpaymentBlock($('[data-track-pay]', out), b.reference, { phone, email: b.email, full_name: b.full_name, vehicle_category: b.vehicle_category, destination: b.destination }, quote);
    } else if (b.payment_status === 'payment_submitted') {
      $('[data-track-pay]', out).innerHTML = '<div class="track-banner">We have your payment receipt and are checking it against our account. You will receive your booking receipt once it is confirmed.</div>';
    }

    // live countdown
    const clock = $('[data-clock]', out);
    const fee = Number(b.late_fee_per_hour || 0);
    const tick = () => {
      const now = Date.now() + skew;
      let html = '';
      if (hire && st === 'confirmed' && paid && b.preferred_date) {
        const at = lagosAt(b.preferred_date, b.preferred_time);
        html = at > now ? `<span>Pickup in</span><strong>${span(at - now)}</strong><small>${esc(fmt(at))} · bring your booking receipt and a valid ID</small>`
          : `<span>Pickup</span><strong>Today</strong><small>Your car is ready. Bring your booking receipt and a valid ID.</small>`;
      } else if (hire && st === 'on_hire' && b.due_back_at) {
        const due = new Date(b.due_back_at);
        if (due > now) {
          const left = due - now;
          html = `<span>Return in</span><strong class="${left < 36e5 ? 'warn' : ''}">${span(left)}</strong><small>Due back ${esc(fmt(due))}${fee ? ` · late returns ₦${fee.toLocaleString('en-NG')} per extra hour` : ''}</small>`;
        } else {
          const late = now - due, hrs = Math.ceil(late / 36e5);
          html = `<span>Overdue by</span><strong class="bad">${span(late)}</strong><small>Was due back ${esc(fmt(due))}.${fee ? ` Late fee so far: <b>₦${(hrs * fee).toLocaleString('en-NG')}</b> (${hrs} × ₦${fee.toLocaleString('en-NG')}).` : ''} Please return the vehicle or call us to extend.</small>`;
        }
      } else if (hire && st === 'completed') {
        html = `<span>Returned</span><strong>Thank you!</strong><small>${b.returned_at ? `Returned ${esc(fmt(new Date(b.returned_at)))}. ` : ''}We hope to see you again.</small>`;
      }
      clock.hidden = !html; clock.innerHTML = html;
    };
    tick();
    if (hire && ['confirmed', 'on_hire'].includes(st)) timer = setInterval(tick, 1000);
    out.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
})();
