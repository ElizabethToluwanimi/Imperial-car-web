// Static site generator for LNK Imperial Logistics Ltd.
// Usage:  SITE_URL=https://your-domain.com node build/build.mjs
// Writes clean-URL pages (folder/index.html) into ./public
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { icon } from './icons.mjs';
import { company, media, services, fleet, fleetImage, gallery, galleryCats, waMessages, px, priceClasses } from './content.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const SITE_URL = (process.env.SITE_URL || '').replace(/\/$/, '');
const YEAR = new Date().getFullYear();
const contentDefaults = {}; // collected data-cms defaults for the admin "Website content" editor

const esc = (s = '') => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const wa = (key = 'general') => `https://wa.me/${company.whatsapp}?text=${encodeURIComponent(waMessages[key] || waMessages.general)}`;
// Editable text block: default text is baked into the HTML; admin edits (site_content table) override at runtime.
const cms = (key, text, tag = 'p', cls = '') => { contentDefaults[key] = text; return `<${tag}${cls ? ` class="${cls}"` : ''} data-cms="${key}">${esc(text)}</${tag}>`; };
const img = (id, alt, { w = 1600, cls = '', eager = false, sizes = '100vw', width, height } = {}) =>
  `<img src="${px(id, w)}" srcset="${typeof id === 'string' ? `${px(id, 640)} 640w, ${px(id, 1600)} 1200w` : `${px(id, 640)} 640w, ${px(id, 1000)} 1000w, ${px(id, 1600)} 1600w`}" sizes="${sizes}" alt="${esc(alt)}"${cls ? ` class="${cls}"` : ''} ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async"${width ? ` width="${width}" height="${height}"` : ''}>`;

// ---------------------------------------------------------------- Navigation
const NAV = [
  { href: '/', label: 'Home' },
  { href: '/about/', label: 'About Us' },
  { label: 'Services', href: '/services/', children: [
    { href: '/services/', label: 'All Services', sub: 'Overview of what we offer' },
    ...services.map(s => ({ href: `/${s.slug}/`, label: s.title, sub: s.card.split(',')[0] })),
  ] },
  { href: '/fleet/', label: 'Our Fleet' },
  { href: '/gallery/', label: 'Gallery' },
  { href: '/contact/', label: 'Contact Us' },
];

function header(path, transparent) {
  const items = NAV.map(n => {
    if (n.children) {
      const active = n.children.some(c => c.href === path);
      return `<li class="has-drop"><button class="nav-drop" aria-expanded="false" aria-haspopup="true"${active ? ' data-active' : ''}>${n.label} ${icon.chevron}</button>
        <ul class="dropdown">${n.children.map(c => `<li><a href="${c.href}"${c.href === path ? ' aria-current="page"' : ''}><span>${c.label}<small>${esc(c.sub)}</small></span></a></li>`).join('')}</ul></li>`;
    }
    return `<li><a href="${n.href}"${n.href === path ? ' aria-current="page"' : ''}>${n.label}</a></li>`;
  }).join('');
  return `<a class="skip-link" href="#main">Skip to content</a>
<header class="site-header${transparent ? ' is-transparent' : ''}" data-header>
  <div class="container">
    <a class="brand" href="/" aria-label="${company.name} home">
      <img src="/assets/img/lnk-logo-160.png" alt="${company.name} logo" width="138" height="160">
      <span class="brand__text"><strong>LNK <i>Imperial</i></strong><span>Logistics Ltd</span></span>
    </a>
    <button class="nav-toggle" aria-label="Open menu" aria-expanded="false" aria-controls="main-nav" data-nav-toggle><span></span><span></span><span></span></button>
    <nav class="main-nav" id="main-nav" aria-label="Main navigation">
      <ul>${items}</ul>
      <a class="btn btn--sm header-cta" href="/book/">Book a Service</a>
    </nav>
  </div>
</header>`;
}

function footer() {
  return `<footer class="site-footer">
  <div class="container footer-grid">
    <div class="footer-brand">
      <img src="/assets/img/lnk-logo-256.png" alt="${company.name} logo" width="221" height="256" loading="lazy">
      ${cms('footer.about', 'Vehicle hiring, freight trucking, car detailing and supply chain services from Ibadan, Oyo State — helping people and businesses keep moving.')}
      <div class="socials" data-socials>${company.socials.map(s => `<a href="${s.url}" target="_blank" rel="noopener" aria-label="LNK Imperial Logistics on ${s.label}">${icon[s.key]}</a>`).join('')}</div>
    </div>
    <div>
      <h4>Quick links</h4>
      <ul>
        <li><a href="/">Home</a></li><li><a href="/about/">About Us</a></li><li><a href="/fleet/">Our Fleet</a></li>
        <li><a href="/gallery/">Gallery</a></li><li><a href="/contact/">Contact Us</a></li><li><a href="/book/">Book a Service</a></li><li><a href="/track/">Track my booking</a></li>
      </ul>
    </div>
    <div>
      <h4>Services</h4>
      <ul>${services.map(s => `<li><a href="/${s.slug}/">${s.short}</a></li>`).join('')}<li><a href="/services/">All services</a></li></ul>
    </div>
    <div>
      <h4>Get in touch</h4>
      <ul class="footer-contact">
        <li>${icon.phone}<span><a href="tel:${company.phones[0].intl}" data-setting-tel="phone_primary">${company.phones[0].display}</a><br><a href="tel:${company.phones[1].intl}" data-setting-tel="phone_secondary">${company.phones[1].display}</a></span></li>
        <li>${icon.whatsapp}<a href="${wa('general')}" target="_blank" rel="noopener" data-wa="general">Chat on WhatsApp</a></li>
        <li>${icon.pin}<span data-setting="address">${esc(company.address.full)}</span></li>
        <li data-email-row>${icon.mail}<a href="mailto:${company.email}" data-setting-mail="email">${company.email}</a></li>
      </ul>
    </div>
  </div>
  <div class="container footer-bottom">
    <span>© ${YEAR} ${company.name}. All rights reserved.</span>
    <nav aria-label="Legal"><a href="/privacy-policy/">Privacy Policy</a><a href="/terms/">Terms and Conditions</a><a href="/admin/" rel="nofollow">Staff login</a></nav>
  </div>
</footer>
<a class="wa-float" href="${wa('general')}" target="_blank" rel="noopener" aria-label="Chat with us on WhatsApp" data-wa="general">${icon.whatsapp}<span class="wa-tip">Chat with us on WhatsApp</span></a>
<div class="lightbox" data-lightbox role="dialog" aria-modal="true" aria-label="Image viewer">
  <button class="lb-btn lb-close" data-lb-close aria-label="Close image">${icon.close}</button>
  <button class="lb-btn lb-prev" data-lb-prev aria-label="Previous image">${icon.left}</button>
  <figure style="margin:0"><img alt="" data-lb-img><figcaption data-lb-cap></figcaption></figure>
  <button class="lb-btn lb-next" data-lb-next aria-label="Next image">${icon.right}</button>
</div>`;
}

function layout({ path, title, description, body, transparent = false, schema = null, ogImage }) {
  const canonical = SITE_URL ? `${SITE_URL}${path}` : '';
  const og = SITE_URL ? `${SITE_URL}/assets/img/og-image.jpg` : '/assets/img/og-image.jpg';
  const ld = [{
    '@context': 'https://schema.org', '@type': 'LocalBusiness', name: company.name,
    image: og, logo: SITE_URL ? `${SITE_URL}/assets/img/lnk-logo-512.png` : undefined, url: SITE_URL || undefined,
    telephone: company.phones.map(p => p.intl),
    email: company.email,
    sameAs: company.socials.map(s => s.url),
    address: { '@type': 'PostalAddress', streetAddress: company.address.line, addressLocality: company.address.city, addressRegion: company.address.state, addressCountry: 'NG' },
    areaServed: 'Ibadan, Oyo State, Nigeria',
    makesOffer: services.map(s => ({ '@type': 'Offer', itemOffered: { '@type': 'Service', name: s.short } })),
  }];
  if (schema) ld.push(schema);
  return `<!DOCTYPE html>
<html lang="en-NG" class="no-js">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>${['/receipt/', '/track/'].includes(path) ? '\n<meta name="robots" content="noindex, nofollow">' : ''}
<meta name="description" content="${esc(description)}">
${canonical ? `<link rel="canonical" href="${canonical}">` : ''}
<meta name="theme-color" content="#071A35">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${company.name}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${ogImage || og}">
${canonical ? `<meta property="og:url" content="${canonical}">` : ''}
<meta property="og:locale" content="en_NG">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" type="image/png" href="/favicon.png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="preconnect" href="https://images.pexels.com">
<link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&family=Playfair+Display:ital,wght@0,500;0,600;0,700;1,400;1,500;1,600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/assets/css/styles.css">
<script>document.documentElement.classList.remove('no-js')</script>
<script src="/assets/js/config.js"></script>
<script src="/assets/js/main.js" defer></script>
<script src="/assets/js/forms.js" defer></script>
<script src="/assets/js/chat.js" defer></script>
<script type="application/ld+json">${JSON.stringify(ld.length === 1 ? ld[0] : ld)}</script>
<script type="application/json" id="lnk-vehicles">${vehicleData()}</script>
</head>
<body>
${header(path, transparent)}
<main id="main">
${body}
</main>
${footer()}
</body>
</html>`;
}

// ---------------------------------------------------------------- Shared blocks
function pageHero({ eyebrow, title, text, imgId, alt, crumbs = [] }) {
  return `<section class="page-hero">
  <div class="page-hero__bg">${img(imgId, alt, { eager: true })}</div>
  <div class="container">
    <ol class="breadcrumb"><li><a href="/">Home</a></li>${crumbs.map(([h, l]) => h ? `<li><a href="${h}">${l}</a></li>` : `<li aria-current="page">${l}</li>`).join('')}</ol>
    <span class="eyebrow">${eyebrow}</span>
    <h1>${title}</h1>
    ${text ? `<p>${text}</p>` : ''}
  </div>
</section>`;
}

function ctaBand({ title = 'Your Journey Starts With the <em>Right Partner.</em>', text = 'Get in touch with LNK Imperial Logistics Ltd for vehicle hiring, logistics, transportation and vehicle care enquiries.', primary = ['/contact/', 'Contact Our Team'], secondary = ['/book/', 'Request a Service'], bg = media.cta } = {}) {
  return `<section class="cta-band">
  ${img(bg, '', { cls: 'cta-bg' })}
  <div class="container reveal">
    <div class="gold-rule"></div>
    <h2>${title}</h2>
    <p>${text}</p>
    <div class="btn-row"><a class="btn" href="${primary[0]}">${primary[1]} ${icon.arrow}</a><a class="btn btn--ghost" href="${secondary[0]}">${secondary[1]}</a></div>
  </div>
</section>`;
}

const illustrativeNote = () => ''; // image disclaimers removed at the client's request

function sideContact(key, label) {
  return `<aside class="sidebar-card reveal">
  <span class="eyebrow">Speak to us</span>
  <h3>Prefer to talk it through?</h3>
  <p>Call or message our team with your ${label} requirements.</p>
  <a class="tel" href="tel:${company.phones[0].intl}" data-setting-tel="phone_primary">${company.phones[0].display}</a>
  <a class="tel" href="tel:${company.phones[1].intl}" data-setting-tel="phone_secondary">${company.phones[1].display}</a>
  <a class="btn btn--whatsapp" href="${wa(key)}" target="_blank" rel="noopener" data-wa="${key}">${icon.whatsapp} WhatsApp enquiry</a>
  <a class="btn btn--ghost" href="#enquiry">Use the enquiry form</a>
</aside>`;
}

