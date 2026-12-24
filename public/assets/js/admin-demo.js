/* Demo backend for the LNK admin dashboard.
   Mimics the subset of the Supabase client the dashboard uses, with sample data
   kept in this browser only (localStorage). Used ONLY when Supabase is not configured,
   so staff and the client can preview the dashboard. Nothing here reaches the live site. */
const KEY = 'lnk-admin-demo-v8';
const DEMO_RECEIPT = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="360" height="520" viewBox="0 0 360 520"><rect width="360" height="520" rx="18" fill="#fff"/><rect width="360" height="90" rx="18" fill="#1DBF73"/><text x="180" y="55" font-family="Arial" font-size="22" fill="#fff" text-anchor="middle" font-weight="bold">Transfer Successful</text><text x="180" y="150" font-family="Arial" font-size="34" fill="#111" text-anchor="middle" font-weight="bold">₦140,000.00</text><g font-family="Arial" font-size="14" fill="#555"><text x="30" y="215">Recipient</text><text x="330" y="215" text-anchor="end" fill="#111">TOKUNBO FLORENCE OLADELE</text><text x="30" y="255">Bank</text><text x="330" y="255" text-anchor="end" fill="#111">OPay</text><text x="30" y="295">Narration</text><text x="330" y="295" text-anchor="end" fill="#111">LNK-DEMO-6PY3A</text><text x="30" y="335">Sender</text><text x="330" y="335" text-anchor="end" fill="#111">SAMPLE CUSTOMER D</text></g><text x="180" y="470" font-family="Arial" font-size="13" fill="#999" text-anchor="middle">DEMO RECEIPT · NOT A REAL PAYMENT</text></svg>');
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));
const now = () => new Date().toISOString();
const daysFromNow = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const hoursAgo = h => new Date(Date.now() - h * 3600e3).toISOString();

