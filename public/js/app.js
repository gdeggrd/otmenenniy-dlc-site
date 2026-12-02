'use strict';

/* ==========================================================================
   oTmenenniyDLC website — SPA
   ========================================================================== */

const app = document.getElementById('app');
const toastRoot = document.getElementById('toast-root');
const modalRoot = document.getElementById('modal-root');

const LS = {
  lang: 'otd.lang',
  theme: 'otd.theme',
};

const state = {
  lang: localStorage.getItem(LS.lang) || 'ru',
  theme: localStorage.getItem(LS.theme) || 'dark',
  user: null,
  config: {
    funpayUrl: 'https://funpay.com/users/20461076/',
    telegramUrl: 'https://t.me/otmenenniy1337',
    siteName: 'oTmenenniyDLC',
    downloadTitle: 'oTmenenniyDLC-Setup-1.0.0.exe',
  },
  route: 'home',
  showHwid: false,
};

/* ------------------------------------------------------------------ */
/* i18n                                                                */
/* ------------------------------------------------------------------ */

function t(key, vars) {
  const dict = window.I18N[state.lang] || window.I18N.ru;
  let value = dict[key] ?? window.I18N.ru[key] ?? key;
  if (vars) {
    for (const [name, val] of Object.entries(vars)) {
      value = value.replaceAll(`{${name}}`, String(val));
    }
  }
  return value;
}

function setLang(lang) {
  state.lang = lang === 'en' ? 'en' : 'ru';
  localStorage.setItem(LS.lang, state.lang);
  document.documentElement.lang = state.lang;
  render();
}

/* ------------------------------------------------------------------ */
/* Theme                                                               */
/* ------------------------------------------------------------------ */

function setTheme(theme) {
  state.theme = theme === 'light' ? 'light' : 'dark';
  localStorage.setItem(LS.theme, state.theme);
  document.documentElement.dataset.theme = state.theme;
  render();
}

/* ------------------------------------------------------------------ */
/* Utilities                                                           */
/* ------------------------------------------------------------------ */

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function qs(sel, root = document) { return root.querySelector(sel); }
function qsa(sel, root = document) { return Array.from(root.querySelectorAll(sel)); }

function fmtDate(iso) {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat(state.lang === 'ru' ? 'ru-RU' : 'en-GB', {
      day: '2-digit', month: '2-digit', year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return '—';
  }
}

function daysLeft(iso) {
  if (!iso) return 0;
  return Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86400000));
}

function roleClass(role) {
  const value = String(role || '').toUpperCase();
  if (value === 'BETA') return 'beta';
  if (value === 'ADMIN') return 'admin';
  return '';
}

function maskHwid(hwid) {
  if (!hwid) return '—';
  if (state.showHwid) return hwid;
  if (hwid.length <= 10) return `${hwid.slice(0, 2)}••••${hwid.slice(-2)}`;
  return `${hwid.slice(0, 6)}${'•'.repeat(Math.min(14, hwid.length - 10))}${hwid.slice(-4)}`;
}

class ApiError extends Error {
  constructor(message, code) {
    super(message);
    this.code = code;
  }
}

async function api(path, options = {}) {
  const opts = { credentials: 'same-origin', ...options };
  opts.headers = { Accept: 'application/json', ...(options.headers || {}) };
  if (opts.body && typeof opts.body !== 'string') {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(opts.body);
  }
  let response;
  try {
    response = await fetch(path, opts);
  } catch {
    throw new ApiError(t('error.network'), 'network');
  }
  let data = {};
  try { data = await response.json(); } catch { /* empty */ }
  if (!response.ok) {
    throw new ApiError(data.error || t('error.generic'), data.code);
  }
  return data;
}

/* ------------------------------------------------------------------ */
/* Icons                                                               */
/* ------------------------------------------------------------------ */

const S = 'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"';

const I = {
  arrowRight: `<svg viewBox="0 0 24 24" ${S}><path d="M5 12h14M13 6l6 6-6 6"/></svg>`,
  arrowLeft: `<svg viewBox="0 0 24 24" ${S}><path d="M19 12H5M11 6l-6 6 6 6"/></svg>`,
  download: `<svg viewBox="0 0 24 24" ${S}><path d="M12 3v12m0 0 4-4m-4 4-4-4"/><path d="M4 19h16"/></svg>`,
  user: `<svg viewBox="0 0 24 24" ${S}><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>`,
  lock: `<svg viewBox="0 0 24 24" ${S}><rect x="4" y="10" width="16" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>`,
  eye: `<svg viewBox="0 0 24 24" ${S}><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.6"/></svg>`,
  eyeOff: `<svg viewBox="0 0 24 24" ${S}><path d="m3 3 18 18"/><path d="M10.6 6.2A10.8 10.8 0 0 1 12 6c6.5 0 10 6 10 6a17 17 0 0 1-3 3.6M6.2 6.7A17.2 17.2 0 0 0 2 12s3.5 6 10 6a10.6 10.6 0 0 0 4.2-.8"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>`,
  check: `<svg viewBox="0 0 24 24" ${S}><path d="m4 12.5 5 5L20 6.5"/></svg>`,
  copy: `<svg viewBox="0 0 24 24" ${S}><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M15 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h3"/></svg>`,
  key: `<svg viewBox="0 0 24 24" ${S}><circle cx="8" cy="8" r="4"/><path d="m11 11 9 9m-3-3 2-2m-5-1 2-2"/></svg>`,
  shield: `<svg viewBox="0 0 24 24" ${S}><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3Z"/><path d="m8.5 12 2.5 2.5 4.5-5"/></svg>`,
  calendar: `<svg viewBox="0 0 24 24" ${S}><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4m8-4v4"/></svg>`,
  id: `<svg viewBox="0 0 24 24" ${S}><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 10h4M7 14h7M16 10h1M16 14h1"/></svg>`,
  tag: `<svg viewBox="0 0 24 24" ${S}><path d="M3 12V5a2 2 0 0 1 2-2h7l9 9-9 9-9-9Z"/><circle cx="8" cy="8" r="1.4"/></svg>`,
  pencil: `<svg viewBox="0 0 24 24" ${S}><path d="M4 20h4L20 8l-4-4L4 16v4Z"/><path d="m14 6 4 4"/></svg>`,
  logout: `<svg viewBox="0 0 24 24" ${S}><path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4"/><path d="M15 8l4 4-4 4M9 12h10"/></svg>`,
  image: `<svg viewBox="0 0 24 24" ${S}><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9" r="1.6"/><path d="m4 18 5-5 4 4 3-3 4 4"/></svg>`,
  telegram: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M21.8 4.3 18.7 19c-.2 1-.9 1.3-1.7.8l-4.6-3.4-2.2 2.1c-.2.2-.4.4-.9.4l.3-4.7 8.5-7.7c.4-.3-.1-.5-.6-.2L6.9 12.5 2.4 11c-1-.3-1-1 .2-1.5L20 3c.8-.3 1.5.2 1.8 1.3Z"/></svg>`,
  close: `<svg viewBox="0 0 24 24" ${S}><path d="M6 6l12 12M18 6 6 18"/></svg>`,
  spark: `<svg viewBox="0 0 24 24" ${S}><path d="M12 3v4m0 10v4M3 12h4m10 0h4M5.6 5.6l2.8 2.8m7.2 7.2 2.8 2.8m0-12.8-2.8 2.8M8.4 15.6l-2.8 2.8"/></svg>`,
  moon: `<svg viewBox="0 0 24 24" ${S}><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z"/></svg>`,
  sun: `<svg viewBox="0 0 24 24" ${S}><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4m0-14.2-1.4 1.4M6.3 17.7l-1.4 1.4"/></svg>`,
  refresh: `<svg viewBox="0 0 24 24" ${S}><path d="M20 11a8 8 0 0 0-14.7-4.4L3 9"/><path d="M3 4v5h5M4 13a8 8 0 0 0 14.7 4.4L21 15"/><path d="M21 20v-5h-5"/></svg>`,
  external: `<svg viewBox="0 0 24 24" ${S}><path d="M14 4h6v6M20 4l-9 9"/><path d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/></svg>`,
  clock: `<svg viewBox="0 0 24 24" ${S}><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>`,
  gamepad: `<svg viewBox="0 0 24 24" ${S}><rect x="2.5" y="7" width="19" height="11" rx="5"/><path d="M7 11v4M5 13h4M15.5 12h.01M18 14h.01"/></svg>`,
  layers: `<svg viewBox="0 0 24 24" ${S}><path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/></svg>`,
  zap: `<svg viewBox="0 0 24 24" ${S}><path d="M13 2 4 14h6l-1 8 9-12h-6l1-8Z"/></svg>`,
  cpu: `<svg viewBox="0 0 24 24" ${S}><rect x="7" y="7" width="10" height="10" rx="1.5"/><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M9 1v3m6-3v3M9 20v3m6-3v3M1 9h3m-3 6h3m16-6h3m-3 6h3"/></svg>`,
  snow: `<svg viewBox="0 0 24 24" ${S}><path d="M12 2v20M3.3 7l17.4 10M20.7 7 3.3 17"/><path d="m9 4 3 3 3-3M9 20l3-3 3 3M4.8 9.6 8.6 10l.4-3.8M19.2 14.4 15.4 14l-.4 3.8M19.2 9.6 15.4 10l-.4-3.8M4.8 14.4l3.8-.4.4 3.8"/></svg>`,
  info: `<svg viewBox="0 0 24 24" ${S}><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.5h.01"/></svg>`,
  alert: `<svg viewBox="0 0 24 24" ${S}><path d="M12 3 2.5 20h19L12 3Z"/><path d="M12 9v5M12 17h.01"/></svg>`,
};