// ---------------------------------------------------------------- Booking / enquiry form
const SERVICE_OPTIONS = [
  ['vehicle-hiring', 'Vehicle Hiring'], ['freight-logistics', 'Freight Trucking & Logistics'],
  ['car-detailing', 'Car Detailing'], ['supply-chain', 'Supply Chain Services'], ['general', 'General transport enquiry'],
];

function field({ name, label, type = 'text', forS, req, options, placeholder = '', full = false, hint = '', attrs = '', optional = false }) {
  const id = `__ID__-${name}`;
  const cls = ['field', forS ? 'cond' : '', full ? 'full' : ''].filter(Boolean).join(' ');
  const data = `${forS ? ` data-for="${forS}"` : ''}${req ? ` data-req="${req}"` : ''}`;
  const labelHtml = `<label for="${id}">${label} ${optional ? '<span class="opt">(optional)</span>' : req ? '<span class="req" aria-hidden="true">*</span>' : ''}</label>`;
  let control;
  if (type === 'select') control = `<select id="${id}" name="${name}" ${attrs}><option value="">Select…</option>${options.map(o => Array.isArray(o) ? `<option value="${o[0]}">${o[1]}</option>` : `<option>${o}</option>`).join('')}</select>`;
  else if (type === 'textarea') control = `<textarea id="${id}" name="${name}" placeholder="${placeholder}" maxlength="2000" ${attrs}></textarea>`;
  else if (type === 'radio') control = `<div class="radio-row" role="radiogroup" aria-labelledby="${id}-l">${options.map((o, i) => `<label><input type="radio" name="${name}" value="${o}"${i === 0 ? ' checked' : ''}> ${o}</label>`).join('')}</div>`;
  else control = `<input id="${id}" name="${name}" type="${type}" placeholder="${placeholder}" ${attrs}>`;
  if (type === 'radio') return `<div class="${cls}"${data}><label id="${id}-l">${label}</label>${control}</div>`;
  return `<div class="${cls}"${data}>${labelHtml}${control}${hint ? `<div class="hint">${hint}</div>` : ''}<div class="error" role="alert"></div></div>`;
}

let formCount = 0;
// Price data for the booking form's exact-price calculation (the database version replaces it when connected)
const priceLookup = JSON.stringify(Object.fromEntries(priceClasses.map(c => [c.slug, { cls: c.cls, unit: c.unit || 'per trip', hourly: c.hourly || null, routes: c.routes }])));
const payData = () => `<template data-pay-info data-bank="${esc(company.bank.name)}" data-number="${esc(company.bank.number)}" data-name="${esc(company.bank.accountName)}" data-prices='${priceLookup.replace(/'/g, '&#39;')}'></template>`;
function bookingForm({ service = '', title = 'Request a service', intro = '', anchor = 'enquiry' } = {}) {
  const fid = `bk${++formCount}`;
  const fixed = Boolean(service);
  const fields = [
    field({ name: 'full_name', label: 'Full name', req: 'all', attrs: 'autocomplete="name" maxlength="120"' }),
    field({ name: 'phone', label: 'Phone number', type: 'tel', req: 'all', placeholder: 'e.g. 0803 000 0000', attrs: 'autocomplete="tel" inputmode="tel" maxlength="20"', hint: 'Nigerian mobile or landline number' }),
    field({ name: 'email', label: 'Email address', type: 'email', req: 'vehicle-hiring', attrs: 'autocomplete="email" maxlength="160"', hint: '<span data-email-hint>Your booking confirmation is sent here</span>' }),
    fixed ? `<input type="hidden" name="service_type" value="${service}">`
      : field({ name: 'service_type', label: 'Service type', type: 'select', req: 'all', options: SERVICE_OPTIONS }),
    field({ name: 'vehicle_category', label: 'Vehicle category', type: 'select', forS: 'vehicle-hiring', req: 'vehicle-hiring', options: [...fleet.map(f => [f.slug, `${f.name} — ${f.type}`]), ['not-sure', 'Not sure yet — please advise']] }),
    field({ name: 'trip', label: 'Trip / route', type: 'select', forS: 'vehicle-hiring', req: 'vehicle-hiring', options: [['', 'Choose your route']], hint: '<span data-trip-hint>Choose a vehicle first</span>' }),
    field({ name: 'hire_hours', label: 'Number of hours', type: 'number', forS: 'vehicle-hiring', optional: true, attrs: 'min="1" max="12" step="1" inputmode="numeric" data-hours' }),
    field({ name: 'preferred_colour', label: 'Preferred colour', type: 'select', forS: 'vehicle-hiring', optional: true, options: [['', 'Any colour'], ['Black', 'Black'], ['White', 'White'], ['Silver / Grey', 'Silver / Grey'], ['Blue', 'Blue'], ['Red', 'Red'], ['Other', 'Other (add in notes)']] }),
    field({ name: 'company_name', label: 'Company / organisation', forS: 'supply-chain', optional: true, attrs: 'maxlength="160" autocomplete="organization"' }),
    field({ name: 'enquiry_category', label: 'Requirement', type: 'select', forS: 'supply-chain', req: 'supply-chain', options: ['Business logistics requirements', 'Transportation coordination', 'Goods movement', 'Supply chain support', 'Corporate service enquiry'] }),
    field({ name: 'detailing_package', label: 'Detailing service', type: 'select', forS: 'car-detailing', req: 'car-detailing', options: ['Interior cleaning', 'Exterior cleaning', 'Full vehicle detailing', 'Presentation / maintenance cleaning', 'Not sure — please advise'] }),
    field({ name: 'vehicle_details', label: 'Your vehicle (make, model, type)', forS: 'car-detailing', req: 'car-detailing', placeholder: 'e.g. Toyota Highlander SUV', attrs: 'maxlength="160"' }),
    field({ name: 'pickup_location', label: '<span data-label-pickup>Pickup / collection location</span>', forS: 'vehicle-hiring freight-logistics car-detailing supply-chain', req: 'vehicle-hiring freight-logistics car-detailing', attrs: 'maxlength="240"' }),
    field({ name: 'destination', label: 'Destination', forS: 'vehicle-hiring freight-logistics supply-chain', req: 'freight-logistics', attrs: 'maxlength="240"' }),
    field({ name: 'goods_description', label: 'Description of goods', type: 'textarea', forS: 'freight-logistics supply-chain', req: 'freight-logistics', full: true, placeholder: 'Type of goods, approximate quantity, weight or size, and any handling needs', attrs: 'style="min-height:96px"' }),
    field({ name: 'preferred_date', label: '<span data-label-date>Preferred service date</span>', type: 'date', req: 'vehicle-hiring freight-logistics car-detailing supply-chain' }),
    field({ name: 'preferred_time', label: 'Preferred time', type: 'time', forS: 'vehicle-hiring freight-logistics car-detailing', optional: true }),
    field({ name: 'return_date', label: 'Return date', type: 'date', forS: 'vehicle-hiring', req: 'vehicle-hiring', hint: 'Must be on or after the pickup date' }),
    field({ name: 'return_time', label: 'Return time', type: 'time', forS: 'vehicle-hiring', optional: true, hint: 'When you will bring the car back (default 6:00 pm)' }),
    field({ name: 'passengers', label: 'Number of passengers', type: 'number', forS: 'vehicle-hiring', optional: true, attrs: 'min="1" max="60" inputmode="numeric"' }),
    field({ name: 'driver_required', label: 'Do you need a driver?', type: 'radio', forS: 'vehicle-hiring', options: ['Yes', 'No', 'Not sure'], full: true }),
    field({ name: 'notes', label: 'Additional instructions', type: 'textarea', full: true, optional: true, placeholder: 'Anything else we should know' }),
    field({ name: 'response_method', label: 'How should we respond?', type: 'radio', options: ['Phone call', 'WhatsApp', 'Email'], full: true }),
  ].join('\n');
  return `<div class="form-card" id="${anchor}">
  <h2 style="font-size:1.7rem">${title}</h2>
  ${intro ? `<p>${intro}</p>` : ''}
  <form data-lnk-form="booking" ${fixed ? `data-fixed-service="${service}"` : ''} novalidate>
    <div class="veh-summary" data-veh-summary hidden aria-live="polite"></div>
    <input type="hidden" name="preferred_model" value="">
    <div class="form-grid">
      ${fields.replaceAll('__ID__', fid)}
    </div>
    <div class="hp-field" aria-hidden="true"><label>Leave this empty<input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>
    <div class="form-foot">
      <small data-foot-default>Submitting this form sends a <strong>request</strong>, not a confirmed reservation. Our team will contact you to confirm availability, pricing and arrangements.</small>
      <small data-foot-hire hidden>After you submit, you'll see our account details. <strong>Pay by bank transfer</strong> to secure the car, and we email you once your payment is confirmed.</small>
      <button class="btn btn--navy" type="submit">Submit request ${icon.arrow}</button>
    </div>
    <div class="form-status" role="status" aria-live="polite"></div>
  </form>
  ${payData()}
</div>`;
}

function contactForm() {
  const fid = 'ct';
  return `<div class="form-card" id="enquiry">
  <h2 style="font-size:1.7rem">Send us a message</h2>
  <p>Tell us what you need and our team will respond using your contact details.</p>
  <form data-lnk-form="contact" novalidate>
    <div class="form-grid">
      ${[
        field({ name: 'full_name', label: 'Full name', req: 'all', attrs: 'autocomplete="name" maxlength="120"' }),
        field({ name: 'phone', label: 'Phone number', type: 'tel', req: 'all', attrs: 'autocomplete="tel" inputmode="tel" maxlength="20"' }),
        field({ name: 'email', label: 'Email address', type: 'email', req: 'all', attrs: 'autocomplete="email" maxlength="160"' }),
        field({ name: 'category', label: 'Enquiry category', type: 'select', req: 'all', options: ['Vehicle hiring', 'Freight trucking', 'Car detailing', 'Supply chain services', 'Existing booking', 'Partnership / corporate', 'Other'] }),
        field({ name: 'message', label: 'Message', type: 'textarea', req: 'all', full: true }),
      ].join('').replaceAll('__ID__', fid)}
    </div>
    <div class="hp-field" aria-hidden="true"><label>Leave this empty<input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>
    <div class="form-foot"><small>We use your details only to respond to this enquiry. See our <a href="/privacy-policy/">Privacy Policy</a>.</small><button class="btn btn--navy" type="submit">Send message ${icon.arrow}</button></div>
    <div class="form-status" role="status" aria-live="polite"></div>
  </form>
</div>`;
}

// ---------------------------------------------------------------- Pages
const pages = {};