async function seed() {
  let site = { fleet: [], gallery: [] };
  try { site = await fetch('../assets/data/site-data.json').then(r => r.json()); } catch (e) { /* offline */ }
  const fix = u => (u && u.startsWith('/') ? `..${u}` : u); // works at /admin/ and inside previews
  const bookings = [
    { reference: 'LNK-DEMO-6PY3A', service_type: 'vehicle-hiring', status: 'new', payment_status: 'payment_submitted', payment_method: 'bank_transfer', payer_name: 'Sample Customer D', payment_reported_at: hoursAgo(1), receipt_path: 'LNK-DEMO-6PY3A/1734300000000.jpg', amount_paid_kobo: 14000000, full_name: 'Sample Customer D', phone: '08030000008', email: 'customer.d@example.com', vehicle_category: 'sedan', pickup_location: 'Mokola, Ibadan', destination: 'Lagos Island', preferred_date: daysFromNow(4), preferred_time: '07:30', return_date: daysFromNow(4), passengers: 2, driver_required: 'Yes', response_method: 'WhatsApp', created_at: hoursAgo(1.5) },
    { reference: 'LNK-DEMO-4KQ7M', service_type: 'vehicle-hiring', status: 'new', payment_status: 'awaiting_payment', payment_method: 'bank_transfer', full_name: 'Sample Customer A', phone: '08030000001', email: 'customer.a@example.com', vehicle_category: 'mini-suv', pickup_location: 'Bodija, Ibadan', destination: 'Ikeja, Lagos', preferred_date: daysFromNow(3), preferred_time: '09:00', return_date: daysFromNow(5), passengers: 3, driver_required: 'Yes', response_method: 'WhatsApp', notes: 'Airport drop-off on the return day.', created_at: hoursAgo(2) },
    { reference: 'LNK-DEMO-9TR2X', service_type: 'freight-logistics', status: 'under_review', full_name: 'Sample Trading Co.', phone: '08030000002', pickup_location: 'Alakia, Ibadan', destination: 'Abeokuta', goods_description: '40 cartons of packaged goods', preferred_date: daysFromNow(2), response_method: 'Phone call', created_at: hoursAgo(20) },
    { reference: 'LNK-DEMO-3HD8P', service_type: 'car-detailing', status: 'confirmed', full_name: 'Sample Customer B', phone: '08030000003', detailing_package: 'Full vehicle detailing', vehicle_details: 'Toyota Highlander', pickup_location: 'Ring Road, Ibadan', preferred_date: daysFromNow(1), preferred_time: '11:30', response_method: 'WhatsApp', quoted_amount_kobo: 4500000, created_at: hoursAgo(30) },
    { reference: 'LNK-DEMO-7SC5N', service_type: 'supply-chain', status: 'new', full_name: 'Sample Distributor Ltd', phone: '08030000004', company_name: 'Sample Distributor Ltd', enquiry_category: 'Goods movement', preferred_date: daysFromNow(7), response_method: 'Email', email: 'ops@example.com', created_at: hoursAgo(50) },
    { reference: 'LNK-DEMO-2VB6W', pickup_code: 'B6V2WX', service_type: 'vehicle-hiring', status: 'completed', payment_status: 'paid', payment_method: 'bank_transfer', payer_name: 'Sample Customer C', payment_confirmed_at: hoursAgo(190), confirmation_email_sent_at: hoursAgo(190), quoted_amount_kobo: 18000000, email: 'customer.c@example.com', full_name: 'Sample Customer C', phone: '08030000005', vehicle_category: 'space-bus', pickup_location: 'Challenge, Ibadan', preferred_date: daysFromNow(-6), return_date: daysFromNow(-4), passengers: 6, driver_required: 'No', response_method: 'Phone call', created_at: hoursAgo(200) },
    { reference: 'LNK-DEMO-8HN4E', pickup_code: 'H8N4EQ', service_type: 'vehicle-hiring', status: 'on_hire', payment_status: 'paid', payment_method: 'bank_transfer', payer_name: 'Sample Customer E', quoted_amount_kobo: 25000000, payment_confirmed_at: hoursAgo(50), confirmation_email_sent_at: hoursAgo(50), hired_out_at: hoursAgo(30), due_back_at: new Date(Date.now() + 90 * 60000).toISOString(), assigned_vehicle: 'Toyota Sienna · demo plate', driver_name: 'Demo Driver 1', driver_phone: '08030000020', full_name: 'Sample Customer E', phone: '08030000009', email: 'customer.e@example.com', vehicle_category: 'space-bus', pickup_location: 'Bodija, Ibadan', destination: 'Lagos Island', preferred_date: daysFromNow(-1), preferred_time: '06:00', return_date: daysFromNow(0), passengers: 6, driver_required: 'Yes', response_method: 'WhatsApp', created_at: hoursAgo(70) },
    { reference: 'LNK-DEMO-5WQ1J', pickup_code: 'W5Q2JT', service_type: 'vehicle-hiring', status: 'confirmed', payment_status: 'paid', payment_method: 'bank_transfer', payer_name: 'Sample Customer F', quoted_amount_kobo: 14000000, payment_confirmed_at: hoursAgo(20), confirmation_email_sent_at: hoursAgo(20), assigned_vehicle: 'Toyota Camry · demo plate', driver_name: 'Demo Driver 2', driver_phone: '08030000021', full_name: 'Sample Customer F', phone: '08030000010', email: 'customer.f@example.com', vehicle_category: 'sedan', pickup_location: 'Ring Road, Ibadan', destination: 'Akure', preferred_date: daysFromNow(0), preferred_time: '09:30', return_date: daysFromNow(1), passengers: 3, driver_required: 'Yes', response_method: 'Phone call', created_at: hoursAgo(40) },
    { reference: 'LNK-DEMO-1KT9V', pickup_code: 'K7T9VM', service_type: 'vehicle-hiring', status: 'confirmed', payment_status: 'paid', payment_method: 'bank_transfer', payer_name: 'Sample Customer G', quoted_amount_kobo: 22000000, payment_confirmed_at: hoursAgo(6), confirmation_email_sent_at: hoursAgo(6), full_name: 'Sample Customer G', phone: '08030000011', email: 'customer.g@example.com', vehicle_category: 'suv', pickup_location: 'Jericho, Ibadan', destination: 'Ekiti', preferred_date: daysFromNow(3), preferred_time: '08:00', return_date: daysFromNow(5), passengers: 4, driver_required: 'Yes', response_method: 'WhatsApp', created_at: hoursAgo(9) },
  ].map(b => ({ id: uid(), payment_status: 'not_required', admin_notes: null, quoted_amount_kobo: null, updated_at: b.created_at, source_page: '/book/', ...b }));
  return {
    admin_profiles: [{ id: 'demo-owner', full_name: 'Demo Owner', role: 'owner', created_at: now() }],
    bookings,
    booking_status_history: bookings.map(b => ({ id: uid(), booking_id: b.id, from_status: null, to_status: b.status, created_at: b.created_at })),
    contact_enquiries: [
      { id: uid(), reference: 'ENQ-DEMO-5JK2R', full_name: 'Sample Enquirer', phone: '08030000006', email: 'hello@example.com', category: 'Vehicle hiring', message: 'Do you have a 14-seater bus available for a church event next Saturday?', status: 'new', admin_notes: null, created_at: hoursAgo(5) },
      { id: uid(), reference: 'ENQ-DEMO-8PL4D', full_name: 'Sample Business', phone: '08030000007', email: 'admin@example.com', category: 'Partnership / corporate', message: 'We would like to discuss monthly staff transport.', status: 'responded', admin_notes: 'Call booked for Monday.', created_at: hoursAgo(48) },
    ],
    vehicle_categories: site.fleet.map((f, i) => ({ id: uid(), slug: f.slug, name: f.name, type_label: f.type, filter_group: f.filter, description: f.blurb, image_url: fix(f.image), image_alt: f.alt, is_illustrative: false, model: null, passenger_capacity: null, transmission: null, air_conditioning: null, price_amount: null, price_unit: 'per day', price_display: f.price || null, sort_order: (i + 1) * 10, is_active: true, created_at: now() })),
    gallery_images: site.gallery.map((g, i) => ({ id: uid(), image_url: fix(g.image), storage_path: null, alt_text: g.alt, caption: null, category: g.cat, is_illustrative: false, sort_order: (i + 1) * 10, is_published: true, created_at: now() })),
    route_prices: (site.priceClasses || []).flatMap((c, ci) => [...c.routes.map((r, i) => ({ id: uid(), vehicle_class: c.cls, route: r[0], destination: r[1], price_min: r[2], price_max: r[3], sort_order: (ci + 1) * 100 + (i + 1) * 10, is_active: true, created_at: now() })), ...(c.hourly ? [{ id: uid(), vehicle_class: c.cls, route: 'Within Ibadan, per hour', destination: 'Hourly', price_min: c.hourly, price_max: c.hourly, sort_order: (ci + 1) * 100 + 95, is_active: true, created_at: now() }] : [])]),
    testimonials: [],
    site_content: [],
    payment_transactions: [],
    website_settings: [
      ['phone_primary', '07075127282', true, 'Primary telephone number'], ['phone_secondary', '09114741712', true, 'Secondary telephone number'],
      ['whatsapp_number', '2347075127282', true, 'Primary WhatsApp number in international format without +'],
      ['address', 'Block 3, Jeje Bus Stop, Beside Total Gas Station, Ife-Ibadan Express Road, Alakia, Ibadan, Oyo State, Nigeria.', true, 'Physical business address'],
      ['email', 'info@lnkimperial.net', true, 'Public business email'], ['opening_hours', '', true, 'Opening hours text'],
      ['facebook_url', 'https://www.facebook.com/share/1G5R4eoVVA/', true, 'Facebook page URL'], ['instagram_url', 'https://www.instagram.com/lnk_imperiallogistics', true, 'Instagram profile URL'], ['tiktok_url', 'https://www.tiktok.com/@lnkimperial.logis', true, 'TikTok profile URL'], ['linkedin_url', '', true, 'LinkedIn page URL'],
      ['bank_name', 'OPay', true, 'Bank for vehicle-hire payments by transfer'], ['bank_account_number', '6162208787', true, 'Account number customers pay into (shown after booking)'], ['bank_account_name', 'Tokunbo Florence Oladele', true, 'Account name customers pay into'],
      ['paystack_enabled', 'false', true, 'Enable only after Paystack is configured'], ['admin_notify_email', '', false, 'Email that receives new-request notifications'],
    ].map(([key, value, is_public, description]) => ({ key, value, is_public, description, updated_at: now() })),
  };
}

