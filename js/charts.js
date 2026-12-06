/* ==========================================================================
   Royal MICE v7 — Interactive KPI Strip & Infographic Charts
   ========================================================================== */
window.ROYAL_CHARTS = (() => {
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));

  function renderKPIs(leads, filteredLeads) {
    const S = window.ROYAL_STORE;
    const ST = window.ROYAL_SETTINGS;
    const Q = window.ROYAL_QUERY;
    const pool = filteredLeads || leads;
    const totalUsd = pool.reduce((sum, x) => sum + (Number(x.budgetEstimateUsd) || 35000), 0);
    const totalEl = $('#kpiTotal');
    if (totalEl) totalEl.textContent = leads.length;
    const valSub = $('#kpiPortfolioValue');
    if (valSub) {
      valSub.textContent = ST
        ? `${pool.length} visible · ${ST.formatCurrency(totalUsd)}`
        : `${pool.length} visible`;
    }
    const willEl = $('#kpiWillDo');
    if (willEl) willEl.textContent = leads.filter((l) => S.normalizeStage(l) === 'YAPACAK').length;
    const canDidEl = $('#kpiCanDid');
    if (canDidEl) {
      const can = leads.filter((l) => S.normalizeStage(l) === 'YAPABİLİR').length;
      const did = leads.filter((l) => S.normalizeStage(l) === 'YAPTI').length;
      canDidEl.textContent = `${can} / ${did}`;
    }
    const arabEl = $('#kpiArab');
    if (arabEl) arabEl.textContent = leads.filter((l) => (ST ? ST.isMenaOrGcc(l) : (l.geoRegion === 'GCC & Gulf' || l.geoRegion === 'MENA & Levant'))).length;
    const reachEl = $('#kpiDirectReach');
    if (reachEl) {
      const pMails = leads.filter((l) => Boolean(l.personalEmail)).length;
      const wa = leads.filter((l) => S.cleanPhone(l.whatsapp).length >= 7).length;
      reachEl.textContent = `${pMails} / ${wa}`;
    }

    $$('.kpi-card[data-kpi-rule]').forEach((card) => {
      if (card._bound) return;
      card._bound = true;
      card.addEventListener('click', () => {
        if (!Q) return;
        const kind = card.dataset.kpiRule;
        if (kind === 'ALL') Q.reset();
        else if (kind === 'YAPACAK') Q.addOrMergeRule({ field: 'eventStage', op: 'IN', values: ['YAPACAK'] });
        else if (kind === 'YAPTI') Q.addOrMergeRule({ field: 'eventStage', op: 'IN', values: ['YAPTI'] });
        else if (kind === 'GCC_MENA') Q.addOrMergeRule({ field: 'targetPriority', op: 'IN', values: ['Arab & GCC Priority'] });
        else if (kind === 'WA_MAIL') Q.addOrMergeRule({ field: 'readiness', op: 'IN', values: ['has_wa', 'has_personal_mail'] });
      });
    });
  }

  function renderTimelineChart(leads, activeTimeBucket, onSelectBucket) {
    const S = window.ROYAL_STORE;
    const buckets = [
      { id: '2021-2023', label: '21–23' },
      { id: '2024', label: '2024' },
      { id: '2025', label: '2025' },
      { id: '2026-PAST', label: '2026 Geçmiş' },
      { id: '2026-12', label: '2026 Ara' },
      { id: '2027', label: '2027 Q1–4' },
      { id: 'POTENTIAL', label: 'Potansiyel' }
    ];

    const counts = buckets.map((b) => {
      const sub = leads.filter((l) => S.getTimeBucket(l) === b.id);
      return {
        ...b, total: sub.length,
        will: sub.filter((x) => S.normalizeStage(x) === 'YAPACAK').length,
        can: sub.filter((x) => S.normalizeStage(x) === 'YAPABİLİR').length,
        did: sub.filter((x) => S.normalizeStage(x) === 'YAPTI').length
      };
    });

    const maxVal = Math.max(1, ...counts.map((c) => c.total));
    const w = 490, h = 148, slotW = w / counts.length, chartBottom = 114, maxBarH = 82;

    const barsSvg = counts.map((c, i) => {
      const x = i * slotW + 6, bw = slotW - 12;
      const totalH = (c.total / maxVal) * maxBarH;
      const hDid = (c.did / maxVal) * maxBarH, hCan = (c.can / maxVal) * maxBarH, hWill = (c.will / maxVal) * maxBarH;
      let curY = chartBottom;
      const yDid = curY - hDid; curY = yDid;
      const yCan = curY - hCan; curY = yCan;
      const yWill = curY - hWill;
      return `<g class="timeline-bar-group ${activeTimeBucket === c.id ? 'active' : ''}" data-bucket="${c.id}">
        <rect class="bg-slot" x="${x - 3}" y="14" width="${bw + 6}" height="122" rx="8" fill="transparent" />
        ${hDid > 0 ? `<rect x="${x + 6}" y="${yDid}" width="${bw - 12}" height="${hDid}" rx="3" fill="#475569" />` : ''}
        ${hCan > 0 ? `<rect x="${x + 6}" y="${yCan}" width="${bw - 12}" height="${hCan}" rx="3" fill="#1D4ED8" />` : ''}
        ${hWill > 0 ? `<rect x="${x + 6}" y="${yWill}" width="${bw - 12}" height="${hWill}" rx="3" fill="#047857" />` : ''}
        <text x="${x + bw / 2}" y="${Math.max(24, chartBottom - totalH - 6)}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#0F172A">${c.total}</text>
        <text x="${x + bw / 2}" y="131" text-anchor="middle" font-size="9.5" font-weight="600" fill="#64748B">${c.label}</text>
      </g>`;
    }).join('');

    $('#timelineChart').innerHTML = `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="2021-2027 Zaman Çizelgesi">
      <line x1="8" y1="${chartBottom}" x2="${w - 8}" y2="${chartBottom}" stroke="rgba(15,23,42,0.12)" stroke-width="1" />
      ${barsSvg}
    </svg>
    <div style="display:flex;gap:12px;font-size:10.5px;color:var(--ink-secondary);margin-top:2px;">
      <span><i style="display:inline-block;width:8px;height:8px;border-radius:2px;background:#047857;margin-right:4px;"></i>YAPACAK</span>
      <span><i style="display:inline-block;width:8px;height:8px;border-radius:2px;background:#1D4ED8;margin-right:4px;"></i>YAPABİLİR</span>
      <span><i style="display:inline-block;width:8px;height:8px;border-radius:2px;background:#475569;margin-right:4px;"></i>YAPTI</span>
    </div>`;

    $('#btnResetTimelineFilter').hidden = !activeTimeBucket;
    $$('.timeline-bar-group').forEach((g) => g.addEventListener('click', () => onSelectBucket(g.getAttribute('data-bucket'))));
  }

  function renderClusterChart(leads, activeCluster, onSelectCluster) {
    const S = window.ROYAL_STORE;
    const clusters = ['Kongre Vadisi / Şişli / Levent', 'İFM / Fuar / Ataköy', 'Boğaz & VIP Oteller', 'Haliç & Tersane', 'Anadolu Yakası & Diğer'];
    const counts = clusters.map((c) => ({ name: c, count: leads.filter((l) => S.getVenueCluster(l) === c).length }));
    const maxC = Math.max(1, ...counts.map((x) => x.count));
    $('#clusterChart').innerHTML = counts.map((c) => `
      <div class="cluster-row ${activeCluster === c.name ? 'active' : ''}" data-cluster="${S.esc(c.name)}">
        <span class="cluster-label" title="${S.esc(c.name)}">${S.esc(c.name)}</span>
        <div class="cluster-track"><div class="cluster-fill" style="width:${(c.count / maxC) * 100}%"></div></div>
        <span class="cluster-count">${c.count}</span>
      </div>
    `).join('');
    $('#btnResetClusterFilter').hidden = !activeCluster;
    $$('.cluster-row').forEach((row) => row.addEventListener('click', () => onSelectCluster(row.getAttribute('data-cluster'))));
  }

  function renderChannelChart(leads, activeChannel, onSelectChannel) {
    const S = window.ROYAL_STORE;
    const channels = [
      { id: 'instagram', label: 'Instagram', icon: S.SVG_ICONS.ig, count: leads.filter((l) => l.instagram).length },
      { id: 'tiktok', label: 'TikTok', icon: S.SVG_ICONS.tt, count: leads.filter((l) => l.tiktok).length },
      { id: 'facebook', label: 'Facebook', icon: S.SVG_ICONS.fb, count: leads.filter((l) => l.facebook).length },
      { id: 'linkedin', label: 'LinkedIn', icon: S.SVG_ICONS.li, count: leads.filter((l) => l.linkedin).length },
      { id: 'personalEmail', label: 'Bireysel Mail', icon: S.SVG_ICONS.mail, count: leads.filter((l) => l.personalEmail).length },
      { id: 'whatsapp', label: 'WhatsApp', icon: S.SVG_ICONS.wa, count: leads.filter((l) => S.cleanPhone(l.whatsapp).length >= 7).length }
    ];
    $('#socialChannelChart').innerHTML = channels.map((ch) => `
      <button class="channel-chip-btn ${activeChannel === ch.id ? 'active' : ''}" data-channel="${ch.id}">
        <span class="channel-left">${ch.icon}<span>${ch.label}</span></span>
        <span class="channel-right">${ch.count}</span>
      </button>
    `).join('');
    $('#btnResetChannelFilter').hidden = !activeChannel;
    $$('.channel-chip-btn').forEach((btn) => btn.addEventListener('click', () => onSelectChannel(btn.getAttribute('data-channel'))));
  }

  return { renderKPIs, renderTimelineChart, renderClusterChart, renderChannelChart };
})();
