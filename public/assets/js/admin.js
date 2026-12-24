/* LNK Imperial Logistics — admin dashboard
   Security model: every read/write below is enforced by Supabase Row Level Security
   (public.is_admin()). Hiding this page is NOT the protection — the database is. */
const CFG = window.LNK_CONFIG || {};
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtDate = d => d ? new Date(d).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' }) : '';
const naira = kobo => kobo ? `₦${(kobo / 100).toLocaleString('en-NG', { minimumFractionDigits: 2 })}` : '—';
const SERVICES = { 'vehicle-hiring': 'Vehicle Hiring', 'freight-logistics': 'Freight', 'car-detailing': 'Car Detailing', 'supply-chain': 'Supply Chain', general: 'General' };
const BOOKING_STATUSES = [['new', 'New Request'], ['under_review', 'Under Review'], ['confirmed', 'Confirmed'], ['on_hire', 'On Hire'], ['completed', 'Completed'], ['cancelled', 'Cancelled']];
const CLASS_NAMES = { 'sedan': 'Sedan', 'mini-suv': 'Mini SUV', 'suv': 'SUV', 'space-bus': 'Space Bus', 'bentley-bentayga': 'Bentley Bentayga', 'foton-bus': 'Foton Bus', 'not-sure': 'Not sure yet' };
const clsName = c => CLASS_NAMES[c] || c || '—';
// Link to the customer's booking receipt page, and a WhatsApp message that sends it to them
const receiptUrl = b => `${new URL('../receipt/' + (/\.html$/.test(location.pathname) ? 'index.html' : ''), location.href).href}?ref=${encodeURIComponent(b.reference)}&code=${encodeURIComponent(b.pickup_code || '')}`;
// "Website price: ₦240,000 (...)" written into the notes by the booking form
const websitePrice = b => { const m = String(b.notes || '').match(/Website price: ₦([\d,]+)/); return m ? Number(m[1].replace(/,/g, '')) * 100 : null; };
const waNumber = phone => { const d = String(phone || '').replace(/\D/g, ''); return d.startsWith('234') ? d : d.startsWith('0') ? `234${d.slice(1)}` : d; };
const receiptWa = b => `https://wa.me/${waNumber(b.phone)}?text=${encodeURIComponent(`Hello ${String(b.full_name || '').split(' ')[0]}, your payment for booking ${b.reference} has been confirmed. Your car is booked.\n\nYour booking receipt: ${receiptUrl(b)}\nPickup code: ${b.pickup_code}\n\nPlease show this receipt and a valid ID at our office to collect your vehicle.\nLNK Imperial Logistics Ltd`)}`;
// today's date in Lagos (YYYY-MM-DD), and n days from it
const lagosDay = (n = 0) => { const d = new Date(Date.now() + 3600e3 + n * 864e5); return d.toISOString().slice(0, 10); };
const dayLabel = iso => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-NG', { weekday: 'short', day: 'numeric', month: 'short' });
const ENQ_STATUSES = [['new', 'New'], ['responded', 'Responded'], ['closed', 'Closed']];
const PAY_LABELS = { awaiting_payment: 'Awaiting payment', payment_submitted: 'Payment to check', paid: 'Paid', failed: 'Payment failed', refunded: 'Refunded' };
const payBadge = s => PAY_LABELS[s] ? `<span class="badge p-${s}">${PAY_LABELS[s]}</span>` : '';
const statusLabel = (s, list = BOOKING_STATUSES) => (list.find(x => x[0] === s) || [s, s])[1];
const PAGE = 25;

let sb, me, profile;
const show = view => $$('[data-view]').forEach(v => { v.hidden = v.dataset.view !== view; });
function toast(msg, err = false) {
  const t = $('[data-toast]'); t.textContent = msg; t.className = `toast show${err ? ' err' : ''}`;
  clearTimeout(t._t); t._t = setTimeout(() => { t.className = 'toast'; }, 3500);
}
function message(title, text, signout = false) {
  show('message'); $('[data-msg-title]').textContent = title; $('[data-msg-text]').textContent = text;
  $('[data-view="message"] [data-signout]').hidden = !signout;
}
const fail = (e, what = 'Something went wrong') => { console.error(e); toast(`${what}: ${e.message || e}`, true); };

// ---------------------------------------------------------------- Demo mode (no Supabase yet)
async function startDemo() {
  const { createDemoClient } = await import('./admin-demo.js');
  sb = await createDemoClient();
  document.body.classList.add('is-demo');
  const bar = document.createElement('div');
  bar.className = 'demo-bar';
  bar.innerHTML = '<strong>Demo mode</strong> · Sample data stored in this browser only. Nothing here changes the live website. <button type="button" class="linkish" data-demo-reset>Reset demo data</button>';
  document.body.prepend(bar);
  bar.querySelector('[data-demo-reset]').addEventListener('click', async () => { await sb.resetDemo(); location.reload(); });
  $$('[data-signout]').forEach(b => b.addEventListener('click', () => location.reload()));
  const { data: { session } } = await sb.auth.getSession();
  await enter(session.user);
}

// ---------------------------------------------------------------- Boot
(async function boot() {
  if (!CFG.supabaseUrl || !CFG.supabaseAnonKey) {
    if (/[?&#]demo\b/.test(location.search + location.hash)) return startDemo();
    message('Dashboard not connected', 'Add your Supabase URL and anon key to /assets/js/config.js, then reload this page. See README → "Connect Supabase". Until then you can explore the dashboard with sample data.');
    const btn = document.createElement('button');
    btn.className = 'btn'; btn.style.marginTop = '16px'; btn.textContent = 'Open demo dashboard';
    btn.addEventListener('click', startDemo);
    $('[data-view="message"] .auth__card').appendChild(btn);
    return;
  }
  try {
    const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
    sb = createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true } });
  } catch (e) { message('Could not load', 'The admin library failed to load. Check your internet connection and reload.'); return; }

  $$('[data-signout]').forEach(b => b.addEventListener('click', async () => { await sb.auth.signOut(); location.reload(); }));
  $('[data-login]').addEventListener('submit', login);
  $('[data-forgot]').addEventListener('click', forgot);
  sb.auth.onAuthStateChange((event) => { if (event === 'PASSWORD_RECOVERY') setNewPassword(); });

  const { data: { session } } = await sb.auth.getSession();
  if (session) await enter(session.user); else show('login');
})();

