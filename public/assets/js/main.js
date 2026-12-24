/* LNK Imperial Logistics — site interactions (no frameworks) */
(function () {
  'use strict';
  const CFG = window.LNK_CONFIG || {};
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const WA_MESSAGES = {
    general: 'Hello LNK Imperial Logistics Ltd. I would like to enquire about your services. Please provide more information about your available options and pricing.',
    hiring: 'Hello LNK Imperial Logistics Ltd. I would like to enquire about hiring a vehicle. Please share the available vehicle options, pricing and requirements.',
    freight: 'Hello LNK Imperial Logistics Ltd. I would like to enquire about freight trucking for my goods. Please let me know what details you need to provide a quote.',
    detailing: 'Hello LNK Imperial Logistics Ltd. I would like to book or enquire about car detailing. Please share your available detailing options and pricing.',
    supply: 'Hello LNK Imperial Logistics Ltd. I would like to discuss supply chain and logistics support for my business. Please let me know how we can proceed.',
  };

  // ---------------- Shared API (used by forms.js) ----------------
  const LNK = window.LNK = {
    waNumber: (CFG.whatsappNumber || '2347075127282').replace(/\D/g, ''),
    configured: Boolean(CFG.supabaseUrl && CFG.supabaseAnonKey),
    waLink(key, custom) {
      const text = custom || WA_MESSAGES[key] || WA_MESSAGES.general;
      return `https://wa.me/${this.waNumber}?text=${encodeURIComponent(text)}`;
    },
    async rest(path, { method = 'GET', body, timeout = 15000 } = {}) {
      if (!this.configured) throw new Error('not-configured');
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), timeout);
      try {
        const res = await fetch(`${CFG.supabaseUrl.replace(/\/$/, '')}/rest/v1/${path}`, {
          method, signal: ctrl.signal,
          headers: { apikey: CFG.supabaseAnonKey, ...(/^eyJ/.test(CFG.supabaseAnonKey) ? { Authorization: `Bearer ${CFG.supabaseAnonKey}` } : {}), 'Content-Type': 'application/json', Accept: 'application/json' },
          body: body ? JSON.stringify(body) : undefined,
        });
        const text = await res.text();
        const data = text ? JSON.parse(text) : null;
        if (!res.ok) { const e = new Error((data && (data.message || data.hint)) || `HTTP ${res.status}`); e.status = res.status; e.data = data; throw e; }
        return data;
      } finally { clearTimeout(t); }
    },
  };

  function applyWhatsApp() {
    $$('a[data-wa]').forEach(a => { a.href = LNK.waLink(a.dataset.wa); });
  }

  // ---------------- Header / navigation ----------------
  const header = $('[data-header]');
  const transparentHeader = header && header.classList.contains('is-transparent');
  const onScroll = () => {
    if (!header) return;
    const scrolled = window.scrollY > 40;
    header.classList.toggle('is-scrolled', scrolled);
    if (transparentHeader) header.classList.toggle('is-transparent', !scrolled && !document.body.classList.contains('nav-open'));
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  const toggle = $('[data-nav-toggle]');
  if (toggle) {
    toggle.addEventListener('click', () => {
      const open = document.body.classList.toggle('nav-open');
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      if (transparentHeader) header.classList.toggle('is-transparent', !open && window.scrollY <= 40);
    });
    $$('.main-nav a').forEach(a => a.addEventListener('click', () => {
      document.body.classList.remove('nav-open'); toggle.setAttribute('aria-expanded', 'false');
    }));
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && document.body.classList.contains('nav-open')) { toggle.click(); toggle.focus(); }
    });
  }
  $$('.nav-drop').forEach(btn => btn.addEventListener('click', () => {
    const li = btn.closest('.has-drop');
    const open = li.classList.toggle('open');
    btn.setAttribute('aria-expanded', String(open));
  }));
  document.addEventListener('click', e => {
    $$('.has-drop.open').forEach(li => { if (!li.contains(e.target) && window.innerWidth > 1120) { li.classList.remove('open'); $('.nav-drop', li).setAttribute('aria-expanded', 'false'); } });
  });

  // ---------------- Reveal on scroll ----------------
  const reveals = $$('.reveal');
  if ('IntersectionObserver' in window && !reduceMotion) {
    const io = new IntersectionObserver(entries => entries.forEach(en => {
      if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
    }), { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    reveals.forEach(el => io.observe(el));
  } else reveals.forEach(el => el.classList.add('in'));

  // ---------------- Broken image safety net ----------------
  const markFailed = img => { img.classList.add('img-failed'); if (img.parentElement) img.parentElement.classList.add('img-shell'); };
  $$('img').forEach(img => {
    if (img.complete && img.naturalWidth === 0 && img.src) markFailed(img);
    img.addEventListener('error', () => markFailed(img), { once: true });
  });

  // ---------------- Cinematic hero video ----------------
  const hero = $('[data-hero]');
  const video = $('[data-hero-video]');
  if (hero && video && CFG.heroVideo) {
    const saveData = navigator.connection && navigator.connection.saveData;
    if (!reduceMotion && !saveData) {
      const small = window.matchMedia('(max-width: 760px)').matches;
      const src = small ? (CFG.heroVideo.mobile || CFG.heroVideo.desktop) : (CFG.heroVideo.desktop || CFG.heroVideo.mobile);
      if (src) {
        video.muted = true; video.defaultMuted = true; video.playsInline = true;
        video.setAttribute('muted', ''); video.setAttribute('playsinline', ''); video.setAttribute('webkit-playsinline', '');
        video.addEventListener('canplay', () => {
          const p = video.play();
          if (p && p.then) p.then(() => hero.classList.add('video-ready')).catch(() => { /* autoplay blocked: keep fallback image */ });
          else hero.classList.add('video-ready');
        }, { once: true });
        video.addEventListener('error', () => hero.classList.remove('video-ready'));
        video.src = src;
        video.preload = 'auto';
        video.load();
        // Pause when hero is off-screen to save battery on lower-end phones
        if ('IntersectionObserver' in window) {
          new IntersectionObserver(([en]) => {
            if (!hero.classList.contains('video-ready')) return;
            const sc = video.closest('.scene'); (en.isIntersecting && (!sc || sc.classList.contains('is-on'))) ? video.play().catch(() => {}) : video.pause();
          }).observe(hero);
        }
      }
    }
  }

  // ---------------- Cinematic scene reel (home) ----------------
  const cine = $('[data-cinema]');
  if (cine) {
    const scenes = $$('[data-scene]', cine), bars = $$('[data-go]', cine), btn = $('[data-cinema-pause]', cine);
    const vid = $('[data-hero-video]', cine);
    const saveData = navigator.connection && navigator.connection.saveData;
    const clipOf = i => $('video.scene__clip', scenes[i]);
    const loadClip = v => { if (v && !v.src && !reduceMotion && !saveData) { v.src = v.dataset.clipSrc; v.load(); } };
    let cur = 0, timer = null, paused = false, inView = true, left = 0, startedAt = 0;
    const durOf = i => (scenes[i].hasAttribute('data-scene-video') ? 7000 : 5600);
    const restart = el => { el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; };
    function show(i) {
      cur = (i + scenes.length) % scenes.length;
      const d = durOf(cur);
      cine.style.setProperty('--dur', `${d}ms`);
      scenes.forEach((sc, j) => {
        const on = j === cur;
        sc.classList.toggle('is-on', on); sc.setAttribute('aria-hidden', on ? 'false' : 'true');
        const card = $('.scene__card', sc); if (card) card.tabIndex = on ? 0 : -1;
        if (on) $$('.scene__media > img, .scene__media picture img, .w > span, .scene__sub, .scene__card', sc).forEach(restart);
      });
      bars.forEach((b, j) => { b.classList.toggle('done', j < cur); b.classList.toggle('now', j === cur); if (j === cur) restart($('i', b)); });
      if (vid && hero.classList.contains('video-ready')) { if (scenes[cur].contains(vid)) { vid.currentTime = 0; vid.play().catch(() => {}); } else vid.pause(); }
      // photo clips: play the one on screen from the start, pause the rest, fetch the next one early
      scenes.forEach((sc, j) => { const v = clipOf(j); if (!v) return; if (j === cur) { loadClip(v); try { v.currentTime = 0; } catch (e) { /* not loaded yet */ } if (!paused && inView) v.play().catch(() => {}); } else v.pause(); });
      loadClip(clipOf((cur + 1) % scenes.length));
      schedule(d);
    }
    function schedule(ms) { clearTimeout(timer); left = ms; startedAt = Date.now(); if (!paused && inView && !reduceMotion) timer = setTimeout(() => show(cur + 1), ms); }
    function hold() { clearTimeout(timer); left = Math.max(400, left - (Date.now() - startedAt)); }
    function setPaused(p) {
      paused = p; cine.classList.toggle('is-paused', p);
      btn.textContent = p ? 'Play' : 'Pause'; btn.setAttribute('aria-label', p ? 'Play the slideshow' : 'Pause the slideshow');
      const c = clipOf(cur);
      if (p) { hold(); if (vid) vid.pause(); if (c) c.pause(); } else { schedule(left); if (vid && scenes[cur].contains(vid) && hero.classList.contains('video-ready')) vid.play().catch(() => {}); if (c && c.src) c.play().catch(() => {}); }
    }
    btn.addEventListener('click', () => setPaused(!paused));
    bars.forEach(b => b.addEventListener('click', () => show(+b.dataset.go)));
    if ('IntersectionObserver' in window) new IntersectionObserver(([en]) => {
      inView = en.isIntersecting;
      const c = clipOf(cur);
      if (!inView) { hold(); cine.classList.add('is-paused'); if (c) c.pause(); }
      else if (!paused) { cine.classList.remove('is-paused'); schedule(left); if (c && c.src) c.play().catch(() => {}); }
    }, { threshold: 0.25 }).observe(cine);
    if (reduceMotion) { setPaused(true); btn.hidden = true; }
    show(0);
  }

  // ---------------- Model picker: swipe through the models in a class, then book one ----------------
  const VEH = (() => { try { return JSON.parse(document.getElementById('lnk-vehicles').textContent); } catch (e) { return {}; } })();
  window.LNK_VEHICLES = VEH;
  const SCRIPT_SRC = (document.currentScript && document.currentScript.src) || ($('script[src*="assets/js/main.js"]') || {}).src || '';
  const SITE_ROOT = SCRIPT_SRC ? new URL('../../', SCRIPT_SRC).href : '/';
  const pageUrl = p => SITE_ROOT + p + (/\.html$/.test(location.pathname) ? 'index.html' : '');
  window.LNKpageUrl = pageUrl;
  let picker = null;
  function buildPicker() {
    picker = document.createElement('div');
    picker.className = 'picker'; picker.hidden = true;
    picker.setAttribute('role', 'dialog'); picker.setAttribute('aria-modal', 'true'); picker.setAttribute('aria-labelledby', 'picker-title');
    picker.innerHTML = `<div class="picker__box">
      <button type="button" class="picker__close" aria-label="Close">×</button>
      <div class="picker__head"><span class="eyebrow" data-p-type></span><h2 id="picker-title" data-p-name></h2><p class="picker__hint">Swipe or use the arrows to see each model</p></div>
      <div class="picker__stage"><div class="picker__track" data-p-track></div>
        <button type="button" class="picker__nav prev" aria-label="Previous model">‹</button><button type="button" class="picker__nav next" aria-label="Next model">›</button></div>
      <div class="picker__info"><div><strong data-p-model></strong><span data-p-count></span></div><span class="picker__price" data-p-price></span></div>
      <div class="picker__thumbs" data-p-thumbs role="tablist" aria-label="Models"></div>
      <div class="picker__actions"><a class="btn" data-p-book href="#">Book this car</a><p class="picker__note">Photos show example models. Colour and year depend on availability; you can choose a preferred colour on the form.</p></div>
    </div>`;
    document.body.appendChild(picker);
    const track = $('[data-p-track]', picker);
    picker.addEventListener('click', e => { if (e.target === picker || e.target.closest('.picker__close')) closePicker(); });
    $('.prev', picker).addEventListener('click', () => go(picker._i - 1));
    $('.next', picker).addEventListener('click', () => go(picker._i + 1));
    let t; track.addEventListener('scroll', () => { clearTimeout(t); t = setTimeout(() => { const i = Math.round(track.scrollLeft / track.clientWidth); if (i !== picker._i) setActive(i); }, 60); }, { passive: true });
    document.addEventListener('keydown', e => {
      if (picker.hidden) return;
      if (e.key === 'Escape') closePicker();
      if (e.key === 'ArrowRight') go(picker._i + 1);
      if (e.key === 'ArrowLeft') go(picker._i - 1);
    });
  }
  function setActive(i) {
    const v = picker._v, n = v.models.length;
    i = Math.max(0, Math.min(n - 1, i)); picker._i = i;
    const [, label] = v.models[i];
    $('[data-p-model]', picker).textContent = label;
    $('[data-p-count]', picker).textContent = n > 1 ? `${i + 1} of ${n}` : '';
    const book = $('[data-p-book]', picker);
    book.textContent = `Book this ${label}`;
    book.href = `${pageUrl('book/')}?service=vehicle-hiring&vehicle=${encodeURIComponent(picker._slug)}&model=${encodeURIComponent(label)}`;
    $$('[data-p-thumbs] button', picker).forEach((b, j) => { b.setAttribute('aria-selected', String(j === i)); b.classList.toggle('on', j === i); });
    $('.prev', picker).disabled = i === 0; $('.next', picker).disabled = i === n - 1;
  }
  function go(i) { const track = $('[data-p-track]', picker); i = Math.max(0, Math.min(picker._v.models.length - 1, i)); track.scrollTo({ left: i * track.clientWidth, behavior: reduceMotion ? 'auto' : 'smooth' }); setActive(i); }
  function openPicker(slug, start = 0, opener) {
    const v = VEH[slug]; if (!v) return;
    if (!picker) buildPicker();
    picker._v = v; picker._slug = slug; picker._opener = opener;
    $('[data-p-type]', picker).textContent = v.type;
    $('[data-p-name]', picker).textContent = v.name;
    $('[data-p-price]', picker).textContent = v.price ? `${v.price} per trip` : 'Price on request';
    $('[data-p-track]', picker).innerHTML = v.models.map(([src, label]) => `<figure><img src="${src}.jpg" srcset="${src}-640.jpg 640w, ${src}.jpg 1600w" sizes="(max-width: 760px) 92vw, 860px" alt="${escapeHtml(label)}" decoding="async"></figure>`).join('');
    $('[data-p-thumbs]', picker).innerHTML = v.models.length > 1 ? v.models.map(([src, label], i) => `<button type="button" role="tab" aria-label="${escapeHtml(label)}"><img src="${src}-640.jpg" alt="" loading="lazy"><span>${escapeHtml(label)}</span></button>`).join('') : '';
    $$('[data-p-thumbs] button', picker).forEach((b, i) => b.addEventListener('click', () => go(i)));
    $('.picker__hint', picker).hidden = v.models.length < 2;
    $$('.picker__nav', picker).forEach(b => { b.hidden = v.models.length < 2; });
    picker.hidden = false; document.body.classList.add('picker-open');
    requestAnimationFrame(() => { $('[data-p-track]', picker).scrollLeft = start * $('[data-p-track]', picker).clientWidth; setActive(start); $('.picker__close', picker).focus(); });
  }
  function closePicker() { picker.hidden = true; document.body.classList.remove('picker-open'); if (picker._opener && picker._opener.focus) picker._opener.focus(); }
  window.LNKopenPicker = openPicker;
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-pick]'); if (!el || e.target.closest('a')) return;
    const on = $$('img.slide', el).findIndex(im => im.classList.contains('is-on'));
    openPicker(el.dataset.pick, Math.max(0, on), el);
  });
  document.addEventListener('keydown', e => { const el = e.target.closest && e.target.closest('[data-pick]'); if (el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openPicker(el.dataset.pick, 0, el); } });

  // ---------------- Lightbox ----------------
  const lb = $('[data-lightbox]');
  let lbItems = [], lbIndex = 0, lastFocus = null;
  function openLb(items, index) {
    lbItems = items; lbIndex = index; lastFocus = document.activeElement;
    showLb(); lb.classList.add('open'); document.body.style.overflow = 'hidden';
    $('[data-lb-close]', lb).focus();
  }
  function showLb() {
    const it = lbItems[lbIndex];
    const im = $('[data-lb-img]', lb);
    im.src = it.dataset.full; im.alt = it.dataset.caption || '';
    $('[data-lb-cap]', lb).textContent = it.dataset.caption || '';
  }
  function closeLb() { lb.classList.remove('open'); document.body.style.overflow = ''; if (lastFocus) lastFocus.focus(); }
  if (lb) {
    $('[data-lb-close]', lb).addEventListener('click', closeLb);
    $('[data-lb-prev]', lb).addEventListener('click', () => { lbIndex = (lbIndex - 1 + lbItems.length) % lbItems.length; showLb(); });
    $('[data-lb-next]', lb).addEventListener('click', () => { lbIndex = (lbIndex + 1) % lbItems.length; showLb(); });
    lb.addEventListener('click', e => { if (e.target === lb) closeLb(); });
    document.addEventListener('keydown', e => {
      if (!lb.classList.contains('open')) return;
      if (e.key === 'Escape') closeLb();
      if (e.key === 'ArrowRight') $('[data-lb-next]', lb).click();
      if (e.key === 'ArrowLeft') $('[data-lb-prev]', lb).click();
    });
    let touchX = null;
    lb.addEventListener('touchstart', e => { touchX = e.touches[0].clientX; }, { passive: true });
    lb.addEventListener('touchend', e => {
      if (touchX === null) return;
      const dx = e.changedTouches[0].clientX - touchX;
      if (Math.abs(dx) > 50) $(dx < 0 ? '[data-lb-next]' : '[data-lb-prev]', lb).click();
      touchX = null;
    });
  }
  function bindGallery(root) {
    root.addEventListener('click', e => {
      const btn = e.target.closest('[data-gallery-item]');
      if (!btn || !lb) return;
      const visible = $$('[data-gallery-item]', root).filter(el => el.style.display !== 'none');
      openLb(visible, visible.indexOf(btn));
    });
  }
  $$('[data-gallery]').forEach(bindGallery);

  // Gallery filter
  $$('[data-gallery-filter]').forEach(chip => chip.addEventListener('click', () => {
    $$('[data-gallery-filter]').forEach(c => c.setAttribute('aria-pressed', String(c === chip)));
    const f = chip.dataset.galleryFilter;
    $$('[data-gallery-full] [data-gallery-item]').forEach(it => { it.style.display = (f === 'all' || it.dataset.cat === f) ? '' : 'none'; });
  }));

  // Fleet filter + search
  function applyFleetFilter() {
    const active = $('[data-fleet-filter][aria-pressed="true"]');
    const f = active ? active.dataset.fleetFilter : 'all';
    const q = ($('[data-fleet-search]') || {}).value ? $('[data-fleet-search]').value.trim().toLowerCase() : '';
    let shown = 0;
    $$('[data-fleet-grid] [data-fleet-item]').forEach(card => {
      const ok = (f === 'all' || card.dataset.filter === f) && (!q || card.dataset.name.includes(q));
      card.style.display = ok ? '' : 'none';
      if (ok) { shown++; card.classList.add('in'); }
    });
    const empty = $('[data-fleet-empty]');
    if (empty) empty.style.display = shown ? 'none' : 'block';
  }
  $$('[data-fleet-filter]').forEach(chip => chip.addEventListener('click', () => {
    $$('[data-fleet-filter]').forEach(c => c.setAttribute('aria-pressed', String(c === chip)));
    applyFleetFilter();
  }));
  const fs = $('[data-fleet-search]');
  if (fs) fs.addEventListener('input', applyFleetFilter);


  // ---------------- Expanding service panels ----------------
  $$('[data-panels]').forEach(group => {
    const panels = $$('.panel', group);
    const activate = panel => panels.forEach(pn => {
      const on = pn === panel;
      pn.classList.toggle('is-active', on);
      const hit = $('.panel__hit', pn); if (hit) hit.setAttribute('aria-expanded', String(on));
    });
    panels.forEach(pn => {
      const hit = $('.panel__hit', pn);
      if (hit) hit.addEventListener('click', () => activate(pn));
      // Desktop: expand on hover as well
      pn.addEventListener('mouseenter', () => { if (window.matchMedia('(hover: hover) and (min-width: 761px)').matches) activate(pn); });
    });
  });

  // ---------------- Quick booking bar → full booking form ----------------
  const qb = $('[data-quickbook]');
  if (qb) {
    const d = qb.elements.date;
    if (d) { const t = new Date(); t.setMinutes(t.getMinutes() - t.getTimezoneOffset()); d.min = t.toISOString().slice(0, 10); }
    qb.addEventListener('submit', e => {
      e.preventDefault();
      const params = new URLSearchParams();
      ['service', 'name', 'phone', 'date'].forEach(k => { const v = (qb.elements[k].value || '').trim(); if (v) params.set(k, v); });
      const base = qb.getAttribute('data-book-url') || '/book/';
      location.href = `${base}?${params.toString()}#enquiry`;
    });
  }




  // ---------------- Moving photos: slow zoom/pan on car & service photos ----------------
  if (!reduceMotion) {
    const liveSel = ['.fleet-card__img', '.frame:not(.no-motion)', '.service-block__img', '.gallery-item', '.process__img'];
    const liveObs = 'IntersectionObserver' in window ? new IntersectionObserver(entries => entries.forEach(en => en.target.classList.toggle('is-live', en.isIntersecting)), { rootMargin: '80px' }) : null;
    let n = 0;
    window.LNKlive = root => {
      $$(liveSel.join(','), root).forEach(el => {
        if (el.classList.contains('live-img')) return;
        el.classList.add('live-img', ['v1', 'v2', 'v3'][n++ % 3]);
        if (liveObs) liveObs.observe(el); else el.classList.add('is-live');
      });
    };
    window.LNKlive(document);
  } else window.LNKlive = () => {};

  // ---------------- Self-moving vehicle carousel ----------------
  function initMarquee(box) {
    if (box._marquee) return; box._marquee = true;
    const track = $('[data-marquee-track]', box);
    $$('img', track).forEach(i => { i.loading = 'eager'; });  // avoid empty cards while it moves
    const speed = window.innerWidth < 760 ? 0.45 : 0.6;   // pixels per frame
    let paused = false, resumeT = null, pos = box.scrollLeft;
    const half = () => track.scrollWidth / 2;
    const pause = () => { paused = true; clearTimeout(resumeT); };
    const resume = (ms = 1800) => { clearTimeout(resumeT); resumeT = setTimeout(() => { paused = false; pos = box.scrollLeft; }, ms); };
    box.addEventListener('mouseenter', pause);
    box.addEventListener('mouseleave', () => resume(400));
    box.addEventListener('focusin', pause);
    box.addEventListener('focusout', () => resume());
    box.addEventListener('touchstart', pause, { passive: true });
    box.addEventListener('touchend', () => resume(2500), { passive: true });
    // Mouse drag to scroll on desktop
    let dragX = null, startLeft = 0, moved = false;
    box.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') return; dragX = e.clientX; startLeft = box.scrollLeft; moved = false; box.classList.add('dragging'); });
    window.addEventListener('pointermove', e => { if (dragX === null) return; const dx = e.clientX - dragX; if (Math.abs(dx) > 4) moved = true; box.scrollLeft = startLeft - dx; });
    window.addEventListener('pointerup', () => { if (dragX === null) return; dragX = null; box.classList.remove('dragging'); pos = box.scrollLeft; });
    box.addEventListener('click', e => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
    // Wrap around seamlessly (the card list is duplicated)
    box.addEventListener('scroll', () => {
      const h = half();
      if (box.scrollLeft >= h) { box.scrollLeft -= h; pos = box.scrollLeft; }
      else if (box.scrollLeft <= 0 && paused) { box.scrollLeft += h; pos = box.scrollLeft; }
    }, { passive: true });
    // Prev / next buttons in the same section
    const section = box.closest('section');
    const step = () => ($('.fleet-card', track)?.getBoundingClientRect().width || 360) + 24;
    const nudge = dir => { pause(); box.scrollBy({ left: dir * step(), behavior: 'smooth' }); resume(3000); };
    section && $$('[data-marquee-prev]', section).forEach(b => b.addEventListener('click', () => nudge(-1)));
    section && $$('[data-marquee-next]', section).forEach(b => b.addEventListener('click', () => nudge(1)));
    if (reduceMotion) return; // no auto-movement; still swipeable and has buttons
    let visible = true;
    if ('IntersectionObserver' in window) new IntersectionObserver(([en]) => { visible = en.isIntersecting; }).observe(box);
    const tick = () => {
      if (!paused && visible && dragX === null) {
        pos += speed;
        if (pos >= half()) pos -= half();
        box.scrollLeft = pos;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  $$('[data-marquee]').forEach(initMarquee);

  // ---------------- Price list tabs ----------------
  function initPriceTabs(root) {
    const tabs = $$('[role=tab]', root);
    const select = tab => tabs.forEach(t => {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1;
      const panel = document.getElementById(t.getAttribute('aria-controls'));
      if (panel) panel.hidden = !on;
    });
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => select(t));
      t.addEventListener('keydown', e => {
        const k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (k) { e.preventDefault(); const n = tabs[(i + k + tabs.length) % tabs.length]; n.focus(); select(n); }
      });
    });
  }
  $$('[data-price-tabs]').forEach(initPriceTabs);

  // ---------------- Class cards: slideshow of the models in each class ----------------
  function initSlides(root = document) {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    $$('[data-slides]', root).forEach((box, n) => {
      if (box._slides) return; box._slides = true;
      const imgs = $$('img.slide', box), dots = $$('.slide-dots i', box), label = $('[data-slide-label]', box);
      if (imgs.length < 2) return;
      imgs.forEach(im => { im.loading = 'eager'; });
      let i = 0, timer = null;
      const show = k => {
        i = (k + imgs.length) % imgs.length;
        imgs.forEach((im, j) => im.classList.toggle('is-on', j === i));
        dots.forEach((d, j) => d.classList.toggle('on', j === i));
        if (label) { const alt = imgs[i].getAttribute('alt') || ''; label.textContent = imgs[i].dataset.label || alt.split(',')[0] || label.textContent; }
      };
      imgs.forEach(im => { im.dataset.label = (im.getAttribute('alt') || '').split(',')[0]; });
      // clones in the carousel have empty alt: copy labels from the matching original card
      if (!imgs[0].dataset.label) { const twin = $$('[data-slides]').find(b => b !== box && $$('img.slide', b).length === imgs.length && $('img.slide', b).dataset.label && $('img.slide', b).src === imgs[0].src); if (twin) $$('img.slide', twin).forEach((im, j) => { imgs[j].dataset.label = im.dataset.label; }); }
      if (reduce) return;
      const start = () => { if (!timer) timer = setInterval(() => show(i + 1), 3400); };
      const stop = () => { clearInterval(timer); timer = null; };
      setTimeout(() => {
        if ('IntersectionObserver' in window) new IntersectionObserver(es => es.forEach(e => (e.isIntersecting ? start() : stop())), { threshold: 0.2 }).observe(box);
        else start();
      }, (n % 3) * 1100);
    });
  }
  window.LNKslides = initSlides;
  initSlides();

  // ---------------- Animated phone booking demo ----------------
  const phone = $('[data-phone-demo]');
  if (phone) {
    const views = $$('.app-view', phone);
    const label = $('[data-phone-label]', phone);
    const dot = $('.tap-dot', phone);
    const screen = $('.phone__screen', phone);
    const steps = $$('[data-phone-steps] details');
    let step = 0, timers = [], running = false, pausedUntil = 0;
    const wait = ms => new Promise(r => timers.push(setTimeout(r, ms)));
    const clear = () => { timers.forEach(clearTimeout); timers = []; };
    function tapAt(el) {
      if (!el) return Promise.resolve();
      const s = screen.getBoundingClientRect(), r = el.getBoundingClientRect();
      dot.style.left = `${r.left - s.left + r.width / 2}px`; dot.style.top = `${r.top - s.top + r.height / 2}px`;
      dot.classList.add('show');
      return wait(750).then(() => { dot.classList.add('press'); el.classList.add('pressed'); return wait(260); })
        .then(() => { dot.classList.remove('press'); el.classList.remove('pressed'); return wait(200); })
        .then(() => dot.classList.remove('show'));
    }
    async function typeInto(el) {
      const text = el.dataset.type; el.textContent = ''; el.classList.add('typing');
      for (const ch of text) { el.textContent += ch; await wait(55 + Math.random() * 45); }
      el.classList.remove('typing');
    }
    function show(i, fromUser) {
      step = i;
      views.forEach((v, k) => { v.classList.toggle('is-on', k === i); v.classList.toggle('is-off', k < i); });
      label.textContent = `Step ${i + 1} of 4`;
      steps.forEach((d, k) => { d.classList.toggle('is-current', k === i); if (k === i && !fromUser) d.open = true; });
      // reset per-view state
      $$('.app-input', views[1]).forEach(el => { if (i !== 1) el.textContent = i > 1 ? el.dataset.type : ''; });
      $$('.bubble, .app-status', views[3]).forEach(el => el.classList.toggle('show', false));
    }
    async function play(i) {
      show(i);
      if (i === 0) { await wait(1200); await tapAt($('.tap-target', views[0])); await wait(300); }
      if (i === 1) { await wait(500); for (const el of $$('.app-input', views[1])) await typeInto(el); await wait(400); await tapAt($('.tap-target', views[1])); }
      if (i === 2) { await wait(2600); await tapAt($('.tap-target', views[2])); }
      if (i === 3) { const els = $$('.bubble, .app-status', views[3]); for (const el of els) { await wait(900); el.classList.add('show'); } await wait(2600); }
    }
    async function loop() {
      if (running) return; running = true;
      while (running) {
        if (Date.now() < pausedUntil) { await wait(500); continue; }
        await play(step);
        if (!running) break;
        step = (step + 1) % views.length;
      }
    }
    function stop() { running = false; clear(); }
    if (reduceMotion) {
      // Static: show the confirmation screen fully, steps clickable
      show(2);
    } else if ('IntersectionObserver' in window) {
      new IntersectionObserver(([en]) => { en.isIntersecting ? loop() : stop(); }, { threshold: 0.35 }).observe(phone);
    } else loop();
    // Clicking a step in the list jumps the phone to that screen
    steps.forEach((d, k) => d.querySelector('summary').addEventListener('click', () => {
      stop(); show(k, true);
      if (k === 1) $$('.app-input', views[1]).forEach(el => { el.textContent = el.dataset.type; });
      if (k === 3) $$('.bubble, .app-status', views[3]).forEach(el => el.classList.add('show'));
      pausedUntil = Date.now() + 6000;
      if (!reduceMotion) setTimeout(() => { step = (k + 1) % views.length; loop(); }, 6000);
    }));
  }

  applyWhatsApp();

  // ---------------- Live data from Supabase (optional) ----------------
  const escapeHtml = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toIntl = n => { const d = String(n).replace(/\D/g, ''); return d.startsWith('234') ? `+${d}` : d.startsWith('0') ? `+234${d.slice(1)}` : `+${d}`; };
  const prettyPhone = n => { const d = String(n).replace(/\D/g, ''); const l = d.startsWith('234') ? `0${d.slice(3)}` : d; return l.length === 11 ? `${l.slice(0, 4)} ${l.slice(4, 7)} ${l.slice(7)}` : n; };

  async function hydrate() {
    if (!LNK.configured) return;
    try {
      const rows = await LNK.rest('website_settings?select=key,value&is_public=eq.true');
      const st = Object.fromEntries((rows || []).map(r => [r.key, r.value]));
      LNK.settings = st;
      if (st.whatsapp_number) { LNK.waNumber = String(st.whatsapp_number).replace(/\D/g, ''); applyWhatsApp(); }
      ['phone_primary', 'phone_secondary'].forEach(k => {
        if (!st[k]) return;
        $$(`[data-setting-tel="${k}"]`).forEach(a => {
          a.href = `tel:${toIntl(st[k])}`;
          const hasIcon = a.querySelector('svg');
          if (hasIcon) a.lastChild.textContent = ` Call ${prettyPhone(st[k])}`; else a.textContent = prettyPhone(st[k]);
        });
      });
      if (st.address) $$('[data-setting="address"]').forEach(el => { el.textContent = st.address; });
      ['bank_name', 'bank_account_number', 'bank_account_name'].forEach(k => { if (st[k]) $$(`[data-setting="${k}"]`).forEach(el => { el.textContent = st[k]; }); });
      if (st.email) {
        $$('[data-setting-mail="email"]').forEach(a => { a.href = `mailto:${st.email}`; a.textContent = st.email; });
        $$('[data-email-row]').forEach(el => { el.hidden = false; });
      }
      if (st.opening_hours) {
        $$('[data-setting="opening_hours"]').forEach(el => { el.textContent = st.opening_hours; });
        $$('[data-hours-row]').forEach(el => { el.hidden = false; });
      }
      const socials = [['facebook_url', 'Facebook'], ['instagram_url', 'Instagram'], ['tiktok_url', 'TikTok'], ['linkedin_url', 'LinkedIn']].filter(([k]) => st[k] && /^https:\/\//.test(st[k]));
      if (socials.length) $$('[data-socials]').forEach(box => {
        // Keep the built-in icons; only update the links that staff changed in Settings
        socials.forEach(([k, label]) => { const a = box.querySelector(`a[aria-label$="${label}"]`); if (a) a.href = st[k]; });
        box.hidden = false;
      });
    } catch (e) { /* keep built-in verified defaults */ }

    // Admin-edited text blocks
    const cmsEls = $$('[data-cms]');
    if (cmsEls.length) {
      try {
        const keys = cmsEls.map(el => el.dataset.cms);
        const rows = await LNK.rest(`site_content?select=key,value&key=in.(${keys.map(k => `"${k}"`).join(',')})`);
        const map = Object.fromEntries((rows || []).map(r => [r.key, r.value]));
        cmsEls.forEach(el => { if (map[el.dataset.cms]) el.textContent = map[el.dataset.cms]; });
      } catch (e) { /* defaults stay */ }
    }

    // Verified testimonials (only shown when published by an admin)
    const tBox = $('[data-testimonials]');
    if (tBox) {
      try {
        const rows = await LNK.rest('testimonials?select=customer_name,customer_context,quote&is_published=eq.true&order=sort_order.asc,created_at.desc&limit=6');
        if (rows && rows.length) {
          tBox.innerHTML = rows.map(t => `<figure class="testimonial reveal in"><blockquote>“${escapeHtml(t.quote)}”</blockquote><cite>${escapeHtml(t.customer_name)}</cite>${t.customer_context ? `<div style="color:#5A6477;font-size:.88rem">${escapeHtml(t.customer_context)}</div>` : ''}</figure>`).join('');
          $('[data-testimonials-section]').hidden = false;
        }
      } catch (e) { /* section stays hidden */ }
    }

    // Vehicles managed in Admin > Vehicles
    const grid = $('[data-fleet-grid]'), tracks = $$('[data-marquee-track]');
    if (grid || tracks.length) {
      try {
        const rows = await LNK.rest('vehicle_categories?select=*&is_active=eq.true&order=sort_order.asc');
        if (rows && rows.length) {
          const builtSlides = {};
          $$('[data-fleet-item]').forEach(c => { const sl = $('[data-slides]', c), a = $('a[href*="vehicle="]', c); if (sl && a) { const slug = new URL(a.href, location.href).searchParams.get('vehicle'); if (slug && !builtSlides[slug]) builtSlides[slug] = { html: sl.innerHTML, first: $('img', sl).getAttribute('src') }; } });
          const money = v => v.price_amount ? `₦${Number(v.price_amount).toLocaleString('en-NG')}<small> / ${escapeHtml((v.price_unit || 'per day').replace('per ', ''))}</small>` : (v.price_display ? escapeHtml(v.price_display) : 'Price on request');
          const card = (v, clone) => {
            const specs = [];
            if (v.type_label) specs.push(escapeHtml(v.type_label));
            if (v.passenger_capacity) specs.push(`${Number(v.passenger_capacity)} seats`);
            if (v.transmission) specs.push(escapeHtml(v.transmission));
            if (v.air_conditioning === true) specs.push('Air conditioning');
            if (v.model && v.model !== v.name) specs.push(escapeHtml(v.model));
            return `<article class="fleet-card in" ${clone ? 'aria-hidden="true"' : ''} data-fleet-item data-filter="${escapeHtml(v.filter_group || 'cars')}" data-name="${escapeHtml(((v.name || '') + ' ' + (v.type_label || '') + ' ' + (v.description || '')).toLowerCase())}">
              ${builtSlides[v.slug] && (!v.image_url || String(v.image_url).includes('/assets/img/')) ? `<div class="fleet-card__img" data-slides>${builtSlides[v.slug].html}</div>` : `<div class="fleet-card__img"><img src="${escapeHtml(v.image_url)}" alt="${clone ? '' : escapeHtml(v.image_alt || v.name)}" loading="lazy">${v.type_label ? `<span class="tag">${escapeHtml(v.type_label)}</span>` : ''}</div>`}
              <div class="fleet-card__body"><h3>${escapeHtml(v.name)}</h3><p>${escapeHtml(v.description || '')}</p><ul class="specs">${specs.map(x => `<li>${x}</li>`).join('')}</ul>
              <div class="fleet-card__foot"><span class="price">${money(v)}</span><a class="btn btn--sm" href="/book/?service=vehicle-hiring&vehicle=${encodeURIComponent(v.slug)}"${clone ? ' tabindex="-1"' : ''}>Book this vehicle</a></div></div></article>`;
          };
          if (grid) { grid.innerHTML = rows.map(v => card(v, false)).join(''); applyFleetFilter(); }
          tracks.forEach(t => { t.innerHTML = rows.map(v => card(v, false)).join('') + rows.map(v => card(v, true)).join(''); });
          window.LNKlive && window.LNKlive(document);
          initSlides(document);
        }
      } catch (e) { /* built-in vehicles stay */ }
    }

    // Route price lists managed in Admin > Price list (one tab per vehicle class)
    const ptables = $$('[data-price-table]');
    if (ptables.length) {
      try {
        const rows = await LNK.rest('route_prices?select=vehicle_class,route,destination,price_min,price_max&is_active=eq.true&order=sort_order.asc');
        if (rows && rows.length) {
          const n = v => `₦${Number(v).toLocaleString('en-NG')}`;
          const rng = r => (!r.price_max || Number(r.price_max) === Number(r.price_min)) ? n(r.price_min) : `${n(r.price_min)} – ${n(r.price_max)}`;
          ptables.forEach(ul => {
            const mine = rows.filter(r => r.vehicle_class.toLowerCase() === (ul.dataset.class || '').toLowerCase());
            if (!mine.length) return;
            const first = ul.querySelector('a.btn');
            const base = first ? first.getAttribute('href').split('&dest=')[0] : `/book/?service=vehicle-hiring&vehicle=${ul.dataset.slug}&from=Ibadan`;
            ul.innerHTML = mine.map(r => { const hr = r.destination === 'Hourly'; return `<li${hr ? ' class="is-hourly"' : ''}><span class="route">${escapeHtml(hr ? 'Within Ibadan, by the hour' : r.route)}</span><span class="amt">${rng(r)}${hr ? ' <small>/ hour</small>' : ''}</span><a class="btn btn--sm" href="${escapeHtml(base)}&dest=${encodeURIComponent(r.destination)}" aria-label="Book ${escapeHtml(r.vehicle_class)}: ${escapeHtml(r.route)}">Book</a></li>`; }).join('');
            const tab = document.getElementById(`pt-${ul.dataset.slug}`);
            const low = Math.min(...mine.filter(r => r.destination !== 'Hourly').map(r => Number(r.price_min)));
            if (tab && tab.querySelector('small')) tab.querySelector('small').textContent = `from ${n(low)}`;
          });
        }
      } catch (e) { /* built-in price list stays */ }
    }

    // Gallery managed in admin
    const gal = $('[data-gallery-full]');
    if (gal) {
      try {
        const rows = await LNK.rest('gallery_images?select=*&is_published=eq.true&order=sort_order.asc,created_at.desc');
        if (rows && rows.length) {
          gal.innerHTML = rows.map(g => `<button type="button" class="gallery-item" data-gallery-item data-cat="${escapeHtml(g.category)}" data-full="${escapeHtml(g.image_url)}" data-caption="${escapeHtml(g.alt_text)}"><img src="${escapeHtml(g.image_url)}" alt="${escapeHtml(g.alt_text)}" loading="lazy"><span class="cap">${escapeHtml(g.caption || g.alt_text)}</span></button>`).join('');
        }
      } catch (e) { /* static gallery stays */ }
    }
  }
  hydrate();
})();