// Cinematic scene reel on the home page: one scene after another, each with a camera move,
// a bold title that builds word by word and a service card that pops up.
const cinemaScenes = [
  { video: true, img: '/assets/img/hero-poster', alt: 'Black Range Rover SUV driving along a city road', title: 'Moving People.', sub: 'Vehicle hire across Ibadan and beyond', card: ['Vehicle Hiring', 'From ₦65,000 per trip', '/vehicle-hiring/'], move: 'push', pos: '50% 55%' },
  { clip: 'freight', img: '/assets/img/services/freight-highway', alt: 'Freight truck on an open highway', title: 'Distance is no limit.', sub: 'Freight trucking across Nigeria', card: ['Freight Trucking', 'Request a quote', '/freight-logistics/'], move: 'pan', pos: '50% 50%' },
  { clip: 'luxury', img: '/assets/img/services/luxury-bentley', alt: 'Bentley Bentayga luxury SUV on a highway at sunset', title: 'Arrive in style.', sub: 'Luxury vehicles for weddings and VIP movement', card: ['Luxury & Events', 'Bentley Bentayga', '/book/?service=vehicle-hiring&vehicle=bentley-bentayga'], move: 'pull', pos: '50% 60%' },
  { clip: 'detailing', img: '/assets/img/services/detailing-foam', alt: 'Car covered in foam during an exterior wash', title: 'Shine like new.', sub: 'Interior and exterior car detailing', card: ['Car Detailing', 'Book a wash', '/car-detailing/'], move: 'drift', pos: '50% 50%' },
  { clip: 'spacebus', img: '/assets/img/fleet/family', alt: 'White Toyota Sienna minivan on a coastal road', title: 'Room for everyone.', sub: 'Space Bus hire for families and groups', card: ['Space Bus', 'From ₦100,000 per trip', '/vehicle-hiring/#prices'], move: 'push', pos: '45% 55%' },
  { clip: 'supply', img: '/assets/img/services/supply-dock', alt: 'Goods being loaded at a warehouse dock', title: 'Delivered on time.', sub: 'Supply chain and goods movement', card: ['Supply Chain', 'Talk to our team', '/supply-chain/'], move: 'pan-r', pos: '50% 50%' },
];
function cinema() {
  const words = t => t.split(' ').map((w, i) => `<span class="w"><span style="--i:${i}">${esc(w)}</span></span>`).join(' ');
  return `<div class="cinema reveal" data-cinema aria-roledescription="carousel" aria-label="LNK Imperial Logistics services">
    <div class="cinema__bars" aria-hidden="true">${cinemaScenes.map((_, i) => `<button type="button" tabindex="-1" data-go="${i}"><i></i></button>`).join('')}</div>
    ${cinemaScenes.map((c, i) => `<div class="scene scene--${c.move}${i === 0 ? ' is-on' : ''}" data-scene="${i}"${c.video ? ' data-scene-video' : ''} style="--pos:${c.pos}" aria-hidden="${i === 0 ? 'false' : 'true'}">
      <div class="scene__media">${c.video
        ? `<div class="hero__fallback"><picture><source media="(max-width: 760px)" srcset="/assets/img/hero-poster-mobile.jpg"><img src="${c.img}.jpg" alt="${esc(c.alt)}" fetchpriority="high" width="1600" height="1067"></picture></div><video class="hero__video" muted loop playsinline preload="none" aria-hidden="true" tabindex="-1" disablepictureinpicture data-hero-video></video>`
        : c.clip
          ? `<video class="scene__clip" muted playsinline preload="none" poster="/assets/video/scenes/${c.clip}-poster.jpg" data-clip-src="/assets/video/scenes/${c.clip}.mp4" aria-label="${esc(c.alt)}" disablepictureinpicture></video>`
          : `<img src="${c.img}.jpg" srcset="${c.img}-640.jpg 640w, ${c.img}.jpg 1600w" sizes="(max-width: 760px) 100vw, 1200px" alt="${esc(c.alt)}" loading="${i < 2 ? 'eager' : 'lazy'}" decoding="async">`}</div>
      <div class="scene__text"><h2 class="scene__title">${words(c.title)}</h2><p class="scene__sub">${esc(c.sub)}</p></div>
      <a class="scene__card" href="${c.card[2]}" tabindex="${i === 0 ? 0 : -1}"><img src="${c.video ? '/assets/img/fleet/economy' : c.img}-640.jpg" alt="" loading="lazy"><span><strong>${esc(c.card[0])}</strong><small>${esc(c.card[1])}</small></span><b aria-hidden="true">→</b></a>
    </div>`).join('')}
    <button type="button" class="cinema__pause" data-cinema-pause aria-label="Pause the slideshow">Pause</button>
  </div>`;
}

// HOME --------------------------------------------------------------
pages['/'] = () => layout({
  path: '/', transparent: true,
  title: 'LNK Imperial Logistics Ltd | Vehicle Hiring, Freight and Logistics in Ibadan',
  description: 'Discover vehicle hiring, freight trucking, car detailing and supply chain services from LNK Imperial Logistics Ltd in Ibadan, Nigeria.',
  body: `
<section class="hero hero--stage" data-hero>
  <div class="container">
    <div class="hero__content">
      <span class="eyebrow">Premium mobility &amp; logistics · Ibadan</span>
      <h1>Moving People. Connecting Businesses. <em>Delivering Excellence.</em></h1>
      <p class="hero__lead">Dependable vehicle hiring, freight trucking, car detailing and supply chain solutions that keep people and businesses moving.</p>
      <div class="btn-row">
        <a class="btn" href="/book/?service=vehicle-hiring">Book a Vehicle ${icon.arrow}</a>
        <a class="btn btn--ghost" href="/services/">Explore Our Services</a>
      </div>
    </div>
    ${cinema()}
  </div>
</section>



<div class="ticker" aria-hidden="true"><div class="ticker__track">${[0, 1].map(() => ['Vehicle Hiring', 'Freight Trucking', 'Car Detailing', 'Supply Chain Services', 'Corporate Transport', 'Family & Group Travel', 'Goods Movement', 'Interior & Exterior Detailing'].map(t => `<span>${esc(t)}</span>`).join('')).join('')}</div></div>

<section class="section" id="intro">
  <div class="container split">
    <div class="reveal">
      <span class="eyebrow">01 — Who we are</span>
      <h2>More than transport. <em>A standard.</em></h2>
      ${cms('home.intro', 'LNK Imperial Logistics Ltd is an Ibadan-based company serving individuals, families and businesses that need reliable transport arrangements. From hiring the right vehicle to moving goods and keeping your car in top condition, we bring these services together under one responsive team.', 'p', 'lead')}
      <div class="btn-row"><a class="btn btn--ghost" href="/about/">Learn More About Us ${icon.arrow}</a></div>
    </div>
    <div class="reveal" data-delay="1">
      <div class="frame frame--square no-motion"><img src="/assets/img/services/brand-flyer.jpg" srcset="/assets/img/services/brand-flyer-640.jpg 640w, /assets/img/services/brand-flyer.jpg 1440w" sizes="(max-width: 980px) 100vw, 50vw" alt="LNK Imperial Logistics Ltd brand image: Your Mobility, Our Priority, showing an SUV, a saloon, a delivery truck and car detailing" loading="lazy" decoding="async" width="1440" height="1424">
      </div>
      ${illustrativeNote('Illustrative image.')}
    </div>
  </div>
</section>

<section class="section section--light">
  <div class="container">
    <div class="head-row reveal">
      <div class="section-head"><span class="eyebrow">02 — What we do</span><h2>Four ways we <em>move you.</em></h2></div>
      <span class="hint-text">Tap a panel to expand it.</span>
    </div>
    <div class="panels reveal" data-panels>
      ${services.map((s, i) => `<article class="panel${i === 0 ? ' is-active' : ''}">
        ${img(s.img, s.alt, { w: 1200, sizes: '(max-width: 760px) 100vw, 60vw' })}
        <button type="button" class="panel__hit" aria-label="Show ${s.short}" aria-expanded="${i === 0}"></button>
        <span class="panel__num">0${i + 1}</span>
        <span class="panel__label" aria-hidden="true">${s.short}</span>
        <div class="panel__body"><h3>${s.short}</h3>${cms(`home.card.${s.key}`, s.card)}<a class="btn btn--sm" href="/${s.slug}/">Learn more ${icon.arrow}<span class="sr-only"> about ${s.short}</span></a></div>
      </article>`).join('')}
    </div>
  </div>
</section>

<section class="section">
  <div class="container">
    <div class="section-head reveal"><span class="eyebrow">03 — Why choose us</span><h2>Why Choose <em>LNK Imperial?</em></h2><p class="lead">A practical, customer-first approach to every request.</p></div>
    <div class="grid-3">
      ${[
        ['users', 'Customer-focused service', 'We take time to understand each request and shape our arrangements around what you actually need.'],
        ['car', 'Convenient vehicle hiring', 'A clear request process for personal, family and corporate travel, with options discussed before anything is confirmed.'],
        ['sparkle', 'Professional vehicle care', 'Careful interior and exterior detailing that helps your vehicle look and feel its best.'],
        ['route', 'Coordinated logistics', 'Freight and goods-movement requests planned around your collection point, destination and timing.'],
        ['chat', 'Responsive enquiries', 'Reach us by phone, WhatsApp or online form, and choose how you would like us to respond.'],
        ['shield', 'Clear communication', 'Availability, pricing and terms are confirmed with you directly before any service goes ahead.'],
      ].map(([ic, t, d], i) => `<div class="feature reveal" data-delay="${i % 3}"><div class="feature__icon">${icon[ic]}</div><h3>${t}</h3><p>${d}</p></div>`).join('')}
    </div>
  </div>
</section>

<section class="section section--light">
  <div class="container">
    <div class="head-row reveal">
      <div class="section-head"><span class="eyebrow">04 — The garage</span><h2>Pick your <em>vehicle.</em></h2></div>
      <div class="btn-row"><button type="button" class="marquee-btn" data-marquee-prev aria-label="Previous vehicles">${icon.left}</button><button type="button" class="marquee-btn" data-marquee-next aria-label="Next vehicles">${icon.right}</button></div>
    </div>
  </div>
  ${vehicleMarquee()}
  <div class="container"><div class="btn-row" style="margin:34px 0 0;justify-content:center"><a class="btn btn--ghost" href="/fleet/">View Our Fleet ${icon.arrow}</a><a class="btn btn--ghost" href="/vehicle-hiring/#prices">See price list</a></div></div>
</section>

<section class="section">
  <div class="container process">
    <div class="reveal">
      <span class="eyebrow">05 — How it works</span>
      <h2>Booked in <em>four simple steps.</em></h2>
      <p class="lead">A straightforward process from your first enquiry to the agreed arrangement.</p>
      <div class="acc" data-phone-steps>
        ${[
          ['Explore the service', 'Browse our services and vehicle categories to find what fits your trip, your goods or your vehicle.'],
          ['Submit a request', 'Send a booking or enquiry form in a few minutes, call either of our lines, or message us on WhatsApp.'],
          ['Pay and get confirmed', 'For vehicle hire, pay by bank transfer using your booking reference. Once we confirm the payment, you get an email saying your car is booked.'],
          ['Proceed as agreed', 'Your service goes ahead according to the arrangement confirmed with you.'],
        ].map(([t, d], i) => `<details name="how"${i === 0 ? ' open' : ''}><summary><span class="n">0${i + 1}.</span>${t}</summary><div>${d}</div></details>`).join('')}
      </div>
      <div class="btn-row" style="margin-top:30px"><a class="btn" href="/book/">Start a Request ${icon.arrow}</a></div>
    </div>
    <div class="phone-stage reveal" data-delay="1">${phoneDemo()}</div>
  </div>
</section>

<section class="section section--light">
  <div class="container">
    <div class="head-row reveal">
      <div class="section-head"><span class="eyebrow">06 — Gallery</span><h2>A closer <em>look.</em></h2></div>
      <a class="btn btn--ghost" href="/gallery/">View Full Gallery ${icon.arrow}</a>
    </div>
    <div class="gallery-preview reveal" data-gallery>
      ${[gallery[0], gallery[4], gallery[3], gallery[1], gallery[5]].map(g => galleryButton(g, 900)).join('')}
    </div>
    ${illustrativeNote()}
  </div>
</section>

<section class="section" data-testimonials-section hidden>
  <div class="container">
    <div class="section-head"><span class="eyebrow">Client feedback</span><h2>What our <em>customers say.</em></h2></div>
    <div class="grid-3" data-testimonials></div>
  </div>
</section>

<section class="section">
  <div class="container faq">
    <div class="reveal">
      <span class="eyebrow">07 — FAQ</span>
      <h2>Questions, <em>answered.</em></h2>
      <p class="lead">Can’t find what you’re looking for? Our team is one message away.</p>
      <div class="btn-row"><a class="btn btn--whatsapp" href="${wa('general')}" target="_blank" rel="noopener" data-wa="general">${icon.whatsapp} Ask on WhatsApp</a></div>
    </div>
    <div class="acc acc--plain reveal" data-delay="1">
      ${[
        ['Is my booking confirmed once I submit the form?', 'You get a booking reference straight away. For vehicle hire, your car is booked once your bank transfer is confirmed, and we email you to say so. For freight, detailing and supply chain, our team contacts you to confirm pricing and arrangements.'],
        ['How do I find out the price?', 'Prices depend on the service, vehicle, dates, route or load. Send a request or message us and we will share a quote for your specific requirement.'],
        ['Can I hire a vehicle with a driver?', 'Tell us in your request whether you need a driver. We will confirm whether a driver can be arranged for your dates.'],
        ['Which areas do you cover for freight?', 'Coverage is confirmed per request. Share your collection point and destination and we will let you know what we can arrange.'],
        ['How do I pay?', `Vehicle hire is paid by bank transfer to ${company.bank.name}, account ${company.bank.number} (${company.bank.accountName}). Use your booking reference as the transfer description. The account details also show after you book. For other services, payment is arranged after we confirm your quote.`],
        ['Where are you located?', 'Block 3, Jeje Bus Stop, beside Total Gas Station, Ife-Ibadan Express Road, Alakia, Ibadan, Oyo State.'],
      ].map(([q, a], i) => `<details name="faq"${i === 0 ? ' open' : ''}><summary>${q}</summary><div>${a}</div></details>`).join('')}
    </div>
  </div>
</section>

${ctaBand({ title: 'Your journey is <em>one message away.</em>', text: 'Get in touch with LNK Imperial Logistics Ltd for vehicle hiring, logistics, transportation and vehicle care enquiries.' })}`,
});


