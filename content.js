(function () {
  'use strict';

  const STORE_KEY = 'ngf_ali_mode';
  const MODES = ['ALL', 'HIDE CHOICE', 'HIDE BUNDLES', 'HIDE BOTH'];
  const COLORS = ['#5f6368', '#9c27b0', '#ff6b35', '#d93025'];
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
  // these over time). The first one was verified on a live Hebrew search page on 2026-12-05.
  const CHOICE_IMG_IDS = [
    'Sae0c0600de94452098cffef4d35d77a1E',
    'S1887a285b60743859ac7bdbfca5e0896Z'
  ];

  let mode = Math.max(0, MODES.indexOf(localStorage.getItem(STORE_KEY)));

  // An attribute plus a stylesheet rule survives the site rewriting a card's class or style
  const style = document.createElement('style');
  style.textContent = DEBUG
    ? `[${HIDE_ATTR}]{outline:3px solid red !important;}`
    : `[${HIDE_ATTR}]{display:none !important;}`;
  (document.head || document.documentElement).appendChild(style);

  // Numeric product id from a link, or null
  function itemId(link) {
    const m = (link.getAttribute('href') || '').match(/\/item\/(?:[^/]*\/)?(\d{6,})/);
    return m ? m[1] : null;
  }

  // Generic fallback: walk up until the parent holds links to more than one DISTINCT product
  function getCardFallback(link) {
    if (!itemId(link)) return null;
    let node = link;
    while (node.parentElement && node.parentElement !== document.body) {
      const parent = node.parentElement;
      const ids = new Set();
      parent.querySelectorAll('a[href*="/item/"]').forEach((a) => {
        const x = itemId(a);
        if (x) ids.add(x);
      });
      if (ids.size > 1) return node;
      node = parent;
    }
    return null;
  }

  function findCards() {
    const cards = new Set(document.querySelectorAll(CELL_SELECTOR));
    if (cards.size === 0) {
      document.querySelectorAll(CARD_SELECTOR).forEach((c) => cards.add(c.closest(CELL_SELECTOR) || c));
    }
    if (cards.size === 0) {
      document.querySelectorAll('a[href*="/item/"], a[href*="BundleDeals"]').forEach((a) => {
        const c = getCardFallback(a);
        if (c) cards.add(c);
      });
    }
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

  function shouldHide(card) {
    const hideChoice = mode === 1 || mode === 3;
    const hideBundles = mode === 2 || mode === 3;
    return (hideChoice && isChoice(card)) || (hideBundles && isBundle(card));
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

  // Floating cycle button
  const btn = document.createElement('button');
  btn.style.cssText = [
    'position:fixed', 'bottom:20px', 'right:20px', 'z-index:2147483647',
    'padding:10px 16px', 'border:none', 'border-radius:8px', 'cursor:pointer',
    'font:bold 13px sans-serif', 'color:#fff', 'box-shadow:0 2px 8px rgba(0,0,0,.4)'
  ].join(';');

  let hiddenCount = 0;
  function updateCount() {
    hiddenCount = document.querySelectorAll(`[${HIDE_ATTR}]`).length;
    renderButton();
  }

  function renderButton() {
    btn.textContent = MODES[mode] + (mode && hiddenCount ? ` (${hiddenCount})` : '');
    btn.style.background = COLORS[mode];
  }

  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    mode = (mode + 1) % MODES.length;
    localStorage.setItem(STORE_KEY, MODES[mode]);
    apply();
  });

  document.body.appendChild(btn);
  renderButton();

  // Re-apply on infinite scroll, paging and in-place card changes (debounced).
  // Ignore our own button and attribute changes.
  let timer = null;
  new MutationObserver((mutations) => {
    const relevant = mutations.some((m) => {
      if (m.target === btn || btn.contains(m.target)) return false;
      if (m.type === 'attributes') return m.attributeName === 'href';
      if (m.type === 'characterData') return true;
      return Array.from(m.addedNodes).some((n) => n.nodeType === 1 && n !== btn);
    });
    if (!relevant) return;
    clearTimeout(timer);
    timer = setTimeout(apply, 200);
  }).observe(document.body, {
    childList: true, subtree: true, characterData: true,
    attributes: true, attributeFilter: ['href']
  });

  window.addEventListener('pageshow', () => setTimeout(apply, 200));
  window.addEventListener('popstate', () => setTimeout(apply, 200));

  apply();
})();
