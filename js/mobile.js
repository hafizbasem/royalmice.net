/* ==========================================================================
   Royal MICE v8 — Independent Native-Style Mobile App Experience (<= 768px)
   Separate card feed, bottom tab bar, swipeable M-I-C-E chips & iOS bottom sheet
   ========================================================================== */
window.ROYAL_MOBILE = (() => {
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));

  let activeScreen = 'leads'; // 'leads' | 'map' | 'pipeline' | 'mice' | 'venues'
  let activeChip = 'ALL';
  let activePipeLane = 'New Lead';
  let limitCount = 20;
  let sheetLeadId = null;

  const isMobileViewport = () => window.innerWidth <= 768;

  function getMobileLeads(allLeads) {
    const S = window.ROYAL_STORE;
    const q = ($('#mSearchInput')?.value || '').trim().toLowerCase();
    return allLeads.filter((l) => {
      if (activeChip === 'Meetings' || activeChip === 'Incentives' || activeChip === 'Conferences' || activeChip === 'Exhibitions') {
        if (l.micePillar !== activeChip) return false;
      } else if (activeChip === 'WORKED_VENUES') {
        if (!l.isWorkedVenue) return false;
      } else if (activeChip === 'YAPACAK') {
        if (S.normalizeStage(l) !== 'YAPACAK') return false;
      } else if (activeChip === 'YAPABILIR') {
        if (S.normalizeStage(l) !== 'YAPABİLİR') return false;
      } else if (activeChip === 'P0-ARAP') {
        if (l.segment !== 'P0-ARAP') return false;
      } else if (activeChip === 'WA') {
        if (S.cleanPhone(l.whatsapp).length < 7) return false;
      }

      if (q) {
        const hay = `${l.company} ${l.country} ${l.micePillar} ${l.miceCategory} ${l.targetVenue} ${l.pastVenue} ${l.hqAddress} ${l.whatsapp} ${l.corpEmail}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderLeadsScreen(allLeads) {
    const listEl = $('#mCardsFeed');
    if (!listEl) return;
    const S = window.ROYAL_STORE;
    const esc = S.esc;
    const filtered = getMobileLeads(allLeads);
    $('#mLeadCountBadge').textContent = `${filtered.length}`;
    const slice = filtered.slice(0, limitCount);

    if (slice.length === 0) {
      listEl.innerHTML = `<div class="m-empty-box"><strong>Sonuç bulunamadı</strong><span>Filtreyi veya aramayı temizleyerek tüm ${allLeads.length} kurumu görebilirsiniz.</span></div>`;
      return;
    }

    listEl.innerHTML = slice.map((l) => {
      const stg = S.normalizeStage(l);
      const stgCls = stg === 'YAPACAK' ? 'badge-will' : stg === 'YAPABİLİR' ? 'badge-can' : 'badge-did';
      const waNum = S.cleanPhone(l.whatsapp);
      const mail = l.personalEmail || l.corpEmail || l.email || '';
      const waHref = waNum ? `https://wa.me/${waNum}?text=${encodeURIComponent(l.hookAr || l.hookTr || '')}` : '';
      return `
        <article class="m-lead-card" data-m-id="${esc(l.id)}">
          <div class="m-card-top">
            <div class="m-badges">
              <span class="badge ${S.miceBadgeClass(l.micePillar)}">${esc(l.micePillar || 'Meetings')}</span>
              <span class="badge ${stgCls}">${stg}</span>
              ${l.workedVenueMatch ? '<span class="badge badge-brass">★ Worked</span>' : (l.segment === 'P0-ARAP' ? '<span class="badge badge-brass">P0</span>' : '')}
            </div>
            <span class="m-score-badge">${Number(l.score) || 0}</span>
          </div>

          <h3 class="m-card-title">${esc(l.company)}</h3>
          <div class="m-card-sub">${esc(l.country)} · <span class="mono">${esc(l.eventDate || '2026–2027')}</span></div>

          <div class="m-card-venue">
            ${S.SVG_ICONS.pin}
            <span>${esc(l.targetVenue || l.pastVenue || 'İstanbul')}</span>
          </div>

          <div class="m-planner-line">
            <span>${esc(l.paxTier || 'Mid · PAX')}</span>
            <span>·</span>
            <span>${esc(l.budgetTier || 'Tier 2')}</span>
          </div>

          <div class="m-card-actions" onclick="event.stopPropagation()">
            ${waHref ? `<a class="m-act-btn wa" href="${waHref}" target="_blank" rel="noopener">${S.SVG_ICONS.wa} WA</a>` : `<button class="m-act-btn disabled" disabled>${S.SVG_ICONS.wa} —</button>`}
            ${mail ? `<a class="m-act-btn mail" href="mailto:${esc(mail)}">${S.SVG_ICONS.mail} Mail</a>` : `<button class="m-act-btn disabled" disabled>Mail</button>`}
            <button class="m-act-btn detail" data-m-open="${esc(l.id)}">Dossier ›</button>
          </div>
        </article>
      `;
    }).join('') + (filtered.length > slice.length
      ? `<button class="btn btn-glass m-load-more" id="mBtnLoadMore">Load More (${slice.length} / ${filtered.length})</button>`
      : '');

    listEl.querySelectorAll('.m-lead-card').forEach((card) => {
      card.addEventListener('click', () => openSheet(allLeads.find((x) => x.id === card.dataset.mId), allLeads));
    });
    listEl.querySelectorAll('[data-m-open]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        openSheet(allLeads.find((x) => x.id === btn.dataset.mOpen), allLeads);
      });
    });
    const moreBtn = $('#mBtnLoadMore');
    if (moreBtn) moreBtn.addEventListener('click', () => { limitCount += 25; renderLeadsScreen(allLeads); });
  }

  function renderPipelineScreen(allLeads, onMoveStatus) {
    const el = $('#mPipelineFeed');
    const lanesBar = $('#mPipelineLanes');
    if (!el || !lanesBar) return;
    const S = window.ROYAL_STORE;
    const lanes = window.ROYAL_PIPELINE ? window.ROYAL_PIPELINE.LANES : [];

    lanesBar.innerHTML = lanes.map((ln) => {
      const cnt = allLeads.filter((l) => S.normalizeStatus(l.status) === ln.id).length;
      return `<button class="smart-pill ${activePipeLane === ln.id ? 'active' : ''}" data-mlane="${S.esc(ln.id)}">${S.esc(ln.title)} (${cnt})</button>`;
    }).join('');
    lanesBar.querySelectorAll('[data-mlane]').forEach((b) => b.addEventListener('click', () => {
      activePipeLane = b.dataset.mlane;
      renderPipelineScreen(allLeads, onMoveStatus);
    }));

    const items = allLeads.filter((l) => S.normalizeStatus(l.status) === activePipeLane).slice(0, 35);
    el.innerHTML = items.length ? items.map((l) => `
      <div class="m-lead-card" data-mpipe-id="${S.esc(l.id)}">
        <div class="m-card-top">
          <span class="badge ${S.miceBadgeClass(l.micePillar)}">${S.esc(l.micePillar || 'Meetings')}</span>
          <span class="badge badge-will">${S.normalizeStage(l)} · ${l.score || 0}</span>
        </div>
        <h3 class="m-card-title">${S.esc(l.company)}</h3>
        <div class="m-card-sub">${S.esc(l.targetVenue || l.pastVenue || 'İstanbul')}</div>
        <div class="m-card-actions" onclick="event.stopPropagation()">
          <select class="inline-status m-stage-select" data-mid="${S.esc(l.id)}">
            ${lanes.map((x) => `<option value="${S.esc(x.id)}" ${x.id === activePipeLane ? 'selected' : ''}>${S.esc(x.title)}</option>`).join('')}
          </select>
          <button class="m-act-btn detail" data-mp-open="${S.esc(l.id)}">Dossier ›</button>
        </div>
      </div>
    `).join('') : `<div class="m-empty-box"><strong>"${S.esc(activePipeLane)}" aşamasında kayıt yok</strong><span>Diğer aşama sekmelerine geçin veya kart üzerinden durum değiştirin.</span></div>`;

    el.querySelectorAll('.m-stage-select').forEach((sel) => sel.addEventListener('change', (e) => {
      onMoveStatus(e.target.dataset.mid, e.target.value);
    }));
    el.querySelectorAll('[data-mp-open]').forEach((b) => b.addEventListener('click', () => {
      openSheet(allLeads.find((x) => x.id === b.dataset.mpOpen), allLeads);
    }));
  }

  function renderMiceOverview(allLeads) {
    const el = $('#mOverviewFeed');
    if (!el) return;
    const S = window.ROYAL_STORE;
    const pillarCards = S.MICE_PILLARS.map((p) => {
      const sub = allLeads.filter((l) => l.micePillar === p);
      const will = sub.filter((l) => S.normalizeStage(l) === 'YAPACAK').length;
      return `
        <button class="m-pillar-card" data-jump-pillar="${S.esc(p)}">
          <span class="badge ${S.miceBadgeClass(p)}">${S.esc(p)}</span>
          <strong>${sub.length}</strong>
          <small>${will} Confirmed · Tap to Filter →</small>
        </button>
      `;
    }).join('');

    const hqPct = Math.round(allLeads.filter((l) => !S.isBlank(l.hqAddress)).length * 100 / Math.max(1, allLeads.length));
    const srcPct = Math.round(allLeads.filter((l) => S.getSources(l).length >= 2).length * 100 / Math.max(1, allLeads.length));
    const waCnt = allLeads.filter((l) => S.cleanPhone(l.whatsapp).length >= 7).length;

    el.innerHTML = `
      <div class="m-section-title">M · I · C · E Categories</div>
      <div class="m-pillar-grid">${pillarCards}</div>
      <div class="m-section-title" style="margin-top:14px;">Readiness Snapshot (${allLeads.length} Accounts)</div>
      <div class="m-stat-list">
        <div><span>HQ Addresses Verified</span><strong>%${hqPct}</strong></div>
        <div><span>2+ HTTP Proof Sources</span><strong>%${srcPct}</strong></div>
        <div><span>Direct WhatsApp Numbers</span><strong>${waCnt}</strong></div>
        <div><span>Worked Royal MICE Halls</span><strong>${allLeads.filter((l) => l.isWorkedVenue).length}</strong></div>
        <div><span>MENA / Arab Desk (P0)</span><strong>${allLeads.filter((l) => l.segment === 'P0-ARAP').length}</strong></div>
      </div>
    `;

    el.querySelectorAll('[data-jump-pillar]').forEach((btn) => btn.addEventListener('click', () => {
      activeChip = btn.dataset.jumpPillar;
      limitCount = 20;
      $$('.m-chip').forEach((c) => c.classList.toggle('active', c.dataset.mchip === activeChip));
      switchScreen('leads', allLeads);
    }));
  }

  function renderVenuesMobile() {
    const el = $('#mVenuesFeed');
    if (!el || !window.ROYAL_REF) return;
    const S = window.ROYAL_STORE;
    el.innerHTML = window.ROYAL_REF.ISTANBUL_VENUES.map((v) => `
      <div class="m-lead-card">
        <div class="m-card-top">
          <span class="badge badge-brass">${S.esc(v.cluster)}</span>
          <span class="badge badge-will">${S.esc(v.verify)}</span>
        </div>
        <h3 class="m-card-title">${S.esc(v.name)}</h3>
        <div class="m-card-sub">${S.esc(v.capacity)}</div>
        <div class="m-card-actions">
          <a class="m-act-btn detail" href="${S.esc(v.url)}" target="_blank" rel="noopener">Official Site ↗</a>
        </div>
      </div>
    `).join('');
  }

  function openSheet(lead, allLeads, onMoveStatus, onFocusMap) {
    if (!lead) return;
    const S = window.ROYAL_STORE;
    sheetLeadId = lead.id;
    const esc = S.esc;
    const waNum = S.cleanPhone(lead.whatsapp);
    const mail = lead.personalEmail || lead.corpEmail || lead.email || '';
    const srcs = S.getSources(lead);
    const curSt = S.normalizeStatus(lead.status);
    const lanes = window.ROYAL_PIPELINE ? window.ROYAL_PIPELINE.LANES : [];
    const pitch = window.ROYAL_DRAWER ? window.ROYAL_DRAWER.composeStudioMessage(lead, lead.segment === 'P0-ARAP' ? 'AR' : lead.segment === 'P2-TR' ? 'TR' : 'EN', 'wa', lead.rfpScope || []) : (lead.hookAr || lead.hookTr || '');

    $('#mSheetBadges').innerHTML = `
      <span class="badge ${S.miceBadgeClass(lead.micePillar)}">${esc(lead.micePillar || 'MICE')}</span>
      <span class="badge badge-will">${S.normalizeStage(lead)} · ${lead.score || 0}</span>
      ${lead.workedVenueMatch ? `<span class="badge badge-brass">★ ${esc(lead.workedVenueMatch)}</span>` : ''}
    `;
    $('#mSheetTitle').textContent = lead.company;

    $('#mSheetBody').innerHTML = `
      <div class="m-sheet-section">
        <span class="m-sheet-eyebrow">PLANNER SPECS &amp; RFP SCOPE</span>
        <div class="m-spec-rows">
          <div><span>Category</span><strong>${esc(lead.miceCategory || '-')}</strong></div>
          <div><span>PAX Tier</span><strong>${esc(lead.paxTier || '-')}</strong></div>
          <div><span>Room Setup</span><strong>${esc(lead.roomSetup || '-')}</strong></div>
          <div><span>Budget &amp; Horizon</span><strong>${esc(lead.budgetTier || '-')} · ${esc(lead.leadTime || '-')}</strong></div>
        </div>
      </div>

      <div class="m-sheet-section">
        <span class="m-sheet-eyebrow">VENUES &amp; HQ ADDRESS</span>
        <div class="m-spec-rows">
          <div><span>Past Venue</span><strong>${esc(lead.pastVenue || '—')}</strong></div>
          <div><span>Target Venue</span><strong>${esc(lead.targetVenue || 'İstanbul')}</strong></div>
          <div><span>HQ Address</span><strong>${esc(lead.hqAddress || '—')}</strong></div>
          <div><span>Event &amp; Dates</span><strong>${esc(lead.eventTitle || '-')} (${esc(lead.eventDate || '-')})</strong></div>
        </div>
        <button class="btn btn-glass btn-sm" id="mSheetMapBtn" style="margin-top:8px;width:100%;justify-content:center;">${S.SVG_ICONS.pin} Locate on Map</button>
      </div>

      <div class="m-sheet-section">
        <span class="m-sheet-eyebrow">DIRECT CONTACTS &amp; PIPELINE STAGE</span>
        <div class="m-spec-rows">
          <div><span>Contact</span><strong>${esc(lead.contactName || '-')}</strong></div>
          <div><span>Direct / Corp Mail</span><strong class="mono">${esc(mail || '—')}</strong></div>
          <div><span>WhatsApp</span><strong class="mono">${esc(lead.whatsapp || '—')}</strong></div>
        </div>
        <select class="inline-status" id="mSheetStageSel" style="width:100%;margin-top:8px;padding:8px 10px;">
          ${lanes.map((x) => `<option value="${esc(x.id)}" ${x.id === curSt ? 'selected' : ''}>${esc(x.title)}</option>`).join('')}
        </select>
      </div>

      <div class="m-sheet-section">
        <span class="m-sheet-eyebrow">QUICK PITCH &amp; PROOF SOURCES (${srcs.length})</span>
        <textarea id="mSheetPitchBox" rows="3" style="width:100%;border:1px solid var(--brass-border);background:#FFFCF4;border-radius:10px;padding:9px;font-size:12px;">${esc(pitch)}</textarea>
        <div class="m-sheet-cta-row">
          ${waNum ? `<a class="btn btn-emerald" id="mSheetWaBtn" href="https://wa.me/${waNum}?text=${encodeURIComponent(pitch)}" target="_blank" rel="noopener">Send WhatsApp</a>` : ''}
          ${mail ? `<a class="btn btn-primary" href="mailto:${esc(mail)}?subject=${encodeURIComponent('Royal MICE Istanbul — ' + lead.company)}&body=${encodeURIComponent(pitch)}">Send Email</a>` : ''}
        </div>
        <div class="source-chips" style="margin-top:10px;">
          ${srcs.map((s) => `<a class="source-chip" href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.label)} ↗</a>`).join('')}
        </div>
      </div>
    `;

    $('#mSheetPitchBox')?.addEventListener('input', (e) => {
      const wa = $('#mSheetWaBtn');
      if (wa && waNum) wa.href = `https://wa.me/${waNum}?text=${encodeURIComponent(e.target.value)}`;
    });
    $('#mSheetStageSel')?.addEventListener('change', (e) => {
      if (window._royalMobileMoveStatus) window._royalMobileMoveStatus(lead.id, e.target.value);
    });
    // Mobile Map focus (after switchScreen renders Leaflet container)
    $('#mSheetMapBtn')?.addEventListener('click', () => {
      closeSheet();
      switchScreen('map', allLeads, undefined, true);
      setTimeout(() => {
        if (window.ROYAL_MAP && window.ROYAL_MAP.focusLead) window.ROYAL_MAP.focusLead(allLeads, lead);
      }, 90);
    });

    $('#mLeadSheet').classList.add('open');
    $('#mSheetBackdrop').classList.add('open');
    $('#mLeadSheet').setAttribute('aria-hidden', 'false');
  }

  function closeSheet() {
    $('#mLeadSheet')?.classList.remove('open');
    $('#mSheetBackdrop')?.classList.remove('open');
    $('#mLeadSheet')?.setAttribute('aria-hidden', 'true');
    sheetLeadId = null;
  }

  function switchScreen(screen, allLeads, onMoveStatus, skipMapRender = false) {
    activeScreen = screen;
    const titles = { leads: 'Royal MICE · Leads', map: 'Istanbul Venue Map', pipeline: 'Sales Pipeline', mice: 'MICE Overview', venues: 'Istanbul Venues' };
    if ($('#mHeaderTitle')) $('#mHeaderTitle').textContent = titles[screen] || 'Royal MICE';

    $$('.m-nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.mscreen === screen));
    $$('.m-screen').forEach((s) => s.classList.toggle('active', s.id === `m-screen-${screen}`));

    const screensWrap = $('.m-screens');
    if (screensWrap) screensWrap.style.display = (isMobileViewport() && screen === 'map') ? 'none' : '';

    // When switching to Mobile Map, toggle desktop #tab-map into fullscreen mobile mode cleanly
    const tabMap = $('#tab-map');
    if (tabMap) {
      tabMap.classList.toggle('mobile-map-active', isMobileViewport() && screen === 'map');
      if (screen === 'map' && !skipMapRender && window.ROYAL_MAP) {
        setTimeout(() => window.ROYAL_MAP.render(allLeads), 70);
      }
    }
    if (screen === 'leads') renderLeadsScreen(allLeads);
    if (screen === 'pipeline' && onMoveStatus) renderPipelineScreen(allLeads, onMoveStatus);
    if (screen === 'mice') renderMiceOverview(allLeads);
    if (screen === 'venues') renderVenuesMobile();
  }

  function bind({ getLeads, onMoveStatus, onOpenAddModal }) {
    window._royalMobileMoveStatus = onMoveStatus;
    $$('.m-nav-btn').forEach((b) => b.addEventListener('click', () => switchScreen(b.dataset.mscreen, getLeads(), onMoveStatus)));
    $$('.m-chip').forEach((c) => c.addEventListener('click', () => {
      $$('.m-chip').forEach((x) => x.classList.remove('active'));
      c.classList.add('active');
      activeChip = c.dataset.mchip;
      limitCount = 20;
      renderLeadsScreen(getLeads());
    }));
    let timer = null;
    $('#mSearchInput')?.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(() => { limitCount = 20; renderLeadsScreen(getLeads()); }, 110);
    });
    $('#mBtnCloseSheet')?.addEventListener('click', closeSheet);
    $('#mSheetBackdrop')?.addEventListener('click', closeSheet);
    $('#mBtnAdd')?.addEventListener('click', onOpenAddModal);
    window.addEventListener('resize', () => {
      const tabMap = $('#tab-map');
      if (tabMap) tabMap.classList.toggle('mobile-map-active', isMobileViewport() && activeScreen === 'map');
    });
  }

  function renderAll(allLeads, onMoveStatus) {
    renderLeadsScreen(allLeads);
    if (activeScreen === 'pipeline') renderPipelineScreen(allLeads, onMoveStatus);
    if (activeScreen === 'mice') renderMiceOverview(allLeads);
    if (activeScreen === 'venues') renderVenuesMobile();
  }

  return {
    bind,
    renderAll,
    switchScreen,
    closeSheet,
    openSheetById: (id, allLeads) => openSheet(allLeads.find((x) => x.id === id), allLeads),
    getActiveScreen: () => activeScreen
  };
})();
