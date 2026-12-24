/* LNK Imperial Logistics — booking & contact forms
   - Adaptive fields per service
   - Client-side validation (the database re-validates everything server-side)
   - Submits to Supabase RPC functions; shows success ONLY after the database confirms */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  const SERVICE_LABELS = {
    'vehicle-hiring': 'Vehicle Hiring', 'freight-logistics': 'Freight Trucking & Logistics',
    'car-detailing': 'Car Detailing', 'supply-chain': 'Supply Chain Services', general: 'General enquiry',
  };
  const WA_KEY = { 'vehicle-hiring': 'hiring', 'freight-logistics': 'freight', 'car-detailing': 'detailing', 'supply-chain': 'supply', general: 'general' };
  const PICKUP_LABEL = {
    'vehicle-hiring': 'Pickup location', 'freight-logistics': 'Collection location',
    'car-detailing': 'Vehicle location / preferred service location', 'supply-chain': 'Origin / collection point',
  };
  const DATE_LABEL = { 'vehicle-hiring': 'Pickup date', 'freight-logistics': 'Preferred collection date', 'car-detailing': 'Preferred appointment date', 'supply-chain': 'Preferred start date', general: 'Preferred date' };

  const todayISO = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
  const normalisePhone = v => String(v || '').replace(/[\s\-().]/g, '');
  // Nigerian numbers: 0XXXXXXXXXX (11 digits) or +234XXXXXXXXXX / 234XXXXXXXXXX (10 digits after code)
  const validPhone = v => /^(?:0[1-9]\d{9}|(?:\+?234)[1-9]\d{9})$/.test(normalisePhone(v));
  const validEmail = v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v).trim());

  function setError(field, msg) {
    const wrap = field.closest('.field');
    if (!wrap) return;
    wrap.classList.toggle('invalid', Boolean(msg));
    const err = $('.error', wrap);
    if (err) err.textContent = msg || '';
    field.setAttribute('aria-invalid', msg ? 'true' : 'false');
  }

  function currentService(form) {
    return form.dataset.fixedService || (form.elements.service_type && form.elements.service_type.value) || '';
  }

  function applyService(form) {
    const svc = currentService(form);
    $$('.field', form).forEach(f => {
      const forS = f.dataset.for ? f.dataset.for.split(' ') : null;
      const visible = !forS || forS.includes(svc);
      if (forS) f.classList.toggle('show', visible);
      const req = f.dataset.req ? f.dataset.req.split(' ') : [];
      const required = visible && (req.includes('all') || req.includes(svc));
      $$('input, select, textarea', f).forEach(el => {
        if (el.type === 'radio') { el.disabled = !visible; return; }
        el.required = required;
        el.disabled = !visible;
      });
      const label = $('label', f);
      if (label && f.dataset.req && f.dataset.req !== 'all') {
        let star = $('.req', label);
        if (required && !star) { star = document.createElement('span'); star.className = 'req'; star.setAttribute('aria-hidden', 'true'); star.textContent = '*'; label.append(' ', star); }
        if (!required && star) star.remove();
      }
    });
    const hire = svc === 'vehicle-hiring';
    const fd = $('[data-foot-default]', form), fh = $('[data-foot-hire]', form);
    if (fd && fh) { fd.hidden = hire; fh.hidden = !hire; }
    const eh = $('[data-email-hint]', form); if (eh) eh.textContent = hire ? 'Your booking confirmation is sent here' : 'Optional, if you would like replies by email';
    const pl = $('[data-label-pickup]', form); if (pl) pl.textContent = PICKUP_LABEL[svc] || 'Pickup / collection location';
    const dl = $('[data-label-date]', form); if (dl) dl.textContent = DATE_LABEL[svc] || 'Preferred service date';
    if (form.elements.trip) syncTrip(form);
  }

  function validate(form) {
    let firstBad = null;
    const mark = (el, msg) => { setError(el, msg); if (msg && !firstBad) firstBad = el; };
    const today = todayISO();
    $$('input, select, textarea', form).forEach(el => {
      if (el.disabled || el.type === 'hidden' || el.type === 'radio' || el.name === 'website') return;
      const v = el.value.trim();
      let msg = '';
      if (el.required && !v) msg = 'This field is required.';
      else if (v && el.name === 'phone' && !validPhone(v)) msg = 'Enter a valid Nigerian phone number, e.g. 0803 000 0000 or +234 803 000 0000.';
      else if (v && el.type === 'email' && !validEmail(v)) msg = 'Enter a valid email address.';
      else if (v && el.type === 'date' && v < today) msg = 'Please choose today or a future date.';
      else if (v && el.name === 'passengers' && (!/^\d+$/.test(v) || +v < 1 || +v > 60)) msg = 'Enter a number between 1 and 60.';
      else if (v && el.maxLength > 0 && v.length > el.maxLength) msg = 'This entry is too long.';
      mark(el, msg);
    });
    const pick = form.elements.preferred_date, ret = form.elements.return_date;
    if (pick && ret && !ret.disabled && pick.value && ret.value && ret.value < pick.value) mark(ret, 'Return date cannot be before the pickup date.');
    const resp = form.elements.response_method;
    if (resp && resp.value === 'Email' && form.elements.email && !form.elements.email.value.trim()) mark(form.elements.email, 'Add an email address if you would like us to respond by email.');
    if (firstBad) firstBad.focus({ preventScroll: false });
    return !firstBad;
  }

  function collect(form) {
    const data = {};
    new FormData(form).forEach((v, k) => { if (k !== 'website') data[k] = typeof v === 'string' ? v.trim() : v; });
    if (data.phone) data.phone = normalisePhone(data.phone);
    Object.keys(data).forEach(k => { if (data[k] === '') delete data[k]; });
    data.source_page = location.pathname;
    return data;
  }

  function showError(form, html) {
    const box = $('.form-status', form);
    box.className = 'form-status error show';
    box.innerHTML = html;
    box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  const fallbackContact = () => {
    const wa = window.LNK ? window.LNK.waLink('general') : '#';
    return `Please call <a href="tel:+2347075127282">0707 512 7282</a> or <a href="tel:+2349114741712">0911 474 1712</a>, or <a href="${wa}" target="_blank" rel="noopener">message us on WhatsApp</a>.`;
  };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  // ---------- Exact price: route (or hours) x days, from the price list ----------
  // Built-in prices come from the page; when the database is connected, Admin > Price list wins.
  let PRICE_DATA = null;
  function priceData() {
    if (PRICE_DATA) return PRICE_DATA;
    const t = document.querySelector('[data-pay-info]');
    try { PRICE_DATA = JSON.parse((t && t.dataset.prices) || '{}'); } catch (e) { PRICE_DATA = {}; }
    return PRICE_DATA;
  }
  let dbPricesLoaded = null;
  function loadDbPrices() {
    if (dbPricesLoaded) return dbPricesLoaded;
    dbPricesLoaded = (async () => {
      if (!window.LNK || !window.LNK.configured) return;
      try {
        const rows = await window.LNK.rest('route_prices?select=vehicle_class,route,destination,price_min,price_max&is_active=eq.true&order=sort_order.asc');
        if (!rows || !rows.length) return;
        const pd = priceData();
        Object.values(pd).forEach(c => {
          const mine = rows.filter(r => String(r.vehicle_class).toLowerCase() === String(c.cls).toLowerCase());
          if (!mine.length) return;
          c.routes = mine.filter(r => r.destination !== 'Hourly').map(r => [r.route, r.destination, Number(r.price_min), r.price_max == null ? Number(r.price_min) : Number(r.price_max)]);
          const h = mine.find(r => r.destination === 'Hourly'); c.hourly = h ? Number(h.price_min) : null;
        });
      } catch (e) { /* built-in prices stay */ }
    })();
    return dbPricesLoaded;
  }
  const normDest = x => String(x || '').toLowerCase().replace(/[^a-z]/g, '');
  function matchTrip(c, want) {
    if (!c || !want) return '';
    if (/^hourly$/i.test(want)) return c.hourly ? 'Hourly' : '';
    const w = normDest(want);
    const r = c.routes.find(x => normDest(x[1]) === w) || c.routes.find(x => x[1].split('/').some(part => normDest(part) === w || (w.length > 3 && normDest(part).includes(w)) || (normDest(part).length > 3 && w.includes(normDest(part)))));
    return r ? r[1] : '';
  }
  function fillTrips(form) {
    const sel = form.elements.trip; if (!sel) return;
    const slug = form.elements.vehicle_category && form.elements.vehicle_category.value;
    const c = priceData()[slug];
    const keep = sel.value || form.dataset.wantTrip || '';
    let opts;
    if (!slug) opts = [['', 'Choose a vehicle first']];
    else if (!c) opts = [['quote', 'Price on request: tell us your trip below']];
    else {
      const unit = c.unit === 'per day' ? '/day' : '';
      opts = [['', 'Choose your route'], ...c.routes.map(([route, dest, lo, hi]) => [dest, `${route} · ${!hi || +hi === +lo ? naira(lo) : `${naira(lo)} – ${naira(hi)}`}${unit}`])];
      if (c.hourly) opts.push(['Hourly', `Within Ibadan, by the hour · ${naira(c.hourly)}/hour`]);
      opts.push(['other', 'Another destination (we will quote)']);
    }
    sel.innerHTML = opts.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('');
    const want = c ? (opts.some(o => o[0] === keep) ? keep : matchTrip(c, keep)) : (opts[0] ? opts[0][0] : '');
    sel.value = want || opts[0][0];
    if (want) delete form.dataset.wantTrip;
    const hint = $('[data-trip-hint]', form);
    if (hint) hint.textContent = !slug ? 'Choose a vehicle first' : !c ? 'Our team will confirm the price for this vehicle' : c.unit === 'per day' ? 'Price per day. Your total is shown above.' : 'Price per trip';
    syncTrip(form);
  }
  // Show "Number of hours" only for hourly hire; require a destination for "other"
  function syncTrip(form) {
    const sel = form.elements.trip, hours = form.elements.hire_hours, dest = form.elements.destination;
    if (!sel) return;
    const svc = form.dataset.fixedService || (form.elements.service_type && form.elements.service_type.value);
    const hire = svc === 'vehicle-hiring';
    const hf = hours && hours.closest('.field');
    const hourly = hire && sel.value === 'Hourly';
    if (hf) { hf.classList.toggle('show', hourly); hours.disabled = !hourly; hours.required = hourly; }
    const rt = form.elements.return_time, rd = form.elements.return_date, pd = form.elements.preferred_date;
    if (rt) { const rtf = rt.closest('.field'); rtf.classList.toggle('show', hire && !hourly); rt.disabled = !hire || hourly; }
    if (hourly && rd && pd && pd.value) rd.value = pd.value;
    if (dest && hire) {
      const needDest = ['other', 'quote'].includes(sel.value);
      dest.required = needDest;
      const lab = $('label', dest.closest('.field'));
      if (lab) { let star = $('.req', lab); if (needDest && !star) { star = document.createElement('span'); star.className = 'req'; star.textContent = '*'; lab.append(' ', star); } if (!needDest && star) star.remove(); }
    }
    updatePrice(form);
  }
  function dayCount(a, b) {
    if (!a || !b) return 0;
    const d = Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
    return d >= 0 ? d + 1 : 0; // pickup and return on the same day = 1 day
  }
  function quoteFor(form) {
    const slug = form.elements.vehicle_category && form.elements.vehicle_category.value;
    const c = priceData()[slug], trip = form.elements.trip && form.elements.trip.value;
    if (!c || !trip || trip === 'other' || trip === 'quote') return { kind: 'quote' };
    if (trip === 'Hourly') {
      const h = parseInt(form.elements.hire_hours && form.elements.hire_hours.value, 10);
      if (!c.hourly) return { kind: 'quote' };
      if (!h || h < 1) return { kind: 'pending', msg: `${naira(c.hourly)} per hour. Enter the number of hours to see your total.` };
      return { kind: 'exact', total: c.hourly * h, breakdown: `${naira(c.hourly)} × ${h} hour${h > 1 ? 's' : ''}`, trip: 'Within Ibadan, by the hour', hours: h };
    }
    const r = c.routes.find(x => x[1] === trip); if (!r) return { kind: 'quote' };
    const [route, , lo, hi] = r;
    if (hi && +hi !== +lo) return { kind: 'range', text: `${naira(lo)} – ${naira(hi)}`, trip: route };
    if (c.unit === 'per day') {
      const days = dayCount(form.elements.preferred_date && form.elements.preferred_date.value, form.elements.return_date && form.elements.return_date.value);
      if (!days) return { kind: 'pending', msg: `${naira(lo)} per day. Choose your pickup and return dates to see your total.`, trip: route };
      return { kind: 'exact', total: lo * days, breakdown: `${naira(lo)} × ${days} day${days > 1 ? 's' : ''}`, trip: route, days };
    }
    return { kind: 'exact', total: lo, breakdown: 'per trip', trip: route };
  }
  function updatePrice(form) {
    const out = $('[data-price-out]', form); if (!out) return;
    const q = quoteFor(form);
    out.className = `veh-summary__price is-${q.kind}`;
    out.innerHTML = q.kind === 'exact' ? `<span>Your price</span><strong>${naira(q.total)}</strong><small>${esc(q.breakdown)} · ${esc(q.trip)}</small>`
      : q.kind === 'pending' ? `<span>Your price</span><small>${esc(q.msg)}</small>`
      : q.kind === 'range' ? `<span>Price</span><strong>${esc(q.text)}</strong><small>Our team confirms the exact amount for this route.</small>`
      : `<span>Price</span><small>${form.elements.trip && form.elements.trip.value ? 'Our team will confirm the price for your trip.' : 'Choose your route to see the price.'}</small>`;
  }

  // ---------- "Your vehicle" card at the top of the booking form ----------
  const VEHS = () => window.LNK_VEHICLES || (() => { try { return JSON.parse(document.getElementById('lnk-vehicles').textContent); } catch (e) { return {}; } })();
  function renderVehSummary(form) {
    const box = $('[data-veh-summary]', form), sel = form.elements.vehicle_category, mdl = form.elements.preferred_model;
    if (!box || !sel) return;
    const svc = form.dataset.fixedService || (form.elements.service_type && form.elements.service_type.value);
    const v = VEHS()[sel.value];
    if (svc !== 'vehicle-hiring' || !v) { box.hidden = true; if (mdl && !v) mdl.value = ''; return; }
    let i = v.models.findIndex(m => m[1] === mdl.value);
    if (i < 0) { i = 0; mdl.value = v.models.length > 1 ? '' : v.models[0][1]; }
    const chosen = mdl.value ? v.models[i] : v.models[0];
    box.hidden = false;
    box.innerHTML = `<img class="veh-summary__img" src="${chosen[0]}-640.jpg" alt="${esc(chosen[1])}">
      <div class="veh-summary__body">
        <span class="veh-summary__label">You're booking</span>
        <strong>${esc(mdl.value || v.name)}</strong>
        <span class="veh-summary__meta">${esc(v.type)}${v.price ? ` · ${esc(v.price)}` : ' · Price on request'}</span>
        <div class="veh-summary__price" data-price-out></div>
        ${v.models.length > 1 ? `<div class="veh-summary__models" role="group" aria-label="Choose a model">${v.models.map(([src, label]) => `<button type="button" data-model="${esc(label)}" class="${label === mdl.value ? 'on' : ''}" aria-pressed="${label === mdl.value}" title="${esc(label)}"><img src="${src}-640.jpg" alt=""><span>${esc(label)}</span></button>`).join('')}<button type="button" data-model="" class="${!mdl.value ? 'on' : ''}" aria-pressed="${!mdl.value}"><span class="any">Any ${esc(v.type)}</span></button></div>` : ''}
        ${window.LNKopenPicker && v.models.length > 1 ? `<button type="button" class="veh-summary__more" data-see="${esc(sel.value)}">See bigger photos</button>` : ''}
      </div>`;
    $$('[data-model]', box).forEach(b => b.addEventListener('click', () => { mdl.value = b.dataset.model; renderVehSummary(form); }));
    const more = $('[data-see]', box); if (more) more.addEventListener('click', () => window.LNKopenPicker(more.dataset.see, Math.max(0, v.models.findIndex(m => m[1] === mdl.value)), more));
    updatePrice(form);
  }

  // ---------- Vehicle hire: pay by bank transfer ----------
  const naira = n => `₦${Number(n).toLocaleString('en-NG')}`;
  function payInfo(card) {
    const t = card.parentElement && card.parentElement.querySelector('[data-pay-info]') || document.querySelector('[data-pay-info]');
    const d = t ? t.dataset : {};
    const st = (window.LNK && window.LNK.settings) || {};
    let prices = {}; try { prices = JSON.parse(d.prices || '{}'); } catch (e) { /* ignore */ }
    return { bank: st.bank_name || d.bank, number: st.bank_account_number || d.number, name: st.bank_account_name || d.name, prices };
  }
  function priceFor(info, slug, dest) {
    const c = priceData()[slug]; if (!c || !dest) return null;
    const t = matchTrip(c, dest); const r = t && c.routes.find(x => x[1] === t);
    if (!r) return null;
    const [, d, lo, hi] = r;
    return { route: d, text: !hi || +hi === +lo ? naira(lo) : `${naira(lo)} – ${naira(hi)}` };
  }
  function paymentBlock(info, ref, data, vehicleName) {
    const q = data._quote && data._quote.kind === 'exact' ? data._quote : null;
    const p = q ? null : priceFor(info, data.vehicle_category, data.destination);
    return `<div class="pay-box">
      <span class="eyebrow">Next: pay to secure your car</span>
      <p>Transfer to the account below. Use your reference <strong>${esc(ref)}</strong> as the transfer description.</p>
      <dl class="pay-details">
        <div><dt>Bank</dt><dd>${esc(info.bank)}</dd></div>
        <div><dt>Account number</dt><dd class="pay-num">${esc(info.number)} <button type="button" class="copy-btn" data-copy="${esc(info.number)}">Copy</button></dd></div>
        <div><dt>Account name</dt><dd>${esc(info.name)}</dd></div>
        <div><dt>Description</dt><dd class="mono">${esc(ref)} <button type="button" class="copy-btn" data-copy="${esc(ref)}">Copy</button></dd></div>
      </dl>
      ${q ? `<div class="pay-total"><span>Amount to pay</span><strong>${naira(q.total)}</strong><small>${esc(q.breakdown)} · ${esc(q.trip)}</small></div>` : ''}
      <p class="pay-amount">${q ? 'Please transfer this exact amount. Questions? Call us on' : `${p ? `Price for ${esc(vehicleName.split(' — ')[0])}, Ibadan to ${esc(p.route)}: <strong>${p.text}</strong>.` : ''} Not sure of the exact amount? Call us on`} <a href="tel:${esc((window.LNK_CONFIG && window.LNK_CONFIG.phonePrimary) || '07075127282')}">0707 512 7282</a>${q ? '.' : ' before you pay.'}</p>
      <form class="paid-form" data-paid-form novalidate>
        <h3>Paid? Upload your receipt</h3>
        <p class="paid-help">Upload a screenshot or PDF of your transfer receipt. We check it against our account, then send you your <strong>booking receipt</strong>, which you show at our office to collect the car.</p>
        <label class="upload-drop" data-drop>
          <input type="file" name="receipt" accept="image/*,application/pdf" required>
          <span class="upload-drop__icon" aria-hidden="true">⬆</span>
          <span class="upload-drop__text" data-drop-text><strong>Tap to choose your receipt</strong><small>Photo, screenshot or PDF · max 5 MB</small></span>
          <img class="upload-drop__preview" alt="" hidden data-drop-preview>
        </label>
        <div class="paid-grid">
          <div><label for="amt-${esc(ref)}">Amount you transferred (₦)</label><input id="amt-${esc(ref)}" name="amount" inputmode="numeric" placeholder="e.g. ${p ? esc(p.text.split(' – ')[0].replace(/[^\d,]/g, '')) : '80,000'}" value="${q ? q.total.toLocaleString('en-NG') : ''}" autocomplete="off"></div>
          <div><label for="payer-${esc(ref)}">Name on the account you paid from</label><input id="payer-${esc(ref)}" name="payer" maxlength="120" autocomplete="name" value="${esc(data.full_name || '')}"></div>
        </div>
        <button class="btn" type="submit">Upload receipt</button>
        <div class="paid-status" role="status" aria-live="polite"></div>
      </form>
    </div>`;
  }
  // Make big photos smaller before upload (saves mobile data); PDFs and HEIC go as they are.
  async function shrinkImage(file) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 900 * 1024) return file;
    try {
      const bmp = await createImageBitmap(file);
      const scale = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas'); c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85));
      return blob && blob.size < file.size ? new File([blob], 'receipt.jpg', { type: 'image/jpeg' }) : file;
    } catch (e) { return file; }
  }
  async function uploadReceipt(ref, file) {
    const CFG = window.LNK_CONFIG || {};
    const ext = file.type === 'application/pdf' ? 'pdf' : file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : /hei[cf]/.test(file.type) ? 'heic' : 'jpg';
    const path = `${ref}/${Date.now()}.${ext}`;
    const key = CFG.supabaseAnonKey;
    const res = await fetch(`${String(CFG.supabaseUrl).replace(/\/+$/, '')}/storage/v1/object/payment-receipts/${path}`, {
      method: 'POST', body: file,
      headers: { apikey: key, ...(/^eyJ/.test(key) ? { Authorization: `Bearer ${key}` } : {}), 'Content-Type': file.type || 'application/octet-stream', 'x-upsert': 'false' },
    });
    if (!res.ok) { const err = new Error(`upload ${res.status}`); err.status = res.status; throw err; }
    return path;
  }
  function wirePayment(card, ref, data, wa) {
    $$('[data-copy]', card).forEach(b => b.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = 'Copied'; } catch (e) { b.textContent = 'Select to copy'; }
      setTimeout(() => { b.textContent = 'Copy'; }, 1800);
    }));
    const f = $('[data-paid-form]', card); if (!f) return;
    const input = f.elements.receipt, prev = $('[data-drop-preview]', f), txt = $('[data-drop-text]', f), drop = $('[data-drop]', f);
    input.addEventListener('change', () => {
      const file = input.files[0]; if (!file) return;
      drop.classList.add('has-file');
      txt.innerHTML = `<strong>${esc(file.name.slice(0, 60))}</strong><small>${(file.size / 1048576).toFixed(1)} MB · tap to change</small>`;
      if (/^image\/(jpeg|png|webp|gif)$/.test(file.type)) { prev.src = URL.createObjectURL(file); prev.hidden = false; } else prev.hidden = true;
    });
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const out = $('.paid-status', f), btn = $('button[type=submit]', f);
      const fail = msg => { out.className = 'paid-status err'; out.innerHTML = msg; };
      const file = input.files[0];
      const payer = f.elements.payer.value.trim();
      const amount = Number(f.elements.amount.value.replace(/[^\d.]/g, ''));
      if (!file) return fail('Please choose your payment receipt (a screenshot, photo or PDF).');
      if (!/^(image\/|application\/pdf)/.test(file.type) && !/\.(jpe?g|png|webp|heic|heif|pdf)$/i.test(file.name)) return fail('Please upload an image or a PDF of your receipt.');
      if (!amount || amount < 1000) return fail('Please enter the amount you transferred.');
      if (payer.length < 2) return fail('Please enter the name on the account you paid from.');
      btn.disabled = true; btn.textContent = 'Uploading…'; out.className = 'paid-status'; out.textContent = '';
      try {
        const small = await shrinkImage(file);
        if (small.size > 5 * 1048576) { btn.disabled = false; btn.textContent = 'Upload receipt'; return fail('That file is bigger than 5 MB. Please upload a screenshot instead.'); }
        const path = await uploadReceipt(ref, small);
        btn.textContent = 'Sending…';
        await window.LNK.rest('rpc/report_bank_transfer', { method: 'POST', body: { p_reference: ref, p_phone: data.phone, p_payer_name: payer, p_receipt_path: path, p_amount_naira: amount } });
        const waPaid = window.LNK.waLink('hiring', `Hello LNK Imperial Logistics Ltd. I have paid ₦${amount.toLocaleString('en-NG')} for booking ${ref} and uploaded my receipt on your website.`);
        f.outerHTML = `<div class="paid-done" data-paid-done>
          <strong>Receipt received. Thank you!</strong>
          <ol class="next-steps"><li>We check your payment against our account.</li><li>Once confirmed, we send your <strong>booking receipt</strong> with a pickup code to <strong>${esc(data.email)}</strong> (and on WhatsApp).</li><li>Show the booking receipt and a valid ID at our office to collect your car.</li></ol>
          <a class="btn btn--whatsapp" href="${waPaid}" target="_blank" rel="noopener">Let us know on WhatsApp</a>
        </div>`;
      } catch (err) {
        btn.disabled = false; btn.textContent = 'Upload receipt';
        const msg = err && err.status === 400 && err.message && !/JSON|HTTP|upload/.test(err.message) ? esc(err.message) : 'We could not upload your receipt just now. Please check your connection and try again.';
        fail(`${msg} If it keeps failing, <a href="${wa}" target="_blank" rel="noopener">send the receipt on WhatsApp</a> with reference ${esc(ref)}.`);
      }
    });
  }

  // Used by the Track my booking page: show bank details + receipt upload for a booking still awaiting payment
  window.LNKpaymentBlock = (el, ref, data, quote) => {
    const info = payInfo(el);
    if (!info || !info.number) return false;
    const wa = window.LNK.waLink('hiring', `Hello LNK Imperial Logistics Ltd. My booking reference is ${ref}.`);
    el.innerHTML = paymentBlock(info, ref, { ...data, _quote: quote }, data.vehicle_label || '');
    wirePayment(el, ref, data, wa);
    return true;
  };
  function successBooking(form, ref, data) {
    const svc = data.service_type;
    const vehicleSel = form.elements.vehicle_category;
    const vehicleName = vehicleSel && vehicleSel.value ? vehicleSel.options[vehicleSel.selectedIndex].text : '';
    // Follow-up WhatsApp message: reference + non-sensitive details only (no phone/email/address).
    const lines = [
      'Hello LNK Imperial Logistics Ltd.',
      `I have just submitted a booking request on your website. My booking reference is ${ref}.`,
      `Service: ${SERVICE_LABELS[svc] || svc}`,
      vehicleName && svc === 'vehicle-hiring' ? `Vehicle category: ${vehicleName}` : '',
      data.preferred_date ? `Preferred date: ${data.preferred_date}` : '',
      data.return_date ? `Return date: ${data.return_date}` : '',
      svc === 'vehicle-hiring' ? 'I am sending my payment receipt for confirmation. Thank you.' : 'Please confirm availability and pricing. Thank you.',
    ].filter(Boolean).join('\n');
    const wa = window.LNK.waLink(WA_KEY[svc], lines);
    const card = form.closest('.form-card');
    const hire = svc === 'vehicle-hiring';
    const info = hire ? payInfo(card) : null;
    card.innerHTML = `<div class="success-panel" role="status" tabindex="-1">
      <div class="tick"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg></div>
      <h2 style="font-size:1.7rem">${hire ? 'Booking received' : 'Request received'}</h2>
      <p>Thank you, ${esc((data.full_name || '').split(' ')[0])}. ${hire ? 'Your booking has been saved.' : 'Your booking request has been saved.'} Please keep your reference:</p>
      <div class="ref-box">${esc(ref)}</div>
      ${hire && info && info.number ? `${paymentBlock(info, ref, data, vehicleName)}
      <p class="muted-note"><strong>Your car is booked once we confirm your payment.</strong> You'll then receive your booking receipt at ${esc(data.email)}. You can check your booking anytime on <a href="${window.LNKpageUrl ? window.LNKpageUrl('track/') : '/track/'}?ref=${encodeURIComponent(ref)}">Track my booking</a> with your reference and phone number.</p>`
      : `<p><strong>This is not yet a confirmed booking.</strong> Our team will contact you by ${esc((data.response_method || 'phone').toLowerCase())} to confirm availability, pricing and arrangements. Payment arrangements will be communicated after your request is reviewed.</p>`}
      <div class="btn-row">${hire && info && info.number ? '' : `<a class="btn btn--whatsapp" href="${wa}" target="_blank" rel="noopener">Follow up on WhatsApp</a>`}<a class="btn btn--outline" href="/">Back to home</a></div>
    </div>`;
    if (hire) wirePayment(card, ref, data, wa);
    const panel = $('.success-panel', card);
    panel.focus();
    card.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function successContact(form, ref) {
    const card = form.closest('.form-card');
    card.innerHTML = `<div class="success-panel" role="status" tabindex="-1">
      <div class="tick"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg></div>
      <h2 style="font-size:1.7rem">Message sent</h2>
      <p>Thank you for contacting LNK Imperial Logistics Ltd. Your enquiry has been saved and our team will respond as soon as possible.</p>
      <div class="ref-box">${esc(ref)}</div>
      <div class="btn-row"><a class="btn btn--whatsapp" href="${window.LNK.waLink('general', `Hello LNK Imperial Logistics Ltd. I just sent an enquiry on your website (reference ${ref}).`)}" target="_blank" rel="noopener">Follow up on WhatsApp</a><a class="btn btn--outline" href="/">Back to home</a></div>
    </div>`;
    $('.success-panel', card).focus();
  }

  async function populateVehicleOptions(form) {
    const sel = form.elements.vehicle_category;
    if (!sel || !window.LNK || !window.LNK.configured) return;
    try {
      const rows = await window.LNK.rest('vehicle_categories?select=slug,name&is_active=eq.true&order=sort_order.asc');
      if (rows && rows.length) {
        const current = sel.value;
        sel.innerHTML = '<option value="">Select…</option>' + rows.map(r => `<option value="${esc(r.slug)}">${esc(r.name)}</option>`).join('') + '<option value="not-sure">Not sure yet — please advise</option>';
        if (current) sel.value = current;
      }
    } catch (e) { /* keep built-in options */ }
  }

  function init(form) {
    const kind = form.dataset.lnkForm;
    const today = todayISO();
    $$('input[type="date"]', form).forEach(d => { d.min = today; });

    if (kind === 'booking') {
      const params = new URLSearchParams(location.search);
      const svcSel = form.elements.service_type;
      if (svcSel && svcSel.tagName === 'SELECT') {
        const ps = params.get('service');
        if (ps && SERVICE_LABELS[ps]) svcSel.value = ps;
        svcSel.addEventListener('change', () => applyService(form));
      }
      const vehicle = params.get('vehicle');
      const vsel = form.elements.vehicle_category;
      if (form.elements.preferred_model && params.get('model')) form.elements.preferred_model.value = params.get('model').slice(0, 80);
      if (vsel) vsel.addEventListener('change', () => { if (form.elements.preferred_model) form.elements.preferred_model.value = ''; renderVehSummary(form); fillTrips(form); });
      if (form.elements.trip) {
        if (params.get('dest')) form.dataset.wantTrip = params.get('dest').slice(0, 60);
        form.elements.trip.addEventListener('change', () => syncTrip(form));
        ['preferred_date', 'return_date', 'hire_hours'].forEach(n => { const el = form.elements[n]; if (el) { el.addEventListener('change', () => syncTrip(form)); el.addEventListener('input', () => updatePrice(form)); } });
        loadDbPrices().then(() => fillTrips(form));
      }
      if (svcSel && svcSel.tagName === 'SELECT') svcSel.addEventListener('change', () => renderVehSummary(form));
      if (vehicle && vsel) {
        if (svcSel && svcSel.tagName === 'SELECT' && !svcSel.value) svcSel.value = 'vehicle-hiring';
        vsel.value = vehicle;
        populateVehicleOptions(form).then(() => { vsel.value = vehicle; renderVehSummary(form); fillTrips(form); });
      } else populateVehicleOptions(form).then(() => { renderVehSummary(form); fillTrips(form); });
      renderVehSummary(form); fillTrips(form);
      // Values carried over from the homepage quick booking bar
      const carry = { name: 'full_name', phone: 'phone', date: 'preferred_date', from: 'pickup_location', dest: 'destination' };
      Object.entries(carry).forEach(([q, field]) => { const v = params.get(q); if (v && form.elements[field] && !form.elements[field].value && !(q === 'dest' && /^hourly$/i.test(v))) form.elements[field].value = v.slice(0, 120); });
      const pick = form.elements.preferred_date, ret = form.elements.return_date;
      if (pick && ret) pick.addEventListener('change', () => { ret.min = pick.value || today; });
      applyService(form);
    }

    // Live re-validation once a field has been touched
    form.addEventListener('input', e => { if (e.target.closest('.field.invalid')) setError(e.target, ''); });

    form.addEventListener('submit', async e => {
      e.preventDefault();
      const status = $('.form-status', form);
      status.className = 'form-status';
      if (form.elements.website && form.elements.website.value) return; // spam honeypot
      if (!validate(form)) { showError(form, 'Please correct the highlighted fields and try again.'); return; }
      if (!window.LNK || !window.LNK.configured) {
        showError(form, `<strong>Online requests are not connected yet.</strong> Your request has not been sent. ${fallbackContact()}`);
        return;
      }
      const btn = $('button[type="submit"]', form);
      const label = btn.innerHTML;
      btn.disabled = true; btn.textContent = 'Sending…';
      const data = collect(form);
      let quote = null;
      if (kind !== 'contact' && (data.service_type || form.dataset.fixedService) === 'vehicle-hiring' && form.elements.trip) {
        quote = quoteFor(form);
        const tripLabel = quote.trip || (data.trip === 'other' || data.trip === 'quote' ? 'Other destination' : data.trip);
        if (!data.destination && quote.trip) data.destination = data.trip === 'Hourly' ? 'Within Ibadan (hourly)' : data.trip;
        const priceLine = [tripLabel && `Trip: ${tripLabel}`, quote.hours && `${quote.hours} hour${quote.hours > 1 ? 's' : ''}`, quote.days && `${quote.days} day${quote.days > 1 ? 's' : ''}`, quote.kind === 'exact' ? `Website price: ${naira(quote.total)} (${quote.breakdown})` : 'Price: to be confirmed'].filter(Boolean).join(' · ');
        data.notes = [priceLine, data.notes].filter(Boolean).join('\n').slice(0, 2000);
      }
      if (!(quote && quote.hours)) delete data.hire_hours; else data.hire_hours = String(quote.hours);
      delete data.trip;
      if (kind !== 'contact') {
        const extra = [data.preferred_model && `Preferred model: ${data.preferred_model}`, data.preferred_colour && `Preferred colour: ${data.preferred_colour}`].filter(Boolean).join(' · ');
        if (extra && (data.service_type || form.dataset.fixedService) === 'vehicle-hiring') data.notes = [extra, data.notes].filter(Boolean).join('\n').slice(0, 2000);
        delete data.preferred_model; delete data.preferred_colour;
      }
      try {
        const fn = kind === 'contact' ? 'submit_contact_enquiry' : 'submit_booking';
        const res = await window.LNK.rest(`rpc/${fn}`, { method: 'POST', body: { payload: data } });
        const ref = res && (res.reference || (Array.isArray(res) && res[0] && res[0].reference));
        if (!ref) throw new Error('No reference returned');
        kind === 'contact' ? successContact(form, ref) : successBooking(form, ref, { ...data, _quote: quote });
      } catch (err) {
        btn.disabled = false; btn.innerHTML = label;
        const serverMsg = err && err.status === 400 && err.message && !/JSON|HTTP/.test(err.message) ? `<br><small>${esc(err.message)}</small>` : '';
        showError(form, `<strong>Sorry, we couldn’t send your request.</strong> Nothing was saved. Please try again in a moment, or ${fallbackContact().replace(/^Please /, '')}${serverMsg}`);
      }
    });
  }

  $$('form[data-lnk-form]').forEach(init);
})();
