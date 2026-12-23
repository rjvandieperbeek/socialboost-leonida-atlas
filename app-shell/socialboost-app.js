/* global window, document, navigator, localStorage, EXTRA_PAGES, view, fetch */
/* SocialBoost: downloads page, updates page, install button and "new version" notice. */
(function socialBoostApp() {
  if (typeof EXTRA_PAGES === 'undefined' || typeof view === 'undefined') return;
  const API = window.location.origin + '/api/v1/downloads'; // absolute: the static host shim answers relative /api/ calls itself
  const BUILD = ((document.currentScript && document.currentScript.src.split('?v=')[1]) || ''); // new screenshots at every build
  const SHOW_COUNT_FROM = 50; // real number of clicks; hidden while it is still very small
  const lang = () => ((window.I18n && window.I18n.current()) || document.documentElement.lang || 'nl').slice(0, 2) === 'nl' ? 'nl' : 'en';
  const T = {
    nl: { dl: 'Downloads', up: 'Updates', eyebrow: 'Gratis · onofficiële fanapp', title1: 'Leonida', title2: 'altijd bij de hand', lead: 'Kaart, gidsen en je eigen XP op je telefoon en computer. Eén account, overal dezelfde voortgang.',
      getWin: 'Download voor Windows', getMac: 'Download voor Mac', getPhone: 'Zet op mijn telefoon', getLinux: 'Download voor Linux', linuxSub: 'AppImage voor 64-bit Linux.', linuxSteps: ['Download het bestand.', 'Eigenschappen: sta uitvoeren als programma toe.', 'Open het en log in met je e-mailadres.'], getMacWeb: 'Zet SocialBoost in mijn Dock', others: 'Andere apparaten', install: 'Installeer SocialBoost',
      p1: 'Je XP gaat mee', p1t: 'Log in en ga verder waar je was.', p2: '10.603 plekken op de kaart', p2t: 'Vind en vink af, ook op de bank.', p3: 'Altijd actueel', p3t: 'Nieuwe inhoud staat er vanzelf in.',
      pick: 'Kies je apparaat', you: 'Jouw apparaat', phone: 'Telefoon en tablet', phoneSub: 'iPhone, iPad en Android. Geen appstore nodig.', phoneSteps: ['Open deze pagina in Safari (iPhone) of Chrome (Android).', 'Tik op Deel of op het menu.', 'Kies "Zet op beginscherm" of "App installeren".'],
      winSub: 'Een eigen venster voor Windows 10 en 11.', winSteps: ['Download en open het bestand.', 'Melding van SmartScreen? Kies "Meer informatie", dan "Toch uitvoeren".', 'Log in met je e-mailadres.'],
      browserSteps: ['Open deze pagina in Chrome of Edge.', 'Klik op "App installeren" in de adresbalk.'],
      macSub: 'Voor Apple- en Intel-Macs.', macWeb: ['Open deze pagina in Safari.', 'Kies in het menu Archief: "Voeg toe aan Dock".', 'SocialBoost opent voortaan als eigen app.'], macSoon: 'Een losse download voor Mac volgt.',
      macSteps: ['Download en sleep de app naar Apps.', 'Eerste keer: Privacy en beveiliging, "Open toch".', 'Log in met je e-mailadres.'],
      ver: 'Versie', preview: 'preview', google: 'In de Windows-, Mac- en Linux-download log je in met e-mail; Google-inloggen werkt in de browser en de geïnstalleerde webapp.', altMap: 'De Leonida-kaart in SocialBoost', altMe: 'Mijn Leonida op een telefoon',
      count: (n) => n.toLocaleString('nl-NL') + ' keer gedownload', news: 'Wat is er nieuw?', allUpdates: 'Bekijk alle updates', toDl: 'Naar downloads',
      banner: (v) => 'Nieuw: SocialBoost ' + v, see: 'Bekijk', close: 'Sluiten', appNew: 'Er is een nieuwe versie van de app.', note: 'Onofficieel fanproject. Niet verbonden aan Rockstar Games of Take-Two.' },
    en: { dl: 'Downloads', up: 'Updates', eyebrow: 'Free · unofficial fan app', title1: 'Leonida', title2: 'always within reach', lead: 'Map, guides and your own XP on your phone and computer. One account, the same progress everywhere.',
      getWin: 'Download for Windows', getMac: 'Download for Mac', getPhone: 'Add to my phone', getLinux: 'Download for Linux', linuxSub: 'AppImage for 64-bit Linux.', linuxSteps: ['Download the file.', 'In Properties, allow running it as a program.', 'Open it and sign in with your email address.'], getMacWeb: 'Add SocialBoost to my Dock', others: 'Other devices', install: 'Install SocialBoost',
      p1: 'Your XP comes along', p1t: 'Sign in and carry on where you were.', p2: '10,603 places on the map', p2t: 'Find and tick off, even from the sofa.', p3: 'Always up to date', p3t: 'New content shows up by itself.',
      pick: 'Choose your device', you: 'Your device', phone: 'Phone and tablet', phoneSub: 'iPhone, iPad and Android. No app store needed.', phoneSteps: ['Open this page in Safari (iPhone) or Chrome (Android).', 'Tap Share or the menu.', 'Choose "Add to Home Screen" or "Install app".'],
      winSub: 'Its own window on Windows 10 and 11.', winSteps: ['Download and open the file.', 'SmartScreen warning? Choose "More info", then "Run anyway".', 'Sign in with your email address.'],
      browserSteps: ['Open this page in Chrome or Edge.', 'Click "Install app" in the address bar.'],
      macSub: 'For Apple and Intel Macs.', macWeb: ['Open this page in Safari.', 'In the File menu choose "Add to Dock".', 'SocialBoost now opens as its own app.'], macSoon: 'A separate Mac download will follow.',
      macSteps: ['Download and drag the app to Applications.', 'First time: Privacy & Security, "Open Anyway".', 'Sign in with your email address.'],
      ver: 'Version', preview: 'preview', google: 'In the Windows, Mac and Linux downloads you sign in with email; Google sign-in works in the browser and the installed web app.', altMap: 'The Leonida map in SocialBoost', altMe: 'My Leonida on a phone',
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

  const ICONS = {
    phone: '<rect x="7" y="2" width="10" height="20" rx="2.5"/><path d="M11 18.5h2"/>',
    windows: '<rect x="2.5" y="4" width="19" height="12.5" rx="1.8"/><path d="M9 20.5h6M12 16.5v4"/>',
    linux: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9l3 3-3 3M12.500 15H17"/>',
    mac: '<rect x="4" y="5" width="16" height="11" rx="1.6"/><path d="M2 19.5h20"/>',
    xp: '<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/>',
    map: '<path d="M3 6.5l6-2.5 6 2.5 6-2.5v13.500l-6 2.500-6-2.500-6 2.500zM9 4v13.500M15 6.500V20"/>',
    sync: '<path d="M20 11a8 8 0 0 0-14.5-4.500M4 4v4h4M4 13a8 8 0 0 0 14.500 4.500M20 20v-4h-4"/>'
  };
  const icon = (name) => { const e = h('span', 'sb-dl-icon'); e.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICONS[name] + '</svg>'; return e; };
  const device = () => {
    const ua = navigator.userAgent;
    if (/iPhone|iPad|Android/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'phone';
    return /Windows/.test(ua) ? 'windows' : /Macintosh/.test(ua) ? 'mac' : /Linux/.test(ua) ? 'linux' : 'phone';
  };
  const shot = (src, cls, alt) => { const f = h('div', cls); const i = h('img'); i.src = src + '?v=' + BUILD; i.alt = alt; i.loading = 'eager'; i.addEventListener('error', () => f.remove()); f.appendChild(i); return f; };
  const steps = (list) => { const o = h('ol', 'sb-dl-steps'); list.forEach((x) => o.appendChild(h('li', '', x))); return o; };
  async function install() {
    if (!installEvent) return false;
    installEvent.prompt(); const r = await installEvent.userChoice; if (r.outcome === 'accepted') count('web'); installEvent = null;
    document.querySelectorAll('.sb-app-install').forEach((b) => { b.hidden = true; });
    return true;
  }
  function installButton(label) {
    const b = h('button', 'sb-app-btn sb-app-install', label); b.type = 'button'; b.hidden = !installEvent;
    b.addEventListener('click', install); return b;
  }
  function downloadButton(d, key, label) {
    const a = link(d.app[key], label, 'sb-app-btn'); a.addEventListener('click', () => count(key)); return a;
  }
  EXTRA_PAGES.downloads = async function renderDownloads() {
    const d = await load(); const s = t(); const mine = device();
    const page = h('div', 'sb-dl'); page.setAttribute('data-no-i18n', ''); page.setAttribute('translate', 'no');

    const hero = h('section', 'sb-dl-hero');
    const copy = h('div', 'sb-dl-copy');
    const title = h('h1'); title.append(h('span', '', s.title1 + ' '), h('em', '', s.title2));
    const cta = h('div', 'sb-dl-cta');
    if (mine === 'windows' && d.app.windows) cta.appendChild(downloadButton(d, 'windows', s.getWin));
    else if (mine === 'mac' && d.app.mac) cta.appendChild(downloadButton(d, 'mac', s.getMac));
    else if (mine === 'linux' && d.app.linux) cta.appendChild(downloadButton(d, 'linux', s.getLinux));
    else {
      const b = h('button', 'sb-app-btn', mine === 'phone' ? s.getPhone : s.getMacWeb); b.type = 'button';
      b.addEventListener('click', async () => { if (!(await install())) { const c = page.querySelector('.sb-dl-card.is-mine'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'center' }); } });
      cta.appendChild(b);
    }
    const other = h('button', 'sb-dl-ghost', s.others); other.type = 'button';
    other.addEventListener('click', () => page.querySelector('.sb-dl-devices').scrollIntoView({ behavior: 'smooth' }));
    cta.appendChild(other);
    const counter = h('p', 'sb-app-count'); counter.hidden = true;
    copy.append(h('p', 'sb-dl-eyebrow', s.eyebrow), title, h('p', 'sb-dl-lead', s.lead), cta, counter);
    const art = h('div', 'sb-dl-art');
    art.append(shot('/app-img/map.jpg', 'sb-dl-laptop', s.altMap), shot('/app-img/players.jpg', 'sb-dl-phone', s.altMe));
    hero.append(copy, art);

    const perks = h('ul', 'sb-dl-perks');
    [['xp', s.p1, s.p1t], ['map', s.p2, s.p2t], ['sync', s.p3, s.p3t]].forEach(([i, a, b]) => {
      const li = h('li'); const x = h('div'); x.append(h('b', '', a), h('span', '', b)); li.append(icon(i), x); perks.appendChild(li);
    });

    const devices = h('section', 'sb-dl-devices'); devices.appendChild(h('h2', '', s.pick));
    const grid = h('div', 'sb-dl-grid');
    const make = (key, name, sub) => {
      const c = h('article', 'sb-dl-card' + (key === mine ? ' is-mine' : ''));
      if (key === mine) c.appendChild(h('span', 'sb-dl-you', s.you));
      c.append(icon(key), h('h3', '', name), h('p', '', sub)); return c;
    };
    const phone = make('phone', s.phone, s.phoneSub); phone.append(steps(s.phoneSteps), installButton(s.install));
    const win = make('windows', 'Windows', s.winSub);
    if (d.app.windows) win.append(steps(s.winSteps), downloadButton(d, 'windows', s.getWin), h('small', '', s.ver + ' ' + d.app.version + ' · ' + s.preview));
    else win.append(steps(s.browserSteps), installButton(s.install));
    const mac = make('mac', 'Mac', s.macSub);
    if (d.app.mac) mac.append(steps(s.macSteps), downloadButton(d, 'mac', s.getMac), h('small', '', s.ver + ' ' + d.app.version + ' · ' + s.preview));
    else mac.append(steps(s.macWeb), installButton(s.install), h('small', '', s.macSoon));
    grid.append(phone, win, mac);
    if (d.app.linux) {
      const linux = make('linux', 'Linux', s.linuxSub);
      linux.append(steps(s.linuxSteps), downloadButton(d, 'linux', s.getLinux), h('small', '', s.ver + ' ' + d.app.version + ' · ' + s.preview));
      grid.appendChild(linux);
    }
    devices.appendChild(grid);

    const rel = d.releases[0]; const news = h('section', 'sb-dl-news');
    const nt = h('div'); nt.append(h('p', 'sb-dl-eyebrow', s.news), h('h2', '', rel[lang()].title));
    const nl = h('ul'); rel[lang()].points.slice(0, 3).forEach((x) => nl.appendChild(h('li', '', x))); nt.appendChild(nl);
    news.append(nt, link('#/updates', s.allUpdates, 'sb-dl-ghost'));

    page.append(hero, perks, devices, news, h('p', 'sb-app-note', s.google + ' ' + s.note));
    view.replaceChildren(page); window.setTimeout(() => { document.title = s.dl + ' | SocialBoost Leonida'; }, 50);
    fetch(API).then((r) => r.json()).then((r) => { const n = r && r.data && r.data.total; if (n >= SHOW_COUNT_FROM) { counter.textContent = s.count(n); counter.hidden = false; } }).catch(() => {});
  };
  EXTRA_PAGES.updates = async function renderUpdates() {
    const d = await load(); const s = t(); const l = lang();
    const page = h('div', 'sb-dl sb-dl-updates'); page.setAttribute('data-no-i18n', ''); page.setAttribute('translate', 'no');
    const head = h('section', 'sb-dl-hero sb-dl-hero-small'); const copy = h('div', 'sb-dl-copy');
    const title = h('h1'); title.appendChild(h('span', '', s.news)); copy.append(h('p', 'sb-dl-eyebrow', 'SocialBoost Leonida'), title); head.appendChild(copy);
    page.appendChild(head);
    d.releases.forEach((r) => {
      const c = h('article', 'sb-dl-release'); const meta = h('div'); meta.append(h('b', '', r.version), h('span', '', new Date(r.date).toLocaleDateString(l === 'nl' ? 'nl-NL' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' })));
      const body = h('div'); body.appendChild(h('h2', '', r[l].title)); const ul = h('ul'); r[l].points.forEach((x) => ul.appendChild(h('li', '', x))); body.appendChild(ul);
      c.append(meta, body); page.appendChild(c);
    });
    page.append(link('#/downloads', s.toDl, 'sb-app-btn'), h('p', 'sb-app-note', s.note));
    view.replaceChildren(page); window.setTimeout(() => { document.title = s.up + ' | SocialBoost Leonida'; }, 50);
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
