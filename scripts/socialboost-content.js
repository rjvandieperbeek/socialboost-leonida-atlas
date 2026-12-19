/* global EXTRA_PAGES, view, state, pageHead, esc, entryLink, getJson, videoTile */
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
})();
