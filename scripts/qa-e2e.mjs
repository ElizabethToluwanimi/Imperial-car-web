// End-to-end QA for the LNK site. Run with the static server on :8080 and local Postgres on :5499.
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const BASE = 'http://localhost:8080';
const FAKE_SB = 'https://qa-test.supabase.co';
const results = [];
const ok = (name, pass, info = '') => { results.push({ name, pass, info }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${info ? ' — ' + info : ''}`); };

function psql(sql) {
  return execFileSync('psql', ['-h', '/tmp', '-p', '5499', '-U', 'postgres', '-d', 'lnk', '-tAq', '-v', 'ON_ERROR_STOP=1', '-c', sql], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}
// Minimal PostgREST stand-in: forwards RPC calls to the real SQL functions as the anon role.
async function backend(route) {
  const req = route.request();
  const url = new URL(req.url());
  if (url.pathname.startsWith('/rest/v1/rpc/')) {
    const fn = url.pathname.split('/').pop();
    if (!['submit_booking', 'submit_contact_enquiry', 'report_bank_transfer', 'get_booking_receipt', 'track_booking'].includes(fn)) return route.fulfill({ status: 404, body: '{}' });
    const body = JSON.parse(req.postData());
    const b64v = v => `convert_from(decode('${Buffer.from(String(v)).toString('base64')}','base64'),'UTF8')`;
    const args = fn === 'report_bank_transfer' ? `${b64v(body.p_reference)}, ${b64v(body.p_phone)}, ${b64v(body.p_payer_name)}, ${b64v(body.p_receipt_path)}, ${body.p_amount_naira == null ? 'null' : Number(body.p_amount_naira)}`
      : fn === 'get_booking_receipt' ? `${b64v(body.p_reference)}, ${b64v(body.p_code)}` : fn === 'track_booking' ? `${b64v(body.p_reference)}, ${b64v(body.p_phone)}` : `${b64v(JSON.stringify(body.payload))}::jsonb`;
    try {
      const out = psql(`set role anon; select public.${fn}(${args});`);
      return route.fulfill({ status: 200, contentType: 'application/json', body: out.split('\n').pop() });
    } catch (e) {
      const msg = (String(e.stderr).match(/ERROR:\s+(.*)/) || [, 'error'])[1];
      return route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ code: '22023', message: msg }) });
    }
  }
  // Storage stand-in: an upload becomes a row in storage.objects, inserted as the anon role (so the real policy applies)
  if (url.pathname.startsWith('/storage/v1/object/payment-receipts/')) {
    const name = decodeURIComponent(url.pathname.replace('/storage/v1/object/payment-receipts/', ''));
    try {
      psql(`set role anon; insert into storage.objects (bucket_id, name) values ('payment-receipts', convert_from(decode('${Buffer.from(name).toString('base64')}','base64'),'UTF8'));`);
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ Key: `payment-receipts/${name}` }) });
    } catch (e) { return route.fulfill({ status: 403, contentType: 'application/json', body: '{"message":"new row violates row-level security policy"}' }); }
  }
  return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }); // public GETs: keep defaults
}
const configured = readFileSync('/home/claude/lnk/public/assets/js/config.js', 'utf8')
  .replace(/supabaseUrl: '[^']*'/, `supabaseUrl: '${FAKE_SB}'`).replace(/supabaseAnonKey: '[^']*'/, "supabaseAnonKey: 'anon-test-key'");

psql("delete from bookings where full_name ilike '%QA%' or full_name ilike 'Adaeze%' or full_name ilike 'NoEmail%' or full_name ilike 'Hourly%'; delete from contact_enquiries where full_name ilike '%QA%';");
const browser = await chromium.launch();
const ctxOpts = { viewport: { width: 1366, height: 900 } };
const pages = ['/', '/about/', '/services/', '/fleet/', '/freight-logistics/', '/vehicle-hiring/', '/car-detailing/', '/supply-chain/', '/gallery/', '/contact/', '/book/', '/privacy-policy/', '/terms/'];

// 1. Every page loads, unique title/description, single h1, no JS errors; collect links
{
  const ctx = await browser.newContext(ctxOpts);
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', e => errors.push(`${p.url()}: ${e.message}`));
  const titles = new Set(), descs = new Set(), links = new Set();
  for (const path of pages) {
    const res = await p.goto(BASE + path, { waitUntil: 'domcontentloaded' });
    const info = await p.evaluate(() => ({
      title: document.title, desc: document.querySelector('meta[name=description]').content,
      h1: document.querySelectorAll('h1').length, og: !!document.querySelector('meta[property="og:title"]'),
      ld: !!document.querySelector('script[type="application/ld+json"]'),
      links: [...document.querySelectorAll('a[href^="/"]')].map(a => a.getAttribute('href')),
      imgsNoAlt: [...document.querySelectorAll('img')].filter(i => !i.hasAttribute('alt')).length,
      current: document.querySelector('.main-nav [aria-current="page"]')?.getAttribute('href') || null,
      placeholders: /lorem|TODO|placeholder text|\{\{/i.test(document.body.innerText),
    }));
    titles.add(info.title); descs.add(info.desc); info.links.forEach(l => links.add(l.split('#')[0]));
    ok(`page ${path} loads`, res.status() === 200 && info.h1 === 1 && info.og && info.ld && info.imgsNoAlt === 0 && !info.placeholders, `status ${res.status()}, h1=${info.h1}, imgs without alt=${info.imgsNoAlt}`);
  }
  ok('unique titles and meta descriptions', titles.size === pages.length && descs.size === pages.length, `${titles.size}/${descs.size} of ${pages.length}`);
  let broken = [];
  for (const l of links) { const r = await p.request.get(BASE + l.split('?')[0]); if (r.status() !== 200) broken.push(`${l} ${r.status()}`); }
  ok('all internal links resolve', broken.length === 0, `${links.size} unique links${broken.length ? ' broken: ' + broken.join(', ') : ''}`);
  ok('no JavaScript errors on any page', errors.length === 0, errors.join(' | '));
  // WhatsApp + tel links
  await p.goto(BASE + '/contact/');
  const wa = await p.$$eval('a[data-wa]', as => as.map(a => a.href));
  ok('WhatsApp links use primary number with prefilled text', wa.length > 0 && wa.every(h => h.startsWith('https://wa.me/2347075127282?text=Hello%20LNK')), `${wa.length} links`);
  const tels = await p.$$eval('a[href^="tel:"]', as => [...new Set(as.map(a => a.getAttribute('href')))]);
  ok('both click-to-call numbers present', tels.includes('tel:+2347075127282') && tels.includes('tel:+2349114741712'), tels.join(', '));
  const map = await p.$eval('.map-wrap iframe', f => f.src);
  ok('map embed points at supplied address', /Jeje.*Alakia.*Ibadan/.test(decodeURIComponent(map)), decodeURIComponent(map).slice(0, 110));
  const waPages = {};
  for (const [path, key] of [['/vehicle-hiring/', 'hiring'], ['/freight-logistics/', 'freight'], ['/car-detailing/', 'detailing'], ['/supply-chain/', 'supply']]) {
    await p.goto(BASE + path); waPages[key] = await p.$eval(`a[data-wa="${key}"]`, a => decodeURIComponent(a.href));
  }
  ok('service-specific WhatsApp messages', /hiring a vehicle/.test(waPages.hiring) && /freight/.test(waPages.freight) && /car detailing/.test(waPages.detailing) && /supply chain/.test(waPages.supply));
  await ctx.close();
}

// 2. Responsive: no horizontal overflow at phone/tablet/desktop; mobile menu
for (const [w, h, label] of [[360, 740, 'small Android'], [390, 844, 'iPhone'], [768, 1024, 'tablet'], [1440, 900, 'desktop']]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: w < 800, hasTouch: w < 800 });
  const p = await ctx.newPage();
  const over = [];
  for (const path of pages) {
    await p.goto(BASE + path, { waitUntil: 'domcontentloaded' });
    const o = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (o > 1) over.push(`${path}(+${o}px)`);
  }
  ok(`no horizontal overflow on ${label} (${w}px)`, over.length === 0, over.join(', '));
  if (w < 800) {
    await p.goto(BASE + '/');
    await p.click('[data-nav-toggle]');
    await p.waitForTimeout(500);
    const opened = await p.evaluate(() => document.body.classList.contains('nav-open') && getComputedStyle(document.querySelector('.main-nav')).visibility === 'visible');
    await p.click('.main-nav .nav-drop'); await p.waitForTimeout(200);
    const subVisible = await p.isVisible('.dropdown a[href="/car-detailing/"]');
    await p.click('.dropdown a[href="/car-detailing/"]'); await p.waitForURL('**/car-detailing/');
    ok(`mobile menu opens, services submenu works, link navigates (${label})`, opened && subVisible);
    await p.click('[data-nav-toggle]'); await p.waitForTimeout(450);
    await p.click('[data-nav-toggle]'); await p.waitForTimeout(450);
    const closed = await p.evaluate(() => !document.body.classList.contains('nav-open'));
    ok(`mobile menu closes (${label})`, closed);
    const btnH = await p.$eval('.header-cta', b => b.getBoundingClientRect().height).catch(() => 0);
    ok(`touch targets ≥ 42px (${label})`, btnH >= 42, `${btnH}px`);
  }
  await ctx.close();
}

// 3. Hero video behaviour
{
  const ctx = await browser.newContext(ctxOpts);
  const p = await ctx.newPage();
  await p.route('**/assets/video/**', r => r.fulfill({ status: 404 }));
  await p.goto(BASE + '/'); await p.waitForTimeout(1500);
  const st = await p.evaluate(() => ({ ready: document.querySelector('[data-hero]').classList.contains('video-ready'), fallback: getComputedStyle(document.querySelector('.hero__fallback')).display !== 'none', controls: document.querySelector('[data-hero-video]').controls }));
  ok('hero falls back to image when video file is missing', !st.ready && st.fallback && !st.controls);
  await p.unroute('**/assets/video/**');
  await p.route('**/assets/video/hero-1080.mp4', r => r.fulfill({ status: 200, contentType: 'video/webm', body: readFileSync('/tmp/test-hero.webm') }));
  await p.goto(BASE + '/'); await p.waitForTimeout(2500);
  const v = await p.evaluate(() => { const vd = document.querySelector('[data-hero-video]'); return { ready: document.querySelector('[data-hero]').classList.contains('video-ready'), muted: vd.muted, loop: vd.loop, playing: !vd.paused, controls: vd.controls, opacity: getComputedStyle(vd).opacity }; });
  ok('hero video autoplays muted, looping, no controls when file exists', v.ready && v.muted && v.loop && v.playing && !v.controls, JSON.stringify(v));
  await ctx.close();
  const mctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const mp = await mctx.newPage();
  let requested = '';
  await mp.route('**/assets/video/**', r => { const u = r.request().url(); if (/hero-\d+\.mp4$/.test(u)) requested = u; r.fulfill({ status: 404 }); });
  await mp.goto(BASE + '/'); await mp.waitForTimeout(1000);
  ok('mobile loads the lighter 720p video', requested.endsWith('hero-720.mp4'), requested);
  await mctx.close();
  {
    const cctx = await browser.newContext(ctxOpts); const cp = await cctx.newPage();
    await cp.goto(BASE + '/'); await cp.waitForTimeout(800);
    await cp.evaluate(() => document.querySelector('[data-go="1"]').click()); await cp.waitForTimeout(1800);
    const c = await cp.evaluate(() => { const v = document.querySelector('.scene.is-on video.scene__clip'); return { src: v && v.currentSrc.split('/').pop(), playing: v && !v.paused, card: getComputedStyle(document.querySelector('.scene.is-on .scene__card')).opacity }; });
    await cp.click('[data-cinema-pause]'); await cp.waitForTimeout(300);
    const pz = await cp.evaluate(() => ({ paused: document.querySelector('.scene.is-on video.scene__clip').paused, label: document.querySelector('[data-cinema-pause]').textContent }));
    ok('scene reel: truck clip plays, service card pops up, Pause stops it', c.src === 'freight.mp4' && c.playing && +c.card > 0.5 && pz.paused && pz.label === 'Play', JSON.stringify({ c, pz }));
    await cctx.close();
  }
  const rctx = await browser.newContext({ ...ctxOpts, reducedMotion: 'reduce' });
  const rp = await rctx.newPage();
  let videoReq = false;
  await rp.route('**/assets/video/**', r => { if (/\.mp4$/.test(r.request().url())) videoReq = true; r.fulfill({ status: 404 }); });
  await rp.goto(BASE + '/'); await rp.waitForTimeout(1000);
  ok('reduced-motion users get no video download', !videoReq);
  const rStill = await rp.evaluate(() => ({ paused: document.querySelector('[data-cinema]').classList.contains('is-paused'), scene: document.querySelector('.scene.is-on').dataset.scene }));
  ok('reduced motion: scene reel stays on the first scene, no auto-play', rStill.paused && rStill.scene === '0', JSON.stringify(rStill));
  await rctx.close();
}

// 4. Gallery lightbox + fleet filter/search + vehicle prefill
{
  const ctx = await browser.newContext(ctxOpts);
  const p = await ctx.newPage();
  await p.goto(BASE + '/gallery/');
  await p.click('[data-gallery-filter="detailing"]');
  const vis = await p.$$eval('[data-gallery-full] [data-gallery-item]', els => els.filter(e => e.style.display !== 'none').map(e => e.dataset.cat));
  ok('gallery filter shows only selected category', vis.length > 0 && vis.every(c => c === 'detailing'), `${vis.length} detailing images`);
  await p.click('[data-gallery-full] [data-gallery-item]:not([style*="none"])');
  const lbOpen = await p.isVisible('[data-lightbox].open');
  await p.keyboard.press('ArrowRight');
  await p.keyboard.press('Escape');
  const lbClosed = !(await p.isVisible('[data-lightbox].open'));
  const lazy = await p.$$eval('[data-gallery-full] img', ims => ims.every(i => i.loading === 'lazy'));
  ok('gallery lightbox opens, navigates, closes; images lazy-load', lbOpen && lbClosed && lazy);

  await p.goto(BASE + '/fleet/');
  await p.click('[data-fleet-filter="suv"]');
  const fl = await p.$$eval('[data-fleet-item]', els => els.filter(e => e.style.display !== 'none').map(e => e.dataset.filter));
  await p.click('[data-fleet-filter="all"]');
  await p.fill('[data-fleet-search]', 'wedding');
  const fs = await p.$$eval('[data-fleet-item]', els => els.filter(e => e.style.display !== 'none').length);
  await p.fill('[data-fleet-search]', 'zzzz');
  const empty = await p.isVisible('[data-fleet-empty]');
  ok('fleet filter and search work (incl. empty state)', fl.length === 2 && fl.every(f => f === 'suv') && fs === 1 && empty, `suv=${fl.length}, search 'wedding'=${fs}`);
  await p.fill('[data-fleet-search]', '');
  await p.click('[data-fleet-grid] [data-fleet-item] a:has-text("Book this vehicle") >> nth=0');
  await p.waitForURL('**/book/**');
  const pre = await p.evaluate(() => ({ svc: document.querySelector('[name=service_type]').value, veh: document.querySelector('[name=vehicle_category]').value, vehVisible: document.querySelector('[name=vehicle_category]').closest('.field').classList.contains('show') }));
  ok('Book this vehicle pre-fills booking form', pre.svc === 'vehicle-hiring' && pre.veh === 'sedan' && pre.vehVisible, JSON.stringify(pre));
  await ctx.close();
}


// 4b. New homepage interactions: expanding panels + quick booking bar
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const p = await ctx.newPage();
  const iso = d => { const x = new Date(); x.setDate(x.getDate() + d); return x.toISOString().slice(0, 10); };
  await p.goto(BASE + '/');
  await p.locator('.panel').nth(2).locator('.panel__hit').click();
  await p.waitForTimeout(700);
  const act = await p.$$eval('.panel', ps => ps.map(x => x.classList.contains('is-active')));
  const h = await p.$eval('.panel.is-active', x => x.getBoundingClientRect().height);
  const linkVis = await p.isVisible('.panel.is-active .panel__body a');
  ok('service panels expand on tap (mobile)', act.join() === 'false,false,true,false' && h > 300 && linkVis, `active height ${Math.round(h)}px`);
  await ctx.close();
}


// 4c. Moving vehicle carousel + admin demo: add a vehicle with photo and price
{
  const ctx = await browser.newContext(ctxOpts);
  const p = await ctx.newPage();
  await p.goto(BASE + '/');
  const m = await p.$('[data-marquee]'); await m.scrollIntoViewIfNeeded(); await p.mouse.move(2, 2);
  const s1 = await m.evaluate(e => e.scrollLeft); await p.waitForTimeout(2000); const s2 = await m.evaluate(e => e.scrollLeft);
  await m.hover(); await p.waitForTimeout(300); const h1 = await m.evaluate(e => e.scrollLeft); await p.waitForTimeout(1200); const h2 = await m.evaluate(e => e.scrollLeft);
  const cards = await p.$$eval('[data-marquee] .fleet-card:not([aria-hidden])', c => c.length);
  ok('vehicle carousel moves on its own and pauses on hover', s2 > s1 + 30 && h2 === h1 && cards === 6, `moved ${s2 - s1}px, cards ${cards}`);
  const noLabel = await p.evaluate(() => !/illustrative/i.test(document.body.innerText));
  ok('no "illustrative image" wording on the homepage', noLabel);

  await p.goto(BASE + '/admin/');
  await p.click('text=Open demo dashboard');
  await p.waitForSelector('[data-view="app"]:not([hidden])');
  await p.click('[data-tab="fleet"]');
  await p.waitForSelector('[data-add]');
  const before = await p.$$eval('[data-vlist] .thumb', t => t.length);
  await p.click('[data-add]');
  await p.setInputFiles('[data-f] input[type=file]', '/home/claude/lnk/public/assets/img/fleet/rav4-640.jpg');
  await p.fill('[data-f] [name=name]', 'Toyota Land Cruiser QA');
  await p.fill('[data-f] [name=type_label]', 'SUV');
  await p.selectOption('[data-f] [name=filter_group]', 'luxury');
  await p.fill('[data-f] [name=description]', 'Spacious premium SUV.');
  await p.fill('[data-f] [name=price_amount]', '150000');
  await p.selectOption('[data-f] [name=price_unit]', 'per day');
  await p.fill('[data-f] [name=passenger_capacity]', '7');
  await p.click('[data-f] button[type=submit]');
  await p.waitForSelector('[data-vlist]');
  await p.waitForTimeout(400);
  const after = await p.$$eval('[data-vlist] .thumb', t => t.map(x => x.innerText));
  const added = after.find(x => x.includes('Toyota Land Cruiser QA'));
  ok('admin (demo): add vehicle with photo, category and ₦ price', after.length === before + 1 && /₦150,000 per day/.test(added || ''), added ? added.replace(/\s+/g, ' ') : 'not found');
  // booking status change in demo
  await p.click('[data-tab="bookings"]'); await p.waitForSelector('[data-open]');
  await p.click('[data-open] >> nth=0'); await p.selectOption('[data-bk-form] [name=status]', 'confirmed'); await p.click('[data-bk-form] button');
  await p.waitForTimeout(400);
  ok('admin (demo): change a booking status', await p.$eval('[data-list] tbody tr', r => /Confirmed/.test(r.innerText)));
  // bank transfer: payments to check -> confirm -> "car is booked" email
  await p.click('[data-tab="overview"]'); await p.waitForSelector('.pay-alert');
  const alertTxt = await p.textContent('.pay-alert');
  await p.click('.pay-alert [data-open="LNK-DEMO-6PY3A"]'); await p.waitForSelector('[data-confirm-pay]');
  const panelTxt = await p.textContent('[data-confirm-pay]');
  await p.fill('[data-confirm-pay] [name=amount]', '150000'); await p.click('[data-confirm-pay] button[type=submit]');
  await p.waitForTimeout(500);
  const toastTxt = await p.$$eval('.toast, [data-toast]', t => t.map(x => x.innerText).join(' ')).catch(() => '');
  await p.waitForSelector('.pay-panel.is-paid .pickup-code');
  const pick = await p.textContent('.pickup-code strong');
  const waHref = await p.getAttribute('.pay-panel a.btn--wa', 'href');
  const proofShown = await p.$('.pay-panel.is-paid details .proof img');
  ok('admin (demo): confirming issues a pickup code and a WhatsApp receipt for the customer', /^[A-Z2-9]{6}$/.test(pick.trim()) && /^https:\/\/wa\.me\/2348030000008\?text=/.test(waHref) && decodeURIComponent(waHref).includes(pick.trim()) && decodeURIComponent(waHref).includes('/receipt/') && !!proofShown, `${pick} ${waHref && waHref.slice(0, 40)}`);
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  if (await p.isVisible('.drawer__bg')) await p.click('.drawer__bg', { position: { x: 5, y: 5 } });
  await p.click('[data-tab="bookings"]'); await p.waitForSelector('[data-open="LNK-DEMO-6PY3A"]');
  const rowTxt = await p.textContent('[data-open="LNK-DEMO-6PY3A"]');
  ok('admin (demo): confirm bank transfer and email customer', /Payments to check \(1\)/.test(alertTxt) && /Sample Customer D/.test(panelTxt) && /Paid/.test(rowTxt) && /Confirmed/.test(rowTxt) && /receipt emailed to customer.d@example.com/.test(toastTxt), `${rowTxt.replace(/\s+/g, ' ')} | ${toastTxt.slice(0, 90)}`);
  // hire tracker: send a car out, mark it returned
  await p.click('[data-tab="hires"]'); await p.waitForSelector('.week');
  const ht0 = await p.$$eval('.stat b', x => x.slice(0, 4).map(e => +e.textContent));
  p.once('dialog', d => d.accept());
  await p.click('[data-act="out"]'); await p.waitForTimeout(600);
  const ht1 = await p.$$eval('.stat b', x => x.slice(0, 4).map(e => +e.textContent));
  await p.click('[data-act="back"]'); await p.waitForTimeout(600);
  const ht2 = await p.$$eval('.stat b', x => x.slice(0, 4).map(e => +e.textContent));
  ok('admin (demo): hire tracker sends cars out and marks them returned', ht1[0] === ht0[0] - 1 && ht1[1] === ht0[1] + 1 && ht2[1] === ht1[1] - 1 && await p.isVisible('.day.is-today'), JSON.stringify([ht0, ht1, ht2]));
  // pickup verification: a paid booking's code is valid and the car can be handed over; a wrong code is refused
  await p.fill('[data-verify] [name=code]', 'zzzz99'); await p.click('[data-verify] button[type=submit]'); await p.waitForSelector('.verify__res');
  const vBad = await p.textContent('.verify__res');
  await p.fill('[data-verify] [name=code]', 'k7t9vm'); await p.click('[data-verify] button[type=submit]'); await p.waitForSelector('.verify__res.good');
  await p.click('[data-handover]'); await p.waitForTimeout(700);
  const onHireNow = await p.evaluate(() => JSON.parse(localStorage.getItem('lnk-admin-demo-v8')).bookings.find(b => b.pickup_code === 'K7T9VM').status);
  ok('admin (demo): verify pickup code and hand over the car', /Do not hand over/.test(vBad) && onHireNow === 'on_hire', `${vBad.slice(0, 40)} | ${onHireNow}`);
  await p.click('[data-tab="payments"]'); await p.waitForSelector('[data-csv]');
  const money = await p.textContent('.stat--money b');
  ok('admin (demo): payments tab totals money received this month', /^₦[\d,]+$/.test(money.trim()) && +money.replace(/[^\d]/g, '') >= 790000, money);
  await ctx.close();
}


// 4d. Chat assistant + moving photos
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const p = await ctx.newPage();
  await p.goto(BASE + '/contact/');
  await p.click('.chat-launch'); await p.waitForSelector('.chat-panel:not([hidden])');
  const ask = async q => { const n = await p.$$eval('.chat-msg.bot:not(.chat-typing)', x => x.length); await p.fill('#lnk-chat-input', q); await p.press('#lnk-chat-input', 'Enter'); const t0 = Date.now(); await p.waitForFunction(k => document.querySelectorAll('.chat-msg.bot:not(.chat-typing)').length > k, n); const txt = await p.$$eval('.chat-msg.bot:not(.chat-typing)', x => x[x.length - 1].innerText); return { txt, ms: Date.now() - t0 }; };
  const r1 = await ask('I need a truck to move goods to Lagos');
  const r2 = await ask('can I get a driver');
  const r3 = await ask('wetin be una address');
  const fast = [r1, r2, r3].every(r => r.ms < 1500);
  ok('chat assistant answers instantly and correctly', /freight/i.test(r1.txt) && /driver/i.test(r2.txt) && /Jeje Bus Stop/.test(r3.txt) && fast, `${r1.ms}/${r2.ms}/${r3.ms} ms`);
  const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  ok('chat window fits a phone screen', over <= 1);
  await p.keyboard.press('Escape');
  ok('chat closes with Escape', await p.$eval('.chat-panel', el => el.hidden));
  const socials = await p.$$eval('.site-footer .socials a', a => a.map(x => x.href));
  ok('social links (Facebook, Instagram, TikTok) in footer', socials.length === 3 && socials.some(u => u.includes('instagram.com/lnk_imperiallogistics')) && socials.some(u => u.includes('tiktok.com/@lnkimperial.logis')) && socials.some(u => u.includes('facebook.com')));
  await p.goto(BASE + '/car-detailing/');
  const fr = await p.$('.frame'); await fr.scrollIntoViewIfNeeded(); await p.waitForTimeout(400);
  const t1 = await p.$eval('.frame img', i => getComputedStyle(i).transform); await p.waitForTimeout(2500); const t2 = await p.$eval('.frame img', i => getComputedStyle(i).transform);
  ok('photos move slowly like video (Ken Burns)', t1 !== t2 && t1 !== 'none', `${t1} -> ${t2}`);
  await ctx.close();
}


// 4e. Sedan price list + route booking + admin price editing
{
  const ctx = await browser.newContext(ctxOpts);
  const p = await ctx.newPage();
  await p.goto(BASE + '/vehicle-hiring/');
  const vis = () => p.$$eval('[data-price-table]', u => u.filter(x => x.offsetParent).map(x => ({ cls: x.dataset.class, rows: [...x.children].map(li => li.innerText.replace(/\s+/g, ' ')) })));
  const t0 = await vis();
  ok('price list: Sedan tab shows exact per-day prices and the hourly rate', t0.length === 1 && t0[0].cls === 'Sedan' && t0[0].rows.length === 9 && t0[0].rows.some(r => /Ibadan to Lagos Island ₦150,000 Book/.test(r)) && t0[0].rows.some(r => /by the hour ₦20,000 \/ hour/.test(r)), JSON.stringify(t0[0] && t0[0].rows[2]));
  await p.click('#pt-mini-suv'); const t1 = await vis();
  ok('price list: Mini SUV tab, single price where min = max', t1.length === 1 && t1[0].cls === 'Mini SUV' && t1[0].rows.some(r => /Akure ₦160,000 Book/.test(r)) && t1[0].rows.some(r => /Lagos Mainland.*₦145,000 – ₦165,000/.test(r)), JSON.stringify(t1[0].rows[6]));
  await p.click('#pt-suv'); const t2 = await vis();
  ok('price list: SUV tab', t2[0].cls === 'SUV' && t2[0].rows.some(r => /Ekiti.*₦215,000 – ₦280,000/.test(r)), t2[0].rows[7]);
  await p.click('#pt-space-bus'); const t3 = await vis();
  ok('price list: Space Bus tab with models', t3[0].cls === 'Space Bus' && t3[0].rows.some(r => /Ado-Ekiti.*₦300,000 – ₦350,000/.test(r)) && await p.isVisible('#pp-space-bus .model-chips li:has-text("Kia Carnival")'), t3[0].rows[8]);
  await p.click('#pp-space-bus [data-price-table] li:nth-child(7) a');
  await p.waitForURL('**/book/**');
  const v = await p.evaluate(() => ({ veh: document.querySelector('[name=vehicle_category]').value, from: document.querySelector('[name=pickup_location]').value, to: document.querySelector('[name=destination]').value }));
  ok('route "Book" button pre-fills Space Bus, Ibadan and destination', v.veh === 'space-bus' && v.from === 'Ibadan' && v.to === 'Akure', JSON.stringify(v));
  await p.goto(BASE + '/');
  await p.click('.chat-launch'); await p.fill('#lnk-chat-input', 'how much to Ilorin?'); await p.press('#lnk-chat-input', 'Enter');
  await p.waitForFunction(() => document.querySelectorAll('.chat-msg.bot:not(.chat-typing)').length >= 2);
  const ans = await p.$$eval('.chat-msg.bot:not(.chat-typing)', x => x[x.length - 1].innerText);
  ok('chat answers route price for all classes (Ilorin)', /Sedan · Ibadan to Ilorin: ₦160,000 per day.*Mini SUV · Ibadan to Ilorin: ₦150,000 – ₦160,000.*SUV · Ibadan to Ilorin: ₦200,000 – ₦220,000.*Space Bus · Ibadan to Ilorin: ₦150,000 – ₦200,000/s.test(ans), ans.slice(0, 120));
  // admin demo: edit a route price
  await p.goto(BASE + '/admin/?demo');
  await p.waitForSelector('[data-view="app"]:not([hidden])');
  await p.click('[data-tab="prices"]'); await p.waitForSelector('[data-id]');
  await p.click('[data-id] >> nth=0');
  await p.fill('[data-f] [name=price_min]', '70000'); await p.click('[data-f] button[type=submit]');
  await p.waitForTimeout(400);
  const first = await p.$eval('[data-id]', r => r.innerText.replace(/\s+/g, ' '));
  ok('admin (demo): edit a route price', /₦70,000 – ₦80,000/.test(first), first);
  await ctx.close();
}

// 5. Forms WITHOUT backend: must show an error, never a false success
{
  const ctx = await browser.newContext(ctxOpts);
  const p = await ctx.newPage();
  await p.goto(BASE + '/contact/');
  await p.fill('[name=full_name]', 'Test Person'); await p.fill('[name=phone]', '08031234567'); await p.fill('[name=email]', 't@example.com');
  await p.selectOption('[name=category]', { index: 1 }); await p.fill('[name=message]', 'Hello');
  await p.click('form[data-lnk-form] button[type=submit]');
  const txt = await p.textContent('.form-status');
  ok('unconnected backend shows honest error (no fake success)', /not connected/i.test(txt) && !(await p.$('.success-panel')));
  await ctx.close();
}

// 6. Forms WITH the real database behind them
{
  const ctx = await browser.newContext(ctxOpts);
  await ctx.route('**/assets/js/config.js', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: configured }));
  await ctx.route(`${FAKE_SB}/**`, backend);
  const p = await ctx.newPage();
  const iso = d => { const x = new Date(); x.setDate(x.getDate() + d); return x.toISOString().slice(0, 10); };

  // 6a validation
  await p.goto(BASE + '/book/?service=vehicle-hiring&vehicle=sedan');
  await p.click('form[data-lnk-form] button[type=submit]');
  const reqErrs = await p.$$eval('.field.invalid', f => f.length);
  await p.fill('[name=full_name]', 'Adaeze QA'); await p.fill('[name=phone]', '1234');
  await p.fill('[name=pickup_location]', 'Alakia, Ibadan');
  await p.fill('[name=preferred_date]', iso(5)); await p.fill('[name=return_date]', iso(2));
  await p.click('form[data-lnk-form] button[type=submit]');
  const phoneErr = await p.textContent('[name=phone] ~ .error');
  const retErr = await p.textContent('[name=return_date] ~ .error').catch(() => '');
  const minDate = await p.getAttribute('[name=preferred_date]', 'min');
  ok('booking validation: required fields, phone format, return-before-pickup, no past dates', reqErrs >= 4 && /valid Nigerian/.test(phoneErr) && /before the pickup/.test(retErr) && minDate === iso(0), `required errors=${reqErrs}`);

  // 6b adaptive fields
  await p.goto(BASE + '/book/');
  const vis = async () => p.$$eval('.field.cond.show', f => f.map(x => x.querySelector('[name]').name));
  await p.selectOption('[name=service_type]', 'freight-logistics'); const fr = await vis();
  await p.selectOption('[name=service_type]', 'car-detailing'); const dt = await vis();
  await p.selectOption('[name=service_type]', 'general'); const gn = await vis();
  ok('booking form adapts fields to the selected service', fr.includes('goods_description') && !fr.includes('return_date') && dt.includes('detailing_package') && !dt.includes('destination') && gn.length === 0, `freight=[${fr}] detailing=[${dt}]`);

  // 6c successful vehicle booking saved to DB
  await p.goto(BASE + '/book/?service=vehicle-hiring&vehicle=sedan');
  await p.fill('[name=full_name]', 'Adaeze QA'); await p.fill('[name=phone]', '0809 555 1234'); await p.fill('[name=email]', 'adaeze.qa@example.com');
  await p.fill('[name=pickup_location]', 'Alakia, Ibadan'); await p.selectOption('[name=trip]', 'Lagos Island');
  await p.fill('[name=preferred_date]', iso(3)); await p.fill('[name=preferred_time]', '09:30'); await p.fill('[name=return_date]', iso(6));
  const formPrice = (await p.textContent('[data-price-out]')).replace(/\s+/g, ' ');
  ok('booking form shows the exact price: ₦150,000 × 4 days = ₦600,000', /₦600,000/.test(formPrice) && /₦150,000 × 4 days/.test(formPrice), formPrice);
  await p.fill('[name=passengers]', '3'); await p.check('input[name=driver_required][value=Yes]'); await p.check('input[name=response_method][value=WhatsApp]');
  await p.click('form[data-lnk-form] button[type=submit]');
  await p.waitForSelector('.success-panel', { timeout: 8000 });
  const ref = (await p.textContent('.ref-box')).trim();
  const row = psql(`select service_type||'|'||vehicle_category||'|'||phone||'|'||return_date||'|'||driver_required||'|'||status from bookings where reference='${ref}'`);
  ok('vehicle booking saved with unique reference + confirmation', /^LNK-\d{6}-[A-Z0-9]{5}$/.test(ref) && row.startsWith('vehicle-hiring|sedan|08095551234|') && row.endsWith('|Yes|new'), `${ref} → ${row}`);
  const panelTxt = (await p.textContent('.success-panel')).replace(/\s+/g, ' ');
  ok('payment screen shows OPay account, reference and the exact amount to pay', /OPay/.test(panelTxt) && /6162208787/.test(panelTxt) && /Tokunbo Florence Oladele/.test(panelTxt) && panelTxt.includes(ref) && /Amount to pay ?₦600,000/.test(panelTxt) && /₦150,000 × 4 days · Ibadan to Lagos Island/.test(panelTxt) && /car is booked once we confirm your payment/i.test(panelTxt), panelTxt.slice(panelTxt.indexOf('Next'), panelTxt.indexOf('Next') + 140));
  ok('payment status starts as awaiting payment (bank transfer)', psql(`select payment_status||'|'||payment_method from bookings where reference='${ref}'`) === 'awaiting_payment|bank_transfer');
  ok('no WhatsApp redirect before a receipt is uploaded', (await p.$$('.success-panel a.btn--whatsapp')).length === 0);
  const prefilled = await p.inputValue('[data-paid-form] [name=amount]');
  ok('receipt amount is pre-filled with the exact price; notes record the website price', prefilled === '600,000' && /Website price: ₦600,000 \(₦150,000 × 4 days\)/.test(psql(`select notes from bookings where reference='${ref}'`)), prefilled);
  await p.fill('[data-paid-form] [name=payer]', 'Adaeze Okafor');
  await p.click('[data-paid-form] button[type=submit]'); await p.waitForTimeout(300);
  const noFile = await p.textContent('.paid-status');
  ok('cannot report a payment without uploading a receipt', /choose your payment receipt/i.test(noFile) && psql(`select payment_status from bookings where reference='${ref}'`) === 'awaiting_payment', noFile);
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  await p.setInputFiles('[data-paid-form] [name=receipt]', { name: 'opay-receipt.png', mimeType: 'image/png', buffer: png });
  await p.click('[data-paid-form] button[type=submit]');
  await p.waitForSelector('.paid-done', { timeout: 8000 });
  const paidTxt = await p.textContent('.paid-done');
  const paidRow = psql(`select payment_status||'|'||payer_name||'|'||status||'|'||amount_paid_kobo||'|'||(receipt_path like reference||'/%.png') from bookings where reference='${ref}'`);
  ok('receipt upload flags payment for staff with amount (never marks paid)', /adaeze.qa@example.com/.test(paidTxt) && paidRow === 'payment_submitted|Adaeze Okafor|new|60000000|true', paidRow);
  const waPaid = decodeURIComponent(await p.getAttribute('.paid-done a.btn--whatsapp', 'href'));
  ok('WhatsApp button appears only after upload; reference, no personal data', waPaid.includes(ref) && /uploaded my receipt/.test(waPaid) && !waPaid.includes('0809') && !waPaid.includes('Alakia'));
  // staff confirm (as an admin in the database) -> the customer's booking receipt page works with the pickup code only
  psql(`insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000ab','qa-admin@x.com') on conflict do nothing; insert into admin_profiles (id, role) values ('00000000-0000-0000-0000-0000000000ab','staff') on conflict do nothing;`);
  const code = psql(`set role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000ab', false); select (admin_confirm_payment(id, 600000)).pickup_code from bookings where reference='${ref}';`).split('\n').pop();
  await p.goto(`${BASE}/receipt/?ref=${ref}&code=${code}`); await p.waitForSelector('.receipt', { timeout: 8000 });
  const rTxt = (await p.textContent('.receipt')).replace(/\s+/g, ' ');
  ok('booking receipt page shows pickup code, PAID and amount', /^[A-Z2-9]{6}$/.test(code) && rTxt.includes(code) && rTxt.includes(ref) && /PAID/.test(rTxt) && /₦600,000/.test(rTxt) && /Adaeze/.test(rTxt), rTxt.slice(0, 120));
  await p.goto(`${BASE}/receipt/?ref=${ref}&code=WRONG9`); await p.waitForSelector('[data-receipt-find]:not([hidden])', { timeout: 8000 });
  ok('booking receipt page refuses a wrong pickup code', !(await p.$('.receipt')) && /could not find/i.test(await p.textContent('.receipt-error')));
  // Track my booking: status + countdowns
  await p.goto(`${BASE}/track/?ref=${ref}`); await p.fill('[data-track-form] [name=phone]', '0809 555 1234'); await p.click('[data-track-form] button[type=submit]');
  await p.waitForSelector('.track-card', { timeout: 8000 });
  const tk1 = (await p.textContent('.track-card')).replace(/\s+/g, ' ');
  ok('track page: confirmed booking shows pickup countdown and receipt link', /Pickup in/.test(tk1) && /Payment confirmed/.test(tk1) && !!(await p.$('.track-actions a[href*="receipt"]')) && /₦600,000/.test(tk1), tk1.slice(0, 140));
  psql(`update bookings set status='on_hire', return_time='19:30' where reference='${ref}'`);
  await p.click('[data-track-form] button[type=submit]'); await p.waitForTimeout(1200);
  const tk2 = (await p.textContent('[data-clock]')).replace(/\s+/g, ' ');
  ok('track page: on hire shows "Return in" countdown to the due-back time', /Return in/.test(tk2) && /Due back/.test(tk2) && psql(`select to_char(due_back_at at time zone 'Africa/Lagos','HH24:MI') from bookings where reference='${ref}'`) === '19:30', tk2);
  psql(`update bookings set due_back_at = now() - interval '90 minutes' where reference='${ref}'; update website_settings set value='5000' where key='late_fee_per_hour'`);
  await p.click('[data-track-form] button[type=submit]'); await p.waitForTimeout(1200);
  const tk3 = (await p.textContent('[data-clock]')).replace(/\s+/g, ' ');
  ok('track page: overdue shows time over and the late fee so far', /Overdue by/.test(tk3) && /₦10,000/.test(tk3), tk3);
  psql(`update website_settings set value='' where key='late_fee_per_hour'`);
  await p.fill('[data-track-form] [name=phone]', '08030000000'); await p.click('[data-track-form] button[type=submit]'); await p.waitForTimeout(1000);
  ok('track page: wrong phone number shows nothing', /could not find/i.test(await p.textContent('.track-msg')) && !(await p.$('.track-card')));
  // hourly hire saves the hours (the clock starts at handover)
  await p.goto(BASE + '/book/?service=vehicle-hiring&vehicle=sedan&dest=Hourly');
  await p.fill('[name=full_name]', 'Hourly QA'); await p.fill('[name=phone]', '0809 555 1288'); await p.fill('[name=email]', 'hourly.qa@example.com'); await p.fill('[name=pickup_location]', 'Bodija');
  await p.fill('[name=preferred_date]', iso(2)); await p.fill('[name=hire_hours]', '3'); await p.waitForTimeout(200);
  const hp = (await p.textContent('[data-price-out]')).replace(/\s+/g, ' ');
  await p.click('form[data-lnk-form] button[type=submit]'); await p.waitForSelector('.pay-total', { timeout: 8000 });
  const hrow = psql(`select hire_hours||'|'||(return_date = preferred_date) from bookings where full_name='Hourly QA'`);
  ok('hourly hire: ₦20,000 × 3 hours = ₦60,000, saves 3 hours, return date = pickup date', /₦60,000/.test(hp) && hrow === '3|true', `${hp} | ${hrow}`);
  await p.goto(BASE + '/book/?service=vehicle-hiring&vehicle=suv');
  await p.fill('[name=full_name]', 'NoEmail QA'); await p.fill('[name=phone]', '0809 555 1239'); await p.fill('[name=pickup_location]', 'Ibadan');
  await p.fill('[name=preferred_date]', iso(3)); await p.fill('[name=return_date]', iso(4));
  await p.click('form[data-lnk-form] button[type=submit]');
  const emErr = await p.textContent('[name=email] ~ .hint ~ .error').catch(() => p.textContent('[name=email] ~ .error'));
  ok('vehicle hire requires an email (for the booking confirmation)', /required/i.test(emErr) && !(await p.isVisible('.success-panel')), emErr);
  // other services keep the "not yet confirmed" wording, no bank details
  await p.goto(BASE + '/book/?service=car-detailing');

  // 6d freight form on its own page
  await p.goto(BASE + '/freight-logistics/');
  await p.fill('[name=full_name]', 'Bola Freight QA'); await p.fill('[name=phone]', '+234 911 474 1712');
  await p.fill('[name=pickup_location]', 'Ibadan'); await p.fill('[name=destination]', 'Abeokuta');
  await p.fill('[name=goods_description]', '40 bags of cement'); await p.fill('[name=preferred_date]', iso(1));
  await p.click('form[data-lnk-form] button[type=submit]');
  await p.waitForSelector('.success-panel', { timeout: 8000 });
  const fref = (await p.textContent('.ref-box')).trim();
  ok('freight enquiry saved from service page', psql(`select service_type from bookings where reference='${fref}'`) === 'freight-logistics', fref);

  // 6e detailing + supply chain
  await p.goto(BASE + '/car-detailing/');
  await p.selectOption('[name=detailing_package]', 'Full vehicle detailing'); await p.fill('[name=vehicle_details]', 'Toyota Highlander');
  await p.fill('[name=full_name]', 'Detail QA'); await p.fill('[name=phone]', '07075127282'); await p.fill('[name=pickup_location]', 'Bodija'); await p.fill('[name=preferred_date]', iso(2));
  await p.click('form[data-lnk-form] button[type=submit]'); await p.waitForSelector('.success-panel', { timeout: 8000 });
  await p.goto(BASE + '/supply-chain/');
  await p.selectOption('[name=enquiry_category]', 'Goods movement'); await p.fill('[name=company_name]', 'QA Traders Ltd');
  await p.fill('[name=full_name]', 'Supply QA'); await p.fill('[name=phone]', '08031112222'); await p.fill('[name=preferred_date]', iso(7));
  await p.click('form[data-lnk-form] button[type=submit]'); await p.waitForSelector('.success-panel', { timeout: 8000 });
  ok('detailing and supply chain requests saved', psql("select count(*) from bookings where full_name in ('Detail QA','Supply QA')") === '2');
  const supTxt = await p.textContent('.success-panel');
  ok('other services: no bank details, says not yet confirmed', /not yet a confirmed booking/i.test(supTxt) && !/6162208787/.test(supTxt));

  // 6f contact enquiry
  await p.goto(BASE + '/contact/');
  await p.fill('[name=full_name]', 'Contact QA'); await p.fill('[name=phone]', '08031234567'); await p.fill('[name=email]', 'qa@example.com');
  await p.selectOption('[name=category]', 'Vehicle hiring'); await p.fill('[name=message]', 'Do you have SUVs for next weekend?');
  await p.click('form[data-lnk-form] button[type=submit]'); await p.waitForSelector('.success-panel', { timeout: 8000 });
  const eref = (await p.textContent('.ref-box')).trim();
  ok('contact enquiry saved', psql(`select category from contact_enquiries where reference='${eref}'`) === 'Vehicle hiring', eref);

  // 6g server rejects tampered request -> visible error, nothing saved
  const before = psql('select count(*) from bookings');
  await p.goto(BASE + '/book/?service=vehicle-hiring');
  await p.fill('[name=full_name]', 'Tamper QA'); await p.fill('[name=phone]', '08030000001'); await p.selectOption('[name=vehicle_category]', 'mini-suv');
  await p.fill('[name=pickup_location]', 'Ibadan'); await p.fill('[name=preferred_date]', iso(2)); await p.fill('[name=return_date]', iso(3));
  await p.evaluate(() => { document.querySelectorAll('input[type=date]').forEach(d => d.removeAttribute('min')); document.querySelector('[name=preferred_date]').value = '2020-01-01'; document.querySelector('[name=return_date]').value = '2020-01-02'; });
  await p.evaluate(() => { const f = document.querySelector('form[data-lnk-form]'); f.noValidate = true; window.__orig = HTMLFormElement.prototype; });
  // bypass client validation by calling the API like a script would
  const apiRes = await p.evaluate(async () => { try { await window.LNK.rest('rpc/submit_booking', { method: 'POST', body: { payload: { service_type: 'vehicle-hiring', full_name: 'Tamper', phone: '08030000001', email: 'tamper@example.com', vehicle_category: 'suv', pickup_location: 'x', preferred_date: '2020-01-01', return_date: '2020-01-02' } } }); return 'saved'; } catch (e) { return e.message; } });
  ok('server-side validation rejects past dates even if browser checks are bypassed', /past/.test(apiRes) && psql('select count(*) from bookings') === before, apiRes);

  // 6h backend outage -> error, no success
  await ctx.route(`${FAKE_SB}/rest/v1/rpc/**`, r => r.fulfill({ status: 500, body: '{"message":"boom"}' }));
  await p.goto(BASE + '/contact/');
  await p.fill('[name=full_name]', 'Outage QA'); await p.fill('[name=phone]', '08031234567'); await p.fill('[name=email]', 'qa@example.com');
  await p.selectOption('[name=category]', 'Other'); await p.fill('[name=message]', 'Test');
  await p.click('form[data-lnk-form] button[type=submit]'); await p.waitForTimeout(800);
  ok('database failure shows error, never false success', /couldn’t send/.test(await p.textContent('.form-status')) && !(await p.$('.success-panel')));
  await ctx.close();
}

// 7. Admin page without config shows guidance (and is noindex)
{
  const ctx = await browser.newContext(ctxOpts);
  const p = await ctx.newPage();
  await p.goto(BASE + '/admin/'); await p.waitForTimeout(500);
  const t = await p.textContent('[data-msg-title]');
  const robots = await p.getAttribute('meta[name=robots]', 'content');
  const appHidden = await p.$eval('[data-view="app"]', e => e.hidden);
  ok('admin dashboard hidden until authenticated; not indexed', /not connected/i.test(t) && /noindex/.test(robots) && appHidden);
  await ctx.close();
}

// 8. No secrets shipped to the browser
{
  const out = execFileSync('bash', ['-c', "grep -rIlE 'service_role|sk_live|sk_test|SUPABASE_SERVICE_ROLE_KEY|PAYSTACK_SECRET' /home/claude/lnk/public || true"], { encoding: 'utf8' }).trim();
  ok('no privileged keys in public files', out === '', out);
}

await browser.close();
const failed = results.filter(r => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