// Animated phone mockup that plays the booking flow (pure HTML/CSS/JS, no video file)
function phoneDemo() {
  const svc = [['car', 'Vehicle Hiring', 'Cars, SUVs, buses'], ['truck', 'Freight Trucking', 'Goods & cargo'], ['sparkle', 'Car Detailing', 'Interior & exterior'], ['boxes', 'Supply Chain', 'Business logistics']];
  return `<div class="phone" data-phone-demo aria-label="Animated example of booking a service on a phone" role="img">
  <div class="phone__frame">
    <div class="phone__notch"></div>
    <div class="phone__screen">
      <div class="app-bar"><img src="/assets/img/lnk-logo-160.png" alt="" width="26" height="30"><span>LNK <i>Imperial</i></span><b class="app-step" data-phone-label>Step 1 of 4</b></div>
      <div class="app-views">
        <section class="app-view is-on" data-view="0">
          <p class="app-kicker">Book a service</p>
          <h4 class="app-title">What do you need today?</h4>
          <div class="app-tiles">${svc.map(([ic, t, d], i) => `<div class="app-tile${i === 0 ? ' tap-target' : ''}">${icon[ic]}<strong>${t}</strong><small>${d}</small></div>`).join('')}</div>
        </section>
        <section class="app-view" data-view="1">
          <p class="app-kicker">Vehicle Hiring</p>
          <h4 class="app-title">Your request</h4>
          <div class="app-field"><label>Full name</label><div class="app-input" data-type="Folake A."></div></div>
          <div class="app-field"><label>Phone number</label><div class="app-input" data-type="0803 000 0000"></div></div>
          <div class="app-field"><label>Vehicle category</label><div class="app-input app-select" data-type="SUV"></div></div>
          <div class="app-row"><div class="app-field"><label>Pickup date</label><div class="app-input" data-type="15 Dec"></div></div><div class="app-field"><label>Return date</label><div class="app-input" data-type="18 Dec"></div></div></div>
          <div class="app-btn tap-target">Submit request →</div>
        </section>
        <section class="app-view" data-view="2">
          <div class="app-tick">${icon.check}</div>
          <h4 class="app-title center">Request received</h4>
          <p class="app-muted center">Your booking reference</p>
          <div class="app-ref">LNK-261215-7KQ2M</div>
          <p class="app-muted center">Our team will confirm availability and pricing with you.</p>
          <div class="app-btn wa tap-target">${icon.whatsapp} Follow up on WhatsApp</div>
        </section>
        <section class="app-view app-chat" data-view="3">
          <div class="chat-head">${icon.whatsapp}<div><strong>LNK Imperial Logistics</strong><small>WhatsApp</small></div></div>
          <div class="bubble me">Hello, my booking reference is LNK-261215-7KQ2M (SUV, 15–18 Dec).</div>
          <div class="bubble them">Thank you! Your SUV request has been reviewed. Here are the details and next steps for 15–18 Dec.</div>
          <div class="app-status"><span class="dot"></span><div><strong>Confirmed</strong><small>Proceed as agreed</small></div></div>
        </section>
      </div>
      <div class="tap-dot" aria-hidden="true"></div>
    </div>
  </div>
  <p class="phone__cap">Sample screens showing how a booking request works.</p>
</div>`;
}

// One photo, or a slideshow of the models in a class (each slide labelled with its model name)
function fleetImgs(f, clone) {
  const img = (src, alt, on, cls = '') => `<img${cls ? ` class="${cls}${on ? ' is-on' : ''}"` : ''} src="${src}.jpg" srcset="${src}-640.jpg 640w, ${src}.jpg 1600w" sizes="(max-width: 640px) 90vw, 400px" alt="${clone ? '' : esc(alt)}" loading="lazy" decoding="async" width="1600" height="1050">`;
  if (!f.slides) return img(f.local, f.alt, true);
  const all = [[f.local, f.label || f.name], ...f.slides];
  return all.map(([src, label], i) => img(src, `${label}, example of the ${f.type} class`, i === 0, 'slide')).join('')
    + `<span class="model-chip" aria-hidden="true" data-slide-label>${esc(all[0][1])}</span><span class="slide-dots" aria-hidden="true">${all.map((_, i) => `<i${i === 0 ? ' class="on"' : ''}></i>`).join('')}</span>`;
}
// Models per vehicle class, for the model picker and the booking form's "your vehicle" card
const vehicleData = () => JSON.stringify(Object.fromEntries(fleet.map(f => [f.slug, {
  name: f.name, type: f.type, price: f.price || '', models: f.slides ? [[f.local, f.label || f.name], ...f.slides] : [[f.local, f.name]],
}]))).replace(/</g, '\\u003c');
function fleetCard(f, i = 0, clone = false) {
  const tab = clone ? ' tabindex="-1"' : '';
  return `<article class="fleet-card${clone ? '' : ' reveal'}" ${clone ? 'aria-hidden="true"' : `data-delay="${i % 3}"`} data-fleet-item data-filter="${f.filter}" data-name="${esc(f.name.toLowerCase())} ${esc(f.type.toLowerCase())} ${esc(f.blurb.toLowerCase())}">
  <div class="fleet-card__img"${f.slides ? ' data-slides' : ''} data-pick="${f.slug}" role="button" tabindex="${clone ? -1 : 0}" aria-label="See ${esc(f.name)} models and photos">${fleetImgs(f, clone)}<span class="tag">${f.type}</span>${f.slides ? `<span class="see-models" aria-hidden="true">See all ${f.slides.length + 1} models</span>` : ''}</div>
  <div class="fleet-card__body">
    <h3>${f.name}</h3>
    <p>${f.blurb}</p>
    <ul class="specs">${f.specs.map(s => `<li>${s}</li>`).join('')}</ul>
    <div class="fleet-card__foot"><span class="price">${f.price ? `${f.price}${f.priceNote ? `<small class="price-note">${esc(f.priceNote)}</small>` : ''}${f.priceLink ? ` <a class="price-link" href="/vehicle-hiring/#prices"${tab}>See prices</a>` : ''}` : 'Price on request'}</span><a class="btn btn--sm" href="/book/?service=vehicle-hiring&amp;vehicle=${f.slug}"${tab}>Book this vehicle</a></div>
  </div>
</article>`;
}

// Vehicle hiring price list: one tab per vehicle class
const naira = n => `₦${Number(n).toLocaleString('en-NG')}`;
const priceRange = (lo, hi) => (!hi || Number(hi) === Number(lo)) ? naira(lo) : `${naira(lo)} – ${naira(hi)}`;
function priceRows(c) {
  return c.routes.map(([route, dest, lo, hi]) => `<li><span class="route">${esc(route)}</span><span class="amt">${priceRange(lo, hi)}</span><a class="btn btn--sm" href="/book/?service=vehicle-hiring&amp;vehicle=${c.slug}&amp;from=Ibadan&amp;dest=${encodeURIComponent(dest)}" aria-label="Book ${esc(c.cls)}: ${esc(route)}">Book</a></li>`).join('')
    + (c.hourly ? `<li class="is-hourly"><span class="route">Within Ibadan, by the hour</span><span class="amt">${naira(c.hourly)} <small>/ hour</small></span><a class="btn btn--sm" href="/book/?service=vehicle-hiring&amp;vehicle=${c.slug}&amp;from=Ibadan&amp;dest=Hourly" aria-label="Book ${esc(c.cls)} by the hour within Ibadan">Book</a></li>` : '');
}
function priceList() {
  return `<section class="section" id="prices">
  <div class="container">
    <div class="head-row reveal">
      <div class="section-head"><span class="eyebrow">Price list</span><h2>Vehicle hiring <em>prices.</em></h2>
        <p class="lead">Departing Ibadan, in Naira. Sedan prices are exact, per day; the booking form works out your total. For other classes our team confirms the exact price when you book.</p></div>
      <a class="btn btn--whatsapp" href="${wa('hiring')}" target="_blank" rel="noopener" data-wa="hiring">${icon.whatsapp} Ask on WhatsApp</a>
    </div>
    <div class="price-tabs reveal" data-price-tabs>
      <div class="tablist" role="tablist" aria-label="Vehicle class">
        ${priceClasses.map((c, i) => `<button type="button" role="tab" id="pt-${c.slug}" aria-controls="pp-${c.slug}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}"><strong>${esc(c.cls)}</strong><small>from ${naira(c.routes[0][2])}</small></button>`).join('')}
      </div>
      ${priceClasses.map((c, i) => `<div class="price-panel" role="tabpanel" id="pp-${c.slug}" aria-labelledby="pt-${c.slug}"${i === 0 ? '' : ' hidden'}>
        <div class="price-panel__info">
          <h3>${esc(c.cls)}</h3>
          <p>${esc(c.note)}.</p>
          <ul class="model-chips" aria-label="${esc(c.cls)} models">${c.models.map(m => `<li>${esc(m)}</li>`).join('')}<li>and similar</li></ul>
          <a class="btn" href="/book/?service=vehicle-hiring&amp;vehicle=${c.slug}&amp;from=Ibadan" style="margin-top:20px">Book a ${esc(c.cls)} ${icon.arrow}</a>
        </div>
        <div class="price-card">
          <div class="price-card__head"><span>Route</span><span>${esc(c.cls)} · ${esc(c.unit || 'per trip')}</span></div>
          <ul class="price-rows" data-price-table data-class="${esc(c.cls)}" data-slug="${c.slug}">${priceRows(c)}</ul>
          <p class="price-card__foot">${esc(c.cls)} · departing Ibadan · ${c.unit === 'per day' ? 'price per day; a trip over several days is charged per day' : 'prices per trip, final price confirmed when you book'}</p>
        </div>
      </div>`).join('')}
    </div>
  </div>
</section>`;
}

