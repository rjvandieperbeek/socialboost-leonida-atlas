/* global window, document, navigator, localStorage, EXTRA_PAGES, view, fetch */
/* SocialBoost: downloads page, updates page, install button and "new version" notice. */
(function socialBoostApp() {
  if (typeof EXTRA_PAGES === 'undefined' || typeof view === 'undefined') return;
  const API = window.location.origin + '/api/v1/downloads'; // absolute: the static host shim answers relative /api/ calls itself
  const SHOW_COUNT_FROM = 50; // real number of clicks; hidden while it is still very small
  const lang = () => ((window.I18n && window.I18n.current()) || document.documentElement.lang || 'nl').slice(0, 2) === 'nl' ? 'nl' : 'en';
  const T = {
    nl: { dl: 'Downloads', up: 'Updates', title: 'Neem Leonida mee', lead: 'Zet SocialBoost op je telefoon of computer. Je account en XP zijn overal hetzelfde.',
      web: 'Installeren vanuit je browser', webText: 'Geen download nodig en altijd de nieuwste versie.', install: 'Installeer SocialBoost',
      ios: 'iPhone of iPad: tik op Deel en kies "Zet op beginscherm".', mac: 'Mac met Safari: menu Archief, "Voeg toe aan Dock".', other: 'Chrome of Edge: kies "App installeren" in het menu.',
      win: 'Windows-app', macApp: 'Mac-app', preview: 'Preview', soon: 'Binnenkort', soonText: 'Nog niet te downloaden. Installeer tot die tijd vanuit Safari of Chrome.', winText: 'Voor Windows 10 en 11. Zie je een SmartScreen-melding? Kies "Meer informatie" en "Toch uitvoeren".',
      macText: 'Voor Apple- en Intel-Macs. De eerste keer: Systeeminstellingen, Privacy en beveiliging, "Open toch".', get: 'Download', google: 'In de app log je in met e-mail. Google-inloggen werkt alleen in de browser.',
      count: (n) => n.toLocaleString('nl-NL') + ' keer gedownload', news: 'Wat is er nieuw?', allUpdates: 'Bekijk alle updates', toDl: 'Naar downloads',
      banner: (v) => 'Nieuw: SocialBoost ' + v, see: 'Bekijk', close: 'Sluiten', appNew: 'Er is een nieuwe versie van de app.', note: 'Onofficieel fanproject. Niet verbonden aan Rockstar Games of Take-Two.' },
    en: { dl: 'Downloads', up: 'Updates', title: 'Take Leonida with you', lead: 'Put SocialBoost on your phone or computer. Your account and XP are the same everywhere.',
      web: 'Install from your browser', webText: 'Nothing to download and always the latest version.', install: 'Install SocialBoost',
      ios: 'iPhone or iPad: tap Share and choose "Add to Home Screen".', mac: 'Mac with Safari: File menu, "Add to Dock".', other: 'Chrome or Edge: choose "Install app" in the menu.',
      win: 'Windows app', macApp: 'Mac app', preview: 'Preview', soon: 'Coming soon', soonText: 'Not available yet. For now, install from Safari or Chrome.', winText: 'For Windows 10 and 11. SmartScreen warning? Choose "More info" and "Run anyway".',
      macText: 'For Apple and Intel Macs. First start: System Settings, Privacy & Security, "Open Anyway".', get: 'Download', google: 'In the app you sign in with email. Google sign-in only works in the browser.',
      count: (n) => n.toLocaleString('en-GB') + ' downloads', news: "What's new?", allUpdates: 'See all updates', toDl: 'Go to downloads',
      banner: (v) => 'New: SocialBoost ' + v, see: 'View', close: 'Close', appNew: 'A new version of the app is available.', note: 'Unofficial fan project. Not affiliated with Rockstar Games or Take-Two.' }
  };
  const t = () => T[lang()];
  const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const link = (href, text, cls) => { const a = h('a', cls, text); a.href = href; return a; };
  let data = null;
  const load = () => data ? Promise.resolve(data) : fetch('/releases.json', { cache: 'no-store' }).then((r) => r.json()).then((d) => (data = d));
  const store = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* blocked */ } } };

  let installEvent = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e; document.querySelectorAll('.sb-app-install').forEach((b) => { b.hidden = false; }); });
  if ('serviceWorker' in navigator && !window.__SB_APP__) window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));

  const count = (platform) => { fetch(API, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ platform }) }).catch(() => {}); };

  function card(title, badge, text) {
    const c = h('section', 'sb-app-card'); const head = h('h2', '', title); if (badge) head.appendChild(h('span', 'sb-app-badge', badge));
    c.append(head, h('p', '', text)); return c;
  }
  EXTRA_PAGES.downloads = async function renderDownloads() {
    const d = await load(); const s = t();
    const page = h('div', 'sb-app-page'); page.setAttribute('data-no-i18n', ''); page.setAttribute('translate', 'no');
    page.append(h('h1', '', s.title), h('p', 'sb-app-lead', s.lead));
    const counter = h('p', 'sb-app-count'); counter.hidden = true; page.appendChild(counter);
    const grid = h('div', 'sb-app-grid');
    const web = card(s.web, '', s.webText);
    const b = h('button', 'sb-app-btn sb-app-install', s.install); b.type = 'button'; b.hidden = !installEvent;
    b.addEventListener('click', async () => { if (!installEvent) return; installEvent.prompt(); const r = await installEvent.userChoice; if (r.outcome === 'accepted') count('web'); installEvent = null; b.hidden = true; });
    const ul = h('ul'); [s.ios, s.mac, s.other].forEach((x) => ul.appendChild(h('li', '', x))); web.append(b, ul); grid.appendChild(web);
    [['windows', s.win, s.winText], ['mac', s.macApp, s.macText]].forEach(([key, name, text]) => {
      if (!d.app[key]) { grid.appendChild(card(name, s.soon, s.soonText)); return; } // never show a button without a file
      const c = card(name, s.preview, text); const a = link(d.app[key], s.get + ' ' + d.app.version, 'sb-app-btn');
      a.addEventListener('click', () => count(key)); c.append(a, h('small', '', s.google)); grid.appendChild(c);
    });
    page.append(grid, link('#/updates', s.allUpdates, 'sb-app-more'), h('p', 'sb-app-note', s.note));
    view.replaceChildren(page); document.title = s.dl + ' | SocialBoost Leonida';
    fetch(API).then((r) => r.json()).then((r) => { const n = r && r.data && r.data.total; if (n >= SHOW_COUNT_FROM) { counter.textContent = s.count(n); counter.hidden = false; } }).catch(() => {});
  };
  EXTRA_PAGES.updates = async function renderUpdates() {
    const d = await load(); const s = t(); const l = lang();
    const page = h('div', 'sb-app-page'); page.setAttribute('data-no-i18n', ''); page.setAttribute('translate', 'no');
    page.appendChild(h('h1', '', s.news));
    d.releases.forEach((r) => {
      const c = h('section', 'sb-app-card'); c.append(h('small', '', r.version + ' · ' + new Date(r.date).toLocaleDateString(l === 'nl' ? 'nl-NL' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' })), h('h2', '', r[l].title));
      const ul = h('ul'); r[l].points.forEach((p) => ul.appendChild(h('li', '', p))); c.appendChild(ul); page.appendChild(c);
    });
    page.append(link('#/downloads', s.toDl, 'sb-app-btn'), h('p', 'sb-app-note', s.note));
    view.replaceChildren(page); document.title = s.up + ' | SocialBoost Leonida';
    store.set('sb-seen-version', d.web.version);
    const old = document.getElementById('sb-app-banner'); if (old) old.remove();
  };

  function banner(text, href, key, value) {
    if (document.getElementById('sb-app-banner')) return;
    const bar = h('div'); bar.id = 'sb-app-banner'; bar.setAttribute('data-no-i18n', ''); bar.setAttribute('translate', 'no');
    const x = h('button', '', '✕'); x.type = 'button'; x.setAttribute('aria-label', t().close);
    x.addEventListener('click', () => { store.set(key, value); bar.remove(); });
    const a = link(href, t().see); a.addEventListener('click', () => { store.set(key, value); bar.remove(); });
    bar.append(h('span', '', text), a, x); document.body.appendChild(bar);
  }
  const older = (a, b) => { const x = String(a).split('.').map(Number); const y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0); } return false; };
  load().then((d) => {
    const returning = store.get('socialboost-player-profile-v1') || store.get('sb-intel-days');
    if (!store.get('sb-seen-version') && !returning) store.set('sb-seen-version', d.web.version);
    const app = window.__SB_APP__;
    if (app && older(app.version, d.app.version) && store.get('sb-seen-app') !== d.app.version) banner(t().appNew, '#/downloads', 'sb-seen-app', d.app.version);
    else if (store.get('sb-seen-version') !== d.web.version && !/\/(updates|downloads)$/.test(window.location.pathname)) banner(t().banner(d.web.version), '#/updates', 'sb-seen-version', d.web.version);
  }).catch(() => {});

  function menuLinks() {
    const menu = document.getElementById('nav-more-menu'); if (!menu) return;
    ['downloads', 'updates'].forEach((route) => {
      if (menu.querySelector('[data-route="' + route + '"]')) return;
      const a = link('#/' + route, route === 'downloads' ? '⬇ Downloads' : '★ Updates'); a.setAttribute('data-route', route); menu.appendChild(a);
    });
  }
  menuLinks();
  const menu = document.getElementById('nav-more-menu');
  if (menu) new window.MutationObserver(menuLinks).observe(menu, { childList: true });
  document.addEventListener('language-changed', () => { if (/(downloads|updates)$/.test(window.location.pathname + window.location.hash)) window.dispatchEvent(new window.Event('sbroute')); });
  if (/^(#\/|\/)(downloads|updates)\b/.test(window.location.hash || window.location.pathname)) window.dispatchEvent(new window.Event(window.SBR ? 'sbroute' : 'hashchange'));
}());
