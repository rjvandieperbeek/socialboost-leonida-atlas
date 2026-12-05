(() => {
  'use strict';
  if (window.__sbPlayersLoaded) return;
  window.__sbPlayersLoaded = true;

  const PROFILE_KEY = 'socialboost-player-profile-v1';
  const AVATARS = ['🎮','🦈','🐊','🚘','🌴','⭐','💀','🔥','🏁','🌊','🦅','🐬'];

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

  // Match the existing Progress page: tracked records are counted by their stored keys.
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

    let tracker = [];
    try {
      tracker = typeof window.trackerItems === 'function' ? window.trackerItems() : [];
      if (!Array.isArray(tracker)) tracker = [];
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
    // The existing Progress page counts valid trophy keys, so keep both screens identical.
    const trophies = Object.keys(earnedRaw || {})
      .filter((slug) => validTrophies.has(slug)).length;

    const challengeData = readStore('challenges-done', {});
    const challenges = challengeData && typeof challengeData === 'object' ? Object.keys(challengeData).length : 0;
    const favourites = readStore('favourites', []);
    const collections = readStore('collections', []);
    const garage = readStore('garage', {});

    const counts = {
      discoveries: discovered.length,
      places: placesFound,
      collectibles,
      guideSteps,
      trophies,
      challenges,
      favourites: Array.isArray(favourites) ? favourites.length : 0,
      collections: Array.isArray(collections) ? collections.length : 0,
      garage: objectCount(garage)
    };

    const xp = counts.discoveries * 10 +
      counts.collectibles * 5 +
      counts.guideSteps * 5 +
      counts.trophies * 20 +
      counts.challenges * 10;

    return { counts, xp, totalEntries: entries.length, totalCollectibles: tracker.length };
  }

  function renderPlayers() {
    const profile = readProfile();
    const gamertag = String(profile.gamertag || 'Leonida Player').trim().slice(0, 24) || 'Leonida Player';
    const bio = String(profile.bio || 'Your journey through Leonida starts here.').trim().slice(0, 100);
    const avatar = AVATARS.includes(profile.avatar) ? profile.avatar : '🎮';
    const { counts, xp, totalEntries, totalCollectibles } = getStats();

    const xpPerLevel = 250;
    const level = Math.floor(xp / xpPerLevel) + 1;
    const levelXP = xp % xpPerLevel;
    const progress = Math.round(levelXP / xpPerLevel * 100);

    const achievements = [
      { icon:'🧭', title:'First Steps', desc:'Discover your first encyclopedia entry', value:counts.discoveries, target:1 },
      { icon:'📍', title:'Leonida Explorer', desc:'Discover 10 encyclopedia entries', value:counts.discoveries, target:10 },
      { icon:'🗺️', title:'Local Legend', desc:'Discover 50 encyclopedia entries', value:counts.discoveries, target:50 },
      { icon:'💎', title:'Treasure Hunter', desc:'Find 10 listed collectibles', value:counts.collectibles, target:10 },
      { icon:'🏆', title:'Trophy Starter', desc:'Earn your first tracked trophy', value:counts.trophies, target:1 },
      { icon:'📖', title:'Dedicated Reader', desc:'Complete 10 guide steps', value:counts.guideSteps, target:10 },
      { icon:'🚘', title:'Garage Owner', desc:'Save your first vehicle', value:counts.garage, target:1 },
      { icon:'🎯', title:'Challenge Accepted', desc:'Complete 10 tracked challenges', value:counts.challenges, target:10 },
      { icon:'⭐', title:'Rising Player', desc:'Reach SocialBoost level 5', value:level, target:5 }
    ].map((item) => ({ ...item, done:item.value >= item.target }));

    const unlocked = achievements.filter((item) => item.done).length;
    const statCards = [
      ['★', counts.favourites, 'Favourites', '#/saved'],
      ['📍', counts.places, 'Places discovered', '#/progress'],
      ['💎', `${counts.collectibles}/${totalCollectibles}`, 'Collectibles found', '#/tracker'],
      ['📁', counts.collections, 'Collections', '#/saved'],
      ['🚘', counts.garage, 'Garage vehicles', '#/progress'],
      ['🏆', counts.trophies, 'Trophies earned', '#/progress']
    ];

    view.innerHTML = `
      <section class="sb-playerhub">\n
        <section class="sb-ph-auth" aria-labelledby="sb-ph-auth-title">
          <div class="sb-ph-auth-heading">
            <div><span class="sb-ph-eyebrow">SOCIALBOOST ACCOUNT</span><h2 id="sb-ph-auth-title">Your Player Hub account</h2><p id="sb-ph-auth-status" aria-live="polite">Checking account status…</p></div>
            <span class="sb-ph-tag">OPTIONAL ACCOUNT</span>
          </div>
          <div id="sb-ph-auth-signed-in" class="sb-ph-auth-signed-in" hidden>
            <p id="sb-ph-auth-user"></p><button type="button" class="sb-ph-button sb-ph-button-secondary" id="sb-ph-logout">Sign out</button>
          </div>
          <form id="sb-ph-auth-form" class="sb-ph-auth-form">
            <label>Email address<input name="email" type="email" autocomplete="email" maxlength="254" required></label>
            <label>Password<input name="password" type="password" autocomplete="current-password" minlength="12" maxlength="1024" required></label>
            <div class="sb-ph-auth-actions"><button type="submit" class="sb-ph-button" id="sb-ph-login">Sign in <span>→</span></button><button type="button" class="sb-ph-button sb-ph-button-secondary" id="sb-ph-register">Create account</button></div>
            <p class="sb-ph-auth-message" id="sb-ph-auth-message" aria-live="polite">Accounts are optional. Registration will open when email verification is configured.</p>
          </form>
        </section>

        <header class="sb-ph-hero">
          <div class="sb-ph-kicker">SOCIALBOOST <span>·</span> PLAYER HUB</div>
          <div class="sb-ph-hero-row">
            <div class="sb-ph-welcome">
              <p class="sb-ph-overline">WELCOME BACK, PLAYER</p>
              <h1>${esc(gamertag)}</h1>
              <p>Your Leonida journey, collected in one place.</p>
            </div>
            <div class="sb-ph-avatar">${esc(avatar)}</div>
          </div>
          <div class="sb-ph-level">
            <div class="sb-ph-level-top">
              <span>PLAYER LEVEL <strong>${level}</strong></span>
              <strong class="sb-ph-xp">${xp.toLocaleString()} XP</strong>
            </div>
            <div class="sb-ph-progress"><span style="width:${progress}%"></span></div>
            <div class="sb-ph-level-bottom">
              <small>${levelXP} / ${xpPerLevel} XP to level ${level + 1}</small>
              <small>${progress}%</small>
            </div>
          </div>
        </header>
        <div class="sb-ph-section-heading">
          <div><span class="sb-ph-eyebrow">YOUR IDENTITY</span><h2>Player profile</h2></div>
          <span class="sb-ph-tag">ON THIS DEVICE</span>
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
              <span class="sb-ph-field-label">Choose your avatar</span>
              <input type="hidden" name="avatar" value="${esc(avatar)}">
              <div class="sb-ph-avatar-picker" role="group" aria-label="Choose your player avatar">
                ${AVATARS.map((item, index) => `<button type="button" class="sb-ph-avatar-option ${item === avatar ? 'is-selected' : ''}" data-avatar="${esc(item)}" aria-label="Avatar ${index + 1}" aria-pressed="${item === avatar ? 'true' : 'false'}"><span>${item}</span></button>`).join('')}
              </div>
            </div>
            <label class="sb-ph-bio">Player bio<input name="bio" maxlength="100" value="${esc(bio)}" placeholder="Tell other players something about you"></label>
            <button type="submit" class="sb-ph-button">Save profile <span>→</span></button>
            <p class="sb-ph-save-message" id="sb-ph-save-message" aria-live="polite"></p>
          </form>
          <p class="sb-ph-note">Your profile is currently stored locally in this browser. Online accounts and cross-device synchronisation are not active yet.</p>
        </section>
        <div class="sb-ph-section-heading">
          <div><span class="sb-ph-eyebrow">YOUR LEONIDA ACTIVITY</span><h2>Player dashboard</h2></div>
          <a href="#/progress">View full progress <span>→</span></a>
        </div>
        <div class="sb-ph-stats">
          ${statCards.map(([icon, value, label, href]) => `
            <a class="sb-ph-stat" href="${href}">
              <span class="sb-ph-stat-icon">${icon}</span>
              <strong>${value}</strong>
              <small>${label}</small>
            </a>`).join('')}
        </div>
        <div class="sb-ph-section-heading">
          <div><span class="sb-ph-eyebrow">KEEP EXPLORING</span><h2>Your next milestones</h2></div>
          <span class="sb-ph-tag">${unlocked} / ${achievements.length} UNLOCKED</span>
        </div>
        <div class="sb-ph-achievements">
          ${achievements.map((item) => `
            <article class="sb-ph-achievement ${item.done ? 'is-unlocked' : 'is-locked'}">
              <span class="sb-ph-achievement-icon">${item.done ? item.icon : '🔒'}</span>
              <div class="sb-ph-achievement-copy">
                <strong>${esc(item.title)}</strong>
                <small>${esc(item.desc)}</small>
                <span class="sb-ph-achievement-progress">${Math.min(item.value, item.target)} / ${item.target}</span>
              </div>
              <span class="sb-ph-achievement-status">${item.done ? 'UNLOCKED' : 'LOCKED'}</span>
            </article>`).join('')}
        </div>
        <section class="sb-ph-section sb-ph-quick-section">
          <div class="sb-ph-section-heading"><div><span class="sb-ph-eyebrow">KEEP EXPLORING</span><h2>Your next adventure</h2></div><span class="sb-ph-tag">QUICK ACCESS</span></div>
          <div class="sb-ph-quick-grid">
            <a class="sb-ph-quick-card" href="#/map"><span class="sb-ph-quick-icon">🗺️</span><strong>Explore the map</strong><small>Discover places across Leonida</small><span>Open map <b>↗</b></span></a>
            <a class="sb-ph-quick-card" href="#/wiki"><span class="sb-ph-quick-icon">📚</span><strong>Leonida database</strong><small>Browse locations, vehicles and more</small><span>Browse entries <b>↗</b></span></a>
            <a class="sb-ph-quick-card" href="#/tracker"><span class="sb-ph-quick-icon">💎</span><strong>Collectible tracker</strong><small>Continue your collection</small><span>View tracker <b>↗</b></span></a>
            <a class="sb-ph-quick-card" href="#/intel"><span class="sb-ph-quick-icon">📖</span><strong>Guides & intel</strong><small>Find tips and useful information</small><span>Read guides <b>↗</b></span></a>
          </div>
        </section>

        <section class="sb-ph-section sb-ph-activity-section">
          <div class="sb-ph-section-heading"><div><span class="sb-ph-eyebrow">YOUR SOCIALBOOST FOOTPRINT</span><h2>Activity overview</h2></div><a href="#/progress">Full progress →</a></div>
          <div class="sb-ph-activity-grid">
            <div class="sb-ph-activity-item"><span>📍</span><div><strong>${counts.discoveries}</strong><small>Encyclopedia discoveries</small></div></div>
            <div class="sb-ph-activity-item"><span>🧭</span><div><strong>${counts.places}</strong><small>Places discovered</small></div></div>
            <div class="sb-ph-activity-item"><span>📖</span><div><strong>${counts.guideSteps}</strong><small>Guide steps completed</small></div></div>
            <div class="sb-ph-activity-item"><span>🎯</span><div><strong>${counts.challenges}</strong><small>Challenges recorded</small></div></div>
          </div>
          <p class="sb-ph-activity-note">These figures are calculated from saved SocialBoost activity. They are not live gameplay statistics.</p>
        </section>

        <section class="sb-ph-xp-info">
          <div><span class="sb-ph-eyebrow">HOW IT WORKS</span><h3>Earn SocialBoost XP</h3></div>
          <p>XP reflects activity saved in your SocialBoost profile. It is a site progress score, not progress measured inside GTA VI.</p>
          <div class="sb-ph-xp-rules">
            <span><b>+10 XP</b> Per discovery</span>
            <span><b>+5 XP</b> Per collectible</span>
            <span><b>+5 XP</b> Per guide step</span>
            <span><b>+20 XP</b> Per trophy</span>
            <span><b>+10 XP</b> Per challenge</span>
          </div>
          <small class="sb-ph-data-note">${counts.discoveries} valid discoveries counted from ${totalEntries} encyclopedia entries · ${counts.collectibles} of ${totalCollectibles} listed collectibles</small>
        </section>
        <div class="sb-ph-section-heading">
          <div><span class="sb-ph-eyebrow">THE NEXT LEVEL</span><h2>SocialBoost Premium</h2></div>
          <span class="sb-ph-tag sb-ph-tag-gold">PREVIEW</span>
        </div>
        <section class="sb-ph-premium">
          <div class="sb-ph-premium-icon">✦</div>
          <div>
            <h3>More room for your player journey</h3>
            <p>Ad-free browsing, expanded player statistics and extra profile customisation are ideas planned for a future Premium experience.</p>
            <span class="sb-ph-coming">Preview only · Premium is not available · No payment is taken</span>
          </div>
        </section>
      </section>`;


    // Account UI talks only to the isolated Player Hub staging API.
    const authStatus = document.getElementById('sb-ph-auth-status');
    const authForm = document.getElementById('sb-ph-auth-form');
    const authMessage = document.getElementById('sb-ph-auth-message');
    const signedIn = document.getElementById('sb-ph-auth-signed-in');
    const authUser = document.getElementById('sb-ph-auth-user');
    let csrfToken = '';
    const apiRequest = async (path, body) => {
      const response = await fetch('/api/v1/' + path, {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type':'application/json', 'X-CSRF-Token':csrfToken },
        body: JSON.stringify(body)
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok) {
        const error = new Error(result.error?.message || 'Something went wrong. Please try again.');
        error.code = result.error?.code || 'REQUEST_FAILED';
        error.status = response.status;
        throw error;
      }
      return result.data || {};
    };
    const loadAccountState = async () => {
      try {
        const response = await fetch('/api/v1/session', { credentials:'same-origin', cache:'no-store' });
        const result = await response.json();
        if (!response.ok || !result.ok) throw new Error('Account service unavailable.');
        csrfToken = result.data?.csrfToken || '';
        if (result.data?.authenticated) {
          authStatus.textContent = 'You are signed in.';
          authUser.textContent = 'Signed in as ' + (result.data.user?.email || 'your account');
          signedIn.hidden = false;
          authForm.hidden = true;
        } else {
          authStatus.textContent = 'Sign in to use your account across devices. Your local profile remains available.';
        }
      } catch {
        authStatus.textContent = 'Account service temporarily unavailable. Your local Player Hub still works.';
        authForm.hidden = true;
      }
    };
    authForm?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const button = document.getElementById('sb-ph-login');
      button.disabled = true;
      authMessage.textContent = 'Signing in…';
      try {
        const form = event.currentTarget;
        const data = await apiRequest('login', {
          email:String(form.elements.email.value || '').trim(),
          password:String(form.elements.password.value || '')
        });
        authStatus.textContent = 'You are signed in.';
        authUser.textContent = 'Signed in as ' + (data.user?.email || 'your account');
        signedIn.hidden = false;
        authForm.hidden = true;
      } catch (error) {
        authMessage.textContent = error.message;
      } finally { button.disabled = false; }
    });
    document.getElementById('sb-ph-register')?.addEventListener('click', async () => {
      const form = authForm;
      const email = String(form.elements.email.value || '').trim();
      const password = String(form.elements.password.value || '');
      if (!email || !form.elements.email.validity.valid || password.length < 12) {
        authMessage.textContent = 'Enter a valid email address and a password of at least 12 characters.';
        return;
      }
      const button = document.getElementById('sb-ph-register');
      button.disabled = true;
      authMessage.textContent = 'Checking registration availability…';
      try {
        const data = await apiRequest('register', { email, password });
        authMessage.textContent = data.message || 'Check your inbox for the verification link.';
      } catch (error) {
        authMessage.textContent = error.code === 'MAIL_NOT_CONFIGURED'
          ? 'Registration is being prepared. Email verification will be enabled once the SocialBoost mail service is configured.'
          : error.message;
      } finally { button.disabled = false; }
    });
    document.getElementById('sb-ph-logout')?.addEventListener('click', async () => {
      const button = document.getElementById('sb-ph-logout');
      button.disabled = true;
      try {
        await apiRequest('logout', {});
        signedIn.hidden = true;
        authForm.hidden = false;
        authForm.reset();
        authStatus.textContent = 'You are signed out. Your local profile remains available.';
        authMessage.textContent = 'You can sign in again whenever you like.';
      } catch (error) { authStatus.textContent = error.message; }
      finally { button.disabled = false; }
    });
    loadAccountState();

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

    document.getElementById('sb-ph-profile-form')?.addEventListener('submit', (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const next = {
        gamertag: String(form.elements.gamertag.value || '').trim().slice(0, 24) || 'Leonida Player',
        avatar: AVATARS.includes(form.elements.avatar.value) ? form.elements.avatar.value : '🎮',
        bio: String(form.elements.bio.value || '').trim().slice(0, 100)
      };
      if (saveProfile(next)) {
        renderPlayers();
        const message = document.getElementById('sb-ph-save-message');
        if (message) message.textContent = 'Profile saved on this device.';
      } else {
        const message = document.getElementById('sb-ph-save-message');
        if (message) message.textContent = 'Could not save. Check your browser storage.';
      }
    });
  }

  EXTRA_PAGES.players = renderPlayers;

  const menu = document.getElementById('nav-more-menu');
  if (menu && !menu.querySelector('[data-route="players"]')) {
    const link = document.createElement('a');
    link.href = '#/players';
    link.dataset.route = 'players';
    link.textContent = '🎮 Player Hub';
    menu.insertBefore(link, menu.firstChild);
  }
})();