// Self-moving vehicle carousel (auto-scrolls, pauses on hover/touch, swipeable)
function vehicleMarquee() {
  return `<div class="marquee reveal" data-marquee aria-label="Our vehicles" role="region">
  <div class="marquee__track" data-marquee-track>${fleet.map((f, i) => fleetCard(f, i)).join('')}${fleet.map((f, i) => fleetCard(f, i, true)).join('')}</div>
</div>
<p class="fine-print" style="text-align:center">Photos show example models in each class. Your exact vehicle is confirmed when you book.</p>`;
}

function galleryButton(g, w = 1000) {
  return `<button type="button" class="gallery-item reveal" data-gallery-item data-cat="${g.cat}" data-full="${px(g.id, 1800)}" data-caption="${esc(g.alt)}">
  <img src="${px(g.id, w)}" alt="${esc(g.alt)}" loading="lazy" decoding="async" width="${g.w}" height="${g.h}"><span class="cap">${esc(g.alt)}</span></button>`;
}

// ABOUT --------------------------------------------------------------
pages['/about/'] = () => layout({
  path: '/about/',
  title: 'About Us | LNK Imperial Logistics Ltd, Ibadan',
  description: 'Learn about LNK Imperial Logistics Ltd — an Ibadan company providing vehicle hiring, freight transportation, car detailing and supply chain services.',
  body: `${pageHero({ eyebrow: 'About Us', title: 'Moving People and Supporting Businesses <em>with Confidence.</em>', text: 'LNK Imperial Logistics Ltd provides vehicle hiring, freight transportation, vehicle detailing and supply chain services designed to support individuals and businesses with their mobility and logistics needs.', imgId: media.about, alt: 'Luxury cars driving through a city tunnel', crumbs: [[null, 'About Us']] })}

<section class="section">
  <div class="container split">
    <div class="reveal">
      <span class="eyebrow">Who we are</span>
      <h2>An Ibadan company built <em>around movement.</em></h2>
      ${cms('about.who.1', 'LNK Imperial Logistics Ltd is based along the Ife-Ibadan Express Road in Alakia, Ibadan. We bring together four closely related services — vehicle hiring, freight trucking, car detailing and supply chain support — so customers can deal with one team for many of their transport and vehicle needs.')}
      ${cms('about.who.2', 'We serve private individuals, families, event organisers, small businesses and corporate organisations. Whether you need a vehicle for a few days, a truck for a consignment of goods, or a thorough clean for your own car, we start by listening to what you need.')}
    </div>
    <div class="reveal" data-delay="1"><div class="frame frame--tall">${img(media.hiring2, 'Two luxury SUVs parked in an urban setting', { sizes: '(max-width: 980px) 100vw, 50vw' })}</div>${illustrativeNote('Illustrative image.')}</div>
  </div>
</section>

<section class="section section--light">
  <div class="container">
    <div class="section-head reveal"><span class="eyebrow">What we do</span><h2>Four business areas, <em>one point of contact.</em></h2></div>
    <div class="grid-2">
      ${services.map((s, i) => `<a class="offer reveal" data-delay="${i % 2}" href="/${s.slug}/" style="align-items:center">
        <div class="offer__icon">${icon[s.icon]}</div>
        <div style="flex:1"><h3>${s.short}</h3><p>${s.card}</p></div>${icon.arrow.replace('<svg', '<svg style="width:20px;height:20px;color:#B8932A;flex:0 0 20px"')}</a>`).join('')}
    </div>
  </div>
</section>

<section class="section">
  <div class="container split split--rev">
    <div class="reveal">
      <span class="eyebrow">Our approach</span>
      <h2>Listen first. Coordinate carefully. <em>Keep you informed.</em></h2>
      ${cms('about.approach', 'Every request is different, so we do not treat customers as a booking number. We review your requirements, confirm what is available, agree the details with you, and keep communication open until the job is complete.')}
      <ul class="checklist">
        <li>We confirm availability, pricing and terms with you before a service goes ahead.</li>
        <li>We coordinate pickup, collection and delivery details around your schedule where possible.</li>
        <li>We respond through the channel you prefer — phone call, WhatsApp or email.</li>
      </ul>
    </div>
    <div class="reveal" data-delay="1"><div class="frame">${img(media.freight3, 'White curtain-sider truck on a highway', { sizes: '(max-width: 980px) 100vw, 50vw' })}</div>${illustrativeNote('Illustrative image.')}</div>
  </div>
</section>

<section class="section section--navy">
  <div class="container split">
    <div class="reveal">
      <span class="eyebrow">Our commitment</span>
      <h2>Responsible service, <em>honest communication.</em></h2>
      ${cms('about.commitment', 'We are committed to handling every request responsibly: treating your vehicle, goods and time with care, communicating clearly about what we can and cannot do, and working to make each customer’s experience a good one. Where something changes, we tell you.', 'p', 'lead')}
    </div>
    <div class="grid-2 reveal" data-delay="1">
      ${[['shield', 'Care', 'Respect for your vehicle, your goods and your schedule.'], ['chat', 'Clarity', 'Straightforward information before you commit.'], ['handshake', 'Courtesy', 'Professional, respectful dealings at every stage.'], ['clipboard', 'Follow-through', 'Doing what has been agreed with you.']].map(([ic, t, d]) => `<div class="feature"><div class="feature__icon">${icon[ic]}</div><h3>${t}</h3><p>${d}</p></div>`).join('')}
    </div>
  </div>
</section>

<section class="section">
  <div class="container">
    <div class="section-head center reveal"><span class="eyebrow">Why work with us</span><h2>Practical value for <em>people and businesses.</em></h2></div>
    <div class="grid-3">
      ${[
        ['building', 'One team, several services', 'Arrange transport, goods movement and vehicle care with one company instead of several.'],
        ['pin', 'Accessible Ibadan location', 'Find us at Jeje Bus Stop, beside Total Gas Station on the Ife-Ibadan Express Road, Alakia.'],
        ['calendar', 'Flexible arrangements', 'Short or long hire periods, one-off freight movements or recurring business requirements — tell us what you need.'],
      ].map(([ic, t, d], i) => `<div class="feature reveal" data-delay="${i}"><div class="feature__icon">${icon[ic]}</div><h3>${t}</h3><p>${d}</p></div>`).join('')}
    </div>
  </div>
</section>
${ctaBand({ title: 'Let’s talk about what you need moved.', text: 'Speak with our team about vehicle hiring, freight, detailing or supply chain support.' })}`,
});

// SERVICES OVERVIEW ---------------------------------------------------
const serviceDetail = {
  freight: { list: ['Freight transportation enquiries', 'Goods and cargo movement', 'Collection and delivery arrangements', 'Trucking requirements for one-off or repeat loads', 'Business logistics requests'], long: 'Our freight trucking service helps businesses and individuals arrange the movement of goods by road. Tell us what you are moving, where it needs to be collected and where it is going, and we will advise on suitable arrangements, availability and cost.' },
  hiring: { list: ['Personal vehicle hiring enquiries', 'Business and corporate vehicle requirements', 'Family and group transportation', 'Short-term and long-term hiring enquiries', 'Driver arrangements, where available'], long: 'Whether you need a comfortable car for a few days, an executive vehicle for business, or a people-carrier for a family trip, our vehicle hiring service helps you find a suitable option. Requests are reviewed and confirmed by our team.' },
  detailing: { list: ['Interior vehicle cleaning', 'Exterior cleaning', 'Full vehicle detailing', 'Vehicle presentation and maintenance cleaning'], long: 'Our car detailing service brings back the look and feel of your vehicle. From a careful interior clean to a full detail inside and out, we help keep your car presentable, comfortable and well cared for.' },
  supply: { list: ['Business logistics requirements', 'Transportation coordination', 'Goods movement', 'Supply chain support', 'Corporate service enquiries'], long: 'For businesses with ongoing transport needs, our supply chain service focuses on coordinating the movement of goods between the points that matter to you. We discuss your requirements and agree an approach that suits your operations.' },
};

pages['/services/'] = () => layout({
  path: '/services/',
  title: 'Our Services | Vehicle Hiring, Freight, Car Detailing & Supply Chain | LNK Imperial',
  description: 'Explore LNK Imperial Logistics Ltd services in Ibadan: freight trucking, vehicle hiring, car detailing and supply chain support. Request a service online.',
  body: `${pageHero({ eyebrow: 'Our Services', title: 'Transport, logistics and vehicle care — <em>handled properly.</em>', text: 'Four connected services for individuals, families and businesses. Explore each one, then send an enquiry in a few minutes.', imgId: media.services, alt: 'Two luxury SUVs parked side by side', crumbs: [[null, 'Services']] })}
<section class="section" style="padding-top:clamp(30px,4vw,60px)">
  <div class="container">
    ${services.map((s, i) => `<div class="service-block">
      <div class="service-block__img reveal">${img(s.img, s.alt, { sizes: '(max-width: 900px) 100vw, 45vw' })}${illustrativeNote('Illustrative image.')}</div>
      <div class="reveal" data-delay="1">
        <span class="service-block__num">0${i + 1}</span>
        <h2>${s.short}</h2>
        ${cms(`services.${s.key}`, serviceDetail[s.key].long, 'p', 'lead')}
        <ul class="checklist two-col">${serviceDetail[s.key].list.map(l => `<li>${l}</li>`).join('')}</ul>
        <div class="btn-row"><a class="btn btn--navy" href="/${s.slug}/#enquiry">Make an enquiry ${icon.arrow}</a><a class="btn btn--outline" href="/${s.slug}/">Service details</a></div>
      </div>
    </div>`).join('')}
  </div>
</section>
${ctaBand({ title: 'Not sure which service you need?', text: 'Describe your requirement and our team will point you in the right direction.', primary: ['/book/', 'Request a Service'], secondary: ['/contact/', 'Contact Our Team'] })}`,
});

