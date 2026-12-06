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
    const base = window.ROYAL_QUERY ? window.ROYAL_QUERY.filterAndSort(allLeads) : allLeads;
    const q = ($('#mSearchInput')?.value || '').trim().toLowerCase();
    return base.filter((l) => {
      if (activeChip === 'Meetings' || activeChip === 'Incentives' || activeChip === 'Conferences' || activeChip === 'Exhibitions') {
        if (l.micePillar !== activeChip) return false;
      } else if (activeChip === 'ARAB_INTL') {
        if (l.targetPriority === 'Türkiye Enterprise' && l.geoRegion === 'Türkiye') return false;
      } else if (activeChip === 'HOTEL_CORE') {
        if (l.isFairgroundMegaExpo || l.venueFormat === 'Fairground Mega-Expo (TÜYAP / İFM)') return false;
      } else if (activeChip === 'HOTEL_EXPO') {
        if (l.venueFormat !== '5★ Hotel Boutique Expo & Showcase') return false;
      } else if (activeChip === 'WORKED_VENUES') {
        if (!l.isWorkedVenue) return false;
      } else if (activeChip === 'YAPACAK') {
        if (S.normalizeStage(l) !== 'YAPACAK') return false;
      } else if (activeChip === 'YAPABILIR') {
        if (S.normalizeStage(l) !== 'YAPABİLİR') return false;
      } else if (activeChip === 'GCC_MENA') {
        if (!window.ROYAL_SETTINGS || !window.ROYAL_SETTINGS.isMenaOrGcc(l)) return false;
      } else if (activeChip === 'WA') {
        if (S.cleanPhone(l.whatsapp).length < 7) return false;
      }

      if (q) {
        const hay = `${l.orgId || ''} ${l.primaryVenueId || ''} ${l.company} ${l.country} ${l.segment || ''} ${l.venueFormat || ''} ${l.geoRegion || ''} ${l.buyerPersona || ''} ${l.serviceDemand || ''} ${l.subSegment || ''} ${l.micePillar} ${l.miceCategory} ${l.targetVenue} ${l.pastVenue} ${l.hqAddress} ${l.whatsapp} ${l.corpEmail} ${l.workedVenueMatch || ''}`.toLowerCase();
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

    const activeVids = window.ROYAL_SETTINGS ? Array.from(window.ROYAL_SETTINGS.getFacets().venueIds || []) : [];
    const activeChips = window.ROYAL_QUERY ? window.ROYAL_QUERY.getActiveChips() : [];
    const curGroupBy = window.ROYAL_QUERY ? window.ROYAL_QUERY.getAst().groupBy : 'none';
    const vnuBanner = (activeVids.length || activeChips.length)
      ? `<div class="m-vnu-banner">
          <div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center;">
            ${activeChips.map((c) => `<span class="badge ${c.op === 'NOT_IN' ? 'badge-warn' : 'badge-will'}">${c.op === 'NOT_IN' ? '✕' : '✓'} ${esc(c.label)}</span>`).join('')}
          </div>
          <button type="button" class="mini-btn" id="mBtnClearVnu">Clear ✕</button>
        </div>`
      : '';

    const renderCard = (l) => {
      const stg = S.normalizeStage(l);
      const stgCls = stg === 'YAPACAK' ? 'badge-will' : stg === 'YAPABİLİR' ? 'badge-can' : 'badge-did';
      const waNum = S.cleanPhone(l.whatsapp);
      const mail = l.personalEmail || l.corpEmail || l.email || '';
      const waHref = waNum ? `https://wa.me/${waNum}?text=${encodeURIComponent(l.hookAr || l.hookTr || '')}` : '';
      const ST = window.ROYAL_SETTINGS;
      const segBadge = ST
        ? `<span class="badge ${ST.getSegmentBadgeClass(l.segment)}">${esc(ST.getSegmentLabel(l.segment))}</span>`
        : `<span class="badge badge-tr">${esc(l.segment || 'Türkiye Enterprise')}</span>`;
      return `
        <article class="m-lead-card" data-m-id="${esc(l.id)}">
          <div class="m-card-top">
            <div class="m-badges">
              <span class="badge ${S.miceBadgeClass(l.micePillar)}">${esc(l.micePillar || 'Meetings')}</span>
              <span class="badge ${stgCls}">${stg}</span>
              ${l.workedVenueMatch ? '<span class="badge badge-brass">★ Worked</span>' : segBadge}
            </div>
            <span class="m-score-badge">${Number(l.score) || 0}</span>
          </div>

          <h3 class="m-card-title">${esc(l.company)}</h3>
          <div class="m-card-sub">${esc(l.country)} · <span class="mono">${esc(l.eventDate || '2026–2027')}</span></div>

          <div class="m-card-venue">
            ${S.SVG_ICONS.pin}
            <span><strong class="mono">${esc(l.primaryVenueId || 'VNU-IST-CTY')}</strong> · ${esc(l.targetVenue || l.pastVenue || 'İstanbul')}</span>
          </div>

          <div class="m-planner-line">
            <span>${esc(l.buyerPersona || l.subSegment || l.paxTier || 'Mid · PAX')}</span>
            <span>·</span>
            <strong style="color:var(--emerald);">${esc(ST ? ST.formatCurrency(l.budgetEstimateUsd || 45000) : (l.budgetTier || 'Full Turnkey'))}</strong>
          </div>

          <div class="m-card-actions" onclick="event.stopPropagation()">
            ${waHref ? `<a class="m-act-btn wa" href="${waHref}" target="_blank" rel="noopener">${S.SVG_ICONS.wa} WA</a>` : `<button class="m-act-btn disabled" disabled>${S.SVG_ICONS.wa} —</button>`}
            ${mail ? `<a class="m-act-btn mail" href="mailto:${esc(mail)}">${S.SVG_ICONS.mail} Mail</a>` : `<button class="m-act-btn disabled" disabled>Mail</button>`}
            <button class="m-act-btn detail" data-m-open="${esc(l.id)}">Dossier ›</button>
          </div>
        </article>
      `;
    };

    let bodyHtml = '';
    if (curGroupBy && curGroupBy !== 'none' && window.ROYAL_GRAPH) {
      const groups = window.ROYAL_GRAPH.groupLeads(slice, curGroupBy);
      bodyHtml = groups.map((g) => `<div class="m-group-head"><strong>${esc(g.label)}</strong><span class="pill-count">${g.leads.length}</span></div>` + g.leads.map(renderCard).join('')).join('');
    } else {
      bodyHtml = slice.map(renderCard).join('');
    }

    listEl.innerHTML = vnuBanner + bodyHtml + (filtered.length > slice.length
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
    $('#mBtnClearVnu')?.addEventListener('click', () => {
      if (window.ROYAL_SETTINGS) window.ROYAL_SETTINGS.getFacets().venueIds = new Set();
      if (window.ROYAL_QUERY) window.ROYAL_QUERY.reset();
      renderLeadsScreen(allLeads);
    });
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
        <div><span>GCC &amp; MENA Markets</span><strong>${allLeads.filter((l) => window.ROYAL_SETTINGS ? window.ROYAL_SETTINGS.isMenaOrGcc(l) : false).length}</strong></div>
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
    const S = window.ROYAL_STORE;
    const list = (Array.isArray(window.ROYAL_VENUES) && window.ROYAL_VENUES.length) ? window.ROYAL_VENUES : (window.ROYAL_REF?.ISTANBUL_VENUES || []);
    if (!el || !list.length) return;
    el.innerHTML = list.map((v) => {
      const vid = v.venueId || '';
      return `<div class="m-lead-card">
        <div class="m-card-top">
          ${vid ? `<span class="badge badge-blue mono">${S.esc(vid)}</span>` : ''}
          <span class="badge ${v.worked ? 'badge-brass' : 'badge-slate'}">${S.esc(v.worked ? '★ Worked Hall' : (v.corridor || v.cluster || 'Istanbul'))}</span>
        </div>
        <h3 class="m-card-title">${S.esc(v.name)}</h3>
        <div class="m-card-sub">${S.esc(v.capacity)}${typeof v.leadCount === 'number' ? ` · <b>${v.leadCount} accounts</b> (${v.arabCount} Arab, ${v.intlCount} Int'l)` : ''}</div>
        <div class="m-card-actions">
          ${vid ? `<button type="button" class="m-act-btn wa m-jump-vnu" data-mvid="${S.esc(vid)}">View ${v.leadCount ?? 0} Leads →</button>` : ''}
          <a class="m-act-btn detail" href="${S.esc(v.url)}" target="_blank" rel="noopener">Site ↗</a>
        </div>
      </div>`;
    }).join('');
    el.querySelectorAll('.m-jump-vnu').forEach((btn) => btn.addEventListener('click', () => {
      if (window.ROYAL_SETTINGS) {
        const f = window.ROYAL_SETTINGS.getFacets();
        f.venueIds = new Set([btn.dataset.mvid]);
      }
      activeChip = 'ALL';
      $$('.m-chip').forEach((c) => c.classList.toggle('active', c.dataset.mchip === 'ALL'));
      limitCount = 20;
      switchScreen('leads', window.ROYAL_MOBILE_ALL_LEADS || []);
    }));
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
    const pitchLang = window.ROYAL_SETTINGS?.isMenaOrGcc(lead) ? 'AR' : lead.geoRegion === 'Türkiye' ? 'TR' : 'EN';
    const pitch = window.ROYAL_DRAWER ? window.ROYAL_DRAWER.composeStudioMessage(lead, pitchLang, 'wa', lead.rfpScope || []) : (lead.hookAr || lead.hookTr || '');

    $('#mSheetBadges').innerHTML = `
      <span class="badge badge-slate mono">${esc(lead.orgId || lead.id)}</span>
      <span class="badge badge-blue mono">${esc(lead.primaryVenueId || 'VNU-IST-CTY')}</span>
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

  function renderMobileFilterSheet(getLeads, onRefresh) {
    const ST = window.ROYAL_SETTINGS;
    const body = $('#mFilterBody');
    if (!ST || !body) return;
    const f = ST.getFacets();
    const cfg = ST.getConfig();
    const pill = (grp, val, lbl) => {
      const on = f[grp] && f[grp].has(val);
      return `<button type="button" class="facet-pill ${on ? 'selected' : ''}" data-mfg="${grp}" data-mfv="${window.ROYAL_STORE.esc(val)}">${window.ROYAL_STORE.esc(lbl)}</button>`;
    };
    const Q = window.ROYAL_QUERY;
    const ast = Q ? Q.getAst() : { groupBy: 'none', globalExcludes: [] };
    const venuesOpts = window.ROYAL_GRAPH ? window.ROYAL_GRAPH.getVenueOptionsSorted() : [];
    const curChips = Q ? Q.getActiveChips() : [];
    body.innerHTML = `
      <div class="m-sheet-section">
        <span class="m-sheet-eyebrow">BOOLEAN QUERY (INCLUDE / EXCLUDE) &amp; GROUP BY</span>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:8px;">
          <select id="mRuleOp" style="height:36px;padding:0 8px;border-radius:8px;border:1px solid var(--hairline-strong);font-size:12px;">
            <option value="IN">✓ INCLUDE</option>
            <option value="NOT_IN">✕ EXCLUDE</option>
          </select>
          <select id="mRuleStage" style="height:36px;padding:0 8px;border-radius:8px;border:1px solid var(--hairline-strong);font-size:12px;">
            <option value="">+ Stage Rule...</option>
            <option value="YAPACAK">YAPACAK</option>
            <option value="YAPTI">YAPTI</option>
            <option value="YAPABİLİR">YAPABİLİR</option>
          </select>
        </div>
        <div style="display:flex;gap:6px;margin-bottom:8px;">
          <select id="mRuleVenue" style="flex:1;padding:7px;border-radius:8px;border:1px solid var(--hairline-strong);font-size:12px;">
            <option value="">Select Hotel / Fairground (VNU-*)...</option>
            ${venuesOpts.map((v) => `<option value="${window.ROYAL_STORE.esc(v.venueId)}">${window.ROYAL_STORE.esc(v.venueId)} · ${window.ROYAL_STORE.esc(v.name.slice(0, 26))} (${v.totalCount})</option>`).join('')}
          </select>
          <button type="button" class="btn btn-primary btn-sm" id="mBtnApplyRule">Add</button>
        </div>
        <select id="mGroupBySelect" style="width:100%;padding:7px 9px;border-radius:8px;border:1px solid var(--hairline-strong);font-size:12px;margin-bottom:8px;">
          <option value="none" ${ast.groupBy === 'none' ? 'selected' : ''}>Group By: None (Flat Cards)</option>
          <option value="venue" ${ast.groupBy === 'venue' ? 'selected' : ''}>Group By: Hotel / Venue (VNU-*)</option>
          <option value="stage" ${ast.groupBy === 'stage' ? 'selected' : ''}>Group By: Event Stage</option>
          <option value="country" ${ast.groupBy === 'country' ? 'selected' : ''}>Group By: Country</option>
          <option value="segment" ${ast.groupBy === 'segment' ? 'selected' : ''}>Group By: Segment</option>
          <option value="month" ${ast.groupBy === 'month' ? 'selected' : ''}>Group By: Month</option>
        </select>
        ${curChips.length ? `<div style="display:flex;gap:5px;flex-wrap:wrap;">${curChips.map((c, idx) => `<button type="button" class="mini-btn" data-m-rmchip="${idx}">${c.op === 'NOT_IN' ? '✕' : '✓'} ${window.ROYAL_STORE.esc(c.label)} ×</button>`).join('')}</div>` : ''}
      </div>
      <div class="m-sheet-section">
        <span class="m-sheet-eyebrow">MARKET SEGMENTS (8 EXECUTIVE)</span>
        <div class="facet-pill-list">
          ${(ST.MARKET_SEGMENTS || []).map((s) => pill('segments', s, ST.getSegmentLabel(s))).join('')}
        </div>
      </div>
      <div class="m-sheet-section">
        <span class="m-sheet-eyebrow">GEOGRAPHIC ORIGIN (5)</span>
        <div class="facet-pill-list">
          ${(ST.GEO_REGIONS || []).map((g) => pill('geoRegions', g, g)).join('')}
        </div>
      </div>
      <div class="m-sheet-section">
        <span class="m-sheet-eyebrow">EVENT STAGES</span>
        <div class="facet-pill-list">
          ${pill('stages', 'YAPACAK', 'YAPACAK')}
          ${pill('stages', 'YAPABİLİR', 'YAPABİLİR')}
          ${pill('stages', 'YAPTI', 'YAPTI')}
        </div>
      </div>
      <div class="m-sheet-section">
        <span class="m-sheet-eyebrow">EXECUTIVE BUDGET &amp; CURRENCY (${cfg.currency})</span>
        <div class="facet-pill-list" style="margin-bottom:8px;">
          ${pill('budgetBands', 'enterprise', 'Enterprise ($100K+)')}
          ${pill('budgetBands', 'turnkey', 'Full Turnkey ($35K–$100K)')}
          ${pill('budgetBands', 'midscale', 'Mid-Scale ($15K–$55K)')}
          ${pill('budgetBands', 'boutique', 'Boutique ($8K–$25K)')}
        </div>
        <select id="mCfgCurrency" style="width:100%;padding:7px 9px;border-radius:8px;border:1px solid var(--hairline-strong);">
          <option value="USD" ${cfg.currency === 'USD' ? 'selected' : ''}>Display Currency: USD ($)</option>
          <option value="EUR" ${cfg.currency === 'EUR' ? 'selected' : ''}>Display Currency: EUR (€)</option>
          <option value="TRY" ${cfg.currency === 'TRY' ? 'selected' : ''}>Display Currency: TRY (₺)</option>
        </select>
      </div>
      <div class="m-sheet-section">
        <span class="m-sheet-eyebrow">SERVICE DEMANDS &amp; VENUE CORRIDORS</span>
        <div class="facet-pill-list" style="margin-bottom:8px;">
          ${(ST.SERVICE_DEMANDS || []).map((sd) => pill('serviceDemands', sd, sd)).join('')}
        </div>
        <div class="facet-pill-list">
          ${(ST.VENUE_CORRIDORS || []).map((vc) => pill('venueCorridors', vc, vc)).join('')}
        </div>
      </div>
      <div class="m-sheet-section">
        <span class="m-sheet-eyebrow">VENUE FORMAT (HOTEL vs FAIRGROUND)</span>
        <div class="facet-pill-list">
          ${(ST.VENUE_FORMATS || []).map((vf) => pill('venueFormats', vf, vf)).join('')}
        </div>
      </div>
      <div class="m-sheet-section">
        <span class="m-sheet-eyebrow">TARGET PRIORITY (ARAB &amp; GLOBAL)</span>
        <div class="facet-pill-list">
          ${(ST.TARGET_PRIORITIES || []).map((tp) => pill('targetPriorities', tp, tp)).join('')}
        </div>
      </div>
      <div class="m-sheet-section">
        <span class="m-sheet-eyebrow">READINESS &amp; CORE FIT</span>
        <div class="facet-checks">
          <label><input type="checkbox" class="m-fchk" data-mrf="arabIntlOnly" ${f.readiness.arabIntlOnly ? 'checked' : ''} /> ★ Arab &amp; International Only</label>
          <label><input type="checkbox" class="m-fchk" data-mrf="hotelCoreOnly" ${f.readiness.hotelCoreOnly ? 'checked' : ''} /> ★ 5★ Hotel Core Only (Exclude TÜYAP/İFM)</label>
          <label><input type="checkbox" class="m-fchk" data-mrf="workedOnly" ${f.readiness.workedOnly ? 'checked' : ''} /> ★ Worked Royal MICE Halls Only</label>
          <label><input type="checkbox" class="m-fchk" data-mrf="waOnly" ${f.readiness.waOnly ? 'checked' : ''} /> Active WhatsApp Only</label>
          <label><input type="checkbox" class="m-fchk" data-mrf="mxOnly" ${f.readiness.mxOnly ? 'checked' : ''} /> DNS MX Verified Email</label>
          <label><input type="checkbox" class="m-fchk" data-mrf="personalOnly" ${f.readiness.personalOnly ? 'checked' : ''} /> Direct Decision-Maker Mail</label>
        </div>
        <button type="button" class="btn btn-glass btn-sm" id="mBtnResetAllFacets" style="margin-top:10px;width:100%;">Reset Mobile Filters</button>
      </div>
    `;
    body.querySelectorAll('[data-mfg]').forEach((b) => b.addEventListener('click', () => {
      ST.toggleFacetValue(b.dataset.mfg, b.dataset.mfv);
      limitCount = 20;
      renderMobileFilterSheet(getLeads, onRefresh);
      renderLeadsScreen(getLeads());
      onRefresh?.();
    }));
    body.querySelectorAll('.m-fchk').forEach((chk) => chk.addEventListener('change', () => {
      ST.setReadinessFlag(chk.dataset.mrf, chk.checked);
      limitCount = 20;
      renderLeadsScreen(getLeads());
      onRefresh?.();
    }));
    $('#mCfgCurrency')?.addEventListener('change', (e) => {
      ST.saveConfig({ currency: e.target.value });
      renderLeadsScreen(getLeads());
      onRefresh?.();
    });
    $('#mBtnApplyRule')?.addEventListener('click', () => {
      if (!Q) return;
      const op = $('#mRuleOp')?.value || 'IN';
      const vnu = $('#mRuleVenue')?.value;
      const stg = $('#mRuleStage')?.value;
      if (vnu) Q.addOrMergeRule({ field: 'venueId', op, values: [vnu] });
      if (stg) Q.addOrMergeRule({ field: 'eventStage', op, values: [stg] });
      renderMobileFilterSheet(getLeads, onRefresh);
      renderLeadsScreen(getLeads());
      onRefresh?.();
    });
    $('#mGroupBySelect')?.addEventListener('change', (e) => {
      if (Q) Q.setGroupBy(e.target.value);
      renderLeadsScreen(getLeads());
      onRefresh?.();
    });
    body.querySelectorAll('[data-m-rmchip]').forEach((b) => b.addEventListener('click', () => {
      const idx = Number(b.dataset.mRmchip);
      const chips = Q ? Q.getActiveChips() : [];
      chips[idx]?.clear();
      renderMobileFilterSheet(getLeads, onRefresh);
      renderLeadsScreen(getLeads());
      onRefresh?.();
    }));
    $('#mBtnResetAllFacets')?.addEventListener('click', () => {
      ST.resetFacets();
      if (Q) Q.reset();
      limitCount = 20;
      renderMobileFilterSheet(getLeads, onRefresh);
      renderLeadsScreen(getLeads());
      onRefresh?.();
    });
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

  function bind({ getLeads, onMoveStatus, onOpenAddModal, onConfigChange }) {
    window._royalMobileMoveStatus = onMoveStatus;
    $$('.m-nav-btn').forEach((b) => b.addEventListener('click', () => switchScreen(b.dataset.mscreen, getLeads(), onMoveStatus)));
    const closeMFilter = () => {
      $('#mFilterSheet')?.classList.remove('open');
      $('#mFilterBackdrop')?.classList.remove('open');
      $('#mFilterSheet')?.setAttribute('aria-hidden', 'true');
    };
    $('#mBtnFilters')?.addEventListener('click', () => {
      renderMobileFilterSheet(getLeads, onConfigChange);
      $('#mFilterSheet')?.classList.add('open');
      $('#mFilterBackdrop')?.classList.add('open');
      $('#mFilterSheet')?.setAttribute('aria-hidden', 'false');
    });
    $('#mBtnCloseFilter')?.addEventListener('click', closeMFilter);
    $('#mFilterBackdrop')?.addEventListener('click', closeMFilter);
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
    $('#mBtnPrevSheet')?.addEventListener('click', () => {
      const list = getMobileLeads(window.ROYAL_MOBILE_ALL_LEADS || getLeads());
      const idx = list.findIndex((x) => x.id === sheetLeadId);
      if (idx > 0) openSheet(list[idx - 1], window.ROYAL_MOBILE_ALL_LEADS || getLeads(), onMoveStatus);
    });
    $('#mBtnNextSheet')?.addEventListener('click', () => {
      const list = getMobileLeads(window.ROYAL_MOBILE_ALL_LEADS || getLeads());
      const idx = list.findIndex((x) => x.id === sheetLeadId);
      if (idx >= 0 && idx < list.length - 1) openSheet(list[idx + 1], window.ROYAL_MOBILE_ALL_LEADS || getLeads(), onMoveStatus);
    });
    $('#mSheetBackdrop')?.addEventListener('click', closeSheet);
    $('#mBtnAdd')?.addEventListener('click', onOpenAddModal);
    window.addEventListener('resize', () => {
      const tabMap = $('#tab-map');
      if (tabMap) tabMap.classList.toggle('mobile-map-active', isMobileViewport() && activeScreen === 'map');
    });
  }

  function renderAll(allLeads, onMoveStatus) {
    window.ROYAL_MOBILE_ALL_LEADS = allLeads;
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