let boltCounter = 0;

/** Orange? No — the brand lightning bolt with a frost gradient. */
function boltMark() {
  const id = `boltGrad${++boltCounter}`;
  return `<svg viewBox="0 0 32 40" aria-hidden="true">
    <defs>
      <linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#66e2ff"/>
        <stop offset="0.5" stop-color="#4f9bff"/>
        <stop offset="1" stop-color="#9368ff"/>
      </linearGradient>
    </defs>
    <path d="M18 1 4 22h11l-3 17L30 15H18l2-14Z" fill="url(#${id})"/>
    <path d="M18 1 4 22h7L19 7l-1-6Z" fill="#ffffff" opacity="0.26"/>
  </svg>`;
}

function santaHat() {
  return `<svg class="brand-hat" viewBox="0 0 44 40" aria-hidden="true">
    <path d="M8 28C7 15 18 5 33 7c-6 4-8 10-5.5 20Z" fill="#d84a4a"/>
    <path d="M8 28C7 15 18 5 33 7c-3 2-5 4.5-6.2 7.2C22 12 13 17 12.8 28Z" fill="#ef6666" opacity="0.55"/>
    <path d="M5 26.5c8-3.4 18-3.2 30 0l-1.6 6.2c-10-3-20-3-28.2 0Z" fill="#ffffff"/>
    <circle cx="35.5" cy="9.5" r="5.4" fill="#ffffff"/>
    <circle cx="34" cy="8" r="3.4" fill="#f3f8ff"/>
  </svg>`;
}

/* ------------------------------------------------------------------ */
/* Toasts and modals                                                   */
/* ------------------------------------------------------------------ */

function toast(message, type = 'info') {
  const icon = type === 'success' ? I.check : type === 'error' ? I.alert : I.info;
  const node = document.createElement('div');
  node.className = `toast ${type}`;
  node.innerHTML = `${icon}<span>${escapeHtml(message)}</span>`;
  toastRoot.appendChild(node);
  setTimeout(() => {
    node.classList.add('out');
    setTimeout(() => node.remove(), 240);
  }, 3800);
}

function openModal(html, options = {}) {
  closeModal();
  const wrap = document.createElement('div');
  wrap.className = 'modal-backdrop';
  wrap.innerHTML = `<div class="modal" role="dialog" aria-modal="true" style="position:relative">
      <button class="modal-close" data-modal-close aria-label="${escapeHtml(t('common.close'))}">${I.close}</button>
      ${html}
    </div>`;
  wrap.addEventListener('mousedown', (event) => {
    if (event.target === wrap && options.closable !== false) closeModal();
  });
  modalRoot.appendChild(wrap);
  document.body.style.overflow = 'hidden';
  return wrap;
}

function closeModal() {
  modalRoot.innerHTML = '';
  document.body.style.overflow = '';
}

function bindModalClose() {
  qsa('[data-modal-close]').forEach((btn) => btn.addEventListener('click', closeModal));
}

/* ------------------------------------------------------------------ */
/* Header / footer                                                     */
/* ------------------------------------------------------------------ */