// SERVICE PAGES -------------------------------------------------------
pages['/freight-logistics/'] = () => layout({
  path: '/freight-logistics/',
  title: 'Freight Trucking & Logistics in Ibadan | LNK Imperial Logistics Ltd',
  description: 'Request freight trucking and goods transportation from LNK Imperial Logistics Ltd, Ibadan. Share your collection point, destination and goods for a quote.',
  body: `${pageHero({ eyebrow: 'Freight and Logistics', title: 'Road freight arranged around your goods, <em>route and timing.</em>', text: 'Tell us what needs to move and where. We review each request and come back to you with suitable arrangements and pricing.', imgId: media.freight, alt: 'White articulated truck on a highway at sunset', crumbs: [['/services/', 'Services'], [null, 'Freight and Logistics']] })}
<section class="section">
  <div class="container split" style="align-items:start">
    <div class="reveal">
      <span class="eyebrow">The service</span>
      <h2>Freight trucking for <em>businesses and individuals.</em></h2>
      ${cms('freight.intro.1', 'Moving goods by road involves more than a truck. It means understanding the load, agreeing collection and delivery details, and planning around access and timing. Our freight service starts with these details so the arrangement we propose is realistic for your consignment.')}
      ${cms('freight.intro.2', 'We handle freight enquiries from traders, distributors, manufacturers, contractors and individuals relocating goods. Coverage areas, suitable vehicle sizes and timelines are confirmed per request — we will tell you clearly what we can arrange.')}
      <div class="offer-list" style="margin-top:30px">
        ${[['boxes', 'Goods and cargo movement', 'General goods, stock and materials moved by road.'], ['route', 'Collection and delivery', 'Pickup and drop-off points agreed in advance.'], ['truck', 'Trucking requirements', 'Vehicle type matched to your load where available.'], ['building', 'Business logistics', 'Repeat or scheduled movements for businesses.']].map(([ic, t, d]) => `<div class="offer"><div class="offer__icon">${icon[ic]}</div><div><h3>${t}</h3><p>${d}</p></div></div>`).join('')}
      </div>
    </div>
    ${sideContact('freight', 'freight')}
  </div>
</section>
<section class="section section--navy">
  <div class="container">
    <div class="section-head reveal"><span class="eyebrow">Enquiry process</span><h2>From enquiry <em>to delivery.</em></h2></div>
    <div class="steps">${[['Share the details', 'Collection point, destination, goods and your preferred date.'], ['We review', 'We assess the load and check what can be arranged.'], ['Quote and confirmation', 'We contact you with pricing and arrangement details.'], ['Movement', 'Your goods move according to the agreed plan.']].map(([t, d], i) => `<div class="step reveal" data-delay="${i}"><div class="step__num">0${i + 1}</div><h3>${t}</h3><p>${d}</p></div>`).join('')}</div>
  </div>
</section>
<section class="section section--light">
  <div class="container split" style="align-items:start">
    <div class="reveal">
      <span class="eyebrow">Logistics enquiry</span>
      <h2>Request a <em>freight quote.</em></h2>
      <p class="lead">The more detail you share about your goods, the more accurately we can advise.</p>
      <div class="notice">${icon.info}<span>Coverage, vehicle capacity and delivery timelines depend on each consignment and are confirmed by our team before any movement is agreed.</span></div>
      <div style="margin-top:30px">${img(media.freight4, 'White curtain-sider truck on a highway', { sizes: '(max-width: 980px) 100vw, 45vw' }).replace('<img', '<img style="border-radius:14px;aspect-ratio:4/3;object-fit:cover"')}${illustrativeNote('Illustrative image.')}</div>
    </div>
    <div class="reveal" data-delay="1">${bookingForm({ service: 'freight-logistics', title: 'Freight enquiry', intro: 'Fields marked * are required.' })}</div>
  </div>
</section>`,
});

pages['/vehicle-hiring/'] = () => layout({
  path: '/vehicle-hiring/',
  title: 'Vehicle Hiring in Ibadan | Cars, SUVs & Group Transport | LNK Imperial Logistics',
  description: 'Hire cars, executive sedans, SUVs, luxury and family vehicles from LNK Imperial Logistics Ltd, Ibadan. Send a vehicle request and we will confirm availability.',
  body: `${pageHero({ eyebrow: 'Vehicle Hiring', title: 'The right vehicle for business, family and <em>special occasions.</em>', text: 'Choose a vehicle category, tell us your dates, and our team will confirm availability and pricing with you.', imgId: media.hiring, alt: 'Black luxury saloon car on a city road at night', crumbs: [['/services/', 'Services'], [null, 'Vehicle Hiring']] })}
<section class="section">
  <div class="container split" style="align-items:start">
    <div class="reveal">
      <span class="eyebrow">Hiring information</span>
      <h2>Comfortable, <em>well-matched</em> vehicle hire.</h2>
      ${cms('hiring.intro.1', 'Our vehicle hiring service covers personal trips, business travel, family outings, events and group transport. We help you choose a category that suits the number of passengers, the journey and the occasion.')}
      ${cms('hiring.intro.2', 'Hire can be arranged for short or longer periods. If you need a driver, let us know in your request and we will confirm whether one can be provided for your dates.')}
      <ul class="checklist two-col">${serviceDetail.hiring.list.map(l => `<li>${l}</li>`).join('')}</ul>
    </div>
    ${sideContact('hiring', 'vehicle hire')}
  </div>
</section>
<section class="section section--light">
  <div class="container">
    <div class="head-row reveal"><div class="section-head"><span class="eyebrow">Our vehicles</span><h2>Select a vehicle <em>to request.</em></h2></div><div class="btn-row"><button type="button" class="marquee-btn" data-marquee-prev aria-label="Previous vehicles">${icon.left}</button><button type="button" class="marquee-btn" data-marquee-next aria-label="Next vehicles">${icon.right}</button><a class="btn btn--outline" href="/fleet/">Full fleet ${icon.arrow}</a></div></div>
  </div>
  ${vehicleMarquee()}
</section>
${priceList()}
<section class="section section--light">
  <div class="container">
    <div class="section-head center reveal"><span class="eyebrow">Booking instructions</span><h2>How to request <em>a vehicle.</em></h2></div>
    <div class="grid-4">${[['car', 'Choose a category', 'Pick the type of vehicle that suits your trip.'], ['calendar', 'Set your dates', 'Add your pickup date and return date.'], ['seat', 'Tell us the details', 'Passengers, pickup location, destination and driver needs.'], ['phone', 'We confirm', 'Our team contacts you with availability, pricing and next steps.']].map(([ic, t, d], i) => `<div class="feature reveal" data-delay="${i}"><div class="feature__icon">${icon[ic]}</div><h3>${t}</h3><p>${d}</p></div>`).join('')}</div>
  </div>
</section>
<section class="section">
  <div class="container" style="max-width:900px">${bookingForm({ service: 'vehicle-hiring', title: 'Vehicle request form', intro: 'Book your car, pay by bank transfer, and we email you as soon as your payment is confirmed. Fields marked * are required.' })}</div>
</section>`,
});

pages['/car-detailing/'] = () => layout({
  path: '/car-detailing/',
  title: 'Car Detailing in Ibadan | Interior & Exterior Cleaning | LNK Imperial Logistics',
  description: 'Book interior cleaning, exterior cleaning and full car detailing with LNK Imperial Logistics Ltd in Alakia, Ibadan. Send an appointment request online.',
  body: `${pageHero({ eyebrow: 'Car Detailing', title: 'Detailing that brings your vehicle <em>back to its best.</em>', text: 'Interior, exterior and full detailing for private and business vehicles. Book an appointment request and we will confirm a time.', imgId: media.detailing, alt: 'Black sports car covered in cleaning foam in a detailing studio', crumbs: [['/services/', 'Services'], [null, 'Car Detailing']] })}
<section class="section">
  <div class="container split">
    <div class="reveal">
      <span class="eyebrow">The service</span>
      <h2>Careful cleaning, <em>inside and out.</em></h2>
      ${cms('detailing.intro', 'A clean vehicle is more pleasant to drive, makes a better impression and is easier to look after. Our detailing service goes beyond a quick wash, giving attention to the surfaces, corners and finishes that everyday cleaning misses.')}
      ${cms('detailing.intro.2', 'Tell us about your vehicle and the kind of clean you want, and we will recommend a suitable service and confirm the price before we begin.')}
    </div>
    <div class="reveal" data-delay="1"><div class="frame">${img(media.detailing2, 'Two detailers cleaning and polishing a white luxury car', { sizes: '(max-width: 980px) 100vw, 50vw' })}</div>${illustrativeNote('Illustrative image.')}</div>
  </div>
</section>
<section class="section section--light">
  <div class="container">
    <div class="section-head reveal"><span class="eyebrow">Service categories</span><h2>Choose the <em>level of care.</em></h2></div>
    <div class="grid-4">
      ${[[media.detailing3, 'Interior cleaning', 'Seats, carpets, mats, dashboard, panels and glass cleaned for a fresher cabin.', 'Gloved hand cleaning a leather car interior with a brush'], [media.detailing6, 'Exterior cleaning', 'Body, wheels, tyres and windows washed and dried with care.', 'Detailer pressure-washing a foam-covered black SUV'], [media.detailing, 'Full vehicle detailing', 'A thorough inside-and-out detail for a complete refresh.', 'Sports car covered in cleaning foam'], [media.detailing5, 'Presentation & maintenance', 'Regular upkeep cleans and pre-event presentation for your vehicle.', 'Black luxury SUV being pressure-washed in a detailing bay']].map(([id, t, d, a], i) => `<article class="fleet-card reveal" data-delay="${i}"><div class="fleet-card__img">${img(id, a, { w: 800, sizes: '(max-width:640px) 100vw, 25vw' })}</div><div class="fleet-card__body"><h3>${t}</h3><p>${d}</p></div></article>`).join('')}
    </div>
    ${illustrativeNote('Illustrative images.')}
  </div>
</section>
<section class="section">
  <div class="container split" style="align-items:start">
    <div class="reveal">
      <span class="eyebrow">Appointment enquiry</span>
      <h2>Book a detailing <em>appointment.</em></h2>
      <p class="lead">Choose your service, add your preferred date and time, and we will confirm the appointment and price.</p>
      <ul class="checklist"><li>Prices depend on vehicle size, condition and service level.</li><li>Your appointment is confirmed by our team after you submit a request.</li><li>Prefer to talk? Call or WhatsApp us using the details on this page.</li></ul>
      <div class="btn-row"><a class="btn btn--whatsapp" href="${wa('detailing')}" target="_blank" rel="noopener" data-wa="detailing">${icon.whatsapp} WhatsApp us</a><a class="btn btn--outline" href="tel:${company.phones[0].intl}" data-setting-tel="phone_primary">${icon.phone} Call ${company.phones[0].display}</a></div>
    </div>
    <div class="reveal" data-delay="1">${bookingForm({ service: 'car-detailing', title: 'Detailing appointment request' })}</div>
  </div>
</section>`,
});

