(function () {
  'use strict';

  const STORE_KEY = 'ngf_ali_opts';
  // Each filter is an independent checkbox in the menu that opens when the button is clicked
  const FILTERS = [
    { key: 'choice', label: 'Hide Choice', color: '#9c27b0' },
    { key: 'bundles', label: 'Hide Bundle deals', color: '#ff6b35' },
    { key: 'brand', label: 'Hide Brand+', color: '#1a73e8' }
  ];
  const HIDE_ATTR = 'data-ngf-hide';

  // Debug: true outlines matched cards in red instead of hiding them
  const DEBUG = false;

  // Search result grid cell, then the inner card link as a fallback
  const CELL_SELECTOR = '.search-item-card-wrapper-gallery, .search-item-card-wrapper';
  const CARD_SELECTOR = '.search-card-item';

  // Bundle cards link to .../BundleDeals2?productIds=... instead of /item/<id>.html,
  // which does not depend on the page language
  const BUNDLE_LINK = 'a[href*="BundleDeals"]';
  const BUNDLE_TEXTS = [
    'bundle deal', 'pack deals', 'packs de ofertas', 'ofertas de paquete',
    'pacotes de ofertas', 'offres groupées', '组合优惠', 'バンドル', '번들', 'מבצעי מארזים'
  ];

  // Known Choice badge image fingerprints (part of the badge image URL; AliExpress changes
  // these over time). Verified on live search pages on 2026-12-05:
  //  - S135d2af8... (110x42): Choice badge on the "new--titleIcon" layout (aliexpress.com)
  //  - S1887a285... (154x64): Choice badge on the "tag--imgStyle" layout (aliexpress.us)
  // Note: Sae0c0600... is the Brand+ badge, not Choice, so it must not be listed here.
  const CHOICE_IMG_IDS = [
    'S135d2af8d57840b28092ceba069bdb6c4',
    'S1887a285b60743859ac7bdbfca5e0896Z'
  ];

  // Brand+ badge image fingerprint (verified on aliexpress.com, 2026-12-05)
  const BRAND_IMG_IDS = ['Sae0c0600de94452098cffef4d35d77a1E', 'Sca1bcdd'];

  const opts = { choice: false, bundles: false, brand: false };
  try { Object.assign(opts, JSON.parse(localStorage.getItem(STORE_KEY) || '{}')); } catch (e) { /* ignore */ }

  // An attribute plus a stylesheet rule survives the site rewriting a card's class or style
  const style = document.createElement('style');
  style.textContent = DEBUG
    ? `[${HIDE_ATTR}]{outline:3px solid red !important;}`
    : `[${HIDE_ATTR}]{display:none !important;}`;
  (document.head || document.documentElement).appendChild(style);

  // Numeric product id from a link, or null
  function itemId(link) {
    // Normal product links carry the id in the path; bundle links carry it in productIds=<id>:<sku>
    const href = link.getAttribute('href') || '';
    const m = href.match(/\/item\/(?:[^/]*\/)?(\d{6,})/) || href.match(/productIds=(\d{6,})/);
    return m ? m[1] : null;
  }

  // Generic fallback: walk up until the parent holds links to more than one DISTINCT product
  function getCardFallback(link) {
    if (!itemId(link)) return null;
    let node = link;
    while (node.parentElement && node.parentElement !== document.body) {
      const parent = node.parentElement;
      const ids = new Set();
      parent.querySelectorAll('a[href*="/item/"], a[href*="BundleDeals"]').forEach((a) => {
        const x = itemId(a);
        if (x) ids.add(x);
      });
      if (ids.size > 1) return node;
      node = parent;
    }
    return null;
  }

  function findCards() {
    // Search result cells first
    const cards = new Set(document.querySelectorAll(CELL_SELECTOR));
    document.querySelectorAll(CARD_SELECTOR).forEach((c) => cards.add(c.closest(CELL_SELECTOR) || c));
    // Then product cards anywhere else on the page (for example the "More to love" and
    // recommendation sections on store and item pages), found from their product links
    document.querySelectorAll('a[href*="/item/"], a[href*="BundleDeals"]').forEach((a) => {
      if (a.closest(CELL_SELECTOR) || a.closest(CARD_SELECTOR)) return;
      const c = getCardFallback(a);
      if (c) cards.add(c);
    });
    return cards;
  }

  // Choice badge: known image fingerprint, then generic image / text / class hints
  function isChoice(card) {
    if (CHOICE_IMG_IDS.some((id) => card.querySelector(`img[src*="${id}"]`))) return true;
    for (const img of card.querySelectorAll('img')) {
      const src = (img.currentSrc || img.src || '').toLowerCase();
      const alt = (img.alt || '').toLowerCase();
      if (src.includes('choice') || alt.includes('choice')) return true;
    }
    for (const el of card.querySelectorAll('span, div, i, em')) {
      if (el.children.length === 0 && el.textContent.trim().toLowerCase() === 'choice') return true;
    }
    return !!card.querySelector('[class*="choice" i]');
  }

  function isBundle(card) {
    if (card.querySelector(BUNDLE_LINK)) return true;
    const text = card.textContent.toLowerCase();
    return BUNDLE_TEXTS.some((t) => text.includes(t));
  }

  // Brand+ badge: known image ids, or any other small png badge in the card that is not Choice
  // (the badge image id differs between page languages, so the size check covers unknown variants)
  function isBrandPlus(card) {
    if (BRAND_IMG_IDS.some((id) => card.querySelector(`img[src*="${id}"]`))) return true;
    for (const img of card.querySelectorAll('img')) {
      const src = img.currentSrc || img.src || '';
      if ((img.alt || '').toLowerCase().includes('brand+')) return true;
      if (!/\/kf\/S[0-9a-f]{20,}[A-Za-z]\.png/i.test(src)) continue;
      if (CHOICE_IMG_IDS.some((id) => src.includes(id))) continue;
      const w = img.naturalWidth, h = img.naturalHeight;
      if (h >= 38 && h <= 66 && w >= 90 && w <= 170) return true;
    }
    return false;
  }

  function shouldHide(card) {
    return (opts.choice && isChoice(card)) || (opts.bundles && isBundle(card)) || (opts.brand && isBrandPlus(card));
  }

  // Read each card fresh on every pass: AliExpress reuses card nodes for other products
  // when paging, so a cached verdict would hide the wrong items.
  function apply() {
    findCards().forEach((card) => {
      if (shouldHide(card)) card.setAttribute(HIDE_ATTR, '1');
      else card.removeAttribute(HIDE_ATTR);
    });
    updateCount();
  }

  // Floating button with a small menu of checkboxes
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;bottom:20px;right:20px;z-index:2147483647;font:13px sans-serif;display:flex;flex-direction:column;align-items:flex-end;gap:8px';

  const panel = document.createElement('div');
  panel.style.cssText = 'display:none;background:#fff;color:#202124;border-radius:10px;padding:10px 14px;box-shadow:0 2px 12px rgba(0,0,0,.4);min-width:190px';
  const boxes = {};
  let masterCb = null;
  function syncBoxes() {
    FILTERS.forEach((f) => { boxes[f.key].checked = !!opts[f.key]; });
    masterCb.checked = FILTERS.every((f) => opts[f.key]);
  }

  // "Hide all" master checkbox: ticks or clears every filter at once
  const masterRow = document.createElement('label');
  masterRow.style.cssText = 'display:flex;align-items:center;gap:8px;padding:6px 0 8px;cursor:pointer;font-weight:bold;border-bottom:1px solid #dadce0;margin-bottom:4px';
  masterCb = document.createElement('input');
  masterCb.type = 'checkbox';
  masterCb.style.cssText = 'width:18px;height:18px;margin:0;cursor:pointer;accent-color:#d93025';
  masterCb.addEventListener('change', () => {
    FILTERS.forEach((f) => { opts[f.key] = masterCb.checked; });
    localStorage.setItem(STORE_KEY, JSON.stringify(opts));
    syncBoxes();
    apply();
  });
  masterRow.append(masterCb, document.createTextNode('Hide all'));
  panel.appendChild(masterRow);

  FILTERS.forEach((f) => {
    const row = document.createElement('label');
    row.style.cssText = 'display:flex;align-items:center;gap:8px;padding:6px 0;cursor:pointer;font-weight:bold';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    boxes[f.key] = cb;
    cb.style.cssText = `width:18px;height:18px;margin:0;cursor:pointer;accent-color:${f.color}`;
    cb.addEventListener('change', () => {
      opts[f.key] = cb.checked;
      localStorage.setItem(STORE_KEY, JSON.stringify(opts));
      syncBoxes();
      apply();
    });
    const dot = document.createElement('span');
    dot.style.cssText = `width:10px;height:10px;border-radius:50%;background:${f.color}`;
    row.append(cb, dot, document.createTextNode(f.label));
    panel.appendChild(row);
  });

  const btn = document.createElement('button');
  btn.style.cssText = [
    'padding:10px 16px', 'border:none', 'border-radius:8px', 'cursor:pointer',
    'font:bold 13px sans-serif', 'color:#fff', 'box-shadow:0 2px 8px rgba(0,0,0,.4)'
  ].join(';');
  box.append(panel, btn);
  syncBoxes();

  let hiddenCount = 0;
  function updateCount() {
    // Count only outermost hidden cards, so a card nested inside another hidden card is not counted twice
    hiddenCount = Array.from(document.querySelectorAll(`[${HIDE_ATTR}]`))
      .filter((el) => !el.parentElement || !el.parentElement.closest(`[${HIDE_ATTR}]`)).length;
    renderButton();
  }

  function renderButton() {
    const active = FILTERS.filter((f) => opts[f.key]);
    btn.textContent = active.length
      ? `Filter ON (${hiddenCount} hidden)`
      : 'Filter OFF';
    btn.style.background = active.length ? '#d93025' : '#5f6368';
  }

  // Diagnostic report (Shift+click on the button): lists the small badge images of the first
  // cards, split into hidden and visible, and copies the report to the clipboard.
  function badgeInfo(card) {
    return Array.from(card.querySelectorAll('img'))
      .map((im) => ({ src: (im.currentSrc || im.src || '').replace(/^https?:\/\//, ''), cls: String(im.className || '').slice(0, 40) }))
      .filter((x) => x.src && !/\.(jpg|jpeg|webp|avif)/i.test(x.src.split('/').pop()) && !/\/(48x48|64x64|702x72)\.png/.test(x.src))
      .map((x) => `${x.cls} | ${x.src.split('/').slice(-2).join('/')}`);
  }

  function diagnostic() {
    const cards = Array.from(findCards());
    const describe = (c, i) => ({
      i,
      hidden: c.hasAttribute(HIDE_ATTR),
      text: c.textContent.replace(/\s+/g, ' ').trim().slice(0, 50),
      choiceDetected: isChoice(c),
      badges: badgeInfo(c)
    });
    const rows = cards.slice(0, 14).map(describe);
    const report = JSON.stringify({
      url: location.href.slice(0, 120),
      lang: document.documentElement.lang,
      options: opts,
      cards: cards.length,
      hidden: cards.filter((c) => c.hasAttribute(HIDE_ATTR)).length,
      firstCards: rows
    }, null, 1);
    console.log('[ali-hide-choice diagnostic]', report);
    const done = () => { btn.textContent = 'Report copied'; setTimeout(renderButton, 2000); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(report).then(done, () => { btn.textContent = 'Copy failed (see console)'; setTimeout(renderButton, 3000); });
    } else {
      const ta = document.createElement('textarea');
      ta.value = report;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      done();
    }
  }

  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.shiftKey) { diagnostic(); return; }
    panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
  });

  // Close the menu when clicking elsewhere on the page
  document.addEventListener('click', (e) => {
    if (!box.contains(e.target)) panel.style.display = 'none';
  });

  document.body.appendChild(box);
  renderButton();

  // Re-apply on infinite scroll, paging and in-place card changes (debounced).
  // Ignore our own button and attribute changes.
  let timer = null;
  new MutationObserver((mutations) => {
    const relevant = mutations.some((m) => {
      if (box.contains(m.target)) return false;
      // AliExpress re-renders cards in place (sorting, paging), swapping link and image attributes
      if (m.type === 'attributes') return true;
      if (m.type === 'characterData') return true;
      return Array.from(m.addedNodes).some((n) => n.nodeType === 1 && n !== box);
    });
    if (!relevant) return;
    clearTimeout(timer);
    timer = setTimeout(apply, 200);
  }).observe(document.body, {
    childList: true, subtree: true, characterData: true,
    attributes: true, attributeFilter: ['href', 'src', 'srcset']
  });

  // Safety net: re-check every 2 seconds in case an in-place update was not observed
  setInterval(apply, 2000);

  window.addEventListener('pageshow', () => setTimeout(apply, 200));
  window.addEventListener('popstate', () => setTimeout(apply, 200));

  apply();
})();