function navHTML() {
  const user = state.user;
  const links = [
    { key: 'home', label: 'nav.home', hash: '#/' },
    { key: 'products', label: 'nav.products', hash: '#/products' },
    { key: 'community', label: 'nav.community', scroll: 'community' },
  ];
  return `<header class="nav" id="nav">
    <div class="container nav-inner">
      <a class="brand" href="#/" aria-label="oTmenenniyDLC">
        <span class="brand-mark">${boltMark()}${santaHat()}</span>
        <span class="brand-name">oTmenenniyDLC</span>
      </a>
      <nav class="nav-links" aria-label="Main">
        ${links.map((link) => `<a class="nav-link ${state.route === link.key ? 'active' : ''}" href="${link.hash}" ${link.scroll ? `data-scroll="${link.scroll}"` : ''}>${t(link.label)}</a>`).join('')}
      </nav>
      <div class="nav-actions">
        <button class="theme-toggle" data-theme-toggle aria-label="theme">
          ${state.theme === 'dark' ? I.sun : I.moon}
        </button>
        <div class="lang-switch" role="group" aria-label="Language">
          <button data-lang="ru" class="${state.lang === 'ru' ? 'active' : ''}">RU</button>
          <button data-lang="en" class="${state.lang === 'en' ? 'active' : ''}">EN</button>
        </div>
        ${user ? `
          <a class="btn btn-ghost btn-sm auth-desktop" href="#/cabinet">${I.user}${escapeHtml(user.nickname)}</a>
          <button class="icon-btn" data-logout aria-label="${escapeHtml(t('nav.logout'))}" title="${escapeHtml(t('nav.logout'))}">${I.logout}</button>
        ` : `
          <a class="btn btn-ghost btn-sm auth-desktop" href="#/login">${t('nav.login')}</a>
          <a class="btn btn-primary btn-sm" href="#/register">${t('nav.register')}</a>
        `}
      </div>
    </div>
  </header>`;
}

function footerHTML() {
  const user = state.user;
  return `<footer class="footer">
    <div class="container">
      <div class="footer-inner">
        <div class="footer-brand">
          <a class="brand" href="#/"><span class="brand-mark">${boltMark()}</span><span class="brand-name">oTmenenniyDLC</span></a>
          <p>${t('footer.tagline')}</p>
        </div>
        <div class="footer-col">
          <h4>${t('footer.nav')}</h4>
          <a href="#/">${t('nav.home')}</a>
          <a href="#/products">${t('nav.products')}</a>
        </div>
        <div class="footer-col">
          <h4>${t('footer.account')}</h4>
          ${user ? `
            <a href="#/cabinet">${t('footer.profile')}</a>
            <a href="#/" data-logout>${t('nav.logout')}</a>
          ` : `
            <a href="#/login">${t('nav.login')}</a>
            <a href="#/register">${t('nav.register')}</a>
          `}
        </div>
        <div class="footer-col">
          <h4>${t('footer.community')}</h4>
          <a href="${state.config.telegramUrl}" target="_blank" rel="noopener">${I.telegram}${t('footer.telegram')}${I.external}</a>
        </div>
      </div>
      <div class="footer-bottom">
        <span>${t('footer.rights')}</span>
        <div class="footer-bottom-links">
          <a href="#/" data-soon="privacy">${t('footer.privacy')}</a>
          <a href="#/" data-soon="terms">${t('footer.terms')}</a>
        </div>
      </div>
    </div>
  </footer>`;
}

/* ------------------------------------------------------------------ */
/* Products data                                                       */
/* ------------------------------------------------------------------ */

const PRODUCTS = [
  {
    id: '30', price: 400, periodKey: 'products.per30', sub: '30 days',
    badge: null, featured: false, forever: false, beta: false,
    features: ['f1', 'f2', 'f3', 'f4', 'f5'],
  },
  {
    id: '90', price: 550, periodKey: 'products.per90', sub: '90 days',
    badge: 'products.popular', featured: true, forever: false, beta: false,
    features: ['f1', 'f2', 'f3', 'f4', 'f5'],
  },
  {
    id: 'life', price: 700, periodKey: 'products.foreverLabel', sub: 'lifetime',
    badge: 'products.best', featured: false, forever: true, beta: false,
    features: ['f1', 'f2', 'f3', 'f4', 'f5'],
  },
  {
    id: 'beta', price: 1100, periodKey: 'products.betaLabel', sub: 'beta lifetime',
    badge: 'products.beta', featured: false, forever: true, beta: true,
    features: ['beta.f1', 'beta.f2', 'beta.f3', 'beta.f4', 'beta.f5'],
  },
];

function productPeriod(id) {
  if (id === '30') return state.lang === 'ru' ? '30 дней' : '30 days';
  if (id === '90') return state.lang === 'ru' ? '90 дней' : '90 days';
  return t('common.forever');
}

function productFeatures(product) {
  return product.features.map((key) => {
    let value;
    if (key === 'f1') value = t('products.f1', { period: productPeriod(product.id) });
    else value = t(`products.${key}`);
    return `<li>${I.check}<span>${escapeHtml(value)}</span></li>`;
  }).join('');
}

function productCard(product, compact = false) {
  return `<article class="product-card ${product.featured ? 'featured' : ''}">
    <div class="product-top">
      <span class="product-bolt">${boltMark()}</span>
      ${product.badge ? `<span class="product-badge ${product.beta ? 'beta' : ''}">${t(product.badge)}</span>` : ''}
    </div>
    <h3 class="product-name">oTmenenniyDLC</h3>
    <p class="product-sub">${product.beta ? 'beta + lifetime' : product.forever ? 'lifetime' : `${product.id} days`}</p>
    <div class="product-price">
      <b>${product.price}</b><span class="cur">₽</span>
      <span class="per">${t(product.periodKey)}</span>
    </div>
    <ul class="product-features">${compact ? '' : productFeatures(product)}</ul>
    <a class="btn ${product.featured ? 'btn-primary' : 'btn-ghost'} btn-block" href="${state.config.funpayUrl}" target="_blank" rel="noopener">
      ${t('products.buy')}${I.arrowRight}
    </a>
  </article>`;
}

/* ------------------------------------------------------------------ */
/* Pages                                                               */
/* ------------------------------------------------------------------ */

