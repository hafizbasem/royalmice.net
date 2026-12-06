/* ==========================================================================
   Royal MICE v16 — Table Studio 2.0: Dynamic Zero-Overlap Pin Engine,
   Group By Rollups, Drag/Resize Columns, Multi-Sort, Inline Edit & Context Menu
   ========================================================================== */
window.ROYAL_GRID = (() => {
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));

  let collapsedGroups = new Set();
  let focusedRowId = null;
  let dragSrcColId = null;
  let lastHandlers = null;
  let lastOrderedCols = [];
  let eventsBound = false;

  function getPinnedSet() {
    const cfg = window.ROYAL_SETTINGS ? window.ROYAL_SETTINGS.getConfig() : {};
    const list = Array.isArray(cfg.pinnedCols) && cfg.pinnedCols.length ? cfg.pinnedCols : ['select', 'num', 'eventStage', 'company'];
    return new Set(list);
  }

  function getColWidth(col) {
    const cfg = window.ROYAL_SETTINGS ? window.ROYAL_SETTINGS.getConfig() : {};
    const w = cfg.colWidths && Number(cfg.colWidths[col.id]);
    return w && w >= 40 ? w : (col.defaultWidth || 160);
  }

  function orderColumns(columns) {
    const ord = window.ROYAL_SETTINGS ? window.ROYAL_SETTINGS.getConfig().columnOrder : [];
    if (!Array.isArray(ord) || !ord.length) return columns;
    const rank = new Map(ord.map((id, idx) => [id, idx]));
    return [...columns].sort((a, b) => (rank.has(a.id) ? rank.get(a.id) : 999) - (rank.has(b.id) ? rank.get(b.id) : 999));
  }

  function updateBulkBar(selectedIds) {
    const bar = $('#bulkActionBar');
    if (!bar) return;
    const cnt = selectedIds.size;
    bar.hidden = cnt === 0;
    const numEl = $('#bulkCountNum');
    if (numEl) numEl.textContent = cnt;
  }

  /**
   * Computes exact cumulative pixel `left` offsets directly from rendered `<th>` widths.
   * Physically eliminates header clipping regardless of column order, visibility, or zoom.
   */
  function applyDynamicStickyOffsets() {
    const tbl = $('#crmTable');
    if (!tbl || tbl.style.display === 'none') return;
    const ths = Array.from(tbl.querySelectorAll('thead th'));
    const pinnedSet = getPinnedSet();
    const pinnedIndices = [];
    ths.forEach((th, idx) => {
      const cid = th.dataset.colId;
      const isPin = cid && pinnedSet.has(cid);
      th.classList.remove('dyn-pinned', 'dyn-last-pinned');
      th.style.left = '';
      if (isPin) pinnedIndices.push(idx);
    });

    let accLeft = 0;
    const offsets = new Map();
    const lastIdx = pinnedIndices.length ? pinnedIndices[pinnedIndices.length - 1] : -1;
    for (const idx of pinnedIndices) {
      const th = ths[idx];
      const w = th.getBoundingClientRect().width || Number(th.style.width?.replace('px', '')) || 100;
      offsets.set(idx, Math.round(accLeft));
      th.classList.add('dyn-pinned');
      if (idx === lastIdx) th.classList.add('dyn-last-pinned');
      th.style.left = `${Math.round(accLeft)}px`;
      accLeft += w;
    }

    const rows = Array.from(tbl.querySelectorAll('tbody tr:not(.grid-group-row)'));
    for (const tr of rows) {
      const cells = tr.children;
      for (let i = 0; i < cells.length; i++) {
        const td = cells[i];
        td.classList.remove('dyn-pinned', 'dyn-last-pinned');
        td.style.left = '';
        if (offsets.has(i)) {
          td.classList.add('dyn-pinned');
          if (i === lastIdx) td.classList.add('dyn-last-pinned');
          td.style.left = `${offsets.get(i)}px`;
        }
      }
    }
  }

  function renderTableHeader(activeCols, pageList, selectedIds, sortPrimary, sortSecondary) {
    const S = window.ROYAL_STORE;
    const pinnedSet = getPinnedSet();
    $('#crmHead').innerHTML = `<tr>${activeCols.map((col) => {
      const w = getColWidth(col);
      const isPinned = pinnedSet.has(col.id);
      const cls = [col.sortKey ? 'sortable' : '', isPinned ? 'dyn-pinned' : ''].filter(Boolean).join(' ');
      const styleStr = `width:${w}px;min-width:${w}px;max-width:${Math.max(w, 48)}px;`;
      const resizeHandle = `<span class="col-resize-handle" data-resize-col="${S.esc(col.id)}" title="Drag to resize"></span>`;
      if (col.headerRender) {
        return `<th class="${cls}" data-col-id="${S.esc(col.id)}" style="${styleStr}">${col.headerRender()}${resizeHandle}</th>`;
      }
      let indicator = ' ⇅';
      if (col.sortKey && sortPrimary?.key === col.sortKey) {
        indicator = ` <span class="sort-badge">1°${sortPrimary.dir === 'asc' ? '↑' : '↓'}</span>`;
      } else if (col.sortKey && sortSecondary?.key === col.sortKey) {
        indicator = ` <span class="sort-badge sec">2°${sortSecondary.dir === 'asc' ? '↑' : '↓'}</span>`;
      }
      const pinIco = isPinned ? '<span class="th-pin-dot" title="Pinned Left">📌</span>' : '';
      return `<th class="${cls}" draggable="true" data-col-id="${S.esc(col.id)}" ${col.sortKey ? `data-sort="${col.sortKey}"` : ''} style="${styleStr}">${pinIco}${S.esc(col.label)}${col.sortKey ? indicator : ''}${resizeHandle}</th>`;
    }).join('')}</tr>`;

    const chkAll = $('#chkSelectAll');
    if (chkAll) {
      chkAll.checked = pageList.length > 0 && pageList.every((x) => selectedIds.has(x.id));
      chkAll.addEventListener('change', (e) => lastHandlers?.onTogglePageSelect(pageList, e.target.checked));
    }
  }

  function renderPagination(totalFiltered, page, pageSize) {
    const el = $('#gridPagination');
    if (!el) return;
    const totalPages = pageSize === 0 ? 1 : Math.max(1, Math.ceil(totalFiltered / pageSize));
    const safePage = Math.min(Math.max(1, page), totalPages);
    const getWin = (cur, tot) => {
      if (tot <= 7) return Array.from({ length: tot }, (_, i) => i + 1);
      const p = [1];
      if (cur > 3) p.push('…');
      for (let x = Math.max(2, cur - 1); x <= Math.min(tot - 1, cur + 1); x++) p.push(x);
      if (cur < tot - 2) p.push('…');
      p.push(tot);
      return p;
    };
    const nums = getWin(safePage, totalPages);

    el.innerHTML = `
      <div class="page-size-group">
        <span>Per Page:</span>
        ${[15, 25, 50, 100, 250, 0].map((sz) => `<button type="button" class="mini-btn ${pageSize === sz ? 'active-page-btn' : ''}" data-ps="${sz}">${sz === 0 ? 'All' : sz}</button>`).join('')}
      </div>
      <div class="page-nav-group">
        <button type="button" class="mini-btn" id="btnFirstPage" ${safePage <= 1 ? 'disabled' : ''}>«</button>
        <button type="button" class="mini-btn" id="btnPrevPage" ${safePage <= 1 ? 'disabled' : ''}>‹</button>
        ${nums.map((n) => n === '…'
          ? '<span style="padding:0 4px;color:var(--ink-muted);">…</span>'
          : `<button type="button" class="mini-btn page-num-btn ${n === safePage ? 'active-page-btn' : ''}" data-pnum="${n}">${n}</button>`
        ).join('')}
        <button type="button" class="mini-btn" id="btnNextPage" ${safePage >= totalPages ? 'disabled' : ''}>›</button>
        <button type="button" class="mini-btn" id="btnLastPage" ${safePage >= totalPages ? 'disabled' : ''}>»</button>
        <label class="jump-page-wrap">
          <input type="number" id="jumpPageInput" min="1" max="${totalPages}" value="${safePage}" aria-label="Jump to page" />
          <button type="button" class="mini-btn" id="btnJumpPage">Go</button>
        </label>
      </div>
    `;
    el.querySelectorAll('[data-ps]').forEach((b) => b.addEventListener('click', () => lastHandlers?.onPageSizeChange(Number(b.dataset.ps))));
    el.querySelectorAll('[data-pnum]').forEach((b) => b.addEventListener('click', () => lastHandlers?.onPageChange(Number(b.dataset.pnum))));
    $('#btnFirstPage')?.addEventListener('click', () => lastHandlers?.onPageChange(1));
    $('#btnPrevPage')?.addEventListener('click', () => lastHandlers?.onPageChange(Math.max(1, safePage - 1)));
    $('#btnNextPage')?.addEventListener('click', () => lastHandlers?.onPageChange(Math.min(totalPages, safePage + 1)));
    $('#btnLastPage')?.addEventListener('click', () => lastHandlers?.onPageChange(totalPages));
    const doJump = () => lastHandlers?.onPageChange(Math.max(1, Math.min(totalPages, Number($('#jumpPageInput')?.value) || 1)));
    $('#btnJumpPage')?.addEventListener('click', doJump);
    $('#jumpPageInput')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') doJump(); });
  }

  function renderSummaryBar(list, selectedIds) {
    const bar = $('#gridSummaryBar');
    if (!bar) return;
    const ST = window.ROYAL_SETTINGS;
    const S = window.ROYAL_STORE;
    const n = list.length;
    const totalUsd = list.reduce((s, x) => s + (Number(x.budgetEstimateUsd) || 35000), 0);
    const avgScore = n ? Math.round(list.reduce((s, x) => s + (Number(x.score) || 0), 0) / n) : 0;
    const directCnt = list.filter((x) => x.personalEmail || (S ? S.cleanPhone(x.whatsapp).length >= 7 : false)).length;
    const reachPct = n ? Math.round((directCnt / n) * 100) : 0;
    const budgetText = ST ? ST.formatCurrency(totalUsd) : `$${Math.round(totalUsd / 1000)}K`;
    bar.innerHTML = `
      <span><b>${n}</b> Matched</span>
      <span>•</span>
      <span>Est. Pipeline: <b style="color:var(--emerald);">${budgetText}</b></span>
      <span>•</span>
      <span>Avg Score: <b>${avgScore}</b></span>
      <span>•</span>
      <span>WA / Direct Mail: <b>%${reachPct}</b> (${directCnt})</span>
      ${selectedIds.size ? `<span>•</span><span style="color:var(--sapphire);"><b>${selectedIds.size}</b> Selected</span>` : ''}
    `;
  }

  function renderCardDeck(pageList) {
    const deck = $('#crmCardDeck');
    const S = window.ROYAL_STORE;
    const ST = window.ROYAL_SETTINGS;
    if (!deck) return;
    if (!pageList.length) {
      deck.innerHTML = '<div class="intel-card" style="grid-column:1/-1;text-align:center;padding:36px;">No matching accounts. Clear or adjust your filters.</div>';
      return;
    }
    deck.innerHTML = pageList.map((l) => {
      const stg = S.normalizeStage(l);
      const stgCls = stg === 'YAPACAK' ? 'badge-will' : stg === 'YAPABİLİR' ? 'badge-can' : 'badge-did';
      const pri = l.targetPriority || 'Türkiye Enterprise';
      const priCls = pri.includes('Arab') ? 'badge-brass' : (pri.includes('International') ? 'badge-blue' : 'badge-slate');
      const money = ST ? ST.formatCurrency(l.budgetEstimateUsd || 45000) : '$45K';
      const waNum = S.cleanPhone(l.whatsapp);
      const mail = l.personalEmail || l.corpEmail || l.email || '';
      const vObj = window.ROYAL_GRAPH?.getVenue(l.primaryVenueId);
      const venueLbl = vObj ? vObj.name : (l.targetVenue || l.pastVenue || 'İstanbul 5★ Hotel');
      return `
        <article class="intel-card deck-lead-card" data-id="${S.esc(l.id)}">
          <div>
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px;margin-bottom:6px;">
              <div style="display:flex;gap:4px;flex-wrap:wrap;">
                <span class="badge ${stgCls}">${S.esc(stg)}</span>
                <span class="badge ${priCls}">${S.esc(pri)}</span>
              </div>
              <span class="score-pill ${Number(l.score) >= 80 ? 'score-high' : 'score-mid'}">${Number(l.score) || 0}</span>
            </div>
            <h4 style="margin:0 0 4px;">${S.esc(l.company)}</h4>
            <div class="cell-sub" style="margin-bottom:6px;">${S.esc(l.country)} · ${S.esc(l.eventDate || '2026–2027')}</div>
            <div class="cell-sub" style="color:var(--ink);font-weight:500;">${S.esc(venueLbl)}</div>
            <div class="cell-sub" style="margin-top:4px;">${S.esc(l.venueFormat || '')} · <strong style="color:var(--emerald);">${S.esc(money)}</strong></div>
          </div>
          <div class="action-row" style="margin-top:10px;" data-stop-row="1">
            <button type="button" class="btn btn-primary btn-sm" data-action="open-drawer" data-id="${S.esc(l.id)}">Dossier &amp; RFP</button>
            ${waNum ? `<a class="mini-btn wa" data-stop-row="1" href="https://wa.me/${waNum}" target="_blank" rel="noopener">WA</a>` : ''}
            ${mail ? `<button type="button" class="mini-btn" data-action="copy-text" data-val="${S.esc(mail)}" data-msg="Email copied">Mail</button>` : ''}
            <button type="button" class="mini-btn" data-action="filter-vnu" data-vnu="${S.esc(l.primaryVenueId || 'VNU-IST-CTY')}">Hotel Filter</button>
          </div>
        </article>
      `;
    }).join('');
  }

  let activeSplitId = null;

  function renderSplitView(pageList, allLeads) {
    const listEl = $('#splitMasterList');
    const detailEl = $('#splitDetailPane');
    const S = window.ROYAL_STORE;
    const ST = window.ROYAL_SETTINGS;
    if (!listEl || !detailEl) return;
    if (!pageList.length) {
      listEl.innerHTML = '<div style="padding:24px;text-align:center;color:var(--ink-muted);">No accounts matching rules.</div>';
      detailEl.innerHTML = '<div style="padding:36px;text-align:center;color:var(--ink-muted);">Adjust Boolean query rules to inspect accounts.</div>';
      return;
    }
    if (!activeSplitId || !pageList.some((x) => x.id === activeSplitId)) activeSplitId = pageList[0].id;
    const sel = pageList.find((x) => x.id === activeSplitId) || pageList[0];

    listEl.innerHTML = pageList.map((l) => {
      const on = l.id === sel.id;
      const stg = S.normalizeStage(l);
      const pv = window.ROYAL_GRAPH?.getVenue(l.primaryVenueId);
      const vShort = pv ? pv.name.split(',')[0].slice(0, 28) : (l.venueCorridor || 'İstanbul 5★');
      return `<button type="button" class="split-list-item ${on ? 'active' : ''}" data-split-id="${S.esc(l.id)}">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
          <span style="font-size:10px;color:var(--sapphire);font-weight:600;">${S.esc(vShort)}</span>
          <span class="score-pill ${Number(l.score) >= 80 ? 'score-high' : 'score-mid'}" style="transform:scale(.85);">${Number(l.score) || 0}</span>
        </div>
        <strong style="display:block;font-size:13px;color:var(--ink);margin:2px 0;">${S.esc(l.company)}</strong>
        <span style="font-size:11px;color:var(--ink-secondary);display:block;">${S.esc(stg)} · ${S.esc(l.country)} · ${S.esc(l.eventDate || '2027')}</span>
      </button>`;
    }).join('');

    listEl.querySelectorAll('[data-split-id]').forEach((b) => b.addEventListener('click', () => {
      activeSplitId = b.dataset.splitId;
      renderSplitView(pageList, allLeads);
    }));

    const venuesList = Array.isArray(window.ROYAL_VENUES) ? window.ROYAL_VENUES : [];
    const primaryV = venuesList.find((v) => v.venueId === sel.primaryVenueId);
    const alts = (primaryV && Array.isArray(primaryV.altVenueIds) ? primaryV.altVenueIds : ['VNU-HIL-BOM', 'VNU-SWI-BSP', 'VNU-CIR-PAL'])
      .map((vid) => venuesList.find((v) => v.venueId === vid)).filter(Boolean);
    const relatedPcoCnt = (allLeads || pageList).filter((x) => x.pcoGroup === sel.pcoGroup && x.id !== sel.id).length;
    const waNum = S.cleanPhone(sel.whatsapp);
    const mail = sel.personalEmail || sel.corpEmail || sel.email || '';
    const money = ST ? ST.formatCurrency(sel.budgetEstimateUsd || 45000, false) : '$45,000';

    detailEl.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
        <div>
          <div style="display:flex;gap:5px;flex-wrap:wrap;margin-bottom:6px;">
            <span class="badge badge-brass">${S.esc(sel.targetPriority || 'Priority')}</span>
            <span class="badge badge-will">${S.esc(sel.venueFormat || '5★ Hotel Event')}</span>
            <span class="badge badge-blue">${S.esc(S.normalizeStage(sel))}</span>
          </div>
          <h3 style="margin:0;font-size:18px;">${S.esc(sel.company)}</h3>
          <span class="cell-sub">${S.esc(sel.eventTitle || '-')} · <strong class="mono">${S.esc(sel.eventDate || '-')}</strong> · Est. <strong style="color:var(--emerald);">${S.esc(money)}</strong></span>
        </div>
        <div class="action-row">
          <button type="button" class="btn btn-primary btn-sm" data-action="open-drawer" data-id="${S.esc(sel.id)}">Full Dossier &amp; PDF ↗</button>
          ${waNum ? `<a class="btn btn-emerald btn-sm" href="https://wa.me/${waNum}" target="_blank" rel="noopener">WhatsApp</a>` : ''}
          ${mail ? `<button type="button" class="btn btn-glass btn-sm" data-action="copy-text" data-val="${S.esc(mail)}" data-msg="Email copied">Copy Mail</button>` : ''}
        </div>
      </div>
      <div class="planner-spec-grid">
        <div class="spec-pill-box"><span>TARGET VENUE</span><strong>${S.esc(sel.targetVenue || 'İstanbul')}</strong></div>
        <div class="spec-pill-box"><span>PAST VENUE HISTORY</span><strong>${S.esc(sel.pastVenue || '—')}</strong></div>
        <div class="spec-pill-box"><span>DECISION MAKER &amp; MAIL</span><strong>${S.esc(sel.contactName || '-')} · ${S.esc(mail || '—')}</strong></div>
        <div class="spec-pill-box"><span>PCO / ECOSYSTEM CLUSTER</span><strong>${S.esc(sel.pcoGroup || 'Independent')} (+${relatedPcoCnt} related)</strong></div>
      </div>
      <div style="margin-top:12px;">
        <span class="cell-sub" style="font-weight:700;">SAME-CORRIDOR 5★ ALTERNATIVE VENUES (CLICK TO INCLUDE OR FILTER):</span>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px;">
          ${alts.map((av) => {
            const st = window.ROYAL_GRAPH?.getVenueStats(av.venueId);
            const cnt = st ? st.totalCount : av.leadCount;
            return `<button type="button" class="mini-btn" data-action="filter-vnu" data-vnu="${S.esc(av.venueId)}" title="${S.esc(av.capacity)}">${S.esc(av.name.slice(0, 32))} (${cnt})</button>`;
          }).join('')}
        </div>
      </div>
      <div style="margin-top:12px;padding:10px;border-radius:10px;background:#FFFCF4;border:1px solid var(--brass-border);font-size:12px;">
        <strong style="display:block;margin-bottom:4px;color:var(--brass);">Outreach Hook:</strong>
        <span>${S.esc(sel.hookAr || sel.hookTr || '')}</span>
      </div>
    `;
  }

  function stepRowFocus(dir) {
    const viewMode = window.ROYAL_SETTINGS ? (window.ROYAL_SETTINGS.getConfig().gridViewMode || 'table') : 'table';
    if (viewMode === 'split') {
      const btns = $$('#splitMasterList [data-split-id]');
      if (!btns.length) return false;
      const idx = btns.findIndex((b) => b.dataset.splitId === activeSplitId);
      const next = Math.max(0, Math.min(btns.length - 1, (idx < 0 ? 0 : idx) + dir));
      btns[next]?.click();
      btns[next]?.scrollIntoView({ block: 'nearest' });
      return true;
    }
    const rows = $$('#crmBody tr[data-id]');
    if (!rows.length) return false;
    const curIdx = rows.findIndex((r) => r.dataset.id === focusedRowId);
    const nextIdx = curIdx < 0 ? 0 : Math.max(0, Math.min(rows.length - 1, curIdx + dir));
    rows.forEach((r) => r.classList.remove('row-kbd-focus'));
    const target = rows[nextIdx];
    target.classList.add('row-kbd-focus');
    focusedRowId = target.dataset.id;
    target.scrollIntoView({ block: 'nearest' });
    return true;
  }

  function openFocusedRow() {
    if (focusedRowId && window.openDrawer) window.openDrawer(focusedRowId);
  }

  function toggleFocusedSelection() {
    if (!focusedRowId || !lastHandlers) return;
    const chk = document.querySelector(`#crmBody .row-select-chk[data-sel-id="${CSS.escape(focusedRowId)}"]`);
    if (chk) { chk.checked = !chk.checked; lastHandlers.onRowSelect(focusedRowId, chk.checked); }
  }

  function hideContextMenu() {
    const menu = $('#gridContextMenu');
    if (menu) menu.hidden = true;
  }

  function showContextMenu(x, y, lead, thColId) {
    const menu = $('#gridContextMenu');
    const S = window.ROYAL_STORE;
    const Q = window.ROYAL_QUERY;
    const ST = window.ROYAL_SETTINGS;
    if (!menu || !S) return;
    const items = [];

    if (thColId && ST) {
      const pinned = getPinnedSet();
      const isPin = pinned.has(thColId);
      items.push(`<button type="button" class="ctx-item" data-ctx="toggle-pin" data-col="${S.esc(thColId)}">${isPin ? 'Unpin Column' : '📌 Pin Column Left'}</button>`);
      items.push(`<button type="button" class="ctx-item" data-ctx="width-col" data-col="${S.esc(thColId)}" data-w="140">Width: Compact (140px)</button>`);
      items.push(`<button type="button" class="ctx-item" data-ctx="width-col" data-col="${S.esc(thColId)}" data-w="220">Width: Medium (220px)</button>`);
      items.push(`<button type="button" class="ctx-item" data-ctx="width-col" data-col="${S.esc(thColId)}" data-w="310">Width: Wide (310px)</button>`);
    } else if (lead && Q) {
      const vid = lead.primaryVenueId || 'VNU-IST-CTY';
      const vObj = window.ROYAL_GRAPH?.getVenue(vid);
      const vShort = vObj ? vObj.name.split(',')[0].slice(0, 26) : (lead.targetVenue || 'Selected Hotel').slice(0, 26);
      const stg = S.normalizeStage(lead);
      const mail = lead.personalEmail || lead.corpEmail || lead.email || '';
      items.push(`<button type="button" class="ctx-item inc" data-ctx="inc-vnu" data-vnu="${S.esc(vid)}">✓ Include Hotel: ${S.esc(vShort)}</button>`);
      items.push(`<button type="button" class="ctx-item exc" data-ctx="exc-vnu" data-vnu="${S.esc(vid)}">✕ Exclude Hotel: ${S.esc(vShort)}</button>`);
      items.push(`<button type="button" class="ctx-item inc" data-ctx="inc-country" data-val="${S.esc(lead.country)}">✓ Include Country: ${S.esc(lead.country)}</button>`);
      items.push(`<button type="button" class="ctx-item exc" data-ctx="exc-country" data-val="${S.esc(lead.country)}">✕ Exclude Country: ${S.esc(lead.country)}</button>`);
      items.push(`<button type="button" class="ctx-item exc" data-ctx="exc-stage" data-val="${S.esc(stg)}">✕ Exclude Stage: ${S.esc(stg)}</button>`);
      items.push('<div class="ctx-sep"></div>');
      items.push(`<button type="button" class="ctx-item" data-ctx="open-drawer" data-id="${S.esc(lead.id)}">📄 Open Full Dossier &amp; PDF</button>`);
      if (mail) items.push(`<button type="button" class="ctx-item" data-ctx="copy" data-val="${S.esc(mail)}">📋 Copy Email (${S.esc(mail)})</button>`);
      if (lead.whatsapp) items.push(`<button type="button" class="ctx-item" data-ctx="copy" data-val="${S.esc(lead.whatsapp)}">📋 Copy WhatsApp</button>`);
    }

    if (!items.length) return;
    menu.innerHTML = items.join('');
    menu.hidden = false;
    const vw = window.innerWidth, vh = window.innerHeight;
    menu.style.left = Math.min(x, vw - 245) + 'px';
    menu.style.top = Math.min(y, vh - 260) + 'px';
  }

  function startInlineEdit(cellEl, kind, leadId) {
    const lead = window.ROYAL_STATE ? window.ROYAL_STATE.getLeadById(leadId) : null;
    if (!lead || cellEl.querySelector('.inline-edit-box')) return;
    const S = window.ROYAL_STORE;
    if (kind === 'targetVenue') {
      const venues = window.ROYAL_GRAPH ? window.ROYAL_GRAPH.getVenueOptionsSorted() : (window.ROYAL_VENUES || []);
      const curVid = lead.primaryVenueId || 'VNU-IST-CTY';
      cellEl.innerHTML = `<div class="inline-edit-box" data-stop-row="1">
        <select class="inline-vnu-sel">
          ${venues.map((v) => `<option value="${S.esc(v.venueId)}" ${v.venueId === curVid ? 'selected' : ''}>${S.esc(v.name.slice(0, 38))}</option>`).join('')}
        </select>
        <div class="inline-edit-actions">
          <button type="button" class="mini-btn" data-ie-save="1">Save</button>
          <button type="button" class="mini-btn" data-ie-cancel="1">Cancel</button>
        </div>
      </div>`;
      const sel = cellEl.querySelector('.inline-vnu-sel');
      sel.focus();
      cellEl.querySelector('[data-ie-save]').addEventListener('click', (e) => {
        e.stopPropagation();
        const nextVid = sel.value;
        const vObj = window.ROYAL_GRAPH?.getVenue(nextVid);
        const existingTargets = Array.isArray(lead.targetVenueIds) ? lead.targetVenueIds.filter((id) => id !== nextVid) : [];
        const nextTargetIds = [nextVid, ...existingTargets];
        const nextUnion = Array.from(new Set([...nextTargetIds, ...(lead.pastVenueIds || [])]));
        const isFair = nextVid === 'VNU-TUY-BEY' || nextVid === 'VNU-IFM-YSL';
        window.ROYAL_STATE.mutateLead(lead.id, {
          primaryVenueId: nextVid,
          targetVenueIds: nextTargetIds,
          venueIds: nextUnion,
          targetVenue: vObj ? vObj.name : lead.targetVenue,
          venueFormat: isFair ? 'Fairground Mega-Expo (TÜYAP / İFM)' : (lead.venueFormat === 'Fairground Mega-Expo (TÜYAP / İFM)' ? '5★ Hotel & Ballroom Events' : lead.venueFormat),
          isFairgroundMegaExpo: isFair
        }, `Assign ${nextVid}`);
        window.showToast && window.showToast(`${lead.company} → ${nextVid}`);
      });
      cellEl.querySelector('[data-ie-cancel]').addEventListener('click', (e) => {
        e.stopPropagation();
        window.ROYAL_STATE.emit('query:changed');
      });
    } else if (kind === 'followUpDate') {
      cellEl.innerHTML = `<div class="inline-edit-box" data-stop-row="1">
        <input type="date" class="inline-fu-date" value="${S.esc(lead.followUpDate || '')}" />
        <input type="text" class="inline-fu-note" placeholder="Follow-up note..." value="${S.esc(lead.notes || '')}" />
        <div class="inline-edit-actions">
          <button type="button" class="mini-btn" data-ie-save="1">Save</button>
          <button type="button" class="mini-btn" data-ie-cancel="1">Cancel</button>
        </div>
      </div>`;
      cellEl.querySelector('.inline-fu-note').focus();
      cellEl.querySelector('[data-ie-save]').addEventListener('click', (e) => {
        e.stopPropagation();
        const followUpDate = cellEl.querySelector('.inline-fu-date').value;
        const notes = cellEl.querySelector('.inline-fu-note').value.trim();
        window.ROYAL_STATE.mutateLead(lead.id, { followUpDate, notes }, 'Follow-up update');
        window.showToast && window.showToast('Follow-up & note saved');
      });
      cellEl.querySelector('[data-ie-cancel]').addEventListener('click', (e) => {
        e.stopPropagation();
        window.ROYAL_STATE.emit('query:changed');
      });
    }
  }

  function bindGridEventsOnce() {
    if (eventsBound) return;
    eventsBound = true;

    const handleDelegatedActions = (e) => {
      const actEl = e.target.closest('[data-action]');
      if (actEl) {
        e.stopPropagation();
        const act = actEl.dataset.action;
        if (act === 'copy-text') window.copyText && window.copyText(actEl.dataset.val, actEl.dataset.msg || 'Copied');
        else if (act === 'filter-vnu') window.filterByVenueId && window.filterByVenueId(actEl.dataset.vnu);
        else if (act === 'open-drawer') window.openDrawer && window.openDrawer(actEl.dataset.id);
        else if (act === 'open-pdf' && window.openDrawer) {
          window.openDrawer(actEl.dataset.id);
          setTimeout(() => document.getElementById('btnPrintProposal')?.click(), 60);
        }
        return true;
      }
      if (e.target.closest('[data-stop-row]') || e.target.closest('.inline-status') || e.target.closest('.row-select-chk')) {
        return true;
      }
      return false;
    };

    $('#crmCardDeck')?.addEventListener('click', (e) => {
      if (handleDelegatedActions(e)) return;
      const card = e.target.closest('.deck-lead-card[data-id]');
      if (card && window.openDrawer) window.openDrawer(card.dataset.id);
    });

    $('#splitDetailPane')?.addEventListener('click', (e) => { handleDelegatedActions(e); });

    const tbody = $('#crmBody');
    if (tbody) {
      tbody.addEventListener('click', (e) => {
        hideContextMenu();
        const grpBtn = e.target.closest('[data-grp-act]');
        if (grpBtn) {
          e.stopPropagation();
          const act = grpBtn.dataset.grpAct;
          const gKey = grpBtn.dataset.gkey;
          if (act === 'toggle') {
            if (collapsedGroups.has(gKey)) collapsedGroups.delete(gKey); else collapsedGroups.add(gKey);
            window.ROYAL_STATE?.emit('query:changed');
          } else if (act === 'select-all') {
            const ids = (grpBtn.dataset.ids || '').split(',').filter(Boolean);
            lastHandlers?.onSelectGroup(ids, true);
          } else if (act === 'exclude') {
            const f = grpBtn.dataset.field, v = grpBtn.dataset.val;
            if (f && v && window.ROYAL_QUERY) window.ROYAL_QUERY.addOrMergeRule({ field: f, op: 'NOT_IN', values: [v] });
          }
          return;
        }
        const grpRow = e.target.closest('tr.grid-group-row');
        if (grpRow) {
          const gk = grpRow.dataset.gkey;
          if (collapsedGroups.has(gk)) collapsedGroups.delete(gk); else collapsedGroups.add(gk);
          window.ROYAL_STATE?.emit('query:changed');
          return;
        }

        if (handleDelegatedActions(e)) return;
        const row = e.target.closest('tr[data-id]');
        if (row && window.openDrawer) {
          focusedRowId = row.dataset.id;
          window.openDrawer(row.dataset.id);
        }
      });

      tbody.addEventListener('dblclick', (e) => {
        const ieCell = e.target.closest('.inline-editable-cell');
        if (ieCell) {
          e.stopPropagation();
          startInlineEdit(ieCell, ieCell.dataset.inlineEdit, ieCell.dataset.leadId);
        }
      });

      tbody.addEventListener('change', (e) => {
        if (e.target.classList.contains('row-select-chk')) {
          lastHandlers?.onRowSelect(e.target.dataset.selId, e.target.checked);
        } else if (e.target.classList.contains('inline-status')) {
          lastHandlers?.onStatusChange(e.target.dataset.statusId, e.target.value);
        }
      });

      tbody.addEventListener('contextmenu', (e) => {
        const row = e.target.closest('tr[data-id]');
        if (!row) return;
        e.preventDefault();
        const lead = window.ROYAL_STATE?.getLeadById(row.dataset.id);
        if (lead) showContextMenu(e.clientX, e.clientY, lead, null);
      });
    }

    const thead = $('#crmHead');
    if (thead) {
      thead.addEventListener('click', (e) => {
        if (e.target.classList.contains('col-resize-handle')) return;
        const th = e.target.closest('th.sortable');
        if (th && window.ROYAL_QUERY) {
          window.ROYAL_QUERY.setSort(th.dataset.sort, e.shiftKey);
        }
      });

      thead.addEventListener('contextmenu', (e) => {
        const th = e.target.closest('th[data-col-id]');
        if (!th) return;
        e.preventDefault();
        showContextMenu(e.clientX, e.clientY, null, th.dataset.colId);
      });

      thead.addEventListener('dragstart', (e) => {
        const th = e.target.closest('th[draggable="true"]');
        if (!th) return;
        dragSrcColId = th.dataset.colId;
        e.dataTransfer.effectAllowed = 'move';
      });
      thead.addEventListener('dragover', (e) => {
        if (!dragSrcColId) return;
        e.preventDefault();
      });
      thead.addEventListener('drop', (e) => {
        const th = e.target.closest('th[data-col-id]');
        if (!th || !dragSrcColId || th.dataset.colId === dragSrcColId) return;
        e.preventDefault();
        const curIds = lastOrderedCols.map((c) => c.id);
        const fromIdx = curIds.indexOf(dragSrcColId);
        const toIdx = curIds.indexOf(th.dataset.colId);
        dragSrcColId = null;
        if (fromIdx < 0 || toIdx < 0) return;
        const [moved] = curIds.splice(fromIdx, 1);
        curIds.splice(toIdx, 0, moved);
        window.ROYAL_SETTINGS?.saveConfig({ columnOrder: curIds });
        window.ROYAL_STATE?.emit('layout:changed');
      });

      // Column right-edge drag resizing
      let resizing = null;
      thead.addEventListener('mousedown', (e) => {
        if (!e.target.classList.contains('col-resize-handle')) return;
        e.stopPropagation();
        e.preventDefault();
        const colId = e.target.dataset.resizeCol;
        const th = e.target.closest('th');
        if (!th || !colId) return;
        resizing = { colId, th, startX: e.clientX, startW: th.getBoundingClientRect().width };
      });
      window.addEventListener('mousemove', (e) => {
        if (!resizing) return;
        const w = Math.max(46, Math.min(460, Math.round(resizing.startW + (e.clientX - resizing.startX))));
        resizing.th.style.width = `${w}px`;
        resizing.th.style.minWidth = `${w}px`;
        resizing.th.style.maxWidth = `${w}px`;
        applyDynamicStickyOffsets();
      });
      window.addEventListener('mouseup', (e) => {
        if (!resizing) return;
        const w = Math.max(46, Math.min(460, Math.round(resizing.startW + (e.clientX - resizing.startX))));
        const cfg = window.ROYAL_SETTINGS?.getConfig() || {};
        const nextWidths = { ...(cfg.colWidths || {}), [resizing.colId]: w };
        window.ROYAL_SETTINGS?.saveConfig({ colWidths: nextWidths });
        resizing = null;
        applyDynamicStickyOffsets();
      });
    }

    document.addEventListener('click', (e) => {
      const ctxBtn = e.target.closest('#gridContextMenu [data-ctx]');
      if (ctxBtn) {
        const act = ctxBtn.dataset.ctx;
        const Q = window.ROYAL_QUERY;
        const ST = window.ROYAL_SETTINGS;
        if (act === 'inc-vnu' && Q) Q.addOrMergeRule({ field: 'venueId', op: 'IN', values: [ctxBtn.dataset.vnu] });
        else if (act === 'exc-vnu' && Q) Q.addOrMergeRule({ field: 'venueId', op: 'NOT_IN', values: [ctxBtn.dataset.vnu] });
        else if (act === 'inc-country' && Q) Q.addOrMergeRule({ field: 'country', op: 'IN', values: [ctxBtn.dataset.val] });
        else if (act === 'exc-country' && Q) Q.addOrMergeRule({ field: 'country', op: 'NOT_IN', values: [ctxBtn.dataset.val] });
        else if (act === 'exc-stage' && Q) Q.addOrMergeRule({ field: 'eventStage', op: 'NOT_IN', values: [ctxBtn.dataset.val] });
        else if (act === 'open-drawer') window.openDrawer && window.openDrawer(ctxBtn.dataset.id);
        else if (act === 'copy') window.copyText && window.copyText(ctxBtn.dataset.val, 'Copied');
        else if (act === 'toggle-pin' && ST) {
          const cur = new Set(getPinnedSet());
          if (cur.has(ctxBtn.dataset.col)) cur.delete(ctxBtn.dataset.col); else cur.add(ctxBtn.dataset.col);
          ST.saveConfig({ pinnedCols: Array.from(cur) });
          window.ROYAL_STATE?.emit('layout:changed');
        } else if (act === 'width-col' && ST) {
          const next = { ...(ST.getConfig().colWidths || {}), [ctxBtn.dataset.col]: Number(ctxBtn.dataset.w) };
          ST.saveConfig({ colWidths: next });
          window.ROYAL_STATE?.emit('layout:changed');
        }
        hideContextMenu();
        return;
      }
      if (!e.target.closest('#gridContextMenu')) hideContextMenu();
    });
  }

  function renderTable({ columns, visibleCols, list, totalCount, selectedIds, sortPrimary, sortSecondary, groupBy, page, pageSize, handlers }) {
    bindGridEventsOnce();
    lastHandlers = handlers;
    const S = window.ROYAL_STORE;
    const ST = window.ROYAL_SETTINGS;
    const orderedCols = orderColumns(columns);
    lastOrderedCols = orderedCols;
    const activeCols = orderedCols.filter((c) => visibleCols.has(c.id));
    const isGrouped = groupBy && groupBy !== 'none';

    const effectivePageSize = isGrouped ? 0 : pageSize;
    const totalPages = effectivePageSize === 0 ? 1 : Math.max(1, Math.ceil(list.length / effectivePageSize));
    const curPage = Math.min(Math.max(1, page), totalPages);
    const startIdx = effectivePageSize === 0 ? 0 : (curPage - 1) * effectivePageSize;
    const pageList = effectivePageSize === 0 ? list : list.slice(startIdx, startIdx + effectivePageSize);
    const viewMode = ST ? (ST.getConfig().gridViewMode || 'table') : 'table';

    if ($('#visibleColBadge')) $('#visibleColBadge').textContent = activeCols.length;
    if ($('#visibleCountInfo')) {
      $('#visibleCountInfo').textContent = isGrouped
        ? `Grouped View · ${list.length} / ${totalCount} accounts`
        : (list.length === pageList.length
            ? `Showing ${list.length} / ${totalCount} accounts · Page ${curPage}/${totalPages}`
            : `Showing ${startIdx + 1}–${startIdx + pageList.length} of ${list.length} matched (${totalCount} total) · Page ${curPage}/${totalPages}`);
    }

    renderPagination(list.length, curPage, pageSize);
    renderSummaryBar(list, selectedIds);

    const tbl = $('#crmTable'), deck = $('#crmCardDeck'), splitEl = $('#splitViewContainer');
    if (viewMode === 'split' && splitEl) {
      if (tbl) tbl.style.display = 'none';
      if (deck) deck.hidden = true;
      splitEl.hidden = false;
      renderSplitView(pageList, handlers.allLeads || list);
      updateBulkBar(selectedIds);
      return;
    }
    if (splitEl) splitEl.hidden = true;
    if (viewMode === 'cards' && deck) {
      if (tbl) tbl.style.display = 'none';
      deck.hidden = false;
      renderCardDeck(pageList);
      updateBulkBar(selectedIds);
      return;
    }
    if (tbl) tbl.style.display = '';
    if (deck) deck.hidden = true;

    renderTableHeader(activeCols, pageList, selectedIds, sortPrimary, sortSecondary);

    const tbody = $('#crmBody');
    if (list.length === 0) {
      const msg = window.ROYAL_STATE ? window.ROYAL_STATE.t('empty_grid') : 'No matching accounts.';
      tbody.innerHTML = `<tr><td colspan="${activeCols.length}" style="text-align:center; padding:36px; color:var(--ink-muted);">${S.esc(msg)}</td></tr>`;
      updateBulkBar(selectedIds);
      requestAnimationFrame(applyDynamicStickyOffsets);
      return;
    }

    if (isGrouped && window.ROYAL_GRAPH) {
      const groups = window.ROYAL_GRAPH.groupLeads(list, groupBy);
      let rowNum = 0;
      const chunks = [];
      for (const grp of groups) {
        const isClosed = collapsedGroups.has(grp.key);
        const budgetFmt = ST ? ST.formatCurrency(grp.totalUsd) : `$${Math.round(grp.totalUsd / 1000)}K`;
        const idsCsv = grp.leads.map((x) => x.id).join(',');
        chunks.push(`
          <tr class="grid-group-row" data-gkey="${S.esc(grp.key)}">
            <td colspan="${activeCols.length}">
              <div class="group-header-inner">
                <div class="group-left">
                  <span class="group-caret">${isClosed ? '▸' : '▾'}</span>
                  <strong>${S.esc(grp.label)}</strong>
                  <span class="pill-count">${grp.leads.length}</span>
                  <span class="badge badge-will">${grp.yapacakCount} YAPACAK</span>
                  <span class="group-meta mono">Est. ${S.esc(budgetFmt)} · Avg Score ${grp.avgScore} · ${grp.directCount} Direct</span>
                </div>
                <div class="group-actions" data-stop-row="1">
                  <button type="button" class="mini-btn" data-grp-act="select-all" data-ids="${S.esc(idsCsv)}">✓ Select Group</button>
                  ${grp.filterField ? `<button type="button" class="mini-btn danger" data-grp-act="exclude" data-field="${S.esc(grp.filterField)}" data-val="${S.esc(grp.filterVal)}">✕ Exclude</button>` : ''}
                </div>
              </div>
            </td>
          </tr>
        `);
        if (!isClosed) {
          for (const l of grp.leads) {
            const idx = rowNum++;
            const rowCls = focusedRowId === l.id ? 'class="row-kbd-focus"' : '';
            chunks.push(`<tr ${rowCls} data-id="${S.esc(l.id)}">${activeCols.map((col) => `<td>${col.render(l, idx)}</td>`).join('')}</tr>`);
          }
        }
      }
      tbody.innerHTML = chunks.join('');
    } else {
      tbody.innerHTML = pageList.map((l, idx) => {
        const rowCls = focusedRowId === l.id ? 'class="row-kbd-focus"' : '';
        return `<tr ${rowCls} data-id="${S.esc(l.id)}">${activeCols.map((col) => `<td>${col.render(l, startIdx + idx)}</td>`).join('')}</tr>`;
      }).join('');
    }

    updateBulkBar(selectedIds);
    requestAnimationFrame(applyDynamicStickyOffsets);
  }

  function renderColumnStudio(columns, visibleCols, onToggleCol, onReorderCol) {
    const S = window.ROYAL_STORE;
    const ST = window.ROYAL_SETTINGS;
    const ordered = orderColumns(columns);
    const pinnedSet = getPinnedSet();
    const groups = [];
    for (const c of ordered) {
      let g = groups.find((x) => x.name === c.group);
      if (!g) { g = { name: c.group || 'Other', items: [] }; groups.push(g); }
      g.items.push(c);
    }
    const container = $('#columnCheckboxes');
    if (!container) return;

    container.innerHTML = groups.map((g) => `
      <div class="col-group-box">
        <span class="col-group-title">${S.esc(g.name)}</span>
        <div class="col-group-items">
          ${g.items.map((c) => {
            const isPinned = pinnedSet.has(c.id);
            const curW = getColWidth(c);
            const szLbl = curW >= 270 ? 'L' : curW <= 130 ? 'S' : 'M';
            return `<div class="col-check-item" style="justify-content:space-between;gap:6px;">
              <label style="display:flex;align-items:center;gap:6px;cursor:pointer;min-width:0;flex:1;">
                <input type="checkbox" data-col-id="${c.id}" ${visibleCols.has(c.id) ? 'checked' : ''} ${c.locked ? 'disabled' : ''} />
                <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${S.esc(c.label)}</span>
              </label>
              <span class="col-order-btns">
                <button type="button" class="mini-btn ${isPinned ? 'active-pin' : ''}" data-pin-col="${c.id}" title="Pin Left">📌</button>
                <button type="button" class="mini-btn" data-width-cycle="${c.id}" title="Cycle Column Width (${curW}px)">${szLbl}</button>
                ${c.locked ? '' : `<button type="button" class="mini-btn" data-mv-col="${c.id}" data-mv-dir="-1" title="Move Left">←</button><button type="button" class="mini-btn" data-mv-col="${c.id}" data-mv-dir="1" title="Move Right">→</button>`}
              </span>
            </div>`;
          }).join('')}
        </div>
      </div>
    `).join('');

    container.querySelectorAll('input[data-col-id]').forEach((inp) => {
      inp.addEventListener('change', (e) => onToggleCol(e.target.getAttribute('data-col-id'), e.target.checked));
    });
    container.querySelectorAll('[data-pin-col]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        const cur = getPinnedSet();
        const cid = btn.dataset.pinCol;
        if (cur.has(cid)) cur.delete(cid); else cur.add(cid);
        ST?.saveConfig({ pinnedCols: Array.from(cur) });
        renderColumnStudio(columns, visibleCols, onToggleCol, onReorderCol);
        window.ROYAL_STATE?.emit('layout:changed');
      });
    });
    container.querySelectorAll('[data-width-cycle]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        const cid = btn.dataset.widthCycle;
        const col = ordered.find((x) => x.id === cid);
        const curW = getColWidth(col);
        const nextW = curW < 150 ? 210 : (curW < 270 ? 310 : (col.defaultWidth >= 180 ? 130 : col.defaultWidth));
        const curMap = { ...(ST?.getConfig().colWidths || {}), [cid]: nextW };
        ST?.saveConfig({ colWidths: curMap });
        renderColumnStudio(columns, visibleCols, onToggleCol, onReorderCol);
        window.ROYAL_STATE?.emit('layout:changed');
      });
    });
    if (onReorderCol) {
      container.querySelectorAll('[data-mv-col]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          onReorderCol(btn.dataset.mvCol, Number(btn.dataset.mvDir), ordered.map((x) => x.id));
        });
      });
    }
  }

  return {
    renderTable,
    renderColumnStudio,
    updateBulkBar,
    orderColumns,
    stepRowFocus,
    openFocusedRow,
    toggleFocusedSelection,
    applyDynamicStickyOffsets,
    collapseAllGroups: (keys) => { keys.forEach((k) => collapsedGroups.add(k)); },
    expandAllGroups: () => { collapsedGroups.clear(); }
  };
})();
