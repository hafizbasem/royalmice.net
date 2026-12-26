/* ==========================================================================
   Royal MICE v20.0 — Visual Analytics Studio 2.0
   6 Sparkline/Ring KPIs · Compact Strip · 8 Interactive Cross-Filter Charts
   ========================================================================== */
window.ROYAL_CHARTS = (() => {
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  let activeExplorerTab = 'hotels';

  function miniRingSvg(pct, color, size = 34) {
    const r = 13, c = 2 * Math.PI * r;
    const clamped = Math.max(0, Math.min(100, Number(pct) || 0));
    const dash = ((clamped / 100) * c).toFixed(1);
    return `<svg class="kpi-mini-svg" width="${size}" height="${size}" viewBox="0 0 34 34" aria-hidden="true">
      <circle cx="17" cy="17" r="${r}" fill="none" stroke="var(--ring-track, rgba(15,23,42,0.09))" stroke-width="3.2" />
      <circle cx="17" cy="17" r="${r}" fill="none" stroke="${color}" stroke-width="3.2" stroke-linecap="round"
        stroke-dasharray="${dash} ${c.toFixed(1)}" transform="rotate(-90 17 17)" />
      <text x="17" y="20.2" text-anchor="middle" font-size="8.2" font-weight="700" fill="var(--ink)">${clamped}%</text>
    </svg>`;
  }

  function miniSparkSvg(values, color) {
    const arr = values.length ? values : [1, 2, 3, 2, 4];
    const maxV = Math.max(1, ...arr);
    const w = 54, h = 24;
    const pts = arr.map((v, i) => `${((i / Math.max(1, arr.length - 1)) * (w - 4) + 2).toFixed(1)},${(h - 3 - (v / maxV) * (h - 7)).toFixed(1)}`).join(' ');
    const area = `2,${h - 2} ${pts} ${w - 2},${h - 2}`;
    return `<svg class="kpi-mini-svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">
      <polygon points="${area}" fill="${color}" opacity="0.14" />
      <polyline points="${pts}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
    </svg>`;
  }

  function renderKPIs(allLeads, filteredLeads, scopeMode = 'filtered') {
    const S = window.ROYAL_STORE;
    const ST = window.ROYAL_SETTINGS;
    const Q = window.ROYAL_QUERY;
    const pool = (scopeMode === 'all' || !filteredLeads) ? allLeads : filteredLeads;
    const vis = filteredLeads || allLeads;
    const nPool = Math.max(1, pool.length);
    const totalUsd = pool.reduce((sum, x) => sum + (Number(x.budgetEstimateUsd) || 35000), 0);

    const willCnt = pool.filter((l) => S.normalizeStage(l) === 'YAPACAK').length;
    const canCnt = pool.filter((l) => S.normalizeStage(l) === 'YAPABİLİR').length;
    const didCnt = pool.filter((l) => S.normalizeStage(l) === 'YAPTI').length;
    const arabCnt = pool.filter((l) => l.targetPriority === 'Arab & GCC Priority').length;
    const pMails = pool.filter((l) => Boolean(l.personalEmail)).length;
    const waCnt = pool.filter((l) => S.cleanPhone(l.whatsapp).length >= 7).length;
    const vets = pool.filter((l) => (l.recurrenceTier || '').includes('5Y') || (Array.isArray(l.activeYears) && l.activeYears.length >= 3)).length;
    const avgScore = pool.length ? Math.round(pool.reduce((s, x) => s + (Number(x.score) || 0), 0) / nPool) : 0;

    if ($('#kpiTotal')) $('#kpiTotal').textContent = vis.length;
    if ($('#kpiPortfolioValue')) {
      $('#kpiPortfolioValue').textContent = `${ST ? ST.formatCurrency(totalUsd) : ''} · ${allLeads.length} toplam`;
    }
    if ($('#kpiWillDo')) $('#kpiWillDo').textContent = willCnt;
    if ($('#kpiCanDid')) $('#kpiCanDid').textContent = `${canCnt} / ${didCnt}`;
    if ($('#kpiArab')) $('#kpiArab').textContent = arabCnt;
    if ($('#kpiArabSub')) $('#kpiArabSub').textContent = `%${Math.round((arabCnt * 100) / nPool)} pay · Arap & Körfez`;
    if ($('#kpiDirectReach')) $('#kpiDirectReach').textContent = `${waCnt} / ${pMails}`;
    if ($('#kpiVetScore')) $('#kpiVetScore').textContent = `${vets} · ${avgScore}`;
    if ($('#kpiVetScoreSub')) $('#kpiVetScoreSub').textContent = `3Y+ TR Kanıt · Ort. Skor`;

    // Mini sparklines & rings
    const yrBins = ['2021-2023', '2024', '2025', '2026-PAST', '2026-12', '2027'].map((b) => pool.filter((l) => S.getTimeBucket(l) === b).length);
    if ($('#kpiSparkTotal')) $('#kpiSparkTotal').innerHTML = miniSparkSvg(yrBins, 'var(--sapphire)');
    if ($('#kpiSparkWill')) $('#kpiSparkWill').innerHTML = miniRingSvg(Math.round((willCnt * 100) / nPool), '#047857');
    if ($('#kpiSparkCanDid')) $('#kpiSparkCanDid').innerHTML = miniRingSvg(Math.round(((canCnt + didCnt) * 100) / nPool), '#1D4ED8');
    if ($('#kpiSparkArab')) $('#kpiSparkArab').innerHTML = miniRingSvg(Math.round((arabCnt * 100) / nPool), '#B45309');
    if ($('#kpiSparkReach')) $('#kpiSparkReach').innerHTML = miniRingSvg(Math.round((waCnt * 100) / nPool), '#059669');
    if ($('#kpiSparkScore')) $('#kpiSparkScore').innerHTML = miniRingSvg(avgScore, '#0F172A');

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

  function renderCompactStrip(pool) {
    const el = $('#analyticsCompactStrip');
    if (!el) return;
    const S = window.ROYAL_STORE;
    const ST = window.ROYAL_SETTINGS;
    const n = Math.max(1, pool.length);
    const will = pool.filter((l) => S.normalizeStage(l) === 'YAPACAK').length;
    const can = pool.filter((l) => S.normalizeStage(l) === 'YAPABİLİR').length;
    const did = pool.filter((l) => S.normalizeStage(l) === 'YAPTI').length;
    const arab = pool.filter((l) => l.targetPriority === 'Arab & GCC Priority').length;
    const intl = pool.filter((l) => l.targetPriority === 'International Priority').length;
    const wa = pool.filter((l) => S.cleanPhone(l.whatsapp).length >= 7).length;
    const usd = pool.reduce((s, x) => s + (Number(x.budgetEstimateUsd) || 35000), 0);
    const avgSc = pool.length ? Math.round(pool.reduce((s, x) => s + (Number(x.score) || 0), 0) / n) : 0;

    el.innerHTML = `
      <div class="cs-seg">
        <span class="cs-lbl">Aşama</span>
        <div class="cs-bar" title="YAPACAK ${will} · YAPABİLİR ${can} · YAPTI ${did}">
          <i style="width:${(will / n) * 100}%;background:#047857;"></i>
          <i style="width:${(can / n) * 100}%;background:#1D4ED8;"></i>
          <i style="width:${(did / n) * 100}%;background:#64748B;"></i>
        </div>
        <strong class="mono">${will} / ${can} / ${did}</strong>
      </div>
      <div class="cs-seg">
        <span class="cs-lbl">Pazar</span>
        <div class="cs-bar" title="Arab & GCC ${arab} · Int'l ${intl} · TR ${pool.length - arab - intl}">
          <i style="width:${(arab / n) * 100}%;background:#B45309;"></i>
          <i style="width:${(intl / n) * 100}%;background:#2563EB;"></i>
          <i style="width:${((pool.length - arab - intl) / n) * 100}%;background:#94A3B8;"></i>
        </div>
        <strong class="mono">★${arab} · ${intl}</strong>
      </div>
      <div class="cs-seg">
        <span class="cs-lbl">WA Hazır</span>
        <div class="cs-bar"><i style="width:${(wa / n) * 100}%;background:#059669;"></i></div>
        <strong class="mono">${wa} (%${Math.round((wa * 100) / n)})</strong>
      </div>
      <div class="cs-seg cs-usd">
        <span class="cs-lbl">Tahmini Hacim</span>
        <strong class="mono" style="color:var(--emerald);">${ST ? ST.formatCurrency(usd) : ''}</strong>
        <span class="cs-score-tag">Ort. Skor ${avgSc}</span>
      </div>`;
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
    const w = 490, h = 138, slotW = w / counts.length, chartBottom = 108, maxBarH = 76;

    const trendPts = counts.map((c, i) => {
      const cx = (i * slotW + slotW / 2).toFixed(1);
      const cy = (chartBottom - (c.usd / maxUsd) * (maxBarH * 0.92)).toFixed(1);
      return [cx, cy];
    });
    const polyPts = trendPts.map((p) => p.join(',')).join(' ');
    const areaPts = `${trendPts[0][0]},${chartBottom} ${polyPts} ${trendPts[trendPts.length - 1][0]},${chartBottom}`;

    const barsSvg = counts.map((c, i) => {
      const x = i * slotW + 7, bw = slotW - 14;
      const totalH = (c.total / maxVal) * maxBarH;
      const hDid = (c.did / maxVal) * maxBarH, hCan = (c.can / maxVal) * maxBarH, hWill = (c.will / maxVal) * maxBarH;
      let curY = chartBottom;
      const yDid = curY - hDid; curY = yDid;
      const yCan = curY - hCan; curY = yCan;
      const yWill = curY - hWill;
      const usdFmt = ST ? ST.formatCurrency(c.usd) : `$${Math.round(c.usd / 1000)}K`;
      return `<g class="timeline-bar-group ${activeTimeBucket === c.id ? 'active' : ''}" data-bucket="${c.id}">
        <title>${c.label}: ${c.total} Kurum · ${usdFmt}</title>
        <rect class="bg-slot" x="${x - 3}" y="10" width="${bw + 6}" height="118" rx="7" fill="transparent" />
        ${hDid > 0 ? `<rect x="${x + 6}" y="${yDid}" width="${bw - 12}" height="${hDid}" rx="3" fill="#64748B" opacity="0.82" />` : ''}
        ${hCan > 0 ? `<rect x="${x + 6}" y="${yCan}" width="${bw - 12}" height="${hCan}" rx="3" fill="#2563EB" opacity="0.88" />` : ''}
        ${hWill > 0 ? `<rect x="${x + 6}" y="${yWill}" width="${bw - 12}" height="${hWill}" rx="3" fill="#059669" />` : ''}
        <text x="${x + bw / 2}" y="${Math.max(18, chartBottom - totalH - 5)}" text-anchor="middle" font-size="10.5" font-weight="700" fill="var(--ink)">${c.total}</text>
        <text x="${x + bw / 2}" y="124" text-anchor="middle" font-size="9.5" font-weight="600" fill="var(--ink-muted)">${c.label}</text>
      </g>`;
    }).join('');

    el.innerHTML = `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="2021-2027 Trajectory">
      <defs>
        <linearGradient id="usdAreaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#D97706" stop-opacity="0.22"/>
          <stop offset="100%" stop-color="#D97706" stop-opacity="0.01"/>
        </linearGradient>
      </defs>
      <line x1="8" y1="${chartBottom}" x2="${w - 8}" y2="${chartBottom}" stroke="var(--hairline-strong)" stroke-width="1" />
      <polygon points="${areaPts}" fill="url(#usdAreaGrad)" pointer-events="none" />
      ${barsSvg}
      <polyline points="${polyPts}" fill="none" stroke="#B45309" stroke-width="1.8" pointer-events="none" opacity="0.85" />
      ${trendPts.map(([cx, cy]) => `<circle cx="${cx}" cy="${cy}" r="2.6" fill="#B45309" stroke="var(--surface-solid)" stroke-width="1" pointer-events="none" />`).join('')}
    </svg>
    <div class="chart-legend-row">
      <div class="legend-dots">
        <span><i style="background:#059669"></i>YAPACAK</span>
        <span><i style="background:#2563EB"></i>YAPABİLİR</span>
        <span><i style="background:#64748B"></i>YAPTI</span>
        <span><i style="background:#B45309"></i>USD Eğrisi</span>
      </div>
      <span class="mono" style="color:var(--emerald);font-weight:700;">${leads.length} Kurum</span>
    </div>`;

    if ($('#btnResetTimelineFilter')) $('#btnResetTimelineFilter').hidden = !activeTimeBucket;
    $$('.timeline-bar-group').forEach((g) => g.addEventListener('click', () => onSelectBucket(g.getAttribute('data-bucket'))));
  }

  function renderMarketDonutChart(leads) {
    const el = $('#marketDonutChart');
    if (!el) return;
    const Q = window.ROYAL_QUERY;
    const ST = window.ROYAL_SETTINGS;
    const total = Math.max(1, leads.length);
    const totalUsd = leads.reduce((s, x) => s + (Number(x.budgetEstimateUsd) || 35000), 0);
    const defs = [
      { key: 'Arab & GCC Priority', short: '★ Arab & GCC', color: '#B45309' },
      { key: 'International Priority', short: 'International', color: '#2563EB' },
      { key: 'Türkiye Enterprise', short: 'Türkiye', color: '#64748B' }
    ].map((d) => {
      const sub = leads.filter((l) => l.targetPriority === d.key);
      const usd = sub.reduce((s, x) => s + (Number(x.budgetEstimateUsd) || 35000), 0);
      return { ...d, cnt: sub.length, pct: Math.round((sub.length * 100) / total), usdFmt: ST ? ST.formatCurrency(usd) : '' };
    });

    const r = 42, circ = 2 * Math.PI * r;
    let acc = 0;
    const segs = defs.map((d) => {
      const len = (d.cnt / total) * circ;
      const offset = -acc;
      acc += len;
      return `<circle class="donut-slice" data-dn-val="${d.key}" cx="56" cy="56" r="${r}" fill="none" stroke="${d.color}" stroke-width="13"
        stroke-dasharray="${len.toFixed(2)} ${circ.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}" transform="rotate(-90 56 56)">
        <title>${d.short}: ${d.cnt} (${d.pct}%) · ${d.usdFmt}</title>
      </circle>`;
    }).join('');

    el.innerHTML = `<div class="donut-layout">
      <svg class="donut-svg" width="112" height="112" viewBox="0 0 112 112" role="img" aria-label="Pazar Payı">
        <circle cx="56" cy="56" r="${r}" fill="none" stroke="var(--ring-track, rgba(15,23,42,0.08))" stroke-width="13" />
        ${segs}
        <text x="56" y="53" text-anchor="middle" font-size="14" font-weight="800" fill="var(--ink)">${leads.length}</text>
        <text x="56" y="66" text-anchor="middle" font-size="8.5" font-weight="700" fill="var(--emerald)">${ST ? ST.formatCurrency(totalUsd) : ''}</text>
      </svg>
      <div class="donut-legend">
        ${defs.map((d) => `<button type="button" class="donut-leg-btn" data-dn-val="${d.key}">
          <span class="dl-left"><i style="background:${d.color};"></i>${d.short}</span>
          <span class="dl-right mono"><strong>${d.cnt}</strong> <small>(%${d.pct})</small></span>
        </button>`).join('')}
      </div>
    </div>`;

    el.querySelectorAll('[data-dn-val]').forEach((node) => node.addEventListener('click', () => {
      if (Q) Q.addOrMergeRule({ field: 'targetPriority', op: 'IN', values: [node.dataset.dnVal] });
    }));
  }

  function renderMiceMatrixChart(leads) {
    const el = $('#miceMatrixChart');
    if (!el) return;
    const S = window.ROYAL_STORE;
    const Q = window.ROYAL_QUERY;
    const ST = window.ROYAL_SETTINGS;
    const palette = {
      'Executive Summits & Business Forums': ['#1D4ED8', 'Zirve & Forum'],
      'Executive Training & Clinic Academies': ['#0F766E', 'Akademi & Eğitim'],
      'Luxury VIP Galas & Brand Launches': ['#B45309', 'Lüks Gala & Lansman'],
      'Incentive Trips & Dealer Reward Programs': ['#059669', 'Bayi & Teşvik'],
      'Trade Exhibitions & Organizers': ['#7C3AED', 'Fuar Organizatörü'],
      'Expo Exhibitors & Brand Stands': ['#EA580C', 'Fuar Standı'],
      'Medical & Scientific Congresses': ['#DC2626', 'Tıp & Bilim Kongresi'],
      'Chambers, Trade Councils & B2B Missions': ['#475569', 'Oda & Ticaret Heyeti']
    };
    const map = new Map();
    leads.forEach((l) => {
      const cat = l.miceCategory || 'Executive Summits & Business Forums';
      const cur = map.get(cat) || { cat, cnt: 0, usd: 0 };
      cur.cnt += 1;
      cur.usd += Number(l.budgetEstimateUsd) || 35000;
      map.set(cat, cur);
    });
    const rows = Array.from(map.values()).sort((a, b) => b.cnt - a.cnt).slice(0, 6);
    const maxC = Math.max(1, ...rows.map((r) => r.cnt));

    el.innerHTML = rows.map((r) => {
      const [clr, short] = palette[r.cat] || ['#334155', r.cat.slice(0, 22)];
      return `<div class="cluster-row" data-mcat="${S.esc(r.cat)}" title="${S.esc(r.cat)} · ${ST ? ST.formatCurrency(r.usd) : ''}">
        <span class="cluster-label"><i class="mcat-dot" style="background:${clr};"></i>${S.esc(short)}</span>
        <div class="cluster-track"><div class="cluster-fill" style="width:${(r.cnt / maxC) * 100}%;background:${clr};"></div></div>
        <span class="cluster-count">${r.cnt} <small style="color:var(--ink-muted);">${ST ? ST.formatCurrency(r.usd) : ''}</small></span>
      </div>`;
    }).join('');
    el.querySelectorAll('[data-mcat]').forEach((row) => row.addEventListener('click', () => {
      if (Q) Q.addOrMergeRule({ field: 'miceCategory', op: 'IN', values: [row.dataset.mcat] });
    }));
  }

  function renderStageFunnelChart(leads) {
    const el = $('#stageFunnelChart');
    if (!el) return;
    const S = window.ROYAL_STORE;
    const Q = window.ROYAL_QUERY;
    const ST = window.ROYAL_SETTINGS;
    const total = Math.max(1, leads.length);
    const steps = [
      { key: 'YAPACAK', label: 'YAPACAK (Takvimli 26–27)', color: '#059669' },
      { key: 'YAPABİLİR', label: 'YAPABİLİR (Sıcak Aday)', color: '#2563EB' },
      { key: 'YAPTI', label: 'YAPTI (Geçmiş TR Kanıt)', color: '#64748B' }
    ].map((st) => {
      const sub = leads.filter((l) => S.normalizeStage(l) === st.key);
      const usd = sub.reduce((s, x) => s + (Number(x.budgetEstimateUsd) || 35000), 0);
      return { ...st, cnt: sub.length, pct: Math.round((sub.length * 100) / total), usdFmt: ST ? ST.formatCurrency(usd) : '' };
    });
    const contacted = leads.filter((l) => !['New Lead', 'Verified', 'Archived'].includes(S.normalizeStatus(l.status))).length;

    el.innerHTML = `<div class="funnel-stack">
      ${steps.map((s) => `<button type="button" class="funnel-row" data-fstg="${s.key}">
        <div class="funnel-meta"><strong>${s.label}</strong><span class="mono">${s.cnt} (%${s.pct}) · ${s.usdFmt}</span></div>
        <div class="funnel-bar-bg"><div class="funnel-bar-fill" style="width:${Math.max(6, s.pct)}%;background:${s.color};"></div></div>
      </button>`).join('')}
      <div class="funnel-foot">
        <span>Aktif Temas / Teklif Sürecinde: <strong>${contacted}</strong> kurum</span>
        <span class="mono">%${Math.round((contacted * 100) / total)}</span>
      </div>
    </div>`;
    el.querySelectorAll('[data-fstg]').forEach((b) => b.addEventListener('click', () => {
      if (Q) Q.addOrMergeRule({ field: 'eventStage', op: 'IN', values: [b.dataset.fstg] });
    }));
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
          window.ROYAL_STATE?.emit('query:changed');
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
      leads.forEach((l) => { const k = l.country || 'Other'; cmap.set(k, (cmap.get(k) || 0) + 1); });
      const top = Array.from(cmap.entries()).sort((a, b) => b[1] - a[1]).slice(0, 6);
      const maxCo = Math.max(1, ...top.map((x) => x[1]));
      el.innerHTML = top.map(([name, cnt]) => `
        <div class="cluster-row" data-co-val="${S.esc(name)}" title="Ülke Filtrele: ${S.esc(name)}">
          <span class="cluster-label">${S.esc(name)}</span>
          <div class="cluster-track"><div class="cluster-fill" style="width:${(cnt / maxCo) * 100}%;background:var(--sapphire);"></div></div>
          <span class="cluster-count">${cnt}</span>
        </div>`).join('');
      el.querySelectorAll('[data-co-val]').forEach((r) => r.addEventListener('click', () => {
        if (Q) Q.addOrMergeRule({ field: 'country', op: 'IN', values: [r.dataset.coVal] });
      }));
    } else {
      const vmap = new Map();
      leads.forEach((l) => {
        const vid = l.primaryVenueId;
        if (!vid || vid === 'VNU-IST-CTY') return;
        const vObj = window.ROYAL_GRAPH?.getVenue(vid);
        if (!vObj || vObj.venueFormat === 'Fairground Mega-Expo (TÜYAP / İFM)') return;
        const cur = vmap.get(vid) || { venueId: vid, name: vObj.name, worked: vObj.worked, cnt: 0, will: 0 };
        cur.cnt += 1;
        if (S.normalizeStage(l) === 'YAPACAK') cur.will += 1;
        vmap.set(vid, cur);
      });
      const venues = Array.from(vmap.values()).sort((a, b) => b.cnt - a.cnt).slice(0, 6);
      const maxH = Math.max(1, ...venues.map((v) => v.cnt));
      el.innerHTML = venues.map((v) => {
        const shortName = v.name.split(',')[0].replace(/\s*Hotel\s*&?\s*Conference Center/i, '').replace(/\s*The Bosphorus/i, '').slice(0, 24);
        const wMark = v.worked ? '<b style="color:var(--brass);">★ </b>' : '';
        return `<div class="cluster-row" data-hotel-vid="${S.esc(v.venueId)}" title="Otel Filtrele: ${S.esc(v.name)}">
          <span class="cluster-label">${wMark}${S.esc(shortName)}</span>
          <div class="cluster-track"><div class="cluster-fill" style="width:${(v.cnt / maxH) * 100}%;background:${v.worked ? 'var(--brass)' : '#334155'};"></div></div>
          <span class="cluster-count">${v.cnt} <small style="color:var(--emerald);">(${v.will})</small></span>
        </div>`;
      }).join('') || '<span class="cell-sub">Bu filtrede eşleşen 5★ otel yok</span>';
      el.querySelectorAll('[data-hotel-vid]').forEach((r) => r.addEventListener('click', () => {
        if (Q) Q.addOrMergeRule({ field: 'venueId', op: 'IN', values: [r.dataset.hotelVid] });
      }));
    }
  }

  function renderMonthlyHeatmapChart(leads) {
    const el = $('#monthlyHeatmapChart');
    if (!el) return;
    const Q = window.ROYAL_QUERY;
    const months = [
      ['01', 'Oca'], ['02', 'Şub'], ['03', 'Mar'], ['04', 'Nis'],
      ['05', 'May'], ['06', 'Haz'], ['07', 'Tem'], ['08', 'Ağu'],
      ['09', 'Eyl'], ['10', 'Eki'], ['11', 'Kas'], ['12', 'Ara']
    ];
    const data = months.map(([mm, lbl]) => {
      const vals = new Set();
      let cnt = 0;
      leads.forEach((l) => {
        const em = Array.isArray(l.eventMonths) ? l.eventMonths : [];
        const hits = em.filter((x) => String(x).endsWith('-' + mm));
        if (hits.length) { cnt += 1; hits.forEach((h) => vals.add(h)); }
      });
      return { mm, lbl, cnt, ymValues: Array.from(vals) };
    });
    const maxM = Math.max(1, ...data.map((d) => d.cnt));

    el.innerHTML = `<div class="heatmap-12">
      ${data.map((d) => {
        const ratio = d.cnt / maxM;
        const lvl = d.cnt === 0 ? 0 : (ratio > 0.72 ? 4 : (ratio > 0.45 ? 3 : (ratio > 0.2 ? 2 : 1)));
        return `<button type="button" class="hm-cell hm-l${lvl}" data-hm-vals="${d.ymValues.join(',')}" title="${d.lbl}: ${d.cnt} etkinlik (filtrelemek için tıkla)" ${d.cnt ? '' : 'disabled'}>
          <span class="hm-lbl">${d.lbl}</span>
          <strong class="hm-val">${d.cnt}</strong>
        </button>`;
      }).join('')}
    </div>`;
    el.querySelectorAll('[data-hm-vals]').forEach((b) => b.addEventListener('click', () => {
      const vals = (b.dataset.hmVals || '').split(',').filter(Boolean);
      if (Q && vals.length) Q.addOrMergeRule({ field: 'eventMonth', op: 'IN', values: vals });
    }));
  }

  function renderScoreHistogramChart(leads) {
    const el = $('#scoreHistogramChart');
    if (!el) return;
    const Q = window.ROYAL_QUERY;
    const total = Math.max(1, leads.length);
    const bins = [
      { label: '<75', min: 0, max: 74, filterMin: 0, color: '#94A3B8' },
      { label: '75–84', min: 75, max: 84, filterMin: 75, color: '#3B82F6' },
      { label: '85–94', min: 85, max: 94, filterMin: 85, color: '#059669' },
      { label: '95–100', min: 95, max: 100, filterMin: 95, color: '#B45309' }
    ].map((b) => {
      const cnt = leads.filter((l) => { const sc = Number(l.score) || 0; return sc >= b.min && sc <= b.max; }).length;
      return { ...b, cnt, pct: Math.round((cnt * 100) / total) };
    });
    const maxB = Math.max(1, ...bins.map((b) => b.cnt));

    el.innerHTML = `<div class="hist-grid">
      ${bins.map((b) => `<button type="button" class="hist-col" data-hist-min="${b.filterMin}" title="${b.label} skor bandı: ${b.cnt} kurum (%${b.pct})">
        <span class="hist-num mono">${b.cnt}</span>
        <div class="hist-track"><div class="hist-bar" style="height:${Math.max(6, (b.cnt / maxB) * 100)}%;background:${b.color};"></div></div>
        <span class="hist-lbl">${b.label}</span>
        <span class="hist-pct">%${b.pct}</span>
      </button>`).join('')}
    </div>`;
    el.querySelectorAll('[data-hist-min]').forEach((b) => b.addEventListener('click', () => {
      const m = Number(b.dataset.histMin || 0);
      if (Q && m > 0) Q.addOrMergeRule({ field: 'score', op: 'GTE', values: [m] });
    }));
  }

  function renderChannelChart(leads, activeChannel, onSelectChannel) {
    const el = $('#socialChannelChart');
    if (!el) return;
    const S = window.ROYAL_STORE;
    const Q = window.ROYAL_QUERY;
    const total = Math.max(1, leads.length);
    const waCnt = leads.filter((l) => S.cleanPhone(l.whatsapp).length >= 7).length;
    const mxCnt = leads.filter((l) => l.emailVerified).length;
    const socCnt = leads.filter((l) => l.instagram || l.linkedin || l.facebook || l.tiktok || l.youtube).length;
    const missWa = leads.length - waCnt;
    const missMail = leads.filter((l) => !l.personalEmail && !l.corpEmail && !l.email).length;

    const waPct = Math.round((waCnt * 100) / total);
    const mxPct = Math.round((mxCnt * 100) / total);
    const socPct = Math.round((socCnt * 100) / total);
    const scoreAvg = Math.round((waPct + mxPct + socPct) / 3);
    const arcLen = Math.PI * 34;
    const arcDash = ((scoreAvg / 100) * arcLen).toFixed(1);

    const channels = [
      { id: 'whatsapp', label: 'WhatsApp', icon: S.SVG_ICONS.wa, count: waCnt },
      { id: 'personalEmail', label: 'Direct Mail', icon: S.SVG_ICONS.mail, count: leads.filter((l) => l.personalEmail).length },
      { id: 'instagram', label: 'Instagram', icon: S.SVG_ICONS.ig, count: leads.filter((l) => l.instagram).length },
      { id: 'linkedin', label: 'LinkedIn', icon: S.SVG_ICONS.li, count: leads.filter((l) => l.linkedin).length }
    ];

    el.innerHTML = `
      <div class="gauge-top-row">
        <svg class="semi-gauge" width="84" height="48" viewBox="0 0 84 48" aria-label="Erişim Skoru">
          <path d="M 8 42 A 34 34 0 0 1 76 42" fill="none" stroke="var(--ring-track, rgba(15,23,42,0.09))" stroke-width="7" stroke-linecap="round"/>
          <path d="M 8 42 A 34 34 0 0 1 76 42" fill="none" stroke="#059669" stroke-width="7" stroke-linecap="round" stroke-dasharray="${arcDash} ${arcLen.toFixed(1)}"/>
          <text x="42" y="38" text-anchor="middle" font-size="13" font-weight="800" fill="var(--ink)">%${scoreAvg}</text>
        </svg>
        <div class="gauge-metrics">
          <span>WA <strong>%${waPct}</strong></span>
          <span>MX Mail <strong>%${mxPct}</strong></span>
          <span>Sosyal <strong>%${socPct}</strong></span>
        </div>
      </div>
      <div class="channel-grid">
        ${channels.map((ch) => `
          <button class="channel-chip-btn ${activeChannel === ch.id ? 'active' : ''}" data-channel="${ch.id}">
            <span class="channel-left">${ch.icon}<span>${ch.label}</span></span>
            <span class="channel-right">${ch.count}</span>
          </button>`).join('')}
      </div>
      <div class="gap-radar-row">
        <span class="gap-lbl">Eksik Radarı:</span>
        <button type="button" class="gap-pill" data-gap-val="missing_wa">WA Yok: ${missWa}</button>
        <button type="button" class="gap-pill" data-gap-val="missing_mail">Mail Yok: ${missMail}</button>
      </div>`;

    if ($('#btnResetChannelFilter')) $('#btnResetChannelFilter').hidden = !activeChannel;
    el.querySelectorAll('.channel-chip-btn').forEach((btn) => btn.addEventListener('click', () => onSelectChannel(btn.getAttribute('data-channel'))));
    el.querySelectorAll('[data-gap-val]').forEach((btn) => btn.addEventListener('click', () => {
      if (Q) Q.addOrMergeRule({ field: 'readiness', op: 'IN', values: [btn.dataset.gapVal] });
    }));
  }

  // Legacy wrappers preserved for backwards compatibility
  function renderFormatPriorityChart(leads) { renderMarketDonutChart(leads); }
  function renderProofDepthChart(leads) { renderStageFunnelChart(leads); }
  function renderUrgencyWindowChart(leads) { renderMonthlyHeatmapChart(leads); }

  return {
    renderKPIs,
    renderCompactStrip,
    renderTimelineChart,
    renderMarketDonutChart,
    renderMiceMatrixChart,
    renderStageFunnelChart,
    renderExplorerCard,
    renderMonthlyHeatmapChart,
    renderScoreHistogramChart,
    renderChannelChart,
    renderFormatPriorityChart,
    renderProofDepthChart,
    renderUrgencyWindowChart
  };
})();