async function login(e) {
  e.preventDefault();
  const f = e.target, st = $('.form-status', f), btn = $('button[type="submit"]', f);
  st.className = 'form-status';
  btn.disabled = true; btn.textContent = 'Signing in…';
  const { data, error } = await sb.auth.signInWithPassword({ email: f.email.value.trim(), password: f.password.value });
  btn.disabled = false; btn.textContent = 'Sign in';
  if (error) { st.className = 'form-status error show'; st.textContent = 'Sign in failed. Check your email and password.'; return; }
  await enter(data.user);
}
async function forgot() {
  const email = $('#lg-email').value.trim();
  const st = $('[data-login] .form-status');
  if (!email) { st.className = 'form-status error show'; st.textContent = 'Enter your email address first.'; return; }
  await sb.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/admin/` });
  st.className = 'form-status error show'; st.style.background = '#F1F8F4'; st.style.color = '#127A4B'; st.style.borderColor = '#BFE3CF';
  st.textContent = 'If that email belongs to a staff account, a reset link has been sent.';
}
async function setNewPassword() {
  const pw = prompt('Enter a new password (at least 10 characters):');
  if (!pw || pw.length < 10) { alert('Password not changed — it must be at least 10 characters.'); return; }
  const { error } = await sb.auth.updateUser({ password: pw });
  alert(error ? `Could not update password: ${error.message}` : 'Password updated.');
}

async function enter(user) {
  me = user;
  const { data, error } = await sb.from('admin_profiles').select('full_name, role').eq('id', user.id).maybeSingle();
  if (error || !data) { message('Not authorised', 'This account is not registered as LNK staff. Ask the account owner to grant access.', true); return; }
  profile = data;
  show('app');
  $('[data-user]').textContent = `${data.full_name || user.email} · ${data.role}`;
  $$('[data-tab]').forEach(b => b.addEventListener('click', () => { go(b.dataset.tab); $('.dash').classList.remove('side-open'); }));
  $('[data-side-toggle]').addEventListener('click', () => $('.dash').classList.toggle('side-open'));
  $$('[data-drawer] [data-close]').forEach(b => b.addEventListener('click', closeDrawer));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeDrawer(); });
  go(location.hash.slice(1) || 'overview');
  refreshCounts();
}

async function refreshCounts() {
  const [b, q, pc] = await Promise.all([
    sb.from('bookings').select('id', { count: 'exact', head: true }).eq('status', 'new'),
    sb.from('contact_enquiries').select('id', { count: 'exact', head: true }).eq('status', 'new'),
    sb.from('bookings').select('id', { count: 'exact', head: true }).eq('payment_status', 'payment_submitted'),
  ]);
  const nb = $('[data-count-new]'), nq = $('[data-count-enq]');
  const n = (b.count || 0) + (pc.count || 0);
  nb.textContent = n || ''; nb.hidden = !n;
  nq.textContent = q.count || ''; nq.hidden = !q.count;
}

const TABS = {};
function go(tab) {
  if (!TABS[tab]) tab = 'overview';
  location.hash = tab;
  $$('[data-tab]').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  $('[data-title]').textContent = $(`[data-tab="${tab}"]`).childNodes[0].textContent.trim();
  const panel = $('[data-panel]');
  panel.innerHTML = '<div class="empty">Loading…</div>';
  TABS[tab](panel).catch(e => { panel.innerHTML = `<div class="banner">Could not load this section: ${esc(e.message || e)}</div>`; });
}

function openDrawer(html) { $('[data-drawer-content]').innerHTML = html; $('[data-drawer]').hidden = false; }
function closeDrawer() { $('[data-drawer]').hidden = true; }

// ---------------------------------------------------------------- Overview
TABS.overview = async panel => {
  const counts = await Promise.all(BOOKING_STATUSES.map(([s]) => sb.from('bookings').select('id', { count: 'exact', head: true }).eq('status', s)));
  const enq = await sb.from('contact_enquiries').select('id', { count: 'exact', head: true }).eq('status', 'new');
  const { data: latest, error } = await sb.from('bookings').select('reference, full_name, service_type, status, payment_status, created_at').order('created_at', { ascending: false }).limit(6);
  if (error) throw error;
  const { data: toCheck } = await sb.from('bookings').select('reference, full_name, payer_name, vehicle_category, payment_reported_at').eq('payment_status', 'payment_submitted').order('payment_reported_at', { ascending: true }).limit(20);
  const checkCard = toCheck && toCheck.length ? `<div class="card pay-alert"><h2>Payments to check (${toCheck.length})</h2><p class="muted">These customers say they have paid. Check the bank app for each transfer (look for the reference), then open the booking and confirm. The customer gets the "your car is booked" email.</p><div class="table-wrap"><table class="data"><thead><tr><th>Reference</th><th>Customer</th><th>Paid from (name)</th><th>Vehicle</th><th>Reported</th></tr></thead><tbody>${toCheck.map(b => `<tr class="click" data-open="${esc(b.reference)}"><td class="mono">${esc(b.reference)}</td><td>${esc(b.full_name)}</td><td>${esc(b.payer_name || '')}</td><td>${esc(b.vehicle_category || '')}</td><td>${fmtDate(b.payment_reported_at)}</td></tr>`).join('')}</tbody></table></div></div>` : '';
  let hires = [], pays = [];
  try { [hires, pays] = await Promise.all([loadHires(), loadPayments()]); } catch (e) { /* overview still works */ }
  const today = lagosDay(), ps = paySummary(pays, today.slice(0, 7));
  const todayCard = `<div class="stats stats--today">
    <a class="stat stat--link" href="#hires"><b>${hires.filter(b => !['on_hire', 'completed'].includes(b.status) && b.preferred_date && b.preferred_date <= today && ['confirmed', 'new', 'under_review'].includes(b.status)).length}</b><span>Cars going out today</span></a>
    <a class="stat stat--link" href="#hires"><b>${hires.filter(b => b.status === 'on_hire').length}</b><span>On hire now</span></a>
    <a class="stat stat--link" href="#hires"><b>${hires.filter(b => isDueToday(b, today)).length}</b><span>Due back today / overdue</span></a>
    <a class="stat stat--link stat--money" href="#payments"><b>${ngnWhole(ps.month)}</b><span>Received this month</span></a>
  </div>`;
  panel.innerHTML = `${checkCard}${todayCard}<div class="stats">${BOOKING_STATUSES.map(([s, l], i) => `<div class="stat"><b>${counts[i].count ?? 0}</b><span>${l}</span></div>`).join('')}<div class="stat"><b>${enq.count ?? 0}</b><span>New enquiries</span></div></div>
  <div class="card"><h2>Latest booking requests</h2>${latest.length ? `<div class="table-wrap"><table class="data"><thead><tr><th>Reference</th><th>Customer</th><th>Service</th><th>Status</th><th>Received</th></tr></thead><tbody>
  ${latest.map(b => `<tr class="click" data-open="${esc(b.reference)}"><td class="mono">${esc(b.reference)}</td><td>${esc(b.full_name)}</td><td>${esc(SERVICES[b.service_type])}</td><td><span class="badge b-${b.status}">${statusLabel(b.status)}</span> ${payBadge(b.payment_status)}</td><td>${fmtDate(b.created_at)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No booking requests yet.</p>'}</div>`;
  $$('[data-open]', panel).forEach(r => r.addEventListener('click', () => openBooking(r.dataset.open)));
};

// ---------------------------------------------------------------- Bookings
const bState = { q: '', status: '', service: '', pay: '', page: 0 };
TABS.bookings = async panel => {
  panel.innerHTML = `<div class="toolbar">
    <input type="search" placeholder="Search reference, name or phone" value="${esc(bState.q)}" data-q>
    <select data-st><option value="">All statuses</option>${BOOKING_STATUSES.map(([v, l]) => `<option value="${v}"${bState.status === v ? ' selected' : ''}>${l}</option>`).join('')}</select>
    <select data-pay><option value="">All payments</option>${Object.entries(PAY_LABELS).map(([v, l]) => `<option value="${v}"${bState.pay === v ? ' selected' : ''}>${l}</option>`).join('')}</select>
    <select data-sv><option value="">All services</option>${Object.entries(SERVICES).map(([v, l]) => `<option value="${v}"${bState.service === v ? ' selected' : ''}>${l}</option>`).join('')}</select>
    <button class="btn btn--sm btn--outline" data-csv>Export CSV</button></div><div data-list></div>`;
  let t;
  $('[data-q]', panel).addEventListener('input', e => { clearTimeout(t); t = setTimeout(() => { bState.q = e.target.value.trim(); bState.page = 0; loadBookings(panel); }, 300); });
  $('[data-st]', panel).addEventListener('change', e => { bState.status = e.target.value; bState.page = 0; loadBookings(panel); });
  $('[data-sv]', panel).addEventListener('change', e => { bState.service = e.target.value; bState.page = 0; loadBookings(panel); });
  $('[data-pay]', panel).addEventListener('change', e => { bState.pay = e.target.value; bState.page = 0; loadBookings(panel); });
  $('[data-csv]', panel).addEventListener('click', exportBookings);
  await loadBookings(panel);
};
function bookingQuery(sel = '*', opts) {
  let q = sb.from('bookings').select(sel, opts).order('created_at', { ascending: false });
  if (bState.status) q = q.eq('status', bState.status);
  if (bState.service) q = q.eq('service_type', bState.service);
  if (bState.pay) q = q.eq('payment_status', bState.pay);
  if (bState.q) { const s = bState.q.replace(/[%,()]/g, ''); q = q.or(`reference.ilike.%${s}%,full_name.ilike.%${s}%,phone.ilike.%${s}%`); }
  return q;
}
async function loadBookings(panel) {
  const box = $('[data-list]', panel);
  const from = bState.page * PAGE;
  const { data, count, error } = await bookingQuery('id, reference, full_name, phone, service_type, vehicle_category, preferred_date, status, payment_status, created_at', { count: 'exact' }).range(from, from + PAGE - 1);
  if (error) { box.innerHTML = `<div class="banner">${esc(error.message)}</div>`; return; }
  if (!data.length) { box.innerHTML = '<div class="table-wrap"><div class="empty">No bookings match these filters.</div></div>'; return; }
  box.innerHTML = `<div class="table-wrap"><table class="data"><thead><tr><th>Reference</th><th>Customer</th><th>Phone</th><th>Service</th><th>Preferred date</th><th>Status</th><th>Received</th></tr></thead><tbody>
  ${data.map(b => `<tr class="click" data-open="${esc(b.reference)}"><td class="mono">${esc(b.reference)}</td><td>${esc(b.full_name)}</td><td>${esc(b.phone)}</td><td>${esc(SERVICES[b.service_type])}${b.vehicle_category ? `<br><small class="muted">${esc(b.vehicle_category)}</small>` : ''}</td><td>${esc(b.preferred_date || '—')}</td><td><span class="badge b-${b.status}">${statusLabel(b.status)}</span> ${payBadge(b.payment_status)}</td><td>${fmtDate(b.created_at)}</td></tr>`).join('')}
  </tbody></table></div><div class="pager">${from + 1}–${from + data.length} of ${count} <button class="btn btn--sm btn--outline" data-prev ${bState.page ? '' : 'disabled'}>Previous</button><button class="btn btn--sm btn--outline" data-next ${from + PAGE < count ? '' : 'disabled'}>Next</button></div>`;
  $$('[data-open]', box).forEach(r => r.addEventListener('click', () => openBooking(r.dataset.open)));
  $('[data-prev]', box).addEventListener('click', () => { bState.page--; loadBookings(panel); });
  $('[data-next]', box).addEventListener('click', () => { bState.page++; loadBookings(panel); });
}
async function exportBookings() {
  const { data, error } = await bookingQuery('*').limit(5000);
  if (error) return fail(error, 'Export failed');
  if (!data.length) return toast('Nothing to export');
  const cols = Object.keys(data[0]);
  const csv = [cols.join(','), ...data.map(r => cols.map(c => `"${String(r[c] ?? '').replace(/"/g, '""')}"`).join(','))].join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = `lnk-bookings-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
}
const waIntl = p => { const d = String(p).replace(/\D/g, ''); return d.startsWith('234') ? d : d.startsWith('0') ? `234${d.slice(1)}` : d; };
async function openBooking(reference) {
  const { data: b, error } = await sb.from('bookings').select('*').eq('reference', reference).single();
  if (error) return fail(error, 'Could not open booking');
  const { data: hist } = await sb.from('booking_status_history').select('*').eq('booking_id', b.id).order('created_at');
  let proofUrl = '';
  if (b.receipt_path) { try { const { data: su } = await sb.storage.from('payment-receipts').createSignedUrl(b.receipt_path, 900); proofUrl = (su && su.signedUrl) || ''; } catch (e) { /* receipt link unavailable */ } }
  const rows = [
    ['Service', SERVICES[b.service_type]], ['Customer', b.full_name], ['Phone', b.phone], ['Email', b.email], ['Preferred response', b.response_method],
    ['Vehicle category', b.vehicle_category], ['Company', b.company_name], ['Requirement', b.enquiry_category], ['Detailing service', b.detailing_package], ['Vehicle', b.vehicle_details],
    ['Pickup / collection', b.pickup_location], ['Destination', b.destination], ['Goods', b.goods_description],
    ['Preferred date', b.preferred_date], ['Preferred time', b.preferred_time], ['Return date', b.return_date], ['Passengers', b.passengers], ['Driver required', b.driver_required],
    ['Customer notes', b.notes], ['Submitted from', b.source_page], ['Received', fmtDate(b.created_at)], ['Payment status', PAY_LABELS[b.payment_status] || b.payment_status.replace(/_/g, ' ')],
    ['Assigned vehicle', b.assigned_vehicle], ['Driver', [b.driver_name, b.driver_phone].filter(Boolean).join(' · ')], ['Went out', b.hired_out_at ? fmtDate(b.hired_out_at) : ''], ['Returned', b.returned_at ? fmtDate(b.returned_at) : ''],
    ['Paid from (account name)', b.payer_name], ['Website price', websitePrice(b) ? ngnWhole(websitePrice(b)) : ''], ['Amount customer says they paid', b.amount_paid_kobo ? ngnWhole(b.amount_paid_kobo) : ''], ['Pickup code', b.pickup_code], ['Customer reported payment', b.payment_reported_at ? fmtDate(b.payment_reported_at) : ''],
    ['Payment confirmed', b.payment_confirmed_at ? fmtDate(b.payment_confirmed_at) : ''], ['Booking email sent', b.confirmation_email_sent_at ? fmtDate(b.confirmation_email_sent_at) : ''],
  ].filter(([, v]) => v !== null && v !== undefined && v !== '');
  const waMsg = `Hello ${b.full_name.split(' ')[0]}, this is LNK Imperial Logistics Ltd regarding your request ${b.reference}.`;
  openDrawer(`<span class="eyebrow">Booking request</span><h2 class="mono" style="font-size:1.4rem">${esc(b.reference)}</h2>
  <p><span class="badge b-${b.status}">${statusLabel(b.status)}</span></p>
  <div class="btn-row" style="margin:14px 0 22px"><a class="btn btn--sm btn--navy" href="tel:${esc(b.phone)}">Call customer</a><a class="btn btn--sm btn--whatsapp" target="_blank" rel="noopener" href="https://wa.me/${waIntl(b.phone)}?text=${encodeURIComponent(waMsg)}">WhatsApp customer</a>${b.email ? `<a class="btn btn--sm btn--outline" href="mailto:${esc(b.email)}?subject=${encodeURIComponent(`Your request ${b.reference}`)}">Email</a>` : ''}</div>
  <dl class="kv">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
  ${b.service_type === 'vehicle-hiring' && b.status !== 'cancelled' ? payPanel(b, proofUrl) : ''}
  <form class="form-stack card" data-bk-form>
    <h3 style="margin:0">Update request</h3>
    <div class="row2"><div class="field"><label>Status</label><select name="status">${BOOKING_STATUSES.map(([v, l]) => `<option value="${v}"${b.status === v ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
    <div class="field"><label>Quoted amount (₦) <span class="opt">for payments</span></label><input name="quoted" type="number" min="0" step="0.01" value="${b.quoted_amount_kobo ? b.quoted_amount_kobo / 100 : ''}"></div></div>
    ${b.service_type === 'vehicle-hiring' ? `<div class="field"><label>Assigned vehicle <span class="opt">model and plate number</span></label><input name="assigned_vehicle" maxlength="120" placeholder="e.g. Toyota Sienna · KJA 123 AB" value="${esc(b.assigned_vehicle || '')}"></div>
    <div class="row2"><div class="field"><label>Driver name</label><input name="driver_name" maxlength="120" value="${esc(b.driver_name || '')}"></div><div class="field"><label>Driver phone</label><input name="driver_phone" maxlength="30" inputmode="tel" value="${esc(b.driver_phone || '')}"></div></div>` : ''}
    <div class="field"><label>Internal notes <span class="opt">(staff only)</span></label><textarea name="admin_notes">${esc(b.admin_notes || '')}</textarea></div>
    <button class="btn btn--navy" type="submit">Save changes</button>
  </form>
  <h3 style="font-size:1rem">Status history</h3><ul class="muted" style="font-size:.88rem">${(hist || []).map(h => `<li>${fmtDate(h.created_at)} — ${h.from_status ? `${statusLabel(h.from_status)} → ` : ''}${statusLabel(h.to_status)}</li>`).join('')}</ul>`);
  const pf = $('[data-confirm-pay]');
  if (pf) pf.addEventListener('submit', async e => {
    e.preventDefault();
    const btn = $('button[type=submit]', pf), amount = (pf.amount ? pf.amount.value : '').replace(/[^\d.]/g, '');
    if (!(parseFloat(amount) > 0)) return toast('Enter the amount you received in the bank app', true);
    if (b.payment_status !== 'payment_submitted' && !confirm('The customer has not uploaded a receipt for this booking. Confirm the payment anyway?')) return;
    btn.disabled = true; btn.textContent = 'Confirming…';
    const { data: nb, error: err } = await sb.rpc('admin_confirm_payment', { p_booking_id: b.id, p_amount_naira: parseFloat(amount) });
    if (err || !nb) { btn.disabled = false; btn.textContent = 'Confirm payment & issue receipt'; return fail(err || {}, 'Could not confirm'); }
    const sent = await emailReceipt(b.id);
    toast(sent.ok ? `Payment confirmed. Booking receipt emailed to ${b.email}${sent.demo ? ' (demo: no real email is sent)' : ''}. You can also send it on WhatsApp.` : 'Payment confirmed and booking receipt issued. Email is not set up yet, so tap "Send receipt on WhatsApp".', !sent.ok);
    refreshCounts(); openBooking(b.reference);
    const panel = $('[data-panel]'); if (panel && location.hash) go(location.hash.slice(1));
  });
  const em = $('[data-email-receipt]');
  if (em) em.addEventListener('click', async () => {
    em.disabled = true; em.textContent = 'Sending…';
    const sent = await emailReceipt(b.id);
    em.disabled = false; em.textContent = 'Email receipt again';
    toast(sent.ok ? `Booking receipt emailed to ${b.email}${sent.demo ? ' (demo)' : ''}` : (sent.reason || 'Email is not set up yet. Send the receipt on WhatsApp instead.'), !sent.ok);
  });
  $('[data-bk-form]').addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target;
    const q = f.quoted.value ? Math.round(parseFloat(f.quoted.value) * 100) : null;
    if (q !== null && (!isFinite(q) || q <= 0)) return toast('Enter a valid amount or leave it empty', true);
    const upd = { status: f.status.value, admin_notes: f.admin_notes.value.trim() || null, quoted_amount_kobo: q };
    if (f.assigned_vehicle) Object.assign(upd, { assigned_vehicle: f.assigned_vehicle.value.trim() || null, driver_name: f.driver_name.value.trim() || null, driver_phone: f.driver_phone.value.trim() || null });
    Object.assign(upd, hireStamps(b, upd.status));
    const { error: err } = await sb.from('bookings').update(upd).eq('id', b.id);
    if (err) return fail(err, 'Save failed');
    toast('Booking updated'); closeDrawer(); refreshCounts();
    if (location.hash === '#bookings') loadBookings($('[data-panel]')); else go(location.hash.slice(1));
  });
}

// Send the booking receipt by email (Edge Function "send-booking-receipt"). Returns { ok, reason }.
async function emailReceipt(id) {
  try {
    const { data: r, error } = await sb.functions.invoke('send-booking-receipt', { body: { booking_id: id } });
    if (error || !r || r.error) return { ok: false, reason: (r && (r.reason || r.error)) || '' };
    return { ok: !!r.emailSent, demo: r.demo, reason: r.reason };
  } catch (e) { return { ok: false }; }
}
function payPanel(b, proofUrl) {
  const paid = b.payment_status === 'paid';
  const proof = b.receipt_path ? (proofUrl
    ? (/\.pdf$/i.test(b.receipt_path) ? `<a class="btn btn--sm btn--outline" href="${esc(proofUrl)}" target="_blank" rel="noopener">Open uploaded receipt (PDF)</a>` : `<a href="${esc(proofUrl)}" target="_blank" rel="noopener" class="proof"><img src="${esc(proofUrl)}" alt="Customer's uploaded transfer receipt"><span>Open full size</span></a>`)
    : '<p class="muted">Receipt uploaded, but it could not be loaded right now.</p>') : '';
  if (paid) return `<div class="card pay-panel is-paid">
    <h3 style="margin:0 0 6px">Payment confirmed ✓</h3>
    <p class="muted" style="margin:0 0 12px">Confirmed ${fmtDate(b.payment_confirmed_at)}${b.quoted_amount_kobo ? ` · ${ngnWhole(b.quoted_amount_kobo)}` : ''}. The customer shows the booking receipt at the office; check the pickup code before handing over the car.</p>
    ${b.pickup_code ? `<div class="pickup-code"><span>Pickup code</span><strong>${esc(b.pickup_code)}</strong></div>
    <div class="btn-row" style="margin-top:12px">
      <a class="btn btn--sm btn--navy" href="${esc(receiptUrl(b))}" target="_blank" rel="noopener">Open booking receipt</a>
      <a class="btn btn--sm btn--wa" href="${esc(receiptWa(b))}" target="_blank" rel="noopener">Send receipt on WhatsApp</a>
      <button type="button" class="btn btn--sm btn--outline" data-email-receipt${!b.email ? ' disabled title="No email on this booking"' : ''}>${b.confirmation_email_sent_at ? 'Email receipt again' : 'Email receipt'}</button>
    </div>` : ''}
    ${proof ? `<details style="margin-top:12px"><summary>Customer's transfer receipt</summary><div style="margin-top:8px">${proof}</div></details>` : ''}
  </div>`;
  return `<form class="card pay-panel" data-confirm-pay>
    <h3 style="margin:0 0 6px">Bank transfer payment</h3>
    ${b.payment_status === 'payment_submitted'
      ? `${websitePrice(b) && b.amount_paid_kobo && websitePrice(b) !== b.amount_paid_kobo ? `<div class="amount-warn">⚠ The website price is <strong>${ngnWhole(websitePrice(b))}</strong> but the customer says they paid <strong>${ngnWhole(b.amount_paid_kobo)}</strong>. Check the amount in the bank app.</div>` : ''}<p class="muted" style="margin:0 0 10px">${websitePrice(b) ? `Website price: <strong>${ngnWhole(websitePrice(b))}</strong>. ` : ''}The customer uploaded a receipt${b.amount_paid_kobo ? ` for <strong>${ngnWhole(b.amount_paid_kobo)}</strong>` : ''}${b.payer_name ? ` from an account named <strong>${esc(b.payer_name)}</strong>` : ''}. <strong>Check the bank app</strong> for a transfer with reference <strong>${esc(b.reference)}</strong> before confirming. A screenshot alone is not proof of payment.</p>${proof}`
      : `<p class="muted" style="margin:0 0 10px">Waiting for the customer to pay and upload a receipt. If they paid another way (for example, they brought the receipt to the office), you can still confirm once the money is in the account.</p>`}
    <div class="field" style="margin-top:12px"><label>Amount received in the bank app (₦)</label><input name="amount" inputmode="numeric" value="${b.amount_paid_kobo ? b.amount_paid_kobo / 100 : (b.quoted_amount_kobo ? b.quoted_amount_kobo / 100 : (websitePrice(b) ? websitePrice(b) / 100 : ''))}"></div>
    <button class="btn btn--navy" type="submit">Confirm payment &amp; issue receipt</button>
    <p class="muted" style="margin:10px 0 0;font-size:.82rem">This issues a booking receipt with a pickup code, emails it to the customer (once email is set up) and lets you send it on WhatsApp.</p>
  </form>`;
}

// ---------------------------------------------------------------- Hire tracker
// Times a car went out / came back, set when staff change the status
function hireStamps(b, status) {
  const out = {};
  if (status === 'on_hire' && !b.hired_out_at) out.hired_out_at = new Date().toISOString();
  if (status === 'completed' && b.status === 'on_hire' && !b.returned_at) out.returned_at = new Date().toISOString();
  return out;
}
async function loadHires() {
  const { data, error } = await sb.from('bookings').select('*').eq('service_type', 'vehicle-hiring').neq('status', 'cancelled').gte('preferred_date', lagosDay(-120)).order('preferred_date', { ascending: true }).limit(1000);
  if (error) throw error;
  return data || [];
}
// "Due back Tue 26 Dec, 7:30 pm · in 1h 20m" (red when overdue)
const dueLine = b => {
  if (b.status === 'on_hire' && b.due_back_at) {
    const ms = Date.parse(b.due_back_at) - Date.now(), m = Math.abs(Math.round(ms / 60000));
    const span = m >= 1440 ? `${Math.floor(m / 1440)}d ${Math.floor((m % 1440) / 60)}h` : m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`;
    const when = new Date(b.due_back_at).toLocaleString('en-NG', { timeZone: 'Africa/Lagos', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
    return `<br><span class="${ms < 0 ? 'due-late' : ms < 2 * 36e5 ? 'due-soon' : 'muted'}">due ${esc(when)} · ${ms < 0 ? `overdue ${span}` : `in ${span}`}</span>`;
  }
  if (b.hire_hours) return `<br><span class="muted">${b.hire_hours} hour${b.hire_hours > 1 ? 's' : ''} from handover</span>`;
  return b.return_date ? `<br><span class="muted">back ${esc(b.return_date)}${b.return_time ? ` ${esc(String(b.return_time).slice(0, 5))}` : ''}</span>` : '';
};
const isDueToday = (b, today) => b.status === 'on_hire' && (b.due_back_at ? new Date(b.due_back_at).toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' }) <= today : (b.return_date && b.return_date <= today));
const hireRow = (b, actions = '') => `<tr class="click" data-open="${esc(b.reference)}">
  <td class="mono">${esc(b.reference)}</td><td>${esc(b.full_name)}<br><span class="muted">${esc(b.phone)}</span></td>
  <td>${esc(clsName(b.vehicle_category))}${b.assigned_vehicle ? `<br><span class="muted">${esc(b.assigned_vehicle)}</span>` : ''}</td>
  <td>${esc(b.pickup_location || '')}${b.destination ? ` → ${esc(b.destination)}` : ''}</td>
  <td>${esc(b.preferred_date || '')}${b.preferred_time ? ` ${esc(String(b.preferred_time).slice(0, 5))}` : ''}${dueLine(b)}</td>
  <td>${esc(b.driver_name || '—')}</td>
  <td><span class="badge b-${b.status}">${statusLabel(b.status)}</span> ${payBadge(b.payment_status)}</td>
  <td class="nowrap">${actions}</td></tr>`;
const hireTable = (rows, actions, empty) => rows.length ? `<div class="table-wrap"><table class="data"><thead><tr><th>Reference</th><th>Customer</th><th>Vehicle</th><th>Route</th><th>Dates</th><th>Driver</th><th>Status</th><th></th></tr></thead><tbody>${rows.map(b => hireRow(b, actions(b))).join('')}</tbody></table></div>` : `<p class="muted">${empty}</p>`;
TABS.hires = async panel => {
  const all = await loadHires();
  const today = lagosDay(), in14 = lagosDay(14);
  const live = all.filter(b => b.status !== 'completed');
  const goingOut = live.filter(b => b.status !== 'on_hire' && b.preferred_date && b.preferred_date <= today && ['confirmed', 'new', 'under_review'].includes(b.status));
  const onHire = all.filter(b => b.status === 'on_hire');
  const dueBack = onHire.filter(b => isDueToday(b, today));
  const upcoming = live.filter(b => b.status !== 'on_hire' && b.preferred_date > today && b.preferred_date <= in14);
  const done = all.filter(b => b.status === 'completed').sort((a, c) => String(c.returned_at || c.return_date || '').localeCompare(String(a.returned_at || a.return_date || ''))).slice(0, 30);
  const byClass = {};
  onHire.forEach(b => { byClass[clsName(b.vehicle_category)] = (byClass[clsName(b.vehicle_category)] || 0) + 1; });
  const week = Array.from({ length: 7 }, (_, i) => lagosDay(i));
  const sendBtn = b => `<button class="btn btn--sm btn--navy" data-act="out" data-id="${b.id}">Send out</button>`;
  const backBtn = b => `<button class="btn btn--sm btn--outline" data-act="back" data-id="${b.id}">Mark returned</button>`;
  panel.innerHTML = `<form class="card verify" data-verify>
    <h2 style="margin:0 0 4px">Verify a booking receipt</h2>
    <p class="muted" style="margin:0 0 12px">When a customer comes to collect a car, type the pickup code from their booking receipt (or their booking reference).</p>
    <div class="verify__row"><input name="code" placeholder="e.g. K7M4QX or LNK-…" autocomplete="off" aria-label="Pickup code or booking reference"><button class="btn btn--navy" type="submit">Check</button></div>
    <div data-verify-out></div>
  </form>
  <div class="banner">Track every vehicle hire: what goes out today, what is on the road, what is due back, and what is coming up. Open a booking to record the exact car (plate number) and driver. <strong>Send out</strong> marks a car as On Hire; <strong>Mark returned</strong> completes the hire.</div>
  <div class="stats">
    <div class="stat"><b>${goingOut.length}</b><span>Going out today${goingOut.some(b => b.preferred_date < today) ? ' (incl. late)' : ''}</span></div>
    <div class="stat"><b>${onHire.length}</b><span>On hire now</span></div>
    <div class="stat${dueBack.length ? ' stat--alert' : ''}"><b>${dueBack.length}</b><span>Due back today / overdue</span></div>
    <div class="stat"><b>${upcoming.length}</b><span>Upcoming (14 days)</span></div>
  </div>
  ${onHire.length ? `<div class="chips-row">${Object.entries(byClass).map(([k, n]) => `<span class="chip">${esc(k)}: <strong>${n}</strong> on hire</span>`).join('')}</div>` : ''}
  <div class="card"><h2>Next 7 days</h2><div class="week">${week.map(d => { const list = live.filter(b => b.preferred_date === d || (b.status === 'on_hire' && b.return_date === d)); return `<div class="day${d === today ? ' is-today' : ''}"><div class="day__h">${d === today ? 'Today' : dayLabel(d)}</div>${list.map(b => `<button class="day__item ${b.status === 'on_hire' && b.return_date === d ? 'is-return' : (b.payment_status === 'paid' ? 'is-paid' : '')}" data-open="${esc(b.reference)}"><strong>${b.status === 'on_hire' && b.return_date === d ? '↩ ' : ''}${esc(clsName(b.vehicle_category))}</strong><span>${esc(b.full_name.split(' ')[0])}${b.preferred_time && b.preferred_date === d ? ` · ${esc(String(b.preferred_time).slice(0, 5))}` : ''}</span></button>`).join('') || '<span class="muted day__none">—</span>'}</div>`; }).join('')}</div>
  <p class="muted" style="font-size:.82rem;margin:10px 0 0">Green = paid · ↩ = due back that day</p></div>
  <div class="card"><h2>Going out today</h2>${hireTable(goingOut, sendBtn, 'Nothing scheduled to go out today.')}</div>
  <div class="card"><h2>On hire now</h2>${hireTable(onHire.map(b => ({ ...b, _late: b.return_date && b.return_date < today })), backBtn, 'No vehicles are out right now.')}</div>
  <div class="card"><h2>Upcoming</h2>${hireTable(upcoming, () => '', 'No hires booked for the next 14 days.')}</div>
  <div class="card"><h2>Recently completed</h2>${hireTable(done, () => '', 'No completed hires yet.')}</div>`;
  $$('[data-open]', panel).forEach(r => r.addEventListener('click', e => { if (e.target.closest('[data-act]')) return; openBooking(r.dataset.open); }));
  $('[data-verify]', panel).addEventListener('submit', async e => {
    e.preventDefault();
    const out = $('[data-verify-out]', panel), q = e.target.code.value.trim().toUpperCase();
    if (!q) return;
    const { data: v } = await sb.from('bookings').select('*').eq(q.startsWith('LNK-') ? 'reference' : 'pickup_code', q).maybeSingle();
    if (!v) { out.innerHTML = `<div class="verify__res bad">No booking found for <strong>${esc(q)}</strong>. Do not hand over a car.</div>`; return; }
    const ok = v.payment_status === 'paid' && v.service_type === 'vehicle-hiring' && v.status !== 'cancelled';
    out.innerHTML = `<div class="verify__res ${ok ? 'good' : 'bad'}">
      <strong>${ok ? '✓ Valid, paid booking' : '✕ Not valid for collection'}</strong>
      <div class="verify__grid"><span>Reference</span><b class="mono">${esc(v.reference)}</b><span>Customer</span><b>${esc(v.full_name)} · ${esc(v.phone)}</b><span>Vehicle</span><b>${esc(clsName(v.vehicle_category))}${v.assigned_vehicle ? ` · ${esc(v.assigned_vehicle)}` : ''}</b><span>Pickup</span><b>${esc(v.preferred_date || '')} ${v.preferred_time ? esc(String(v.preferred_time).slice(0, 5)) : ''}</b><span>Amount</span><b>${v.quoted_amount_kobo ? ngnWhole(v.quoted_amount_kobo) : '—'}</b><span>Status</span><b>${statusLabel(v.status)} ${payBadge(v.payment_status)}</b></div>
      ${!ok ? `<p>${v.payment_status !== 'paid' ? 'The payment has not been confirmed.' : 'This booking was cancelled.'}</p>` : ''}
      ${v.status === 'on_hire' ? '<p>This car has already been handed over.</p>' : ''}${v.status === 'completed' ? '<p>This hire is already completed.</p>' : ''}
      <p class="muted" style="font-size:.85rem">Check the customer's photo ID matches <strong>${esc(v.full_name)}</strong>.</p>
      <div class="btn-row">${ok && !['on_hire', 'completed'].includes(v.status) ? `<button type="button" class="btn btn--sm btn--navy" data-handover="${v.id}">Hand over car (mark On Hire)</button>` : ''}<button type="button" class="btn btn--sm btn--outline" data-open-v="${esc(v.reference)}">Open booking</button></div>
    </div>`;
    const ho = $('[data-handover]', out);
    if (ho) ho.addEventListener('click', async () => { ho.disabled = true; const { error } = await sb.from('bookings').update({ status: 'on_hire', ...hireStamps(v, 'on_hire') }).eq('id', v.id); if (error) { ho.disabled = false; return fail(error, 'Could not update'); } toast(`${v.reference} handed over. Now On Hire`); TABS.hires(panel); });
    $('[data-open-v]', out).addEventListener('click', () => openBooking(v.reference));
  });
  $$('[data-act]', panel).forEach(btn => btn.addEventListener('click', async e => {
    e.stopPropagation();
    const b = all.find(x => x.id === btn.dataset.id); if (!b) return;
    const status = btn.dataset.act === 'out' ? 'on_hire' : 'completed';
    if (status === 'on_hire' && b.payment_status !== 'paid' && !confirm(`${b.reference} is not marked as paid yet. Send the car out anyway?`)) return;
    btn.disabled = true;
    const { error } = await sb.from('bookings').update({ status, ...hireStamps(b, status) }).eq('id', b.id);
    if (error) { btn.disabled = false; return fail(error, 'Could not update'); }
    toast(status === 'on_hire' ? `${b.reference} is now On Hire` : `${b.reference} returned. Hire completed`);
    TABS.hires(panel);
  }));
};

// ---------------------------------------------------------------- Enquiries
const eState = { q: '', status: '', page: 0 };
TABS.enquiries = async panel => {
  panel.innerHTML = `<div class="toolbar"><input type="search" placeholder="Search reference, name, phone or email" value="${esc(eState.q)}" data-q>
  <select data-st><option value="">All statuses</option>${ENQ_STATUSES.map(([v, l]) => `<option value="${v}"${eState.status === v ? ' selected' : ''}>${l}</option>`).join('')}</select></div><div data-list></div>`;
  let t;
  $('[data-q]', panel).addEventListener('input', e => { clearTimeout(t); t = setTimeout(() => { eState.q = e.target.value.trim(); eState.page = 0; loadEnq(panel); }, 300); });
  $('[data-st]', panel).addEventListener('change', e => { eState.status = e.target.value; eState.page = 0; loadEnq(panel); });
  await loadEnq(panel);
};
async function loadEnq(panel) {
  const box = $('[data-list]', panel);
  let q = sb.from('contact_enquiries').select('*', { count: 'exact' }).order('created_at', { ascending: false });
  if (eState.status) q = q.eq('status', eState.status);
  if (eState.q) { const s = eState.q.replace(/[%,()]/g, ''); q = q.or(`reference.ilike.%${s}%,full_name.ilike.%${s}%,phone.ilike.%${s}%,email.ilike.%${s}%`); }
  const from = eState.page * PAGE;
  const { data, count, error } = await q.range(from, from + PAGE - 1);
  if (error) { box.innerHTML = `<div class="banner">${esc(error.message)}</div>`; return; }
  if (!data.length) { box.innerHTML = '<div class="table-wrap"><div class="empty">No enquiries found.</div></div>'; return; }
  box.innerHTML = `<div class="table-wrap"><table class="data"><thead><tr><th>Reference</th><th>Name</th><th>Category</th><th>Message</th><th>Status</th><th>Received</th></tr></thead><tbody>
  ${data.map(m => `<tr class="click" data-id="${m.id}"><td class="mono">${esc(m.reference)}</td><td>${esc(m.full_name)}<br><small class="muted">${esc(m.phone)}</small></td><td>${esc(m.category)}</td><td>${esc(m.message.slice(0, 90))}${m.message.length > 90 ? '…' : ''}</td><td><span class="badge b-${m.status}">${statusLabel(m.status, ENQ_STATUSES)}</span></td><td>${fmtDate(m.created_at)}</td></tr>`).join('')}
  </tbody></table></div><div class="pager">${from + 1}–${from + data.length} of ${count} <button class="btn btn--sm btn--outline" data-prev ${eState.page ? '' : 'disabled'}>Previous</button><button class="btn btn--sm btn--outline" data-next ${from + PAGE < count ? '' : 'disabled'}>Next</button></div>`;
  $('[data-prev]', box).addEventListener('click', () => { eState.page--; loadEnq(panel); });
  $('[data-next]', box).addEventListener('click', () => { eState.page++; loadEnq(panel); });
  $$('[data-id]', box).forEach(r => r.addEventListener('click', () => {
    const m = data.find(x => x.id === r.dataset.id);
    openDrawer(`<span class="eyebrow">Contact enquiry</span><h2 class="mono" style="font-size:1.4rem">${esc(m.reference)}</h2>
    <div class="btn-row" style="margin:14px 0 22px"><a class="btn btn--sm btn--navy" href="tel:${esc(m.phone)}">Call</a><a class="btn btn--sm btn--whatsapp" target="_blank" rel="noopener" href="https://wa.me/${waIntl(m.phone)}">WhatsApp</a><a class="btn btn--sm btn--outline" href="mailto:${esc(m.email)}?subject=${encodeURIComponent(`Re: your enquiry ${m.reference}`)}">Email</a></div>
    <dl class="kv"><dt>Name</dt><dd>${esc(m.full_name)}</dd><dt>Phone</dt><dd>${esc(m.phone)}</dd><dt>Email</dt><dd>${esc(m.email)}</dd><dt>Category</dt><dd>${esc(m.category)}</dd><dt>Message</dt><dd>${esc(m.message)}</dd><dt>Received</dt><dd>${fmtDate(m.created_at)}</dd></dl>
    <form class="form-stack card" data-enq-form><div class="field"><label>Status</label><select name="status">${ENQ_STATUSES.map(([v, l]) => `<option value="${v}"${m.status === v ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
    <div class="field"><label>Internal notes</label><textarea name="admin_notes">${esc(m.admin_notes || '')}</textarea></div><button class="btn btn--navy">Save</button></form>`);
    $('[data-enq-form]').addEventListener('submit', async e => {
      e.preventDefault();
      const { error: err } = await sb.from('contact_enquiries').update({ status: e.target.status.value, admin_notes: e.target.admin_notes.value.trim() || null }).eq('id', m.id);
      if (err) return fail(err, 'Save failed');
      toast('Enquiry updated'); closeDrawer(); loadEnq(panel); refreshCounts();
    });
  }));
}

// ---------------------------------------------------------------- Media upload helper
async function uploadImage(file, folder) {
  if (!file) return null;
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('Use a JPG, PNG or WebP image');
  if (file.size > 5 * 1024 * 1024) throw new Error('Image must be under 5 MB');
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${file.type.split('/')[1].replace('jpeg', 'jpg')}`;
  const { error } = await sb.storage.from('site-media').upload(path, file, { cacheControl: '31536000', contentType: file.type });
  if (error) throw error;
  return { path, url: sb.storage.from('site-media').getPublicUrl(path).data.publicUrl };
}

// ---------------------------------------------------------------- Vehicles
const FILTERS = [['cars', 'Saloon cars'], ['suv', 'SUVs'], ['luxury', 'Luxury'], ['family', 'Family'], ['commercial', 'Commercial']];
const UNITS = ['per day', 'per trip', 'per hour', 'per week'];
const slugify = v => String(v).toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 60);
const priceText = v => v.price_amount ? `₦${Number(v.price_amount).toLocaleString('en-NG')} ${v.price_unit || 'per day'}` : (v.price_display || 'Price on request');
TABS.fleet = async panel => {
  const { data, error } = await sb.from('vehicle_categories').select('*').order('sort_order');
  if (error) throw error;
  panel.innerHTML = `<div class="banner">Add each vehicle with its photo, details and booking price. Changes appear on the website (Fleet page and the moving vehicle carousel) as soon as you save. Untick “Show on website” to hide a vehicle without deleting it.</div>
  <div class="toolbar"><input type="search" placeholder="Search vehicles" data-vq><span class="spacer"></span><button class="btn btn--sm btn--navy" data-add>+ Add vehicle</button></div>
  <div class="thumbs" data-vlist>${data.map(v => `<div class="thumb" data-v="${esc((v.name + ' ' + (v.type_label || '')).toLowerCase())}"><img src="${esc(v.image_url)}" alt="${esc(v.image_alt)}" loading="lazy"><div><strong>${esc(v.name)}</strong><br><span class="muted">${esc(v.type_label || '')} · ${esc(priceText(v))}</span><br><span class="muted">${v.is_active ? 'Visible on website' : 'Hidden'}</span><div class="actions"><button class="btn btn--sm btn--outline" data-edit="${v.id}">Edit</button></div></div></div>`).join('') || '<p class="muted">No vehicles yet. Click “Add vehicle”.</p>'}</div>`;
  $('[data-add]', panel).addEventListener('click', () => fleetForm());
  $$('[data-edit]', panel).forEach(b => b.addEventListener('click', () => fleetForm(data.find(v => v.id === b.dataset.edit))));
  $('[data-vq]', panel).addEventListener('input', e => { const q = e.target.value.toLowerCase(); $$('[data-v]', panel).forEach(c => { c.style.display = c.dataset.v.includes(q) ? '' : 'none'; }); });
};
function fleetForm(v = {}) {
  openDrawer(`<h2>${v.id ? 'Edit vehicle' : 'Add a vehicle'}</h2><form class="form-stack" data-f novalidate>
  <div class="field"><label>Photo</label>${v.image_url ? `<img src="${esc(v.image_url)}" alt="" style="width:100%;aspect-ratio:16/10;object-fit:cover;border-radius:12px;margin-bottom:8px" data-preview>` : '<img alt="" style="display:none;width:100%;aspect-ratio:16/10;object-fit:cover;border-radius:12px;margin-bottom:8px" data-preview>'}
    <input type="file" name="file" accept="image/jpeg,image/png,image/webp"><div class="hint">JPG, PNG or WebP, under 5 MB. Landscape photos look best. Or paste an image link:</div><input name="image_url" value="${esc(v.image_url || '')}" placeholder="https://..."></div>
  <div class="row2"><div class="field"><label>Vehicle name</label><input name="name" required value="${esc(v.name || '')}" placeholder="e.g. Toyota Land Cruiser"></div>
  <div class="field"><label>Type label</label><input name="type_label" value="${esc(v.type_label || '')}" placeholder="e.g. SUV, Saloon, Bus"></div></div>
  <div class="row2"><div class="field"><label>Category (for the filter)</label><select name="filter_group">${FILTERS.map(([k, l]) => `<option value="${k}"${v.filter_group === k ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
  <div class="field"><label>Display order</label><input name="sort_order" type="number" value="${v.sort_order ?? 100}"><div class="hint">Lower numbers show first</div></div></div>
  <div class="field"><label>Description</label><textarea name="description" maxlength="400" placeholder="A short line about the vehicle and what it is good for">${esc(v.description || '')}</textarea></div>
  <div class="field"><label>Photo description (for accessibility and Google)</label><input name="image_alt" value="${esc(v.image_alt || '')}" placeholder="e.g. Black Toyota Land Cruiser parked outside"></div>
  <h3 style="font-size:1rem;margin:6px 0 0">Booking price</h3>
  <div class="row2"><div class="field"><label>Price (₦)</label><input name="price_amount" type="number" min="0" step="100" value="${v.price_amount ?? ''}" placeholder="e.g. 85000"><div class="hint">Leave empty to show “Price on request”</div></div>
  <div class="field"><label>Charged</label><select name="price_unit">${UNITS.map(u => `<option${(v.price_unit || 'per day') === u ? ' selected' : ''}>${u}</option>`).join('')}</select></div></div>
  <h3 style="font-size:1rem;margin:6px 0 0">Details</h3>
  <div class="row2"><div class="field"><label>Seats</label><input name="passenger_capacity" type="number" min="1" max="80" value="${v.passenger_capacity ?? ''}"></div>
  <div class="field"><label>Transmission</label><select name="transmission"><option value="">Not specified</option>${['Automatic', 'Manual'].map(t => `<option${v.transmission === t ? ' selected' : ''}>${t}</option>`).join('')}</select></div></div>
  <div class="row2"><div class="field"><label>Air conditioning</label><select name="air_conditioning"><option value="">Not specified</option><option value="true"${v.air_conditioning === true ? ' selected' : ''}>Yes</option><option value="false"${v.air_conditioning === false ? ' selected' : ''}>No</option></select></div>
  <div class="field"><label>Web address name</label><input name="slug" value="${esc(v.slug || '')}" placeholder="filled in automatically"><div class="hint">Used in booking links</div></div></div>
  <label class="check"><input type="checkbox" name="is_active" ${v.is_active !== false ? 'checked' : ''}> Show on website</label>
  <div class="btn-row"><button class="btn btn--navy" type="submit">Save vehicle</button>${v.id ? '<button type="button" class="btn btn--danger" data-del>Delete</button>' : ''}</div></form>`);
  const f = $('[data-f]');
  const prev = $('[data-preview]', f);
  f.file.addEventListener('change', () => { const file = f.file.files[0]; if (file) { prev.src = URL.createObjectURL(file); prev.style.display = 'block'; } });
  f.name.addEventListener('input', () => { if (!v.id) f.slug.value = slugify(f.name.value); });
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const btn = $('button[type=submit]', f); btn.disabled = true; btn.textContent = 'Saving…';
    try {
      const up = await uploadImage(f.file.files[0], 'fleet');
      const name = f.name.value.trim();
      const row = {
        name, slug: slugify(f.slug.value || name), type_label: f.type_label.value.trim() || null, filter_group: f.filter_group.value, sort_order: +f.sort_order.value || 100,
        description: f.description.value.trim() || null, image_url: up ? up.url : f.image_url.value.trim(), image_alt: f.image_alt.value.trim() || name,
        is_illustrative: false, passenger_capacity: f.passenger_capacity.value ? +f.passenger_capacity.value : null,
        transmission: f.transmission.value || null, air_conditioning: f.air_conditioning.value === '' ? null : f.air_conditioning.value === 'true',
        price_amount: f.price_amount.value === '' ? null : Math.max(0, +f.price_amount.value), price_unit: f.price_unit.value, is_active: f.is_active.checked,
      };
      if (!row.name) throw new Error('Enter the vehicle name');
      if (!row.image_url) throw new Error('Add a photo');
      if (!/^[a-z0-9-]{2,60}$/.test(row.slug)) throw new Error('The web address name can only use letters, numbers and dashes');
      const { error } = v.id ? await sb.from('vehicle_categories').update(row).eq('id', v.id) : await sb.from('vehicle_categories').insert(row);
      if (error) throw error;
      toast('Vehicle saved'); closeDrawer(); go('fleet');
    } catch (err) { btn.disabled = false; btn.textContent = 'Save vehicle'; fail(err, 'Save failed'); }
  });
  const del = $('[data-del]', f);
  if (del) del.addEventListener('click', async () => {
    if (!confirm(`Delete "${v.name}"? You can hide it instead by unticking "Show on website".`)) return;
    const { error } = await sb.from('vehicle_categories').delete().eq('id', v.id);
    if (error) return fail(error, 'Delete failed');
    toast('Deleted'); closeDrawer(); go('fleet');
  });
}

// ---------------------------------------------------------------- Price list (routes)
const ngn = v => `₦${Number(v).toLocaleString('en-NG')}`;
TABS.prices = async panel => {
  const { data, error } = await sb.from('route_prices').select('*').order('sort_order').order('vehicle_class');
  if (error) throw error;
  panel.innerHTML = `<div class="banner">These prices appear in the price list on the Vehicle Hiring page and in the chat assistant. Edit a row when prices change, or untick “Show on website” to hide a route.</div>
  <div class="toolbar"><span class="spacer"></span><button class="btn btn--sm btn--navy" data-add>+ Add route</button></div>
  ${data.length ? `<div class="table-wrap"><table class="data"><thead><tr><th>Vehicle class</th><th>Route</th><th>Price range</th><th>Order</th><th>Status</th></tr></thead><tbody>
  ${data.map(r => `<tr class="click" data-id="${r.id}"><td>${esc(r.vehicle_class)}</td><td>${esc(r.route)}</td><td>${ngn(r.price_min)}${r.price_max && Number(r.price_max) !== Number(r.price_min) ? ` – ${ngn(r.price_max)}` : ''}</td><td>${r.sort_order}</td><td>${r.is_active ? 'Shown' : 'Hidden'}</td></tr>`).join('')}</tbody></table></div>` : '<div class="card empty">No routes yet.</div>'}`;
  $('[data-add]', panel).addEventListener('click', () => priceForm());
  $$('[data-id]', panel).forEach(row => row.addEventListener('click', () => priceForm(data.find(r => r.id === row.dataset.id))));
};
function priceForm(r = {}) {
  openDrawer(`<h2>${r.id ? 'Edit route price' : 'Add a route'}</h2><form class="form-stack" data-f novalidate>
  <div class="row2"><div class="field"><label>Vehicle class</label><input name="vehicle_class" list="lnk-classes" value="${esc(r.vehicle_class || 'Sedan')}"><datalist id="lnk-classes"><option value="Sedan"><option value="Mini SUV"><option value="SUV"><option value="Space Bus"></datalist><div class="hint">Must match a tab on the website: Sedan, Mini SUV, SUV or Space Bus</div></div>
  <div class="field"><label>Display order</label><input name="sort_order" type="number" value="${r.sort_order ?? 100}"></div></div>
  <div class="field"><label>Route</label><input name="route" value="${esc(r.route || 'Ibadan to ')}" placeholder="e.g. Ibadan to Abuja"></div>
  <div class="field"><label>Destination (fills the booking form)</label><input name="destination" value="${esc(r.destination || '')}" placeholder="e.g. Abuja"><div class="hint">Type <strong>Hourly</strong> here for the per-hour rate within Ibadan.</div></div>
  <div class="row2"><div class="field"><label>Price (₦) <span class="opt">exact price, or the lowest of a range</span></label><input name="price_min" type="number" min="0" step="1000" value="${r.price_min ?? ''}"></div>
  <div class="field"><label>Highest price (₦) <span class="opt">leave empty for an exact price</span></label><input name="price_max" type="number" min="0" step="1000" value="${r.price_max ?? ''}"></div></div>
  <label class="check"><input type="checkbox" name="is_active" ${r.is_active !== false ? 'checked' : ''}> Show on website</label>
  <div class="btn-row"><button class="btn btn--navy" type="submit">Save</button>${r.id ? '<button type="button" class="btn btn--danger" data-del>Delete</button>' : ''}</div></form>`);
  const f = $('[data-f]');
  f.route.addEventListener('input', () => { if (!r.id && !f.destination.dataset.touched) f.destination.value = f.route.value.replace(/^\s*ibadan\s+to\s+/i, '').trim(); });
  f.destination.addEventListener('input', () => { f.destination.dataset.touched = '1'; });
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const row = { vehicle_class: f.vehicle_class.value.trim() || 'Sedan', route: f.route.value.trim(), destination: f.destination.value.trim(), price_min: f.price_min.value === '' ? null : +f.price_min.value, price_max: f.price_max.value === '' ? null : +f.price_max.value, sort_order: +f.sort_order.value || 100, is_active: f.is_active.checked };
    if (row.route.length < 3 || row.destination.length < 2) return toast('Enter the route and destination', true);
    if (row.price_min == null || row.price_min < 0) return toast('Enter the lowest price', true);
    if (row.price_max != null && row.price_max < row.price_min) return toast('Highest price must be more than the lowest price', true);
    const { error } = r.id ? await sb.from('route_prices').update(row).eq('id', r.id) : await sb.from('route_prices').insert(row);
    if (error) return fail(error, 'Save failed');
    toast('Price saved'); closeDrawer(); go('prices');
  });
  const del = $('[data-del]', f);
  if (del) del.addEventListener('click', async () => {
    if (!confirm(`Delete the price for "${r.route}"?`)) return;
    const { error } = await sb.from('route_prices').delete().eq('id', r.id);
    if (error) return fail(error, 'Delete failed');
    toast('Deleted'); closeDrawer(); go('prices');
  });
}

// ---------------------------------------------------------------- Gallery
const GCATS = [['luxury', 'Luxury & SUVs'], ['transport', 'Transportation'], ['freight', 'Freight trucks'], ['commercial', 'Commercial'], ['detailing', 'Detailing & washing'], ['interiors', 'Interiors'], ['logistics', 'Logistics operations']];
TABS.gallery = async panel => {
  const { data, error } = await sb.from('gallery_images').select('*').order('sort_order').order('created_at', { ascending: false });
  if (error) throw error;
  panel.innerHTML = `<div class="banner">Add, hide or remove gallery photos. Published photos appear on the Gallery page.</div>
  <div class="toolbar"><span class="spacer"></span><button class="btn btn--sm btn--navy" data-add>Add photo</button></div>
  <div class="thumbs">${data.map(g => `<div class="thumb"><img src="${esc(g.image_url)}" alt="${esc(g.alt_text)}" loading="lazy"><div>${esc(g.alt_text)}<br><span class="muted">${esc(g.category)} · ${g.is_published ? 'Published' : 'Hidden'}</span><div class="actions"><button class="btn btn--sm btn--outline" data-edit="${g.id}">Edit</button></div></div></div>`).join('') || '<p class="muted">No photos yet.</p>'}</div>`;
  $('[data-add]', panel).addEventListener('click', () => galleryForm());
  $$('[data-edit]', panel).forEach(b => b.addEventListener('click', () => galleryForm(data.find(x => x.id === b.dataset.edit))));
};
function galleryForm(g = {}) {
  openDrawer(`<h2>${g.id ? 'Edit' : 'Add'} photo</h2><form class="form-stack" data-f>
  <div class="field"><label>Photo</label><input type="file" name="file" accept="image/jpeg,image/png,image/webp"><div class="hint">Or paste an image URL:</div><input name="image_url" value="${esc(g.image_url || '')}"></div>
  <div class="field"><label>Description (alt text, required)</label><input name="alt_text" required minlength="3" maxlength="200" value="${esc(g.alt_text || '')}"></div>
  <div class="field"><label>Caption <span class="opt">(optional)</span></label><input name="caption" value="${esc(g.caption || '')}"></div>
  <div class="row2"><div class="field"><label>Category</label><select name="category">${GCATS.map(([k, l]) => `<option value="${k}"${g.category === k ? ' selected' : ''}>${l}</option>`).join('')}</select></div><div class="field"><label>Sort order</label><input name="sort_order" type="number" value="${g.sort_order ?? 100}"></div></div>
  <label class="check"><input type="checkbox" name="is_published" ${g.is_published !== false ? 'checked' : ''}> Published</label>
  <div class="btn-row"><button class="btn btn--navy">Save</button>${g.id ? '<button type="button" class="btn btn--danger" data-del>Delete</button>' : ''}</div></form>`);
  const f = $('[data-f]');
  f.addEventListener('submit', async e => {
    e.preventDefault();
    try {
      const up = await uploadImage(f.file.files[0], 'gallery');
      const row = { image_url: up ? up.url : f.image_url.value.trim(), storage_path: up ? up.path : g.storage_path || null, alt_text: f.alt_text.value.trim(), caption: f.caption.value.trim() || null, category: f.category.value, sort_order: +f.sort_order.value || 100, is_illustrative: false, is_published: f.is_published.checked };
      if (!row.image_url || row.alt_text.length < 3) throw new Error('A photo and a description are required');
      const { error } = g.id ? await sb.from('gallery_images').update(row).eq('id', g.id) : await sb.from('gallery_images').insert(row);
      if (error) throw error;
      toast('Saved'); closeDrawer(); go('gallery');
    } catch (err) { fail(err, 'Save failed'); }
  });
  const del = $('[data-del]', f);
  if (del) del.addEventListener('click', async () => {
    if (!confirm('Delete this photo?')) return;
    const { error } = await sb.from('gallery_images').delete().eq('id', g.id);
    if (error) return fail(error, 'Delete failed');
    if (g.storage_path) await sb.storage.from('site-media').remove([g.storage_path]);
    toast('Deleted'); closeDrawer(); go('gallery');
  });
}

// ---------------------------------------------------------------- Testimonials
TABS.testimonials = async panel => {
  const { data, error } = await sb.from('testimonials').select('*').order('sort_order').order('created_at', { ascending: false });
  if (error) throw error;
  panel.innerHTML = `<div class="banner">Only add genuine customer feedback you have permission to publish. A testimonial can only go live once it is marked <strong>verified</strong>. The homepage section stays hidden until at least one is published.</div>
  <div class="toolbar"><span class="spacer"></span><button class="btn btn--sm btn--navy" data-add>Add testimonial</button></div>
  ${data.length ? `<div class="table-wrap"><table class="data"><thead><tr><th>Customer</th><th>Quote</th><th>Verified</th><th>Published</th></tr></thead><tbody>${data.map(t => `<tr class="click" data-id="${t.id}"><td>${esc(t.customer_name)}</td><td>${esc(t.quote.slice(0, 100))}</td><td>${t.is_verified ? 'Yes' : 'No'}</td><td>${t.is_published ? 'Yes' : 'No'}</td></tr>`).join('')}</tbody></table></div>` : '<div class="card empty">No testimonials yet.</div>'}`;
  $('[data-add]', panel).addEventListener('click', () => testimonialForm());
  $$('[data-id]', panel).forEach(r => r.addEventListener('click', () => testimonialForm(data.find(t => t.id === r.dataset.id))));
};
function testimonialForm(t = {}) {
  openDrawer(`<h2>${t.id ? 'Edit' : 'Add'} testimonial</h2><form class="form-stack" data-f>
  <div class="row2"><div class="field"><label>Customer name</label><input name="customer_name" required value="${esc(t.customer_name || '')}"></div><div class="field"><label>Context <span class="opt">(e.g. "Vehicle hire customer")</span></label><input name="customer_context" value="${esc(t.customer_context || '')}"></div></div>
  <div class="field"><label>Quote</label><textarea name="quote" required minlength="5" maxlength="800">${esc(t.quote || '')}</textarea></div>
  <label class="check"><input type="checkbox" name="is_verified" ${t.is_verified ? 'checked' : ''}> Verified genuine customer feedback, with permission to publish</label>
  <div class="field"><label>Verification note <span class="opt">(how it was verified — staff only)</span></label><input name="verification_note" value="${esc(t.verification_note || '')}"></div>
  <label class="check"><input type="checkbox" name="is_published" ${t.is_published ? 'checked' : ''}> Publish on website</label>
  <div class="btn-row"><button class="btn btn--navy">Save</button>${t.id ? '<button type="button" class="btn btn--danger" data-del>Delete</button>' : ''}</div></form>`);
  const f = $('[data-f]');
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const row = { customer_name: f.customer_name.value.trim(), customer_context: f.customer_context.value.trim() || null, quote: f.quote.value.trim(), is_verified: f.is_verified.checked, verification_note: f.verification_note.value.trim() || null, is_published: f.is_published.checked };
    if (row.is_published && !row.is_verified) return toast('A testimonial must be verified before it can be published', true);
    const { error } = t.id ? await sb.from('testimonials').update(row).eq('id', t.id) : await sb.from('testimonials').insert(row);
    if (error) return fail(error, 'Save failed');
    toast('Saved'); closeDrawer(); go('testimonials');
  });
  const del = $('[data-del]', f);
  if (del) del.addEventListener('click', async () => {
    if (!confirm('Delete this testimonial?')) return;
    const { error } = await sb.from('testimonials').delete().eq('id', t.id);
    if (error) return fail(error, 'Delete failed');
    toast('Deleted'); closeDrawer(); go('testimonials');
  });
}

// ---------------------------------------------------------------- Website content
const CONTENT_LABELS = { home: 'Homepage', about: 'About page', services: 'Services page', freight: 'Freight page', hiring: 'Vehicle hiring page', detailing: 'Car detailing page', supply: 'Supply chain page', footer: 'Footer' };
TABS.content = async panel => {
  const defaults = await fetch('../assets/data/content-defaults.json').then(r => r.json());
  const { data, error } = await sb.from('site_content').select('key, value, updated_at');
  if (error) throw error;
  const saved = Object.fromEntries(data.map(r => [r.key, r]));
  const groups = {};
  Object.keys(defaults).forEach(k => { (groups[k.split('.')[0]] ||= []).push(k); });
  panel.innerHTML = `<div class="banner">Edit the main text blocks on each page. Changes appear on the live site immediately. “Reset” restores the original text.</div>
  ${Object.entries(groups).map(([g, keys]) => `<div class="card"><h2>${CONTENT_LABELS[g] || g}</h2><div class="form-stack">${keys.map(k => `<div class="field"><label>${esc(k)}${saved[k] ? ` <span class="opt">· edited ${fmtDate(saved[k].updated_at)}</span>` : ''}</label><textarea data-key="${esc(k)}" rows="3">${esc(saved[k] ? saved[k].value : defaults[k])}</textarea>
  <div class="btn-row" style="margin-top:8px"><button class="btn btn--sm btn--navy" data-save="${esc(k)}">Save</button>${saved[k] ? `<button class="btn btn--sm btn--outline" data-reset="${esc(k)}">Reset</button>` : ''}</div></div>`).join('')}</div></div>`).join('')}`;
  $$('[data-save]', panel).forEach(b => b.addEventListener('click', async () => {
    const k = b.dataset.save, v = $(`textarea[data-key="${CSS.escape(k)}"]`, panel).value.trim();
    if (!v) return toast('Text cannot be empty — use Reset to restore the original', true);
    const { error: err } = await sb.from('site_content').upsert({ key: k, value: v, updated_at: new Date().toISOString(), updated_by: me.id });
    if (err) return fail(err, 'Save failed');
    toast('Content saved'); go('content');
  }));
  $$('[data-reset]', panel).forEach(b => b.addEventListener('click', async () => {
    const { error: err } = await sb.from('site_content').delete().eq('key', b.dataset.reset);
    if (err) return fail(err, 'Reset failed');
    toast('Restored original text'); go('content');
  }));
};

// ---------------------------------------------------------------- Settings
TABS.settings = async panel => {
  const { data, error } = await sb.from('website_settings').select('*').order('key');
  if (error) throw error;
  const canEdit = ['owner', 'admin'].includes(profile.role);
  panel.innerHTML = `<div class="banner">Only enter details the company has confirmed. Empty email, opening hours and social links stay hidden on the website. ${canEdit ? '' : '<br><strong>Your staff role can view but not change these settings.</strong>'}</div>
  <form class="card form-stack" data-settings>${data.map(s => `<div class="field"><label>${esc(s.key.replace(/_/g, ' '))}${s.is_public ? '' : ' <span class="opt">(private)</span>'}</label>
  ${s.key === 'paystack_enabled' ? `<select name="${esc(s.key)}" ${canEdit ? '' : 'disabled'}><option value="false"${s.value !== 'true' ? ' selected' : ''}>Disabled</option><option value="true"${s.value === 'true' ? ' selected' : ''}>Enabled</option></select>` : `<input name="${esc(s.key)}" value="${esc(s.value)}" ${canEdit ? '' : 'disabled'}>`}
  ${s.description ? `<div class="hint">${esc(s.description)}</div>` : ''}</div>`).join('')}
  ${canEdit ? '<button class="btn btn--navy">Save settings</button>' : ''}</form>`;
  const f = $('[data-settings]', panel);
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const changed = data.filter(s => f.elements[s.key] && f.elements[s.key].value.trim() !== s.value);
    for (const s of changed) {
      const v = f.elements[s.key].value.trim();
      if (/^phone_/.test(s.key) && v && !/^(0[1-9]\d{9}|\+?234[1-9]\d{9})$/.test(v.replace(/[\s\-()]/g, ''))) return toast(`${s.key}: enter a valid Nigerian number`, true);
      if (s.key === 'whatsapp_number' && !/^234[1-9]\d{9}$/.test(v.replace(/\D/g, ''))) return toast('WhatsApp number must look like 2347075127282', true);
      if (/_url$/.test(s.key) && v && !/^https:\/\//.test(v)) return toast(`${s.key} must start with https://`, true);
      if (s.key === 'paystack_enabled' && v === 'true' && !confirm('Only enable payments after Paystack keys are configured and the payment workflow is approved. Continue?')) return;
    }
    for (const s of changed) {
      const { error: err } = await sb.from('website_settings').update({ value: f.elements[s.key].value.trim(), updated_at: new Date().toISOString(), updated_by: me.id }).eq('key', s.key);
      if (err) return fail(err, `Could not save ${s.key}`);
    }
    toast(changed.length ? 'Settings saved' : 'No changes'); go('settings');
  });
};

// ---------------------------------------------------------------- Payments
const pState = { pay: '', month: lagosDay().slice(0, 7) };
const ngnWhole = kobo => `₦${Math.round((kobo || 0) / 100).toLocaleString('en-NG')}`;
async function loadPayments() {
  const { data, error } = await sb.from('bookings').select('id, reference, full_name, phone, vehicle_category, destination, preferred_date, status, payment_status, payment_method, payer_name, quoted_amount_kobo, payment_reported_at, payment_confirmed_at, confirmation_email_sent_at, created_at').eq('service_type', 'vehicle-hiring').order('created_at', { ascending: false }).limit(2000);
  if (error) throw error;
  return (data || []).filter(b => b.payment_status && b.payment_status !== 'not_required');
}
function paySummary(rows, month) {
  const paid = rows.filter(b => b.payment_status === 'paid');
  const inMonth = paid.filter(b => (b.payment_confirmed_at || '').slice(0, 7) === month);
  return {
    month: inMonth.reduce((t, b) => t + (b.quoted_amount_kobo || 0), 0), monthCount: inMonth.length,
    total: paid.reduce((t, b) => t + (b.quoted_amount_kobo || 0), 0), paidCount: paid.length,
    noAmount: inMonth.filter(b => !b.quoted_amount_kobo).length,
    toCheck: rows.filter(b => b.payment_status === 'payment_submitted').length,
    awaiting: rows.filter(b => b.payment_status === 'awaiting_payment' && b.status !== 'cancelled').length,
  };
}
TABS.payments = async panel => {
  const rows = await loadPayments();
  const sum = paySummary(rows, pState.month);
  const months = [...new Set([lagosDay().slice(0, 7), ...rows.map(b => (b.payment_confirmed_at || b.created_at || '').slice(0, 7)).filter(Boolean)])].sort().reverse();
  const shown = rows.filter(b => !pState.pay || b.payment_status === pState.pay);
  const { data: bank } = await sb.from('website_settings').select('key,value').in('key', ['bank_name', 'bank_account_number', 'bank_account_name']);
  const bk = Object.fromEntries((bank || []).map(r => [r.key, r.value]));
  const monthName = m => new Date(m + '-15T12:00:00Z').toLocaleDateString('en-NG', { month: 'long', year: 'numeric' });
  panel.innerHTML = `<div class="banner">Vehicle hire is paid by bank transfer to <strong>${esc(bk.bank_name || 'OPay')} · ${esc(bk.bank_account_number || '')} · ${esc(bk.bank_account_name || '')}</strong> (change it in Business settings). When a customer says they have paid, check the bank app for their reference, then open the booking and confirm. Amounts below come from the amount staff enter when confirming.</div>
  <div class="toolbar"><label class="muted" style="font-size:.88rem">Month</label><select data-month>${months.map(m => `<option value="${m}"${m === pState.month ? ' selected' : ''}>${monthName(m)}</option>`).join('')}</select><span class="spacer"></span><button class="btn btn--sm btn--outline" data-csv>Export CSV</button></div>
  <div class="stats">
    <div class="stat stat--money"><b>${ngnWhole(sum.month)}</b><span>Received in ${monthName(pState.month)} (${sum.monthCount} booking${sum.monthCount === 1 ? '' : 's'})${sum.noAmount ? ` · ${sum.noAmount} without an amount` : ''}</span></div>
    <div class="stat"><b>${ngnWhole(sum.total)}</b><span>Received all time (${sum.paidCount})</span></div>
    <div class="stat${sum.toCheck ? ' stat--alert' : ''}"><b>${sum.toCheck}</b><span>Payments to check</span></div>
    <div class="stat"><b>${sum.awaiting}</b><span>Waiting for payment</span></div>
  </div>
  <div class="toolbar"><select data-pf><option value="">All payments</option>${Object.entries(PAY_LABELS).map(([v, l]) => `<option value="${v}"${pState.pay === v ? ' selected' : ''}>${l}</option>`).join('')}</select><span class="muted" style="font-size:.88rem">${shown.length} shown</span></div>
  ${shown.length ? `<div class="table-wrap"><table class="data"><thead><tr><th>Reference</th><th>Customer</th><th>Vehicle</th><th>Paid from</th><th>Amount</th><th>Payment</th><th>Reported</th><th>Confirmed</th></tr></thead><tbody>${shown.map(b => `<tr class="click" data-open="${esc(b.reference)}"><td class="mono">${esc(b.reference)}</td><td>${esc(b.full_name)}</td><td>${esc(clsName(b.vehicle_category))}</td><td>${esc(b.payer_name || '—')}</td><td>${b.quoted_amount_kobo ? ngnWhole(b.quoted_amount_kobo) : '—'}</td><td>${payBadge(b.payment_status)}${b.payment_status === 'paid' && b.confirmation_email_sent_at ? ' <span class="muted" title="Booking email sent">✉</span>' : ''}</td><td>${fmtDate(b.payment_reported_at) || '—'}</td><td>${fmtDate(b.payment_confirmed_at) || '—'}</td></tr>`).join('')}</tbody></table></div>` : '<div class="card empty">No vehicle-hire payments yet.</div>'}`;
  $('[data-month]', panel).addEventListener('change', e => { pState.month = e.target.value; TABS.payments(panel); });
  $('[data-pf]', panel).addEventListener('change', e => { pState.pay = e.target.value; TABS.payments(panel); });
  $$('[data-open]', panel).forEach(r => r.addEventListener('click', () => openBooking(r.dataset.open)));
  $('[data-csv]', panel).addEventListener('click', () => {
    const head = ['Reference', 'Customer', 'Phone', 'Vehicle', 'Destination', 'Trip date', 'Paid from', 'Amount (NGN)', 'Payment status', 'Reported', 'Confirmed'];
    const line = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = [head, ...shown.map(b => [b.reference, b.full_name, b.phone, clsName(b.vehicle_category), b.destination, b.preferred_date, b.payer_name, b.quoted_amount_kobo ? b.quoted_amount_kobo / 100 : '', PAY_LABELS[b.payment_status] || b.payment_status, b.payment_reported_at, b.payment_confirmed_at])].map(r => r.map(line).join(',')).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = `lnk-payments-${pState.month}.csv`; a.click();
  });
};