function homePage() {
  const user = state.user;
  return `<main class="page">
    <section class="container hero">
      <div class="hero-copy">
        <span class="hero-badge"><span class="dot"></span>${t('home.eyebrow')}</span>
        <h1 class="hero-title">oTmenenniyDLC</h1>
        <div class="hero-actions">
          <a class="btn btn-primary btn-lg" href="#/products">${I.zap}${t('home.ctaBuy')}</a>
          ${user
            ? `<a class="btn btn-ghost btn-lg" href="#/cabinet">${I.user}${t('home.ctaCabinet')}</a>`
            : `<a class="btn btn-ghost btn-lg" href="#/login">${I.user}${t('nav.login')}</a>`}
        </div>
      </div>
    </section>

    <section class="container section">
      <div class="section-head">
        <div>
          <span class="eyebrow">${t('home.featuresEyebrow')}</span>
          <h2 class="section-title">${t('home.featuresTitle')}</h2>
        </div>
      </div>
      <div class="features-grid">
        <article class="feature-card">
          <div class="feature-icon">${I.gamepad}</div>
          <h3>${t('home.feature1.title')}</h3>
          <p>${t('home.feature1.text')}</p>
        </article>
        <article class="feature-card">
          <div class="feature-icon">${I.shield}</div>
          <h3>${t('home.feature2.title')}</h3>
          <p>${t('home.feature2.text')}</p>
        </article>
        <article class="feature-card">
          <div class="feature-icon">${I.zap}</div>
          <h3>${t('home.feature3.title')}</h3>
          <p>${t('home.feature3.text')}</p>
        </article>
      </div>
    </section>

    <section class="container section" id="products-preview">
      <div class="section-head">
        <div>
          <span class="eyebrow">${t('home.productsEyebrow')}</span>
          <h2 class="section-title">${t('home.productsTitle')}</h2>
          <p class="section-sub">${t('home.productsSubtitle')}</p>
        </div>
        <a class="btn btn-ghost btn-sm" href="#/products">${t('home.productsAll')}${I.arrowRight}</a>
      </div>
      <div class="products-grid">${PRODUCTS.map((p) => productCard(p)).join('')}</div>
    </section>

    <section class="container section" id="community">
      <div class="section-head">
        <div>
          <span class="eyebrow">${t('home.communityEyebrow')}</span>
          <h2 class="section-title">${t('home.communityTitle')}</h2>
          <p class="section-sub">${t('home.communitySubtitle')}</p>
        </div>
      </div>
      <div class="split">
        <article class="community-card">
          <div class="community-icon">${I.telegram}</div>
          <h3>${t('home.telegramTitle')}</h3>
          <p>${t('home.telegramText')}</p>
          <a class="btn btn-primary" href="${state.config.telegramUrl}" target="_blank" rel="noopener">${I.telegram}${t('home.telegramBtn')}${I.arrowRight}</a>
        </article>
        <div class="steps">
          <div class="step"><span class="step-num">01</span><div><h4>${t('home.how1.title')}</h4><p>${t('home.how1.text')}</p></div></div>
          <div class="step"><span class="step-num">02</span><div><h4>${t('home.how2.title')}</h4><p>${t('home.how2.text')}</p></div></div>
          <div class="step"><span class="step-num">03</span><div><h4>${t('home.how3.title')}</h4><p>${t('home.how3.text')}</p></div></div>
        </div>
      </div>
    </section>
  </main>`;
}

function productsPage() {
  return `<main class="page">
    <section class="container section" style="padding-top:24px">
      <span class="eyebrow">${t('home.productsEyebrow')}</span>
      <h1 class="section-title" style="font-size:clamp(32px,4vw,46px)">${t('products.title')}</h1>
      <p class="section-sub">${t('products.subtitle')}</p>
      <div class="products-grid" style="margin-top:28px">${PRODUCTS.map((p) => productCard(p)).join('')}</div>
      <div class="feature-card" style="margin-top:22px;display:flex;gap:14px;align-items:flex-start">
        <div class="feature-icon" style="margin:0;flex:none">${I.info}</div>
        <p style="margin:0;font-size:13px;line-height:1.6;color:var(--muted)">${t('products.note')}</p>
      </div>
    </section>

    <section class="container section">
      <div class="section-head">
        <div>
          <span class="eyebrow">${t('home.howEyebrow')}</span>
          <h2 class="section-title">${t('products.howTitle')}</h2>
        </div>
      </div>
      <div class="steps" style="grid-template-columns:repeat(3,1fr)" id="product-steps">
        <div class="step"><span class="step-num">01</span><div><h4>${t('products.step1.title')}</h4><p>${t('products.step1.text')}</p></div></div>
        <div class="step"><span class="step-num">02</span><div><h4>${t('products.step2.title')}</h4><p>${t('products.step2.text')}</p></div></div>
        <div class="step"><span class="step-num">03</span><div><h4>${t('products.step3.title')}</h4><p>${t('products.step3.text')}</p></div></div>
      </div>
    </section>
  </main>`;
}

function authInput({ id, label, icon, type = 'text', placeholder, autocomplete, action = '' }) {
  return `<div class="field">
    <label class="field-label" for="${id}">${label}</label>
    <div class="input-wrap">
      ${icon}
      <input id="${id}" name="${id}" type="${type}" placeholder="${escapeHtml(placeholder)}" autocomplete="${autocomplete}" spellcheck="false">
      ${action}
    </div>
  </div>`;
}

function eyeButton(target) {
  return `<button class="input-action" type="button" data-eye="${target}" aria-label="${escapeHtml(t('auth.showPassword'))}">${I.eye}</button>`;
}

function registerPage() {
  return `<main class="page">
    <div class="container auth-wrap">
      <div class="auth-card">
        <a class="back-link" href="#/">${I.arrowLeft}${t('common.backHome')}</a>
        <h1 class="auth-title">${t('auth.registerTitle')}</h1>
        <p class="auth-sub">${t('auth.registerSubtitle')}</p>
        <div class="form-error" id="form-error"></div>
        <form id="register-form" novalidate>
          ${authInput({ id: 'nickname', label: t('auth.nickname'), icon: `<svg class="lead" viewBox="0 0 24 24" ${S}>${I.user.replace(/^<svg[^>]*>|<\/svg>$/g, '')}</svg>`, placeholder: t('auth.nicknamePlaceholder'), autocomplete: 'username' })}
          ${authInput({ id: 'password', label: t('auth.password'), icon: `<svg class="lead" viewBox="0 0 24 24" ${S}><rect x="4" y="10" width="16" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>`, type: 'password', placeholder: t('auth.passwordPlaceholder'), autocomplete: 'new-password', action: eyeButton('password') })}
          ${authInput({ id: 'confirm', label: t('auth.confirm'), icon: `<svg class="lead" viewBox="0 0 24 24" ${S}><rect x="4" y="10" width="16" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>`, type: 'password', placeholder: t('auth.confirmPlaceholder'), autocomplete: 'new-password', action: eyeButton('confirm') })}
          <label class="check-row">
            <input type="checkbox" id="terms">
            <span>${t('auth.terms')}</span>
          </label>
          <button class="btn btn-primary btn-block btn-lg" type="submit" id="register-submit">${t('auth.registerBtn')}</button>
        </form>
        <p class="auth-switch">${t('auth.haveAccount')} <a href="#/login">${t('auth.toLogin')}</a></p>
      </div>
    </div>
  </main>`;
}

function loginPage() {
  return `<main class="page">
    <div class="container auth-wrap">
      <div class="auth-card">
        <a class="back-link" href="#/">${I.arrowLeft}${t('common.backHome')}</a>
        <h1 class="auth-title">${t('auth.loginTitle')}</h1>
        <p class="auth-sub">${t('auth.loginSubtitle')}</p>
        <div class="form-error" id="form-error"></div>
        <form id="login-form" novalidate>
          ${authInput({ id: 'nickname', label: t('auth.nickname'), icon: `<svg class="lead" viewBox="0 0 24 24" ${S}><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>`, placeholder: t('auth.nicknamePlaceholder'), autocomplete: 'username' })}
          ${authInput({ id: 'password', label: t('auth.password'), icon: `<svg class="lead" viewBox="0 0 24 24" ${S}><rect x="4" y="10" width="16" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>`, type: 'password', placeholder: t('auth.passwordPlaceholder'), autocomplete: 'current-password', action: eyeButton('password') })}
          <button class="btn btn-primary btn-block btn-lg" type="submit" id="login-submit">${t('auth.loginBtn')}</button>
        </form>
        <p class="auth-switch">${t('auth.noAccount')} <a href="#/register">${t('auth.toRegister')}</a></p>
      </div>
    </div>
  </main>`;
}

