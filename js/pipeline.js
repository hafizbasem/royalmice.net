/* ==========================================================================
   Royal MICE v8 — Sales Pipeline Kanban & System Readiness Telemetry
   ========================================================================== */
window.ROYAL_PIPELINE = (() => {
  const LANES = [
    { id: 'New Lead', title: 'New Lead', color: '#64748B' },
    { id: 'Verified', title: 'Verified', color: '#1D4ED8' },
    { id: 'DM Sent', title: 'DM Sent', color: '#0284C7' },
    { id: 'WhatsApp Sent', title: 'WhatsApp Sent', color: '#047857' },
    { id: 'RFP Sent', title: 'RFP Sent', color: '#0F766E' },
    { id: 'Discovery Call', title: 'Discovery Call', color: '#9A7414' },
    { id: 'Proposal Sent', title: 'Proposal Sent', color: '#B45309' },
    { id: 'Confirmed (Won)', title: 'Confirmed (Won)', color: '#15803D' }
  ];

  function renderKanban(leadsList, onMoveStatus) {
    const board = document.getElementById('kanbanBoard');
    if (!board) return;
    const S = window.ROYAL_STORE;
    const ST = window.ROYAL_SETTINGS;
    const esc = S.esc;
    const scopedLeads = window.ROYAL_QUERY ? window.ROYAL_QUERY.filterAndSort(leadsList) : leadsList;

    board.innerHTML = LANES.map((lane) => {
      const items = scopedLeads.filter((l) => S.normalizeStatus(l.status) === lane.id);
      const laneUsd = items.reduce((sum, x) => sum + (Number(x.budgetEstimateUsd) || 35000), 0);
      const moneyStr = ST ? ST.formatCurrency(laneUsd) : `$${Math.round(laneUsd / 1000)}K`;
      const preview = items.slice(0, 35);
      return `
        <div class="kanban-col" data-lane="${esc(lane.id)}">
          <div class="kanban-col-head">
            <span class="kanban-dot" style="background:${lane.color};"></span>
            <div style="flex:1;min-width:0;">
              <strong style="display:block;">${esc(lane.title)}</strong>
              <span class="mono" style="font-size:10px;color:var(--emerald);">${esc(moneyStr)}</span>
            </div>
            <span class="pill-count">${items.length}</span>
          </div>
          <div class="kanban-cards">
            ${preview.map((l) => {
              const stg = S.normalizeStage(l);
              const stgCls = stg === 'YAPACAK' ? 'badge-will' : stg === 'YAPABİLİR' ? 'badge-can' : 'badge-did';
              const waNum = S.cleanPhone(l.whatsapp);
              return `
                <article class="kanban-card" draggable="true" data-lead-id="${esc(l.id)}">
                  <div class="k-card-top">
                    <span class="badge ${stgCls}">${stg}</span>
                    <span class="badge ${S.miceBadgeClass(l.micePillar)}">${esc(l.micePillar || 'MICE')}</span>
                    <span class="score-pill score-high" style="font-size:10.5px;padding:1px 6px;">${l.score || 0}</span>
                  </div>
                  <strong class="k-card-title" onclick="openDrawer('${esc(l.id)}')">${esc(l.company)}</strong>
                  <span class="k-card-sub">${esc(l.country)} · ${esc(l.targetVenue || l.pastVenue || 'İstanbul')}</span>
                  <div class="k-card-meta">
                    ${waNum ? '<span class="badge badge-will">WA</span>' : ''}
                    ${l.instagram ? '<span class="badge badge-blue">IG</span>' : ''}
                    ${l.personalEmail ? '<span class="badge badge-brass">Direct Mail</span>' : ''}
                    ${l.recurrenceTier === '5Y Annual Veteran (3+ Yrs)' ? '<span class="badge badge-will">5Y Veteran</span>' : l.recurrenceTier === 'Multi-Year Repeat (2+ Yrs)' ? '<span class="badge badge-can">2Y+ Repeat</span>' : ''}
                    <span class="badge badge-slate">${esc(l.paxTier || 'PAX')}</span>
                  </div>
                  <div class="k-card-actions">
                    <button class="mini-btn" onclick="openDrawer('${esc(l.id)}')">Dossier</button>
                    <select class="inline-status k-move-sel" data-k-id="${esc(l.id)}">
                      ${LANES.map((x) => `<option value="${esc(x.id)}" ${x.id === lane.id ? 'selected' : ''}>${esc(x.title)}</option>`).join('')}
                    </select>
                  </div>
                </article>
              `;
            }).join('')}
            ${items.length > 35 ? `<div class="k-more-note">+${items.length - 35} kayıt daha (Grid üzerinden filtreleyin)</div>` : ''}
          </div>
        </div>
      `;
    }).join('');

    board.querySelectorAll('.k-move-sel').forEach((sel) => sel.addEventListener('change', (e) => onMoveStatus(e.target.getAttribute('data-k-id'), e.target.value)));
    board.querySelectorAll('.kanban-card').forEach((card) => card.addEventListener('dragstart', (e) => e.dataTransfer.setData('text/plain', card.getAttribute('data-lead-id'))));
    board.querySelectorAll('.kanban-col').forEach((col) => {
      col.addEventListener('dragover', (e) => { e.preventDefault(); col.classList.add('drag-over'); });
      col.addEventListener('dragleave', () => col.classList.remove('drag-over'));
      col.addEventListener('drop', (e) => {
        e.preventDefault(); col.classList.remove('drag-over');
        const id = e.dataTransfer.getData('text/plain');
        const lane = col.getAttribute('data-lane');
        if (id && lane) onMoveStatus(id, lane);
      });
    });
  }

  function renderInfraTelemetry(allLeads) {
    const el = document.getElementById('infraTelemetryGrid');
    if (!el) return;
    const S = window.ROYAL_STORE;
    const total = Math.max(1, allLeads.length);
    const metrics = [
      { label: 'HQ Street Address', count: allLeads.filter((l) => !S.isBlank(l.hqAddress) && String(l.hqAddress).trim().length >= 12).length, desc: 'Merkez ofis / şube açık sokak adresi' },
      { label: 'Past Venue (Yaptı)', count: allLeads.filter((l) => !S.isVagueVenue(l.pastVenue)).length, desc: 'Otel / kongre merkezi / fuar salonu net' },
      { label: 'Target Venue (Yapacak)', count: allLeads.filter((l) => !S.isVagueVenue(l.targetVenue)).length, desc: 'Hedef İstanbul otel / fuar alanı teyitli' },
      { label: 'MX Verified Email', count: allLeads.filter((l) => l.emailVerified).length, desc: 'nslookup -type=mx sunucu doğrulaması' },
      { label: 'Direct / Personal Mail', count: allLeads.filter((l) => l.personalEmail).length, desc: 'Doğrudan karar verici e-postası' },
      { label: 'Social Channels', count: allLeads.filter((l) => l.instagram || l.tiktok || l.facebook || l.linkedin).length, desc: 'Instagram / TikTok / FB / LinkedIn' },
      { label: 'PAX & RFP Scale', count: allLeads.filter((l) => !S.isBlank(l.estimatedScale)).length, desc: 'Katılımcı, salon & bütçe bandı hazır' },
      { label: 'Proof Sources (2+)', count: allLeads.filter((l) => S.getSources(l).length >= 2).length, desc: 'En az 2 tıklanabilir HTTP kanıtı' },
      { label: '5Y Annual Veterans (3+ Yrs)', count: allLeads.filter((l) => l.recurrenceTier === '5Y Annual Veteran (3+ Yrs)').length, desc: 'Son 5 yılda düzenli etkinlik yapan yüksek olasılıklı kurumlar' },
      { label: 'Türkiye Proven Activity', count: allLeads.filter((l) => l.turkeyProven !== false).length, desc: 'Türkiye geçmiş etkinliği veya operasyonu kanıtlanmış temiz portföy' }
    ];

    el.innerHTML = metrics.map((m) => {
      const pct = Math.round((m.count / total) * 100);
      return `<div class="infra-card">
        <div class="infra-top">
          <strong>${m.label}</strong>
          <span class="mono" style="font-weight:700;color:var(--emerald);">${m.count} / ${allLeads.length} (%${pct})</span>
        </div>
        <div class="cluster-track" style="margin:6px 0;"><div class="cluster-fill" style="width:${pct}%;background:#047857;"></div></div>
        <span class="cell-sub">${m.desc}</span>
      </div>`;
    }).join('');

    const matrixEl = document.getElementById('stageMatrixGrid');
    if (matrixEl) {
      matrixEl.innerHTML = ['YAPACAK', 'YAPABİLİR', 'YAPTI'].map((stg) => {
        const sub = allLeads.filter((l) => S.normalizeStage(l) === stg);
        const n = Math.max(1, sub.length);
        const hq = sub.filter((l) => !S.isBlank(l.hqAddress) && String(l.hqAddress).trim().length >= 12).length;
        const pv = sub.filter((l) => !S.isVagueVenue(l.pastVenue)).length;
        const tv = sub.filter((l) => !S.isVagueVenue(l.targetVenue)).length;
        const sc = sub.filter((l) => !S.isBlank(l.estimatedScale)).length;
        const sr = sub.filter((l) => S.getSources(l).length >= 2).length;
        const cls = stg === 'YAPACAK' ? 'badge-will' : stg === 'YAPABİLİR' ? 'badge-can' : 'badge-did';
        return `<div class="infra-card">
          <div class="infra-top" style="margin-bottom:8px;">
            <span class="badge ${cls}">${stg}</span>
            <strong class="mono">${sub.length} accounts</strong>
          </div>
          <div class="stage-stat-list">
            <div><span>HQ Address</span><b>${hq}/${sub.length} (%${Math.round(hq * 100 / n)})</b></div>
            <div><span>Past Venue</span><b>${pv}/${sub.length} (%${Math.round(pv * 100 / n)})</b></div>
            <div><span>Target Venue</span><b>${tv}/${sub.length} (%${Math.round(tv * 100 / n)})</b></div>
            <div><span>PAX &amp; Scale</span><b>${sc}/${sub.length} (%${Math.round(sc * 100 / n)})</b></div>
            <div><span>2+ Sources</span><b>${sr}/${sub.length} (%${Math.round(sr * 100 / n)})</b></div>
          </div>
        </div>`;
      }).join('');
    }

    const miceEl = document.getElementById('micePillarMatrixGrid');
    if (miceEl) {
      const ST = window.ROYAL_SETTINGS;
      miceEl.innerHTML = S.MICE_PILLARS.map((p) => {
        const sub = allLeads.filter((l) => l.micePillar === p);
        const will = sub.filter((l) => S.normalizeStage(l) === 'YAPACAK').length;
        const entUsd = sub.reduce((s, x) => s + (Number(x.budgetEstimateUsd) || 35000), 0);
        const entCount = sub.filter((l) => xHasMajorBudget(l)).length;
        const pct = Math.round((sub.length / total) * 100);
        return `<div class="infra-card">
          <div class="infra-top">
            <span class="badge ${S.miceBadgeClass(p)}">${p}</span>
            <span class="mono" style="font-weight:700;color:var(--ink);">${sub.length} (${pct}%)</span>
          </div>
          <div class="cluster-track" style="margin:6px 0;"><div class="cluster-fill" style="width:${pct}%;background:#1D4ED8;"></div></div>
          <span class="cell-sub">${will} YAPACAK · ${entCount} High-Value · ${ST ? ST.formatCurrency(entUsd) : ''}</span>
        </div>`;
      }).join('');
    }
    function xHasMajorBudget(x) { return x.budgetBand === 'enterprise' || x.budgetBand === 'turnkey'; }

    const segMatrixEl = document.getElementById('marketSegmentMatrixGrid');
    if (segMatrixEl && window.ROYAL_SETTINGS) {
      const ST = window.ROYAL_SETTINGS;
      segMatrixEl.innerHTML = ST.MARKET_SEGMENTS.map((segName) => {
        const sub = allLeads.filter((l) => l.segment === segName);
        const val = sub.reduce((s, x) => s + (Number(x.budgetEstimateUsd) || 35000), 0);
        const pct = Math.round((sub.length / total) * 100);
        return `<div class="infra-card">
          <div class="infra-top">
            <span class="badge ${ST.getSegmentBadgeClass(segName)}">${S.esc(segName)}</span>
            <span class="mono" style="font-weight:700;">${sub.length} (${pct}%)</span>
          </div>
          <div class="cluster-track" style="margin:6px 0;"><div class="cluster-fill" style="width:${pct}%;background:#047857;"></div></div>
          <span class="cell-sub">${sub.filter((l) => S.normalizeStage(l) === 'YAPACAK').length} Confirmed · Est. ${ST.formatCurrency(val)}</span>
        </div>`;
      }).join('');
    }

    const gapEl = document.getElementById('dataGapRadarList');
    if (gapEl) {
      const esc = S.esc;
      const incomplete = allLeads
        .map((l) => ({ lead: l, comp: S.getCompleteness(l) }))
        .filter((x) => x.comp.missing.length > 0)
        .sort((a, b) => a.comp.pct - b.comp.pct)
        .slice(0, 12);
      gapEl.innerHTML = incomplete.length
        ? incomplete.map(({ lead, comp }) => `
            <div class="gap-radar-item" onclick="openDrawer('${esc(lead.id)}')">
              <div>
                <strong>${esc(lead.company)}</strong>
                <span class="cell-sub">${esc(lead.micePillar || 'MICE')} · ${esc(S.normalizeStage(lead))} · ${esc(lead.country)}</span>
              </div>
              <div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center;">
                ${comp.missing.map((m) => `<span class="badge badge-warn">${esc(m)}</span>`).join('')}
                <span class="badge badge-slate">%${comp.pct}</span>
              </div>
            </div>`).join('')
        : '<div class="infra-card"><strong>Tüm kayıtlar eksiksiz!</strong></div>';
    }
  }

  return { LANES, renderKanban, renderInfraTelemetry };
})();
