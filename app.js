/* ==========================================================================
   Royal MICE v16 — Unified Reactive Workspace Controller
   Connects ROYAL_STATE + ROYAL_GRAPH + ROYAL_QUERY + ROYAL_GRID + UI Chrome
   ========================================================================== */
(() => {
  const S = window.ROYAL_STORE;
  const ST = window.ROYAL_SETTINGS;
  const R = window.ROYAL_STATE;
  const Q = window.ROYAL_QUERY;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));

  let venuesCatalog = [];
  let activeVenueFilter = 'ALL';
  let compareHotelIds = new Set();
  let selectedIds = new Set();
  const COLUMNS = S.createColumns(selectedIds);

  const COLUMN_PRESETS = {
    all: COLUMNS.map((c) => c.id),
    planner_rfp: ['select', 'num', 'eventStage', 'company', 'entityIds', 'venueFormat', 'miceCategory', 'paxSetup', 'rfpScope', 'score', 'hqAddress', 'pastVenue', 'targetVenue', 'eventDate', 'corpEmail', 'whatsapp', 'sources', 'status', 'followUpDate', 'hook'],
    venues_focus: ['select', 'num', 'eventStage', 'company', 'entityIds', 'venueFormat', 'miceCategory', 'completeness', 'score', 'hqAddress', 'pastVenue', 'targetVenue', 'eventDate', 'productionNeed', 'sources', 'status'],
    outreach: ['select', 'num', 'eventStage', 'company', 'entityIds', 'miceCategory', 'score', 'country', 'hqAddress', 'targetVenue', 'contactName', 'corpEmail', 'personalEmail', 'whatsapp', 'altPhone', 'instagram', 'status', 'followUpDate', 'hook'],
    social: ['select', 'num', 'eventStage', 'company', 'country', 'contactName', 'instagram', 'tiktok', 'facebook', 'linkedin', 'youtubeX', 'socialSignals', 'whatsapp', 'status', 'hook']
  };

  let visibleCols = new Set(COLUMN_PRESETS.all);
  let activeSettingsTab = 'weights';
  let page = 1;
  let pageSize = ST ? Number(ST.getConfig().defaultPageSize || 25) : 25;

  // Query Builder local draft state
  let qbField = 'venueId';
  let qbOp = 'IN';
  let qbGroupId = 'g1';
  let qbFilterText = '';

  function showToast(msg) {
    const t = $('#toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => t.classList.remove('show'), 2600);
  }
  window.showToast = showToast;

  window.copyText = async (txt, msg = 'Copied') => {
    try { await navigator.clipboard.writeText(txt); showToast(msg); }
    catch (_) { showToast('Copy unavailable in this context'); }
  };

  function getLeads() { return R ? R.getLeads() : []; }
  function getFilteredLeads() { return Q ? Q.filterAndSort(getLeads()) : getLeads(); }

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
      }
    } catch (_) { /* ignore */ }

    const legacyRaw = localStorage.getItem(S.STORAGE_KEY) || S.LEGACY_KEYS.map((k) => localStorage.getItem(k)).find(Boolean);
    R.hydrate(fileLeads, venuesCatalog, legacyRaw);
  }

  function applyLocalization() {
    if (!R) return;
    const lang = R.getLang();
    $$('.lang-btn').forEach((b) => b.classList.toggle('active', b.dataset.langUi === lang));
    $$('[data-i18n]').forEach((el) => {
      const key = el.dataset.i18n;
      const val = R.t(key);
      if (val) el.textContent = val;
    });
  }

  function renderRecipeSelect() {
    const sel = $('#recipeSelect');
    if (!sel || !Q) return;
    const ast = Q.getAst();
    const recipes = Q.getRecipes();
    sel.innerHTML = [
      `<option value="ALL">${ast.activeRecipeId ? 'All Accounts (Reset Recipe)' : 'All Accounts · Saved Recipes (▾)'}</option>`,
      ...recipes.map((r) => `<option value="${S.esc(r.id)}" ${ast.activeRecipeId === r.id ? 'selected' : ''}>${S.esc(r.name)}</option>`)
    ].join('');
  }

  function renderActiveChipsBar() {
    const bar = $('#activeFilterChips');
    if (!bar || !Q) return;
    const chips = Q.getActiveChips();
    const ast = Q.getAst();
    const totalRules = chips.length + (ast.minScore > 0 ? 1 : 0) + (ast.search ? 1 : 0);
    if ($('#activeRuleBadge')) $('#activeRuleBadge').textContent = totalRules;

    if (!chips.length && ast.minScore <= 0 && !ast.search) {
      bar.hidden = true;
      bar.innerHTML = '';
      return;
    }
    bar.hidden = false;
    const pieces = [
      `<span class="chips-lead-tag">QUERY (${ast.venueScope === 'target_only' ? 'Target Hotel' : ast.venueScope === 'past_only' ? 'Past Hotel' : 'Past + Target'}):</span>`
    ];
    if (ast.search) {
      const { clauses } = Q.parseSearchDsl(ast.search);
      pieces.push(`<button type="button" class="filter-chip inc" data-chip-act="clear-search">🔍 "${S.esc(ast.search)}" ✕</button>`);
      if (clauses.length) {
        pieces.push(`<button type="button" class="mini-btn" id="btnPromoteDsl" title="Convert search commands into structured Include/Exclude pills">⚡ Convert to Pills</button>`);
      }
    }
    if (ast.minScore > 0) {
      pieces.push(`<button type="button" class="filter-chip inc" data-chip-act="clear-minscore">Score ≥ ${ast.minScore} ✕</button>`);
    }
    chips.forEach((c, idx) => {
      const isExc = c.op === 'NOT_IN';
      pieces.push(`<button type="button" class="filter-chip ${isExc ? 'exc' : 'inc'}" data-chip-idx="${idx}" title="Click remove · Right-click flip Include/Exclude">${c.groupLabel || ''}${isExc ? '✕ EXCLUDE' : '✓ INCLUDE'} · ${S.esc(c.label)} <span>×</span></button>`);
    });
    pieces.push('<button type="button" class="mini-btn" id="btnSaveQueryRecipe" style="color:var(--emerald);">+ Save Query</button>');
    pieces.push('<button type="button" class="link-reset" id="btnResetChipsInline">Clear All</button>');
    bar.innerHTML = pieces.join('');

    bar.querySelectorAll('[data-chip-idx]').forEach((b) => {
      const idx = Number(b.dataset.chipIdx);
      b.addEventListener('click', () => { page = 1; chips[idx]?.clear(); });
      b.addEventListener('contextmenu', (e) => {
        if (!chips[idx]?.flip) return;
        e.preventDefault();
        page = 1;
        chips[idx].flip();
        showToast('Flipped rule between Include & Exclude');
      });
    });
    bar.querySelector('[data-chip-act="clear-search"]')?.addEventListener('click', () => {
      if ($('#searchInput')) $('#searchInput').value = '';
      Q.setSearch('');
    });
    bar.querySelector('[data-chip-act="clear-minscore"]')?.addEventListener('click', () => Q.setMinScore(0));
    $('#btnPromoteDsl')?.addEventListener('click', () => {
      if (Q.promoteSearchDsl()) {
        if ($('#searchInput')) $('#searchInput').value = Q.getAst().search || '';
        showToast('Search operators promoted to structured rules');
      }
    });
    $('#btnSaveQueryRecipe')?.addEventListener('click', () => {
      const name = prompt('Save current Include / Exclude / Group By query as:');
      if (!name) return;
      Q.saveRecipe(name);
      renderRecipeSelect();
      showToast(`Query recipe "${name}" saved`);
    });
    $('#btnResetChipsInline')?.addEventListener('click', () => {
      if ($('#searchInput')) $('#searchInput').value = '';
      ST?.resetFacets();
      Q.reset();
    });
  }

  function getFieldValuesCatalog(field) {
    const all = getLeads();
    if (field === 'venueId') {
      const list = window.ROYAL_GRAPH ? window.ROYAL_GRAPH.getVenueOptionsSorted() : [];
      return list.map((v) => ({
        val: v.venueId,
        label: `${v.venueId} · ${v.name}`,
        badge: v.venueFormat === 'Fairground Mega-Expo (TÜYAP / İFM)' ? 'Fairground' : (v.worked ? '★ Worked' : '5★ Hotel'),
        count: v.totalCount
      }));
    }
    if (field === 'readiness') {
      return Object.entries(Q.READINESS_LABELS).map(([k, lbl]) => ({ val: k, label: lbl, count: null }));
    }
    const counts = new Map();
    const def = Q.FIELD_DEFS[field];
    const scope = Q.getAst().venueScope;
    for (const l of all) {
      const vals = def ? def.getValues(l, scope) : [];
      vals.forEach((v) => counts.set(v, (counts.get(v) || 0) + 1));
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([val, count]) => ({ val, label: val, count }));
  }

  function renderQueryBuilder() {
    const pop = $('#queryBuilderPopover');
    if (!pop || pop.hidden || !Q) return;
    const ast = Q.getAst();
    if (!ast.groups.some((g) => g.id === qbGroupId)) qbGroupId = ast.groups[0]?.id || 'g1';
    const valuesCatalog = getFieldValuesCatalog(qbField);
    const filteredVals = qbFilterText
      ? valuesCatalog.filter((x) => `${x.val} ${x.label} ${x.badge || ''}`.toLowerCase().includes(qbFilterText.toLowerCase()))
      : valuesCatalog;

    // Determine currently selected values for (qbGroupId, qbField, qbOp)
    const activeVals = new Set();
    if (qbOp === 'NOT_IN') {
      const ex = ast.globalExcludes.find((r) => r.field === qbField);
      if (ex) ex.values.forEach((v) => activeVals.add(v));
    } else {
      const grp = ast.groups.find((g) => g.id === qbGroupId);
      const r = grp?.rules.find((x) => x.field === qbField && x.op === 'IN');
      if (r) r.values.forEach((v) => activeVals.add(v));
    }

    const previewCount = getFilteredLeads().length;

    pop.innerHTML = `
      <div class="qb-head">
        <div>
          <strong>Visual Boolean Query Builder (INCLUDE / EXCLUDE · AND / OR)</strong>
          <span class="cell-sub">Choose hotels, stages, or segments to include or globally exclude. Live match: <strong style="color:var(--emerald);">${previewCount} accounts</strong></span>
        </div>
        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
          <select id="qbVenueScopeSel" class="qb-mini-sel" title="How Hotel ID rules match records">
            <option value="any" ${ast.venueScope === 'any' ? 'selected' : ''}>Hotels: Past OR Target (All)</option>
            <option value="target_only" ${ast.venueScope === 'target_only' ? 'selected' : ''}>Hotels: Target Hotel Only</option>
            <option value="past_only" ${ast.venueScope === 'past_only' ? 'selected' : ''}>Hotels: Past Event Only</option>
          </select>
          <button type="button" class="btn btn-glass btn-sm" id="qbBtnAddOrGroup">+ OR Group</button>
          <button type="button" class="btn btn-primary btn-sm" id="qbBtnClose">Done (${previewCount})</button>
        </div>
      </div>

      ${ast.groups.length > 1 ? `
        <div class="qb-group-tabs">
          <span class="cell-sub" style="font-weight:700;">OR GROUPS:</span>
          ${ast.groups.map((g, i) => `
            <button type="button" class="mini-btn ${qbGroupId === g.id ? 'active-page-btn' : ''}" data-qb-grp="${S.esc(g.id)}">Group ${i + 1} (${g.rules.length})</button>
            ${i > 0 ? `<button type="button" class="mini-btn danger" data-qb-delgrp="${S.esc(g.id)}" title="Remove Group">✕</button>` : ''}
          `).join('<span class="cell-sub" style="font-weight:700;">OR</span>')}
        </div>
      ` : ''}

      <div class="qb-body">
        <div class="qb-fields-col">
          ${Object.entries(Q.FIELD_DEFS).map(([fk, fdef]) => `
            <button type="button" class="qb-field-btn ${qbField === fk ? 'active' : ''}" data-qb-field="${S.esc(fk)}">${S.esc(fdef.label)}</button>
          `).join('')}
        </div>

        <div class="qb-values-col">
          <div class="qb-mode-bar">
            <div class="polarity-switch">
              <button type="button" class="pol-btn ${qbOp === 'IN' ? 'active-inc' : ''}" data-qb-op="IN">✓ INCLUDE (Dahil Et)</button>
              <button type="button" class="pol-btn ${qbOp === 'NOT_IN' ? 'active-exc' : ''}" data-qb-op="NOT_IN">✕ EXCLUDE (Hariç Tut)</button>
            </div>
            <input type="text" id="qbValSearch" class="qb-val-search" placeholder="Search ${S.esc(Q.FIELD_DEFS[qbField]?.label || '')}..." value="${S.esc(qbFilterText)}" />
          </div>

          <div class="qb-check-list">
            ${filteredVals.map((item) => {
              const checked = activeVals.has(item.val);
              return `<label class="qb-check-item ${checked ? (qbOp === 'NOT_IN' ? 'sel-exc' : 'sel-inc') : ''}">
                <input type="checkbox" class="qb-val-chk" value="${S.esc(item.val)}" ${checked ? 'checked' : ''} />
                <span class="qb-val-lbl">${S.esc(item.label)}</span>
                ${item.badge ? `<span class="badge badge-slate" style="font-size:9.5px;">${S.esc(item.badge)}</span>` : ''}
                ${item.count !== null ? `<span class="pill-count">${item.count}</span>` : ''}
              </label>`;
            }).join('')}
          </div>
        </div>
      </div>

      <div class="qb-foot">
        <label class="range-wrap" style="margin:0;">
          <span>Min Score <strong id="qbMinScoreLbl">${ast.minScore}</strong></span>
          <input type="range" id="qbMinScoreRng" min="0" max="95" step="5" value="${ast.minScore}" />
        </label>
        <div style="display:flex;gap:8px;">
          <button type="button" class="btn btn-glass btn-sm" id="qbBtnReset">Reset Query</button>
          <button type="button" class="btn btn-emerald btn-sm" id="qbBtnSaveRecipe">Save as Query Recipe</button>
        </div>
      </div>
    `;

    $('#qbBtnClose')?.addEventListener('click', () => { pop.hidden = true; });
    $('#qbVenueScopeSel')?.addEventListener('change', (e) => { Q.setVenueScope(e.target.value); });
    $('#qbBtnAddOrGroup')?.addEventListener('click', () => { Q.addOrGroup(); const gs = Q.getAst().groups; qbGroupId = gs[gs.length - 1].id; renderQueryBuilder(); });
    pop.querySelectorAll('[data-qb-grp]').forEach((b) => b.addEventListener('click', () => { qbGroupId = b.dataset.qbGrp; qbOp = 'IN'; renderQueryBuilder(); }));
    pop.querySelectorAll('[data-qb-delgrp]').forEach((b) => b.addEventListener('click', () => { Q.removeOrGroup(b.dataset.qbDelgrp); renderQueryBuilder(); }));
    pop.querySelectorAll('[data-qb-field]').forEach((b) => b.addEventListener('click', () => { qbField = b.dataset.qbField; qbFilterText = ''; renderQueryBuilder(); }));
    pop.querySelectorAll('[data-qb-op]').forEach((b) => b.addEventListener('click', () => { qbOp = b.dataset.qbOp; renderQueryBuilder(); }));
    $('#qbValSearch')?.addEventListener('input', (e) => {
      qbFilterText = e.target.value;
      renderQueryBuilder();
      const inp = $('#qbValSearch');
      if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
    });
    pop.querySelectorAll('.qb-val-chk').forEach((chk) => chk.addEventListener('change', () => {
      const next = new Set(activeVals);
      if (chk.checked) next.add(chk.value); else next.delete(chk.value);
      const arr = Array.from(next);
      if (qbOp === 'NOT_IN') {
        const idx = Q.getAst().globalExcludes.findIndex((r) => r.field === qbField);
        if (idx >= 0) Q.replaceRule('exclude', idx, arr.length ? { field: qbField, op: 'NOT_IN', values: arr } : null);
        else if (arr.length) Q.addOrMergeRule({ field: qbField, op: 'NOT_IN', values: arr });
      } else {
        const grp = Q.getAst().groups.find((g) => g.id === qbGroupId) || Q.getAst().groups[0];
        const idx = grp.rules.findIndex((r) => r.field === qbField && r.op === 'IN');
        if (idx >= 0) Q.replaceRule(grp.id, idx, arr.length ? { field: qbField, op: 'IN', values: arr } : null);
        else if (arr.length) Q.addOrMergeRule({ groupId: grp.id, field: qbField, op: 'IN', values: arr });
      }
      page = 1;
    }));
    $('#qbMinScoreRng')?.addEventListener('input', (e) => { Q.setMinScore(Number(e.target.value)); page = 1; });
    $('#qbBtnReset')?.addEventListener('click', () => {
      if ($('#searchInput')) $('#searchInput').value = '';
      Q.reset();
    });
    $('#qbBtnSaveRecipe')?.addEventListener('click', () => {
      const name = prompt('Save this Query Recipe as:');
      if (!name) return;
      Q.saveRecipe(name);
      renderRecipeSelect();
      showToast(`Saved "${name}"`);
    });
  }

  function renderTableOnly() {
    const filtered = getFilteredLeads();
    const ast = Q.getAst();
    window.ROYAL_GRID.renderTable({
      columns: COLUMNS,
      visibleCols,
      list: filtered,
      totalCount: getLeads().length,
      selectedIds,
      sortPrimary: ast.sortPrimary,
      sortSecondary: ast.sortSecondary,
      groupBy: ast.groupBy,
      page,
      pageSize,
      handlers: {
        allLeads: getLeads(),
        onPageChange: (p) => { page = p; renderTableOnly(); },
        onPageSizeChange: (sz) => { pageSize = sz; page = 1; ST?.saveConfig({ defaultPageSize: sz }); renderTableOnly(); },
        onRowSelect: (id, checked) => {
          if (checked) selectedIds.add(id); else selectedIds.delete(id);
          window.ROYAL_GRID.updateBulkBar(selectedIds);
        },
        onTogglePageSelect: (pageList, checked) => {
          pageList.forEach((x) => checked ? selectedIds.add(x.id) : selectedIds.delete(x.id));
          renderTableOnly();
        },
        onSelectGroup: (ids, checked) => {
          ids.forEach((id) => checked ? selectedIds.add(id) : selectedIds.delete(id));
          renderTableOnly();
        },
        onStatusChange: (id, val) => {
          R.mutateLead(id, { status: val }, `Status → ${val}`);
          showToast(`Moved to ${val}`);
        }
      }
    });
  }

  function updateUndoRedoButtons() {
    const meta = R.getHistoryMeta();
    const uBtn = $('#btnUndoAction'), rBtn = $('#btnRedoAction');
    if (uBtn) { uBtn.disabled = !meta.canUndo; uBtn.title = meta.canUndo ? `Undo: ${meta.undoLabel} (Ctrl+Z)` : 'Nothing to undo'; }
    if (rBtn) rBtn.disabled = !meta.canRedo;
  }

  function renderAll(forceSecondaryTabs = true) {
    const all = getLeads();
    const filtered = getFilteredLeads();
    const ast = Q.getAst();
    const cfg = ST ? ST.getConfig() : {};

    if ($('#kpiStrip')) $('#kpiStrip').style.display = cfg.showKpis !== false ? '' : 'none';
    if ($('#analyticsDeckWrap')) $('#analyticsDeckWrap').hidden = !cfg.analyticsExpanded;
    if ($('#btnToggleAnalytics')) {
      $('#btnToggleAnalytics').textContent = cfg.analyticsExpanded ? R.t('btn_analytics_hide') : R.t('btn_analytics_show');
    }
    if ($('#filterMicePillar')) $('#filterMicePillar').value = ast.activePillar || 'ALL';
    if ($('#groupBySelect')) $('#groupBySelect').value = ast.groupBy || 'none';
    const isGrouped = ast.groupBy && ast.groupBy !== 'none';
    if ($('#groupCollapseControls')) $('#groupCollapseControls').hidden = !isGrouped;

    renderRecipeSelect();
    renderActiveChipsBar();
    renderQueryBuilder();
    updateUndoRedoButtons();

    window.ROYAL_CHARTS.renderKPIs(all, filtered);
    if (cfg.analyticsExpanded) {
      window.ROYAL_CHARTS.renderTimelineChart(all, ast.activeTimeBucket, (b) => { page = 1; Q.setTimeBucket(b); });
      window.ROYAL_CHARTS.renderClusterChart(all, ast.activeCluster, (c) => { page = 1; Q.setCluster(c); });
      window.ROYAL_CHARTS.renderChannelChart(all, ast.activeChannel, (ch) => { page = 1; Q.setChannel(ch); });
    }
    renderTableOnly();

    if (forceSecondaryTabs) {
      const activeTab = document.querySelector('.nav-tab.active')?.dataset.tab;
      if (activeTab === 'calendar') renderCalendarTab();
      if (activeTab === 'map' && window.ROYAL_MAP) window.ROYAL_MAP.render(all);
      if (activeTab === 'kanban' && window.ROYAL_PIPELINE) window.ROYAL_PIPELINE.renderKanban(all, moveLeadStatus);
      if (activeTab === 'venues') renderVenuesTab();
      if (activeTab === 'github' && window.ROYAL_PIPELINE) window.ROYAL_PIPELINE.renderInfraTelemetry(all);
      if (window.ROYAL_MOBILE) window.ROYAL_MOBILE.renderAll(all, moveLeadStatus);
    }
  }

  function moveLeadStatus(id, newStatus) {
    const lead = R.getLeadById(id);
    if (!lead) return;
    R.mutateLead(id, { status: newStatus }, `Stage → ${newStatus}`);
    showToast(`${lead.company} → ${newStatus}`);
  }

  window.openDrawer = (id) => {
    const all = getLeads();
    if (window.innerWidth <= 768 && window.ROYAL_MOBILE) {
      window.ROYAL_MOBILE.openSheetById(id, all);
      return;
    }
    const lead = R.getLeadById(id);
    window.ROYAL_DRAWER.open(lead, {
      onSaveNote: (item, note) => {
        R.mutateLead(item.id, { notes: note, followUpDate: item.followUpDate || '' }, 'Update notes');
        showToast('Notes & follow-up saved');
      },
      onAssignVenue: (item, vObj) => {
        const nextTargets = [vObj.venueId, ...(item.targetVenueIds || []).filter((x) => x !== vObj.venueId)];
        const nextUnion = Array.from(new Set([...nextTargets, ...(item.pastVenueIds || [])]));
        const isFair = vObj.venueId === 'VNU-TUY-BEY' || vObj.venueId === 'VNU-IFM-YSL';
        R.mutateLead(item.id, {
          primaryVenueId: vObj.venueId,
          targetVenueIds: nextTargets,
          venueIds: nextUnion,
          targetVenue: vObj.name,
          venue: vObj.name,
          isFairgroundMegaExpo: isFair
        }, `Assign ${vObj.venueId}`);
        window.openDrawer(item.id);
        showToast(`${item.company} → ${vObj.venueId}`);
      },
      onFocusMap: (item) => {
        window.ROYAL_DRAWER.close();
        switchTab('map');
        if (window.ROYAL_MAP?.focusLead) window.ROYAL_MAP.focusLead(getLeads(), item);
      }
    });
  };

  window.filterByVenueId = (venueId) => {
    if (!venueId || !Q) return;
    Q.addOrMergeRule({ groupId: 'g1', field: 'venueId', op: 'IN', values: [venueId] });
    page = 1;
    switchTab('crm');
    showToast(`✓ Included Hotel: ${venueId}`);
  };

  window.excludeVenueById = (venueId) => {
    if (!venueId || !Q) return;
    Q.addOrMergeRule({ field: 'venueId', op: 'NOT_IN', values: [venueId] });
    page = 1;
    switchTab('crm');
    showToast(`✕ Excluded Hotel: ${venueId}`);
  };

  window.launchVenueDork = (venueName) => {
    $('#dorkTargetInput').value = venueName.split(',')[0].replace(/\s*\(.*?\)\s*/g, '').trim();
    renderOsintTab();
    switchTab('osint');
  };

  function switchTab(tabId) {
    $$('.nav-tab').forEach((b) => {
      const on = b.dataset.tab === tabId;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    $$('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${tabId}`));
    try {
      const params = new URLSearchParams(location.hash.replace(/^#/, ''));
      if (tabId === 'crm') params.delete('tab'); else params.set('tab', tabId);
      const next = params.toString() ? `#${params.toString()}` : location.pathname + location.search;
      history.replaceState(null, '', next);
    } catch (_) {}

    const all = getLeads();
    if (tabId === 'calendar') renderCalendarTab();
    if (tabId === 'map' && window.ROYAL_MAP) window.ROYAL_MAP.render(all);
    if (tabId === 'kanban' && window.ROYAL_PIPELINE) window.ROYAL_PIPELINE.renderKanban(all, moveLeadStatus);
    if (tabId === 'venues') renderVenuesTab();
    if (tabId === 'github' && window.ROYAL_PIPELINE) window.ROYAL_PIPELINE.renderInfraTelemetry(all);
  }

  function renderCalendarTab() {
    const all = getLeads();
    const cg = $('#countryScoreGrid'), mg = $('#calendarMatrixGrid'), qg = $('#dailyCallQueueGrid');
    if (!cg || !mg || !qg) return;

    const byCountry = new Map();
    for (const l of all) {
      if (l.isFairgroundMegaExpo) continue;
      const key = l.country || 'Other';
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
      Q.reset();
      Q.addOrMergeRule({ field: 'country', op: 'IN', values: [b.dataset.countryJump] });
      page = 1;
      switchTab('crm');
    }));

    const monthsList = [
      { k: '2026-12', lbl: 'Dec 2026' }, { k: '2027-01', lbl: 'Jan 2027' }, { k: '2027-02', lbl: 'Feb 2027' },
      { k: '2027-03', lbl: 'Mar 2027' }, { k: '2027-04', lbl: 'Apr 2027' }, { k: '2027-05', lbl: 'May 2027' },
      { k: '2027-06', lbl: 'Jun 2027' }, { k: '2027-09', lbl: 'Sep 2027' }, { k: '2027-10', lbl: 'Oct 2027' },
      { k: '2027-11', lbl: 'Nov 2027' }, { k: '2026-10', lbl: 'Oct 2026 (Proof)' }, { k: 'RECURRING', lbl: 'Annual Series' }
    ];
    mg.innerHTML = monthsList.map((m) => {
      const items = all.filter((l) => !l.isFairgroundMegaExpo && Array.isArray(l.eventMonths) && l.eventMonths.includes(m.k));
      const arabIntl = items.filter((l) => l.targetPriority !== 'Türkiye Enterprise').length;
      return `<button type="button" class="cal-month-card" data-month-jump="${m.k}">
        <span class="cal-m-label mono">${m.lbl}</span>
        <strong>${items.length} events</strong>
        <span class="cell-sub" style="color:var(--brass);">${arabIntl} Arab &amp; Int'l</span>
      </button>`;
    }).join('');
    mg.querySelectorAll('[data-month-jump]').forEach((b) => b.addEventListener('click', () => {
      Q.reset();
      Q.addOrMergeRule({ field: 'eventMonth', op: 'IN', values: [b.dataset.monthJump] });
      Q.addOrMergeRule({ field: 'venueFormat', op: 'NOT_IN', values: ['Fairground Mega-Expo (TÜYAP / İFM)'] });
      page = 1;
      switchTab('crm');
    }));

    const queue = all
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
          <button type="button" class="btn btn-primary btn-sm" onclick="openDrawer('${S.esc(l.id)}')">Open Dossier</button>
          ${waNum ? `<a class="btn btn-emerald btn-sm" href="https://wa.me/${waNum}" target="_blank" rel="noopener">WhatsApp</a>` : ''}
        </div>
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
      const live = vid && window.ROYAL_GRAPH ? window.ROYAL_GRAPH.getVenueStats(vid) : null;
      const totCnt = live ? live.totalCount : (v.leadCount ?? 0);
      const yCnt = live ? live.yapacakCount : (v.yapacakCount ?? 0);
      const ypCnt = live ? live.yaptiCount : (v.yaptiCount ?? 0);
      const arabCnt = v.arabCount ?? 0;
      const intlCnt = v.intlCount ?? 0;
      return `<div class="intel-card">
        <div>
          <div style="display:flex;justify-content:space-between;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
            ${vid ? `<span class="badge badge-blue mono">${S.esc(vid)}</span>` : ''}
            <span class="badge ${v.worked ? 'badge-brass' : 'badge-slate'}">${S.esc(v.worked ? '★ Worked Portfolio' : (v.corridor || 'Istanbul'))}</span>
            ${v.venueFormat === 'Fairground Mega-Expo (TÜYAP / İFM)' ? '<span class="badge badge-did">Fairground</span>' : '<span class="badge badge-will">5★ Hotel / Core</span>'}
          </div>
          <h4>${S.esc(v.name)}</h4>
          ${v.address ? `<p class="cell-sub" style="margin:2px 0 4px;">${S.esc(v.address)}</p>` : ''}
          <p>${S.esc(v.capacity)}</p>
          ${vid ? `<div class="venue-metrics-bar">
            <span>Total: <strong>${totCnt}</strong></span>
            <span>YAPACAK: <strong style="color:var(--emerald);">${yCnt}</strong></span>
            <span>YAPTI: <strong>${ypCnt}</strong></span>
            <span>Arab/Int'l: <strong style="color:var(--brass);">${arabCnt + intlCnt}</strong></span>
          </div>` : ''}
        </div>
        <div class="action-row" style="justify-content:space-between;align-items:center;">
          <div style="display:flex;gap:5px;flex-wrap:wrap;">
            ${vid ? `<button type="button" class="btn btn-primary btn-sm" onclick="filterByVenueId('${S.esc(vid)}')">✓ Include (${totCnt})</button>` : ''}
            ${vid ? `<button type="button" class="btn btn-glass btn-sm" style="color:var(--danger);" onclick="excludeVenueById('${S.esc(vid)}')">✕ Exclude</button>` : ''}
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
            <tr><td>Live Accounts</td>${vList.map((v) => { const lv = window.ROYAL_GRAPH?.getVenueStats(v.venueId); return `<td><strong>${lv ? lv.totalCount : v.leadCount} Total</strong> · ${lv ? lv.yapacakCount : v.yapacakCount} YAPACAK</td>`; }).join('')}</tr>
            <tr><td>Worked Track Record</td>${vList.map((v) => `<td>${v.worked ? '★ Worked Royal MICE Hall' : 'Verified 5★ Target'}</td>`).join('')}</tr>
          </tbody>
        </table>
      </div>
    `;
    $('#btnClearHotelCompare')?.addEventListener('click', () => { compareHotelIds.clear(); renderVenuesTab(); });
  }

  function renderSettingsModal() {
    const body = $('#settingsModalBody');
    if (!ST || !body) return;
    const cfg = ST.getConfig();
    const hMeta = R.getHistoryMeta();
    $$('#settingsTabs .smart-pill').forEach((t) => t.classList.toggle('active', t.dataset.stab === activeSettingsTab));

    if (activeSettingsTab === 'weights') {
      const w = cfg.weights;
      const sliders = [
        { k: 'gccMenaBonus', label: '★ GCC & MENA Arab Weight', min: 0, max: 35, prefix: '+' },
        { k: 'intGeoBonus', label: '★ International Origin Weight', min: 0, max: 30, prefix: '+' },
        { k: 'hotelEventBonus', label: '★ 5★ Hotel Event Bonus', min: 0, max: 25, prefix: '+' },
        { k: 'fairgroundPenalty', label: 'TÜYAP / İFM Fairground Offset', min: 0, max: 35, prefix: '-' },
        { k: 'yapacakBonus', label: 'Confirmed (YAPACAK) Weight', min: 0, max: 25, prefix: '+' },
        { k: 'workedHallBonus', label: '★ Worked Royal Hall Bonus', min: 0, max: 25, prefix: '+' },
        { k: 'waBonus', label: 'Active WhatsApp Bonus', min: 0, max: 20, prefix: '+' },
        { k: 'directMailBonus', label: 'Direct Executive Mail Bonus', min: 0, max: 20, prefix: '+' }
      ];
      body.innerHTML = `
        <label style="display:flex;align-items:center;gap:8px;font-size:12.5px;font-weight:600;">
          <input type="checkbox" id="cfgUseDynamicScore" ${cfg.useDynamicScoring ? 'checked' : ''} />
          Enable Real-Time Weighted Scoring Across All ${getLeads().length} Accounts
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
      $('#cfgUseDynamicScore')?.addEventListener('change', (e) => { ST.saveConfig({ useDynamicScoring: e.target.checked }); R.refreshScores(); });
      body.querySelectorAll('.cfg-weight-rng').forEach((rng) => {
        rng.addEventListener('input', (e) => { rng.previousElementSibling.querySelector('strong').textContent = `${rng.dataset.pfx || '+'}${e.target.value}`; });
        rng.addEventListener('change', (e) => { ST.saveConfig({ weights: { [e.target.dataset.wk]: Number(e.target.value) } }); R.refreshScores(); showToast('Scores recalculated'); });
      });
    } else if (activeSettingsTab === 'segments') {
      body.innerHTML = `
        <h4 style="margin:0;">Customizable Segments</h4>
        <div class="cfg-row-list">
          ${Object.entries(cfg.segmentMeta).map(([k, m]) => `
            <div class="cfg-row-item">
              <strong class="mono">${S.esc(k)}</strong>
              <input type="text" class="cfg-seg-lbl" data-segk="${S.esc(k)}" value="${S.esc(m.label)}" />
              <label style="font-size:12px;"><input type="checkbox" class="cfg-seg-en" data-segk="${S.esc(k)}" ${m.enabled ? 'checked' : ''} /> Active</label>
            </div>
          `).join('')}
        </div>
      `;
      body.querySelectorAll('.cfg-seg-lbl').forEach((inp) => inp.addEventListener('change', (e) => { ST.saveConfig({ segmentMeta: { [e.target.dataset.segk]: { label: e.target.value } } }); R.emit('layout:changed'); }));
      body.querySelectorAll('.cfg-seg-en').forEach((chk) => chk.addEventListener('change', (e) => { ST.saveConfig({ segmentMeta: { [e.target.dataset.segk]: { enabled: e.target.checked } } }); R.emit('query:changed'); }));
    } else if (activeSettingsTab === 'categories') {
      body.innerHTML = `
        <h4 style="margin:0;">Active MICE Categories</h4>
        <div class="cfg-row-list">
          ${S.MICE_CATEGORIES.map((cat) => {
            const hidden = (cfg.hiddenCategories || []).includes(cat);
            return `<div class="cfg-row-item" style="grid-template-columns:1fr auto;">
              <strong>${S.esc(cat)}</strong>
              <label style="font-size:12px;"><input type="checkbox" class="cfg-cat-chk" value="${S.esc(cat)}" ${hidden ? '' : 'checked'} /> Visible</label>
            </div>`;
          }).join('')}
        </div>
      `;
      body.querySelectorAll('.cfg-cat-chk').forEach((chk) => chk.addEventListener('change', () => {
        const hidden = Array.from(body.querySelectorAll('.cfg-cat-chk')).filter((c) => !c.checked).map((c) => c.value);
        ST.saveConfig({ hiddenCategories: hidden });
        R.emit('query:changed');
      }));
    } else {
      body.innerHTML = `
        <div class="weight-grid">
          <div class="weight-card">
            <div class="weight-card-head"><span>Display Currency</span></div>
            <select id="cfgCurrencySel" style="width:100%;padding:6px;border-radius:8px;border:1px solid var(--hairline-strong);">
              <option value="USD" ${cfg.currency === 'USD' ? 'selected' : ''}>USD ($)</option>
              <option value="EUR" ${cfg.currency === 'EUR' ? 'selected' : ''}>EUR (€)</option>
              <option value="TRY" ${cfg.currency === 'TRY' ? 'selected' : ''}>TRY (₺)</option>
            </select>
          </div>
          <div class="weight-card">
            <div class="weight-card-head"><span>Local Mutation Ledger</span><strong class="mono">${hMeta.editedCount} edited · ${hMeta.customCount} custom</strong></div>
            <button type="button" class="btn btn-glass btn-sm" id="btnResetMutationLedger" style="color:var(--danger);">Revert All Local Edits</button>
          </div>
        </div>
        <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:8px;">
          <button type="button" class="btn btn-glass btn-sm" id="btnResetWorkspaceCfg">Reset Workspace Defaults</button>
        </div>
      `;
      $('#cfgCurrencySel')?.addEventListener('change', (e) => { ST.saveConfig({ currency: e.target.value }); renderAll(false); showToast(`Currency → ${e.target.value}`); });
      $('#btnResetMutationLedger')?.addEventListener('click', () => { if (confirm('Revert all local edits to base leads.json?')) { R.resetAllEdits(); renderSettingsModal(); showToast('Local edits reverted'); } });
      $('#btnResetWorkspaceCfg')?.addEventListener('click', () => { ST.resetConfig(); pageSize = 25; R.refreshScores(); renderSettingsModal(); showToast('Settings restored'); });
    }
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
        <span>Selected Istanbul Venue</span><strong>${S.esc(lead.targetVenue || lead.pastVenue || 'Istanbul 5★ Hotel')}</strong>
        <span>Client Contact</span><strong>${S.esc(lead.contactName || 'Events Lead')} (${S.esc(lead.personalEmail || lead.corpEmail || lead.whatsapp || '-')})</strong>
      </div>
      <h4 style="margin:12px 0 6px;">Included Royal MICE Production Scope</h4>
      <ul style="margin:0 0 12px;padding-left:18px;font-size:13px;line-height:1.6;">
        ${(quote.chosen || []).map((it) => `<li><strong>${S.esc(it)}</strong> — Turnkey staging, technical AV &amp; bilingual floor management</li>`).join('')}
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
    $('#btnCopyProposalText').onclick = () => window.copyText(`${lead.company} (${lead.orgId})\nVenue: ${lead.targetVenue}\nEstimate: ${quote.formatted}\n\n${pitchText}`, 'Proposal summary copied');
  };

  function renderOsintTab() {
    const target = $('#dorkTargetInput')?.value.trim() || 'Hilton Bomonti';
    const city = $('#dorkCityInput')?.value.trim() || 'Istanbul';
    if (!$('#osintMethodsGrid')) return;
    $('#osintMethodsGrid').innerHTML = window.ROYAL_REF.OSINT_METHODS.map((m) => {
      const query = m.template.replaceAll('{target}', target).replaceAll('{city}', city);
      const url = m.engine === 'direct' ? query : `https://www.google.com/search?q=${encodeURIComponent(query)}`;
      return `<div class="intel-card">
        <div><span class="badge badge-brass">${S.esc(m.layer)}</span><h4>${S.esc(m.title)}</h4><p>${S.esc(m.desc)}</p></div>
        <div class="dork-code">${S.esc(query)}</div>
        <div class="action-row"><a class="btn btn-primary btn-sm" href="${S.esc(url)}" target="_blank" rel="noopener">Run Query</a><button type="button" class="btn btn-glass btn-sm" onclick='copyText(${JSON.stringify(query)}, "Query copied")'>Copy</button></div>
      </div>`;
    }).join('');
  }

  function renderGithubTab() {
    if ($('#apiIntegrationsGrid') && window.ROYAL_REF.API_STACK) {
      $('#apiIntegrationsGrid').innerHTML = window.ROYAL_REF.API_STACK.map((s) => `<div class="intel-card"><div><span class="badge badge-blue">${S.esc(s.tag)}</span><h4>${S.esc(s.title)}</h4><p>${S.esc(s.desc)}</p></div></div>`).join('');
    }
    if ($('#agentsPipeline')) $('#agentsPipeline').innerHTML = window.ROYAL_REF.AGENTS.map((a) => `<div class="agent-box"><strong>${S.esc(a.name)}</strong><span>${S.esc(a.desc)}</span></div>`).join('');
    if ($('#antigravityGrid')) $('#antigravityGrid').innerHTML = window.ROYAL_REF.ANTIGRAVITY_FEATURES.map((f) => `<div class="intel-card"><div><span class="badge badge-brass">${S.esc(f.tag)}</span><h4>${S.esc(f.name)}</h4><p>${S.esc(f.desc)}</p></div></div>`).join('');
    if ($('#githubToolsGrid')) {
      $('#githubToolsGrid').innerHTML = window.ROYAL_REF.GITHUB_TOOLS.map((g) => `
        <div class="intel-card">
          <div><div style="display:flex;justify-content:space-between;gap:6px;margin-bottom:4px;"><span class="badge badge-blue">${S.esc(g.role)}</span><span class="badge badge-slate">${S.esc(g.lang)}</span></div><h4>${S.esc(g.repo)}</h4><p>${S.esc(g.desc)}</p></div>
          <div class="action-row"><a class="btn btn-emerald btn-sm" href="${S.esc(g.url)}" target="_blank" rel="noopener">GitHub Repo</a><button type="button" class="btn btn-glass btn-sm" onclick="copyText('git clone ${S.esc(g.url)}.git', 'git clone copied')">git clone</button></div>
        </div>
      `).join('');
    }
  }

  function renderCmdResults(q) {
    const term = (q || '').trim().toLowerCase();
    const quickActions = [
      { title: 'Include Hilton Bomonti + Çırağan (YAPTI & YAPACAK)', sub: 'Query Recipe', action: () => { Q.applyRecipe('rcp-hilton-ciragan-events'); switchTab('crm'); } },
      { title: '5★ Hotel Core Only (Exclude TÜYAP / İFM)', sub: 'Query Recipe', action: () => { Q.applyRecipe('rcp-hotel-core-all'); switchTab('crm'); } },
      { title: 'Venue Map', sub: 'Switch view', action: () => switchTab('map') },
      { title: 'Sales Pipeline (Kanban)', sub: 'Switch view', action: () => switchTab('kanban') }
    ].filter((a) => !term || a.title.toLowerCase().includes(term));

    const matches = getLeads().filter((l) => !term || `${l.orgId || ''} ${l.primaryVenueId || ''} ${l.company} ${l.country} ${l.targetVenue}`.toLowerCase().includes(term)).slice(0, 12);
    const el = $('#cmdPaletteResults');
    el.innerHTML = [
      ...quickActions.map((a, i) => `<button type="button" class="cmd-item" data-cmd-action="${i}"><div><strong>${S.esc(a.title)}</strong><span>${a.sub}</span></div><span class="badge badge-slate">Action</span></button>`),
      ...matches.map((l) => `<button type="button" class="cmd-item" data-cmd-lead="${S.esc(l.id)}"><div><strong>${S.esc(l.company)}</strong><span>${S.esc(l.primaryVenueId || 'VNU')} · ${S.esc(l.country)} · ${S.esc(l.targetVenue || l.pastVenue || '')}</span></div><span class="badge badge-will">${S.normalizeStage(l)}</span></button>`)
    ].join('');
    el.querySelectorAll('[data-cmd-action]').forEach((b) => b.addEventListener('click', () => { quickActions[Number(b.dataset.cmdAction)].action(); closeCmdPalette(); }));
    el.querySelectorAll('[data-cmd-lead]').forEach((b) => b.addEventListener('click', () => { closeCmdPalette(); window.openDrawer(b.dataset.cmdLead); }));
  }

  function openCmdPalette() {
    $('#cmdPaletteModal').classList.add('open');
    $('#cmdPaletteModal').setAttribute('aria-hidden', 'false');
    renderCmdResults('');
    setTimeout(() => $('#cmdPaletteInput')?.focus(), 40);
  }
  function closeCmdPalette() {
    $('#cmdPaletteModal')?.classList.remove('open');
    $('#cmdPaletteModal')?.setAttribute('aria-hidden', 'true');
  }

  function applyDensity(mode) {
    const wrap = $('#gridWrapper');
    if (!wrap) return;
    wrap.classList.remove('density-compact', 'density-standard', 'density-expanded');
    wrap.classList.add(`density-${mode}`);
    $$('.density-btn').forEach((b) => b.classList.toggle('active', b.dataset.density === mode));
    localStorage.setItem(S.DENSITY_STORAGE_KEY, mode);
    window.ROYAL_GRID.applyDynamicStickyOffsets();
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
      ST?.saveConfig({ columnOrder: arr });
      initSettings();
      renderTableOnly();
    });
    renderLayoutProfilesBar();
  }

  function renderLayoutProfilesBar() {
    const bar = $('#layoutProfilesBar');
    if (!bar || !ST) return;
    const layouts = ST.getLayouts();
    bar.innerHTML = [
      '<span style="font-size:11px;font-weight:700;color:var(--ink-muted);">LAYOUTS:</span>',
      ...layouts.map((ly) => `<button type="button" class="saved-view-chip" data-lyid="${S.esc(ly.id)}">${S.esc(ly.name)}${ly.builtin ? '' : ` <span data-dly="${S.esc(ly.id)}">✕</span>`}</button>`),
      '<button type="button" class="saved-view-chip" id="btnSaveLayoutProfile" style="border-style:dashed;color:var(--sapphire);">+ Save Layout</button>'
    ].join('');
    bar.querySelectorAll('[data-lyid]').forEach((b) => b.addEventListener('click', (e) => {
      if (e.target.dataset.dly) { e.stopPropagation(); ST.deleteLayout(e.target.dataset.dly); renderLayoutProfilesBar(); return; }
      const ly = layouts.find((x) => x.id === b.dataset.lyid);
      if (!ly) return;
      visibleCols = new Set(ly.visibleCols);
      localStorage.setItem(S.COLS_STORAGE_KEY, JSON.stringify(ly.visibleCols));
      ST.saveConfig({ columnOrder: ly.columnOrder || [], pinnedCols: ly.pinnedCols || ['select', 'num', 'eventStage', 'company'], gridViewMode: ly.viewMode || 'table', defaultPageSize: ly.pageSize ?? 25 });
      pageSize = Number(ly.pageSize ?? 25);
      applyDensity(ly.density || 'standard');
      $$('.viewmode-btn').forEach((vb) => vb.classList.toggle('active', vb.dataset.viewmode === (ly.viewMode || 'table')));
      initSettings();
      renderAll();
      showToast(`Applied layout "${ly.name}"`);
    }));
    $('#btnSaveLayoutProfile')?.addEventListener('click', () => {
      const name = prompt('Save current Columns, Order, Pins, Widths & Density as:');
      if (!name) return;
      const cfg = ST.getConfig();
      ST.saveLayout({ name, visibleCols: Array.from(visibleCols), columnOrder: cfg.columnOrder || [], pinnedCols: cfg.pinnedCols || [], pageSize, viewMode: cfg.gridViewMode || 'table', density: localStorage.getItem(S.DENSITY_STORAGE_KEY) || 'standard' });
      renderLayoutProfilesBar();
      showToast(`Layout "${name}" saved`);
    });
  }

  // Subscribe to Reactive Store
  R.subscribe(['leads:loaded', 'leads:mutated'], () => renderAll(true));
  R.subscribe(['query:changed'], () => { page = 1; renderAll(true); });
  R.subscribe(['layout:changed'], () => { initSettings(); renderTableOnly(); });
  R.subscribe(['lang:changed'], () => { applyLocalization(); renderAll(false); });

  // Wire Command Toolbar & Top Actions
  $$('.nav-tab').forEach((btn) => btn.addEventListener('click', () => switchTab(btn.dataset.tab)));
  $$('.lang-btn').forEach((btn) => btn.addEventListener('click', () => R.setLang(btn.dataset.langUi)));
  $('#btnUndoAction')?.addEventListener('click', () => { const lbl = R.undo(); if (lbl) showToast(`Undid: ${lbl}`); });
  $('#btnRedoAction')?.addEventListener('click', () => { const lbl = R.redo(); if (lbl) showToast(`Redid: ${lbl}`); });

  $('#btnToggleAnalytics')?.addEventListener('click', () => {
    const next = !(ST?.getConfig().analyticsExpanded);
    ST?.saveConfig({ analyticsExpanded: next });
    renderAll(false);
  });

  $('#recipeSelect')?.addEventListener('change', (e) => {
    const rcp = Q.applyRecipe(e.target.value);
    if (rcp) showToast(`Query Applied: ${rcp.name}`);
  });
  $('#filterMicePillar')?.addEventListener('change', (e) => Q.setPillar(e.target.value));
  $('#groupBySelect')?.addEventListener('change', (e) => Q.setGroupBy(e.target.value));
  $('#btnExpandAllGroups')?.addEventListener('click', () => { window.ROYAL_GRID.expandAllGroups(); renderTableOnly(); });
  $('#btnCollapseAllGroups')?.addEventListener('click', () => {
    const grps = window.ROYAL_GRAPH.groupLeads(getFilteredLeads(), Q.getAst().groupBy);
    window.ROYAL_GRID.collapseAllGroups(grps.map((g) => g.key));
    renderTableOnly();
  });

  let searchTimer = null;
  $('#searchInput')?.addEventListener('input', (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => Q.setSearch(e.target.value), 120);
  });

  $('#btnOpenQueryBuilder')?.addEventListener('click', () => {
    const pop = $('#queryBuilderPopover');
    if (!pop) return;
    pop.hidden = !pop.hidden;
    if (!pop.hidden) renderQueryBuilder();
  });

  $('#btnResetFilters')?.addEventListener('click', () => {
    if ($('#searchInput')) $('#searchInput').value = '';
    ST?.resetFacets();
    Q.reset();
    showToast('All query rules cleared');
  });

  $$('.viewmode-btn').forEach((btn) => btn.addEventListener('click', () => {
    $$('.viewmode-btn').forEach((b) => b.classList.toggle('active', b === btn));
    ST?.saveConfig({ gridViewMode: btn.dataset.viewmode });
    renderTableOnly();
  }));
  $$('.density-btn').forEach((btn) => btn.addEventListener('click', () => applyDensity(btn.dataset.density)));

  $('#btnColumnStudio')?.addEventListener('click', () => { $('#columnStudio').hidden = !$('#columnStudio').hidden; });
  $('#btnCloseColumnStudio')?.addEventListener('click', () => { $('#columnStudio').hidden = true; });
  $('#btnResetColOrder')?.addEventListener('click', () => {
    ST?.saveConfig({ columnOrder: [], colWidths: {}, pinnedCols: ['select', 'num', 'eventStage', 'company'] });
    initSettings();
    renderTableOnly();
    showToast('Column order, pins & widths reset');
  });
  $$('.preset-btn').forEach((btn) => btn.addEventListener('click', () => {
    $$('.preset-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    visibleCols = new Set(COLUMN_PRESETS[btn.dataset.preset] || COLUMN_PRESETS.all);
    localStorage.setItem(S.COLS_STORAGE_KEY, JSON.stringify(Array.from(visibleCols)));
    initSettings();
    renderTableOnly();
  }));

  // Export Popover Menu
  $('#btnExportMenu')?.addEventListener('click', (e) => {
    e.stopPropagation();
    const m = $('#exportMenuPopover');
    if (m) m.hidden = !m.hidden;
  });
  document.addEventListener('click', (e) => {
    const m = $('#exportMenuPopover');
    if (m && !m.hidden && !e.target.closest('.export-dropdown-wrap')) m.hidden = true;
  });
  $('#btnExpVisibleCsv')?.addEventListener('click', () => {
    S.downloadCsv(getFilteredLeads(), `Royal_MICE_VisibleCols_${new Date().toISOString().slice(0, 10)}.csv`, visibleCols);
    $('#exportMenuPopover').hidden = true;
    showToast('Visible columns CSV exported');
  });
  $('#btnExpFullCsv')?.addEventListener('click', () => {
    S.downloadCsv(getFilteredLeads(), `Royal_MICE_FullQuery_${new Date().toISOString().slice(0, 10)}.csv`);
    $('#exportMenuPopover').hidden = true;
    showToast('Full filtered CSV exported');
  });
  $('#btnExpJsonBackup')?.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(getLeads(), null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = `royalmice-portfolio-${new Date().toISOString().slice(0, 10)}.json`; a.click();
    $('#exportMenuPopover').hidden = true;
    showToast('JSON backup downloaded');
  });
  $('#btnShareQueryLink')?.addEventListener('click', () => {
    window.copyText(window.location.href, 'Shareable Boolean Query link copied!');
    $('#exportMenuPopover').hidden = true;
  });

  // Bulk Action Bar
  $('#bulkStatusSelect')?.addEventListener('change', (e) => {
    const val = e.target.value; if (!val) return;
    const count = R.mutateMany(selectedIds, { status: val }, `Bulk → ${val}`);
    e.target.value = '';
    showToast(`${count} accounts → ${val}`);
  });
  $('#btnBulkCopyEmails')?.addEventListener('click', () => {
    const mails = getLeads().filter((l) => selectedIds.has(l.id)).map((l) => l.personalEmail || l.corpEmail || l.email).filter(Boolean);
    if (!mails.length) { showToast('No emails in selected rows'); return; }
    window.copyText(mails.join(', '), `${mails.length} emails copied`);
  });
  $('#btnBulkExportCsv')?.addEventListener('click', () => {
    const sel = getLeads().filter((l) => selectedIds.has(l.id));
    S.downloadCsv(sel, `Royal_MICE_Selected_${sel.length}.csv`);
    showToast(`${sel.length} selected exported`);
  });
  $('#btnClearSelection')?.addEventListener('click', () => { selectedIds.clear(); renderTableOnly(); });

  // Settings Modal & Command Palette
  const openSettings = () => { renderSettingsModal(); $('#settingsModal').classList.add('open'); $('#settingsModal').setAttribute('aria-hidden', 'false'); };
  const closeSettings = () => { $('#settingsModal').classList.remove('open'); $('#settingsModal').setAttribute('aria-hidden', 'true'); };
  $('#btnOpenSettings')?.addEventListener('click', openSettings);
  $('#btnCloseSettings')?.addEventListener('click', closeSettings);
  $$('#settingsTabs .smart-pill').forEach((t) => t.addEventListener('click', () => { activeSettingsTab = t.dataset.stab; renderSettingsModal(); }));

  $('#btnResetTimelineFilter')?.addEventListener('click', () => Q.setTimeBucket(null));
  $('#btnResetClusterFilter')?.addEventListener('click', () => Q.setCluster(null));
  $('#btnResetChannelFilter')?.addEventListener('click', () => Q.setChannel(null));

  $('#btnCmdPalette')?.addEventListener('click', openCmdPalette);
  $('#btnCloseCmdPalette')?.addEventListener('click', closeCmdPalette);
  $('#cmdPaletteInput')?.addEventListener('input', (e) => renderCmdResults(e.target.value));

  window.addEventListener('keydown', (e) => {
    const tag = (document.activeElement?.tagName || '').toLowerCase();
    const typing = tag === 'input' || tag === 'textarea' || tag === 'select';
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openCmdPalette(); return; }
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
      if (!typing) { e.preventDefault(); const lbl = R.undo(); if (lbl) showToast(`Undid: ${lbl}`); }
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'z') {
      if (!typing) { e.preventDefault(); const lbl = R.redo(); if (lbl) showToast(`Redid: ${lbl}`); }
      return;
    }
    if (!typing && e.key === '/') { e.preventDefault(); $('#searchInput')?.focus(); }
    if (!typing && (e.key === 'j' || e.key === 'ArrowDown')) { if (window.ROYAL_GRID.stepRowFocus(1)) e.preventDefault(); }
    if (!typing && (e.key === 'k' || e.key === 'ArrowUp')) { if (window.ROYAL_GRID.stepRowFocus(-1)) e.preventDefault(); }
    if (!typing && e.key === 'Enter') { window.ROYAL_GRID.openFocusedRow(); }
    if (!typing && e.key.toLowerCase() === 'x') { window.ROYAL_GRID.toggleFocusedSelection(); }
    if (!typing && /^[1-7]$/.test(e.key)) {
      const tabs = ['crm', 'calendar', 'map', 'kanban', 'osint', 'venues', 'github'];
      if (tabs[Number(e.key) - 1]) switchTab(tabs[Number(e.key) - 1]);
    }
    if (e.key === 'Escape') {
      closeCmdPalette(); closeSettings();
      if ($('#queryBuilderPopover')) $('#queryBuilderPopover').hidden = true;
      if ($('#columnStudio')) $('#columnStudio').hidden = true;
      if ($('#exportMenuPopover')) $('#exportMenuPopover').hidden = true;
      $('#proposalModal')?.classList.remove('open');
      window.ROYAL_DRAWER?.close(); window.ROYAL_MOBILE?.closeSheet();
    }
  });

  $('#btnCloseDrawer')?.addEventListener('click', () => window.ROYAL_DRAWER.close());
  $('#drawerBackdrop')?.addEventListener('click', () => window.ROYAL_DRAWER.close());
  $('#fileImport')?.addEventListener('change', (e) => {
    const file = e.target.files[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(String(ev.target.result || ''));
        const cnt = R.importLeads(parsed);
        showToast(`${cnt} leads imported cleanly`);
      } catch (_) { showToast('Invalid JSON file'); }
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  });

  const openModal = () => { $('#leadModal').classList.add('open'); $('#leadModal').setAttribute('aria-hidden', 'false'); };
  const closeModal = () => { $('#leadModal').classList.remove('open'); $('#leadModal').setAttribute('aria-hidden', 'true'); };
  $('#btnAddLead')?.addEventListener('click', openModal);
  $('#btnCloseModal')?.addEventListener('click', closeModal);
  $('#btnCancelModal')?.addEventListener('click', closeModal);

  $('#leadForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const corpEmail = fd.get('corpEmail') || '', personalEmail = fd.get('personalEmail') || '';
    const pillar = fd.get('micePillar') || 'Conferences';
    const seg = fd.get('segment') || 'GCC & Gulf Markets';
    const stageVal = fd.get('eventStage') || 'YAPACAK';
    const budgetTierStr = fd.get('budgetTier') || 'Full Turnkey ($45K–$100K)';
    const geoMap = { 'GCC & Gulf Markets': 'GCC & Gulf', 'MENA & Levant': 'MENA & Levant', 'Europe & UK': 'Europe & UK', 'Global & APAC': 'Americas & APAC', 'Türkiye Enterprise': 'Türkiye' };
    const geoRegion = geoMap[seg] || (/türkiye|turkey|istanbul/i.test(fd.get('country') || '') ? 'Türkiye' : 'GCC & Gulf');
    const budgetBand = /100k|120k|enterprise/i.test(budgetTierStr) ? 'enterprise' : /mid/i.test(budgetTierStr) ? 'midscale' : /boutique/i.test(budgetTierStr) ? 'boutique' : 'turnkey';
    const seqNum = getLeads().length + 101;
    const isArab = geoRegion === 'GCC & Gulf' || geoRegion === 'MENA & Levant';
    const isIntl = !isArab && geoRegion !== 'Türkiye';
    R.addCustomLead({
      id: `lead-${Date.now()}`,
      orgId: `ORG-${isArab ? 'AE' : isIntl ? 'GL' : 'TR'}-${seqNum}`,
      eventId: `EVT-27-${seqNum}`,
      primaryVenueId: 'VNU-IST-CTY',
      venueIds: ['VNU-IST-CTY'],
      targetVenueIds: ['VNU-IST-CTY'],
      pastVenueIds: [],
      targetPriority: isArab ? 'Arab & GCC Priority' : (isIntl ? 'International Priority' : 'Türkiye Enterprise'),
      score: Number(fd.get('score')) || 82,
      eventStage: stageVal,
      micePillar: pillar,
      miceCategory: fd.get('miceCategory') || 'Executive Summits & Business Forums',
      paxTier: fd.get('paxTier') || 'Mid · 150–400 PAX',
      roomSetup: fd.get('roomSetup') || 'Plenary + Breakouts',
      budgetTier: budgetTierStr,
      budgetBand,
      paxBand: 'mid',
      budgetEstimateUsd: budgetBand === 'enterprise' ? 120000 : 65000,
      bookingWindow: stageVal === 'YAPACAK' ? 'Immediate · Q4 2026–Q1 2027' : 'Strategic Prospect',
      rfpScope: ['Venue Sourcing', 'AV & LED Stage', 'Simultaneous'],
      company: fd.get('company'), country: fd.get('country'), language: fd.get('language'), segment: seg, geoRegion,
      subSegment: fd.get('vertical') || seg, buyerPersona: 'Corporate Events Desk', serviceDemand: 'LED Stage & Full AV',
      venueCorridor: 'Congress Valley · Bomonti & ICC',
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
    e.target.reset();
    closeModal();
    showToast('New account added to pipeline');
  });

  $('#dorkTargetInput')?.addEventListener('input', renderOsintTab);
  $('#dorkCityInput')?.addEventListener('input', renderOsintTab);
  $('#venueSearchInput')?.addEventListener('input', renderVenuesTab);
  $$('#venueFilterPills [data-vf]').forEach((b) => b.addEventListener('click', () => {
    $$('#venueFilterPills [data-vf]').forEach((x) => x.classList.toggle('active', x === b));
    activeVenueFilter = b.dataset.vf;
    renderVenuesTab();
  }));
  window.addEventListener('scroll', () => $('#topBar')?.classList.toggle('scrolled', window.scrollY > 18), { passive: true });
  window.addEventListener('resize', () => window.ROYAL_GRID.applyDynamicStickyOffsets(), { passive: true });

  // Bootstrap
  if (window.ROYAL_MAP) window.ROYAL_MAP.bindControls(getLeads);
  if (window.ROYAL_MOBILE) window.ROYAL_MOBILE.bind({ getLeads, onMoveStatus: moveLeadStatus, onOpenAddModal: openModal, onConfigChange: () => renderAll(true) });
  applyLocalization();
  Q.loadFromHash(window.location.hash);
  if ($('#searchInput') && Q.getAst().search) $('#searchInput').value = Q.getAst().search;
  initSettings();
  renderOsintTab();
  renderVenuesTab();
  renderGithubTab();
  try {
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const tabParam = hashParams.get('tab');
    if (tabParam && document.querySelector(`.nav-tab[data-tab="${tabParam}"]`)) switchTab(tabParam);
  } catch (_) {}
  initLeads();
})();