function cabinetPage() {
  const user = state.user;
  if (!user) {
    return `<main class="page"><div class="container auth-wrap"><div class="auth-card" style="text-align:center">
      <div class="feature-icon" style="margin:0 auto 16px">${I.lock}</div>
      <h1 class="auth-title" style="font-size:24px">${t('cabinet.loginRequired')}</h1>
      <div style="display:flex;gap:10px;margin-top:22px">
        <a class="btn btn-primary btn-block" href="#/login">${t('nav.login')}</a>
        <a class="btn btn-ghost btn-block" href="#/register">${t('nav.register')}</a>
      </div>
    </div></div></main>`;
  }

  const until = user.subscriptionForever
    ? t('cabinet.forever')
    : user.subscriptionUntil
      ? fmtDate(user.subscriptionUntil)
      : t('cabinet.noSubscription');
  const remaining = user.subscriptionForever
    ? t('cabinet.subscriptionForever')
    : user.subscriptionUntil
      ? (user.subscriptionActive ? t('cabinet.subscriptionDays', { days: daysLeft(user.subscriptionUntil) }) : t('cabinet.subscriptionExpired'))
      : t('cabinet.noSubscription');
  const role = escapeHtml(t(`role.${String(user.role || 'USER').toUpperCase()}`));
  const isBeta = String(user.role || '').toUpperCase() === 'BETA';
  const keyStatus = user.hasKey
    ? (user.licenseKeyMasked || t('cabinet.keyActive'))
    : t('cabinet.noKey');
  const progress = user.subscriptionForever || user.role === 'ADMIN'
    ? 100
    : user.subscriptionUntil && user.subscriptionActive
      ? Math.max(6, Math.min(100, Math.round((daysLeft(user.subscriptionUntil) / 30) * 100)))
      : 0;

  const cards = [
    {
      purpose: 'sub',
      icon: I.calendar,
      title: t('keys.subTitle'),
      text: t('keys.subText'),
      meta: user.subscriptionActive ? remaining : t('cabinet.noSubscription'),
      action: t('keys.subBtn'),
      tone: '',
    },
    {
      purpose: 'beta',
      icon: I.zap,
      title: t('keys.betaTitle'),
      text: t('keys.betaText'),
      meta: isBeta ? t('keys.betaActive') : t('keys.betaHint'),
      action: t('keys.betaBtn'),
      tone: isBeta ? 'done' : '',
    },
    {
      purpose: 'reset',
      icon: I.refresh,
      title: t('keys.resetTitle'),
      text: t('keys.resetText'),
      meta: user.hwid ? t('keys.resetBound') : t('keys.resetUnbound'),
      action: t('keys.resetBtn'),
      tone: 'danger',
    },
  ];

  return `<main class="page">
    <div class="container dash">
      <header class="dash-head">
        <div class="dash-head-copy">
          <span class="eyebrow">${t('cabinet.title')}</span>
          <h1 class="dash-name">${escapeHtml(user.nickname)}</h1>
          <p class="dash-sub">${t('cabinet.subtitle')}</p>
        </div>
        <div class="dash-head-actions">
          <button class="btn btn-primary" type="button" data-key="sub">${I.key}${t('cabinet.activate')}</button>
        </div>
      </header>

      <div class="dash-grid">
        <aside class="dash-side">
          <section class="dash-card dash-id">
            <div class="dash-avatar">${boltMark()}<span class="dash-online" title="${t('cabinet.active')}"></span></div>
            <div class="dash-id-name">
              <span>${escapeHtml(user.nickname)}</span>
              <span class="role-badge ${roleClass(user.role)}">${role}</span>
            </div>
            <div class="dash-id-uid">UID #${escapeHtml(user.uid)}</div>
            <div class="dash-id-status">
              <span class="dash-pill ${user.subscriptionActive ? 'on' : 'off'}">${user.subscriptionActive ? t('cabinet.active') : t('cabinet.inactive')}</span>
              <span class="dash-pill muted">${user.hasKey ? t('cabinet.keyActive') : t('cabinet.noKey')}</span>
            </div>

            <div class="dash-sub-block">
              <div class="dash-sub-label">${t('cabinet.stat.subscription')}</div>
              <div class="dash-sub-value">${until}</div>
              <div class="dash-progress"><span style="width:${progress}%"></span></div>
              <div class="dash-sub-note">${remaining}</div>
            </div>

            <dl class="dash-mini">
              <div><dt>UID</dt><dd class="mono">#${escapeHtml(user.uid)}</dd></div>
              <div><dt>${t('cabinet.stat.registered')}</dt><dd>${fmtDate(user.createdAt)}</dd></div>
            </dl>
          </section>

          <section class="dash-card dash-tip">
            <h3 class="dash-card-title">${I.shield}${t('cabinet.safetyTitle')}</h3>
            <p class="dash-card-text">${t('cabinet.safetyText')}</p>
            <button class="btn btn-soft btn-block" type="button" data-modal="password">${I.lock}${t('cabinet.changePassword')}</button>
          </section>
        </aside>

        <div class="dash-main">
          <section class="dash-card">
            <div class="dash-card-head">
              <h3 class="dash-card-title">${I.user}${t('cabinet.dataTitle')}</h3>
            </div>
            <div class="dash-rows">
              <div class="dash-row">
                <span class="dash-row-key">${I.user}${t('cabinet.username')}</span>
                <span class="dash-row-val">${escapeHtml(user.nickname)}</span>
              </div>
              <div class="dash-row">
                <span class="dash-row-key">${I.lock}${t('cabinet.password')}</span>
                <span class="dash-row-val faint" style="letter-spacing:0.18em">••••••••</span>
              </div>
              <div class="dash-row">
                <span class="dash-row-key">${I.cpu}${t('cabinet.hwid')}</span>
                <span class="dash-row-val mono" id="hwid-value">${escapeHtml(maskHwid(user.hwid))}</span>
                <span class="hwid-actions">
                  <button class="icon-btn" id="hwid-toggle" type="button" title="${state.showHwid ? t('common.hide') : t('common.show')}" aria-label="${state.showHwid ? t('common.hide') : t('common.show')}">${state.showHwid ? I.eyeOff : I.eye}</button>
                  <button class="icon-btn" id="hwid-copy" type="button" title="${t('cabinet.copyHwid')}" aria-label="${t('cabinet.copyHwid')}">${I.copy}</button>
                  <button class="icon-btn" id="hwid-edit" type="button" title="${t('cabinet.editHwid')}" aria-label="${t('cabinet.editHwid')}">${I.pencil}</button>
                </span>
              </div>
            </div>
            <p class="dash-hint">${t('cabinet.hwidHintText')}</p>
          </section>

          <section class="dash-card">
            <div class="dash-card-head">
              <h3 class="dash-card-title">${I.key}${t('cabinet.accessTitle')}</h3>
              <span class="dash-current-key mono">${escapeHtml(keyStatus)}</span>
            </div>
            <div class="key-cards">
              ${cards.map((card) => `
                <button class="key-card ${card.tone}" type="button" data-key="${card.purpose}">
                  <span class="key-card-icon">${card.icon}</span>
                  <span class="key-card-body">
                    <span class="key-card-title">${card.title}</span>
                    <span class="key-card-text">${card.text}</span>
                    <span class="key-card-meta">${card.meta}</span>
                  </span>
                  <span class="key-card-action">${card.action}${I.arrowRight}</span>
                </button>`).join('')}
            </div>
          </section>
        </div>
      </div>

      <section class="dash-card dash-foot dash-foot-wide">
        <div class="dash-foot-copy">
          <h3 class="dash-card-title">${I.download}${t('cabinet.download')}</h3>
          <p class="dash-card-text">${t('cabinet.downloadHint')}</p>
        </div>
        <div class="dash-foot-actions">
          <a class="btn btn-primary" href="/download">${I.download}${t('cabinet.download')}</a>
          <button class="btn btn-danger btn-sm" type="button" data-logout>${I.logout}${t('cabinet.logout')}</button>
        </div>
      </section>
    </div>
  </main>`;
}

