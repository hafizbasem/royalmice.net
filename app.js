/* ==========================================================================
   Royal MICE v8 — Event Planner Orchestrator (Desktop + Independent Mobile App)
   ========================================================================== */
(() => {
  const S = window.ROYAL_STORE;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));

  let leads = [];
  let selectedIds = new Set();
  const COLUMNS = S.createColumns(selectedIds);

  const COLUMN_PRESETS = {
    all: COLUMNS.map((c) => c.id),
    planner_rfp: ['select', 'num', 'eventStage', 'company', 'miceCategory', 'paxSetup', 'rfpScope', 'score', 'hqAddress', 'pastVenue', 'targetVenue', 'eventDate', 'corpEmail', 'whatsapp', 'sources', 'status', 'hook'],
    venues_focus: ['select', 'num', 'eventStage', 'company', 'miceCategory', 'completeness', 'score', 'hqAddress', 'pastVenue', 'targetVenue', 'eventDate', 'productionNeed', 'sources', 'status'],
    outreach: ['select', 'num', 'eventStage', 'company', 'miceCategory', 'score', 'country', 'hqAddress', 'targetVenue', 'contactName', 'corpEmail', 'personalEmail', 'whatsapp', 'altPhone', 'instagram', 'status', 'hook'],
    social: ['select', 'num', 'eventStage', 'company', 'country', 'contactName', 'instagram', 'tiktok', 'facebook', 'linkedin', 'youtubeX', 'socialSignals', 'whatsapp', 'status', 'hook']
  };

  let visibleCols = new Set(COLUMN_PRESETS.all);
  let activeView = 'ALL';
  let activeMicePillar = 'ALL';
  let activeTimeBucket = null;
  let activeCluster = null;
  let activeChannel = null;
  let sortState = { key: 'score', dir: 'desc' };
  let page = 1;
  let pageSize = 50;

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
    localStorage.setItem(S.STORAGE_KEY, JSON.stringify(leads));
    renderAll();
  }

  async function initLeads() {
    let fileLeads = [];
    try {
      const res = await fetch('data/leads.json?t=' + Date.now());
      if (res.ok) fileLeads = await res.json();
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

      if (activeView === 'YAPACAK' && stage !== 'YAPACAK') return false;
      if (activeView === 'YAPABILIR' && stage !== 'YAPABİLİR') return false;
      if (activeView === 'YAPTI' && stage !== 'YAPTI') return false;
      if (activeView === 'WORKED_VENUES' && !l.isWorkedVenue) return false;
      if (activeView === 'ARAB_P0' && l.segment !== 'P0-ARAP') return false;
      if (activeView === 'FOREIGN' && l.segment === 'P2-TR' && !l.isForeign5Y) return false;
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
          l.company, l.country, l.language, l.vertical, l.micePillar, l.miceCategory, l.paxTier, l.roomSetup, l.budgetTier, l.workedVenueMatch,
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

  function renderAll() {
    renderMicePillarCounts();
    window.ROYAL_CHARTS.renderKPIs(leads, activeView, (v) => setSmartView(v));
    window.ROYAL_CHARTS.renderTimelineChart(leads, activeTimeBucket, (b) => { activeTimeBucket = activeTimeBucket === b ? null : b; page = 1; renderAll(); });
    window.ROYAL_CHARTS.renderClusterChart(leads, activeCluster, (c) => { activeCluster = activeCluster === c ? null : c; page = 1; renderAll(); });
    window.ROYAL_CHARTS.renderChannelChart(leads, activeChannel, (ch) => { activeChannel = activeChannel === ch ? null : ch; page = 1; renderAll(); });
    renderTableOnly();

    const activeTab = document.querySelector('.nav-tab.active')?.dataset.tab;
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
      onSaveNote: (item, note) => { item.notes = note; saveLeads(); showToast('Not kaydedildi'); },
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
    if (tabId === 'map' && window.ROYAL_MAP) window.ROYAL_MAP.render(leads);
    if (tabId === 'kanban' && window.ROYAL_PIPELINE) window.ROYAL_PIPELINE.renderKanban(leads, moveLeadStatus);
    if (tabId === 'github' && window.ROYAL_PIPELINE) window.ROYAL_PIPELINE.renderInfraTelemetry(leads);
  }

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
    const q = ($('#venueSearchInput').value || '').trim().toLowerCase();
    const list = window.ROYAL_REF.ISTANBUL_VENUES.filter((v) => !q || `${v.cluster} ${v.name} ${v.capacity}`.toLowerCase().includes(q));
    $('#venuesGrid').innerHTML = list.map((v) => `
      <div class="intel-card">
        <div>
          <div style="display:flex;justify-content:space-between;gap:6px;flex-wrap:wrap;margin-bottom:4px;">
            <span class="badge ${v.worked ? 'badge-brass' : 'badge-slate'}">${S.esc(v.cluster)}</span><span class="badge ${v.worked ? 'badge-will' : 'badge-blue'}">${S.esc(v.verify)}</span>
          </div>
          <h4>${S.esc(v.name)}</h4><p>${S.esc(v.capacity)}</p>
        </div>
        <div class="action-row">
          <button class="btn btn-primary btn-sm" onclick='launchVenueDork(${JSON.stringify(v.name)})'>Find Host Events</button>
          <a class="btn btn-glass btn-sm" href="${S.esc(v.url)}" target="_blank" rel="noopener">Official Site</a>
        </div>
      </div>
    `).join('');
  }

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
    });
  }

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
    activeMicePillar = 'ALL'; activeTimeBucket = null; activeCluster = null; activeChannel = null;
    page = 1;
    setSmartView('ALL');
  });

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
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openCmdPalette(); }
    if (e.key === 'Escape') { closeCmdPalette(); window.ROYAL_DRAWER.close(); window.ROYAL_MOBILE?.closeSheet(); }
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
    leads.unshift({
      id: `lead-${Date.now()}`, score: Number(fd.get('score')) || 82, eventStage: fd.get('eventStage') || 'YAPACAK',
      micePillar: pillar, miceCategory: fd.get('miceCategory') || 'Executive Summits & Business Forums',
      paxTier: fd.get('paxTier') || 'Mid · 150–400 PAX', roomSetup: fd.get('roomSetup') || 'Plenary + Breakouts',
      budgetTier: fd.get('budgetTier') || 'Tier 2 · $45K–$100K', leadTime: fd.get('leadTime') || '3–6 Months Out',
      rfpScope: ['Venue Sourcing', 'AV & LED Stage', 'Simultaneous'],
      company: fd.get('company'), country: fd.get('country'), language: fd.get('language'), segment: fd.get('segment'),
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
  if (window.ROYAL_MOBILE) window.ROYAL_MOBILE.bind({ getLeads: () => leads, onMoveStatus: moveLeadStatus, onOpenAddModal: openModal });
  initSettings();
  renderOsintTab();
  renderVenuesTab();
  renderGithubTab();
  initLeads();
})();
