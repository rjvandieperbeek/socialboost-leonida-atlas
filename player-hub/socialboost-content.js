/* global window, document, localStorage, URL, fetch, Element */
/* SocialBoost Content Hub — daily newsroom and community discoveries; isolated from XP/progression. */
(() => {
  'use strict';
  if (window.__sbSocialBoostContentLoaded) return;
  window.__sbSocialBoostContentLoaded = true;
  const SAVED_KEY = 'sb-leonida-content-saved-v1';
  const VALID_VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const readSaved = () => { try { const value = JSON.parse(localStorage.getItem(SAVED_KEY) || '[]'); return Array.isArray(value) ? value.filter(item => typeof item === 'string') : []; } catch { return []; } };
  const saveSaved = items => { try { localStorage.setItem(SAVED_KEY, JSON.stringify([...new Set(items)])); return true; } catch { return false; } };
  const safeUrl = value => { try { const url = new URL(String(value || '')); return url.protocol === 'https:' ? url.href : ''; } catch { return ''; } };
  const formatDate = value => { const date = new Date(value || ''); return Number.isNaN(date.getTime()) ? 'Datum onbekend' : new Intl.DateTimeFormat('nl-NL', {day:'numeric', month:'short', year:'numeric'}).format(date); };
  const formatUpdated = value => { const date = new Date(value || ''); return Number.isNaN(date.getTime()) ? 'Update wordt opgehaald' : new Intl.DateTimeFormat('nl-NL', {day:'numeric', month:'short', hour:'2-digit', minute:'2-digit'}).format(date); };
  const loadFeed = async name => {
    const response = await fetch('/content/' + name, {cache:'no-store', credentials:'same-origin', headers:{Accept:'application/json'}});
    if (!response.ok) throw new Error('Feed niet beschikbaar (' + response.status + ').');
    const data = await response.json();
    if (!Array.isArray(data?.items)) throw new Error('Ongeldig feedformaat.');
    return {items:data.items.filter(item => item && typeof item.title === 'string' && item.title.trim()), updatedAt:data.updatedAt || ''};
  };
  const state = {news:[], videos:[], newsUpdated:'', videosUpdated:'', route:'content', filter:'all', query:'', loading:true, error:''};
  let activeRoot = null;
  const all = () => [...state.news, ...state.videos].sort((a,b) => String(b.publishedAt || '').localeCompare(String(a.publishedAt || '')));
  const itemKey = item => String(item.id || item.videoId || item.sourceUrl || item.title);
  const items = () => {
    let rows = all();
    if (state.route === 'news') rows = rows.filter(item => ['Official','Publisher'].includes(item.sourceType) && ['GTA VI News','Patches'].includes(item.category));
    else if (state.route === 'glitches') rows = rows.filter(item => ['Glitches','Rare Vehicles','Rare Items'].includes(item.category));
    else if (state.route === 'cheats') rows = rows.filter(item => item.category === 'Cheats');
    else if (state.route === 'videos') rows = rows.filter(item => Boolean(item.videoId));
    else if (state.route === 'saved') { const saved = new Set(readSaved()); rows = rows.filter(item => saved.has(itemKey(item))); }
    const filterCategories = {glitches:'Glitches',vehicles:'Rare Vehicles',items:'Rare Items',cheats:'Cheats',patches:'Patches',news:'GTA VI News',discoveries:'Discoveries'};
    if (state.filter !== 'all' && filterCategories[state.filter]) rows = rows.filter(item => item.category === filterCategories[state.filter] && (state.filter !== 'news' || ['Official','Publisher'].includes(item.sourceType)));
    const query = state.query.trim().toLocaleLowerCase('nl');
    return query ? rows.filter(item => [item.title,item.summary,item.category,item.topic,item.source,item.channelName].join(' ').toLocaleLowerCase('nl').includes(query)) : rows;
  };
  const sourceLabel = item => item.sourceType === 'Official' ? 'Officiële Rockstar-bron' : item.sourceType === 'Publisher' ? 'Gamesmedia · redactie' : 'Community · niet geverifieerd';
  const sourceClass = item => item.sourceType === 'Official' ? 'is-official' : item.sourceType === 'Publisher' ? 'is-publisher' : 'is-community';
  const videoMarkup = item => {
    const id = VALID_VIDEO_ID.test(String(item.videoId || '')) ? String(item.videoId) : '';
    if (!id) return '';
    return '<div class="sb-ch-player" data-video="' + esc(id) + '" data-title="' + esc(item.title) + '"><div class="sb-ch-player-placeholder"><span class="sb-ch-play-mark" aria-hidden="true">▶</span><strong>Bekijk de video</strong><small>Privacyvriendelijke YouTube-player · pas na jouw klik</small><button type="button" class="sb-ch-load-video">Video laden</button><a href="' + esc('https://www.youtube.com/watch?v=' + id) + '" target="_blank" rel="noopener noreferrer">Open op YouTube ↗</a></div></div>';
  };
  const card = item => {
    const source = safeUrl(item.articleUrl || item.sourceUrl);
    const saved = readSaved().includes(itemKey(item));
    return '<article class="sb-ch-card"><div class="sb-ch-card-top"><span class="sb-ch-category">' + esc(item.category || 'Ontdekking') + '</span><time datetime="' + esc(item.publishedAt || '') + '">' + esc(formatDate(item.publishedAt)) + '</time></div><div class="sb-ch-card-tags"><span class="' + sourceClass(item) + '">' + esc(sourceLabel(item)) + '</span><span>' + esc(item.gameMode || 'Modus niet bevestigd') + '</span></div><h3>' + esc(item.title) + '</h3><p class="sb-ch-byline">' + esc(item.channelName || item.source || 'Bron niet vermeld') + '</p><p class="sb-ch-summary">' + esc(item.summary || 'Open de oorspronkelijke bron voor meer informatie.') + '</p>' + (item.videoId ? videoMarkup(item) : '') + '<div class="sb-ch-card-footer"><button class="sb-ch-save" type="button" data-save-id="' + esc(itemKey(item)) + '" aria-pressed="' + String(saved) + '">' + (saved ? '★ Opgeslagen' : '☆ Bewaar') + '</button>' + (source ? '<a href="' + esc(source) + '" target="_blank" rel="noopener noreferrer">Bron bekijken ↗</a>' : '') + '</div></article>';
  };
  const featured = () => {
    const news = state.news.filter(item => ['Official','Publisher'].includes(item.sourceType)).sort((a,b) => String(b.publishedAt || '').localeCompare(String(a.publishedAt || '')))[0];
    const clip = state.videos.find(item => item.videoId);
    if (!news && !clip) return '';
    const newsCard = news ? '<article class="sb-ch-featured-news"><span class="sb-ch-feature-label">LAATSTE NIEUWS</span><span class="sb-ch-feature-category">' + esc(news.category) + ' · ' + esc(formatDate(news.publishedAt)) + '</span><h2>' + esc(news.title) + '</h2><p>' + esc(news.summary) + '</p><div class="sb-ch-feature-footer"><span>' + esc(sourceLabel(news)) + ' · ' + esc(news.source) + '</span><a href="' + esc(safeUrl(news.sourceUrl)) + '" target="_blank" rel="noopener noreferrer">Lees bij de bron ↗</a></div></article>' : '';
    const videoCard = clip ? '<article class="sb-ch-featured-video"><span class="sb-ch-feature-label">NIEUWSTE VIDEO</span><span class="sb-ch-feature-category">' + esc(clip.category) + ' · ' + esc(formatDate(clip.publishedAt)) + '</span><h2>' + esc(clip.title) + '</h2><p>' + esc(clip.channelName || clip.source || 'YouTube-community') + ' · communitytip, nog niet onafhankelijk getest.</p>' + videoMarkup(clip) + '</article>' : '';
    return '<section class="sb-ch-featured" aria-label="Uitgelicht">' + newsCard + videoCard + '</section>';
  };
  const render = root => {
    const rows = items(), unique = all();
    const headline = state.route === 'content' ? 'Jouw dagelijkse GTA VI-intel' : ({news:'Nieuws & updates',glitches:'Glitches & ontdekkingen',cheats:'Cheats & secrets',videos:'Video’s & clips',saved:'Mijn leeslijst'}[state.route] || 'Content Hub');
    const routeHref = id => ({content:'#/socialboost-intel',news:'#/socialboost-news',glitches:'#/socialboost-glitches',cheats:'#/socialboost-cheats',videos:'#/socialboost-videos',saved:'#/socialboost-saved'}[id] || '#/socialboost-intel');
    const tab = (id,label) => '<a class="' + (state.route === id ? 'is-active' : '') + '" href="' + routeHref(id) + '">' + label + '</a>';
    const filters = [['all','Alles'],['news','Nieuws'],['glitches','Glitches'],['vehicles','Zeldzame voertuigen'],['items','Rare items'],['cheats','Cheats'],['discoveries','Ontdekkingen'],['patches','Patches']].map(([id,label]) => '<button type="button" data-filter="' + id + '" class="' + (state.filter === id ? 'is-active' : '') + '">' + label + '</button>').join('');
    let body;
    if (state.loading) body = '<div class="sb-ch-empty"><strong>De intel desk wordt bijgewerkt…</strong><p>We halen de nieuwste nieuwsberichten en communityvideo’s op.</p></div>';
    else if (state.error) body = '<div class="sb-ch-empty is-error"><strong>De contentfeed kon niet worden geladen.</strong><p>' + esc(state.error) + '</p><button class="sb-ch-retry" type="button">Opnieuw proberen</button></div>';
    else if (rows.length) body = '<div class="sb-ch-grid">' + rows.map(card).join('') + '</div>';
    else body = '<div class="sb-ch-empty"><strong>' + (state.route === 'cheats' ? 'Nog geen bruikbare cheatcodes gevonden.' : state.route === 'saved' ? 'Je leeslijst is nog leeg.' : 'Geen items gevonden.') + '</strong><p>' + (state.route === 'saved' ? 'Bewaar een nieuwsbericht, glitch of video om het hier terug te vinden.' : 'Pas je zoekopdracht of filter aan. SocialBoost vult de feed automatisch aan.') + '</p></div>';
    const updatedAt = [state.newsUpdated,state.videosUpdated].filter(Boolean).sort().at(-1);
    root.innerHTML = '<main class="sb-content-hub"><nav class="sb-ch-breadcrumb"><a href="#players">Mijn Leonida</a><span>›</span><strong>SocialBoost Intel</strong></nav><header class="sb-ch-hero"><div class="sb-ch-hero-copy"><span class="sb-ch-kicker">SOCIALBOOST INTEL / ONAFHANKELIJK VAN GTA 6 HQ</span><h1>' + esc(headline) + '</h1><p>Een aparte SocialBoost-omgeving voor GTA VI-nieuws, video’s, glitches en communityontdekkingen. Bronnen en verificatiestatus zijn altijd zichtbaar.</p><div class="sb-ch-hero-meta"><span><i></i> Automatische dagelijkse update</span><span>' + unique.filter(item => item.sourceType === 'Official').length + ' officiële items</span><span>' + unique.filter(item => item.sourceType === 'Publisher').length + ' gamesmedia-items</span><span>' + state.videos.length + ' video’s & communitytips</span></div><div class="sb-ch-updated">Laatst bijgewerkt: ' + esc(formatUpdated(updatedAt)) + ' · feeds worden dagelijks vernieuwd</div></div><div class="sb-ch-hero-art" aria-hidden="true"><span>VI</span><i></i><b></b></div></header><aside class="sb-ch-separation" aria-label="Verschil tussen SocialBoost Intel en GTA 6 HQ"><div class="sb-ch-separation-copy"><span>APARTE SOCIALBOOST-OMGEVING</span><strong>Je bent nu in SocialBoost Intel — niet in GTA 6 HQ.</strong><p>Hier lees je onafhankelijke berichtgeving en bekijk je video’s en communitytips. Lezen of bewaren levert geen XP op. Je kaart, database, collectibles en XP blijven bij GTA 6 HQ.</p></div><div class="sb-ch-separation-links"><a href="#players">Terug naar Mijn Leonida</a><a href="#/map">Naar GTA 6 HQ-kaart ↗</a></div></aside>' + (state.route === 'content' ? featured() : '') + '<nav class="sb-ch-tabs" aria-label="Contentcategorieën">' + tab('content','Overzicht') + tab('news','Nieuws') + tab('glitches','Glitches') + tab('cheats','Cheats') + tab('videos','Video’s') + tab('saved','Leeslijst') + '</nav><section class="sb-ch-toolbar"><label class="sb-ch-search"><span aria-hidden="true">⌕</span><input id="sb-ch-search" type="search" value="' + esc(state.query) + '" placeholder="Zoek nieuws, glitches, voertuigen…" aria-label="Zoek in Content Hub"></label><a class="sb-ch-saved-shortcut" href="#/socialboost-saved">☆ Mijn Intel-leeslijst <b>' + readSaved().length + '</b></a></section><p class="sb-ch-storage-note">Je Intel-leeslijst wordt op dit apparaat bewaard. Synchronisatie met je SocialBoost-account is nog niet beschikbaar.</p>' + (['content','glitches','videos'].includes(state.route) ? '<div class="sb-ch-filters" aria-label="Filter content">' + filters + '</div>' : '') + '<div class="sb-ch-results"><strong>' + rows.length + ' items</strong><span>Nieuwste eerst · bron en datum zichtbaar</span></div>' + body + '<p class="sb-ch-disclaimer">SocialBoost verzamelt onafhankelijke berichtgeving en communityontdekkingen. Rockstar-aankondigingen zijn herkenbaar als officieel; redactionele artikelen en communitytips worden nooit als Rockstar-bevestiging gepresenteerd. Communitytips zijn onbevestigd totdat ze afzonderlijk zijn getest. SocialBoost Intel staat los van GTA 6 HQ. Lezen of bewaren levert geen XP op; je bestaande map-, collectible- en XP-voortgang blijft ongewijzigd.</p></main>';
    // One delegated handler on the live root survives every innerHTML refresh.
    root.onclick = event => {
      const button = event.target?.closest?.('.sb-ch-filters [data-filter]');
      const nextFilter = button?.dataset.filter;
      if (!button || !root.contains(button) || !nextFilter || nextFilter === state.filter) return;
      state.filter = nextFilter;
      render(root);
    };
    bind(root);
  };
  const bind = root => {
    // Bind search, save and video actions to the current render. Filters are
    // delegated from the document below so they survive host route replacements.
    root.querySelector('#sb-ch-search')?.addEventListener('input', event => { state.query = event.target.value; const cursor = event.target.selectionStart; render(root); const input = root.querySelector('#sb-ch-search'); input?.focus(); input?.setSelectionRange(cursor,cursor); });
    root.querySelectorAll('[data-save-id]').forEach(button => button.addEventListener('click', () => { const id = button.dataset.saveId, old = readSaved(), next = old.includes(id) ? old.filter(item => item !== id) : [...old,id]; if (!saveSaved(next)) { button.textContent = 'Opslaan niet mogelijk'; return; } render(root); }));
    root.querySelectorAll('.sb-ch-load-video').forEach(button => button.addEventListener('click', () => { const host = button.closest('.sb-ch-player'), id = host?.dataset.video; if (!host || !VALID_VIDEO_ID.test(id || '')) return; const frame = document.createElement('iframe'); frame.src = 'https://www.youtube-nocookie.com/embed/' + id; frame.title = host.dataset.title || 'GTA VI communityvideo'; frame.loading = 'lazy'; frame.referrerPolicy = 'strict-origin-when-cross-origin'; frame.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share'; frame.allowFullscreen = true; host.replaceChildren(frame); }));
    root.querySelector('.sb-ch-retry')?.addEventListener('click', () => { void load(root); });
  };
  // Capture filters before host-level click handlers can intercept route content.
  document.addEventListener('click', event => {
    const button = event.target instanceof Element ? event.target.closest('.sb-ch-filters [data-filter]') : null;
    if (!button) return;
    const root = button.closest('.sb-content-hub-root');
    const nextFilter = button.dataset.filter;
    if (!root || !root.isConnected || !nextFilter || nextFilter === state.filter) return;
    state.filter = nextFilter;
    render(root);
  }, true);

  async function load(root) {
    state.loading = true; state.error = ''; render(root);
    try {
      const [news,videos] = await Promise.all([loadFeed('socialboost_news.json'),loadFeed('socialboost_videos.json')]);
      state.news = news.items; state.videos = videos.items; state.newsUpdated = news.updatedAt; state.videosUpdated = videos.updatedAt; state.loading = false;
    } catch (error) { state.loading = false; state.error = error instanceof Error ? error.message : 'Onbekende feedfout.'; }
    render(root);
  }

  window.SocialBoostContentHub = {
    render:(root,route='content') => { activeRoot = root; state.route = route; state.filter = 'all'; state.query = ''; void load(root); },
    refresh:() => { if (activeRoot?.isConnected) void load(activeRoot); },
    savedCount:() => readSaved().length
  };
})();