/* ------------------------------------------------------------------ */
/* Render                                                              */
/* ------------------------------------------------------------------ */

function parseRoute() {
  const hash = location.hash || '#/';
  const clean = hash.replace(/^#\/?/, '').split('?')[0];
  if (clean === '' || clean === 'home') return 'home';
  if (clean === 'products') return 'products';
  if (clean === 'register') return 'register';
  if (clean === 'login') return 'login';
  if (clean === 'cabinet') return 'cabinet';
  return 'home';
}

function pageHTML() {
  switch (state.route) {
    case 'products': return productsPage();
    case 'register': return registerPage();
    case 'login': return loginPage();
    case 'cabinet': return cabinetPage();
    default: return homePage();
  }
}

function render() {
  state.route = parseRoute();
  document.documentElement.dataset.theme = state.theme;
  document.documentElement.lang = state.lang;
  document.title = state.route === 'home'
    ? 'oTmenenniyDLC — Minecraft 26.2 client'
    : `${t(`nav.${state.route === 'cabinet' ? 'cabinet' : state.route}`)} — oTmenenniyDLC`;

  const scrollY = window.scrollY;
  app.innerHTML = `${navHTML()}${pageHTML()}${footerHTML()}`;
  window.scrollTo(0, scrollY);
  updateNavScrolled();
  bindCommon();
  bindPage();
}

/* ------------------------------------------------------------------ */
/* Binding                                                             */
/* ------------------------------------------------------------------ */

function updateNavScrolled() {
  const nav = document.getElementById('nav');
  if (nav) nav.classList.toggle('scrolled', window.scrollY > 12);
}

window.addEventListener('scroll', updateNavScrolled, { passive: true });

function bindCommon() {
  qsa('[data-theme-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => setTheme(state.theme === 'dark' ? 'light' : 'dark'));
  });
  qsa('[data-lang]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (state.lang !== btn.dataset.lang) setLang(btn.dataset.lang);
    });
  });
  qsa('[data-logout]').forEach((btn) => {
    btn.addEventListener('click', async (event) => {
      event.preventDefault();
      try { await api('/api/logout', { method: 'POST' }); } catch { /* ignore */ }
      state.user = null;
      state.showHwid = false;
      toast(t('toast.loggedOut'), 'info');
      location.hash = '#/';
      render();
    });
  });
  qsa('[data-scroll]').forEach((link) => {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      const target = link.dataset.scroll;
      if (state.route !== 'home') {
        location.hash = '#/';
        setTimeout(() => scrollToId(target), 60);
      } else {
        scrollToId(target);
      }
    });
  });
  qsa('[data-soon]').forEach((link) => {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      toast(t('common.soon'), 'info');
    });
  });
  bindEyeButtons();
}

function scrollToId(id) {
  const node = document.getElementById(id);
  if (node) node.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function bindEyeButtons() {
  qsa('[data-eye]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const input = document.getElementById(btn.dataset.eye);
      if (!input) return;
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.innerHTML = show ? I.eyeOff : I.eye;
      btn.setAttribute('aria-label', show ? t('auth.hidePassword') : t('auth.showPassword'));
    });
  });
}

function showFormError(message) {
  const box = document.getElementById('form-error');
  if (!box) { toast(message, 'error'); return; }
  box.textContent = message;
  box.classList.add('show');
}

function clearFormError() {
  const box = document.getElementById('form-error');
  if (box) box.classList.remove('show');
}

function bindPage() {
  if (state.route === 'register') bindRegister();
  if (state.route === 'login') bindLogin();
  if (state.route === 'cabinet') bindCabinet();
}

function bindRegister() {
  const form = document.getElementById('register-form');
  if (!form) return;
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearFormError();
    const nickname = form.nickname.value.trim();
    const password = form.password.value;
    const confirm = form.confirm.value;
    if (!/^[A-Za-z0-9_]{3,16}$/.test(nickname)) return showFormError(t('auth.nicknameInvalid'));
    if (password.length < 6) return showFormError(t('auth.passwordShort'));
    if (password !== confirm) return showFormError(t('auth.passwordMismatch'));
    if (!form.terms.checked) return showFormError(t('auth.termsRequired'));
    const button = document.getElementById('register-submit');
    button.disabled = true;
    button.textContent = t('common.loading');
    try {
      await api('/api/register', { method: 'POST', body: { nickname, password, confirm } });
      toast(t('toast.registered'), 'success');
      location.hash = '#/login';
      setTimeout(() => {
        const loginNick = document.getElementById('nickname');
        if (loginNick) loginNick.value = nickname;
      }, 120);
    } catch (error) {
      showFormError(error.message || t('error.generic'));
    } finally {
      button.disabled = false;
      button.textContent = t('auth.registerBtn');
    }
  });
}

