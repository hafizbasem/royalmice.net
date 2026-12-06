/* ==========================================================================
   Royal MICE v7 — Paginated Porcelain Data Grid, Grouped Column Studio & Bulk Bar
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

  function renderPagination(totalFiltered, page, pageSize, onPageChange, onPageSizeChange) {
    const el = $('#gridPagination');
    if (!el) return;
    const totalPages = pageSize === 0 ? 1 : Math.max(1, Math.ceil(totalFiltered / pageSize));
    const safePage = Math.min(page, totalPages);
    el.innerHTML = `
      <div class="page-size-group">
        <span>Sayfa Boyutu:</span>
        ${[50, 100, 0].map((sz) => `<button class="mini-btn ${pageSize === sz ? 'active-page-btn' : ''}" data-ps="${sz}">${sz === 0 ? 'Tümü' : sz}</button>`).join('')}
      </div>
      <div class="page-nav-group">
        <button class="mini-btn" id="btnPrevPage" ${safePage <= 1 ? 'disabled' : ''}>‹ Önceki</button>
        <span class="mono" style="font-size:11.5px;color:var(--ink);">Sayfa ${safePage} / ${totalPages}</span>
        <button class="mini-btn" id="btnNextPage" ${safePage >= totalPages ? 'disabled' : ''}>Sonraki ›</button>
      </div>
    `;
    el.querySelectorAll('[data-ps]').forEach((b) => b.addEventListener('click', () => onPageSizeChange(Number(b.dataset.ps))));
    const prev = $('#btnPrevPage'), next = $('#btnNextPage');
    if (prev) prev.addEventListener('click', () => onPageChange(Math.max(1, safePage - 1)));
    if (next) next.addEventListener('click', () => onPageChange(Math.min(totalPages, safePage + 1)));
  }

  function renderTable({ columns, visibleCols, list, totalCount, selectedIds, sortState, page, pageSize, handlers }) {
    const S = window.ROYAL_STORE;
    const activeCols = columns.filter((c) => visibleCols.has(c.id));
    const totalPages = pageSize === 0 ? 1 : Math.max(1, Math.ceil(list.length / pageSize));
    const curPage = Math.min(Math.max(1, page), totalPages);
    const startIdx = pageSize === 0 ? 0 : (curPage - 1) * pageSize;
    const pageList = pageSize === 0 ? list : list.slice(startIdx, startIdx + pageSize);

    renderTableHeader(activeCols, pageList, selectedIds, sortState, handlers.onSort, handlers.onTogglePageSelect);
    $('#visibleColBadge').textContent = activeCols.length;
    $('#visibleCountInfo').textContent = list.length === pageList.length
      ? `${list.length} / ${totalCount} kurum gösteriliyor (${activeCols.length} aktif sütun)`
      : `${startIdx + 1}–${startIdx + pageList.length} / ${list.length} eşleşen (${totalCount} toplam · ${activeCols.length} sütun)`;

    renderPagination(list.length, curPage, pageSize, handlers.onPageChange, handlers.onPageSizeChange);

    const tbody = $('#crmBody');
    if (pageList.length === 0) {
      tbody.innerHTML = `<tr><td colspan="${activeCols.length}" style="text-align:center; padding:36px; color:var(--ink-muted);">Eşleşen kayıt yok. Filtreleri sıfırlayın.</td></tr>`;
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

  function renderColumnStudio(columns, visibleCols, onToggleCol) {
    const S = window.ROYAL_STORE;
    const groups = [];
    for (const c of columns) {
      let g = groups.find((x) => x.name === c.group);
      if (!g) { g = { name: c.group || 'Diğer', items: [] }; groups.push(g); }
      g.items.push(c);
    }
    $('#columnCheckboxes').innerHTML = groups.map((g) => `
      <div class="col-group-box">
        <span class="col-group-title">${S.esc(g.name)}</span>
        <div class="col-group-items">
          ${g.items.map((c) => `
            <label class="col-check-item">
              <input type="checkbox" data-col-id="${c.id}" ${visibleCols.has(c.id) ? 'checked' : ''} ${c.locked ? 'disabled' : ''} />
              <span>${S.esc(c.label)}</span>
            </label>
          `).join('')}
        </div>
      </div>
    `).join('');

    $$('#columnCheckboxes input[data-col-id]').forEach((inp) => {
      inp.addEventListener('change', (e) => onToggleCol(e.target.getAttribute('data-col-id'), e.target.checked));
    });
  }

  return { renderTable, renderColumnStudio, updateBulkBar };
})();
