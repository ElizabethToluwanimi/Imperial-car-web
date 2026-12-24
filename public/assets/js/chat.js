/* LNK Imperial Logistics — website chat assistant
   Layer 1 (always on): instant answers from LNK's own information, with action buttons.
   Layer 2 (optional): free-form AI answers through the Supabase Edge Function "chat-assistant"
   when LNK_CONFIG.chatAI is true and Supabase is connected. Falls back to Layer 1 on any error. */
(function () {
  'use strict';
  const CFG = window.LNK_CONFIG || {};
  const SCRIPT = document.currentScript && document.currentScript.src;
  const ROOT = SCRIPT ? new URL('../../', SCRIPT).href : '/';
  const link = p => new URL(p, ROOT).href;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const STORE = 'lnk-chat-v1';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const company = {
    phones: ['0707 512 7282', '0911 474 1712'],
    email: 'info@lnkimperial.net',
    address: 'Block 3, Jeje Bus Stop, beside Total Gas Station, Ife-Ibadan Express Road, Alakia, Ibadan, Oyo State',
  };
  const wa = text => `https://wa.me/${(window.LNK && window.LNK.waNumber) || (CFG.whatsappNumber || '2347075127282').replace(/\D/g, '')}?text=${encodeURIComponent(text || 'Hello LNK Imperial Logistics Ltd. I have a question about your services.')}`;
  let vehicles = [];
  let routes = [];   // [{route, destination, min, max, cls}]
  let classes = [];  // [{cls, slug, models}]
  let BANK = { bank: 'OPay', number: '6162208787', name: 'Tokunbo Florence Oladele' };
  const CLASS_WORDS = { 'mini suv': ['mini suv', 'mini-suv', 'small suv', 'compact suv', 'rav4', 'rav 4', 'venza', 'cr-v', 'crv', 'cr v', 'tucson', 'santa fe'], 'suv': [' suv', 'jeep', 'highlander', 'prado', 'gx460', 'gx 460', 'lexus', 'sorento'], 'space bus': ['space bus', 'spacebus', 'sienna', 'odyssey', 'carnival', 'minivan', 'mini van', 'family car'], 'sedan': ['sedan', 'saloon', 'camry', 'avalon', 'elantra', 'sonata', 'accord', 'civic', 'small car'] };
  function findClass(t) {
    for (const k of ['mini suv', 'space bus', 'sedan', 'suv']) if (CLASS_WORDS[k].some(w => t.includes(w.startsWith(' ') ? w : ` ${w}`) || t.includes(w + ' '))) {
      if (k === 'suv' && CLASS_WORDS['mini suv'].some(w => t.includes(w))) continue;
      return k;
    }
    return null;
  }
  const slugOf = cls => (classes.find(c => c.cls.toLowerCase() === cls.toLowerCase()) || {}).slug || 'sedan';

  // ---------------------------------------------------------------- Knowledge
  const A = {
    book: (svc, label = 'Book now') => ({ label, href: link(`book/index.html${svc ? `?service=${svc}` : ''}`) }),
    page: (p, label) => ({ label, href: link(p) }),
    wa: (label = 'Chat on WhatsApp', text) => ({ label, href: wa(text), ext: true, wa: true }),
    call: () => ({ label: `Call ${company.phones[0]}`, href: 'tel:+2347075127282', ext: true }),
  };
  const fmtPrice = v => v.price_amount ? `₦${Number(v.price_amount).toLocaleString('en-NG')} ${v.price_unit || 'per day'}` : null;
  const vehicleList = () => {
    if (!vehicles.length) return 'saloon cars, SUVs, luxury vehicles, family minivans and passenger buses';
    return vehicles.map(v => `• <strong>${esc(v.name)}</strong>${v.type ? ` (${esc(v.type)})` : ''}${fmtPrice(v) ? ` — ${esc(fmtPrice(v))}` : (v.price_display ? ` — ${esc(v.price_display)}` : '')}`).join('<br>');
  };

  const money = n => `₦${Number(n).toLocaleString('en-NG')}`;
  const range = r => (!r.max || Number(r.max) === Number(r.min)) ? money(r.min) : `${money(r.min)} – ${money(r.max)}`;
  const ALIASES = { 'lagos island': ['lagos island', 'island', 'vi', 'victoria island', 'lekki', 'ikoyi'], 'lagos mainland': ['lagos mainland', 'mainland', 'ikeja', 'yaba', 'surulere', 'ojota'], 'within ibadan': ['within ibadan', 'inside ibadan', 'around ibadan', 'ibadan to ibadan', 'in ibadan', 'town service'], 'ilesha': ['ilesha', 'ilesa'], 'ilesa': ['ilesa', 'ilesha'], 'ile-ife': ['ile-ife', 'ile ife', 'ife'], 'ado-ekiti': ['ado-ekiti', 'ado ekiti', 'ado'], 'hourly': ['per hour', 'hourly', 'by the hour', 'an hour', '1 hour', 'hours'] };
  // all names a destination answers to ("Akure / Ondo" -> akure, ondo)
  const destNames = d => d.toLowerCase().split(/\s*\/\s*/).flatMap(k => ALIASES[k] || [k]);
  // Every route (any class) whose destination is named in the text; the longest name wins per class
  function findRoute(t) {
    if (!routes.length) return null;
    const perClass = {};
    for (const r of routes) for (const n of destNames(r.destination)) if (t.includes(` ${n} `) || t.includes(` ${n}`)) {
      if (!perClass[r.cls] || n.length > perClass[r.cls].len) perClass[r.cls] = { r, len: n.length };
    }
    let hits = Object.values(perClass).map(x => x.r);
    if (hits.length > 1 && hits.some(r => r.destination === 'Hourly') && hits.some(r => r.destination !== 'Hourly')) hits = hits.filter(r => r.destination === 'Hourly');
    // plain "lagos" without island/mainland: show both
    if (!hits.length && / lagos /.test(t)) hits = routes.filter(r => /lagos/i.test(r.destination));
    return hits.length ? hits : null;
  }
  const bookRoute = r => ({ label: `Book ${r.destination}`, href: link(`book/index.html?service=vehicle-hiring&vehicle=sedan&from=Ibadan&dest=${encodeURIComponent(r.destination)}`) });
  const classSummary = () => ({ text: `<strong>Vehicle hire from Ibadan</strong>:<br>${classes.map(c => { const rs = routes.filter(r => r.cls === c.cls && r.destination !== 'Hourly'); const lo = Math.min(...rs.map(r => r.min)); const hr = routes.find(r => r.cls === c.cls && r.destination === 'Hourly'); return `• <strong>${esc(c.cls)}</strong> (${esc(c.models.slice(0, 3).join(', '))}…): from ${money(lo)} ${c.unit === 'per day' ? 'per day' : 'per trip'}${hr ? ` or ${money(hr.min)} per hour in Ibadan` : ''}`; }).join('<br>')}<br><br>Ask me about a route, for example “SUV to Akure” or “how much to Lagos Island”.`, actions: [A.page('vehicle-hiring/index.html#prices', 'See full price list'), A.book('vehicle-hiring', 'Book a vehicle')], chips: classes.map(c => `${c.cls} prices`) });

  const INTENTS = [
    { id: 'greet', k: ['hello', 'hi', 'hey', 'good morning', 'good afternoon', 'good evening', 'how far', 'howdy', 'sup'], strong: true,
      a: () => ({ text: 'Hello! 👋 Welcome to LNK Imperial Logistics. I can help with vehicle hire, freight trucking, car detailing and supply chain services. What do you need today?', chips: ['Hire a vehicle', 'Prices', 'Freight quote', 'Car detailing', 'Location'] }) },
    { id: 'track', strong: true, k: ['track', 'tracking', 'my booking', 'booking status', 'status of my', 'has my payment', 'is my payment', 'confirmed yet', 'when is my pickup', 'pickup time', 'return time', 'how many hours left', 'time left'],
      a: () => ({ text: 'You can check your booking anytime on <strong>Track my booking</strong>. Enter your booking reference (e.g. LNK-261224-AB12C) and the phone number you booked with to see your payment status, pickup time, time left on your hire and your receipt.', actions: [A.page('track/index.html', 'Track my booking')] }) },
    { id: 'thanks', k: ['thank', 'thanks', 'thank you', 'ok thanks', 'appreciate'], strong: true,
      a: () => ({ text: 'You’re welcome! Anything else I can help you with?', chips: ['Book a service', 'Talk to a person'] }) },
    { id: 'bye', k: ['bye', 'goodbye', 'see you', 'later'], strong: true, a: () => ({ text: 'Thanks for chatting with LNK Imperial Logistics. Have a great day! 🚗' }) },
    { id: 'vehicles', w: 0.6, k: ['vehicle', 'vehicles', 'car', 'cars', 'hire', 'rent', 'rental', 'suv', 'jeep', 'bus', 'sienna', 'rav4', 'civic', 'bentley', 'minivan', 'fleet', 'drive', 'ride', 'available cars'],
      a: () => ({ text: `We arrange vehicle hire for personal trips, business travel, families, events and groups. Vehicles you can request:<br>${vehicleList()}<br><br>Tell us your dates and pickup point and our team will confirm availability and the price.`, actions: [A.book('vehicle-hiring', 'Request a vehicle'), A.page('fleet/index.html', 'See all vehicles')] }) },
    { id: 'price', k: ['price', 'prices', 'cost', 'how much', 'rate', 'rates', 'charge', 'fee', 'fees', 'quote', 'quotation', 'amount', 'expensive', 'cheap', 'wetin be the price', 'naira'],
      a: (q = '') => {
        const tq = norm(q);
        const named = findClass(tq) ? null : vehicles.find(v => { const base = v.name.toLowerCase().split(' (')[0]; return !['Sedan', 'Mini SUV', 'SUV', 'Space Bus'].includes(v.type) && (tq.includes(base) || base.split(' ').some(w => w.length > 3 && !['toyota', 'honda', 'hyundai'].includes(w) && tq.includes(` ${w} `))); });
        if (named) {
          const pr = fmtPrice(named) || named.price_display;
          return { text: pr ? `The <strong>${esc(named.name)}</strong> is listed at <strong>${esc(pr)}</strong>. The team confirms availability and the final price for your dates.` : `The price for the <strong>${esc(named.name)}</strong> depends on your dates, route and whether you need a driver. Send a quick request and the team will reply with an exact quote.`, actions: [{ label: `Book the ${named.name}`, href: link(`book/index.html?service=vehicle-hiring`) }, A.wa('Ask on WhatsApp', `Hello LNK Imperial Logistics Ltd. Please what is the price to hire the ${named.name}?`)] };
        }
        const priced = vehicles.filter(v => v.price_amount);
        const list = priced.length ? `Current listed prices:<br>${priced.map(v => `• ${esc(v.name)} — ${esc(fmtPrice(v))}`).join('<br>')}<br><br>` : '';
        if (routes.length && !named) { const cs = classSummary(); return { ...cs, text: `${cs.text}<br><br>Freight, detailing and luxury vehicles are quoted per request.` }; }
        const sed = '';
        return { text: `${sed}${list}For other vehicles, freight and detailing, prices depend on the service, dates, route or load, so we quote each request. Send a quick request (it takes about a minute) or message us, and we’ll reply with an exact price.`, actions: [A.book(null, 'Get a quote'), A.wa('Ask on WhatsApp', 'Hello LNK Imperial Logistics Ltd. Please can I get a price for...')] };
      } },
    { id: 'routes', k: ['price list', 'sedan', 'camry', 'avalon', 'elantra', 'sonata', 'accord', 'civic', 'mini suv', 'rav4', 'venza', 'crv', 'cr-v', 'tucson', 'santa fe', 'highlander', 'prado', 'gx460', 'lexus', 'sorento', 'space bus', 'sienna', 'odyssey', 'carnival', 'per trip', 'trip to', 'from ibadan', 'route', 'routes'],
      a: (q = '') => {
        if (!routes.length) return { text: 'Please send a request and we’ll quote your route.', actions: [A.book('vehicle-hiring', 'Request a quote')] };
        const cls = findClass(norm(q));
        if (cls) {
          const c = classes.find(x => x.cls.toLowerCase() === cls);
          const rs = routes.filter(r => r.cls.toLowerCase() === cls);
          return { text: `<strong>${esc(c.cls)}</strong> (${esc(c.models.join(', '))} and similar), ${c.unit === 'per day' ? 'per day' : 'per trip'} from Ibadan:<br>${rs.map(r => r.destination === 'Hourly' ? `• Within Ibadan, by the hour: <strong>${range(r)}</strong> per hour` : `• ${esc(r.route)}: <strong>${range(r)}</strong>`).join('<br>')}`, actions: [{ label: `Book a ${c.cls}`, href: link(`book/index.html?service=vehicle-hiring&vehicle=${c.slug}&from=Ibadan`) }, A.page('vehicle-hiring/index.html#prices', 'Full price list')] };
        }
        return classSummary();
      }
},
    { id: 'driver', k: ['driver', 'chauffeur', 'self drive', 'self-drive', 'with driver', 'without driver'],
      a: () => ({ text: 'Yes, tell us in your request whether you need a driver. We’ll confirm whether a driver can be provided for your dates, along with the price.', actions: [A.book('vehicle-hiring', 'Request with a driver')] }) },
    { id: 'freight', k: ['freight', 'truck', 'trucks', 'haulage', 'goods', 'cargo', 'load', 'deliver', 'delivery', 'transport goods', 'move goods', 'trailer', 'container', 'logistics', 'shipping', 'tons', 'tonnes'],
      a: () => ({ text: 'We arrange freight trucking for goods and cargo. Share your collection point, destination, what you’re moving and your preferred date, and we’ll come back with suitable arrangements and pricing.', actions: [A.book('freight-logistics', 'Get a freight quote'), A.page('freight-logistics/index.html', 'Freight details')] }) },
    { id: 'detailing', k: ['detail', 'detailing', 'wash', 'washing', 'clean', 'cleaning', 'polish', 'interior', 'exterior', 'vacuum', 'car care', 'wax'],
      a: () => ({ text: 'Our car detailing covers interior cleaning, exterior cleaning, full detailing, and presentation/maintenance cleans. Choose a service and preferred date and we’ll confirm your appointment and price.', actions: [A.book('car-detailing', 'Book detailing'), A.page('car-detailing/index.html', 'Detailing services')] }) },
    { id: 'supply', k: ['supply chain', 'supply', 'warehouse', 'distribution', 'business logistics', 'corporate', 'company', 'contract', 'staff bus', 'staff transport', 'monthly'],
      a: () => ({ text: 'For businesses, we support transportation coordination and goods movement as part of your supply chain, plus corporate and staff transport. Share an outline and our team will follow up.', actions: [A.book('supply-chain', 'Start a business enquiry'), A.page('supply-chain/index.html', 'Supply chain services')] }) },
    { id: 'book', k: ['book', 'booking', 'reserve', 'reservation', 'how do i book', 'how to book', 'order', 'request'],
      a: () => ({ text: 'Booking is simple:<br>1. Choose a service<br>2. Fill the short form (about a minute)<br>3. Get a booking reference instantly<br>4. Our team confirms availability and price with you.', actions: [A.book(null, 'Book a service'), A.wa('Book on WhatsApp', 'Hello LNK Imperial Logistics Ltd. I would like to make a booking.')] }) },
    { id: 'location', k: ['where', 'location', 'address', 'office', 'located', 'direction', 'directions', 'map', 'alakia', 'ibadan', 'find you', 'visit'],
      a: () => ({ text: `We’re at <strong>${esc(company.address)}</strong>.`, actions: [{ label: 'Open in Google Maps', href: 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('Jeje Bus Stop, Ife-Ibadan Express Road, Alakia, Ibadan'), ext: true }, A.page('contact/index.html', 'Contact page')] }) },
    { id: 'contact', k: ['contact', 'phone', 'number', 'call', 'email', 'mail', 'whatsapp', 'reach', 'human', 'person', 'agent', 'customer care', 'customer service', 'talk to', 'speak to', 'representative'],
      a: () => ({ text: `You can reach our team on:<br>📞 ${company.phones.join(' or ')}<br>✉️ ${esc(company.email)}<br>💬 WhatsApp, which is usually the fastest way.<br>You can also follow us on Facebook, Instagram and TikTok.`, actions: [A.wa('Chat on WhatsApp'), A.call(), { label: 'Instagram', href: 'https://www.instagram.com/lnk_imperiallogistics', ext: true }, { label: 'TikTok', href: 'https://www.tiktok.com/@lnkimperial.logis', ext: true }, { label: 'Facebook', href: 'https://www.facebook.com/share/1G5R4eoVVA/', ext: true }] }) },
    { id: 'social', k: ['instagram', 'facebook', 'tiktok', 'social', 'socials', 'ig', 'follow'],
      a: () => ({ text: 'Follow LNK Imperial Logistics for our latest vehicles and updates:', actions: [{ label: 'Instagram', href: 'https://www.instagram.com/lnk_imperiallogistics', ext: true }, { label: 'TikTok', href: 'https://www.tiktok.com/@lnkimperial.logis', ext: true }, { label: 'Facebook', href: 'https://www.facebook.com/share/1G5R4eoVVA/', ext: true }] }) },
    { id: 'hours', k: ['open', 'opening', 'hours', 'close', 'closing', 'time', 'weekend', 'sunday', 'saturday', 'today', '24/7', 'night'],
      a: () => ({ text: 'For our current opening times, please call or WhatsApp the team. They’ll also confirm availability for your preferred date and time.', actions: [A.wa('Ask on WhatsApp', 'Hello LNK Imperial Logistics Ltd. What are your opening hours?'), A.call()] }) },
    { id: 'payment', k: ['pay', 'payment', 'transfer', 'card', 'deposit', 'cash', 'bank', 'paystack', 'refund', 'account number', 'account details', 'opay', 'how to pay', 'how do i pay'],
      a: () => {
        const st = (window.LNK && window.LNK.settings) || {};
        const bank = st.bank_name || BANK.bank, num = st.bank_account_number || BANK.number, name = st.bank_account_name || BANK.name;
        return { text: `<strong>Vehicle hire is paid by bank transfer:</strong><br>${esc(bank)} · <strong>${esc(num)}</strong><br>${esc(name)}<br><br>Book first so you get a booking reference, then use the reference as the transfer description. Once we confirm your payment, we email you that your car is booked.<br><br>For freight, detailing and supply chain, we agree the price with you before you pay.`, actions: [A.book('vehicle-hiring', 'Book a car'), A.wa('Send receipt on WhatsApp', 'Hello LNK Imperial Logistics Ltd. I have paid for my booking. My reference is: ')] };
      } },
    { id: 'area', k: ['lagos', 'abuja', 'port harcourt', 'interstate', 'outside ibadan', 'nationwide', 'other states', 'travel to', 'cover', 'coverage', 'areas', 'state'],
      a: () => ({ text: 'Trips and deliveries outside Ibadan are confirmed per request. Share your pickup point and destination and we’ll tell you what we can arrange.', actions: [A.book(null, 'Check my route'), A.wa('Ask on WhatsApp')] }) },
    { id: 'airport', k: ['airport', 'pick up', 'pickup', 'drop off', 'drop-off', 'flight'],
      a: () => ({ text: 'We can arrange airport pickups and drop-offs as part of vehicle hire. Add your flight time and pickup point in the request.', actions: [A.book('vehicle-hiring', 'Request an airport ride')] }) },
    { id: 'event', k: ['wedding', 'event', 'party', 'funeral', 'burial', 'convoy', 'vip', 'owambe', 'ceremony', 'church'],
      a: () => ({ text: 'For weddings, events and VIP movement we can arrange luxury vehicles, family minivans or buses. Tell us the date, number of guests and route.', actions: [A.book('vehicle-hiring', 'Plan event transport'), A.wa('Discuss on WhatsApp', 'Hello LNK Imperial Logistics Ltd. I need vehicles for an event.')] }) },
    { id: 'change', k: ['cancel', 'change', 'reschedule', 'modify', 'my booking', 'reference', 'status', 'track'],
      a: () => ({ text: 'To change, cancel or check a request, message our team with your booking reference (it starts with LNK-).', actions: [A.wa('Message with my reference', 'Hello LNK Imperial Logistics Ltd. My booking reference is LNK-')] }) },
    { id: 'services', w: 0.7, k: ['service', 'services', 'what do you do', 'offer', 'help me', 'what can you do'],
      a: () => ({ text: 'LNK Imperial Logistics offers:<br>🚗 Vehicle hiring<br>🚚 Freight trucking<br>✨ Car detailing<br>📦 Supply chain services<br><br>Which would you like?', chips: ['Hire a vehicle', 'Freight quote', 'Car detailing', 'Supply chain'] }) },
  ];
  const CHIP_MAP = { 'sedan prices': 'routes', 'mini suv prices': 'routes', 'suv prices': 'routes', 'space bus prices': 'routes', 'prices': 'price', 'hire a vehicle': 'vehicles', 'freight quote': 'freight', 'car detailing': 'detailing', 'supply chain': 'supply', prices: 'price', location: 'location', 'book a service': 'book', 'talk to a person': 'contact' };

  function norm(s) { return ` ${String(s).toLowerCase().replace(/[^\p{L}\p{N}\s/₦-]/gu, ' ').replace(/\s+/g, ' ')} `; }
  function match(text) {
    const t = norm(text);
    let best = null, bestScore = 0;
    for (const it of INTENTS) {
      let score = 0;
      for (const k of it.k) if (t.includes(` ${k} `) || (k.length > 4 && t.includes(k))) score += (k.split(' ').length + (k.length > 6 ? 0.5 : 0)) * (it.w || 1);
      // vehicle names from the live list
      if (it.id === 'vehicles') for (const v of vehicles) { const base = v.name.toLowerCase().split(' (')[0]; if (t.includes(base) || base.split(' ').some(w => w.length > 3 && t.includes(` ${w} `))) score += 3; }
      if (score > bestScore) { best = it; bestScore = score; }
    }
    // Destination questions ("how much to Akure?", "Lagos island price") -> that route's price
    const hit = findRoute(t);
    const otherService = best && ['freight', 'supply', 'detailing', 'location', 'contact'].includes(best.id) && bestScore >= 1;
    if (hit && !otherService && (/price|cost|how much|rate|charge|fare|hire|car|sedan|suv|bus|go to|going|travel|trip|transport|ride| to /.test(t) || bestScore < 2)) {
      const cls = findClass(t);
      const rs = hit.filter(r => !cls || r.cls.toLowerCase() === cls);
      const shown = rs.length ? rs : hit;
      const unitOf = r => r.destination === 'Hourly' ? ' per hour' : ((classes.find(c => c.cls === r.cls) || {}).unit === 'per day' ? ' per day' : ' per trip');
      return { intent: { id: 'route-hit', a: () => {
        const lines = shown.map(r => `${esc(r.cls)} · ${esc(r.destination === 'Hourly' ? 'within Ibadan, by the hour' : r.route)}: <strong>${range(r)}</strong>${unitOf(r)}`);
        const exact = shown.some(r => Number(r.max) === Number(r.min) || !r.max);
        const tail = exact ? 'Sedan prices are exact. Book online and the form shows your total before you pay.' : 'The team confirms the final price when you book.';
        const books = shown.slice(0, 3).map(r => ({ label: `Book ${r.cls}${r.destination === 'Hourly' ? ' by the hour' : ` to ${r.destination}`}`.replace('to Within Ibadan', 'within Ibadan'), href: link(`book/index.html?service=vehicle-hiring&vehicle=${slugOf(r.cls)}&from=Ibadan&dest=${encodeURIComponent(r.destination)}`) }));
        return { text: `${lines.join('<br>')}<br><br>${tail}`, actions: [...books, A.page('vehicle-hiring/index.html#prices', 'Full price list')] };
      } }, score: 5 };
    }
    // A vehicle class/model + price words ("sienna price", "mini suv prices") -> that class's price list
    if (!hit && findClass(t) && (/price|cost|how much|rate|list|charge|fare/.test(t) || (best && best.id === 'routes'))) return { intent: INTENTS.find(i => i.id === 'routes'), score: 5 };
    // "price of the RAV4" style questions -> price
    if (best && best.id === 'vehicles' && /price|cost|how much|rate/.test(t)) best = INTENTS.find(i => i.id === 'price');
    return { intent: best, score: bestScore };
  }

  // ---------------------------------------------------------------- AI (optional)
  const aiEnabled = () => CFG.chatAI && CFG.supabaseUrl && CFG.supabaseAnonKey;
  async function askAI(history) {
    const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 15000);
    try {
      const res = await fetch(`${CFG.supabaseUrl.replace(/\/$/, '')}/functions/v1/chat-assistant`, {
        method: 'POST', signal: ctrl.signal,
        headers: { 'Content-Type': 'application/json', apikey: CFG.supabaseAnonKey, ...(/^eyJ/.test(CFG.supabaseAnonKey) ? { Authorization: `Bearer ${CFG.supabaseAnonKey}` } : {}) },
        body: JSON.stringify({ messages: history.slice(-10) }),
      });
      if (!res.ok) throw new Error('AI unavailable');
      const data = await res.json();
      if (!data.reply) throw new Error('empty');
      return data.reply;
    } finally { clearTimeout(t); }
  }

  // ---------------------------------------------------------------- UI
  const ICON_CHAT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 9h8M8 13h5"/></svg>';
  const ICON_X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>';
  const ICON_SEND = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4z"/></svg>';
  const logo = link('assets/img/lnk-logo-160.png');

  const root = document.createElement('div');
  root.className = 'lnk-chat';
  root.innerHTML = `
    <button class="chat-launch" type="button" aria-label="Open chat assistant" aria-expanded="false" aria-controls="lnk-chat-panel">${ICON_CHAT}<span class="chat-launch__x">${ICON_X}</span></button>
    <div class="chat-teaser" hidden><button type="button" class="chat-teaser__x" aria-label="Dismiss">×</button>Hi! 👋 Need a car, a truck or a car wash? <strong>Ask me anything.</strong></div>
    <section class="chat-panel" id="lnk-chat-panel" role="dialog" aria-label="LNK chat assistant" hidden>
      <header class="chat-head"><img src="${logo}" alt="" width="30" height="35"><div><strong>LNK Assistant</strong><small><i></i> Online · replies instantly</small></div><button type="button" class="chat-close" aria-label="Close chat">${ICON_X}</button></header>
      <div class="chat-log" aria-live="polite"></div>
      <div class="chat-chips"></div>
      <form class="chat-form" autocomplete="off"><label class="sr-only" for="lnk-chat-input">Type your question</label><input id="lnk-chat-input" name="q" maxlength="500" placeholder="Type your question…"><button type="submit" aria-label="Send">${ICON_SEND}</button></form>
      <p class="chat-foot">Automated assistant · for bookings our team confirms details with you.</p>
    </section>`;
  document.body.appendChild(root);
  document.body.classList.add('has-chat');
  const launch = $('.chat-launch', root), panel = $('.chat-panel', root), log = $('.chat-log', root), chips = $('.chat-chips', root), form = $('.chat-form', root), input = $('#lnk-chat-input', root), teaser = $('.chat-teaser', root);

  let state = { msgs: [] };
  try { state = JSON.parse(sessionStorage.getItem(STORE)) || state; } catch (e) { /* no storage */ }
  const save = () => { try { sessionStorage.setItem(STORE, JSON.stringify({ msgs: state.msgs.slice(-40) })); } catch (e) { /* ignore */ } };

  function bubble(role, html, actions = []) {
    const el = document.createElement('div');
    el.className = `chat-msg ${role}`;
    el.innerHTML = `<div class="chat-bubble">${html}</div>${actions.length ? `<div class="chat-actions">${actions.map(a => `<a href="${esc(a.href)}"${a.ext ? ' target="_blank" rel="noopener"' : ''} class="${a.wa ? 'wa' : ''}">${esc(a.label)}</a>`).join('')}</div>` : ''}`;
    log.appendChild(el);
    log.scrollTop = log.scrollHeight;
  }
  function setChips(list = []) { chips.innerHTML = list.map(c => `<button type="button">${esc(c)}</button>`).join(''); }
  function typing(on) {
    let t = $('.chat-typing', log);
    if (on && !t) { t = document.createElement('div'); t.className = 'chat-msg bot chat-typing'; t.innerHTML = '<div class="chat-bubble"><span></span><span></span><span></span></div>'; log.appendChild(t); log.scrollTop = log.scrollHeight; }
    if (!on && t) t.remove();
  }
  function render() { log.innerHTML = ''; state.msgs.forEach(m => bubble(m.role, m.html, m.actions || [])); }

  function botSay(res) {
    const m = { role: 'bot', html: res.text, actions: res.actions || [] };
    state.msgs.push(m); save(); bubble('bot', m.html, m.actions); setChips(res.chips || []);
  }

  const FALLBACK = () => ({ text: 'I’m not completely sure about that one, but our team can help right away. You can also send a request and we’ll get back to you.', actions: [A.wa('Ask the team on WhatsApp'), A.book(null, 'Send a request')], chips: ['Hire a vehicle', 'Freight quote', 'Car detailing', 'Prices'] });

  async function handle(text) {
    const q = text.trim().slice(0, 500);
    if (!q) return;
    state.msgs.push({ role: 'user', html: esc(q) }); save(); bubble('user', esc(q)); setChips([]);
    typing(true);
    const { intent, score } = match(q);
    const strongEnough = intent && (score >= 1 && (intent.strong || score >= 1));
    if (strongEnough && !(aiEnabled() && score < 2 && q.split(' ').length > 6)) {
      await new Promise(r => setTimeout(r, reduceMotion ? 150 : 450));
      typing(false); botSay(intent.a(q)); return;
    }
    if (aiEnabled()) {
      try {
        const history = state.msgs.filter(m => m.role === 'user' || m.role === 'bot').map(m => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.html.replace(/<br>/g, '\n').replace(/<[^>]+>/g, '') }));
        const reply = await askAI(history);
        typing(false);
        botSay({ text: esc(reply).replace(/\n/g, '<br>'), actions: [A.book(null, 'Book a service'), A.wa('WhatsApp the team')] });
        return;
      } catch (e) { /* fall back to local answers */ }
    }
    await new Promise(r => setTimeout(r, 400));
    typing(false); botSay(strongEnough ? intent.a(q) : FALLBACK());
  }

  function open() {
    panel.hidden = false; root.classList.add('open'); launch.setAttribute('aria-expanded', 'true'); launch.setAttribute('aria-label', 'Close chat assistant');
    teaser.hidden = true; try { sessionStorage.setItem(STORE + '-teased', '1'); } catch (e) { /* ignore */ }
    if (!state.msgs.length) botSay(INTENTS[0].a()); else render();
    setTimeout(() => input.focus(), 50);
  }
  function close() { panel.hidden = true; root.classList.remove('open'); launch.setAttribute('aria-expanded', 'false'); launch.setAttribute('aria-label', 'Open chat assistant'); launch.focus(); }
  launch.addEventListener('click', () => (panel.hidden ? open() : close()));
  $('.chat-close', root).addEventListener('click', close);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden) close(); });
  form.addEventListener('submit', e => { e.preventDefault(); const v = input.value; input.value = ''; handle(v); });
  chips.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const key = CHIP_MAP[b.textContent.toLowerCase()];
    const it = key && INTENTS.find(i => i.id === key);
    state.msgs.push({ role: 'user', html: esc(b.textContent) }); save(); bubble('user', esc(b.textContent)); setChips([]);
    typing(true); setTimeout(() => { typing(false); botSay(it ? it.a(b.textContent) : FALLBACK()); }, reduceMotion ? 100 : 350);
  });
  teaser.addEventListener('click', e => { if (e.target.closest('.chat-teaser__x')) { teaser.hidden = true; try { sessionStorage.setItem(STORE + '-teased', '1'); } catch (er) { /* ignore */ } } else open(); });
  let teased = false; try { teased = !!sessionStorage.getItem(STORE + '-teased'); } catch (e) { /* ignore */ }
  if (!teased) setTimeout(() => { if (panel.hidden) teaser.hidden = false; }, 5000);

  // ---------------------------------------------------------------- Vehicle data (live from admin when connected)
  (async () => {
    try {
      const data = await fetch(new URL('../data/site-data.json', SCRIPT || location.href)).then(r => r.json());
      vehicles = (data.fleet || []).map(f => ({ name: f.name, type: f.type, price_display: f.price }));
      if (data.company && data.company.bank) BANK = { bank: data.company.bank.name, number: data.company.bank.number, name: data.company.bank.accountName };
      classes = (data.priceClasses || []).map(c => ({ cls: c.cls, slug: c.slug, models: c.models, unit: c.unit || 'per trip' }));
      routes = (data.priceClasses || []).flatMap(c => [...c.routes.map(r => ({ route: r[0], destination: r[1], min: r[2], max: r[3], cls: c.cls })), ...(c.hourly ? [{ route: 'Within Ibadan, per hour', destination: 'Hourly', min: c.hourly, max: c.hourly, cls: c.cls }] : [])]);
    } catch (e) { /* keep generic wording */ }
    try {
      if (window.LNK && window.LNK.configured) {
        const rows = await window.LNK.rest('vehicle_categories?select=name,type_label,price_amount,price_unit&is_active=eq.true&order=sort_order.asc');
        if (rows && rows.length) vehicles = rows.map(r => ({ name: r.name, type: r.type_label, price_amount: r.price_amount, price_unit: r.price_unit }));
        const pr = await window.LNK.rest('route_prices?select=route,destination,price_min,price_max,vehicle_class&is_active=eq.true&order=sort_order.asc');
        if (pr && pr.length) {
          routes = pr.map(r => ({ route: r.route, destination: r.destination, min: Number(r.price_min), max: r.price_max ? Number(r.price_max) : null, cls: r.vehicle_class }));
          [...new Set(routes.map(r => r.cls))].forEach(cn => { if (!classes.some(c => c.cls === cn)) classes.push({ cls: cn, slug: 'not-sure', models: [] }); });
        }
      }
    } catch (e) { /* keep built-in list */ }
  })();
})();