pages['/supply-chain/'] = () => layout({
  path: '/supply-chain/',
  title: 'Supply Chain & Business Logistics Support | LNK Imperial Logistics Ltd',
  description: 'Corporate supply chain support from LNK Imperial Logistics Ltd, Ibadan: transportation coordination, goods movement and business logistics enquiries.',
  body: `${pageHero({ eyebrow: 'Supply Chain', title: 'Coordinated goods movement for <em>growing businesses.</em>', text: 'Support for organisations that need dependable transport coordination as part of their operations.', imgId: media.supply, alt: 'Forklift loading pallets into trucks at a distribution centre', crumbs: [['/services/', 'Services'], [null, 'Supply Chain']] })}
<section class="section">
  <div class="container split">
    <div class="reveal"><div class="frame">${img(media.supply3, 'Trucks and palletised goods at a warehouse loading dock', { sizes: '(max-width: 980px) 100vw, 50vw' })}</div>${illustrativeNote('Illustrative image.')}</div>
    <div class="reveal" data-delay="1">
      <span class="eyebrow">The service</span>
      <h2>Logistics support built around <em>your operations.</em></h2>
      ${cms('supply.intro.1', 'Businesses often need goods moved regularly between suppliers, stores, sites and customers. Our supply chain service focuses on the transport side of that chain — helping you coordinate when, where and how goods move by road.')}
      ${cms('supply.intro.2', 'We start with a conversation about your current process, volumes and locations, then agree an approach and terms that suit your business. Every arrangement is discussed and confirmed directly with you.')}
    </div>
  </div>
</section>
<section class="section section--navy">
  <div class="container">
    <div class="section-head reveal"><span class="eyebrow">Enquiry categories</span><h2>Where we can <em>support you.</em></h2></div>
    <div class="grid-3">${[['building', 'Business logistics requirements', 'Discuss the transport needs of your business operations.'], ['route', 'Transportation coordination', 'Planning road movements between your key locations.'], ['boxes', 'Goods movement', 'Moving stock, materials and products by road.'], ['handshake', 'Supply chain support', 'Transport support that fits into your wider supply chain.'], ['clipboard', 'Corporate service enquiries', 'Ongoing or contract-based service discussions.'], ['chat', 'Something else?', 'Describe your requirement and we will advise.']].map(([ic, t, d], i) => `<div class="feature reveal" data-delay="${i % 3}"><div class="feature__icon">${icon[ic]}</div><h3>${t}</h3><p>${d}</p></div>`).join('')}</div>
  </div>
</section>
<section class="section section--light">
  <div class="container split" style="align-items:start">
    <div class="reveal">
      <span class="eyebrow">Corporate enquiry</span>
      <h2>Start a business <em>conversation.</em></h2>
      <p class="lead">Share an outline of your requirement. A member of our team will follow up to understand your needs in more detail.</p>
      <div class="btn-row"><a class="btn btn--whatsapp" href="${wa('supply')}" target="_blank" rel="noopener" data-wa="supply">${icon.whatsapp} Discuss on WhatsApp</a><a class="btn btn--outline" href="tel:${company.phones[0].intl}" data-setting-tel="phone_primary">${icon.phone} Call ${company.phones[0].display}</a></div>
      <div style="margin-top:24px">${img(media.supply2, 'White curtain-sider truck on a highway', { sizes: '(max-width: 980px) 100vw, 45vw' }).replace('<img', '<img style="border-radius:14px;aspect-ratio:4/3;object-fit:cover"')}${illustrativeNote('Illustrative image.')}</div>
    </div>
    <div class="reveal" data-delay="1">${bookingForm({ service: 'supply-chain', title: 'Corporate enquiry form' })}</div>
  </div>
</section>`,
});

// FLEET ---------------------------------------------------------------
pages['/fleet/'] = () => layout({
  path: '/fleet/',
  title: 'Our Fleet | Vehicle Categories for Hire in Ibadan | LNK Imperial Logistics',
  description: 'Browse vehicle categories available to request from LNK Imperial Logistics Ltd: economy cars, executive sedans, SUVs, luxury, family and commercial vehicles.',
  body: `${pageHero({ eyebrow: 'Our Fleet', title: 'Vehicle categories for <em>every kind of journey.</em>', text: 'Browse by category, then request a vehicle. Our team confirms specific vehicles, availability and pricing with you.', imgId: media.fleetHero, alt: 'Dark luxury SUV driving on a highway at sunset', crumbs: [[null, 'Our Fleet']] })}
<section class="section">
  <div class="container">
    
    <div class="filters">
      <div class="chips" role="group" aria-label="Filter vehicle categories">
        ${[['all', 'All'], ['cars', 'Saloon cars'], ['suv', 'SUVs'], ['luxury', 'Luxury'], ['family', 'Family'], ['commercial', 'Commercial']].map(([v, l], i) => `<button type="button" class="chip" data-fleet-filter="${v}" aria-pressed="${i === 0}">${l}</button>`).join('')}
      </div>
      <label class="search">${icon.search}<span class="sr-only">Search vehicles</span><input type="search" placeholder="Search vehicles…" data-fleet-search></label>
    </div>
    <div class="grid-3" data-fleet-grid>${fleet.map((f, i) => fleetCard(f, i)).join('')}</div>
    <p class="fine-print">Photos show example models in each class. The exact model, year and colour depend on availability, and our team confirms your vehicle when you book.</p>
    <p class="empty-state" data-fleet-empty>No vehicles match your search. <a href="/contact/" style="text-decoration:underline">Ask our team</a> about your requirement.</p>
  </div>
</section>
${ctaBand({ title: 'Need help choosing a vehicle?', text: 'Tell us your passengers, trip and dates — we will recommend a suitable category.', primary: ['/book/?service=vehicle-hiring', 'Request a Vehicle'], secondary: ['/contact/', 'Contact Our Team'], bg: media.hiring2 })}`,
});

// GALLERY -------------------------------------------------------------
pages['/gallery/'] = () => layout({
  path: '/gallery/',
  title: 'Gallery | Vehicles, Freight & Car Detailing | LNK Imperial Logistics Ltd',
  description: 'A visual gallery of vehicles, freight trucks, car detailing and logistics from LNK Imperial Logistics Ltd, Ibadan.',
  body: `${pageHero({ eyebrow: 'Gallery', title: 'Vehicles, freight and vehicle care <em>in pictures.</em>', text: 'A visual overview of the kinds of vehicles and services we work with.', imgId: media.gallery, alt: 'White SUV on a scenic road', crumbs: [[null, 'Gallery']] })}
<section class="section">
  <div class="container">
    <div class="filters">
      <div class="chips" role="group" aria-label="Filter gallery">${galleryCats.map(([v, l], i) => `<button type="button" class="chip" data-gallery-filter="${v}" aria-pressed="${i === 0}">${l}</button>`).join('')}</div>
    </div>
    <div class="gallery-grid" data-gallery data-gallery-full>${gallery.map(g => galleryButton(g)).join('')}</div>
    ${illustrativeNote('Gallery images are licensed illustrative photographs and do not depict verified company vehicles or activities. They will be replaced with the company’s own photography as it becomes available.')}
  </div>
</section>
${ctaBand()}`,
});

// CONTACT -------------------------------------------------------------
const mapQ = encodeURIComponent('Jeje Bus Stop, Ife-Ibadan Express Road, Alakia, Ibadan, Oyo State, Nigeria');
pages['/contact/'] = () => layout({
  path: '/contact/',
  title: 'Contact Us | LNK Imperial Logistics Ltd, Alakia, Ibadan',
  description: 'Contact LNK Imperial Logistics Ltd on 07075127282 or 09114741712, on WhatsApp, or visit Block 3, Jeje Bus Stop, Ife-Ibadan Express Road, Alakia, Ibadan.',
  body: `${pageHero({ eyebrow: 'Contact Us', title: 'Speak with <em>our team.</em>', text: 'Call, send a WhatsApp message, visit our office or use the enquiry form below.', imgId: media.contact, alt: 'Black sedan on a city street at night', crumbs: [[null, 'Contact Us']] })}
<section class="section">
  <div class="container">
    <div class="grid-2" style="margin-bottom:50px">
      <div class="info-card reveal"><div class="info-card__icon">${icon.phone}</div><div><h3>Call us</h3>
        <p><a href="tel:${company.phones[0].intl}" data-setting-tel="phone_primary">${company.phones[0].display}</a></p>
        <p><a href="tel:${company.phones[1].intl}" data-setting-tel="phone_secondary">${company.phones[1].display}</a></p></div></div>
      <div class="info-card reveal" data-delay="1"><div class="info-card__icon">${icon.whatsapp}</div><div><h3>WhatsApp</h3><p>Send us a message and we will respond as soon as possible.</p><p style="margin-top:8px"><a class="link-arrow" href="${wa('general')}" target="_blank" rel="noopener" data-wa="general">Start a chat ${icon.arrow}</a></p></div></div>
      <div class="info-card reveal" data-delay="2"><div class="info-card__icon">${icon.mail}</div><div><h3>Email us</h3><p><a href="mailto:${company.email}" data-setting-mail="email">${company.email}</a></p><p style="margin-top:6px">For quotes, partnerships and documents.</p></div></div>
      <div class="info-card reveal" data-delay="3"><div class="info-card__icon">${icon.pin}</div><div><h3>Visit us</h3><p data-setting="address">${esc(company.address.full)}</p></div></div>
      <div class="info-card reveal" style="grid-column:1/-1;align-items:center"><div class="info-card__icon">${icon.users}</div><div style="flex:1"><h3>Follow us</h3><p>See our latest vehicles, jobs and updates.</p></div><div class="socials socials--light">${company.socials.map(s => `<a href="${s.url}" target="_blank" rel="noopener" aria-label="LNK Imperial Logistics on ${s.label}">${icon[s.key]}<span>${s.label}</span></a>`).join('')}</div></div>
    </div>
    <div class="split" style="align-items:start">
      <div class="reveal">${contactForm()}</div>
      <div class="reveal" data-delay="1">
        <span class="eyebrow">Our location</span>
        <h2 style="font-size:2.2rem">Find us in <em>Alakia, Ibadan.</em></h2>
        <p>We are at Block 3, Jeje Bus Stop, beside Total Gas Station on the Ife-Ibadan Express Road, Alakia.</p>
        <div class="map-wrap"><iframe title="Map showing LNK Imperial Logistics Ltd location in Alakia, Ibadan" src="https://www.google.com/maps?q=${mapQ}&amp;output=embed" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe></div>
        <p class="img-note">Map pin is based on the Jeje Bus Stop area of the Ife-Ibadan Express Road. Look for the Total Gas Station when you arrive.</p>
        <div data-hours-row hidden style="margin-top:22px"><h3 style="font-size:1.05rem">Opening hours</h3><p data-setting="opening_hours"></p></div>
        <div class="btn-row" style="margin-top:22px"><a class="btn btn--navy" href="https://www.google.com/maps/search/?api=1&amp;query=${mapQ}" target="_blank" rel="noopener">${icon.pin} Get directions</a><a class="btn btn--outline" href="/book/">Book a Service</a></div>
      </div>
    </div>
  </div>
</section>`,
});

// BOOK ----------------------------------------------------------------
pages['/book/'] = () => layout({
  path: '/book/',
  title: 'Book a Service | Vehicle Hire, Freight & Detailing Requests | LNK Imperial',
  description: 'Send a booking request to LNK Imperial Logistics Ltd for vehicle hiring, freight trucking, car detailing or supply chain services. Get a booking reference instantly.',
  body: `${pageHero({ eyebrow: 'Book a Service', title: 'Send a <em>booking request.</em>', text: 'Choose a service and share your details. You will receive a booking reference, and our team will confirm availability, pricing and arrangements with you.', imgId: media.book, alt: 'White minivan at an airport drop-off zone', crumbs: [[null, 'Book a Service']] })}
<section class="section section--light">
  <div class="container split split--book" style="align-items:start">
    <div class="reveal">${bookingForm({ title: 'Booking request', intro: 'The form adjusts to the service you choose. Fields marked * are required.' })}</div>
    <aside class="reveal" data-delay="1" style="display:grid;gap:20px">
      <div class="sidebar-card" style="position:static">
        <span class="eyebrow">What happens next</span>
        <ul class="checklist" style="color:#C9D2E3">
          <li>You receive a booking reference straight away.</li>
          <li>Vehicle hire: pay by bank transfer using your reference.</li>
          <li>We confirm your payment and email you that your car is booked.</li>
          <li>Other services: our team contacts you with a quote.</li>
        </ul>
      </div>
      <div class="pay-card">
        <span class="eyebrow">Vehicle hire payment</span>
        <p>Pay by bank transfer after you book. Use your <strong>booking reference</strong> as the transfer description.</p>
        <dl><dt>Bank</dt><dd data-setting="bank_name">${esc(company.bank.name)}</dd><dt>Account number</dt><dd class="pay-num" data-setting="bank_account_number">${esc(company.bank.number)}</dd><dt>Account name</dt><dd data-setting="bank_account_name">${esc(company.bank.accountName)}</dd></dl>
      </div>
      <div class="info-card"><div class="info-card__icon">${icon.phone}</div><div><h3>Prefer to call?</h3><p><a href="tel:${company.phones[0].intl}" data-setting-tel="phone_primary">${company.phones[0].display}</a> · <a href="tel:${company.phones[1].intl}" data-setting-tel="phone_secondary">${company.phones[1].display}</a></p></div></div>
    </aside>
  </div>
</section>`,
});

