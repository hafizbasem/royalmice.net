/* ==========================================================================
   Royal MICE v18 — Sovereign Atelier Executive Table Engine
   Single-Table Zero-Loss Engine · Inline Table Studio Ribbon · Live Hover
   Action Capsule · Non-Blocking Peek Popover · Dynamic Sticky Pinning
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
  let peekTimer = null;
  let hoverLeadId = null;

  function getPinnedSet() {
    const cfg = window.ROYAL_SETTINGS ? window.ROYAL_SETTINGS.getConfig() : {};
    const list = Array.isArray(cfg.pinnedCols) && cfg.pinnedCols.length ? cfg.pinnedCols : ['select', 'num', 'eventStage', 'company'];
    return new Set(list);
  }

  function getColWidth(col) {
    const cfg = window.ROYAL_SETTINGS ? window.ROYAL_SETTINGS.getConfig() : {};
    const w = cfg.colWidths && Number(cfg.colWidths[col.id]);
    return w && w >= 36 ? w : (col.defaultWidth || 160);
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
      const styleStr = `width:${w}px;min-width:${w}px;max-width:${Math.max(w, 42)}px;`;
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
      </div>`;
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
    const selectedPool = selectedIds.size ? list.filter((x) => selectedIds.has(x.id)) : list;
    const cohort = selectedIds.size ? selectedPool : list;
    const n = cohort.length;
    const totalUsd = cohort.reduce((s, x) => s + (Number(x.budgetEstimateUsd) || 35000), 0);
    const avgScore = n ? Math.round(cohort.reduce((s, x) => s + (Number(x.score) || 0), 0) / n) : 0;
    const directCnt = cohort.filter((x) => x.personalEmail || (S ? S.cleanPhone(x.whatsapp).length >= 7 : false)).length;
    const vetCnt = cohort.filter((x) => (x.recurrenceTier || '').includes('5Y') || (Array.isArray(x.activeYears) && x.activeYears.length >= 3)).length;
    const reachPct = n ? Math.round((directCnt / n) * 100) : 0;
    const budgetText = ST ? ST.formatCurrency(totalUsd) : `$${Math.round(totalUsd / 1000)}K`;

    bar.classList.toggle('selection-mode', selectedIds.size > 0);
    bar.innerHTML = selectedIds.size > 0
      ? `<span><b style="color:var(--sapphire);">${selectedIds.size} Seçili Kurum</b></span>
         <span>•</span>
         <span>Seçili Pipeline: <b style="color:var(--emerald);">${budgetText}</b></span>
         <span>•</span>
         <span>Ort. Skor: <b>${avgScore}</b></span>
         <span>•</span>
         <span>WA/Mail Hazır: <b>%${reachPct}</b></span>`
      : `<span>Gösterilen: <b>${list.length}</b> Kurum</span>
         <span>•</span>
         <span>Est. Pipeline: <b style="color:var(--emerald);">${budgetText}</b></span>
         <span>•</span>
         <span>Ort. Skor: <b>${avgScore}</b></span>
         <span>•</span>
         <span>WA/Direct Hazır: <b>%${reachPct}</b></span>
         <span>•</span>
         <span>5Y Repeat: <b>${vetCnt}</b></span>`;
  }

  function updateFitPill() {
    const fitPill = $('#tsrWidthFitPill');
    if (!fitPill) return;
    requestAnimationFrame(() => {
      const wrapW = $('#gridWrapper')?.clientWidth || 1400;
      const tblW = $('#crmTable')?.scrollWidth || 0;
      if (!tblW) return;
      const diff = Math.round(tblW - wrapW);
      if (diff <= 18) {
        fitPill.textContent = 'Viewport Fit ✓';
        fitPill.className = 'tsr-fit-pill fit-ok';
      } else {
        fitPill.textContent = `+${diff}px Yatay Scroll`;
        fitPill.className = 'tsr-fit-pill fit-scroll';
      }
    });
  }

  function renderTableStudioRibbon({
    columns, visibleCols, coverageMap = {}, searchQuery = '',
    onToggleCol, onPinCol, onWidthCol, onStepColOrder, onReorderCols
  }) {
    const S = window.ROYAL_STORE;
    const ordered = orderColumns(columns);
    const pinnedSet = getPinnedSet();
    const activeCols = ordered.filter((c) => visibleCols.has(c.id));
    const visCount = activeCols.length;
    const totalCols = ordered.length;

    const badge = $('#tsrColCountBadge');
    if (badge) badge.innerHTML = `<strong>${visCount}</strong> / ${totalCols} Sütun`;
    const viewBadge = $('#viewColBadge');
    if (viewBadge) viewBadge.textContent = `${visCount}/${totalCols}`;

    const slider = $('#tsrColSlider');
    if (slider && Number(slider.value) !== visCount) slider.value = String(visCount);

    updateFitPill();

    // 1. Always-visible Quick Optional Switches (Optional 6)
    const quickOptEl = $('#tsrQuickOptTrack');
    const optCols = ordered.filter((c) => c.tier === 'opt');
    if (quickOptEl) {
      quickOptEl.innerHTML = `
        <span class="tsr-qopt-lbl">Opsiyonel (6):</span>
        ${optCols.map((c) => {
          const on = visibleCols.has(c.id);
          const cov = coverageMap[c.id] ?? 100;
          return `<button type="button" class="tsr-qopt-btn ${on ? 'on' : ''}" data-qopt-id="${S.esc(c.id)}" title="${S.esc(c.mergedDesc || c.label)} · %${cov} Dolu">
            <span class="qopt-dot"></span>
            <span>${S.esc(c.shortLabel || c.label)}</span>
            <span class="qopt-cov">%${cov}</span>
          </button>`;
        }).join('')}
      `;
      quickOptEl.querySelectorAll('[data-qopt-id]').forEach((b) => {
        b.addEventListener('click', () => {
          const cid = b.dataset.qoptId;
          onToggleCol(cid, !visibleCols.has(cid));
        });
      });
    }

    // 2. Expandable 2-Column Column Atelier (Live Coverage %, Switches, Pin, Width S/M/L, ↑/↓ & Drag)
    const rail = $('#tsrColumnPills');
    if (!rail) return;
    const term = String(searchQuery || '').trim().toLowerCase();
    const matchesTerm = (c) => !term || `${c.label} ${c.shortLabel || ''} ${c.mergedDesc || ''}`.toLowerCase().includes(term);

    const coreCols = ordered.filter((c) => c.tier !== 'opt' && matchesTerm(c));
    const filteredOptCols = optCols.filter(matchesTerm);

    const rowCardHtml = (c) => {
      const isVis = visibleCols.has(c.id);
      const isPin = pinnedSet.has(c.id);
      const cov = coverageMap[c.id] ?? 100;
      const curW = getColWidth(c);
      const wMode = curW <= 135 ? 'S' : (curW >= 225 ? 'L' : 'M');
      return `<div class="tsr-row-card ${isVis ? 'on' : 'off'}" draggable="true" data-tsr-col="${S.esc(c.id)}">
        <div class="tsr-row-left">
          <span class="tsr-drag-ico" title="Sürükleyerek sırayı değiştir">⋮⋮</span>
          ${c.locked ? '' : `<div class="tsr-step-arrows">
            <button type="button" class="tsr-arr-btn" data-mv-col="${S.esc(c.id)}" data-mv-dir="-1" title="Öne taşı">↑</button>
            <button type="button" class="tsr-arr-btn" data-mv-col="${S.esc(c.id)}" data-mv-dir="1" title="Sona taşı">↓</button>
          </div>`}
          <label class="tsr-switch-wrap">
            <input type="checkbox" class="tsr-switch-inp" data-tsr-toggle="${S.esc(c.id)}" ${isVis ? 'checked' : ''} ${c.locked ? 'disabled' : ''} />
            <span class="tsr-switch-track"></span>
          </label>
          <div class="tsr-row-meta">
            <div class="tsr-row-title-line">
              <strong>${S.esc(c.shortLabel || c.label)}</strong>
              <span class="tsr-cov-pill ${cov >= 85 ? 'hi' : (cov >= 50 ? 'mid' : 'low')}">%${cov}</span>
            </div>
            <span class="tsr-row-desc">${S.esc(c.mergedDesc || '')}</span>
          </div>
        </div>
        <div class="tsr-row-right">
          ${!c.locked ? `<button type="button" class="tsr-pin-pill ${isPin ? 'active' : ''}" data-tsr-pin="${S.esc(c.id)}" title="Sola Sabitle">📌</button>` : '<span class="tsr-lock-tag">Sabit</span>'}
          <div class="tsr-w-group" role="group" title="Sütun genişliği">
            <button type="button" class="tsr-w-btn ${wMode === 'S' ? 'active' : ''}" data-w-col="${S.esc(c.id)}" data-w-px="${Math.max(48, Math.round((c.defaultWidth || 160) * 0.78))}">Dar</button>
            <button type="button" class="tsr-w-btn ${wMode === 'M' ? 'active' : ''}" data-w-col="${S.esc(c.id)}" data-w-px="${c.defaultWidth || 165}">Orta</button>
            <button type="button" class="tsr-w-btn ${wMode === 'L' ? 'active' : ''}" data-w-col="${S.esc(c.id)}" data-w-px="${Math.round((c.defaultWidth || 165) * 1.38)}">Geniş</button>
          </div>
        </div>
      </div>`;
    };

    rail.innerHTML = `
      <div class="tsr-atelier-col">
        <div class="tsr-atelier-col-head"><span>Core 10 — Operasyonel Sütunlar</span><small>${coreCols.filter((x) => visibleCols.has(x.id)).length}/${coreCols.length} Açık</small></div>
        <div class="tsr-atelier-list">${coreCols.map(rowCardHtml).join('') || '<div class="cell-sub" style="padding:10px;">Eşleşen Core sütun yok</div>'}</div>
      </div>
      <div class="tsr-atelier-col">
        <div class="tsr-atelier-col-head opt"><span>Opsiyonel 6 — Derin İstihbarat Sütunları</span><small>${filteredOptCols.filter((x) => visibleCols.has(x.id)).length}/${filteredOptCols.length} Açık</small></div>
        <div class="tsr-atelier-list">${filteredOptCols.map(rowCardHtml).join('') || '<div class="cell-sub" style="padding:10px;">Eşleşen opsiyonel sütun yok</div>'}</div>
      </div>`;

    rail.querySelectorAll('[data-tsr-toggle]').forEach((inp) => {
      inp.addEventListener('change', () => onToggleCol(inp.dataset.tsrToggle, inp.checked));
    });
    rail.querySelectorAll('[data-tsr-pin]').forEach((btn) => {
      btn.addEventListener('click', () => onPinCol(btn.dataset.tsrPin));
    });
    rail.querySelectorAll('[data-w-col]').forEach((btn) => {
      btn.addEventListener('click', () => onWidthCol(btn.dataset.wCol, Number(btn.dataset.wPx)));
    });
    rail.querySelectorAll('[data-mv-col]').forEach((btn) => {
      btn.addEventListener('click', () => onStepColOrder(btn.dataset.mvCol, Number(btn.dataset.mvDir), ordered.map((x) => x.id)));
    });

    let dragPillId = null;
    rail.querySelectorAll('[data-tsr-col]').forEach((card) => {
      card.addEventListener('dragstart', (e) => {
        dragPillId = card.dataset.tsrCol;
        e.dataTransfer.effectAllowed = 'move';
        card.classList.add('dragging');
      });
      card.addEventListener('dragend', () => { dragPillId = null; card.classList.remove('dragging'); });
      card.addEventListener('dragover', (e) => { if (dragPillId) e.preventDefault(); });
      card.addEventListener('drop', (e) => {
        if (!dragPillId || dragPillId === card.dataset.tsrCol) return;
        e.preventDefault();
        const ids = ordered.map((x) => x.id);
        const fromIdx = ids.indexOf(dragPillId);
        const toIdx = ids.indexOf(card.dataset.tsrCol);
        if (fromIdx < 0 || toIdx < 0) return;
        const [moved] = ids.splice(fromIdx, 1);
        ids.splice(toIdx, 0, moved);
        onReorderCols(ids);
      });
    });
  }

  function showPeekPopover(lead, anchorEl) {
    const pop = $('#peekPopover');
    const S = window.ROYAL_STORE;
    if (!pop || !lead || !S) return;
    const rect = anchorEl.getBoundingClientRect();
    const pvVenue = lead.pastActivityVenue || lead.pastVenue || '-';
    const pvLoc = [lead.pastActivityLocation, lead.pastActivityAddress].filter(Boolean).join(' — ');
    const pvDate = lead.pastActivityDate || '-';
    const pvTopic = lead.pastActivityTopic || lead.eventTitle || '-';
    const yhSummary = lead.yearlyHistory ? String(lead.yearlyHistory).slice(0, 150) + (String(lead.yearlyHistory).length > 150 ? '…' : '') : '';
    pop.innerHTML = `
      <div class="peek-head">
        <strong>${S.esc(lead.company)}</strong>
        <span class="badge badge-slate">${S.esc(pvDate)}</span>
      </div>
      <div class="peek-row"><span>Mekân:</span><strong>${S.esc(pvVenue)}</strong></div>
      ${pvLoc ? `<div class="peek-row"><span>Yer / Adres:</span><span>${S.esc(pvLoc)}</span></div>` : ''}
      <div class="peek-row"><span>Konu:</span><span>${S.esc(pvTopic)}</span></div>
      ${yhSummary ? `<div class="peek-row"><span>5Y Arşiv:</span><span>${S.esc(yhSummary)}</span></div>` : ''}
      <div class="peek-row"><span>Neden TR:</span><span>${S.esc(lead.whyTurkey || S.inferWhyTurkey(lead))}</span></div>
    `;
    pop.hidden = false;
    const ph = pop.offsetHeight || 220;
    const left = Math.min(rect.left, window.innerWidth - 340);
    const fitsBelow = rect.bottom + ph + 14 <= window.innerHeight;
    const top = fitsBelow
      ? rect.bottom + 6
      : Math.max(12, rect.top - ph - 6);
    pop.style.left = `${Math.max(12, left)}px`;
    pop.style.top = `${Math.min(Math.max(12, top), window.innerHeight - ph - 12)}px`;
  }

  function hidePeekPopover() {
    clearTimeout(peekTimer);
    const pop = $('#peekPopover');
    if (pop) pop.hidden = true;
  }

  function showHoverCapsule(tr) {
    const cap = $('#rowHoverCapsule');
    const S = window.ROYAL_STORE;
    if (!cap || !tr || !S) return;
    const id = tr.dataset.id;
    const lead = window.ROYAL_STATE?.getLeadById(id);
    if (!lead) { cap.hidden = true; return; }
    hoverLeadId = id;
    const rect = tr.getBoundingClientRect();
    const waNum = S.cleanPhone(lead.whatsapp);
    const mail = lead.personalEmail || lead.corpEmail || lead.email || '';

    cap.innerHTML = `
      <button type="button" class="rhc-btn primary" data-rhc="drawer">Dossier</button>
      ${waNum ? `<button type="button" class="rhc-btn wa" data-rhc="wa">WA ↗</button>` : ''}
      ${mail ? `<button type="button" class="rhc-btn mail" data-rhc="mail">Mail ✉</button>` : ''}
      ${waNum ? `<button type="button" class="rhc-btn" data-rhc="qr" title="Telefondan QR ile gönder">QR</button>` : ''}
      <button type="button" class="rhc-btn" data-rhc="outreach" title="İletişim Stüdyosu">✎</button>
      <button type="button" class="rhc-btn" data-rhc="pdf">PDF</button>
    `;
    cap.hidden = false;
    cap.style.top = `${Math.max(60, Math.round(rect.top + (rect.height - 28) / 2))}px`;
    const shellRect = $('#crmTableShell')?.getBoundingClientRect();
    const rightEdge = shellRect ? shellRect.right - 14 : window.innerWidth - 20;
    cap.style.left = `${Math.max(200, Math.round(rightEdge - cap.offsetWidth))}px`;
  }

  function hideHoverCapsule() {
    hoverLeadId = null;
    const cap = $('#rowHoverCapsule');
    if (cap) cap.hidden = true;
  }

  function stepRowFocus(dir) {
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
      if (lead.whatsapp) items.push(`<button type="button" class="ctx-item" data-ctx="send-wa" data-id="${S.esc(lead.id)}">WhatsApp'tan Hemen Gönder ↗</button>`);
      if (mail) items.push(`<button type="button" class="ctx-item" data-ctx="send-mail" data-id="${S.esc(lead.id)}">Doğrudan Mail Gönder ✉</button>`);
      items.push(`<button type="button" class="ctx-item" data-ctx="open-outreach" data-id="${S.esc(lead.id)}">İletişim Stüdyosu &amp; QR ✎</button>`);
      items.push('<div class="ctx-sep"></div>');
      items.push(`<button type="button" class="ctx-item" data-ctx="open-drawer" data-id="${S.esc(lead.id)}">Open Full Dossier &amp; PDF</button>`);
      if (mail) items.push(`<button type="button" class="ctx-item" data-ctx="copy" data-val="${S.esc(mail)}">Copy Email (${S.esc(mail)})</button>`);
      if (lead.whatsapp) items.push(`<button type="button" class="ctx-item" data-ctx="copy" data-val="${S.esc(lead.whatsapp)}">Copy WhatsApp</button>`);
    }

    if (!items.length) return;
    menu.innerHTML = items.join('');
    menu.hidden = false;
    menu.style.left = Math.min(x, window.innerWidth - 245) + 'px';
    menu.style.top = Math.min(y, window.innerHeight - 260) + 'px';
  }

  function startInlineEdit(cellEl, kind, leadId) {
    const lead = window.ROYAL_STATE ? window.ROYAL_STATE.getLeadById(leadId) : null;
    if (!lead || cellEl.querySelector('.inline-edit-box') || kind !== 'targetVenue') return;
    const S = window.ROYAL_STORE;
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
      window.showToast && window.showToast(`${lead.company} → ${vObj ? vObj.name : nextVid}`);
    });
    cellEl.querySelector('[data-ie-cancel]').addEventListener('click', (e) => {
      e.stopPropagation();
      window.ROYAL_STATE.emit('query:changed');
    });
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
        else if (act === 'send-wa') window.ROYAL_OUTREACH?.launchWhatsApp(actEl.dataset.id);
        else if (act === 'send-mail') window.ROYAL_OUTREACH?.launchEmail(actEl.dataset.id);
        else if (act === 'open-outreach') window.ROYAL_OUTREACH?.openModal(actEl.dataset.id);
        else if (act === 'filter-vnu') window.filterByVenueId && window.filterByVenueId(actEl.dataset.vnu);
        else if (act === 'open-drawer') window.openDrawer && window.openDrawer(actEl.dataset.id);
        else if (act === 'open-pdf' && window.openDrawer) {
          window.openDrawer(actEl.dataset.id);
          setTimeout(() => document.getElementById('btnPrintProposal')?.click(), 60);
        }
        return true;
      }
      if (e.target.closest('[data-stop-row]') || e.target.closest('.inline-status') || e.target.closest('.inline-fu-picker') || e.target.closest('.inline-note-inp') || e.target.closest('.row-select-chk')) {
        return true;
      }
      return false;
    };

    const cap = $('#rowHoverCapsule');
    if (cap) {
      cap.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-rhc]');
        if (!btn || !hoverLeadId) return;
        const kind = btn.dataset.rhc;
        if (kind === 'drawer') window.openDrawer && window.openDrawer(hoverLeadId);
        else if (kind === 'wa') window.ROYAL_OUTREACH?.launchWhatsApp(hoverLeadId);
        else if (kind === 'mail') window.ROYAL_OUTREACH?.launchEmail(hoverLeadId);
        else if (kind === 'qr') window.ROYAL_OUTREACH?.openModal(hoverLeadId, { showQr: true });
        else if (kind === 'outreach') window.ROYAL_OUTREACH?.openModal(hoverLeadId);
        else if (kind === 'pdf' && window.openDrawer) {
          window.openDrawer(hoverLeadId);
          setTimeout(() => document.getElementById('btnPrintProposal')?.click(), 60);
        }
      });
    }

    const tbody = $('#crmBody');
    if (tbody) {
      tbody.addEventListener('click', (e) => {
        hideContextMenu();
        hidePeekPopover();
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
        } else if (e.target.classList.contains('inline-fu-picker')) {
          window.ROYAL_STATE?.mutateLead(e.target.dataset.fuId, { followUpDate: e.target.value }, 'Follow-up updated');
          window.showToast && window.showToast('Follow-up date saved');
        } else if (e.target.classList.contains('inline-note-inp')) {
          window.ROYAL_STATE?.mutateLead(e.target.dataset.noteId, { notes: e.target.value.trim() }, 'Note updated');
          window.showToast && window.showToast('Note saved');
        }
      });

      tbody.addEventListener('mouseover', (e) => {
        const tr = e.target.closest('tr[data-id]');
        if (tr) showHoverCapsule(tr);
        const peekEl = e.target.closest('[data-peek-id]');
        if (peekEl) {
          clearTimeout(peekTimer);
          const pid = peekEl.dataset.peekId;
          peekTimer = setTimeout(() => {
            const lead = window.ROYAL_STATE?.getLeadById(pid);
            if (lead) showPeekPopover(lead, peekEl);
          }, 260);
        }
      });

      tbody.addEventListener('mouseout', (e) => {
        if (e.target.closest('[data-peek-id]') && (!e.relatedTarget || !e.relatedTarget.closest('[data-peek-id]'))) {
          hidePeekPopover();
        }
      });

      $('#crmTableShell')?.addEventListener('mouseleave', (e) => {
        if (!e.relatedTarget || !e.relatedTarget.closest('#rowHoverCapsule')) hideHoverCapsule();
        hidePeekPopover();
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
        if (th && window.ROYAL_QUERY) window.ROYAL_QUERY.setSort(th.dataset.sort, e.shiftKey);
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
      thead.addEventListener('dragover', (e) => { if (dragSrcColId) e.preventDefault(); });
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

      let resizing = null;
      thead.addEventListener('mousedown', (e) => {
        if (!e.target.classList.contains('col-resize-handle')) return;
        e.stopPropagation(); e.preventDefault();
        const colId = e.target.dataset.resizeCol;
        const th = e.target.closest('th');
        if (!th || !colId) return;
        resizing = { colId, th, startX: e.clientX, startW: th.getBoundingClientRect().width };
      });
      window.addEventListener('mousemove', (e) => {
        if (!resizing) return;
        const w = Math.max(40, Math.min(460, Math.round(resizing.startW + (e.clientX - resizing.startX))));
        resizing.th.style.width = `${w}px`;
        resizing.th.style.minWidth = `${w}px`;
        resizing.th.style.maxWidth = `${w}px`;
        applyDynamicStickyOffsets();
      });
      window.addEventListener('mouseup', (e) => {
        if (!resizing) return;
        const w = Math.max(40, Math.min(460, Math.round(resizing.startW + (e.clientX - resizing.startX))));
        const nextWidths = { ...(window.ROYAL_SETTINGS?.getConfig().colWidths || {}), [resizing.colId]: w };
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
        else if (act === 'send-wa') window.ROYAL_OUTREACH?.launchWhatsApp(ctxBtn.dataset.id);
        else if (act === 'send-mail') window.ROYAL_OUTREACH?.launchEmail(ctxBtn.dataset.id);
        else if (act === 'open-outreach') window.ROYAL_OUTREACH?.openModal(ctxBtn.dataset.id);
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
    hideHoverCapsule();
    hidePeekPopover();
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

    if ($('#visibleCountInfo')) {
      $('#visibleCountInfo').textContent = isGrouped
        ? `Grouped View · ${list.length} / ${totalCount} accounts`
        : (list.length === pageList.length
            ? `Showing ${list.length} / ${totalCount} accounts · Page ${curPage}/${totalPages}`
            : `Showing ${startIdx + 1}–${startIdx + pageList.length} of ${list.length} matched (${totalCount} total) · Page ${curPage}/${totalPages}`);
    }

    renderPagination(list.length, curPage, pageSize);
    renderSummaryBar(list, selectedIds);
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

  return {
    renderTable,
    renderTableStudioRibbon,
    updateBulkBar,
    orderColumns,
    stepRowFocus,
    openFocusedRow,
    getFocusedLeadId: () => focusedRowId,
    toggleFocusedSelection,
    applyDynamicStickyOffsets,
    updateFitPill,
    collapseAllGroups: (keys) => { keys.forEach((k) => collapsedGroups.add(k)); },
    expandAllGroups: () => { collapsedGroups.clear(); }
  };
})();