function persist(db) { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { /* storage unavailable: memory only */ } }

class Query {
  constructor(db, table) { Object.assign(this, { db, table, op: 'select', filters: [], orders: [], opts: {}, rng: null, lim: null, payload: null, mode: null, returning: false }); }
  select(cols, opts = {}) { if (this.op === 'select') this.opts = opts; else this.returning = true; return this; }
  eq(c, v) { this.filters.push(r => r[c] === v); return this; }
  neq(c, v) { this.filters.push(r => r[c] !== v); return this; }
  in(c, list) { this.filters.push(r => list.includes(r[c])); return this; }
  gte(c, v) { this.filters.push(r => String(r[c]) >= String(v)); return this; }
  or(expr) {
    const parts = expr.split(',').map(p => { const [col, , pat] = p.split('.'); return [col, (pat || '').replace(/%/g, '').toLowerCase()]; });
    this.filters.push(r => parts.some(([c, q]) => String(r[c] ?? '').toLowerCase().includes(q))); return this;
  }
  order(c, { ascending = true } = {}) { this.orders.push([c, ascending]); return this; }
  range(a, b) { this.rng = [a, b]; return this; }
  limit(n) { this.lim = n; return this; }
  single() { this.mode = 'single'; return this; }
  maybeSingle() { this.mode = 'maybe'; return this; }
  update(obj) { this.op = 'update'; this.payload = obj; return this; }
  insert(obj) { this.op = 'insert'; this.payload = obj; return this; }
  upsert(obj) { this.op = 'upsert'; this.payload = obj; return this; }
  delete() { this.op = 'delete'; return this; }
  then(res, rej) { try { res(this.exec()); } catch (e) { rej ? rej(e) : res({ data: null, error: e }); } }
  exec() {
    const rows = this.db[this.table] || (this.db[this.table] = []);
    const match = r => this.filters.every(f => f(r));
    if (this.op === 'insert') {
      const items = (Array.isArray(this.payload) ? this.payload : [this.payload]).map(p => ({ id: uid(), created_at: now(), ...p }));
      if (this.table === 'vehicle_categories' && items.some(it => rows.some(r => r.slug === it.slug))) return { data: null, error: { message: 'A vehicle with this web address name already exists' } };
      rows.push(...items); persist(this.db); return { data: items, error: null };
    }
    if (this.op === 'upsert') {
      const p = this.payload; const i = rows.findIndex(r => r.key === p.key);
      if (i >= 0) rows[i] = { ...rows[i], ...p }; else rows.push(p); persist(this.db); return { data: [p], error: null };
    }
    if (this.op === 'update') {
      const hit = rows.filter(match);
      hit.forEach(r => {
        if (this.table === 'bookings' && this.payload.status && this.payload.status !== r.status) this.db.booking_status_history.push({ id: uid(), booking_id: r.id, from_status: r.status, to_status: this.payload.status, created_at: now() });
        const was = r.status;
        Object.assign(r, this.payload, { updated_at: now() });
        // same as the database trigger: handing over a car sets when it is due back
        if (this.table === 'bookings' && r.status === 'on_hire' && was !== 'on_hire') {
          r.hired_out_at = r.hired_out_at || now();
          if (!r.due_back_at) r.due_back_at = r.hire_hours ? new Date(Date.parse(r.hired_out_at) + r.hire_hours * 36e5).toISOString()
            : r.return_date ? new Date(`${r.return_date}T${String(r.return_time || '18:00').slice(0, 5)}:00+01:00`).toISOString() : null;
        }
        if (this.table === 'bookings' && r.status === 'completed' && was === 'on_hire') r.returned_at = r.returned_at || now();
      });
      persist(this.db); return { data: hit, error: null };
    }
    if (this.op === 'delete') { const keep = rows.filter(r => !match(r)); this.db[this.table] = keep; persist(this.db); return { data: null, error: null }; }
    let out = rows.filter(match);
    for (const [c, asc] of [...this.orders].reverse()) out = [...out].sort((a, b) => (a[c] > b[c] ? 1 : a[c] < b[c] ? -1 : 0) * (asc ? 1 : -1));
    const count = out.length;
    if (this.rng) out = out.slice(this.rng[0], this.rng[1] + 1);
    if (this.lim != null) out = out.slice(0, this.lim);
    if (this.table === 'payment_transactions') out = out.map(p => ({ ...p, bookings: this.db.bookings.find(b => b.id === p.booking_id) || null }));
    if (this.opts.head) return { data: null, count, error: null };
    if (this.mode === 'single') return out[0] ? { data: out[0], error: null } : { data: null, error: { message: 'Not found' } };
    if (this.mode === 'maybe') return { data: out[0] || null, error: null };
    return { data: out, count, error: null };
  }
}

