/* global EXTRA_PAGES, view, state, pageHead, esc, entryLink, getJson, videoTile, fetch, document */
/* SocialBoost Content hub: news, approved media and gameplay glitches. */
(function registerSocialBoostContent() {
  if (typeof EXTRA_PAGES === 'undefined' || typeof view === 'undefined') return;

  const dateLabel = (value) => {
    const raw = String(value || '').slice(0, 10);
    const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return match ? match[3] + '-' + match[2] + '-' + match[1] : 'Datum onbekend';
  };
  const confidenceLabel = (value) => ({
    official: 'Officieel',
    community: 'Community',
    reported: 'Gemeld',
    unverified: 'Onbevestigd',
  }[String(value || '').toLowerCase()] || 'Bronstatus');
  const rightsLabel = (value) => ({
    approved: 'Goedgekeurd',
    permission_required: 'Toestemming vereist',
    unknown: 'Rechten onbekend',
    rejected: 'Afgewezen',
  }[String(value || '').toLowerCase()] || 'Rechtenstatus onbekend');

  EXTRA_PAGES.content = async function renderSocialBoostContent(_a, _b, params) {
    const news = (state.wiki?.news || []).slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    const glitches = (state.wiki?.gameplay || [])
      .filter((entry) => /glitch|exploit|bug|duplication/i.test(String(entry.name || '') + ' ' + (entry.tags || []).join(' ')))
      .sort((a, b) => String(b.verified || b.date || '').localeCompare(String(a.verified || a.date || '')))
      .slice(0, 4);
    const latestNews = news.slice(0, 4);

    view.innerHTML = `
      ${pageHead('Content', 'Nieuws, clips en glitches uit Leonida. Automatisch bijgewerkt, met zichtbare bron- en rechtenstatus.')}
      <section class="sb-content-hero">
        <div class="sb-content-hero-copy">
          <span class="sb-content-kicker">SOCIALBOOST INTEL</span>
          <h2>Alles wat speelt in Leonida.</h2>
          <p>De nieuwste updates, video’s en ontdekte glitches op één plek. Kies een onderwerp of bekijk de volledige bibliotheek.</p>
          <div class="sb-content-filters" role="group" aria-label="Filter content">
            <button type="button" data-content-filter="all" aria-pressed="true">Alles</button>
            <button type="button" data-content-filter="news" aria-pressed="false">Nieuws</button>
            <button type="button" data-content-filter="videos" aria-pressed="false">Video’s & clips</button>
            <button type="button" data-content-filter="glitches" aria-pressed="false">Glitches</button>
          </div>
          <p class="sb-content-footnote">Feeditems worden uit de bestaande, gecontroleerde SocialBoost-contentbronnen geladen.</p>
        </div>
        <div class="sb-content-hero-stat">
          <span class="sb-content-stat-label">IN DE CONTENTFEED</span>
          <strong>${news.length + glitches.length}</strong>
          <span>nieuws- en gameplay-items</span>
          <div class="sb-content-stat-row"><span>Nieuws</span><b>${news.length}</b></div>
          <div class="sb-content-stat-row"><span>Glitches & updates</span><b>${glitches.length}</b></div>
        </div>
      </section>

      <div class="sb-content-sections">
        <section class="sb-content-section" data-content-section="news">
          <header class="sb-content-section-head">
            <div><span class="sb-content-kicker">LAATSTE UPDATES</span><h2>Nieuws & Intel</h2></div>
            <a class="sb-content-more" href="#/intel">Alle Intel bekijken <span aria-hidden="true">→</span></a>
          </header>
          <div class="sb-content-card-grid">
            ${latestNews.length ? latestNews.map((item) => `
              <a class="sb-content-card sb-content-news-card" href="#/intel">
                <div class="sb-content-meta"><span>${dateLabel(item.date)}</span><span class="sb-content-status">${confidenceLabel(item.confidence)}</span></div>
                <h3>${esc(item.name || 'Update')}</h3>
                <p>${esc(item.summary || '')}</p>
                <span class="sb-content-card-link">Lees de volledige tijdlijn <span aria-hidden="true">→</span></span>
              </a>`).join('') : '<p class="sb-content-empty">Er zijn nog geen nieuwsitems beschikbaar.</p>'}
          </div>
        </section>

        <section class="sb-content-section" data-content-section="videos">
          <header class="sb-content-section-head">
            <div><span class="sb-content-kicker">KIJK & ONTDEK</span><h2>Video’s & clips</h2></div>
            <a class="sb-content-more" href="#/media">Alle media bekijken <span aria-hidden="true">→</span></a>
          </header>
          <div class="sb-content-video-grid" id="sb-content-videos">
            <p class="sb-content-empty">Video’s worden geladen…</p>
          </div>
          <p class="sb-content-rights-note">Bij media blijft de herkomst- en rechtenstatus zichtbaar. Afgewezen items worden niet getoond.</p>
        </section>

        <section class="sb-content-section" data-content-section="glitches">
          <header class="sb-content-section-head">
            <div><span class="sb-content-kicker">GEVONDEN IN LEONIDA</span><h2>Glitches & updates</h2></div>
            <a class="sb-content-more" href="#/wiki/gameplay">Gameplay-database <span aria-hidden="true">→</span></a>
          </header>
          <div class="sb-content-card-grid">
            ${glitches.length ? glitches.map((item) => `
              <a class="sb-content-card sb-content-glitch-card" href="${esc(entryLink('gameplay', item.slug))}">
                <div class="sb-content-meta"><span class="sb-content-status">Gameplay</span><span>${dateLabel(item.verified || item.date)}</span></div>
                <h3>${esc(item.name || 'Glitch')}</h3>
                <p>${esc(item.summary || '')}</p>
                <span class="sb-content-card-link">Bekijk stappen & details <span aria-hidden="true">→</span></span>
              </a>`).join('') : '<p class="sb-content-empty">Er zijn nog geen goedgekeurde glitch-items beschikbaar.</p>'}
          </div>
        </section>
      </div>`;

    const filterButtons = [...view.querySelectorAll('[data-content-filter]')];
    const sections = [...view.querySelectorAll('[data-content-section]')];
    const applyFilter = (filter) => {
      const active = ['all', 'news', 'videos', 'glitches'].includes(filter) ? filter : 'all';
      filterButtons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.contentFilter === active)));
      sections.forEach((section) => { section.hidden = active !== 'all' && section.dataset.contentSection !== active; });
    };
    filterButtons.forEach((button) => button.addEventListener('click', () => applyFilter(button.dataset.contentFilter)));
    applyFilter(params?.get('filter') || 'all');

    const videoHost = view.querySelector('#sb-content-videos');
    try {
      const media = await getJson('/api/media');
      if (!videoHost?.isConnected) return;
      const videos = (media.videos || [])
        .filter((item) => item.approval_status !== 'rejected' && item.rights !== 'rejected')
        .slice(0, 3);
      if (!videos.length) {
        videoHost.innerHTML = '<p class="sb-content-empty">Er zijn op dit moment geen goedgekeurde video’s beschikbaar. Bekijk de volledige mediabibliotheek voor de nieuwste beelden.</p>';
        return;
      }
      videoHost.innerHTML = videos.map((item) => `
        <article class="sb-content-video-card">
          <a class="sb-content-video-preview" href="#/media" aria-label="Bekijk ${esc(item.title || 'video')} in de mediabibliotheek">
            ${typeof videoTile === 'function' ? videoTile(item, 'loop') : `<video src="${esc(item.src || '')}" muted playsinline preload="metadata"></video>`}
            <span class="sb-content-play" aria-hidden="true">▶</span>
          </a>
          <div class="sb-content-video-copy">
            <h3>${esc(item.title || 'Leonida video')}</h3>
            <p>${esc(item.alt || '')}</p>
            <span class="sb-content-status">${rightsLabel(item.rights)}</span>
          </div>
        </article>`).join('');
      videoHost.querySelectorAll('video').forEach((video) => {
        const card = video.closest('.sb-content-video-card');
        card?.addEventListener('mouseenter', () => video.play().catch(() => {}));
        card?.addEventListener('mouseleave', () => video.pause());
        card?.addEventListener('focusin', () => video.play().catch(() => {}));
        card?.addEventListener('focusout', () => video.pause());
      });
    } catch (_) {
      if (videoHost?.isConnected) videoHost.innerHTML = '<p class="sb-content-empty">De videofeed kon niet worden geladen. Probeer het later opnieuw of open de mediabibliotheek.</p>';
    }
  };

  // ---------- Glitches & Clips (#/glitches) ----------
  // Privacy first: nothing is requested from YouTube while the page loads. A card shows a local
  // picture (or a plain panel) with a play button; only a tap on that button creates the
  // youtube-nocookie.com player. Only clips that a moderator approved are shown.
  const CLIP_CATEGORIES = ['Glitches', 'Secrets', 'Easter Eggs', 'Hidden Locations', 'Funny Moments', 'Gameplay', 'Discoveries', 'Tips & Tricks'];
  const CLIPS_FEED_URL = '/scripts/socialboost-clips.json';
  const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
  const isApprovedClip = (item) => item && typeof item === 'object'
    && VIDEO_ID.test(String(item.videoId || ''))
    && String(item.status || '').toLowerCase() === 'approved'
    && CLIP_CATEGORIES.includes(item.category)
    && typeof item.title === 'string' && item.title.trim() !== '';
  const loadClipsFeed = async () => {
    try {
      const response = await fetch(CLIPS_FEED_URL, { cache: 'no-store' });
      if (!response.ok) return [];
      const data = await response.json();
      return (Array.isArray(data) ? data : (data.items || []))
        .filter(isApprovedClip)
        .sort((a, b) => String(b.publishedAt || '').localeCompare(String(a.publishedAt || '')));
    } catch (_) {
      return [];
    }
  };
  const localThumb = (item) => (typeof item.thumb === 'string' && /^\/(?!\/)[\w./-]+$/.test(item.thumb)) ? item.thumb : '';
  const clipCard = (item, featured) => {
    const thumb = localThumb(item);
    return `
      <article class="sb-clip-card${featured ? ' is-featured' : ''}" data-clip-category="${esc(item.category)}">
        <div class="sb-clip-media" data-clip-media>
          ${thumb ? `<img src="${esc(thumb)}" alt="" loading="lazy" decoding="async">` : ''}
          <span class="sb-clip-badge">${esc(item.category)}</span>
          <button type="button" class="sb-clip-play" data-clip-play="${esc(item.videoId)}" data-clip-title="${esc(item.title)}" aria-label="Video afspelen: ${esc(item.title)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg></button>
          <span class="sb-clip-hint">Tik om af te spelen. Tot dan laadt er niets van YouTube.</span>
        </div>
        <div class="sb-clip-body">
          <h3>${esc(item.title)}</h3>
          <div class="sb-clip-meta"><span>${esc(item.channel || 'Onbekende maker')}</span><span>${dateLabel(item.publishedAt)}</span></div>
          ${item.description ? `<p>${esc(item.description)}</p>` : ''}
          <a class="sb-clip-original" href="https://www.youtube.com/watch?v=${esc(item.videoId)}" target="_blank" rel="noopener noreferrer">Bekijk het origineel op YouTube <span aria-hidden="true">↗</span></a>
        </div>
      </article>`;
  };

  EXTRA_PAGES.glitches = async function renderSocialBoostGlitches() {
    const clips = await loadClipsFeed();
    const present = CLIP_CATEGORIES.filter((name) => clips.some((item) => item.category === name));
    const dbGlitches = (state.wiki?.gameplay || [])
      .filter((entry) => /glitch|exploit|bug|duplication/i.test(String(entry.name || '') + ' ' + (entry.tags || []).join(' ')))
      .sort((a, b) => String(b.verified || b.date || '').localeCompare(String(a.verified || a.date || '')))
      .slice(0, 6);

    view.innerHTML = `
      ${pageHead('Glitches & Clips', 'Glitches, secrets en bijzondere clips uit Leonida, met de maker erbij.')}
      <div class="sb-clips-wrap">
      <section class="sb-clips-intro">
        <span class="sb-content-kicker">SOCIALBOOST · INTEL</span>
        <h2>Glitches. <em>Clips. Secrets.</em></h2>
        <p class="sb-clips-privacy"><strong>Privacy eerst.</strong> Er laadt niets van YouTube totdat jij op afspelen tikt. Dan opent de video via youtube-nocookie.com. YouTube kan bij het afspelen gegevens verwerken. Elke clip is door een moderator goedgekeurd, noemt de maker en linkt naar het origineel.</p>
      </section>
      ${clips.length ? `
        <div class="sb-clips-filters" role="group" aria-label="Filter op categorie">
          <button type="button" data-clip-filter="all" aria-pressed="true">Alles <span>${clips.length}</span></button>
          ${present.map((name) => `<button type="button" data-clip-filter="${esc(name)}" aria-pressed="false">${esc(name)} <span>${clips.filter((item) => item.category === name).length}</span></button>`).join('')}
        </div>
        <div class="sb-clips-grid" id="sb-clips-grid">${clips.map((item, index) => clipCard(item, index === 0)).join('')}</div>`
      : `<section class="sb-clips-empty"><h3>De eerste clips komen eraan</h3><p>Nieuwe video’s worden eerst gecontroleerd en verschijnen hier pas na goedkeuring. Bekijk ondertussen de glitches uit de database.</p></section>`}
      ${dbGlitches.length ? `
        <section class="sb-content-section" aria-labelledby="sb-clips-db-title">
          <header class="sb-content-section-head">
            <div><span class="sb-content-kicker">UIT DE DATABASE</span><h2 id="sb-clips-db-title">Glitches en bugs met stappen</h2></div>
            <a class="sb-content-more" href="#/wiki/gameplay">Gameplay-database <span aria-hidden="true">→</span></a>
          </header>
          <div class="sb-content-card-grid">${dbGlitches.map((item) => `
            <a class="sb-content-card sb-content-glitch-card" href="${esc(entryLink('gameplay', item.slug))}">
              <div class="sb-content-meta"><span class="sb-content-status">Gameplay</span><span>${dateLabel(item.verified || item.date)}</span></div>
              <h3>${esc(item.name || 'Glitch')}</h3>
              <p>${esc(item.summary || '')}</p>
              <span class="sb-content-card-link">Bekijk stappen & details <span aria-hidden="true">→</span></span>
            </a>`).join('')}</div>
        </section>` : ''}
      <p class="sb-content-rights-note">Alle video’s blijven eigendom van hun makers en worden via de officiële YouTube-speler getoond. Is een video van jou en wil je dat hij hier verdwijnt? Laat het ons weten, dan halen we hem weg.</p>
      </div>`;

    const grid = view.querySelector('#sb-clips-grid');
    view.querySelectorAll('[data-clip-filter]').forEach((button) => button.addEventListener('click', () => {
      const wanted = button.dataset.clipFilter;
      view.querySelectorAll('[data-clip-filter]').forEach((other) => other.setAttribute('aria-pressed', String(other === button)));
      grid?.querySelectorAll('.sb-clip-card').forEach((card) => { card.hidden = wanted !== 'all' && card.dataset.clipCategory !== wanted; });
    }));
    grid?.addEventListener('click', (event) => {
      const button = event.target.closest('[data-clip-play]');
      if (!button) return;
      const id = button.dataset.clipPlay;
      if (!VIDEO_ID.test(id)) return;
      const media = button.closest('[data-clip-media]');
      const frame = document.createElement('iframe');
      frame.src = 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&rel=0&playsinline=1';
      frame.title = button.dataset.clipTitle || 'Video';
      frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      frame.setAttribute('allowfullscreen', '');
      frame.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
      frame.loading = 'lazy';
      media.replaceChildren(frame);
      media.classList.add('is-playing');
    });
  };
  EXTRA_PAGES.clips = EXTRA_PAGES.glitches;
  // The daily GTA VI feed page (auto-content) owns #/glitches when the Player Hub registered it.
  if (typeof globalThis.__sbGlitchesAuto === 'function') EXTRA_PAGES.glitches = globalThis.__sbGlitchesAuto;
})();