function bindLogin() {
  const form = document.getElementById('login-form');
  if (!form) return;
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearFormError();
    const nickname = form.nickname.value.trim();
    const password = form.password.value;
    if (!nickname || !password) return showFormError(t('auth.fillAll'));
    const button = document.getElementById('login-submit');
    button.disabled = true;
    button.textContent = t('common.loading');
    try {
      const data = await api('/api/login', { method: 'POST', body: { nickname, password } });
      state.user = data.user;
      toast(t('toast.loggedIn'), 'success');
      location.hash = '#/';
      render();
    } catch (error) {
      showFormError(error.message || t('error.generic'));
    } finally {
      button.disabled = false;
      button.textContent = t('auth.loginBtn');
    }
  });
}

function bindCabinet() {
  const user = state.user;
  if (!user) return;

  // HWID reveal / copy / edit
  const hwidToggle = document.getElementById('hwid-toggle');
  if (hwidToggle) {
    hwidToggle.addEventListener('click', () => {
      state.showHwid = !state.showHwid;
      const value = document.getElementById('hwid-value');
      if (value) value.textContent = maskHwid(user.hwid);
      hwidToggle.innerHTML = state.showHwid ? I.eyeOff : I.eye;
      hwidToggle.title = state.showHwid ? t('common.hide') : t('common.show');
    });
  }
  const hwidCopy = document.getElementById('hwid-copy');
  if (hwidCopy) {
    hwidCopy.addEventListener('click', async () => {
      if (!user.hwid) return;
      try {
        await navigator.clipboard.writeText(user.hwid);
        toast(t('cabinet.hwidCopied'), 'success');
      } catch {
        toast(t('toast.error'), 'error');
      }
    });
  }
  const hwidEdit = document.getElementById('hwid-edit');
  if (hwidEdit) hwidEdit.addEventListener('click', openHwidModal);

  // Key purpose cards
  qsa('[data-key]').forEach((btn) => {
    btn.addEventListener('click', () => openKeyModal(btn.dataset.key));
  });

  qsa('[data-modal="password"]').forEach((btn) => {
    btn.addEventListener('click', openPasswordModal);
  });
}

/* ------------------------------------------------------------------ */
/* Modals                                                              */
/* ------------------------------------------------------------------ */

const KEY_MODAL_DEFS = {
  sub: {
    tab: 'keys.tabSub',
    title: 'keys.subTitle',
    text: 'keys.subText',
    action: 'keys.subBtn',
    hint: 'keys.subHint',
    icon: () => I.key,
  },
  beta: {
    tab: 'keys.tabBeta',
    title: 'keys.betaTitle',
    text: 'keys.betaText',
    action: 'keys.betaBtn',
    hint: 'keys.betaHintText',
    icon: () => I.zap,
  },
  reset: {
    tab: 'keys.tabReset',
    title: 'keys.resetTitle',
    text: 'keys.resetText',
    action: 'keys.resetBtn',
    hint: 'keys.resetHint',
    icon: () => I.refresh,
  },
};

function openKeyModal(initialPurpose = 'sub') {
  const user = state.user;
  if (!user) { location.hash = '#/login'; return; }
  let purpose = KEY_MODAL_DEFS[initialPurpose] ? initialPurpose : 'sub';

  const wrap = openModal(`
    <h3 id="key-modal-title"></h3>
    <p class="modal-sub" id="key-modal-sub"></p>
    <div class="key-tabs" role="tablist">
      ${Object.keys(KEY_MODAL_DEFS).map((key) => `<button type="button" data-key-purpose="${key}">${t(KEY_MODAL_DEFS[key].tab)}</button>`).join('')}
    </div>
    <div class="form-error" id="modal-error"></div>
    <form id="modal-key-form">
      <div class="field">
        <label class="field-label" for="modal-key">${t('cabinet.keyTitle')}</label>
        <div class="input-wrap">
          <svg class="lead" viewBox="0 0 24 24" ${S}><circle cx="8" cy="8" r="4"/><path d="m11 11 9 9m-3-3 2-2m-5-1 2-2"/></svg>
          <input id="modal-key" placeholder="${escapeHtml(t('cabinet.keyPlaceholder'))}" autocomplete="off" maxlength="23" spellcheck="false">
        </div>
      </div>
      <p class="key-hint" id="key-modal-hint"></p>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" data-modal-close>${t('common.cancel')}</button>
        <button type="submit" class="btn btn-primary" id="modal-key-submit"></button>
      </div>
    </form>
  `);
  bindModalClose();

  const input = wrap.querySelector('#modal-key');
  const submit = wrap.querySelector('#modal-key-submit');
  const errorBox = wrap.querySelector('#modal-error');

  function paint() {
    const def = KEY_MODAL_DEFS[purpose];
    wrap.querySelector('#key-modal-title').textContent = t(def.title);
    wrap.querySelector('#key-modal-sub').textContent = t(def.text);
    wrap.querySelector('#key-modal-hint').textContent = t(def.hint);
    submit.innerHTML = `${def.icon()}${t(def.action)}`;
    qsa('[data-key-purpose]', wrap).forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.keyPurpose === purpose);
    });
    input.placeholder = purpose === 'reset' ? t('keys.resetPlaceholder') : t('cabinet.keyPlaceholder');
  }

  qsa('[data-key-purpose]', wrap).forEach((btn) => {
    btn.addEventListener('click', () => {
      purpose = btn.dataset.keyPurpose;
      errorBox.classList.remove('show');
      paint();
      input.focus();
    });
  });

  input.addEventListener('input', () => {
    const raw = input.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20);
    input.value = raw.replace(/(.{4})/g, '$1-').replace(/-$/, '');
  });

  wrap.querySelector('#modal-key-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    errorBox.classList.remove('show');
    const key = input.value.trim();
    if (key.replace(/[^A-Z0-9]/g, '').length < 12) {
      errorBox.textContent = t('modal.keyInvalid');
      errorBox.classList.add('show');
      return;
    }
    if (purpose !== 'reset' && !user.hwid) {
      closeModal();
      openHwidModal();
      return;
    }
    submit.disabled = true;
    submit.innerHTML = t('common.loading');
    try {
      if (purpose === 'reset') {
        const data = await api('/api/hwid/reset', { method: 'POST', body: { key } });
        state.user = data.user;
        state.showHwid = false;
        closeModal();
        toast(t('toast.hwidReset'), 'success');
        render();
        setTimeout(() => openHwidModal(), 260);
      } else {
        const data = await api('/api/activate', { method: 'POST', body: { key, hwid: user.hwid, purpose } });
        state.user = data.user;
        closeModal();
        toast(purpose === 'beta' ? t('toast.betaActivated') : t('toast.keyActivated'), 'success');
        render();
      }
    } catch (error) {
      errorBox.textContent = error.message || t('error.generic');
      errorBox.classList.add('show');
      submit.disabled = false;
      submit.innerHTML = `${KEY_MODAL_DEFS[purpose].icon()}${t(KEY_MODAL_DEFS[purpose].action)}`;
    }
  });

  paint();
  input.focus();
}

