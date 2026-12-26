/* ==========================================================================
   Royal MICE v17 — Multi-Page Reactive Application Orchestrator
   Supports: index.html (crm), calendar.html, map.html, pipeline.html,
             venues.html, system.html with IndexedDB + Normalized Backend DB
   ========================================================================== */
(() => {
  const S = window.ROYAL_STORE;
  const ST = window.ROYAL_SETTINGS;
  const R = window.ROYAL_STATE;
  const Q = window.ROYAL_QUERY;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));

  const CURRENT_PAGE = document.body?.dataset?.page || 'crm';

  // Init Shared Multi-Page Header & Modals before querying modal DOM hooks
  if (window.ROYAL_CHROME) window.ROYAL_CHROME.initChrome();

  // Redirect legacy hash bookmarks (#tab=venues -> venues.html) cleanly
  try {
    const initParams = new URLSearchParams((window.location.hash || '').replace(/^#/, ''));
    const legacyTab = initParams.get('tab');
    const pageMap = { calendar: 'calendar.html', map: 'map.html', kanban: 'pipeline.html', osint: 'pipeline.html', venues: 'venues.html', github: 'system.html' };
    if (CURRENT_PAGE === 'crm' && legacyTab && pageMap[legacyTab]) {
      window.location.replace(pageMap[legacyTab]);
      return;
    }
  } catch (_) {}

  let activeVenueFilter = 'ALL';
  let compareHotelIds = new Set();
  let selectedIds = new Set();
  const COLUMNS = S.createColumns(selectedIds);

  const COLUMN_PRESETS = {
    core10: S.CORE_10_COLS || ['select', 'num', 'eventStage', 'company', 'score', 'scaleScope', 'neredeYapti', 'targetPlan', 'contactReach', 'pipelineAction'],
    calling: ['select', 'num', 'eventStage', 'company', 'score', 'contactReach', 'pipelineAction'],
    proof: ['select', 'num', 'eventStage', 'company', 'neredeYapti', 'targetPlan', 'trackRecord5Y', 'whyTurkey', 'sources'],
    outreach: ['select', 'num', 'eventStage', 'company', 'score', 'neredeYapti', 'targetPlan', 'contactReach', 'pipelineAction', 'digitalSignals', 'hook', 'quickOps'],
    all: COLUMNS.map((c) => c.id)
  };

  let visibleCols = new Set(COLUMN_PRESETS.core10);
  let activeSettingsTab = 'weights';
  let page = 1;
  let pageSize = ST ? Number(ST.getConfig().defaultPageSize || 25) : 25;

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
  function getVenues() {
    const v = R ? R.getVenues() : [];
    if (Array.isArray(v) && v.length) { window.ROYAL_VENUES = v; return v; }
    return Array.isArray(window.ROYAL_VENUES) ? window.ROYAL_VENUES : [];
  }
  function getFilteredLeads() { return Q ? Q.filterAndSort(getLeads()) : getLeads(); }

  function navigateToGridWithCurrentQuery() {
    const qPayload = Q ? Q.serializeSharePayload() : '';
    window.location.href = qPayload ? `index.html#q=${qPayload}` : 'index.html';
  }

  async function initLeads() {
    const legacyRaw = localStorage.getItem(S.STORAGE_KEY) || S.LEGACY_KEYS.map((k) => localStorage.getItem(k)).find(Boolean);
    await R.hydrateFromBackend(legacyRaw);
    getVenues();
  }

  function renderRecipeSelect() {
    const sel = $('#recipeSelect');
    if (!sel || !Q) return;
    const ast = Q.getAst();
    const recipes = Q.getRecipes();
    sel.innerHTML = [
      `<option value="ALL">${ast.activeRecipeId ? 'All (Reset Recipe)' : 'All · Saved Queries (▾)'}</option>`,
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
        pieces.push(`<button type="button" class="mini-btn" id="btnPromoteDsl" title="Convert search commands into structured pills">⚡ Convert to Pills</button>`);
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
        label: v.name,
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
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]).map(([val, count]) => ({ val, label: val, count }));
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
          <span class="cell-sub">Select hotels, stages, or segments to include or globally exclude. Live match: <strong style="color:var(--emerald);">${previewCount} accounts</strong></span>
        </div>
        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
          <select id="qbVenueScopeSel" class="qb-mini-sel">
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
            ${i > 0 ? `<button type="button" class="mini-btn danger" data-qb-delgrp="${S.esc(g.id)}">✕</button>` : ''}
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
    $('#qbVenueScopeSel')?.addEventListener('change', (e) => Q.setVenueScope(e.target.value));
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
    $('#qbBtnReset')?.addEventListener('click', () => { if ($('#searchInput')) $('#searchInput').value = ''; Q.reset(); });
    $('#qbBtnSaveRecipe')?.addEventListener('click', () => {
      const name = prompt('Save this Query Recipe as:');
      if (!name) return;
      Q.saveRecipe(name);
      renderRecipeSelect();
      showToast(`Saved "${name}"`);
    });
  }

  function renderTableOnly() {
    if (CURRENT_PAGE !== 'crm' || !$('#crmTable')) return;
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
          window.ROYAL_GRID.renderTable && renderSummaryOnly(filtered, selectedIds);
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

  let tsrColSearchTerm = '';

  function syncTopAtelierTelemetry(allLeads, ast, filteredLeads) {
    if (CURRENT_PAGE !== 'crm' || !Q) return;
    // Live counts inside Quick Segment Pills
    const allN = allLeads.length;
    const arabN = allLeads.filter((l) => l.targetPriority === 'Arab & GCC Priority').length;
    const intlN = allLeads.filter((l) => l.targetPriority === 'International Priority').length;
    const willN = allLeads.filter((l) => S.normalizeStage(l) === 'YAPACAK').length;
    const hotelN = allLeads.filter((l) => !l.isFairgroundMegaExpo && l.venueFormat !== 'Fairground Mega-Expo (TÜYAP / İFM)').length;
    const waN = allLeads.filter((l) => S.cleanPhone(l.whatsapp).length >= 7).length;

    if ($('#qsAllCnt')) $('#qsAllCnt').textContent = allN;
    if ($('#qsArabCnt')) $('#qsArabCnt').textContent = arabN;
    if ($('#qsIntlCnt')) $('#qsIntlCnt').textContent = intlN;
    if ($('#qsWillCnt')) $('#qsWillCnt').textContent = willN;
    if ($('#qsHotelCnt')) $('#qsHotelCnt').textContent = hotelN;
    if ($('#qsWaCnt')) $('#qsWaCnt').textContent = waN;

    // Highlight active Quick Segment & Score Threshold
    const rules = (ast.groups || []).flatMap((g) => g.rules || []);
    const hasRule = (f, v) => rules.some((r) => r.field === f && r.op === 'IN' && (r.values || []).includes(v));
    const anyRuleActive = rules.some((r) => r.values?.length) || (ast.globalExcludes || []).length > 0 || ast.minScore > 0 || Boolean(ast.search);

    $$('.qseg-btn').forEach((b) => {
      const k = b.dataset.qseg;
      let active = false;
      if (k === 'ALL') active = !anyRuleActive;
      else if (k === 'ARAB') active = hasRule('targetPriority', 'Arab & GCC Priority');
      else if (k === 'INTL') active = hasRule('targetPriority', 'International Priority');
      else if (k === 'YAPACAK') active = hasRule('eventStage', 'YAPACAK');
      else if (k === 'HOTEL5') active = hasRule('readiness', 'hotel_core');
      else if (k === 'WA') active = hasRule('readiness', 'has_wa');
      b.classList.toggle('active', active);
    });

    $$('.sc-thresh-btn').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.minscore) === Number(ast.minScore || 0));
    });

    // Populate Quick Hotel & Quick Country Dropdowns
    const hSel = $('#quickHotelSelect');
    if (hSel && window.ROYAL_GRAPH) {
      const venues = window.ROYAL_GRAPH.getVenueOptionsSorted().filter((v) => v.totalCount > 0).slice(0, 32);
      hSel.innerHTML = `<option value="">Otel Seç (${venues.length}) ▾</option>` +
        venues.map((v) => `<option value="${S.esc(v.venueId)}">${S.esc(v.worked ? '★ ' : '')}${S.esc(v.name.split(',')[0].slice(0, 28))} (${v.totalCount})</option>`).join('');
    }
    const cSel = $('#quickCountrySelect');
    if (cSel) {
      const cmap = new Map();
      allLeads.forEach((l) => { const c = l.country || 'Other'; cmap.set(c, (cmap.get(c) || 0) + 1); });
      const topC = Array.from(cmap.entries()).sort((a, b) => b[1] - a[1]).slice(0, 30);
      cSel.innerHTML = `<option value="">Ülke Seç (${topC.length}) ▾</option>` +
        topC.map(([c, n]) => `<option value="${S.esc(c)}">${S.esc(c)} (${n})</option>`).join('');
    }

    // Sync Dual Sort Selects + Smart Pin + Page Size buttons
    const sp = ast.sortPrimary || { key: 'score', dir: 'desc' };
    const ss = ast.sortSecondary || { key: 'targetPriority', dir: 'desc' };
    if ($('#tsrSortPrimary')) $('#tsrSortPrimary').value = `${sp.key}:${sp.dir}`;
    if ($('#tsrSortSecondary')) $('#tsrSortSecondary').value = `${ss.key}:${ss.dir}`;
    const pins = ST?.getConfig().pinnedCols || ['select', 'num', 'eventStage', 'company'];
    const pinSel = $('#tsrSmartPinSel');
    if (pinSel) {
      if (pins.length === 0) pinSel.value = '0';
      else if (pins.length === 2 && pins.includes('select') && pins.includes('num')) pinSel.value = '2';
      else if (pins.length === 4 && pins.includes('company')) pinSel.value = '4';
      else pinSel.value = 'custom';
    }
    $$('.tsr-ps-btn').forEach((b) => b.classList.toggle('active', Number(b.dataset.ps) === pageSize));

    // Sync Outreach Daily Goal Meter & Due Follow-Ups Badge
    const RO = window.ROYAL_OUTREACH;
    if (RO) {
      if ($('#cmdOutreachClientSel')) $('#cmdOutreachClientSel').value = RO.getMailClient();
      const d = RO.getDailyStats();
      const g = RO.getDailyGoal();
      const tot = d.wa + d.mail;
      if ($('#dailyOutreachNum')) $('#dailyOutreachNum').textContent = `${tot}/${g}`;
      if ($('#btnDailyOutreachPill')) $('#btnDailyOutreachPill').title = `Bugün: ${d.wa} WhatsApp + ${d.mail} Mail (${d.ids.length} farklı kurum). Hedefi (${g}) değiştirmek için tıklayın.`;
      const due = RO.getDueFollowUps(allLeads);
      const dueBtn = $('#btnDueFollowUpQueue');
      if (dueBtn && $('#dueFollowUpNum')) {
        dueBtn.hidden = due.length === 0;
        $('#dueFollowUpNum').textContent = String(due.length);
      }
    }

    // v20.0 Clean Strip Labels, Badges & Natural Language Summary
    const vis = filteredLeads || allLeads;
    const activeRulesCnt = (ast.groups || []).reduce((s, g) => s + (g.rules || []).length, 0)
      + (ast.search ? 1 : 0) + (ast.minScore > 0 ? 1 : 0)
      + (ast.activePillar && ast.activePillar !== 'ALL' ? 1 : 0)
      + (ast.activeTimeBucket ? 1 : 0) + (ast.activeCluster ? 1 : 0) + (ast.activeChannel ? 1 : 0);

    const ruleBadge = $('#activeRuleBadge');
    if (ruleBadge) {
      ruleBadge.textContent = String(activeRulesCnt);
      ruleBadge.hidden = activeRulesCnt === 0;
    }
    $('#btnPopFilter')?.classList.toggle('has-active', activeRulesCnt > 0);
    if ($('#btnResetFilters')) $('#btnResetFilters').hidden = activeRulesCnt === 0;
    if ($('#btnClearSearch')) $('#btnClearSearch').hidden = !($('#searchInput')?.value);

    const sortLabels = {
      'score:desc': 'Skor ↓', 'score:asc': 'Skor ↑', 'budgetEstimateUsd:desc': 'Bütçe $ ↓',
      'eventStage:asc': 'Aşama', 'targetPriority:desc': 'Arab/Int\'l ★',
      'company:asc': 'Kurum A–Z', 'country:asc': 'Ülke A–Z', 'followUpDate:asc': 'Takip Tarihi'
    };
    const spKey = `${(ast.sortPrimary || { key: 'score', dir: 'desc' }).key}:${(ast.sortPrimary || { key: 'score', dir: 'desc' }).dir}`;
    if ($('#popSortLabel')) $('#popSortLabel').textContent = sortLabels[spKey] || 'Sırala';

    const grpLabels = { none: 'Grupla', venue: 'Grup: Otel', stage: 'Grup: Aşama', country: 'Grup: Ülke', segment: 'Grup: Segment', month: 'Grup: Ay', format: 'Grup: Format', pco: 'Grup: PCO', status: 'Grup: CRM' };
    const curGrp = ast.groupBy || 'none';
    if ($('#popGroupLabel')) $('#popGroupLabel').textContent = grpLabels[curGrp] || 'Grupla';
    $('#btnPopGroup')?.classList.toggle('has-active', curGrp !== 'none');
    $$('#groupByPills [data-grp]').forEach((b) => b.classList.toggle('active', b.dataset.grp === curGrp));

    // Sync Quick Filter chips inside Filter Popover
    const hasRuleVal = (f, v) => (ast.groups || []).some((g) => (g.rules || []).some((r) => r.field === f && r.op === 'IN' && (r.values || []).includes(v)));
    $$('[data-quick-rule]').forEach((b) => {
      const [kind, val] = (b.dataset.quickRule || '').split(':');
      const on = kind === 'stage' ? hasRuleVal('eventStage', val)
        : (kind === 'format' ? hasRuleVal('readiness', 'hotel_core')
        : (kind === 'reach' ? hasRuleVal('readiness', val === 'WA' ? 'has_wa' : 'has_personal_mail') : false));
      b.classList.toggle('active', on);
    });

    const sumEl = $('#liveStripSummary');
    if (sumEl) {
      const totalUsd = vis.reduce((s, x) => s + (Number(x.budgetEstimateUsd) || 35000), 0);
      const avgSc = vis.length ? Math.round(vis.reduce((s, x) => s + (Number(x.score) || 0), 0) / vis.length) : 0;
      const usdTxt = ST ? ST.formatCurrency(totalUsd) : `$${Math.round(totalUsd / 1000)}K`;
      sumEl.innerHTML = `<strong>${vis.length}</strong> / ${allLeads.length} kurum · <b style="color:var(--emerald);">${usdTxt}</b> · Ort. <strong>${avgSc}</strong>`;
    }
  }

  /* ---------------- v20.0 Light Editorial Preferences, Modes & Customizer ---------------- */
  const V20_PREFS_KEY = 'ROYAL_MICE_V20_PREFS';
  const DEFAULT_CHART_ORDER = ['timeline', 'donut', 'mice', 'funnel', 'explorer', 'heatmap', 'histogram', 'channels'];
  const CHART_LABELS = {
    timeline: 'USD Yörünge & Alan Trendi (21–27)',
    donut: 'Pazar & Bütçe Payı Donut',
    mice: 'M·I·C·E 8-Sektör Matrisi',
    funnel: 'Aşama & Dönüşüm Hunisi',
    explorer: 'Keşif Liderleri (Otel / Ülke)',
    heatmap: '12 Aylık Talep Isı Haritası',
    histogram: 'Kalite Skoru Histogramı',
    channels: 'Erişim Kadranı & Eksik Radarı'
  };
  const DEFAULT_V20_PREFS = {
    workMode: 'analytics',
    analyticsMode: 'cockpit',
    analyticsScope: 'filtered',
    surfaceTheme: 'porcelain',
    accentColor: 'sapphire',
    cornerStyle: 'modern',
    rowComfort: 'standard',
    fontSize: 'md',
    zebraRows: false,
    showKpiStrip: true,
    chartGridCols: 4,
    chartOrder: DEFAULT_CHART_ORDER.slice(),
    hiddenCharts: [],
    savedWorkspaceViews: []
  };

  function loadV20Prefs() {
    try {
      const parsed = JSON.parse(localStorage.getItem(V20_PREFS_KEY) || '{}');
      const merged = { ...DEFAULT_V20_PREFS, ...parsed };
      if (!['porcelain', 'champagne', 'mist'].includes(merged.surfaceTheme)) merged.surfaceTheme = 'porcelain';
      if (!['sapphire', 'emerald', 'gold'].includes(merged.accentColor)) merged.accentColor = 'sapphire';
      if (!Array.isArray(merged.chartOrder) || merged.chartOrder.length !== DEFAULT_CHART_ORDER.length) merged.chartOrder = DEFAULT_CHART_ORDER.slice();
      return merged;
    } catch {
      return { ...DEFAULT_V20_PREFS };
    }
  }
  let v20Prefs = loadV20Prefs();
  function saveV20Prefs(patch) {
    v20Prefs = { ...v20Prefs, ...patch };
    if (!['porcelain', 'champagne', 'mist'].includes(v20Prefs.surfaceTheme)) v20Prefs.surfaceTheme = 'porcelain';
    localStorage.setItem(V20_PREFS_KEY, JSON.stringify(v20Prefs));
    applyV20StudioPrefs();
  }

  function renderChartOrderList() {
    const host = $('#chartOrderList');
    if (!host) return;
    const hid = new Set(v20Prefs.hiddenCharts || []);
    const ord = v20Prefs.chartOrder || DEFAULT_CHART_ORDER;
    host.innerHTML = ord.map((cid, i) => `
      <div class="co-row">
        <label class="co-chk"><input type="checkbox" data-co-vis="${cid}" ${hid.has(cid) ? '' : 'checked'} /> <span>${CHART_LABELS[cid] || cid}</span></label>
        <div class="co-btns">
          <button type="button" class="mini-btn" data-co-move="${cid}:-1" ${i === 0 ? 'disabled' : ''}>↑</button>
          <button type="button" class="mini-btn" data-co-move="${cid}:1" ${i === ord.length - 1 ? 'disabled' : ''}>↓</button>
        </div>
      </div>`).join('');
    host.querySelectorAll('[data-co-vis]').forEach((chk) => chk.addEventListener('change', () => {
      const next = new Set(v20Prefs.hiddenCharts || []);
      if (chk.checked) next.delete(chk.dataset.coVis); else next.add(chk.dataset.coVis);
      saveV20Prefs({ hiddenCharts: Array.from(next) });
    }));
    host.querySelectorAll('[data-co-move]').forEach((btn) => btn.addEventListener('click', () => {
      const [cid, dStr] = btn.dataset.coMove.split(':');
      const arr = [...(v20Prefs.chartOrder || DEFAULT_CHART_ORDER)];
      const idx = arr.indexOf(cid);
      const nextIdx = idx + Number(dStr);
      if (idx < 0 || nextIdx < 0 || nextIdx >= arr.length) return;
      [arr[idx], arr[nextIdx]] = [arr[nextIdx], arr[idx]];
      saveV20Prefs({ chartOrder: arr });
    }));
  }

  function applyV20StudioPrefs() {
    document.documentElement.dataset.theme = v20Prefs.surfaceTheme || 'porcelain';
    document.documentElement.dataset.accent = v20Prefs.accentColor || 'sapphire';
    document.documentElement.dataset.corner = v20Prefs.cornerStyle || 'modern';
    document.body.dataset.comfort = v20Prefs.rowComfort || 'standard';
    document.body.dataset.fsize = v20Prefs.fontSize || 'md';
    document.body.classList.toggle('zebra-rows', Boolean(v20Prefs.zebraRows));

    const wrap = $('#analyticsStudioWrap');
    const comp = $('#analyticsCompactStrip');
    const cock = $('#analyticsCockpitWrap');
    if (wrap && comp && cock) {
      wrap.hidden = v20Prefs.analyticsMode === 'focus';
      comp.hidden = v20Prefs.analyticsMode !== 'compact';
      cock.hidden = v20Prefs.analyticsMode !== 'cockpit';
    }
    if ($('#kpiStrip')) $('#kpiStrip').style.display = v20Prefs.showKpiStrip !== false ? '' : 'none';
    if ($('#chkShowKpiStrip')) $('#chkShowKpiStrip').checked = v20Prefs.showKpiStrip !== false;
    if ($('#chkZebraRows')) $('#chkZebraRows').checked = Boolean(v20Prefs.zebraRows);

    const deck = $('#infographicDeck');
    if (deck) {
      deck.classList.toggle('cols-2', Number(v20Prefs.chartGridCols) === 2);
      const hid = new Set(v20Prefs.hiddenCharts || []);
      (v20Prefs.chartOrder || DEFAULT_CHART_ORDER).forEach((cid) => {
        const card = deck.querySelector(`[data-chart-card="${cid}"]`);
        if (card) {
          card.hidden = hid.has(cid);
          deck.appendChild(card);
        }
      });
    }

    $$('#workModeSeg [data-wmode]').forEach((b) => b.classList.toggle('active', b.dataset.wmode === v20Prefs.workMode));
    $$('#analyticsModeSeg [data-amode]').forEach((b) => b.classList.toggle('active', b.dataset.amode === v20Prefs.analyticsMode));
    $$('#analyticsScopeSeg [data-ascope]').forEach((b) => b.classList.toggle('active', b.dataset.ascope === v20Prefs.analyticsScope));
    $$('#chartGridColsSeg [data-cgrid]').forEach((b) => b.classList.toggle('active', Number(b.dataset.cgrid) === Number(v20Prefs.chartGridCols)));
    $$('#surfaceThemeSeg [data-theme-pick]').forEach((b) => b.classList.toggle('active', b.dataset.themePick === v20Prefs.surfaceTheme));
    $$('#accentColorSeg [data-accent]').forEach((b) => b.classList.toggle('active', b.dataset.accent === v20Prefs.accentColor));
    $$('#cornerStyleSeg [data-corner]').forEach((b) => b.classList.toggle('active', b.dataset.corner === v20Prefs.cornerStyle));
    $$('#rowComfortGroup [data-comfort]').forEach((b) => b.classList.toggle('active', b.dataset.comfort === v20Prefs.rowComfort));
    $$('#fontSizeGroup [data-fsize]').forEach((b) => b.classList.toggle('active', b.dataset.fsize === v20Prefs.fontSize));

    const RO = window.ROYAL_OUTREACH;
    if (RO) {
      if ($('#custWaModeSel')) $('#custWaModeSel').value = RO.getWaMode();
      if ($('#custDailyGoalInp')) $('#custDailyGoalInp').value = String(RO.getDailyGoal());
    }
    renderChartOrderList();
    renderPinnedWorkspaceTabs();
  }

  function applyWorkMode(mode) {
    if (mode === 'sales') {
      applyPresetByName('calling');
      saveV20Prefs({ workMode: 'sales', analyticsMode: 'compact', rowComfort: 'compact' });
      showToast('Mod: Satış & WA Masası (Kompakt Özet + 7 Sütun)');
    } else if (mode === 'deep') {
      applyPresetByName('all');
      saveV20Prefs({ workMode: 'deep', analyticsMode: 'focus', rowComfort: 'standard' });
      showToast('Mod: Derin İstihbarat (16 Sütun + Tam Ekran Tablo)');
    } else {
      applyPresetByName('core10');
      saveV20Prefs({ workMode: 'analytics', analyticsMode: 'cockpit', rowComfort: 'standard' });
      showToast('Mod: Yönetici Analitik Kokpiti (8 Grafik + 10 Sütun)');
    }
    renderAll();
  }

  function openCustomizer(tabName) {
    closeAllV20Popovers();
    const drawer = $('#customizerDrawer');
    const bd = $('#customizerBackdrop');
    if (!drawer) return;
    if (tabName) switchCustomizerTab(tabName);
    initSettings();
    applyV20StudioPrefs();
    window.ROYAL_GRID.updateFitPill && window.ROYAL_GRID.updateFitPill();
    drawer.classList.add('open');
    drawer.setAttribute('aria-hidden', 'false');
    if (bd) bd.hidden = false;
  }
  function closeCustomizer() {
    const drawer = $('#customizerDrawer');
    const bd = $('#customizerBackdrop');
    if (drawer) { drawer.classList.remove('open'); drawer.setAttribute('aria-hidden', 'true'); }
    if (bd) bd.hidden = true;
  }
  function switchCustomizerTab(tab) {
    $$('#customizerTabs [data-ctab]').forEach((b) => b.classList.toggle('active', b.dataset.ctab === tab));
    $$('#customizerDrawer [data-cpane]').forEach((p) => { p.hidden = p.dataset.cpane !== tab; });
  }

  function renderPinnedWorkspaceTabs() {
    const host = $('#pinnedWorkspaceTabs');
    const drawerHost = $('#customizerViewsList');
    const views = v20Prefs.savedWorkspaceViews || [];
    const applyView = (id) => {
      const vw = (v20Prefs.savedWorkspaceViews || []).find((x) => x.id === id);
      if (!vw) return;
      if (vw.hash) Q.loadFromHash(vw.hash); else Q.reset();
      if (Array.isArray(vw.visibleCols) && vw.visibleCols.length >= 4) {
        visibleCols = new Set(vw.visibleCols);
        localStorage.setItem(S.COLS_STORAGE_KEY, JSON.stringify(vw.visibleCols));
      }
      if (vw.analyticsMode || vw.rowComfort) saveV20Prefs({ analyticsMode: vw.analyticsMode || v20Prefs.analyticsMode, rowComfort: vw.rowComfort || v20Prefs.rowComfort });
      renderAll();
      showToast(`Görünüm açıldı: ${vw.name}`);
    };
    const delView = (id) => saveV20Prefs({ savedWorkspaceViews: (v20Prefs.savedWorkspaceViews || []).filter((x) => x.id !== id) });

    if (host) {
      host.innerHTML = views.map((v) =>
        `<span class="pinned-ws-chip"><button type="button" class="qseg-btn ws-custom-tab" data-ws-id="${S.esc(v.id)}">★ ${S.esc(v.name)}</button><button type="button" class="ws-del-x" data-ws-del="${S.esc(v.id)}" title="Kaldır">×</button></span>`
      ).join('');
      host.querySelectorAll('[data-ws-id]').forEach((b) => b.addEventListener('click', () => applyView(b.dataset.wsId)));
      host.querySelectorAll('[data-ws-del]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); delView(b.dataset.wsDel); }));
    }
    if (drawerHost) {
      drawerHost.innerHTML = views.length
        ? views.map((v) => `<div class="co-row"><button type="button" class="pop-menu-btn" style="padding:4px 6px;" data-dws-id="${S.esc(v.id)}">★ ${S.esc(v.name)}</button><button type="button" class="mini-btn" data-dws-del="${S.esc(v.id)}">Sil</button></div>`).join('')
        : '<span class="cell-sub">Henüz pinlenen özel görünüm yok. Filtreleyip "+ Şu Anki Görünümü Pinle"ye tıklayın.</span>';
      drawerHost.querySelectorAll('[data-dws-id]').forEach((b) => b.addEventListener('click', () => { applyView(b.dataset.dwsId); closeCustomizer(); }));
      drawerHost.querySelectorAll('[data-dws-del]').forEach((b) => b.addEventListener('click', () => delView(b.dataset.dwsDel)));
    }
  }

  function closeAllV20Popovers() {
    $$('.v20-popover').forEach((p) => { p.hidden = true; });
    $$('[data-pop-trigger]').forEach((b) => b.classList.remove('open'));
    if ($('#searchSuggestPop')) $('#searchSuggestPop').hidden = true;
  }
  function toggleV20Popover(popId) {
    const target = document.getElementById(popId);
    if (!target) return;
    const willOpen = target.hidden;
    closeAllV20Popovers();
    if (willOpen) {
      target.hidden = false;
      document.querySelector(`[data-pop-trigger="${popId}"]`)?.classList.add('open');
    }
  }

  function renderAll() {
    const all = getLeads();
    const filtered = getFilteredLeads();
    const ast = Q.getAst();
    const cfg = ST ? ST.getConfig() : {};

    updateUndoRedoButtons();

    if (CURRENT_PAGE === 'crm') {
      if ($('#kpiStrip')) $('#kpiStrip').style.display = cfg.showKpis !== false ? '' : 'none';
      if ($('#filterMicePillar')) $('#filterMicePillar').value = ast.activePillar || 'ALL';
      if ($('#groupBySelect')) $('#groupBySelect').value = ast.groupBy || 'none';
      const isGrouped = ast.groupBy && ast.groupBy !== 'none';
      if ($('#groupCollapseControls')) $('#groupCollapseControls').hidden = !isGrouped;

      const chartPool = v20Prefs.analyticsScope === 'all' ? all : filtered;

      renderRecipeSelect();
      renderActiveChipsBar();
      renderQueryBuilder();
      syncTopAtelierTelemetry(all, ast, filtered);
      window.ROYAL_CHARTS.renderKPIs(all, filtered, v20Prefs.analyticsScope);
      window.ROYAL_CHARTS.renderCompactStrip(chartPool);
      window.ROYAL_CHARTS.renderTimelineChart(chartPool, ast.activeTimeBucket, (b) => { page = 1; Q.setTimeBucket(b); });
      window.ROYAL_CHARTS.renderMarketDonutChart(chartPool);
      window.ROYAL_CHARTS.renderMiceMatrixChart(chartPool);
      window.ROYAL_CHARTS.renderStageFunnelChart(chartPool);
      window.ROYAL_CHARTS.renderExplorerCard(chartPool, ast.activeCluster, (c) => { page = 1; Q.setCluster(c); });
      window.ROYAL_CHARTS.renderMonthlyHeatmapChart(chartPool);
      window.ROYAL_CHARTS.renderScoreHistogramChart(chartPool);
      window.ROYAL_CHARTS.renderChannelChart(chartPool, ast.activeChannel, (ch) => { page = 1; Q.setChannel(ch); });
      applyV20StudioPrefs();
      initSettings();
      renderTableOnly();
    } else if (CURRENT_PAGE === 'calendar') {
      renderCalendarTab();
    } else if (CURRENT_PAGE === 'map') {
      if (window.ROYAL_MAP) window.ROYAL_MAP.render(all);
    } else if (CURRENT_PAGE === 'pipeline') {
      if (window.ROYAL_PIPELINE) window.ROYAL_PIPELINE.renderKanban(all, moveLeadStatus);
      renderOsintTab();
    } else if (CURRENT_PAGE === 'venues') {
      renderVenuesTab();
    } else if (CURRENT_PAGE === 'system') {
      renderSystemPage(all);
    }

    if (window.ROYAL_MOBILE) window.ROYAL_MOBILE.renderAll(all, moveLeadStatus);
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
        }, `Assign ${vObj.name}`);
        window.openDrawer(item.id);
        showToast(`${item.company} → ${vObj.name}`);
      },
      onFocusMap: (item) => {
        window.ROYAL_DRAWER.close();
        if (CURRENT_PAGE !== 'map') {
          localStorage.setItem('royal_mice_focus_lead', item.id);
          window.location.href = 'map.html';
        } else if (window.ROYAL_MAP?.focusLead) {
          window.ROYAL_MAP.focusLead(getLeads(), item);
        }
      }
    });
  };

  window.filterByVenueId = (venueId) => {
    if (!venueId || !Q) return;
    Q.addOrMergeRule({ groupId: 'g1', field: 'venueId', op: 'IN', values: [venueId] });
    const vName = window.ROYAL_GRAPH?.getVenue(venueId)?.name || 'Selected Hotel';
    if (CURRENT_PAGE !== 'crm') { navigateToGridWithCurrentQuery(); return; }
    page = 1;
    showToast(`✓ Included: ${vName}`);
  };

  window.excludeVenueById = (venueId) => {
    if (!venueId || !Q) return;
    Q.addOrMergeRule({ field: 'venueId', op: 'NOT_IN', values: [venueId] });
    const vName = window.ROYAL_GRAPH?.getVenue(venueId)?.name || 'Selected Hotel';
    if (CURRENT_PAGE !== 'crm') { navigateToGridWithCurrentQuery(); return; }
    page = 1;
    showToast(`✕ Excluded: ${vName}`);
  };

  window.launchVenueDork = (venueName) => {
    localStorage.setItem('royal_mice_dork_target', venueName.split(',')[0].replace(/\s*\(.*?\)\s*/g, '').trim());
    window.location.href = 'pipeline.html';
  };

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
      navigateToGridWithCurrentQuery();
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
      navigateToGridWithCurrentQuery();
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
          <p class="cell-sub">${S.esc(l.country)} · ${S.esc(l.eventDate || '2027')}</p>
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
    if (!$('#venuesGrid')) return;
    const q = ($('#venueSearchInput')?.value || '').trim().toLowerCase();
    const venuesCatalog = getVenues();
    const srcList = venuesCatalog.length ? venuesCatalog : (window.ROYAL_REF?.ISTANBUL_VENUES || []);
    const list = srcList.filter((v) => {
      if (activeVenueFilter === 'WORKED' && !v.worked) return false;
      if (activeVenueFilter === 'HOTEL' && v.venueFormat === 'Fairground Mega-Expo (TÜYAP / İFM)') return false;
      if (activeVenueFilter === 'FAIR' && v.venueFormat !== 'Fairground Mega-Expo (TÜYAP / İFM)') return false;
      return !q || `${v.corridor || v.cluster || ''} ${v.district || ''} ${v.name} ${v.capacity}`.toLowerCase().includes(q);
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
            ${vid ? `<button type="button" class="btn btn-primary btn-sm" onclick="filterByVenueId('${S.esc(vid)}')">View Leads (${totCnt})</button>` : ''}
            ${vid ? `<button type="button" class="btn btn-glass btn-sm" style="color:var(--danger);" onclick="excludeVenueById('${S.esc(vid)}')">✕ Exclude</button>` : ''}
            <a class="btn btn-glass btn-sm" href="${S.esc(v.url)}" target="_blank" rel="noopener">Site</a>
          </div>
          ${vid ? `<label style="font-size:11px;display:flex;align-items:center;gap:4px;cursor:pointer;"><input type="checkbox" class="cmp-vnu-chk" value="${S.esc(vid)}" ${compareHotelIds.has(vid) ? 'checked' : ''} /> Compare</label>` : ''}
        </div>
      </div>`;
    }).join('');
    $('#venuesGrid').querySelectorAll('.cmp-vnu-chk').forEach((chk) => chk.addEventListener('change', () => {
      if (chk.checked) {
        if (compareHotelIds.size >= 3) { chk.checked = false; showToast('Select up to 3 hotels'); return; }
        compareHotelIds.add(chk.value);
      } else compareHotelIds.delete(chk.value);
      renderHotelCompareBar();
    }));
    renderHotelCompareBar();
  }

  function renderHotelCompareBar() {
    const bar = $('#hotelCompareBar');
    if (!bar) return;
    const venuesCatalog = getVenues();
    if (!compareHotelIds.size) { bar.hidden = true; bar.innerHTML = ''; return; }
    bar.hidden = false;
    const vList = Array.from(compareHotelIds).map((id) => venuesCatalog.find((v) => v.venueId === id)).filter(Boolean);
    bar.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <strong>5★ Hotel Side-by-Side Comparison (${vList.length}/3)</strong>
        <button type="button" class="btn btn-glass btn-sm" id="btnClearHotelCompare">Clear Comparison</button>
      </div>
      <div style="overflow-x:auto;">
        <table class="hotel-compare-table">
          <thead><tr><th>Spec</th>${vList.map((v) => `<th>${S.esc(v.name)}</th>`).join('')}</tr></thead>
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

  function renderSystemPage(all) {
    const dbGrid = $('#backendDbSummaryGrid');
    const meta = R.getDbMeta();
    const hMeta = R.getHistoryMeta();
    if (dbGrid) {
      const tbl = meta.tables || {};
      dbGrid.innerHTML = `
        <div class="infra-card"><div class="infra-top"><strong>Storage Mode</strong><span class="badge badge-will">${S.esc(meta.mode || 'normalized')}</span></div><span class="cell-sub">Normalized REST JSON Tables + IndexedDB Mutation Ledger + SQLite</span></div>
        <div class="infra-card"><div class="infra-top"><strong>Organizations Table</strong><strong class="mono">${tbl.orgs || all.length} rows</strong></div><span class="cell-sub">data/db/orgs.json (PK: orgId)</span></div>
        <div class="infra-card"><div class="infra-top"><strong>Events &amp; RFP Table</strong><strong class="mono">${tbl.events || all.length} rows</strong></div><span class="cell-sub">data/db/events.json (FK: orgId, venueIds[])</span></div>
        <div class="infra-card"><div class="infra-top"><strong>Canonical Venues &amp; Contacts</strong><strong class="mono">${tbl.venues || 33} / ${tbl.contacts || all.length}</strong></div><span class="cell-sub">SQLite DB: data/royalmice.db · Local Edits: ${hMeta.editedCount}</span></div>
      `;
    }
    if (window.ROYAL_PIPELINE) window.ROYAL_PIPELINE.renderInfraTelemetry(all);
    if ($('#apiIntegrationsGrid') && window.ROYAL_REF?.API_STACK) {
      $('#apiIntegrationsGrid').innerHTML = window.ROYAL_REF.API_STACK.map((s) => `<div class="intel-card"><div><span class="badge badge-blue">${S.esc(s.tag)}</span><h4>${S.esc(s.title)}</h4><p>${S.esc(s.desc)}</p></div></div>`).join('');
    }
    if ($('#agentsPipeline') && window.ROYAL_REF?.AGENTS) $('#agentsPipeline').innerHTML = window.ROYAL_REF.AGENTS.map((a) => `<div class="agent-box"><strong>${S.esc(a.name)}</strong><span>${S.esc(a.desc)}</span></div>`).join('');
    if ($('#antigravityGrid') && window.ROYAL_REF?.ANTIGRAVITY_FEATURES) $('#antigravityGrid').innerHTML = window.ROYAL_REF.ANTIGRAVITY_FEATURES.map((f) => `<div class="intel-card"><div><span class="badge badge-brass">${S.esc(f.tag)}</span><h4>${S.esc(f.name)}</h4><p>${S.esc(f.desc)}</p></div></div>`).join('');
    if ($('#githubToolsGrid') && window.ROYAL_REF?.GITHUB_TOOLS) {
      $('#githubToolsGrid').innerHTML = window.ROYAL_REF.GITHUB_TOOLS.map((g) => `
        <div class="intel-card">
          <div><div style="display:flex;justify-content:space-between;gap:6px;margin-bottom:4px;"><span class="badge badge-blue">${S.esc(g.role)}</span><span class="badge badge-slate">${S.esc(g.lang)}</span></div><h4>${S.esc(g.repo)}</h4><p>${S.esc(g.desc)}</p></div>
          <div class="action-row"><a class="btn btn-emerald btn-sm" href="${S.esc(g.url)}" target="_blank" rel="noopener">GitHub Repo</a><button type="button" class="btn btn-glass btn-sm" onclick="copyText('git clone ${S.esc(g.url)}.git', 'git clone copied')">git clone</button></div>
        </div>
      `).join('');
    }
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
            <div class="weight-card-head"><span>IndexedDB Mutation Ledger</span><strong class="mono">${hMeta.editedCount} edited · ${hMeta.customCount} custom</strong></div>
            <button type="button" class="btn btn-glass btn-sm" id="btnResetMutationLedger" style="color:var(--danger);">Revert All Local Edits</button>
          </div>
        </div>
        <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:8px;">
          <button type="button" class="btn btn-glass btn-sm" id="btnResetWorkspaceCfg">Reset Workspace Defaults</button>
        </div>
      `;
      $('#cfgCurrencySel')?.addEventListener('change', (e) => { ST.saveConfig({ currency: e.target.value }); renderAll(); showToast(`Currency → ${e.target.value}`); });
      $('#btnResetMutationLedger')?.addEventListener('click', () => { if (confirm('Revert all local edits to base backend database?')) { R.resetAllEdits(); renderSettingsModal(); showToast('Local edits reverted'); } });
      $('#btnResetWorkspaceCfg')?.addEventListener('click', () => { ST.resetConfig(); pageSize = 25; R.refreshScores(); renderSettingsModal(); showToast('Settings restored'); });
    }
  }

  window.openProposalPreview = (lead, quote, pitchText) => {
    const modal = $('#proposalModal');
    const body = $('#proposalSheetBody');
    const title = $('#proposalModalTitle');
    if (!modal || !body) return;
    title.textContent = lead.company;
    body.innerHTML = `
      <div class="prop-header">
        <div>
          <span class="info-eyebrow">ROYAL MICE ISTANBUL · TURNKEY RFP PROPOSAL</span>
          <h2 style="margin:4px 0;">${S.esc(lead.company)}</h2>
          <div style="font-size:12px;color:var(--ink-secondary);">${S.esc(lead.eventTitle || lead.company)} · ${S.esc(lead.eventDate || '2027')}</div>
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
    $('#btnCopyProposalText').onclick = () => window.copyText(`${lead.company}\nVenue: ${lead.targetVenue}\nEstimate: ${quote.formatted}\n\n${pitchText}`, 'Proposal copied');
  };

  function renderOsintTab() {
    if (!$('#osintMethodsGrid')) return;
    const savedT = localStorage.getItem('royal_mice_dork_target');
    if (savedT && $('#dorkTargetInput')) { $('#dorkTargetInput').value = savedT; localStorage.removeItem('royal_mice_dork_target'); }
    const target = $('#dorkTargetInput')?.value.trim() || 'Hilton Bomonti';
    const city = $('#dorkCityInput')?.value.trim() || 'Istanbul';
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

  function renderCmdResults(q) {
    const term = (q || '').trim().toLowerCase();
    const quickActions = [
      { title: 'Start Batch WA & Email Blaster (Seri Gönderim)', sub: 'Direct Outreach', action: () => { const list = selectedIds.size ? getLeads().filter((l) => selectedIds.has(l.id)) : getFilteredLeads().slice(0, 30); window.ROYAL_OUTREACH?.openModal(list); } },
      { title: 'Open Due Follow-Ups Queue (Takip Günü Gelenler)', sub: 'Direct Outreach', action: () => { const due = window.ROYAL_OUTREACH?.getDueFollowUps(getLeads()) || []; window.ROYAL_OUTREACH?.openModal(due); } },
      { title: 'Show Core 10 Columns (Zero-Scroll Default)', sub: 'Table Studio', action: () => applyColCount(10) },
      { title: 'Show All 16 Intelligence Columns', sub: 'Table Studio', action: () => applyColCount(16) },
      { title: 'Speed Calling Preset (7 Columns)', sub: 'Table Studio', action: () => applyPresetByName('calling') },
      { title: 'Filter Missing WhatsApp (Gap Radar)', sub: 'Query Engine', action: () => Q.addOrMergeRule({ field: 'readiness', op: 'IN', values: ['missing_wa'] }) },
      { title: 'Include Hilton Bomonti + Çırağan (YAPTI & YAPACAK)', sub: 'Query Recipe', action: () => { Q.applyRecipe('rcp-hilton-ciragan-events'); if (CURRENT_PAGE !== 'crm') navigateToGridWithCurrentQuery(); } },
      { title: 'Open Calendar & Target Markets', sub: 'Switch Page', action: () => { window.location.href = 'calendar.html'; } },
      { title: 'Open Istanbul Venue Map', sub: 'Switch Page', action: () => { window.location.href = 'map.html'; } },
      { title: 'Open 5★ Hotels & Venues', sub: 'Switch Page', action: () => { window.location.href = 'venues.html'; } },
      { title: 'Open Sales Pipeline & Lead Finder', sub: 'Switch Page', action: () => { window.location.href = 'pipeline.html'; } },
      { title: 'Open Backend Database & API Console', sub: 'Switch Page', action: () => { window.location.href = 'system.html'; } }
    ].filter((a) => !term || a.title.toLowerCase().includes(term) || a.sub.toLowerCase().includes(term));

    const matches = getLeads().filter((l) => !term || `${l.company} ${l.country} ${l.targetVenue} ${l.pastVenue}`.toLowerCase().includes(term)).slice(0, 12);
    const el = $('#cmdPaletteResults');
    el.innerHTML = [
      ...quickActions.map((a, i) => `<button type="button" class="cmd-item" data-cmd-action="${i}"><div><strong>${S.esc(a.title)}</strong><span>${a.sub}</span></div><span class="badge badge-slate">Go</span></button>`),
      ...matches.map((l) => `<button type="button" class="cmd-item" data-cmd-lead="${S.esc(l.id)}"><div><strong>${S.esc(l.company)}</strong><span>${S.esc(l.country)} · ${S.esc(l.targetVenue || l.pastVenue || '')}</span></div><span class="badge badge-will">${S.normalizeStage(l)}</span></button>`)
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

  function applySublinesState() {
    const wrap = $('#gridWrapper');
    if (!wrap || !ST) return;
    const hideSub = Boolean(ST.getConfig().compactSublines);
    wrap.classList.toggle('sublines-compact', hideSub);
    $('#btnToggleSublines')?.classList.toggle('active', hideSub);
  }

  function applyColCount(targetCount) {
    const ordered = window.ROYAL_GRID.orderColumns(COLUMNS);
    const locked = ordered.filter((c) => c.locked).map((c) => c.id);
    const rest = ordered.filter((c) => !c.locked).map((c) => c.id);
    const clamped = Math.max(locked.length, Math.min(ordered.length, Number(targetCount) || 10));
    const chosen = [...locked, ...rest.slice(0, clamped - locked.length)];
    visibleCols = new Set(chosen);
    localStorage.setItem(S.COLS_STORAGE_KEY, JSON.stringify(chosen));
    $$('#tsrPresets .tsr-preset-btn').forEach((b) => b.classList.remove('active'));
    initSettings();
    renderTableOnly();
    showToast(`${visibleCols.size} / ${ordered.length} columns active`);
  }

  function applyPresetByName(presetName) {
    const cols = COLUMN_PRESETS[presetName] || COLUMN_PRESETS.core10;
    visibleCols = new Set(cols);
    localStorage.setItem(S.COLS_STORAGE_KEY, JSON.stringify(Array.from(visibleCols)));
    $$('#tsrPresets .tsr-preset-btn').forEach((b) => b.classList.toggle('active', b.dataset.preset === presetName));
    initSettings();
    renderTableOnly();
  }

  function renderSummaryOnly(filtered, selIds) {
    const bar = $('#gridSummaryBar');
    if (!bar || !filtered) return;
    renderTableOnly();
  }

  function initSettings() {
    if (CURRENT_PAGE !== 'crm') return;
    const validIds = new Set(COLUMNS.map((c) => c.id));
    try {
      const savedCols = JSON.parse(localStorage.getItem(S.COLS_STORAGE_KEY) || 'null');
      if (Array.isArray(savedCols)) {
        const cleaned = savedCols.filter((id) => validIds.has(id));
        if (cleaned.length >= 4) visibleCols = new Set(cleaned);
      }
    } catch (_) { /* ignore */ }
    COLUMNS.filter((c) => c.locked).forEach((c) => visibleCols.add(c.id));
    applySublinesState();

    const coverageMap = S.computeColumnCoverage ? S.computeColumnCoverage(COLUMNS, getLeads()) : {};

    window.ROYAL_GRID.renderTableStudioRibbon({
      columns: COLUMNS,
      visibleCols,
      coverageMap,
      searchQuery: tsrColSearchTerm,
      onToggleCol: (id, checked) => {
        if (checked) visibleCols.add(id); else visibleCols.delete(id);
        COLUMNS.filter((c) => c.locked).forEach((c) => visibleCols.add(c.id));
        localStorage.setItem(S.COLS_STORAGE_KEY, JSON.stringify(Array.from(visibleCols)));
        $$('#tsrPresets .tsr-preset-btn').forEach((b) => b.classList.remove('active'));
        initSettings();
        renderTableOnly();
      },
      onPinCol: (colId) => {
        const cur = new Set(ST?.getConfig().pinnedCols || ['select', 'num', 'eventStage', 'company']);
        if (cur.has(colId)) cur.delete(colId); else cur.add(colId);
        ST?.saveConfig({ pinnedCols: Array.from(cur) });
        initSettings();
        renderTableOnly();
      },
      onWidthCol: (colId, px) => {
        const next = { ...(ST?.getConfig().colWidths || {}), [colId]: px };
        ST?.saveConfig({ colWidths: next });
        initSettings();
        renderTableOnly();
      },
      onStepColOrder: (colId, dir, curOrder) => {
        const idx = curOrder.indexOf(colId);
        const nxt = idx + dir;
        if (idx < 0 || nxt < 0 || nxt >= curOrder.length) return;
        const arr = [...curOrder];
        [arr[idx], arr[nxt]] = [arr[nxt], arr[idx]];
        ST?.saveConfig({ columnOrder: arr });
        initSettings();
        renderTableOnly();
      },
      onReorderCols: (newOrder) => {
        ST?.saveConfig({ columnOrder: newOrder });
        initSettings();
        renderTableOnly();
      }
    });
    renderLayoutProfilesBar();
  }

  function renderLayoutProfilesBar() {
    const bar = $('#layoutProfilesBar');
    if (!bar || !ST) return;
    const customLayouts = ST.getLayouts().filter((ly) => !ly.builtin);
    if (!customLayouts.length) { bar.innerHTML = ''; return; }
    bar.innerHTML = customLayouts.map((ly) =>
      `<button type="button" class="saved-view-chip" data-lyid="${S.esc(ly.id)}">${S.esc(ly.name)} <span data-dly="${S.esc(ly.id)}">✕</span></button>`
    ).join('');
    bar.querySelectorAll('[data-lyid]').forEach((b) => b.addEventListener('click', (e) => {
      if (e.target.dataset.dly) { e.stopPropagation(); ST.deleteLayout(e.target.dataset.dly); renderLayoutProfilesBar(); return; }
      const ly = customLayouts.find((x) => x.id === b.dataset.lyid);
      if (!ly) return;
      visibleCols = new Set(ly.visibleCols);
      localStorage.setItem(S.COLS_STORAGE_KEY, JSON.stringify(ly.visibleCols));
      ST.saveConfig({ columnOrder: ly.columnOrder || [], pinnedCols: ly.pinnedCols || ['select', 'num', 'eventStage', 'company'], defaultPageSize: ly.pageSize ?? 25 });
      pageSize = Number(ly.pageSize ?? 25);
      initSettings();
      renderAll();
      showToast(`Applied custom profile "${ly.name}"`);
    }));
  }

  // Reactive Store Hooks
  R.subscribe(['leads:loaded', 'leads:mutated'], () => {
    renderAll();
    const pendingFocus = CURRENT_PAGE === 'map' && localStorage.getItem('royal_mice_focus_lead');
    if (pendingFocus) {
      localStorage.removeItem('royal_mice_focus_lead');
      const targetLead = R.getLeadById(pendingFocus);
      if (targetLead && window.ROYAL_MAP?.focusLead) window.ROYAL_MAP.focusLead(getLeads(), targetLead);
    }
  });
  R.subscribe(['query:changed'], () => { page = 1; renderAll(); });
  R.subscribe(['layout:changed'], () => { initSettings(); renderTableOnly(); });

  $('#btnUndoAction')?.addEventListener('click', () => { const lbl = R.undo(); if (lbl) showToast(`Undid: ${lbl}`); });
  $('#btnRedoAction')?.addEventListener('click', () => { const lbl = R.redo(); if (lbl) showToast(`Redid: ${lbl}`); });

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
    if ($('#btnClearSearch')) $('#btnClearSearch').hidden = !e.target.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => Q.setSearch(e.target.value), 120);
  });
  $('#btnClearSearch')?.addEventListener('click', () => {
    if ($('#searchInput')) $('#searchInput').value = '';
    if ($('#btnClearSearch')) $('#btnClearSearch').hidden = true;
    Q.setSearch('');
  });

  // v20.0 Exclusive Popover Triggers & Outside Click
  $$('[data-pop-trigger]').forEach((btn) => btn.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleV20Popover(btn.dataset.popTrigger);
  }));
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.v20-pop-anchor')) closeAllV20Popovers();
  });

  // Group By Pills inside Popover
  $$('#groupByPills [data-grp]').forEach((btn) => btn.addEventListener('click', () => {
    Q.setGroupBy(btn.dataset.grp);
    closeAllV20Popovers();
  }));

  // Quick Toggle Chips inside Filter Popover
  $$('[data-quick-rule]').forEach((btn) => btn.addEventListener('click', () => {
    const [kind, val] = (btn.dataset.quickRule || '').split(':');
    const field = kind === 'stage' ? 'eventStage' : 'readiness';
    const targetVal = kind === 'stage' ? val : (kind === 'format' ? 'hotel_core' : (val === 'WA' ? 'has_wa' : 'has_personal_mail'));
    if (btn.classList.contains('active')) {
      const grp = Q.getAst().groups?.[0];
      const rIdx = grp?.rules?.findIndex((r) => r.field === field && r.op === 'IN' && (r.values || []).includes(targetVal));
      if (rIdx >= 0) {
        const nextVals = grp.rules[rIdx].values.filter((x) => x !== targetVal);
        Q.replaceRule(grp.id, rIdx, nextVals.length ? { field, op: 'IN', values: nextVals } : null);
      }
    } else {
      Q.addOrMergeRule({ field, op: 'IN', values: [targetVal] });
    }
  }));

  // 3 One-Click Work Modes
  $$('#workModeSeg [data-wmode]').forEach((b) => b.addEventListener('click', () => applyWorkMode(b.dataset.wmode)));

  // Smart Search Suggestions
  $('#searchInput')?.addEventListener('focus', () => {
    closeAllV20Popovers();
    if ($('#searchSuggestPop')) $('#searchSuggestPop').hidden = false;
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#searchBoxWrap') && $('#searchSuggestPop')) $('#searchSuggestPop').hidden = true;
  });
  $$('[data-ss-act]').forEach((btn) => btn.addEventListener('click', () => {
    const act = btn.dataset.ssAct;
    if (act === 'arab_will') {
      Q.reset();
      Q.addOrMergeRule({ field: 'targetPriority', op: 'IN', values: ['Arab & GCC Priority'] });
      Q.addOrMergeRule({ field: 'eventStage', op: 'IN', values: ['YAPACAK'] });
    } else if (act === 'score90') {
      Q.setMinScore(90);
    } else if (act === 'hilton') {
      if ($('#searchInput')) $('#searchInput').value = 'Hilton Bomonti';
      Q.setSearch('Hilton Bomonti');
    } else if (act === 'no_wa') {
      Q.addOrMergeRule({ field: 'readiness', op: 'IN', values: ['missing_wa'] });
    } else if (act === 'luxury') {
      Q.addOrMergeRule({ field: 'miceCategory', op: 'IN', values: ['Luxury VIP Galas & Brand Launches'] });
    }
    if ($('#searchSuggestPop')) $('#searchSuggestPop').hidden = true;
  }));

  // Slide-Over 4-Tab Customizer Studio
  $('#btnOpenCustomizer')?.addEventListener('click', () => openCustomizer());
  $('#btnCloseCustomizer')?.addEventListener('click', closeCustomizer);
  $('#customizerBackdrop')?.addEventListener('click', closeCustomizer);
  $$('#customizerTabs [data-ctab]').forEach((b) => b.addEventListener('click', () => switchCustomizerTab(b.dataset.ctab)));

  // Analytics Mode, Scope, Grid, KPI, Light Design & Row Controls
  $$('#analyticsModeSeg [data-amode]').forEach((b) => b.addEventListener('click', () => {
    saveV20Prefs({ analyticsMode: b.dataset.amode, workMode: 'custom' });
    if (b.dataset.amode !== 'focus') renderAll();
  }));
  $$('#analyticsScopeSeg [data-ascope]').forEach((b) => b.addEventListener('click', () => {
    saveV20Prefs({ analyticsScope: b.dataset.ascope });
    renderAll();
  }));
  $$('#chartGridColsSeg [data-cgrid]').forEach((b) => b.addEventListener('click', () => {
    saveV20Prefs({ chartGridCols: Number(b.dataset.cgrid) || 4 });
  }));
  $('#chkShowKpiStrip')?.addEventListener('change', (e) => saveV20Prefs({ showKpiStrip: e.target.checked }));
  $('#chkZebraRows')?.addEventListener('change', (e) => saveV20Prefs({ zebraRows: e.target.checked }));
  $$('#surfaceThemeSeg [data-theme-pick]').forEach((b) => b.addEventListener('click', () => {
    saveV20Prefs({ surfaceTheme: b.dataset.themePick });
    showToast(`Açık yüzey: ${b.querySelector('strong')?.textContent || b.dataset.themePick}`);
  }));
  $$('#accentColorSeg [data-accent]').forEach((b) => b.addEventListener('click', () => {
    saveV20Prefs({ accentColor: b.dataset.accent });
  }));
  $$('#cornerStyleSeg [data-corner]').forEach((b) => b.addEventListener('click', () => {
    saveV20Prefs({ cornerStyle: b.dataset.corner });
  }));
  $$('#rowComfortGroup [data-comfort]').forEach((b) => b.addEventListener('click', () => {
    saveV20Prefs({ rowComfort: b.dataset.comfort });
  }));
  $$('#fontSizeGroup [data-fsize]').forEach((b) => b.addEventListener('click', () => {
    saveV20Prefs({ fontSize: b.dataset.fsize });
  }));

  const pinCurrentWorkspaceView = () => {
    const name = prompt('Üst şeride pinlenecek çalışma görünümü adı:', 'Özel Görünüm');
    if (!name || !name.trim()) return;
    const entry = {
      id: 'ws_' + Date.now(),
      name: name.trim().slice(0, 26),
      hash: window.location.hash || '',
      visibleCols: Array.from(visibleCols),
      analyticsMode: v20Prefs.analyticsMode,
      rowComfort: v20Prefs.rowComfort
    };
    saveV20Prefs({ savedWorkspaceViews: [entry, ...(v20Prefs.savedWorkspaceViews || [])].slice(0, 6) });
    closeAllV20Popovers();
    showToast(`"${entry.name}" üst şeride pinlendi`);
  };
  $('#btnSaveWorkspaceView')?.addEventListener('click', pinCurrentWorkspaceView);
  $('#btnPinViewFromDrawer')?.addEventListener('click', pinCurrentWorkspaceView);

  $('#custWaModeSel')?.addEventListener('change', (e) => {
    window.ROYAL_OUTREACH?.setWaMode(e.target.value);
    showToast(`WhatsApp: ${e.target.value === 'desktop' ? 'Masaüstü App' : 'Web'}`);
  });
  $('#custDailyGoalInp')?.addEventListener('change', (e) => {
    window.ROYAL_OUTREACH?.setDailyGoal(Number(e.target.value) || 30);
    syncTopAtelierTelemetry(getLeads(), Q.getAst(), getFilteredLeads());
  });
  $('#btnExportPrefsJson')?.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify({ v20Prefs, visibleCols: Array.from(visibleCols), pageSize }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = `royalmice-workspace-settings-${new Date().toISOString().slice(0, 10)}.json`; a.click();
    showToast('Çalışma alanı ayarları indirildi');
  });
  $('#fileImportPrefs')?.addEventListener('change', (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    const r = new FileReader();
    r.onload = (ev) => {
      try {
        const obj = JSON.parse(String(ev.target.result || '{}'));
        if (obj.v20Prefs) saveV20Prefs(obj.v20Prefs);
        if (Array.isArray(obj.visibleCols) && obj.visibleCols.length >= 4) {
          visibleCols = new Set(obj.visibleCols);
          localStorage.setItem(S.COLS_STORAGE_KEY, JSON.stringify(obj.visibleCols));
        }
        renderAll();
        showToast('Çalışma alanı ayarları yüklendi');
      } catch { showToast('Geçersiz ayar dosyası'); }
    };
    r.readAsText(f, 'utf-8');
    e.target.value = '';
  });
  $('#btnFactoryResetV20')?.addEventListener('click', () => {
    saveV20Prefs({ ...DEFAULT_V20_PREFS });
    applyPresetByName('core10');
    renderAll();
    showToast('Tüm ayarlar Light fabrika varsayılanına döndü');
  });

  $('#btnOpenQueryBuilder')?.addEventListener('click', () => {
    closeAllV20Popovers();
    const pop = $('#queryBuilderPopover');
    if (!pop) return;
    pop.hidden = !pop.hidden;
    if (!pop.hidden) renderQueryBuilder();
  });

  const clearAllQueryFilters = () => {
    if ($('#searchInput')) $('#searchInput').value = '';
    if ($('#btnClearSearch')) $('#btnClearSearch').hidden = true;
    ST?.resetFacets();
    Q.reset();
    showToast('Tüm filtreler temizlendi');
  };
  $('#btnResetFilters')?.addEventListener('click', clearAllQueryFilters);
  $('#btnPopClearFilters')?.addEventListener('click', () => { clearAllQueryFilters(); closeAllV20Popovers(); });

  $$('.qseg-btn[data-qseg]').forEach((btn) => btn.addEventListener('click', () => {
    const k = btn.dataset.qseg;
    page = 1;
    if (k === 'ALL') { if ($('#searchInput')) $('#searchInput').value = ''; Q.reset(); return; }
    const map = {
      ARAB: ['targetPriority', 'Arab & GCC Priority'],
      INTL: ['targetPriority', 'International Priority'],
      YAPACAK: ['eventStage', 'YAPACAK'],
      HOTEL5: ['readiness', 'hotel_core'],
      WA: ['readiness', 'has_wa']
    };
    const [f, v] = map[k] || [];
    if (!f) return;
    if (btn.classList.contains('active')) {
      const grp = Q.getAst().groups?.[0];
      const rIdx = grp?.rules?.findIndex((r) => r.field === f && r.op === 'IN' && (r.values || []).includes(v));
      if (rIdx >= 0) {
        const nextVals = grp.rules[rIdx].values.filter((x) => x !== v);
        Q.replaceRule(grp.id, rIdx, nextVals.length ? { field: f, op: 'IN', values: nextVals } : null);
      }
    } else {
      Q.addOrMergeRule({ field: f, op: 'IN', values: [v] });
    }
  }));

  $$('.sc-thresh-btn[data-minscore]').forEach((btn) => btn.addEventListener('click', () => {
    page = 1;
    Q.setMinScore(Number(btn.dataset.minscore) || 0);
  }));

  $('#quickHotelSelect')?.addEventListener('change', (e) => {
    const vid = e.target.value; if (!vid) return;
    Q.addOrMergeRule({ field: 'venueId', op: 'IN', values: [vid] });
    e.target.value = '';
  });
  $('#quickCountrySelect')?.addEventListener('change', (e) => {
    const c = e.target.value; if (!c) return;
    Q.addOrMergeRule({ field: 'country', op: 'IN', values: [c] });
    e.target.value = '';
  });

  const applyDualSortFromUI = () => {
    const p = ($('#tsrSortPrimary')?.value || 'score:desc').split(':');
    const s = ($('#tsrSortSecondary')?.value || 'targetPriority:desc').split(':');
    Q.setSortPair(p[0], p[1], s[0], s[1]);
  };
  $('#tsrSortPrimary')?.addEventListener('change', applyDualSortFromUI);
  $('#tsrSortSecondary')?.addEventListener('change', applyDualSortFromUI);

  $('#tsrSmartPinSel')?.addEventListener('change', (e) => {
    const v = e.target.value;
    if (v === '4') ST?.saveConfig({ pinnedCols: ['select', 'num', 'eventStage', 'company'] });
    else if (v === '2') ST?.saveConfig({ pinnedCols: ['select', 'num'] });
    else if (v === '0') ST?.saveConfig({ pinnedCols: [] });
    initSettings();
    renderTableOnly();
  });

  $('#tsrColSlider')?.addEventListener('input', (e) => applyColCount(Number(e.target.value)));
  $('#btnColStepMinus')?.addEventListener('click', () => applyColCount(visibleCols.size - 1));
  $('#btnColStepPlus')?.addEventListener('click', () => applyColCount(visibleCols.size + 1));
  $$('#tsrPresets .tsr-preset-btn').forEach((btn) => btn.addEventListener('click', () => applyPresetByName(btn.dataset.preset)));

  const toggleTsrDrawer = () => {
    const row = $('#tsrPillsRow');
    if (!row) return;
    row.hidden = !row.hidden;
    $('#btnToggleTsrDrawer')?.classList.toggle('active', !row.hidden);
    if ($('#btnToggleTsrDrawer')) $('#btnToggleTsrDrawer').textContent = row.hidden ? '⚙ Sütun Atölyesi (C) ▾' : '⚙ Atölyeyi Kapat ▴';
  };
  $('#btnToggleTsrDrawer')?.addEventListener('click', toggleTsrDrawer);
  $('#tsrColSearch')?.addEventListener('input', (e) => { tsrColSearchTerm = e.target.value; initSettings(); });
  $$('.tsr-ps-btn[data-ps]').forEach((b) => b.addEventListener('click', () => {
    pageSize = Number(b.dataset.ps); page = 1;
    ST?.saveConfig({ defaultPageSize: pageSize });
    initSettings();
    renderTableOnly();
  }));
  $('#btnTsrEnableAll')?.addEventListener('click', () => applyPresetByName('all'));
  $('#btnTsrCoreOnly')?.addEventListener('click', () => applyPresetByName('core10'));
  $('#btnTsrAutoFit')?.addEventListener('click', () => {
    ST?.saveConfig({ colWidths: {} });
    initSettings();
    renderTableOnly();
    showToast('Sütun genişlikleri sıfırlandı');
  });

  $('#btnToggleSublines')?.addEventListener('click', () => {
    const cur = Boolean(ST?.getConfig().compactSublines);
    ST?.saveConfig({ compactSublines: !cur });
    applySublinesState();
  });
  $('#btnSaveCustomLayout')?.addEventListener('click', () => {
    const name = prompt('Mevcut sütunları, sırayı ve sabitleri kaydet (Profil adı):');
    if (!name || !ST) return;
    const cfg = ST.getConfig();
    ST.saveLayout({ name, visibleCols: Array.from(visibleCols), columnOrder: cfg.columnOrder || [], pinnedCols: cfg.pinnedCols || [], pageSize });
    renderLayoutProfilesBar();
    showToast(`Profil "${name}" kaydedildi`);
  });
  $('#btnResetColOrder')?.addEventListener('click', () => {
    ST?.saveConfig({ columnOrder: [], colWidths: {}, pinnedCols: ['select', 'num', 'eventStage', 'company'], compactSublines: false });
    visibleCols = new Set(COLUMN_PRESETS.core10);
    localStorage.setItem(S.COLS_STORAGE_KEY, JSON.stringify(COLUMN_PRESETS.core10));
    $$('#tsrPresets .tsr-preset-btn').forEach((b) => b.classList.toggle('active', b.dataset.preset === 'core10'));
    initSettings();
    renderTableOnly();
    showToast('Tablo sütun düzeni Core 10’a sıfırlandı');
  });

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
    window.copyText(window.location.href, 'Shareable Query Link copied!');
    $('#exportMenuPopover').hidden = true;
  });

  $('#bulkStatusSelect')?.addEventListener('change', (e) => {
    const val = e.target.value; if (!val) return;
    const count = R.mutateMany(selectedIds, { status: val }, `Bulk → ${val}`);
    e.target.value = '';
    showToast(`${count} accounts → ${val}`);
  });
  $('#btnBulkOutreach')?.addEventListener('click', () => {
    const sel = getLeads().filter((l) => selectedIds.has(l.id));
    window.ROYAL_OUTREACH?.openModal(sel);
  });
  $('#btnBulkBccMail')?.addEventListener('click', () => {
    const sel = getLeads().filter((l) => selectedIds.has(l.id));
    window.ROYAL_OUTREACH?.launchBulkBccEmail(sel);
  });
  $('#btnBulkCopyEmails')?.addEventListener('click', () => {
    const mails = getLeads().filter((l) => selectedIds.has(l.id)).map((l) => l.personalEmail || l.corpEmail || l.email).filter(Boolean);
    if (!mails.length) { showToast('No emails selected'); return; }
    window.copyText(mails.join(', '), `${mails.length} emails copied`);
  });
  $('#btnBulkExportCsv')?.addEventListener('click', () => {
    const sel = getLeads().filter((l) => selectedIds.has(l.id));
    S.downloadCsv(sel, `Royal_MICE_Selected_${sel.length}.csv`);
    showToast(`${sel.length} selected exported`);
  });
  $('#btnClearSelection')?.addEventListener('click', () => { selectedIds.clear(); renderTableOnly(); });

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

  $('#cmdOutreachClientSel')?.addEventListener('change', (e) => {
    window.ROYAL_OUTREACH?.setMailClient(e.target.value);
    showToast(`Mail yöntemi: ${e.target.options[e.target.selectedIndex]?.text || e.target.value}`);
  });
  $('#btnOpenOutreachQueue')?.addEventListener('click', () => {
    const list = selectedIds.size ? getLeads().filter((l) => selectedIds.has(l.id)) : getFilteredLeads().slice(0, 40);
    window.ROYAL_OUTREACH?.openModal(list);
  });
  $('#btnDueFollowUpQueue')?.addEventListener('click', () => {
    const due = window.ROYAL_OUTREACH?.getDueFollowUps(getLeads()) || [];
    window.ROYAL_OUTREACH?.openModal(due, { tpl: 'followup' });
  });
  $('#btnDailyOutreachPill')?.addEventListener('click', () => {
    const RO = window.ROYAL_OUTREACH;
    if (!RO) return;
    const next = prompt('Günlük WhatsApp + Mail gönderim hedefi:', String(RO.getDailyGoal()));
    if (next && Number(next) > 0) {
      RO.setDailyGoal(Number(next));
      syncTopAtelierTelemetry(getLeads(), Q.getAst());
      showToast(`Günlük hedef ${RO.getDailyGoal()} olarak güncellendi`);
    }
  });
  $('#btnCloseOutreachModal')?.addEventListener('click', () => window.ROYAL_OUTREACH?.closeModal());
  window.addEventListener('royal:outreach-updated', () => {
    if (CURRENT_PAGE === 'crm') syncTopAtelierTelemetry(getLeads(), Q.getAst());
  });

  window.addEventListener('keydown', (e) => {
    const tag = (document.activeElement?.tagName || '').toLowerCase();
    const typing = tag === 'input' || tag === 'textarea' || tag === 'select';
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openCmdPalette(); return; }
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); const lbl = R.undo(); if (lbl) showToast(`Undid: ${lbl}`); return; }
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); const lbl = R.redo(); if (lbl) showToast(`Redid: ${lbl}`); return; }
    if (!typing && e.key === '/') { e.preventDefault(); $('#searchInput')?.focus(); }
    if (!typing && CURRENT_PAGE === 'crm' && e.key.toLowerCase() === 'f' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); toggleV20Popover('popFilter'); }
    if (!typing && CURRENT_PAGE === 'crm' && e.key.toLowerCase() === 'c' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); const d = $('#customizerDrawer'); if (d?.classList.contains('open')) closeCustomizer(); else openCustomizer('table'); }
    if (!typing && CURRENT_PAGE === 'crm' && ['1', '2', '3', '4', '5'].includes(e.key)) {
      const pMap = { '1': 'core10', '2': 'calling', '3': 'proof', '4': 'outreach', '5': 'all' };
      applyPresetByName(pMap[e.key]);
      showToast(`Görünüm ${e.key}: ${pMap[e.key].toUpperCase()}`);
    }
    if (!typing && CURRENT_PAGE === 'crm' && (e.key === 'j' || e.key === 'ArrowDown')) { if (window.ROYAL_GRID.stepRowFocus(1)) e.preventDefault(); }
    if (!typing && CURRENT_PAGE === 'crm' && (e.key === 'k' || e.key === 'ArrowUp')) { if (window.ROYAL_GRID.stepRowFocus(-1)) e.preventDefault(); }
    if (!typing && CURRENT_PAGE === 'crm' && e.key === 'Enter') window.ROYAL_GRID.openFocusedRow();
    if (!typing && CURRENT_PAGE === 'crm' && e.key.toLowerCase() === 'x') window.ROYAL_GRID.toggleFocusedSelection();
    if (!typing && CURRENT_PAGE === 'crm' && !e.ctrlKey && !e.metaKey) {
      const fid = window.ROYAL_GRID.getFocusedLeadId?.();
      if (fid && e.key.toLowerCase() === 'w') { e.preventDefault(); window.ROYAL_OUTREACH?.launchWhatsApp(fid); }
      else if (fid && e.key.toLowerCase() === 'e') { e.preventDefault(); window.ROYAL_OUTREACH?.launchEmail(fid); }
      else if (fid && e.key.toLowerCase() === 'o') { e.preventDefault(); window.ROYAL_OUTREACH?.openModal(fid); }
      else if (fid && e.key.toLowerCase() === 'q') { e.preventDefault(); window.ROYAL_OUTREACH?.openModal(fid, { showQr: true }); }
    }
    if (e.key === 'Escape') {
      closeCmdPalette(); closeSettings();
      closeAllV20Popovers();
      closeCustomizer();
      window.ROYAL_OUTREACH?.closeModal();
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
      primaryVenueId: 'VNU-IST-CTY', venueIds: ['VNU-IST-CTY'], targetVenueIds: ['VNU-IST-CTY'], pastVenueIds: [],
      targetPriority: isArab ? 'Arab & GCC Priority' : (isIntl ? 'International Priority' : 'Türkiye Enterprise'),
      score: Number(fd.get('score')) || 82, eventStage: stageVal, micePillar: pillar,
      miceCategory: fd.get('miceCategory') || 'Executive Summits & Business Forums',
      paxTier: fd.get('paxTier') || 'Mid · 150–400 PAX', roomSetup: fd.get('roomSetup') || 'Plenary + Breakouts',
      budgetTier: budgetTierStr, budgetBand, paxBand: 'mid', budgetEstimateUsd: budgetBand === 'enterprise' ? 120000 : 65000,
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
    showToast('New account added');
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
  window.addEventListener('resize', () => {
    window.ROYAL_GRID.applyDynamicStickyOffsets();
    window.ROYAL_GRID.updateFitPill && window.ROYAL_GRID.updateFitPill();
  }, { passive: true });

  // Bootstrap
  if (window.ROYAL_MAP && CURRENT_PAGE === 'map') window.ROYAL_MAP.bindControls(getLeads);
  if (window.ROYAL_MOBILE) window.ROYAL_MOBILE.bind({ getLeads, onMoveStatus: moveLeadStatus, onOpenAddModal: openModal, onConfigChange: () => renderAll() });
  Q.loadFromHash(window.location.hash);
  if ($('#searchInput') && Q.getAst().search) $('#searchInput').value = Q.getAst().search;
  applyV20StudioPrefs();
  initSettings();
  initLeads();
})();
