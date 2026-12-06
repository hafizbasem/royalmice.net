/* ==========================================================================
   Royal MICE v15 — Pro Pagination, Card Deck Switcher & Ordered Column Studio
   ========================================================================== */
window.ROYAL_GRID = (() => {
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));

  function updateBulkBar(selectedIds) {
    const bar = $('#bulkActionBar');
    const cnt = selectedIds.size;
    bar.hidden = cnt === 0;
    $('#bulkCountNum').textContent = cnt;
  }

  function orderColumns(columns) {
    const ord = window.ROYAL_SETTINGS ? window.ROYAL_SETTINGS.getConfig().columnOrder : [];
    if (!Array.isArray(ord) || !ord.length) return columns;
    const rank = new Map(ord.map((id, idx) => [id, idx]));
    return [...columns].sort((a, b) => (rank.has(a.id) ? rank.get(a.id) : 999) - (rank.has(b.id) ? rank.get(b.id) : 999));
  }

  function renderTableHeader(activeCols, pageList, selectedIds, sortState, onSort, onTogglePageSelect) {
    const S = window.ROYAL_STORE;
    $('#crmHead').innerHTML = `<tr>${activeCols.map((col) => {
      const cls = [col.sticky || '', col.sortKey ? 'sortable' : ''].filter(Boolean).join(' ');
      if (col.headerRender) return `<th class="${cls}">${col.headerRender()}</th>`;
      const arrow = col.sortKey ? (sortState.key === col.sortKey ? (sortState.dir === 'asc' ? ' ↑' : ' ↓') : ' ⇅') : '';
      return `<th class="${cls}" ${col.sortKey ? `data-sort="${col.sortKey}"` : ''}>${S.esc(col.label)}${arrow}</th>`;
    }).join('')}</tr>`;

    const chkAll = $('#chkSelectAll');
    if (chkAll) {
      chkAll.checked = pageList.length > 0 && pageList.every((x) => selectedIds.has(x.id));
      chkAll.addEventListener('change', (e) => onTogglePageSelect(pageList, e.target.checked));
    }
    $$('#crmHead th.sortable').forEach((th) => th.addEventListener('click', () => onSort(th.dataset.sort)));
  }

  function getPageWindow(cur, total) {
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
    const pages = [1];
    if (cur > 3) pages.push('…');
    for (let p = Math.max(2, cur - 1); p <= Math.min(total - 1, cur + 1); p++) pages.push(p);
    if (cur < total - 2) pages.push('…');
    pages.push(total);
    return pages;
  }

  function renderPagination(totalFiltered, page, pageSize, onPageChange, onPageSizeChange) {
    const el = $('#gridPagination');
    if (!el) return;
    const totalPages = pageSize === 0 ? 1 : Math.max(1, Math.ceil(totalFiltered / pageSize));
    const safePage = Math.min(Math.max(1, page), totalPages);
    const nums = getPageWindow(safePage, totalPages);

    el.innerHTML = `
      <div class="page-size-group">
        <span>Per Page:</span>
        ${[15, 25, 50, 100, 250, 0].map((sz) => `<button type="button" class="mini-btn ${pageSize === sz ? 'active-page-btn' : ''}" data-ps="${sz}">${sz === 0 ? 'All' : sz}</button>`).join('')}
      </div>
      <div class="page-nav-group">
        <button type="button" class="mini-btn" id="btnFirstPage" ${safePage <= 1 ? 'disabled' : ''} title="First Page">«</button>
        <button type="button" class="mini-btn" id="btnPrevPage" ${safePage <= 1 ? 'disabled' : ''}>‹</button>
        ${nums.map((n) => n === '…'
          ? '<span style="padding:0 4px;color:var(--ink-muted);">…</span>'
          : `<button type="button" class="mini-btn page-num-btn ${n === safePage ? 'active-page-btn' : ''}" data-pnum="${n}">${n}</button>`
        ).join('')}
        <button type="button" class="mini-btn" id="btnNextPage" ${safePage >= totalPages ? 'disabled' : ''}>›</button>
        <button type="button" class="mini-btn" id="btnLastPage" ${safePage >= totalPages ? 'disabled' : ''} title="Last Page">»</button>
        <label class="jump-page-wrap">
          <input type="number" id="jumpPageInput" min="1" max="${totalPages}" value="${safePage}" aria-label="Jump to page" />
          <button type="button" class="mini-btn" id="btnJumpPage">Go</button>
        </label>
      </div>
    `;
    el.querySelectorAll('[data-ps]').forEach((b) => b.addEventListener('click', () => onPageSizeChange(Number(b.dataset.ps))));
    el.querySelectorAll('[data-pnum]').forEach((b) => b.addEventListener('click', () => onPageChange(Number(b.dataset.pnum))));
    $('#btnFirstPage')?.addEventListener('click', () => onPageChange(1));
    $('#btnPrevPage')?.addEventListener('click', () => onPageChange(Math.max(1, safePage - 1)));
    $('#btnNextPage')?.addEventListener('click', () => onPageChange(Math.min(totalPages, safePage + 1)));
    $('#btnLastPage')?.addEventListener('click', () => onPageChange(totalPages));
    const doJump = () => {
      const val = Math.max(1, Math.min(totalPages, Number($('#jumpPageInput')?.value) || 1));
      onPageChange(val);
    };
    $('#btnJumpPage')?.addEventListener('click', doJump);
    $('#jumpPageInput')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') doJump(); });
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
      return `
        <article class="intel-card deck-lead-card" data-id="${S.esc(l.id)}">
          <div>
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px;margin-bottom:6px;">
              <div style="display:flex;gap:4px;flex-wrap:wrap;">
                <span class="badge ${stgCls}">${S.esc(stg)}</span>
                <span class="badge ${priCls}">${S.esc(pri)}</span>
                <span class="badge badge-slate mono">${S.esc(l.orgId || l.id)}</span>
              </div>
              <span class="score-pill ${Number(l.score) >= 80 ? 'score-high' : 'score-mid'}">${Number(l.score) || 0}</span>
            </div>
            <h4 style="margin:0 0 4px;">${S.esc(l.company)}</h4>
            <div class="cell-sub" style="margin-bottom:6px;">${S.esc(l.country)} · <strong class="mono">${S.esc(l.primaryVenueId || 'VNU-IST-CTY')}</strong> · ${S.esc(l.eventDate || '2026–2027')}</div>
            <div class="cell-sub" style="color:var(--ink);font-weight:500;">${S.esc(l.targetVenue || l.pastVenue || 'İstanbul')}</div>
            <div class="cell-sub" style="margin-top:4px;">${S.esc(l.venueFormat || '')} · <strong style="color:var(--emerald);">${S.esc(money)}</strong></div>
          </div>
          <div class="action-row" style="margin-top:10px;" onclick="event.stopPropagation()">
            <button type="button" class="btn btn-primary btn-sm" onclick="openDrawer('${S.esc(l.id)}')">Dossier &amp; RFP</button>
            ${waNum ? `<a class="mini-btn wa" href="https://wa.me/${waNum}" target="_blank" rel="noopener">WA</a>` : ''}
            ${mail ? `<button type="button" class="mini-btn" onclick="copyText('${S.esc(mail)}','Email copied')">Mail</button>` : ''}
            <button type="button" class="mini-btn" onclick="window.filterByVenueId && window.filterByVenueId('${S.esc(l.primaryVenueId || 'VNU-IST-CTY')}')">${S.esc(l.primaryVenueId || 'Hotel')}</button>
          </div>
        </article>
      `;
    }).join('');
    deck.querySelectorAll('.deck-lead-card[data-id]').forEach((c) => c.addEventListener('click', () => window.openDrawer(c.dataset.id)));
  }

  let activeSplitId = null;

  function renderSplitView(pageList, allLeads) {
    const listEl = $('#splitMasterList');
    const detailEl = $('#splitDetailPane');
    const S = window.ROYAL_STORE;
    const ST = window.ROYAL_SETTINGS;
    if (!listEl || !detailEl) return;
    if (!pageList.length) {
      listEl.innerHTML = '<div style="padding:24px;text-align:center;color:var(--ink-muted);">No accounts matching filters.</div>';
      detailEl.innerHTML = '<div style="padding:36px;text-align:center;color:var(--ink-muted);">Adjust filters to inspect accounts.</div>';
      return;
    }
    if (!activeSplitId || !pageList.some((x) => x.id === activeSplitId)) activeSplitId = pageList[0].id;
    const sel = pageList.find((x) => x.id === activeSplitId) || pageList[0];

    listEl.innerHTML = pageList.map((l) => {
      const on = l.id === sel.id;
      const stg = S.normalizeStage(l);
      return `<button type="button" class="split-list-item ${on ? 'active' : ''}" data-split-id="${S.esc(l.id)}">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
          <span class="mono" style="font-size:10px;color:var(--sapphire);font-weight:600;">${S.esc(l.orgId || l.id)} · ${S.esc(l.primaryVenueId || 'VNU-IST-CTY')}</span>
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
            <span class="badge badge-slate mono">${S.esc(sel.orgId || sel.id)}</span>
            <span class="badge badge-blue mono">${S.esc(sel.primaryVenueId || 'VNU-IST-CTY')}</span>
            <span class="badge badge-brass">${S.esc(sel.targetPriority || 'Priority')}</span>
            <span class="badge badge-will">${S.esc(sel.venueFormat || '5★ Hotel Event')}</span>
          </div>
          <h3 style="margin:0;font-size:18px;">${S.esc(sel.company)}</h3>
          <span class="cell-sub">${S.esc(sel.eventTitle || '-')} · <strong class="mono">${S.esc(sel.eventDate || '-')}</strong> · Est. <strong style="color:var(--emerald);">${S.esc(money)}</strong></span>
        </div>
        <div class="action-row">
          <button type="button" class="btn btn-primary btn-sm" onclick="openDrawer('${S.esc(sel.id)}')">Full Dossier &amp; PDF ↗</button>
          ${waNum ? `<a class="btn btn-emerald btn-sm" href="https://wa.me/${waNum}" target="_blank" rel="noopener">WhatsApp</a>` : ''}
          ${mail ? `<button type="button" class="btn btn-glass btn-sm" onclick="copyText('${S.esc(mail)}','Email copied')">Copy Mail</button>` : ''}
        </div>
      </div>
      <div class="planner-spec-grid">
        <div class="spec-pill-box"><span>TARGET VENUE (${S.esc(sel.primaryVenueId || 'VNU')})</span><strong>${S.esc(sel.targetVenue || 'İstanbul')}</strong></div>
        <div class="spec-pill-box"><span>PAST VENUE HISTORY</span><strong>${S.esc(sel.pastVenue || '—')}</strong></div>
        <div class="spec-pill-box"><span>DECISION MAKER &amp; MAIL</span><strong>${S.esc(sel.contactName || '-')} · ${S.esc(mail || '—')}</strong></div>
        <div class="spec-pill-box"><span>PCO / ECOSYSTEM CLUSTER</span><strong>${S.esc(sel.pcoGroup || 'Independent')} (+${relatedPcoCnt} related)</strong></div>
      </div>
      <div style="margin-top:12px;">
        <span class="cell-sub" style="font-weight:700;">SAME-CORRIDOR 5★ ALTERNATIVE VENUES (CLICK TO ASSIGN OR FILTER):</span>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px;">
          ${alts.map((av) => `<button type="button" class="mini-btn" onclick="window.filterByVenueId && window.filterByVenueId('${S.esc(av.venueId)}')" title="${S.esc(av.capacity)}">${S.esc(av.venueId)} · ${S.esc(av.name.slice(0, 28))} (${av.leadCount})</button>`).join('')}
        </div>
      </div>
      <div style="margin-top:12px;padding:10px;border-radius:10px;background:#FFFCF4;border:1px solid var(--brass-border);font-size:12px;">
        <strong style="display:block;margin-bottom:4px;color:var(--brass);">Outreach Hook:</strong>
        <span>${S.esc(sel.hookAr || sel.hookTr || '')}</span>
      </div>
    `;
  }

  function stepSplitSelection(dir) {
    const btns = Array.from(document.querySelectorAll('#splitMasterList [data-split-id]'));
    if (!btns.length) return false;
    const idx = btns.findIndex((b) => b.dataset.splitId === activeSplitId);
    const nextIdx = Math.max(0, Math.min(btns.length - 1, (idx < 0 ? 0 : idx) + dir));
    btns[nextIdx]?.click();
    btns[nextIdx]?.scrollIntoView({ block: 'nearest' });
    return true;
  }

  function renderTable({ columns, visibleCols, list, totalCount, selectedIds, sortState, page, pageSize, handlers }) {
    const S = window.ROYAL_STORE;
    const orderedCols = orderColumns(columns);
    const activeCols = orderedCols.filter((c) => visibleCols.has(c.id));
    const totalPages = pageSize === 0 ? 1 : Math.max(1, Math.ceil(list.length / pageSize));
    const curPage = Math.min(Math.max(1, page), totalPages);
    const startIdx = pageSize === 0 ? 0 : (curPage - 1) * pageSize;
    const pageList = pageSize === 0 ? list : list.slice(startIdx, startIdx + pageSize);
    const viewMode = window.ROYAL_SETTINGS ? (window.ROYAL_SETTINGS.getConfig().gridViewMode || 'table') : 'table';

    $('#visibleColBadge').textContent = activeCols.length;
    $('#visibleCountInfo').textContent = list.length === pageList.length
      ? `Showing ${list.length} / ${totalCount} accounts · Page ${curPage}/${totalPages}`
      : `Showing ${startIdx + 1}–${startIdx + pageList.length} of ${list.length} matched (${totalCount} total) · Page ${curPage}/${totalPages}`;

    renderPagination(list.length, curPage, pageSize, handlers.onPageChange, handlers.onPageSizeChange);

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

    renderTableHeader(activeCols, pageList, selectedIds, sortState, handlers.onSort, handlers.onTogglePageSelect);

    const tbody = $('#crmBody');
    if (pageList.length === 0) {
      tbody.innerHTML = `<tr><td colspan="${activeCols.length}" style="text-align:center; padding:36px; color:var(--ink-muted);">Sonuç bulunamadı. Filtreleri temizleyin.</td></tr>`;
      updateBulkBar(selectedIds);
      return;
    }

    tbody.innerHTML = pageList.map((l, idx) => `<tr data-id="${S.esc(l.id)}">${activeCols.map((col) => {
      const cls = col.sticky || '';
      const clickStop = col.noRowClick ? 'onclick="event.stopPropagation()"' : '';
      return `<td class="${cls}" ${clickStop}>${col.render(l, startIdx + idx)}</td>`;
    }).join('')}</tr>`).join('');

    $$('.row-select-chk').forEach((chk) => chk.addEventListener('change', (e) => handlers.onRowSelect(e.target.getAttribute('data-sel-id'), e.target.checked)));
    $$('.inline-status').forEach((sel) => sel.addEventListener('change', (e) => handlers.onStatusChange(e.target.getAttribute('data-status-id'), e.target.value)));
    $$('#crmBody tr[data-id]').forEach((row) => row.addEventListener('click', () => window.openDrawer(row.getAttribute('data-id'))));

    updateBulkBar(selectedIds);
  }

  function renderColumnStudio(columns, visibleCols, onToggleCol, onReorderCol) {
    const S = window.ROYAL_STORE;
    const ordered = orderColumns(columns);
    const groups = [];
    for (const c of ordered) {
      let g = groups.find((x) => x.name === c.group);
      if (!g) { g = { name: c.group || 'Diğer', items: [] }; groups.push(g); }
      g.items.push(c);
    }
    $('#columnCheckboxes').innerHTML = groups.map((g) => `
      <div class="col-group-box">
        <span class="col-group-title">${S.esc(g.name)}</span>
        <div class="col-group-items">
          ${g.items.map((c) => `
            <div class="col-check-item" style="justify-content:space-between;">
              <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
                <input type="checkbox" data-col-id="${c.id}" ${visibleCols.has(c.id) ? 'checked' : ''} ${c.locked ? 'disabled' : ''} />
                <span>${S.esc(c.label)}</span>
              </label>
              ${c.locked ? '' : `<span class="col-order-btns"><button type="button" class="mini-btn" data-mv-col="${c.id}" data-mv-dir="-1" title="Move Left">←</button><button type="button" class="mini-btn" data-mv-col="${c.id}" data-mv-dir="1" title="Move Right">→</button></span>`}
            </div>
          `).join('')}
        </div>
      </div>
    `).join('');

    $$('#columnCheckboxes input[data-col-id]').forEach((inp) => {
      inp.addEventListener('change', (e) => onToggleCol(e.target.getAttribute('data-col-id'), e.target.checked));
    });
    if (onReorderCol) {
      $$('#columnCheckboxes [data-mv-col]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          onReorderCol(btn.dataset.mvCol, Number(btn.dataset.mvDir), ordered.map((x) => x.id));
        });
      });
    }
  }

  return { renderTable, renderColumnStudio, updateBulkBar, orderColumns, stepSplitSelection };
})();