export async function createDemoClient() {
  let db = null;
  try { db = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { db = null; }
  if (!db) { db = await seed(); persist(db); }
  const user = { id: 'demo-owner', email: 'owner@demo.lnk' };
  return {
    from: table => new Query(db, table),
    // Demo version of the database function that confirms a payment and issues the pickup code
    rpc: async (fn, args = {}) => {
      if (fn !== 'admin_confirm_payment') return { data: null, error: { message: 'Not available in the demo' } };
      const b = db.bookings.find(x => x.id === args.p_booking_id);
      if (!b) return { data: null, error: { message: 'Booking not found.' } };
      const was = b.status;
      b.payment_status = 'paid'; b.status = ['completed', 'on_hire'].includes(b.status) ? b.status : 'confirmed';
      b.payment_confirmed_at = b.payment_confirmed_at || now();
      if (args.p_amount_naira) b.quoted_amount_kobo = Math.round(Number(args.p_amount_naira) * 100);
      const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
      b.pickup_code = b.pickup_code || Array.from({ length: 6 }, () => A[Math.floor(Math.random() * A.length)]).join('');
      b.receipt_issued_at = b.receipt_issued_at || now();
      if (was !== b.status) db.booking_status_history.push({ id: uid(), booking_id: b.id, from_status: was, to_status: b.status, created_at: now() });
      persist(db);
      return { data: b, error: null };
    },
    // Demo: confirm a bank-transfer payment. No email is really sent in the demo.
    functions: {
      invoke: async (name, { body } = {}) => {
        if (name !== 'send-booking-receipt') return { data: null, error: { message: 'Not available in the demo' } };
        const b = db.bookings.find(x => x.id === body.booking_id);
        if (!b) return { data: { error: 'Booking not found' }, error: null };
        if (!b.email) return { data: { error: 'This booking has no email address.' }, error: null };
        if (b.payment_status !== 'paid') return { data: { error: 'Confirm the payment first.' }, error: null };
        b.confirmation_email_sent_at = now(); persist(db);
        return { data: { ok: true, emailSent: true, demo: true }, error: null };
      },
    },
    auth: {
      signOut: async () => {},
      getSession: async () => ({ data: { session: { user } } }),
      onAuthStateChange: () => {},
      signInWithPassword: async () => ({ data: { user }, error: null }),
      resetPasswordForEmail: async () => ({}),
      updateUser: async () => ({ error: null }),
    },
    storage: {
      from: () => ({
        // Demo: keep uploaded photos as in-browser data URLs (not uploaded anywhere)
        upload: async (path, file) => {
          const url = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
          db.__uploads = db.__uploads || {}; db.__uploads[path] = url; persist(db);
          return { data: { path }, error: null };
        },
        getPublicUrl: path => ({ data: { publicUrl: (db.__uploads || {})[path] || '' } }),
        // Demo: every customer transfer receipt shows the same sample picture
        createSignedUrl: async () => ({ data: { signedUrl: DEMO_RECEIPT }, error: null }),
        remove: async () => ({ error: null }),
      }),
    },
    resetDemo: async () => { try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ } },
  };
}
