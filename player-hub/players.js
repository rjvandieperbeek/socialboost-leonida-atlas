/* global window, document, localStorage, UserStore, state, view, EXTRA_PAGES, IntersectionObserver, fetch, history, location, URLSearchParams, Blob, URL, requestAnimationFrame */
(() => {
  'use strict';
  // Keep Stripe return parameters out of the hash route so #/premium remains a canonical route.
  if (/^#\/premium\?/.test(location.hash)) {
    const hashQuery = new URLSearchParams(location.hash.split('?')[1] || '');
    const mergedQuery = new URLSearchParams(location.search || '');
    hashQuery.forEach((value,key) => { if (!mergedQuery.has(key)) mergedQuery.set(key,value); });
    history.replaceState(null,'',location.pathname+(mergedQuery.toString()?'?'+mergedQuery.toString():'')+'#/premium');
  }
  if (window.__sbPlayersLoaded) return;
  window.__sbPlayersLoaded = true;

  // Canonical Player Hub route is #players. Normalize legacy links so old bookmarks and emails keep working.
  if (['#/my-leonida', '#/players'].includes(location.hash)) location.hash = '#players';

  const PROFILE_KEY = 'socialboost-player-profile-v1';
  const DEFAULT_BIO = 'Jouw reis door Leonida begint hier.';
  const LEGACY_DEFAULT_BIO = 'Your journey through Leonida starts here.';
  const AVATARS = ['🎮','🦈','🐊','🚘','🌴','⭐','💀','🔥','🏁','🌊','🦅','🐬'];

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

    const categoryBreakdown = categories.map((category) => { const refs = new Set(entries.filter((item) => item.section === category.key).map((item) => item.ref)); const found = discovered.filter((ref) => refs.has(ref)).length; return { name: String(category.label || category.name || category.title || category.key), total: refs.size, found, remaining: Math.max(0, refs.size - found) }; }).filter((item) => item.total > 0).sort((a,b) => b.total-a.total);
    return { counts, xp, totalEntries: entries.length, totalCollectibles: tracker.length, categoryBreakdown };
  }

  function renderMyLeonida() {
    const publicParams = new URLSearchParams(location.hash.split('?')[1] || '');
    const publicProfileToken = publicParams.get('public') || ''; const publicProfileMatch = /^[A-Za-z0-9_-]{22}$/.test(publicProfileToken) ? [null,publicProfileToken] : null;
    const publicShareToken = publicParams.get('share') || ''; const publicShareMatch = /^[a-f0-9]{64}$/.test(publicShareToken) ? [null,publicShareToken] : null;
    if (publicProfileMatch || publicShareMatch) {
      const isProfile = Boolean(publicProfileMatch);
      const token = (publicProfileMatch || publicShareMatch)[1];
      document.title = isProfile ? 'Spelersprofiel | SocialBoost' : 'Gedeelde ontdekking | SocialBoost';
      view.innerHTML = `<section class="sb-ph-public-profile"><a href="#/players" class="sb-ph-public-back">← Terug naar spelers</a><div class="sb-ph-public-content" id="sb-ph-public-content"><span class="sb-ph-eyebrow">SOCIALBOOST COMMUNITY</span><h1>Profiel laden…</h1></div></section>`;
      const host = document.getElementById('sb-ph-public-content');
      fetch('/api/v1/' + (isProfile ? 'public-profiles/' : 'community/shares/') + encodeURIComponent(token), {credentials:'same-origin',headers:{'Accept':'application/json'}})
        .then(async response => { const result=await response.json().catch(()=>({})); if(!response.ok||!result.ok) throw new Error(result.error?.message||'Deze pagina is niet beschikbaar.'); return result.data; })
        .then(async data => {
          if (isProfile) {
            const p=data.profile||{}; host.innerHTML='<span class="sb-ph-eyebrow">OPENBAAR SPELERSPROFIEL</span><div class="sb-ph-public-avatar"></div><h1></h1><p class="sb-ph-public-bio"></p><div class="sb-ph-public-social"><span class="sb-ph-public-followers"></span><button type="button" id="sb-ph-public-follow">Volgen</button><button type="button" id="sb-ph-public-favorite">☆ Favoriet</button></div><div class="sb-ph-public-stats"></div><form id="sb-ph-public-report" class="sb-ph-public-report"><label>Reden<select name="reason"><option value="spam">Spam</option><option value="harassment">Intimidatie</option><option value="inappropriate">Ongepaste inhoud</option><option value="personal_information">Persoonlijke gegevens</option><option value="impersonation">Impersonatie</option><option value="other">Anders</option></select></label><label>Toelichting<textarea name="details" maxlength="500"></textarea></label><button type="submit">Speler melden</button><button type="button" id="sb-ph-public-block">Speler blokkeren</button><p aria-live="polite"></p></form>';
            host.querySelector('.sb-ph-public-avatar').textContent=p.avatar||'🎮';host.querySelector('h1').textContent=p.gamertag||'Leonida Player';host.querySelector('.sb-ph-public-bio').textContent=p.bio||'';
            const social=p.social||{};host.querySelector('.sb-ph-public-followers').textContent=(social.followers||0)+' volgers';
            const followButton=host.querySelector('#sb-ph-public-follow'),favoriteButton=host.querySelector('#sb-ph-public-favorite');
            if(social.isOwner){followButton.hidden=true;favoriteButton.hidden=true;}
            followButton.textContent=social.following?'Volgend':'Volgen';favoriteButton.textContent=social.favorite?'★ Favoriet':'☆ Favoriet';
            const socialSession=await fetch('/api/v1/session',{credentials:'same-origin'}).then(r=>r.json()).catch(()=>({data:{authenticated:false}}));
            if(!socialSession.data?.authenticated){followButton.disabled=true;favoriteButton.disabled=true;followButton.title='Log in om spelers te volgen.';favoriteButton.title='Log in om favorieten te beheren.';}
            else {
              const socialAction=async(button,path,body,method,successText)=>{
                button.disabled=true;try{const response=await fetch('/api/v1/'+path,{method,credentials:'same-origin',headers:{'Content-Type':'application/json','X-CSRF-Token':socialSession.data.csrfToken},body:body?JSON.stringify(body):undefined}).then(r=>r.json());if(!response.ok)throw new Error(response.error?.message||'Actie niet gelukt.');button.textContent=successText;const refreshed=await fetch('/api/v1/public-profiles/'+encodeURIComponent(token),{credentials:'same-origin'}).then(r=>r.json());const next=refreshed.data?.profile?.social||{};host.querySelector('.sb-ph-public-followers').textContent=(next.followers||0)+' volgers';return true;}catch(error){form.querySelector('p').textContent=error.message;return false;}finally{button.disabled=false;}
              };
              followButton.addEventListener('click',async()=>{const was=social.following;const ok=await socialAction(followButton,was?'community/follows/'+token:'community/follows',was?null:{publicSlug:token},was?'DELETE':'POST',was?'Volgen':'Volgend');if(ok)social.following=!was;});
              favoriteButton.addEventListener('click',async()=>{const was=social.favorite;const ok=await socialAction(favoriteButton,was?'community/favorites/'+token:'community/favorites',was?null:{publicSlug:token},was?'DELETE':'POST',was?'☆ Favoriet':'★ Favoriet');if(ok)social.favorite=!was;});
            }
            const stats=host.querySelector('.sb-ph-public-stats');Object.entries(p.stats||{}).forEach(([key,value])=>{const card=document.createElement('div');card.className='sb-ph-public-stat';const strong=document.createElement('strong');strong.textContent=String(value);const label=document.createElement('span');label.textContent=({level:'Level',xp:'XP',discoveries:'Ontdekkingen',collectibles:'Collectibles',trophies:'Trophies'})[key]||key;card.append(strong,label);stats.append(card);});
            const form=host.querySelector('#sb-ph-public-report');form.addEventListener('submit',async e=>{e.preventDefault();const p=e.currentTarget;const msg=p.querySelector('p');try{const session=await fetch('/api/v1/session',{credentials:'same-origin'}).then(r=>r.json());if(!session.data?.authenticated)throw new Error('Log in om een melding te versturen.');const response=await fetch('/api/v1/community/reports',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-CSRF-Token':session.data.csrfToken},body:JSON.stringify({publicSlug:token,reason:p.elements.reason.value,details:p.elements.details.value})}).then(r=>r.json());if(!response.ok)throw new Error(response.error?.message||'Melden is niet gelukt.');msg.textContent='Bedankt. Je melding is verstuurd.';}catch(error){msg.textContent=error.message;}});
            host.querySelector('#sb-ph-public-block').addEventListener('click',async()=>{const msg=form.querySelector('p');try{const session=await fetch('/api/v1/session',{credentials:'same-origin'}).then(r=>r.json());if(!session.data?.authenticated)throw new Error('Log in om een speler te blokkeren.');const response=await fetch('/api/v1/community/blocks',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-CSRF-Token':session.data.csrfToken},body:JSON.stringify({publicSlug:token})}).then(r=>r.json());if(!response.ok)throw new Error(response.error?.message||'Blokkeren is niet gelukt.');msg.textContent='Speler geblokkeerd.';}catch(error){msg.textContent=error.message;}});
          } else {
            const sh=data.share||{};host.innerHTML='<span class="sb-ph-eyebrow">GEDEELDE COMMUNITY-INHOUD</span><h1></h1><p class="sb-ph-public-by"></p><div class="sb-ph-public-items"></div><form id="sb-ph-share-report" class="sb-ph-public-report"><label>Reden<select name="reason"><option value="spam">Spam</option><option value="harassment">Intimidatie</option><option value="inappropriate">Ongepaste inhoud</option><option value="personal_information">Persoonlijke gegevens</option><option value="impersonation">Impersonatie</option><option value="other">Anders</option></select></label><label>Toelichting<textarea name="details" maxlength="500"></textarea></label><button type="submit">Gedeelde inhoud melden</button><p aria-live="polite"></p></form>';host.querySelector('h1').textContent=sh.title||'Gedeelde inhoud';host.querySelector('.sb-ph-public-by').textContent='Gedeeld door '+(sh.player?.gamertag||'SocialBoost-speler');const list=host.querySelector('.sb-ph-public-items');(sh.items||[]).forEach(item=>{const card=document.createElement('article');card.className='sb-ph-public-item';const title=document.createElement('strong');title.textContent=item.label;const category=document.createElement('span');category.textContent=item.category||'';card.append(title,category);list.append(card);});host.querySelector('#sb-ph-share-report').addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget;const msg=form.querySelector('p');try{const session=await fetch('/api/v1/session',{credentials:'same-origin'}).then(r=>r.json());if(!session.data?.authenticated)throw new Error('Log in om een melding te versturen.');const response=await fetch('/api/v1/community/reports',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-CSRF-Token':session.data.csrfToken},body:JSON.stringify({shareToken:token,reason:form.elements.reason.value,details:form.elements.details.value})}).then(r=>r.json());if(!response.ok)throw new Error(response.error?.message||'Melden is niet gelukt.');msg.textContent='Bedankt. Je melding is verstuurd.';}catch(error){msg.textContent=error.message;}});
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
        if (JSON.stringify(local) !== JSON.stringify(merged)) { UserStore.set(part, merged); changed++; }
      });
      return { changed };
    };
    // Render the supplied Mijn Leonida UX as the live staging experience.
    // The existing account/profile implementation remains available via ?account=1.
    if (publicParams.get('account') !== '1') {
      const mobileFrame = window.matchMedia('(max-width: 700px)').matches;
      const hostHeaderHeight = mobileFrame ? Math.ceil(document.querySelector('header')?.getBoundingClientRect().height || 52) : 150;
      const availableFrameHeight = Math.max(420, Math.floor(window.innerHeight - hostHeaderHeight));
      const frameHeight = mobileFrame ? availableFrameHeight + 'px' : 'calc(100dvh - 150px)';
      const frameMinHeight = mobileFrame ? '420px' : '520px';
      const frameMaxHeight = mobileFrame ? availableFrameHeight + 'px' : 'calc(100dvh - 150px)';
      view.innerHTML = '<iframe title="Mijn Leonida — nieuwe interface" src="/ux-demo.html?v=20261212-gta-icon-pack-v2" style="display:block;width:100%;height:'+frameHeight+';min-height:'+frameMinHeight+';max-height:'+frameMaxHeight+';border:0;background:#100e1a;overflow:hidden" loading="eager"></iframe>';
      return;
      return;
    }
    const { counts, xp, totalEntries, totalCollectibles } = getStats();

    const LEVEL_XP_TOTALS = [0,100,230,380,560,770,1010,1270,1560,1880,2230,2600,3000,3430,3880,4360,4870,5410,5970,6560,7180,7830,8500,9200,9930,10680,11460,12270,13110,13970,14860,15780,16730,17700,18700,19730,20780,21860,22970,24110,25270,26460,27680,28930,30200,31500,32830,34180,35560,36970];
    const LEVEL_RANKS = ['Nieuwkomer','Rookie','Street Scout','Verkenner','Local','Runner','Navigator','Driver','Tracker','Streetwise','Pathfinder','Wheelman','Road Captain','Outrider','Trailblazer','Specialist','Fixer','Operator','Enforcer','Veteran','Ace','Maverick','Strategist','Shadow','Kingpin','Shotcaller','Underboss','Collector','Mastermind','High Roller','Elite','Ghost','Phantom','Night Runner','Syndicate','Executive','Architect','Legend','Icon','Dominator','Untouchable','Overlord','Magnate','Warlord','Mythic','Immortal','Apex','Grandmaster','Iconic','Leonida Legend'];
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
    const progressionRewards = [
      {level:1,type:'badge',title:'Eerste Stap',detail:'Je reis door Leonida begint'},
      {level:3,type:'accent',title:'Neon Pink',detail:'Profielaccent'},
      {level:5,type:'title',title:'Local',detail:'Rangtitel'},
      {level:7,type:'frame',title:'Vice',detail:'Profielkader'},
      {level:9,type:'accent',title:'Ocean Drive',detail:'Gratis profielaccent'},
      {level:10,type:'badge',title:'Streetwise',detail:'Prestigebadge'},
      {level:11,type:'badge',title:'Sunshine State',detail:'Gratis badge'},
      {level:13,type:'frame',title:'Neon Palm',detail:'Profielkader'},

      {level:15,type:'title',title:'Trailblazer',detail:'Rangtitel'},
      {level:18,type:'theme',title:'Sunset',detail:'Dashboardthema'},
      {level:20,type:'badge',title:'Veteran',detail:'Prestigebadge'},
      {level:25,type:'bundle',title:'Kingpin',detail:'Titel en profielkader'},
      {level:30,type:'accent',title:'Vice Chrome',detail:'Gratis profielaccent'},
      {level:35,type:'badge',title:'Syndicate',detail:'Elite-onderscheiding'},
      {level:40,type:'theme',title:'Midnight',detail:'Dashboardthema'},
      {level:45,type:'title',title:'Mythic',detail:'Rangtitel'},
      {level:50,type:'bundle',title:'Leonida Legend',detail:'Legendarische titel, kader en badge'}
    ];
    const nextReward = progressionRewards.find(item => item.level > level) || null;
    const unlockedRewardCount = progressionRewards.filter(item => item.level <= level).length;
    const rewardPreview = progressionRewards;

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
      { id:'guide', title:'Voltooi je eerste gidsstap', detail:'Vink een stap af in een gids.', href:'#/intel', action:'Gidsen openen', done:counts.guideSteps > 0 }
    ];
    const statCards = [
      ['star', counts.favourites, 'Favorieten', '#/saved'],
      ['pin', counts.places, 'Locaties ontdekt', '#/progress'],
      ['gem', `${counts.collectibles}/${totalCollectibles}`, 'Collectibles gevonden', '#/tracker'],
      ['book', counts.guideSteps, 'Gidsstappen voltooid', '#/intel'],
      ['activity', counts.journal, 'Journal-items', '#/progress'],
      ['star', counts.cards, 'Kaarten ontdekt', '#/wiki'],
      ['folder', counts.collections, 'Collecties', '#/saved'],
      ['car', counts.garage, 'Voertuigen in garage', '#/progress'],
      ['trophy', counts.trophies, 'Trophies behaald', '#/progress'],
      ['target', counts.challenges, 'Challenges voltooid', '#/progress']
    ];

    view.innerHTML = `
      <section class="sb-playerhub" data-hub-view="sales">
        <div class="sb-ph-journey-topbar">
          <a class="sb-ph-journey-brand" href="#players" aria-label="Mijn Leonida start"><span class="sb-ph-journey-mark">${icon('sparkle')}</span><span>SOCIALBOOST<small>MIJN LEONIDA</small></span></a>
          <nav aria-label="Snelle navigatie"><a href="#players" data-hub-view="dash">${icon('activity')}<span>Mijn overzicht</span></a><a href="#/map">${icon('map')}<span>Leonida-kaart</span></a><a href="#players" data-hub-view="nav">${icon('book')}<span>Database</span></a><a href="#players" data-scroll-target="player-missions">${icon('target')}<span>Missies</span></a><a href="#/socialboost-intel">${icon('clapperboard')}<span>SocialBoost Intel</span></a></nav><div class="sb-ph-journey-mode" role="group" aria-label="Spelmodus"><button type="button" class="is-active" data-mode="story" aria-pressed="true">${icon('clapperboard')} Story</button><button type="button" data-mode="online" aria-pressed="false">${icon('globe')} Online</button></div>
          <a class="sb-ph-journey-account" href="#players" data-scroll-target="player-profile">${esc(gamertag)} <span aria-hidden="true">↗</span></a>
        </div>
        <section class="sb-ph-journey-welcome" aria-labelledby="sb-ph-journey-title">
          <div class="sb-ph-journey-copy"><span class="sb-ph-journey-eyebrow">SOCIALBOOST / JOUW PERSOONLIJKE GTA VI-HUB</span><h1 id="sb-ph-journey-title">Leonida ligt<br><span>aan je voeten.</span></h1>
            <p>Elke ontdekking brengt je verder. Kies je verhaal, verken de wereld en bouw aan jouw eigen Leonida-profiel. Van de eerste locatie tot 100% completion: jouw reis begint hier.</p>
            <div class="sb-ph-journey-actions"><a class="sb-ph-journey-primary" href="#players" data-hub-view="dash" data-scroll-target="player-overview">Start jouw avontuur <span aria-hidden="true">↗</span></a><a class="sb-ph-journey-secondary" href="#/map">Eerst de wereld verkennen →</a></div>
            <div class="sb-ph-journey-note"><i></i> STORY MODE & GTA ONLINE · IEDER HUN EIGEN VOORTGANG</div><p class="sb-ph-journey-privacy">Gratis beginnen. Ook als gast kun je direct ontdekken. Je houdt controle over je gegevens.</p>
          </div>
          <div class="sb-ph-journey-art" aria-hidden="true"><span class="sb-ph-journey-sun"></span><span class="sb-ph-journey-palm">${icon('globe')}</span><span class="sb-ph-journey-city">VICE<br>CITY</span><span class="sb-ph-journey-water"></span></div>
        </section>
        <section class="sb-ph-journey-benefits" aria-label="Wat je met Mijn Leonida kunt doen">
          <article><span>${icon('map')}</span><strong>Ontdek de wereld</strong><p>Verken de Leonida-kaart en houd je ontdekkingen bij.</p></article>
          <article><span>${icon('trophy')}</span><strong>Houd voortgang bij</strong><p>Vink locaties, collectibles en doelen af.</p></article>
          <article><span>${icon('star')}</span><strong>Verdien XP en levels</strong><p>Groei met echte, bevestigde activiteiten door 50 levels.</p></article>
          <article><span>${icon('compass')}</span><strong>Maak je eigen plan</strong><p>Bewaar interessante plekken en bepaal je volgende stap.</p></article>
          <article><span>${icon('book')}</span><strong>Doorzoek de database</strong><p>Vind informatie over locaties, voertuigen, personages en meer.</p></article>
          <article><span>${icon('user')}</span><strong>Bouw je profiel</strong><p>Bundel je reis, statistieken en ontdekkingen in één profiel.</p></article>
        </section>
        <section class="sb-ph-journey-how" aria-label="Zo werkt Mijn Leonida">
          <div class="sb-ph-journey-how-intro"><span class="sb-ph-journey-eyebrow">JOUW REIS, JOUW REGELS</span><h2>Van eerste ontdekking<br>naar Leonida-expert.</h2><p>Geen losse lijstjes. Eén plek om de wereld te verkennen, je voortgang te volgen en je volgende ontdekking te plannen.</p></div>
          <div class="sb-ph-journey-how-steps">
            <article><span>01</span><div><strong>Kies jouw verhaal</strong><p>Start met Story Mode en wissel tussen Jason, Lucia en Shared.</p></div></article>
            <article><span>02</span><div><strong>Ontdek en registreer</strong><p>Gebruik de kaart, database en gidsen. Jij bepaalt wat je hebt gevonden.</p></div></article>
            <article><span>03</span><div><strong>Zie je reis groeien</strong><p>Je echte voortgang en XP worden bijgewerkt op basis van bevestigde acties.</p></div></article>
          </div>
        </section>
        <section class="sb-ph-journey-modes" aria-label="Story Mode en GTA Online">
          <article class="is-live"><span>${icon('clapperboard')}</span><div><strong>GTA VI Story Mode</strong><p>Jason, Lucia en Shared met eigen ontdekkingsstatus. Je account-XP wordt binnen Story Mode maar één keer per kaartitem beloond.</p><em>VOORBEREIDING BESCHIKBAAR</em></div></article>
          <article class="is-live"><span>${icon('globe')}</span><div><strong>GTA Online</strong><p>Houd je eigen Online-doelen, crew-afspraken en sessienotities bij in de SocialBoost-planner. Je Online-voortgang blijft gescheiden van Story Mode; er is geen live Rockstar-koppeling.</p><em>PLANNER BESCHIKBAAR IN LEONIDA+</em></div></article>
        </section>
        <div class="sb-ph-xp-toast" id="sb-ph-xp-toast" role="status" aria-live="polite" hidden></div>\n        <section class="sb-ph-reference-nav" id="sb-ph-reference-nav" hidden>
          <div class="sb-ph-reference-nav-head"><div><span class="sb-ph-journey-eyebrow">MIJN LEONIDA / DATABASE</span><h1>Vind precies wat je zoekt.</h1><p>Je voortgang, de Leonida-database en alle onderdelen van jouw avontuur op één plek.</p></div><button type="button" class="sb-ph-reference-back" data-hub-view="dash">Terug naar mijn overzicht</button></div>
          <div class="sb-ph-reference-nav-grid"><aside class="sb-ph-reference-nav-groups">
            <section><h2>Voortgang</h2><a href="#players" data-scroll-target="player-overview">Overzicht</a><a href="#players" data-scroll-target="player-missions">Missies</a><a href="#players" data-scroll-target="player-plan">Mijn plan</a><a href="#players" data-scroll-target="player-profile">Profiel & account</a></section>
            <section><h2>Database</h2><a href="#/map">Leonida-kaart</a><a href="#/wiki">Locaties & database</a><a href="#/tracker">Collectibles</a><a href="#/intel">Gidsen</a></section>
            <section><h2>Over de game</h2><a href="#/news">GTA-nieuws</a><a href="#/progress">Voortgang</a></section>
            <section><h2>GTA Online</h2><a href="#players" data-hub-view="dash" data-hub-mode="online">Online overzicht</a></section>
          <section class="sb-ph-reference-intel"><h2>SocialBoost Intel · aparte omgeving</h2><p>Onafhankelijk nieuws, video’s en communitytips. Lezen en bewaren levert geen XP op.</p><a href="#/socialboost-intel">Open SocialBoost Intel</a></section></aside><div class="sb-ph-reference-nav-content">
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
              <section class="sb-ph-command-group"><h3>COMMUNITY</h3>
                <a href="#players" data-open-community data-search-terms="community spelers profiel delen volgen volgers ontdekken spelers"> <span>${icon('user')}</span> Community & spelers</a>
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
              <section class="sb-ph-command-group sb-ph-command-group-game"><h3>GTA 6 HQ · GAMEFUNCTIES</h3>
                <p class="sb-ph-command-group-note">Gamefuncties en ontdekkingen binnen de GTA 6 HQ-omgeving.</p>
                <a href="#/glitches" data-search-terms="gta 6 hq glitches updates cheats zeldzame voertuigen clips gamecontent"> <span>${icon('sparkle')}</span> Glitches &amp; Updates</a>
              </section>
              <section class="sb-ph-command-group sb-ph-command-group-intel"><h3>SOCIALBOOST INTEL · APARTE OMGEVING</h3>
                <p class="sb-ph-command-group-note">Onafhankelijk GTA VI-nieuws, video’s en communityontdekkingen. Content bekijken of bewaren geeft geen XP.</p>
                <a href="#/socialboost-intel" data-search-terms="socialboost intel content hub onafhankelijk nieuws overzicht"> <span>${icon('clapperboard')}</span> SocialBoost Intel openen</a>
                <a href="#/socialboost-glitches" data-search-terms="glitches community ontdekkingen"> <span>${icon('sparkle')}</span> Glitches & ontdekkingen</a>
                <a href="#/socialboost-videos" data-search-terms="video clips youtube"> <span>${icon('globe')}</span> Video’s & clips</a>
                <a href="#/socialboost-saved" data-search-terms="socialboost intel leeslijst bewaarde artikelen videos"> <span>${icon('heart')}</span> Mijn Intel-leeslijst</a>
              </section>
              <section class="sb-ph-command-group"><h3>GTA ONLINE</h3>
                <a href="#players" data-scroll-target="player-modes" data-search-terms="gta online online planner doelen crew afspraken sessienotities"> <span>${icon('globe')}</span> Online-planner</a>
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
            <div><span class="sb-ph-eyebrow">JOUW GTA VI-ERVARING</span><h2 id="sb-ph-modes-title">Kies jouw spelmodus</h2><p>Story Mode en GTA Online krijgen ieder hun eigen plek en voortgang. Zo blijft alles netjes gescheiden.</p></div>
            <span class="sb-ph-modes-note">APARTE VOORTGANG PER MODUS</span>
          </div>
          <div class="sb-ph-mode-tabs" role="tablist" aria-label="Kies een GTA VI-spelmodus">
            <button type="button" class="sb-ph-mode-tab is-active" id="sb-ph-mode-story-tab" role="tab" aria-selected="true" aria-controls="sb-ph-mode-story" data-mode="story"> <span aria-hidden="true">${icon('clapperboard')}</span><span><strong>Story Mode</strong><small>Verhaal & ontdekkingen</small></span></button>
            <button type="button" class="sb-ph-mode-tab" id="sb-ph-mode-online-tab" role="tab" aria-selected="false" aria-controls="sb-ph-mode-online" data-mode="online"><span aria-hidden="true">${icon('globe')}</span><span><strong>GTA Online</strong><small>Eigen doelen & crew-afspraken</small></span></button>
          </div>
          <div class="sb-ph-mode-panel" id="sb-ph-mode-story" role="tabpanel" aria-labelledby="sb-ph-mode-story-tab">
            <div class="sb-ph-mode-panel-copy"><span class="sb-ph-mode-status"><i></i> VOORBEREIDING BESCHIKBAAR</span><h3>Jouw verhaal in Leonida</h3><p>Hier houd je bij wat jij in Leonida ontdekt. Open de kaart, zoek iets op in de database of volg een gids. Vink zelf af wat je hebt gevonden. SocialBoost leest je GTA-savegame niet uit.</p><div class="sb-ph-mode-links"><a href="#/map">Open de Leonida-kaart <span aria-hidden="true">↗</span></a><a href="#/wiki">Bekijk de database <span aria-hidden="true">↗</span></a><a href="#/tracker">Volg collectibles <span aria-hidden="true">↗</span></a></div></div>
            <div class="sb-ph-mode-side"><span class="sb-ph-mode-side-icon" aria-hidden="true">${icon('map')}</span><strong>Jouw eigen Story Mode-lijst</strong><p>Houd ontdekkingen apart bij voor Jason, Lucia en Shared. Je bepaalt zelf wat je hebt gevonden.</p></div>
          </div>
          <div class="sb-ph-mode-panel sb-ph-mode-panel-online" id="sb-ph-mode-online" role="tabpanel" aria-labelledby="sb-ph-mode-online-tab" hidden>
            <div class="sb-ph-mode-panel-copy"><span class="sb-ph-mode-status"><i></i> PLANNER BESCHIKBAAR IN LEONIDA+</span><h3>Jouw GTA Online-overzicht</h3><p>Gebruik de SocialBoost-planner om je eigen Online-doelen, crew-afspraken en sessienotities vast te leggen. Je voert zelf in wat je hebt afgerond; SocialBoost leest geen live Rockstar-data uit. Je Story Mode-voortgang blijft volledig apart.</p><div class="sb-ph-mode-links"><a href="#/premium">Open de Leonida+ sessieplanner <span aria-hidden="true">↗</span></a><span class="is-muted">Eigen doelen & notities</span><span class="is-muted">Gescheiden van Story Mode</span></div></div>
            <div class="sb-ph-mode-side"><span class="sb-ph-mode-side-icon" aria-hidden="true">${icon('globe')}</span><strong>Jouw eigen Online-planner</strong><p>Leg doelen en crew-afspraken vast zonder een niet-bestaande live koppeling met Rockstar te suggereren.</p></div>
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
          <div class="sb-ph-onboarding-head"><div><span class="sb-ph-eyebrow">JOUW VOLGENDE STAPPEN</span><h2 id="sb-ph-onboarding-title">Begin jouw reis in Leonida</h2><p>Rond een paar stappen af en maak Mijn Leonida helemaal van jou.</p></div><div class="sb-ph-onboarding-score"><strong id="sb-ph-onboarding-count">0 / 3</strong><span>VOLTOOID</span></div><span class="sb-ph-onboarding-bonus">STARTBONUS +25 XP</span></div>
          <div class="sb-ph-onboarding-track" role="progressbar" aria-label="Voortgang van je startinstellingen" aria-valuemin="0" aria-valuemax="3" aria-valuenow="0" id="sb-ph-onboarding-progress"><span id="sb-ph-onboarding-bar" style="width:0%"></span></div>
          <div class="sb-ph-onboarding-grid">
            ${onboardingItems.map((item) => `<a class="sb-ph-onboarding-item ${item.done ? 'is-done' : ''}" href="${item.href}" ${item.target ? 'data-scroll-target="' + item.target + '"' : ''} data-onboarding-task="${item.id}" aria-label="${esc(item.title)}${item.done ? ', voltooid' : ''}"><span class="sb-ph-onboarding-check">${item.done ? icon('check') : '<span class="sb-ph-onboarding-number"></span>'}</span><span class="sb-ph-onboarding-copy"><strong>${esc(item.title)}</strong><small>${esc(item.detail)}</small></span><span class="sb-ph-onboarding-action">${item.done ? 'Voltooid' : esc(item.action)}</span></a>`).join('')}
          </div>
        </section>
        <section class="sb-ph-guest-banner" id="sb-ph-guest-banner" aria-label="Voortgang bewaren">
          <div><strong>Je voortgang staat alleen in deze browser</strong><p>Maak gratis een account om je profiel en voortgang veilig te bewaren en op andere apparaten verder te gaan.</p></div>
          <button type="button" class="sb-ph-button" id="sb-ph-guest-cta">Maak gratis account <span aria-hidden="true">→</span></button>
        </section>
        <section class="sb-ph-next-step" id="sb-ph-next-step" aria-labelledby="sb-ph-next-step-title">
          <div><span class="sb-ph-eyebrow">JOUW AANBEVOLEN ACTIE</span><h2 id="sb-ph-next-step-title">Beste volgende stap</h2><p id="sb-ph-next-step-copy">Kies een activiteit en verdien XP voor je SocialBoost-profiel.</p></div>
          <a class="sb-ph-button sb-ph-next-step-cta" id="sb-ph-next-step-cta" href="#player-missions">Bekijk dagmissies <span>+XP →</span></a>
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
          <details class="sb-ph-collapsible sb-ph-rewards-details">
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
            <a class="sb-ph-quick-card" href="#/intel"><span class="sb-ph-quick-icon">${icon("compass")}</span><strong>Gidsen & intel</strong><small>Vind tips en handige informatie</small><span>Lees gidsen <b>↗</b></span></a>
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
        <button type="button" data-command-mode="online" aria-pressed="false">Online</button>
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
      if(open){document.getElementById('sb-ph-command-search')?.focus();navDrawer?.scrollTo({top:0,behavior:'instant'});}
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
        if(!note)button.insertAdjacentHTML('afterend','<span class="sb-ph-command-mode-status" id="sb-ph-command-mode-status" role="status">Je Online-doelen en crew-afspraken worden apart bijgehouden. Je Story Mode-voortgang blijft bewaard.</span>');
      }else note?.remove();
    }));

    // Three-card first-visit tour; the same fixed help control remains available afterwards.
    view.insertAdjacentHTML('beforeend', `<nav class="sb-ph-mobile-nav" aria-label="Snelle navigatie">
        <a href="#player-overview" data-scroll-target="player-overview"><span>${icon('compass')}</span><small>Vandaag</small></a>
        <a href="#/map"><span>${icon('map')}</span><small>Kaart</small></a>
        <button type="button" data-mobile-search><span>${icon('search')}</span><small>Zoeken</small></button>
        <a href="#player-missions" data-scroll-target="player-missions"><span>${icon('calendar')}</span><small>Plan</small></a>
        <a href="#player-profile" data-scroll-target="player-profile"><span>${icon('user-round')}</span><small>Profiel</small></a>
        <a href="#/glitches" aria-label="GTA 6 HQ Glitches & Updates"><span>${icon('sparkle')}</span><small>Glitches</small></a>
      <a href="#/socialboost-intel" aria-label="SocialBoost Intel — aparte omgeving"><span>${icon('clapperboard')}</span><small>Intel</small></a></nav>
      <button type="button" class="sb-ph-help-button" id="sb-ph-help-open">Start rondleiding</button>
      <section class="sb-ph-tour" id="sb-ph-tour" role="dialog" aria-modal="true" aria-labelledby="sb-ph-tour-title" hidden>
        <div class="sb-ph-tour-spotlight" id="sb-ph-tour-spotlight" aria-hidden="true"></div>
        <div class="sb-ph-tour-card"><button type="button" class="sb-ph-tour-close" id="sb-ph-tour-close" aria-label="Rondleiding sluiten">×</button>
          <span class="sb-ph-eyebrow" id="sb-ph-tour-step">UITLEG · 1 VAN 5</span><h2 id="sb-ph-tour-title">Verdien XP</h2><p id="sb-ph-tour-copy">Ontdek database-items, voltooi gidsstappen, verzamel collectibles en claim missies. Daarmee verdien je SocialBoost-XP.</p>
          <div class="sb-ph-tour-actions"><button type="button" class="sb-ph-button sb-ph-button-secondary" id="sb-ph-tour-back" disabled>Vorige</button><button type="button" class="sb-ph-button" id="sb-ph-tour-next">Volgende</button></div>
        </div>
      </section>`);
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
      if (!control || !hubRoot.contains(control)) return;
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
      {title:'1. Kies je spelmodus',copy:'Begin met Story Mode of open je GTA Online-planner. Je kunt je eigen Online-doelen en crew-afspraken direct bijhouden; beide spelmodi blijven gescheiden.',target:'.sb-ph-reference-header'},
      {title:'2. Kies Jason, Lucia of Shared',copy:'Je ontdekkingen per personage blijven apart zichtbaar. Hetzelfde kaartitem levert binnen één account en spelmodus maar één keer XP op.',target:'[data-character-scope]'},
      {title:'3. Verken de kaart',copy:'Open de kaart, kies een locatie en registreer een nieuwe ontdekking. Je ziet daarna je bijgewerkte ontdekkingen en voortgang.',target:'.sb-ph-map-feature'},
      {title:'4. Volg missies en beloningen',copy:'Dagelijkse en wekelijkse missies, levels en beloningen helpen je om stap voor stap verder te komen. Alleen echte serverbevestigde voortgang telt mee.',target:'#player-missions'},
      {title:'5. Bewaar je Leonida-profiel',copy:'Je kunt beginnen als gast. Met een gratis account bewaar en synchroniseer je je profiel en voortgang. Je GTA-savegame wordt niet automatisch uitgelezen.',target:'#player-profile'}
    ];
    let tourIndex = 0;
    const tour = document.getElementById('sb-ph-tour');
    const positionTourSpotlight = () => {
      const card=tourCards[tourIndex], spotlight=document.getElementById('sb-ph-tour-spotlight');
      if(!spotlight||!tour||tour.hidden)return;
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
    const closeTour = () => { if(tour) tour.hidden=true; try{localStorage.setItem('sb-ph-tour-seen-v1','1');}catch { /* The help button remains available when storage is disabled. */ } document.getElementById('sb-ph-help-open')?.focus(); };
    const openTour = () => { tourIndex=0; renderTour(); if(tour) tour.hidden=false; document.getElementById('sb-ph-tour-next')?.focus(); };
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
      const response = await fetch('/api/v1/' + path, {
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
        const detail = nextPanel.querySelector('div span');
        if (small) small.textContent = nextReward ? 'EERSTVOLGENDE BELONING · LEVEL ' + nextReward.level : 'MAXIMALE RANG';
        if (strong) strong.textContent = nextReward ? nextReward.title : 'Leonida Legend';
        if (detail) detail.textContent = nextReward ? nextReward.detail + ' · Nog ' + Math.max(0, LEVEL_XP_TOTALS[nextReward.level - 1] - totalXp).toLocaleString('nl-NL') + ' XP' : 'Je hebt alle huidige levelbeloningen bereikt.';
      }
      const note = document.querySelector('.sb-ph-rewards-note');
      if (note) note.textContent = 'Je XP, streak en level worden door de SocialBoost-accountservice bijgehouden. Je voortgang wordt niet bepaald door een lokaal aangepast XP-totaal.';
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
        cta.href='#/intel';cta.textContent='Bekijk de gidsen →';copy.textContent='Je hebt al iets ontdekt. Volg nu een gids en vink je eerste stap af.';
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
      const routes = { discovery:'#/map', guide_step:'#/intel', collectible:'#/tracker', challenge:'#/progress' };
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
      const data = await apiRequest('progression/missions', null, 'GET');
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
        const response = await fetch('/api/v1/session', { credentials:'same-origin', cache:'no-store' });
        const result = await response.json();
        if (!response.ok || !result.ok) throw new Error('De accountservice is niet beschikbaar.');
        csrfToken = result.data?.csrfToken || '';
        setupGoogleSignIn(result.data?.googleClientId || '590724305432-095o1g565fmp7311b6a8tp0bsni6ul0o.apps.googleusercontent.com');
        if (result.data?.authenticated) {
          isAccountAuthenticated = true;
              refreshCommunityPanel();
          authStatus.textContent = 'Je account is gekoppeld. Je Mijn Leonida-profiel staat klaar.';
          authUser.textContent = result.data.user?.email || 'Je account';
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
    document.getElementById('sb-ph-register')?.addEventListener('click', () => setAuthMode('register'));
    authBack?.addEventListener('click', () => setAuthMode('login'));
    authForm?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const button = document.getElementById('sb-ph-login');
      const email = String(authForm.elements.email.value || '').trim();
      const password = String(authForm.elements.password.value || '');
      button.disabled = true;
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
        authMessage.textContent = 'Bezig met inloggen…';
        const data = await apiRequest('login', { email, password });
        authStatus.textContent = 'Je bent ingelogd.';
        updateOnboarding();
        try { await loadCloudProgression(); } catch { /* progression schema may not be deployed yet; local view remains available */ }
        authUser.textContent = data.user?.email || 'Je account';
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
      } catch (error) {
        authMessage.textContent = error.message + (error.code && error.code !== 'INVALID_REGISTRATION' ? ' [' + error.code + ']' : '');
        authMessage.classList.add('is-error');
      } finally { button.disabled = false; }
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
          history.replaceState(null, '', location.pathname + '#players');
        } else {
          const email = String(resetForm.elements.email.value || '').trim();
          const data = await apiRequest('forgot-password', { email });
          resetMessage.textContent = data.message || 'Als er een account bestaat, ontvang je instructies om je wachtwoord opnieuw in te stellen.';
        }
      } catch (error) {
        resetMessage.textContent = error.message;
      } finally { button.disabled = false; }
    });
    const accountParams = new URLSearchParams(location.hash.split('?')[1] || location.search.slice(1));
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
        syncableParts.forEach(part => {
          if (!Object.prototype.hasOwnProperty.call(remote, part)) return;
          const local = readStore(part, Array.isArray(remote[part]) ? [] : {});
          const merged = mergeAccountValue(local, remote[part], part);
          if (JSON.stringify(local) !== JSON.stringify(merged)) {
            UserStore.set(part, merged);
            changed++;
          }
        });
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
        ownerUserCache = Array.isArray(data.users) ? data.users : [];
        ownerCurrentUserId = String(data.currentUserId || '');
        const counts = data.counts || {};
        if (ownerCountsHost) ownerCountsHost.innerHTML = [
          ['Totaal', counts.total || 0], ['Actief', counts.active || 0],
          ['Wachten op verificatie', counts.pending || 0], ['Uitgeschakeld', counts.disabled || 0]
        ].map(([label,value]) => '<div class="sb-ph-owner-count"><strong>' + esc(value) + '</strong><small>' + esc(label) + '</small></div>').join('');
        renderOwnerUsers();
      } catch (error) {
        if (error.status === 403 || /geen toegang|eigenaar/i.test(error.message)) { if (ownerTools) ownerTools.hidden = true; return; }
        ownerUsersHost.textContent = error.message;
      } finally { ownerUsersRefresh.disabled = false; }
    };
    ownerUsersRefresh?.addEventListener('click', loadOwnerUsers);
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
        history.replaceState(null, '', location.pathname + '#players');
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
      if(!isAccountAuthenticated)return;
      try {
        const profileData=await apiRequest('profile',null,'GET');
        const privacy=document.getElementById('sb-ph-privacy-form');
        if(privacy){privacy.elements.visibility.value=profileData.profile.visibility||'private';privacy.querySelectorAll('[name="statsVisibility"]').forEach(c=>c.checked=(profileData.profile.statsVisibility||[]).includes(c.value));}
        await Promise.all([loadCommunityShares(),loadCommunityBlocks(),loadSocialList('following'),loadCommunityFeed()]);
      loadAchievementSharePicker();
      } catch(error) { communityMessage('sb-ph-community-privacy-message',error.message); }
      const mod=document.getElementById('sb-ph-moderation-panel');
      try { await apiRequest('community/moderation/queue',null,'GET'); if(mod)mod.hidden=false; }
      catch(error){ if(mod)mod.hidden=true; }
    };
    const openCommunity=()=>{if(!isAccountAuthenticated)return;if(communityPanel){communityPanel.hidden=false;document.getElementById('sb-ph-community-close')?.focus();}};
    const closeCommunity=()=>{if(communityPanel)communityPanel.hidden=true;document.getElementById('sb-ph-community-open')?.focus();};
    document.querySelector('[data-open-community]')?.addEventListener('click',event=>{
      event.preventDefault();
      if(isAccountAuthenticated){openCommunity();return;}
      if(settingsPanel)settingsPanel.open=true;
      const authForm=document.getElementById('sb-ph-auth-form');
      authForm?.scrollIntoView({behavior:'auto',block:'center'});
      authForm?.querySelector('[name="email"]')?.focus({preventScroll:true});
      const notice=document.getElementById('sb-ph-command-results');
      if(notice)notice.textContent='Log in of maak gratis een account aan om spelers te ontdekken en jouw community te beheren.';
    });
    document.getElementById('sb-ph-community-open')?.addEventListener('click',openCommunity);
    document.getElementById('sb-ph-community-close')?.addEventListener('click',closeCommunity);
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


  // Leonida+ conversion page. XP, levels, streaks and rewards remain outside the paid entitlement.
  function renderPremium() {
    document.title = 'Leonida+ | Haal meer uit jouw Leonida';
    const returnHashParams = new URLSearchParams(location.hash.split('?')[1] || '');
    const returnUrlParams = new URLSearchParams(location.search || '');
    returnHashParams.forEach((value,key) => { if (!returnUrlParams.has(key)) returnUrlParams.set(key,value); });
    const checkoutResult = returnUrlParams.get('checkout') || '';
    const returnedFromCheckout = returnUrlParams.has('session_id') || returnUrlParams.has('success') || returnUrlParams.has('canceled') || ['success','cancelled','canceled'].includes(checkoutResult);
    const canceledCheckout = returnUrlParams.has('canceled') || checkoutResult === 'cancelled' || checkoutResult === 'canceled';
    view.innerHTML = [
      '<main class="sb-premium-page sb-premium-v3" id="sb-premium-page">',
      '<a class="sb-premium-back" href="#players">← Terug naar Mijn Leonida</a>',
      '<section class="sb-plus-hero">',
      '<div class="sb-plus-hero-art" aria-hidden="true"><div class="sb-plus-sun"></div><div class="sb-plus-skyline"></div><div class="sb-plus-road"></div><span class="sb-plus-art-label">LEONIDA · YOUR WORLD</span></div>',
      '<div class="sb-plus-hero-content"><span class="sb-plus-kicker">SOCIALBOOST PRESENTS <b>LEONIDA+</b></span>',
      '<p class="sb-plus-eyebrow">VOOR SPELERS DIE ELKE HOEK WILLEN ONTDEKKEN</p>',
      '<h1>Jouw wereld.<br><em>Jouw ontdekking.</em><br>Meer uit Leonida.</h1>',
      '<p class="sb-plus-lead">Mijn Leonida bewaart jouw reis. Leonida+ geeft je nu extra gereedschap om je ontdekkingen te analyseren, je volgende doelen te plannen en je Story Mode- en GTA Online-sessies overzichtelijk te houden. Geen betaalde XP, levels of gamevoordelen — je betaalt voor slimme SocialBoost-tools rond jouw avontuur.</p>',
      '<div class="sb-plus-hero-bottom"><div class="sb-plus-price"><strong>€7,99</strong><span>per maand <i>·</i> inclusief btw</span></div><div class="sb-plus-hero-action"><button type="button" class="sb-premium-cta sb-premium-cta-main" id="sb-plus-checkout">Ontdek Leonida+</button><small>Optioneel abonnement · veilig via Stripe</small></div></div>',
      '<div class="sb-plus-proof"><span>✓ De gratis basis blijft waardevol</span><span>✓ XP en beloningen blijven gratis</span><span>✓ Opzegbaar via je account</span></div>',
      '</div></section>',
      '<section class="sb-premium-checkout-return" id="sb-plus-return-message" role="status" aria-live="polite" hidden></section>',
      '<section class="sb-plus-section sb-plus-intro-section"><div class="sb-plus-section-title"><span>MEER DAN EEN KAART</span><h2>Leonida ontdek je.<br><em>Mijn Leonida houdt het voor je bij.</em></h2><p>Je avontuur bestaat uit honderden kleine ontdekkingen. Mijn Leonida brengt ze samen op één plek — van locaties en collectibles tot je persoonlijke voortgang.</p></div><div class="sb-plus-feature-showcase"><article class="sb-plus-feature-main"><div class="sb-plus-feature-visual sb-plus-visual-map"><span class="sb-plus-visual-pin">⌖</span><span class="sb-plus-visual-route"></span><span class="sb-plus-visual-tag">YOUR DISCOVERY LOG</span></div><div><span class="sb-plus-feature-label">01 / ONTDEKKEN</span><h3>Maak Leonida jouw eigen atlas</h3><p>Bewaar plekken die je wilt bezoeken, verzamel interessante locaties en bouw aan een overzicht van jouw eigen ontdekkingen.</p></div></article><article class="sb-plus-feature"><div class="sb-plus-feature-visual sb-plus-visual-collection"><span>▤</span><b>COLLECTIONS</b><i>Organiseer je vondsten</i></div><span class="sb-plus-feature-label">02 / VERZAMELEN</span><h3>Alles wat je vindt, op zijn plek</h3><p>Houd favorieten, verzamelingen en persoonlijke notities overzichtelijk bij.</p></article><article class="sb-plus-feature"><div class="sb-plus-feature-visual sb-plus-visual-progress"><span class="sb-plus-progress-ring">↗</span><b>PLAYER JOURNEY</b><i>Jouw voortgang in beeld</i></div><span class="sb-plus-feature-label">03 / VOORTGANG</span><h3>Zie hoe ver je bent gekomen</h3><p>Volg je ontdekkingen, statistieken en prestaties in Mijn Leonida.</p></article></div></section>',
      '<section class="sb-plus-mode-band"><div><span>STORY MODE</span><strong>Jouw verhaal, jouw ontdekkingen.</strong></div><div><span>GTA ONLINE</span><strong>Jouw online wereld, jouw overzicht.</strong></div><p>Houd je ervaringen overzichtelijk. De voortgang van beide spelmodi blijft gescheiden.</p></section>',
      '<section class="sb-plus-section sb-plus-usecases" id="sb-plus-why-pay"><div class="sb-plus-section-title"><span>WAAROM ZOU JE HIERVOOR BETALEN?</span><h2>Je betaalt niet om verder te komen.<br><em>Je betaalt om slimmer te spelen.</em></h2><p>Voor €7,99 per maand krijg je extra SocialBoost-gereedschap dat je tijdens en na het gamen echt gebruikt: inzicht in je ontdekkingen, een concreet plan voor je volgende sessie en een plek om je eigen doelen en afspraken bij te houden.</p></div><div class="sb-plus-usecase-grid"><article><span class="sb-plus-usecase-number">VOORBEELD 01 · OVERZICHT</span><h3>“Wat heb ik eigenlijk al gevonden?”</h3><p>Je hebt meerdere avonden door Leonida gereden, maar weet niet meer hoeveel je hebt ontdekt. Open je persoonlijke rapport en zie bijvoorbeeld <strong>42 ontdekkingen</strong>, je voortgang per categorie en wat er nog openstaat.</p><div class="sb-plus-usecase-result"><b>Wat levert het op?</b><span>Je ziet waar je staat, kiest bewust je volgende categorie en kunt je rapport als CSV bewaren.</span></div></article><article><span class="sb-plus-usecase-number">VOORBEELD 02 · STORY MODE</span><h3>“Ik heb vanavond maar 45 minuten.”</h3><p>Je wilt niet doelloos rondrijden. Zet vooraf je eigen sessiedoel klaar: <strong>bezoek 3 onbekende locaties en zoek 2 collectibles.</strong> Vink na het spelen af wat je zelf hebt afgerond.</p><div class="sb-plus-usecase-result"><b>Wat levert het op?</b><span>Je begint met een plan en houdt je eigen sessiedoelen overzichtelijk bij.</span></div></article><article><span class="sb-plus-usecase-number">VOORBEELD 03 · GTA ONLINE</span><h3>“Vanavond spelen we met de crew.”</h3><p>Leg je eigen Online-doel vast, bijvoorbeeld <strong>twee activiteiten afronden</strong>. Noteer erbij: “vrijdag 20:00 verzamelen bij de garage” en houd na afloop bij wat jullie hebben gedaan.</p><div class="sb-plus-usecase-result"><b>Wat levert het op?</b><span>Afspraken, doelen en notities staan bij elkaar in jouw SocialBoost-sessieplanner.</span></div></article></div><p class="sb-plus-feature-status"><strong>Eerlijk en duidelijk:</strong> dit zijn voorbeelden van hoe je de tools gebruikt. Het rapport gebruikt jouw opgeslagen SocialBoost-activiteit. De planners bewaren jouw invoer op dit apparaat. SocialBoost leest geen live GTA-data uit en Leonida+ geeft geen betaalde XP, levels of gameplayvoordeel.</p></section>',
      '<section class="sb-plus-section sb-plus-elite" id="sb-plus-elite"><div class="sb-plus-section-title"><span>JOUW VOLGENDE STATUS · LEONIDA+</span><h2>Hoe word je <em>Elite?</em></h2><p>Leonida+ Elite is de herkenbare SocialBoost-lidmaatschapsstatus voor spelers die meer uit hun ontdekkingstocht willen halen. Zo bereik je die status — zonder je gratis gamevoortgang te kopen.</p></div><div class="sb-plus-elite-layout"><div class="sb-plus-elite-steps"><article><span>01</span><div><b>Maak je gratis account aan</b><p>Log in bij Mijn Leonida. Zo blijft je SocialBoost-account en je eigen voortgang van jou.</p></div></article><article><span>02</span><div><b>Kies Leonida+</b><p>Kies het optionele lidmaatschap voor €7,99 per maand inclusief btw. Je ziet eerst rustig wat je krijgt.</p></div></article><article><span>03</span><div><b>Bevestig je lidmaatschap</b><p>Rond de betaling af via de beveiligde betaalomgeving. Zodra SocialBoost de betaling bevestigt, wordt je Leonida+ Elite-status actief.</p></div></article></div><aside class="sb-plus-elite-card"><span class="sb-plus-elite-overline">YOUR MEMBERSHIP STATUS</span><div class="sb-plus-elite-emblem" aria-hidden="true">✦</div><strong>LEONIDA+ <em>ELITE</em></strong><span class="sb-plus-elite-caption">EXCLUSIVE SOCIALBOOST MEMBER</span><span class="sb-plus-elite-badge" id="sb-plus-elite-badge" hidden>✓ ELITE STATUS ACTIEF</span><p id="sb-plus-elite-status" role="status" aria-live="polite">Na bevestiging van je lidmaatschap wordt jouw Elite-status hier geactiveerd.</p></aside></div><p class="sb-plus-elite-note"><strong>Belangrijk verschil:</strong> Leonida+ Elite is je SocialBoost-lidmaatschapsstatus. Het is geen betaalde GTA-rank: je XP, levels, missies, streaks en alle 15 levelbeloningen verdien je gewoon gratis in Mijn Leonida. Je betaalt voor de extra rapportage- en planningstools.</p></section>',
      '<section class="sb-plus-free"><div><span class="sb-plus-kicker">ALTIJD GRATIS</span><h2>Je hoeft nooit te betalen om vooruit te komen.</h2><p>De kern van Mijn Leonida blijft voor iedereen toegankelijk. Je betaalt niet om XP te verdienen, levels te halen of beloningen vrij te spelen.</p></div><div class="sb-plus-free-list"><span>✓ Leonida-kaart en basisdatabase</span><span>✓ XP, levels en achievements</span><span>✓ Missies en streaks</span><span>✓ Alle 15 levelbeloningen</span><span>✓ Story Mode en GTA Online</span><span>✓ Je account en opgebouwde voortgang</span></div></section>',
      '<section class="sb-plus-section sb-plus-insights" id="sb-plus-insights"><div class="sb-plus-section-title"><span>LEONIDA+ TOOL 01 · PERSOONLIJKE INZICHTEN</span><h2>Niet meer zoeken op gevoel.<br><em>Zie precies waar je staat.</em></h2><p>Bekijk hoe een persoonlijk rapport je ontdekkingen inzichtelijk maakt. Je ziet niet alleen wat je hebt gevonden, maar ook waar nog werk ligt en welke categorie je volgende avond aandacht verdient.</p></div><div class="sb-plus-insights-panel" id="sb-plus-insights-content"><div class="sb-plus-insights-locked" data-premium-sample="report"><span class="sb-plus-preview-kicker">INTERACTIEF VOORBEELD · GEEN ECHTE SPELERDATA</span><strong>Zo ziet jouw persoonlijke rapport eruit</strong><p>Stel: je hebt verspreid over meerdere speelsessies 42 items ontdekt. Dit voorbeeld laat zien hoe Leonida+ jouw voortgang samenvat.</p><div class="sb-plus-demo-stats"><article><span>Ontdekkingen</span><b>42</b></article><article><span>Database-dekking</span><b>18%</b></article><article><span>Nog te vinden</span><b>191</b></article></div><div class="sb-plus-demo-bars"><p><span>Locaties</span><b>24 / 60 · 40%</b></p><i><em style="width:40%"></em></i><p><span>Collectibles</span><b>12 / 80 · 15%</b></p><i><em style="width:15%"></em></i><p><span>Activiteiten</span><b>3 / 35 · 9%</b></p><i><em style="width:9%"></em></i><p><span>Voertuigen</span><b>2 / 40 · 5%</b></p><i><em style="width:5%"></em></i><p><span>Overige items</span><b>1 / 18 · 6%</b></p><i><em style="width:6%"></em></i></div><div class="sb-plus-preview-export"><span>CSV-rapport</span><strong>Download je eigen categorieoverzicht na activatie van Leonida+.</strong></div><p class="sb-plus-insights-note">Voorbeeldcijfers zijn illustratief. Je eigen rapport gebruikt uitsluitend jouw opgeslagen SocialBoost-activiteit — geen live GTA-data.</p></div></div></section>',
      '<section class="sb-plus-section sb-plus-online-tools" id="sb-plus-online-tools"><div class="sb-plus-section-title"><span>LEONIDA+ TOOL 02 · STORY MODE & GTA ONLINE</span><h2>Elke sessie met een plan.<br><em>Jouw doelen, jouw overzicht.</em></h2><p>Maak vooraf een lijst met doelen, leg crew-afspraken vast en vink na je sessie af wat je hebt gedaan. Kies hieronder een voorbeeld voor Story Mode of GTA Online. Dit is een SocialBoost-planner: je voert zelf je doelen in; er is geen live koppeling met Rockstar.</p></div><div class="sb-plus-online-panel" id="sb-plus-online-content"><div class="sb-plus-online-locked" data-premium-sample="planner"><span class="sb-plus-preview-kicker">INTERACTIEVE DEMO · WIJZIGINGEN WORDEN NIET OPGESLAGEN</span><strong>Zo werkt jouw sessieplanner</strong><p>Wissel tussen spelmodi en vink voorbeeldtaken af. Na activatie maak je jouw eigen doelen, notities en sessiehistorie.</p><div class="sb-plus-demo-mode-tabs" role="group" aria-label="Kies een voorbeeldspelmodus"><button type="button" data-demo-mode="online" aria-pressed="true">GTA Online</button><button type="button" data-demo-mode="story" aria-pressed="false">Story Mode</button></div><div class="sb-plus-demo-session" data-demo-panel="online"><b>GTA ONLINE · CREW-AVOND</b><label><input type="checkbox" data-demo-task><span>Crew verzamelen en rollen verdelen</span></label><label><input type="checkbox" data-demo-task><span>Twee activiteiten afronden</span></label><label><input type="checkbox" data-demo-task><span>Nieuwe locatie ontdekken</span></label><label><input type="checkbox" data-demo-task><span>Opbrengst en notities vastleggen</span></label></div><div class="sb-plus-demo-session" data-demo-panel="story" hidden><b>STORY MODE · AVONDSessie</b><label><input type="checkbox" data-demo-task><span>Drie onbekende locaties bezoeken</span></label><label><input type="checkbox" data-demo-task><span>Twee collectibles zoeken</span></label><label><input type="checkbox" data-demo-task><span>Een gidsstap afronden</span></label><label><input type="checkbox" data-demo-task><span>Mijn ontdekkingen noteren</span></label></div><p class="sb-plus-demo-progress" id="sb-plus-demo-progress" role="status" aria-live="polite">0 van 4 voorbeeldtaken afgerond.</p><span>De demo wordt niet bewaard. Jouw eigen planner en CSV-overzicht zijn beschikbaar na activatie.</span></div></div></section>',
      '<section class="sb-plus-section sb-plus-compare"><div class="sb-plus-section-title"><span>GRATIS + LEONIDA+</span><h2>Wat krijg je concreet?</h2><p>Gratis houdt jouw voortgang bij. Leonida+ voegt direct bruikbare SocialBoost-tools toe om je ontdekkingstocht en speelsessies te plannen, analyseren en bewaren.</p></div><div class="sb-plus-compare-grid"><article><span class="sb-plus-plan-label">VOOR IEDEREEN</span><h3>Gratis</h3><p class="sb-plus-plan-price">€0 <small>altijd</small></p><ul><li>De Leonida Atlas en basisdatabase</li><li>Ontdekken en je voortgang bijhouden</li><li>XP, levels, missies en streaks</li><li>Alle 15 levelbeloningen</li><li>Story Mode en GTA Online</li></ul><span class="sb-plus-plan-foot">Een waardevolle ervaring, zonder betaalmuur op voortgang.</span></article><article class="sb-plus-plan-plus"><span class="sb-plus-plan-label">VOOR DE FANATIEKE ONTDEKKER</span><h3>Leonida+</h3><p class="sb-plus-plan-price">€7,99 <small>/ maand · incl. btw</small></p><ul><li>Alles uit de gratis versie</li><li>Persoonlijk rapport met categorieën, resterende items en CSV-export</li><li>Story Mode-sessieplanner met eigen doelen en afvinklijst</li><li>GTA Online-sessieplanner voor crew-doelen en sessienotities</li><li>Jouw sessiehistorie en doelen op dit apparaat bewaren</li><li>Optioneel en zelf te beheren</li></ul><button type="button" class="sb-premium-cta sb-premium-cta-main" id="sb-plus-checkout-bottom">Kies Leonida+</button><span class="sb-plus-plan-foot">Je betaalt voor SocialBoost. Niet voor GTA-content of in-game voordelen.</span></article></div></section>',
      '<section class="sb-plus-trust"><div><span>JOUW ACCOUNT. JOUW VOORTGANG.</span><h2>Wat jij hebt opgebouwd, blijft van jou.</h2><p>Je account, gesynchroniseerde voortgang, XP, levels, streaks en vrijgespeelde beloningen blijven van jou. Ook als je Leonida+ opzegt, raak je niets kwijt wat je hebt opgebouwd.</p></div><div class="sb-plus-trust-points"><article><b>01</b><strong>Geen pay-to-win</strong><span>Geen betaalde XP, levels of gamevoordelen.</span></article><article><b>02</b><strong>Zelf beheren</strong><span>Beheer of zeg je abonnement op via de beveiligde Stripe-omgeving.</span></article><article><b>03</b><strong>Veilig afrekenen</strong><span>Je betaalgegevens worden door Stripe verwerkt.</span></article></div></section>',
      '<section class="sb-plus-final"><div><span class="sb-plus-kicker">SOCIALBOOST · LEONIDA+</span><h2>Klaar om meer uit<br><em>jouw Leonida te halen?</em></h2><p>Één optioneel abonnement. Een wereld aan ontdekkingen.</p></div><div class="sb-plus-final-price"><strong>€7,99</strong><span>per maand · inclusief btw</span><button type="button" class="sb-premium-cta sb-premium-cta-main" id="sb-plus-checkout-final">Start met Leonida+</button><small>Je bevestigt je abonnement altijd eerst bij Stripe.</small></div></section>',
      '<section class="sb-plus-section sb-plus-faq-section"><div class="sb-plus-section-title"><span>GOED OM TE WETEN</span><h2>Veelgestelde vragen</h2></div><div class="sb-premium-faq">',
      '<details><summary>Waar betaal ik precies voor?</summary><p>Voor tools die je direct in SocialBoost gebruikt: een persoonlijk ontdekkingsrapport per categorie met resterende items en CSV-export, plus een Story Mode- en GTA Online-sessieplanner waarin je eigen doelen, crew-afspraken en notities vastlegt. De planners bewaren jouw invoer op dit apparaat. Ze lezen geen live GTA-data uit en geven geen in-game voordeel.</p></details>',
      '<details><summary>Blijven XP, levels en beloningen gratis?</summary><p>Ja. XP, levels, missies, streaks en alle 15 levelbeloningen blijven gratis beschikbaar. Leonida+ geeft geen betaalde XP of gameplayvoordeel.</p></details>',
      '<details><summary>Kan ik mijn voortgang op een ander apparaat herstellen?</summary><p>Voortgang die met je SocialBoost-account is gesynchroniseerd, kun je na inloggen op een ander apparaat terugvinden. Gastgegevens die alleen lokaal in je browser staan, worden niet automatisch overgezet.</p></details>',
      '<details><summary>Hoe zeg ik mijn abonnement op?</summary><p>Je beheert je abonnement via de beveiligde Stripe-klantomgeving. Opzeggen verwijdert je account of opgebouwde voortgang niet.</p></details>',
      '<details><summary>Welke betaalmethoden zijn beschikbaar?</summary><p>Stripe toont de betaalmethoden die voor jouw land, apparaat en abonnementsinstelling beschikbaar zijn, zoals iDEAL, Apple Pay of kaart.</p></details>',
      '<details><summary>Koop ik hiermee GTA-content of Rockstar-assets?</summary><p>Nee. Leonida+ is een onafhankelijk SocialBoost-abonnement voor aanvullende SocialBoost-tools. Het bevat geen GTA-content, Rockstar-assets, in-game valuta of officiële gamevoordelen. SocialBoost is niet verbonden aan Rockstar Games of Take-Two Interactive.</p></details>',
      '</div></section>',
      '<footer class="sb-premium-end"><span class="sb-premium-kicker">SOCIALBOOST <i aria-hidden="true">✦</i> LEONIDA+</span><p>Mijn Leonida bewaart jouw reis. Leonida+ geeft je extra mogelijkheden om die reis te organiseren — zonder je voortgang achter een betaalmuur te zetten.</p><a href="#players">Terug naar Mijn Leonida</a></footer>',
      '<section class="sb-plus-checkout-step" id="sb-plus-checkout-step" role="dialog" aria-modal="true" aria-labelledby="sb-plus-checkout-title" hidden><div class="sb-plus-checkout-card"><button type="button" class="sb-plus-checkout-close" id="sb-plus-checkout-close" aria-label="Sluiten">×</button><span class="sb-premium-kicker">SOCIALBOOST ✦ LEONIDA+</span><p class="sb-premium-eyebrow">JE ABONNEMENT</p><h2 id="sb-plus-checkout-title">Bijna klaar voor Leonida+.</h2><p>Je kiest voor Leonida+ voor €7,99 per maand inclusief btw. Controleer je abonnement en betaalmethode veilig bij Stripe. Je abonnement start pas nadat je daar bevestigt.</p><p class="sb-plus-checkout-account" id="sb-plus-checkout-account" role="status">Je accountstatus wordt gecontroleerd…</p><div class="sb-plus-checkout-actions"><a class="sb-premium-cta" id="sb-plus-checkout-account-link" href="#players?account=1" hidden>Gratis account aanmaken / inloggen</a><button type="button" class="sb-premium-cta" id="sb-plus-checkout-continue" hidden>Verder naar Stripe</button><button type="button" class="sb-premium-secondary" id="sb-plus-checkout-cancel">Nu niet</button></div><p class="sb-premium-footnote">Je gratis voortgang blijft van jou. Geen betaalde XP of levels.</p></div></section>',
      '</main>'
    ].join('');

    const root=view.querySelector('#sb-premium-page');
    const api=(path,options={})=>fetch('/api/v1/'+path,{credentials:'same-origin',...options});
    const renderPlusInsights=()=>{
      const host=root.querySelector('#sb-plus-insights-content');if(!host)return;
      // Keep the concrete, clearly labelled sample report visible before purchase.
      // The personalised report replaces it only after the server confirms an active subscription.
      if(!subscriptionActive){return;}
      let stats;try{stats=getStats();}catch(_){host.textContent='Je voortgangsrapport wordt geladen zodra jouw SocialBoost-gegevens beschikbaar zijn.';return;}
      const c=stats.counts||{};const rows=[['Ontdekkingen',c.discoveries||0],['Locaties',c.places||0],['Collectibles',c.collectibles||0],['Gidsstappen',c.guideSteps||0],['Challenges',c.challenges||0],['Trophies',c.trophies||0],['Journal-items',c.journal||0],['Favorieten',c.favourites||0],['Verzamelingen',c.collections||0],['Garagevoertuigen',c.garage||0]];
      const coverage=stats.totalEntries?Math.min(100,Math.round((Number(c.discoveries||0)/stats.totalEntries)*100)):0;
      const categoryRows=(stats.categoryBreakdown||[]).map(item=>'<article><span>'+esc(item.name)+'</span><strong>'+item.found+' / '+item.total+'</strong><small>'+item.remaining+' nog te ontdekken</small><i style="width:'+Math.round((item.found/Math.max(1,item.total))*100)+'%"></i></article>').join('');
      host.innerHTML='<div class="sb-plus-insights-head"><div><span>JOUW SOCIALBOOST-RAPPORT</span><strong>'+coverage+'% database-dekking</strong><small>'+Number(c.discoveries||0)+' van '+Number(stats.totalEntries||0)+' database-items ontdekt · '+Math.max(0,stats.totalEntries-Number(c.discoveries||0))+' nog open</small></div><button type="button" class="sb-premium-cta" id="sb-plus-export-report">Exporteer mijn rapport ↓</button></div><div class="sb-plus-insights-meter" role="img" aria-label="'+coverage+' procent database-dekking"><span style="width:'+coverage+'%"></span></div><div class="sb-plus-insights-grid">'+rows.map(([label,value])=>'<article><span>'+esc(label)+'</span><strong>'+Number(value||0).toLocaleString('nl-NL')+'</strong></article>').join('')+'</div><h3 class="sb-plus-breakdown-title">Waar zit jouw voortgang?</h3><div class="sb-plus-breakdown-grid">'+(categoryRows||'<p>Nog geen categoriegegevens beschikbaar.</p>')+'</div><p class="sb-plus-insights-note">Gebaseerd op jouw opgeslagen SocialBoost-activiteit. Dit zijn geen live statistieken uit GTA VI en deze inzichten geven geen gameplayvoordeel.</p>';
      const exportButton=host.querySelector('#sb-plus-export-report');exportButton?.addEventListener('click',()=>{const csv=[['Onderdeel','Aantal'],...rows,['Database-items totaal',stats.totalEntries||0],['Database-dekking (%)',coverage],['SocialBoost XP',stats.xp||0]].map(row=>row.map(value=>'"'+String(value).replace(/"/g,'""')+'"').join(';')).join('\\r\\n');const blob=new Blob(['\\uFEFF'+csv],{type:'text/csv;charset=utf-8'});const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download='mijn-leonida-plus-rapport.csv';link.click();URL.revokeObjectURL(url);});
    };
    const renderPlusOnlineTools=()=>{
      const host=root.querySelector('#sb-plus-online-content');if(!host)return;
      // Keep the illustrative session-planner preview visible before purchase.
      // Real saved goals remain available only after server-confirmed subscription status.
      if(!subscriptionActive){
        const sample=root.querySelector('[data-premium-sample="planner"]');
        if(sample){
          const panels=[...sample.querySelectorAll('[data-demo-panel]')],tabs=[...sample.querySelectorAll('[data-demo-mode]')],status=sample.querySelector('#sb-plus-demo-progress');
          const update=()=>{const panel=panels.find(item=>!item.hidden);if(!panel||!status)return;const checks=[...panel.querySelectorAll('[data-demo-task]')];const done=checks.filter(input=>input.checked).length;status.textContent=done+' van '+checks.length+' voorbeeldtaken afgerond.';};
          tabs.forEach(tab=>tab.addEventListener('click',()=>{const mode=tab.dataset.demoMode;tabs.forEach(item=>item.setAttribute('aria-pressed',String(item===tab)));panels.forEach(panel=>{panel.hidden=panel.dataset.demoPanel!==mode;});update();}));
          panels.forEach(panel=>panel.querySelectorAll('[data-demo-task]').forEach(input=>input.addEventListener('change',update)));
          update();
        }
        return;
      }
      const key='socialboost-leonida-plus-sessions-v1';let entries=[];try{entries=JSON.parse(localStorage.getItem(key)||'[]');if(!Array.isArray(entries))entries=[];}catch(_){entries=[];}
      const draw=()=>{host.innerHTML='<div class="sb-plus-online-form"><label for="sb-plus-session-mode">Spelmodus</label><select id="sb-plus-session-mode"><option value="Story Mode">Story Mode</option><option value="GTA Online">GTA Online</option></select><label for="sb-plus-session-goal">Wat wil je bereiken?</label><input id="sb-plus-session-goal" maxlength="120" placeholder="Bijv. drie locaties ontdekken / crew-avond plannen"><label for="sb-plus-session-note">Notitie of crew-afspraak (optioneel)</label><textarea id="sb-plus-session-note" maxlength="500" rows="2" placeholder="Bijv. vrijdag 20:00, verzamelen bij de garage..."></textarea><button type="button" class="sb-premium-cta" id="sb-plus-session-add">+ Doel toevoegen</button></div><div class="sb-plus-session-toolbar"><span>'+entries.length+' '+(entries.length===1?'doel in je overzicht':'doelen in je overzicht')+'</span><button type="button" class="sb-plus-session-export" id="sb-plus-session-export" '+(!entries.length?'disabled':'')+'>Exporteer overzicht ↓</button></div><div class="sb-plus-session-list">'+(entries.length?entries.map((item,index)=>'<article class="'+(item.done?'is-done':'')+'"><label><input type="checkbox" data-session-done="'+index+'" '+(item.done?'checked':'')+'><span><b>'+esc(item.mode)+'</b><strong>'+esc(item.goal)+'</strong><small>'+esc(item.note||'Geen extra notitie')+'</small><small class="sb-plus-session-date">'+esc(item.createdAt?new Date(item.createdAt).toLocaleString('nl-NL'):'Eerder opgeslagen')+'</small></span></label><button type="button" data-session-delete="'+index+'">Verwijder</button></article>').join(''):'<p class="sb-plus-session-empty">Nog geen doelen. Voeg hierboven je eerste speelsessie toe.</p>')+'</div><p class="sb-plus-insights-note">Jouw planner wordt lokaal op dit apparaat bewaard. Dit is geen koppeling met Rockstar of live game-statistieken.</p>';
        host.querySelector('#sb-plus-session-add')?.addEventListener('click',()=>{const goal=host.querySelector('#sb-plus-session-goal').value.trim();if(!goal){host.querySelector('#sb-plus-session-goal').focus();return;}entries.unshift({mode:host.querySelector('#sb-plus-session-mode').value,goal,note:host.querySelector('#sb-plus-session-note').value.trim(),done:false,createdAt:new Date().toISOString()});localStorage.setItem(key,JSON.stringify(entries));draw();});
        host.querySelector('#sb-plus-session-export')?.addEventListener('click',()=>{if(!entries.length)return;const csv=[['Spelmodus','Doel','Notitie','Status','Aangemaakt'],...entries.map(item=>[item.mode,item.goal,item.note||'',item.done?'Afgerond':'Open',item.createdAt||''])].map(row=>row.map(value=>'"'+String(value??'').replace(/"/g,'""')+'"').join(';')).join('\\r\\n');const blob=new Blob(['\\uFEFF'+csv],{type:'text/csv;charset=utf-8'});const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download='mijn-leonida-plus-sessies.csv';link.click();URL.revokeObjectURL(url);});
        host.querySelectorAll('[data-session-done]').forEach(input=>input.addEventListener('change',()=>{entries[Number(input.dataset.sessionDone)].done=input.checked;localStorage.setItem(key,JSON.stringify(entries));draw();}));
        host.querySelectorAll('[data-session-delete]').forEach(button=>button.addEventListener('click',()=>{entries.splice(Number(button.dataset.sessionDelete),1);localStorage.setItem(key,JSON.stringify(entries));draw();}));
      };draw();
    };
    let session=null, stripeAuthenticated=false, subscriptionActive=false;
    const checkoutButton=root.querySelector('#sb-plus-checkout');
    const bottomCheckoutButton=root.querySelector('#sb-plus-checkout-bottom');
    const finalCheckoutButton=root.querySelector('#sb-plus-checkout-final');
    const portalButton=document.createElement('button');
    portalButton.type='button';portalButton.id='sb-plus-portal';portalButton.className='sb-premium-cta sb-premium-cta-portal';portalButton.textContent='Beheer abonnement';portalButton.hidden=true;
    root.querySelector('.sb-plus-hero-action').appendChild(portalButton);
    const paymentMessage=document.createElement('p');paymentMessage.id='sb-plus-payment-message';paymentMessage.className='sb-plus-message';paymentMessage.setAttribute('role','status');paymentMessage.setAttribute('aria-live','polite');root.querySelector('.sb-plus-hero-action').appendChild(paymentMessage);
    const checkoutStep=root.querySelector('#sb-plus-checkout-step');
    const checkoutAccount=root.querySelector('#sb-plus-checkout-account');
    const accountLink=root.querySelector('#sb-plus-checkout-account-link');
    const continueButton=root.querySelector('#sb-plus-checkout-continue');
    const returnMessage=root.querySelector('#sb-plus-return-message');
    const checkoutButtons=[checkoutButton,bottomCheckoutButton,finalCheckoutButton];
    const openCheckoutStep=()=>{
      checkoutStep.hidden=false;
      checkoutAccount.textContent=stripeAuthenticated?'Je bent ingelogd. We controleren je abonnementsstatus voordat je naar Stripe gaat.':'Maak eerst gratis een SocialBoost-account aan of log in. Daarna kun je direct verder met Leonida+.';
      accountLink.hidden=stripeAuthenticated;
      continueButton.hidden=!stripeAuthenticated;
      root.querySelector('#sb-plus-checkout-close').focus();
    };
    const closeCheckoutStep=()=>{checkoutStep.hidden=true;checkoutButton.focus();};
    root.querySelector('#sb-plus-checkout-close').addEventListener('click',closeCheckoutStep);
    root.querySelector('#sb-plus-checkout-cancel').addEventListener('click',closeCheckoutStep);
    checkoutStep.addEventListener('click',event=>{if(event.target===checkoutStep)closeCheckoutStep();});
    checkoutButtons.forEach(button=>button.addEventListener('click',openCheckoutStep));
    const post=async(path,payload)=>{
      if(!session){const sr=await api('session');const sj=await sr.json();session=sj.data||null;}
      if(!session?.csrfToken)throw new Error('Log in om verder te gaan. Vernieuw de pagina als je al bent ingelogd.');
      const res=await api(path,{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':session.csrfToken},body:JSON.stringify(payload)});
      const json=await res.json();if(!res.ok||!json.ok)throw new Error(json.error?.message||'Dit is niet gelukt. Probeer het later opnieuw.');
      return json.data||{};
    };
    const paymentAction=async(path,button)=>{
      button.disabled=true;
      try{const data=await post('leonida-plus/stripe/'+path,{});if(!data.url)throw new Error('Stripe heeft geen veilige betaallink teruggegeven.');location.assign(data.url);}
      catch(err){paymentMessage.textContent=err.message;button.disabled=false;}
    };
    continueButton.addEventListener('click',async()=>{checkoutStep.hidden=true;await paymentAction('checkout',continueButton);});
    portalButton.addEventListener('click',()=>paymentAction('portal',portalButton));
    const setCheckoutState=(available)=>{
      checkoutButtons.forEach(button=>{button.hidden=!available||subscriptionActive;button.disabled=!available||subscriptionActive;});
      portalButton.hidden=!available||!stripeAuthenticated||!subscriptionActive;
    };
    const refreshStatus=async()=>{
      try{
        const [sessionResponse,paymentResponse]=await Promise.all([api('session'),api('leonida-plus/stripe/status')]);
        const sessionJson=await sessionResponse.json().catch(()=>({}));const paymentJson=await paymentResponse.json().catch(()=>({}));
        session=sessionJson.data||null;const pd=paymentJson.data||{};
        stripeAuthenticated=!!pd.authenticated;const status=String(pd.subscription?.status||'').toLowerCase();
        subscriptionActive=!!pd.subscription&&['active','trialing'].includes(status);setCheckoutState(!!pd.available);
        const eliteStatus=root.querySelector('#sb-plus-elite-status');const eliteBadge=root.querySelector('#sb-plus-elite-badge');
        if(eliteStatus)eliteStatus.textContent=subscriptionActive?'Je bent Leonida+ Elite. SocialBoost heeft je lidmaatschap bevestigd. Welkom bij de club.':'Na bevestiging van je lidmaatschap wordt jouw Elite-status hier geactiveerd. Je gratis voortgang blijft altijd van jou.';
        if(eliteBadge)eliteBadge.hidden=!subscriptionActive;
        renderPlusInsights();renderPlusOnlineTools();
        if(subscriptionActive)paymentMessage.textContent='Je Leonida+ abonnement is actief. Fijn dat je erbij bent.';
        else if(pd.subscription)paymentMessage.textContent='Je abonnementsstatus wordt bijgewerkt: '+status+'. Je voortgang blijft beschikbaar.';
        else if(!pd.available)paymentMessage.textContent='Afrekenen is tijdelijk niet beschikbaar. Probeer het later opnieuw.';
        if(returnedFromCheckout){
          returnMessage.hidden=false;
          if(canceledCheckout)returnMessage.textContent='Je hebt het afrekenen geannuleerd. Er is geen abonnement geactiveerd.';
          else if(subscriptionActive)returnMessage.textContent='Welkom bij Leonida+! Je abonnement is door SocialBoost bevestigd.';
          else returnMessage.textContent='Bedankt voor je terugkeer. We wachten op de bevestiging van Stripe. Toegang wordt pas geactiveerd na server-side bevestiging.';
          history.replaceState(null,'',location.pathname+'#/premium');
        }
      }catch(_){setCheckoutState(false);if(returnedFromCheckout){returnMessage.hidden=false;returnMessage.textContent='We konden je betaling nog niet controleren. Er wordt geen toegang verleend op basis van deze terugkeerlink.';}}
    };
    if(returnedFromCheckout){returnMessage.hidden=false;returnMessage.textContent='We controleren je betaling veilig bij SocialBoost…';}
    refreshStatus();
  }

  // The existing XP progression dashboard remains the Players page; My Leonida is an alias.
  function renderPlayers() { renderMyLeonida(); }

  EXTRA_PAGES.myLeonida = renderMyLeonida;
  EXTRA_PAGES.players = renderPlayers;
  EXTRA_PAGES.premium = renderPremium;

  const makePlayerHubLink = (iconClass, route = 'players', label = 'Mijn Leonida') => {
    const link = document.createElement('a');
    link.href = route === 'players' ? '#players' : '#/' + route;
    link.dataset.route = route;
    link.dataset.socialboostLink = route;
    link.title = label;
    link.setAttribute('aria-label', label);
    if (route === 'premium') link.dataset.searchTerms = 'leonida plus premium abonnement voordelen gratis voorbereiden';
    if (route === 'socialboost-intel') link.dataset.searchTerms = 'socialboost intel gta vi nieuws glitches cheats video ontdekkingen';
    const icon = route === 'socialboost-intel'
      ? '<path d="M5 3h10l4 4v14H5z"></path><path d="M15 3v5h5M8 12h8M8 16h8"></path>'
      : route === 'premium'
        ? '<path d="m12 2 2.4 6.1L21 10.5l-6.6 2.4L12 19l-2.4-6.1L3 10.5l6.6-2.4L12 2Z"></path><path d="m19 16 .9 2.1L22 19l-2.1.9L19 22l-.9-2.1L16 19l2.1-.9L19 16Z"></path>'
        : '<path d="M12 3.2 14.7 8.7 20.8 9.6 16.4 13.9 17.4 20 12 17.1 6.6 20 7.6 13.9 3.2 9.6 9.3 8.7z"></path><circle cx="12" cy="11.5" r="2.1"></circle>';
    link.innerHTML = '<svg class="' + iconClass + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + icon + '</svg><span>' + label + '</span>';
    return link;
  };

  // Keep Mijn Leonida reachable from both the primary navigation and the persistent sidebar.
  const primaryNav = document.getElementById('nav');
  if (primaryNav && !primaryNav.querySelector('[data-route="players"]')) {
    const more = document.getElementById('nav-more');
    primaryNav.insertBefore(makePlayerHubLink('nav-icon'), more || null);
  }

  const sideNav = document.querySelector('.side-scroll');
  const primarySideGroup = sideNav?.querySelector('#side-links-0');
  if (primarySideGroup && !primarySideGroup.querySelector('[data-route="players"]')) {
    primarySideGroup.appendChild(makePlayerHubLink('i side-ico'));
  }
  if (primarySideGroup && !primarySideGroup.querySelector('[data-socialboost-link="premium"]')) primarySideGroup.appendChild(makePlayerHubLink('i side-ico', 'premium', 'Leonida+ Premium'));
  if (primarySideGroup && !primarySideGroup.querySelector('[data-socialboost-link="socialboost-intel"]')) primarySideGroup.appendChild(makePlayerHubLink('i side-ico', 'socialboost-intel', 'SocialBoost Intel'));

  const menu = document.getElementById('nav-more-menu');
  if (menu && !menu.querySelector('[data-route="players"]')) menu.insertBefore(makePlayerHubLink('mega-icon'), menu.firstChild);
  if (menu && !menu.querySelector('[data-route="premium"]')) menu.appendChild(makePlayerHubLink('mega-icon', 'premium', 'Leonida+'));
  if (menu && !menu.querySelector('[data-socialboost-link="socialboost-intel"]')) menu.appendChild(makePlayerHubLink('mega-icon', 'socialboost-intel', 'SocialBoost Intel'));

  function renderSocialBoostContent(route='content') {
    document.title='SocialBoost Intel | GTA VI nieuws & ontdekkingen';
    const description=document.querySelector('meta[name="description"]');
    if(description) description.content='Onafhankelijke SocialBoost GTA VI-content: nieuws, glitches, cheats, video’s en ontdekkingen.';
    view.innerHTML='<div class="sb-content-hub-root"><div class="sb-ch-empty"><strong>Content Hub wordt geopend…</strong><p>SocialBoost haalt de nieuwste intel op.</p></div></div>';
    const root=view.querySelector('.sb-content-hub-root');
    if(window.SocialBoostContentHub) window.SocialBoostContentHub.render(root,route);
    else {
      let script=document.querySelector('script[data-socialboost-content]');
      if(!script){script=document.createElement('script');script.dataset.socialboostContent='true';const playerHubScript=document.querySelector('script[src*="/player-hub/players.js"]');const assetVersion=playerHubScript?new URL(playerHubScript.src).searchParams.get('v'):'restore';script.src='/socialboost-content.js?v='+encodeURIComponent(assetVersion||'restore');document.head.appendChild(script);}
      script.addEventListener('load',()=>window.SocialBoostContentHub?.render(root,route),{once:true});
      script.addEventListener('error',()=>{root.innerHTML='<div class="sb-ch-empty is-error"><strong>Content Hub kon niet worden geladen.</strong><p>Ververs de pagina om opnieuw te proberen.</p></div>';},{once:true});
    }
  }

  // SocialBoost Intel owns an explicit route namespace. Never shadow GTA 6 HQ's
  // existing #/news or #/saved routes (or any other upstream route).
  EXTRA_PAGES['socialboost-intel'] = () => renderSocialBoostContent('content');
  EXTRA_PAGES['socialboost-news'] = () => renderSocialBoostContent('news');
  EXTRA_PAGES['socialboost-glitches'] = () => renderSocialBoostContent('glitches');
  EXTRA_PAGES['socialboost-cheats'] = () => renderSocialBoostContent('cheats');
  EXTRA_PAGES['socialboost-videos'] = () => renderSocialBoostContent('videos');
  EXTRA_PAGES['socialboost-saved'] = () => renderSocialBoostContent('saved');




})();

/* Staging-only: trigger automated Chromium inspection of the deployed Player Hub. */

/* Browser inspection runner compatibility fix. */

// Phase 3: separate Story Mode and GTA Online presentation without inventing game data.

/* Staging release marker: approved guided Story Mode UX pass. */
