/* People directory renderer — shared across people.html, people.fr.html, people.de.html.
   Extracted from the per-locale inline <script> blocks (#875). Locale text routes through
   window.netsecT (defined in assets/js/site.js, loaded with defer before this file). */
(async function () {
  'use strict';
  const grid = document.getElementById('members-grid');
  const empty = document.getElementById('members-empty');
  const countEl = document.getElementById('members-count');
  const search = document.getElementById('member-search');
  const filterChips = document.querySelectorAll('.members-filter-chip');
  const mentorshipChips = document.querySelectorAll('.members-mentorship-chip[data-mentorship]');
  const stsmChip = document.querySelector('[data-stsm]');
  const countrySelect = document.getElementById('member-country');
  const tpl = document.getElementById('member-card-template');

  /* Directory cinematics (#dir-cine): shared reduced-motion gate for the
     load skeleton, the first-render cascade, the FLIP reorder on filter
     changes, and the results-count pop. Every motion path below consults
     this and no-ops when the visitor prefers reduced motion. Guarded for
     very old engines that lack matchMedia. */
  const CINE_RM = (function () {
    try { return window.matchMedia('(prefers-reduced-motion: reduce)'); }
    catch (e) { return { matches: false }; }
  })();
  const cinePrefersReducedMotion = () => !!(CINE_RM && CINE_RM.matches);

  /* Load-state skeletons (#dir-cine A): inject placeholder cards into the
     grid immediately, before bios.json resolves, so the visitor sees the
     shape of the directory rather than an empty box. The geometry roughly
     matches a compact card (circle avatar + a couple of text bars) so the
     swap to real cards does not jump. They carry aria-hidden and no id or
     data-slug, so the count line, the empty state, and the deep-link and
     FLIP logic never mistake them for members. render()'s replaceChildren()
     clears them on the first real paint; the fetch catch clears them too. */
  function injectSkeletons() {
    if (!grid) return;
    const frag = document.createDocumentFragment();
    for (let i = 0; i < 9; i++) {
      const card = document.createElement('div');
      card.className = 'member-skeleton';
      card.setAttribute('aria-hidden', 'true');
      card.innerHTML =
        '<div class="member-skeleton-avatar"></div>' +
        '<div class="member-skeleton-lines">' +
          '<div class="member-skeleton-bar member-skeleton-bar-name"></div>' +
          '<div class="member-skeleton-bar member-skeleton-bar-role"></div>' +
          '<div class="member-skeleton-bar member-skeleton-bar-aff"></div>' +
        '</div>';
      frag.appendChild(card);
    }
    grid.appendChild(frag);
  }
  function clearSkeletons() {
    if (!grid) return;
    grid.querySelectorAll('.member-skeleton').forEach(el => el.remove());
  }
  injectSkeletons();
  // Standalone profile-page URL for a member, in the current locale.
  // The directory cards link to these (name + "View full profile" CTA);
  // the card click still expands in place (the delegated handler ignores
  // clicks on link children).
  const PLANG = (document.documentElement.lang || 'en').slice(0, 2);
  const PSUF = PLANG === 'fr' ? '.fr' : PLANG === 'de' ? '.de' : '';
  const profileHref = (slug) => slug ? 'people/' + slug + PSUF + '.html' : null;
  const viewToggle = document.querySelectorAll('.view-toggle button[data-view]');

  /* Welcome strip + guided tour.
     Both share localStorage('netsec-directory-tour-seen'). On first
     visit (key absent) the strip auto-opens; the visitor can either
     "Take the tour" → tour runs, mark seen on completion; or "Got
     it" → mark seen and hide. The `?` button in the toolbar
     re-opens the tour at any time, regardless of the saved state. */
  const TOUR_KEY = 'netsec-directory-tour-seen';
  const welcome      = document.getElementById('welcome-strip');
  const welcomeDismiss = document.getElementById('welcome-strip-dismiss');
  const welcomeTour    = document.getElementById('welcome-strip-tour');
  const tourTrigger    = document.getElementById('tour-trigger');

  function markSeen() {
    try { localStorage.setItem(TOUR_KEY, 'true'); } catch (e) {}
    if (welcome) welcome.hidden = true;
    // Drop the pre-paint reveal class, or the CSS override would keep
    // the dismissed strip visible despite the hidden attribute.
    document.documentElement.classList.remove('dir-welcome');
  }

  // Tour configuration — selectors anchor each step to a real DOM
  // element on this page. Strings are localised per-page.
  //
  // We build the tour *lazily* (inside startTour()) because
  // assets/js/site.js is loaded with `defer`, which runs the engine
  // AFTER this inline script has been parsed. So window.netsecTour
  // is not yet defined when this IIFE runs — only by click time has
  // the deferred script finished executing.
  function startTour() {
    if (!window.netsecTour) return;  // engine missing — fail gracefully
    // The sheet is a top-layer modal; a tour overlay would mount behind it, so
    // close it first (only when open, to avoid stealing focus otherwise).
    if (filterSet && filterSet.open) closeFilterSheet();
    if (welcome) welcome.hidden = true;
    // The tour is viewport-aware. On desktop the filters render inline, so each
    // facet gets its own step. On phones they live in a bottom sheet that is
    // closed (and off-screen) at tour time, so a step pointing at an in-sheet
    // facet would spotlight an off-screen rectangle. There, a single step
    // points at the Filters button that opens the sheet instead.
    const isPhone = window.matchMedia('(max-width: 640px)').matches;
    // The desktop steps visit each facet row, so unfold them first.
    if (!isPhone) setFacetsOpen(true);
    const searchStep = { target: '#member-search',
      title: window.netsecT('Search'),
      body:  window.netsecT('Free-text search across names, affiliations, and countries. Combines with the filters.') };
    const joinTriggerStep = { target: '#join-trigger',
      title: window.netsecT('Jump to the join form'),
      body:  window.netsecT('The + button takes you straight to the join card at the foot of this page.') };
    const joinStep = { target: '#join',
      title: window.netsecT('Anyone can join'),
      body:  window.netsecT('Add yourself via the form here. About three minutes to fill in. Cards appear on this page within a week of submission.'),
      scroll: true };
    const desktopSteps = [
      searchStep,
      { target: '.members-filter',
        title: window.netsecT('Filter by working group or Management Committee role'),
        body:  window.netsecT('WG1–WG4 filter by Working Group. The Management Committee chip surfaces only Management Committee representatives.') },
      { target: '#members-keyword-filter',
        title: window.netsecT('Filter by research theme'),
        body:  window.netsecT('These chips group the directory by broad research theme, clustering people who work in the same area. Tap to narrow the list, tap more to widen the match. The keyword pills on each card are clickable too, and your selection lives in the URL so a filtered view is shareable.') },
      { target: '#members-region-filter',
        title: window.netsecT('Filter by research region'),
        body:  window.netsecT('A second, geographic axis: the parts of the world members focus their research on, not where they are based. Combine it with the themes above to narrow by both.') },
      { target: '#members-mentorship-filter',
        title: window.netsecT('Filter by mentorship'),
        body:  window.netsecT('Members can flag that they are available to mentor early-career researchers, or seeking mentorship themselves. Use these chips to find them. This row appears once at least one member has opted in.') },
      { target: '#members-stsm-filter',
        title: window.netsecT('Filter by STSM hosting'),
        body:  window.netsecT('A Short-Term Scientific Mission is a funded research visit to another member’s institution. This chip surfaces the members who have offered to host STSM visitors.') },
      { target: '.view-toggle',
        title: window.netsecT('Switch card density'),
        body:  window.netsecT('Detailed shows photos and bios. Compact shows initials, name, affiliation and Working-Group chips, three to a row. Your choice is remembered. Phones always use compact cards.') },
      joinTriggerStep,
      joinStep,
    ];
    const mobileSteps = [
      searchStep,
      { target: '.members-filter-toggle-btn',
        title: window.netsecT('Filters'),
        body:  window.netsecT('Tap Filters to narrow the directory by working group, research theme, research region, mentorship, or STSM hosting. The badge shows how many filters are active.') },
      joinTriggerStep,
      joinStep,
    ];
    // Drop steps whose target is absent or not rendered (the theme, region,
    // mentorship and STSM rows stay hidden until at least one member opts in),
    // so the "Step X of N" count matches what the visitor actually sees.
    const rawSteps = isPhone ? mobileSteps : desktopSteps;
    const tourSteps = rawSteps.filter(function (s) {
      const t = document.querySelector(s.target);
      if (!t || t.hidden) return false;
      const r = t.getBoundingClientRect();
      return r.width > 0 || r.height > 0;
    });
    window.netsecTour({
      steps: tourSteps.length ? tourSteps : rawSteps,
      labels: {
        next: window.netsecT('Next'), prev: window.netsecT('Back'), done: window.netsecT('Done'), skip: window.netsecT('Skip'),
        stepOf: window.netsecT('Step %1 of %2'), closeLabel: window.netsecT('Close tour'),
      },
      onComplete: markSeen,
    }).start();
  }

  // Auto-show the welcome strip on first visit. The inline head script
  // already made it visible pre-paint via html.dir-welcome (so it never
  // pops in and shifts the toolbar); here we reconcile the real hidden
  // attribute and retire the bridging class.
  if (welcome && welcomeDismiss) {
    let seen = false;
    try { seen = localStorage.getItem(TOUR_KEY) === 'true'; } catch (e) {}
    if (!seen) welcome.hidden = false;
    document.documentElement.classList.remove('dir-welcome');
    welcomeDismiss.addEventListener('click', markSeen);
    if (welcomeTour) welcomeTour.addEventListener('click', startTour);
  }
  // The `?` button re-opens the tour any time, even after dismissal.
  if (tourTrigger) tourTrigger.addEventListener('click', startTour);

  /* View density is viewport-driven (see syncDirectoryView below): detailed
     on desktop, compact on phones. applyView flips the class on the grid and
     manages per-card tabindex; there is no user-facing toggle to keep in
     sync any more. */
  function applyView(mode) {
    const compact = (mode === 'compact');
    grid.classList.toggle('is-compact', compact);
    viewToggle.forEach(btn => {
      btn.setAttribute('aria-pressed', btn.dataset.view === mode ? 'true' : 'false');
    });
    // Manage tabindex + collapse any expanded card when leaving
    // compact mode — there's nothing left to expand into in detailed.
    // Compact cards are interactive: a click opens the member preview
    // panel (a role="dialog" aside), so each card announces itself as a
    // button that pops a dialog, with aria-expanded tracking whether its
    // own panel is open (openPanel / closePanel flip it; false here).
    grid.querySelectorAll('.member-card').forEach(card => {
      if (compact) {
        card.setAttribute('tabindex', '0');
        card.setAttribute('role', 'button');
        card.setAttribute('aria-haspopup', 'dialog');
        card.setAttribute('aria-expanded', 'false');
      } else {
        card.removeAttribute('tabindex');
        card.removeAttribute('role');
        card.removeAttribute('aria-haspopup');
        card.removeAttribute('aria-expanded');
        card.classList.remove('is-expanded');
      }
    });
  }
  // Density is desktop-choosable, phone-forced. On phones (≤640px) the grid is
  // a single column where full photo + bio cards run too long, so compact is
  // forced and the toggle is hidden (CSS). On desktop the visitor picks, and
  // the choice persists in localStorage. syncDirectoryView applies the right
  // density on load and whenever the viewport crosses the breakpoint.
  const _mqCompact = window.matchMedia('(max-width: 640px)');
  function savedView() {
    try {
      const s = localStorage.getItem('netsec-directory-view');
      return (s === 'compact' || s === 'detailed') ? s : 'compact';
    } catch (e) { return 'detailed'; }
  }
  function syncDirectoryView() {
    applyView(_mqCompact.matches ? 'compact' : savedView());
  }
  syncDirectoryView();
  _mqCompact.addEventListener('change', () => { syncDirectoryView(); fillBiosForDetailedView(); });
  viewToggle.forEach(btn => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.view;
      applyView(mode);
      fillBiosForDetailedView();
      try { localStorage.setItem('netsec-directory-view', mode); } catch (e) {}
    });
  });

  /* Member preview panel (#72).
     ────────────────────────────
     Clicking a compact card opens that member's detail in a side
     panel (a right rail on desktop, a bottom sheet on mobile) instead
     of expanding in place, so the grid never reflows and the visitor
     keeps their scroll position. The panel content is a clone of the
     card's own already-rendered detail body, so there is no second
     renderer to keep in step; the bio is forced open and the
     non-functional toggle dropped. The "View full profile" CTA inside
     it hands off to the full /people/<slug> page for the bits the
     preview omits (the similar-people facepile, the Anthology link).
     A #slug deep-link opens the panel for that member. */
  function clearHashIfFocus() {
    // Only strip bare member-slug hashes. A key=value hash (the
    // shareable #themes= filter) is owned by the filter code and must
    // survive panel open/close (issue #647).
    const raw = (location.hash || '').replace(/^#/, '');
    if (raw && !raw.includes('=')) history.replaceState(null, '', location.pathname + location.search);
  }

  const panel = document.createElement('aside');
  panel.className = 'member-preview-panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'false');
  panel.setAttribute('aria-label', window.netsecT('Member profile'));
  panel.hidden = true;
  panel.innerHTML =
    '<div class="mpp-head">'
    + '<span class="mpp-eyebrow">' + window.netsecT('Quick look') + '</span>'
    + '<kbd class="mpp-esc" aria-hidden="true">Esc</kbd>'
    + '<button type="button" class="mpp-close" aria-label="' + window.netsecT('Close') + '">'
    + '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" '
    + 'stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>'
    + '</button>'
    + '</div>'
    + '<div class="mpp-scroll"></div>'
    + '<div class="mpp-foot" hidden>'
    + '<a class="mpp-cta" href="#"><span class="mpp-cta-label"></span>'
    + '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" '
    + 'stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
    + '<line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg></a>'
    + '</div>';
  const panelScrim = document.createElement('div');
  panelScrim.className = 'member-preview-scrim';
  panelScrim.hidden = true;
  document.body.appendChild(panelScrim);
  document.body.appendChild(panel);
  const panelScroll = panel.querySelector('.mpp-scroll');
  const panelFoot = panel.querySelector('.mpp-foot');
  const panelCta = panel.querySelector('.mpp-cta');
  let panelTrigger = null;

  // Build the panel body for a card: a cleaned clone, and the footer CTA
  // lifted out so the "View full profile" path is always in view.
  function buildPanelClone(card) {
    const clone = card.cloneNode(true);
    clone.classList.add('is-panel');
    clone.classList.remove('is-expanded', 'is-featured', 'is-search-landed');
    clone.removeAttribute('id');
    clone.removeAttribute('data-slug');
    clone.removeAttribute('tabindex');
    // The clone is static panel content, not the popup trigger, so the
    // compact card's button-with-dialog semantics must not ride along.
    clone.removeAttribute('role');
    clone.removeAttribute('aria-haspopup');
    clone.removeAttribute('aria-expanded');
    const chev = clone.querySelector('.member-toggle-chevron'); if (chev) chev.remove();
    const pin = clone.querySelector('.member-spotlight-pin'); if (pin) pin.remove();
    // The panel is a quick look: keep the bio clamped (no force-expand) so
    // the panel rarely scrolls; the full bio lives on the profile page,
    // reached via the pinned footer button. Drop the dead Show-more toggle.
    const bioToggle = clone.querySelector('.member-bio-toggle'); if (bioToggle) bioToggle.remove();
    // Lift the in-card "View full profile" link into the sticky footer so
    // the path to the full page is always visible without scrolling.
    const cta = clone.querySelector('.member-profile-cta');
    if (cta && cta.getAttribute('href')) {
      panelCta.setAttribute('href', cta.getAttribute('href'));
      panelCta.querySelector('.mpp-cta-label').textContent = window.netsecT('View full profile');
      panelFoot.hidden = false;
      cta.remove();
    } else {
      panelFoot.hidden = true;
    }
    return clone;
  }
  let swapTimer = null;
  function openPanel(card) {
    if (!card) return;
    const switching = !panel.hidden && panelTrigger !== card;
    // aria-expanded mirrors whose panel is open: the outgoing trigger
    // card (when switching) drops to false, the new one flips true.
    if (switching && panelTrigger) panelTrigger.setAttribute('aria-expanded', 'false');
    panelTrigger = card;
    card.setAttribute('aria-expanded', 'true');
    const clone = buildPanelClone(card);
    if (switching) {
      // Already open on another member: cross-fade the body rather than
      // swapping the content instantly. The panel frame stays put.
      clearTimeout(swapTimer);
      panelScroll.classList.add('is-swapping');
      swapTimer = setTimeout(() => {
        panelScroll.innerHTML = '';
        panelScroll.appendChild(clone);
        panelScroll.scrollTop = 0;
        panelScroll.classList.remove('is-swapping');
      }, 160);
      return;
    }
    panelScroll.classList.remove('is-swapping');
    panelScroll.innerHTML = '';
    panelScroll.appendChild(clone);
    panelScroll.scrollTop = 0;
    panel.hidden = false;
    panelScrim.hidden = false;
    requestAnimationFrame(() => { panel.classList.add('is-open'); panelScrim.classList.add('is-open'); });
    document.body.classList.add('mpp-open');
    panel.querySelector('.mpp-close').focus({ preventScroll: true });
    document.addEventListener('keydown', panelKeydown, true);
  }
  function closePanel() {
    if (panel.hidden) return;
    clearTimeout(swapTimer);                 // cancel any in-flight cross-fade
    panelScroll.classList.remove('is-swapping');
    panel.classList.remove('is-open');
    panelScrim.classList.remove('is-open');
    document.body.classList.remove('mpp-open');
    document.removeEventListener('keydown', panelKeydown, true);
    const t = panelTrigger; panelTrigger = null;
    setTimeout(() => { panel.hidden = true; panelScrim.hidden = true; }, 280);
    if (t) t.setAttribute('aria-expanded', 'false');
    if (t) { try { t.focus({ preventScroll: true }); } catch (e) {} }
    clearHashIfFocus();
  }
  function panelKeydown(e) {
    if (e.key === 'Escape') { e.stopPropagation(); closePanel(); return; }
    if (e.key !== 'Tab') return;
    // Focus trap inside the panel.
    const f = panel.querySelectorAll('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])');
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  panel.querySelector('.mpp-close').addEventListener('click', closePanel);
  panelScrim.addEventListener('click', closePanel);
  // Desktop has no scrim (the rail coexists with the grid), so close on a
  // click outside the panel that is not on another card (a card click
  // re-opens the panel via the grid handler below).
  document.addEventListener('click', (e) => {
    if (panel.hidden) return;
    if (e.target.closest('.member-preview-panel, .member-card')) return;
    if (e.target.closest('.tour-backdrop, .tour-tooltip, .tour-trigger')) return;
    closePanel();
  });

  grid.addEventListener('click', (e) => {
    if (!grid.classList.contains('is-compact')) return;
    if (e.target.closest('a, button')) return; // let the name link / contact icons work
    const card = e.target.closest('.member-card');
    if (!card) return;
    // Clicking the card whose panel is already open closes it (toggle);
    // clicking a different card switches the panel to that member.
    if (!panel.hidden && panelTrigger === card) closePanel();
    else openPanel(card);
  });
  // Enter/Space on a focused card mirrors the click.
  grid.addEventListener('keydown', (e) => {
    if (!grid.classList.contains('is-compact')) return;
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const card = e.target.closest('.member-card');
    if (!card) return;
    e.preventDefault();
    card.click();
  });

  // "+" button in the toolbar: smooth-scroll to the join card and
  // focus its "Add your bio" CTA so the next keypress submits.
  const joinTrigger = document.getElementById('join-trigger');
  if (joinTrigger) {
    joinTrigger.addEventListener('click', () => {
      const joinCard = document.getElementById('join');
      if (!joinCard) return;
      joinCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(() => {
        const cta = joinCard.querySelector('.join-card-cta');
        if (cta && !cta.hidden) cta.focus({ preventScroll: true });
      }, 380);
    });
  }

  let MEMBERS = [];
  // Full bios replace the excerpts (scripts/build-bios-compact.py) in
  // MEMBERS and in the rendered cards, after one fetch of data/bios.json.
  // The detailed view loads them before it renders: its bio box stretches
  // to the height of the grid row and can show more than any excerpt. The
  // compact view, the default, shows the excerpts (its preview panel
  // clamps to six lines). "Show more" calls it too, for a card rendered
  // while the fetch had failed.
  let fullBiosLoad = null;
  function loadFullBios() {
    if (!fullBiosLoad) {
      fullBiosLoad = window.netsecFullBios().then((full) => {
        const text = new Map((full.members || []).map((x) => [x.id, x.bio]));
        MEMBERS.forEach((m) => {
          if (m.bio_truncated && text.get(m.id)) { m.bio = text.get(m.id); delete m.bio_truncated; }
        });
        document.querySelectorAll('.member-bio[data-bio-truncated]').forEach((b) => {
          const t = text.get(b.dataset.bioTruncated);
          if (t) b.textContent = t;
          delete b.dataset.bioTruncated;
        });
      }).catch((err) => {
        fullBiosLoad = null;
        console.warn('bios.json fetch failed; the excerpts stay:', err);
      });
    }
    return fullBiosLoad;
  }
  // A switch to the detailed view after the first render.
  function fillBiosForDetailedView() {
    if (grid.classList.contains('is-compact') || !MEMBERS.some((m) => m.bio_truncated)) return;
    loadFullBios().then(render);
  }
  let featuredId = null;            // weekly member-spotlight id (data/spotlight.json, #921)
  const SPOTLIGHT_LABEL = 'Member spotlight';
  // activeWG values:
  //   'all'                — no WG/role filter
  //   '1' | '2' | '3' | '4' — that working group (lead, co-lead, or member)
  //   'mc'                 — MC member role (sync-bios.py auto-tags
  //                          these as "Management Committee · <Country>")
  let activeWG = 'all';
  let activeCountry = 'all';
  // Mentorship filter: a separate AND dimension, multi-select OR (like the
  // theme and region chip rows). A Set of opted-in role tags:
  //   'mentor' — members open to mentoring (m.mentorship includes "mentor")
  //   'mentee' — members seeking a mentor (m.mentorship includes "mentee")
  // Each chip toggles its tag; an empty Set means no mentorship filter (the
  // old "All" state, now implicit). Transient (no URL hash). The chip row
  // stays hidden until the data carries at least one mentorship facet.
  const activeMentorship = new Set();
  // The visitor's own career stage (0 doctoral … 3 senior, or null), set by
  // the "find a mentoring match" card. Transient: a session variable only,
  // never stored and never in the URL. It gently personalises the panel's
  // ordering (a mentor a step above you, a mentee a step below).
  let viewerStage = null;
  // STSM-hosting filter (#760): a single boolean facet. When true, the
  // grid is narrowed to members whose institution can host STSM visitors
  // ("yes" or "ask"). Bookmarkable via `#stsm=1` so the grants page can
  // deep-link to the pre-filtered directory.
  let activeStsm = false;
  // Research-interest filter: a Set of canonical-keyword *slugs*
  // (lowercase, non-word → hyphen). Kept as slugs so URL hash
  // round-trips are stable and chip-on-card clicks resolve cleanly.
  // OR semantics across selected entries (any match keeps the bio).
  // Empty Set = no keyword filter applied.
  const activeKeywords = new Set();
  let KEYWORD_AGGREGATE = []; // [{ keyword: <theme name>, count: number }, …]
  let KEYWORD_THEME_MAP = {}; // canonical keyword → theme name (card pills)
  // Research-region filter (#555): a second, geographic axis independent
  // of the topical themes. Multi-select OR; the row stays hidden until
  // the data carries at least one region (the optional Research-regions
  // form field). No URL-hash persistence in this version (cf. mentorship).
  let REGION_AGGREGATE = []; // [{ region: string, count: number }, …]
  const activeRegions = new Set(); // region slugs
  let regionFilterExpanded = false;
  let keywordFilterExpanded = false;
  const KEYWORD_FILTER_VISIBLE_TOP_N = 8;
  // Slug of the theme / region chip whose toggle was just clicked, so the
  // rebuilt chip row (replaceChildren drops focus) can re-home focus onto
  // the same chip instead of letting it fall to <body>. Mirrors
  // _refocusActiveFilterIdx for the active-filter pill row: set only by
  // the toggle handlers, so init and hashchange renders never move focus.
  let _refocusKeywordSlug = null;
  let _refocusRegionSlug = null;

  function isMC(m) {
    return (m.roles || []).some(r => /^Management Committee\b/i.test(r));
  }

  // Slugify a canonical keyword for URL hash use. Lowercase the
  // string, then replace any run of non-word characters (including
  // spaces, en-dashes, ampersands) with a single hyphen, and trim
  // hyphens from the ends. Examples:
  //   "International security"     → "international-security"
  //   "EU–NATO relations"          → "eu-nato-relations"
  //   "R&D"                        → "r-d"
  // The slug is reversible only via the keyword_aggregate (slug →
  // canonical lookup), which is fine because the aggregate is
  // always loaded alongside the filter chips.
  function keywordSlug(canonical) {
    return String(canonical || '')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, '-')
      .replace(/^-+|-+$/g, '');
  }

  // Shared sitewide rule from site.js (#1194): salutation stripped,
  // first letter of first and last name. This file's old fork took the
  // first two words instead, so a middle-named member rendered
  // different avatar initials here than in search or the spotlight.
  const initials = window.netsecInitials;

  // Warm contact intro (#1171 part 1). The matchmaking stack computes match
  // context (shared research areas, mentorship side) and then, before this,
  // dropped it at the moment of contact: the mailto: carried a subject only.
  // introMailto builds the full href for one member and intent, prefilling a
  // short localised body scaffold the sender edits before sending. The EN
  // texts below are the netsecT catalog keys (FR/DE live in site.js), and the
  // same texts are baked build-time into profile pages by
  // scripts/build-profile-pages.py (SCAFFOLDS). test_scaffold_parity in
  // test-build-profile-pages.py holds the two homes together: edit both or
  // it fails.
  const INTRO_SUBJECTS = {
    mentor: 'Mentorship enquiry via the NetSec directory',
    mentee: 'Mentorship via the NetSec directory',
    stsm: 'STSM hosting enquiry via the NetSec directory',
  };
  const INTRO_BODIES = {
    mentor: "Dear {name},\n\nI found your profile in the NetSec directory.{areas_line}\n\nAbout me: [your name, career stage, institution, and a line on your research]\nWhat I am hoping for: [advice on publishing, a career conversation, feedback on a draft]\n\nWould you be open to a short online conversation in the coming weeks?\n\nBest regards,\n[your name]",
    mentee: "Dear {name},\n\nI saw in the NetSec directory that you are seeking mentorship.{areas_line}\n\nAbout me: [your name, role, institution, and the areas where you could help]\n\nIf useful, I would be happy to have a short conversation about your goals.\n\nBest regards,\n[your name]",
    stsm: "Dear {name},\n\nI found you in the NetSec directory as a possible STSM host.{areas_line}\n\nAbout me: [your name, career stage, institution]\nVisit idea: [topic and rough dates]\n\nAn STSM is a short funded research visit under the NetSec COST Action. If the fit looks right I would apply through e-COST. Would you be open to discussing it?\n\nBest regards,\n[your name]",
  };
  const INTRO_AREAS_SHARED = " We share these research areas: {areas}.";
  const INTRO_AREAS_OWN = " I was drawn by your work on {areas}.";

  function introMailto(m, tag, sharedNames) {
    // Panel rows pass the live shared areas (already translated); everywhere
    // else the member's own top themes stand in as the stable context.
    const shared = (sharedNames || []).slice(0, 2);
    const own = (m.themes || []).filter(Boolean).slice(0, 2)
      .map(t => window.netsecT(t));
    const areasLine = shared.length
      ? window.netsecT(INTRO_AREAS_SHARED).replace('{areas}', shared.join(', '))
      : (own.length
        ? window.netsecT(INTRO_AREAS_OWN).replace('{areas}', own.join(', '))
        : '');
    const body = window.netsecT(INTRO_BODIES[tag])
      .replace('{name}', (m.name || '').trim())
      .replace('{areas_line}', areasLine)
      .replace(/\n/g, '\r\n');
    return 'mailto:' + m.email
      + '?subject=' + encodeURIComponent(window.netsecT(INTRO_SUBJECTS[tag]))
      + '&body=' + encodeURIComponent(body);
  }

  // Fallback normaliser. Used only when a bio lacks the sync-emitted
  // `canonical_keywords` field (an old bios.json, a hand-edited
  // record, or a transition period). For any normal sync, the Python
  // sync script (`scripts/sync-bios.py` + `data/keyword-aliases.json`)
  // produces fully canonicalised keywords already; the renderer just
  // reads them. A short acronym list stays inline so the fallback
  // path doesn't render "Eu-nato relations" on first paint while the
  // upgrade rolls through.
  const KEYWORD_ACRONYMS_FALLBACK = {
    'un':'UN','eu':'EU','nato':'NATO','uk':'UK','us':'US','usa':'USA',
    'ai':'AI','iot':'IoT','gdpr':'GDPR','r&d':'R&D',
  };
  function normaliseKeywordDisplay(raw) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) return '';
    let firstAlpha = true;
    return trimmed.replace(/[\p{L}&]+/gu, (word) => {
      const lower = word.toLowerCase();
      if (KEYWORD_ACRONYMS_FALLBACK[lower]) {
        firstAlpha = false;
        return KEYWORD_ACRONYMS_FALLBACK[lower];
      }
      if (firstAlpha) {
        firstAlpha = false;
        return lower.charAt(0).toUpperCase() + lower.slice(1);
      }
      return lower;
    });
  }

  // Title-case for the card pills: the shared helper in site.js
  // (#1194), which still mirrors the spotlight composer
  // (scripts/social-post.py `titlecase_theme`) by necessity — the
  // Python side runs at build time, the JS side at render time.
  // Applied to display text only — the original canonical form still
  // drives the theme lookup, slug, and dedup.
  const titlecaseTheme = window.netsecTitlecaseTheme;

  function leadershipOrder(m) {
    // Sort key: leadership first, then country reps alphabetical
    const r = (m.roles || []).join(' ');
    if (/Action Chair$/.test(r)) return '01';
    if (/Vice-Chair/.test(r)) return '02';
    if (/Grant Holder/.test(r)) return '03';
    if (/Science Communication/.test(r)) return '04';
    if (/Grant Awarding Coord/.test(r)) return '05';
    if (/Grant Awarding Co-/.test(r)) return '06';
    if (/WG1 Leader/.test(r)) return '07';
    if (/WG2 Leader/.test(r)) return '08';
    if (/WG3 Leader/.test(r)) return '09';
    if (/WG4 Leader/.test(r)) return '10';
    if (/WG1 Co-Leader/.test(r)) return '11';
    if (/WG2 Co-Leader/.test(r)) return '12';
    if (/WG3 Co-Leader/.test(r)) return '13';
    if (/WG4 Co-Leader/.test(r)) return '14';
    return '99' + (m.name || '').toLowerCase();
  }

  // Recent publications (#761). data/orcid-works.json is fetched once,
  // lazily, after the directory has gone idle — never on the critical
  // path — then backfilled into the rendered cards. Member cards carry
  // none of its weight at load. Keyed by member slug, up to three works.
  let ORCID_WORKS = null;       // slug -> [ {title, year, journal, doi} ]
  let orcidWorksPromise = null;
  let orcidKicked = false;
  function loadOrcidWorks() {
    if (orcidWorksPromise) return orcidWorksPromise;
    orcidWorksPromise = fetch('data/orcid-works.json', { cache: 'no-cache' })
      .then(r => (r.ok ? r.json() : null))
      .then(d => { ORCID_WORKS = (d && d.works) || {}; return ORCID_WORKS; })
      .catch(() => { ORCID_WORKS = {}; return ORCID_WORKS; });
    return orcidWorksPromise;
  }
  function fillMemberPubs(node, slug) {
    // No-op until the works file has loaded; render() calls this inline so
    // a re-render (filter change) repaints from the in-memory cache, and
    // backfillPubs() calls it once the deferred fetch resolves.
    if (!ORCID_WORKS) return;
    const wrap = node.querySelector('.member-pubs');
    if (!wrap) return;
    const works = (slug && ORCID_WORKS[slug]) || [];
    wrap.textContent = '';
    if (!works.length) { wrap.setAttribute('hidden', ''); return; }
    const title = document.createElement('p');
    title.className = 'member-pubs-title';
    title.textContent = window.netsecT('Recent publications');
    wrap.appendChild(title);
    const ul = document.createElement('ul');
    ul.className = 'member-pubs-list';
    works.forEach(w => {
      const li = document.createElement('li');
      let head;
      if (w.doi) {
        head = document.createElement('a');
        head.href = 'https://doi.org/' + w.doi;
        head.target = '_blank';
        head.rel = 'noopener';
      } else {
        head = document.createElement('span');
      }
      head.className = 'member-pubs-link';
      head.textContent = w.title;
      li.appendChild(head);
      const bits = [w.year, w.journal].filter(Boolean);
      if (bits.length) {
        const meta = document.createElement('span');
        meta.className = 'member-pubs-meta';
        meta.textContent = ' (' + bits.join(', ') + ')';
        li.appendChild(meta);
      }
      ul.appendChild(li);
    });
    wrap.appendChild(ul);
    wrap.removeAttribute('hidden');
  }
  function backfillPubs() {
    document.querySelectorAll('#members-grid .member-card[data-slug]')
      .forEach(card => fillMemberPubs(card, card.getAttribute('data-slug')));
  }

  // Mentorship matching panel state (#869). When true, the panel relaxes its
  // research-theme / research-region scoping and shows mentors and mentees
  // from across the network, so a member who tagged themselves narrowly is
  // never hidden from a mentee browsing by area. Reset on every render() (so
  // any filter change collapses it back); the relax button re-renders the
  // panel only, so it persists until the next filter change.
  let mentorshipShowOutsideScope = false;
  // Which face of the mentorship panel is on screen: 'wizard' (the guided
  // sentence builder, default) or 'grid' (the full browse lists). Persisted in
  // localStorage under 'netsec-mentorship-view', mirroring the directory
  // density toggle. Lazily seeded on first render (null until then).
  let mentorshipView = null;
  // Grid-face "Show all" state per side. The grid caps each list at
  // MENTORSHIP_GRID_CAP cards; the expander flips a side to reveal the rest.
  // Reset when a filter change re-renders the panel, so a narrowed list starts
  // capped again rather than sprawling.
  let _mentorshipGridExpand = { mentor: false, mentee: false };
  // The search query in force at the last render(), so renderMentorshipPanel()
  // can rebuild its (separately scoped) member pool without re-reading the
  // input element.
  let _lastQuery = '';

  /* Directory cinematics render state (#dir-cine B/C/D).
     _cineFirstRender flips false after the first real paint so the
     staggered cascade fires exactly once. _cineLastCount tracks the
     previous count so the results-count pop only replays when the number
     actually changes. The FLIP snapshot Map lives per-render inside the
     helpers below. */
  let _cineFirstRender = true;
  let _cineLastCount = null;
  const CINE_FLIP_MAX = 80;   // above this many cards, skip the reorder animation

  /* FLIP step 1 (#dir-cine C): before render() rebuilds the grid, capture
     each current card's on-screen rectangle keyed by member id. Returns
     null when the animation should be skipped entirely, so render() knows
     not to bother playing it back. Guards: reduced motion, an empty grid
     before the change (nothing to glide from), a hidden tab (rects are
     unreliable and the visitor sees nothing), and the very first render
     (which owns the cascade instead). */
  function cineSnapshotPositions() {
    if (_cineFirstRender) return null;
    if (cinePrefersReducedMotion()) return null;
    if (document.hidden) return null;
    const cards = grid.querySelectorAll('.member-card[data-slug]');
    if (cards.length === 0) return null;               // empty before → let new cards just enter
    if (cards.length > CINE_FLIP_MAX) return null;     // too many to animate within budget
    const snap = new Map();
    cards.forEach(c => {
      const id = c.getAttribute('data-slug');
      if (id) snap.set(id, c.getBoundingClientRect());
    });
    return snap;
  }

  /* FLIP step 2 (#dir-cine C): after the rebuild, glide surviving cards
     from their old position to the new one (invert then play) and fade or
     scale new cards in. Cards that disappeared are simply gone (no exit
     animation, by design). Transforms are always cleared on transitionend
     or a safety timeout, so no card is left holding a stale transform that
     would break the preview-panel anchoring or is-featured stacking. */
  function cinePlayFlip(snap) {
    const newCards = Array.prototype.slice.call(grid.querySelectorAll('.member-card[data-slug]'));
    if (newCards.length > CINE_FLIP_MAX) return;
    const movers = [];
    newCards.forEach(card => {
      const id = card.getAttribute('data-slug');
      const prev = snap && id ? snap.get(id) : null;
      if (prev) {
        const now = card.getBoundingClientRect();
        const dx = prev.left - now.left;
        const dy = prev.top - now.top;
        if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
          card.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
          movers.push(card);
        }
      } else {
        // A card new to this view: fade and scale in.
        card.classList.add('is-cine-enter');
      }
    });
    // One forced reflow for the whole batch, not per card, so the inverted
    // transforms register before we transition them away.
    if (movers.length) void grid.offsetWidth;
    requestAnimationFrame(function () {
      movers.forEach(function (card) {
        card.classList.add('is-cine-move');
        card.style.transform = '';
        const done = function () {
          card.classList.remove('is-cine-move');
          card.style.transform = '';
          card.removeEventListener('transitionend', done);
        };
        card.addEventListener('transitionend', done);
        setTimeout(done, 320);   // safety net if transitionend never fires
      });
    });
    /* Second safety net, deliberately OUTSIDE the rAF: if the tab is
       hidden in the instant between the click and the next frame, the
       rAF above never runs and the inverted transforms would otherwise
       stick, leaving the grid scrambled when the visitor returns. This
       sweep runs on the timer clock regardless and is a no-op when the
       rAF path already cleaned up. */
    setTimeout(function () {
      movers.forEach(function (card) {
        card.classList.remove('is-cine-move');
        card.style.transform = '';
      });
    }, 400);
    // Clear the enter class after its animation would have finished.
    grid.querySelectorAll('.member-card.is-cine-enter').forEach(function (card) {
      setTimeout(function () { card.classList.remove('is-cine-enter'); }, 320);
    });
  }

  // Single source of truth for the directory filter predicate, shared by the
  // grid and the mentorship matching panel (#869). `skipMentorship` lets the
  // panel pool everyone who passes the *other* facets, then split that pool
  // into Offering / Seeking. `skipAreas` additionally drops the theme and
  // region filters, powering the panel's "show people outside your selected
  // areas" escape hatch.
  // One-entry cache. The query is the same string for every member in a
  // render and for every facet count taken from it, so folding and splitting
  // it once per render is the whole optimisation needed here.
  let _tokenQuery = null;
  let _tokens = [];
  function queryTokens(q) {
    if (q !== _tokenQuery) {
      _tokenQuery = q;
      _tokens = window.netsecFold(q).split(/\s+/).filter(Boolean);
    }
    return _tokens;
  }

  //
  // Every axis is read from a state object rather than straight off the
  // module-level `active*` variables, so facet counting can hand in a clone
  // with one axis substituted and ask what that value would yield (#1782).
  // `currentFilterState()` is the default, which keeps every existing caller
  // behaving exactly as before.
  function currentFilterState() {
    return {
      wg: activeWG,
      country: activeCountry,
      mentorship: activeMentorship,
      stsm: activeStsm,
      keywords: activeKeywords,
      regions: activeRegions,
    };
  }

  function memberPassesFilters(m, q, opts) {
    opts = opts || {};
    const st = opts.state || currentFilterState();
    if (st.wg === 'mc') {
      if (!isMC(m)) return false;
    } else if (st.wg !== 'all') {
      const wgs = (m.wgs || []).concat((m.wg_leadership && (m.wg_leadership.lead || [])) || [], (m.wg_leadership && (m.wg_leadership.co_lead || [])) || []);
      if (!wgs.includes(Number(st.wg))) return false;
    }
    if (st.country !== 'all') {
      if ((m.country || '') !== st.country) return false;
    }
    if (!opts.skipMentorship && st.mentorship.size > 0) {
      if (!(m.mentorship || []).some(t => st.mentorship.has(t))) return false;
    }
    if (st.stsm) {
      if (m.stsm_hosting !== 'yes' && m.stsm_hosting !== 'ask') return false;
    }
    // Accent-folded, and every whitespace-separated word has to land
    // somewhere in the member's searchable text. Before this the query was
    // one raw substring against one raw string, so "Pinar" missed Pınar and
    // "cyber poland" missed everybody, since no single field holds both
    // words. The haystack is folded once at load, and the query is folded
    // once per render, because this runs for every member and again for
    // every facet count.
    if (q) {
      const hay = m._searchHay || '';
      const tokens = queryTokens(q);
      for (let t = 0; t < tokens.length; t++) {
        if (hay.indexOf(tokens[t]) === -1) return false;
      }
    }
    // Theme filter (OR semantics): a bio passes when one of its research
    // themes is in the active set. Empty set = no filter. Skipped for the
    // panel's relaxed pool.
    if (!opts.skipAreas && st.keywords.size > 0) {
      const bioThemeSlugs = (m.themes || []).map(keywordSlug);
      if (!bioThemeSlugs.some(s => st.keywords.has(s))) return false;
    }
    // Research-region filter (#555): a second, independent axis, AND-combined
    // with the theme filter (so "cyber AND Russia" narrows). Also skipped for
    // the relaxed pool.
    if (!opts.skipAreas && st.regions.size > 0) {
      const bioRegionSlugs = (m.regions || []).map(keywordSlug);
      if (!bioRegionSlugs.some(s => st.regions.has(s))) return false;
    }
    return true;
  }

  /* Live facet counts (#1782).

     Every chip reports what it would actually yield inside the filters that
     are already switched on, and a value that would yield nobody is
     disabled. The counts baked into bios.json are network-wide, so a theme
     used to advertise its sitewide total and then return an empty grid once
     a Working Group was picked.

     The candidate's own axis is replaced rather than added to, so on a
     multi-select row the other chips report what they would each yield
     instead of dropping to zero the moment one of them is pressed. */
  function facetCount(axis, value, q) {
    const st = currentFilterState();
    st[axis] = value;
    let n = 0;
    for (let i = 0; i < MEMBERS.length; i++) {
      if (memberPassesFilters(MEMBERS[i], q, { state: st })) n++;
    }
    return n;
  }

  // A chip's original text, captured before a count badge is appended, so
  // the active-filter pills keep reading the label rather than "WG1 12".
  function chipLabel(chip) {
    if (!chip.dataset.chipLabel) chip.dataset.chipLabel = chip.textContent.trim();
    return chip.dataset.chipLabel;
  }

  // Write a count onto a chip and disable it when it would yield nobody. The
  // theme and region rows ship a `.count` span in their own markup; the
  // Working-Group, mentorship and STSM chips get one on first use. An active
  // chip stays clickable at zero, otherwise it could never be switched off.
  function setChipCount(chip, n) {
    chipLabel(chip);
    let el = chip.querySelector('.count');
    if (!el) {
      el = document.createElement('span');
      el.className = 'count';
      chip.appendChild(el);
    }
    el.textContent = n;
    const pressed = chip.getAttribute('aria-pressed') === 'true';
    chip.disabled = n === 0 && !pressed;
  }

  /* ponytail: recomputed from scratch on every render. At ~190 members and a
     few dozen values that is a few thousand predicate calls, comfortably
     inside a frame. Memoise per (axis, filter state) if the directory ever
     grows an order of magnitude.

     The theme and region rows are rebuilt rather than patched, because they
     sort themselves by live count and the collapsed top-N is drawn from that
     same ranking. A chip can therefore move out from under the pointer that
     is reaching for it, which the maintainer accepted in exchange for the row
     always leading with the themes that still have people behind them. */
  function syncFacetCounts() {
    const q = _lastQuery;
    // "All" is the reset rather than a value, so it carries no count and is
    // never disabled.
    filterChips.forEach(chip => {
      if (chip.dataset.wg === 'all') { chipLabel(chip); return; }
      setChipCount(chip, facetCount('wg', chip.dataset.wg, q));
    });
    mentorshipChips.forEach(chip => {
      setChipCount(chip, facetCount('mentorship', new Set([chip.dataset.mentorship]), q));
    });
    if (stsmChip) setChipCount(stsmChip, facetCount('stsm', true, q));
    renderKeywordFilter();
    renderRegionFilter();
    // A flag carries no text, so its count rides in the accessible name and
    // the tooltip rather than in a badge.
    document.querySelectorAll('[data-country-strip] .country-flag').forEach(btn => {
      const c = btn.getAttribute('data-country');
      const n = facetCount('country', c, q);
      const name = window.netsecCountry ? window.netsecCountry(c) : c;
      const label = name + ', ' + n + ' ' + window.netsecT(n === 1 ? 'member' : 'members');
      btn.setAttribute('aria-label', label);
      btn.title = label;
      btn.disabled = n === 0 && activeCountry !== c;
    });
  }

  // The first render builds the cards in batches of RENDER_BATCH, one task
  // each, so loading the page never holds the main thread for the whole
  // grid (#2171). With 161 members the single pass was one task of about
  // 300 ms under Lighthouse's mobile throttling, and a batch of 12 runs
  // about 50 to 100 ms. The first batch reaches below the first screen on
  // phones and in the detailed view. A later render() is a visitor's
  // filter change and stays one
  // pass, since the FLIP animation needs every card in place. A render
  // that starts while batches are pending ends them (_renderGeneration).
  // render() returns a promise that resolves once every card is in the
  // grid.
  const RENDER_BATCH = 12;
  let _renderGeneration = 0;
  function render() {
    const generation = ++_renderGeneration;
    // FLIP: snapshot the outgoing cards' positions before the grid is torn
    // down (#dir-cine C). Returns null when the reorder animation is skipped.
    const _cineSnap = cineSnapshotPositions();
    grid.replaceChildren();
    const q = (search.value || '').trim().toLowerCase();
    _lastQuery = q;
    mentorshipShowOutsideScope = false;
    // A filter change collapses the grid "Show all" expansions back to capped.
    _mentorshipGridExpand = { mentor: false, mentee: false };
    const filtered = MEMBERS.filter(m => memberPassesFilters(m, q, {}));

    filtered.sort((a, b) => leadershipOrder(a).localeCompare(leadershipOrder(b)) || (a.name||'').localeCompare(b.name||''));
    // Member spotlight (#921): in the default, unfiltered view, pin the
    // weekly-featured member to the front so they read first.
    const featuredView = !!(featuredId && q === '' && filtered.length === MEMBERS.length);
    if (featuredView) {
      const _fi = filtered.findIndex(m => m.id === featuredId);
      if (_fi > 0) { const _fm = filtered.splice(_fi, 1)[0]; filtered.unshift(_fm); }
    }

    // First-render cascade (#dir-cine B): mark the grid so the freshly
    // appended cards stagger in via CSS :nth-child delays. One-shot, and
    // never on reduced motion. Removed shortly after so later renders never
    // re-trigger it. The DOM update itself is not deferred by this.
    const _cineCascade = _cineFirstRender && !cinePrefersReducedMotion();
    if (_cineCascade) grid.classList.add('is-first-reveal');

    const buildCard = (m) => {
      const node = tpl.content.firstElementChild.cloneNode(true);
      // Slug attribute powers the deep-link "expand this card" flow
      // and gives the existing leadership-card live-refresh anywhere
      // else on the site a consistent hook to find members by id.
      if (m.id) node.setAttribute('data-slug', m.id);
      if (featuredView && m.id === featuredId) {
        node.classList.add('is-featured');
        const _pin = document.createElement('div');
        _pin.className = 'member-spotlight-pin';
        _pin.innerHTML = '<span class="member-spotlight-badge"><svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" aria-hidden="true"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg><span>' + SPOTLIGHT_LABEL + '</span></span>';
        node.insertBefore(_pin, node.firstChild);
      }
      // Keyboard focusability is mode-dependent: in compact mode
      // cards are interactive (click opens the preview panel, a
      // role="dialog" aside), in detailed mode the card itself doesn't
      // do anything (contact icons inside it do). The button + dialog
      // semantics mirror applyView's compact branch.
      if (grid.classList.contains('is-compact')) {
        node.setAttribute('tabindex', '0');
        node.setAttribute('role', 'button');
        node.setAttribute('aria-haspopup', 'dialog');
        node.setAttribute('aria-expanded', 'false');
      }
      const img = node.querySelector('img');
      const webpSource = node.querySelector('.member-photo-webp');
      const fallback = node.querySelector('.member-photo-fallback');
      if (m.photo) {
        img.src = m.photo;
        img.alt = m.name || '';
        const w = window.netsecWebp && window.netsecWebp(m.photo);
        if (w && webpSource) webpSource.srcset = w;
        else if (webpSource) webpSource.remove();
        fallback.style.display = 'none';
      } else {
        const pic = img.closest('picture');
        (pic || img).remove();
        fallback.textContent = initials(m.name);
      }
      const _phref = profileHref(m.id);
      const nameEl = node.querySelector('.member-name');
      if (_phref) {
        const nameLink = document.createElement('a');
        nameLink.className = 'member-name-link';
        nameLink.href = _phref;
        nameLink.textContent = m.name || '';
        nameEl.appendChild(nameLink);
      } else {
        nameEl.textContent = m.name || '';
      }
      // Role pill: formal role(s) if any, otherwise WG-participant; a
      // member with neither shows no pill at all.
      const roleEl = node.querySelector('.member-role');
      if ((m.roles || []).length) {
        // Translate each role label via the catalog while preserving
        // the " · Country" suffix for roles like "Management Committee · Switzerland".
        roleEl.textContent = m.roles.map(r => window.netsecT(r)).join(' · ');
      } else {
        const hasWGs = (m.wgs || []).length || ((m.wg_leadership || {}).lead || []).length || ((m.wg_leadership || {}).co_lead || []).length;
        if (hasWGs) {
          roleEl.textContent = window.netsecT('Working Group participant');
          roleEl.classList.add('is-soft');
        } else {
          roleEl.remove();
        }
      }
      // Affiliation line: optional position prefix (e.g. PhD candidate)
      // + institution + flag + country.
      //
      // We render TWO parallel versions inside this line so the
      // compact view can show a tighter form without re-rendering
      // the card. Both versions sit in the DOM; CSS picks which is
      // visible based on the .is-compact class on the grid:
      //
      //   .aff-full    — position · affiliation · country  (detailed)
      //   .aff-compact — affiliation only                  (compact)
      //
      // The flag stays in both modes — it conveys country
      // implicitly so we drop the country name from the compact
      // form to save the row.
      const aff = node.querySelector('.member-affiliation');
      const affParts = [m.position, m.affiliation, m.country].filter(Boolean);
      if (affParts.length) {
        aff.innerHTML = '';
        if (m.country_code) {
          const flag = document.createElement('img');
          flag.className = 'member-flag';
          flag.src = `assets/images/flags/${m.country_code}.png`;
          flag.alt = ''; flag.loading = 'lazy';
          aff.appendChild(flag);
          aff.appendChild(document.createTextNode(' '));
        }
        const full = document.createElement('span');
        full.className = 'aff-full';
        full.textContent = affParts.join(' · ');
        aff.appendChild(full);
        // Both spans truncate with an ellipsis on narrow cards.
        aff.title = full.textContent;
        if (m.affiliation) {
          const compact = document.createElement('span');
          compact.className = 'aff-compact';
          compact.textContent = m.affiliation;
          aff.appendChild(compact);
        }
      } else {
        aff.remove();
      }
      // WG chips
      const wgsAll = Array.from(new Set([].concat(m.wgs || [], (m.wg_leadership && m.wg_leadership.lead) || [], (m.wg_leadership && m.wg_leadership.co_lead) || []))).sort();
      const wgWrap = node.querySelector('.member-wgs');
      if (wgsAll.length) {
        wgsAll.forEach(w => {
          const c = document.createElement('span');
          c.className = 'wg-chip wg-' + w;
          c.textContent = 'WG' + w;
          wgWrap.appendChild(c);
        });
      } else {
        wgWrap.remove();
      }
      // Founding-contributor badge. A subdued outlined pill, visually
      // distinct from the bright-gradient WG chips, set on members whose
      // name matches the COST Open Call proposer list (the
      // founding_contributor flag is written by sync-bios.py). It reads
      // as a soft acknowledgement, not a role, so it sits below the WG
      // chips rather than in the role line.
      const foundingWrap = node.querySelector('.member-founding');
      if (m.founding_contributor) {
        const pill = document.createElement('span');
        pill.className = 'founding-badge';
        pill.textContent = window.netsecT('Founding contributor');
        pill.title = window.netsecT('Listed in the COST Open Call proposal OC-2024-1-27931');
        foundingWrap.appendChild(pill);
        foundingWrap.removeAttribute('hidden');
      } else {
        foundingWrap.remove();
      }
      // Mentorship badges. Offering ("mentor") and/or seeking
      // ("mentee"), read from m.mentorship (a list of role tags
      // emitted by sync-bios.py). The block stays hidden when the
      // member carries no facet, so it costs nothing while the Form
      // question is dormant and no member has opted in yet.
      const mentorWrap = node.querySelector('.member-mentorship');
      const mentorship = Array.isArray(m.mentorship) ? m.mentorship : [];
      // 'mentor-full' is the at-capacity state (#1415): the member mentors
      // but has no room right now, so the badge is muted and never becomes
      // a mailto action. It is a tag no chip or wizard column matches, so
      // carrying it drops the member out of the offer pool by itself.
      const MENTOR_BADGES = [
        { tag: 'mentor', cls: 'is-offering', label: 'Available to mentor' },
        { tag: 'mentee', cls: 'is-seeking', label: 'Seeking mentorship' },
        { tag: 'mentor-full', cls: 'is-full', label: 'Mentoring, at capacity',
          passive: true },
      ];
      // With a published email the badge is a mailto: action carrying the
      // warm intro scaffold (#1171), mirroring the profile pages. Without
      // one it stays the passive pill it always was. The compact preview
      // panel clones the card, so it inherits the action for free.
      const badgeEl = (cls, text, tag, passive) => {
        const action = m.email && !passive;
        const el = document.createElement(action ? 'a' : 'span');
        el.className = cls + (action ? ' is-action' : '');
        el.textContent = text;
        if (action) el.href = introMailto(m, tag);
        return el;
      };
      let mentorAdded = false;
      MENTOR_BADGES.forEach(badge => {
        if (!mentorship.includes(badge.tag)) return;
        mentorWrap.appendChild(badgeEl('mentorship-badge ' + badge.cls,
          window.netsecT(badge.label), badge.tag, badge.passive));
        mentorAdded = true;
      });
      if (mentorAdded) mentorWrap.removeAttribute('hidden');
      else mentorWrap.remove();
      // STSM hosting badge (#760): a quiet pill on hosts. "yes" reads as a
      // firm offer, "ask" as a conditional one. Absent for everyone else,
      // so it costs nothing while the Form question is still gathering data.
      const stsmWrap = node.querySelector('.member-stsm');
      if (stsmWrap && (m.stsm_hosting === 'yes' || m.stsm_hosting === 'ask')) {
        stsmWrap.appendChild(badgeEl(
          'stsm-badge' + (m.stsm_hosting === 'ask' ? ' is-ask' : ''),
          window.netsecT(m.stsm_hosting === 'ask'
            ? 'Open to hosting STSM visitors' : 'Can host STSM visitors'),
          'stsm'));
        stsmWrap.removeAttribute('hidden');
      } else if (stsmWrap) {
        stsmWrap.remove();
      }
      // Bio (or pending notice)
      const bio = node.querySelector('.member-bio');
      if (m.bio) {
        bio.textContent = m.bio;
        // An excerpt (scripts/build-bios-compact.py): loadFullBios() swaps
        // in the full text.
        if (m.bio_truncated) bio.dataset.bioTruncated = m.id;
      } else {
        bio.classList.add('is-pending');
        bio.textContent = window.netsecT('Bio coming soon.');
      }
      // Research-interest keywords. Detailed view only (CSS hides
      // the block in compact mode so the dense card stays readable).
      // Prefer `canonical_keywords` produced by the Python sync —
      // those are already resolved through `data/keyword-aliases.json`
      // (aliases) + the acronym word-walk. Falls back to the raw
      // `keywords` list and a tiny inline normaliser when the field
      // is missing (older bios.json, hand-edited record). The raw
      // `keywords` list also still feeds the directory search vector
      // (see line ~586).
      const kwWrap = node.querySelector('.member-keywords');
      const canonical = Array.isArray(m.canonical_keywords) ? m.canonical_keywords.filter(Boolean) : null;
      const kws = canonical && canonical.length
        ? canonical
        : (Array.isArray(m.keywords) ? m.keywords.filter(Boolean).map(normaliseKeywordDisplay) : []);
      if (kws.length) {
        const seen = new Set();
        kws.forEach(display => {
          if (!display) return;
          const dedupKey = display.toLowerCase();
          if (seen.has(dedupKey)) return;
          seen.add(dedupKey);
          // The pill shows the member's specific keyword; the directory
          // filter operates on its broader *theme*. When the keyword maps
          // to a theme, render a clickable button that selects that theme
          // (and scrolls up to the filter row); otherwise a static pill so
          // an unthemed keyword still displays without a dead control.
          const label = titlecaseTheme(display);
          const theme = KEYWORD_THEME_MAP[display] || null;
          if (!theme) {
            const span = document.createElement('span');
            span.className = 'member-keyword-chip is-static';
            span.textContent = label;
            kwWrap.appendChild(span);
            return;
          }
          const chip = document.createElement('button');
          chip.type = 'button';
          chip.className = 'member-keyword-chip';
          chip.textContent = label;
          const slug = keywordSlug(theme);
          chip.setAttribute('data-theme-slug', slug);
          chip.setAttribute('aria-label',
            window.netsecT('Filter by research theme') + ': ' + window.netsecT(theme));
          chip.addEventListener('click', (e) => {
            e.stopPropagation();
            toggleKeywordFilter(slug);
            const filterRow = document.getElementById('members-keyword-filter');
            if (filterRow && !filterRow.hidden) {
              filterRow.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
          });
          kwWrap.appendChild(chip);
        });
        kwWrap.removeAttribute('hidden');
      }
      // Research-region pills (#555): the member's regions of expertise,
      // from the optional form field. Clickable — selects that region in
      // the filter row and scrolls up to it. Hidden when the member has none.
      const rgWrap = node.querySelector('.member-regions');
      const memberRegions = Array.isArray(m.regions) ? m.regions.filter(Boolean) : [];
      if (rgWrap && memberRegions.length) {
        memberRegions.forEach(region => {
          const slug = keywordSlug(region);
          const chip = document.createElement('button');
          chip.type = 'button';
          chip.className = 'member-keyword-chip member-region-chip';
          chip.textContent = window.netsecT(region);
          chip.setAttribute('data-region-slug', slug);
          chip.setAttribute('aria-label',
            window.netsecT('Filter by research region') + ': ' + window.netsecT(region));
          chip.addEventListener('click', (e) => {
            e.stopPropagation();
            toggleRegionFilter(slug);
            const filterRow = document.getElementById('members-region-filter');
            if (filterRow && !filterRow.hidden) {
              filterRow.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
          });
          rgWrap.appendChild(chip);
        });
        rgWrap.removeAttribute('hidden');
      }
      // Contact links. Two icon styles: `stroke` (generic Lucide-like
      // line icons, used for email + website) and `fill` (official brand
      // glyphs, used for ORCID, LinkedIn, X, Bluesky, Mastodon).
      //
      // ORCID normaliser: defensive against bios.json containing a
      // pasted full URL rather than the bare 19-character ID. The
      // sync script (sync-bios.py → normalize_orcid) is the primary
      // line of defence at write time; this is the safety net at
      // render time for any historical or hand-edited record. Strips
      // any orcid.org URL prefix, drops trailing slashes / queries /
      // fragments, then asserts the canonical pattern. Returns null
      // for unrecognised input so the icon is silently omitted
      // rather than rendered with a broken double-prefixed href.
      const orcidId = (raw => {
        if (!raw) return null;
        let s = String(raw).trim();
        s = s.replace(/^(?:https?:\/\/)?(?:sandbox\.)?orcid\.org\//i, '');
        s = s.split('?')[0].split('#')[0].replace(/\/+$/, '').trim();
        // 16 digits no hyphens → re-insert
        if (/^\d{15}[\dX]$/i.test(s)) {
          s = `${s.slice(0,4)}-${s.slice(4,8)}-${s.slice(8,12)}-${s.slice(12,16)}`;
        }
        return /^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/i.test(s) ? s.toUpperCase() : null;
      })(m.orcid);

      const contact = node.querySelector('.member-contact');
      const icons = [
        m.email && {
          href: 'mailto:' + m.email, label: 'Email', style: 'stroke',
          path: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>'
        },
        m.website && {
          href: m.website, label: 'Website', style: 'stroke',
          path: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 010 20M12 2a15.3 15.3 0 000 20"/>'
        },
        orcidId && {
          href: 'https://orcid.org/' + orcidId, label: 'ORCID iD', style: 'orcid',
          // ORCID brand mark (single path, even-odd fill-rule): solid
          // circle with the "iD" cut out via sub-paths. Rendered in
          // ORCID green via the `.contact-orcid` class below.
          path: '<path fill-rule="evenodd" d="M12 0C5.372 0 0 5.372 0 12s5.372 12 12 12 12-5.372 12-12S18.628 0 12 0zM7.369 4.378c.525 0 .947.431.947.947 0 .525-.422.947-.947.947a.95.95 0 01-.947-.947c0-.516.422-.947.947-.947zm-.722 3.038h1.444v10.041H6.647V7.416zm3.562 0h3.9c3.712 0 5.344 2.653 5.344 5.025 0 2.578-2.016 5.025-5.325 5.025h-3.919V7.416zm1.444 1.303v7.444h2.297c3.272 0 4.022-2.484 4.022-3.722 0-2.016-1.284-3.722-4.094-3.722H12.8z"/>'
        },
        m.linkedin && {
          href: m.linkedin, label: 'LinkedIn', style: 'fill',
          // LinkedIn brand glyph (single path, even-odd): rounded
          // square with the "in" wordmark carved out.
          path: '<path fill-rule="evenodd" d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.063 2.063 0 112.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/>'
        },
        m.twitter && {
          href: m.twitter, label: 'X', style: 'fill',
          // X (formerly Twitter) brand mark — the angular "X" crossbars.
          path: '<path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>'
        },
        m.bluesky && {
          href: m.bluesky, label: 'Bluesky', style: 'fill',
          // Bluesky brand mark (Simple Icons) — the butterfly silhouette,
          // filling the 24x24 box natively so it needs no scale transform.
          path: '<path d="M12 10.8c-1.087-2.114-4.046-6.053-6.798-7.995C2.566.944 1.561 1.266.902 1.565.139 1.908 0 3.08 0 3.768c0 .69.378 5.65.624 6.479.815 2.736 3.713 3.66 6.383 3.364.136-.02.275-.039.415-.056-.138.022-.276.04-.415.056-3.912.58-7.387 2.005-2.83 7.078 5.013 5.19 6.87-1.113 7.823-4.308.953 3.195 2.81 8.477 7.823 4.308 4.557-5.073 1.082-6.498-2.83-7.078a8.741 8.741 0 0 1-.415-.056c.14.017.279.036.415.056 2.67.297 5.568-.628 6.383-3.364.246-.829.624-5.79.624-6.479 0-.688-.139-1.86-.902-2.203-.659-.299-1.664-.621-4.3 1.24C16.046 4.748 13.087 8.687 12 10.8Z"/>'
        },
        m.mastodon && {
          href: m.mastodon, label: 'Mastodon', style: 'fill',
          // Mastodon brand mark — the rounded "M" with the trunk descenders.
          path: '<path fill-rule="evenodd" d="M23.27 5.31c-.35-2.58-2.62-4.61-5.31-5C17.51.25 15.79 0 11.81 0h-.03c-3.98 0-4.83.25-5.29.31C3.88.7 1.5 2.52.92 5.13.64 6.41.61 7.84.66 9.14c.07 1.88.09 3.74.26 5.61.12 1.24.32 2.47.62 3.68.55 2.24 2.78 4.1 4.96 4.86 2.34.79 4.85.92 7.26.38.26-.06.53-.13.79-.21.59-.18 1.27-.39 1.77-.75v-1.85a20.28 20.28 0 01-4.71.54c-2.73 0-3.46-1.28-3.67-1.82a5.6 5.6 0 01-.32-1.43c1.51.36 3.07.55 4.63.55l1.13-.01c1.57-.04 3.22-.12 4.77-.42l.11-.02c2.43-.46 4.75-1.92 4.99-5.6.01-.15.03-1.52.03-1.67 0-.51.17-3.63-.02-5.55zm-3.75 9.19h-2.56V8.29c0-1.31-.55-1.98-1.67-1.98-1.23 0-1.85.79-1.85 2.35v3.4h-2.55V8.66c0-1.56-.62-2.35-1.85-2.35-1.11 0-1.67.67-1.67 1.98v6.22H4.82V8.1c0-1.31.34-2.35 1.01-3.12.7-.77 1.61-1.16 2.74-1.16 1.31 0 2.3.5 2.96 1.5l.64 1.06.64-1.06c.66-1 1.65-1.5 2.96-1.5 1.13 0 2.04.39 2.74 1.16.68.77 1.01 1.81 1.01 3.12v6.4z"/>'
        }
      ].filter(Boolean);

      icons.forEach(i => {
        if (i.style !== 'stroke' && !i.path) return;  // skip placeholders
        const a = document.createElement('a');
        a.href = i.href;
        a.setAttribute('aria-label', i.label);
        a.setAttribute('title', i.label);
        if (i.href.startsWith('http')) { a.target = '_blank'; a.rel = 'noopener'; }
        if (i.style === 'orcid') {
          a.classList.add('contact-orcid');
        }
        const attrs = i.style === 'stroke'
          ? 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"'
          : 'viewBox="0 0 24 24" fill="currentColor"';
        a.innerHTML = '<svg ' + attrs + ' aria-hidden="true">' + i.path + '</svg>';
        contact.appendChild(a);
      });
      if (!contact.children.length) contact.remove();
      // "View full profile" CTA into the standalone profile page. Hidden
      // on compact-collapsed cards (CSS), shown when expanded / in
      // detailed view; the linked name above reaches the same page from
      // the compact grid.
      if (_phref) {
        const cta = document.createElement('a');
        cta.className = 'member-profile-cta';
        cta.href = _phref;
        cta.textContent = window.netsecT('View full profile') + ' →';
        node.querySelector('.member-body').appendChild(cta);
      }
      // ponytail: every bios.json member is a Network Map node (the map is
      // built from bios.json), so no lookup in network-map.json.
      if (m.id) {
        const mapLink = document.createElement('a');
        mapLink.className = 'member-map-link';
        mapLink.href = 'network-map' + PSUF + '.html?find=' + encodeURIComponent(m.id);
        mapLink.textContent = window.netsecT('Show on the map') + ' →';
        node.querySelector('.member-body').appendChild(mapLink);
      }
      // Recent publications (lazy): fills from the in-memory cache if the
      // deferred ORCID fetch has already resolved, otherwise backfillPubs()
      // populates it once the fetch lands.
      fillMemberPubs(node, m.id);
      // Deep-link anchor
      node.id = m.id;
      grid.appendChild(node);
      return node;
    };
    const firstPass = _cineFirstRender ? filtered.slice(0, RENDER_BATCH) : filtered;
    firstPass.forEach(buildCard);

    countEl.textContent = (filtered.length === MEMBERS.length)
      ? filtered.length + ' ' + window.netsecT(filtered.length === 1 ? 'member' : 'members')
      : filtered.length + ' / ' + MEMBERS.length + ' ' + window.netsecT('members');
    // Results-count pop (#dir-cine D): the text is set exactly once above so
    // the aria-live region announces the final value once, not a tick. The
    // visual crossfade only replays when the number actually changed, and
    // never on reduced motion. Restart the CSS animation by removing then
    // re-adding the class across a frame.
    if (!cinePrefersReducedMotion() && _cineLastCount !== null && filtered.length !== _cineLastCount) {
      countEl.classList.remove('is-count-pop');
      // Force a reflow so the re-added class restarts the animation.
      void countEl.offsetWidth;
      countEl.classList.add('is-count-pop');
    }
    _cineLastCount = filtered.length;
    empty.hidden = filtered.length > 0;
    _lastCount = filtered.length;
    renderEmptyState(!empty.hidden);
    syncMapLink(filtered.length);
    updateFilterChrome();
    syncFacetCounts();
    syncCountryStrip();
    renderMentorshipPanel();

    // Cinematics playback (#dir-cine B/C), after the cards are in the DOM.
    if (_cineCascade) {
      // Drop the one-shot cascade class once its longest delay has played,
      // so subsequent renders animate via FLIP instead of the cascade.
      setTimeout(function () { grid.classList.remove('is-first-reveal'); }, 600);
    } else if (_cineSnap) {
      // FLIP glide for every render after the first.
      cinePlayFlip(_cineSnap);
    }
    _cineFirstRender = false;

    // Kick the deferred publications load exactly once, off the critical
    // path. Cards are already painted from bios.json; the works arrive in a
    // single follow-up fetch (#761) and backfill into place when idle.
    if (!orcidKicked) {
      orcidKicked = true;
      (window.requestIdleCallback || function (cb) { return setTimeout(cb, 1200); })(
        function () { loadOrcidWorks().then(backfillPubs); }
      );
    }

    // After the cards are in the DOM, detect which bios overflow the
    // four-line clamp and add a "Show more"/"Show less" toggle to those.
    //
    // Previously this check was wrapped in requestAnimationFrame on the
    // theory that we needed to wait for layout before reading
    // scrollHeight. That turned out to be unnecessary AND unreliable:
    // reading scrollHeight already forces a synchronous layout in every
    // modern browser, and the rAF callback was observed to fire too
    // early in some scenarios (returning scrollHeight == clientHeight
    // because the line-clamp hadn't settled), or not fire at all on
    // tabs that lost focus during data fetch. The symptom in production
    // was that long bios stayed clamped to four lines with no expand
    // affordance, so the user could never read the full text.
    //
    // The synchronous version works for the same reason rAF was
    // *thought* to be needed: scrollHeight access flushes layout. We
    // also observe each newly-rendered bio with a ResizeObserver so
    // that any later metric change (font swap, theme toggle, viewport
    // resize) re-runs the overflow check.
    function tryInsertBioToggle(bio) {
      if (!bio || bio.classList.contains('is-pending')) return;
      if (bio.nextElementSibling && bio.nextElementSibling.classList.contains('member-bio-toggle')) return;
      // An excerpt always gets the toggle, since the rest of the bio is not
      // in the card yet.
      if (!bio.dataset.bioTruncated && bio.scrollHeight - bio.clientHeight < 2) return;  // fits within clamp
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'member-bio-toggle';
      btn.setAttribute('aria-expanded', 'false');
      btn.innerHTML = '<span class="lbl">' + window.netsecT('Show more') + '</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>';
      btn.addEventListener('click', async () => {
        // Swap the excerpt for the full bio before expanding. On a failed
        // fetch the excerpt expands as it is.
        if (bio.dataset.bioTruncated && !bio.classList.contains('is-expanded')) await loadFullBios();
        const expanded = bio.classList.toggle('is-expanded');
        btn.classList.toggle('is-expanded', expanded);
        btn.setAttribute('aria-expanded', expanded);
        btn.querySelector('.lbl').textContent = window.netsecT(expanded ? 'Show less' : 'Show more');
      });
      bio.insertAdjacentElement('afterend', btn);
    }
    // Compact cards hide the bio, so none of them can overflow, and the
    // check would only force a layout of the whole page inside this task
    // (about a second under Lighthouse's throttling, #2171). The
    // ResizeObserver below runs it after layout instead, including when
    // a bio first gets a box on a switch to the detailed view.
    const observesBios = typeof ResizeObserver === 'function';
    function prepareBios(bios) {
      if (!observesBios || !grid.classList.contains('is-compact')) {
        bios.forEach(tryInsertBioToggle);
      }
      // ResizeObserver belt-and-braces: handles the rare case where the
      // bio's clamped height isn't final at sync time (web-font swap,
      // user changes zoom, etc.). The observer fires once per bio after
      // its first layout box, then on every subsequent box change.
      if (observesBios) {
        if (!window.__bioResizeObserver) {
          window.__bioResizeObserver = new ResizeObserver(entries => {
            entries.forEach(entry => tryInsertBioToggle(entry.target));
          });
        }
        bios.forEach(b => window.__bioResizeObserver.observe(b));
      }
    }
    prepareBios(grid.querySelectorAll('.member-bio'));

    const rest = filtered.slice(firstPass.length);
    if (!rest.length) return Promise.resolve();
    return (async () => {
      for (let i = 0; i < rest.length; i += RENDER_BATCH) {
        await new Promise((resolve) => setTimeout(resolve, 0));
        if (generation !== _renderGeneration) return;
        const nodes = rest.slice(i, i + RENDER_BATCH).map(buildCard);
        prepareBios(nodes.map((n) => n.querySelector('.member-bio')).filter(Boolean));
      }
    })();
  }

  // Filter handlers
  filterChips.forEach(b => {
    b.addEventListener('click', () => {
      activeWG = b.dataset.wg;
      filterChips.forEach(o => o.setAttribute('aria-pressed', o === b));
      writeHashKeywords();
      render();
    });
  });
  // Mirror activeWG / activeCountry back into the toolbar controls after a
  // hash parse (deep link or back/forward), the same job the chip row's own
  // click handler does for a direct tap.
  function syncWgChips() {
    filterChips.forEach(o => o.setAttribute('aria-pressed', o.dataset.wg === activeWG ? 'true' : 'false'));
    if (countrySelect) countrySelect.value = activeCountry;
  }
  mentorshipChips.forEach(b => {
    b.addEventListener('click', () => {
      const v = b.dataset.mentorship;
      if (activeMentorship.has(v)) activeMentorship.delete(v);
      else activeMentorship.add(v);
      b.setAttribute('aria-pressed', activeMentorship.has(v));
      writeHashKeywords();
      render();
    });
  });
  if (stsmChip) {
    stsmChip.addEventListener('click', () => {
      activeStsm = !activeStsm;
      stsmChip.setAttribute('aria-pressed', activeStsm ? 'true' : 'false');
      writeHashKeywords();
      render();
    });
  }
  if (countrySelect) {
    countrySelect.addEventListener('change', () => {
      activeCountry = countrySelect.value;
      writeHashKeywords();
      render();
    });
  }
  let searchTimeout;
  search.addEventListener('input', () => {
    clearTimeout(searchTimeout);
    // The hash write shares the debounce so the URL settles with the grid
    // rather than churning per keystroke.
    searchTimeout = setTimeout(() => { writeHashKeywords(); render(); }, 120);
  });

  // Results bar: a global "Clear all filters" control, shown whenever any
  // filter is active.
  const clearAllBtn = document.getElementById('members-clear-all');
  // The theme + region facets are collapsible disclosures (collapsed by
  // default); open the relevant one when a filter inside it becomes active.
  const keywordDetails = document.getElementById('members-keyword-filter');
  const regionDetails = document.getElementById('members-region-filter');
  function anyFilterActive() {
    return search.value.trim() !== '' || activeWG !== 'all' || activeCountry !== 'all'
      || activeMentorship.size > 0 || activeStsm || activeKeywords.size > 0 || activeRegions.size > 0;
  }
  // Toolbar link to the Network Map, carrying over every filter the map's URL
  // can express (network-map.js applyUrlState). The count only shows when all
  // of them carry over, because only then does the map draw the same people.
  // The mentorship overlay rings people without narrowing the map, so it
  // carries over without a count. A WG hub draws a member with a profile
  // exactly when this filter lists them (build-network-map.py, #2074), so it
  // keeps the count. The MC role has no hub on the map. The map's theme hub ids strip
  // diacritics and keywordSlug() keeps them, so only an ASCII slug is known
  // to match.
  const mapLinkEl = document.querySelector('[data-directory-map-link]');
  const mapLabelEl = mapLinkEl && mapLinkEl.querySelector('[data-directory-map-label]');
  function syncMapLink(n) {
    if (!mapLinkEl) return;
    mapLinkEl.hidden = n === 0;
    const q = new URLSearchParams();
    const wgHub = activeWG !== 'all' && activeWG !== 'mc';
    let exact = !search.value.trim() && activeCountry === 'all' && !activeStsm
      && !activeRegions.size && !activeMentorship.size && activeWG !== 'mc';
    const themes = [...activeKeywords];
    if (wgHub) q.set('hubs', activeWG);
    if (themes.length) {
      if (!wgHub && themes.every(t => /^[a-z0-9-]+$/.test(t))) {
        q.set('lens', 'theme');
        q.set('hubs', themes.join(','));
      } else exact = false;
    }
    if (activeMentorship.size) q.set('overlays', 'mentorship');
    const filtered = anyFilterActive();
    if (filtered) q.set('profiles', '1');
    mapLinkEl.href = 'network-map' + PSUF + '.html' + (filtered ? '?' + q : '');
    mapLabelEl.textContent = !filtered ? window.netsecT('Map')
      : exact && n > 1 ? window.netsecT('These {n} on the map').replace('{n}', n)
      : exact ? window.netsecT('Show on the map')
      : window.netsecT('Open on the map');
  }
  function updateFilterChrome() {
    if (clearAllBtn) clearAllBtn.disabled = !anyFilterActive();
    // Mobile filter-sheet chrome: the "Filters • N" badge, the apply
    // button's live count, and the removable active-filter chip row.
    if (filterToggleCount) {
      const n = sheetFilterCount();
      filterToggleCount.hidden = n === 0;
      filterToggleCount.textContent = n;
    }
    if (sheetApplyBtn) {
      sheetApplyBtn.textContent = window.netsecT('Show {0} members').replace('{0}', _lastCount);
    }
    renderActiveFilters();
    syncMoreFilters();
  }
  function clearAllFilters() {
    search.value = '';
    activeWG = 'all';
    filterChips.forEach(o => o.setAttribute('aria-pressed', o.dataset.wg === 'all'));
    activeCountry = 'all';
    if (countrySelect) countrySelect.value = 'all';
    activeMentorship.clear();
    mentorshipChips.forEach(o => o.setAttribute('aria-pressed', 'false'));
    activeStsm = false;
    syncStsmChip();
    viewerStage = null;  // the in-panel career-stage nudge is a filter too
    activeKeywords.clear();
    activeRegions.clear();
    writeHashKeywords();
    renderKeywordFilter();
    renderRegionFilter();
    render();
  }
  if (clearAllBtn) clearAllBtn.addEventListener('click', clearAllFilters);

  // ──────────────────────────────────────────────────────────────────
  // Mobile filter sheet (≤640px). The same filter controls (Working
  // Group, country, themes, regions, mentorship) live in a bottom sheet
  // opened by the "Filters" button; on desktop they render inline and
  // this chrome is hidden. Filters apply live, so the sheet's primary
  // button just shows the current count and closes the sheet.
  let _lastCount = 0;
  const filterToggleBtn = document.getElementById('members-filter-toggle');
  const filterToggleCount = document.getElementById('members-filter-toggle-count');
  const filterSet = document.getElementById('members-filterset');
  const sheetCloseBtn = document.getElementById('members-sheet-close');
  const sheetResetBtn = document.getElementById('members-sheet-reset');
  const sheetApplyBtn = document.getElementById('members-sheet-apply');
  const activeFiltersEl = document.getElementById('members-active-filters');

  // Desktop "More filters": the secondary facets (mentorship, STSM hosting,
  // research themes and regions) start folded under the search row. The
  // button's badge counts the active ones, and the facets open by themselves
  // while any is on, so a deep link or a theme pill on a card never applies
  // a filter that cannot be seen. They are never folded again automatically.
  const toolbarEl = document.querySelector('[data-members-toolbar]');
  const moreFiltersBtn = document.querySelector('[data-more-filters]');
  const moreFiltersCount = document.querySelector('[data-more-filters-count]');
  function secondaryFilterCount() {
    return activeMentorship.size + (activeStsm ? 1 : 0) + activeKeywords.size + activeRegions.size;
  }
  function setFacetsOpen(open) {
    if (!toolbarEl || !moreFiltersBtn) return;
    toolbarEl.toggleAttribute('data-facets-open', open);
    moreFiltersBtn.setAttribute('aria-expanded', String(open));
  }
  function syncMoreFilters() {
    if (!moreFiltersBtn) return;
    const n = secondaryFilterCount();
    if (moreFiltersCount) { moreFiltersCount.hidden = n === 0; moreFiltersCount.textContent = n; }
    if (n > 0 && !toolbarEl.hasAttribute('data-facets-open')) setFacetsOpen(true);
  }
  if (moreFiltersBtn) {
    moreFiltersBtn.addEventListener('click', function () {
      setFacetsOpen(!toolbarEl.hasAttribute('data-facets-open'));
    });
  }

  // Filters held inside the sheet (the free-text search has its own field
  // and is excluded from the badge count).
  function sheetFilterCount() {
    return (activeWG !== 'all' ? 1 : 0) + (activeCountry !== 'all' ? 1 : 0)
      + (activeStsm ? 1 : 0)
      + activeMentorship.size + activeKeywords.size + activeRegions.size;
  }
  // The filter sheet is a native <dialog>. On mobile the Filters button opens
  // it with showModal(), which promotes the dialog to the browser top layer:
  // positioned against the viewport and immune to ancestor containing blocks
  // (the toolbar's backdrop-filter), to page scroll, and to the iOS soft-keyboard
  // viewport offset that previously stranded a position:fixed sheet mid-page.
  // The dialog also provides the focus trap, Escape-to-close and the ::backdrop
  // dim natively, so the old inert / move-to-body / scroll-lock machinery is
  // gone. On desktop the wrapper is display:contents and never opened modally,
  // so the controls render inline in the toolbar.
  function openFilterSheet() {
    if (!filterSet || typeof filterSet.showModal !== 'function' || filterSet.open) return;
    filterSet.showModal();
    if (filterToggleBtn) filterToggleBtn.setAttribute('aria-expanded', 'true');
  }
  function syncToggleClosed() {
    if (filterToggleBtn) { filterToggleBtn.setAttribute('aria-expanded', 'false'); filterToggleBtn.focus({ preventScroll: true }); }
  }
  function closeFilterSheet() {
    if (filterSet && filterSet.open) filterSet.close();
    syncToggleClosed();
  }
  // Escape dismisses the dialog natively, bypassing closeFilterSheet, so mirror
  // the toggle reset + focus restore on the dialog's own close event. The
  // explicit X / Apply / backdrop paths run syncToggleClosed through
  // closeFilterSheet directly, so they do not depend on the close event firing.
  if (filterSet) filterSet.addEventListener('close', syncToggleClosed);
  // A tap in the dimmed area above the sheet (the dialog's own box; the click
  // lands on the dialog element with coordinates above its rect) closes it. The
  // y-check avoids closing on the thin margins between the stacked controls.
  if (filterSet) filterSet.addEventListener('click', (e) => {
    if (e.target !== filterSet) return;
    if (e.clientY < filterSet.getBoundingClientRect().top) closeFilterSheet();
  });
  if (filterToggleBtn) filterToggleBtn.addEventListener('click', openFilterSheet);
  if (sheetCloseBtn) sheetCloseBtn.addEventListener('click', closeFilterSheet);
  if (sheetApplyBtn) sheetApplyBtn.addEventListener('click', closeFilterSheet);
  if (sheetResetBtn) sheetResetBtn.addEventListener('click', clearAllFilters);
  // Back to desktop while the sheet is open: close it so the filterset returns
  // to its inline layout in the toolbar.
  window.matchMedia('(min-width: 641px)').addEventListener('change', (e) => { if (e.matches) closeFilterSheet(); });
  // bfcache: never freeze the page with the modal open, or a back-forward
  // restore would show a scroll-locked page under a stranded open sheet.
  window.addEventListener('pagehide', () => {
    if (filterSet && filterSet.open) {
      filterSet.close();
      if (filterToggleBtn) filterToggleBtn.setAttribute('aria-expanded', 'false');
    }
  });

  // Map a theme slug back to its display name via the aggregate.
  function themeNameForSlug(slug) {
    const e = KEYWORD_AGGREGATE.find(x => keywordSlug(x.keyword) === slug);
    return e ? e.keyword : slug;
  }
  // Same for a region slug (activeRegions holds slugs, not display names).
  function regionNameForSlug(slug) {
    const e = REGION_AGGREGATE.find(x => keywordSlug(x.region) === slug);
    return e ? e.region : slug;
  }
  // The list of currently-active filters, each with a remover, for the
  // removable chip row shown under the toolbar on mobile.
  function activeFilterPills() {
    // Every remover that mutates hash-owned state rewrites the hash too, so
    // a removed pill never leaves a stale key in the shareable URL.
    const out = [];
    if (search.value.trim() !== '') {
      out.push({ label: '“' + search.value.trim() + '”', remove: () => { search.value = ''; writeHashKeywords(); render(); } });
    }
    if (activeWG !== 'all') {
      const chip = Array.from(filterChips).find(c => c.dataset.wg === activeWG);
      out.push({ label: chip ? chipLabel(chip) : ('WG' + activeWG), remove: () => {
        activeWG = 'all'; filterChips.forEach(o => o.setAttribute('aria-pressed', o.dataset.wg === 'all')); writeHashKeywords(); render();
      }});
    }
    if (activeCountry !== 'all') {
      const _cl = window.netsecCountry ? window.netsecCountry(activeCountry) : activeCountry;
      out.push({ label: _cl, remove: () => { activeCountry = 'all'; if (countrySelect) countrySelect.value = 'all'; syncCountryStrip(); writeHashKeywords(); render(); } });
    }
    activeKeywords.forEach(slug => {
      out.push({ label: window.netsecT(themeNameForSlug(slug)), remove: () => toggleKeywordFilter(slug) });
    });
    activeRegions.forEach(region => {
      out.push({ label: window.netsecT(regionNameForSlug(region)), remove: () => toggleRegionFilter(region) });
    });
    mentorshipChips.forEach(c => {
      const v = c.dataset.mentorship;
      if (!activeMentorship.has(v)) return;
      out.push({ label: c.textContent.trim(), remove: () => {
        activeMentorship.delete(v); c.setAttribute('aria-pressed', 'false'); writeHashKeywords(); render();
      }});
    });
    // STSM hosting is its own chip + boolean (not in mentorshipChips), so it
    // needs its own removable pill to stay consistent with every other facet.
    if (activeStsm && stsmChip) {
      out.push({ label: stsmChip.textContent.trim(), remove: () => {
        activeStsm = false; syncStsmChip(); writeHashKeywords(); render();
      }});
    }
    return out;
  }
  const XMARK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
  // Index of the active-filter chip whose remover was just tapped, so focus
  // can be re-homed after the row rebuilds instead of dropping to <body>.
  let _refocusActiveFilterIdx = -1;
  function renderActiveFilters() {
    if (!activeFiltersEl) return;
    const pills = activeFilterPills();
    activeFiltersEl.textContent = '';
    activeFiltersEl.hidden = pills.length === 0;
    pills.forEach((p, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'members-active-filter';
      const span = document.createElement('span');
      span.textContent = p.label;
      b.appendChild(span);
      b.insertAdjacentHTML('beforeend', XMARK);
      b.setAttribute('aria-label', window.netsecT('Remove filter') + ': ' + p.label);
      b.addEventListener('click', () => { _refocusActiveFilterIdx = i; p.remove(); });
      activeFiltersEl.appendChild(b);
    });
    // Keyboard / VoiceOver: after a removal the tapped button is gone, so move
    // focus to the chip that took its place (or the last one), and to the
    // Filters button when the row is now empty, rather than losing focus.
    if (_refocusActiveFilterIdx >= 0) {
      const btns = activeFiltersEl.querySelectorAll('.members-active-filter');
      const tgt = btns.length ? btns[Math.min(_refocusActiveFilterIdx, btns.length - 1)] : filterToggleBtn;
      if (tgt) tgt.focus({ preventScroll: true });
      _refocusActiveFilterIdx = -1;
    }
  }

  /* Pick which face of #members-empty to show (#1781).

     The card carried one message, written when the directory had no
     submissions at all, and a zero-result filter reused it. Filtering to
     WG3 plus a country with no WG3 member told the visitor that a directory
     of nearly two hundred people was empty. The no-match face names the
     filters that produced the zero and lets each one be removed on the
     spot, reusing the same pill removers as the mobile filter row, so
     recovery does not mean scrolling back up to the result bar. */
  function renderEmptyState(shown) {
    const noData = empty.querySelector('[data-empty-nodata]');
    const noMatch = empty.querySelector('[data-empty-nomatch]');
    if (!noData || !noMatch) return;
    const filtered = anyFilterActive();
    // Reconciled on every render, including the ones where the card stays
    // hidden. Leaving the faces as a previous zero-result render left them
    // would show the no-match message, with an empty pill row, to a visitor
    // who later hit a genuine no-data zero.
    noData.hidden = filtered;
    noMatch.hidden = !filtered;
    if (!shown || !filtered) return;
    const wrap = noMatch.querySelector('[data-empty-pills]');
    if (!wrap) return;
    wrap.textContent = '';
    activeFilterPills().forEach(pill => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'members-active-filter';
      const span = document.createElement('span');
      span.textContent = pill.label;
      b.appendChild(span);
      b.insertAdjacentHTML('beforeend', XMARK);
      b.setAttribute('aria-label', window.netsecT('Remove filter') + ': ' + pill.label);
      b.addEventListener('click', pill.remove);
      wrap.appendChild(b);
    });
  }
  const emptyClearBtn = empty && empty.querySelector('[data-empty-clear]');
  if (emptyClearBtn) emptyClearBtn.addEventListener('click', () => clearAllFilters());

  // Populate the country dropdown from the loaded MEMBERS. Builds an
  // alphabetised, deduplicated list of every country that has at least
  // one member; "All countries" is preserved as the first option.
  function populateCountryFilter() {
    if (!countrySelect) return;
    const countries = Array.from(new Set(
      MEMBERS.map(m => m.country).filter(Boolean)
    )).sort((a, b) => a.localeCompare(b));
    // Wipe everything except the first option.
    while (countrySelect.options.length > 1) countrySelect.remove(1);
    countries.forEach(c => {
      const opt = document.createElement('option');
      opt.value = c; opt.textContent = c;
      countrySelect.appendChild(opt);
    });
  }

  // Reveal the mentorship filter only when the data carries at least
  // one mentorship facet, and hide each side's chip individually when
  // no member is on that side. Mirrors the keyword filter's data-
  // driven reveal: the dimension stays invisible until the Form
  // question is live and members opt in.
  function setupMentorshipFilter() {
    const root = document.getElementById('members-mentorship-filter');
    if (!root) return;
    const hasMentor = MEMBERS.some(m => (m.mentorship || []).includes('mentor'));
    const hasMentee = MEMBERS.some(m => (m.mentorship || []).includes('mentee'));
    if (!hasMentor && !hasMentee) {
      root.hidden = true;
      return;
    }
    root.hidden = false;
    mentorshipChips.forEach(chip => {
      if (chip.dataset.mentorship === 'mentor') chip.hidden = !hasMentor;
      if (chip.dataset.mentorship === 'mentee') chip.hidden = !hasMentee;
    });
  }

  // STSM-hosting filter (#760): reveal the chip only once at least one
  // member can host, so the row stays invisible while the Form question
  // is still gathering answers. Same data-driven posture as mentorship.
  function setupStsmFilter() {
    const root = document.getElementById('members-stsm-filter');
    if (!root) return;
    // Neutralising a deep link that set the filter with no hosts behind it is
    // dropUnbackedFacets()'s job, on every hash parse rather than only at init.
    root.hidden = !MEMBERS.some(m => m.stsm_hosting === 'yes' || m.stsm_hosting === 'ask');
  }
  function syncStsmChip() {
    if (stsmChip) stsmChip.setAttribute('aria-pressed', activeStsm ? 'true' : 'false');
  }

  // Mentorship matching view (#763). The facet shipped as data plumbing;
  // this connects the two sides. When a mentorship chip is active, a panel
  // above the grid splits the matching members into "Offering" and
  // "Seeking", carries the how-to-approach guidance, and (when only one
  // side is active) offers a one-click jump to the opposite side. The grid
  // below still shows the filtered members.
  function syncMentorshipChips() {
    mentorshipChips.forEach(c => {
      c.setAttribute('aria-pressed', activeMentorship.has(c.dataset.mentorship) ? 'true' : 'false');
    });
  }
  // How many of a member's themes are in the currently-selected set. Drives
  // the panel's best-match-first ordering so the closest fits sit at the top
  // of a long column. Zero when no theme filter is active (every member ties).
  function mentorshipThemeOverlap(m) {
    if (activeKeywords.size === 0) return 0;
    return (m.themes || []).map(keywordSlug).filter(s => activeKeywords.has(s)).length;
  }
  function mentorshipRegionOverlap(m) {
    if (activeRegions.size === 0) return 0;
    return (m.regions || []).map(keywordSlug).filter(s => activeRegions.has(s)).length;
  }
  // Behind-the-scenes seniority signal (0 doctoral … 3 senior), inferred from
  // the academic position (and the name honorific as a fallback). It is never
  // shown: a reader judges seniority from the visible job title themselves. It
  // only nudges the order of mentors so that, among equally on-topic people, a
  // more established mentor surfaces first without burying near-peer mentors.
  function careerStage(m) {
    const name = m.name || '';
    const p = (m.position || '').toLowerCase();
    // Post-doc first, so "post-doctoral" is never misread as doctoral.
    if (/postdoc|post-?doctoral/.test(p)) return 1;
    if ((/\bprofessor\b/.test(p) && !/\b(assistant|associate)\b/.test(p))
        || /\b(director|head|dean|principal investigator)\b/.test(p)
        || (/\bprof\.?\b/i.test(name) && !/\b(assistant|associate)\b/.test(p))) return 3;
    if (/\bassociate professor\b|\breader\b|\bsenior (lecturer|researcher|research fellow|fellow|analyst)\b|\bteam lead\b|\bprincipal\b/.test(p)) return 2;
    if (/\bphd\b|\bdphil\b|doctoral (candidate|student|researcher|fellow)|\bdoctoral\b|doctorand|pre-?doctoral|\bcandidate\b|\bdoctoral student\b/.test(p)) return 0;
    if (/\bassistant professor\b|\blecturer\b|research fellow|research associate|\bresearcher\b|\banalyst\b/.test(p)) return 1;
    if (/\bdr\.?\b/i.test(name)) return 1;  // a doctorate implies at least early-career
    return 1;                               // unknown: neutral, so it never dominates
  }
  // Relevance of a member to the active theme + region filters. Theme overlap
  // dominates (weight 3), region overlap is secondary (1), and seniority is a
  // gentle tiebreak for the Offering side only (≤1.5, so it never outweighs a
  // single shared theme). Applied only when an area filter is on.
  function mentorshipMatchScore(m, tag, areasActive) {
    let s = mentorshipThemeOverlap(m) * 3 + mentorshipRegionOverlap(m);
    // Default (no stage given): among equally on-topic mentors, lean slightly
    // toward more established ones. Skipped once the viewer names their own
    // stage, where the near-peer nudge below governs instead.
    if (areasActive && tag === 'mentor' && viewerStage == null) s += careerStage(m) * 0.5;
    // Near-peer first. Academic-mentoring research finds the most useful mentor
    // is usually one or two career stages ahead (a postdoc for a PhD student, an
    // associate prof for a postdoc): relatable, recently in your shoes, and more
    // approachable than the most senior person available. So we lean toward a
    // 1–2 step gap in the mentoring direction, give a same-stage peer a smaller
    // nudge, and stop rewarding distance beyond that (a doctoral student is not
    // steered to a full professor over a near-peer). Symmetric on the mentee
    // side. Gentle: capped at 1.0, below a single shared theme (weight 3).
    if (viewerStage != null && (tag === 'mentor' || tag === 'mentee')) {
      const gap = tag === 'mentor' ? careerStage(m) - viewerStage
                                   : viewerStage - careerStage(m);
      s += gap <= 0 ? (gap === 0 ? 0.5 : 0)
         : gap <= 2 ? 1.0
         : 0.6;
    }
    return s;
  }
  // Members of one mentorship side, drawn from a pre-scoped pool and ordered
  // best-match first, then leadership, then name (#869). The pool already
  // honours the active facets, so the panel agrees with the grid.
  function mentorshipMembers(tag, pool) {
    const areasActive = activeKeywords.size > 0 || activeRegions.size > 0;
    return (pool || MEMBERS).filter(m => (m.mentorship || []).includes(tag))
      .sort((a, b) =>
        mentorshipMatchScore(b, tag, areasActive) - mentorshipMatchScore(a, tag, areasActive)
        || leadershipOrder(a).localeCompare(leadershipOrder(b))
        || (a.name || '').localeCompare(b.name || ''));
  }
  // Each active theme + region filter as {value, label}. The label is the
  // localised display name and the value carries the wizard popover's own
  // `theme:<slug>` / `region:<slug>` form, so a caller can hand it straight
  // back to onAreaPick. Read from the aggregates (which carry every theme /
  // region) rather than the chip DOM, so an active-but-collapsed chip still
  // shows. Themes lead, regions follow.
  function activeAreaEntries() {
    const out = [];
    if (activeKeywords.size) {
      const map = {};
      KEYWORD_AGGREGATE.forEach(e => { map[keywordSlug(e.keyword)] = window.netsecT(e.keyword); });
      activeKeywords.forEach(s => { if (map[s]) out.push({ value: 'theme:' + s, label: map[s] }); });
    }
    if (activeRegions.size) {
      const map = {};
      REGION_AGGREGATE.forEach(e => { map[keywordSlug(e.region)] = window.netsecT(e.region); });
      activeRegions.forEach(s => { if (map[s]) out.push({ value: 'region:' + s, label: map[s] }); });
    }
    return out;
  }
  // ─────────── Mentorship panel: wizard + grid faces ───────────
  //
  // The panel has two faces over one shared state (#dir-cine retired here in
  // favour of the wizard). The three sentence tokens map onto state the panel
  // already owns: stage → viewerStage, direction → the activeMentorship Set,
  // area → activeKeywords / activeRegions. So a token selection is a normal
  // filter change: it writes the URL hash, re-ranks, and the grid agrees.

  // Career-stage labels for the panel, indexed by the 0..3 stage number.
  const MENTORSHIP_STAGE_LABELS = ['Doctoral', 'Early-career', 'Mid-career', 'Senior'];
  // Fuller stage phrases the wizard sentence reads inline ("I am a doctoral
  // researcher …"). Separate from the terse labels above so each language can
  // phrase the sentence naturally.
  const MENTORSHIP_STAGE_SENTENCE = ['a doctoral researcher', 'an early-career researcher', 'a mid-career researcher', 'a senior researcher'];
  // Grid "browse all" list cap before the "Show all N" expander appears.
  const MENTORSHIP_GRID_CAP = 6;

  // Small HTML-escape for the one place we build innerHTML (the why-line, where
  // area names are wrapped in <strong>). Data-sourced strings pass through here.
  function mentorshipEsc(s) {
    const d = document.createElement('div');
    d.textContent = String(s == null ? '' : s);
    return d.innerHTML;
  }

  // Persisted face choice, same storage shape as the directory density toggle.
  function savedMentorshipView() {
    if (mentorshipView === 'wizard' || mentorshipView === 'grid') return mentorshipView;
    try {
      const s = localStorage.getItem('netsec-mentorship-view');
      mentorshipView = (s === 'grid') ? 'grid' : 'wizard';
    } catch (e) { mentorshipView = 'wizard'; }
    return mentorshipView;
  }
  function switchMentorshipView(v) {
    mentorshipView = (v === 'grid') ? 'grid' : 'wizard';
    try { localStorage.setItem('netsec-mentorship-view', mentorshipView); } catch (e) {}
    renderMentorshipPanel();
  }

  // The wizard shows a single direction; prefer 'mentor' when both are set.
  function mentorshipDirection() {
    return activeMentorship.has('mentor') ? 'mentor' : 'mentee';
  }
  function careerStageLabel(stage) {
    return window.netsecT(MENTORSHIP_STAGE_LABELS[stage] || 'Any');
  }

  // Avatar node (photo or initials), the treatment the person link already uses.
  function mentorshipAvatar(m, cls) {
    const av = document.createElement('span');
    av.className = cls || 'mentorship-card-avatar';
    if (m.photo) {
      const img = document.createElement('img');
      img.src = m.photo; img.alt = ''; img.loading = 'lazy';
      av.appendChild(img);
    } else {
      av.classList.add('is-fallback');
      av.textContent = initials(m.name);
    }
    return av;
  }

  // Translated names of the research areas a member shares with the active
  // theme + region filters. Empty when no area filter is on.
  function mentorshipSharedAreas(m) {
    if (activeKeywords.size === 0 && activeRegions.size === 0) return [];
    const out = [];
    (m.themes || []).forEach(t => { if (activeKeywords.has(keywordSlug(t))) out.push(window.netsecT(t)); });
    (m.regions || []).forEach(r => { if (activeRegions.has(keywordSlug(r))) out.push(window.netsecT(r)); });
    return out;
  }

  // Career-stage gap from the viewer to a member in the mentoring direction.
  // Positive = the member is more advanced (a mentor ahead of you, or a mentee
  // you are ahead of). null when the viewer has not named a stage.
  function mentorshipGap(m, tag) {
    if (viewerStage == null) return null;
    return tag === 'mentor' ? careerStage(m) - viewerStage : viewerStage - careerStage(m);
  }

  // Prose "why this person" line for a wizard card. Names the shared areas (or
  // the member's own top areas when no filter is on) and, when a stage is set,
  // the career-stage relationship the ordering is built around.
  function mentorshipWhyLine(m, tag) {
    const shared = mentorshipSharedAreas(m);
    const names = (shared.length ? shared : (m.themes || []).map(t => window.netsecT(t))).slice(0, 2);
    const areasHtml = names.length >= 2
      ? window.netsecT('{first} and {second}')
          .replace('{first}', '<strong>' + mentorshipEsc(names[0]) + '</strong>')
          .replace('{second}', '<strong>' + mentorshipEsc(names[1]) + '</strong>')
      : '<strong>' + mentorshipEsc(names[0] || '') + '</strong>';
    const gap = mentorshipGap(m, tag);
    let tmpl;
    if (gap == null) tmpl = 'Works on {areas}.';
    else if (gap <= 0) tmpl = 'Works on {areas} and is a near peer, recently in your shoes.';
    else if (tag === 'mentor') tmpl = gap === 1
      ? 'Works on {areas} and is one step ahead of you, the gap the mentoring literature favours.'
      : 'Works on {areas} and sits a couple of steps ahead of you.';
    else tmpl = 'Works on {areas} and is earlier in their career, someone you could support.';
    const p = document.createElement('p');
    p.className = 'mentorship-card-why';
    p.innerHTML = window.netsecT(tmpl).replace('{areas}', areasHtml);
    return p;
  }

  // Identity block (avatar + name + affiliation), shared by both faces.
  function mentorshipIdCard(m) {
    const id = document.createElement('div');
    id.className = 'mentorship-card-id';
    id.appendChild(mentorshipAvatar(m, 'mentorship-card-avatar'));
    const meta = document.createElement('div');
    meta.className = 'mentorship-card-meta';
    const nm = document.createElement('div');
    nm.className = 'mentorship-card-name';
    nm.textContent = m.name || '';
    meta.appendChild(nm);
    if (m.affiliation) {
      const a = document.createElement('div');
      a.className = 'mentorship-card-aff';
      a.textContent = m.affiliation;
      meta.appendChild(a);
    }
    id.appendChild(meta);
    return id;
  }

  // Open the member's card (compact → preview panel, detailed → scroll to it)
  // without clobbering the filter hash, the same behaviour the person link had.
  function mentorshipOpenMember(m) {
    const card = grid.querySelector('.member-card[data-slug="' + m.id + '"]');
    if (!card) return;
    if (grid.classList.contains('is-compact')) openPanel(card);
    else card.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  // Intro-by-email + profile actions, shared by both faces.
  function mentorshipCardActions(m, tag) {
    const row = document.createElement('div');
    row.className = 'mentorship-card-actions';
    if (m.email) {
      const intro = document.createElement('a');
      intro.className = 'mentorship-card-intro';
      intro.href = introMailto(m, tag, mentorshipSharedAreas(m));
      intro.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>';
      intro.appendChild(document.createTextNode(window.netsecT('Introduce yourself')));
      intro.setAttribute('aria-label', window.netsecT('Introduce yourself') + ' — ' + (m.name || ''));
      row.appendChild(intro);
    }
    const prof = document.createElement('a');
    prof.className = 'mentorship-card-profile';
    prof.href = '#' + m.id;
    prof.textContent = window.netsecT('Profile');
    prof.setAttribute('aria-label', window.netsecT('View profile') + ' — ' + (m.name || ''));
    prof.addEventListener('click', (e) => { e.preventDefault(); mentorshipOpenMember(m); });
    row.appendChild(prof);
    return row;
  }

  // ── Token popover (stage / direction / area) ──
  // A small listbox anchored under a sentence token. One is open at a time.
  let _mentorshipPop = null;
  // Token kind to re-focus after a state change rebuilds the sentence, so a
  // keyboard user is not dropped to <body> when the panel re-renders.
  let _mentorshipRefocusToken = null;
  function closeMentorshipPopover() {
    if (!_mentorshipPop) return;
    const p = _mentorshipPop;
    document.removeEventListener('click', p.onDocClick, true);
    document.removeEventListener('keydown', p.onKey, true);
    window.removeEventListener('resize', p.onDismiss, true);
    window.removeEventListener('scroll', p.onDismiss, true);
    p.pop.remove();
    if (p.anchor) p.anchor.setAttribute('aria-expanded', 'false');
    _mentorshipPop = null;
  }
  function openMentorshipPopover(anchor, options, onPick, name) {
    closeMentorshipPopover();
    const pop = document.createElement('div');
    pop.className = 'mentorship-pop';
    pop.setAttribute('role', 'listbox');
    // A listbox with no accessible name announces as a bare "list"; name it
    // after the token it fills ("Research area", "Career stage"). Every
    // token picks one value at a time, so the listbox stays single-select.
    if (name) pop.setAttribute('aria-label', name);
    options.forEach(opt => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'mentorship-pop-opt' + (opt.active ? ' is-active' : '');
      b.setAttribute('role', 'option');
      b.setAttribute('aria-selected', opt.active ? 'true' : 'false');
      b.textContent = opt.label;
      b.addEventListener('click', () => { closeMentorshipPopover(); onPick(opt.value); });
      pop.appendChild(b);
    });
    document.body.appendChild(pop);
    const r = anchor.getBoundingClientRect();
    pop.style.position = 'fixed';
    pop.style.top = Math.round(r.bottom + 6) + 'px';
    pop.style.left = Math.round(r.left) + 'px';
    pop.style.minWidth = Math.round(r.width) + 'px';
    const pr = pop.getBoundingClientRect();
    if (pr.right > window.innerWidth - 8) pop.style.left = Math.max(8, window.innerWidth - 8 - pr.width) + 'px';
    if (pr.bottom > window.innerHeight - 8) pop.style.top = Math.max(8, Math.round(r.top - 6 - pr.height)) + 'px';
    anchor.setAttribute('aria-expanded', 'true');
    // Ignore the interaction that opened the popover: the opening click still
    // propagates, and focusing the first option can nudge a scroll, either of
    // which would otherwise dismiss on the same tick.
    const readyAt = Date.now() + 150;
    const onDocClick = (e) => { if (Date.now() < readyAt) return; if (!pop.contains(e.target) && e.target !== anchor) closeMentorshipPopover(); };
    const onKey = (e) => {
      if (e.key === 'Escape') { closeMentorshipPopover(); anchor.focus(); return; }
      // Tab would otherwise move focus out of the body-appended popover and
      // leave it stranded open with the token still marked expanded. Close
      // and re-home focus first; the default Tab then advances from the
      // token to its natural neighbour.
      if (e.key === 'Tab') { closeMentorshipPopover(); anchor.focus(); return; }
      const opts = Array.prototype.slice.call(pop.querySelectorAll('.mentorship-pop-opt'));
      const idx = opts.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); (opts[idx + 1] || opts[0]).focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); (opts[idx - 1] || opts[opts.length - 1]).focus(); }
      else if (e.key === 'Home') { e.preventDefault(); if (opts[0]) opts[0].focus(); }
      else if (e.key === 'End') { e.preventDefault(); if (opts.length) opts[opts.length - 1].focus(); }
    };
    // Dismiss on a page/anchor scroll (the popover is position:fixed, pinned to
    // the token, so a page scroll strands it) or a resize. But the listener is
    // capturing on window, so it also catches the popover's OWN option-list
    // scroll: ignore that, otherwise scrolling the theme list snaps it shut and
    // the lower options can never be reached.
    const onDismiss = (e) => {
      if (Date.now() < readyAt) return;
      if (e && e.type === 'scroll' && e.target
          && (e.target === pop || (e.target.nodeType === 1 && pop.contains(e.target)))) return;
      closeMentorshipPopover();
    };
    document.addEventListener('click', onDocClick, true);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', onDismiss, true);
    window.addEventListener('scroll', onDismiss, true);
    _mentorshipPop = { pop, anchor, onDocClick, onKey, onDismiss };
    const first = pop.querySelector('.mentorship-pop-opt.is-active') || pop.querySelector('.mentorship-pop-opt');
    if (first) first.focus({ preventScroll: true });
  }
  // A sentence token button that toggles its popover on click.
  function mentorshipToken(kind, label, isPlaceholder, buildOptions, onPick, name) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mentorship-token' + (isPlaceholder ? ' is-add' : '');
    btn.dataset.tokenKind = kind;
    btn.setAttribute('aria-haspopup', 'listbox');
    btn.setAttribute('aria-expanded', 'false');
    // A filled token's visible text is only its value ("Security and
    // defence"), so a screen reader hears the value with no hint of what the
    // control chooses. Prefix the control's name, keeping the visible text
    // inside the accessible name (WCAG 2.5.3). Placeholder tokens already
    // read as instructions ("choose a research area") and stay as-is.
    if (!isPlaceholder && name) {
      // French typography sets a space before the colon.
      const sep = (document.documentElement.lang || 'en').toLowerCase().startsWith('fr') ? ' : ' : ': ';
      btn.setAttribute('aria-label', name + sep + label);
    }
    const lbl = document.createElement('span');
    lbl.className = 'mentorship-token-label';
    lbl.textContent = label;
    btn.appendChild(lbl);
    if (!isPlaceholder) {
      const caret = document.createElement('span');
      caret.className = 'mentorship-token-caret';
      caret.setAttribute('aria-hidden', 'true');
      caret.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><polyline points="6 9 12 15 18 9"/></svg>';
      btn.appendChild(caret);
    }
    btn.addEventListener('click', () => {
      if (_mentorshipPop && _mentorshipPop.anchor === btn) { closeMentorshipPopover(); return; }
      openMentorshipPopover(btn, buildOptions(), onPick, name);
    });
    return btn;
  }
  // A plain-text connective ("I am", "looking for", "in") between tokens. On
  // mobile these read as small block labels above each full-width token.
  function mentorshipLead(text) {
    const s = document.createElement('span');
    s.className = 'mentorship-lead';
    s.textContent = text;
    return s;
  }

  // Apply a wizard state change: mirror it into the toolbar controls + hash,
  // then re-render everything, and mark the changed token to re-focus.
  function mentorshipApplyChange(refocusKind) {
    _mentorshipRefocusToken = refocusKind || null;
    writeHashKeywords();
    renderKeywordFilter();
    renderRegionFilter();
    syncMentorshipChips();
    render();
  }

  // ── Wizard face ──
  function renderMentorshipWizard(panel, ctx) {
    const dir = ctx.dir;
    const guide = document.createElement('p');
    guide.className = 'mentorship-guide';
    guide.textContent = window.netsecT('Mentoring in the network is informal: introduce yourself directly and say what you are looking for. Nothing you choose here is stored.');
    panel.appendChild(guide);

    // The sentence. Each token opens a popover; selecting mutates shared state.
    const sentence = document.createElement('p');
    sentence.className = 'mentorship-sentence';

    sentence.appendChild(mentorshipLead(window.netsecT('I am')));
    const stageToken = mentorshipToken(
      'stage',
      viewerStage == null ? window.netsecT('choose your stage') : window.netsecT(MENTORSHIP_STAGE_SENTENCE[viewerStage]),
      viewerStage == null,
      () => [['', 'Any'], ['0', MENTORSHIP_STAGE_SENTENCE[0]], ['1', MENTORSHIP_STAGE_SENTENCE[1]], ['2', MENTORSHIP_STAGE_SENTENCE[2]], ['3', MENTORSHIP_STAGE_SENTENCE[3]]]
        .map(([value, label]) => ({ value, label: window.netsecT(label), active: (value === '' ? viewerStage == null : String(viewerStage) === value) })),
      (value) => {
        viewerStage = value === '' ? null : parseInt(value, 10);
        _mentorshipRefocusToken = 'stage';
        renderMentorshipPanel();  // stage is panel-only ordering, no hash / grid change
      },
      window.netsecT('Career stage')
    );
    sentence.appendChild(stageToken);

    sentence.appendChild(mentorshipLead(window.netsecT('looking for')));
    const dirToken = mentorshipToken(
      'dir',
      dir === 'mentor' ? window.netsecT('a mentor') : window.netsecT('a mentee'),
      false,
      () => [['mentor', 'a mentor'], ['mentee', 'a mentee']]
        .map(([value, label]) => ({ value, label: window.netsecT(label), active: dir === value })),
      (value) => {
        activeMentorship.clear();
        activeMentorship.add(value);
        mentorshipApplyChange('dir');
      },
      window.netsecT('Looking for')
    );
    sentence.appendChild(dirToken);

    sentence.appendChild(mentorshipLead(window.netsecT('in')));
    const areaOptions = () => {
      const opts = [];
      KEYWORD_AGGREGATE.forEach(e => {
        const slug = keywordSlug(e.keyword);
        opts.push({ value: 'theme:' + slug, label: window.netsecT(e.keyword), active: activeKeywords.has(slug) });
      });
      REGION_AGGREGATE.forEach(e => {
        const slug = keywordSlug(e.region);
        opts.push({ value: 'region:' + slug, label: window.netsecT(e.region), active: activeRegions.has(slug) });
      });
      return opts;
    };
    const onAreaPick = (value) => {
      // One area at a time (radio semantics): picking an area replaces
      // whatever was selected, so switching theme is a single click rather
      // than deselect-then-select. Picking the sole active area again
      // clears it back to "any area". The directory's own theme filter
      // chips outside this panel keep their multi-select behaviour.
      const [kind, slug] = value.split(':');
      const set = kind === 'region' ? activeRegions : activeKeywords;
      const wasSole = set.has(slug) && (activeKeywords.size + activeRegions.size) === 1;
      activeKeywords.clear();
      activeRegions.clear();
      if (!wasSole) set.add(slug);
      mentorshipApplyChange('area');
    };
    // The wizard holds one area at a time, so there is no "+ add an area"
    // token. Still render one token per active area rather than only the
    // first: the main theme chips (multi-select) can put several areas in
    // the hash, and every area that is filtering the matches has to stay
    // visible and removable here (#1376). Picking from any token collapses
    // the selection to the picked area.
    const areas = activeAreaEntries();
    if (areas.length === 0) {
      sentence.appendChild(mentorshipToken('area', window.netsecT('choose a research area'), true, areaOptions, onAreaPick, window.netsecT('Research area')));
    } else {
      areas.forEach(a => {
        sentence.appendChild(mentorshipToken('area', a.label, false, areaOptions, onAreaPick, window.netsecT('Research area')));
      });
    }
    panel.appendChild(sentence);

    const note = document.createElement('p');
    note.className = 'mentorship-sentence-note';
    note.textContent = window.netsecT('Matches update as you choose. Your stage and areas stay on this page only.');
    panel.appendChild(note);

    // Ranked results.
    const rh = document.createElement('div');
    rh.className = 'mentorship-results-head';
    const rht = document.createElement('h3');
    rht.textContent = window.netsecT('Your closest matches');
    rh.appendChild(rht);
    const rhs = document.createElement('span');
    rhs.textContent = dir === 'mentor'
      ? window.netsecT('shared research areas first, then a mentor one or two steps ahead of you')
      : window.netsecT('shared research areas first, then someone a step or two earlier in their career');
    rh.appendChild(rhs);
    panel.appendChild(rh);

    const people = mentorshipMembers(dir, ctx.scopedPool).slice(0, 3);
    const matches = document.createElement('div');
    matches.className = 'mentorship-matches';
    if (people.length) {
      const RANKS = ['Best match', 'No. 2', 'No. 3'];
      people.forEach((m, i) => {
        const art = document.createElement('article');
        art.className = 'mentorship-match' + (i === 0 ? ' is-top' : '');
        const rank = document.createElement('span');
        rank.className = 'mentorship-rank' + (i === 0 ? '' : ' is-quiet');
        rank.textContent = window.netsecT(RANKS[i]);
        art.appendChild(rank);
        art.appendChild(mentorshipIdCard(m));
        art.appendChild(mentorshipWhyLine(m, dir));
        art.appendChild(mentorshipCardActions(m, dir));
        matches.appendChild(art);
      });
    } else {
      const none = document.createElement('p');
      none.className = 'mentorship-none';
      none.textContent = ctx.areasActive
        ? window.netsecT('No one in your selected research areas yet.')
        : window.netsecT('No one here yet.');
      matches.appendChild(none);
    }
    panel.appendChild(matches);

    // Footer: browse-all entry + reciprocity nudge.
    const dirCount = ctx.scopedPool.filter(m => (m.mentorship || []).includes(dir)).length;
    const other = dir === 'mentor' ? 'mentee' : 'mentor';
    const otherCount = ctx.scopedPool.filter(m => (m.mentorship || []).includes(other)).length;
    const after = document.createElement('p');
    after.className = 'mentorship-after';
    const seeAll = document.createElement('a');
    seeAll.href = '#';
    seeAll.className = 'mentorship-see-all';
    seeAll.textContent = (dir === 'mentor'
      ? window.netsecT('See all {n} offering mentorship')
      : window.netsecT('See all {n} seeking mentorship')).replace('{n}', dirCount);
    seeAll.addEventListener('click', (e) => { e.preventDefault(); switchMentorshipView('grid'); });
    after.appendChild(seeAll);
    if (otherCount > 0) {
      const sep = document.createElement('span');
      sep.className = 'mentorship-after-sep';
      sep.textContent = '·';
      after.appendChild(sep);
      const recip = document.createElement('a');
      recip.href = '#';
      recip.className = 'mentorship-reciprocity';
      recip.textContent = (dir === 'mentor'
        ? window.netsecT('{n} people are seeking mentorship in your area, could you mentor one of them?')
        : window.netsecT('{n} people are offering mentorship in your area, could one of them help you?')).replace('{n}', otherCount);
      recip.addEventListener('click', (e) => {
        e.preventDefault();
        activeMentorship.clear();
        activeMentorship.add(other);
        mentorshipApplyChange('dir');
      });
      after.appendChild(recip);
    }
    panel.appendChild(after);

    // Re-home focus after a token-driven re-render.
    if (_mentorshipRefocusToken) {
      const k = _mentorshipRefocusToken;
      _mentorshipRefocusToken = null;
      const t = sentence.querySelector('[data-token-kind="' + k + '"]');
      if (t) t.focus();
    }
  }

  // ── Grid "browse all" face ──
  // A career-stage chip for a grid card: on the offering side the gap to the
  // viewer (the ordering signal made visible), on the seeking side the member's
  // own stage. Null when the viewer has not named a stage (offering side).
  function mentorshipStageChip(m, tag) {
    const chip = document.createElement('span');
    chip.className = 'mentorship-why-chip is-stage';
    if (tag === 'mentor') {
      if (viewerStage == null) return null;
      const gap = careerStage(m) - viewerStage;
      chip.textContent = gap <= 0 ? window.netsecT('Near peer')
        : gap === 1 ? window.netsecT('1 step ahead')
        : gap === 2 ? window.netsecT('2 steps ahead')
        : window.netsecT('{n} steps ahead').replace('{n}', gap);
    } else {
      chip.textContent = careerStageLabel(careerStage(m));
    }
    return chip;
  }

  // Why-chips for a grid card: the shared research areas (or the member's own
  // top areas when no area filter is on), then the stage chip.
  function mentorshipWhyChips(m, tag) {
    const wrap = document.createElement('div');
    wrap.className = 'mentorship-card-why-chips';
    const shared = mentorshipSharedAreas(m);
    const names = (shared.length ? shared : (m.themes || []).map(t => window.netsecT(t))).slice(0, 2);
    names.forEach(n => {
      const s = document.createElement('span');
      s.className = 'mentorship-why-chip';
      s.textContent = n;
      wrap.appendChild(s);
    });
    const stage = mentorshipStageChip(m, tag);
    if (stage) wrap.appendChild(stage);
    return wrap;
  }

  // One grid card: identity (name links to the member), why-chips, actions.
  // data-slug + data-themes drive the hover pairing ring (no canvas).
  function mentorshipGridCard(m, tag) {
    const art = document.createElement('article');
    art.className = 'mentorship-card';
    if (m.id) art.dataset.slug = m.id;
    art.dataset.themes = (m.themes || []).map(keywordSlug).join(' ');
    const id = document.createElement('div');
    id.className = 'mentorship-card-id';
    id.appendChild(mentorshipAvatar(m, 'mentorship-card-avatar'));
    const meta = document.createElement('div');
    meta.className = 'mentorship-card-meta';
    const nm = document.createElement('div');
    nm.className = 'mentorship-card-name';
    const link = document.createElement('a');
    link.href = '#' + m.id;
    link.textContent = m.name || '';
    link.addEventListener('click', (e) => { e.preventDefault(); mentorshipOpenMember(m); });
    nm.appendChild(link);
    meta.appendChild(nm);
    if (m.affiliation) {
      const a = document.createElement('div');
      a.className = 'mentorship-card-aff';
      a.textContent = m.affiliation;
      meta.appendChild(a);
    }
    id.appendChild(meta);
    art.appendChild(id);
    art.appendChild(mentorshipWhyChips(m, tag));
    art.appendChild(mentorshipCardActions(m, tag));
    return art;
  }

  // The actionable scope bar: theme chips (the top few plus any active one) and
  // an order-for-my-stage select, replacing the old whispered tip. Both write
  // the same shared state the toolbar filters own.
  function mentorshipScopeBar() {
    const bar = document.createElement('div');
    bar.className = 'mentorship-scope';
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', window.netsecT('Narrow the matches'));
    const label = document.createElement('span');
    label.className = 'mentorship-scope-label';
    label.textContent = window.netsecT('Show people in:');
    bar.appendChild(label);
    // Top themes by directory count, with any active-but-lower theme folded in
    // so a live filter always shows as a pressed chip.
    const seen = new Set();
    const chips = [];
    KEYWORD_AGGREGATE.forEach(e => { const s = keywordSlug(e.keyword); if (activeKeywords.has(s) && !seen.has(s)) { seen.add(s); chips.push(e); } });
    KEYWORD_AGGREGATE.forEach(e => { const s = keywordSlug(e.keyword); if (chips.length >= Math.max(4, activeKeywords.size) || seen.has(s)) return; seen.add(s); chips.push(e); });
    chips.forEach(e => {
      const slug = keywordSlug(e.keyword);
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'members-filter-chip';
      chip.setAttribute('aria-pressed', activeKeywords.has(slug) ? 'true' : 'false');
      chip.textContent = window.netsecT(e.keyword);
      chip.addEventListener('click', () => {
        // Same one-area-at-a-time rule as the sentence's area token: a chip
        // replaces the selection, and re-clicking the active chip clears it.
        const had = activeKeywords.has(slug);
        activeKeywords.clear();
        activeRegions.clear();
        if (!had) activeKeywords.add(slug);
        mentorshipApplyChange();
      });
      bar.appendChild(chip);
    });
    const more = document.createElement('a');
    more.href = '#';
    more.className = 'mentorship-scope-more';
    more.textContent = window.netsecT('All themes…');
    more.addEventListener('click', (e) => {
      e.preventDefault();
      if (keywordDetails) { keywordDetails.open = true; keywordDetails.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    });
    bar.appendChild(more);
    const spacer = document.createElement('span');
    spacer.className = 'mentorship-scope-spacer';
    bar.appendChild(spacer);
    const slabel = document.createElement('label');
    slabel.className = 'mentorship-scope-label';
    slabel.setAttribute('for', 'mentorship-scope-stage');
    slabel.textContent = window.netsecT('Order for my stage:');
    bar.appendChild(slabel);
    const sel = document.createElement('select');
    sel.id = 'mentorship-scope-stage';
    sel.className = 'mentorship-scope-select';
    [['', 'Any'], ['0', 'Doctoral'], ['1', 'Early-career'], ['2', 'Mid-career'], ['3', 'Senior']].forEach(([v, lbl]) => {
      const o = document.createElement('option');
      o.value = v;
      o.textContent = window.netsecT(lbl);
      if (v === '' ? viewerStage == null : String(viewerStage) === v) o.selected = true;
      sel.appendChild(o);
    });
    sel.addEventListener('change', () => {
      viewerStage = sel.value === '' ? null : parseInt(sel.value, 10);
      renderMentorshipPanel();  // panel-only ordering, no hash / grid change
    });
    bar.appendChild(sel);
    return bar;
  }

  // Hover / focus pairing: highlighting a card rings every card in the OTHER
  // side that shares a research theme (keyed off data-themes, no canvas). This
  // is the connection-line overlay's replacement.
  function wireMentorshipPairing(gridA, gridB) {
    if (!gridA || !gridB) return;
    const themesOf = (el) => (el.dataset.themes || '').split(' ').filter(Boolean);
    const clear = () => [gridA, gridB].forEach(g =>
      g.querySelectorAll('.mentorship-card.is-paired').forEach(c => c.classList.remove('is-paired')));
    const ring = (card, other) => {
      const mine = new Set(themesOf(card));
      if (mine.size === 0) return;
      other.querySelectorAll('.mentorship-card').forEach(c => {
        if (themesOf(c).some(t => mine.has(t))) c.classList.add('is-paired');
      });
    };
    [[gridA, gridB], [gridB, gridA]].forEach(([from, to]) => {
      from.querySelectorAll('.mentorship-card').forEach(card => {
        card.addEventListener('pointerenter', () => { clear(); ring(card, to); });
        card.addEventListener('focusin', () => { clear(); ring(card, to); });
        card.addEventListener('pointerleave', clear);
        card.addEventListener('focusout', clear);
      });
    });
  }

  function renderMentorshipGrid(panel, ctx) {
    const guide = document.createElement('p');
    guide.className = 'mentorship-guide';
    guide.textContent = window.netsecT('Mentoring in the network is informal: introduce yourself directly and say what you are looking for. Nothing you choose here is stored.');
    panel.appendChild(guide);

    panel.appendChild(mentorshipScopeBar());

    const grids = {};
    [['mentor', ctx.offerN], ['mentee', ctx.seekN]].forEach(([tag, count]) => {
      const isMentor = tag === 'mentor';
      const people = mentorshipMembers(tag, ctx.scopedPool);
      const h = document.createElement('h3');
      h.className = 'mentorship-colhead';
      h.textContent = (ctx.areasActive
        ? (isMentor ? window.netsecT('Offering mentorship in your area ({n})') : window.netsecT('Seeking mentorship in your area ({n})'))
        : (isMentor ? window.netsecT('Offering mentorship ({n})') : window.netsecT('Seeking mentorship ({n})'))
      ).replace('{n}', count);
      panel.appendChild(h);

      if (people.length === 0) {
        const none = document.createElement('p');
        none.className = 'mentorship-none';
        none.textContent = ctx.areasActive
          ? window.netsecT('No one in your selected research areas yet.')
          : window.netsecT('No one here yet.');
        panel.appendChild(none);
        return;
      }

      const order = document.createElement('p');
      order.className = 'mentorship-order';
      order.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><polyline points="6 13 12 19 18 13"/></svg>';
      order.appendChild(document.createTextNode(' ' + (isMentor
        ? window.netsecT('Most relevant first: shared research areas, then a mentor one or two steps ahead of you')
        : window.netsecT('Most relevant first: shared research areas, then someone a step or two earlier in their career'))));
      panel.appendChild(order);

      const grid = document.createElement('div');
      grid.className = 'mentorship-grid';
      const expanded = _mentorshipGridExpand[tag];
      people.forEach((m, i) => {
        const card = mentorshipGridCard(m, tag);
        if (!expanded && i >= MENTORSHIP_GRID_CAP) card.classList.add('is-hidden');
        grid.appendChild(card);
      });
      panel.appendChild(grid);
      grids[tag] = grid;

      if (people.length > MENTORSHIP_GRID_CAP && !expanded) {
        const wrap = document.createElement('p');
        wrap.className = 'mentorship-showall';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = (isMentor
          ? window.netsecT('Show all {n} offering mentorship')
          : window.netsecT('Show all {n} seeking mentorship')).replace('{n}', people.length);
        btn.addEventListener('click', () => { _mentorshipGridExpand[tag] = true; renderMentorshipPanel(); });
        wrap.appendChild(btn);
        panel.appendChild(wrap);
      }
    });

    wireMentorshipPairing(grids.mentor, grids.mentee);
  }

  function renderMentorshipPanel() {
    const panel = document.getElementById('members-mentorship-panel');
    if (!panel) return;
    if (activeMentorship.size === 0) { panel.hidden = true; panel.replaceChildren(); closeMentorshipPopover(); return; }
    closeMentorshipPopover();
    panel.replaceChildren();
    panel.hidden = false;

    const areasActive = activeKeywords.size > 0 || activeRegions.size > 0;
    const scopedPool = MEMBERS.filter(m => memberPassesFilters(m, _lastQuery, { skipMentorship: true }));
    const offerN = scopedPool.filter(m => (m.mentorship || []).includes('mentor')).length;
    const seekN = scopedPool.filter(m => (m.mentorship || []).includes('mentee')).length;
    const dir = mentorshipDirection();
    const ctx = { areasActive, scopedPool, offerN, seekN, dir };

    // Shared head: title + supply/demand balance.
    const head = document.createElement('div');
    head.className = 'mentorship-head';
    const h = document.createElement('h2');
    h.className = 'mentorship-panel-title';
    h.textContent = window.netsecT('Mentorship matching');
    head.appendChild(h);
    const balance = document.createElement('div');
    balance.className = 'mentorship-balance';
    const bOffer = document.createElement('span');
    bOffer.className = 'mentorship-stat';
    bOffer.textContent = window.netsecT('{n} offering').replace('{n}', offerN);
    const bSeek = document.createElement('span');
    bSeek.className = 'mentorship-stat';
    bSeek.textContent = window.netsecT('{n} seeking').replace('{n}', seekN);
    balance.appendChild(bOffer);
    balance.appendChild(bSeek);
    head.appendChild(balance);

    // Face toggle (Wizard | Browse all), mirroring the directory density
    // toggle. Persists in localStorage('netsec-mentorship-view').
    const view = savedMentorshipView();
    const toggle = document.createElement('div');
    toggle.className = 'mentorship-view-toggle';
    toggle.setAttribute('role', 'group');
    toggle.setAttribute('aria-label', window.netsecT('Mentorship view'));
    [['wizard', 'Guided'], ['grid', 'Browse all']].forEach(([v, label]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.mentorshipView = v;
      b.setAttribute('aria-pressed', view === v ? 'true' : 'false');
      b.textContent = window.netsecT(label);
      b.addEventListener('click', () => { if (mentorshipView !== v) switchMentorshipView(v); });
      toggle.appendChild(b);
    });
    head.appendChild(toggle);
    panel.appendChild(head);

    if (view === 'grid') renderMentorshipGrid(panel, ctx);
    else renderMentorshipWizard(panel, ctx);

    panel.appendChild(mentorshipExpectations());
  }

  // The matcher's last act is opening an email client, and nothing after that
  // point is observable to anyone (#1627). A mentee is sending a cold email on
  // the strength of a badge, and a mentor at capacity has no cheap way to say
  // so, which is why 1 of 82 members carries either of the two states that
  // exist to retire the first two. Copy is not the whole fix, and it is the
  // part that does not wait on a round of maintainer mail.
  const BIOS_FORM = 'https://docs.google.com/forms/d/e/1FAIpQLScMRlOJkjGUttyITKD2uQJdngNU1CJtBo1UAV8Ay66TU3Utmg/viewform';

  function mentorshipExpectations() {
    const note = document.createElement('p');
    note.className = 'mentorship-note';
    note.appendChild(document.createTextNode(window.netsecT(
      'Mentorship here starts with an email you send yourself, and an answer is not always quick.'
    ) + ' '));
    // The catalogue holds plain text, so the link is spliced at the {link}
    // marker rather than assembled from two half-sentences, which no other
    // language would break in the same place.
    const sentence = window.netsecT(
      'If you are already mentoring as many people as you can take, or you have found your mentor, say so on the {link} and your badge here will follow.'
    );
    const [before, after] = sentence.split('{link}');
    note.appendChild(document.createTextNode(before));
    const a = document.createElement('a');
    a.href = BIOS_FORM;
    a.target = '_blank';
    a.rel = 'noopener';
    a.textContent = window.netsecT('directory form');
    note.appendChild(a);
    note.appendChild(document.createTextNode(after === undefined ? '' : after));
    return note;
  }

  // ─────────── Research-interest filter (Phase 3) ───────────

  // Hash schema: `#keywords=slug-one,slug-two`. The slug form is
  // produced by keywordSlug(). Other consumers of the URL hash on
  // /people.html (the deep-link-to-member-card path that uses
  // `#<member-id>`) coexist because slugs always contain a hyphen
  // and an `=` sign while member-id hashes are bare slugs without
  // a query-string-style key. We disambiguate by checking for the
  // `keywords=` prefix.
  function parseHashKeywords() {
    activeKeywords.clear();
    activeRegions.clear();
    activeMentorship.clear();
    activeStsm = false;
    activeWG = 'all';
    activeCountry = 'all';
    search.value = '';
    const raw = (location.hash || '').replace(/^#/, '');
    if (!raw) return;
    // Try query-string-style first: `themes=a,b,c` or
    // `themes=a,b&mentorship=mentor`.
    const params = new URLSearchParams(raw.includes('&') || raw.includes('=') ? raw : '');
    const csv = params.get('themes');
    if (csv) {
      csv.split(',').map(s => s.trim()).filter(Boolean).forEach(s => activeKeywords.add(s));
    }
    // Research-region facet (#555): `regions=europe,asia`, symmetric to
    // themes, so a profile page's region chip can deep-link here pre-filtered.
    const rcsv = params.get('regions');
    if (rcsv) {
      rcsv.split(',').map(s => s.trim()).filter(Boolean).forEach(s => activeRegions.add(s));
    }
    // Mentorship facet (#763): `mentorship=mentor`, `mentorship=mentee`, or
    // both, so a "Find a mentor" deep link lands pre-filtered.
    const ment = params.get('mentorship');
    if (ment) {
      ment.split(',').map(s => s.trim()).filter(s => s === 'mentor' || s === 'mentee')
        .forEach(s => activeMentorship.add(s));
    }
    // STSM-hosting facet (#760): `stsm=1`, so the grants page can deep-link
    // to the hosts. Any truthy value other than "0"/"false" turns it on.
    const stsm = params.get('stsm');
    if (stsm && stsm !== '0' && stsm.toLowerCase() !== 'false') {
      activeStsm = true;
    }
    // Working-group / MC facet (#648): `wg=1..4` or `wg=mc`, matching the
    // chip row's dataset values, so a filtered view is shareable.
    const wg = params.get('wg');
    if (wg && ['1', '2', '3', '4', 'mc'].includes(wg)) {
      activeWG = wg;
    }
    // Country facet: the select's option value (the country name),
    // URL-encoded. URLSearchParams already decoded it.
    const country = params.get('country');
    if (country) {
      activeCountry = country;
    }
    // Free-text search: `q=<query>`, decoded by URLSearchParams.
    const q = params.get('q');
    if (q) {
      search.value = q;
    }
    dropUnbackedFacets();
  }
  // A mentorship side or the STSM facet with nobody behind it hides its own
  // chip (setupMentorshipFilter / setupStsmFilter), so a deep link to one would
  // otherwise leave an empty grid filtered by a control the visitor cannot see.
  // Drop it instead. Runs on every hash parse, so back/forward is covered too.
  function dropUnbackedFacets() {
    if (!MEMBERS.length) return;
    if (!MEMBERS.some(m => (m.mentorship || []).includes('mentor'))) activeMentorship.delete('mentor');
    if (!MEMBERS.some(m => (m.mentorship || []).includes('mentee'))) activeMentorship.delete('mentee');
    if (activeStsm && !MEMBERS.some(m => m.stsm_hosting === 'yes' || m.stsm_hosting === 'ask')) activeStsm = false;
  }
  function writeHashKeywords() {
    const slugs = Array.from(activeKeywords);
    const mentors = Array.from(activeMentorship);
    const rawHash = (location.hash || '').replace(/^#/, '');
    // Preserve any portion of the hash this function does not own (e.g. a
    // member-card deep-link slug stays intact). Both the theme and the
    // mentorship keys are owned here so they coexist in one hash.
    const hasKeywordsKey = /(^|&)(themes|regions|mentorship|stsm|wg|country|q)=/.test(rawHash);
    let rest = '';
    if (rawHash && hasKeywordsKey) {
      const params = new URLSearchParams(rawHash);
      params.delete('themes');
      params.delete('regions');
      params.delete('mentorship');
      params.delete('stsm');
      params.delete('wg');
      params.delete('country');
      params.delete('q');
      rest = params.toString();
    } else if (rawHash && !hasKeywordsKey && !rawHash.includes('=')) {
      // A bare member-id-style hash; keep it as a separate fragment.
      rest = '';
    } else if (rawHash) {
      rest = rawHash;
    }
    const regions = Array.from(activeRegions);
    const parts = [];
    if (slugs.length) parts.push('themes=' + slugs.join(','));
    if (regions.length) parts.push('regions=' + regions.join(','));
    if (mentors.length) parts.push('mentorship=' + mentors.join(','));
    if (activeStsm) parts.push('stsm=1');
    // Toolbar facets (#648): working group / MC, country, and the free-text
    // query join the shareable hash when non-default, so any filtered view
    // round-trips through the URL.
    if (activeWG !== 'all') parts.push('wg=' + activeWG);
    if (activeCountry !== 'all') parts.push('country=' + encodeURIComponent(activeCountry));
    const _q = (search.value || '').trim();
    if (_q) parts.push('q=' + encodeURIComponent(_q));
    if (rest) parts.push(rest);
    const next = parts.join('&');
    // Use replaceState rather than assigning location.hash so that
    // the page does not jump to a same-page anchor when the slug
    // happens to match an element id. When the result is empty, strip
    // the `#` entirely rather than leaving a bare `#` in the URL bar.
    if (next) {
      history.replaceState(null, '', '#' + next);
    } else {
      history.replaceState(null, '', location.pathname + location.search);
    }
  }

  // Build / re-build the chip row. Renders top-N by count when
  // collapsed, full list when expanded. Active state mirrors
  // `activeKeywords`. Hidden entirely when the aggregate is empty.
  function renderKeywordFilter() {
    const root = document.getElementById('members-keyword-filter');
    const chipsWrap = document.getElementById('members-keyword-filter-chips');
    const toggleBtn = document.getElementById('members-keyword-filter-toggle');
    const clearBtn = document.getElementById('members-keyword-filter-clear');
    if (!root || !chipsWrap) return;
    if (!KEYWORD_AGGREGATE.length) {
      root.hidden = true;
      return;
    }
    root.hidden = false;
    chipsWrap.replaceChildren();
    // Ranked by live count, so the row leads with the themes that still have
    // people behind them inside the filters already switched on. With nothing
    // filtered this is the network-wide order sync-bios.py emitted. Ties keep
    // that order, which stops equal-count chips shuffling against each other.
    const ranked = KEYWORD_AGGREGATE.map((e, i) => {
      const slug = keywordSlug(e.keyword);
      return { name: e.keyword, slug: slug, rank: i, n: facetCount('keywords', new Set([slug]), _lastQuery) };
    }).sort((a, b) => b.n - a.n || a.rank - b.rank);
    const total = ranked.length;
    const limit = keywordFilterExpanded ? total : Math.min(KEYWORD_FILTER_VISIBLE_TOP_N, total);
    // The collapse hides the long tail, never a live filter: any active theme
    // from below the cut rides along with the top-N. Otherwise selecting a rare
    // theme (or deep-linking to one) filters the grid from a chip that is not
    // on screen to unpick.
    const shown = ranked.slice(0, limit).concat(
      ranked.slice(limit).filter(e => activeKeywords.has(e.slug)));
    shown.forEach(entry => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'members-keyword-filter-chip';
      btn.setAttribute('aria-pressed', activeKeywords.has(entry.slug) ? 'true' : 'false');
      btn.dataset.slug = entry.slug;
      btn.dataset.canonical = entry.name;
      const label = document.createElement('span');
      label.className = 'lbl';
      label.textContent = window.netsecT(entry.name);
      btn.appendChild(label);
      setChipCount(btn, entry.n);
      btn.addEventListener('click', () => toggleKeywordFilter(entry.slug));
      chipsWrap.appendChild(btn);
    });
    // Show / hide the "show all" toggle.
    if (total > KEYWORD_FILTER_VISIBLE_TOP_N) {
      toggleBtn.hidden = false;
      toggleBtn.setAttribute('aria-expanded', keywordFilterExpanded ? 'true' : 'false');
      toggleBtn.textContent = keywordFilterExpanded
        ? window.netsecT('Show fewer')
        : (window.netsecT('Show all') + ' (' + total + ')');
    } else {
      toggleBtn.hidden = true;
    }
    // Show / hide "Clear" depending on whether any filter is active.
    clearBtn.hidden = activeKeywords.size === 0;
    // Re-home focus after a toggle rebuilt the row: back onto the toggled
    // chip, or the first chip if it left the visible top-N. Only when a
    // toggle asked for it, so init / hashchange renders never move focus.
    if (_refocusKeywordSlug !== null) {
      const tgt = chipsWrap.querySelector('[data-slug="' + CSS.escape(_refocusKeywordSlug) + '"]')
        || chipsWrap.querySelector('.members-keyword-filter-chip');
      if (tgt) tgt.focus({ preventScroll: true });
      _refocusKeywordSlug = null;
    }
  }

  function toggleKeywordFilter(slug) {
    if (activeKeywords.has(slug)) activeKeywords.delete(slug);
    else activeKeywords.add(slug);
    if (keywordDetails && activeKeywords.has(slug)) keywordDetails.open = true;
    _refocusKeywordSlug = slug;
    writeHashKeywords();
    render();
  }
  function clearKeywordFilter() {
    if (activeKeywords.size === 0) return;
    activeKeywords.clear();
    writeHashKeywords();
    render();
  }

  // Static control handlers for the keyword filter row. The chips
  // themselves get their click handler at render time inside
  // renderKeywordFilter; these two controls live in the markup so
  // we wire them once on page load.
  const kwToggleBtn = document.getElementById('members-keyword-filter-toggle');
  if (kwToggleBtn) {
    kwToggleBtn.addEventListener('click', () => {
      keywordFilterExpanded = !keywordFilterExpanded;
      renderKeywordFilter();
    });
  }
  const kwClearBtn = document.getElementById('members-keyword-filter-clear');
  if (kwClearBtn) {
    // The clear button lives inside the <summary>; stop its click from
    // toggling the disclosure open/closed.
    kwClearBtn.addEventListener('click', (e) => { e.stopPropagation(); clearKeywordFilter(); });
  }

  // ── Research-region filter (#555) ─────────────────────────────────
  // A second, geographic facet. Mirrors the theme chip row (multi-select
  // OR, top-N with a "show all" toggle, slugged chips) but its data comes
  // from the optional Research-regions form field, and it stays hidden
  // until at least one member has opted in. No URL-hash persistence.
  function renderRegionFilter() {
    const root = document.getElementById('members-region-filter');
    const chipsWrap = document.getElementById('members-region-filter-chips');
    const toggleBtn = document.getElementById('members-region-filter-toggle');
    const clearBtn = document.getElementById('members-region-filter-clear');
    if (!root || !chipsWrap) return;
    if (!REGION_AGGREGATE.length) { root.hidden = true; return; }
    root.hidden = false;
    chipsWrap.replaceChildren();
    // Ranked by live count, same rule as the theme row above.
    const ranked = REGION_AGGREGATE.map((e, i) => {
      const slug = keywordSlug(e.region);
      return { name: e.region, slug: slug, rank: i, n: facetCount('regions', new Set([slug]), _lastQuery) };
    }).sort((a, b) => b.n - a.n || a.rank - b.rank);
    const total = ranked.length;
    const limit = regionFilterExpanded ? total : Math.min(KEYWORD_FILTER_VISIBLE_TOP_N, total);
    // Same rule as the theme row: an active region is never collapsed away.
    const shown = ranked.slice(0, limit).concat(
      ranked.slice(limit).filter(e => activeRegions.has(e.slug)));
    shown.forEach(entry => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'members-keyword-filter-chip members-region-filter-chip';
      btn.setAttribute('aria-pressed', activeRegions.has(entry.slug) ? 'true' : 'false');
      btn.dataset.slug = entry.slug;
      const label = document.createElement('span');
      label.className = 'lbl';
      label.textContent = window.netsecT(entry.name);
      btn.appendChild(label);
      setChipCount(btn, entry.n);
      btn.addEventListener('click', () => toggleRegionFilter(entry.slug));
      chipsWrap.appendChild(btn);
    });
    if (total > KEYWORD_FILTER_VISIBLE_TOP_N) {
      toggleBtn.hidden = false;
      toggleBtn.setAttribute('aria-expanded', regionFilterExpanded ? 'true' : 'false');
      toggleBtn.textContent = regionFilterExpanded
        ? window.netsecT('Show fewer')
        : (window.netsecT('Show all') + ' (' + total + ')');
    } else {
      toggleBtn.hidden = true;
    }
    clearBtn.hidden = activeRegions.size === 0;
    // Same focus re-homing as the theme row above (W4.1c).
    if (_refocusRegionSlug !== null) {
      const tgt = chipsWrap.querySelector('[data-slug="' + CSS.escape(_refocusRegionSlug) + '"]')
        || chipsWrap.querySelector('.members-region-filter-chip');
      if (tgt) tgt.focus({ preventScroll: true });
      _refocusRegionSlug = null;
    }
  }
  function toggleRegionFilter(slug) {
    if (activeRegions.has(slug)) activeRegions.delete(slug);
    else activeRegions.add(slug);
    if (regionDetails && activeRegions.has(slug)) regionDetails.open = true;
    _refocusRegionSlug = slug;
    writeHashKeywords();
    render();
  }
  function clearRegionFilter() {
    if (activeRegions.size === 0) return;
    activeRegions.clear();
    writeHashKeywords();
    render();
  }
  const rgToggleBtn = document.getElementById('members-region-filter-toggle');
  if (rgToggleBtn) {
    rgToggleBtn.addEventListener('click', () => {
      regionFilterExpanded = !regionFilterExpanded;
      renderRegionFilter();
    });
  }
  const rgClearBtn = document.getElementById('members-region-filter-clear');
  if (rgClearBtn) {
    rgClearBtn.addEventListener('click', (e) => { e.stopPropagation(); clearRegionFilter(); });
  }
  // Keep the keyword filter in sync with the URL hash on back/forward
  // navigation. The existing hashchange listener for #<slug> deep-links
  // is registered later (inside the bios.json load block); this one
  // listens specifically for the keywords= portion and re-renders.
  window.addEventListener('hashchange', () => {
    const snap = () => Array.from(activeKeywords).sort().join(',') + '|'
      + Array.from(activeRegions).sort().join(',') + '|'
      + Array.from(activeMentorship).sort().join(',') + '|' + (activeStsm ? '1' : '')
      + '|' + activeWG + '|' + activeCountry + '|' + (search.value || '').trim();
    const before = snap();
    parseHashKeywords();
    const after = snap();
    if (before !== after) {
      renderKeywordFilter();
      renderRegionFilter();
      syncMentorshipChips();
      syncStsmChip();
      syncWgChips();
      render();
    }
  });

  /* ═══════════════════════════════════════════════════════════════════
     Directory cinematics wave 2 (#dir-cine2). Two presentational layers
     added on top of wave 1: a member-count constellation band behind the
     page heading and a country flag strip that drives the existing
     activeCountry filter. Both are injected from here, so the page markup
     is untouched, and both still under cinePrefersReducedMotion(). The CSS
     lives in the "Directory cinematics wave 2" block at the foot of site.css.
     The mentorship theme-match connection lines that once sat here were
     retired with the wizard/grid panel redesign (the pairing signal is now
     the grid's hover ring).
     ═══════════════════════════════════════════════════════════════════ */

  /* A. Constellation band. One node per member (honest data), scattered by
     a deterministic index hash so reloads look identical, drifting slowly
     behind the "The Directory" heading. Quieter than the home-page hero:
     no pulses, no pointer parallax. Pauses off-screen and on a hidden tab.
     Reduced motion paints a single static frame. */
  function initPeopleConstellation(count) {
    const head = document.querySelector('.people-page .section-head');
    if (!head || count <= 0) return;
    // Dedicated host class rather than styling .section-head itself, so the
    // canvas anchors here without the collision lint treating a positioned
    // .section-head rule as a cross-cluster clash with its base rule.
    head.classList.add('people-net-host');
    const canvas = document.createElement('canvas');
    canvas.className = 'people-net';
    canvas.setAttribute('data-people-net', '');
    canvas.setAttribute('aria-hidden', 'true');
    head.insertBefore(canvas, head.firstChild);
    const ctx = canvas.getContext && canvas.getContext('2d');
    if (!ctx) { canvas.remove(); return; }

    // Deterministic pseudo-random in [0,1) from an integer seed, so the
    // layout is fixed across reloads without a hand-authored seed array
    // (the node count is data-driven, unlike the home-page hero).
    const rand = (s) => { const x = Math.sin(s * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };
    const N = Math.min(count, 80);   // cap so a large directory stays cheap
    const nodes = [];
    for (let i = 0; i < N; i++) {
      nodes.push({
        bx: 0.04 + rand(i + 1) * 0.92,
        by: 0.10 + rand(i + 101) * 0.80,
        phase: rand(i + 201) * Math.PI * 2,
        speed: 0.5 + rand(i + 301) * 0.6,
        ampx: 3 + rand(i + 401) * 3,
        ampy: 2 + rand(i + 501) * 3,
        x: 0, y: 0
      });
    }
    let W = 0, H = 0, dpr = 1, rafId = 0, running = false, visible = true;
    const reduce = () => cinePrefersReducedMotion();
    function palette() {
      const dark = document.documentElement.classList.contains('dark');
      return dark
        ? { node: 'rgba(150,185,255,', line: 'rgba(130,170,255,' }
        : { node: 'rgba(0,51,153,',    line: 'rgba(10,90,200,'  };
    }
    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = head.clientWidth; H = canvas.offsetHeight || 180;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function positions(t) {
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const dx = reduce() ? 0 : Math.sin(t * 0.0004 * n.speed + n.phase) * n.ampx;
        const dy = reduce() ? 0 : Math.cos(t * 0.0004 * n.speed + n.phase) * n.ampy;
        n.x = n.bx * W + dx; n.y = n.by * H + dy;
      }
    }
    function draw() {
      const pal = palette();
      const linkDist = Math.min(W, H) * 0.42;
      ctx.clearRect(0, 0, W, H);
      ctx.lineWidth = 1;
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const dx = nodes[i].x - nodes[j].x, dy = nodes[i].y - nodes[j].y;
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d < linkDist) {
            ctx.strokeStyle = pal.line + ((1 - d / linkDist) * 0.22).toFixed(3) + ')';
            ctx.beginPath(); ctx.moveTo(nodes[i].x, nodes[i].y); ctx.lineTo(nodes[j].x, nodes[j].y); ctx.stroke();
          }
        }
      }
      for (let k = 0; k < nodes.length; k++) {
        ctx.fillStyle = pal.node + '0.5)';
        ctx.beginPath(); ctx.arc(nodes[k].x, nodes[k].y, 1.6, 0, Math.PI * 2); ctx.fill();
      }
    }
    function frame(t) { positions(t); draw(); rafId = window.requestAnimationFrame(frame); }
    function start() { if (running || reduce()) return; running = true; rafId = window.requestAnimationFrame(frame); }
    function stop() { running = false; if (rafId) window.cancelAnimationFrame(rafId); rafId = 0; }
    function paintStatic() { resize(); positions(0); draw(); }
    resize();
    // Paint frame zero synchronously so the band is never blank, even if the
    // rAF loop is throttled (a backgrounded tab) or slow to start. The loop
    // takes over from here when the tab is visible.
    positions(0); draw();
    window.addEventListener('resize', function () { resize(); if (reduce()) paintStatic(); else { positions(0); draw(); } });
    if (reduce()) { paintStatic(); return; }
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(function (e) {
        visible = e[0].isIntersecting;
        if (visible && !document.hidden) start(); else stop();
      }, { threshold: 0 });
      io.observe(canvas);
    } else { start(); }
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) stop(); else if (visible) start();
    });
  }

  /* B. Country flag strip. A visual surface for the existing (UI-less)
     activeCountry filter: one flag per represented country, count-sorted,
     driving the same filter the dropdown would have. Toggling the active
     flag clears it. aria-pressed is kept in sync by syncCountryStrip(),
     called from render(). */
  let _countryStripBuilt = false;
  function buildCountryStrip() {
    if (_countryStripBuilt) return;
    const anchor = document.getElementById('members-active-filters');
    if (!anchor || !anchor.parentNode) return;
    const counts = {};
    MEMBERS.forEach(m => { if (m.country && m.country_code) { counts[m.country] = counts[m.country] || { n: 0, code: m.country_code }; counts[m.country].n++; } });
    const countries = Object.keys(counts);
    if (countries.length === 0) return;
    countries.sort((a, b) => counts[b].n - counts[a].n || a.localeCompare(b));
    const strip = document.createElement('div');
    strip.className = 'country-strip';
    strip.setAttribute('data-country-strip', '');
    strip.setAttribute('role', 'group');
    strip.setAttribute('aria-label', window.netsecT('Filter by country'));
    const label = document.createElement('span');
    label.className = 'members-filter-label';
    label.setAttribute('aria-hidden', 'true');
    label.textContent = window.netsecT('Country');
    strip.appendChild(label);
    countries.forEach(country => {
      const name = window.netsecCountry ? window.netsecCountry(country) : country;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'country-flag';
      btn.setAttribute('data-country', country);
      btn.setAttribute('aria-pressed', 'false');
      btn.setAttribute('aria-label', name);
      btn.title = name;
      const img = document.createElement('img');
      img.src = 'assets/images/flags/' + counts[country].code + '.png';
      img.alt = ''; img.loading = 'lazy'; img.width = 28; img.height = 20;
      btn.appendChild(img);
      btn.addEventListener('click', () => {
        activeCountry = (activeCountry === country) ? 'all' : country;   // toggle off if re-clicked
        if (countrySelect) countrySelect.value = activeCountry;
        syncCountryStrip();
        writeHashKeywords();
        render();
      });
      strip.appendChild(btn);
    });
    anchor.parentNode.insertBefore(strip, anchor);
    _countryStripBuilt = true;
    syncCountryStrip();
  }
  function syncCountryStrip() {
    document.querySelectorAll('[data-country-strip] .country-flag').forEach(btn => {
      btn.setAttribute('aria-pressed', btn.getAttribute('data-country') === activeCountry ? 'true' : 'false');
    });
  }

  /* Recent joiners: the members whose bios.json `joined` date falls in the
     last 30 days roll through one at a time, like end credits, newest first,
     and the roll loops (the design of the EISS internal dashboard's Today
     box). Hovering, focusing a link or the pause button holds the roll
     (RGAA 13.8: motion past five seconds needs a pause control), and tabbing
     to a link brings its line up. Without motion every line stays in view.
     The box stays hidden when nobody joined in the window. */
  function initJoiners(members) {
    const box = document.querySelector('[data-joiners]');
    const list = document.querySelector('[data-joiners-list]');
    const text = document.querySelector('[data-joiners-text]');
    const stage = document.querySelector('[data-joiners-stage]');
    const pauseBtn = document.querySelector('[data-joiners-pause]');
    // The inline head script reserved the box's space before first paint
    // (html.dir-joiners), so it fills in place rather than pushing the
    // toolbar down. Releasing the class folds the box away when it stays empty.
    const reserved = document.documentElement.classList.contains('dir-joiners');
    const release = () => document.documentElement.classList.remove('dir-joiners');
    if (!box || !list || !text || !stage || !pauseBtn) { release(); return; }
    const WINDOW_DAYS = 30, SHOWN = 8, DAY = 864e5;
    const now = new Date();
    // `joined` is a UTC date (sync-bios.py), so today is counted in UTC too.
    const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    const recent = members
      .map(m => ({ m: m, at: Date.parse((m.joined || '') + 'T00:00:00Z') }))
      .filter(x => !isNaN(x.at) && today - x.at < WINDOW_DAYS * DAY)
      .sort((a, b) => b.at - a.at || a.m.name.localeCompare(b.m.name));
    if (!recent.length) { release(); return; }
    const calm = cinePrefersReducedMotion();
    const locale = { fr: 'fr-FR', de: 'de-DE' }[PLANG] || 'en-GB';
    let rel = null;
    try { rel = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }); } catch (e) { /* older engines skip the date */ }

    text.textContent = recent.length === 1
      ? window.netsecT('Joined the network in the last 30 days: 1 member.')
      : window.netsecT('Joined the network in the last 30 days: {0} members.').replace('{0}', recent.length);

    const RING = '<svg class="joiners-ring" viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="14" r="12.5"/></svg>';
    // Without motion the lines stack, so fewer of them show.
    recent.slice(0, calm ? 4 : SHOWN).forEach(function (x) {
      const m = x.m;
      const li = document.createElement('li');
      li.className = 'joiners-item';
      const av = document.createElement('span');
      av.className = 'joiners-avatar';
      av.setAttribute('aria-hidden', 'true');
      const face = document.createElement('span');
      face.className = 'joiners-face';
      if (m.photo) {
        const img = document.createElement('img');
        img.src = m.photo; img.alt = ''; img.loading = 'lazy'; img.decoding = 'async';
        face.appendChild(img);
      } else {
        face.textContent = initials(m.name);
      }
      av.appendChild(face);
      av.insertAdjacentHTML('beforeend', RING);
      const a = document.createElement('a');
      a.href = profileHref(m.id) || ('#' + m.id);
      a.title = m.affiliation ? m.name + ' · ' + m.affiliation : m.name;
      const name = document.createElement('span');
      name.className = 'joiners-name';
      name.textContent = m.name;
      a.appendChild(name);
      if (m.affiliation) {
        const aff = document.createElement('span');
        aff.className = 'joiners-aff';
        aff.textContent = ', ' + m.affiliation;
        a.appendChild(aff);
      }
      li.appendChild(av);
      li.appendChild(a);
      if (rel) {
        const when = document.createElement('span');
        when.className = 'joiners-when';
        when.textContent = rel.format(-Math.max(0, Math.round((today - x.at) / DAY)), 'day');
        li.appendChild(when);
      }
      list.appendChild(li);
    });

    const lines = () => Array.prototype.slice.call(list.children);
    const roll = { i: 0, hover: false, focus: false, held: false };
    list.classList.toggle('joiners-static', calm);
    pauseBtn.hidden = calm || lines().length < 2;

    function go(k) {
      const ls = lines(), cur = ls[roll.i], next = ls[k];
      roll.i = k;
      if (cur && cur !== next) { cur.classList.remove('joiners-on'); cur.classList.add('joiners-past'); }
      if (next) { next.classList.remove('joiners-past', 'joiners-reset'); next.classList.add('joiners-on'); }
    }
    // A line that has drifted out goes back below, unseen, for its next turn.
    list.addEventListener('transitionend', function (e) {
      const li = e.target;
      if (li.parentNode !== list || e.propertyName !== 'opacity' || !li.classList.contains('joiners-past')) return;
      li.classList.add('joiners-reset');
      li.classList.remove('joiners-past');
      void li.offsetWidth;
      li.classList.remove('joiners-reset');
    });
    stage.addEventListener('pointerenter', function () { roll.hover = true; });
    stage.addEventListener('pointerleave', function () { roll.hover = false; });
    list.addEventListener('focusin', function (e) {
      roll.focus = true;
      const k = lines().indexOf(e.target.closest('li'));
      if (k > -1 && k !== roll.i) go(k);
    });
    list.addEventListener('focusout', function (e) { roll.focus = list.contains(e.relatedTarget); });
    pauseBtn.addEventListener('click', function () {
      roll.held = !roll.held;
      pauseBtn.setAttribute('aria-pressed', String(roll.held));
    });

    // A reserved box is already at its full height, so it fills in place.
    // Otherwise it folds open on a grid row (CSS), so the toolbar below
    // glides rather than jumps. The first line rises in once it is open.
    if (calm) { box.hidden = false; release(); return; }
    if (!reserved) box.classList.add('joiners-out');
    box.hidden = false;
    release();
    void box.offsetWidth;
    box.classList.remove('joiners-out');
    setTimeout(function () { go(0); }, 250);
    setInterval(function () {
      const n = lines().length;
      if (n < 2 || roll.hover || roll.focus || roll.held || document.hidden) return;
      go((roll.i + 1) % n);
    }, 3200);
  }

  // Load data
  try {
    const data = await window.netsecBios();
    MEMBERS = data.members || [];
    if (!grid.classList.contains('is-compact')) await loadFullBios();
    // Folded once here rather than per keystroke: the search predicate runs
    // over every member on every render and again for every facet count, so
    // an NFD pass per call would be thousands of them a frame.
    MEMBERS.forEach(m => {
      m._searchHay = window.netsecFold([
        m.name, m.affiliation, m.country,
        (m.roles || []).join(' '),
        (m.keywords || []).join(' '),
        (m.canonical_keywords || []).join(' '),
      ].join(' '));
    });
    // Aggregate is emitted by sync-bios.py: a count-sorted list of
    // every canonical keyword in use across the directory. Drives the
    // filter chip row. Missing on older snapshots → empty array,
    // which hides the filter cleanly.
    // The research-interest filter clusters members by broad *theme*
    // (data/keyword-aliases.json `themes`) so people in the same area
    // surface together; cards still show their specific keyword pills.
    // theme_aggregate is reshaped to the {keyword,count} shape the chip
    // row already expects (here `keyword` carries the theme name).
    KEYWORD_AGGREGATE = (Array.isArray(data.theme_aggregate) ? data.theme_aggregate : [])
      .map(function (e) { return { keyword: e.theme, count: e.count }; });
    KEYWORD_THEME_MAP = (data && typeof data.keyword_theme_map === 'object' && data.keyword_theme_map) || {};
    REGION_AGGREGATE = Array.isArray(data.region_aggregate) ? data.region_aggregate : [];
    // Seed activeKeywords from the URL hash so a deep-link like
    //   /people.html#keywords=ai-governance,foreign-policy-analysis
    // lands with those filters already applied.
    parseHashKeywords();
    if (keywordDetails && activeKeywords.size > 0) keywordDetails.open = true;
    if (regionDetails && activeRegions.size > 0) regionDetails.open = true;
    populateCountryFilter();
    syncWgChips();
    setupMentorshipFilter();
    syncMentorshipChips();
    setupStsmFilter();
    syncStsmChip();
    renderKeywordFilter();
    renderRegionFilter();
    // Member spotlight: read the weekly rotation so render() can pin the
    // featured member. Optional; the directory renders fine without it.
    try {
      const _sres = await fetch('data/spotlight.json', { cache: 'no-cache' });
      if (_sres.ok) {
        const _sp = await _sres.json();
        if (_sp && _sp.active && _sp.current && MEMBERS.some(m => m.id === _sp.current)) featuredId = _sp.current;
      }
    } catch (e) { /* spotlight optional */ }
    // Wave 2 injections: build the flag strip before the first render so its
    // aria-pressed sync runs with real data, and light up the constellation
    // band behind the heading with one node per member.
    buildCountryStrip();
    const firstRender = render();
    initPeopleConstellation(MEMBERS.length);
    initJoiners(MEMBERS);
    // Surface how current the directory is, driven by bios.json's
    // `generated_at` stamp (#271). The stamp only moves when the sync
    // produces a substantive change, so this date stays honest across
    // quiet weeks. Hidden until a valid stamp is parsed.
    const freshnessEl = document.querySelector('[data-directory-freshness]');
    if (freshnessEl && data.generated_at) {
      const stamp = new Date(data.generated_at);
      if (!isNaN(stamp.getTime())) {
        const lang = (document.documentElement.lang || 'en').toLowerCase().slice(0, 2);
        const dateLocale = { en: 'en-GB', fr: 'fr-FR', de: 'de-DE' }[lang] || 'en-GB';
        const pretty = stamp.toLocaleDateString(dateLocale, {
          year: 'numeric', month: 'long', day: 'numeric',
        });
        freshnessEl.textContent =
          window.netsecT('Directory last updated {0}.').replace('{0}', pretty);
        freshnessEl.hidden = false;
      }
    }
    // Wire the "Add your bio" CTA to the live Google Form URL if
    // bios.json records one. Until configured, hide the button and
    // leave only the fineprint fallback.
    const joinLink = document.querySelector('[data-form-link]');
    const formUrl = data.source && data.source.form_url;
    if (joinLink) {
      if (formUrl) {
        joinLink.href = formUrl;
        joinLink.target = '_blank';
        joinLink.rel = 'noopener';
      } else {
        joinLink.hidden = true;
      }
    }
    // Deep-link: scroll to #<id> if present. Robust to:
    //  - a hash that includes the salutation (e.g. #dr-arthur-laudrain →
    //    slug is arthur-laudrain because slugify strips the title)
    //  - the URL changing later (hashchange)
    //
    // We used to wrap the whole body in requestAnimationFrame so that
    // scrollIntoView ran on a settled layout. Problem: if RAF didn't
    // fire (headless Chromium in some timing scenarios; possibly real
    // browsers under heavy load), NONE of the spotlight / expand /
    // scroll actions ran, leaving the visitor staring at the top of
    // the directory with no landed card. Phase 1 Journey 4 of the
    // launch-QA pass (finding J4-1) repro'd this consistently in
    // headless. Fix: do the class manipulations synchronously — they
    // are layout-safe (no rect-measurement) — and only gate
    // `scrollIntoView` behind RAF so the scroll target's box is
    // computed from a settled layout *after* `.is-expanded` has had
    // a frame to recompute card height.
    // The deep-linked card may be in a later batch of the first render.
    await firstRender;
    const scrollToHash = () => {
      const hash = (location.hash || '').replace(/^#/, '');
      if (!hash) return;
      // Try first the legacy ID-on-element pattern (older
      // deep-links to e.g. #arthur-laudrain rendered on detailed
      // cards via an inline id attribute). Then try a member card
      // by slug — for the new expand-in-place flow this also flips
      // the matching card into its expanded form in compact view.
      const target =
        document.getElementById(hash) ||
        document.getElementById(hash.replace(/^(dr|prof|mr|ms|mrs)-/i, '')) ||
        grid.querySelector('.member-card[data-slug="' + CSS.escape(hash) + '"]');
      if (!target) return;
      if (target.classList.contains('member-card')) {
        // Visual spotlight so the landed card is unmissable, even in
        // detailed view where every other card is also showing its
        // full content. The class is persistent — it sticks until the
        // visitor dismisses it explicitly (clicks elsewhere in the
        // grid, types in the search box, or changes a filter). That
        // matches the "I clicked through to see this specific person"
        // mental model better than the old 3.5 s auto-fade did: in
        // detailed view a quick fade often passed unseen if the page
        // was still settling, leaving the visitor unsure they'd
        // actually landed on the right card.
        grid.querySelectorAll('.member-card.is-search-landed')
            .forEach(c => c.classList.remove('is-search-landed'));
        target.classList.add('is-search-landed');
        // In compact view, open the member preview panel for the landed
        // card. In detailed view, every card already shows its full
        // content, so the spotlight is the only treatment needed.
        if (grid.classList.contains('is-compact')) {
          openPanel(target);
        }
      }
      // Scroll on the next paint — after `.is-expanded` recomputes
      // the box. setTimeout(0) is a belt-and-braces fallback in case
      // RAF doesn't fire (the original bug); it queues a fresh task
      // that will run in either case.
      const doScroll = () => target.scrollIntoView({ behavior: 'instant', block: 'center' });
      requestAnimationFrame(doScroll);
      setTimeout(doScroll, 50);
    };
    scrollToHash();
    window.addEventListener('hashchange', scrollToHash);
    // Back-button re-entry path: if the visitor goes
    //   /essc-2026.html → /people.html#A → back → /people.html#B
    // the second arrival on /people.html is often served from
    // bfcache. bfcache restores the page exactly as it was when
    // the visitor left — including the previous spotlight on #A
    // — without firing `hashchange` (full navigations don't),
    // leaving the URL bar showing #B while card A stays
    // highlighted. `pageshow` with `event.persisted === true`
    // is the canonical signal that a bfcache restore happened;
    // re-running scrollToHash re-aligns the spotlight with the
    // current hash. The `e.persisted` guard keeps this from
    // double-firing alongside the initial `scrollToHash()` call
    // on a cold load.
    window.addEventListener('pageshow', (e) => {
      if (e.persisted) scrollToHash();
    });

    // Dismiss the spotlight as soon as the visitor signals they've
    // engaged with the page beyond just receiving the landing. We
    // explicitly do NOT listen for scroll events — the deep-link's
    // own scrollIntoView fires those, and dismissing on them would
    // clear the spotlight before the visitor has had a chance to
    // notice it.
    const dismissLanded = () => {
      const landed = grid.querySelector('.member-card.is-search-landed');
      if (landed) {
        landed.classList.remove('is-search-landed');
        // Strip a bare slug hash too, keeping the URL honest about
        // state, but leave a key=value hash (#themes= filter) alone
        // (issue #647).
        const raw = (location.hash || '').replace(/^#/, '');
        if (raw && !raw.includes('=')) history.replaceState(null, '', location.pathname + location.search);
      }
    };
    grid.addEventListener('pointerdown', (e) => {
      // Only dismiss when clicking on a DIFFERENT card or empty grid
      // space. Clicking the landed card itself (e.g. to follow a
      // contact icon) is not a dismissal.
      const onLanded = e.target.closest('.member-card.is-search-landed');
      if (!onLanded) dismissLanded();
    });
    if (search) {
      search.addEventListener('focus', dismissLanded);
      search.addEventListener('input', dismissLanded);
    }
    filterChips.forEach(b => b.addEventListener('click', dismissLanded));
    if (countrySelect) countrySelect.addEventListener('change', dismissLanded);
  } catch (err) {
    // No data, so no recent joiners: drop the box's reserved space.
    document.documentElement.classList.remove('dir-joiners');
    // Locale-aware contact link so a French / German visitor lands
    // on the FR / DE index page if it exists (else falls back to EN).
    const lang = (document.documentElement.lang || 'en').toLowerCase().slice(0, 2);
    const indexUrl = lang === 'en' ? 'index.html' : 'index.' + lang + '.html';
    const link = '<a href="' + indexUrl + '#contact">' + window.netsecT('contact page') + '</a>';
    const tail = window.netsecT('Please refresh, or use the {0}.').replace('{0}', link);
    grid.innerHTML = '<p style="text-align:center;color:var(--muted);padding:32px">'
      + window.netsecT('Unable to load network directory.') + ' ' + tail + '</p>';
    console.error('bios.json load failed:', err);
  }
})();