function openPasswordModal() {
  const wrap = openModal(`
    <h3>${t('modal.changePasswordTitle')}</h3>
    <p class="modal-sub">${t('modal.changePasswordSubtitle')}</p>
    <div class="form-error" id="modal-error"></div>
    <form id="modal-password-form">
      ${modalPasswordField('cur', t('modal.currentPassword'), 'current-password')}
      ${modalPasswordField('new', t('modal.newPassword'), 'new-password')}
      ${modalPasswordField('rep', t('modal.confirmPassword'), 'new-password')}
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" data-modal-close>${t('common.cancel')}</button>
        <button type="submit" class="btn btn-primary" id="modal-password-submit">${t('modal.savePassword')}</button>
      </div>
    </form>
  `);
  bindModalClose();
  bindEyeButtons();
  wrap.querySelector('#modal-password-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const current = wrap.querySelector('#cur').value;
    const next = wrap.querySelector('#new').value;
    const repeat = wrap.querySelector('#rep').value;
    const box = wrap.querySelector('#modal-error');
    box.classList.remove('show');
    if (next.length < 6) { box.textContent = t('auth.passwordShort'); box.classList.add('show'); return; }
    if (next !== repeat) { box.textContent = t('auth.passwordMismatch'); box.classList.add('show'); return; }
    const button = wrap.querySelector('#modal-password-submit');
    button.disabled = true;
    try {
      await api('/api/password', { method: 'POST', body: { current, next } });
      closeModal();
      toast(t('toast.passwordChanged'), 'success');
    } catch (error) {
      box.textContent = error.message || t('error.generic');
      box.classList.add('show');
      button.disabled = false;
    }
  });
}

function modalPasswordField(id, label, autocomplete) {
  return `<div class="field">
    <label class="field-label" for="${id}">${label}</label>
    <div class="input-wrap">
      <svg class="lead" viewBox="0 0 24 24" ${S}><rect x="4" y="10" width="16" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>
      <input id="${id}" type="password" autocomplete="${autocomplete}">
      ${eyeButton(id)}
    </div>
  </div>`;
}

function openHwidModal() {
  const user = state.user;
  if (!user) { location.hash = '#/login'; return; }
  const wrap = openModal(`
    <h3>${t('modal.hwidTitle')}</h3>
    <p class="modal-sub">${t('modal.hwidSubtitle')}</p>
    <div class="form-error" id="modal-error"></div>
    <form id="modal-hwid-form">
      <div class="field">
        <label class="field-label" for="modal-hwid">HWID</label>
        <div class="input-wrap">
          <svg class="lead" viewBox="0 0 24 24" ${S}><rect x="7" y="7" width="10" height="10" rx="1.5"/><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M9 1v3m6-3v3M9 20v3m6-3v3M1 9h3m-3 6h3m16-6h3m-3 6h3"/></svg>
          <input id="modal-hwid" value="${escapeHtml(user.hwid || '')}" placeholder="${escapeHtml(t('modal.hwidPlaceholder'))}" autocomplete="off" spellcheck="false" maxlength="64">
        </div>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" data-modal-close>${t('common.cancel')}</button>
        <button type="submit" class="btn btn-primary" id="modal-hwid-submit">${t('modal.saveHwid')}</button>
      </div>
    </form>
  `);
  bindModalClose();
  const input = wrap.querySelector('#modal-hwid');
  input.focus();
  input.select();
  wrap.querySelector('#modal-hwid-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const box = wrap.querySelector('#modal-error');
    box.classList.remove('show');
    const hwid = input.value.trim();
    if (!/^[A-Za-z0-9\-]{8,64}$/.test(hwid)) {
      box.textContent = t('toast.error');
      box.classList.add('show');
      return;
    }
    const button = wrap.querySelector('#modal-hwid-submit');
    button.disabled = true;
    try {
      const data = await api('/api/hwid', { method: 'POST', body: { hwid } });
      state.user = data.user;
      closeModal();
      toast(t('modal.hwidSaved'), 'success');
      render();
    } catch (error) {
      box.textContent = error.message || t('error.generic');
      box.classList.add('show');
      button.disabled = false;
    }
  });
}

/* ------------------------------------------------------------------ */
/* Snowfall                                                            */
/* ------------------------------------------------------------------ */

function startSnow() {
  const canvas = document.getElementById('snow-canvas');
  if (!canvas) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ctx = canvas.getContext('2d');
  let width = 0;
  let height = 0;
  let flakes = [];
  const count = () => Math.min(60, Math.round(window.innerWidth / 24));

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    flakes = Array.from({ length: count() }, () => makeFlake(true));
  }

  function makeFlake(anywhere) {
    return {
      x: Math.random() * width,
      y: anywhere ? Math.random() * height : -10,
      r: 0.8 + Math.random() * 2.4,
      vy: 0.25 + Math.random() * 0.75,
      vx: -0.2 + Math.random() * 0.4,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.25 + Math.random() * 0.55,
    };
  }

  function frame(time) {
    // Light snowfall only over the main menu.
    if (state.route !== 'home') {
      ctx.clearRect(0, 0, width, height);
      requestAnimationFrame(frame);
      return;
    }
    ctx.clearRect(0, 0, width, height);
    for (const flake of flakes) {
      flake.phase += 0.008;
      flake.x += flake.vx + Math.sin(flake.phase) * 0.24;
      flake.y += flake.vy;
      if (flake.y > height + 8) {
        Object.assign(flake, makeFlake(false));
      }
      if (flake.x < -10) flake.x = width + 10;
      if (flake.x > width + 10) flake.x = -10;
      ctx.beginPath();
      ctx.fillStyle = `rgba(235,248,255,${flake.alpha})`;
      ctx.arc(flake.x, flake.y, flake.r, 0, Math.PI * 2);
      ctx.fill();
    }
    if (!reduce) requestAnimationFrame(frame);
  }

  resize();
  window.addEventListener('resize', resize);
  if (reduce) {
    frame(0);
  } else {
    requestAnimationFrame(frame);
  }
}

/* ------------------------------------------------------------------ */
/* Boot                                                                */
/* ------------------------------------------------------------------ */

async function boot() {
  document.documentElement.dataset.theme = state.theme;
  document.documentElement.lang = state.lang;
  startSnow();
  try {
    const [config, me] = await Promise.all([
      api('/api/config').catch(() => null),
      api('/api/me').catch(() => null),
    ]);
    if (config) state.config = { ...state.config, ...config };
    if (me && me.user) state.user = me.user;
  } catch { /* offline */ }
  window.addEventListener('hashchange', () => {
    const previous = state.route;
    render();
    if (previous !== state.route) window.scrollTo(0, 0);
  });
  render();
}

boot();