// TRACK MY BOOKING ------------------------------------------------------
pages['/track/'] = () => layout({
  path: '/track/',
  title: 'Track my booking | LNK Imperial Logistics Ltd',
  description: 'Check the status of your LNK Imperial Logistics booking.',
  body: `<section class="section track-page"><div class="container">
  <div class="track-wrap">
    <span class="eyebrow">Track my booking</span>
    <h1>Where's my booking?</h1>
    <p class="lead">Enter your booking reference and the phone number you booked with to see your status, pickup and return times, and your receipt.</p>
    <form class="track-form" data-track-form novalidate>
      <div class="paid-grid"><div><label for="tr-ref">Booking reference</label><input id="tr-ref" name="ref" placeholder="LNK-…" autocomplete="off" required></div>
      <div><label for="tr-phone">Phone number</label><input id="tr-phone" name="phone" type="tel" inputmode="tel" placeholder="e.g. 0803 123 4567" autocomplete="tel" required></div></div>
      <button class="btn btn--navy" type="submit">Track booking</button>
      <div class="track-msg" role="status" aria-live="polite"></div>
    </form>
    <div data-track-out></div>
  </div>
  ${payData()}
</div></section>
<script src="/assets/js/track.js" defer></script>`,
});

// BOOKING RECEIPT (pickup voucher) ---------------------------------------
// Opened from the confirmation email / WhatsApp link: /receipt/?ref=LNK-...&code=ABC123
pages['/receipt/'] = () => layout({
  path: '/receipt/',
  title: 'Booking receipt | LNK Imperial Logistics Ltd',
  description: 'Your LNK Imperial Logistics booking receipt.',
  body: `<section class="section receipt-page"><div class="container">
  <div class="receipt-wrap" data-receipt data-address="${esc(company.address.full)}" data-phones="${esc(company.phones.map(p => p.local).join(' · '))}" data-email="${esc(company.email)}">
    <div class="receipt-loading">Loading your booking receipt…</div>
  </div>
  <form class="receipt-find" data-receipt-find hidden>
    <h2>Find your booking receipt</h2>
    <p>Enter the booking reference and pickup code from your confirmation email or WhatsApp message.</p>
    <div class="paid-grid"><div><label for="rf-ref">Booking reference</label><input id="rf-ref" name="ref" placeholder="LNK-…" autocomplete="off" required></div><div><label for="rf-code">Pickup code</label><input id="rf-code" name="code" placeholder="6 characters" maxlength="6" autocomplete="off" required></div></div>
    <button class="btn btn--navy" type="submit">Show my receipt</button>
  </form>
</div></section>
<script src="/assets/js/receipt.js" defer></script>`,
});

// LEGAL ---------------------------------------------------------------
pages['/privacy-policy/'] = () => layout({
  path: '/privacy-policy/',
  title: 'Privacy Policy | LNK Imperial Logistics Ltd',
  description: 'How LNK Imperial Logistics Ltd collects, uses and protects personal information submitted through this website.',
  body: `${pageHero({ eyebrow: 'Legal', title: 'Privacy Policy', imgId: media.legal, alt: '', crumbs: [[null, 'Privacy Policy']] })}
<section class="section"><div class="container prose">
<p><em>This policy is a template prepared for the company’s website and should be reviewed by the company (and, where appropriate, a legal adviser) before publication, including against the Nigeria Data Protection Act 2023.</em></p>
<h2>1. Who we are</h2><p>${company.name} (“we”, “us”) provides vehicle hiring, freight trucking, car detailing and supply chain services from ${esc(company.address.full)} You can contact us on ${company.phones[0].local} or ${company.phones[1].local}, or by email at ${company.email}.</p>
<h2>2. Information we collect</h2><p>When you submit a booking request or enquiry, we collect the information you provide, which may include:</p>
<ul><li>your name, phone number and (optionally) email address;</li><li>service details such as pickup or collection location, destination, dates and times, vehicle category, passenger numbers, description of goods and vehicle details;</li><li>any additional instructions or messages you choose to send; and</li><li>your preferred method of response.</li></ul>
<p>Our website hosting and database providers may also process basic technical information (such as IP address and browser type) to operate and secure the service.</p>
<h2>3. How we use your information</h2><ul><li>to respond to your enquiry or booking request;</li><li>to confirm availability, pricing and service arrangements;</li><li>to provide and administer the services you request; and</li><li>to keep appropriate business records and comply with legal obligations.</li></ul>
<p>We do not sell your personal information.</p>
<h2>4. Sharing</h2><p>We share information only where necessary to provide our services, with service providers that host or support our website and systems, or where required by law.</p>
<h2>5. Storage and security</h2><p>Submissions are stored in a secured database with access restricted to authorised company staff. While we take reasonable steps to protect your information, no online transmission is completely secure.</p>
<h2>6. Retention</h2><p>We keep personal information only for as long as needed for the purposes above and for legitimate business or legal requirements.</p>
<h2>7. Your rights</h2><p>You may ask to access, correct or delete the personal information we hold about you, or object to its use, by contacting us using the details above.</p>
<h2>8. WhatsApp and phone</h2><p>If you contact us through WhatsApp or by phone, your communications are also subject to the relevant provider’s terms and privacy practices.</p>
<h2>9. Changes</h2><p>We may update this policy from time to time. The latest version will always be available on this page.</p>
</div></section>`,
});

pages['/terms/'] = () => layout({
  path: '/terms/',
  title: 'Terms and Conditions | LNK Imperial Logistics Ltd',
  description: 'Terms and conditions for using the LNK Imperial Logistics Ltd website and submitting booking requests and enquiries.',
  body: `${pageHero({ eyebrow: 'Legal', title: 'Terms and Conditions', imgId: media.legal, alt: '', crumbs: [[null, 'Terms and Conditions']] })}
<section class="section"><div class="container prose">
<p><em>These terms are a template for website use and booking requests. The company should review them, and add its own service-specific hire, freight and detailing terms, before publication.</em></p>
<h2>1. About these terms</h2><p>These terms apply to your use of the ${company.name} website and to booking requests and enquiries submitted through it.</p>
<h2>2. Booking requests are not confirmed reservations</h2><p>Submitting a booking request or enquiry does not create a confirmed booking or contract. A booking is only confirmed when our team has contacted you and agreed availability, pricing and arrangements with you directly.</p>
<h2>3. Pricing and payment</h2><p>Vehicle hire prices on this website are guide prices per trip from Ibadan. The final price depends on the exact pickup point, timing and requirements. Vehicle hire is paid by bank transfer to the account shown on the website and in your booking email, using your booking reference as the transfer description. A vehicle booking is confirmed only after we have confirmed receipt of your payment and emailed you. Prices for freight, detailing and supply chain services are quoted per request, and payment terms are agreed with you before the service goes ahead.</p>
<h2>4. Accuracy of information</h2><p>You agree to provide accurate and complete information in your requests, including contact details, locations, dates and descriptions of goods or vehicles.</p>
<h2>5. Images and descriptions</h2><p>Some photographs on this website are licensed illustrative images and do not depict vehicles, staff or operations of ${company.name}. Vehicle categories describe general types of vehicle; specific vehicles, features and capacities are confirmed on request.</p>
<h2>6. Freight and goods</h2><p>Acceptance of any freight movement is subject to review of the goods, route and timing. Prohibited, hazardous or illegal goods will not be accepted. Specific freight terms will be agreed in writing for confirmed movements.</p>
<h2>7. Vehicle hire</h2><p>Hire arrangements, including eligibility, documentation, driver provision, deposits and conditions of use, are confirmed with you before a hire is agreed.</p>
<h2>8. Website use</h2><p>You must not misuse this website, attempt to gain unauthorised access to it or its systems, or submit false or malicious requests.</p>
<h2>9. Liability</h2><p>Information on this website is provided for general guidance. To the extent permitted by law, we are not liable for losses arising from reliance on website content alone.</p>
<h2>10. Governing law</h2><p>These terms are governed by the laws of the Federal Republic of Nigeria.</p>
<h2>11. Contact</h2><p>Questions about these terms can be directed to us on ${company.phones[0].local} or ${company.phones[1].local}, by email at ${company.email}, or at ${esc(company.address.full)}</p>
</div></section>`,
});

// 404 -------------------------------------------------------------------
pages['/404.html'] = () => layout({
  path: '/404.html', title: 'Page not found | LNK Imperial Logistics Ltd', description: 'The page you were looking for could not be found.',
  body: `<section class="page-hero" style="min-height:80vh;display:flex;align-items:center"><div class="container"><span class="eyebrow">Error 404</span><h1>This road doesn’t lead anywhere.</h1><p>The page you requested could not be found.</p><div class="btn-row" style="margin-top:28px"><a class="btn" href="/">Back to home ${icon.arrow}</a><a class="btn btn--ghost" href="/contact/">Contact us</a></div></div></section>`,
});

// ---------------------------------------------------------------- Write
let count = 0;
for (const [path, render] of Object.entries(pages)) {
  const out = path.endsWith('.html') ? join(ROOT, path) : join(ROOT, path, 'index.html');
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, render());
  count++;
}
mkdirSync(join(ROOT, 'assets', 'data'), { recursive: true });
writeFileSync(join(ROOT, 'assets', 'data', 'content-defaults.json'), JSON.stringify(contentDefaults, null, 2));
writeFileSync(join(ROOT, 'assets', 'data', 'site-data.json'), JSON.stringify({ fleet: fleet.map(f => ({ ...f, image: fleetImage(f) })), gallery: gallery.map(g => ({ ...g, image: px(g.id, 1200) })), services: services.map(({ slug, title, short }) => ({ slug, title, short })), priceClasses, company: { bank: company.bank } }, null, 2));

const routes = Object.keys(pages).filter(p => !p.endsWith('.html') && p !== '/receipt/' && p !== '/track/');
writeFileSync(join(ROOT, 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /receipt/\nDisallow: /track/\n${SITE_URL ? `\nSitemap: ${SITE_URL}/sitemap.xml\n` : ''}`);
if (SITE_URL) {
  const today = new Date().toISOString().slice(0, 10);
  writeFileSync(join(ROOT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${routes.map(r => `  <url><loc>${SITE_URL}${r}</loc><lastmod>${today}</lastmod><priority>${r === '/' ? '1.0' : r.includes('privacy') || r.includes('terms') ? '0.3' : '0.8'}</priority></url>`).join('\n')}\n</urlset>\n`);
}
console.log(`Built ${count} pages${SITE_URL ? ` + sitemap for ${SITE_URL}` : ' (set SITE_URL to also generate sitemap.xml and canonical URLs)'}`);
