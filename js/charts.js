/* ==========================================================================
   Royal MICE v18 — Always-Visible Executive Analytics Bento Studio
   6 KPIs + 6 Interactive Cross-Filtering Bento Intelligence Modules
   ========================================================================== */
window.ROYAL_CHARTS = (() => {
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  let activeExplorerTab = 'hotels'; // 'hotels' | 'corridors' | 'countries'

  function renderKPIs(leads, filteredLeads) {
    const S = window.ROYAL_STORE;
    const ST = window.ROYAL_SETTINGS;
    const Q = window.ROYAL_QUERY;
    const pool = filteredLeads || leads;
    const nPool = Math.max(1, pool.length);
    const totalUsd = pool.reduce((sum, x) => sum + (Number(x.budgetEstimateUsd) || 35000), 0);

    if ($('#kpiTotal')) $('#kpiTotal').textContent = leads.length;
    if ($('#kpiPortfolioValue')) {
      $('#kpiPortfolioValue').textContent = ST
        ? `${pool.length} visible · ${ST.formatCurrency(totalUsd)}`
        : `${pool.length} visible`;
    }
    if ($('#kpiWillDo')) {
      const willCnt = leads.filter((l) => S.normalizeStage(l) === 'YAPACAK').length;
      $('#kpiWillDo').textContent = willCnt;
    }
    if ($('#kpiCanDid')) {
      const can = leads.filter((l) => S.normalizeStage(l) === 'YAPABİLİR').length;
      const did = leads.filter((l) => S.normalizeStage(l) === 'YAPTI').length;
      $('#kpiCanDid').textContent = `${can} / ${did}`;
    }
    if ($('#kpiArab')) {
      const arabCnt = leads.filter((l) => (ST ? ST.isMenaOrGcc(l) : (l.geoRegion === 'GCC & Gulf' || l.geoRegion === 'MENA & Levant'))).length;
      $('#kpiArab').textContent = arabCnt;
      const arabSub = $('#kpiArabSub');
      if (arabSub) arabSub.textContent = `%${Math.round((arabCnt * 100) / Math.max(1, leads.length))} of portfolio`;
    }
    if ($('#kpiDirectReach')) {
      const pMails = leads.filter((l) => Boolean(l.personalEmail)).length;
      const wa = leads.filter((l) => S.cleanPhone(l.whatsapp).length >= 7).length;
      $('#kpiDirectReach').textContent = `${pMails} / ${wa}`;
    }
    if ($('#kpiVetScore')) {
      const vets = pool.filter((l) => (l.recurrenceTier || '').includes('5Y') || (Array.isArray(l.activeYears) && l.activeYears.length >= 3)).length;
      const avgScore = pool.length ? Math.round(pool.reduce((s, x) => s + (Number(x.score) || 0), 0) / nPool) : 0;
      $('#kpiVetScore').textContent = `${vets} · ${avgScore}`;
      const sub = $('#kpiVetScoreSub');
      if (sub) sub.textContent = `3Y+ TR Proof · Avg Score`;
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
        else if (kind === 'VETERAN_5Y') Q.addOrMergeRule({ field: 'recurrenceTier', op: 'IN', values: ['5Y Annual Veteran (3+ Yrs)'] });
      });
    });
  }

  function renderTimelineChart(leads, activeTimeBucket, onSelectBucket) {
    const el = $('#timelineChart');
    if (!el) return;
    const S = window.ROYAL_STORE;
    const ST = window.ROYAL_SETTINGS;
    const buckets = [
      { id: '2021-2023', label: '21–23' },
      { id: '2024', label: '2024' },
      { id: '2025', label: '2025' },
      { id: '2026-PAST', label: '26 Geçmiş' },
      { id: '2026-12', label: '26 Ara' },
      { id: '2027', label: '27 Q1–4' },
      { id: 'POTENTIAL', label: 'Aday' }
    ];

    const counts = buckets.map((b) => {
      const sub = leads.filter((l) => S.getTimeBucket(l) === b.id);
      const usd = sub.reduce((s, x) => s + (Number(x.budgetEstimateUsd) || 35000), 0);
      return {
        ...b,
        total: sub.length,
        usd,
        will: sub.filter((x) => S.normalizeStage(x) === 'YAPACAK').length,
        can: sub.filter((x) => S.normalizeStage(x) === 'YAPABİLİR').length,
        did: sub.filter((x) => S.normalizeStage(x) === 'YAPTI').length
      };
    });

    const maxVal = Math.max(1, ...counts.map((c) => c.total));
    const maxUsd = Math.max(1, ...counts.map((c) => c.usd));
    const w = 490, h = 132, slotW = w / counts.length, chartBottom = 104, maxBarH = 74;

    const trendPts = counts.map((c, i) => {
      const cx = (i * slotW + slotW / 2).toFixed(1);
      const cy = (chartBottom - (c.usd / maxUsd) * (maxBarH * 0.92)).toFixed(1);
      return `${cx},${cy}`;
    }).join(' ');

    const barsSvg = counts.map((c, i) => {
      const x = i * slotW + 6, bw = slotW - 12;
      const totalH = (c.total / maxVal) * maxBarH;
      const hDid = (c.did / maxVal) * maxBarH, hCan = (c.can / maxVal) * maxBarH, hWill = (c.will / maxVal) * maxBarH;
      let curY = chartBottom;
      const yDid = curY - hDid; curY = yDid;
      const yCan = curY - hCan; curY = yCan;
      const yWill = curY - hWill;
      const usdFmt = ST ? ST.formatCurrency(c.usd) : `$${Math.round(c.usd / 1000)}K`;
      return `<g class="timeline-bar-group ${activeTimeBucket === c.id ? 'active' : ''}" data-bucket="${c.id}">
        <title>${c.label}: ${c.total} Accounts · Est. ${usdFmt}</title>
        <rect class="bg-slot" x="${x - 3}" y="10" width="${bw + 6}" height="114" rx="7" fill="transparent" />
        ${hDid > 0 ? `<rect x="${x + 6}" y="${yDid}" width="${bw - 12}" height="${hDid}" rx="3" fill="#475569" opacity="0.82" />` : ''}
        ${hCan > 0 ? `<rect x="${x + 6}" y="${yCan}" width="${bw - 12}" height="${hCan}" rx="3" fill="#1D4ED8" opacity="0.88" />` : ''}
        ${hWill > 0 ? `<rect x="${x + 6}" y="${yWill}" width="${bw - 12}" height="${hWill}" rx="3" fill="#047857" />` : ''}
        <text x="${x + bw / 2}" y="${Math.max(18, chartBottom - totalH - 5)}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#0F172A">${c.total}</text>
        <text x="${x + bw / 2}" y="120" text-anchor="middle" font-size="9.5" font-weight="600" fill="#64748B">${c.label}</text>
      </g>`;
    }).join('');

    el.innerHTML = `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="2021-2027 Trajectory">
      <line x1="8" y1="${chartBottom}" x2="${w - 8}" y2="${chartBottom}" stroke="rgba(15,23,42,0.10)" stroke-width="1" />
      ${barsSvg}
      <polyline points="${trendPts}" fill="none" stroke="#9A7414" stroke-width="1.6" stroke-dasharray="3 2" pointer-events="none" opacity="0.75" />
    </svg>
    <div class="chart-legend-row">
      <div class="legend-dots">
        <span><i style="background:#047857"></i>YAPACAK</span>
        <span><i style="background:#1D4ED8"></i>YAPABİLİR</span>
        <span><i style="background:#475569"></i>YAPTI</span>
        <span><i style="background:#9A7414"></i>USD Trend</span>
      </div>
      <span class="mono" style="color:var(--emerald);font-weight:700;">${leads.length} Active</span>
    </div>`;

    if ($('#btnResetTimelineFilter')) $('#btnResetTimelineFilter').hidden = !activeTimeBucket;
    $$('.timeline-bar-group').forEach((g) => g.addEventListener('click', () => onSelectBucket(g.getAttribute('data-bucket'))));
  }

  function renderExplorerCard(leads, activeCluster, onSelectCluster) {
    const el = $('#explorerChart');
    if (!el) return;
    const S = window.ROYAL_STORE;
    const Q = window.ROYAL_QUERY;

    $$('[data-exp-tab]').forEach((b) => {
      b.classList.toggle('active', b.dataset.expTab === activeExplorerTab);
      if (!b._bound) {
        b._bound = true;
        b.addEventListener('click', () => {
          activeExplorerTab = b.dataset.expTab;
          renderExplorerCard(leads, activeCluster, onSelectCluster);
        });
      }
    });

    if ($('#btnResetClusterFilter')) $('#btnResetClusterFilter').hidden = !activeCluster;

    if (activeExplorerTab === 'corridors') {
      const clusters = ['Kongre Vadisi / Şişli / Levent', 'Boğaz & VIP Oteller', 'İFM / Fuar / Ataköy', 'Haliç & Tersane', 'Anadolu Yakası & Diğer'];
      const counts = clusters.map((c) => ({ name: c, count: leads.filter((l) => S.getVenueCluster(l) === c).length }));
      const maxC = Math.max(1, ...counts.map((x) => x.count));
      el.innerHTML = counts.map((c) => `
        <div class="cluster-row ${activeCluster === c.name ? 'active' : ''}" data-cluster="${S.esc(c.name)}">
          <span class="cluster-label" title="${S.esc(c.name)}">${S.esc(c.name)}</span>
          <div class="cluster-track"><div class="cluster-fill" style="width:${(c.count / maxC) * 100}%"></div></div>
          <span class="cluster-count">${c.count}</span>
        </div>`).join('');
      el.querySelectorAll('[data-cluster]').forEach((r) => r.addEventListener('click', () => onSelectCluster(r.dataset.cluster)));
    } else if (activeExplorerTab === 'countries') {
      const cmap = new Map();
      leads.forEach((l) => {
        const k = l.country || 'Other';
        cmap.set(k, (cmap.get(k) || 0) + 1);
      });
      const top = Array.from(cmap.entries()).sort((a, b) => b[1] - a[1]).slice(0, 6);
      const maxCo = Math.max(1, ...top.map((x) => x[1]));
      el.innerHTML = top.map(([name, cnt]) => `
        <div class="cluster-row" data-co-val="${S.esc(name)}" title="Include Country: ${S.esc(name)}">
          <span class="cluster-label">${S.esc(name)}</span>
          <div class="cluster-track"><div class="cluster-fill" style="width:${(cnt / maxCo) * 100}%;background:var(--sapphire);"></div></div>
          <span class="cluster-count">${cnt}</span>
        </div>`).join('');
      el.querySelectorAll('[data-co-val]').forEach((r) => r.addEventListener('click', () => {
        if (Q) Q.addOrMergeRule({ field: 'country', op: 'IN', values: [r.dataset.coVal] });
      }));
    } else {
      if (!window.ROYAL_GRAPH) { el.innerHTML = '<span class="cell-sub">Loading venues...</span>'; return; }
      const venues = window.ROYAL_GRAPH.getVenueOptionsSorted()
        .filter((v) => v.venueId !== 'VNU-IST-CTY' && v.venueFormat !== 'Fairground Mega-Expo (TÜYAP / İFM)' && v.totalCount > 0)
        .slice(0, 6);
      const maxH = Math.max(1, ...venues.map((v) => v.totalCount));
      el.innerHTML = venues.map((v) => {
        const shortName = v.name.split(',')[0].replace(/\s*Hotel\s*&?\s*Conference Center/i, '').replace(/\s*The Bosphorus/i, '').slice(0, 24);
        const wMark = v.worked ? '<b style="color:var(--brass);">★ </b>' : '';
        return `<div class="cluster-row" data-hotel-vid="${S.esc(v.venueId)}" title="Include ${S.esc(v.name)}">
          <span class="cluster-label">${wMark}${S.esc(shortName)}</span>
          <div class="cluster-track"><div class="cluster-fill" style="width:${(v.totalCount / maxH) * 100}%;background:${v.worked ? 'var(--brass)' : '#334155'};"></div></div>
          <span class="cluster-count">${v.totalCount} <small style="color:var(--emerald);">(${v.yapacakCount})</small></span>
        </div>`;
      }).join('');
      el.querySelectorAll('[data-hotel-vid]').forEach((r) => r.addEventListener('click', () => {
        if (Q) Q.addOrMergeRule({ field: 'venueId', op: 'IN', values: [r.dataset.hotelVid] });
      }));
    }
  }

  function renderFormatPriorityChart(leads) {
    const el = $('#formatPriorityChart');
    if (!el) return;
    const Q = window.ROYAL_QUERY;
    const ST = window.ROYAL_SETTINGS;
    const total = Math.max(1, leads.length);
    const totalUsd = Math.max(1, leads.reduce((s, x) => s + (Number(x.budgetEstimateUsd) || 35000), 0));

    const stats = (fn) => {
      const sub = leads.filter(fn);
      const usd = sub.reduce((s, x) => s + (Number(x.budgetEstimateUsd) || 35000), 0);
      return { cnt: sub.length, pct: Math.round((sub.length * 100) / total), usdPct: Math.round((usd * 100) / totalUsd), usdFmt: ST ? ST.formatCurrency(usd) : '' };
    };

    const sArab = stats((l) => l.targetPriority === 'Arab & GCC Priority');
    const sIntl = stats((l) => l.targetPriority === 'International Priority');
    const sHotel = stats((l) => l.venueFormat === '5★ Hotel & Ballroom Events');
    const sExpo = stats((l) => l.venueFormat === '5★ Hotel Boutique Expo & Showcase');
    const sFair = stats((l) => l.isFairgroundMegaExpo);

    el.innerHTML = `
      <div class="prop-bar" title="Budget Share Breakdown">
        <span style="width:${sArab.usdPct}%;background:var(--brass);" title="Arab & GCC (${sArab.usdFmt})"></span>
        <span style="width:${sIntl.usdPct}%;background:var(--sapphire);" title="International (${sIntl.usdFmt})"></span>
        <span style="width:${Math.max(4, 100 - sArab.usdPct - sIntl.usdPct)}%;background:#64748B;" title="Türkiye Enterprise"></span>
      </div>
      <div class="analytics-mix-group">
        <button type="button" class="mix-pill inc" data-mix-f="targetPriority" data-mix-v="Arab & GCC Priority">
          <span>★ Arab/GCC</span><strong>${sArab.cnt} (%${sArab.usdPct} $)</strong>
        </button>
        <button type="button" class="mix-pill inc" data-mix-f="targetPriority" data-mix-v="International Priority">
          <span>Int'l</span><strong>${sIntl.cnt} (%${sIntl.usdPct} $)</strong>
        </button>
        <button type="button" class="mix-pill" data-mix-f="venueFormat" data-mix-v="5★ Hotel & Ballroom Events">
          <span>5★ Ballroom</span><strong>${sHotel.cnt}</strong>
        </button>
        <button type="button" class="mix-pill" data-mix-f="venueFormat" data-mix-v="5★ Hotel Boutique Expo & Showcase">
          <span>Boutique Expo</span><strong>${sExpo.cnt}</strong>
        </button>
        <button type="button" class="mix-pill exc" data-mix-f="venueFormat" data-mix-op="NOT_IN" data-mix-v="Fairground Mega-Expo (TÜYAP / İFM)" title="Click to Exclude TÜYAP / İFM Fairgrounds">
          <span>✕ Excl. TÜYAP</span><strong>${sFair.cnt}</strong>
        </button>
      </div>`;
    el.querySelectorAll('[data-mix-f]').forEach((b) => b.addEventListener('click', () => {
      if (!Q) return;
      Q.addOrMergeRule({ field: b.dataset.mixF, op: b.dataset.mixOp || 'IN', values: [b.dataset.mixV] });
    }));
  }

  function renderProofDepthChart(leads) {
    const el = $('#proofDepthChart');
    if (!el) return;
    const Q = window.ROYAL_QUERY;
    const total = Math.max(1, leads.length);
    const tiers = [
      { label: '4–5Y Veterans (3+ Yrs)', field: 'recurrenceTier', val: '5Y Annual Veteran (3+ Yrs)', color: '#047857', count: leads.filter((l) => l.recurrenceTier === '5Y Annual Veteran (3+ Yrs)').length },
      { label: '2Y+ Repeaters', field: 'recurrenceTier', val: 'Multi-Year Repeat (2+ Yrs)', color: '#1D4ED8', count: leads.filter((l) => l.recurrenceTier === 'Multi-Year Repeat (2+ Yrs)').length },
      { label: 'Worked Royal Halls', field: 'readiness', val: 'worked_hall', color: '#9A7414', count: leads.filter((l) => l.isWorkedVenue).length },
      { label: '2027 Confirmed (YAPACAK)', field: 'eventStage', val: 'YAPACAK', color: '#0F172A', count: leads.filter((l) => (l.eventStage || '').includes('YAPACAK')).length }
    ];
    const maxT = Math.max(1, ...tiers.map((t) => t.count));
    el.innerHTML = tiers.map((t) => `
      <div class="cluster-row" data-pf="${t.field}" data-pv="${t.val}" title="Click to filter ${t.label}">
        <span class="cluster-label">${t.label}</span>
        <div class="cluster-track"><div class="cluster-fill" style="width:${(t.count / maxT) * 100}%;background:${t.color};"></div></div>
        <span class="cluster-count">${t.count} <small>(%${Math.round((t.count * 100) / total)})</small></span>
      </div>`).join('');
    el.querySelectorAll('[data-pf]').forEach((r) => r.addEventListener('click', () => {
      if (Q) Q.addOrMergeRule({ field: r.dataset.pf, op: 'IN', values: [r.dataset.pv] });
    }));
  }

  function renderChannelChart(leads, activeChannel, onSelectChannel) {
    const el = $('#socialChannelChart');
    if (!el) return;
    const S = window.ROYAL_STORE;
    const Q = window.ROYAL_QUERY;
    const missWa = leads.filter((l) => S.cleanPhone(l.whatsapp).length < 7).length;
    const missMail = leads.filter((l) => !l.personalEmail && !l.corpEmail && !l.email).length;

    const channels = [
      { id: 'whatsapp', label: 'WhatsApp', icon: S.SVG_ICONS.wa, count: leads.filter((l) => S.cleanPhone(l.whatsapp).length >= 7).length },
      { id: 'personalEmail', label: 'Direct Mail', icon: S.SVG_ICONS.mail, count: leads.filter((l) => l.personalEmail).length },
      { id: 'instagram', label: 'Instagram', icon: S.SVG_ICONS.ig, count: leads.filter((l) => l.instagram).length },
      { id: 'linkedin', label: 'LinkedIn', icon: S.SVG_ICONS.li, count: leads.filter((l) => l.linkedin).length },
      { id: 'tiktok', label: 'TikTok', icon: S.SVG_ICONS.tt, count: leads.filter((l) => l.tiktok).length },
      { id: 'facebook', label: 'Facebook', icon: S.SVG_ICONS.fb, count: leads.filter((l) => l.facebook).length }
    ];

    el.innerHTML = `
      <div class="channel-grid">
        ${channels.map((ch) => `
          <button class="channel-chip-btn ${activeChannel === ch.id ? 'active' : ''}" data-channel="${ch.id}">
            <span class="channel-left">${ch.icon}<span>${ch.label}</span></span>
            <span class="channel-right">${ch.count}</span>
          </button>`).join('')}
      </div>
      <div class="gap-radar-row">
        <span class="gap-lbl">Gap Radar:</span>
        <button type="button" class="gap-pill" data-gap-val="missing_wa" title="Filter accounts missing WhatsApp for enrichment">No WA: ${missWa}</button>
        <button type="button" class="gap-pill" data-gap-val="missing_mail" title="Filter accounts missing email for enrichment">No Mail: ${missMail}</button>
      </div>`;

    if ($('#btnResetChannelFilter')) $('#btnResetChannelFilter').hidden = !activeChannel;
    el.querySelectorAll('.channel-chip-btn').forEach((btn) => btn.addEventListener('click', () => onSelectChannel(btn.getAttribute('data-channel'))));
    el.querySelectorAll('[data-gap-val]').forEach((btn) => btn.addEventListener('click', () => {
      if (Q) Q.addOrMergeRule({ field: 'readiness', op: 'IN', values: [btn.dataset.gapVal] });
    }));
  }

  function renderUrgencyWindowChart(leads) {
    const el = $('#urgencyWindowChart');
    if (!el) return;
    const Q = window.ROYAL_QUERY;
    const ST = window.ROYAL_SETTINGS;
    const windows = [
      { key: 'Immediate · Q4 2026–Q1 2027', short: 'Immediate Q4\'26–Q1\'27', cls: 'urg-hot' },
      { key: 'Pipeline 2027 · Q2–Q4', short: '2027 Pipeline Q2–Q4', cls: 'urg-warm' },
      { key: 'Strategic Prospect', short: 'Strategic Prospect', cls: 'urg-mid' },
      { key: 'Alumni · Past Proof', short: 'Win-Back Alumni', cls: 'urg-cool' }
    ];
    el.innerHTML = `<div class="urgency-grid">
      ${windows.map((w) => {
        const sub = leads.filter((l) => (l.bookingWindow || 'Pipeline 2027 · Q2–Q4') === w.key);
        const usd = sub.reduce((s, x) => s + (Number(x.budgetEstimateUsd) || 35000), 0);
        return `<button type="button" class="urg-tile ${w.cls}" data-bw="${w.key}" title="Click to filter ${w.key}">
          <span class="urg-title">${w.short}</span>
          <div class="urg-nums"><strong>${sub.length}</strong><span class="mono">${ST ? ST.formatCurrency(usd) : ''}</span></div>
        </button>`;
      }).join('')}
    </div>`;
    el.querySelectorAll('[data-bw]').forEach((b) => b.addEventListener('click', () => {
      if (Q) Q.addOrMergeRule({ field: 'bookingWindow', op: 'IN', values: [b.dataset.bw] });
    }));
  }

  return {
    renderKPIs,
    renderTimelineChart,
    renderExplorerCard,
    renderFormatPriorityChart,
    renderProofDepthChart,
    renderChannelChart,
    renderUrgencyWindowChart
  };
})();
