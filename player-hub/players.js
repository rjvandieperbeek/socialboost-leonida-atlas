/* global window, document, localStorage, UserStore, state, view, EXTRA_PAGES, IntersectionObserver, fetch, history, location, URLSearchParams, Blob, URL, requestAnimationFrame */
(() => {
  'use strict';
  if (window.__sbPlayersLoaded) return;
  window.__sbPlayersLoaded = true;

  // The hosted GTA 6 HQ build ships static-host.js, which replaces window.fetch and answers every URL that
  // starts with '/api/' itself (404 for anything unknown). The SocialBoost account/community API lives under
  // /api/v1 on the real backend, so request it with an absolute same-origin URL that the shim leaves alone.
  // Route access that works for hash URLs (/#/players) and for clean URLs (/players) when the SBR runtime is present.
  const sbLoc = (window.SBR && window.SBR.loc) || window.location;
  // Mirrors the five Elite stars in progression-v1.json (levels 10, 20, 25, 30, 35); keep in sync.
  const ELITE_STARS = [
    { level: 10, title: 'Streetwise', detail: 'Prestigebadge' },
    { level: 20, title: 'Veteran', detail: 'Prestigebadge' },
    { level: 25, title: 'Kingpin', detail: 'Titel en profielkader' },
    { level: 30, title: 'Extra collectiecapaciteit', detail: 'Meer ruimte voor persoonlijke collecties' },
    { level: 35, title: 'Syndicate', detail: 'Elite-onderscheiding: je bent Elite' }
  ];
  const sbCleanState = () => { if (window.SBR) window.SBR.state('#/players'); else history.replaceState(null, '', window.location.pathname + '#players'); };
  const sbFetch = (path, init) => fetch(new URL(path, window.location.origin).href, init);

  // Canonical Player Hub route is #players. Normalize legacy links so old bookmarks and emails keep working.
  if (!window.SBR && ['#/my-leonida', '#/players'].includes(location.hash)) location.hash = '#players';

  const PROFILE_KEY = 'socialboost-player-profile-v1';
  const DEFAULT_BIO = 'Jouw reis door Leonida begint hier.';
  const LEGACY_DEFAULT_BIO = 'Your journey through Leonida starts here.';
  const AVATARS = ['🎮','🦈','🐊','🚘','🌴','⭐','💀','🔥','🏁','🌊','🦅','🐬'];

  // GTA-style line icons for the avatar keys (keys stay the stored emoji, so saved profiles and the API keep working).
  const AVATAR_SVG = {
    '🎮':'<path d="M7 8h10a4 4 0 0 1 4 4v2.2a2.8 2.8 0 0 1-4.9 1.8L14.6 14H9.4L7.9 16A2.8 2.8 0 0 1 3 14.200V12a4 4 0 0 1 4-4z"/><path d="M8 10.500v3M6.500 12h3"/><circle cx="16" cy="11" r=".8"/><circle cx="18" cy="13" r=".8"/>',
    '🦈':'<path d="M2 14c4-4 10-5 16-3l4-3-1 5 1 5-4-2c-6 2-12 1-16-2z"/><path d="M10 11.500 12 5l3 5.500"/><circle cx="6.500" cy="13" r=".6"/>',
    '🐊':'<path d="M2 14h8l2-3h4l1.500 2H22v3l-3 1H5l-3-1z"/><path d="M6 14v-2M9 14v-2M17 16v-1.500"/><circle cx="15" cy="11" r=".7"/>',
    '🚘':'<path d="M3 16v-3l2-4.500h10l3.500 4.500H21v3z"/><path d="M5 12h13"/><circle cx="7.500" cy="17.500" r="1.800"/><circle cx="16.500" cy="17.500" r="1.800"/>',
    '🌴':'<path d="M12 21c0-4 0-8 1-12"/><path d="M13 9c-2-3-6-3-9-1M13 9c0-4 3-6 7-5M13 9c-1-3-2-5-5-6M13 9c3-1 6 0 8 3M13 9c2 1 3 3 3 5"/>',
    '⭐':'<path d="m12 3 2.700 5.600 6.100.9-4.400 4.300 1 6.100L12 17l-5.400 2.900 1-6.100-4.400-4.300 6.100-.9z"/>',
    '💀':'<path d="M12 3a7 7 0 0 0-7 7c0 2.500 1 4 3 5v3h8v-3c2-1 3-2.500 3-5a7 7 0 0 0-7-7z"/><circle cx="9" cy="11" r="1.300"/><circle cx="15" cy="11" r="1.300"/><path d="M12 13.500v1.500M10 18v-2M14 18v-2"/>',
    '🔥':'<path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-4-1-6 1-9z"/>',
    '🏁':'<path d="M5 21V4"/><path d="M5 5h14l-2 4 2 4H5"/><path d="M9 5v8M13 5v8M5 9h14"/>',
    '🌊':'<path d="M2 15c3-5 6-5 9-1 2 3 5 3 8-1"/><path d="M2 19c3-3 6-3 9 0 2 2 5 2 9-1"/><path d="M6 11c1-5 5-8 10-7-3 1-4 3-4 5"/>',
    '🦅':'<path d="M3 8c3 0 6 1 9 4 3-3 6-4 9-4-1 4-3 7-6 8l-3 3-3-3c-3-1-5-4-6-8z"/><path d="M12 12v3"/>',
    '🐬':'<path d="M3 15c2-5 7-8 13-6l3-3v5c0 4-4 7-9 7-3 0-5-1-7-3z"/><path d="M10 9.500 9 5l4 3"/><circle cx="15.500" cy="11" r=".6"/>'
  };
  const avatarSvg = (key) => AVATAR_SVG[key] ? '<svg class="sb-ph-avatar-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + AVATAR_SVG[key] + '</svg>' : '';
  const AVATAR_SELECTOR = '.sb-ph-avatar,.sb-ph-avatar-option,.sb-ph-map-player-avatar,.sb-ph-social-avatar,.sb-ph-public-avatar';
  let avatarTimer = 0;
  const iconifyAvatars = () => {
    avatarTimer = 0;
    document.querySelectorAll(AVATAR_SELECTOR).forEach(node => {
      const key = node.textContent.trim();
      if (!AVATAR_SVG[key] || node.querySelector('.sb-ph-avatar-svg')) return;
      node.innerHTML = avatarSvg(key);
    });
  };
  new window.MutationObserver(() => { if (!avatarTimer) avatarTimer = window.setTimeout(iconifyAvatars, 30); }).observe(document.documentElement, { childList:true, subtree:true, characterData:true });

  const ICONS = {
    star:'<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z"/>',
    pin:'<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
    gem:'<path d="m6 3 12 0 4 6-10 12L2 9l4-6Z"/><path d="M2 9h20M8 3l4 18 4-18M6 3l-4 6m16-6 4 6"/>',
    folder:'<path d="M3 6a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6Z"/>',
    car:'<path d="m5 11 1.5-5h11L19 11l2 2v5h-2v-2H5v2H3v-5l2-2Z"/><path d="M6 11h12M7 16h.01M17 16h.01"/>',
    trophy:'<path d="M8 21h8m-4-4v4M7 4h10v5a5 5 0 0 1-10 0V4Zm0 2H4v2a4 4 0 0 0 4 4m9-6h3v2a4 4 0 0 1-4 4"/>',
    compass:'<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2.2 4.8-4.8 2.2 2.2-4.8 4.8-2.2Z"/>',
    map:'<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Z"/><path d="M9 3v15m6-12v15"/>',
    book:'<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22V5.5Z"/><path d="M4 17a2.5 2.5 0 0 1 2.5-2.5H20"/>',
    target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    lock:'<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3"/>',
    arrow:'<path d="M7 17 17 7M7 7h10v10"/>',
    activity:'<path d="M3 12h4l3-8 4 16 3-8h4"/>',
    check:'<path d="m5 12 4 4L19 6"/>',
    sparkle:'<path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Zm7 11 .9 2.1L22 17l-2.1.9L19 20l-.9-2.1L16 17l2.1-.9L19 14Z"/>',
    users:'<path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    search:'<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
    calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/>',
    shield:'<path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/>',
    gift:'<rect x="3" y="8" width="18" height="13" rx="2"/><path d="M12 8v13M3 12h18M12 8H7.5a2.5 2.5 0 1 1 2.45-3.02L12 8Zm0 0h4.5a2.5 2.5 0 1 0-2.45-3.02L12 8Z"/>',
    flame:'<path d="M8.5 14.5c0-2 1.5-3.5 3.5-6 2 2.5 3.5 4 3.5 6a3.5 3.5 0 1 1-7 0Z"/><path d="M12 22a7 7 0 0 0 7-7c0-3-1.5-5-4-8 .2 3-1.2 4-2 5-1-2-2-3-2-6-3 3-5 6-5 9a6 6 0 0 0 6 7Z"/>',
    user:'<path d="M20 21a8 8 0 0 0-16 0"/><circle cx="12" cy="8" r="5"/>',
    globe:'<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20"/>',
    heart:'<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z"/>',
    checkCircle:'<circle cx="12" cy="12" r="10"/><path d="m8 12 2.5 2.5L16 9"/>',
    bolt:'<path d="m13 2-3 8h7l-6 12 1-9H5l8-11Z"/>',
    clock:'<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    message:'<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8A8.5 8.5 0 0 1 8.7 3.9a8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z"/>',
    settings:'<circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.5.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.5-.9l-1.7.7-1.4-2.4L6.7 15a8 8 0 0 1 0-1.8l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.5-.9l.3-1.8H13l.3 1.8a8 8 0 0 1 1.5.9l1.7-.7 1.4 2.4-1.4 1.1a8 8 0 0 1 0 1.8Z"/>',
    clapperboard:'<path d="M4 4h16v16H4z"/><path d="m4 8 16-4M8 4l4 4m4-4 4 4"/>',
    menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
    userRound:'<circle cx="12" cy="8" r="4"/><path d="M5 21a7 7 0 0 1 14 0"/>',
    chart:'<path d="M4 19V5m0 14h17"/><path d="m7 15 4-4 3 2 6-7"/><path d="M16 6h4v4"/>',
    'palm-tree':'<path d="M12 21c.2-5 1-9 3-13"/><path d="M14 8C8 8 5 5 4 3c5-1 9 1 10 5 1-4 4-6 7-6-1 4-3 6-7 6Z"/><path d="M14 8c-5-2-8-1-11 1 3 3 7 3 11 1"/>',
  };
  const icon = (name, extra='') => `<svg class="sb-ph-icon ${extra}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.sparkle}</svg>`;

  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  })[c]);

  const readProfile = () => {
    try { return JSON.parse(localStorage.getItem(PROFILE_KEY)) || {}; }
    catch { return {}; }
  };

  const saveProfile = (profile) => {
    try {
      localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
      return true;
    } catch { return false; }
  };

  // Match the existing Voortgang page: tracked records are counted by their stored keys.
  const objectCount = (value) => value && typeof value === 'object' && !Array.isArray(value)
    ? Object.keys(value).length : 0;

  const readStore = (key, fallback) => {
    try {
      return typeof UserStore !== 'undefined' && UserStore
        ? UserStore.get(key, fallback) ?? fallback
        : fallback;
    } catch { return fallback; }
  };

  function getStats() {
    const categories = Array.isArray(state?.wiki?.categories) ? state.wiki.categories : [];
    const entries = categories.flatMap((category) =>
      (state.wiki[category.key] || []).map((entry) => ({
        section: category.key,
        entry,
        ref: `${category.key}/${entry.slug}`
      }))
    );

    const validRefs = new Set(entries.map((item) => item.ref));
    const discoveredRaw = readStore('discovered', []);
    const discovered = Array.isArray(discoveredRaw)
      ? [...new Set(discoveredRaw.filter((ref) => validRefs.has(ref)))] : [];

    const placeRefs = new Set(entries
      .filter((item) => ['locations', 'businesses'].includes(item.section))
      .map((item) => item.ref));
    const placesFound = discovered.filter((ref) => placeRefs.has(ref)).length;

    let tracker;
    try {
      const trackerItems = typeof window.trackerItems === 'function' ? window.trackerItems() : [];
      tracker = Array.isArray(trackerItems) ? trackerItems : [];
    } catch { tracker = []; }
    const ticks = readStore('collectible-ticks', {});
    const validCollectibles = new Set(tracker.map((item) => item.entry.slug));
    const collectibles = Object.keys(ticks || {})
      .filter((slug) => validCollectibles.has(slug) && Boolean(ticks[slug])).length;

    const guideChecks = readStore('guide-checks', {});
    const guideSteps = guideChecks && typeof guideChecks === 'object' ? Object.keys(guideChecks).length : 0;

    const trophyEntries = state.wiki.achievements || [];
    const validTrophies = new Set(trophyEntries.map((entry) => entry.slug));
    const earnedRaw = readStore('trophies-earned', {});
    // The existing Voortgang page counts valid trophy keys, so keep both screens identical.
    const trophies = Object.keys(earnedRaw || {})
      .filter((slug) => validTrophies.has(slug)).length;

    const challengeData = readStore('challenges-done', {});
    const challenges = challengeData && typeof challengeData === 'object' ? Object.keys(challengeData).length : 0;
    const favourites = readStore('favourites', []);
    const collections = readStore('collections', []);
    const garage = readStore('garage', {});
    const journal = readStore('journal', []);
    const journalEntries = Array.isArray(journal) ? journal.length : objectCount(journal);
    const cardRefs = new Set(entries.filter((item) => /card/i.test(String(item.section || ''))).map((item) => item.ref));
    const cardsFound = discovered.filter((ref) => cardRefs.has(ref)).length;

    const counts = {
      discoveries: discovered.length,
      places: placesFound,
      collectibles,
      guideSteps,
      trophies,
      challenges,
      journal: journalEntries,
      cards: cardsFound,
      favourites: Array.isArray(favourites) ? favourites.length : 0,
      collections: Array.isArray(collections) ? collections.length : 0,
      garage: objectCount(garage)
    };

    const xp = counts.discoveries * 10 +
      counts.collectibles * 5 +
      counts.guideSteps * 5 +
      counts.trophies * 20 +
      counts.challenges * 10;

    const achievementList = trophyEntries.map((entry) => ({ slug: entry.slug, name: entry.name, earned: Boolean(earnedRaw && earnedRaw[entry.slug]) }))
      .sort((x, y) => Number(y.earned) - Number(x.earned));
    const latestNews = [...(state.wiki.news || [])].sort((x, y) => String(y.date || '').localeCompare(String(x.date || '')))[0] || null;

    // Progress per county (Vice-Dale, Kelly, ...) from the same wiki locations the map uses.
    const found = new Set(discovered);
    const countyMap = new Map();
    (state.wiki.locations || []).forEach((entry) => {
      const name = entry && entry.facts && entry.facts.county;
      if (!name) return;
      const row = countyMap.get(name) || { name, total: 0, found: 0 };
      row.total += 1;
      if (found.has('locations/' + entry.slug)) row.found += 1;
      countyMap.set(name, row);
    });
    const districts = [...countyMap.values()].sort((x, y) => y.total - x.total || x.name.localeCompare(y.name));

    const seen = new Set(discovered);
    const undiscovered = (state.wiki.locations || []).filter((e) => e && e.slug && !seen.has('locations/' + e.slug)).sort((a, b) => String(a.slug).localeCompare(String(b.slug)));
    const dayNo = Math.floor(Date.now() / 86400000);
    const recommended = undiscovered.length ? Array.from({ length: Math.min(3, undiscovered.length) }, (_, i) => undiscovered[(dayNo * 3 + i) % undiscovered.length]) : [];
    return { counts, xp, districts, achievementList, latestNews, recommended, totalEntries: entries.length, totalCollectibles: tracker.length };
  }

  function renderMyLeonida() {
    window.__sbRenderCount = (window.__sbRenderCount || 0) + 1;
    const publicParams = new URLSearchParams(sbLoc.hash.split('?')[1] || '');
    const publicProfileToken = publicParams.get('public') || ''; const publicProfileMatch = /^[A-Za-z0-9_-]{22}$/.test(publicProfileToken) ? [null,publicProfileToken] : null;
    const publicShareToken = publicParams.get('share') || ''; const publicShareMatch = /^[a-f0-9]{64}$/.test(publicShareToken) ? [null,publicShareToken] : null;
    if (publicProfileMatch || publicShareMatch) {
      const isProfile = Boolean(publicProfileMatch);
      const token = (publicProfileMatch || publicShareMatch)[1];
      document.title = isProfile ? 'Spelersprofiel | SocialBoost' : 'Gedeelde ontdekking | SocialBoost';
      view.innerHTML = `<section class="sb-ph-public-profile"><a href="#/players" class="sb-ph-public-back">← Terug naar spelers</a><div class="sb-ph-public-content" id="sb-ph-public-content"><span class="sb-ph-eyebrow">SOCIALBOOST COMMUNITY</span><h1>Profiel laden…</h1></div></section>`;
      const host = document.getElementById('sb-ph-public-content');
      sbFetch('/api/v1/' + (isProfile ? 'public-profiles/' : 'community/shares/') + encodeURIComponent(token), {credentials:'same-origin',headers:{'Accept':'application/json'}})
        .then(async response => { const result=await response.json().catch(()=>({})); if(!response.ok||!result.ok) throw new Error(result.error?.message||'Deze pagina is niet beschikbaar.'); return result.data; })
        .then(async data => {
          if (isProfile) {
            const p=data.profile||{}; host.innerHTML='<span class="sb-ph-eyebrow">OPENBAAR SPELERSPROFIEL</span><div class="sb-ph-public-avatar"></div><h1></h1><p class="sb-ph-public-bio"></p><div class="sb-ph-public-social"><span class="sb-ph-public-followers"></span><button type="button" id="sb-ph-public-follow">Volgen</button><button type="button" id="sb-ph-public-favorite">☆ Favoriet</button></div><div class="sb-ph-public-stats"></div><form id="sb-ph-public-report" class="sb-ph-public-report"><label>Reden<select name="reason"><option value="spam">Spam</option><option value="harassment">Intimidatie</option><option value="inappropriate">Ongepaste inhoud</option><option value="personal_information">Persoonlijke gegevens</option><option value="impersonation">Impersonatie</option><option value="other">Anders</option></select></label><label>Toelichting<textarea name="details" maxlength="500"></textarea></label><button type="submit">Speler melden</button><button type="button" id="sb-ph-public-block">Speler blokkeren</button><p aria-live="polite"></p></form>';
            host.querySelector('.sb-ph-public-avatar').textContent=p.avatar||'🎮';host.querySelector('h1').textContent=p.gamertag||'Leonida Player';host.querySelector('.sb-ph-public-bio').textContent=p.bio||'';
            const social=p.social||{};host.querySelector('.sb-ph-public-followers').textContent=(social.followers||0)+' volgers';
            const followButton=host.querySelector('#sb-ph-public-follow'),favoriteButton=host.querySelector('#sb-ph-public-favorite');
            if(social.isOwner){followButton.hidden=true;favoriteButton.hidden=true;}
            followButton.textContent=social.following?'Volgend':'Volgen';favoriteButton.textContent=social.favorite?'★ Favoriet':'☆ Favoriet';
            const socialSession=await sbFetch('/api/v1/session',{credentials:'same-origin'}).then(r=>r.json()).catch(()=>({data:{authenticated:false}}));
            if(!socialSession.data?.authenticated){followButton.disabled=true;favoriteButton.disabled=true;followButton.title='Log in om spelers te volgen.';favoriteButton.title='Log in om favorieten te beheren.';}
            else {
              const socialAction=async(button,path,body,method,successText)=>{
                button.disabled=true;try{const response=await sbFetch('/api/v1/'+path,{method,credentials:'same-origin',headers:{'Content-Type':'application/json','X-CSRF-Token':socialSession.data.csrfToken},body:body?JSON.stringify(body):undefined}).then(r=>r.json());if(!response.ok)throw new Error(response.error?.message||'Actie niet gelukt.');button.textContent=successText;const refreshed=await sbFetch('/api/v1/public-profiles/'+encodeURIComponent(token),{credentials:'same-origin'}).then(r=>r.json());const next=refreshed.data?.profile?.social||{};host.querySelector('.sb-ph-public-followers').textContent=(next.followers||0)+' volgers';return true;}catch(error){form.querySelector('p').textContent=error.message;return false;}finally{button.disabled=false;}
              };
              followButton.addEventListener('click',async()=>{const was=social.following;const ok=await socialAction(followButton,was?'community/follows/'+token:'community/follows',was?null:{publicSlug:token},was?'DELETE':'POST',was?'Volgen':'Volgend');if(ok)social.following=!was;});
              favoriteButton.addEventListener('click',async()=>{const was=social.favorite;const ok=await socialAction(favoriteButton,was?'community/favorites/'+token:'community/favorites',was?null:{publicSlug:token},was?'DELETE':'POST',was?'☆ Favoriet':'★ Favoriet');if(ok)social.favorite=!was;});
            }
            const stats=host.querySelector('.sb-ph-public-stats');Object.entries(p.stats||{}).forEach(([key,value])=>{const card=document.createElement('div');card.className='sb-ph-public-stat';const strong=document.createElement('strong');strong.textContent=String(value);const label=document.createElement('span');label.textContent=({level:'Level',xp:'XP',discoveries:'Ontdekkingen',collectibles:'Collectibles',trophies:'Trophies'})[key]||key;card.append(strong,label);stats.append(card);});
            const form=host.querySelector('#sb-ph-public-report');form.addEventListener('submit',async e=>{e.preventDefault();const p=e.currentTarget;const msg=p.querySelector('p');try{const session=await sbFetch('/api/v1/session',{credentials:'same-origin'}).then(r=>r.json());if(!session.data?.authenticated)throw new Error('Log in om een melding te versturen.');const response=await sbFetch('/api/v1/community/reports',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-CSRF-Token':session.data.csrfToken},body:JSON.stringify({publicSlug:token,reason:p.elements.reason.value,details:p.elements.details.value})}).then(r=>r.json());if(!response.ok)throw new Error(response.error?.message||'Melden is niet gelukt.');msg.textContent='Bedankt. Je melding is verstuurd.';}catch(error){msg.textContent=error.message;}});
            host.querySelector('#sb-ph-public-block').addEventListener('click',async()=>{const msg=form.querySelector('p');try{const session=await sbFetch('/api/v1/session',{credentials:'same-origin'}).then(r=>r.json());if(!session.data?.authenticated)throw new Error('Log in om een speler te blokkeren.');const response=await sbFetch('/api/v1/community/blocks',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-CSRF-Token':session.data.csrfToken},body:JSON.stringify({publicSlug:token})}).then(r=>r.json());if(!response.ok)throw new Error(response.error?.message||'Blokkeren is niet gelukt.');msg.textContent='Speler geblokkeerd.';}catch(error){msg.textContent=error.message;}});
          } else {
            const sh=data.share||{};host.innerHTML='<span class="sb-ph-eyebrow">GEDEELDE COMMUNITY-INHOUD</span><h1></h1><p class="sb-ph-public-by"></p><div class="sb-ph-public-items"></div><form id="sb-ph-share-report" class="sb-ph-public-report"><label>Reden<select name="reason"><option value="spam">Spam</option><option value="harassment">Intimidatie</option><option value="inappropriate">Ongepaste inhoud</option><option value="personal_information">Persoonlijke gegevens</option><option value="impersonation">Impersonatie</option><option value="other">Anders</option></select></label><label>Toelichting<textarea name="details" maxlength="500"></textarea></label><button type="submit">Gedeelde inhoud melden</button><p aria-live="polite"></p></form>';host.querySelector('h1').textContent=sh.title||'Gedeelde inhoud';host.querySelector('.sb-ph-public-by').textContent='Gedeeld door '+(sh.player?.gamertag||'SocialBoost-speler');const list=host.querySelector('.sb-ph-public-items');(sh.items||[]).forEach(item=>{const card=document.createElement('article');card.className='sb-ph-public-item';const title=document.createElement('strong');title.textContent=item.label;const category=document.createElement('span');category.textContent=item.category||'';card.append(title,category);list.append(card);});host.querySelector('#sb-ph-share-report').addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget;const msg=form.querySelector('p');try{const session=await sbFetch('/api/v1/session',{credentials:'same-origin'}).then(r=>r.json());if(!session.data?.authenticated)throw new Error('Log in om een melding te versturen.');const response=await sbFetch('/api/v1/community/reports',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-CSRF-Token':session.data.csrfToken},body:JSON.stringify({shareToken:token,reason:form.elements.reason.value,details:form.elements.details.value})}).then(r=>r.json());if(!response.ok)throw new Error(response.error?.message||'Melden is niet gelukt.');msg.textContent='Bedankt. Je melding is verstuurd.';}catch(error){msg.textContent=error.message;}});
          }
        })
        .catch(error=>{host.innerHTML='<span class="sb-ph-eyebrow">SOCIALBOOST COMMUNITY</span><h1>Pagina niet beschikbaar</h1><p></p>';host.querySelector('p').textContent=error.message;});
      return;
    }
    document.title = 'Mijn Leonida — Jouw reis | SocialBoost';
    const pageDescription = document.querySelector('meta[name="description"]');
    if (pageDescription) pageDescription.content = 'Volg je SocialBoost-level, XP, missies, ontdekkingen en persoonlijke voortgang in Leonida.';
    const profile = readProfile();
    const gamertag = String(profile.gamertag || 'Leonida Player').trim().slice(0, 24) || 'Leonida Player';
    const bio = String(profile.bio || DEFAULT_BIO).trim().slice(0, 100);
    const avatar = AVATARS.includes(profile.avatar) ? profile.avatar : '🎮';
    // Bridge the existing host UserStore to the isolated same-origin Mijn Leonida iframe.
    // Cloud writes still require the API preview + explicit confirmation inside the iframe.
    const cloudSyncParts = ['favourites','favourite-pins','collections','discovered','discovered-scoped','collectible-ticks','guide-checks','routes','journal','weapon-locker','garage','trophies-earned','cheats-done','challenges-done','map-markers'];
    const mergeBridgeValue = (local, remote, part = '') => {
      if (Array.isArray(local) && Array.isArray(remote)) {
        const result = [...local];
        if (part === 'journal') {
          const knownIds = new Set(local.filter(item => item && typeof item === 'object' && typeof item.id === 'string' && item.id).map(item => item.id));
          const seen = new Set(local.map(item => JSON.stringify(item)));
          remote.forEach(item => {
            if (item && typeof item === 'object' && typeof item.id === 'string' && item.id) {
              if (!knownIds.has(item.id)) { result.push(item); knownIds.add(item.id); }
              return;
            }
            const key = JSON.stringify(item);
            if (!seen.has(key)) { result.push(item); seen.add(key); }
          });
          return result;
        }
        const seen = new Set(local.map(item => JSON.stringify(item)));
        remote.forEach(item => { const key = JSON.stringify(item); if (!seen.has(key)) { result.push(item); seen.add(key); } });
        return result;
      }
      if (local && remote && typeof local === 'object' && typeof remote === 'object' && !Array.isArray(local) && !Array.isArray(remote)) {
        const result = { ...local };
        Object.entries(remote).forEach(([key,value]) => {
          result[key] = Object.prototype.hasOwnProperty.call(result,key) ? mergeBridgeValue(result[key],value,part) : value;
        });
        return result;
      }
      return local === undefined ? remote : local;
    };
    window.__sbLeonidaReadLocalProgress = () => {
      const progress = {};
      cloudSyncParts.forEach(part => {
        const value = readStore(part, null);
        if (!value || typeof value !== 'object') return;
        const hasRecords = Array.isArray(value) ? value.length > 0 : Object.keys(value).length > 0;
        if (hasRecords) progress[part] = value;
      });
      return progress;
    };
    window.__sbLeonidaRestoreProgress = remote => {
      if (!remote || typeof remote !== 'object' || typeof UserStore === 'undefined' || !UserStore || typeof UserStore.set !== 'function') {
        throw new Error('Lokale voortgangsopslag is niet beschikbaar. Er is niets gewijzigd.');
      }
      let changed = 0;
      cloudSyncParts.forEach(part => {
        if (!Object.prototype.hasOwnProperty.call(remote, part)) return;
        const local = readStore(part, Array.isArray(remote[part]) ? [] : {});
        const merged = mergeBridgeValue(local, remote[part], part);
        if (JSON.stringify(local) !== JSON.stringify(merged)) { window.__sbRestoring = true; UserStore.set(part, merged); window.setTimeout(() => { window.__sbRestoring = false; }, 400); changed++; }
      });
      return { changed };
    };
    const { counts, xp, totalCollectibles, districts = [], achievementList = [], latestNews = null, recommended = [] } = getStats();

    const LEVEL_XP_TOTALS = [0,100,230,380,560,770,1010,1270,1560,1880,2230,2600,3000,3430,3880,4360,4870,5410,5970,6560,7180,7830,8500,9200,9930,10680,11460,12270,13110,13970,14860,15780,16730,17700,18700,19730,20780,21860,22970,24110,25270,26460,27680,28930,30200,31500,32830,34180,35560,36970];
    const LEVEL_RANKS = ['Nieuwkomer','Rookie','Street Scout','Verkenner','Local','Runner','Navigator','Driver','Tracker','Streetwise','Pathfinder','Wheelman','Road Captain','Outrider','Trailblazer','Specialist','Fixer','Operator','Enforcer','Veteran','Ace','Maverick','Strategist','Shadow','Kingpin','Shotcaller','Underboss','Collector','Mastermind','High Roller','Insider','Ghost','Phantom','Night Runner','Syndicate','Executive','Architect','Legend','Icon','Dominator','Untouchable','Overlord','Magnate','Warlord','Mythic','Immortal','Apex','Grandmaster','Iconic','Leonida Legend'];
    const safeXP = Math.max(0, Math.min(Number(xp) || 0, LEVEL_XP_TOTALS[49]));
    let levelIndex = 0;
    for (let i = 1; i < LEVEL_XP_TOTALS.length; i++) {
      if (safeXP >= LEVEL_XP_TOTALS[i]) levelIndex = i;
      else break;
    }
    const level = levelIndex + 1;
    const rank = LEVEL_RANKS[levelIndex];
    const levelXP = safeXP - LEVEL_XP_TOTALS[levelIndex];
    const xpForNext = level < 50 ? LEVEL_XP_TOTALS[levelIndex + 1] - LEVEL_XP_TOTALS[levelIndex] : 0;
    const progress = level < 50 ? Math.round(levelXP / xpForNext * 100) : 100;
    // Mirrors rewardCatalog in progression-v1.json (15 rewards); keep both in sync. The server is the source of truth.
    const progressionRewards = [
      {level:1,type:'badge',title:'Eerste Stap',detail:'Je reis door Leonida begint'},
      {level:3,type:'accent',title:'Neon Pink',detail:'Profielaccent'},
      {level:5,type:'title',title:'Local',detail:'Rangtitel'},
      {level:7,type:'frame',title:'Vice',detail:'Profielkader'},
      {level:10,type:'badge',title:'Streetwise',detail:'Prestigebadge'},
      {level:13,type:'frame',title:'Neon Palm',detail:'Profielkader'},

      {level:15,type:'title',title:'Trailblazer',detail:'Rangtitel'},
      {level:18,type:'theme',title:'Sunset',detail:'Dashboardthema'},
      {level:20,type:'badge',title:'Veteran',detail:'Prestigebadge'},
      {level:25,type:'bundle',title:'Kingpin',detail:'Titel en profielkader'},
      {level:30,type:'capacity',title:'Extra collectiecapaciteit',detail:'Meer ruimte voor persoonlijke collecties'},
      {level:35,type:'badge',title:'Syndicate',detail:'Elite-onderscheiding: je bent Elite'},
      {level:40,type:'theme',title:'Midnight',detail:'Dashboardthema'},
      {level:45,type:'title',title:'Mythic',detail:'Rangtitel'},
      {level:50,type:'bundle',title:'Leonida Legend',detail:'Legendarische titel, kader en badge'}
    ];
    const nextReward = progressionRewards.find(item => item.level > level) || null;
    const unlockedRewardCount = progressionRewards.filter(item => item.level <= level).length;
    const rewardPreview = progressionRewards;

    // Progress hero model. One function feeds both the first render and the server update, so the
    // ring, the XP line and the Elite stars can never disagree with each other.
    const ELITE_LEVEL = 35;
    const ELITE_STAR_LEVELS = [10, 20, 25, 30, 35];
    const ARC_LENGTH = 2 * Math.PI * 52;
    const progressHeroModel = (totalXpValue, levelValue, rankValue) => {
      const lvl = Math.max(1, Math.min(50, Number(levelValue) || 1));
      const idx = lvl - 1;
      const total = Math.max(0, Math.min(Number(totalXpValue) || 0, LEVEL_XP_TOTALS[49]));
      const span = lvl < 50 ? LEVEL_XP_TOTALS[idx + 1] - LEVEL_XP_TOTALS[idx] : 0;
      const into = total - LEVEL_XP_TOTALS[idx];
      const pct = lvl < 50 && span > 0 ? Math.max(0, Math.min(100, Math.round(into / span * 100))) : 100;
      const stars = ELITE_STAR_LEVELS.filter(item => lvl >= item).length;
      const nextStar = ELITE_STAR_LEVELS.find(item => lvl < item) || null;
      const nextStarXp = nextStar ? Math.max(0, LEVEL_XP_TOTALS[nextStar - 1] - total) : 0;
      const nf = value => Number(value).toLocaleString('nl-NL');
      return {
        level: lvl,
        rank: String(rankValue || LEVEL_RANKS[idx]),
        pct,
        arc: (pct / 100 * ARC_LENGTH).toFixed(1),
        xpText: nf(total) + ' XP verdiend',
        nextText: lvl < 50 ? 'Nog ' + nf(span - into) + ' XP naar ' + LEVEL_RANKS[lvl] + '.' : 'Maximaal level bereikt.',
        barText: lvl < 50 ? nf(into) + ' / ' + nf(span) + ' XP in dit level' : 'Level 50, Leonida Legend',
        stars,
        starsText: stars + ' van ' + ELITE_STAR_LEVELS.length + ' sterren',
        eliteCopy: lvl >= ELITE_LEVEL
          ? 'Je bent Elite. Verdiend met spelen, dat kan niemand kopen.'
          : 'Volgende ster: level ' + nextStar + ', ' + LEVEL_RANKS[nextStar - 1] + ', nog ' + nf(nextStarXp) + ' XP. Op level ' + ELITE_LEVEL + ' (' + LEVEL_RANKS[ELITE_LEVEL - 1] + ') ben je Elite. Verdiend met spelen, nooit gekocht.'
      };
    };
    const progressStarSvg = on => '<svg class="sb-ph-prog-star' + (on ? ' is-on' : '') + '" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.7 5.8 6.3.7-4.7 4.3 1.3 6.2L12 16.8 6.4 20l1.3-6.2L3 9.5l6.3-.7z"/></svg>';
    const progressStarsHTML = count => ELITE_STAR_LEVELS.map((_, i) => progressStarSvg(i < count)).join('');
    const heroModel = progressHeroModel(safeXP, level, rank);

    const achievements = [
      { icon:'🧭', title:'Eerste stappen', desc:'Ontdek je eerste database-item', value:counts.discoveries, target:1 },
      { icon:'📍', title:'Leonida-verkenner', desc:'Ontdek 10 database-items', value:counts.discoveries, target:10 },
      { icon:'🗺️', title:'Lokale legende', desc:'Ontdek 50 database-items', value:counts.discoveries, target:50 },
      { icon:'💎', title:'Schattenjager', desc:'Vind 10 collectibles', value:counts.collectibles, target:10 },
      { icon:'🏆', title:'Trophy-verzamelaar', desc:'Behaal je eerste geregistreerde trophy', value:counts.trophies, target:1 },
      { icon:'📖', title:'Gidskenner', desc:'Voltooi 10 gidsstappen', value:counts.guideSteps, target:10 },
      { icon:'🚘', title:'Garagehouder', desc:'Sla je eerste voertuig op', value:counts.garage, target:1 },
      { icon:'🎯', title:'Uitdager', desc:'Voltooi 10 geregistreerde challenges', value:counts.challenges, target:10 },
      { icon:'⭐', title:'Opkomende speler', desc:'Bereik SocialBoost-level 5', value:level, target:5 }
    ].map((item) => ({ ...item, done:item.value >= item.target }));

    const unlocked = achievements.filter((item) => item.done).length;
    const nextAchievement = achievements.find((item) => !item.done) || null;
    const nextAchievementProgress = nextAchievement
      ? Math.min(100, Math.round(nextAchievement.value / nextAchievement.target * 100)) : 100;
    const profileIsPersonalised = gamertag !== 'Leonida Player' || avatar !== '🎮' || bio !== DEFAULT_BIO && bio !== LEGACY_DEFAULT_BIO;
    const onboardingItems = [
      { id:'profile', title:'Maak je profiel persoonlijk', detail:'Kies je gamertag en avatar.', href:'#/my-leonida', target:'player-profile', action:'Profiel bewerken', done:profileIsPersonalised },
      { id:'discover', title:'Ontdek je eerste item', detail:'Verken de Leonida-database.', href:'#/wiki', action:'Database openen', done:counts.discoveries > 0 },
      { id:'guide', title:'Voltooi je eerste gidsstap', detail:'Vink een stap af in een gids.', href:'#/socialboost-intel?mission=guide_step', action:'Intel openen', done:counts.guideSteps > 0 }
    ];
    const statCards = [
      ['star', counts.favourites, 'Favorieten', '#/saved'],
      ['pin', counts.places, 'Locaties ontdekt', '#/map'],
      ['gem', `${counts.collectibles}/${totalCollectibles}`, 'Collectibles gevonden', '#/tracker'],
      ['book', counts.guideSteps, 'Gidsstappen voltooid', '#/socialboost-intel?mission=guide_step'],
      ['activity', counts.journal, 'Journal-items', '#/journal'],
      ['star', counts.cards, 'Kaarten ontdekt', '#/wiki'],
      ['folder', counts.collections, 'Collecties', '#/saved'],
      ['car', counts.garage, 'Voertuigen in garage', '#/garage'],
      ['trophy', counts.trophies, 'Trophies behaald', '#/trophies'],
      ['target', counts.challenges, 'Challenges voltooid', '#/challenges']
    ];

    view.innerHTML = `
      <section class="sb-playerhub" translate="no" data-hub-view="dash" data-screen="today">
        <div class="sb-ph-journey-topbar">
          <a class="sb-ph-journey-brand" href="#players" aria-label="Mijn Leonida start"><span class="sb-ph-journey-mark">${icon('sparkle')}</span><span>SOCIALBOOST<small>MIJN LEONIDA</small></span></a>
          <nav aria-label="Snelle navigatie"><a href="#players" data-hub-view="dash">${icon('activity')}<span>Mijn overzicht</span></a><a href="#/map">${icon('map')}<span>Leonida-kaart</span></a><a href="#players" data-hub-view="nav">${icon('book')}<span>Database</span></a><a href="#players" data-scroll-target="player-missions">${icon('target')}<span>Missies</span></a></nav><div class="sb-ph-journey-mode" role="group" aria-label="Spelmodus"><button type="button" class="is-active" data-mode="story" aria-pressed="true">${icon('clapperboard')} Story</button><button type="button" data-mode="online" aria-pressed="false">${icon('globe')} Online <em>Binnenkort</em></button></div>
          <a class="sb-ph-journey-account" href="#players" data-scroll-target="player-profile">${esc(gamertag)} <span aria-hidden="true">↗</span></a>
        </div>
        <section class="sb-ph-acct" id="sb-ph-acct" data-state="guest" aria-label="Accountstatus">
          <div class="sb-ph-acct-guest">
            <div class="sb-ph-acct-guest-copy"><strong>Je kijkt rond als gast</strong><span>Log in om XP, levels en je voortgang te bewaren, ook op een ander apparaat.</span></div>
            <div class="sb-ph-acct-guest-actions"><button type="button" class="sb-ph-acct-btn" id="sb-ph-acct-login">Inloggen</button><button type="button" class="sb-ph-acct-btn is-primary" id="sb-ph-acct-register">Gratis account</button></div>
          </div>
          <div class="sb-ph-acct-user" hidden>
            <button type="button" class="sb-ph-acct-chip" id="sb-ph-acct-chip" aria-haspopup="menu" aria-expanded="false" aria-controls="sb-ph-acct-menu">
              <span class="sb-ph-acct-avatar" id="sb-ph-acct-avatar">${esc(avatar)}</span>
              <span class="sb-ph-acct-meta"><b id="sb-ph-acct-name">${esc(gamertag)}</b><small id="sb-ph-acct-sub">Level ${level} · ${safeXP.toLocaleString('nl-NL')} XP</small></span>
              <span class="sb-ph-acct-badge" id="sb-ph-acct-badge" hidden>ADMIN</span>
              <span class="sb-ph-acct-saved"><i aria-hidden="true"></i>Voortgang opgeslagen</span>
              <span class="sb-ph-acct-caret" aria-hidden="true">▾</span>
            </button>
            <div class="sb-ph-acct-menu" id="sb-ph-acct-menu" role="menu" hidden>
              <p class="sb-ph-acct-email" id="sb-ph-acct-email"></p>
              <button type="button" role="menuitem" data-acct-go="profile">Mijn profiel</button>
              <button type="button" role="menuitem" data-acct-go="community">Community</button>
              <button type="button" role="menuitem" data-acct-go="logout" class="is-danger">Uitloggen</button>
            </div>
          </div>
        </section>
        <nav class="sb-ph-tabs" aria-label="Mijn Leonida onderdelen">
          <a class="is-active" href="#players" data-screen-go="today" aria-current="page"><span>${icon('activity')}</span>Vandaag</a>
          <a href="#players" data-screen-go="journey"><span>${icon('route')}</span>Mijn reis</a>
          <a href="#players" data-screen-go="profile"><span>${icon('user')}</span>Profiel</a>
          <button type="button" class="sb-ph-tab-community" data-bottomnav-community><span>${icon('users')}</span>Community</button>
        </nav>
        <nav class="sb-ph-bottomnav" id="sb-ph-bottomnav" aria-label="Mijn Leonida hoofdmenu">
          <a href="#players" data-screen-go="today" data-bottomnav="today" aria-current="page"><span>${icon('activity')}</span><b>Vandaag</b></a>
          <a href="#players" data-screen-go="journey" data-bottomnav="journey"><span>${icon('route')}</span><b>Mijn reis</b></a>
          <a href="#/map" data-bottomnav="discover"><span>${icon('map')}</span><b>Ontdek</b></a>
          <a href="#/glitches" data-bottomnav="clips"><span>${icon('clapperboard')}</span><b>Clips</b></a>
          <button type="button" data-bottomnav="community" data-bottomnav-community><span>${icon('users')}</span><b>Community</b></button>
        </nav>
        <section class="sb-ph-prog-hero" id="sb-ph-prog-hero" aria-labelledby="sb-ph-prog-rank">
          <div class="sb-ph-prog-ring">
            <svg viewBox="0 0 124 124" aria-hidden="true"><defs><linearGradient id="sb-ph-prog-grad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffb16e"/><stop offset=".55" stop-color="#ee3f7c"/><stop offset="1" stop-color="#8b3bea"/></linearGradient></defs><circle cx="62" cy="62" r="52" fill="none" stroke="#2f2140" stroke-width="10"/><circle id="sb-ph-prog-arc" cx="62" cy="62" r="52" fill="none" stroke="url(#sb-ph-prog-grad)" stroke-width="10" stroke-dasharray="${heroModel.arc} ${ARC_LENGTH.toFixed(1)}" transform="rotate(-90 62 62)"/></svg>
            <div class="sb-ph-prog-ring-text"><span>LEVEL</span><strong id="sb-ph-prog-level">${heroModel.level}</strong></div>
          </div>
          <div class="sb-ph-prog-main">
            <span class="sb-ph-prog-eyebrow">STORY MODE</span>
            <h2 id="sb-ph-prog-rank">${esc(heroModel.rank)}.</h2>
            <p class="sb-ph-prog-next" id="sb-ph-prog-next">${esc(heroModel.nextText)}</p>
            <div class="sb-ph-prog-bar" role="progressbar" aria-label="Voortgang naar het volgende level" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${heroModel.pct}"><span id="sb-ph-prog-fill" style="width:${heroModel.pct}%"></span></div>
            <div class="sb-ph-prog-meta"><span id="sb-ph-prog-xp">${esc(heroModel.xpText)}</span><span id="sb-ph-prog-bartext">${esc(heroModel.barText)}</span></div>
          </div>
          <div class="sb-ph-prog-elite">
            <div class="sb-ph-prog-elite-head"><span>PAD NAAR ELITE</span><b id="sb-ph-prog-stars-count">${esc(heroModel.starsText)}</b></div>
            <div class="sb-ph-prog-stars" id="sb-ph-prog-stars" role="img" aria-label="Elite-sterren">${progressStarsHTML(heroModel.stars)}</div>
            <p id="sb-ph-prog-elite-copy">${esc(heroModel.eliteCopy)}</p>
          </div>
        </section>
        <section class="sb-ph-next-step" id="sb-ph-next-step" aria-labelledby="sb-ph-next-step-title">
          <div><span class="sb-ph-eyebrow">JOUW AANBEVOLEN ACTIE</span><h2 id="sb-ph-next-step-title">Beste volgende stap</h2><p id="sb-ph-next-step-copy">Kies een activiteit en verdien XP voor je SocialBoost-profiel.</p></div>
          <a class="sb-ph-button sb-ph-next-step-cta" id="sb-ph-next-step-cta" href="#player-missions">Bekijk dagmissies <span>+XP →</span></a>
        </section>
        <section class="sb-ph-actions" id="sb-ph-actions" aria-labelledby="sb-ph-actions-title">
          <div class="sb-ph-actions-head"><span class="sb-ph-eyebrow">WAT KUN JE DOEN</span><h2 id="sb-ph-actions-title">Verdien XP in Leonida</h2><p>Kies een activiteit. Elke actie levert eenmalig XP op en telt direct mee voor je level.</p></div>
          <div class="sb-ph-actions-grid">
            <a class="sb-ph-action" href="#/map"><span class="sb-ph-action-icon">${icon('map')}</span><strong>Ontdek op de kaart</strong><small>Vind locaties en registreer ze</small><em>+10 XP</em></a>
            <a class="sb-ph-action" href="#/tracker"><span class="sb-ph-action-icon">${icon('gem')}</span><strong>Verzamel collectibles</strong><small>Vink af wat je gevonden hebt</small><em>+5 XP</em></a>
            <a class="sb-ph-action" href="#/manual"><span class="sb-ph-action-icon">${icon('book')}</span><strong>Volg een gids</strong><small>Rond stappen af in de Field Manual</small><em>+5 XP</em></a>
            <a class="sb-ph-action" href="#/trophies"><span class="sb-ph-action-icon">${icon('trophy')}</span><strong>Behaal trophies</strong><small>Werk je prestaties af</small><em>+20 XP</em></a>
            <a class="sb-ph-action" href="#/challenges"><span class="sb-ph-action-icon">${icon('flame')}</span><strong>Voltooi uitdagingen</strong><small>Dagelijkse en vaste challenges</small><em>+10 XP</em></a>
            <a class="sb-ph-action" href="#/glitches"><span class="sb-ph-action-icon">${icon('clapperboard')}</span><strong>Glitches &amp; Clips</strong><small>Bekijk wat spelers vinden</small><em>Kijken</em></a>
          </div>
        </section>
        ${recommended.length ? `<section class="sb-ph-recs" id="sb-ph-recs" aria-labelledby="sb-ph-recs-title"><div class="sb-ph-recs-head"><span class="sb-ph-eyebrow">VOOR JOU VANDAAG</span><h2 id="sb-ph-recs-title">Ontdek vandaag</h2></div><ul>${recommended.map((e) => `<li><a href="#/locations/${esc(e.slug)}"><strong>${esc(e.name || e.slug)}</strong><small>${esc((e.facts && e.facts.county) || 'Leonida')}</small><em>+10 XP</em></a></li>`).join('')}</ul></section>` : ''}
        ${latestNews ? `<section class="sb-ph-intel" id="sb-ph-intel" aria-labelledby="sb-ph-intel-title"><div><span class="sb-ph-eyebrow">NIEUWSTE INTEL · ${esc(latestNews.date || '')}</span><h2 id="sb-ph-intel-title">${esc(latestNews.name)}</h2><p>${esc(latestNews.summary || '')}</p></div><a href="#/intel">Alle intel →</a></section>` : ''}
        <section class="sb-ph-reward-teaser" id="sb-ph-reward-teaser" aria-label="Volgende beloning">
          <span class="sb-ph-reward-teaser-icon">${icon('gift')}</span>
          <div><span class="sb-ph-eyebrow" id="sb-ph-teaser-label">${nextReward ? 'VOLGENDE BELONING · LEVEL ' + nextReward.level : 'ALLE BELONINGEN VRIJGESPEELD'}</span><strong id="sb-ph-teaser-title">${nextReward ? nextReward.title : 'Leonida Legend'}</strong></div>
          <a class="sb-ph-teaser-link" href="#players" data-screen-go="journey">Alle beloningen →</a>
        </section>
        <section class="sb-ph-daily" id="sb-ph-daily" aria-label="Jouw dag">
          <div class="sb-ph-daily-chip"><span class="sb-ph-daily-icon">${icon('flame')}</span><div><small>JOUW STREAK</small><strong id="sb-ph-streak-chip">Nog niet gestart</strong></div></div>
          <div class="sb-ph-daily-chip"><span class="sb-ph-daily-icon">${icon('target')}</span><div><small>DAGMISSIES</small><strong>3 per dag · +25 bonus-XP</strong></div><a href="#players" data-scroll-target="player-missions">Bekijk →</a></div>
        </section>
        <section class="sb-ph-recent" id="sb-ph-recent" aria-labelledby="sb-ph-recent-title">
          <div class="sb-ph-recent-head"><h2 id="sb-ph-recent-title">Recente activiteit</h2><a href="#players" data-screen-go="journey">Alles bekijken →</a></div>
          <div class="sb-ph-recent-list" id="sb-ph-recent-list"><p class="sb-ph-xp-history-empty">Nog geen XP verdiend. Doe je eerste actie en zie hier wat je opleverde.</p></div>
        </section>
<section class="sb-ph-jstats" id="sb-ph-jstats" aria-labelledby="sb-ph-jstats-title">
          <div class="sb-ph-jstats-head"><span class="sb-ph-eyebrow">STORY MODE · MIJN REIS</span><h2 id="sb-ph-jstats-title">Jouw reis in cijfers</h2><p>Dit heb je tot nu toe gedaan. Tik op een onderdeel om verder te gaan.</p></div>
          <div class="sb-ph-jstats-grid">
            <a class="sb-ph-jstat" href="#/map"><span class="sb-ph-jstat-icon">${icon('map')}</span><strong>${counts.discoveries.toLocaleString('nl-NL')}</strong><small>Ontdekkingen</small><em>${(counts.discoveries*10).toLocaleString('nl-NL')} XP</em></a>
            <a class="sb-ph-jstat" href="#/tracker"><span class="sb-ph-jstat-icon">${icon('gem')}</span><strong>${counts.collectibles.toLocaleString('nl-NL')}</strong><small>Collectibles</small><em>${(counts.collectibles*5).toLocaleString('nl-NL')} XP</em></a>
            <a class="sb-ph-jstat" href="#/manual"><span class="sb-ph-jstat-icon">${icon('book')}</span><strong>${counts.guideSteps.toLocaleString('nl-NL')}</strong><small>Gidsstappen</small><em>${(counts.guideSteps*5).toLocaleString('nl-NL')} XP</em></a>
            <a class="sb-ph-jstat" href="#/trophies"><span class="sb-ph-jstat-icon">${icon('trophy')}</span><strong>${counts.trophies.toLocaleString('nl-NL')}</strong><small>Trophies</small><em>${(counts.trophies*20).toLocaleString('nl-NL')} XP</em></a>
            <a class="sb-ph-jstat" href="#/challenges"><span class="sb-ph-jstat-icon">${icon('flame')}</span><strong>${counts.challenges.toLocaleString('nl-NL')}</strong><small>Challenges</small><em>${(counts.challenges*10).toLocaleString('nl-NL')} XP</em></a>
          </div>
          <p class="sb-ph-jstats-note">Story Mode is actief. GTA Online krijgt een eigen voortgang en komt binnenkort. Jason, Lucia en Shared houd je apart bij op het scherm Vandaag. XP uit je account wordt door de server bevestigd.</p>
        </section>
        <section class="sb-ph-districts" id="sb-ph-districts" aria-labelledby="sb-ph-districts-title">
          <div class="sb-ph-jstats-head"><span class="sb-ph-eyebrow">KAARTVOORTGANG</span><h2 id="sb-ph-districts-title">Gebieden van Leonida</h2><p>Hoeveel plekken heb je per county ontdekt? Tik een gebied om verder te zoeken op de kaart.</p></div>
          <div class="sb-ph-districts-list">${districts.length ? districts.map((d) => { const pct = d.total ? Math.round((d.found / d.total) * 100) : 0; return `<a class="sb-ph-district${d.found === d.total && d.total ? ' is-complete' : ''}" href="#/map"><span class="sb-ph-district-name">${esc(d.name)}</span><span class="sb-ph-district-count"><b>${d.found}</b> / ${d.total}</span><span class="sb-ph-district-bar" role="img" aria-label="${pct}% ontdekt"><i style="width:${pct}%"></i></span></a>`; }).join('') : '<p class="sb-ph-district-empty">De gebiedsgegevens worden geladen zodra de kaartdata beschikbaar is.</p>'}</div>
        </section>
        <section class="sb-ph-mapband" id="sb-ph-mapband" aria-label="Leonida-kaart">
          <span class="sb-ph-mapband-icon">${icon('map')}</span>
          <div><strong>Verder ontdekken?</strong><small>Open de kaart, kies een locatie en registreer je ontdekking voor +10 XP.</small></div>
          <a class="sb-ph-button" href="#/map">Open Leonida-kaart <span aria-hidden="true">→</span></a>
        </section>
<section class="sb-ph-psummary" id="sb-ph-psummary" aria-labelledby="sb-ph-psummary-title">
          <div class="sb-ph-psummary-head"><span class="sb-ph-psummary-level"><small>LEVEL</small><b>${level}</b></span><div><span class="sb-ph-eyebrow">JOUW SPELERSIDENTITEIT</span><h2 id="sb-ph-psummary-title">${esc(rank)}</h2><p>${heroModel.starsText}</p></div></div>
          <div class="sb-ph-psummary-stars" aria-hidden="true">${progressStarsHTML(heroModel.stars)}</div>
          <div class="sb-ph-psummary-stats">
            <span><b>${counts.discoveries.toLocaleString('nl-NL')}</b><small>Ontdekkingen</small></span>
            <span><b>${counts.collectibles.toLocaleString('nl-NL')}</b><small>Collectibles</small></span>
            <span><b>${counts.trophies.toLocaleString('nl-NL')}</b><small>Trophies</small></span>
            <span class="sb-ph-psummary-xp"><b>${safeXP.toLocaleString('nl-NL')}</b><small>XP</small></span>
          </div>
          <div class="sb-ph-psummary-rewards"><small>VRIJGESPEELD (${unlockedRewardCount} van ${progressionRewards.length})</small><div>${progressionRewards.filter(item => item.level <= level).map(item => `<span>${esc(item.title)}</span>`).join('') || '<span class="is-empty">Je eerste beloning krijg je bij level 1</span>'}</div></div>
        </section>
        <section class="sb-ph-pach" id="sb-ph-pachievements" aria-labelledby="sb-ph-pach-title">
          <div class="sb-ph-pach-head"><div><span class="sb-ph-eyebrow">PRESTATIES</span><h2 id="sb-ph-pach-title">Jouw trophies</h2></div><a href="#/trophies">Alle trophies →</a></div>
          <p class="sb-ph-pach-count">${achievementList.length ? `<b>${counts.trophies}</b> van ${achievementList.length} behaald · ` : ''}Elke trophy levert +20 XP op</p>
          <div class="sb-ph-pach-grid">${achievementList.slice(0, 9).map((item) => `<a class="sb-ph-pach-item${item.earned ? ' is-earned' : ''}" href="#/trophies/${esc(item.slug)}"><span>${icon(item.earned ? 'trophy' : 'lock')}</span><strong>${esc(item.name)}</strong><small>${item.earned ? 'Behaald' : 'Nog te behalen'}</small></a>`).join('') || '<p class="sb-ph-district-empty">Trophies verschijnen zodra de gegevens zijn geladen.</p>'}</div>
        </section>
        <div class="sb-ph-workspace-intro">
          <div><span class="sb-ph-journey-eyebrow">SOCIALBOOST · MIJN LEONIDA</span><h1>Jouw voortgang. <em>Jouw volgende stap.</em></h1><p>Alles wat je ontdekt, verdient en bewaart op één plek.</p></div>
          <a href="#/map" class="sb-ph-workspace-map">${icon('map')} Open Leonida-kaart</a>
        </div>
        <div class="sb-ph-xp-toast" id="sb-ph-xp-toast" role="status" aria-live="polite" hidden></div>\n        <section class="sb-ph-reference-nav" id="sb-ph-reference-nav" hidden>
          <div class="sb-ph-reference-nav-head"><div><span class="sb-ph-journey-eyebrow">MIJN LEONIDA / DATABASE</span><h1>Vind precies wat je zoekt.</h1><p>Je voortgang, de Leonida-database en alle onderdelen van jouw avontuur op één plek.</p></div><button type="button" class="sb-ph-reference-back" data-hub-view="dash">Terug naar mijn overzicht</button></div>
          <div class="sb-ph-reference-nav-grid"><aside class="sb-ph-reference-nav-groups">
            <section><h2>Voortgang</h2><a href="#players" data-scroll-target="player-overview">Overzicht</a><a href="#players" data-scroll-target="player-missions">Missies</a><a href="#players" data-scroll-target="player-plan">Mijn plan</a><a href="#players" data-scroll-target="player-profile">Profiel & account</a></section>
            <section><h2>Database</h2><a href="#/map">Leonida-kaart</a><a href="#/wiki">Locaties & database</a><a href="#/tracker">Collectibles</a><a href="#/intel">Gidsen</a></section>
            <section><h2>Over de game</h2><a href="#/socialboost-intel">GTA-nieuws</a><a href="#/progress">Voortgang</a></section>
            <section><h2>SocialBoost</h2><a href="#/content">Content Hub</a><a href="#/premium">Premium / Elite</a><a href="#players" data-open-community hidden>Community</a></section>
            <section><h2>GTA Online</h2><a class="is-soon" href="#players" data-hub-view="dash" data-hub-mode="online">Online overzicht <em>Binnenkort</em></a></section>
          </aside><div class="sb-ph-reference-nav-content">
            <article><span>01</span><div><h2>Ontdek Leonida</h2><p>Open de kaart en verken locaties. Je ontdekkingen worden bijgehouden in je SocialBoost-profiel.</p><a href="#/map">Open de kaart →</a></div></article>
            <article><span>02</span><div><h2>Doorzoek de database</h2><p>Bekijk de beschikbare informatie over locaties, voertuigen, personages, bedrijven en activiteiten.</p><a href="#/wiki">Open de database →</a></div></article>
            <article><span>03</span><div><h2>Collectibles & gidsen</h2><p>Houd verzamelobjecten bij en volg de bestaande gidsen.</p><a href="#/tracker">Bekijk collectibles →</a></div></article>
            <article><span>04</span><div><h2>Jouw voortgang</h2><p><strong>${counts.discoveries}</strong> ontdekkingen · <strong>${counts.collectibles}</strong> collectibles · <strong>${counts.trophies}</strong> trophies. Dit zijn je geregistreerde gegevens.</p><a href="#/progress">Bekijk alle voortgang →</a></div></article>
          </div></div>
        </section>
        <header class="sb-ph-hero">
          <div class="sb-ph-kicker">SOCIALBOOST <span>·</span> PLAYER HUB</div>
          <div class="sb-ph-hero-row">
            <div class="sb-ph-welcome">
              <p class="sb-ph-overline">JOUW WERELD. JOUW VOORTGANG. JOUW LEONIDA.</p>
              <h1>MIJN LEONIDA<br><span>JOUW REIS</span></h1>
              <p class="sb-ph-player-line">SPELERSPROFIEL <strong class="sb-ph-player-name">${esc(gamertag)}</strong><span class="sb-ph-player-separator">·</span> JOUW PERSOONLIJKE GAMING-HQ</p>
              <p class="sb-ph-hero-explainer">Houd hier bij wat je ontdekt in GTA VI. Begin met Story Mode: ontdek plekken, volg gidsen, verzamel items en bouw aan je SocialBoost-XP.</p>
            </div>
            <div class="sb-ph-avatar">${esc(avatar)}</div>
          </div>
          <div class="sb-ph-value-strip" aria-label="What your Mijn Leonida helps you do">
            <span><i>01</i> VOLG JE ONTDEKKINGEN</span><span><i>02</i> BOUW JE COLLECTIE</span><span><i>03</i> BEWAAR JE VOORTGANG</span>
          </div>
          <div class="sb-ph-level">
            <div class="sb-ph-level-top">
              <span>SPELERNIVEAU <strong>${level}</strong><em class="sb-ph-rank-label">${esc(rank)}</em></span>
              <strong class="sb-ph-xp">${safeXP.toLocaleString('nl-NL')} XP</strong>
            </div>
            <div class="sb-ph-progress"><span style="width:${progress}%"></span></div>
            <div class="sb-ph-level-bottom">
              <small>${level < 50 ? levelXP.toLocaleString('nl-NL') + ' / ' + xpForNext.toLocaleString('nl-NL') + ' XP naar level ' + (level + 1) : 'Maximale rang bereikt'}</small>
              <small>${progress}%</small>
            </div>
          </div>
          <div class="sb-ph-progression-meta">
            <span class="sb-ph-progression-rank"><span>HUIDIGE RANG</span><strong>${esc(rank)}</strong></span>
            <span class="sb-ph-progression-next"><span>${nextReward ? 'VOLGENDE BELONING · LEVEL ' + nextReward.level : 'ALLE BELONINGEN VRIJGESPEELD'}</span><strong>${nextReward ? esc(nextReward.title) : 'Leonida Legend'}</strong></span>
            <span class="sb-ph-progression-streak-wrap"><span>JOUW STREAK</span><strong class="sb-ph-progression-streak">Nog niet gestart</strong></span>
          </div>
        </header>
<section class="sb-ph-command" aria-label="Navigatie en zoeken in Mijn Leonida">
          <div class="sb-ph-command-main">
            <label class="sb-ph-command-search"><span aria-hidden="true">⌕</span><input id="sb-ph-command-search" type="search" placeholder="Zoek in Mijn Leonida…" autocomplete="off" aria-label="Zoek onderdelen en pagina's"><kbd>/</kbd></label>
            <p class="sb-ph-command-results" id="sb-ph-command-results" aria-live="polite">Snel naar een onderdeel of ontdekking.</p>
            <nav class="sb-ph-command-groups" id="sb-ph-command-groups" aria-label="Hoofdnavigatie">
              <section class="sb-ph-command-group"><h3>JOUW VOORTGANG</h3>
                <a href="#players" data-scroll-target="player-overview" class="is-active" data-search-terms="start overzicht dashboard begin"> <span>${icon('activity')}</span> Vandaag</a>
                <a href="#players" data-scroll-target="player-missions" data-search-terms="missies dagelijks wekelijks opdrachten streak"> <span>${icon('target')}</span> Missies</a>
                <a href="#players" data-scroll-target="player-rewards" data-search-terms="xp beloningen levels rang rewards"> <span>${icon('trophy')}</span> XP & beloningen</a>
                <a href="#players" data-scroll-target="player-profile" data-search-terms="profiel account instellingen gamertag"> <span>${icon('user')}</span> Profiel & account</a>
              </section>
              <section class="sb-ph-command-group"><h3>DATABASE & ONTDEKKEN</h3>
                <a href="#/map" data-search-terms="kaart map locaties ontdekken leonida"> <span>${icon('map')}</span> Leonida-kaart</a>
                <a href="#/wiki" data-search-terms="database wiki locaties bedrijven voertuigen wapens personages"> <span>${icon('book')}</span> Database</a>
                <a href="#/tracker" data-search-terms="collectibles verzamelobjecten tracker"> <span>${icon('gem')}</span> Collectibles</a>
                <a href="#/intel" data-search-terms="gidsen intel tips walkthrough"> <span>${icon('compass')}</span> Gidsen & tips</a>
              </section>
              <section class="sb-ph-command-group"><h3>OVER DE GAME</h3>
                <a href="#/progress" data-search-terms="voortgang statistieken achievements trophies"> <span>${icon('activity')}</span> Voortgang & statistieken</a>
                <a href="#/saved" data-search-terms="opgeslagen favorieten collecties plan"> <span>${icon('heart')}</span> Opgeslagen & plan</a>
              </section>
              <section class="sb-ph-command-group"><h3>GTA ONLINE</h3>
                <a href="#players" data-scroll-target="player-modes" data-search-terms="gta online online modus binnenkort"> <span>${icon('globe')}</span> Online <em>BINNENKORT</em></a>
              </section>
              <section class="sb-ph-command-group sb-ph-command-group-premium"><h3>SOCIALBOOST</h3>
                <a href="#/content" data-search-terms="content hub nieuws videos clips glitches intel"><span>${icon('clapperboard')}</span> Content Hub</a>
                <a href="#players" id="sb-ph-command-community" data-open-community data-search-terms="community spelers delen volgen moderatie" hidden><span>${icon('users')}</span> Community</a>
                <a href="#/premium" data-search-terms="premium elite abonnement extra functies socialboost"><span>${icon('sparkles')}</span> Premium / Elite <em>BINNENKORT</em></a>
              </section>
            </nav>
          </div>
          <div class="sb-ph-command-content">
            <div class="sb-ph-command-context"><span class="sb-ph-eyebrow">MIJN LEONIDA <i>›</i> DASHBOARD</span><span class="sb-ph-command-shortcut">SNELTOETS <kbd>/</kbd> ZOEKEN</span></div>
            <div class="sb-ph-command-welcome"><span class="sb-ph-eyebrow">JOUW PERSOONLIJKE REIS</span><h2>Welkom terug, ${esc(gamertag)}.</h2><p>Leonida ligt aan je voeten. Kies waar je verdergaat en bouw stap voor stap aan jouw eigen voortgang.</p>
              <div class="sb-ph-command-tiles">
                <a href="#/map"><span>${icon('map')}</span><strong>Ontdek de kaart</strong><small>Verken locaties in Leonida</small><b>OPEN KAART ↗</b></a>
                <a href="#/wiki"><span>${icon('book')}</span><strong>Database</strong><small>Zoek voertuigen, plekken en meer</small><b>BEKIJK DATABASE ↗</b></a>
                <a href="#players" data-scroll-target="player-missions"><span>${icon('target')}</span><strong>Dagmissies</strong><small>Werk aan je dagelijkse doelen</small><b>NAAR MISSIES ↗</b></a>
                <a href="#players" data-scroll-target="player-profile"><span>${icon('user')}</span><strong>Jouw profiel</strong><small>Beheer je account en reis</small><b>BEKIJK PROFIEL ↗</b></a>
              </div>
              <section class="sb-ph-command-progress" aria-label="Jouw SocialBoost-voortgang">
                <div class="sb-ph-command-progress-head"><div><span class="sb-ph-eyebrow">JOUW VOORTGANG</span><strong>Level <b id="sb-ph-command-level">${level}</b> · <span id="sb-ph-command-rank">${esc(rank)}</span></strong></div><strong class="sb-ph-command-xp" id="sb-ph-command-xp">${safeXP.toLocaleString('nl-NL')} XP</strong></div>
                <div class="sb-ph-command-progress-track" role="progressbar" aria-label="Voortgang naar volgend level" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progress}"><span id="sb-ph-command-xp-fill" style="width:${progress}%"></span></div>
                <div class="sb-ph-command-progress-foot"><span id="sb-ph-command-next">${level < 50 ? levelXP.toLocaleString('nl-NL') + ' / ' + xpForNext.toLocaleString('nl-NL') + ' XP naar level ' + (level + 1) : 'Maximale rang bereikt'}</span><span id="sb-ph-command-percent">${progress}%</span></div>
              </section>
              <section class="sb-ph-start-here" aria-labelledby="sb-ph-start-here-title">
                <div class="sb-ph-start-here-heading"><div><span class="sb-ph-eyebrow">EERSTE KEER HIER?</span><h3 id="sb-ph-start-here-title">Start hier</h3><p>Vier korte stappen om jouw Leonida-reis op gang te brengen.</p></div><span class="sb-ph-start-here-count">4 STAPPEN</span></div>
                <ol class="sb-ph-start-here-list">
                  <li><a href="#players" data-scroll-target="player-modes"><span class="sb-ph-start-here-number">01</span><span><strong>Kies je spelmodus</strong><small>Begin met Story Mode. GTA Online blijft een aparte modus.</small></span><b aria-hidden="true">→</b></a></li>
                  <li><a href="#players" data-scroll-target="player-overview"><span class="sb-ph-start-here-number">02</span><span><strong>Bekijk je voortgang</strong><small>Bekijk je echte XP, level en ontdekkingen.</small></span><b aria-hidden="true">→</b></a></li>
                  <li><a href="#/wiki"><span class="sb-ph-start-here-number">03</span><span><strong>Open de database</strong><small>Zoek locaties, voertuigen, personages en meer.</small></span><b aria-hidden="true">→</b></a></li>
                  <li><a href="#/saved"><span class="sb-ph-start-here-number">04</span><span><strong>Maak je eerste plan</strong><small>Bewaar wat je later wilt ontdekken.</small></span><b aria-hidden="true">→</b></a></li>
                </ol>
                <p class="sb-ph-start-here-note">Deze stappen geven geen demo-XP. Alleen echte, door SocialBoost bevestigde activiteiten tellen mee voor je voortgang.</p>
              </section>
            </div>
          </div>
        </section>
<section class="sb-ph-character-choice" aria-labelledby="sb-ph-character-title">
          <div><span class="sb-ph-eyebrow">STORY MODE</span><h2 id="sb-ph-character-title">Wie neemt de leiding?</h2><p>Kies Jason, Lucia of Shared om de ontdekkingsstatus per personage te bekijken. Je account-XP blijft gedeeld binnen Story Mode.</p></div>
          <div class="sb-ph-character-tabs" role="group" aria-label="Kies je Story Mode-personage">
            <button type="button" class="is-selected" data-character-scope="jason" aria-pressed="true"><span>${icon('user')}</span><strong>Jason</strong><small>Eigen ontdekkingen</small></button>
            <button type="button" data-character-scope="lucia" aria-pressed="false"><span>${icon('user')}</span><strong>Lucia</strong><small>Eigen ontdekkingen</small></button>
            <button type="button" data-character-scope="shared" aria-pressed="false"><span>${icon('users')}</span><strong>Shared</strong><small>Gezamenlijke ontdekkingen</small></button>
          </div>
          <p class="sb-ph-character-note" id="sb-ph-character-note" aria-live="polite">Jason geselecteerd · je Jason-ontdekkingen worden apart bijgehouden.</p><p class="sb-ph-character-active-count" id="sb-ph-character-active-count" aria-live="polite">— ontdekkingen voor Jason</p>
          <p class="sb-ph-character-rule"><strong>Één account, één XP-beloning per ontdekking.</strong> Jason, Lucia en Shared hebben elk hun eigen ontdekkingsstatus. Hetzelfde kaartitem levert binnen Story Mode per SocialBoost-account maximaal één keer XP op. GTA Online heeft een volledig aparte XP-scope.</p>
        </section>
<section class="sb-ph-modes" id="player-modes" aria-labelledby="sb-ph-modes-title">
          <div class="sb-ph-modes-heading">
            <div><span class="sb-ph-eyebrow">JOUW GTA VI-ERVARING</span><h2 id="sb-ph-modes-title">Kies jouw spelmodus</h2><p>Story Mode en GTA Online krijgen ieder hun eigen plek en voortgang. Zo blijft alles straks netjes gescheiden.</p></div>
            <span class="sb-ph-modes-note">APARTE VOORTGANG PER MODUS</span>
          </div>
          <div class="sb-ph-mode-tabs" role="tablist" aria-label="Kies een GTA VI-spelmodus">
            <button type="button" class="sb-ph-mode-tab is-active" id="sb-ph-mode-story-tab" role="tab" aria-selected="true" aria-controls="sb-ph-mode-story" data-mode="story"> <span aria-hidden="true">${icon('clapperboard')}</span><span><strong>Story Mode</strong><small>Verhaal & ontdekkingen</small></span></button>
            <button type="button" class="sb-ph-mode-tab" id="sb-ph-mode-online-tab" role="tab" aria-selected="false" aria-controls="sb-ph-mode-online" data-mode="online"><span aria-hidden="true">${icon('globe')}</span><span><strong>GTA Online</strong><small>Online-personage & activiteiten</small></span><em>Binnenkort</em></button>
          </div>
          <div class="sb-ph-mode-panel" id="sb-ph-mode-story" role="tabpanel" aria-labelledby="sb-ph-mode-story-tab">
            <div class="sb-ph-mode-panel-copy"><span class="sb-ph-mode-status"><i></i> VOORBEREIDING BESCHIKBAAR</span><h3>Jouw verhaal in Leonida</h3><p>Hier houd je bij wat jij in Leonida ontdekt. Open de kaart, zoek iets op in de database of volg een gids. Vink zelf af wat je hebt gevonden. SocialBoost leest je GTA-savegame niet uit.</p><div class="sb-ph-mode-links"><a href="#/map">Open de Leonida-kaart <span aria-hidden="true">↗</span></a><a href="#/wiki">Bekijk de database <span aria-hidden="true">↗</span></a><a href="#/tracker">Volg collectibles <span aria-hidden="true">↗</span></a></div></div>
            <div class="sb-ph-mode-side"><span class="sb-ph-mode-side-icon" aria-hidden="true">${icon('map')}</span><strong>Jouw eigen Story Mode-lijst</strong><p>Houd ontdekkingen apart bij voor Jason, Lucia en Shared. Je bepaalt zelf wat je hebt gevonden.</p></div>
          </div>
          <div class="sb-ph-mode-panel sb-ph-mode-panel-online" id="sb-ph-mode-online" role="tabpanel" aria-labelledby="sb-ph-mode-online-tab" hidden>
            <div class="sb-ph-mode-panel-copy"><span class="sb-ph-mode-status is-upcoming"><i></i> NOG NIET BESCHIKBAAR</span><h3>Jouw GTA Online-personage</h3><p>GTA Online is nog niet klaar op SocialBoost. Je kunt hier nu nog geen Online-voortgang bijhouden. Zodra dit onderdeel klaar is, krijgt het een eigen plek. Je Story Mode-voortgang blijft apart.</p><div class="sb-ph-mode-links"><span class="is-muted">Online-profiel · komt later</span><span class="is-muted">Online-activiteiten · komt later</span><span class="is-muted">Online-statistieken · komt later</span></div></div>
            <div class="sb-ph-mode-side"><span class="sb-ph-mode-side-icon" aria-hidden="true">${icon('lock')}</span><strong>Gereserveerd voor Online</strong><p>Je Online-gegevens worden straks niet samengevoegd met Story Mode of SocialBoost-XP.</p></div>
          </div>
          <p class="sb-ph-mode-footnote">Let op: SocialBoost-XP is jouw voortgang op deze website. Het is geen GTA VI-level en wordt niet automatisch uit de game gelezen.</p>
        </section>

        <section class="sb-ph-how" id="sb-ph-how-it-works" aria-labelledby="sb-ph-how-title">
          <div class="sb-ph-how-heading">
            <div><span class="sb-ph-eyebrow">EERST EVEN DUIDELIJK</span><h2 id="sb-ph-how-title">Zo werkt Mijn Leonida</h2><p>Je hoeft niet alles tegelijk te doen. Kies één activiteit, houd bij wat je vindt en zie je SocialBoost-voortgang groeien.</p></div>
            <span class="sb-ph-how-label">STORY MODE · NU BESCHIKBAAR</span>
          </div>
          <div class="sb-ph-how-grid">
            <article class="sb-ph-how-card"><span class="sb-ph-how-number">01</span><span class="sb-ph-how-icon" aria-hidden="true">${icon('map')}</span><h3>Ontdek Leonida</h3><p>Open de kaart of database. Bekijk locaties, bedrijven, voertuigen en andere items.</p><a href="#/map">Begin op de kaart <span aria-hidden="true">↗</span></a></article>
            <article class="sb-ph-how-card"><span class="sb-ph-how-number">02</span><span class="sb-ph-how-icon" aria-hidden="true">${icon('checkCircle')}</span><h3>Houd bij wat je vindt</h3><p>Markeer ontdekkingen, vink gidsstappen af en houd collectibles en andere activiteiten bij.</p><a href="#/wiki">Bekijk de database <span aria-hidden="true">↗</span></a></article>
            <article class="sb-ph-how-card"><span class="sb-ph-how-number">03</span><span class="sb-ph-how-icon" aria-hidden="true">${icon('star')}</span><h3>Verdien SocialBoost XP</h3><p>Je activiteiten leveren XP op. Daarmee stijg je in level, bouw je een streak op en speel je profielbeloningen vrij.</p><a href="#player-missions" data-scroll-target="player-missions">Bekijk je missies <span aria-hidden="true">↗</span></a></article>
          </div>
          <div class="sb-ph-how-note"><span aria-hidden="true">ℹ</span><p><strong>Goed om te weten:</strong> SocialBoost houdt jouw eigen activiteiten bij. Het leest geen GTA-savegame uit. Bij kaartontdekkingen houd je Jason, Lucia en Shared apart bij; dezelfde kaartlocatie levert per account binnen Story Mode maximaal één keer XP op.</p></div>
          <div class="sb-ph-how-foot"><span>Je kunt zonder account beginnen.</span><span>Met een gratis account bewaar en synchroniseer je je voortgang.</span></div>
        </section>
<section class="sb-ph-onboarding" id="player-overview" aria-labelledby="sb-ph-onboarding-title">
          <div class="sb-ph-onboarding-head"><div><span class="sb-ph-eyebrow">START HIER · JE EERSTE 3 STAPPEN</span><h2 id="sb-ph-onboarding-title">Begin jouw reis in Leonida</h2><p>Rond een paar stappen af en maak Mijn Leonida helemaal van jou.</p><a class="sb-ph-start-link" href="#/leonida-start">Hoe werkt het? Lees de Start Guide →</a></div><div class="sb-ph-onboarding-score"><strong id="sb-ph-onboarding-count">0 / 3</strong><span>VOLTOOID</span></div><span class="sb-ph-onboarding-bonus">STARTBONUS +25 XP</span></div>
          <div class="sb-ph-onboarding-track" role="progressbar" aria-label="Voortgang van je startinstellingen" aria-valuemin="0" aria-valuemax="3" aria-valuenow="0" id="sb-ph-onboarding-progress"><span id="sb-ph-onboarding-bar" style="width:0%"></span></div>
          <div class="sb-ph-onboarding-grid">
            ${onboardingItems.map((item) => `<a class="sb-ph-onboarding-item ${item.done ? 'is-done' : ''}" href="${item.href}" ${item.target ? 'data-scroll-target="' + item.target + '"' : ''} data-onboarding-task="${item.id}" aria-label="${esc(item.title)}${item.done ? ', voltooid' : ''}"><span class="sb-ph-onboarding-check">${item.done ? icon('check') : '<span class="sb-ph-onboarding-number"></span>'}</span><span class="sb-ph-onboarding-copy"><strong>${esc(item.title)}</strong><small>${esc(item.detail)}</small></span><span class="sb-ph-onboarding-action">${item.done ? 'Voltooid' : esc(item.action)}</span></a>`).join('')}
          </div>
        </section>
        <section class="sb-ph-guest-banner" id="sb-ph-guest-banner" aria-label="Voortgang bewaren">
          <div><strong>Log in om XP te verdienen</strong><p>Als gast kun je alles verkennen. XP, levels, missies en beloningen verdien en bewaar je alleen met een gratis account.</p></div>
          <button type="button" class="sb-ph-button" id="sb-ph-guest-cta">Maak gratis account <span aria-hidden="true">→</span></button>
        </section>
        <section class="sb-ld-guest-xp" id="sb-ld-guest-xp" aria-label="Wat je met een account verdient"><b>Dit verdien je met een account</b><ul><li><em>+10 XP</em> ontdekking</li><li><em>+5 XP</em> collectible</li><li><em>+5 XP</em> gidsstap</li><li><em>+20 XP</em> trofee</li><li><em>+10 XP</em> uitdaging</li><li><em>+25 XP</em> bonus: 3 dagmissies</li></ul></section>
        <section class="sb-ph-session" id="sb-ph-session" aria-label="Accountstatus" hidden>
          <span class="sb-ph-session-dot" aria-hidden="true"></span>
          <div><strong>Ingelogd als <span id="sb-ph-session-email">je account</span> <b class="sb-ph-session-admin" id="sb-ph-session-admin" hidden>ADMIN</b></strong><p>Je XP en voortgang worden bij dit account bewaard.</p></div>
          <button type="button" class="sb-ph-button sb-ph-session-community" id="sb-ph-session-community">Community</button>
        </section>
<section class="sb-ph-newplayers" id="sb-ph-newplayers" aria-label="Nieuwe spelers" hidden>
          <div><span class="sb-ph-eyebrow">ALLEEN EIGENAAR</span><h3>Nieuwe spelers</h3></div>
          <div class="sb-ph-newplayers-counts" id="sb-ph-newplayers-counts"></div>
          <ol class="sb-ph-newplayers-list" id="sb-ph-newplayers-list"></ol>
          <button type="button" class="sb-ph-button sb-ph-newplayers-all" id="sb-ph-newplayers-all">Alle spelers beheren →</button>
        </section>
        <section class="sb-ph-missions" id="player-missions" aria-labelledby="sb-ph-missions-title">
          <div class="sb-ph-missions-heading">
            <div><span class="sb-ph-eyebrow">ELKE DAG EEN NIEUWE UITDAGING</span><h2 id="sb-ph-missions-title">Missies in Leonida</h2><p>Voltooi opdrachten, claim je XP en bouw aan je dagelijkse streak.</p></div>
            <span class="sb-ph-missions-live"><i></i> LIVE VOORTGANG</span>
          </div>
          <div class="sb-ph-mission-period">
            <div><strong>Dagelijkse missies</strong><span>Reset iedere dag om 00:00 UTC</span></div>
            <div class="sb-ph-mission-grid" id="sb-ph-daily-missions"><p class="sb-ph-mission-empty">Koppel je account om dagelijkse missies te spelen en XP te claimen. <a href="#players" data-scroll-target="player-account">Account maken of inloggen →</a></p></div>
            <p class="sb-ph-mission-bonus">Voltooi en claim alle 3 dagelijkse missies voor <strong>+25 bonus-XP</strong> en bouw je streak op.</p>
          </div>
          <details class="sb-ph-weekly-details">
            <summary>Wekelijkse missies <span>Bekijk opdrachten en bonus-XP</span></summary>
                      <div class="sb-ph-mission-period">
            <div><strong>Wekelijkse missies</strong><span>Nieuwe opdrachten iedere maandag · 00:00 UTC</span></div>
            <div class="sb-ph-mission-grid" id="sb-ph-weekly-missions"><p class="sb-ph-mission-empty">Je wekelijkse opdrachten verschijnen zodra je account is verbonden. <a href="#players" data-scroll-target="player-account">Verbind je account →</a></p></div>
            <p class="sb-ph-mission-bonus">Claim alle 3 wekelijkse missies voor <strong>+50 bonus-XP</strong>.</p>
          </div>
          </details>
          <p class="sb-ph-mission-footnote" id="sb-ph-mission-footnote" aria-live="polite">Missievoortgang wordt veilig bijgewerkt zodra je opgeslagen activiteiten met je account synchroniseert.</p>
        </section>
        <section class="sb-ph-map-feature" aria-labelledby="sb-ph-map-feature-title">
          <div class="sb-ph-map-feature-visual">
            <img src="/assets/gta6-leonida-atlas/basemap.webp" alt="De SocialBoost Leonida-kaart" loading="eager" fetchpriority="high" decoding="async">
            <span class="sb-ph-map-feature-vignette" aria-hidden="true"></span>
            <div class="sb-ph-map-feature-label"><span class="sb-ph-live-dot"></span> SOCIALBOOST <i> / </i> LEONIDA ATLAS</div>
            <div class="sb-ph-map-feature-layout">
              <div class="sb-ph-map-feature-copy">
                <span class="sb-ph-eyebrow">JOUW PERSOONLIJKE GTA VI-HUB</span>
                <h2 id="sb-ph-map-feature-title">Leonida ligt<br><em>aan je voeten.</em></h2>
                <p>Ontdek de wereld, houd je vondsten bij en bouw aan jouw eigen spelersprofiel. Iedere ontdekking telt mee.</p>
                <div class="sb-ph-map-feature-actions">
                  <a href="#/map" class="sb-ph-map-feature-cta">Verken de interactieve kaart <span aria-hidden="true">↗</span></a>
                  <a href="#player-account" class="sb-ph-map-feature-account" data-scroll-target="player-account">Gratis account <span aria-hidden="true">→</span></a>
                </div>
              </div>
              <aside class="sb-ph-map-player-card" aria-label="Jouw spelersvoortgang">
                <span class="sb-ph-map-player-kicker">JOUW REIS BEGINT HIER</span>
                <div class="sb-ph-map-player-identity"><span class="sb-ph-map-player-avatar">${esc(avatar)}</span><span><small>SPELER</small><strong>${esc(gamertag)}</strong></span></div>
                <div class="sb-ph-map-player-level"><span>LEVEL ${level} · ${esc(rank)}</span><strong>${safeXP.toLocaleString('nl-NL')} <small>XP</small></strong></div>
                <div class="sb-ph-map-player-progress"><span style="width:${progress}%"></span></div>
                <small class="sb-ph-map-player-next">${level < 50 ? levelXP.toLocaleString('nl-NL') + ' / ' + xpForNext.toLocaleString('nl-NL') + ' XP naar level ' + (level + 1) : 'Maximale rang bereikt'}</small>
                <a href="#player-account" data-scroll-target="player-account">Bewaar je voortgang <span aria-hidden="true">↗</span></a>
              </aside>
            </div>
            <span class="sb-ph-map-feature-coordinates" aria-hidden="true">VICE CITY · LEONIDA · SOCIALBOOST</span>
          </div>
        </section>

        <section class="sb-ph-map-progress" id="sb-ph-map-progress" aria-labelledby="sb-ph-map-progress-title">
          <div class="sb-ph-map-progress-heading">
            <div><span class="sb-ph-eyebrow">JOUW KAARTVOORTGANG</span><h2 id="sb-ph-map-progress-title">Ontdekkingen in Leonida</h2><p>Je ontdekkingen per personage en spelmodus, veilig gekoppeld aan je SocialBoost-account.</p></div>
            <a href="#/map">Open de kaart <span aria-hidden="true">↗</span></a>
          </div>
          <div class="sb-ph-map-progress-groups">
            <article class="sb-ph-map-progress-group">
              <div class="sb-ph-map-progress-group-title"><strong>Story Mode</strong><span id="sb-ph-map-story-total">Account niet gekoppeld</span></div>
              <div class="sb-ph-map-progress-characters">
                <div><span>Jason</span><strong id="sb-ph-map-story-jason">—</strong><small>ontdekkingen</small></div>
                <div><span>Lucia</span><strong id="sb-ph-map-story-lucia">—</strong><small>ontdekkingen</small></div>
                <div><span>Shared</span><strong id="sb-ph-map-story-shared">—</strong><small>ontdekkingen</small></div>
              </div>
            </article>
            <article class="sb-ph-map-progress-group">
              <div class="sb-ph-map-progress-group-title"><strong>GTA Online</strong><span id="sb-ph-map-online-total">Account niet gekoppeld</span></div>
              <div class="sb-ph-map-progress-characters">
                <div><span>Jason</span><strong id="sb-ph-map-online-jason">—</strong><small>ontdekkingen</small></div>
                <div><span>Lucia</span><strong id="sb-ph-map-online-lucia">—</strong><small>ontdekkingen</small></div>
                <div><span>Shared</span><strong id="sb-ph-map-online-shared">—</strong><small>ontdekkingen</small></div>
              </div>
            </article>
          </div>
          <p class="sb-ph-map-progress-note" id="sb-ph-map-progress-note" role="status">Log in om je kaartontdekkingen te synchroniseren.</p>
          <small class="sb-ph-map-progress-footnote">Personages houden hun eigen ontdekkingsstatus. Een canonieke kaartlocatie levert per SocialBoost-account en spelmodus maximaal één keer XP op.</small>
        </section>

        <section class="sb-ph-auth" id="player-account" aria-labelledby="sb-ph-auth-title">
          <div class="sb-ph-auth-heading">
            <div><span class="sb-ph-eyebrow">SOCIALBOOST-ACCOUNT</span><h2 id="sb-ph-auth-title">Bewaar Mijn Leonida</h2><p id="sb-ph-auth-status" aria-live="polite">Log in of maak gratis een account. Bewaar je voortgang, synchroniseer je ontdekkingen en speel dagelijkse en wekelijkse XP-missies.</p></div>
            <span class="sb-ph-tag" id="sb-ph-account-tag">GRATIS ACCOUNT</span>
          </div>
          <div id="sb-ph-auth-signed-in" class="sb-ph-auth-signed-in" hidden>
            <div class="sb-ph-account-identity"><span class="sb-ph-account-label">INGELOGD ALS</span><p id="sb-ph-auth-user"></p><p id="sb-ph-cloud-status" class="sb-ph-auth-message" aria-live="polite">Je profiel kan veilig worden opgeslagen.</p></div><div class="sb-ph-auth-actions"><button type="button" class="sb-ph-button sb-ph-button-secondary" id="sb-ph-cloud-save">Profiel opslaan in account</button><button type="button" class="sb-ph-button sb-ph-button-secondary" id="sb-ph-logout">Uitloggen</button></div>
          </div>
          <section class="sb-ph-sync-panel" id="sb-ph-sync-panel" hidden aria-labelledby="sb-ph-sync-title">
            <div><span class="sb-ph-account-label">CLOUDVOORTGANG</span><h3 id="sb-ph-sync-title">Synchroniseer je voortgang</h3><p>Bekijk eerst de gegevens op dit apparaat voordat je ze toevoegt aan je account, of herstel eerder opgeslagen voortgang.</p></div>
            <div class="sb-ph-sync-actions"><button type="button" class="sb-ph-button sb-ph-button-secondary" id="sb-ph-sync-preview">Import vooraf bekijken</button><button type="button" class="sb-ph-button sb-ph-button-secondary" id="sb-ph-sync-restore">Accountvoortgang herstellen</button></div>
            <div class="sb-ph-sync-preview" id="sb-ph-sync-preview-result" aria-live="polite" hidden></div>
            <button type="button" class="sb-ph-button" id="sb-ph-sync-confirm" hidden disabled>Bevestig en voeg voortgang samen</button>
            <p class="sb-ph-sync-footnote">Er wordt niets overgezet voordat je bevestigt. Bestaande accountgegevens blijven behouden. Bij conflicten krijgt de accountversie voorrang. XP wordt door de server berekend en nooit overgenomen uit een lokaal opgegeven totaal.</p>
          </section>
          <section class="sb-ph-account-tools" id="sb-ph-account-tools" hidden aria-label="Account data and security">
            <div class="sb-ph-account-tools-head"><div><span class="sb-ph-account-label">JOUW GEGEVENS</span><h3>Account & privacy</h3><p>Download een kopie van je accountgegevens of verwijder je account definitief.</p></div><button type="button" class="sb-ph-button sb-ph-button-secondary" id="sb-ph-export">Mijn gegevens exporteren</button></div>
            <button type="button" class="sb-ph-danger-link" id="sb-ph-delete-open">Mijn account verwijderen</button>
            <form class="sb-ph-delete-form" id="sb-ph-delete-form" hidden>
              <p>Hiermee verwijder je definitief je account, profiel en cloudvoortgang. Lokale browsergegevens blijven op dit apparaat staan.</p>
              <label>Typ DELETE MY ACCOUNT<input name="confirmation" type="text" autocomplete="off" required></label>
              <label>Bevestig met je wachtwoord<input name="password" type="password" autocomplete="current-password" required maxlength="1024"></label>
              <div class="sb-ph-auth-actions"><button type="submit" class="sb-ph-button sb-ph-button-danger" id="sb-ph-delete-submit">Account definitief verwijderen</button><button type="button" class="sb-ph-button sb-ph-button-secondary" id="sb-ph-delete-cancel">Annuleren</button></div>
              <p id="sb-ph-delete-message" class="sb-ph-auth-message" aria-live="polite"></p>
            </form>
          </section>
          <section class="sb-ph-owner-tools" id="sb-ph-owner-tools" hidden aria-label="Gebruikersbeheer">
            <div class="sb-ph-account-tools-head"><div><span class="sb-ph-account-label">ALLEEN EIGENAAR</span><h3>Gebruikersbeheer</h3><p>Bekijk registraties, verificatiestatus en verwijder ongewenste accounts.</p></div><button type="button" class="sb-ph-button sb-ph-button-secondary" id="sb-ph-owner-users-refresh">Gebruikers laden</button></div>
            <div class="sb-ph-owner-counts" id="sb-ph-owner-counts" aria-live="polite"></div>
            <div class="sb-ph-owner-filters">
              <label>Zoek e-mailadres<input id="sb-ph-owner-search" type="search" placeholder="Zoek op e-mailadres…" autocomplete="off"></label>
              <label>Verificatiestatus<select id="sb-ph-owner-filter"><option value="all">Alle accounts</option><option value="pending">Niet bevestigd</option><option value="verified">Wel bevestigd</option><option value="disabled">Uitgeschakeld</option></select></label>
            </div>
            <p class="sb-ph-owner-note">De verificatiestatus wordt rechtstreeks uit de accountdatabase gelezen. ‘Mail opnieuw sturen’ betekent dat de mailserver het verzendverzoek heeft aangenomen; dit is geen ontvangstbevestiging van de mailbox.</p>
            <div class="sb-ph-owner-users" id="sb-ph-owner-users" aria-live="polite"><p>Klik op ‘Gebruikers laden’ om het overzicht te openen.</p></div>
          </section>
          <div class="sb-ph-auth-methods" id="sb-ph-auth-methods">
            <div class="sb-ph-google-wrap" id="sb-ph-google-wrap" hidden>
              <div id="sb-ph-google-button"></div>
              <div class="sb-ph-auth-divider"><span>OF GA VERDER MET E-MAIL</span></div>
            </div>
            <form id="sb-ph-auth-form" class="sb-ph-auth-form">
              <div class="sb-ph-auth-fields">
                <input class="sb-ph-honeypot" name="website" type="text" tabindex="-1" autocomplete="off" aria-hidden="true">
                <label>E-mailadres<input name="email" type="email" autocomplete="email" maxlength="254" placeholder="jouw@email.nl" required></label>
                <label>Wachtwoord<input name="password" type="password" autocomplete="current-password" minlength="12" maxlength="1024" placeholder="Je wachtwoord" required></label>
              </div>
              <div class="sb-ph-auth-success" id="sb-ph-verify-success" role="status" aria-live="polite" hidden>
                <span class="sb-ph-auth-success-icon" aria-hidden="true">✓</span>
                <div><strong>E-mailadres bevestigd!</strong><p>Je account is klaar. Log nu in en begin XP te verdienen in Leonida.</p></div>
                <button type="button" class="sb-ph-button sb-ph-button-secondary" id="sb-ph-verify-confirm" hidden>E-mailadres bevestigen</button>
                <button type="button" class="sb-ph-button sb-ph-button-secondary" id="sb-ph-verify-login" hidden>Verder naar Mijn Leonida</button>
              </div>
              <div class="sb-ph-auth-success" id="sb-ph-register-success" role="status" aria-live="polite" hidden>
                <span class="sb-ph-auth-success-icon" aria-hidden="true">✓</span>
                <div><strong>Bijna klaar!</strong><p>Je account is aangemaakt. Open de bevestigingsmail en klik op de link. Daarna kun je direct inloggen.</p></div>
                <button type="button" class="sb-ph-button sb-ph-button-secondary" id="sb-ph-resend-verification">Verificatiemail opnieuw versturen</button>
                <p class="sb-ph-auth-message" id="sb-ph-resend-message" aria-live="polite"></p>
              </div>
              <button type="submit" class="sb-ph-button sb-ph-login-primary" id="sb-ph-login">Inloggen op Mijn Leonida <span>→</span></button>
              <div class="sb-ph-auth-links">
                <button type="button" class="sb-ph-text-button" id="sb-ph-register">Gratis account aanmaken</button>
                <button type="button" class="sb-ph-text-button" id="sb-ph-auth-back" hidden>Terug naar inloggen</button>
                <button type="button" class="sb-ph-text-button" id="sb-ph-forgot">Wachtwoord vergeten?</button>
              </div>
              <p class="sb-ph-auth-message" id="sb-ph-auth-message" aria-live="polite">Met je account bewaar je je XP en voortgang op al je apparaten. Registreren is gratis en je hebt alleen een e-mailadres en wachtwoord nodig.</p>
            </form>
          </div>
          <form id="sb-ph-reset-form" class="sb-ph-reset-form" hidden>
            <strong id="sb-ph-reset-title">Stel je wachtwoord opnieuw in</strong>
            <label>E-mailadres<input name="email" type="email" autocomplete="email" maxlength="254"></label>
            <label class="sb-ph-reset-new-password" hidden>Nieuw wachtwoord<input name="password" type="password" autocomplete="new-password" minlength="12" maxlength="1024"></label>
            <button type="submit" class="sb-ph-button" id="sb-ph-reset-submit">Verder</button>
            <button type="button" class="sb-ph-text-button" id="sb-ph-reset-back">Terug naar inloggen</button>
            <p class="sb-ph-auth-message" id="sb-ph-reset-message" aria-live="polite"></p>
          </form>
        </section>

        

        

                
        
<div class="sb-ph-section-heading" id="player-profile">
          <div><span class="sb-ph-eyebrow">JOUW IDENTITEIT</span><h2>Mijn Leonida-profiel</h2></div>
          <span class="sb-ph-tag">OP DIT APPARAAT</span>
        </div>
        <section class="sb-ph-card sb-ph-profile">
          <div class="sb-ph-profile-main">
            <div class="sb-ph-avatar sb-ph-avatar-small">${esc(avatar)}</div>
            <div class="sb-ph-profile-copy">
              <h3>${esc(gamertag)}</h3>
              <p>${esc(bio)}</p>
            </div>
          </div>
          <form id="sb-ph-profile-form" class="sb-ph-form">
            <label>Gamertag<input name="gamertag" maxlength="24" value="${esc(gamertag)}" required></label>
            <div class="sb-ph-avatar-field">
              <span class="sb-ph-field-label">Kies je avatar</span>
              <input type="hidden" name="avatar" value="${esc(avatar)}">
              <div class="sb-ph-avatar-picker" role="group" aria-label="Choose your player avatar">
                ${AVATARS.map((item, index) => `<button type="button" class="sb-ph-avatar-option ${item === avatar ? 'is-selected' : ''}" data-avatar="${esc(item)}" aria-label="Avatar ${index + 1}" aria-pressed="${item === avatar ? 'true' : 'false'}"><span>${item}</span></button>`).join('')}
              </div>
            </div>
            <label class="sb-ph-bio">Spelersbio<input name="bio" maxlength="100" value="${esc(bio)}" placeholder="Tell other players something about you"></label>
            <button type="submit" class="sb-ph-button">Profiel opslaan <span>→</span></button>
            <p class="sb-ph-save-message" id="sb-ph-save-message" aria-live="polite"></p>
          </form>
          <p class="sb-ph-note">Je spelersprofiel is jouw visitekaartje in Leonida. Je voortgang en collectibles worden hier bijgehouden.</p>
          <button class="sb-ph-community-launch" id="sb-ph-community-open" type="button" hidden><span class="sb-ph-community-launch-icon">✦</span><span><strong>Deel & speel samen</strong><small>Maak je profiel zichtbaar en deel jouw ontdekkingen</small></span><span class="sb-ph-community-launch-arrow">→</span></button>
        </section>
        <section class="sb-ph-community" id="sb-ph-community-tools" hidden aria-labelledby="sb-ph-community-title" role="dialog" aria-modal="true">
          <div class="sb-ph-community-dialog">
          <button class="sb-ph-community-close" id="sb-ph-community-close" type="button" aria-label="Sluit communityvenster">✕</button>
          <div class="sb-ph-section-heading"><div><span class="sb-ph-eyebrow">SOCIAAL SPELEN</span><h2 id="sb-ph-community-title">Deel jouw Leonida</h2><p class="sb-ph-community-intro">Laat andere spelers zien wie je bent, toon de prestaties waar je trots op bent of deel ontdekkingen uit de wereld. Jij bepaalt wat openbaar wordt. Je profiel is standaard privé.</p></div><span class="sb-ph-tag">JIJ HEBT DE REGIE</span></div>
          <div class="sb-ph-community-grid">
            <form class="sb-ph-community-card" id="sb-ph-privacy-form">
              <h3>Profielprivacy</h3><p>Kies zelf wat andere spelers mogen zien. Je profiel is standaard privé.</p>
              <fieldset class="sb-ph-visibility-options"><legend>Wie mag jouw profiel bekijken?</legend>
                <label class="sb-ph-visibility-option"><input type="radio" name="visibility" value="private" checked><span class="sb-ph-visibility-indicator"></span><span><strong>Alleen ik</strong><small>Je profiel en gekozen statistieken blijven privé.</small></span><b>PRIVÉ</b></label>
                <label class="sb-ph-visibility-option"><input type="radio" name="visibility" value="public"><span class="sb-ph-visibility-indicator"></span><span><strong>Iedereen</strong><small>Andere spelers kunnen je openbare profiel bekijken via een deelbare link.</small></span><b>OPENBAAR</b></label>
              </fieldset>
              <p class="sb-ph-privacy-hint">Je gamertag en avatar vormen je openbare profiel. Vink hieronder alleen statistieken aan die je wilt laten zien. Je e-mailadres, privénotities en accountgegevens worden nooit gepubliceerd.</p>
              <fieldset><legend>Zichtbare statistieken</legend>
                <label><input type="checkbox" name="statsVisibility" value="level"> Level</label>
                <label><input type="checkbox" name="statsVisibility" value="xp"> XP</label>
                <label><input type="checkbox" name="statsVisibility" value="discoveries"> Ontdekkingen</label>
                <label><input type="checkbox" name="statsVisibility" value="collectibles"> Collectibles</label>
                <label><input type="checkbox" name="statsVisibility" value="trophies"> Trophies</label>
              </fieldset>
              <button class="sb-ph-button" type="submit">Privacy opslaan</button>
              <button class="sb-ph-button sb-ph-button-secondary" type="button" id="sb-ph-profile-link">Deelbare profielpagina maken</button>
              <p class="sb-ph-save-message" id="sb-ph-community-privacy-message" aria-live="polite"></p>
            </form>
            <form class="sb-ph-community-card" id="sb-ph-share-form">
              <h3>Deel je ontdekkingen</h3>
              <p>Kies plekken die je al hebt ontdekt. Eén plek wordt als ontdekking gedeeld; meerdere plekken vormen samen een inzending. Privénotities en accountgegevens worden nooit meegestuurd. Elke inzending wordt eerst gecontroleerd.</p>
              <label>Titel van je inzending<input name="title" maxlength="80" required placeholder="Bijv. Mijn favoriete plekken in Vice City"></label>
              <div class="sb-ph-share-picker-heading"><strong>Kies je ontdekkingen</strong><span id="sb-ph-share-count">0 geselecteerd · maximaal 50</span></div>
              <div id="sb-ph-share-picker" class="sb-ph-share-picker" role="group" aria-label="Ontdekkingen om te delen"></div>
              <button class="sb-ph-button" type="submit" disabled>Ter beoordeling insturen</button>
              <p class="sb-ph-save-message" id="sb-ph-community-share-message" aria-live="polite"></p>
            </form>
            <section class="sb-ph-community-card"><h3>Mijn gedeelde inzendingen</h3><div id="sb-ph-my-shares" class="sb-ph-community-list">Nog geen inzendingen geladen.</div></section>
            <section class="sb-ph-community-card" id="sb-ph-player-discovery">
              <h3>Ontdek spelers</h3><p>Zoek spelers die hun profiel openbaar hebben gemaakt. Volgen en favoriet maken kan altijd weer ongedaan worden gemaakt.</p>
              <form id="sb-ph-player-search"><label>Zoek op gamertag<input name="q" minlength="2" maxlength="24" placeholder="Minimaal 2 tekens" required></label><button class="sb-ph-button" type="submit">Spelers zoeken</button></form>
              <p class="sb-ph-save-message" id="sb-ph-player-search-message" aria-live="polite"></p><div id="sb-ph-player-results" class="sb-ph-community-list" aria-live="polite">Zoek spelers om nieuwe profielen te ontdekken.</div>
            </section>
            <section class="sb-ph-community-card" id="sb-ph-social-lists">
              <h3>Jouw community</h3><div class="sb-ph-social-tabs"><button type="button" data-social-list="following" aria-pressed="true">Volgend</button><button type="button" data-social-list="followers" aria-pressed="false">Volgers</button><button type="button" data-social-list="favorites" aria-pressed="false">Favorieten</button></div>
              <div id="sb-ph-social-list" class="sb-ph-community-list" aria-live="polite">Je community wordt geladen…</div>
            </section>
            <section class="sb-ph-community-card" id="sb-ph-community-feed-card">
              <h3>Communitytijdlijn</h3><p>Nieuwe, goedgekeurde ontdekkingen en collecties van spelers die jij volgt.</p><button class="sb-ph-button sb-ph-button-secondary" id="sb-ph-feed-refresh" type="button">Tijdlijn vernieuwen</button>
              <div id="sb-ph-community-feed" class="sb-ph-community-list" aria-live="polite">Volg spelers om hun gedeelde ontdekkingen hier te zien.</div>
            </section>
            <section class="sb-ph-community-card" id="sb-ph-achievement-share">
              <h3>Deel je achievements</h3><p>Deel een vrijgespeelde mijlpaal met de community. Alleen achievements die op je account zijn geregistreerd kunnen worden ingestuurd.</p>
              <div id="sb-ph-achievement-picker" class="sb-ph-community-list">Je vrijgespeelde achievements worden geladen…</div>
            </section>
            <form class="sb-ph-community-card" id="sb-ph-block-form"><h3>Speler blokkeren</h3><p>Vul de profielcode in van een openbare speler. Je kunt blokkades later opheffen.</p><label>Profielcode<input name="publicSlug" maxlength="22" required></label><button class="sb-ph-button sb-ph-button-secondary" type="submit">Speler blokkeren</button><div id="sb-ph-block-list" class="sb-ph-community-list"></div><p class="sb-ph-save-message" id="sb-ph-block-message" aria-live="polite"></p></form>
            <form class="sb-ph-community-card" id="sb-ph-report-form"><h3>Content of speler melden</h3><label>Profielcode (optioneel)<input name="publicSlug" maxlength="22"></label><label>Deelcode (optioneel)<input name="shareToken" maxlength="64"></label><label>Reden<select name="reason"><option value="spam">Spam</option><option value="harassment">Intimidatie</option><option value="inappropriate">Ongepaste inhoud</option><option value="personal_information">Persoonlijke gegevens</option><option value="impersonation">Impersonatie</option><option value="other">Anders</option></select></label><label>Toelichting<textarea name="details" maxlength="500" rows="3"></textarea></label><button class="sb-ph-button sb-ph-button-secondary" type="submit">Melding versturen</button><p class="sb-ph-save-message" id="sb-ph-report-message" aria-live="polite"></p></form>
          </div>
          <section class="sb-ph-community-card sb-ph-moderation" id="sb-ph-moderation-panel" hidden><h3>Moderatieomgeving</h3><p>Alleen geautoriseerde moderators kunnen meldingen en inzendingen beoordelen.</p><button class="sb-ph-button sb-ph-button-secondary" type="button" id="sb-ph-moderation-refresh">Wachtrij laden</button><div id="sb-ph-moderation-queue" class="sb-ph-community-list" aria-live="polite"></div></section>
          </div>
        </section>
        <div class="sb-ph-section-heading" id="player-progress">
          <div><span class="sb-ph-eyebrow">JOUW LEONIDA-ACTIVITEIT</span><h2>Mijn voortgang</h2></div>
          <a href="#/progress">Bekijk alle voortgang <span>→</span></a>
        </div>
        <div class="sb-ph-stats">
          ${statCards.slice(0,3).map(([iconName, value, label, href]) => `
            <a class="sb-ph-stat" href="${href}">
              <span class="sb-ph-stat-icon">${icon(iconName)}</span>
              <strong>${value}</strong>
              <small>${label}</small>
            </a>`).join('')}
        </div>
        <details class="sb-ph-collapsible sb-ph-extra-stats">
          <summary>Bekijk alle voortgang <span>${Math.max(0,statCards.length-3)} extra statistieken</span></summary>
          <div class="sb-ph-stats">
            ${statCards.slice(3).map(([iconName, value, label, href]) => `
              <a class="sb-ph-stat" href="${href}">
                <span class="sb-ph-stat-icon">${icon(iconName)}</span>
                <strong>${value}</strong>
                <small>${label}</small>
              </a>`).join('')}
          </div>
        </details>
        <div class="sb-ph-section-heading" id="player-achievements">
          <div><span class="sb-ph-eyebrow">BLIJF ONTDEKKEN</span><h2>Jouw volgende mijlpalen</h2></div>
          <span class="sb-ph-tag">${unlocked} / ${achievements.length} VRIJGESPEELD</span>
        </div>
        ${nextAchievement ? `
          <section class="sb-ph-next-milestone" aria-label="Next SocialBoost milestone">
            <div class="sb-ph-next-milestone-icon">${icon({"🧭":'compass',"📍":'pin',"🗺️":'map',"💎":'gem',"🏆":'trophy',"📖":'book',"🚘":'car',"🎯":'target',"⭐":'star'}[nextAchievement.icon] || "sparkle")}</div>
            <div class="sb-ph-next-milestone-copy">
              <span class="sb-ph-eyebrow">VOLGENDE MIJLPAAL</span>
              <strong>${esc(nextAchievement.title)}</strong>
              <small>${esc(nextAchievement.desc)}</small>
              <div class="sb-ph-milestone-track" role="progressbar" aria-label="Voortgang richting ${esc(nextAchievement.title)}" aria-valuemin="0" aria-valuemax="${nextAchievement.target}" aria-valuenow="${Math.min(nextAchievement.value,nextAchievement.target)}"><span style="width:${nextAchievementProgress}%"></span></div>
            </div>
            <div class="sb-ph-next-milestone-count"><strong>${Math.min(nextAchievement.value,nextAchievement.target)}<span>/${nextAchievement.target}</span></strong><small>${nextAchievementProgress}%</small></div>
          </section>` : `
<section class="sb-ph-next-milestone sb-ph-all-milestones">
            <div class="sb-ph-next-milestone-icon">${icon("trophy")}</div>
            <div class="sb-ph-next-milestone-copy"><span class="sb-ph-eyebrow">ALLE MIJLPALEN BEREIKT</span><strong>Indrukwekkende ontdekkingstocht</strong><small>Je hebt alle huidige SocialBoost-mijlpalen vrijgespeeld.</small></div>
          </section>`}
        <details class="sb-ph-collapsible sb-ph-achievements-details">
          <summary>Bekijk alle prestaties <span>${achievements.length} mijlpalen</span></summary>
                  <div class="sb-ph-achievements">
          ${achievements.map((item) => {
            const itemProgress = Math.min(100, Math.round(item.value / item.target * 100));
            return `
            <article class="sb-ph-achievement ${item.done ? 'is-unlocked' : 'is-locked'}">
              <span class="sb-ph-achievement-icon">${item.done ? icon({"🧭":'compass',"📍":'pin',"🗺️":'map',"💎":'gem',"🏆":'trophy',"📖":'book',"🚘":'car',"🎯":'target',"⭐":'star'}[item.icon] || "sparkle") : icon("lock")}</span>
              <div class="sb-ph-achievement-copy">
                <strong>${esc(item.title)}</strong>
                <small>${esc(item.desc)}</small>
                <div class="sb-ph-achievement-meter"><span style="width:${itemProgress}%"></span></div>
                <span class="sb-ph-achievement-progress">${Math.min(item.value, item.target)} / ${item.target}</span>
              </div>
              <span class="sb-ph-achievement-status">${item.done ? 'VRIJGESPEELD' : 'NOG NIET VRIJGESPEELD'}</span>
            </article>`;
          }).join('')}
        </div>
        </details>
                <section class="sb-ph-rewards-panel" id="player-rewards" aria-labelledby="sb-ph-rewards-title">
          <div class="sb-ph-rewards-heading">
            <div><span class="sb-ph-eyebrow">DIT KUN JE VRIJSPELEN</span><h2 id="sb-ph-rewards-title">Jouw beloningen</h2><p>Verdien XP door Leonida te ontdekken. Met hogere levels speel je titels, badges en nieuwe profielstijlen vrij.</p></div>
            <span class="sb-ph-rewards-count">${unlockedRewardCount} / ${progressionRewards.length} vrijgespeeld</span>
          </div>
          ${nextReward ? `<div class="sb-ph-next-reward">
            <span class="sb-ph-next-reward-icon">${icon('gem')}</span>
            <div><small>EERSTVOLGENDE BELONING · LEVEL ${nextReward.level}</small><strong>${esc(nextReward.title)}</strong><span>${esc(nextReward.detail)} · Nog ${Math.max(0, LEVEL_XP_TOTALS[nextReward.level - 1] - safeXP).toLocaleString('nl-NL')} XP</span></div>
            <span class="sb-ph-next-reward-lock">${icon('lock')}</span>
          </div>` : `<div class="sb-ph-next-reward is-complete"><span class="sb-ph-next-reward-icon">${icon('trophy')}</span><div><small>MAXIMALE RANG</small><strong>Leonida Legend</strong><span>Je hebt alle huidige levelbeloningen bereikt.</span></div></div>`}
          <details class="sb-ph-collapsible sb-ph-rewards-details" open>
            <summary>Bekijk alle levelbeloningen <span>${progressionRewards.length} levels</span></summary>
                      <div class="sb-ph-reward-grid">
            ${rewardPreview.map(item => `<article class="sb-ph-reward-card ${item.level <= level ? 'is-unlocked' : 'is-locked'}" data-reward-level="${item.level}">
              <span class="sb-ph-reward-card-icon">${item.level <= level ? icon(item.type === 'badge' ? 'trophy' : item.type === 'title' ? 'star' : item.type === 'theme' ? 'sparkle' : 'gem') : icon('lock')}</span>
              <span class="sb-ph-reward-card-status">${item.level <= level ? 'VRIJGESPEELD' : 'LEVEL ' + item.level}</span>
              <strong>${esc(item.title)}</strong><small>${esc(item.detail)}</small>
            </article>`).join('')}
          </div>
          </details>
          <p class="sb-ph-rewards-note">XP en levels meten uitsluitend je activiteit op SocialBoost. Ze tonen nooit je voortgang in GTA VI zelf. Je accountvoortgang wordt door de SocialBoost-accountservice bijgehouden.</p>
        </section>

        <section class="sb-ph-xp-history" aria-labelledby="sb-ph-xp-history-title">
          <div class="sb-ph-xp-history-heading"><div><span class="sb-ph-eyebrow">JOUW PRESTATIES</span><h2 id="sb-ph-xp-history-title">Recente XP</h2><p>Een helder overzicht van je laatst verdiende punten.</p></div><span class="sb-ph-tag">XP-LOGBOEK</span></div>
          <div class="sb-ph-xp-history-list" id="sb-ph-xp-history-list"><p class="sb-ph-xp-history-empty">Je XP-geschiedenis verschijnt zodra je activiteiten met je account synchroniseert.</p></div>
        </section>

        <section class="sb-ph-section sb-ph-quick-section">
          <div class="sb-ph-section-heading"><div><span class="sb-ph-eyebrow">BLIJF ONTDEKKEN</span><h2>Jouw volgende avontuur</h2></div><span class="sb-ph-tag">SNELKOPPELINGEN</span></div>
          <div class="sb-ph-quick-grid">
            <a class="sb-ph-quick-card" href="#/map"><span class="sb-ph-quick-icon">${icon("map")}</span><strong>Verken de kaart</strong><small>Ontdek locaties in Leonida</small><span>Open de kaart <b>↗</b></span></a>
            <a class="sb-ph-quick-card" href="#/wiki"><span class="sb-ph-quick-icon">${icon("book")}</span><strong>Leonida-database</strong><small>Ontdek locaties, voertuigen en meer</small><span>Items bekijken <b>↗</b></span></a>
            <a class="sb-ph-quick-card" href="#/tracker"><span class="sb-ph-quick-icon">${icon("gem")}</span><strong>Collectibletracker</strong><small>Bouw je verzameling verder uit</small><span>Bekijk tracker <b>↗</b></span></a>
            <a class="sb-ph-quick-card" href="#/socialboost-intel?mission=guide_step"><span class="sb-ph-quick-icon">${icon("compass")}</span><strong>Gidsen & intel</strong><small>Vind tips en handige informatie</small><span>Lees gidsen <b>↗</b></span></a>
          </div>
        </section>

        <section class="sb-ph-section sb-ph-activity-section">
          <div class="sb-ph-section-heading"><div><span class="sb-ph-eyebrow">JOUW SOCIALBOOST-ACTIVITEIT</span><h2>Activiteitsoverzicht</h2></div><a href="#/progress">Alle voortgang →</a></div>
          <div class="sb-ph-activity-grid">
            <div class="sb-ph-activity-item"><span>${icon("pin")}</span><div><strong>${counts.discoveries}</strong><small>Database-items ontdekt</small></div></div>
            <div class="sb-ph-activity-item"><span>${icon("compass")}</span><div><strong>${counts.places}</strong><small>Locaties ontdekt</small></div></div>
            <div class="sb-ph-activity-item"><span>${icon("book")}</span><div><strong>${counts.guideSteps}</strong><small>Gidsstappen voltooid</small></div></div>
            <div class="sb-ph-activity-item"><span>${icon("target")}</span><div><strong>${counts.challenges}</strong><small>Challenges voltooid</small></div></div>
            <div class="sb-ph-activity-item"><span>${icon("activity")}</span><div><strong>${counts.journal}</strong><small>Journal-items</small></div></div>
            <div class="sb-ph-activity-item"><span>${icon("star")}</span><div><strong>${counts.cards}</strong><small>Kaarten ontdekt</small></div></div>
          </div>
          <p class="sb-ph-activity-note">Deze cijfers zijn gebaseerd op opgeslagen SocialBoost-activiteit. Het zijn geen live spelstatistieken uit GTA VI.</p>
        </section>

        <section class="sb-ph-xp-info">
          <div><span class="sb-ph-eyebrow">ZO WERKT HET</span><h3>Verdien SocialBoost XP</h3></div>
          <p>Verdien SocialBoost XP door nieuwe locaties te ontdekken, collectibles te registreren, gidsstappen af te ronden, trophies te behalen en challenges te voltooien. XP is jouw voortgang op SocialBoost; het is geen GTA VI-level en wordt niet uit je game uitgelezen. Alleen nieuwe, door de server gecontroleerde activiteiten tellen mee. Dezelfde actie levert niet telkens opnieuw XP op.</p>
          <div class="sb-ph-xp-rules">
            <span><b>+10 XP</b> Per nieuwe ontdekking</span>
            <span><b>+5 XP</b> Per collectible</span>
            <span><b>+5 XP</b> Per gidsstap</span>
            <span><b>+20 XP</b> Per trophy</span>
            <span><b>+10 XP</b> Per challenge</span>
            <span><b>+5 XP</b> Dagelijkse login</span>
          </div>
          <div class="sb-ph-streak-guide">
            <div><span class="sb-ph-eyebrow">BOUW AAN JE REEKS</span><h4>Houd je streak levend</h4></div>
            <p>Je streak telt opeenvolgende dagen waarop je minimaal één geldige SocialBoost-activiteit registreert. Ook je dagelijkse login levert +5 XP op en telt mee. Sla je een volledige dag over, dan wordt je reeks onderbroken. Kom terug, verdien XP en bouw een nieuwe reeks op.</p>
            <p><strong>Tip:</strong> kies elke dag één kleine actie: ontdek een plek, voltooi een gidsstap of claim een afgeronde missie. Je voortgang en streak worden door de server bijgehouden, niet door een lokaal aangepast getal.</p>
          </div>
          
        </section>
        <div class="sb-ph-section-heading">
          <div><span class="sb-ph-eyebrow">HET VOLGENDE NIVEAU</span><h2>SocialBoost Premium</h2></div>
          <span class="sb-ph-tag sb-ph-tag-gold">VOORBEELD</span>
        </div>
        <section class="sb-ph-premium">
          <div class="sb-ph-premium-icon">${icon("sparkle")}</div>
          <div>
            <h3>Meer ruimte voor jouw Leonida-reis</h3>
            <p>Haal meer uit jouw reis door Leonida met één uitgebreid Premium-abonnement. Denk aan advertentievrij ontdekken, diepere spelersinzichten en meer ruimte voor jouw eigen routes en collecties.</p>
            <a class="sb-ph-premium-link" href="#/premium">Ontdek SocialBoost Premium <span aria-hidden="true">→</span></a>
            <span class="sb-ph-coming">Binnenkort · Prijs en beschikbaarheid volgen · Betalen is nog niet mogelijk</span>
          </div>
        </section>
      </section>`;

    const updateOnboarding = () => {
      const currentProfile=readProfile();
      const profileDone=String(currentProfile.gamertag||'Leonida Player')!=='Leonida Player'||String(currentProfile.avatar||'🎮')!=='🎮'||String(currentProfile.bio||DEFAULT_BIO)!==DEFAULT_BIO && String(currentProfile.bio||DEFAULT_BIO)!==LEGACY_DEFAULT_BIO;
      const tasks = [['profile',profileDone],['discover',counts.discoveries>0],['guide',counts.guideSteps>0]];
      let completed=0;
      tasks.forEach(([id,done])=>{const node=document.querySelector('[data-onboarding-task="'+id+'"]');if(!node)return;node.classList.toggle('is-done',Boolean(done));node.setAttribute('aria-label',(node.querySelector('strong')?.textContent||'Onderdeel')+(done?', voltooid':''));const mark=node.querySelector('.sb-ph-onboarding-check');if(mark)mark.innerHTML=done?icon('check'):'<span class="sb-ph-onboarding-number"></span>';const action=node.querySelector('.sb-ph-onboarding-action');if(action&&done)action.textContent='Voltooid';if(done)completed++;});
      const count=document.getElementById('sb-ph-onboarding-count'),bar=document.getElementById('sb-ph-onboarding-bar'),progress=document.getElementById('sb-ph-onboarding-progress');
      if(count)count.textContent=completed+' / '+tasks.length;if(bar)bar.style.width=(completed/tasks.length*100)+'%';if(progress)progress.setAttribute('aria-valuenow',String(completed));
    };
    updateOnboarding();
    // Game modes are separate presentation contexts. No GTA game statistics are fabricated or mixed with SocialBoost XP.
    const modeTabs = [...document.querySelectorAll('.sb-ph-mode-tab[data-mode], .sb-ph-journey-mode [data-mode]')];
    const modePanels = {
      story: document.getElementById('sb-ph-mode-story'),
      online: document.getElementById('sb-ph-mode-online')
    };
    const activateGameMode = (mode, moveFocus=false) => {
      if (!modePanels[mode]) return;
      modeTabs.forEach(tab => {
        const active = tab.dataset.mode === mode;
        tab.classList.toggle('is-active', active);
        tab.setAttribute('aria-selected', active ? 'true' : 'false');
        tab.setAttribute('aria-pressed', active ? 'true' : 'false');
        tab.tabIndex = active ? 0 : -1;
        if (active && moveFocus) tab.focus();
      });
      Object.entries(modePanels).forEach(([key,panel]) => { if(panel) panel.hidden = key !== mode; });
    };
    modeTabs.forEach((tab,index) => {
      tab.addEventListener('click', () => activateGameMode(tab.dataset.mode));
      tab.addEventListener('keydown', event => {
        if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
        event.preventDefault();
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? modeTabs.length - 1
          : (index + (event.key === 'ArrowRight' ? 1 : -1) + modeTabs.length) % modeTabs.length;
        activateGameMode(modeTabs[next].dataset.mode, true);
      });
    });
    activateGameMode('story');
    // Account, security, privacy, reporting, blocking and export controls live in one optional settings panel.
    const accountSectionForSettings = document.getElementById('player-account');
    const settingsPanel = document.createElement('details');
    settingsPanel.className = 'sb-ph-settings-panel';
    settingsPanel.id = 'sb-ph-settings-panel';
    const settingsSummary = document.createElement('summary');
    settingsSummary.innerHTML = '<span><strong>Instellingen & privacy</strong><small>Account, wachtwoord, privacy, meldingen, blokkades en gegevensbeheer</small></span><span aria-hidden="true">＋</span>';
    if (accountSectionForSettings?.parentNode) {
      accountSectionForSettings.parentNode.insertBefore(settingsPanel, accountSectionForSettings);
      settingsPanel.append(settingsSummary, accountSectionForSettings);
      const communityLaunchForSettings = document.getElementById('sb-ph-community-open');
      if (communityLaunchForSettings) settingsPanel.append(communityLaunchForSettings);
    }
    document.getElementById('sb-ph-guest-cta')?.addEventListener('click', () => {
      if (settingsPanel) settingsPanel.open = true;
      document.getElementById('sb-ph-auth-form')?.scrollIntoView({behavior:'auto',block:'center'});
      document.querySelector('#sb-ph-auth-form [name="email"]')?.focus({preventScroll:true});
      document.getElementById('sb-ph-register')?.click();
    });

    // Approved Leonida Journey header: mount it inside the Player Hub so its scoped layout styles apply.
    const playerHubRoot = view.querySelector('.sb-playerhub') || view;
    playerHubRoot.insertAdjacentHTML('afterbegin', `<header class="sb-ph-reference-header" aria-label="Mijn Leonida">
      <a class="sb-ph-reference-brand" href="#players" aria-label="Mijn Leonida"><span class="sb-ph-reference-mark">L</span><span><strong>MIJN LEONIDA</strong><small>POWERED BY SOCIALBOOST</small></span></a>
      <button type="button" class="sb-ph-reference-menu" id="sb-ph-reference-menu" aria-expanded="false" aria-controls="sb-ph-navigation-drawer"><span aria-hidden="true">${icon('menu')}</span> Navigatie</button>
      <div class="sb-ph-reference-modes" role="group" aria-label="Spelmodus">
        <button type="button" class="is-active" data-command-mode="story" aria-pressed="true">Story</button>
        <button type="button" data-command-mode="online" aria-pressed="false">Online <em>BINNENKORT</em></button>
      </div>
      <label class="sb-ph-reference-search"><span aria-hidden="true">${icon('compass')}</span><input id="sb-ph-global-search" type="search" placeholder="Zoek locaties, voertuigen…" autocomplete="off" aria-label="Zoek locaties, voertuigen en pagina's"><kbd>/</kbd></label>
      <span class="sb-ph-reference-user" id="sb-ph-reference-user">Gastmodus</span>
      <a class="sb-ph-reference-account" href="#player-account" data-scroll-target="player-account">Mijn account</a>
      <button type="button" class="sb-ph-reference-tour" id="sb-ph-reference-tour">Start rondleiding</button>
      <div class="sb-ph-reference-results" id="sb-ph-search-results" role="status" aria-live="polite" hidden></div>
    </header>`);
    const navBackdrop = document.createElement('div');
    navBackdrop.className='sb-ph-nav-backdrop';
    navBackdrop.id='sb-ph-nav-backdrop';
    navBackdrop.hidden=true;
    playerHubRoot.append(navBackdrop);
    const navDrawer = playerHubRoot.querySelector('.sb-ph-command-main');
    const navToggle = document.getElementById('sb-ph-reference-menu');
    if(navDrawer){navDrawer.id='sb-ph-navigation-drawer';navDrawer.setAttribute('aria-label','Hoofdnavigatie');}
    const setNavigationOpen = (open) => {
      playerHubRoot.classList.toggle('sb-ph-navigation-open',open);
      navBackdrop.hidden=!open;
      navToggle?.setAttribute('aria-expanded',String(open));
      if(open){navDrawer?.scrollTo({top:0,behavior:'instant'});}
      else navToggle?.focus();
    };
    navToggle?.addEventListener('click',()=>setNavigationOpen(!playerHubRoot.classList.contains('sb-ph-navigation-open')));
    navBackdrop.addEventListener('click',()=>setNavigationOpen(false));
    navDrawer?.addEventListener('click',event=>{if(event.target.closest('a'))setNavigationOpen(false);});
    document.addEventListener('keydown',event=>{if(event.key==='Escape'&&playerHubRoot.classList.contains('sb-ph-navigation-open')){event.preventDefault();setNavigationOpen(false);}});
    const globalSearch = document.getElementById('sb-ph-global-search');
    const searchResults = document.getElementById('sb-ph-search-results');
    const searchIndex = [
      {label:'Vandaag en startpagina',keywords:'vandaag start dashboard voortgang',href:'#player-overview'},
      {label:'Dagmissies',keywords:'missies dagelijks uitdaging',href:'#player-missions'},
      {label:'Kaart van Leonida',keywords:'kaart map locaties ontdekken',href:'#/map'},
      {label:'Database',keywords:'database voertuigen locaties personages bedrijven',href:'#/wiki'},
      {label:'Collectibles en gidsen',keywords:'collectibles gidsen verzamelingen tracker',href:'#/tracker'},
      {label:'XP en beloningen',keywords:'xp levels rang beloningen',href:'#player-rewards'},
      {label:'Profiel en account',keywords:'profiel account instellingen privacy',href:'#player-profile'}
    ];
    const runGlobalSearch = () => {
      if(!globalSearch||!searchResults)return;
      const q=globalSearch.value.trim().toLocaleLowerCase('nl');
      if(!q){searchResults.hidden=true;searchResults.innerHTML='';return;}
      const matches=searchIndex.filter(item=>(item.label+' '+item.keywords).toLocaleLowerCase('nl').includes(q));
      searchResults.innerHTML=matches.length?'<strong>ZOEKRESULTATEN · '+matches.length+'</strong>'+matches.map(item=>'<a href="'+item.href+'">'+item.label+' <span>↗</span></a>').join(''):'<p>Geen resultaten. Probeer bijvoorbeeld “kaart”, “missies” of “XP”.</p>';
      searchResults.hidden=false;
    };
    globalSearch?.addEventListener('input',runGlobalSearch);
    globalSearch?.addEventListener('keydown',event=>{if(event.key==='Enter'){const first=searchResults?.querySelector('a');if(first){event.preventDefault();first.click();}}if(event.key==='Escape'){globalSearch.value='';runGlobalSearch();globalSearch.blur();}});
    document.addEventListener('keydown',event=>{if(event.key==='/'&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName||'')){event.preventDefault();globalSearch?.focus();}});
    document.querySelectorAll('[data-command-mode]').forEach(button=>button.addEventListener('click',()=>{
      const mode=button.dataset.commandMode==='online'?'online':'story';
      document.querySelectorAll('[data-command-mode]').forEach(item=>{const active=item===button;item.classList.toggle('is-active',active);item.setAttribute('aria-pressed',String(active));});
      activateGameMode(mode);
      if(mode==='story'){try{localStorage.setItem('sb-ph-game-mode','story_mode');}catch{/* optional preference */}}
      const note=document.getElementById('sb-ph-command-mode-status');
      if(mode==='online'){
        if(!note)button.insertAdjacentHTML('afterend','<span class="sb-ph-command-mode-status" id="sb-ph-command-mode-status" role="status">GTA Online komt binnenkort. Je Story Mode-voortgang blijft bewaard.</span>');
      }else note?.remove();
    }));

    // Three-card first-visit tour; the same fixed help control remains available afterwards.
    playerHubRoot.insertAdjacentHTML('beforeend', `<nav class="sb-ph-mobile-nav" aria-label="Snelle navigatie">
        <a href="#player-overview" data-scroll-target="player-overview"><span>${icon('compass')}</span><small>Vandaag</small></a>
        <a href="#/map"><span>${icon('map')}</span><small>Kaart</small></a>
        <button type="button" data-mobile-search><span>${icon('search')}</span><small>Zoeken</small></button>
        <a href="#player-missions" data-scroll-target="player-missions"><span>${icon('calendar')}</span><small>Plan</small></a>
        <a href="#player-profile" data-scroll-target="player-profile"><span>${icon('user-round')}</span><small>Profiel</small></a>
      </nav>
      <button type="button" class="sb-ph-help-button" id="sb-ph-help-open" aria-label="Start rondleiding" title="Start rondleiding">Start rondleiding</button>
      <section class="sb-ph-tour" id="sb-ph-tour" role="dialog" aria-modal="true" aria-labelledby="sb-ph-tour-title" hidden>
        <div class="sb-ph-tour-spotlight" id="sb-ph-tour-spotlight" aria-hidden="true"></div>
        <div class="sb-ph-tour-card"><button type="button" class="sb-ph-tour-close" id="sb-ph-tour-close" aria-label="Rondleiding sluiten">×</button>
          <span class="sb-ph-eyebrow" id="sb-ph-tour-step">UITLEG · 1 VAN 5</span><h2 id="sb-ph-tour-title">Verdien XP</h2><p id="sb-ph-tour-copy">Ontdek database-items, voltooi gidsstappen, verzamel collectibles en claim missies. Daarmee verdien je SocialBoost-XP.</p>
          <div class="sb-ph-tour-actions"><button type="button" class="sb-ph-button sb-ph-button-secondary" id="sb-ph-tour-back" disabled>Vorige</button><button type="button" class="sb-ph-button" id="sb-ph-tour-next">Volgende</button></div>
        </div>
      </section>`);
    (() => { const helpButton = document.getElementById('sb-ph-help-open'); const header = playerHubRoot.querySelector('.sb-ph-reference-header'); if (helpButton && header) header.insertBefore(helpButton, header.querySelector('.sb-ph-reference-account')); })();
    // Approved UX screens: delegated navigation on the actual Player Hub root.
    const hubRoot = playerHubRoot || view.querySelector(".sb-playerhub") || view;
    const setHubView = (screen) => {
      if (!["sales","dash","nav"].includes(screen)) return false;
      hubRoot.dataset.hubView = screen;
      const navScreen = hubRoot.querySelector("#sb-ph-reference-nav");
      if (navScreen) navScreen.hidden = screen !== "nav";
      window.scrollTo({top:0,behavior:"smooth"});
      return true;
    };
    hubRoot.addEventListener("click", event => {
      const control = event.target.closest("[data-hub-view]");
      // hubRoot itself carries data-hub-view, so a click anywhere inside matched it and had its default (form submit) cancelled.
      // hubRoot itself carries data-hub-view. Only real navigation controls may act here: otherwise every tap in the hub
      // cancelled the default action (folds would not open) and scrolled the page to the top.
      if (!control || control === hubRoot || !hubRoot.contains(control)) return;
      event.preventDefault();
      setHubView(control.dataset.hubView);
      if (control.dataset.hubMode === "online") hubRoot.querySelector(".sb-ph-journey-mode [data-mode=online]")?.click();
    });
    // Grouped navigation and keyboard-first search, kept inside the existing Player Hub route.
    const commandSearch = document.getElementById('sb-ph-command-search');
    const commandResults = document.getElementById('sb-ph-command-results');
    const commandLinks = [...document.querySelectorAll('#sb-ph-command-groups a')];
    const filterCommandLinks = (query) => {
      const term = String(query || '').trim().toLocaleLowerCase('nl');
      let shown = 0;
      commandLinks.forEach(link => {
        const haystack = (link.textContent + ' ' + (link.dataset.searchTerms || '')).toLocaleLowerCase('nl');
        const match = !term || haystack.includes(term);
        link.hidden = !match;
        if (match) shown++;
      });
      document.querySelectorAll('.sb-ph-command-group').forEach(group => {
        group.hidden = !group.querySelector('a:not([hidden])');
      });
      if (commandResults) commandResults.textContent = term ? (shown ? shown + ' resultaten voor “' + query + '”.' : 'Geen resultaten. Probeer een andere zoekterm.') : 'Snel naar een onderdeel of ontdekking.';
    };
    commandSearch?.addEventListener('input', () => filterCommandLinks(commandSearch.value));
    document.addEventListener('keydown', event => {
      if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey && !['INPUT','TEXTAREA'].includes(document.activeElement?.tagName) && !document.activeElement?.isContentEditable) {
        event.preventDefault(); commandSearch?.focus();
      }
      if (event.key === 'Escape' && document.activeElement === commandSearch) { commandSearch.value=''; filterCommandLinks(''); commandSearch.blur(); }
      if (event.key === 'ArrowDown' && document.activeElement === commandSearch) {
        const first = commandLinks.find(link => !link.hidden); if (first) { event.preventDefault(); first.focus(); }
      }
    });
    commandLinks.forEach((link,index) => link.addEventListener('keydown', event => {
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      const visible = commandLinks.filter(item => !item.hidden); const current=visible.indexOf(link);
      const next=visible[current+(event.key==='ArrowDown'?1:-1)]; if(next){event.preventDefault();next.focus();}
    }));
    const characterScopeCopy = {jason:'Jason geselecteerd · je Jason-ontdekkingen worden apart bijgehouden.',lucia:'Lucia geselecteerd · je Lucia-ontdekkingen worden apart bijgehouden.',shared:'Shared geselecteerd · gezamenlijke ontdekkingen worden apart bijgehouden.'};
    let activeCharacterScope='jason';
    try { activeCharacterScope=localStorage.getItem('sb-ph-story-character')||'jason'; } catch { /* use Jason as the safe default */ }
    if(!['jason','lucia','shared'].includes(activeCharacterScope)) activeCharacterScope='jason';
    const setCharacterScope=(selected)=>{
      if(!['jason','lucia','shared'].includes(selected))return;
      activeCharacterScope=selected;
      try { localStorage.setItem('sb-ph-story-character',selected); } catch { /* selection remains active for this page view */ }
      document.querySelectorAll('[data-character-scope]').forEach(item=>{const active=item.dataset.characterScope===selected;item.classList.toggle('is-selected',active);item.setAttribute('aria-pressed',String(active));});
      const note=document.getElementById('sb-ph-character-note');if(note)note.textContent=characterScopeCopy[selected]||'';
      const count=document.getElementById('sb-ph-map-story-'+selected);
      const summary=document.getElementById('sb-ph-character-active-count');
      if(summary)summary.textContent=(count?.textContent||'—')+' ontdekkingen voor '+(selected==='shared'?'Shared':selected[0].toUpperCase()+selected.slice(1));
      window.__sbPlayerActiveCharacter=selected;
    };
    document.querySelectorAll('[data-character-scope]').forEach(button=>button.addEventListener('click',()=>setCharacterScope(button.dataset.characterScope)));
    setCharacterScope(activeCharacterScope);

    const tourCards = [
      {title:'1. Kies Story Mode',copy:'Begin met Story Mode. GTA Online krijgt een eigen voortgangsscope en blijft zichtbaar als binnenkort, zodat je voortgang nooit door elkaar loopt.',target:'.sb-ph-reference-header',screen:'today'},
      {title:'2. Kies Jason, Lucia of Shared',copy:'Je ontdekkingen per personage blijven apart zichtbaar. Hetzelfde kaartitem levert binnen één account en spelmodus maar één keer XP op.',target:'[data-character-scope]',screen:'today'},
      {title:'3. Verken de kaart',copy:'Open de kaart, kies een locatie en registreer een nieuwe ontdekking. Je ziet daarna je bijgewerkte ontdekkingen en voortgang.',target:'#sb-ph-mapband',screen:'journey'},
      {title:'4. Volg missies en beloningen',copy:'Dagelijkse en wekelijkse missies, levels en beloningen helpen je om stap voor stap verder te komen. Alleen echte serverbevestigde voortgang telt mee.',target:'#player-missions',screen:'today'},
      {title:'5. Bewaar je Leonida-profiel',copy:'Je kunt beginnen als gast. Met een gratis account bewaar en synchroniseer je je profiel en voortgang. Je GTA-savegame wordt niet automatisch uitgelezen.',target:'#player-profile',screen:'profile'}
    ];
    let tourIndex = 0;
    const tour = document.getElementById('sb-ph-tour');
    const positionTourSpotlight = () => {
      const card=tourCards[tourIndex], spotlight=document.getElementById('sb-ph-tour-spotlight');
      if(!spotlight||!tour||tour.hidden)return;
      if(card.screen&&window.__sbSetScreen)window.__sbSetScreen(card.screen,{scroll:false});
      const target=card.target?document.querySelector(card.target):null;
      if(!target){spotlight.hidden=true;return;}
      target.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'center'});
      const rect=target.getBoundingClientRect(), pad=7;
      spotlight.hidden=false;
      spotlight.style.top=Math.max(8,rect.top-pad)+'px';
      spotlight.style.left=Math.max(8,rect.left-pad)+'px';
      spotlight.style.width=Math.min(window.innerWidth-16,rect.width+pad*2)+'px';
      spotlight.style.height=Math.min(window.innerHeight-16,rect.height+pad*2)+'px';
    };
    const renderTour = () => {
      const card = tourCards[tourIndex];
      document.getElementById('sb-ph-tour-step').textContent = 'UITLEG · ' + (tourIndex+1) + ' VAN ' + tourCards.length;
      document.getElementById('sb-ph-tour-title').textContent = card.title;
      document.getElementById('sb-ph-tour-copy').textContent = card.copy;
      document.getElementById('sb-ph-tour-back').disabled = tourIndex === 0;
      document.getElementById('sb-ph-tour-next').textContent = tourIndex === tourCards.length - 1 ? 'Afronden' : 'Volgende';
      requestAnimationFrame(positionTourSpotlight);
    };
    const closeTour = () => { if(tour) tour.hidden=true; document.body.classList.remove('sb-tour-open'); try{localStorage.setItem('sb-ph-tour-seen-v1','1');}catch { /* The help button remains available when storage is disabled. */ } document.getElementById('sb-ph-help-open')?.focus(); };
    const openTour = () => { tourIndex=0; renderTour(); if(tour) tour.hidden=false; document.body.classList.add('sb-tour-open'); document.getElementById('sb-ph-tour-next')?.focus(); };
    document.getElementById('sb-ph-help-open')?.addEventListener('click',openTour);
    document.getElementById('sb-ph-reference-tour')?.addEventListener('click',openTour);
    document.querySelector('[data-mobile-search]')?.addEventListener('click',()=>{globalSearch?.focus();globalSearch?.scrollIntoView({behavior:'smooth',block:'center'});});
    window.addEventListener('resize',()=>{if(tour&&!tour.hidden)positionTourSpotlight();},{passive:true});
    window.addEventListener('scroll',()=>{if(tour&&!tour.hidden)positionTourSpotlight();},{passive:true});
    document.getElementById('sb-ph-tour-close')?.addEventListener('click',closeTour);
    document.getElementById('sb-ph-tour-back')?.addEventListener('click',()=>{tourIndex=Math.max(0,tourIndex-1);renderTour();});
    document.getElementById('sb-ph-tour-next')?.addEventListener('click',()=>{if(tourIndex===tourCards.length-1){closeTour();return;}tourIndex++;renderTour();});
    tour?.addEventListener('click',event=>{if(event.target===tour)closeTour();});
    document.addEventListener('keydown',event=>{if(!tour||tour.hidden)return;if(event.key==='Escape'){event.preventDefault();closeTour();return;}if(event.key==='ArrowRight'){event.preventDefault();if(tourIndex<tourCards.length-1){tourIndex++;renderTour();}return;}if(event.key==='ArrowLeft'){event.preventDefault();if(tourIndex>0){tourIndex--;renderTour();}return;}if(event.key==='Tab'){const focusable=[...tour.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')].filter(el=>!el.hidden);if(!focusable.length)return;const first=focusable[0],last=focusable[focusable.length-1];if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}}});
    // Keep the first visit unobstructed. Players can start this tour at any time with “Uitleg & hulp”.

    // Account creation / login opens as a focused dialog instead of scrolling to a form buried in Settings.
    const getAuthSection = () => document.getElementById('player-account');
    let authHome = null;
    const closeAuthDialog = () => {
      const section = getAuthSection();
      section?.classList.remove('is-modal'); document.body.classList.remove('sb-auth-modal-open');
      if (section && authHome?.parentNode) { authHome.parentNode.replaceChild(section, authHome); authHome = null; }
    };
    const openAuthDialog = (mode) => {
      const authSection = getAuthSection();
      if (!authSection || isAccountAuthenticated) return false;
      settingsPanel.open = true;
      if (!authSection.querySelector('.sb-ph-auth-modal-extras')) {
        const extras = document.createElement('div');
        extras.className = 'sb-ph-auth-modal-extras';
        extras.innerHTML = '<button type="button" class="sb-ph-auth-close" aria-label="Sluiten">✕</button><div class="sb-ph-auth-tabs" role="tablist"><button type="button" role="tab" data-auth-tab="login">Inloggen</button><button type="button" role="tab" data-auth-tab="register">Account maken</button></div><ul class="sb-ph-auth-perks"><li><b>Gratis</b> en zonder creditcard</li><li><b>XP en levels</b> blijven bewaard op al je apparaten</li><li><b>Verdien Elite</b> door te spelen, nooit door te betalen</li><li><b>Community:</b> deel ontdekkingen en volg andere spelers</li></ul>';
        (authSection.querySelector('.sb-ph-auth-heading') || authSection.firstChild).after(extras);
        const syncTabs = () => { const reg = !document.getElementById('sb-ph-auth-back')?.hidden; extras.querySelectorAll('[data-auth-tab]').forEach(b => { const on = (b.dataset.authTab === 'register') === reg; b.classList.toggle('is-active', on); b.setAttribute('aria-selected', String(on)); }); };
        extras.querySelectorAll('[data-auth-tab]').forEach(b => b.addEventListener('click', () => { document.getElementById(b.dataset.authTab === 'register' ? 'sb-ph-register' : 'sb-ph-auth-back')?.click(); syncTabs(); }));
        extras.syncTabs = syncTabs;
        extras.querySelector('.sb-ph-auth-close').addEventListener('click', closeAuthDialog);
      }
      const root = document.querySelector('.sb-playerhub');
      if (root && !authHome) { authHome = document.createComment('auth-home'); authSection.parentNode.replaceChild(authHome, authSection); root.appendChild(authSection); }
      authSection.classList.add('is-modal'); document.body.classList.add('sb-auth-modal-open');
      authSection.scrollTop = 0;
      if (mode === 'register' && document.getElementById('sb-ph-auth-back')?.hidden) document.getElementById('sb-ph-register')?.click();
      authSection.querySelector('.sb-ph-auth-modal-extras')?.syncTabs?.();
      window.setTimeout(() => authSection.querySelector('input:not([type=hidden])')?.focus({ preventScroll:true }), 120);
      return true;
    };
    document.addEventListener('click', (event) => {
      const trigger = event.target.closest('#sb-ph-guest-cta, #sb-ph-acct-login, #sb-ph-acct-register, [data-scroll-target="player-account"], .sb-ph-reference-account');
      if (trigger && openAuthDialog(['sb-ph-guest-cta', 'sb-ph-acct-register'].includes(trigger.id) ? 'register' : 'login')) { event.preventDefault(); event.stopImmediatePropagation(); return; }
      if (event.target === getAuthSection() && event.target.classList.contains('is-modal')) closeAuthDialog();
    }, true);
    document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && getAuthSection()?.classList.contains('is-modal')) closeAuthDialog(); });
    const dashboardLinks=[...document.querySelectorAll('.sb-ph-dashboard-nav a[data-scroll-target]')];
    const setActiveDashboardSection=(id)=>dashboardLinks.forEach(item=>item.classList.toggle('is-active',item.dataset.scrollTarget===id));
    document.querySelectorAll('[data-scroll-target]').forEach(link=>link.addEventListener('click',event=>{event.preventDefault();const id=link.dataset.scrollTarget;const target=document.getElementById(id);if(target?.closest('#sb-ph-settings-panel'))settingsPanel.open=true;target?.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});setActiveDashboardSection(id);}));
    if('IntersectionObserver' in window&&dashboardLinks.length){
      const sectionObserver=new IntersectionObserver(entries=>{const visible=entries.filter(entry=>entry.isIntersecting).sort((a,b)=>b.intersectionRatio-a.intersectionRatio)[0];if(visible)setActiveDashboardSection(visible.target.id);},{rootMargin:'-18% 0px -65% 0px',threshold:[0,.15,.35,.6]});
      dashboardLinks.forEach(link=>{const section=document.getElementById(link.dataset.scrollTarget);if(section)sectionObserver.observe(section);});
    }

    // Account UI talks only to the isolated Mijn Leonida staging API.
    const authStatus = document.getElementById('sb-ph-auth-status');
    const authForm = document.getElementById('sb-ph-auth-form');
    const authMessage = document.getElementById('sb-ph-auth-message');
    const signedIn = document.getElementById('sb-ph-auth-signed-in');
    const authUser = document.getElementById('sb-ph-auth-user');
    const accountTag = document.getElementById('sb-ph-account-tag');
    let csrfToken = '';
    let isAccountAuthenticated = false;
    const apiRequest = async (path, body, method='POST') => {
      const response = await sbFetch('/api/v1/' + path, {
        method, credentials: 'same-origin',
        headers: { 'Content-Type':'application/json', 'X-CSRF-Token':csrfToken },
        body: method === 'GET' ? undefined : JSON.stringify(body || {})
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok) {
        const error = new Error(result.error?.message || 'Er ging iets mis. Probeer het opnieuw.');
        error.code = result.error?.code || 'REQUEST_FAILED';
        error.status = response.status;
        throw error;
      }
      return result.data || {};
    };
    const applyServerProgression = (snapshot) => {
      if (!snapshot || !Number.isFinite(Number(snapshot.totalXp))) return;
      const previous = window.__sbPlayerProgressionSnapshot || null;
      const totalXp = Math.max(0, Math.min(Number(snapshot.totalXp), LEVEL_XP_TOTALS[49]));
      const level = Math.max(1, Math.min(50, Number(snapshot.level) || 1));
      const index = level - 1;
      const rank = String(snapshot.rank || LEVEL_RANKS[index]);
      const currentLevelXp = totalXp - LEVEL_XP_TOTALS[index];
      const nextLevelXp = level < 50 ? LEVEL_XP_TOTALS[index + 1] - LEVEL_XP_TOTALS[index] : 0;
      const percent = level < 50 ? Math.max(0, Math.min(100, Number(snapshot.progressPercent) || 0)) : 100;
      const heroNext = progressHeroModel(totalXp, level, rank);
      const heroSet = (id, text) => { const node = document.getElementById(id); if (node) node.textContent = text; };
      heroSet('sb-ph-prog-level', String(heroNext.level));
      heroSet('sb-ph-prog-rank', heroNext.rank + '.');
      heroSet('sb-ph-prog-next', heroNext.nextText);
      heroSet('sb-ph-prog-xp', heroNext.xpText);
      heroSet('sb-ph-prog-bartext', heroNext.barText);
      heroSet('sb-ph-prog-stars-count', heroNext.starsText);
      heroSet('sb-ph-prog-elite-copy', heroNext.eliteCopy);
      const heroArc = document.getElementById('sb-ph-prog-arc');
      if (heroArc) heroArc.setAttribute('stroke-dasharray', heroNext.arc + ' ' + ARC_LENGTH.toFixed(1));
      const heroFill = document.getElementById('sb-ph-prog-fill');
      if (heroFill) { heroFill.style.width = heroNext.pct + '%'; heroFill.parentElement?.setAttribute('aria-valuenow', String(heroNext.pct)); }
      const heroStars = document.getElementById('sb-ph-prog-stars');
      if (heroStars) heroStars.innerHTML = progressStarsHTML(heroNext.stars);
      // Profile summary follows the same server-confirmed model.
      const psLevel = document.querySelector('#sb-ph-psummary .sb-ph-psummary-level b'); if (psLevel) psLevel.textContent = String(heroNext.level);
      heroSet('sb-ph-psummary-title', heroNext.rank);
      const psCopy = document.querySelector('#sb-ph-psummary .sb-ph-psummary-head p'); if (psCopy) psCopy.textContent = heroNext.starsText;
      const psStars = document.querySelector('#sb-ph-psummary .sb-ph-psummary-stars'); if (psStars) psStars.innerHTML = progressStarsHTML(heroNext.stars);
      const psXp = document.querySelector('#sb-ph-psummary .sb-ph-psummary-xp b'); if (psXp) psXp.textContent = Number(totalXp).toLocaleString('nl-NL');
      const psRewards = document.querySelector('#sb-ph-psummary .sb-ph-psummary-rewards div');
      if (psRewards) psRewards.innerHTML = progressionRewards.filter(item => item.level <= level).map(item => '<span>' + esc(item.title) + '</span>').join('') || '<span class="is-empty">Je eerste beloning krijg je bij level 1</span>';
      const psRewardsLabel = document.querySelector('#sb-ph-psummary .sb-ph-psummary-rewards small'); if (psRewardsLabel) psRewardsLabel.textContent = 'VRIJGESPEELD (' + progressionRewards.filter(item => item.level <= level).length + ' van ' + progressionRewards.length + ')';
      const levelNumber = document.querySelector('.sb-ph-level-top > span > strong');
      const rankNode = document.querySelector('.sb-ph-rank-label');
      const xpNode = document.querySelector('.sb-ph-xp');
      const mapXpNode = document.querySelector('.sb-ph-map-player-level > strong');
      const bar = document.querySelector('.sb-ph-progress > span');
      const bottom = document.querySelectorAll('.sb-ph-level-bottom small');
      const nextLevelText = level < 50 ? currentLevelXp.toLocaleString('nl-NL') + ' / ' + nextLevelXp.toLocaleString('nl-NL') + ' XP naar level ' + (level + 1) : 'Maximale rang bereikt';
      const commandLevel=document.getElementById('sb-ph-command-level');
      const commandRank=document.getElementById('sb-ph-command-rank');
      const commandXp=document.getElementById('sb-ph-command-xp');
      const commandFill=document.getElementById('sb-ph-command-xp-fill');
      const commandTrack=commandFill?.parentElement;
      const commandNext=document.getElementById('sb-ph-command-next');
      const commandPercent=document.getElementById('sb-ph-command-percent');
      if(commandLevel)commandLevel.textContent=String(level);
      if(commandRank)commandRank.textContent=rank;
      if(commandXp)commandXp.textContent=totalXp.toLocaleString('nl-NL')+' XP';
      if(commandFill)commandFill.style.width=percent+'%';
      if(commandTrack)commandTrack.setAttribute('aria-valuenow',String(percent));
      if(commandNext)commandNext.textContent=nextLevelText;
      if(commandPercent)commandPercent.textContent=percent+'%';
      if (levelNumber) levelNumber.textContent = String(level);
      if (rankNode) rankNode.textContent = rank;
      if (xpNode) xpNode.textContent = totalXp.toLocaleString('nl-NL') + ' XP';
      // The map/player summary is a second rendering of the same account total.
      // Keep it synchronized with the authoritative server snapshot as well.
      if (mapXpNode) {
        const amount = mapXpNode.firstChild;
        if (amount) amount.nodeValue = totalXp.toLocaleString('nl-NL') + ' ';
        else mapXpNode.textContent = totalXp.toLocaleString('nl-NL') + ' XP';
      }
      const mapNext = document.querySelector('.sb-ph-map-player-next');
      const mapBar = document.querySelector('.sb-ph-map-player-progress > span');
      if (mapNext) mapNext.textContent = nextLevelText;
      if (mapBar) mapBar.style.width = percent + '%';
      if (bar) bar.style.width = percent + '%';
      if (bottom[0]) bottom[0].textContent = nextLevelText;
      if (bottom[1]) bottom[1].textContent = percent + '%';
      const meta = document.querySelectorAll('.sb-ph-progression-meta strong');
      if (meta[0]) meta[0].textContent = rank;
      const nextReward = progressionRewards.find(item => item.level > level) || null;
      if (meta[1]) meta[1].textContent = nextReward ? nextReward.title : 'Leonida Legend';
      const tTitle = document.getElementById('sb-ph-teaser-title'), tLabel = document.getElementById('sb-ph-teaser-label');
      if (tTitle) tTitle.textContent = nextReward ? nextReward.title : 'Leonida Legend';
      if (tLabel) tLabel.textContent = nextReward ? 'VOLGENDE BELONING · LEVEL ' + nextReward.level : 'ALLE BELONINGEN VRIJGESPEELD';
      const metaLabel = document.querySelector('.sb-ph-progression-next > span');
      if (metaLabel) metaLabel.textContent = nextReward ? 'VOLGENDE BELONING · LEVEL ' + nextReward.level : 'ALLE BELONINGEN VRIJGESPEELD';
      const rewardCount = document.querySelector('.sb-ph-rewards-count');
      const unlockedCount = progressionRewards.filter(item => item.level <= level).length;
      if (rewardCount) rewardCount.textContent = unlockedCount + ' / ' + progressionRewards.length + ' vrijgespeeld';
      document.querySelectorAll('.sb-ph-reward-card[data-reward-level]').forEach(card => {
        const unlocked = Number(card.dataset.rewardLevel) <= level;
        card.classList.toggle('is-unlocked', unlocked);
        card.classList.toggle('is-locked', !unlocked);
        const status = card.querySelector('.sb-ph-reward-card-status');
        if (status) status.textContent = unlocked ? 'VRIJGESPEELD' : 'LEVEL ' + card.dataset.rewardLevel;
      });
      const nextPanel = document.querySelector('.sb-ph-next-reward');
      if (nextPanel) {
        nextPanel.classList.toggle('is-complete', !nextReward);
        const small = nextPanel.querySelector('small');
        const strong = nextPanel.querySelector('strong');
        const detail = nextPanel.querySelector(':scope > div > span');
        if (small) small.textContent = nextReward ? 'EERSTVOLGENDE BELONING · LEVEL ' + nextReward.level : 'MAXIMALE RANG';
        if (strong) strong.textContent = nextReward ? nextReward.title : 'Leonida Legend';
        if (detail) detail.textContent = nextReward ? nextReward.detail + ' · Nog ' + Math.max(0, LEVEL_XP_TOTALS[nextReward.level - 1] - totalXp).toLocaleString('nl-NL') + ' XP' : 'Je hebt alle huidige levelbeloningen bereikt.';
      }
      const note = document.querySelector('.sb-ph-rewards-note');
      if (note) note.textContent = 'Je XP, streak en level worden door de SocialBoost-accountservice bijgehouden. Je voortgang wordt niet bepaald door een lokaal aangepast XP-totaal.';
      const streakChip = document.getElementById('sb-ph-streak-chip');
      if (streakChip) { const days = Math.max(0, Number(snapshot.streakDays) || 0); streakChip.textContent = days ? days + (days === 1 ? ' dag' : ' dagen') : 'Nog niet gestart'; }
      const streak = document.querySelector('.sb-ph-progression-streak');
      if (streak) streak.textContent = Math.max(0, Number(snapshot.streakDays) || 0) + ' dagen';
      const history = document.getElementById('sb-ph-xp-history-list');
      if (history) {
        const labels = {
          discovery:'Locatie ontdekt', collectible:'Collectible gevonden', guide_step:'Gidsstap voltooid',
          trophy:'Trophy behaald', challenge:'Challenge voltooid', daily_login:'Dagelijkse login',
          daily_mission_reward:'Dagelijkse missie voltooid', weekly_mission_reward:'Wekelijkse missie voltooid',
          daily_completion_bonus:'Dagelijkse missies voltooid', weekly_completion_bonus:'Wekelijkse missies voltooid',
          onboarding_complete:'Startbonus geclaimd'
        };
        const events = Array.isArray(snapshot.recentEvents) ? snapshot.recentEvents : [];
        history.innerHTML = events.length ? events.map(event => {
          const label = event.event_type === 'discovery' && event.entity_type === 'scoped_map_discovery' ? 'Kaartlocatie ontdekt' : (labels[event.event_type] || 'SocialBoost-activiteit');
          const date = new Date(String(event.created_at || '').replace(' ','T') + 'Z');
          const when = Number.isNaN(date.getTime()) ? '' : date.toLocaleString('nl-NL',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
          return '<div class="sb-ph-xp-history-row"><span class="sb-ph-xp-history-mark">' + icon('sparkle') + '</span><span class="sb-ph-xp-history-copy"><strong>' + esc(label) + '</strong><small>' + esc(when) + '</small></span><b>+' + Math.max(0,Number(event.xp_awarded)||0) + ' XP</b></div>';
        }).join('') : '<p class="sb-ph-xp-history-empty">Nog geen XP verdiend. Rond een missie af of synchroniseer je eerste activiteit.</p>';
      }
      const recent = document.getElementById('sb-ph-recent-list');
      if (recent && history) recent.innerHTML = [...history.querySelectorAll('.sb-ph-xp-history-row')].slice(0, 3).map(row => row.outerHTML).join('') || history.innerHTML;
      window.__sbPlayerProgressionSnapshot = { totalXp, level };
      if (previous && totalXp > previous.totalXp) {
        const toast = document.getElementById('sb-ph-xp-toast');
        if (toast) {
          const gained = totalXp - previous.totalXp;
          toast.textContent = level > previous.level ? 'Nieuw level: ' + level + ' · ' + rank + ' · +' + gained + ' XP' : '+' + gained + ' XP verdiend · je voortgang is bijgewerkt';
          toast.hidden = false;
          toast.classList.add('is-visible');
          window.setTimeout(() => { toast.classList.remove('is-visible'); toast.hidden = true; }, 6000);
        }
        if (level > previous.level && bar) {
          bar.classList.add('is-level-up');
          window.setTimeout(() => bar.classList.remove('is-level-up'), 1400);
        }
      }
    };
    const updateBestNextStep = () => {
      const host=document.getElementById('sb-ph-daily-missions');
      const mission=host?.querySelector('.sb-ph-mission-card:not(.is-complete) a.sb-ph-mission-action, .sb-ph-mission-card:not(.is-complete) a[href], .sb-ph-mission-card.is-complete [data-claim-mission]');
      const cta=document.getElementById('sb-ph-next-step-cta');
      const copy=document.getElementById('sb-ph-next-step-copy');
      const title=document.getElementById('sb-ph-next-step-title');
      if(!cta||!copy)return;
      if(mission){
        if(title)title.textContent='Je missie staat klaar';
        if(mission.matches('[data-claim-mission]')){cta.href='#player-missions';cta.textContent='Claim je XP →';copy.textContent='Je hebt een missie afgerond. Haal je XP-beloning op.';}
        else{cta.href=mission.getAttribute('href')||'#player-missions';cta.textContent='Start je missie →';copy.textContent='Voltooi deze opdracht en verdien extra SocialBoost-XP.';}
        return;
      }
      if(Number(counts.discoveries)===0){
        if(title)title.textContent='Begin met één ontdekking';
        cta.href='#/map';cta.textContent='Open de Leonida-kaart →';copy.textContent='Kies een plek op de kaart en registreer je eerste ontdekking. Dat is de makkelijkste start.';
      }else if(Number(counts.guideSteps)===0){
        if(title)title.textContent='Probeer daarna een gids';
        cta.href='#/socialboost-intel?mission=guide_step';cta.textContent='Open SocialBoost Intel →';copy.textContent='Je hebt al iets ontdekt. Volg nu een gids en vink je eerste stap af.';
      }else if(Number(counts.collectibles)<Number(totalCollectibles)){
        if(title)title.textContent='Ga op zoek naar collectibles';
        cta.href='#/tracker';cta.textContent='Open de collectibletracker →';copy.textContent='Houd bij welke verzamelobjecten je al hebt gevonden en wat je nog zoekt.';
      }else{
        if(title)title.textContent='Ontdek nog meer van Leonida';
        cta.href='#/wiki';cta.textContent='Bekijk de database →';copy.textContent='Kies een nieuwe categorie en breid je persoonlijke ontdekkingstocht uit.';
      }
    };
    updateBestNextStep();
    const renderMissionGroup = (targetId, period) => {
      const target = document.getElementById(targetId);
      if (!target) return;
      const missions = Array.isArray(period?.missions) ? period.missions : [];
      const routes = { discovery:'#/map?mission=discovery', guide_step:'#/socialboost-intel?mission=guide_step', collectible:'#/tracker?mission=collectible', challenge:'#/challenges?mission=challenge' };
      if (!missions.length) {
        target.innerHTML = '<p class="sb-ph-mission-empty">Er zijn op dit moment geen opdrachten beschikbaar.</p>';
        return;
      }
      target.innerHTML = missions.map(mission => {
        const progress = Math.max(0, Math.min(Number(mission.progress) || 0, Number(mission.target) || 1));
        const targetCount = Math.max(1, Number(mission.target) || 1);
        const percent = Math.round(progress / targetCount * 100);
        const claimed = Boolean(mission.claimed);
        const completed = Boolean(mission.completed);
        const action = claimed
          ? '<span class="sb-ph-mission-claimed">BELONING GECLAIMD ✓</span>'
          : completed
            ? '<button type="button" class="sb-ph-mission-claim" data-claim-mission="' + esc(mission.id) + '" data-period-key="' + esc(mission.periodKey) + '">Claim +' + Number(mission.rewardXp) + ' XP</button>'
            : '<a class="sb-ph-mission-action" href="' + routes[mission.type] + '">Start missie <span>↗</span></a>';
        return '<article class="sb-ph-mission-card ' + (completed ? 'is-complete' : '') + '">' +
          '<div class="sb-ph-mission-card-top"><span class="sb-ph-mission-symbol">' + icon(mission.type === 'discovery' ? 'compass' : mission.type === 'guide_step' ? 'book' : mission.type === 'collectible' ? 'gem' : 'target') + '</span><span class="sb-ph-mission-xp">+' + Number(mission.rewardXp) + ' XP</span></div>' +
          '<strong>' + esc(mission.title) + '</strong><p>' + esc(mission.description) + '</p>' +
          '<div class="sb-ph-mission-meter" role="progressbar" aria-label="Missievoortgang ' + esc(mission.title) + '" aria-valuemin="0" aria-valuemax="' + targetCount + '" aria-valuenow="' + progress + '"><span style="width:' + percent + '%"></span></div>' +
          '<div class="sb-ph-mission-card-bottom"><small>' + progress + ' / ' + targetCount + ' voltooid</small>' + action + '</div></article>';
      }).join('');
      if(period === window.__sbDailyMissionPeriod) updateBestNextStep();
      target.querySelectorAll('[data-claim-mission]').forEach(button => button.addEventListener('click', async () => {
        const rewardAmount = Number(button.textContent.match(/\d+/)?.[0] || 0);
        button.disabled = true;
        button.textContent = 'Beloning ophalen…';
        try {
          const result = await apiRequest('progression/mission-claim', { missionId:button.dataset.claimMission, periodKey:button.dataset.periodKey });
          if (result.progression) applyServerProgression(result.progression);
          if (result.daily) { window.__sbDailyMissionPeriod=result.daily; renderMissionGroup('sb-ph-daily-missions', result.daily); }
          const toast=document.getElementById('sb-ph-xp-toast');if(toast){toast.textContent='Dagmissie geclaimd · +'+Number(result.rewardXp||rewardAmount||0)+' XP · missievoortgang bijgewerkt';toast.hidden=false;toast.classList.add('is-visible');window.setTimeout(()=>{toast.classList.remove('is-visible');toast.hidden=true;},6000);}
          if (result.weekly) renderMissionGroup('sb-ph-weekly-missions', result.weekly);
          const footnote = document.getElementById('sb-ph-mission-footnote');
          if (footnote) footnote.textContent = result.claimed ? 'Beloning toegevoegd aan je XP-totaal.' : (result.message || 'Deze beloning was al geclaimd.');
        } catch (error) {
          button.disabled = false;
          button.textContent = 'Probeer opnieuw';
          const footnote = document.getElementById('sb-ph-mission-footnote');
          if (footnote) footnote.textContent = error.message;
        }
      }));
    };
    const loadCloudMissions = async () => {
      let data;
      try { data = await apiRequest('progression/missions', null, 'GET'); }
      catch (error) {
        ['sb-ph-daily-missions', 'sb-ph-weekly-missions'].forEach(id => {
          const host = document.getElementById(id); if (!host) return;
          host.innerHTML = '<p class="sb-ph-mission-empty">Je missies laden nu niet. <button type="button" class="sb-ph-retry-missions">Probeer opnieuw</button></p>';
          host.querySelector('.sb-ph-retry-missions').addEventListener('click', () => { loadCloudMissions().catch(() => {}); });
        });
        throw error;
      }
      window.__sbDailyMissionPeriod=data.daily;
      renderMissionGroup('sb-ph-daily-missions', data.daily);
      renderMissionGroup('sb-ph-weekly-missions', data.weekly);
      updateBestNextStep();
      const footnote = document.getElementById('sb-ph-mission-footnote');
      if (footnote) footnote.textContent = 'Missies worden gecontroleerd op basis van je opgeslagen SocialBoost-activiteiten. Synchroniseer je voortgang om nieuwe opdrachten bij te werken.';
      return data;
    };
    const loadMapDiscoverySummary = async () => {
      const note = document.getElementById('sb-ph-map-progress-note');
      if (!isAccountAuthenticated) {
        if (note) note.textContent = 'Log in om je kaartontdekkingen te synchroniseren.';
        return null;
      }
      try {
        const data = await apiRequest('progress', null, 'GET');
        const scoped = data.progress?.['discovered-scoped'] || {};
        const scopes = [
          { key:'story_mode', prefix:'story', total:'sb-ph-map-story-total' },
          { key:'gta_online', prefix:'online', total:'sb-ph-map-online-total' }
        ];
        for (const scope of scopes) {
          const characterIds = ['jason','lucia','shared'].map(character => {
            const ids = Array.isArray(scoped?.[scope.key]?.[character]) ? scoped[scope.key][character] : [];
            const unique = [...new Set(ids.filter(id => typeof id === 'string' && id.length > 0))];
            const node = document.getElementById('sb-ph-map-' + scope.prefix + '-' + character);
            if (node) node.textContent = unique.length.toLocaleString('nl-NL');
            return unique;
          });
          const all = new Set(characterIds.flat());
          const total = document.getElementById(scope.total);
          if (total) total.textContent = all.size.toLocaleString('nl-NL') + ' unieke locaties';
        }
        if (note) note.textContent = 'Je kaartvoortgang is bijgewerkt · laatst gesynchroniseerd met je account.';
        const activeCharacter=window.__sbPlayerActiveCharacter||'jason';
        const activeCount=document.getElementById('sb-ph-map-story-'+activeCharacter)?.textContent||'—';
        const activeSummary=document.getElementById('sb-ph-character-active-count');
        if(activeSummary)activeSummary.textContent=activeCount+' ontdekkingen voor '+(activeCharacter==='shared'?'Shared':activeCharacter[0].toUpperCase()+activeCharacter.slice(1));
        return scoped;
      } catch (error) {
        if (note) note.textContent = 'Kaartvoortgang kon niet worden geladen: ' + error.message;
        return null;
      }
    };
    const loadCloudProgression = async () => {
      await apiRequest('progression/daily-login', {});
      const snapshot = await apiRequest('progression', null, 'GET');
      applyServerProgression(snapshot);
      try { await loadCloudMissions(); } catch { /* mission routes require the progression migration */ }
      try {
        const onboarding = await apiRequest('progression/onboarding-complete', {});
        if (onboarding.progression) applyServerProgression(onboarding.progression);
        const onboardingNote = document.querySelector('.sb-ph-onboarding-bonus');
        if (onboardingNote && onboarding.claimed) onboardingNote.textContent = 'STARTBONUS +25 XP VERDIEND';
      } catch { /* onboarding bonus remains available until all three verified steps are saved */ }
      return snapshot;
    };
    const applyProfileToPage = (profile) => {
      if (!profile || typeof profile !== 'object') return;
      const gamertag = String(profile.gamertag || '').trim().slice(0,24);
      // A newly created server profile is intentionally blank; never let it overwrite
      // an existing device profile before the player explicitly saves/imports it.
      if (!gamertag) return;
      const bio = String(profile.bio || '').trim().slice(0,100);
      const avatar = AVATARS.includes(profile.avatar) ? profile.avatar : '🎮';
      if (gamertag) {
        const field = document.querySelector('#sb-ph-profile-form [name="gamertag"]');
        if (field) field.value = gamertag;
        const heading = document.querySelector('.sb-ph-player-name');
        if (heading) heading.textContent = gamertag;
        const cardTitle = document.querySelector('.sb-ph-profile-copy h3');
        if (cardTitle) cardTitle.textContent = gamertag;
      }
      const bioField = document.querySelector('#sb-ph-profile-form [name="bio"]');
      if (bioField && profile.bio !== null && profile.bio !== undefined) bioField.value = bio;
      const bioText = document.querySelector('.sb-ph-profile-copy p');
      if (bioText && profile.bio !== null && profile.bio !== undefined) bioText.textContent = bio;
      const avatarField = document.querySelector('#sb-ph-profile-form [name="avatar"]');
      if (avatarField) avatarField.value = avatar;
      document.querySelectorAll('.sb-ph-hero-row .sb-ph-avatar, .sb-ph-profile-main .sb-ph-avatar').forEach(node => { node.textContent = avatar; });
      document.querySelectorAll('.sb-ph-avatar-option').forEach(button => {
        const selected = button.dataset.avatar === avatar;
        button.classList.toggle('is-selected', selected);
        button.setAttribute('aria-pressed', selected ? 'true' : 'false');
      });
      if (gamertag) saveProfile({ gamertag, avatar, bio });
      else if (profile.bio !== null && profile.bio !== undefined) {
        const local = readProfile();
        saveProfile({ gamertag:local.gamertag || 'Leonida Player', avatar, bio });
      }
      updateOnboarding();
    };
    const loadAccountProfile = async () => {
      const data = await apiRequest('profile', null, 'GET');
      if (data.profile) applyProfileToPage(data.profile);
      return data.profile || null;
    };

    const setupGoogleSignIn = (clientId) => {
      const wrap = document.getElementById('sb-ph-google-wrap');
      const target = document.getElementById('sb-ph-google-button');
      if (!wrap || !target || !clientId) return;
      const render = () => {
        // The GIS script can finish loading after the session check. Never expose
        // the sign-in button again when this visitor already has an active session.
        if (isAccountAuthenticated) { wrap.hidden = true; return; }
        if (!window.google?.accounts?.id || target.dataset.ready === 'true') return;
        window.google.accounts.id.initialize({
          client_id: clientId,
          auto_select: false,
          callback: async (response) => {
            if (!response?.credential) { authMessage.textContent = 'Inloggen met Google is geannuleerd. Probeer het opnieuw.'; return; }
            const button = wrap.querySelector('iframe') || target;
            wrap.setAttribute('aria-busy', 'true');
            try {
              const data = await apiRequest('google-login', { credential: response.credential });
              isAccountAuthenticated = true;
              refreshCommunityPanel();
              authStatus.textContent = 'Je bent ingelogd met Google. Mijn Leonida is gekoppeld.';
              authUser.textContent = data.user?.email || 'Je Google-account';
              signedIn.hidden = false;
              authForm.hidden = true;
              wrap.hidden = true;
              if (accountTag) { accountTag.textContent = 'VERBONDEN'; accountTag.classList.add('is-connected'); }
              if (syncPanel) syncPanel.hidden = false;
              if (accountTools) accountTools.hidden = false;
              loadOwnerUsers();
              updateOnboarding();
              try { await loadAccountProfile(); } catch { /* sign-in remains successful if profile loading is temporarily unavailable */ }
              try { await loadCloudProgression(); } catch { /* progression schema may not be deployed yet; local view remains available */ }
          try { await loadMapDiscoverySummary(); } catch { /* map discovery summary is non-blocking */ }
            } catch (error) {
              authMessage.textContent = 'Inloggen met Google is niet gelukt. ' + error.message + (error.code ? ' [' + error.code + ']' : '');
              authMessage.classList.add('is-error');
            } finally { wrap.removeAttribute('aria-busy'); }
          }
        });
        wrap.hidden = false;
        const width = Math.max(200, Math.min(400, Math.floor(wrap.clientWidth || 360)));
        // Use the inner content width so the native Google button never clips on narrow screens.
        window.google.accounts.id.renderButton(target, {
          type: 'standard', theme: 'outline', size: 'large',
          text: 'continue_with', shape: 'rectangular',
          logo_alignment: 'left', width, locale: 'nl'
        });
        target.dataset.ready = 'true';
        wrap.hidden = false;
      };
      if (window.google?.accounts?.id) { render(); return; }
      let script = document.getElementById('sb-google-identity-script');
      if (!script) {
        script = document.createElement('script');
        script.id = 'sb-google-identity-script';
        script.src = 'https://accounts.google.com/gsi/client';
        script.async = true;
        script.defer = true;
        script.onload = render;
        script.onerror = () => { authMessage.textContent = 'Inloggen met Google kon niet worden geladen. Je kunt ook met e-mail en wachtwoord inloggen.'; };
        document.head.appendChild(script);
      } else {
        script.addEventListener('load', render, { once:true });
      }
    };

    const loadAccountState = async () => {
      try {
        const response = await sbFetch('/api/v1/session', { credentials:'same-origin', cache:'no-store' });
        const result = await response.json();
        if (!response.ok || !result.ok) throw new Error('De accountservice is niet beschikbaar.');
        csrfToken = result.data?.csrfToken || '';
        setupGoogleSignIn(result.data?.googleClientId || '590724305432-095o1g565fmp7311b6a8tp0bsni6ul0o.apps.googleusercontent.com');
        if (result.data?.authenticated) {
          isAccountAuthenticated = true;
          authStatus.textContent = 'Je account is gekoppeld. Je Mijn Leonida-profiel staat klaar.';
          authUser.textContent = result.data.user?.email || 'Je account';
          { const se=document.getElementById('sb-ph-session-email'); if(se) se.textContent=result.data.user?.email||'je account';
            const ss=document.getElementById('sb-ph-session'); if(ss) ss.hidden=false;
            const gb=document.getElementById('sb-ph-guest-banner'); if(gb) gb.hidden=true;
            const ru=document.getElementById('sb-ph-reference-user'); if(ru) ru.textContent='Ingelogd'; }
          signedIn.hidden = false;
          authForm.hidden = true;
          const googleWrap = document.getElementById('sb-ph-google-wrap'); if (googleWrap) googleWrap.hidden = true;
          if (accountTag) { accountTag.textContent = 'VERBONDEN'; accountTag.classList.add('is-connected'); }
          if (syncPanel) syncPanel.hidden = false;
          if (accountTools) accountTools.hidden = false;
          loadOwnerUsers();
          updateOnboarding();
          try { await loadCloudProgression(); } catch { /* progression schema may not be deployed yet; local view remains available */ }
          try { await loadAccountProfile(); }
          catch { const cloudStatus = document.getElementById('sb-ph-cloud-status'); if (cloudStatus) cloudStatus.textContent = 'Je account is gekoppeld, maar je profielgegevens konden nu niet worden geladen.'; }
        } else {
          isAccountAuthenticated = false;
          authStatus.textContent = 'Log in of maak gratis een account om je XP-missies te spelen en je voortgang op al je apparaten te bewaren.';
        }
      } catch {
        isAccountAuthenticated = false;
        // Keep account controls usable when the API/session check is temporarily unavailable.
        // Google Identity can still render; the API will report a clear error if sign-in cannot complete.
        setupGoogleSignIn('590724305432-095o1g565fmp7311b6a8tp0bsni6ul0o.apps.googleusercontent.com');
        authForm.hidden = false;
        authStatus.textContent = 'De accountservice reageert momenteel niet. Je kunt het formulier blijven gebruiken; aanmelden lukt zodra de verbinding is hersteld.';
        authMessage.textContent = 'Verbinding met de accountservice mislukt. Probeer het later opnieuw of controleer de serverconfiguratie.';
        authMessage.classList.add('is-error');
      }
    };
    let authMode = 'login';
    const registerSuccess = document.getElementById('sb-ph-register-success');
    const verifySuccess = document.getElementById('sb-ph-verify-success');
    const authBack = document.getElementById('sb-ph-auth-back');
    const setAuthMode = (mode) => {
      authMode = mode;
      const registering = mode === 'register';
      const submit = document.getElementById('sb-ph-login');
      const password = authForm.elements.password;
      submit.innerHTML = registering ? 'Gratis account aanmaken <span>→</span>' : 'Inloggen op Mijn Leonida <span>→</span>';
      authForm.querySelector('.sb-ph-auth-fields').hidden = false;
      submit.hidden = false;
      authForm.querySelector('.sb-ph-auth-links').hidden = false;
      password.autocomplete = registering ? 'new-password' : 'current-password';
      document.getElementById('sb-ph-register').hidden = registering;
      authBack.hidden = !registering;
      document.getElementById('sb-ph-forgot').hidden = registering;
      authMessage.classList.remove('is-error','is-success');
      authMessage.textContent = registering
        ? 'Maak gratis je account aan. Je hebt alleen je e-mailadres en een wachtwoord van minimaal 12 tekens nodig. Je ontvangt daarna een bevestigingsmail.'
        : 'Met je account bewaar je je XP en voortgang op al je apparaten. Je kunt Mijn Leonida ook zonder account blijven gebruiken.';
      if (registerSuccess) registerSuccess.hidden = true;
      if (verifySuccess) verifySuccess.hidden = true;
    };
    // Feedback must sit right next to the button: in the modal the old message line was below the fold.
    (() => { const btn = document.getElementById('sb-ph-login'); if (btn && authMessage && btn.parentNode) { authMessage.classList.add('sb-ph-auth-inline'); authMessage.setAttribute('role', 'alert'); btn.parentNode.insertBefore(authMessage, btn); } })();
    const AUTH_ERRORS = {
      LOGIN_FAILED: 'Dit e-mailadres of wachtwoord klopt niet. Heb je nog geen account? Kies hieronder Gratis account aanmaken. Wachtwoord kwijt? Gebruik Wachtwoord vergeten.',
      LOGIN_RATE_LIMITED: 'Te veel inlogpogingen. Wacht even en probeer het over 15 minuten opnieuw.',
      CSRF_REJECTED: 'De beveiligingssleutel is verlopen. Ververs de pagina en probeer opnieuw.',
      REGISTRATION_RATE_LIMITED: 'Te veel registraties. Wacht 15 minuten en probeer het opnieuw.'
    };
    const showAuthMessage = (text, kind) => {
      authMessage.textContent = text;
      authMessage.classList.remove('is-error', 'is-success');
      if (kind) authMessage.classList.add(kind);
      try { authMessage.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch { /* older browsers */ }
    };
    document.getElementById('sb-ph-register')?.addEventListener('click', () => setAuthMode('register'));
    authBack?.addEventListener('click', () => setAuthMode('login'));
    authForm?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const button = document.getElementById('sb-ph-login');
      const email = String(authForm.elements.email.value || '').trim();
      const password = String(authForm.elements.password.value || '');
      button.disabled = true;
      const idleLabel = button.innerHTML;
      button.textContent = authMode === 'register' ? 'Account wordt gemaakt…' : 'Bezig met inloggen…';
      authMessage.classList.remove('is-error','is-success');
      try {
        if (authMode === 'register') {
          if (!email || !authForm.elements.email.validity.valid || password.length < 12) {
            throw Object.assign(new Error('Vul een geldig e-mailadres en een wachtwoord van minimaal 12 tekens in.'), {code:'INVALID_REGISTRATION'});
          }
          authMessage.textContent = 'Je account wordt veilig aangemaakt…';
          const data = await apiRequest('register', { email, password, website:String(authForm.elements.website?.value || '') });
          authForm.elements.password.value = '';
          authForm.hidden = false;
          authForm.querySelector('.sb-ph-auth-fields').hidden = true;
          button.hidden = true;
          authForm.querySelector('.sb-ph-auth-links').hidden = true;
          if (registerSuccess) registerSuccess.hidden = false;
          authMessage.classList.add('is-success');
          authMessage.textContent = data.message || 'Bevestigingsmail verstuurd. Controleer je inbox.';
          return;
        }
        showAuthMessage('Bezig met inloggen…');
        const data = await apiRequest('login', { email, password });
        window.__sbJustLoggedIn = true;
        authStatus.textContent = 'Je bent ingelogd.';
        updateOnboarding();
        try { await loadCloudProgression(); } catch { /* progression schema may not be deployed yet; local view remains available */ }
        authUser.textContent = data.user?.email || 'Je account';
        { const se = document.getElementById('sb-ph-session-email'); if (se) se.textContent = data.user?.email || 'je account';
          const ss = document.getElementById('sb-ph-session'); if (ss) ss.hidden = false;
          const gb = document.getElementById('sb-ph-guest-banner'); if (gb) gb.hidden = true; }
        signedIn.hidden = false;
        authForm.hidden = true;
        const googleWrap = document.getElementById('sb-ph-google-wrap'); if (googleWrap) googleWrap.hidden = true;
        if (accountTag) { accountTag.textContent = 'VERBONDEN'; accountTag.classList.add('is-connected'); }
        if (syncPanel) syncPanel.hidden = false;
        if (accountTools) accountTools.hidden = false;
        isAccountAuthenticated = true;
        loadOwnerUsers();
        refreshCommunityPanel();
        try { await loadAccountProfile(); } catch { /* profile loading can be retried */ }
        try { await loadMapDiscoverySummary(); } catch { /* map discovery summary is non-blocking */ }
        try { closeAuthDialog(); } catch { /* dialog may already be closed */ }
        try { document.querySelector('.sb-ph-tabs [data-screen-go="today"]')?.click(); } catch { /* tabs optional */ }
        window.setTimeout(() => window.sbPhSyncAcct && window.sbPhSyncAcct(true), 50);
      } catch (error) {
        const friendly = AUTH_ERRORS[error.code] || (error.status ? error.message : 'Geen verbinding met de server. Controleer je internet en probeer het opnieuw.');
        showAuthMessage(friendly + (error.code && error.code !== 'INVALID_REGISTRATION' && !AUTH_ERRORS[error.code] ? ' [' + error.code + ']' : ''), 'is-error');
      } finally { button.disabled = false; button.innerHTML = idleLabel; }
    });
    document.getElementById('sb-ph-resend-verification')?.addEventListener('click', async event => {
      const button=event.currentTarget; const message=document.getElementById('sb-ph-resend-message');
      button.disabled=true; message.textContent='Nieuwe bevestigingsmail aanvragen…';
      try {
        const result=await apiRequest('resend-verification',{email:authForm.elements.email.value.trim()});
        message.textContent=result.message || 'Als er nog een account wacht op bevestiging, is een nieuwe mail verstuurd.';
      } catch(error) {
        message.textContent = String(error.code || '').startsWith('MAIL_')
          ? 'De bevestigingsmail kan op dit moment niet worden verstuurd. Probeer het later opnieuw.'
          : error.message;
        message.classList.toggle('is-error', true);
      }
      finally { button.disabled=false; }
    });
    const resetForm = document.getElementById('sb-ph-reset-form');
    const resetTitle = document.getElementById('sb-ph-reset-title');
    const resetMessage = document.getElementById('sb-ph-reset-message');
    const showResetForm = (mode) => {
      authForm.hidden = true;
      resetForm.hidden = false;
      resetForm.dataset.mode = mode;
      const isToken = mode === 'token';
      resetTitle.textContent = isToken ? 'Kies een nieuw wachtwoord' : 'Wachtwoordherstel aanvragen';
      resetForm.querySelector('label:first-of-type').hidden = isToken;
      resetForm.querySelector('.sb-ph-reset-new-password').hidden = !isToken;
      resetForm.querySelector('[name="email"]').required = !isToken;
      resetForm.querySelector('[name="password"]').required = isToken;
      document.getElementById('sb-ph-reset-submit').textContent = isToken ? 'Nieuw wachtwoord opslaan' : 'Herstellink versturen';
    };
    document.getElementById('sb-ph-forgot')?.addEventListener('click', () => showResetForm('request'));
    document.getElementById('sb-ph-reset-back')?.addEventListener('click', () => {
      resetForm.hidden = true;
      authForm.hidden = false;
      resetMessage.textContent = '';
    });
    resetForm?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const button = document.getElementById('sb-ph-reset-submit');
      button.disabled = true;
      try {
        if (resetForm.dataset.mode === 'token') {
          const token = accountParams.get('token') || '';
          await apiRequest('reset-password', { token, password:String(resetForm.elements.password.value || '') });
          resetMessage.textContent = 'Je wachtwoord is bijgewerkt. Je kunt nu inloggen.';
          resetForm.hidden = true;
          authForm.hidden = false;
          authMessage.textContent = 'Je wachtwoord is bijgewerkt. Log nu in met je nieuwe wachtwoord.';
          sbCleanState();
        } else {
          const email = String(resetForm.elements.email.value || '').trim();
          const data = await apiRequest('forgot-password', { email });
          resetMessage.textContent = data.message || 'Als er een account bestaat, ontvang je instructies om je wachtwoord opnieuw in te stellen.';
        }
      } catch (error) {
        resetMessage.textContent = error.message;
      } finally { button.disabled = false; }
    });
    const accountParams = new URLSearchParams(sbLoc.hash.split('?')[1] || location.search.slice(1));
    const resetToken = accountParams.get('token');

    document.getElementById('sb-ph-cloud-save')?.addEventListener('click', async () => {
      const button = document.getElementById('sb-ph-cloud-save');
      const status = document.getElementById('sb-ph-cloud-status');
      const local = readProfile();
      const profile = {
        gamertag:String(local.gamertag || 'Leonida Player').trim().slice(0,24) || 'Leonida Player',
        avatar:AVATARS.includes(local.avatar) ? local.avatar : '🎮',
        bio:String(local.bio || '').trim().slice(0,100),
        visibility:'private'
      };
      button.disabled = true;
      status.textContent = 'Je profiel veilig opslaan in je account…';
      try {
        await apiRequest('profile', profile, 'PUT');
        isAccountAuthenticated = true;
              refreshCommunityPanel();
        status.textContent = 'Je profiel is privé opgeslagen in je account. Activiteit, collectibles en XP staan nog op dit apparaat.';
        try { await loadCloudProgression(); } catch { /* onboarding bonus refresh is non-blocking */ }
      } catch (error) {
        status.textContent = error.message;
      } finally { button.disabled = false; }
    });

    const syncPanel = document.getElementById('sb-ph-sync-panel');
    const syncPreviewResult = document.getElementById('sb-ph-sync-preview-result');
    const syncConfirmButton = document.getElementById('sb-ph-sync-confirm');
    const syncableParts = ['favourites','favourite-pins','collections','discovered','discovered-scoped','collectible-ticks','guide-checks','routes','journal','weapon-locker','garage','trophies-earned','cheats-done','challenges-done','map-markers'];
    let pendingProgressImport = null;
    const getLocalProgress = () => {
      const progress = {};
      syncableParts.forEach(part => {
        const current = readStore(part, null);
        const value = current === null || current === undefined ? null : current;
        if (!value || typeof value !== 'object') return;
        const hasRecords = Array.isArray(value) ? value.length > 0 : Object.keys(value).length > 0;
        if (hasRecords) progress[part] = value;
      });
      return progress;
    };
    const progressSize = value => new Blob([JSON.stringify(value)]).size;
    const mergeAccountValue = (local, remote, part = '') => {
      if (Array.isArray(local) && Array.isArray(remote)) {
        const result = [...local];
        if (part === 'journal') {
          const knownIds = new Map(local
            .filter(item => item && typeof item === 'object' && typeof item.id === 'string' && item.id)
            .map(item => [item.id, item]));
          const seen = new Set(local.map(item => JSON.stringify(item)));
          remote.forEach(item => {
            if (item && typeof item === 'object' && typeof item.id === 'string' && item.id) {
              if (!knownIds.has(item.id)) {
                result.push(item);
                knownIds.set(item.id, item);
              }
              return; // Same journal identity: this device's existing item wins.
            }
            const key = JSON.stringify(item);
            if (!seen.has(key)) { result.push(item); seen.add(key); }
          });
          return result;
        }
        const seen = new Set(local.map(item => JSON.stringify(item)));
        remote.forEach(item => { const key = JSON.stringify(item); if (!seen.has(key)) { result.push(item); seen.add(key); } });
        return result;
      }
      if (local && remote && typeof local === 'object' && typeof remote === 'object' && !Array.isArray(local) && !Array.isArray(remote)) {
        const result = { ...local };
        Object.entries(remote).forEach(([key,value]) => {
          result[key] = Object.prototype.hasOwnProperty.call(result,key)
            ? mergeAccountValue(result[key],value,part) : value;
        });
        return result;
      }
      // Restore is additive: when both devices have a value for the same key,
      // keep the current device value. Account-only keys are still restored above.
      return local === undefined ? remote : local;
    };
    document.getElementById('sb-ph-sync-preview')?.addEventListener('click', async event => {
      const button = event.currentTarget;
      button.disabled = true;
      pendingProgressImport = null;
      syncConfirmButton.hidden = true;
      syncPreviewResult.hidden = false;
      syncPreviewResult.textContent = 'Veilige voorbeeldweergave voorbereiden…';
      try {
        const progress = getLocalProgress();
        if (!Object.keys(progress).length) throw new Error('Er is geen lokale voortgang op dit apparaat gevonden.');
        if (progressSize(progress) > 200000) throw new Error('Je lokale voortgang is groter dan de huidige veilige importlimiet. Er is niets overgezet.');
        const preview = await apiRequest('progress/preview', { progress });
        pendingProgressImport = { progress, revision:preview.revision };
        const parts = Object.entries(preview.parts || {}).filter(([,v]) => v.localItems > 0);
        const summary = parts.map(([key,v]) =>
          key.replaceAll('-',' ') + ': ' + v.localItems + ' op dit apparaat, ' +
          (v.wouldAddItems || 0) + ' nieuw, ' + (v.conflictsKeptOnAccount || 0) + ' conflicten behouden in account'
        );
        syncPreviewResult.textContent =
          'ALLEEN VOORBEELD — ' + (preview.wouldAddItems || 0) + ' gegevens zouden worden toegevoegd; ' +
          (preview.conflictsKeptOnAccount || 0) + ' conflicting values would remain unchanged in your account. ' +
          (summary.join(' | ') || 'No records found.') + ' Er is nog niets opgeslagen.';
        syncConfirmButton.hidden = false;
        syncConfirmButton.disabled = false;
      } catch (error) {
        syncPreviewResult.textContent = error.message;
      } finally { button.disabled = false; }
    });
    syncConfirmButton?.addEventListener('click', async () => {
      if (!pendingProgressImport) return;
      syncConfirmButton.disabled = true;
      syncPreviewResult.textContent = 'Je voortgang veilig samenvoegen…';
      try {
        const result = await apiRequest('progress', {
          progress:pendingProgressImport.progress,
          expectedRevision:pendingProgressImport.revision
        }, 'PUT');
        pendingProgressImport = null;
        syncConfirmButton.hidden = true;
        syncPreviewResult.textContent = result.message + ' Added records: ' + result.addedItems + '. Accountgegevens behouden bij conflicten: ' + result.conflictsKeptOnAccount + '. Verdiende XP: ' + (result.xpAwarded || 0) + '.';
        try { await loadCloudProgression(); } catch { /* progression refresh is non-blocking for progress sync */ }
        try { await loadMapDiscoverySummary(); } catch { /* map discovery summary is non-blocking */ }
      } catch (error) {
        pendingProgressImport = null;
        syncConfirmButton.hidden = true;
        syncPreviewResult.textContent = error.message + ' Maak een nieuwe voorbeeldweergave voordat je het opnieuw probeert.';
      } finally { syncConfirmButton.disabled = false; }
    });
    document.getElementById('sb-ph-sync-restore')?.addEventListener('click', async event => {
      const button = event.currentTarget;
      button.disabled = true;
      syncPreviewResult.hidden = false;
      syncPreviewResult.textContent = 'Accountvoortgang laden…';
      try {
        const data = await apiRequest('progress', null, 'GET');
        const remote = data.progress || {};
        let changed = 0;
        window.__sbRestoring = true;
        syncableParts.forEach(part => {
          if (!Object.prototype.hasOwnProperty.call(remote, part)) return;
          const local = readStore(part, Array.isArray(remote[part]) ? [] : {});
          const merged = mergeAccountValue(local, remote[part], part);
          if (JSON.stringify(local) !== JSON.stringify(merged)) {
            UserStore.set(part, merged);
            changed++;
          }
        });
        window.setTimeout(() => { window.__sbRestoring = false; }, 400);
        syncPreviewResult.textContent = changed
          ? 'Accountvoortgang is op dit apparaat samengevoegd voor ' + changed + ' gegevenscategorieën. Je bestaande lokale gegevens zijn behouden. Herlaad Mijn Leonida om alle voortgang bij te werken.'
          : 'Je apparaat bevat deze accountvoortgang al. Er waren geen wijzigingen nodig.';
      } catch (error) {
        syncPreviewResult.textContent = error.message;
      } finally { button.disabled = false; }
    });


    const accountTools = document.getElementById('sb-ph-account-tools');
    const ownerTools = document.getElementById('sb-ph-owner-tools');
    const ownerUsersHost = document.getElementById('sb-ph-owner-users');
    const ownerCountsHost = document.getElementById('sb-ph-owner-counts');
    const ownerUsersRefresh = document.getElementById('sb-ph-owner-users-refresh');
    const ownerSearch = document.getElementById('sb-ph-owner-search');
    const ownerFilter = document.getElementById('sb-ph-owner-filter');
    let ownerUserCache = [];
    let ownerCurrentUserId = '';
    const renderOwnerUsers = () => {
      if (!ownerUsersHost) return;
      const term = String(ownerSearch?.value || '').trim().toLowerCase();
      const filter = ownerFilter?.value || 'all';
      const visible = ownerUserCache.filter(item => {
        const verified = Boolean(item.email_verified_at);
        const status = String(item.status || '').toLowerCase();
        if (term && !String(item.email || '').toLowerCase().includes(term)) return false;
        if (filter === 'pending' && (verified || status !== 'pending_verification')) return false;
        if (filter === 'verified' && !verified) return false;
        if (filter === 'disabled' && status !== 'disabled') return false;
        return true;
      });
      ownerUsersHost.replaceChildren();
      visible.forEach(item => {
        const row = document.createElement('article'); row.className = 'sb-ph-owner-user';
        const info = document.createElement('div'); info.className = 'sb-ph-owner-user-info';
        const email = document.createElement('strong'); email.textContent = item.email;
        const meta = document.createElement('small');
        const verified = item.email_verified_at ? 'Bevestigd op ' + new Date(String(item.email_verified_at).replace(' ','T') + 'Z').toLocaleString('nl-NL') : 'E-mailadres nog niet bevestigd';
        const created = new Date(String(item.created_at).replace(' ','T') + 'Z').toLocaleString('nl-NL');
        meta.textContent = verified + ' · Status: ' + (item.status || 'onbekend') + ' · Registratie: ' + created;
        info.append(email,meta);
        const actions = document.createElement('div'); actions.className = 'sb-ph-owner-actions';
        if (!item.email_verified_at && item.status === 'pending_verification') {
          const resend = document.createElement('button'); resend.type = 'button'; resend.className = 'sb-ph-button sb-ph-button-secondary'; resend.textContent = 'Verificatiemail opnieuw sturen';
          resend.addEventListener('click', async () => {
            resend.disabled = true; resend.textContent = 'Verzenden…';
            try {
              await apiRequest('resend-verification', { email:item.email });
              resend.textContent = 'Verzoek verzonden';
              const note = document.createElement('small'); note.textContent = 'Mailserver heeft het verzoek aangenomen; daadwerkelijke bezorging is niet bevestigd.'; actions.append(note);
            } catch (error) { resend.disabled = false; resend.textContent = 'Opnieuw proberen'; window.alert(error.message); }
          });
          actions.append(resend);
        }
        const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'sb-ph-button sb-ph-button-danger sb-ph-owner-delete'; remove.textContent = 'Verwijderen';
        remove.disabled = String(item.id) === String(ownerCurrentUserId);
        remove.addEventListener('click', async () => {
          if (!window.confirm('Weet je zeker dat je het account van ' + item.email + ' definitief wilt verwijderen?')) return;
          remove.disabled = true;
          try { await apiRequest('admin/users/' + encodeURIComponent(item.id), null, 'DELETE'); await loadOwnerUsers(); }
          catch (error) { window.alert(error.message); remove.disabled = false; }
        });
        actions.append(remove); row.append(info,actions); ownerUsersHost.append(row);
      });
      if (!visible.length) ownerUsersHost.textContent = ownerUserCache.length ? 'Geen accounts gevonden voor deze zoek- of filterinstelling.' : 'Er zijn nog geen accounts geregistreerd.';
    };
    const loadOwnerUsers = async () => {
      if (!ownerUsersHost || !ownerUsersRefresh) return;
      ownerUsersRefresh.disabled = true;
      ownerUsersHost.textContent = 'Gebruikers worden geladen…';
      try {
        const data = await apiRequest('admin/users', null, 'GET');
        if (ownerTools) ownerTools.hidden = false;
        { const ad=document.getElementById('sb-ph-session-admin'); if(ad) ad.hidden=false; }
        ownerUserCache = Array.isArray(data.users) ? data.users : [];
        ownerCurrentUserId = String(data.currentUserId || '');
        const counts = data.counts || {};
        if (ownerCountsHost) ownerCountsHost.innerHTML = [
          ['Totaal', counts.total || 0], ['Actief', counts.active || 0],
          ['Wachten op verificatie', counts.pending || 0], ['Uitgeschakeld', counts.disabled || 0]
        ].map(([label,value]) => '<div class="sb-ph-owner-count"><strong>' + esc(value) + '</strong><small>' + esc(label) + '</small></div>').join('');
        renderOwnerUsers();
        try {
          const card=document.getElementById('sb-ph-newplayers');
          if(card){
            const now=Date.now(), day=864e5;
            const when=u=>{const t=Date.parse(String(u.created_at||'').replace(' ','T')+(/[zZ+]/.test(String(u.created_at))?'':'Z'));return Number.isFinite(t)?t:0;};
            const list=ownerUserCache.slice().sort((a,b)=>when(b)-when(a));
            const today=list.filter(u=>now-when(u)<day).length, week=list.filter(u=>now-when(u)<7*day).length;
            document.getElementById('sb-ph-newplayers-counts').innerHTML=[['Vandaag',today],['Laatste 7 dagen',week],['Totaal',counts.total||list.length],['Wacht op verificatie',counts.pending||0]].map(([l,v])=>'<div><strong>'+esc(v)+'</strong><small>'+esc(l)+'</small></div>').join('');
            const fmt=t=>t?new Date(t).toLocaleDateString('nl-NL',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'';
            const host=document.getElementById('sb-ph-newplayers-list'); host.replaceChildren();
            list.slice(0,6).forEach(u=>{const li=document.createElement('li');const n=document.createElement('strong');n.textContent=u.email||'Onbekend';const m=document.createElement('small');m.textContent=fmt(when(u))+' · '+(u.status==='active'?'actief':u.status==='pending_verification'?'wacht op verificatie':u.status||'');li.append(n,m);host.append(li);});
            if(!list.length){host.innerHTML='<li><small>Nog geen aanmeldingen.</small></li>';}
            card.hidden=false;
          }
        } catch { /* overview is optional */ }
      } catch (error) {
        if (error.status === 403 || /geen toegang|eigenaar/i.test(error.message)) { if (ownerTools) ownerTools.hidden = true; return; }
        ownerUsersHost.textContent = error.message;
      } finally { ownerUsersRefresh.disabled = false; }
    };
    ownerUsersRefresh?.addEventListener('click', loadOwnerUsers);
    // Owner shortcut: the full list sits inside Profile > Settings.
    document.getElementById('sb-ph-newplayers-all')?.addEventListener('click', () => {
      window.__sbSetScreen?.('profile', { scroll: false });
      const panel = document.getElementById('sb-ph-settings-panel'); if (panel) panel.open = true;
      const account = document.getElementById('player-account');
      if (account?.classList.contains('is-folded')) {
        account.classList.remove('is-folded');
        const more = account.nextElementSibling;
        if (more?.classList.contains('sb-ph-fold-toggle')) { more.textContent = 'Minder tonen'; more.setAttribute('aria-expanded', 'true'); }
      }
      window.setTimeout(() => ownerTools?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 250);
    });
    ownerSearch?.addEventListener('input', renderOwnerUsers);
    ownerFilter?.addEventListener('change', renderOwnerUsers);
    const deleteForm = document.getElementById('sb-ph-delete-form');
    document.getElementById('sb-ph-export')?.addEventListener('click', async event => {
      const button = event.currentTarget;
      button.disabled = true;
      button.textContent = 'Export voorbereiden…';
      try {
        const data = await apiRequest('export', null, 'GET');
        const blob = new Blob([JSON.stringify(data, null, 2)], { type:'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'socialboost-player-hub-export-' + new Date().toISOString().slice(0,10) + '.json';
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
        button.textContent = 'Export gedownload';
      } catch (error) {
        button.textContent = error.message;
      } finally {
        window.setTimeout(() => { button.disabled = false; button.textContent = 'Mijn gegevens exporteren'; }, 3500);
      }
    });
    document.getElementById('sb-ph-delete-open')?.addEventListener('click', () => {
      deleteForm.hidden = false;
      deleteForm.elements.confirmation.focus();
    });
    document.getElementById('sb-ph-delete-cancel')?.addEventListener('click', () => {
      deleteForm.reset();
      deleteForm.hidden = true;
      document.getElementById('sb-ph-delete-message').textContent = '';
    });
    deleteForm?.addEventListener('submit', async event => {
      event.preventDefault();
      const button = document.getElementById('sb-ph-delete-submit');
      const message = document.getElementById('sb-ph-delete-message');
      if (deleteForm.elements.confirmation.value !== 'DELETE MY ACCOUNT') {
        message.textContent = 'De bevestigingstekst komt niet overeen. Er is niets verwijderd.';
        return;
      }
      button.disabled = true;
      message.textContent = 'Wachtwoord controleren en account verwijderen…';
      try {
        await apiRequest('delete-account', {
          confirmation:deleteForm.elements.confirmation.value,
          password:deleteForm.elements.password.value
        });
        isAccountAuthenticated = false;
        if (communityPanel) communityPanel.hidden = true;
        { const ss=document.getElementById('sb-ph-session'); if(ss) ss.hidden=true; const gb=document.getElementById('sb-ph-guest-banner'); if(gb) gb.hidden=false; }
        updateOnboarding();
        signedIn.hidden = true;
        authForm.hidden = false;
        if (syncPanel) syncPanel.hidden = true;
        if (accountTools) accountTools.hidden = true;
        if (accountTag) { accountTag.textContent = 'GRATIS ACCOUNT'; accountTag.classList.remove('is-connected'); }
        authStatus.textContent = 'Je account is definitief verwijderd. Lokale browsergegevens blijven op dit apparaat staan.';
        authMessage.textContent = 'Je kunt Mijn Leonida lokaal blijven gebruiken.';
      } catch (error) {
        message.textContent = error.message + ' Er is niets verwijderd.';
      } finally {
        button.disabled = false;
        deleteForm.reset();
      }
    });

    document.getElementById('sb-ph-logout')?.addEventListener('click', async () => {
      const button = document.getElementById('sb-ph-logout');
      button.disabled = true;
      try {
        await apiRequest('logout', {});
        isAccountAuthenticated = false;
        { const ss=document.getElementById('sb-ph-session'); if(ss) ss.hidden=true; const gb=document.getElementById('sb-ph-guest-banner'); if(gb) gb.hidden=false; }
        updateOnboarding();
        signedIn.hidden = true;
        authForm.hidden = false;
        if (accountTag) { accountTag.textContent = 'OPTIONEEL ACCOUNT'; accountTag.classList.remove('is-connected'); }
        if (syncPanel) syncPanel.hidden = true;
        if (accountTools) accountTools.hidden = true;
        pendingProgressImport = null;
        authForm.reset();
        authStatus.textContent = 'Je bent uitgelogd. Je lokale profiel blijft beschikbaar.';
        authMessage.textContent = 'Je kunt altijd opnieuw inloggen.';
      } catch (error) { authStatus.textContent = error.message; }
      finally { button.disabled = false; }
    });
    loadAccountState().then(async () => {
      await refreshCommunityPanel();
      if (accountParams.get('account') === 'reset-password' && resetToken) {
        showResetForm('token');
        resetMessage.textContent = 'Deze beveiligde link kan één keer worden gebruikt en verloopt na 60 minuten.';
      } else if (accountParams.get('account') === 'verify' && resetToken) {
        // Do not consume the token automatically on page load. Mail security
        // scanners may open links; require an explicit action from the player.
        authStatus.textContent = 'Bevestig je e-mailadres om je account te activeren.';
        authForm.classList.add('is-verification-result');
        if (verifySuccess) {
          verifySuccess.hidden = false;
          verifySuccess.classList.add('is-standalone');
          verifySuccess.classList.remove('is-error');
          verifySuccess.querySelector('.sb-ph-auth-success-icon').textContent = '✉';
          verifySuccess.querySelector('strong').textContent = 'Nog één stap, Leonida wacht op je!';
          verifySuccess.querySelector('p').textContent = 'Klik hieronder om je e-mailadres te bevestigen. Daarna is je account actief en kun je verder met Mijn Leonida.';
          document.getElementById('sb-ph-verify-confirm').hidden = false;
          document.getElementById('sb-ph-verify-login').hidden = true;
        }
      }
    });

    document.getElementById('sb-ph-verify-confirm')?.addEventListener('click', async (event) => {
      const button = event.currentTarget;
      button.disabled = true;
      button.textContent = 'E-mailadres bevestigen…';
      try {
        const result = await apiRequest('verify-email', { token:resetToken });
        authStatus.textContent = 'E-mailadres succesvol bevestigd.';
        authForm.elements.email.value = result.email || authForm.elements.email.value || '';
        authForm.elements.password.value = '';
        if (verifySuccess) {
          verifySuccess.classList.remove('is-error');
          verifySuccess.querySelector('.sb-ph-auth-success-icon').textContent = '✓';
          verifySuccess.querySelector('strong').textContent = 'Je e-mailadres is bevestigd!';
          verifySuccess.querySelector('p').textContent = 'Je SocialBoost-account is nu actief. Je kunt verder met Mijn Leonida en op elk moment inloggen om je voortgang te bewaren en XP te verdienen.';
          button.hidden = true;
          const continueButton = document.getElementById('sb-ph-verify-login');
          continueButton.hidden = false;
          continueButton.textContent = 'Verder naar Mijn Leonida';
        }
        authMessage.classList.remove('is-error','is-success');
        authMessage.textContent = '';
        sbCleanState();
      } catch (error) {
        authStatus.textContent = 'Verificatie niet afgerond';
        if (verifySuccess) {
          verifySuccess.classList.add('is-error');
          verifySuccess.querySelector('.sb-ph-auth-success-icon').textContent = '!';
          verifySuccess.querySelector('strong').textContent = error.code === 'INVALID_VERIFICATION_TOKEN'
            ? 'Deze bevestigingslink is niet meer geldig'
            : 'We konden je e-mailadres nu niet bevestigen';
          verifySuccess.querySelector('p').textContent = error.code === 'INVALID_VERIFICATION_TOKEN'
            ? 'De link kan al zijn gebruikt of is niet meer geldig. Vraag een nieuwe bevestigingsmail aan.'
            : 'Er ging iets mis bij het bevestigen. Probeer het opnieuw. Je account is nog niet als bevestigd aangemerkt.';
          button.textContent = 'Opnieuw proberen';
          button.disabled = error.code === 'INVALID_VERIFICATION_TOKEN';
          if (error.code === 'INVALID_VERIFICATION_TOKEN') {
            document.getElementById('sb-ph-verify-login').hidden = false;
            document.getElementById('sb-ph-verify-login').textContent = 'Terug naar Mijn Leonida';
          }
        }
        authMessage.classList.add('is-error');
        authMessage.textContent = '';
      } finally {
        if (!button.disabled) {
          button.disabled = false;
          if (!button.hidden && button.textContent === 'E-mailadres bevestigen…') button.textContent = 'E-mailadres bevestigen';
        }
      }
    });
    document.getElementById('sb-ph-verify-login')?.addEventListener('click', () => {
      if (verifySuccess) {
        verifySuccess.hidden = true;
        verifySuccess.classList.remove('is-standalone','is-error');
      }
      authForm.classList.remove('is-verification-result');
      authForm.hidden = false;
    });

    document.querySelectorAll('.sb-ph-avatar-option').forEach((button) => {
      button.addEventListener('click', () => {
        const picker = button.closest('.sb-ph-avatar-field');
        const selected = button.dataset.avatar || '🎮';
        const input = picker?.querySelector('input[name="avatar"]');
        if (input) input.value = selected;
        picker?.querySelectorAll('.sb-ph-avatar-option').forEach((option) => {
          const active = option === button;
          option.classList.toggle('is-selected', active);
          option.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
        document.querySelectorAll('.sb-ph-hero-row .sb-ph-avatar, .sb-ph-profile-main .sb-ph-avatar').forEach((preview) => {
          preview.textContent = selected;
        });
      });
    });


    const communityPanel = document.getElementById('sb-ph-community-tools');
    const communityMessage = (id, value) => { const node=document.getElementById(id); if(node) node.textContent=value; };
    const getShareableDiscoveries = () => {
      const categories = Array.isArray(state?.wiki?.categories) ? state.wiki.categories : [];
      const raw = readStore('discovered', []);
      const discovered = new Set(Array.isArray(raw) ? raw : []);
      return categories.flatMap(category => {
        const entries = Array.isArray(state.wiki[category.key]) ? state.wiki[category.key] : [];
        return entries.map(entry => ({
          id: String(category.key) + '/' + String(entry.slug || ''),
          label: String(entry.title || entry.name || entry.label || entry.slug || 'Onbekende locatie').trim(),
          category: String(category.label || category.title || category.name || category.key || 'Ontdekking').trim()
        }));
      }).filter(item => item.id.endsWith('/') === false && discovered.has(item.id));
    };
    const renderSharePicker = () => {
      const host = document.getElementById('sb-ph-share-picker');
      const form = document.getElementById('sb-ph-share-form');
      if (!host || !form) return;
      const selected = new Set([...host.querySelectorAll('input[name="shareItem"]:checked')].map(input => input.value));
      const items = getShareableDiscoveries();
      host.replaceChildren();
      if (!items.length) {
        const empty = document.createElement('p');
        empty.className = 'sb-ph-share-empty';
        empty.textContent = 'Je hebt nog geen ontdekkingen om te delen. Ontdek eerst locaties in de Leonida-database.';
        const link = document.createElement('a');
        link.href = '#/wiki';
        link.textContent = 'Open de database';
        empty.append(' ', link);
        host.append(empty);
      } else {
        items.forEach(item => {
          const label = document.createElement('label');
          label.className = 'sb-ph-share-option';
          const checkbox = document.createElement('input');
          checkbox.type = 'checkbox';
          checkbox.name = 'shareItem';
          checkbox.value = item.id;
          checkbox.checked = selected.has(item.id);
          const copy = document.createElement('span');
          copy.className = 'sb-ph-share-option-copy';
          const title = document.createElement('strong');
          title.textContent = item.label;
          const category = document.createElement('small');
          category.textContent = item.category;
          copy.append(title, category);
          label.append(checkbox, copy);
          host.append(label);
        });
      }
      const count = host.querySelectorAll('input[name="shareItem"]:checked').length;
      const countNode = document.getElementById('sb-ph-share-count');
      if (countNode) countNode.textContent = count + ' geselecteerd · maximaal 50';
      const submit = form.querySelector('button[type="submit"]');
      if (submit) submit.disabled = count < 1 || count > 50;
    };
    const sharePicker = document.getElementById('sb-ph-share-picker');
    sharePicker?.addEventListener('change', () => {
      const count = sharePicker.querySelectorAll('input[name="shareItem"]:checked').length;
      const countNode = document.getElementById('sb-ph-share-count');
      if (countNode) countNode.textContent = count + ' geselecteerd · maximaal 50';
      const submit = document.querySelector('#sb-ph-share-form button[type="submit"]');
      if (submit) submit.disabled = count < 1 || count > 50;
      if (count > 50) {
        const last = [...sharePicker.querySelectorAll('input[name="shareItem"]:checked')].pop();
        if (last) last.checked = false;
        const nextCount = sharePicker.querySelectorAll('input[name="shareItem"]:checked').length;
        if (countNode) countNode.textContent = nextCount + ' geselecteerd · maximaal 50';
        if (submit) submit.disabled = nextCount < 1 || nextCount > 50;
        communityMessage('sb-ph-community-share-message', 'Je kunt maximaal 50 ontdekkingen tegelijk delen.');
      } else {
        communityMessage('sb-ph-community-share-message', '');
      }
    });
    renderSharePicker();

    const loadCommunityShares = async () => {
      const host=document.getElementById('sb-ph-my-shares'); if(!host) return;
      const data=await apiRequest('community/shares/mine',null,'GET');
      host.replaceChildren();
      if(!data.shares?.length){host.textContent='Je hebt nog geen gedeelde inzendingen.';return;}
      data.shares.forEach(item=>{
        const row=document.createElement('div'); row.className='sb-ph-community-row';
        const title=document.createElement('strong'); title.textContent=item.title+' · '+item.status+(item.moderation_note?' · '+item.moderation_note:'');
        const revoke=document.createElement('button'); revoke.type='button'; revoke.textContent='Intrekken'; revoke.disabled=item.status==='revoked';
        revoke.addEventListener('click',async()=>{try{await apiRequest('community/shares/'+item.id,{},'DELETE');await loadCommunityShares();}catch(e){host.textContent=e.message;}});
        row.append(title,revoke);host.append(row);
      });
    };
    const socialListHost = document.getElementById('sb-ph-social-list');
    const renderSocialPlayer = (player, actions = false) => {
      const row=document.createElement('article');row.className='sb-ph-community-row sb-ph-social-player';
      const slug=player.public_slug||player.publicSlug||'';
      const identity=document.createElement('a');identity.href='#/players?public='+encodeURIComponent(slug);identity.className='sb-ph-social-identity';
      const avatar=document.createElement('span');avatar.className='sb-ph-social-avatar';avatar.textContent=player.avatar_key||player.avatar||'🎮';
      const copy=document.createElement('span');copy.className='sb-ph-social-copy';
      const name=document.createElement('strong');name.textContent=player.gamertag||'Leonida-speler';
      const bio=document.createElement('small');bio.textContent=player.bio||'Openbaar spelersprofiel';
      copy.append(name,bio);identity.append(avatar,copy);row.append(identity);
      if(actions){
        const follow=document.createElement('button');follow.type='button';follow.textContent=player.following?'Volgend':'Volgen';
        follow.addEventListener('click',async()=>{follow.disabled=true;try{if(player.following){await apiRequest('community/follows/'+slug,{},'DELETE');player.following=false;}else{await apiRequest('community/follows',{publicSlug:slug});player.following=true;}follow.textContent=player.following?'Volgend':'Volgen';await loadSocialList(activeSocialList);await loadCommunityFeed();}catch(error){communityMessage('sb-ph-player-search-message',error.message);follow.disabled=false;}});
        const favorite=document.createElement('button');favorite.type='button';favorite.textContent=player.favorite?'★ Favoriet':'☆ Favoriet';
        favorite.addEventListener('click',async()=>{favorite.disabled=true;try{if(player.favorite){await apiRequest('community/favorites/'+slug,{},'DELETE');player.favorite=false;}else{await apiRequest('community/favorites',{publicSlug:slug});player.favorite=true;}favorite.textContent=player.favorite?'★ Favoriet':'☆ Favoriet';await loadSocialList(activeSocialList);}catch(error){communityMessage('sb-ph-player-search-message',error.message);favorite.disabled=false;}});
        row.append(follow,favorite);
      }
      return row;
    };
    let activeSocialList='following';
    const loadSocialList=async(kind='following')=>{
      activeSocialList=kind;if(!socialListHost)return;socialListHost.textContent='Laden…';
      document.querySelectorAll('[data-social-list]').forEach(button=>button.setAttribute('aria-pressed',button.dataset.socialList===kind?'true':'false'));
      try{
        const route=kind==='favorites'?'community/favorites':'community/follows?type='+encodeURIComponent(kind);
        const data=await apiRequest(route,null,'GET');socialListHost.replaceChildren();
        (data.players||[]).forEach(player=>{if(kind==='following')player.following=true;if(kind==='favorites')player.favorite=true;socialListHost.append(renderSocialPlayer(player,true));});
        if(!socialListHost.children.length)socialListHost.textContent=kind==='followers'?'Je hebt nog geen openbare volgers.':kind==='favorites'?'Je hebt nog geen favoriete spelers.':'Je volgt nog geen spelers. Ontdek hierboven nieuwe spelers.';
      }catch(error){socialListHost.textContent=error.message;}
    };
    const loadCommunityFeed=async()=>{
      const host=document.getElementById('sb-ph-community-feed');if(!host)return;host.textContent='Tijdlijn laden…';
      try{
        const data=await apiRequest('community/feed?limit=20',null,'GET');host.replaceChildren();
        (data.items||[]).forEach(item=>{
          const card=document.createElement('article');card.className='sb-ph-feed-item';
          const header=document.createElement('div');header.className='sb-ph-feed-header';
          const avatar=document.createElement('span');avatar.className='sb-ph-social-avatar';avatar.textContent=item.player?.avatar||'🎮';
          const player=document.createElement('a');player.href='#/players?public='+encodeURIComponent(item.player?.publicSlug||'');player.textContent=item.player?.gamertag||'Leonida-speler';
          const date=document.createElement('time');date.dateTime=item.createdAt||'';date.textContent=item.createdAt?new Date(item.createdAt.replace(' ','T')+'Z').toLocaleDateString('nl-NL',{day:'numeric',month:'short'}):'Recent';
          header.append(avatar,player,date);const title=document.createElement('strong');title.textContent=item.title||'Gedeelde ontdekking';
          const type=document.createElement('small');type.textContent=item.resourceType==='achievement'?'Achievement':item.resourceType==='collection'?'Collectie':'Ontdekking';
          const items=document.createElement('ul');(item.items||[]).forEach(entry=>{const li=document.createElement('li');li.textContent=(entry.label||entry.id)+(entry.category?' · '+entry.category:'');items.append(li);});
          card.append(header,title,type,items);host.append(card);
        });
        if(!host.children.length)host.textContent='Je tijdlijn is nog leeg. Volg spelers om hun goedgekeurde ontdekkingen en achievements te zien.';
      }catch(error){host.textContent=error.message;}
    };
    const loadAchievementSharePicker=()=>{
      const host=document.getElementById('sb-ph-achievement-picker');if(!host)return;host.replaceChildren();
      const earned=readStore('trophies-earned',{}),known=Array.isArray(state?.wiki?.achievements)?state.wiki.achievements:[];
      const items=known.filter(item=>item?.slug&&earned&&Object.prototype.hasOwnProperty.call(earned,item.slug)&&Boolean(earned[item.slug]));
      if(!items.length){host.textContent='Je hebt nog geen vrijgespeelde achievements om te delen.';return;}
      items.forEach(item=>{
        const row=document.createElement('div');row.className='sb-ph-community-row';
        const label=document.createElement('strong');label.textContent='🏆 '+(item.title||item.name||item.slug);
        const share=document.createElement('button');share.type='button';share.textContent='Achievement delen';
        share.addEventListener('click',async()=>{share.disabled=true;try{await apiRequest('community/shares',{resourceType:'achievement',resourceId:item.slug,title:'Achievement: '+(item.title||item.name||item.slug),items:[{id:item.slug,label:item.title||item.name||item.slug,category:'Achievement'}]});share.textContent='Ingestuurd ✓';await loadCommunityShares();}catch(error){communityMessage('sb-ph-community-share-message',error.message);share.disabled=false;}});
        row.append(label,share);host.append(row);
      });
    };
    document.getElementById('sb-ph-player-search')?.addEventListener('submit',async event=>{
      event.preventDefault();const form=event.currentTarget,query=String(form.elements.q.value||'').trim(),host=document.getElementById('sb-ph-player-results'),button=form.querySelector('button[type="submit"]');
      if(query.length<2){host.textContent='Vul minimaal 2 tekens in.';return;}
      button.disabled=true;host.textContent='Spelers zoeken…';
      try{const data=await apiRequest('community/players?q='+encodeURIComponent(query),null,'GET');host.replaceChildren();(data.players||[]).forEach(player=>host.append(renderSocialPlayer(player,true)));if(!host.children.length)host.textContent='Geen openbare spelers gevonden.';}
      catch(error){host.textContent=error.message;}finally{button.disabled=false;}
    });
    document.querySelectorAll('[data-social-list]').forEach(button=>button.addEventListener('click',()=>loadSocialList(button.dataset.socialList)));
    document.getElementById('sb-ph-feed-refresh')?.addEventListener('click',loadCommunityFeed);
    const loadCommunityBlocks = async () => {
      const host=document.getElementById('sb-ph-block-list'); if(!host)return;
      const data=await apiRequest('community/blocks',null,'GET'); host.replaceChildren();
      (data.blocks||[]).forEach(item=>{const row=document.createElement('div');row.className='sb-ph-community-row';const label=document.createElement('span');label.textContent=item.gamertag||'Geblokkeerde speler';const btn=document.createElement('button');btn.type='button';btn.textContent='Deblokkeren';btn.addEventListener('click',async()=>{await apiRequest('community/blocks/'+item.public_slug,{},'DELETE');await loadCommunityBlocks();});row.append(label,btn);host.append(row);});
      if(!data.blocks?.length)host.textContent='Je blokkeert momenteel niemand.';
    };
    const refreshCommunityPanel = async () => {
      if(communityPanel) communityPanel.hidden=true;
      const communityLaunch=document.getElementById('sb-ph-community-open');
      if(communityLaunch) communityLaunch.hidden=!isAccountAuthenticated;
      document.querySelectorAll('[data-open-community]').forEach(link => { link.hidden = !isAccountAuthenticated; });
      if(!isAccountAuthenticated)return;
      try {
        const profileData=await apiRequest('profile',null,'GET');
        const privacy=document.getElementById('sb-ph-privacy-form');
        if(privacy){privacy.elements.visibility.value=profileData.profile.visibility||'private';privacy.querySelectorAll('[name="statsVisibility"]').forEach(c=>c.checked=(profileData.profile.statsVisibility||[]).includes(c.value));}
        await Promise.all([loadCommunityShares(),loadCommunityBlocks(),loadSocialList('following'),loadCommunityFeed()]);
      loadAchievementSharePicker();
      } catch(error) { communityMessage('sb-ph-community-privacy-message',error.message); }
      const mod=document.getElementById('sb-ph-moderation-panel');
      try { await apiRequest('community/moderation/queue',null,'GET'); if(mod)mod.hidden=false; const ad=document.getElementById('sb-ph-session-admin'); if(ad){ad.hidden=false;ad.textContent='ADMIN · MODERATOR';} }
      catch(error){ if(mod)mod.hidden=true; }
    };
    document.getElementById('sb-ph-session-community')?.addEventListener('click',()=>openCommunity());
    const openCommunity=()=>{if(!isAccountAuthenticated)return;if(communityPanel){communityPanel.hidden=false;document.getElementById('sb-ph-community-close')?.focus();}};
    const closeCommunity=()=>{if(communityPanel)communityPanel.hidden=true;document.getElementById('sb-ph-community-open')?.focus();};
    document.getElementById('sb-ph-community-open')?.addEventListener('click',openCommunity);
    document.querySelectorAll('[data-open-community]').forEach(link => link.addEventListener('click',event => {
      event.preventDefault();
      document.getElementById('sb-ph-community-open')?.click();
    }));
    document.getElementById('sb-ph-community-close')?.addEventListener('click',closeCommunity);
    // Bottom navigation: Community opens the panel for signed-in players and points guests to the account form.
    document.querySelectorAll('[data-bottomnav-community]').forEach(button => button.addEventListener('click', () => {
      if (isAccountAuthenticated) openCommunity();
      else if (window.__sbCommunityTeaser) window.__sbCommunityTeaser();
    }));
    // Three screens in one hub: Vandaag, Mijn reis, Profiel. The progress hero stays on all of them.
    (() => {
      const root = document.querySelector('.sb-playerhub');
      if (!root) return;
      const BLOCKS = {
        today: ['.sb-ph-workspace-intro', '#sb-ph-session', '#sb-ph-newplayers', '#sb-ph-next-step', '#sb-ph-actions', '#sb-ph-recs', '#sb-ph-intel', '#sb-ph-reward-teaser', '#sb-ph-daily', '#sb-ph-recent', '.sb-ph-character-choice', '#player-overview', '#sb-ph-guest-banner', '#player-missions'],
        journey: ['#sb-ph-jstats', '#sb-ph-districts', '#sb-ph-mapband', '.sb-ph-next-milestone', '.sb-ph-section-heading#player-achievements', '.sb-ph-achievements-details', '.sb-ph-all-milestones', '.sb-ph-xp-history', '#player-rewards', '#sb-ph-map-progress', '.sb-ph-map-feature'],
        profile: ['#sb-ph-psummary', '#sb-ph-pachievements', '#sb-ph-settings-panel', '#player-profile', '.sb-ph-premium']
      };
      Object.entries(BLOCKS).forEach(([name, selectors]) => selectors.forEach(sel => root.querySelectorAll(sel).forEach(el => { el.dataset.screenBlock = name; })));
      const profileCard = document.getElementById('sb-ph-profile-form')?.closest('.sb-ph-card');
      if (profileCard) profileCard.dataset.screenBlock = 'profile';
      const premiumHeading = [...root.querySelectorAll('.sb-ph-section-heading')].find(el => /SocialBoost Premium/.test(el.textContent));
      if (premiumHeading) premiumHeading.dataset.screenBlock = 'profile';
      const progXp = document.getElementById('sb-ph-prog-xp');
      // One calm order on Vandaag: HUD, who is playing, the one next step, sign-up (guests), start steps (new players),
      // daily strip and missions, things to do, reward, recent activity.
      {
        const isNew = Boolean(progXp && /^0\s*XP/.test(progXp.textContent));
        const sequence = ['.sb-ph-character-choice', '#sb-ph-next-step', '#sb-ph-session', '#sb-ph-newplayers', '#sb-ph-guest-banner', ...(isNew ? ['#player-overview'] : []), '#sb-ph-daily', '#player-missions', '#sb-ph-actions', '#sb-ph-recs', '#sb-ph-intel', '.sb-ph-workspace-intro', '#sb-ph-reward-teaser', '#sb-ph-recent', ...(isNew ? [] : ['#player-overview'])];
        let ref = root.querySelector('#sb-ph-prog-hero');
        sequence.forEach(sel => { const el = root.querySelector(sel); if (el && ref) { ref.after(el); ref = el; } });
      }
      const screenOf = el => el?.closest('[data-screen-block]')?.dataset.screenBlock || null;
      const setScreen = (name, options = {}) => {
        if (!BLOCKS[name]) name = 'today';
        root.dataset.screen = name;
        document.querySelectorAll('.sb-ph-tabs [data-screen-go]').forEach(item => {
          const on = item.dataset.screenGo === name;
          item.classList.toggle('is-active', on);
          if (on) item.setAttribute('aria-current', 'page'); else item.removeAttribute('aria-current');
        });
        document.querySelectorAll('#sb-ph-bottomnav [data-bottomnav]').forEach(item => {
          if (item.dataset.bottomnav === name) item.setAttribute('aria-current', 'page'); else item.removeAttribute('aria-current');
        });
        if (options.scroll !== false) {
          const tabsEl = document.querySelector('.sb-ph-tabs');
          const top = tabsEl ? tabsEl.getBoundingClientRect().top : 0;
          if (top < 0 || top > window.innerHeight * 0.6) (tabsEl || root).scrollIntoView({ behavior: 'auto', block: 'start' });
        }
      };
      window.__sbSetScreen = setScreen;
      document.addEventListener('click', event => {
        const go = event.target.closest('[data-screen-go]');
        if (go && root.contains(go) || go && document.getElementById('sb-ph-bottomnav')?.contains(go)) { event.preventDefault(); setScreen(go.dataset.screenGo); return; }
        const link = event.target.closest('[data-scroll-target]');
        if (!link) return;
        const target = document.getElementById(link.dataset.scrollTarget);
        const needed = screenOf(target);
        if (needed && needed !== root.dataset.screen) setScreen(needed, { scroll: false });
      }, true);
      setScreen('today', { scroll: false });
    })();
    communityPanel?.addEventListener('click',event=>{if(event.target===communityPanel)closeCommunity();});
    document.addEventListener('keydown',event=>{if(event.key==='Escape'&&communityPanel&&!communityPanel.hidden)closeCommunity();});
    document.getElementById('sb-ph-privacy-form')?.addEventListener('submit',async e=>{
      e.preventDefault();const form=e.currentTarget;const button=form.querySelector('button[type="submit"]');button.disabled=true;
      try{const stats=[...form.querySelectorAll('[name="statsVisibility"]:checked')].map(x=>x.value);const result=await apiRequest('profile/privacy',{visibility:form.elements.visibility.value,statsVisibility:stats},'PUT');communityMessage('sb-ph-community-privacy-message','Privacy opgeslagen. '+(result.visibility==='public'?'Je profiel staat openbaar.':'Je profiel is privé.'));}
      catch(error){communityMessage('sb-ph-community-privacy-message',error.message);}finally{button.disabled=false;}
    });
    document.getElementById('sb-ph-profile-link')?.addEventListener('click',async()=>{
      try{const result=await apiRequest('profile/share-link',{});communityMessage('sb-ph-community-privacy-message','Deel je profiel: '+result.url+' (code: '+result.slug+')');}
      catch(error){communityMessage('sb-ph-community-privacy-message',error.message);}
    });
    document.getElementById('sb-ph-share-form')?.addEventListener('submit',async e=>{
      e.preventDefault();
      const form=e.currentTarget;
      const button=form.querySelector('button[type="submit"]');
      const selected=[...document.querySelectorAll('#sb-ph-share-picker input[name="shareItem"]:checked')].map(input=>input.value);
      const available=new Map(getShareableDiscoveries().map(item=>[item.id,item]));
      const items=selected.map(id=>available.get(id)).filter(Boolean);
      if(items.length<1||items.length>50){communityMessage('sb-ph-community-share-message','Kies minimaal 1 en maximaal 50 ontdekkingen.');return;}
      button.disabled=true;
      try{
        const resourceType=items.length===1?'discovery':'collection';
        const resourceId=items.length===1?items[0].id:'collection:'+window.crypto.randomUUID();
        const result=await apiRequest('community/shares',{resourceType,resourceId,title:form.elements.title.value.trim(),items});
        communityMessage('sb-ph-community-share-message','Ingestuurd voor moderatie. Na goedkeuring kun je de deelpagina gebruiken: '+result.shareUrl);
        form.reset();
        renderSharePicker();
        await loadCommunityShares();
      }catch(error){communityMessage('sb-ph-community-share-message',error.message);}
      finally{renderSharePicker();}
    });
    document.getElementById('sb-ph-block-form')?.addEventListener('submit',async e=>{
      e.preventDefault();try{await apiRequest('community/blocks',{publicSlug:e.currentTarget.elements.publicSlug.value});e.currentTarget.reset();communityMessage('sb-ph-block-message','Speler geblokkeerd.');await loadCommunityBlocks();}catch(error){communityMessage('sb-ph-block-message',error.message);}
    });
    document.getElementById('sb-ph-report-form')?.addEventListener('submit',async e=>{
      e.preventDefault();const f=e.currentTarget;try{const payload={reason:f.elements.reason.value,details:f.elements.details.value};if(f.elements.publicSlug.value)payload.publicSlug=f.elements.publicSlug.value;if(f.elements.shareToken.value)payload.shareToken=f.elements.shareToken.value;await apiRequest('community/reports',payload);f.reset();communityMessage('sb-ph-report-message','Je melding is doorgestuurd voor beoordeling.');}catch(error){communityMessage('sb-ph-report-message',error.message);}
    });
    document.getElementById('sb-ph-moderation-refresh')?.addEventListener('click',async()=>{
      const host=document.getElementById('sb-ph-moderation-queue');host.textContent='Wachtrij laden…';
      try{const data=await apiRequest('community/moderation/queue',null,'GET');host.replaceChildren();
        const renderQueue=(items,type)=>items.forEach(item=>{const row=document.createElement('article');row.className='sb-ph-community-row';const title=document.createElement('strong');title.textContent=(type==='share'?'Inzending: ':'Melding: ')+(item.title||item.reason||'#'+item.id);row.append(title);const detail=document.createElement('p');detail.textContent=type==='share'?(typeof item.public_payload==='string'?item.public_payload:JSON.stringify(item.public_payload||{})):(item.details||'Geen aanvullende toelichting.');row.append(detail);if(type==='share'){[['approve','Goedkeuren'],['reject','Afwijzen']].forEach(([decision,label])=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.addEventListener('click',async()=>{const reason='Beoordeeld via moderatieomgeving';await apiRequest('community/moderation/shares/'+item.id,{decision,reason});document.getElementById('sb-ph-moderation-refresh').click();});row.append(b);});}else{[['reviewing','In behandeling'],['resolved','Afgerond'],['dismissed','Afwijzen']].forEach(([status,label])=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.addEventListener('click',async()=>{await apiRequest('community/moderation/reports/'+item.id,{status,note:'Beoordeeld via moderatieomgeving'});document.getElementById('sb-ph-moderation-refresh').click();});row.append(b);});}host.append(row);});
        renderQueue(data.shares||[],'share');renderQueue(data.reports||[],'report');if(!host.children.length)host.textContent='De moderatiewachtrij is leeg.';
      }catch(error){host.textContent=error.message;}
    });

    document.getElementById('sb-ph-profile-form')?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const next = {
        gamertag: String(form.elements.gamertag.value || '').trim().slice(0, 24) || 'Leonida Player',
        avatar: AVATARS.includes(form.elements.avatar.value) ? form.elements.avatar.value : '🎮',
        bio: String(form.elements.bio.value || '').trim().slice(0, 100)
      };
      const message = document.getElementById('sb-ph-save-message');
      if (!saveProfile(next)) {
        if (message) message.textContent = 'Could not save. Check your browser storage.';
        return;
      }
      applyProfileToPage(next);
      updateOnboarding();
      if (isAccountAuthenticated) {
        const button = form.querySelector('button[type="submit"]');
        if (button) button.disabled = true;
        if (message) message.textContent = 'Je profiel opslaan op dit apparaat en in je account…';
        try {
          await apiRequest('profile', next, 'PUT');
          if (message) message.textContent = 'Je profiel is op dit apparaat en in je account opgeslagen.';
          try { await loadCloudProgression(); } catch { /* onboarding bonus refresh is non-blocking */ }
        } catch (error) {
          if (message) message.textContent = 'Op dit apparaat opgeslagen. Opslaan in je account is mislukt: ' + error.message;
        } finally { if (button) button.disabled = false; }
      } else if (message) {
        message.textContent = 'Je profiel is op dit apparaat opgeslagen. Log in om het ook in je account te bewaren.';
      }
    });
  }


  // SocialBoost Premium is a single subscription concept; checkout stays disabled until launch.
  function renderPremium() {
    document.title = 'SocialBoost Premium | Meer uit Leonida';
    view.innerHTML = `
      <main class="sb-premium-page" translate="no">
        <a class="sb-premium-back" href="#players">← Terug naar Mijn Leonida</a>
        <section class="sb-premium-hero">
          <span class="sb-premium-kicker">SOCIALBOOST <i>✦</i> PREMIUM</span>
          <div class="sb-premium-hero-grid">
            <div>
              <p class="sb-premium-eyebrow">JOUW REIS. JOUW LEONIDA.</p>
              <h1>Ontdek meer.<br><em>Mis niets.</em></h1>
              <p class="sb-premium-intro">Voor spelers die alles uit Leonida willen halen. Meer overzicht, meer persoonlijke ruimte en meer inzicht in jouw ontdekkingen — in één helder abonnement.</p>
              <div class="sb-premium-actions">
                <span class="sb-premium-status">PREMIUM WORDT VOORBEREID</span>
                <span class="sb-premium-no-checkout">Nog geen abonnementen of betalingen beschikbaar</span>
              </div>
            </div>
            <div class="sb-premium-orbit" aria-hidden="true"><div class="sb-premium-orbit-core">L<span>✦</span></div><i></i><b></b><small></small></div>
          </div>
          <div class="sb-premium-principle"><strong>Één abonnement.</strong><span>Geen losse uitbreidingen of ingewikkelde pakketten.</span></div>
        </section>

        <section class="sb-premium-section sb-elite">
          <div class="sb-premium-section-heading"><span>ELITE</span><h2>Elite verdien je. Je koopt het niet.</h2><p>Elite is de hoogste status van Mijn Leonida. Je bereikt hem door te spelen: ontdekken, verzamelen, gidsen volgen en trophies halen. Op level 35 (Syndicate) ben je Elite. Onderweg krijg je vijf sterren, met telkens een eigen beloning.</p></div>
          <ol class="sb-elite-steps">${ELITE_STARS.map((star, index) => `<li><span class="sb-elite-star">★ ${index + 1}</span><div><strong>Level ${star.level} · ${star.title}</strong><small>${star.detail}</small></div></li>`).join('')}</ol>
          <p class="sb-elite-note">Elke ontdekking is +10 XP, een collectible +5, een gidsstap +5, een challenge +10 en een trophy +20. De server bevestigt je XP. Een speler die Elite is, blijft Elite.</p>
          <a class="sb-elite-cta" href="#players">Bekijk jouw pad naar Elite →</a>
        </section>

        <section class="sb-premium-section">
          <div class="sb-premium-section-heading"><span>WAT JE KUNT VERWACHTEN</span><h2>Meer ruimte voor jouw Leonida-reis.</h2><p>Premium bouwt voort op de gratis basis. De onderstaande onderdelen zijn de beoogde voordelen; ze worden pas als beschikbaar getoond wanneer ze daadwerkelijk zijn gebouwd en getest.</p></div>
          <div class="sb-premium-benefits">
            <article class="sb-premium-benefit"><span class="sb-premium-benefit-icon">⌖</span><div><h3>Jouw persoonlijke atlas</h3><p>Meer mogelijkheden om favorieten, routes en ontdekkingen te bewaren en overzichtelijk te organiseren.</p><small>IN ONTWIKKELING</small></div></article>
            <article class="sb-premium-benefit"><span class="sb-premium-benefit-icon">▥</span><div><h3>Dieper inzicht in je voortgang</h3><p>Uitgebreidere statistieken en inzichten in jouw ontdekkingen, collecties en persoonlijke reis.</p><small>GEPLAND</small></div></article>
            <article class="sb-premium-benefit"><span class="sb-premium-benefit-icon">✧</span><div><h3>Jouw eigen spelersidentiteit</h3><p>Extra profielpersonalisatie en mogelijkheden om jouw Leonida-identiteit te laten zien.</p><small>GEPLAND</small></div></article>
            <article class="sb-premium-benefit"><span class="sb-premium-benefit-icon">◎</span><div><h3>Een rustigere ervaring</h3><p>Een advertentievrije ervaring zodra advertentieweergave onderdeel wordt van SocialBoost.</p><small>AFHANKELIJK VAN LANCERING</small></div></article>
          </div>
        </section>

        <section class="sb-premium-compare">
          <div class="sb-premium-section-heading"><span>GRATIS BLIJFT WAARDEVOL</span><h2>Jij kiest hoe je Leonida beleeft.</h2><p>De kern van SocialBoost blijft voor iedereen toegankelijk. Premium is een extra laag, geen toegangsbewijs.</p></div>
          <div class="sb-premium-table-wrap"><table class="sb-premium-table">
            <thead><tr><th>Onderdeel</th><th>Gratis</th><th>Premium</th></tr></thead>
            <tbody>
              <tr><th>Leonida-kaart en basislocaties</th><td>✓</td><td>✓</td></tr>
              <tr><th>Account en basisvoortgang</th><td>✓</td><td>✓</td></tr>
              <tr><th>XP, levels en streaks</th><td>✓</td><td>✓</td></tr>
              <tr><th>Achievements en basiscommunity</th><td>✓</td><td>✓</td></tr>
              <tr><th>Uitgebreide statistieken</th><td>—</td><td>Beoogd</td></tr>
              <tr><th>Extra profielpersonalisatie</th><td>—</td><td>Beoogd</td></tr>
              <tr><th>Uitgebreide routes en collecties</th><td>Basis</td><td>Beoogd</td></tr>
              <tr><th>Advertentievrij</th><td>—</td><td>Beoogd*</td></tr>
            </tbody>
          </table></div>
          <p class="sb-premium-footnote">* Advertentievrij wordt pas relevant als advertenties op SocialBoost worden geïntroduceerd. Premium-onderdelen kunnen wijzigen vóór de lancering.</p>
        </section>

        <section class="sb-premium-fairness">
          <span class="sb-premium-fairness-mark">✦</span><div><h2>Jouw voortgang blijft van jou.</h2><p>XP, levels, streaks, achievements en je opgebouwde voortgang blijven behouden. Een eventueel abonnement verandert niets aan jouw bestaande spelersgeschiedenis.</p></div>
        </section>
        <footer class="sb-premium-end"><span class="sb-premium-kicker">SOCIALBOOST <i>✦</i> LEONIDA</span><p>Premium wordt stap voor stap ontwikkeld.</p><a href="#players">Terug naar Mijn Leonida</a></footer>
      </main>`;
  }

  // Hide the retired GTA 6 HQ chrome only while the native Mijn Leonida / Premium experience is active.
  // Map, wiki, tracker, intel and Content Hub keep the original shell when opened as separate routes.
  const MY_LEONIDA_SHELL_ROUTES = new Set(['#players', '#/players', '#/my-leonida', '#/premium']);
  function syncMyLeonidaShell() {
    const route = sbLoc.hash.split('?')[0];
    const active = MY_LEONIDA_SHELL_ROUTES.has(route);
    document.body.classList.toggle('sb-my-leonida-active', active);
    if (active) {
      const title = route === '#/premium' ? 'Premium / Elite | SocialBoost' : 'Mijn Leonida | SocialBoost';
      document.title = title;
      window.setTimeout(() => {
        if (sbLoc.hash.split('?')[0] === route) document.title = title;
      }, 850);
    }
  }
  window.addEventListener('hashchange', syncMyLeonidaShell);
  window.addEventListener('sbroute', syncMyLeonidaShell);

  // ---- SocialBoost Intel (daily feeds) and GTA VI auto content, ported from the content-hub branch ----
  let gta6AutoContentPromise = null;
  function loadGta6AutoContent() {
    const readyApi = window.SocialBoostGta6Content || window.SocialBoostAutoContent;
    if (readyApi) return Promise.resolve(readyApi);
    if (gta6AutoContentPromise) return gta6AutoContentPromise;
    if (!document.querySelector('link[data-sb-auto-content-css]')) {
      const css = document.createElement('link');
      css.rel = 'stylesheet';
      css.href = '/auto-content.css?v=20261219-auto-feed-v1';
      css.dataset.sbAutoContentCss = 'true';
      document.head.appendChild(css);
    }
    gta6AutoContentPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = '/auto-content.js?v=20261219-auto-feed-v1';
      script.async = true;
      script.dataset.sbAutoContent = 'true';
      script.onload = () => {
        const api = window.SocialBoostGta6Content || window.SocialBoostAutoContent;
        if (api) resolve(api);
        else reject(new Error('De GTA VI-contentfeed kon niet worden gestart.'));
      };
      script.onerror = () => {
        gta6AutoContentPromise = null;
        reject(new Error('De GTA VI-contentfeed kon niet worden geladen.'));
      };
      document.head.appendChild(script);
    });
    return gta6AutoContentPromise;
  }

  function renderGta6Glitches(params) {
    view.innerHTML = '<main class="sb-auto-page"><div class="sb-auto-empty"><strong>Glitches & Updates worden geladen…</strong><p>De aparte GTA VI-feed wordt opgehaald.</p></div></main>';
    loadGta6AutoContent()
      .then(api => api.render(view, params || new URLSearchParams(location.hash.split('?')[1] || '')))
      .catch(error => {
        view.innerHTML = '<main class="sb-auto-page"><div class="sb-auto-empty" role="alert"><strong>Glitches & Updates zijn tijdelijk niet beschikbaar.</strong><p>' + String(error.message || 'Probeer het later opnieuw.') + '</p></div></main>';
      });
  }

  // The GTA VI homepage preview uses its own data/ feeds, separate from SocialBoost Intel.
  function mountGta6HomePreview() {
    let slot = view.querySelector('#home-auto-content-slot,[data-sb-auto-home-slot]');
    if (!slot) {
      slot = document.createElement('div');
      slot.id = 'home-auto-content-slot';
      slot.dataset.sbAutoHomeSlot = 'true';
      const anchor = view.querySelector('.whats-new') || view.querySelector('.next-up') || view.querySelector('.play-along');
      if (anchor) anchor.insertAdjacentElement('afterend', slot);
      else view.appendChild(slot);
    }
    loadGta6AutoContent().catch(() => {});
  }
  /* global AFTER_RENDER */
  if (typeof AFTER_RENDER !== 'undefined' && Array.isArray(AFTER_RENDER)) {
    AFTER_RENDER.push((page) => { if (page === 'home') mountGta6HomePreview(); });
  }
  // The app can render Home before this extension script finishes loading.
  if (document.body.dataset.page === 'home') requestAnimationFrame(mountGta6HomePreview);


  // ---- Intel missions on the SocialBoost Intel hub: tick items for +5 XP (max 6 per day) ----
  const INTEL_DAILY_LIMIT = 6;
  const intelToday = () => new Date().toISOString().slice(0, 10);
  const intelDays = () => { try { return JSON.parse(window.localStorage.getItem('sb-intel-days') || '{}') || {}; } catch (e) { return {}; } };
  const intelTodayList = () => { const d = intelDays(); return Array.isArray(d[intelToday()]) ? d[intelToday()] : []; };
  const intelRecord = (key) => { const t = intelToday(); const d = {}; d[t] = Array.from(new Set([...(intelDays()[t] || []), key])); try { window.localStorage.setItem('sb-intel-days', JSON.stringify(d)); } catch (e) { /* storage blocked */ } };
  const intelIsTicked = (key) => { try { return Boolean(window.UserStore && window.UserStore.ticked('guide-checks', key)); } catch (e) { return false; } };
  const intelKeyOf = (raw) => { const text = String(raw || 'item'); let h = 0; for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0; return 'intel-' + text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(-56) + '-' + h.toString(36); };
  function intelRefresh(root) {
    const panel = root.querySelector('#sb-intel-mission');
    const n = Math.min(INTEL_DAILY_LIMIT, intelTodayList().length);
    if (panel) {
      panel.querySelector('[data-intel-count]').textContent = n + ' / ' + INTEL_DAILY_LIMIT;
      panel.querySelector('.sb-intel-meter span').style.width = Math.round(n / INTEL_DAILY_LIMIT * 100) + '%';
      panel.querySelector('[data-intel-xp]').textContent = '+' + (n * 5) + ' XP vandaag';
    }
    root.querySelectorAll('.sb-intel-tick').forEach((button) => {
      const done = intelIsTicked(button.dataset.key);
      const full = !done && intelTodayList().length >= INTEL_DAILY_LIMIT;
      button.disabled = done || full;
      button.setAttribute('aria-pressed', String(done));
      button.textContent = done ? 'Gedaan ✓' : full ? 'Daglimiet bereikt' : 'Vink af · +5 XP';
      button.classList.toggle('is-done', done);
    });
  }
  function intelMount(root) {
    if (!root || !root.isConnected) return;
    const hubMain = root.querySelector('.sb-content-hub') || root;
    if (!root.querySelector('#sb-intel-mission')) {
      const focus = /mission=guide_step/.test(window.location.hash + window.location.search);
      const panel = document.createElement('section');
      panel.id = 'sb-intel-mission';
      panel.className = 'sb-intel-mission' + (focus ? ' is-focus' : '');
      panel.innerHTML = '<div><span class="sb-ch-kicker">JOUW MISSIE VANDAAG</span><h2>Lees of bekijk 6 Intel-items</h2>' +
        '<p>Vink een item af als je het hebt gelezen of bekeken. Elke stap levert 5 XP op, maximaal 6 per dag (30 XP). Je voortgang wordt bij je account bewaard.</p>' +
        '<p class="sb-intel-note" data-intel-note>Met een gratis account bewaar je XP en levels.</p></div>' +
        '<div class="sb-intel-progress"><strong data-intel-count>0 / 6</strong><div class="sb-intel-meter" role="progressbar" aria-valuemin="0" aria-valuemax="6"><span></span></div><small data-intel-xp>+0 XP vandaag</small><a class="sb-intel-back" href="#/players">Terug naar Mijn Leonida</a></div>';
      const hero = hubMain.querySelector('.sb-ch-hero');
      if (hero) hero.insertAdjacentElement('afterend', panel); else hubMain.prepend(panel);
      if (focus && panel.scrollIntoView) panel.scrollIntoView({ block: 'start' });
    }
    root.querySelectorAll('.sb-ch-card').forEach((card) => {
      if (card.querySelector('.sb-intel-tick')) return;
      const save = card.querySelector('[data-save-id]');
      const key = intelKeyOf(save ? save.dataset.saveId : (card.querySelector('h3') || {}).textContent);
      const footer = card.querySelector('.sb-ch-card-footer') || card;
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'sb-intel-tick'; button.dataset.key = key; button.textContent = 'Vink af · +5 XP';
      footer.appendChild(button);
      button.addEventListener('click', async () => {
        if (button.disabled || !window.UserStore) return;
        if (intelTodayList().length >= INTEL_DAILY_LIMIT) { intelRefresh(root); return; }
        window.UserStore.tick('guide-checks', key, true);
        intelRecord(key);
        intelRefresh(root);
        const note = root.querySelector('[data-intel-note]');
        const say = (text) => { window.sbPhToast(text); if (note) note.textContent = text; };
        try {
          const r = await window.sbSaveProgress(['guide-checks']);
          if (r.guest) say('Afgevinkt op dit apparaat. Maak een gratis account of log in om de XP te bewaren.');
          else if (r.xpAwarded > 0) say('Opgeslagen · +' + r.xpAwarded + ' XP');
          else say('Opgeslagen. Geen nieuwe XP: deze stap telde al of je daglimiet is bereikt.');
        } catch (error) { say('Afgevinkt, maar opslaan lukte niet: ' + error.message + ' Probeer het later nog eens.'); }
      });
    });
    intelRefresh(root);
  }
  function intelWatch(root) {
    if (!root || root.__sbIntelWatch) return;
    root.__sbIntelWatch = true;
    let queued = false;
    const run = () => { queued = false; try { intelMount(root); } catch (e) { /* never break the hub */ } };
    new window.MutationObserver(() => { if (!queued) { queued = true; window.setTimeout(run, 60); } }).observe(root, { childList: true, subtree: true });
    window.setTimeout(run, 300);
  }

  function renderSocialBoostContent(route='content') {
    document.title='SocialBoost Intel | GTA VI nieuws & ontdekkingen';
    const description=document.querySelector('meta[name="description"]');
    if(description) description.content='Onafhankelijke SocialBoost GTA VI-content: nieuws, glitches, cheats, video’s en ontdekkingen.';
    view.innerHTML='<div class="sb-content-hub-root"><div class="sb-ch-empty"><strong>Content Hub wordt geopend…</strong><p>SocialBoost haalt de nieuwste intel op.</p></div></div>';
    const root=view.querySelector('.sb-content-hub-root');
    intelWatch(root);
    if(window.SocialBoostContentHub) window.SocialBoostContentHub.render(root,route);
    else {
      let script=document.querySelector('script[data-socialboost-content]');
      if(!script){script=document.createElement('script');script.dataset.socialboostContent='true';script.src='/socialboost-content.js?v=20261219-1';document.head.appendChild(script);}
      script.addEventListener('load',()=>window.SocialBoostContentHub?.render(root,route),{once:true});
      script.addEventListener('error',()=>{root.innerHTML='<div class="sb-ch-empty is-error"><strong>Content Hub kon niet worden geladen.</strong><p>Ververs de pagina om opnieuw te proberen.</p></div>';},{once:true});
    }
  }

  // The existing XP progression dashboard remains the Players page; My Leonida is an alias.
  const burstSyncAcct = () => [100, 350, 700, 1100].forEach((d) => window.setTimeout(() => window.sbPhSyncAcct && window.sbPhSyncAcct(false), d));
  function renderPlayers() { renderMyLeonida(); syncMyLeonidaShell(); burstSyncAcct(); }
  function renderMyLeonidaPage() { renderMyLeonida(); syncMyLeonidaShell(); burstSyncAcct(); }
  function renderPremiumPage() {
    renderPremium();
    syncMyLeonidaShell();
    window.setTimeout(() => {
      if (sbLoc.hash.split('?')[0] === '#/premium') document.title = 'Premium / Elite | SocialBoost';
    }, 1200);
  }


  // ---- Leonida Start Guide: what's inside, start-up, XP, what's new, questions ----
  function renderStartGuide() {
    const inside = [
      ['map', 'Atlas', 'De Leonida-kaart met locaties en landmarks. Hier begin je met ontdekken.', '#/map'],
      ['book', 'Encyclopedie', 'Personages, voertuigen, bedrijven en locaties, bij elkaar op één plek.', '#/wiki'],
      ['manual', 'Field Manual', 'De uitgebreide handleiding over GTA VI, met bronvermelding per feit.', '#/manual'],
      ['star', 'Mijn Leonida', 'Jouw voortgang: XP, levels, missies, rewards en het pad naar Elite.', '#/players'],
      ['spark', 'Glitches & Updates', 'Dagelijks bijgewerkte clips en nieuws. Video\u2019s laden pas als jij op play drukt.', '#/glitches'],
      ['clip', 'Clips', 'Gecontroleerde clips per categorie, elke dag ververst, met de maker erbij.', '#/clips'],
      ['doc', 'SocialBoost Intel', 'Het laatste GTA VI-nieuws en de nieuwste video in één overzicht.', '#/socialboost-intel']
    ];
    const steps = [
      ['Weet waar je bent', 'SocialBoost Leonida is een onofficiële fansite over GTA VI. Alles hier is gemaakt door fans, niet door Rockstar.'],
      ['Open de kaart', 'Zoek een plek in de Atlas en open de details. Elke geldige ontdekking telt.'],
      ['Houd je ontdekkingen bij', 'Vink collectibles en gidsstappen af in de tracker. Dat blijft bewaard in Mijn Leonida.'],
      ['Open Mijn Leonida', 'Op Vandaag zie je je level, je missies en je beste volgende stap.'],
      ['Verdien XP', 'Ontdekken, verzamelen, gidsen volgen, trophies en challenges leveren XP op. De tabel hieronder laat per actie zien hoeveel.'],
      ['Speel beloningen vrij', 'Elk level brengt je dichter bij een reward. Er zijn 15 rewards, van een eerste badge tot Syndicate.'],
      ['Maak een account', 'Met een gratis account bewaren we je XP en voortgang, ook op een ander apparaat. Zonder account kijk je rond.']
    ];
    const xp = [
      ['Ontdekking', 10, 'max. 5 per dag'], ['Collectible', 5, 'max. 10 per dag'], ['Gidsstap', 5, 'max. 6 per dag'],
      ['Challenge', 10, 'max. 5 per dag'], ['Trophy', 20, 'geen dagelijks maximum'], ['Dagelijks inloggen', 5, 'één keer per dag']
    ];
    const news = [
      ['21 dec 2026', 'Inloggen', 'De inlogknop werkt weer en toont duidelijk wat er misgaat, in het Nederlands.'],
      ['21 dec 2026', 'Start Guide', 'Deze pagina: uitleg over wat er is, hoe je begint en hoe XP werkt.'],
      ['20 dec 2026', 'Account en Community', 'Duidelijke inlogstatus, een eigen venster om in te loggen of een account te maken en Community in dezelfde stijl.'],
      ['20 dec 2026', 'Profiel', 'Nieuwe avatars in lijnstijl en een overzicht van je behaalde prestaties.'],
      ['20 dec 2026', 'Glitches & Updates', 'Dagelijks bijgewerkte clips en nieuws, met privacyvriendelijke video\u2019s.'],
      ['20 dec 2026', 'Mobiel', 'Het menu werkt weer op telefoon en het wiki-bestand laadt veel sneller.']
    ];
    const faq = [
      ['Wat is Mijn Leonida?', 'Je persoonlijke plek binnen SocialBoost Leonida. Je ziet je level, je XP, je missies en je rewards, en je bouwt je profiel op.'],
      ['Hoe verdien ik XP?', 'Door te ontdekken, collectibles af te vinken, gidsstappen te voltooien, trophies te halen en challenges af te ronden. Per actie staan de punten in de tabel hierboven.'],
      ['Kan ik dubbele XP krijgen voor hetzelfde item?', 'Nee. Elk item levert maar één keer XP op, en de server controleert dat. Je kunt je XP dus niet vanaf je eigen browser aanpassen.'],
      ['Wat zijn de dagelijkse missies?', 'Elke dag staan er drie missies klaar. Ze verversen om middernacht UTC en je rondt ze af door gewone acties op de site te doen.'],
      ['Wat is een streak?', 'Een streak telt dagen waarop je actief was. Het dagelijkse inlogmoment geeft 5 XP, één keer per dag.'],
      ['Hoe werken levels en rewards?', 'Er zijn 50 levels. Op bepaalde levels speel je een van de 15 rewards vrij, zoals badges en profielaccenten. Je level gaat nooit omlaag en je XP vervalt niet.'],
      ['Wat is Elite?', 'Elite verdien je door te spelen. Je bereikt het bij level 35 (Syndicate). Je kunt het niet kopen en gratis spelers kunnen level 50 halen.'],
      ['Wat is het verschil tussen Story Mode en GTA Online?', 'Story Mode is nu beschikbaar. GTA Online staat als "Binnenkort" in Mijn Leonida en krijgt zijn eigen voortgang, los van Story Mode.'],
      ['Wat betekenen Jason, Lucia en Shared?', 'Je ontdekkingen worden per personage bijgehouden: Jason, Lucia of Shared. Je XP en level blijven één totaal voor je hele account.'],
      ['Heb ik een account nodig?', 'Om rond te kijken niet. Om XP te verdienen en je voortgang te bewaren wel. Het account is gratis.'],
      ['Waar wordt mijn voortgang opgeslagen?', 'Zonder account alleen in je eigen browser. Met account op de server, gekoppeld aan jouw profiel, zodat je op elk apparaat verder kunt.'],
      ['Wat gebeurt er met mijn privacy?', 'Je profiel is standaard privé. Jij bepaalt wat je deelt met Community. Statistieken meten we alleen na jouw toestemming, en YouTube laadt pas na jouw klik op play.'],
      ['Hoe gebruik ik de Atlas?', 'Open de kaart, kies een plek en bekijk de details. Via de zoekbalk bovenin vind je ook personages, voertuigen en bedrijven.'],
      ['Wat zijn collectibles?', 'Verzamelobjecten in Leonida. In de Collectible Tracker vink je af wat je hebt gevonden, en elk nieuw object levert XP op.'],
      ['Is deze informatie officieel?', 'Niet alles. We geven bij nieuws en clips aan wat officieel is en wat uit de community komt. Community-informatie is niet door Rockstar bevestigd.']
    ];
    const manual = [
      ['Beginnen met Leonida', 'Wat is Leonida en waar start je?', '#/leonida-start'],
      ['Atlas en locaties', 'Kaart, plekken en landmarks.', '#/map'],
      ['Collectibles', 'Wat je kunt vinden en hoe je het bijhoudt.', '#/tracker'],
      ['Geheimen en glitches', 'Clips en updates, met bron en status.', '#/glitches'],
      ['Trophies en achievements', 'Wat je kunt halen en wat het oplevert.', '#/trophies'],
      ['XP en levels', 'Hoe je groeit, tot en met Elite.', '#/players'],
      ['GTA VI-handleiding', 'Het volledige Field Manual met bronnen.', '#/manual'],
      ['Account en privacy', 'Wat we bewaren en wat jij deelt.', '#/players']
    ];
    const stars = [[10, 'Streetwise'], [20, 'Veteran'], [25, 'Kingpin'], [30, 'High Roller'], [35, 'Syndicate']];
    view.innerHTML = '<main class="sb-guide" translate="no" aria-labelledby="sb-guide-title">'
      + '<header class="sb-guide-hero"><span class="sb-guide-kicker">LEONIDA START GUIDE</span><h1 id="sb-guide-title">Begin hier. Leonida ontdek je zelf.</h1>'
      + '<p>Een onofficiële GTA VI-fansite met een kaart, een encyclopedie en jouw eigen voortgang. In vijf minuten weet je hoe het werkt.</p>'
      + '<div class="sb-guide-cta"><a class="btn btn-primary" href="#/players">Start in Mijn Leonida</a><a class="btn" href="#/map">Open de kaart</a></div></header>'
      + '<section class="sb-guide-section" aria-labelledby="sb-guide-inside"><h2 id="sb-guide-inside">Wat zit er in?</h2><div class="sb-guide-cards">'
      + inside.map(([ic, t, d, h]) => '<a class="sb-guide-card" href="' + h + '"><strong>' + esc(t) + '</strong><span>' + esc(d) + '</span><em>Openen →</em></a>').join('') + '</div></section>'
      + '<section class="sb-guide-section" aria-labelledby="sb-guide-start"><h2 id="sb-guide-start">In 7 stappen op weg</h2><ol class="sb-guide-steps">'
      + steps.map(([t, d]) => '<li><strong>' + esc(t) + '</strong><span>' + esc(d) + '</span></li>').join('') + '</ol></section>'
      + '<section class="sb-guide-section" aria-labelledby="sb-guide-xp"><h2 id="sb-guide-xp">Zo verdien je XP</h2><div class="sb-guide-xp">'
      + xp.map(([t, v, n]) => '<div><b>+' + v + '</b><strong>' + esc(t) + '</strong><small>' + esc(n) + '</small></div>').join('') + '</div>'
      + '<p class="sb-guide-note">Elite verdien je door te spelen, nooit door te betalen. Het kost niets om level 50 te halen.</p></section>'
      + '<section class="sb-guide-section" aria-labelledby="sb-guide-elite"><h2 id="sb-guide-elite">Je weg naar Elite</h2><ol class="sb-guide-stars">'
      + stars.map(([l, t]) => '<li' + (l === 35 ? ' class="is-elite"' : '') + '><b>Level ' + l + '</b><span>' + esc(t) + '</span>' + (l === 35 ? '<em>Elite</em>' : '') + '</li>').join('') + '</ol>'
      + '<p class="sb-guide-note">Level 35 (Syndicate) is de Elite-status. Je verdient hem alleen met XP. Daarna loop je door tot level 50.</p></section>'
      + '<section class="sb-guide-section" aria-labelledby="sb-guide-manual"><h2 id="sb-guide-manual">Field Manual: waar vind je wat?</h2><div class="sb-guide-cards sb-guide-cards-small">'
      + manual.map(([t, d, h]) => '<a class="sb-guide-card" href="' + h + '"><strong>' + esc(t) + '</strong><span>' + esc(d) + '</span></a>').join('') + '</div></section>'
      + '<section class="sb-guide-section" aria-labelledby="sb-guide-new"><h2 id="sb-guide-new">Wat is er nieuw?</h2><ul class="sb-guide-news">'
      + news.map(([d, t, x]) => '<li><time>' + esc(d) + '</time><strong>' + esc(t) + '</strong><span>' + esc(x) + '</span></li>').join('') + '</ul></section>'
      + '<section class="sb-guide-section" aria-labelledby="sb-guide-faq"><h2 id="sb-guide-faq">Vragen</h2><div class="sb-guide-faq">'
      + faq.map(([q, a]) => '<details><summary>' + esc(q) + '</summary><p>' + esc(a) + '</p></details>').join('') + '</div></section>'
      + '<p class="sb-guide-disclaimer">SocialBoost Leonida is een onofficieel fanproject en is niet gelieerd aan Rockstar Games of Take-Two Interactive.</p></main>';
    document.title = 'Leonida Start Guide | SocialBoost';
    window.scrollTo(0, 0);
  }
  EXTRA_PAGES['leonida-start'] = renderStartGuide;
  if (typeof AFTER_RENDER !== 'undefined' && Array.isArray(AFTER_RENDER)) {
    AFTER_RENDER.push((page) => {
      if (page !== 'home') return;
      const actions = view.querySelector('.hero-actions');
      if (actions && !actions.querySelector('[data-sb-start]')) {
        const a = document.createElement('a'); a.className = 'btn'; a.href = '#/leonida-start'; a.dataset.sbStart = 'true'; a.textContent = 'Ontdek Leonida';
        if (actions.children[1]) actions.children[1].after(a);
        else actions.append(a);
      }
    });
  }

  syncMyLeonidaShell();

  // ---- Persistent account bar (login status on every Mijn Leonida tab) ----
  window.sbPhToast = function sbPhToast(text) {
    const old = document.getElementById('sb-ph-toast'); if (old) old.remove();
    const el = document.createElement('div'); el.id = 'sb-ph-toast'; el.className = 'sb-ph-toast'; el.setAttribute('role', 'status'); el.textContent = text;
    document.body.appendChild(el); window.setTimeout(() => el.classList.add('is-on'), 20);
    window.setTimeout(() => { el.classList.remove('is-on'); window.setTimeout(() => el.remove(), 400); }, 4200);
  };

  // ---- Progress save + active-mission bar (shared by Intel, map, tracker, challenges) ----
  window.sbSyncParts = ['favourites','favourite-pins','collections','discovered','discovered-scoped','collectible-ticks','guide-checks','routes','journal','weapon-locker','garage','trophies-earned','cheats-done','challenges-done','map-markers'];
  window.sbSaveProgress = async function sbSaveProgress(onlyParts) {
    const sess = await sbFetch('/api/v1/session', { credentials: 'same-origin', cache: 'no-store' }).then(r => r.json()).catch(() => null);
    if (!sess || !sess.ok || !sess.data || !sess.data.authenticated) return { guest: true, xpAwarded: 0 };
    const csrf = sess.data.csrfToken || '';
    const call = async (path, body, method) => {
      const r = await sbFetch('/api/v1/' + path, { method, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) { const e = new Error((j.error && j.error.message) || 'Opslaan is niet gelukt.'); e.code = j.error && j.error.code; throw e; }
      return j.data || {};
    };
    const progress = {};
    (onlyParts || window.sbSyncParts).forEach(part => {
      let v;
      try { v = typeof UserStore !== 'undefined' && UserStore ? UserStore.get(part, null) : null; } catch (e) { v = null; }
      if (v && typeof v === 'object' && (Array.isArray(v) ? v.length : Object.keys(v).length)) progress[part] = v;
    });
    if (!Object.keys(progress).length) return { guest: false, xpAwarded: 0, empty: true };
    const preview = await call('progress/preview', { progress }, 'POST');
    const result = await call('progress', { progress, expectedRevision: preview.revision }, 'PUT');
    return { guest: false, xpAwarded: Number(result.xpAwarded || 0), result };
  };
  const MISSION_COPY = {
    discovery: ['Ontdek een locatie op de kaart', '+10 XP per ontdekking'],
    collectible: ['Vink een collectible af in de tracker', '+5 XP per collectible'],
    challenge: ['Rond een uitdaging af', '+10 XP per uitdaging'],
    guide_step: ['Vink een Intel-stap af', '+5 XP per stap, max. 6 per dag']
  };
  const missionFromHash = () => {
    const m = (location.hash.split('?')[1] || '').match(/(?:^|&)mission=(discovery|collectible|challenge|guide_step)(?:&|$)/);
    return m ? m[1] : null;
  };
  const renderMissionBar = () => {
    let type = missionFromHash();
    const route = location.hash.replace(/^#\/?/, '').split('?')[0].split('/')[0];
    if (type) { try { window.sessionStorage.setItem('sb-mission', type); } catch (e) { /* private mode */ } }
    else { try { type = window.sessionStorage.getItem('sb-mission'); } catch (e) { type = null; } }
    let bar = document.getElementById('sb-mission-bar');
    if (!type || route === 'players' || route === 'my-leonida' || route === '' || !MISSION_COPY[type]) { if (bar) bar.remove(); return; }
    if (route === 'socialboost-intel') { if (bar) bar.remove(); return; }
    if (!bar) { bar = document.createElement('aside'); bar.id = 'sb-mission-bar'; bar.className = 'sb-mission-bar'; bar.setAttribute('aria-label', 'Actieve missie'); document.body.appendChild(bar); }
    bar.innerHTML = '<div><strong>Missie actief</strong><span>' + MISSION_COPY[type][0] + ' · ' + MISSION_COPY[type][1] + '</span></div>' +
      '<div class="sb-mission-actions"><button type="button" data-mission-save>Sla voortgang op</button><a href="#/players">Mijn Leonida</a><button type="button" data-mission-close aria-label="Sluit missiebalk">×</button></div>';
    bar.querySelector('[data-mission-close]').onclick = () => { try { window.sessionStorage.removeItem('sb-mission'); } catch (e) { /* ignore */ } bar.remove(); };
    bar.querySelector('[data-mission-save]').onclick = async (ev) => {
      const b = ev.currentTarget; b.disabled = true; b.textContent = 'Opslaan…';
      try {
        const r = await window.sbSaveProgress();
        window.sbPhToast(r.guest ? 'Log in met een gratis account om XP te bewaren.' : r.empty ? 'Nog niets om op te slaan. Voltooi eerst een opdracht.' : (r.xpAwarded ? 'Opgeslagen · +' + r.xpAwarded + ' XP' : 'Opgeslagen · geen nieuwe XP (al ontvangen of daglimiet bereikt)'));
      } catch (e) { window.sbPhToast(e.message); }
      b.disabled = false; b.textContent = 'Sla voortgang op';
    };
  };
  window.addEventListener('hashchange', () => window.setTimeout(renderMissionBar, 50));
  window.addEventListener('sbroute', () => window.setTimeout(renderMissionBar, 50));
  window.setTimeout(renderMissionBar, 800);


  // Field Manual and Intel share one server limit of 6 guide steps per day: count every new guide tick.
  (function watchGuideChecks() {
    const SNAP = 'sb-guide-snap-v1';
    const keysNow = () => { try { return Object.keys(window.UserStore.get('guide-checks', {}) || {}); } catch (e) { return null; } };
    const readSnap = () => { try { const v = JSON.parse(window.localStorage.getItem(SNAP) || 'null'); return Array.isArray(v) ? v : null; } catch (e) { return null; } };
    const writeSnap = (keys) => { try { window.localStorage.setItem(SNAP, JSON.stringify(keys)); } catch (e) { /* storage blocked */ } };
    const check = () => {
      const now = keysNow(); if (!now) return;
      const before = readSnap();
      if (before && !window.__sbRestoring) {
        const known = new Set(before);
        now.filter(k => !known.has(k)).forEach(k => { if (typeof intelRecord === 'function') intelRecord(k); });
      }
      writeSnap(now);
      document.querySelectorAll('.sb-content-hub-root').forEach(r => { if (typeof intelRefresh === 'function') intelRefresh(r); });
    };
    const start = () => { if (!window.UserStore || typeof window.UserStore.onChange !== 'function') { window.setTimeout(start, 700); return; } if (!readSnap()) { const n = keysNow(); if (n) writeSnap(n); } window.UserStore.onChange((part) => { if (part === 'guide-checks' || part === '*') check(); }); };
    window.setTimeout(start, 600);
  })();

  window.sbPhSyncAcct = function sbPhSyncAcct(announce) {
    const bar = document.getElementById('sb-ph-acct'); if (!bar) return;
    const session = document.getElementById('sb-ph-session');
    const authed = !!session && !session.hidden;
    const wasAuthed = bar.dataset.state === 'user';
    bar.dataset.state = authed ? 'user' : 'guest';
    const headerAccount = document.querySelector('.sb-ph-reference-account');
    if (headerAccount && !headerAccount.children.length) headerAccount.textContent = authed ? '\u2713 Ingelogd' : 'Inloggen';
    bar.querySelector('.sb-ph-acct-guest').hidden = authed;
    bar.querySelector('.sb-ph-acct-user').hidden = !authed;
    if (!authed) { const m = document.getElementById('sb-ph-acct-menu'); if (m) m.hidden = true; const gr = document.querySelector('.sb-playerhub'); if (gr) gr.classList.remove('sb-ph-authed', 'sb-ph-onb-open'); return; }
    const txt = (id) => (document.getElementById(id)?.textContent || '').trim();
    const name = txt('sb-ph-profile-name') || (document.querySelector('.sb-ph-journey-account')?.firstChild?.textContent || '').trim();
    if (name) document.getElementById('sb-ph-acct-name').textContent = name;
    const level = txt('sb-ph-command-level'), xp = txt('sb-ph-command-xp');
    if (level) document.getElementById('sb-ph-acct-sub').textContent = 'Level ' + level + (xp ? ' · ' + xp.replace(/\s*XP\s*$/i, '') + ' XP' : '');
    const av = document.querySelector('.sb-ph-hero-row .sb-ph-avatar, .sb-ph-profile-main .sb-ph-avatar');
    if (av) { const t = document.getElementById('sb-ph-acct-avatar'); t.innerHTML = av.innerHTML; }
    document.getElementById('sb-ph-acct-email').textContent = txt('sb-ph-session-email');
    const admin = document.getElementById('sb-ph-session-admin');
    document.getElementById('sb-ph-acct-badge').hidden = !admin || admin.hidden;
    (function calmLayout() {
      const root = document.querySelector('.sb-playerhub'); if (!root) return;
      root.classList.add('sb-ph-authed');
      const onb = document.getElementById('player-overview');
      const onbOpen = !!onb && !!onb.querySelector('.sb-ph-onboarding-item:not(.is-done)');
      root.classList.toggle('sb-ph-onb-open', onbOpen);
      const userBlock = bar.querySelector('.sb-ph-acct-user');
      if (userBlock && !document.getElementById('sb-ph-acct-help')) {
        const help = document.createElement('button');
        help.type = 'button'; help.id = 'sb-ph-acct-help'; help.className = 'sb-ph-acct-help'; help.setAttribute('aria-label', 'Start rondleiding'); help.title = 'Start rondleiding'; help.textContent = '?';
        help.addEventListener('click', () => { const open = document.getElementById('sb-ph-help-open') || document.getElementById('sb-ph-reference-tour'); if (open) open.click(); });
        userBlock.appendChild(help);
      }
      const hist = document.querySelector('.sb-ph-xp-history');
      if (hist && !document.getElementById('sb-ph-weekly')) {
        const sec = document.createElement('section');
        sec.id = 'sb-ph-weekly'; sec.className = 'sb-ph-weekly'; sec.setAttribute('aria-labelledby', 'sb-ph-weekly-title');
        sec.innerHTML = '<div class="sb-ph-xp-history-heading"><div><span class="sb-ph-eyebrow">COMMUNITY · DEZE WEEK</span><h2 id="sb-ph-weekly-title">Weekranglijst</h2><p>Alleen spelers met een openbaar profiel staan erin. Je eigen profiel blijft privé tot jij het deelt.</p></div></div><div id="sb-ph-weekly-list" aria-live="polite"><p class="sb-ph-xp-history-empty">Ranglijst laden…</p></div>';
        hist.insertAdjacentElement('afterend', sec);
        const list = sec.querySelector('#sb-ph-weekly-list');
        const load = () => {
          list.innerHTML = '<p class="sb-ph-xp-history-empty">Ranglijst laden…</p>';
          sbFetch('/api/v1/community/leaderboard', { credentials: 'same-origin', cache: 'no-store' }).then(r => r.json()).then(j => {
            if (!j || !j.ok) throw new Error('x');
            const players = (j.data && j.data.players) || [];
            const mine = Number((j.data && j.data.myWeeklyXp) || 0);
            const esc2 = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
            list.innerHTML = (players.length ? '<ol class="sb-ph-weekly-list">' + players.map((pl, i) => '<li><b>' + (i + 1) + '</b><span>' + esc2(pl.gamertag) + '</span><em>' + Number(pl.weeklyXp).toLocaleString('nl-NL') + ' XP</em></li>').join('') + '</ol>' : '<p class="sb-ph-xp-history-empty">Er staan deze week nog geen openbare spelers in de lijst. Deel je profiel via Profiel om mee te doen.</p>') + '<p class="sb-ph-weekly-mine">Jouw XP deze week: <strong>' + mine.toLocaleString('nl-NL') + '</strong></p>';
          }).catch(() => { list.innerHTML = '<p class="sb-ph-xp-history-empty">De ranglijst laadt nu niet. <button type="button" class="sb-ph-retry-missions">Probeer opnieuw</button></p>'; list.querySelector('button').addEventListener('click', load); });
        };
        load();
      }
      [['.sb-ph-jstats', 260, 'Alle statistieken'], ['.sb-ph-districts', 260, 'Alle gebieden'], ['#player-rewards', 480, 'Alle beloningen'], ['#player-account', 420, 'Meer accountopties']].forEach(([sel, h, label]) => {
        const el = document.querySelector(sel);
        if (!el || el.dataset.sbFold) return;
        el.dataset.sbFold = '1';
        el.classList.add('sb-ph-fold', 'is-folded');
        el.style.setProperty('--sb-fold-h', h + 'px');
        const btn = document.createElement('button');
        btn.type = 'button'; btn.className = 'sb-ph-fold-toggle'; btn.textContent = label; btn.setAttribute('aria-expanded', 'false');
        btn.addEventListener('click', () => { const open = el.classList.toggle('is-folded') === false; btn.setAttribute('aria-expanded', String(open)); btn.textContent = open ? 'Minder tonen' : label; });
        el.insertAdjacentElement('afterend', btn);
      });
      const heroEl = document.getElementById('sb-ph-prog-hero');
      if (heroEl && heroEl.parentNode) {
        const action = onbOpen ? onb : document.getElementById('sb-ph-next-step');
        if (action && heroEl.nextElementSibling !== action) heroEl.insertAdjacentElement('afterend', action);
      }
      const snap = window.__sbPlayerProgressionSnapshot;
      const pct = snap && Number.isFinite(Number(snap.progressPercent)) ? Math.max(0, Math.min(100, Number(snap.progressPercent))) : 0;
      bar.style.setProperty('--sb-pct', String(pct));
    })();
    if (window.__sbJustLoggedIn) { window.sbPhToast('Welkom terug, ' + (name || 'speler') + '. Je voortgang is geladen.'); window.__sbJustLoggedIn = false; }
  };
  (function bindAcctBar() {
    document.addEventListener('click', (event) => {
      const chip = event.target.closest('#sb-ph-acct-chip');
      const menu = document.getElementById('sb-ph-acct-menu');
      if (chip && menu) { menu.hidden = !menu.hidden; chip.setAttribute('aria-expanded', String(!menu.hidden)); return; }
      const go = event.target.closest('[data-acct-go]');
      if (go) {
        if (menu) menu.hidden = true;
        document.getElementById('sb-ph-acct-chip')?.setAttribute('aria-expanded', 'false');
        const what = go.dataset.acctGo;
        if (what === 'profile') document.querySelector('.sb-ph-tabs [data-screen-go="profile"]')?.click();
        else if (what === 'community') document.getElementById('sb-ph-session-community')?.click();
        else if (what === 'logout') document.getElementById('sb-ph-logout')?.click();
        return;
      }
      if (menu && !menu.hidden && !event.target.closest('#sb-ph-acct')) { menu.hidden = true; document.getElementById('sb-ph-acct-chip')?.setAttribute('aria-expanded', 'false'); }
    });
    document.addEventListener('keydown', (event) => { if (event.key === 'Escape') { const m = document.getElementById('sb-ph-acct-menu'); if (m && !m.hidden) { m.hidden = true; document.getElementById('sb-ph-acct-chip')?.focus(); } } });
    window.setInterval(() => window.sbPhSyncAcct && window.sbPhSyncAcct(false), 1500);
  })();
  EXTRA_PAGES.myLeonida = renderMyLeonidaPage;
  EXTRA_PAGES.players = renderPlayers;
  EXTRA_PAGES.premium = renderPremiumPage;
  EXTRA_PAGES.glitches = (a, b, params) => renderGta6Glitches(params);
  window.__sbGlitchesAuto = EXTRA_PAGES.glitches;
  EXTRA_PAGES.news = () => renderSocialBoostContent('news');
  EXTRA_PAGES['socialboost-intel'] = () => renderSocialBoostContent('content');
  EXTRA_PAGES['socialboost-news'] = () => renderSocialBoostContent('news');
  // Race: when this script registers after the first route was drawn, the page shows "not found". Draw it again.
  const redrawIfMissed = () => {
    try {
      const v = document.getElementById('view');
      const mine = /(players|premium|leonida-start|glitches|news|socialboost-intel|socialboost-news)/.test(window.location.pathname + window.location.hash);
      if (v && mine && /Die pagina bestaat niet|That page doesn.t exist|page doesn.t exist/i.test(v.innerText || '') && typeof window.route === 'function') window.route();
    } catch (err) { /* geen herlaad nodig */ }
  };
  [150, 700, 2000].forEach(ms => window.setTimeout(redrawIfMissed, ms));
  EXTRA_PAGES['socialboost-glitches'] = () => renderSocialBoostContent('glitches');
  EXTRA_PAGES['socialboost-cheats'] = () => renderSocialBoostContent('cheats');
  EXTRA_PAGES['socialboost-videos'] = () => renderSocialBoostContent('videos');
  EXTRA_PAGES['socialboost-saved'] = () => renderSocialBoostContent('saved');
  // Cold loads can render the router once before these pages exist, which shows the "Wasted" not-found page.
  // When that happened, render the current route again now that the pages are registered.
  [0, 600, 2000, 4500].forEach((delay) => window.setTimeout(() => {
    const notFound = /^Wasted/i.test(document.title || '') || /^wasted$/i.test((document.querySelector('.page-head h1') || {}).textContent || '');
    if (!notFound) return;
    const key = (window.SBR && window.SBR.hash ? window.SBR.hash() : location.hash).replace(/^#\/?/, '').split('?')[0].split('/')[0];
    if (!key || typeof EXTRA_PAGES[key] !== 'function') return;
    window.dispatchEvent(new window.Event('sbroute'));
    window.dispatchEvent(new window.Event('hashchange'));
  }, delay));

  const makePlayerHubLink = (iconClass, route = 'players', label = 'Mijn Leonida') => {
    const link = document.createElement('a');
    link.href = route === 'players' ? '#players' : '#/' + route;
    link.dataset.route = route;
    link.dataset.socialboostLink = route;
    link.title = label;
    link.setAttribute('aria-label', label);
    const iconPath = route === 'socialboost-intel'
      ? '<path d="M5 3h10l4 4v14H5z"></path><path d="M15 3v5h5M8 12h8M8 16h8"></path>'
      : route === 'glitches'
        ? '<path d="m12 2 2 7 7 3-7 3-2 7-2-7-7-3 7-3z"></path>'
        : '<path d="M12 3.2 14.7 8.7 20.8 9.6 16.4 13.9 17.4 20 12 17.1 6.6 20 7.6 13.9 3.2 9.6 9.3 8.7z"></path><circle cx="12" cy="11.5" r="2.1"></circle>';
    link.innerHTML = '<svg class="' + iconClass + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + iconPath + '</svg><span>' + label + '</span>';
    return link;
  };
  const addPlayerHubLink = (container, iconClass, route, label) => {
    if (!container || container.querySelector('[data-socialboost-link="' + route + '"]')) return;
    container.appendChild(makePlayerHubLink(iconClass, route, label));
  };

  // Keep Mijn Leonida reachable from both the primary navigation and the persistent sidebar.
  const primaryNav = document.getElementById('nav');
  if (primaryNav && !primaryNav.querySelector('[data-route="players"]')) {
    const more = document.getElementById('nav-more');
    primaryNav.insertBefore(makePlayerHubLink('nav-icon'), more || null);
  }
  if (primaryNav) {
    const moreBtn = document.getElementById('nav-more');
    ['socialboost-intel:SocialBoost Intel','glitches:Glitches & Updates'].forEach(item => {
      const [route, label] = item.split(':');
      if (primaryNav.querySelector('[data-socialboost-link="' + route + '"]')) return;
      primaryNav.insertBefore(makePlayerHubLink('nav-icon', route, label), moreBtn || null);
    });
  }

  const sideNav = document.querySelector('.side-scroll');
  const primarySideGroup = sideNav?.querySelector('#side-links-0');
  if (primarySideGroup && !primarySideGroup.querySelector('[data-route="my-leonida"]')) {
    primarySideGroup.appendChild(makePlayerHubLink('i side-ico'));
  }
  if (primarySideGroup) {
    addPlayerHubLink(primarySideGroup, 'i side-ico', 'socialboost-intel', 'SocialBoost Intel');
    addPlayerHubLink(primarySideGroup, 'i side-ico', 'glitches', 'Glitches & Updates');
  }

  const menu = document.getElementById('nav-more-menu');
  if (menu && !menu.querySelector('[data-route="my-leonida"]')) menu.insertBefore(makePlayerHubLink('mega-icon'), menu.firstChild);
  if (menu) {
    addPlayerHubLink(menu, 'mega-icon', 'socialboost-intel', 'SocialBoost Intel');
    addPlayerHubLink(menu, 'mega-icon', 'glitches', 'Glitches & Updates');
  }
})();

/* Staging-only: trigger automated Chromium inspection of the deployed Player Hub. */

/* Browser inspection runner compatibility fix. */

// Phase 3: separate Story Mode and GTA Online presentation without inventing game data.

/* Staging release marker: approved guided Story Mode UX pass. */

/* ===== Leonida design v1: bovenbalk, mobiele hoofdnavigatie, nieuwe homepage en Mijn Leonida-indeling =====
   Alleen presentatie. XP, levels, beloningen en opslag blijven in de bestaande code en op de server. */
/* global prefs */
(function leonidaDesignV1() {
  if (window.__sbDesignV1) return;
  window.__sbDesignV1 = true;
  const svg = d => '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + d + '</svg>';
  const ICON = {
    home: svg('<path d="M3 11.2 12 3.8l9 7.4"/><path d="M5.4 9.6v10h13.2v-10"/><path d="M10 19.6v-5h4v5"/>'),
    pin: svg('<path d="M12 21s7-5.6 7-11.2A7 7 0 0 0 5 9.8C5 15.4 12 21 12 21z"/><circle cx="12" cy="9.8" r="2.4"/>'),
    book: svg('<path d="M4 5.5C6.6 5 9.4 5.4 12 7c2.6-1.6 5.4-2 8-1.5v13c-2.6-.5-5.4-.1-8 1.5-2.6-1.6-5.4-2-8-1.5z"/><path d="M12 7v13"/>'),
    compass: svg('<circle cx="12" cy="12" r="9"/><path d="m15.6 8.4-2 5.2-5.2 2 2-5.2z"/>'),
    user: svg('<circle cx="12" cy="8.4" r="3.6"/><path d="M4.8 20c.6-3.6 3.6-5.6 7.2-5.6s6.6 2 7.2 5.6"/>'),
    arrow: svg('<path d="M5 12h14M13 6l6 6-6 6"/>'),
    chev: svg('<path d="m9 6 6 6-6 6"/>'),
    bino: svg('<circle cx="7" cy="15" r="3.6"/><circle cx="17" cy="15" r="3.6"/><path d="M7 11.4 9 4h6l2 7.4M10.6 14.2h2.8"/>'),
    flame: svg('<path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-6 1-9z"/>'),
    star: svg('<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9 6.8 19.7l1-5.9L3.5 9.7l5.9-.8z"/>'),
    rocket: svg('<path d="M5 19c.5-3 2-4.5 4-5M14 5c3-1.5 5-1.5 5-1.5S19 5.5 17.5 8.5L13 13l-2-2z"/><path d="m9 15-1 4 4-1M15.5 8.5h.01"/>'),
    flag: svg('<path d="M5 21V4M5 5h12l-2 4 2 4H5"/>'),
    clip: svg('<circle cx="12" cy="12" r="9"/><path d="m10 8.5 5 3.5-5 3.5z"/>'),
    doc: svg('<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h7"/>')
  };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const hrefFor = (route, fallback) => {
    const link = document.querySelector('#nav a[data-route="' + route + '"], #sidebar a[data-route="' + route + '"], #nav a[data-social-boost-link="' + route + '"], #nav a[data-socialboost-link="' + route + '"]');
    return (link && link.getAttribute('href')) || fallback;
  };

  // ---- Logo en hoofdmenu-namen in de bovenbalk ----
  const brandUp = () => {
    const brand = document.querySelector('.topbar .brand');
    if (brand && !brand.classList.contains('sb-ld-brand')) {
      brand.classList.add('sb-ld-brand');
      brand.innerHTML = '<img src="/assets/leonida-design/logo-palm.png" alt=""><span><b>SOCIALBOOST</b><em>LEONIDA</em></span>';
      brand.setAttribute('aria-label', 'SocialBoost Leonida, home');
    }
    const names = { map: 'Atlas', manual: 'Field Manual', 'socialboost-intel': 'Guides' };
    document.querySelectorAll('#nav a').forEach(a => {
      const key = a.dataset.route || a.dataset.socialboostLink;
      const label = names[key];
      if (!label) return;
      const t = [...a.childNodes].reverse().find(n => (n.nodeType === 3 && n.textContent.trim()) || (n.nodeType === 1 && n.tagName !== 'svg' && n.textContent.trim()));
      if (t && t.textContent.trim() !== label) t.textContent = label;
    });
  };

  // ---- Mobiele onderbalk (≤760px; daarboven toont de bovenbalk dezelfde bestemmingen) ----
  const ITEMS = [
    { key: 'home', label: 'Home', icon: 'home', route: 'home', fb: '#/' },
    { key: 'map', label: 'Atlas', icon: 'pin', route: 'map', fb: '#/map' },
    { key: 'manual', label: 'Manual', icon: 'book', route: 'manual', fb: '#/manual' },
    { key: 'guides', label: 'Guides', icon: 'compass', route: 'socialboost-intel', fb: '#/socialboost-intel' },
    { key: 'players', label: 'Mijn Leonida', icon: 'user', route: 'players', fb: '#players' }
  ];
  const activeKey = () => {
    if (document.body.classList.contains('sb-my-leonida-active')) return 'players';
    const page = document.body.dataset.page || 'home';
    if (['map', 'manual', 'home'].includes(page)) return page;
    if (['socialboost-intel', 'intel', 'glitches', 'socialboost-glitches', 'socialboost-news', 'news'].includes(page)) return 'guides';
    if (['players', 'my-leonida'].includes(page)) return 'players';
    return '';
  };
  let bnav = null;
  const syncBnav = () => {
    brandUp();
    if (!bnav) return;
    const key = activeKey();
    bnav.querySelectorAll('a').forEach(a => {
      if (a.dataset.key === key) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
      const item = ITEMS.find(i => i.key === a.dataset.key);
      const href = hrefFor(item.route, item.fb);
      if (href && a.getAttribute('href') !== href) a.setAttribute('href', href);
    });
  };
  const mountBnav = () => {
    if (bnav || !document.body) return;
    bnav = document.createElement('nav');
    bnav.className = 'sb-bnav'; bnav.setAttribute('translate', 'no');
    bnav.id = 'sb-bnav';
    bnav.setAttribute('aria-label', 'Hoofdmenu mobiel');
    bnav.innerHTML = ITEMS.map(i => '<a href="' + esc(i.fb) + '" data-key="' + i.key + '">' + ICON[i.icon] + '<span>' + i.label + '</span></a>').join('');
    document.body.appendChild(bnav);
    document.body.classList.add('sb-has-bnav');
    syncBnav();
    new window.MutationObserver(syncBnav).observe(document.body, { attributes: true, attributeFilter: ['class', 'data-page'] });
    ['hashchange', 'sbroute', 'popstate'].forEach(ev => window.addEventListener(ev, () => window.setTimeout(syncBnav, 60)));
    [400, 1200, 3000].forEach(ms => window.setTimeout(syncBnav, ms));
  };
  if (document.body) mountBnav(); else document.addEventListener('DOMContentLoaded', mountBnav);

  // ---- Homepage ----
  const nf = n => Number(n).toLocaleString('nl-NL');
  const cards = [
    { cls: '', icon: 'pin', img: 'card-atlas', title: 'Atlas', text: 'Verken Leonida, ontdek locaties, regio\u2019s, hotspots en verborgen plekken.', route: 'map', fb: '#/map' },
    { cls: 'te', icon: 'book', img: 'card-manual', title: 'Field Manual', text: 'De complete gids voor GTA VI: uitleg, systemen, features, tips en deep dives.', route: 'manual', fb: '#/manual' },
    { cls: '', icon: 'bino', img: 'card-discoveries', title: 'Discoveries', text: 'Verzamel, track en voltooi collectibles, uitdagingen en 100% progress.', route: 'tracker', fb: '#/tracker' },
    { cls: 'te o2', icon: 'user', img: 'card-playerhub', title: 'Player Hub', text: 'Jouw persoonlijke Leonida: XP, levels, achievements, beloningen en meer.', route: 'players', fb: '#players' }
  ];
  const hexSvg = '<svg viewBox="0 0 84 92" aria-hidden="true"><defs><linearGradient id="sbhvhg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffc36b"/><stop offset="1" stop-color="#ff6a1f"/></linearGradient></defs><path d="M42 3l36 21v44L42 89 6 68V24z" fill="rgba(255,138,31,.08)" stroke="url(#sbhvhg)" stroke-width="3.5" stroke-linejoin="round"/></svg>';
  const homeHTML = () => `
    <section class="sb-hv-hero" aria-labelledby="sb-hv-title">
      <div class="sb-hv-palms" aria-hidden="true"></div><div class="sb-hv-art" aria-hidden="true"></div>
      <div class="sb-hv-in">
        <p class="sb-hv-eyebrow">De complete GTA VI discovery platform</p>
        <h1 id="sb-hv-title">Ontdek <em>Leonida.</em><br>Volg jouw verhaal.</h1>
        <p class="sb-hv-lead">Verken de wereld van GTA VI, ontdek iconische locaties, verzamel collectibles, voltooi uitdagingen, verdien XP en bouw jouw eigen Leonida-reis in één complete omgeving.</p>
        <div class="sb-hv-cta">
          <a class="sb-hv-btn or" href="${esc(hrefFor('map', '#/map'))}">${ICON.book}Open de Atlas${ICON.arrow}</a>
          <a class="sb-hv-btn te" href="${esc(hrefFor('players', '#players'))}">${ICON.user}Mijn Leonida${ICON.arrow}</a>
        </div>
      </div>
    </section>
    <section class="sb-hv-cards" aria-label="Onderdelen">
      ${cards.map(c => `<a class="sb-hv-card ${c.cls}" style="--img:url(/assets/leonida-design/${c.img}.jpg)" href="${esc(hrefFor(c.route, c.fb))}"><header><span class="sb-hv-ic">${ICON[c.icon]}</span><h2>${c.title}</h2><span class="sb-hv-ch">${ICON.chev}</span></header><p>${c.text}</p></a>`).join('')}
    </section>
    <section class="sb-hv-bottom">
      <div class="sb-hv-prog" id="sb-hv-prog" aria-label="Jouw voortgang">
        <div class="sb-hv-pl">
          <div class="sb-hv-hex">${hexSvg}<span><small>LVL</small><strong id="sb-hv-level">1</strong></span></div>
          <div class="sb-hv-xp">
            <h2 id="sb-hv-prog-title">Start jouw reis</h2>
            <p class="sb-hv-xpline"><b id="sb-hv-xp">0</b> <span>/ <span id="sb-hv-next">100</span> XP</span></p>
            <div class="sb-hv-bar" role="progressbar" aria-label="Voortgang naar het volgende level" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span id="sb-hv-fill"></span></div>
            <p class="sb-hv-hint" id="sb-hv-hint">Maak een gratis account om XP te verdienen en je voortgang te bewaren.</p>
          </div>
        </div>
        <div class="sb-hv-stats">
          <div>${ICON.flame}<b>Streak</b><span id="sb-hv-streak">0 dagen</span></div>
          <div class="te">${ICON.star}<b>Naar Elite</b><span id="sb-hv-elite">35 levels</span></div>
          <div>${ICON.flag}<b>Rang</b><span id="sb-hv-rank">Nieuwkomer</span></div>
        </div>
      </div>
      <div class="sb-hv-start">
        ${ICON.rocket.replace('<svg', '<svg class="sb-hv-rk"')}
        <div><h2>Nieuw in <em>Leonida?</em></h2><p>Ontdek in een paar stappen alles wat je nodig hebt om te starten.</p></div>
        <a class="sb-hv-btn te sm" href="${esc(hrefFor('players', '#players'))}">Start hier${ICON.arrow}</a>
      </div>
    </section>`;
  const fillProgress = async () => {
    // Alleen lezen: geen XP-acties vanaf de homepage. Gasten zien de startstand.
    try {
      const sess = await window.fetch('/api/v1/session', { credentials: 'same-origin', cache: 'no-store' }).then(r => r.json());
      if (!sess || !sess.data || !sess.data.authenticated) return;
      const res = await window.fetch('/api/v1/progression', { credentials: 'same-origin', cache: 'no-store' }).then(r => r.json());
      const s = res && res.data;
      if (!s || !Number.isFinite(Number(s.totalXp))) return;
      const set = (id, t) => { const n = document.getElementById(id); if (n) n.textContent = t; };
      const level = Number(s.level) || 1;
      set('sb-hv-prog-title', 'Jouw voortgang');
      set('sb-hv-level', String(level));
      set('sb-hv-xp', nf(s.totalXp));
      set('sb-hv-next', nf(level < 50 ? s.nextLevelXp : s.totalXp));
      const pct = Math.max(0, Math.min(100, Number(s.progressPercent) || 0));
      const fill = document.getElementById('sb-hv-fill');
      if (fill) { fill.style.width = pct + '%'; fill.parentElement.setAttribute('aria-valuenow', String(pct)); }
      const toElite = Math.max(0, 35 - level);
      set('sb-hv-hint', (level < 50 ? 'Nog ' + nf(s.xpToNextLevel) + ' XP naar level ' + (level + 1) : 'Maximaal level bereikt'));
      set('sb-hv-rank', s.rank || '');
      set('sb-hv-elite', toElite ? toElite + (toElite === 1 ? ' level' : ' levels') : 'Elite');
      if (Number.isFinite(Number(s.streakDays))) set('sb-hv-streak', s.streakDays + (Number(s.streakDays) === 1 ? ' dag' : ' dagen'));
    } catch (e) { /* gastweergave blijft staan */ }
  };
  const mountHome = () => {
    const viewEl = document.getElementById('view');
    if (!viewEl || (document.body.dataset.page || 'home') !== 'home' || viewEl.querySelector('.sb-home-v1')) return;
    const wrap = document.createElement('div');
    wrap.className = 'sb-home-v1';
    wrap.innerHTML = homeHTML();
    viewEl.insertBefore(wrap, viewEl.firstChild);
    fillProgress();
  };

  // ---- Mijn Leonida: Vandaag in drie kolommen, met onderdelen uit het bestaande scherm ----
  const arrangeHub = () => {
    const root = document.querySelector('.sb-playerhub');
    if (!root) return;
    if (root.dataset.ldDone === '1') {
      // The start steps can be rendered or moved after the columns were built (signed-in players).
      const late = root.querySelector(':scope > #player-overview');
      const first = root.querySelector('.ld-today .c1');
      if (late && first) first.appendChild(late);
      return;
    }
    const pick = id => root.querySelector(':scope > #' + id);
    const cls = c => root.querySelector(':scope > .' + c);
    const c1 = [pick('player-overview')];
    const c2 = [pick('sb-ph-next-step'), cls('sb-ph-workspace-intro'), pick('sb-ph-actions'), pick('sb-ph-recs')];
    const c3 = [cls('sb-ph-character-choice'), pick('sb-ph-session'), pick('sb-ph-reward-teaser'), pick('sb-ph-daily'), pick('player-missions'), pick('sb-ph-recent')];
    if (![...c1, ...c2].filter(Boolean).length) return;
    root.dataset.ldDone = '1';
    const anchor = c1.find(Boolean) || c2.find(Boolean);
    const today = document.createElement('div');
    today.className = 'ld-today';
    const grid = document.createElement('div');
    grid.className = 'ld-grid3';
    [c1, c2, c3].forEach((list, i) => {
      const col = document.createElement('div');
      col.className = 'ld-col c' + (i + 1);
      list.filter(Boolean).forEach(el => col.appendChild(el));
      grid.appendChild(col);
    });
    today.appendChild(grid);
    const trio = document.createElement('nav');
    trio.className = 'sb-ld-trio';
    trio.setAttribute('aria-label', 'Meer in Leonida');
    const t = [
      { icon: 'doc', title: 'SocialBoost Intel', text: 'Nieuwe gidsen en analyses', xp: '+5 XP', route: 'socialboost-intel', fb: '#/socialboost-intel', img: 'card-manual' },
      { icon: 'clip', title: 'Clips', text: 'Gameplay en bijzondere momenten', xp: '', route: 'glitches', fb: '#/glitches', img: 'card-discoveries' },
      { icon: 'book', title: 'Field Manual', text: 'Gidsen, tips en deep dives', xp: '+5 XP', route: 'manual', fb: '#/manual', img: 'card-atlas' }
    ];
    trio.innerHTML = t.map(x => `<a class="sb-ld-tcard" style="--img:url(/assets/leonida-design/${x.img}.jpg)" href="${esc(hrefFor(x.route, x.fb))}">${ICON[x.icon]}<div><b>${x.title}</b><span>${x.text}</span></div>${x.xp ? '<em>' + x.xp + '</em>' : ICON.chev.replace('<svg', '<svg style="width:22px;height:22px;color:#7e8aa3"')}</a>`).join('');
    today.appendChild(trio);
    root.insertBefore(today, anchor && anchor.parentNode === root ? anchor : root.firstChild);
    // Overgebleven blokken van het Vandaag-scherm (banners, intel) blijven onder de kolommen staan.
    [pick('sb-ph-intel')].filter(Boolean).forEach(el => today.insertBefore(el, trio));
  };
  // ---- Mijn reis en Profiel: dezelfde drie kolommen als Vandaag, met de bestaande blokken (en hun uitklapknoppen) ----
  const SCREENS = {
    journey: [
      ['#sb-ph-jstats', '#sb-ph-districts', '#sb-ph-mapband'],
      ['.sb-ph-map-feature', '#sb-ph-map-progress', '#player-achievements', '.sb-ph-next-milestone', '.sb-ph-achievements-det'],
      ['#player-rewards', '.sb-ph-xp-history']
    ],
    profile: [
      ['#sb-ph-psummary', '#player-profile', '.sb-ph-profile'],
      ['#sb-ph-pachievements', '.sb-ph-premium'],
      ['#sb-ph-settings-panel']
    ]
  };
  const takeBlock = (root, sel) => {
    const el = root.querySelector(':scope > ' + sel);
    if (!el) return [];
    const parts = [];
    if (sel === '.sb-ph-premium' && el.previousElementSibling && el.previousElementSibling.classList.contains('sb-ph-section-heading')) parts.push(el.previousElementSibling);
    parts.push(el);
    if (el.nextElementSibling && el.nextElementSibling.classList.contains('sb-ph-fold-toggle')) parts.push(el.nextElementSibling);
    return parts;
  };
  const arrangeScreens = () => {
    const root = document.querySelector('.sb-playerhub');
    if (!root) return;
    Object.keys(SCREENS).forEach(name => {
      let wrap = root.querySelector(':scope > .ld-' + name);
      if (!wrap) {
        if (!root.querySelector(':scope > [data-screen-block="' + name + '"]')) return;
        wrap = document.createElement('div');
        wrap.className = 'ld-screen ld-' + name;
        const grid = document.createElement('div');
        grid.className = 'ld-grid3';
        SCREENS[name].forEach((_, i) => { const c = document.createElement('div'); c.className = 'ld-col c' + (i + 1); grid.appendChild(c); });
        wrap.appendChild(grid);
        const first = root.querySelector(':scope > [data-screen-block="' + name + '"]');
        root.insertBefore(wrap, first);
      }
      const cols = wrap.querySelectorAll('.ld-col');
      SCREENS[name].forEach((list, i) => list.forEach(sel => takeBlock(root, sel).forEach(n => cols[i].appendChild(n))));
      // Overige blokken van dit scherm die later verschijnen, onderaan de laatste kolom.
      root.querySelectorAll(':scope > [data-screen-block="' + name + '"]').forEach(n => {
        cols[cols.length - 1].appendChild(n);
        if (n.nextElementSibling && n.nextElementSibling.classList.contains('sb-ph-fold-toggle')) cols[cols.length - 1].appendChild(n.nextElementSibling);
      });
    });
  };
  // ---- Geen sprong naar boven: hash-links naar blokken op de pagina scrollen zacht, en een scrollwacht herstelt de plek na een herteken ----
  const guardScroll = () => {
    if (window.__sbLdScrollGuard) return;
    window.__sbLdScrollGuard = true;
    document.addEventListener('click', e => {
      const a = e.target.closest && e.target.closest('a[href^="#"]');
      if (a && !a.dataset.scrollTarget) {
        const id = (a.getAttribute('href') || '').slice(1);
        const t = id && !id.startsWith('/') ? document.getElementById(id) : null;
        if (t && t.closest('.sb-playerhub')) {
          e.preventDefault();
          const need = t.closest('[data-screen-block]');
          if (need && window.__sbSetScreen && need.dataset.screenBlock !== document.querySelector('.sb-playerhub').dataset.screen) window.__sbSetScreen(need.dataset.screenBlock, { scroll: false });
          t.scrollIntoView({ behavior: 'smooth', block: 'start' });
          return;
        }
      }
      const inHub = e.target.closest && e.target.closest('.sb-playerhub');
      if (!inHub) return;
      if (e.target.closest('#sb-ph-newplayers-all')) return; // this button moves the page on purpose
      const y = window.scrollY;
      const hash = window.location.hash;
      const until = Date.now() + 2000;
      const back = () => {
        if (Date.now() > until || window.location.hash !== hash || !document.querySelector('.sb-playerhub')) return;
        if (y - window.scrollY > 300) window.scrollTo(0, y);
        window.requestAnimationFrame(back);
      };
      window.requestAnimationFrame(back);
    }, true);
  };
  // Blokken die later (bijvoorbeeld na het inloggen) opnieuw worden getekend, gaan terug naar hun plek in het raster.
  const rehome = () => {
    const root = document.querySelector('.sb-playerhub');
    if (!root || root.dataset.ldDone !== '1') return;
    const cols = root.querySelectorAll('.ld-col');
    if (cols.length < 3) return;
    const stray = id => { const n = root.querySelector('#' + id); return n && !n.closest('.ld-col') && !n.closest('.sb-ld-trio') && n.parentNode === root ? n : null; };
    const place = (id, col, first) => {
      const n = stray(id);
      if (!n) return;
      if (first) cols[col].insertBefore(n, cols[col].firstChild); else cols[col].appendChild(n);
    };
    const gb = root.querySelector(':scope > #sb-ph-guest-banner'); const gx = root.querySelector(':scope > #sb-ld-guest-xp');
    if (gb && gx && gb.nextElementSibling !== gx) gx.before(gb);
    place('sb-ph-next-step', 1, true);
    place('sb-ph-actions', 1, false);
    place('sb-ph-recs', 1, false);
    place('sb-ph-session', 2, false);
    place('sb-ph-reward-teaser', 2, false);
    place('sb-ph-daily', 2, false);
    place('player-missions', 2, false);
    place('sb-ph-recent', 2, false);
  };
  // ---- Taalknop NL / EN in de bovenbalk (de volledige keuze blijft in Instellingen) ----
  const mountLang = () => {
    const bar = document.querySelector('.topbar');
    const nav = document.getElementById('nav');
    if (!bar || !window.I18n) return;
    const cur = () => (window.I18n.current() === 'en' ? 'en' : 'nl');
    const make = (id, cls) => {
      const wrap = document.createElement('div');
      wrap.id = id;
      wrap.className = cls;
      wrap.setAttribute('role', 'group');
      wrap.setAttribute('aria-label', 'Taal / Language');
      wrap.setAttribute('translate', 'no');
      wrap.innerHTML = '<button type="button" data-lang="nl">NL</button><button type="button" data-lang="en">EN</button>';
      wrap.addEventListener('click', e => {
        const b = e.target.closest('button[data-lang]');
        if (!b || b.dataset.lang === cur()) return;
        try { if (typeof prefs !== 'undefined' && prefs.set) prefs.set('language', b.dataset.lang); } catch (err) { /* voorkeur niet opgeslagen */ }
        window.I18n.use(b.dataset.lang).then(() => { if (typeof window.route === 'function') { try { window.route(); } catch (err) { /* pagina blijft staan */ } } });
      });
      return wrap;
    };
    const mark = () => document.querySelectorAll('.sb-ld-lang button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lang === cur())));
    if (!bar.querySelector('#sb-ld-lang')) {
      bar.insertBefore(make('sb-ld-lang', 'sb-ld-lang'), bar.querySelector('#nav-profile') || null);
      document.addEventListener('language-changed', mark);
    }
    if (nav && !nav.querySelector('#sb-ld-lang-m')) {
      const row = document.createElement('div');
      row.className = 'sb-ld-lang-row';
      row.setAttribute('translate', 'no');
      row.innerHTML = '<span>Taal / Language</span>';
      row.appendChild(make('sb-ld-lang-m', 'sb-ld-lang sb-ld-lang-m'));
      nav.insertBefore(row, nav.firstChild);
    }
    mark();
  };
  // ---- Story Mode | GTA Online onder het logo (zelfde keuze `game` als de originele site) ----
  const mountGame = () => {
    const bar = document.querySelector('.topbar');
    const nav = document.getElementById('nav');
    if (!bar) return;
    const cur = () => { try { return typeof prefs !== 'undefined' && prefs.get && prefs.get('game') === 'online' ? 'online' : 'story'; } catch (err) { return 'story'; } };
    const soon = () => (window.I18n && window.I18n.current && window.I18n.current() === 'en' ? 'Soon' : 'Binnenkort');
    const make = id => {
      const w = document.createElement('div');
      w.id = id; w.className = 'sb-ld-game'; w.setAttribute('role', 'group'); w.setAttribute('aria-label', 'Game'); w.setAttribute('translate', 'no');
      w.innerHTML = '<button type="button" data-game="story">Story Mode</button><button type="button" data-game="online">GTA Online <i class="sb-ld-soon"></i></button>';
      w.addEventListener('click', e => {
        const b = e.target.closest('button[data-game]');
        if (!b) return;
        const g = b.dataset.game;
        try { if (typeof prefs !== 'undefined' && prefs.set) prefs.set('game', g); } catch (err) { /* voorkeur niet opgeslagen */ }
        document.body.dataset.game = g;
        document.body.classList.toggle('game-online', g === 'online');
        const brand = bar.querySelector('.brand');
        if (brand) brand.setAttribute('href', g === 'online' ? '#/online' : '#/');
        window.location.hash = g === 'online' ? '#/online' : '#/';
        const nv = document.getElementById('nav'); const mt = document.getElementById('menu-toggle');
        if (nv && mt && mt.getAttribute('aria-expanded') === 'true') mt.click();
        mark();
      });
      return w;
    };
    const mark = () => document.querySelectorAll('.sb-ld-game').forEach(w => {
      w.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.game === cur())));
      const i = w.querySelector('.sb-ld-soon'); if (i) i.textContent = soon();
    });
    if (!document.getElementById('sb-ld-game')) {
      const brand = bar.querySelector('.brand');
      bar.insertBefore(make('sb-ld-game'), brand ? brand.nextSibling : bar.firstChild);
      document.addEventListener('language-changed', mark);
      window.addEventListener('hashchange', mark);
    }
    if (nav && !document.getElementById('sb-ld-game-m')) {
      const row = document.createElement('div');
      row.className = 'sb-ld-game-row';
      row.appendChild(make('sb-ld-game-m'));
      nav.insertBefore(row, nav.firstChild);
    }
    if (!document.getElementById('sb-ld-game-strip') && bar.parentNode) {
      const strip = document.createElement('div');
      strip.id = 'sb-ld-game-strip'; strip.className = 'sb-ld-game-strip';
      strip.appendChild(make('sb-ld-game-s'));
      bar.parentNode.insertBefore(strip, bar.nextSibling);
    }
    const mt = document.getElementById('menu-toggle');
    if (mt && !mt.dataset.sbTop) {
      mt.dataset.sbTop = '1';
      mt.addEventListener('click', () => window.setTimeout(() => {
        const ref = document.getElementById('sb-ld-game-strip') || bar;
        window.document.documentElement.style.setProperty('--sb-menu-top', Math.max(0, Math.round(ref.getBoundingClientRect().bottom)) + 'px');
      }, 0));
    }
    if (!document.body.dataset.sbPause) {
      document.body.dataset.sbPause = '1';
      new window.MutationObserver(() => {
        const el = document.querySelector('.pause');
        if (!el || !document.body.classList.contains('is-paused') || el.querySelector('#sb-ld-pause-close')) return;
        const x = document.createElement('button');
        x.id = 'sb-ld-pause-close'; x.type = 'button'; x.setAttribute('aria-label', 'Sluiten'); x.setAttribute('translate', 'no'); x.textContent = '✕';
        x.addEventListener('click', () => { if (window.PauseMenu && window.PauseMenu.close) window.PauseMenu.close(); });
        el.appendChild(x);
      }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    }
    mark();
  };
  // ---- Community-uitleg voor gasten (ingelogde spelers openen het echte communityvenster) ----
  const communityTeaser = () => {
    let m = document.getElementById('sb-ld-community-teaser');
    if (!m) {
      m = document.createElement('div');
      m.id = 'sb-ld-community-teaser'; m.className = 'sb-ld-modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-labelledby', 'sb-ld-ct-title'); m.setAttribute('translate', 'no');
      m.innerHTML = '<div class="sb-ld-modal-card sb-ph-guest-ct"><button type="button" class="sb-ld-modal-x" aria-label="Sluiten" data-ct-close>✕</button>'
        + '<span class="sb-ph-eyebrow">COMMUNITY</span><h2 id="sb-ld-ct-title">Speel Leonida samen met anderen</h2>'
        + '<p>Met een gratis account deel je je ontdekkingen en prestaties en volg je andere spelers. Jij bepaalt wat openbaar is. Je profiel is standaard privé.</p>'
        + '<ul class="sb-ld-ct-list"><li><b>Deel</b> je ontdekkingen en collecties</li><li><b>Volg</b> spelers en zie hun nieuwste vondsten</li><li><b>Toon</b> je level, trophies en Elite-status</li></ul>'
        + '<div class="sb-ld-ct-actions"><button type="button" class="sb-ph-button" data-ct-go="register">Maak gratis account</button><button type="button" class="sb-ph-button sb-ph-button-secondary" data-ct-go="login">Inloggen</button></div></div>';
      document.body.appendChild(m);
      const close = () => { m.hidden = true; };
      m.addEventListener('click', e => {
        if (e.target === m || e.target.closest('[data-ct-close]')) { close(); return; }
        const go = e.target.closest('[data-ct-go]');
        if (go) { close(); const id = go.dataset.ctGo === 'login' ? 'sb-ph-acct-login' : 'sb-ph-acct-register'; const btn = document.getElementById(id); if (btn) btn.click(); }
      });
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && !m.hidden) close(); });
    }
    m.hidden = false;
    if (window.sbEnglishApply) window.sbEnglishApply();
    const b = m.querySelector('[data-ct-go]'); if (b) b.focus();
  };
  window.__sbCommunityTeaser = communityTeaser;
  const watch = () => {
    const viewEl = document.getElementById('view');
    if (!viewEl) return;
    const run = () => { brandUp(); mountHome(); arrangeHub(); rehome(); arrangeScreens(); mountLang(); mountGame(); guardScroll(); };
    new window.MutationObserver(run).observe(viewEl, { childList: true, subtree: false });
    new window.MutationObserver(() => window.requestAnimationFrame(() => { arrangeHub(); rehome(); arrangeScreens(); })).observe(viewEl, { childList: true, subtree: true });
    run();
    [300, 1000, 2500].forEach(ms => window.setTimeout(run, ms));
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch); else watch();
  if (typeof AFTER_RENDER !== 'undefined' && Array.isArray(AFTER_RENDER)) AFTER_RENDER.push(page => { if (page === 'home') mountHome(); });
})();

/* Engelse versie van de SocialBoost-schermen (Nederlands is de bron). Alleen actief als de taal Engels is. */
(function sbEnglish() {
  'use strict';
  const SB_EN = {"Open Leonida-kaart":"Open Leonida map","START HIER · JE EERSTE 3 STAPPEN":"START HERE · YOUR FIRST 3 STEPS","Begin jouw reis in Leonida":"Begin your journey in Leonida","Rond een paar stappen af en maak Mijn Leonida helemaal van jou.":"Complete a few steps and make My Leonida truly yours.","Hoe werkt het? Lees de Start Guide →":"How does it work? Read the Start Guide →","VOLTOOID":"COMPLETED","STARTBONUS +25 XP":"STARTER BONUS +25 XP","Maak je profiel persoonlijk":"Personalise your profile","Kies je gamertag en avatar.":"Pick your gamertag and avatar.","Profiel bewerken":"Edit profile","Ontdek je eerste item":"Discover your first item","Verken de Leonida-database.":"Explore the Leonida database.","Database openen":"Open database","Voltooi je eerste gidsstap":"Complete your first guide step","Vink een stap af in een gids.":"Tick off a step in a guide.","Intel openen":"Open Intel","JOUW STREAK":"YOUR STREAK","Nog niet gestart":"Not started yet","DAGMISSIES":"DAILY MISSIONS","3 per dag · +25 bonus-XP":"3 per day · +25 bonus XP","Bekijk →":"View →","ELKE DAG EEN NIEUWE UITDAGING":"A NEW CHALLENGE EVERY DAY","Missies in Leonida":"Missions in Leonida","Voltooi opdrachten, claim je XP en bouw aan je dagelijkse streak.":"Complete tasks, claim your XP and build your daily streak.","LIVE VOORTGANG":"LIVE PROGRESS","Dagelijkse missies":"Daily missions","Reset iedere dag om 00:00 UTC":"Resets every day at 00:00 UTC","Koppel je account om dagelijkse missies te spelen en XP te claimen.":"Link your account to play daily missions and claim XP.","Account maken of inloggen →":"Create an account or log in →","Voltooi en claim alle 3 dagelijkse missies voor":"Complete and claim all 3 daily missions for","+25 bonus-XP":"+25 bonus XP","en bouw je streak op.":"and build up your streak.","Wekelijkse missies":"Weekly missions","Bekijk opdrachten en bonus-XP":"View tasks and bonus XP","Nieuwe opdrachten iedere maandag · 00:00 UTC":"New tasks every Monday · 00:00 UTC","Je wekelijkse opdrachten verschijnen zodra je account is verbonden.":"Your weekly tasks appear once your account is linked.","Verbind je account →":"Link your account →","Claim alle 3 wekelijkse missies voor":"Claim all 3 weekly missions for","+50 bonus-XP":"+50 bonus XP","Missievoortgang wordt veilig bijgewerkt zodra je opgeslagen activiteiten met je account synchroniseert.":"Mission progress is updated securely once your saved activity syncs with your account.","JOUW AANBEVOLEN ACTIE":"YOUR RECOMMENDED ACTION","Begin met één ontdekking":"Start with one discovery","Kies een plek op de kaart en registreer je eerste ontdekking. Dat is de makkelijkste start.":"Pick a spot on the map and register your first discovery. It's the easiest way to start.","Open de Leonida-kaart →":"Open the Leonida map →","SOCIALBOOST · MIJN LEONIDA":"SOCIALBOOST · MY LEONIDA","Jouw voortgang.":"Your progress.","Jouw volgende stap.":"Your next step.","Alles wat je ontdekt, verdient en bewaart op één plek.":"Everything you discover, earn and keep in one place.","Leonida-kaart openen":"Open Leonida map","WAT KUN JE DOEN":"WHAT YOU CAN DO","Verdien XP in Leonida":"Earn XP in Leonida","Kies een activiteit. Elke actie levert eenmalig XP op en telt direct mee voor je level.":"Pick an activity. Each action earns XP once and counts straight away towards your level.","Ontdek op de kaart":"Discover on the map","Vind locaties en registreer ze":"Find locations and register them","Verzamel collectibles":"Collect collectibles","Vink af wat je gevonden hebt":"Tick off what you've found","Volg een gids":"Follow a guide","Rond stappen af in de Field Manual":"Complete steps in the Field Manual","Behaal trophies":"Earn trophies","Werk je prestaties af":"Complete your achievements","Voltooi uitdagingen":"Complete challenges","Dagelijkse en vaste challenges":"Daily and fixed challenges","Bekijk wat spelers vinden":"See what players find","Kijken":"Watch","VOOR JOU VANDAAG":"FOR YOU TODAY","Ontdek vandaag":"Discover today","Wie neemt de leiding?":"Who takes the lead?","Kies Jason, Lucia of Shared om de ontdekkingsstatus per personage te bekijken. Je account-XP blijft gedeeld binnen Story Mode.":"Choose Jason, Lucia or Shared to see discovery status per character. Your account XP stays shared within Story Mode.","Eigen ontdekkingen":"Own discoveries","Gedeeld":"Shared","Gezamenlijke ontdekkingen":"Shared discoveries","Jason geselecteerd · je Jason-ontdekkingen worden apart bijgehouden.":"Jason selected · your Jason discoveries are tracked separately.","— ontdekkingen voor Jason":"— discoveries for Jason","Één account, één XP-beloning per ontdekking.":"One account, one XP reward per discovery.","Jason, Lucia en Shared hebben elk hun eigen ontdekkingsstatus. Hetzelfde kaartitem levert binnen Story Mode per SocialBoost-account maximaal één keer XP op. GTA Online heeft een volledig aparte XP-scope.":"Jason, Lucia and Shared each have their own discovery status. The same map item earns XP only once per SocialBoost account within Story Mode. GTA Online has a completely separate XP scope.","Ingelogd als":"Logged in as","je account":"your account","Je XP en voortgang worden bij dit account bewaard.":"Your XP and progress are saved to this account.","VOLGENDE BELONING · LEVEL 3":"NEXT REWARD · LEVEL 3","Alle beloningen →":"All rewards →","Recente activiteit":"Recent activity","Alles bekijken →":"View all →","Nog geen XP verdiend. Doe je eerste actie en zie hier wat je opleverde.":"No XP earned yet. Take your first action and see what it earned you here.","NIEUWSTE INTEL · 2026-11-21":"LATEST INTEL · 2026-11-21","Alle intel →":"All intel →","Nieuwe gidsen en analyses":"New guides and analyses","Gameplay en bijzondere momenten":"Gameplay and special moments","Gidsen, tips en deep dives":"Guides, tips and deep dives","MIJN LEONIDA":"MY LEONIDA","Navigatie":"Navigation","Verhaal":"Story","BINNENKORT":"COMING SOON","Gastmodus":"Guest mode","Start rondleiding":"Start tour","Inloggen":"Log in","Mijn overzicht":"My overview","Leonida-kaart":"Leonida map","Missies":"Missions","Binnenkort":"Coming soon","Je kijkt rond als gast":"You're browsing as a guest","Log in om XP, levels en je voortgang te bewaren, ook op een ander apparaat.":"Log in to keep your XP, levels and progress, also on another device.","Gratis account":"Free account","Voortgang opgeslagen":"Progress saved","Mijn profiel":"My profile","Uitloggen":"Log out","Vandaag":"Today","Mijn reis":"My journey","Profiel":"Profile","Ontdek":"Discover","Nieuwkomer.":"Newcomer.","Nog 100 XP naar Rookie.":"100 XP to go to Rookie.","0 XP verdiend":"0 XP earned","0 / 100 XP in dit level":"0 / 100 XP in this level","PAD NAAR ELITE":"PATH TO ELITE","0 van 5 sterren":"0 of 5 stars","Volgende ster: level 10, Streetwise, nog 1.880 XP. Op level 35 (Syndicate) ben je Elite. Verdiend met spelen, nooit gekocht.":"Next star: level 10, Streetwise, 1,880 XP to go. At level 35 (Syndicate) you're Elite. Earned by playing, never bought.","ALLEEN EIGENAAR":"OWNER ONLY","Nieuwe spelers":"New players","Alle spelers beheren →":"Manage all players →","Log in om XP te verdienen":"Log in to earn XP","Als gast kun je alles verkennen. XP, levels, missies en beloningen verdien en bewaar je alleen met een gratis account.":"As a guest you can explore everything. You only earn and keep XP, levels, missions and rewards with a free account.","Maak gratis account":"Create free account","STORY MODE · MIJN REIS":"STORY MODE · MY JOURNEY","Jouw reis in cijfers":"Your journey in numbers","Dit heb je tot nu toe gedaan. Tik op een onderdeel om verder te gaan.":"This is what you've done so far. Tap an item to continue.","Ontdekkingen":"Discoveries","Gidsstappen":"Guide steps","Trofeeën":"Trophies","Uitdagingen":"Challenges","Story Mode is actief. GTA Online krijgt een eigen voortgang en komt binnenkort. Jason, Lucia en Shared houd je apart bij op het scherm Vandaag. XP uit je account wordt door de server bevestigd.":"Story Mode is active. GTA Online gets its own progress and is coming soon. You track Jason, Lucia and Shared separately on the Today screen. XP from your account is confirmed by the server.","KAARTVOORTGANG":"MAP PROGRESS","Gebieden van Leonida":"Areas of Leonida","Hoeveel plekken heb je per county ontdekt? Tik een gebied om verder te zoeken op de kaart.":"How many places have you discovered per county? Tap an area to keep searching on the map.","Verder ontdekken?":"Discover more?","Open de kaart, kies een locatie en registreer je ontdekking voor +10 XP.":"Open the map, pick a location and register your discovery for +10 XP.","JOUW PERSOONLIJKE GTA VI-HUB":"YOUR PERSONAL GTA VI HUB","Leonida ligt":"Leonida lies","aan je voeten.":"at your feet.","Ontdek de wereld, houd je vondsten bij en bouw aan jouw eigen spelersprofiel. Iedere ontdekking telt mee.":"Discover the world, keep track of your finds and build your own player profile. Every discovery counts.","Verken de interactieve kaart":"Explore the interactive map","JOUW REIS BEGINT HIER":"YOUR JOURNEY STARTS HERE","SPELER":"PLAYER","0 / 100 XP naar level 2":"0 / 100 XP to level 2","Bewaar je voortgang":"Save your progress","JOUW KAARTVOORTGANG":"YOUR MAP PROGRESS","Ontdekkingen in Leonida":"Discoveries in Leonida","Je ontdekkingen per personage en spelmodus, veilig gekoppeld aan je SocialBoost-account.":"Your discoveries per character and game mode, securely linked to your SocialBoost account.","Open de kaart":"Open the map","Account niet gekoppeld":"Account not linked","ontdekkingen":"discoveries","Log in om je kaartontdekkingen te synchroniseren.":"Log in to sync your map discoveries.","Personages houden hun eigen ontdekkingsstatus. Een canonieke kaartlocatie levert per SocialBoost-account en spelmodus maximaal één keer XP op.":"Characters keep their own discovery status. A canonical map location earns XP only once per SocialBoost account and game mode.","BLIJF ONTDEKKEN":"KEEP DISCOVERING","Jouw volgende mijlpalen":"Your next milestones","0 / 9 VRIJGESPEELD":"0 / 9 UNLOCKED","VOLGENDE MIJLPAAL":"NEXT MILESTONE","Eerste stappen":"First steps","Ontdek je eerste database-item":"Discover your first database item","DIT KUN JE VRIJSPELEN":"WHAT YOU CAN UNLOCK","Jouw beloningen":"Your rewards","Verdien XP door Leonida te ontdekken. Met hogere levels speel je titels, badges en nieuwe profielstijlen vrij.":"Earn XP by discovering Leonida. At higher levels you unlock titles, badges and new profile styles.","1 / 15 vrijgespeeld":"1 / 15 unlocked","EERSTVOLGENDE BELONING · LEVEL 3":"NEXT REWARD · LEVEL 3","Profielaccent · Nog 230 XP":"Profile accent · 230 XP to go","Bekijk alle levelbeloningen":"View all level rewards","VRIJGESPEELD":"UNLOCKED","Eerste Stap":"First Step","Je reis door Leonida begint":"Your journey through Leonida begins","Profielaccent":"Profile accent","Rangtitel":"Rank title","Profielkader":"Profile frame","Prestigebadge":"Prestige badge","Dashboardthema":"Dashboard theme","Titel en profielkader":"Title and profile frame","Extra collectiecapaciteit":"Extra collection capacity","Meer ruimte voor persoonlijke collecties":"More room for personal collections","Elite-onderscheiding: je bent Elite":"Elite distinction: you are Elite","Mythisch":"Mythic","Legendarische titel, kader en badge":"Legendary title, frame and badge","XP en levels meten uitsluitend je activiteit op SocialBoost. Ze tonen nooit je voortgang in GTA VI zelf. Je accountvoortgang wordt door de SocialBoost-accountservice bijgehouden.":"XP and levels measure only your activity on SocialBoost. They never show your progress in GTA VI itself. Your account progress is tracked by the SocialBoost account service.","JOUW PRESTATIES":"YOUR ACHIEVEMENTS","Recente XP":"Recent XP","Een helder overzicht van je laatst verdiende punten.":"A clear overview of your latest earned points.","XP-LOGBOEK":"XP LOG","Je XP-geschiedenis verschijnt zodra je activiteiten met je account synchroniseert.":"Your XP history appears once your activity syncs with your account.","Bekijk alle prestaties":"View all achievements","9 mijlpalen":"9 milestones","NOG NIET VRIJGESPEELD":"NOT UNLOCKED YET","Leonida-verkenner":"Leonida Explorer","Ontdek 10 database-items":"Discover 10 database items","Lokale legende":"Local Legend","Ontdek 50 database-items":"Discover 50 database items","Schattenjager":"Treasure Hunter","Vind 10 collectibles":"Find 10 collectibles","Trophy-verzamelaar":"Trophy Collector","Behaal je eerste geregistreerde trophy":"Earn your first registered trophy","Gidskenner":"Guide Expert","Voltooi 10 gidsstappen":"Complete 10 guide steps","Garagehouder":"Garage Keeper","Sla je eerste voertuig op":"Save your first vehicle","Uitdager":"Challenger","Voltooi 10 geregistreerde challenges":"Complete 10 registered challenges","Opkomende speler":"Rising Player","Bereik SocialBoost-level 5":"Reach SocialBoost level 5","JOUW SPELERSIDENTITEIT":"YOUR PLAYER IDENTITY","Nieuwkomer":"Newcomer","VRIJGESPEELD (1 van 15)":"UNLOCKED (1 of 15)","JOUW IDENTITEIT":"YOUR IDENTITY","Mijn Leonida-profiel":"My Leonida profile","OP DIT APPARAAT":"ON THIS DEVICE","Jouw reis door Leonida begint hier.":"Your journey through Leonida starts here.","Kies je avatar":"Choose your avatar","Spelersbio":"Player bio","Profiel opslaan":"Save profile","Je spelersprofiel is jouw visitekaartje in Leonida. Je voortgang en collectibles worden hier bijgehouden.":"Your player profile is your business card in Leonida. Your progress and collectibles are tracked here.","PRESTATIES":"ACHIEVEMENTS","Jouw trophies":"Your trophies","Alle trophies →":"All trophies →","Elke trophy levert +20 XP op":"Each trophy earns +20 XP","Trophies verschijnen zodra de gegevens zijn geladen.":"Trophies appear once the data has loaded.","HET VOLGENDE NIVEAU":"THE NEXT LEVEL","VOORBEELD":"PREVIEW","Meer ruimte voor jouw Leonida-reis":"More room for your Leonida journey","Haal meer uit jouw reis door Leonida met één uitgebreid Premium-abonnement. Denk aan advertentievrij ontdekken, diepere spelersinzichten en meer ruimte voor jouw eigen routes en collecties.":"Get more out of your Leonida journey with one extended Premium subscription. Think ad-free discovering, deeper player insights and more room for your own routes and collections.","Ontdek SocialBoost Premium":"Discover SocialBoost Premium","Binnenkort · Prijs en beschikbaarheid volgen · Betalen is nog niet mogelijk":"Coming soon · Price and availability to follow · Paying is not yet possible","Instellingen & privacy":"Settings & privacy","Account, wachtwoord, privacy, meldingen, blokkades en gegevensbeheer":"Account, password, privacy, notifications, blocks and data management","SOCIALBOOST-ACCOUNT":"SOCIALBOOST ACCOUNT","Bewaar Mijn Leonida":"Save My Leonida","De accountservice reageert momenteel niet. Je kunt het formulier blijven gebruiken; aanmelden lukt zodra de verbinding is hersteld.":"The account service is not responding right now. You can keep using the form; signing up works once the connection is restored.","GRATIS ACCOUNT":"FREE ACCOUNT","INGELOGD ALS":"LOGGED IN AS","Je profiel kan veilig worden opgeslagen.":"Your profile can be saved securely.","Profiel opslaan in account":"Save profile to account","CLOUDVOORTGANG":"CLOUD PROGRESS","Synchroniseer je voortgang":"Sync your progress","Bekijk eerst de gegevens op dit apparaat voordat je ze toevoegt aan je account, of herstel eerder opgeslagen voortgang.":"Review the data on this device first before adding it to your account, or restore previously saved progress.","Import vooraf bekijken":"Preview import","Accountvoortgang herstellen":"Restore account progress","Bevestig en voeg voortgang samen":"Confirm and merge progress","Er wordt niets overgezet voordat je bevestigt. Bestaande accountgegevens blijven behouden. Bij conflicten krijgt de accountversie voorrang. XP wordt door de server berekend en nooit overgenomen uit een lokaal opgegeven totaal.":"Nothing is transferred until you confirm. Existing account data is kept. In case of conflicts the account version takes priority. XP is calculated by the server and never taken from a locally entered total.","JOUW GEGEVENS":"YOUR DATA","Download een kopie van je accountgegevens of verwijder je account definitief.":"Download a copy of your account data or permanently delete your account.","Mijn gegevens exporteren":"Export my data","Mijn account verwijderen":"Delete my account","Hiermee verwijder je definitief je account, profiel en cloudvoortgang. Lokale browsergegevens blijven op dit apparaat staan.":"This permanently deletes your account, profile and cloud progress. Local browser data stays on this device.","Typ DELETE MY ACCOUNT":"Type DELETE MY ACCOUNT","Bevestig met je wachtwoord":"Confirm with your password","Account definitief verwijderen":"Delete account permanently","Annuleren":"Cancel","Gebruikersbeheer":"User management","Bekijk registraties, verificatiestatus en verwijder ongewenste accounts.":"View registrations, verification status and delete unwanted accounts.","Gebruikers laden":"Load users","Zoek e-mailadres":"Search email address","Verificatiestatus":"Verification status","Alle accounts":"All accounts","Niet bevestigd":"Not confirmed","Wel bevestigd":"Confirmed","Uitgeschakeld":"Disabled","De verificatiestatus wordt rechtstreeks uit de accountdatabase gelezen. ‘Mail opnieuw sturen’ betekent dat de mailserver het verzendverzoek heeft aangenomen; dit is geen ontvangstbevestiging van de mailbox.":"The verification status is read directly from the account database. 'Resend email' means the mail server accepted the send request; it is not a delivery confirmation from the mailbox.","Klik op ‘Gebruikers laden’ om het overzicht te openen.":"Click 'Load users' to open the overview.","OF GA VERDER MET E-MAIL":"OR CONTINUE WITH EMAIL","E-mailadres":"Email address","Wachtwoord":"Password","E-mailadres bevestigd!":"Email address confirmed!","Je account is klaar. Log nu in en begin XP te verdienen in Leonida.":"Your account is ready. Log in now and start earning XP in Leonida.","E-mailadres bevestigen":"Confirm email address","Verder naar Mijn Leonida":"Continue to My Leonida","Bijna klaar!":"Almost there!","Je account is aangemaakt. Open de bevestigingsmail en klik op de link. Daarna kun je direct inloggen.":"Your account has been created. Open the confirmation email and click the link. Then you can log in straight away.","Verificatiemail opnieuw versturen":"Resend verification email","Verbinding met de accountservice mislukt. Probeer het later opnieuw of controleer de serverconfiguratie.":"Connection to the account service failed. Try again later or check the server configuration.","Inloggen op Mijn Leonida":"Log in to My Leonida","Gratis account aanmaken":"Create free account","Terug naar inloggen":"Back to login","Wachtwoord vergeten?":"Forgot your password?","Stel je wachtwoord opnieuw in":"Reset your password","Nieuw wachtwoord":"New password","Verder":"Continue","Deel & speel samen":"Share & play together","Maak je profiel zichtbaar en deel jouw ontdekkingen":"Make your profile visible and share your discoveries","MIJN LEONIDA / DATABASE":"MY LEONIDA / DATABASE","Vind precies wat je zoekt.":"Find exactly what you're looking for.","Je voortgang, de Leonida-database en alle onderdelen van jouw avontuur op één plek.":"Your progress, the Leonida database and every part of your adventure in one place.","Terug naar mijn overzicht":"Back to my overview","Voortgang":"Progress","Overzicht":"Overview","Mijn plan":"My plan","Profiel & account":"Profile & account","Locaties & database":"Locations & database","Gidsen":"Guides","Over de game":"About the game","GTA-nieuws":"GTA news","Online overzicht":"Online overview","Ontdek Leonida":"Discover Leonida","Open de kaart en verken locaties. Je ontdekkingen worden bijgehouden in je SocialBoost-profiel.":"Open the map and explore locations. Your discoveries are tracked in your SocialBoost profile.","Open de kaart →":"Open the map →","Doorzoek de database":"Search the database","Bekijk de beschikbare informatie over locaties, voertuigen, personages, bedrijven en activiteiten.":"View the available information on locations, vehicles, characters, businesses and activities.","Open de database →":"Open the database →","Collectibles & gidsen":"Collectibles & guides","Houd verzamelobjecten bij en volg de bestaande gidsen.":"Keep track of collectibles and follow the existing guides.","Bekijk collectibles →":"View collectibles →","Jouw voortgang":"Your progress","ontdekkingen ·":"discoveries ·","trophies. Dit zijn je geregistreerde gegevens.":"trophies. This is your registered data.","Bekijk alle voortgang →":"View all progress →","JOUW WERELD. JOUW VOORTGANG. JOUW LEONIDA.":"YOUR WORLD. YOUR PROGRESS. YOUR LEONIDA.","JOUW REIS":"YOUR JOURNEY","SPELERSPROFIEL":"PLAYER PROFILE","JOUW PERSOONLIJKE GAMING-HQ":"YOUR PERSONAL GAMING HQ","Houd hier bij wat je ontdekt in GTA VI. Begin met Story Mode: ontdek plekken, volg gidsen, verzamel items en bouw aan je SocialBoost-XP.":"Keep track here of what you discover in GTA VI. Start with Story Mode: discover places, follow guides, collect items and build your SocialBoost XP.","VOLG JE ONTDEKKINGEN":"TRACK YOUR DISCOVERIES","BOUW JE COLLECTIE":"BUILD YOUR COLLECTION","BEWAAR JE VOORTGANG":"SAVE YOUR PROGRESS","SPELERNIVEAU":"PLAYER LEVEL","HUIDIGE RANG":"CURRENT RANK","Snel naar een onderdeel of ontdekking.":"Jump to a section or discovery.","JOUW VOORTGANG":"YOUR PROGRESS","XP & beloningen":"XP & rewards","DATABASE & ONTDEKKEN":"DATABASE & DISCOVERING","Gidsen & tips":"Guides & tips","OVER DE GAME":"ABOUT THE GAME","Voortgang & statistieken":"Progress & statistics","Opgeslagen & plan":"Saved & plan","SNELTOETS":"SHORTCUT","ZOEKEN":"SEARCH","JOUW PERSOONLIJKE REIS":"YOUR PERSONAL JOURNEY","Welkom terug, Leonida Player.":"Welcome back, Leonida Player.","Leonida ligt aan je voeten. Kies waar je verdergaat en bouw stap voor stap aan jouw eigen voortgang.":"Leonida lies at your feet. Choose where to continue and build your own progress step by step.","Ontdek de kaart":"Discover the map","Verken locaties in Leonida":"Explore locations in Leonida","OPEN KAART ↗":"OPEN MAP ↗","Zoek voertuigen, plekken en meer":"Search vehicles, places and more","BEKIJK DATABASE ↗":"VIEW DATABASE ↗","Dagmissies":"Daily missions","Werk aan je dagelijkse doelen":"Work on your daily goals","NAAR MISSIES ↗":"TO MISSIONS ↗","Jouw profiel":"Your profile","Beheer je account en reis":"Manage your account and journey","BEKIJK PROFIEL ↗":"VIEW PROFILE ↗","EERSTE KEER HIER?":"FIRST TIME HERE?","Start hier":"Start here","Vier korte stappen om jouw Leonida-reis op gang te brengen.":"Four short steps to get your Leonida journey going.","4 STAPPEN":"4 STEPS","Kies je spelmodus":"Choose your game mode","Begin met Story Mode. GTA Online blijft een aparte modus.":"Start with Story Mode. GTA Online remains a separate mode.","Bekijk je voortgang":"View your progress","Bekijk je echte XP, level en ontdekkingen.":"See your real XP, level and discoveries.","Open de database":"Open the database","Zoek locaties, voertuigen, personages en meer.":"Search locations, vehicles, characters and more.","Maak je eerste plan":"Make your first plan","Bewaar wat je later wilt ontdekken.":"Save what you want to discover later.","Deze stappen geven geen demo-XP. Alleen echte, door SocialBoost bevestigde activiteiten tellen mee voor je voortgang.":"These steps give no demo XP. Only real activity confirmed by SocialBoost counts towards your progress.","JOUW GTA VI-ERVARING":"YOUR GTA VI EXPERIENCE","Kies jouw spelmodus":"Choose your game mode","Story Mode en GTA Online krijgen ieder hun eigen plek en voortgang. Zo blijft alles straks netjes gescheiden.":"Story Mode and GTA Online each get their own place and progress. That keeps everything neatly separated later on.","APARTE VOORTGANG PER MODUS":"SEPARATE PROGRESS PER MODE","Verhaal & ontdekkingen":"Story & discoveries","Online-personage & activiteiten":"Online character & activities","VOORBEREIDING BESCHIKBAAR":"PREPARATION AVAILABLE","Jouw verhaal in Leonida":"Your story in Leonida","Hier houd je bij wat jij in Leonida ontdekt. Open de kaart, zoek iets op in de database of volg een gids. Vink zelf af wat je hebt gevonden. SocialBoost leest je GTA-savegame niet uit.":"Here you track what you discover in Leonida. Open the map, look something up in the database or follow a guide. Tick off what you've found yourself. SocialBoost does not read your GTA save game.","Open de Leonida-kaart":"Open the Leonida map","Bekijk de database":"View the database","Volg collectibles":"Track collectibles","Jouw eigen Story Mode-lijst":"Your own Story Mode list","Houd ontdekkingen apart bij voor Jason, Lucia en Shared. Je bepaalt zelf wat je hebt gevonden.":"Track discoveries separately for Jason, Lucia and Shared. You decide what you've found.","NOG NIET BESCHIKBAAR":"NOT AVAILABLE YET","Jouw GTA Online-personage":"Your GTA Online character","GTA Online is nog niet klaar op SocialBoost. Je kunt hier nu nog geen Online-voortgang bijhouden. Zodra dit onderdeel klaar is, krijgt het een eigen plek. Je Story Mode-voortgang blijft apart.":"GTA Online is not ready on SocialBoost yet. You can't track Online progress here for now. Once this part is ready it gets its own place. Your Story Mode progress stays separate.","Online-profiel · komt later":"Online profile · coming later","Online-activiteiten · komt later":"Online activities · coming later","Online-statistieken · komt later":"Online statistics · coming later","Gereserveerd voor Online":"Reserved for Online","Je Online-gegevens worden straks niet samengevoegd met Story Mode of SocialBoost-XP.":"Your Online data will not be merged with Story Mode or SocialBoost XP.","Let op: SocialBoost-XP is jouw voortgang op deze website. Het is geen GTA VI-level en wordt niet automatisch uit de game gelezen.":"Note: SocialBoost XP is your progress on this website. It is not a GTA VI level and is not read automatically from the game.","EERST EVEN DUIDELIJK":"FIRST, TO BE CLEAR","Zo werkt Mijn Leonida":"How My Leonida works","Je hoeft niet alles tegelijk te doen. Kies één activiteit, houd bij wat je vindt en zie je SocialBoost-voortgang groeien.":"You don't have to do everything at once. Pick one activity, keep track of what you find and watch your SocialBoost progress grow.","STORY MODE · NU BESCHIKBAAR":"STORY MODE · AVAILABLE NOW","Open de kaart of database. Bekijk locaties, bedrijven, voertuigen en andere items.":"Open the map or database. View locations, businesses, vehicles and other items.","Begin op de kaart":"Start on the map","Houd bij wat je vindt":"Keep track of what you find","Markeer ontdekkingen, vink gidsstappen af en houd collectibles en andere activiteiten bij.":"Mark discoveries, tick off guide steps and keep track of collectibles and other activities.","Verdien SocialBoost XP":"Earn SocialBoost XP","Je activiteiten leveren XP op. Daarmee stijg je in level, bouw je een streak op en speel je profielbeloningen vrij.":"Your activities earn XP. With it you rise in level, build a streak and unlock profile rewards.","Bekijk je missies":"View your missions","Goed om te weten:":"Good to know:","SocialBoost houdt jouw eigen activiteiten bij. Het leest geen GTA-savegame uit. Bij kaartontdekkingen houd je Jason, Lucia en Shared apart bij; dezelfde kaartlocatie levert per account binnen Story Mode maximaal één keer XP op.":"SocialBoost tracks your own activities. It does not read a GTA save game. For map discoveries you track Jason, Lucia and Shared separately; the same map location earns XP at most once per account within Story Mode.","Je kunt zonder account beginnen.":"You can start without an account.","Met een gratis account bewaar en synchroniseer je je voortgang.":"With a free account you save and sync your progress.","Dit verdien je met een account":"This is what you earn with an account","ontdekking":"discovery","gidsstap":"guide step","trofee":"trophy","uitdaging":"challenge","bonus: 3 dagmissies":"bonus: 3 daily missions","SOCIAAL SPELEN":"PLAYING SOCIALLY","Deel jouw Leonida":"Share your Leonida","Laat andere spelers zien wie je bent, toon de prestaties waar je trots op bent of deel ontdekkingen uit de wereld. Jij bepaalt wat openbaar wordt. Je profiel is standaard privé.":"Show other players who you are, show off the achievements you're proud of or share discoveries from the world. You decide what becomes public. Your profile is private by default.","JIJ HEBT DE REGIE":"YOU'RE IN CONTROL","Profielprivacy":"Profile privacy","Kies zelf wat andere spelers mogen zien. Je profiel is standaard privé.":"Choose what other players may see. Your profile is private by default.","Wie mag jouw profiel bekijken?":"Who may view your profile?","Alleen ik":"Only me","Je profiel en gekozen statistieken blijven privé.":"Your profile and chosen statistics stay private.","PRIVÉ":"PRIVATE","Iedereen":"Everyone","Andere spelers kunnen je openbare profiel bekijken via een deelbare link.":"Other players can view your public profile via a shareable link.","OPENBAAR":"PUBLIC","Je gamertag en avatar vormen je openbare profiel. Vink hieronder alleen statistieken aan die je wilt laten zien. Je e-mailadres, privénotities en accountgegevens worden nooit gepubliceerd.":"Your gamertag and avatar form your public profile. Only tick the statistics below that you want to show. Your email address, private notes and account details are never published.","Zichtbare statistieken":"Visible statistics","Privacy opslaan":"Save privacy","Deelbare profielpagina maken":"Create shareable profile page","Deel je ontdekkingen":"Share your discoveries","Kies plekken die je al hebt ontdekt. Eén plek wordt als ontdekking gedeeld; meerdere plekken vormen samen een inzending. Privénotities en accountgegevens worden nooit meegestuurd. Elke inzending wordt eerst gecontroleerd.":"Choose places you've already discovered. One place is shared as a discovery; several places together form a submission. Private notes and account details are never sent along. Every submission is reviewed first.","Titel van je inzending":"Title of your submission","Kies je ontdekkingen":"Choose your discoveries","0 geselecteerd · maximaal 50":"0 selected · maximum 50","Je hebt nog geen ontdekkingen om te delen. Ontdek eerst locaties in de Leonida-database.":"You have no discoveries to share yet. Discover locations in the Leonida database first.","Ter beoordeling insturen":"Submit for review","Mijn gedeelde inzendingen":"My shared submissions","Nog geen inzendingen geladen.":"No submissions loaded yet.","Ontdek spelers":"Discover players","Zoek spelers die hun profiel openbaar hebben gemaakt. Volgen en favoriet maken kan altijd weer ongedaan worden gemaakt.":"Search for players who have made their profile public. Following and favouriting can always be undone.","Zoek op gamertag":"Search by gamertag","Spelers zoeken":"Search players","Zoek spelers om nieuwe profielen te ontdekken.":"Search players to discover new profiles.","Jouw community":"Your community","Volgend":"Following","Volgers":"Followers","Favorieten":"Favourites","Je community wordt geladen…":"Loading your community…","Communitytijdlijn":"Community timeline","Nieuwe, goedgekeurde ontdekkingen en collecties van spelers die jij volgt.":"New, approved discoveries and collections from players you follow.","Tijdlijn vernieuwen":"Refresh timeline","Volg spelers om hun gedeelde ontdekkingen hier te zien.":"Follow players to see their shared discoveries here.","Deel je achievements":"Share your achievements","Deel een vrijgespeelde mijlpaal met de community. Alleen achievements die op je account zijn geregistreerd kunnen worden ingestuurd.":"Share an unlocked milestone with the community. Only achievements registered on your account can be submitted.","Je vrijgespeelde achievements worden geladen…":"Loading your unlocked achievements…","Speler blokkeren":"Block player","Vul de profielcode in van een openbare speler. Je kunt blokkades later opheffen.":"Enter the profile code of a public player. You can lift blocks later.","Profielcode":"Profile code","Content of speler melden":"Report content or player","Profielcode (optioneel)":"Profile code (optional)","Deelcode (optioneel)":"Share code (optional)","Reden":"Reason","Intimidatie":"Harassment","Ongepaste inhoud":"Inappropriate content","Persoonlijke gegevens":"Personal data","Impersonatie":"Impersonation","Anders":"Other","Toelichting":"Explanation","Melding versturen":"Send report","Moderatieomgeving":"Moderation area","Alleen geautoriseerde moderators kunnen meldingen en inzendingen beoordelen.":"Only authorised moderators can review reports and submissions.","Wachtrij laden":"Load queue","JOUW LEONIDA-ACTIVITEIT":"YOUR LEONIDA ACTIVITY","Mijn voortgang":"My progress","Bekijk alle voortgang":"View all progress","Locaties ontdekt":"Locations discovered","Collectibles gevonden":"Collectibles found","7 extra statistieken":"7 more statistics","Gidsstappen voltooid":"Guide steps completed","Journal-items":"Journal items","Kaarten ontdekt":"Cards discovered","Collecties":"Collections","Voertuigen in garage":"Vehicles in garage","Trophies behaald":"Trophies earned","Challenges voltooid":"Challenges completed","Jouw volgende avontuur":"Your next adventure","SNELKOPPELINGEN":"SHORTCUTS","Verken de kaart":"Explore the map","Ontdek locaties in Leonida":"Discover locations in Leonida","Leonida-database":"Leonida database","Ontdek locaties, voertuigen en meer":"Discover locations, vehicles and more","Items bekijken":"View items","Collectibletracker":"Collectible tracker","Bouw je verzameling verder uit":"Keep building your collection","Bekijk tracker":"View tracker","Gidsen & intel":"Guides & intel","Vind tips en handige informatie":"Find tips and useful information","Lees gidsen":"Read guides","JOUW SOCIALBOOST-ACTIVITEIT":"YOUR SOCIALBOOST ACTIVITY","Activiteitsoverzicht":"Activity overview","Alle voortgang →":"All progress →","Database-items ontdekt":"Database items discovered","Deze cijfers zijn gebaseerd op opgeslagen SocialBoost-activiteit. Het zijn geen live spelstatistieken uit GTA VI.":"These figures are based on saved SocialBoost activity. They are not live game statistics from GTA VI.","ZO WERKT HET":"HOW IT WORKS","Verdien SocialBoost XP door nieuwe locaties te ontdekken, collectibles te registreren, gidsstappen af te ronden, trophies te behalen en challenges te voltooien. XP is jouw voortgang op SocialBoost; het is geen GTA VI-level en wordt niet uit je game uitgelezen. Alleen nieuwe, door de server gecontroleerde activiteiten tellen mee. Dezelfde actie levert niet telkens opnieuw XP op.":"Earn SocialBoost XP by discovering new locations, registering collectibles, completing guide steps, earning trophies and completing challenges. XP is your progress on SocialBoost; it is not a GTA VI level and is not read from your game. Only new, server-verified activity counts. The same action does not earn XP again each time.","Per nieuwe ontdekking":"Per new discovery","Per gidsstap":"Per guide step","Dagelijkse login":"Daily login","BOUW AAN JE REEKS":"BUILD YOUR STREAK","Houd je streak levend":"Keep your streak alive","Je streak telt opeenvolgende dagen waarop je minimaal één geldige SocialBoost-activiteit registreert. Ook je dagelijkse login levert +5 XP op en telt mee. Sla je een volledige dag over, dan wordt je reeks onderbroken. Kom terug, verdien XP en bouw een nieuwe reeks op.":"Your streak counts consecutive days on which you register at least one valid SocialBoost activity. Your daily login also earns +5 XP and counts. If you skip a full day, your streak is broken. Come back, earn XP and build a new streak.","kies elke dag één kleine actie: ontdek een plek, voltooi een gidsstap of claim een afgeronde missie. Je voortgang en streak worden door de server bijgehouden, niet door een lokaal aangepast getal.":"pick one small action every day: discover a place, complete a guide step or claim a finished mission. Your progress and streak are tracked by the server, not by a locally edited number.","Kaart":"Map","Zoeken":"Search","UITLEG · 1 VAN 5":"GUIDE · 1 OF 5","Verdien XP":"Earn XP","Ontdek database-items, voltooi gidsstappen, verzamel collectibles en claim missies. Daarmee verdien je SocialBoost-XP.":"Discover database items, complete guide steps, collect collectibles and claim missions. That's how you earn SocialBoost XP.","Vorige":"Previous","Volgende":"Next","Voortgang van je startinstellingen":"Progress of your startup settings","Jouw dag":"Your day","Kies je Story Mode-personage":"Choose your Story Mode character","Accountstatus":"Account status","Volgende beloning":"Next reward","Meer in Leonida":"More in Leonida","Mijn Leonida":"My Leonida","Spelmodus":"Game mode","Zoek locaties, voertuigen en pagina's":"Search locations, vehicles and pages","Zoek locaties, voertuigen…":"Search locations, vehicles…","Mijn Leonida start":"My Leonida start","Snelle navigatie":"Quick navigation","Mijn Leonida onderdelen":"My Leonida sections","Mijn Leonida hoofdmenu":"My Leonida main menu","Voortgang naar het volgende level":"Progress to the next level","Elite-sterren":"Elite stars","Voortgang bewaren":"Save progress","0% ontdekt":"0% discovered","De SocialBoost Leonida-kaart":"The SocialBoost Leonida map","Jouw spelersvoortgang":"Your player progress","Volgende SocialBoost milestone":"Next SocialBoost milestone","Voortgang richting Eerste stappen":"Progress towards First steps","Zoek op e-mailadres…":"Search by email address…","jouw@email.nl":"your@email.com","Je wachtwoord":"Your password","What your Mijn Leonida helps you do":"What your My Leonida helps you do","Navigatie en zoeken in Mijn Leonida":"Navigation and search in My Leonida","Hoofdnavigatie":"Main navigation","Zoek onderdelen en pagina's":"Search sections and pages","Zoek in Mijn Leonida…":"Search My Leonida…","Jouw SocialBoost-voortgang":"Your SocialBoost progress","Voortgang naar volgend level":"Progress to next level","Kies een GTA VI-spelmodus":"Choose a GTA VI game mode","Wat je met een account verdient":"What you earn with an account","Sluit communityvenster":"Close community window","Bijv. Mijn favoriete plekken in Vice City":"E.g. My favourite places in Vice City","Ontdekkingen om te delen":"Discoveries to share","Minimaal 2 tekens":"Minimum 2 characters","Rondleiding sluiten":"Close tour","Handleiding":"Manual","De complete GTA VI discovery platform":"The complete GTA VI discovery platform","Volg jouw verhaal.":"Follow your story.","Verken de wereld van GTA VI, ontdek iconische locaties, verzamel collectibles, voltooi uitdagingen, verdien XP en bouw jouw eigen Leonida-reis in één complete omgeving.":"Explore the world of GTA VI, discover iconic locations, collect collectibles, complete challenges, earn XP and build your own Leonida journey in one complete environment.","Open de Atlas":"Open the Atlas","Verken Leonida, ontdek locaties, regio’s, hotspots en verborgen plekken.":"Explore Leonida, discover locations, regions, hotspots and hidden places.","De complete gids voor GTA VI: uitleg, systemen, features, tips en deep dives.":"The complete guide to GTA VI: explanations, systems, features, tips and deep dives.","Verzamel, track en voltooi collectibles, uitdagingen en 100% progress.":"Collect, track and complete collectibles, challenges and 100% progress.","Jouw persoonlijke Leonida: XP, levels, achievements, beloningen en meer.":"Your personal Leonida: XP, levels, achievements, rewards and more.","Start jouw reis":"Start your journey","Maak een gratis account om XP te verdienen en je voortgang te bewaren.":"Create a free account to earn XP and save your progress.","0 dagen":"0 days","Naar Elite":"To Elite","Rang":"Rank","Nieuw in":"New to","Ontdek in een paar stappen alles wat je nodig hebt om te starten.":"Discover in a few steps everything you need to get started.","Onderdelen":"Sections","Begin hier. Leonida ontdek je zelf.":"Start here. You discover Leonida yourself.","Een onofficiële GTA VI-fansite met een kaart, een encyclopedie en jouw eigen voortgang. In vijf minuten weet je hoe het werkt.":"An unofficial GTA VI fan site with a map, an encyclopedia and your own progress. In five minutes you'll know how it works.","Start in Mijn Leonida":"Start in My Leonida","Wat zit er in?":"What's inside?","De Leonida-kaart met locaties en landmarks. Hier begin je met ontdekken.":"The Leonida map with locations and landmarks. This is where you start discovering.","Openen →":"Open →","Encyclopedie":"Encyclopedia","Personages, voertuigen, bedrijven en locaties, bij elkaar op één plek.":"Characters, vehicles, businesses and locations, all in one place.","De uitgebreide handleiding over GTA VI, met bronvermelding per feit.":"The extensive GTA VI manual, with a source for every fact.","Jouw voortgang: XP, levels, missies, rewards en het pad naar Elite.":"Your progress: XP, levels, missions, rewards and the path to Elite.","Dagelijks bijgewerkte clips en nieuws. Video’s laden pas als jij op play drukt.":"Clips and news updated daily. Videos only load when you press play.","Gecontroleerde clips per categorie, elke dag ververst, met de maker erbij.":"Checked clips per category, refreshed every day, with the creator credited.","Het laatste GTA VI-nieuws en de nieuwste video in één overzicht.":"The latest GTA VI news and the newest video in one overview.","In 7 stappen op weg":"On your way in 7 steps","Weet waar je bent":"Know where you are","SocialBoost Leonida is een onofficiële fansite over GTA VI. Alles hier is gemaakt door fans, niet door Rockstar.":"SocialBoost Leonida is an unofficial fan site about GTA VI. Everything here is made by fans, not by Rockstar.","Zoek een plek in de Atlas en open de details. Elke geldige ontdekking telt.":"Find a place in the Atlas and open the details. Every valid discovery counts.","Houd je ontdekkingen bij":"Keep track of your discoveries","Vink collectibles en gidsstappen af in de tracker. Dat blijft bewaard in Mijn Leonida.":"Tick off collectibles and guide steps in the tracker. That is kept in My Leonida.","Mijn Leonida openen":"Open My Leonida","Op Vandaag zie je je level, je missies en je beste volgende stap.":"On Today you see your level, your missions and your best next step.","Ontdekken, verzamelen, gidsen volgen, trophies en challenges leveren XP op. De tabel hieronder laat per actie zien hoeveel.":"Discovering, collecting, following guides, trophies and challenges earn XP. The table below shows how much per action.","Speel beloningen vrij":"Unlock rewards","Elk level brengt je dichter bij een reward. Er zijn 15 rewards, van een eerste badge tot Syndicate.":"Every level brings you closer to a reward. There are 15 rewards, from a first badge to Syndicate.","Maak een account":"Create an account","Met een gratis account bewaren we je XP en voortgang, ook op een ander apparaat. Zonder account kijk je rond.":"With a free account we keep your XP and progress, also on another device. Without an account you just look around.","Zo verdien je XP":"How you earn XP","Ontdekking":"Discovery","max. 5 per dag":"max. 5 per day","max. 10 per dag":"max. 10 per day","Gidsstap":"Guide step","max. 6 per dag":"max. 6 per day","Trofee":"Trophy","geen dagelijks maximum":"no daily maximum","Dagelijks inloggen":"Daily login","één keer per dag":"once per day","Elite verdien je door te spelen, nooit door te betalen. Het kost niets om level 50 te halen.":"You earn Elite by playing, never by paying. Reaching level 50 costs nothing.","Je weg naar Elite":"Your road to Elite","Level 35 (Syndicate) is de Elite-status. Je verdient hem alleen met XP. Daarna loop je door tot level 50.":"Level 35 (Syndicate) is the Elite status. You earn it only with XP. After that you keep going up to level 50.","Field Manual: waar vind je wat?":"Field Manual: where do you find what?","Beginnen met Leonida":"Getting started with Leonida","Wat is Leonida en waar start je?":"What is Leonida and where do you start?","Atlas en locaties":"Atlas and locations","Kaart, plekken en landmarks.":"Map, places and landmarks.","Wat je kunt vinden en hoe je het bijhoudt.":"What you can find and how to track it.","Geheimen en glitches":"Secrets and glitches","Clips en updates, met bron en status.":"Clips and updates, with source and status.","Trophies en achievements":"Trophies and achievements","Wat je kunt halen en wat het oplevert.":"What you can earn and what it gets you.","XP en levels":"XP and levels","Hoe je groeit, tot en met Elite.":"How you grow, all the way to Elite.","GTA VI-handleiding":"GTA VI manual","Het volledige Field Manual met bronnen.":"The full Field Manual with sources.","Account en privacy":"Account and privacy","Wat we bewaren en wat jij deelt.":"What we keep and what you share.","Wat is er nieuw?":"What's new?","21 dec 2026":"21 Dec 2026","De inlogknop werkt weer en toont duidelijk wat er misgaat, in het Nederlands.":"The login button works again and clearly shows what goes wrong, in Dutch.","Deze pagina: uitleg over wat er is, hoe je begint en hoe XP werkt.":"This page: an explanation of what's here, how to start and how XP works.","20 dec 2026":"20 Dec 2026","Account en Community":"Account and Community","Duidelijke inlogstatus, een eigen venster om in te loggen of een account te maken en Community in dezelfde stijl.":"Clear login status, a dedicated window to log in or create an account, and Community in the same style.","Nieuwe avatars in lijnstijl en een overzicht van je behaalde prestaties.":"New line-style avatars and an overview of your earned achievements.","Dagelijks bijgewerkte clips en nieuws, met privacyvriendelijke video’s.":"Clips and news updated daily, with privacy-friendly videos.","Mobiel":"Mobile","Het menu werkt weer op telefoon en het wiki-bestand laadt veel sneller.":"The menu works again on phones and the wiki file loads much faster.","Vragen":"Questions","Wat is Mijn Leonida?":"What is My Leonida?","Je persoonlijke plek binnen SocialBoost Leonida. Je ziet je level, je XP, je missies en je rewards, en je bouwt je profiel op.":"Your personal place within SocialBoost Leonida. You see your level, your XP, your missions and your rewards, and you build up your profile.","Hoe verdien ik XP?":"How do I earn XP?","Door te ontdekken, collectibles af te vinken, gidsstappen te voltooien, trophies te halen en challenges af te ronden. Per actie staan de punten in de tabel hierboven.":"By discovering, ticking off collectibles, completing guide steps, earning trophies and finishing challenges. The points per action are in the table above.","Kan ik dubbele XP krijgen voor hetzelfde item?":"Can I get double XP for the same item?","Nee. Elk item levert maar één keer XP op, en de server controleert dat. Je kunt je XP dus niet vanaf je eigen browser aanpassen.":"No. Each item earns XP only once, and the server checks that. So you can't change your XP from your own browser.","Wat zijn de dagelijkse missies?":"What are the daily missions?","Elke dag staan er drie missies klaar. Ze verversen om middernacht UTC en je rondt ze af door gewone acties op de site te doen.":"Every day three missions are ready. They refresh at midnight UTC and you complete them by doing normal actions on the site.","Wat is een streak?":"What is a streak?","Een streak telt dagen waarop je actief was. Het dagelijkse inlogmoment geeft 5 XP, één keer per dag.":"A streak counts days on which you were active. The daily login moment gives 5 XP, once per day.","Hoe werken levels en rewards?":"How do levels and rewards work?","Er zijn 50 levels. Op bepaalde levels speel je een van de 15 rewards vrij, zoals badges en profielaccenten. Je level gaat nooit omlaag en je XP vervalt niet.":"There are 50 levels. At certain levels you unlock one of the 15 rewards, such as badges and profile accents. Your level never goes down and your XP doesn't expire.","Wat is Elite?":"What is Elite?","Elite verdien je door te spelen. Je bereikt het bij level 35 (Syndicate). Je kunt het niet kopen en gratis spelers kunnen level 50 halen.":"You earn Elite by playing. You reach it at level 35 (Syndicate). You can't buy it and free players can reach level 50.","Wat is het verschil tussen Story Mode en GTA Online?":"What is the difference between Story Mode and GTA Online?","Story Mode is nu beschikbaar. GTA Online staat als \"Binnenkort\" in Mijn Leonida en krijgt zijn eigen voortgang, los van Story Mode.":"Story Mode is available now. GTA Online is shown as \"Coming soon\" in My Leonida and gets its own progress, separate from Story Mode.","Wat betekenen Jason, Lucia en Shared?":"What do Jason, Lucia and Shared mean?","Je ontdekkingen worden per personage bijgehouden: Jason, Lucia of Shared. Je XP en level blijven één totaal voor je hele account.":"Your discoveries are tracked per character: Jason, Lucia or Shared. Your XP and level remain one total for your whole account.","Heb ik een account nodig?":"Do I need an account?","Om rond te kijken niet. Om XP te verdienen en je voortgang te bewaren wel. Het account is gratis.":"Not to look around. To earn XP and keep your progress, yes. The account is free.","Waar wordt mijn voortgang opgeslagen?":"Where is my progress saved?","Zonder account alleen in je eigen browser. Met account op de server, gekoppeld aan jouw profiel, zodat je op elk apparaat verder kunt.":"Without an account only in your own browser. With an account on the server, linked to your profile, so you can continue on any device.","Wat gebeurt er met mijn privacy?":"What happens to my privacy?","Je profiel is standaard privé. Jij bepaalt wat je deelt met Community. Statistieken meten we alleen na jouw toestemming, en YouTube laadt pas na jouw klik op play.":"Your profile is private by default. You decide what you share with Community. We only measure statistics after your consent, and YouTube only loads after you click play.","Hoe gebruik ik de Atlas?":"How do I use the Atlas?","Open de kaart, kies een plek en bekijk de details. Via de zoekbalk bovenin vind je ook personages, voertuigen en bedrijven.":"Open the map, pick a place and view the details. Via the search bar at the top you also find characters, vehicles and businesses.","Wat zijn collectibles?":"What are collectibles?","Verzamelobjecten in Leonida. In de Collectible Tracker vink je af wat je hebt gevonden, en elk nieuw object levert XP op.":"Collectable objects in Leonida. In the Collectible Tracker you tick off what you've found, and every new object earns XP.","Is deze informatie officieel?":"Is this information official?","Niet alles. We geven bij nieuws en clips aan wat officieel is en wat uit de community komt. Community-informatie is niet door Rockstar bevestigd.":"Not all of it. For news and clips we indicate what is official and what comes from the community. Community information is not confirmed by Rockstar.","SocialBoost Leonida is een onofficieel fanproject en is niet gelieerd aan Rockstar Games of Take-Two Interactive.":"SocialBoost Leonida is an unofficial fan project and is not affiliated with Rockstar Games or Take-Two Interactive.","← Terug naar Mijn Leonida":"← Back to My Leonida","JOUW REIS. JOUW LEONIDA.":"YOUR JOURNEY. YOUR LEONIDA.","Ontdek meer.":"Discover more.","Mis niets.":"Miss nothing.","Voor spelers die alles uit Leonida willen halen. Meer overzicht, meer persoonlijke ruimte en meer inzicht in jouw ontdekkingen — in één helder abonnement.":"For players who want to get everything out of Leonida. More overview, more personal space and more insight into your discoveries, in one clear subscription.","PREMIUM WORDT VOORBEREID":"PREMIUM IS BEING PREPARED","Nog geen abonnementen of betalingen beschikbaar":"No subscriptions or payments available yet","Één abonnement.":"One subscription.","Geen losse uitbreidingen of ingewikkelde pakketten.":"No separate add-ons or complicated bundles.","Elite verdien je. Je koopt het niet.":"You earn Elite. You don't buy it.","Elite is de hoogste status van Mijn Leonida. Je bereikt hem door te spelen: ontdekken, verzamelen, gidsen volgen en trophies halen. Op level 35 (Syndicate) ben je Elite. Onderweg krijg je vijf sterren, met telkens een eigen beloning.":"Elite is the highest status of My Leonida. You reach it by playing: discovering, collecting, following guides and earning trophies. At level 35 (Syndicate) you are Elite. Along the way you get five stars, each with its own reward.","Level 30 · Extra collectiecapaciteit":"Level 30 · Extra collection capacity","Elke ontdekking is +10 XP, een collectible +5, een gidsstap +5, een challenge +10 en een trophy +20. De server bevestigt je XP. Een speler die Elite is, blijft Elite.":"Every discovery is +10 XP, a collectible +5, a guide step +5, a challenge +10 and a trophy +20. The server confirms your XP. A player who is Elite stays Elite.","Bekijk jouw pad naar Elite →":"View your path to Elite →","WAT JE KUNT VERWACHTEN":"WHAT YOU CAN EXPECT","Meer ruimte voor jouw Leonida-reis.":"More room for your Leonida journey.","Premium bouwt voort op de gratis basis. De onderstaande onderdelen zijn de beoogde voordelen; ze worden pas als beschikbaar getoond wanneer ze daadwerkelijk zijn gebouwd en getest.":"Premium builds on the free base. The parts below are the intended benefits; they are only shown as available once they are actually built and tested.","Jouw persoonlijke atlas":"Your personal atlas","Meer mogelijkheden om favorieten, routes en ontdekkingen te bewaren en overzichtelijk te organiseren.":"More ways to save and neatly organise favourites, routes and discoveries.","IN ONTWIKKELING":"IN DEVELOPMENT","Dieper inzicht in je voortgang":"Deeper insight into your progress","Uitgebreidere statistieken en inzichten in jouw ontdekkingen, collecties en persoonlijke reis.":"Extended statistics and insights into your discoveries, collections and personal journey.","GEPLAND":"PLANNED","Jouw eigen spelersidentiteit":"Your own player identity","Extra profielpersonalisatie en mogelijkheden om jouw Leonida-identiteit te laten zien.":"Extra profile personalisation and ways to show your Leonida identity.","Een rustigere ervaring":"A calmer experience","Een advertentievrije ervaring zodra advertentieweergave onderdeel wordt van SocialBoost.":"An ad-free experience once ads become part of SocialBoost.","AFHANKELIJK VAN LANCERING":"DEPENDS ON LAUNCH","GRATIS BLIJFT WAARDEVOL":"FREE STAYS VALUABLE","Jij kiest hoe je Leonida beleeft.":"You choose how you experience Leonida.","De kern van SocialBoost blijft voor iedereen toegankelijk. Premium is een extra laag, geen toegangsbewijs.":"The core of SocialBoost stays accessible to everyone. Premium is an extra layer, not an access pass.","Onderdeel":"Feature","Gratis":"Free","Leonida-kaart en basislocaties":"Leonida map and basic locations","Account en basisvoortgang":"Account and basic progress","XP, levels en streaks":"XP, levels and streaks","Achievements en basiscommunity":"Achievements and basic community","Uitgebreide statistieken":"Extended statistics","Beoogd":"Intended","Extra profielpersonalisatie":"Extra profile personalisation","Uitgebreide routes en collecties":"Extended routes and collections","Basis":"Basic","Advertentievrij":"Ad-free","Beoogd*":"Intended*","* Advertentievrij wordt pas relevant als advertenties op SocialBoost worden geïntroduceerd. Premium-onderdelen kunnen wijzigen vóór de lancering.":"* Ad-free only becomes relevant once ads are introduced on SocialBoost. Premium features may change before launch.","Jouw voortgang blijft van jou.":"Your progress stays yours.","XP, levels, streaks, achievements en je opgebouwde voortgang blijven behouden. Een eventueel abonnement verandert niets aan jouw bestaande spelersgeschiedenis.":"XP, levels, streaks, achievements and your built-up progress are kept. Any subscription changes nothing about your existing player history.","Premium wordt stap voor stap ontwikkeld.":"Premium is being developed step by step.","Terug naar Mijn Leonida":"Back to My Leonida","Ingelogd":"Logged in","✓ Ingelogd":"✓ Logged in","Minder tonen":"Show less","COMMUNITY · DEZE WEEK":"COMMUNITY · THIS WEEK","Weekranglijst":"Weekly leaderboard","Alleen spelers met een openbaar profiel staan erin. Je eigen profiel blijft privé tot jij het deelt.":"Only players with a public profile appear. Your own profile stays private until you share it.","De ranglijst laadt nu niet.":"The leaderboard isn't loading right now.","Probeer opnieuw":"Try again","Je account is gekoppeld. Je Mijn Leonida-profiel staat klaar.":"Your account is linked. Your My Leonida profile is ready.","VERBONDEN":"CONNECTED","Je account is gekoppeld, maar je profielgegevens konden nu niet worden geladen.":"Your account is linked, but your profile data could not be loaded right now.","Er ging iets mis. Probeer het opnieuw.":"Something went wrong. Try again.","Met je account bewaar je je XP en voortgang op al je apparaten. Registreren is gratis en je hebt alleen een e-mailadres en wachtwoord nodig.":"With your account you keep your XP and progress on all your devices. Signing up is free and you only need an email address and password.","Alle statistieken":"All statistics","Alle gebieden":"All areas","Alle beloningen":"All rewards","Meer accountopties":"More account options"};
  Object.assign(SB_EN, {
    'Speel Leonida samen met anderen': 'Play Leonida together with others',
    'Met een gratis account deel je je ontdekkingen en prestaties en volg je andere spelers. Jij bepaalt wat openbaar is. Je profiel is standaard privé.': 'With a free account you share your discoveries and achievements and follow other players. You decide what is public. Your profile is private by default.',
    'Deel': 'Share', 'je ontdekkingen en collecties': 'your discoveries and collections',
    'Volg': 'Follow', 'spelers en zie hun nieuwste vondsten': 'players and see their latest finds',
    'Toon': 'Show', 'je level, trophies en Elite-status': 'your level, trophies and Elite status',
    'Maak gratis account': 'Create free account', 'Inloggen': 'Log in', 'Sluiten': 'Close'
  });
  const SEL = '.sb-ld-modal,.sb-playerhub,.sb-premium-page,.sb-guide,[class*="sb-ph"],[class*="sb-guide"],[class*="sb-premium"],[class*="sb-ld-"],.sb-home-v1,.sb-bnav,[class*="sb-hv-"]';
  const NUM = /\d[\d.,]*/g;
  const norm = t => String(t).replace(/\s+/g, ' ').trim();
  const PAT = Object.create(null);
  Object.keys(SB_EN).forEach(k => {
    const nums = k.match(NUM);
    if (!nums) return;
    let v = SB_EN[k];
    let ok = true;
    nums.forEach((n, i) => { if (!ok) return; const at = v.indexOf(n); if (at < 0) ok = false; else v = v.slice(0, at) + '\uE000' + i + '\uE001' + v.slice(at + n.length); });
    if (ok) PAT[k.replace(NUM, '#')] = v;
  });
  const lookup = text => {
    const k = norm(text);
    if (!k) return null;
    if (SB_EN[k]) return SB_EN[k];
    const nums = k.match(NUM);
    if (!nums) return null;
    const v = PAT[k.replace(NUM, '#')];
    return v ? v.replace(/\uE000(\d+)\uE001/g, (m, i) => nums[Number(i)]) : null;
  };
  const isEn = () => !!(window.I18n && window.I18n.current && window.I18n.current() === 'en');
  const done = new Map();
  const ATTRS = ['aria-label', 'title', 'placeholder', 'alt'];
  const inScope = n => { const el = n.nodeType === 3 ? n.parentElement : n; return !!(el && el.closest && el.closest(SEL) && !el.closest('script,style,#sb-ld-lang,[data-sb-keep]')); };
  const doText = n => {
    const raw = n.nodeValue;
    const t = lookup(raw);
    if (!t) return;
    const lead = raw.match(/^\s*/)[0];
    const trail = raw.match(/\s*$/)[0];
    done.set(n, raw);
    n.nodeValue = lead + t + trail;
  };
  const doAttr = (el, a) => {
    const v = el.getAttribute(a);
    const t = v && lookup(v);
    if (!t) return;
    el.setAttribute('data-sb-nl-' + a, v);
    el.setAttribute(a, t);
  };
  const walk = root => {
    if (!root || !root.nodeType) return;
    const base = root.nodeType === 3 ? root.parentElement : root;
    if (!base) return;
    if (root.nodeType === 3) { if (inScope(root)) doText(root); return; }
    if (!(root.matches && root.matches(SEL)) && !root.querySelector(SEL) && !inScope(root)) return;
    const w = document.createTreeWalker(root, 4 | 1);
    let n = w.currentNode;
    const list = [];
    while (n) { list.push(n); n = w.nextNode(); }
    list.forEach(x => {
      if (x.nodeType === 3) { if (!done.has(x) && inScope(x)) doText(x); }
      else if (x.nodeType === 1 && inScope(x)) ATTRS.forEach(a => { if (!x.hasAttribute('data-sb-nl-' + a)) doAttr(x, a); });
    });
  };
  const revert = () => {
    done.forEach((raw, n) => { if (n.isConnected) n.nodeValue = raw; });
    done.clear();
    document.querySelectorAll('[data-sb-nl-aria-label],[data-sb-nl-title],[data-sb-nl-placeholder],[data-sb-nl-alt]').forEach(el => ATTRS.forEach(a => { const o = el.getAttribute('data-sb-nl-' + a); if (o != null) { el.setAttribute(a, o); el.removeAttribute('data-sb-nl-' + a); } }));
  };
  const apply = () => { if (isEn()) walk(document.body); else revert(); };
  let timer = 0;
  const later = () => { if (timer || !isEn()) return; timer = window.setTimeout(() => { timer = 0; if (isEn()) walk(document.body); }, 60); };
  const mo = new window.MutationObserver(later);
  const start = () => {
    mo.observe(document.body, { childList: true, subtree: true, characterData: true });
    new window.MutationObserver(apply).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    document.addEventListener('language-changed', apply);
    window.setTimeout(apply, 600);
    window.setTimeout(apply, 2000);
    window.sbEnglishApply = apply;
  };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
