/* ==========================================================================
   Royal MICE v8 — Event Planner Orchestrator (Desktop + Independent Mobile App)
   ========================================================================== */
(() => {
  const S = window.ROYAL_STORE;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));

  let leads = [];
  let venuesCatalog = [];
  let activeVenueFilter = 'ALL';
  let compareHotelIds = new Set();
  let selectedIds = new Set();
  const COLUMNS = S.createColumns(selectedIds);

  const COLUMN_PRESETS = {
    all: COLUMNS.map((c) => c.id),
    planner_rfp: ['select', 'num', 'entityIds', 'eventStage', 'company', 'venueFormat', 'miceCategory', 'paxSetup', 'rfpScope', 'score', 'hqAddress', 'pastVenue', 'targetVenue', 'eventDate', 'corpEmail', 'whatsapp', 'sources', 'status', 'hook'],
    venues_focus: ['select', 'num', 'entityIds', 'eventStage', 'company', 'venueFormat', 'miceCategory', 'completeness', 'score', 'hqAddress', 'pastVenue', 'targetVenue', 'eventDate', 'productionNeed', 'sources', 'status'],
    outreach: ['select', 'num', 'entityIds', 'eventStage', 'company', 'miceCategory', 'score', 'country', 'hqAddress', 'targetVenue', 'contactName', 'corpEmail', 'personalEmail', 'whatsapp', 'altPhone', 'instagram', 'status', 'hook'],
    social: ['select', 'num', 'entityIds', 'eventStage', 'company', 'country', 'contactName', 'instagram', 'tiktok', 'facebook', 'linkedin', 'youtubeX', 'socialSignals', 'whatsapp', 'status', 'hook']
  };

  let visibleCols = new Set(COLUMN_PRESETS.all);
  let activeView = 'ALL';
  let activeMicePillar = 'ALL';
  let activeTimeBucket = null;
  let activeCluster = null;
  let activeChannel = null;
  let activeSavedViewId = null;
  let activeSettingsTab = 'weights';
  let sortState = { key: 'score', dir: 'desc' };
  let page = 1;
  let pageSize = window.ROYAL_SETTINGS ? Number(window.ROYAL_SETTINGS.getConfig().defaultPageSize || 25) : 25;

  function showToast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => t.classList.remove('show'), 2500);
  }

  window.copyText = async (txt, msg = 'Kopyalandı') => {
    try { await navigator.clipboard.writeText(txt); showToast(msg); }
    catch (_) { showToast('Metni seçerek kopyalayabilirsiniz.'); }
  };

  function saveLeads() {
    if (window.ROYAL_SETTINGS) leads.forEach((l) => window.ROYAL_SETTINGS.computeLeadScore(l));
    localStorage.setItem(S.STORAGE_KEY, JSON.stringify(leads));
    renderAll();
  }

  async function initLeads() {
    let fileLeads = [];
    try {
      const [res, vRes] = await Promise.all([
        fetch('data/leads.json?t=' + Date.now()),
        fetch('data/venues.json?t=' + Date.now()).catch(() => null)
      ]);
      if (res.ok) fileLeads = await res.json();
      if (vRes && vRes.ok) {
        venuesCatalog = await vRes.json();
        window.ROYAL_VENUES = venuesCatalog;
        renderVenuesTab();
      }
    } catch (_) { /* ignore */ }

    const savedRaw = localStorage.getItem(S.STORAGE_KEY) || S.LEGACY_KEYS.map((k) => localStorage.getItem(k)).find(Boolean);
    if (savedRaw && Array.isArray(fileLeads) && fileLeads.length > 0) {
      try {
        const saved = JSON.parse(savedRaw);
        const savedMap = new Map(saved.map((x) => [x.id, x]));
        const merged = fileLeads.map((fl) => {
          const prev = savedMap.get(fl.id);
          return prev ? { ...fl, status: S.normalizeStatus(prev.status || fl.status), notes: prev.notes || fl.notes } : fl;
        });
        const fileIds = new Set(fileLeads.map((x) => x.id));
        for (const st of saved) {
          if (!fileIds.has(st.id) && String(st.id).startsWith('lead-')) merged.unshift(st);
        }
        leads = merged;
        saveLeads();
        return;
      } catch (_) { /* ignore */ }
    }
    leads = Array.isArray(fileLeads) ? fileLeads : [];
    saveLeads();
  }

  function getFilteredLeads() {
    const q = ($('#searchInput').value || '').trim().toLowerCase();
    const seg = $('#filterSegment').value;
    const stg = $('#filterStage').value;
    const st = $('#filterStatus').value;
    const cat = $('#filterMiceCat')?.value || 'ALL';
    const minScore = Number($('#filterMinScore').value) || 0;

    const list = leads.filter((l) => {
      const stage = S.normalizeStage(l);
      if (activeMicePillar !== 'ALL' && l.micePillar !== activeMicePillar) return false;
      if (cat !== 'ALL' && l.miceCategory !== cat) return false;
      if (seg !== 'ALL' && l.segment !== seg) return false;
      if (stg !== 'ALL' && stage !== stg) return false;
      if (st !== 'ALL' && S.normalizeStatus(l.status) !== st) return false;
      if ((Number(l.score) || 0) < minScore) return false;
      if (window.ROYAL_SETTINGS && !window.ROYAL_SETTINGS.matchesFacets(l, S)) return false;

      if (activeView === 'ARAB_INTL' && l.targetPriority === 'Türkiye Enterprise' && l.geoRegion === 'Türkiye') return false;
      if (activeView === 'HOTEL_CORE' && (l.isFairgroundMegaExpo || l.venueFormat === 'Fairground Mega-Expo (TÜYAP / İFM)')) return false;
      if (activeView === 'HOTEL_EXPO' && l.venueFormat !== '5★ Hotel Boutique Expo & Showcase') return false;
      if (activeView === 'YAPACAK' && stage !== 'YAPACAK') return false;
      if (activeView === 'YAPABILIR' && stage !== 'YAPABİLİR') return false;
      if (activeView === 'YAPTI' && stage !== 'YAPTI') return false;
      if (activeView === 'WORKED_VENUES' && !l.isWorkedVenue) return false;
      if (activeView === 'GCC_MENA' && (!window.ROYAL_SETTINGS || !window.ROYAL_SETTINGS.isMenaOrGcc(l))) return false;
      if (activeView === 'FOREIGN' && l.geoRegion === 'Türkiye' && !l.isForeign5Y) return false;
      if (activeView === 'PERSONAL_WA' && !(l.personalEmail || S.cleanPhone(l.whatsapp).length >= 7)) return false;
      if (activeView === 'SOCIAL_IG_TT' && !(l.instagram || l.tiktok)) return false;
      if (activeView === 'GAP_ADDR_VENUE' && !((S.isBlank(l.hqAddress) || String(l.hqAddress).trim().length < 12) || S.isVagueVenue(l.targetVenue) || S.isVagueVenue(l.pastVenue))) return false;
      if (activeView === 'GAP_SCALE_SRC' && !((S.isBlank(l.estimatedScale)) || S.getSources(l).length < 2)) return false;

      if (activeTimeBucket && S.getTimeBucket(l) !== activeTimeBucket) return false;
      if (activeCluster && S.getVenueCluster(l) !== activeCluster) return false;
      if (activeChannel) {
        if (activeChannel === 'whatsapp' && S.cleanPhone(l.whatsapp).length < 7) return false;
        else if (activeChannel !== 'whatsapp' && !l[activeChannel]) return false;
      }

      if (q) {
        const hay = [
          l.orgId, l.eventId, l.primaryVenueId, l.targetPriority, l.company, l.country, l.language, l.segment, l.venueFormat, l.geoRegion, l.buyerPersona, l.serviceDemand,
          l.venueCorridor, l.bookingWindow, l.vertical, l.micePillar, l.miceCategory, l.paxTier, l.roomSetup, l.budgetTier, l.workedVenueMatch,
          l.hqAddress, l.pastVenue, l.targetVenue, l.venue, l.eventTitle, l.eventDate, l.whyTurkey,
          l.contactName, l.contactTitle, l.corpEmail, l.email, l.personalEmail, l.whatsapp, l.altPhone,
          l.instagram, l.tiktok, l.facebook, l.linkedin, l.youtube, l.xAccount, l.socialSignals,
          l.estimatedScale, l.productionNeed, l.hookTr, l.hookAr, S.getSources(l).map((s) => `${s.label} ${s.url}`).join(' ')
        ].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      const k = sortState.key;
      const mul = sortState.dir === 'asc' ? 1 : -1;
      if (k === 'score') return ((Number(a.score) || 0) - (Number(b.score) || 0)) * mul;
      if (k === 'targetPriority') {
        const rank = (x) => (x.targetPriority === 'Arab & GCC Priority' ? 3 : x.targetPriority === 'International Priority' ? 2 : 1);
        const diff = (rank(a) - rank(b)) * mul;
        return diff !== 0 ? diff : ((Number(b.score) || 0) - (Number(a.score) || 0));
      }
      if (k === 'budgetEstimateUsd') return ((Number(a.budgetEstimateUsd) || 0) - (Number(b.budgetEstimateUsd) || 0)) * mul;
      if (k === 'completeness') return (S.getCompleteness(a).pct - S.getCompleteness(b).pct) * mul;
      if (k === 'eventStage') return S.normalizeStage(a).localeCompare(S.normalizeStage(b), 'tr') * mul;
      if (k === 'corpEmail') return String(a.corpEmail || a.email || '').localeCompare(String(b.corpEmail || b.email || ''), 'tr') * mul;
      return String(a[k] || '').localeCompare(String(b[k] || ''), 'tr') * mul;
    });
    return list;
  }

  function renderMicePillarCounts() {
    $$('.mice-pill[data-pillar]').forEach((btn) => {
      const p = btn.dataset.pillar;
      const cnt = p === 'ALL' ? leads.length : leads.filter((l) => l.micePillar === p).length;
      const badge = btn.querySelector('.pill-count');
      if (badge) badge.textContent = cnt;
      btn.classList.toggle('active', activeMicePillar === p);
    });
  }

  function renderTableOnly() {
    window.ROYAL_GRID.renderTable({
      columns: COLUMNS,
      visibleCols,
      list: getFilteredLeads(),
      totalCount: leads.length,
      selectedIds,
      sortState,
      page,
      pageSize,
      handlers: {
        allLeads: leads,
        onSort: (key) => {
          sortState = sortState.key === key ? { key, dir: sortState.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: (key === 'score' || key === 'completeness') ? 'desc' : 'asc' };
          page = 1;
          renderTableOnly();
        },
        onTogglePageSelect: (pageList, checked) => {
          pageList.forEach((x) => (checked ? selectedIds.add(x.id) : selectedIds.delete(x.id)));
          renderTableOnly();
        },
        onRowSelect: (id, checked) => {
          if (checked) selectedIds.add(id); else selectedIds.delete(id);
          window.ROYAL_GRID.updateBulkBar(selectedIds);
        },
        onStatusChange: (id, status) => moveLeadStatus(id, status),
        onPageChange: (nextPage) => { page = nextPage; renderTableOnly(); },
        onPageSizeChange: (sz) => { pageSize = sz; page = 1; renderTableOnly(); }
      }
    });
  }

  function renderSavedViewsBar() {
    const bar = $('#savedViewsBar');
    const ST = window.ROYAL_SETTINGS;
    if (!bar || !ST) return;
    const views = ST.getSavedViews();
    bar.innerHTML = [
      '<span style="font-size:11px;font-weight:700;color:var(--ink-muted);margin-right:4px;">SAVED VIEWS:</span>',
      ...views.map((v) => `
        <button class="saved-view-chip ${activeSavedViewId === v.id ? 'active' : ''}" data-sview="${S.esc(v.id)}">
          <span>${S.esc(v.name)}</span>
          ${v.builtin ? '' : `<span class="saved-view-del" data-del-view="${S.esc(v.id)}" title="Remove view">✕</span>`}
        </button>
      `),
      '<button class="saved-view-chip" id="btnSaveCurrentView" style="border-style:dashed;color:var(--emerald);border-color:var(--emerald-border);">+ Save Current Filters</button>'
    ].join('');

    bar.querySelectorAll('[data-sview]').forEach((b) => b.addEventListener('click', (e) => {
      if (e.target.dataset.delView) {
        e.stopPropagation();
        ST.deleteSavedView(e.target.dataset.delView);
        if (activeSavedViewId === e.target.dataset.delView) activeSavedViewId = null;
        renderSavedViewsBar();
        return;
      }
      const id = b.dataset.sview;
      if (activeSavedViewId === id) {
        activeSavedViewId = null;
        ST.resetFacets();
      } else {
        const view = views.find((x) => x.id === id);
        if (view) {
          activeSavedViewId = id;
          ST.applyFacetPreset(view.facets);
          if (view.preset && COLUMN_PRESETS[view.preset]) {
            visibleCols = new Set(COLUMN_PRESETS[view.preset]);
            initSettings();
          }
        }
      }
      page = 1;
      renderAll();
    }));

    $('#btnSaveCurrentView')?.addEventListener('click', () => {
      const name = prompt('Save current filter matrix & column preset as:');
      if (!name) return;
      const curPreset = document.querySelector('.preset-btn.active')?.dataset.preset || 'all';
      ST.saveCustomView(name, curPreset);
      renderSavedViewsBar();
      showToast(`Saved view "${name}"`);
    });
  }

  function renderFacetStudio() {
    const panel = $('#advancedFilterPanel');
    const ST = window.ROYAL_SETTINGS;
    if (!panel || !ST) return;
    const f = ST.getFacets();
    const subSegs = Array.from(new Set(leads.map((l) => l.subSegment).filter(Boolean))).sort();
    const workedClusters = Array.from(new Set(leads.map((l) => l.workedVenueMatch).filter(Boolean))).sort();
    const lanes = window.ROYAL_PIPELINE ? window.ROYAL_PIPELINE.LANES.map((x) => x.id) : S.STATUSES;

    const pillGroup = (title, groupKey, items) => `
      <div class="facet-group">
        <span class="facet-group-title">${title}</span>
        <div class="facet-pill-list">
          ${items.map((it) => {
            const val = typeof it === 'string' ? it : it.val;
            const lbl = typeof it === 'string' ? it : it.lbl;
            const on = f[groupKey] && f[groupKey].has(val);
            return `<button type="button" class="facet-pill ${on ? 'selected' : ''}" data-fg="${groupKey}" data-fv="${S.esc(val)}">${S.esc(lbl)}</button>`;
          }).join('')}
        </div>
      </div>
    `;

    panel.innerHTML = `
      <div class="facet-grid">
        ${pillGroup('Target Priority (Arab & Global Focus)', 'targetPriorities', ST.TARGET_PRIORITIES || [])}
        ${pillGroup('Venue Format (Hotel vs Fairground)', 'venueFormats', ST.VENUE_FORMATS || [])}
        ${pillGroup('Market Segments (8)', 'segments', (ST.MARKET_SEGMENTS || []).map((s) => ({ val: s, lbl: ST.getSegmentLabel(s) })))}
        ${pillGroup('Geographic Origin (5)', 'geoRegions', ST.GEO_REGIONS || [])}
        ${pillGroup('Event Stages (3)', 'stages', [
          { val: 'YAPACAK', lbl: ST.getStageLabel('YAPACAK', true) },
          { val: 'YAPABİLİR', lbl: ST.getStageLabel('YAPABİLİR', true) },
          { val: 'YAPTI', lbl: ST.getStageLabel('YAPTI', true) }
        ])}
        ${pillGroup('Executive Budget Bracket', 'budgetBands', [
          { val: 'enterprise', lbl: 'Enterprise ($100K+)' },
          { val: 'turnkey', lbl: 'Full Turnkey ($35K–$100K)' },
          { val: 'midscale', lbl: 'Mid-Scale ($15K–$55K)' },
          { val: 'boutique', lbl: 'Boutique ($8K–$25K)' }
        ])}
        ${pillGroup('Buyer Persona (5)', 'buyerPersonas', ST.BUYER_PERSONAS || [])}
        ${pillGroup('Core Service Demand (5)', 'serviceDemands', ST.SERVICE_DEMANDS || [])}
        ${pillGroup('Istanbul Venue Corridors (6)', 'venueCorridors', ST.VENUE_CORRIDORS || [])}
        ${pillGroup('Booking Horizon (4)', 'bookingWindows', ST.BOOKING_WINDOWS || [])}
        ${pillGroup('PAX Scale', 'paxBands', [
          { val: 'mega', lbl: 'Mega (2,000+)' },
          { val: 'large', lbl: 'Large (500–2,000)' },
          { val: 'mid', lbl: 'Mid (150–500)' },
          { val: 'vip', lbl: 'VIP (80–300)' },
          { val: 'boutique', lbl: 'Boutique (25–120)' },
          { val: 'booth', lbl: 'Expo Booth' }
        ])}
        ${pillGroup('MICE Categories (8)', 'categories', S.MICE_CATEGORIES)}
        ${pillGroup('Event Calendar Month', 'eventMonths', ['2026-12', '2027-01', '2027-02', '2027-03', '2027-04', '2027-05', '2027-06', '2027-09', '2027-10', '2027-11', 'RECURRING'])}
        ${pillGroup('PCO & Ecosystem Clusters', 'pcoGroups', ['Royal MICE Portfolio Ecosystem', 'GCC Executive Training Guild', 'UAE & Global Luxury Roadshows', 'Chambers & Bilateral Councils', 'Turkish Medical & Congress PCOs', 'Independent Brand / Organizers'])}
        ${pillGroup('Worked Royal MICE Venues', 'workedMatches', workedClusters)}
        ${pillGroup('Pipeline Lanes', 'statuses', lanes)}
        <div class="facet-group">
          <span class="facet-group-title">Sub-Segment &amp; Readiness Checks</span>
          <select id="facetSubSegSelect" style="width:100%;margin-bottom:8px;padding:5px 8px;border-radius:8px;border:1px solid var(--hairline-strong);font-size:11.5px;">
            <option value="ALL">All Sub-Segments (${subSegs.length})</option>
            ${subSegs.map((ss) => `<option value="${S.esc(ss)}" ${f.subSegment === ss ? 'selected' : ''}>${S.esc(ss)}</option>`).join('')}
          </select>
          <div class="facet-checks">
            <label><input type="checkbox" class="facet-chk" data-rf="arabIntlOnly" ${f.readiness.arabIntlOnly ? 'checked' : ''} /> ★ Arab &amp; International Only</label>
            <label><input type="checkbox" class="facet-chk" data-rf="hotelCoreOnly" ${f.readiness.hotelCoreOnly ? 'checked' : ''} /> ★ 5★ Hotel Core Only (Exclude TÜYAP/İFM)</label>
            <label><input type="checkbox" class="facet-chk" data-rf="workedOnly" ${f.readiness.workedOnly ? 'checked' : ''} /> ★ Worked Halls / Royal Portfolio Only</label>
            <label><input type="checkbox" class="facet-chk" data-rf="waOnly" ${f.readiness.waOnly ? 'checked' : ''} /> Active WhatsApp (E.164)</label>
            <label><input type="checkbox" class="facet-chk" data-rf="mxOnly" ${f.readiness.mxOnly ? 'checked' : ''} /> DNS MX Verified Email</label>
            <label><input type="checkbox" class="facet-chk" data-rf="personalOnly" ${f.readiness.personalOnly ? 'checked' : ''} /> Direct Decision-Maker Mail</label>
            <label><input type="checkbox" class="facet-chk" data-rf="hqOnly" ${f.readiness.hqOnly ? 'checked' : ''} /> Full Street HQ Address</label>
            <label><input type="checkbox" class="facet-chk" data-rf="src2Only" ${f.readiness.src2Only ? 'checked' : ''} /> 2+ Proof HTTP Sources</label>
            <label><input type="checkbox" class="facet-chk" data-rf="socialOnly" ${f.readiness.socialOnly ? 'checked' : ''} /> Social Channels Active (IG/TT/LI)</label>
          </div>
        </div>
      </div>
      <div class="facet-studio-foot">
        <span class="cell-sub" id="facetMatchSummary">${getFilteredLeads().length} matching accounts · ${ST.getActiveFacetCount()} active facets</span>
        <div style="display:flex;gap:8px;">
          <button type="button" class="btn btn-glass btn-sm" id="btnClearFacets">Clear All Facets</button>
          <button type="button" class="btn btn-primary btn-sm" id="btnDoneFacets">Done</button>
        </div>
      </div>
    `;

    panel.querySelectorAll('[data-fg]').forEach((b) => b.addEventListener('click', () => {
      ST.toggleFacetValue(b.dataset.fg, b.dataset.fv);
      activeSavedViewId = null;
      page = 1;
      renderAll();
    }));
    panel.querySelectorAll('.facet-chk').forEach((chk) => chk.addEventListener('change', () => {
      ST.setReadinessFlag(chk.dataset.rf, chk.checked);
      activeSavedViewId = null;
      page = 1;
      renderAll();
    }));
    $('#facetSubSegSelect')?.addEventListener('change', (e) => {
      ST.getFacets().subSegment = e.target.value;
      activeSavedViewId = null;
      page = 1;
      renderAll();
    });
    $('#btnClearFacets')?.addEventListener('click', () => { ST.resetFacets(); activeSavedViewId = null; page = 1; renderAll(); });
    $('#btnDoneFacets')?.addEventListener('click', () => { panel.hidden = true; });
  }

  function renderActiveFilterChips() {
    const bar = $('#activeFilterChips');
    const ST = window.ROYAL_SETTINGS;
    if (!bar || !ST) return;
    const chips = ST.getActiveFacetChips();
    const badge = $('#activeFacetBadge');
    if (badge) badge.textContent = chips.length;
    if (!chips.length) { bar.hidden = true; bar.innerHTML = ''; return; }
    bar.hidden = false;
    bar.innerHTML = [
      '<span style="font-size:11px;font-weight:700;color:var(--ink-muted);">ACTIVE FACETS:</span>',
      ...chips.map((c) => `<button type="button" class="filter-chip" data-rc-g="${S.esc(c.group)}" data-rc-v="${S.esc(c.value)}">${S.esc(c.label)} ✕</button>`),
      '<button type="button" class="link-reset" id="btnResetChipsInline">Clear All</button>'
    ].join('');
    bar.querySelectorAll('[data-rc-g]').forEach((b) => b.addEventListener('click', () => {
      const g = b.dataset.rcG, v = b.dataset.rcV;
      if (g === 'readiness') ST.setReadinessFlag(v, false);
      else if (g === 'subSegment') ST.getFacets().subSegment = 'ALL';
      else ST.toggleFacetValue(g, v);
      activeSavedViewId = null;
      page = 1;
      renderAll();
    }));
    $('#btnResetChipsInline')?.addEventListener('click', () => { ST.resetFacets(); activeSavedViewId = null; page = 1; renderAll(); });
  }

  function renderSettingsModal() {
    const ST = window.ROYAL_SETTINGS;
    const body = $('#settingsModalBody');
    if (!ST || !body) return;
    const cfg = ST.getConfig();
    $$('#settingsTabs .smart-pill').forEach((t) => t.classList.toggle('active', t.dataset.stab === activeSettingsTab));

    if (activeSettingsTab === 'weights') {
      const w = cfg.weights;
      const sliders = [
        { k: 'gccMenaBonus', label: '★ GCC & MENA Arab Weight', min: 0, max: 35, prefix: '+' },
        { k: 'intGeoBonus', label: '★ International Origin Weight', min: 0, max: 30, prefix: '+' },
        { k: 'trBaseBonus', label: 'Türkiye Domestic Baseline', min: 0, max: 15, prefix: '+' },
        { k: 'hotelEventBonus', label: '★ 5★ Hotel Event / Mini-Expo Bonus', min: 0, max: 25, prefix: '+' },
        { k: 'fairgroundPenalty', label: 'TÜYAP / İFM Fairground Offset', min: 0, max: 35, prefix: '-' },
        { k: 'yapacakBonus', label: 'Confirmed (YAPACAK) Weight', min: 0, max: 25, prefix: '+' },
        { k: 'yapabilirBonus', label: 'Prospect (YAPABİLİR) Weight', min: 0, max: 20, prefix: '+' },
        { k: 'workedHallBonus', label: '★ Worked Royal Hall Bonus', min: 0, max: 25, prefix: '+' },
        { k: 'waBonus', label: 'Active WhatsApp Bonus', min: 0, max: 20, prefix: '+' },
        { k: 'directMailBonus', label: 'Direct Executive Mail Bonus', min: 0, max: 20, prefix: '+' },
        { k: 'mxVerifiedBonus', label: 'DNS MX Verified Bonus', min: 0, max: 15, prefix: '+' },
        { k: 'enterpriseBudgetBonus', label: 'Enterprise Budget / Mega PAX', min: 0, max: 20, prefix: '+' }
      ];
      body.innerHTML = `
        <label style="display:flex;align-items:center;gap:8px;font-size:12.5px;font-weight:600;">
          <input type="checkbox" id="cfgUseDynamicScore" ${cfg.useDynamicScoring ? 'checked' : ''} />
          Enable Real-Time Weighted Scoring Across All ${leads.length} Accounts
        </label>
        <div class="weight-grid">
          ${sliders.map((s) => `
            <div class="weight-card">
              <div class="weight-card-head"><span>${s.label}</span><strong class="mono">${s.prefix}${w[s.k] ?? 0}</strong></div>
              <input type="range" class="cfg-weight-rng" data-wk="${s.k}" data-pfx="${s.prefix}" min="${s.min}" max="${s.max}" value="${w[s.k] ?? 0}" />
            </div>
          `).join('')}
        </div>
      `;
      $('#cfgUseDynamicScore')?.addEventListener('change', (e) => { ST.saveConfig({ useDynamicScoring: e.target.checked }); saveLeads(); });
      body.querySelectorAll('.cfg-weight-rng').forEach((rng) => {
        rng.addEventListener('input', (e) => {
          rng.previousElementSibling.querySelector('strong').textContent = `${rng.dataset.pfx || '+'}${e.target.value}`;
        });
        rng.addEventListener('change', (e) => {
          ST.saveConfig({ weights: { [e.target.dataset.wk]: Number(e.target.value) } });
          saveLeads();
          showToast('Lead scores recalculated dynamically');
        });
      });
    } else if (activeSettingsTab === 'segments') {
      body.innerHTML = `
        <h4 style="margin:0;">Customizable Segments (Labels &amp; Visibility)</h4>
        <div class="cfg-row-list">
          ${Object.entries(cfg.segmentMeta).map(([k, m]) => `
            <div class="cfg-row-item">
              <strong class="mono">${S.esc(k)}</strong>
              <input type="text" class="cfg-seg-lbl" data-segk="${S.esc(k)}" value="${S.esc(m.label)}" />
              <label style="font-size:12px;"><input type="checkbox" class="cfg-seg-en" data-segk="${S.esc(k)}" ${m.enabled ? 'checked' : ''} /> Active</label>
            </div>
          `).join('')}
        </div>
        <h4 style="margin:8px 0 0;">Event Stage Display Labels</h4>
        <div class="cfg-row-list">
          ${Object.entries(cfg.stageMeta).map(([k, m]) => `
            <div class="cfg-row-item">
              <strong class="mono">${S.esc(k)}</strong>
              <input type="text" class="cfg-stg-lbl" data-stgk="${S.esc(k)}" value="${S.esc(m.label)}" />
              <span class="badge ${m.cls}">${S.esc(m.shortLabel)}</span>
            </div>
          `).join('')}
        </div>
      `;
      body.querySelectorAll('.cfg-seg-lbl').forEach((inp) => inp.addEventListener('change', (e) => {
        ST.saveConfig({ segmentMeta: { [e.target.dataset.segk]: { label: e.target.value } } });
        renderAll();
      }));
      body.querySelectorAll('.cfg-seg-en').forEach((chk) => chk.addEventListener('change', (e) => {
        ST.saveConfig({ segmentMeta: { [e.target.dataset.segk]: { enabled: e.target.checked } } });
        renderAll();
      }));
      body.querySelectorAll('.cfg-stg-lbl').forEach((inp) => inp.addEventListener('change', (e) => {
        ST.saveConfig({ stageMeta: { [e.target.dataset.stgk]: { label: e.target.value } } });
        renderAll();
      }));
    } else if (activeSettingsTab === 'categories') {
      body.innerHTML = `
        <h4 style="margin:0;">Active MICE Categories (Uncheck to Hide From Grid)</h4>
        <div class="cfg-row-list">
          ${S.MICE_CATEGORIES.map((cat) => {
            const hidden = (cfg.hiddenCategories || []).includes(cat);
            return `<div class="cfg-row-item" style="grid-template-columns:1fr auto;">
              <strong>${S.esc(cat)}</strong>
              <label style="font-size:12px;"><input type="checkbox" class="cfg-cat-chk" value="${S.esc(cat)}" ${hidden ? '' : 'checked'} /> Visible</label>
            </div>`;
          }).join('')}
        </div>
        <h4 style="margin:8px 0 0;">Workspace Panels</h4>
        <div style="display:flex;gap:16px;flex-wrap:wrap;font-size:12.5px;">
          <label><input type="checkbox" id="cfgShowKpis" ${cfg.showKpis ? 'checked' : ''} /> Show KPI Strip</label>
          <label><input type="checkbox" id="cfgShowCharts" ${cfg.showCharts ? 'checked' : ''} /> Show Infographics Deck</label>
        </div>
      `;
      body.querySelectorAll('.cfg-cat-chk').forEach((chk) => chk.addEventListener('change', () => {
        const hidden = Array.from(body.querySelectorAll('.cfg-cat-chk')).filter((c) => !c.checked).map((c) => c.value);
        ST.saveConfig({ hiddenCategories: hidden });
        page = 1; renderAll();
      }));
      $('#cfgShowKpis')?.addEventListener('change', (e) => { ST.saveConfig({ showKpis: e.target.checked }); renderAll(); });
      $('#cfgShowCharts')?.addEventListener('change', (e) => { ST.saveConfig({ showCharts: e.target.checked }); renderAll(); });
    } else {
      body.innerHTML = `
        <div class="weight-grid">
          <div class="weight-card">
            <div class="weight-card-head"><span>Display &amp; RFP Quote Currency</span></div>
            <select id="cfgCurrencySel" style="width:100%;padding:6px;border-radius:8px;border:1px solid var(--hairline-strong);">
              <option value="USD" ${cfg.currency === 'USD' ? 'selected' : ''}>USD ($ US Dollar)</option>
              <option value="EUR" ${cfg.currency === 'EUR' ? 'selected' : ''}>EUR (€ Euro)</option>
              <option value="TRY" ${cfg.currency === 'TRY' ? 'selected' : ''}>TRY (₺ Turkish Lira)</option>
            </select>
          </div>
          <div class="weight-card">
            <div class="weight-card-head"><span>Default Production Margin %</span><strong class="mono">${cfg.marginPct}%</strong></div>
            <input type="range" id="cfgMarginRng" min="5" max="45" value="${cfg.marginPct}" />
          </div>
          <div class="weight-card">
            <div class="weight-card-head"><span>Grid Page Size Default</span></div>
            <select id="cfgPageSizeSel" style="width:100%;padding:6px;border-radius:8px;border:1px solid var(--hairline-strong);">
              ${[25, 50, 100, 0].map((sz) => `<option value="${sz}" ${cfg.defaultPageSize === sz ? 'selected' : ''}>${sz === 0 ? 'All Rows' : `${sz} Rows / Page`}</option>`).join('')}
            </select>
          </div>
        </div>
        <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:6px;">
          <button class="btn btn-glass btn-sm" id="btnResetWorkspaceCfg">Reset All Settings to Default</button>
        </div>
      `;
      $('#cfgCurrencySel')?.addEventListener('change', (e) => { ST.saveConfig({ currency: e.target.value }); renderAll(); showToast(`Currency → ${e.target.value}`); });
      $('#cfgMarginRng')?.addEventListener('change', (e) => { ST.saveConfig({ marginPct: Number(e.target.value) }); renderSettingsModal(); });
      $('#cfgPageSizeSel')?.addEventListener('change', (e) => {
        const ps = Number(e.target.value);
        ST.saveConfig({ defaultPageSize: ps });
        pageSize = ps; page = 1; renderAll();
      });
      $('#btnResetWorkspaceCfg')?.addEventListener('click', () => {
        ST.resetConfig();
        pageSize = 50;
        saveLeads();
        renderSettingsModal();
        showToast('Workspace settings restored to default');
      });
    }
  }

  function renderAll() {
    const filtered = getFilteredLeads();
    const cfg = window.ROYAL_SETTINGS ? window.ROYAL_SETTINGS.getConfig() : null;
    if (cfg) {
      if ($('#kpiStrip')) $('#kpiStrip').style.display = cfg.showKpis ? '' : 'none';
      if ($('#infographicSection')) $('#infographicSection').style.display = cfg.showCharts ? '' : 'none';
    }
    renderMicePillarCounts();
    renderSavedViewsBar();
    if ($('#advancedFilterPanel') && !$('#advancedFilterPanel').hidden) renderFacetStudio();
    renderActiveFilterChips();
    window.ROYAL_CHARTS.renderKPIs(leads, activeView, (v) => setSmartView(v), filtered);
    window.ROYAL_CHARTS.renderTimelineChart(leads, activeTimeBucket, (b) => { activeTimeBucket = activeTimeBucket === b ? null : b; page = 1; renderAll(); });
    window.ROYAL_CHARTS.renderClusterChart(leads, activeCluster, (c) => { activeCluster = activeCluster === c ? null : c; page = 1; renderAll(); });
    window.ROYAL_CHARTS.renderChannelChart(leads, activeChannel, (ch) => { activeChannel = activeChannel === ch ? null : ch; page = 1; renderAll(); });
    renderTableOnly();
    syncHash();

    const activeTab = document.querySelector('.nav-tab.active')?.dataset.tab;
    if (activeTab === 'calendar') renderCalendarTab();
    if (activeTab === 'map' && window.ROYAL_MAP) window.ROYAL_MAP.render(leads);
    if (activeTab === 'kanban' && window.ROYAL_PIPELINE) window.ROYAL_PIPELINE.renderKanban(leads, moveLeadStatus);
    if (activeTab === 'github' && window.ROYAL_PIPELINE) window.ROYAL_PIPELINE.renderInfraTelemetry(leads);
    if (window.ROYAL_MOBILE) window.ROYAL_MOBILE.renderAll(leads, moveLeadStatus);
  }

  function setSmartView(viewKey) {
    activeView = viewKey;
    page = 1;
    $$('.smart-pill').forEach((p) => p.classList.toggle('active', p.dataset.view === viewKey));
    renderAll();
  }

  function moveLeadStatus(id, newStatus) {
    const item = leads.find((x) => x.id === id);
    if (item) { item.status = newStatus; saveLeads(); showToast(`${item.company} → ${newStatus}`); }
  }

  window.openDrawer = (id) => {
    if (window.innerWidth <= 768 && window.ROYAL_MOBILE) {
      window.ROYAL_MOBILE.openSheetById(id, leads);
      return;
    }
    const lead = leads.find((x) => x.id === id);
    window.ROYAL_DRAWER.open(lead, {
      onSaveNote: (item, note) => { item.notes = note; saveLeads(); showToast('Not ve takip tarihi kaydedildi'); },
      onAssignVenue: (item, vObj) => {
        item.primaryVenueId = vObj.venueId;
        item.targetVenue = vObj.name;
        item.venue = vObj.name;
        if (!Array.isArray(item.venueIds)) item.venueIds = [];
        if (!item.venueIds.includes(vObj.venueId)) item.venueIds.unshift(vObj.venueId);
        saveLeads();
        window.openDrawer(item.id);
        showToast(`${item.company} → ${vObj.venueId} atandı`);
      },
      onFocusMap: (item) => {
        window.ROYAL_DRAWER.close();
        switchTab('map');
        if (window.ROYAL_MAP && window.ROYAL_MAP.focusLead) window.ROYAL_MAP.focusLead(leads, item);
      }
    });
  };

  window.deleteLead = (id) => {
    if (!confirm('Bu kurum kaydını silmek istediğinize emin misiniz?')) return;
    leads = leads.filter((l) => l.id !== id);
    selectedIds.delete(id);
    if (window.ROYAL_DRAWER.getActiveId() === id) window.ROYAL_DRAWER.close();
    saveLeads();
    showToast('Kayıt kaldırıldı');
  };

  function switchTab(tabId) {
    $$('.nav-tab').forEach((b) => {
      const on = b.dataset.tab === tabId;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    $$('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${tabId}`));
    syncHash();
    if (tabId === 'calendar') renderCalendarTab();
    if (tabId === 'map' && window.ROYAL_MAP) window.ROYAL_MAP.render(leads);
    if (tabId === 'kanban' && window.ROYAL_PIPELINE) window.ROYAL_PIPELINE.renderKanban(leads, moveLeadStatus);
    if (tabId === 'github' && window.ROYAL_PIPELINE) window.ROYAL_PIPELINE.renderInfraTelemetry(leads);
  }

  let hashReady = false;
  function syncHash() {
    if (!hashReady) return;
    const activeTab = document.querySelector('.nav-tab.active')?.dataset.tab || 'crm';
    const params = new URLSearchParams();
    if (activeTab !== 'crm') params.set('tab', activeTab);
    if (activeView !== 'ALL') params.set('view', activeView);
    if (page > 1) params.set('page', String(page));
    const vids = window.ROYAL_SETTINGS ? Array.from(window.ROYAL_SETTINGS.getFacets().venueIds || []) : [];
    if (vids.length) params.set('vnu', vids.join(','));
    const nextHash = params.toString() ? `#${params.toString()}` : '';
    if (window.location.hash !== nextHash) {
      history.replaceState(null, '', nextHash || window.location.pathname + window.location.search);
    }
  }

  function applyHash() {
    const raw = (window.location.hash || '').replace(/^#/, '');
    if (!raw || !raw.includes('=')) { hashReady = true; return; }
    const params = new URLSearchParams(raw);
    if (params.get('view')) activeView = params.get('view');
    if (params.get('page')) page = Math.max(1, Number(params.get('page')) || 1);
    if (params.get('vnu') && window.ROYAL_SETTINGS) {
      window.ROYAL_SETTINGS.getFacets().venueIds = new Set(params.get('vnu').split(',').filter(Boolean));
    }
    const targetTab = params.get('tab');
    hashReady = true;
    if (targetTab && document.querySelector(`.nav-tab[data-tab="${targetTab}"]`)) switchTab(targetTab);
  }

  function renderCalendarTab() {
    const cg = $('#countryScoreGrid'), mg = $('#calendarMatrixGrid'), qg = $('#dailyCallQueueGrid');
    if (!cg || !mg || !qg) return;

    // 1. Country Priority Scorecard (focus Arab & International markets)
    const byCountry = new Map();
    for (const l of leads) {
      if (l.isFairgroundMegaExpo) continue;
      const key = (l.originHub || l.country || 'Other').split('(')[0].trim();
      if (!byCountry.has(key)) byCountry.set(key, { name: key, total: 0, will: 0, isArab: l.targetPriority === 'Arab & GCC Priority', isIntl: l.targetPriority === 'International Priority' });
      const st = byCountry.get(key);
      st.total += 1;
      if (S.normalizeStage(l) === 'YAPACAK') st.will += 1;
    }
    const topCountries = Array.from(byCountry.values()).sort((a, b) => (b.isArab - a.isArab) || (b.isIntl - a.isIntl) || (b.total - a.total)).slice(0, 12);
    cg.innerHTML = topCountries.map((c) => `
      <button type="button" class="intel-card cal-country-card" data-country-jump="${S.esc(c.name)}">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span class="badge ${c.isArab ? 'badge-brass' : (c.isIntl ? 'badge-blue' : 'badge-slate')}">${c.isArab ? 'Arab &amp; GCC' : (c.isIntl ? 'International' : 'Domestic')}</span>
          <strong style="font-size:18px;color:var(--ink);">${c.total}</strong>
        </div>
        <h4 style="margin:6px 0 2px;">${S.esc(c.name)}</h4>
        <span class="cell-sub">${c.will} confirmed (YAPACAK)</span>
      </button>
    `).join('');
    cg.querySelectorAll('[data-country-jump]').forEach((b) => b.addEventListener('click', () => {
      $('#searchInput').value = b.dataset.countryJump;
      page = 1;
      switchTab('crm');
      renderAll();
      showToast(`Filtered by Market: ${b.dataset.countryJump}`);
    }));

    // 2. 12-Month Calendar Matrix
    const monthsList = [
      { k: '2026-12', lbl: 'Dec 2026' }, { k: '2027-01', lbl: 'Jan 2027' }, { k: '2027-02', lbl: 'Feb 2027' },
      { k: '2027-03', lbl: 'Mar 2027' }, { k: '2027-04', lbl: 'Apr 2027' }, { k: '2027-05', lbl: 'May 2027' },
      { k: '2027-06', lbl: 'Jun 2027' }, { k: '2027-09', lbl: 'Sep 2027' }, { k: '2027-10', lbl: 'Oct 2027' },
      { k: '2027-11', lbl: 'Nov 2027' }, { k: '2026-10', lbl: 'Oct 2026 (Proof)' }, { k: 'RECURRING', lbl: 'Annual Series' }
    ];
    mg.innerHTML = monthsList.map((m) => {
      const items = leads.filter((l) => !l.isFairgroundMegaExpo && Array.isArray(l.eventMonths) && l.eventMonths.includes(m.k));
      const arabIntl = items.filter((l) => l.targetPriority !== 'Türkiye Enterprise').length;
      return `<button type="button" class="cal-month-card" data-month-jump="${m.k}">
        <span class="cal-m-label mono">${m.lbl}</span>
        <strong>${items.length} events</strong>
        <span class="cell-sub" style="color:var(--brass);">${arabIntl} Arab &amp; Int'l</span>
      </button>`;
    }).join('');
    mg.querySelectorAll('[data-month-jump]').forEach((b) => b.addEventListener('click', () => {
      if (window.ROYAL_SETTINGS) {
        window.ROYAL_SETTINGS.getFacets().eventMonths = new Set([b.dataset.monthJump]);
        window.ROYAL_SETTINGS.setReadinessFlag('hotelCoreOnly', true);
      }
      page = 1;
      switchTab('crm');
      renderAll();
      showToast(`Calendar Month: ${b.dataset.monthJump}`);
    }));

    // 3. Priority Arab & Int'l Daily Call Queue (top 12 reachable hotel leads)
    const queue = leads
      .filter((l) => !l.isFairgroundMegaExpo && l.targetPriority !== 'Türkiye Enterprise' && (l.whatsapp || l.personalEmail || l.corpEmail))
      .sort((a, b) => (Number(b.score) || 0) - (Number(a.score) || 0))
      .slice(0, 12);
    qg.innerHTML = queue.map((l) => {
      const waNum = S.cleanPhone(l.whatsapp);
      return `<div class="intel-card">
        <div>
          <div style="display:flex;justify-content:space-between;gap:6px;margin-bottom:6px;">
            <span class="badge ${l.targetPriority === 'Arab & GCC Priority' ? 'badge-brass' : 'badge-blue'}">${S.esc(l.targetPriority)}</span>
            <span class="score-pill score-high">${Number(l.score) || 0}</span>
          </div>
          <h4>${S.esc(l.company)}</h4>
          <p class="cell-sub">${S.esc(l.country)} · <strong class="mono">${S.esc(l.primaryVenueId || 'VNU-IST-CTY')}</strong> · ${S.esc(l.eventDate || '2027')}</p>
          <p>${S.esc(l.targetVenue || l.pastVenue || 'İstanbul 5★ Hotel')}</p>
        </div>
        <div class="action-row">
          <button class="btn btn-primary btn-sm" onclick="openDrawer('${S.esc(l.id)}')">Open Dossier</button>
          ${waNum ? `<a class="btn btn-emerald btn-sm" href="https://wa.me/${waNum}" target="_blank" rel="noopener">WhatsApp</a>` : ''}
        </div>
      </div>`;
    }).join('');
  }

  window.openProposalPreview = (lead, quote, pitchText) => {
    const modal = $('#proposalModal');
    const body = $('#proposalSheetBody');
    const title = $('#proposalModalTitle');
    if (!modal || !body) return;
    title.textContent = `${lead.orgId || lead.id} — ${lead.company}`;
    body.innerHTML = `
      <div class="prop-header">
        <div>
          <span class="info-eyebrow">ROYAL MICE ISTANBUL · TURNKEY RFP PROPOSAL</span>
          <h2 style="margin:4px 0;">${S.esc(lead.company)}</h2>
          <div class="mono" style="font-size:12px;color:var(--ink-secondary);">${S.esc(lead.orgId || lead.id)} · ${S.esc(lead.eventId || 'EVT-27')} · Venue: ${S.esc(lead.primaryVenueId || 'VNU-IST-CTY')}</div>
        </div>
        <div style="text-align:right;">
          <div class="mono" style="font-size:24px;font-weight:700;color:var(--emerald);">${S.esc(quote.formatted)}</div>
          <span class="cell-sub">${quote.pax} PAX · ${quote.days} Days Turnkey</span>
        </div>
      </div>
      <div class="kv" style="margin:14px 0;">
        <span>Program / Event</span><strong>${S.esc(lead.eventTitle || lead.company)} (${S.esc(lead.eventDate || '2027')})</strong>
        <span>Selected Istanbul Venue</span><strong>${S.esc(lead.targetVenue || lead.pastVenue || 'Istanbul 5★ Conference Hotel')}</strong>
        <span>Format &amp; Setup</span><strong>${S.esc(lead.venueFormat || '5★ Hotel Event')} · ${S.esc(lead.roomSetup || 'Plenary + Breakouts')}</strong>
        <span>Client Contact</span><strong>${S.esc(lead.contactName || 'Events Lead')} (${S.esc(lead.personalEmail || lead.corpEmail || lead.whatsapp || '-')})</strong>
      </div>
      <h4 style="margin:12px 0 6px;">Included Royal MICE Production Scope</h4>
      <ul style="margin:0 0 12px;padding-left:18px;font-size:13px;line-height:1.6;">
        ${(quote.chosen || []).map((it) => `<li><strong>${S.esc(it)}</strong> — End-to-end technical staging, bilingual staff &amp; on-site supervision</li>`).join('')}
      </ul>
      <div style="background:#FFFCF4;border:1px solid var(--brass-border);border-radius:10px;padding:12px;font-size:12.5px;">
        <strong>Tailored Brief Message:</strong>
        <p style="margin:6px 0 0;white-space:pre-line;">${S.esc(pitchText)}</p>
      </div>
    `;
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
    $('#btnCloseProposal').onclick = () => { modal.classList.remove('open'); modal.setAttribute('aria-hidden', 'true'); };
    $('#btnTriggerPrint').onclick = () => window.print();
    $('#btnCopyProposalText').onclick = () => window.copyText(`${lead.company} (${lead.orgId})\nVenue: ${lead.targetVenue} [${lead.primaryVenueId}]\nTotal Estimate (${quote.pax} PAX / ${quote.days}d): ${quote.formatted}\nIncluded: ${(quote.chosen || []).join(', ')}\n\n${pitchText}`, 'Proposal summary copied');
  };

  function renderOsintTab() {
    const target = $('#dorkTargetInput').value.trim() || 'Hilton Bomonti';
    const city = $('#dorkCityInput').value.trim() || 'Istanbul';
    $('#osintMethodsGrid').innerHTML = window.ROYAL_REF.OSINT_METHODS.map((m) => {
      const query = m.template.replaceAll('{target}', target).replaceAll('{city}', city);
      const url = m.engine === 'direct' ? query : `https://www.google.com/search?q=${encodeURIComponent(query)}`;
      return `<div class="intel-card">
        <div><span class="badge badge-brass">${S.esc(m.layer)}</span><h4>${S.esc(m.title)}</h4><p>${S.esc(m.desc)}</p></div>
        <div class="dork-code">${S.esc(query)}</div>
        <div class="action-row"><a class="btn btn-primary btn-sm" href="${S.esc(url)}" target="_blank" rel="noopener">Run Query</a><button class="btn btn-glass btn-sm" onclick='copyText(${JSON.stringify(query)}, "Query copied")'>Copy</button></div>
      </div>`;
    }).join('');
  }

  function renderVenuesTab() {
    const q = ($('#venueSearchInput')?.value || '').trim().toLowerCase();
    const srcList = (Array.isArray(venuesCatalog) && venuesCatalog.length) ? venuesCatalog : (window.ROYAL_REF?.ISTANBUL_VENUES || []);
    const list = srcList.filter((v) => {
      if (activeVenueFilter === 'WORKED' && !v.worked) return false;
      if (activeVenueFilter === 'HOTEL' && v.venueFormat === 'Fairground Mega-Expo (TÜYAP / İFM)') return false;
      if (activeVenueFilter === 'FAIR' && v.venueFormat !== 'Fairground Mega-Expo (TÜYAP / İFM)') return false;
      return !q || `${v.venueId || ''} ${v.corridor || v.cluster || ''} ${v.district || ''} ${v.name} ${v.capacity}`.toLowerCase().includes(q);
    });
    $('#venuesGrid').innerHTML = list.map((v) => {
      const vid = v.venueId || '';
      const hasRel = Boolean(vid && typeof v.leadCount === 'number');
      return `<div class="intel-card">
        <div>
          <div style="display:flex;justify-content:space-between;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
            ${vid ? `<span class="badge badge-blue mono">${S.esc(vid)}</span>` : ''}
            <span class="badge ${v.worked ? 'badge-brass' : 'badge-slate'}">${S.esc(v.worked ? '★ Worked Portfolio' : (v.corridor || v.cluster || 'Istanbul'))}</span>
            ${v.venueFormat === 'Fairground Mega-Expo (TÜYAP / İFM)' ? '<span class="badge badge-did">Fairground</span>' : '<span class="badge badge-will">5★ Hotel / Core</span>'}
          </div>
          <h4>${S.esc(v.name)}</h4>
          ${v.address ? `<p class="cell-sub" style="margin:2px 0 4px;">${S.esc(v.address)}</p>` : ''}
          <p>${S.esc(v.capacity)}</p>
          ${hasRel ? `<div class="venue-metrics-bar">
            <span>Total: <strong>${v.leadCount}</strong></span>
            <span>Arab: <strong style="color:var(--brass);">${v.arabCount}</strong></span>
            <span>Int'l: <strong style="color:var(--sapphire);">${v.intlCount}</strong></span>
            <span>YAPACAK: <strong style="color:var(--emerald);">${v.yapacakCount}</strong></span>
          </div>` : ''}
        </div>
        <div class="action-row" style="justify-content:space-between;align-items:center;">
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${vid ? `<button class="btn btn-primary btn-sm" onclick="filterByVenueId('${S.esc(vid)}')">View Leads (${v.leadCount ?? 0})</button>` : ''}
            <button class="btn btn-glass btn-sm" onclick='launchVenueDork(${JSON.stringify(v.name)})'>Search</button>
            <a class="btn btn-glass btn-sm" href="${S.esc(v.url)}" target="_blank" rel="noopener">Site</a>
          </div>
          ${vid ? `<label style="font-size:11px;display:flex;align-items:center;gap:4px;cursor:pointer;"><input type="checkbox" class="cmp-vnu-chk" value="${S.esc(vid)}" ${compareHotelIds.has(vid) ? 'checked' : ''} /> Compare</label>` : ''}
        </div>
      </div>`;
    }).join('');
    $('#venuesGrid').querySelectorAll('.cmp-vnu-chk').forEach((chk) => chk.addEventListener('change', () => {
      if (chk.checked) {
        if (compareHotelIds.size >= 3) { chk.checked = false; showToast('Select up to 3 hotels to compare'); return; }
        compareHotelIds.add(chk.value);
      } else compareHotelIds.delete(chk.value);
      renderHotelCompareBar();
    }));
    renderHotelCompareBar();
  }

  function renderHotelCompareBar() {
    const bar = $('#hotelCompareBar');
    if (!bar) return;
    if (!compareHotelIds.size) { bar.hidden = true; bar.innerHTML = ''; return; }
    bar.hidden = false;
    const vList = Array.from(compareHotelIds).map((id) => (venuesCatalog || []).find((v) => v.venueId === id)).filter(Boolean);
    bar.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <strong>5★ Hotel Side-by-Side Comparison (${vList.length}/3)</strong>
        <button type="button" class="btn btn-glass btn-sm" id="btnClearHotelCompare">Clear Comparison</button>
      </div>
      <div style="overflow-x:auto;">
        <table class="hotel-compare-table">
          <thead><tr><th>Spec</th>${vList.map((v) => `<th>${S.esc(v.venueId)} · ${S.esc(v.name)}</th>`).join('')}</tr></thead>
          <tbody>
            <tr><td>Corridor &amp; District</td>${vList.map((v) => `<td>${S.esc(v.corridor)} (${S.esc(v.district)})</td>`).join('')}</tr>
            <tr><td>Ballroom / Scale</td>${vList.map((v) => `<td>${S.esc(v.capacity)}</td>`).join('')}</tr>
            <tr><td>Arab / Int'l / Total</td>${vList.map((v) => `<td><strong>${v.arabCount} Arab</strong> · ${v.intlCount} Int'l · ${v.leadCount} Total</td>`).join('')}</tr>
            <tr><td>Worked Track Record</td>${vList.map((v) => `<td>${v.worked ? '★ Worked Royal MICE Hall' : 'Verified 5★ Target'}</td>`).join('')}</tr>
          </tbody>
        </table>
      </div>
    `;
    $('#btnClearHotelCompare')?.addEventListener('click', () => { compareHotelIds.clear(); renderVenuesTab(); });
  }

  window.filterByVenueId = (venueId) => {
    if (!venueId || !window.ROYAL_SETTINGS) return;
    const f = window.ROYAL_SETTINGS.getFacets();
    f.venueIds = new Set([venueId]);
    activeSavedViewId = null;
    page = 1;
    switchTab('crm');
    renderAll();
    showToast(`Filtered Grid by Hotel Entity ${venueId}`);
  };

  window.launchVenueDork = (venueName) => {
    $('#dorkTargetInput').value = venueName.split(',')[0].replace(/\s*\(.*?\)\s*/g, '').trim();
    renderOsintTab();
    switchTab('osint');
    showToast(`Lead Finder updated for "${$('#dorkTargetInput').value}"`);
  };

  function renderGithubTab() {
    if ($('#apiIntegrationsGrid') && window.ROYAL_REF.API_STACK) {
      $('#apiIntegrationsGrid').innerHTML = window.ROYAL_REF.API_STACK.map((s) => `<div class="intel-card"><div><span class="badge badge-blue">${S.esc(s.tag)}</span><h4>${S.esc(s.title)}</h4><p>${S.esc(s.desc)}</p></div></div>`).join('');
    }
    $('#agentsPipeline').innerHTML = window.ROYAL_REF.AGENTS.map((a) => `<div class="agent-box"><strong>${S.esc(a.name)}</strong><span>${S.esc(a.desc)}</span></div>`).join('');
    $('#antigravityGrid').innerHTML = window.ROYAL_REF.ANTIGRAVITY_FEATURES.map((f) => `<div class="intel-card"><div><span class="badge badge-brass">${S.esc(f.tag)}</span><h4>${S.esc(f.name)}</h4><p>${S.esc(f.desc)}</p></div></div>`).join('');
    $('#githubToolsGrid').innerHTML = window.ROYAL_REF.GITHUB_TOOLS.map((g) => `
      <div class="intel-card">
        <div><div style="display:flex;justify-content:space-between;gap:6px;margin-bottom:4px;"><span class="badge badge-blue">${S.esc(g.role)}</span><span class="badge badge-slate">${S.esc(g.lang)}</span></div><h4>${S.esc(g.repo)}</h4><p>${S.esc(g.desc)}</p></div>
        <div class="action-row"><a class="btn btn-emerald btn-sm" href="${S.esc(g.url)}" target="_blank" rel="noopener">GitHub Repo</a><button class="btn btn-glass btn-sm" onclick="copyText('git clone ${S.esc(g.url)}.git', 'git clone copied')">git clone</button></div>
      </div>
    `).join('');
  }

  function renderCmdResults(q) {
    const term = (q || '').trim().toLowerCase();
    const quickActions = [
      { title: 'Venue Map', sub: 'Switch view', action: () => switchTab('map') },
      { title: 'Sales Pipeline (Kanban)', sub: 'Switch view', action: () => switchTab('kanban') },
      { title: 'Stack, APIs & Infrastructure', sub: 'Switch view', action: () => switchTab('github') }
    ].filter((a) => !term || a.title.toLowerCase().includes(term));

    const matches = leads.filter((l) => !term || `${l.company} ${l.micePillar} ${l.miceCategory} ${l.country} ${l.hqAddress} ${l.instagram} ${l.targetVenue} ${l.pastVenue} ${l.corpEmail}`.toLowerCase().includes(term)).slice(0, 14);
    const el = $('#cmdPaletteResults');
    el.innerHTML = [
      ...quickActions.map((a, i) => `<button class="cmd-item" data-cmd-action="${i}"><div><strong>${S.esc(a.title)}</strong><span>${a.sub}</span></div><span class="badge badge-slate">View</span></button>`),
      ...matches.map((l) => `<button class="cmd-item" data-cmd-lead="${S.esc(l.id)}"><div><strong>${S.esc(l.company)}</strong><span>${S.esc(l.micePillar || 'MICE')} · ${S.esc(l.country)} · ${S.esc(l.targetVenue || l.pastVenue || '')}</span></div><span class="badge badge-will">${S.normalizeStage(l)}</span></button>`)
    ].join('');

    el.querySelectorAll('[data-cmd-action]').forEach((b) => b.addEventListener('click', () => {
      quickActions[Number(b.getAttribute('data-cmd-action'))].action();
      closeCmdPalette();
    }));
    el.querySelectorAll('[data-cmd-lead]').forEach((b) => b.addEventListener('click', () => {
      closeCmdPalette();
      window.openDrawer(b.getAttribute('data-cmd-lead'));
    }));
  }

  function openCmdPalette() {
    $('#cmdPaletteModal').classList.add('open');
    $('#cmdPaletteModal').setAttribute('aria-hidden', 'false');
    renderCmdResults('');
    setTimeout(() => $('#cmdPaletteInput').focus(), 40);
  }
  function closeCmdPalette() {
    $('#cmdPaletteModal').classList.remove('open');
    $('#cmdPaletteModal').setAttribute('aria-hidden', 'true');
  }

  function applyDensity(mode) {
    const wrap = $('#gridWrapper');
    wrap.classList.remove('density-compact', 'density-standard', 'density-expanded');
    wrap.classList.add(`density-${mode}`);
    $$('.density-btn').forEach((b) => b.classList.toggle('active', b.dataset.density === mode));
    localStorage.setItem(S.DENSITY_STORAGE_KEY, mode);
  }

  function initSettings() {
    try {
      const savedCols = JSON.parse(localStorage.getItem(S.COLS_STORAGE_KEY) || 'null');
      if (Array.isArray(savedCols) && savedCols.length >= 4) visibleCols = new Set(savedCols);
    } catch (_) { /* ignore */ }
    applyDensity(localStorage.getItem(S.DENSITY_STORAGE_KEY) || 'standard');
    window.ROYAL_GRID.renderColumnStudio(COLUMNS, visibleCols, (id, checked) => {
      if (checked) visibleCols.add(id); else visibleCols.delete(id);
      localStorage.setItem(S.COLS_STORAGE_KEY, JSON.stringify(Array.from(visibleCols)));
      renderTableOnly();
    }, (colId, dir, curOrder) => {
      const idx = curOrder.indexOf(colId);
      const nextIdx = idx + dir;
      if (idx < 0 || nextIdx < 0 || nextIdx >= curOrder.length) return;
      const arr = [...curOrder];
      [arr[idx], arr[nextIdx]] = [arr[nextIdx], arr[idx]];
      if (window.ROYAL_SETTINGS) window.ROYAL_SETTINGS.saveConfig({ columnOrder: arr });
      initSettings();
      renderTableOnly();
    });
    renderLayoutProfilesBar();
  }

  function renderLayoutProfilesBar() {
    const bar = $('#layoutProfilesBar');
    const ST = window.ROYAL_SETTINGS;
    if (!bar || !ST || !ST.getLayouts) return;
    const layouts = ST.getLayouts();
    bar.innerHTML = [
      '<span style="font-size:11px;font-weight:700;color:var(--ink-muted);">SAVED TABLE LAYOUTS:</span>',
      ...layouts.map((ly) => `<button type="button" class="saved-view-chip" data-lyid="${S.esc(ly.id)}">${S.esc(ly.name)}${ly.builtin ? '' : ` <span data-dly="${S.esc(ly.id)}">✕</span>`}</button>`),
      '<button type="button" class="saved-view-chip" id="btnSaveLayoutProfile" style="border-style:dashed;color:var(--sapphire);">+ Save Current Layout</button>'
    ].join('');
    bar.querySelectorAll('[data-lyid]').forEach((b) => b.addEventListener('click', (e) => {
      if (e.target.dataset.dly) { e.stopPropagation(); ST.deleteLayout(e.target.dataset.dly); renderLayoutProfilesBar(); return; }
      const ly = layouts.find((x) => x.id === b.dataset.lyid);
      if (!ly) return;
      visibleCols = new Set(ly.visibleCols);
      localStorage.setItem(S.COLS_STORAGE_KEY, JSON.stringify(ly.visibleCols));
      ST.saveConfig({ columnOrder: ly.columnOrder || [], gridViewMode: ly.viewMode || 'table', defaultPageSize: ly.pageSize ?? 25 });
      pageSize = Number(ly.pageSize ?? 25);
      applyDensity(ly.density || 'standard');
      $$('.viewmode-btn').forEach((vb) => vb.classList.toggle('active', vb.dataset.viewmode === (ly.viewMode || 'table')));
      initSettings();
      renderAll();
      showToast(`Applied layout "${ly.name}"`);
    }));
    $('#btnSaveLayoutProfile')?.addEventListener('click', () => {
      const name = prompt('Save current Columns, Order, Density & View Mode as:', 'My Custom Table Layout');
      if (!name) return;
      const cfg = ST.getConfig();
      ST.saveLayout({
        name,
        visibleCols: Array.from(visibleCols),
        columnOrder: cfg.columnOrder || [],
        pageSize,
        viewMode: cfg.gridViewMode || 'table',
        density: localStorage.getItem(S.DENSITY_STORAGE_KEY) || 'standard'
      });
      renderLayoutProfilesBar();
      showToast(`Layout "${name}" saved`);
    });
  }

  $('#gridSortSelect')?.addEventListener('change', (e) => {
    const [k, d] = String(e.target.value).split(':');
    sortState = { key: k, dir: d || 'desc' };
    page = 1;
    renderTableOnly();
  });
  $$('.viewmode-btn').forEach((btn) => btn.addEventListener('click', () => {
    $$('.viewmode-btn').forEach((b) => b.classList.toggle('active', b === btn));
    if (window.ROYAL_SETTINGS) window.ROYAL_SETTINGS.saveConfig({ gridViewMode: btn.dataset.viewmode });
    renderTableOnly();
  }));
  $('#btnResetColOrder')?.addEventListener('click', () => {
    if (window.ROYAL_SETTINGS) window.ROYAL_SETTINGS.saveConfig({ columnOrder: [] });
    initSettings();
    renderTableOnly();
    showToast('Column order restored');
  });
  $$('#venueFilterPills [data-vf]').forEach((b) => b.addEventListener('click', () => {
    $$('#venueFilterPills [data-vf]').forEach((x) => x.classList.toggle('active', x === b));
    activeVenueFilter = b.dataset.vf;
    renderVenuesTab();
  }));

  // Wire UI Events
  $$('.nav-tab').forEach((btn) => btn.addEventListener('click', () => switchTab(btn.dataset.tab)));
  $$('.smart-pill').forEach((pill) => pill.addEventListener('click', () => setSmartView(pill.dataset.view)));
  $$('.mice-pill').forEach((btn) => btn.addEventListener('click', () => {
    activeMicePillar = btn.dataset.pillar;
    page = 1;
    renderAll();
  }));

  let searchTimer = null;
  $('#searchInput').addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => { page = 1; renderTableOnly(); }, 110);
  });
  ['#filterSegment', '#filterStage', '#filterStatus', '#filterMiceCat'].forEach((id) => {
    $(id)?.addEventListener('change', () => { page = 1; renderTableOnly(); });
  });
  $('#filterMinScore').addEventListener('input', (e) => { $('#minScoreVal').textContent = e.target.value; page = 1; renderTableOnly(); });

  $('#btnResetFilters').addEventListener('click', () => {
    $('#searchInput').value = '';
    $('#filterSegment').value = 'ALL';
    $('#filterStage').value = 'ALL';
    $('#filterStatus').value = 'ALL';
    if ($('#filterMiceCat')) $('#filterMiceCat').value = 'ALL';
    $('#filterMinScore').value = 0;
    $('#minScoreVal').textContent = '0';
    activeMicePillar = 'ALL'; activeTimeBucket = null; activeCluster = null; activeChannel = null; activeSavedViewId = null;
    if (window.ROYAL_SETTINGS) window.ROYAL_SETTINGS.resetFacets();
    page = 1;
    setSmartView('ALL');
  });

  $('#btnToggleFacets')?.addEventListener('click', () => {
    const p = $('#advancedFilterPanel');
    if (!p) return;
    p.hidden = !p.hidden;
    if (!p.hidden) renderFacetStudio();
  });

  const openSettings = () => { renderSettingsModal(); $('#settingsModal').classList.add('open'); $('#settingsModal').setAttribute('aria-hidden', 'false'); };
  const closeSettings = () => { $('#settingsModal').classList.remove('open'); $('#settingsModal').setAttribute('aria-hidden', 'true'); };
  $('#btnOpenSettings')?.addEventListener('click', openSettings);
  $('#btnCloseSettings')?.addEventListener('click', closeSettings);
  $$('#settingsTabs .smart-pill').forEach((t) => t.addEventListener('click', () => { activeSettingsTab = t.dataset.stab; renderSettingsModal(); }));

  $('#btnResetTimelineFilter').addEventListener('click', () => { activeTimeBucket = null; renderAll(); });
  $('#btnResetClusterFilter').addEventListener('click', () => { activeCluster = null; renderAll(); });
  $('#btnResetChannelFilter').addEventListener('click', () => { activeChannel = null; renderAll(); });

  $('#btnToggleInfographics').addEventListener('click', () => {
    const deck = $('#infographicDeck');
    const hidden = deck.style.display === 'none';
    deck.style.display = hidden ? 'grid' : 'none';
    $('#btnToggleInfographics').textContent = hidden ? 'Collapse' : 'Show Charts';
  });

  $('#btnColumnStudio').addEventListener('click', () => { $('#columnStudio').hidden = !$('#columnStudio').hidden; });
  $('#btnCloseColumnStudio').addEventListener('click', () => { $('#columnStudio').hidden = true; });
  $$('.preset-btn').forEach((btn) => btn.addEventListener('click', () => {
    $$('.preset-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    visibleCols = new Set(COLUMN_PRESETS[btn.dataset.preset] || COLUMN_PRESETS.all);
    localStorage.setItem(S.COLS_STORAGE_KEY, JSON.stringify(Array.from(visibleCols)));
    initSettings();
    renderTableOnly();
  }));
  $$('.density-btn').forEach((btn) => btn.addEventListener('click', () => applyDensity(btn.dataset.density)));

  $('#bulkStatusSelect').addEventListener('change', (e) => {
    const val = e.target.value; if (!val) return;
    leads.forEach((l) => { if (selectedIds.has(l.id)) l.status = val; });
    e.target.value = ''; saveLeads(); showToast(`${selectedIds.size} accounts → ${val}`);
  });
  $('#btnBulkCopyEmails').addEventListener('click', () => {
    const mails = leads.filter((l) => selectedIds.has(l.id)).map((l) => l.personalEmail || l.corpEmail || l.email).filter(Boolean);
    if (!mails.length) { showToast('Seçili satırlarda e-posta bulunamadı'); return; }
    window.copyText(mails.join(', '), `${mails.length} emails copied`);
  });
  $('#btnBulkExportCsv').addEventListener('click', () => {
    const sel = leads.filter((l) => selectedIds.has(l.id));
    S.downloadCsv(sel, `Royal_MICE_Selected_${sel.length}.csv`);
    showToast(`${sel.length} selected accounts exported`);
  });
  $('#btnClearSelection').addEventListener('click', () => { selectedIds.clear(); renderTableOnly(); });

  $('#btnCmdPalette').addEventListener('click', openCmdPalette);
  $('#btnCloseCmdPalette').addEventListener('click', closeCmdPalette);
  $('#cmdPaletteInput').addEventListener('input', (e) => renderCmdResults(e.target.value));
  window.addEventListener('keydown', (e) => {
    const tag = (document.activeElement?.tagName || '').toLowerCase();
    const typing = tag === 'input' || tag === 'textarea' || tag === 'select';
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openCmdPalette(); }
    if (!typing && e.key === '/') { e.preventDefault(); $('#searchInput')?.focus(); }
    if (!typing && (e.key === 'j' || e.key === 'ArrowDown')) { if (window.ROYAL_GRID?.stepSplitSelection(1)) e.preventDefault(); }
    if (!typing && (e.key === 'k' || e.key === 'ArrowUp')) { if (window.ROYAL_GRID?.stepSplitSelection(-1)) e.preventDefault(); }
    if (!typing && e.key === ']') { page += 1; renderTableOnly(); }
    if (!typing && e.key === '[') { page = Math.max(1, page - 1); renderTableOnly(); }
    if (!typing && /^[1-7]$/.test(e.key)) {
      const tabs = ['crm', 'calendar', 'map', 'kanban', 'osint', 'venues', 'github'];
      const t = tabs[Number(e.key) - 1];
      if (t) switchTab(t);
    }
    if (e.key === 'Escape') {
      closeCmdPalette(); closeSettings();
      $('#proposalModal')?.classList.remove('open');
      window.ROYAL_DRAWER.close(); window.ROYAL_MOBILE?.closeSheet();
    }
  });

  $('#btnCloseDrawer').addEventListener('click', window.ROYAL_DRAWER.close);
  $('#drawerBackdrop').addEventListener('click', window.ROYAL_DRAWER.close);
  $('#btnExportCsv').addEventListener('click', () => { S.downloadCsv(getFilteredLeads(), `Royal_MICE_v8_CRM_${new Date().toISOString().slice(0, 10)}.csv`); showToast('Excel CSV exported'); });
  $('#btnExportJson').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(leads, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = `royalmice-leads-${new Date().toISOString().slice(0, 10)}.json`; a.click();
    showToast('JSON exported');
  });
  $('#fileImport').addEventListener('change', (e) => {
    const file = e.target.files[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(String(ev.target.result || ''));
        if (Array.isArray(parsed)) { leads = [...parsed, ...leads]; saveLeads(); showToast(`${parsed.length} leads imported`); }
      } catch (_) { showToast('Invalid JSON file'); }
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  });

  const openModal = () => { $('#leadModal').classList.add('open'); $('#leadModal').setAttribute('aria-hidden', 'false'); };
  const closeModal = () => { $('#leadModal').classList.remove('open'); $('#leadModal').setAttribute('aria-hidden', 'true'); };
  $('#btnAddLead').addEventListener('click', openModal);
  $('#btnCloseModal').addEventListener('click', closeModal);
  $('#btnCancelModal').addEventListener('click', closeModal);

  $('#leadForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const corpEmail = fd.get('corpEmail') || '', personalEmail = fd.get('personalEmail') || '';
    const pillar = fd.get('micePillar') || 'Conferences';
    const seg = fd.get('segment') || 'GCC & Gulf Markets';
    const stageVal = fd.get('eventStage') || 'YAPACAK';
    const budgetTierStr = fd.get('budgetTier') || 'Full Turnkey ($45K–$100K)';
    const geoMap = {
      'GCC & Gulf Markets': 'GCC & Gulf', 'MENA & Levant': 'MENA & Levant', 'Europe & UK': 'Europe & UK',
      'Global & APAC': 'Americas & APAC', 'Türkiye Enterprise': 'Türkiye'
    };
    const geoRegion = geoMap[seg] || (/türkiye|turkey|istanbul/i.test(fd.get('country') || '') ? 'Türkiye' : 'GCC & Gulf');
    const budgetBand = /100k|120k|enterprise/i.test(budgetTierStr) ? 'enterprise' : /mid/i.test(budgetTierStr) ? 'midscale' : /boutique/i.test(budgetTierStr) ? 'boutique' : 'turnkey';
    const bookingWindow = stageVal === 'YAPACAK' ? 'Immediate · Q4 2026–Q1 2027' : stageVal === 'YAPTI' ? 'Alumni · Past Proof' : 'Strategic Prospect';
    const seqNum = leads.length + 101;
    const isArab = geoRegion === 'GCC & Gulf' || geoRegion === 'MENA & Levant';
    const isIntl = !isArab && geoRegion !== 'Türkiye';
    const targetPriority = isArab ? 'Arab & GCC Priority' : (isIntl ? 'International Priority' : 'Türkiye Enterprise');
    leads.unshift({
      id: `lead-${Date.now()}`, orgId: `ORG-${isArab ? 'AE' : isIntl ? 'GL' : 'TR'}-${seqNum}`,
      eventId: `EVT-27-${seqNum}`, primaryVenueId: 'VNU-IST-CTY', venueIds: ['VNU-IST-CTY'], targetPriority,
      score: Number(fd.get('score')) || 82, eventStage: stageVal,
      micePillar: pillar, miceCategory: fd.get('miceCategory') || 'Executive Summits & Business Forums',
      paxTier: fd.get('paxTier') || 'Mid · 150–400 PAX', roomSetup: fd.get('roomSetup') || 'Plenary + Breakouts',
      budgetTier: budgetTierStr, budgetBand, paxBand: 'mid', budgetEstimateUsd: budgetBand === 'enterprise' ? 120000 : 65000,
      leadTime: fd.get('leadTime') || '3–6 Months Out', rfpScope: ['Venue Sourcing', 'AV & LED Stage', 'Simultaneous'],
      company: fd.get('company'), country: fd.get('country'), language: fd.get('language'), segment: seg, geoRegion,
      subSegment: fd.get('vertical') || seg, buyerPersona: 'Corporate Events Desk', serviceDemand: 'LED Stage & Full AV',
      venueCorridor: 'Congress Valley · Bomonti & ICC', bookingWindow,
      venueFormat: pillar === 'Exhibitions' ? '5★ Hotel Boutique Expo & Showcase' : '5★ Hotel & Ballroom Events',
      isFairgroundMegaExpo: false,
      vertical: fd.get('vertical'), hqAddress: fd.get('hqAddress'), pastVenue: fd.get('pastVenue'), targetVenue: fd.get('targetVenue'),
      venue: fd.get('targetVenue') || fd.get('pastVenue') || '', eventTitle: fd.get('eventTitle'), eventDate: fd.get('eventDate') || '2027',
      frequency: fd.get('frequency'), contactName: fd.get('contactName'), contactTitle: fd.get('contactTitle'),
      corpEmail, email: corpEmail || personalEmail, personalEmail, emailVerified: Boolean(corpEmail || personalEmail),
      whatsapp: fd.get('whatsapp'), altPhone: fd.get('altPhone'), waBusiness: Boolean(fd.get('whatsapp')),
      instagram: fd.get('instagram'), tiktok: fd.get('tiktok'), facebook: fd.get('facebook'), linkedin: fd.get('linkedin'), youtube: fd.get('youtube'),
      whyTurkey: fd.get('whyTurkey'), productionNeed: fd.get('productionNeed'), hookTr: fd.get('hookTr'), hookAr: fd.get('hookTr'),
      mapLat: 41.0468, mapLng: 28.9885, mapCluster: 'İstanbul Merkez / Kongre Vadisi', originLat: 25.2048, originLng: 55.2708,
      originHub: fd.get('country'), sources: fd.get('sourceLabel') ? [{ label: fd.get('sourceLabel'), url: fd.get('sourceUrl') || 'https://royalmice.net' }] : [],
      status: 'New Lead', notes: ''
    });
    saveLeads(); e.target.reset(); closeModal(); showToast('New account added to pipeline');
  });

  $('#dorkTargetInput').addEventListener('input', renderOsintTab);
  $('#dorkCityInput').addEventListener('input', renderOsintTab);
  $('#venueSearchInput').addEventListener('input', renderVenuesTab);
  window.addEventListener('scroll', () => $('#topBar')?.classList.toggle('scrolled', window.scrollY > 18), { passive: true });

  if (window.ROYAL_MAP) window.ROYAL_MAP.bindControls(() => leads);
  if (window.ROYAL_MOBILE) window.ROYAL_MOBILE.bind({ getLeads: () => leads, onMoveStatus: moveLeadStatus, onOpenAddModal: openModal, onConfigChange: () => renderAll() });
  initSettings();
  renderOsintTab();
  renderVenuesTab();
  renderGithubTab();
  applyHash();
  initLeads();
})();
