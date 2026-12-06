/* ==========================================================================
   Royal MICE v12 — Workspace Settings, Dynamic Scoring, Multi-Facet & Saved Views
   ========================================================================== */
window.ROYAL_SETTINGS = (() => {
  const CFG_KEY = 'royal_mice_v12_config';
  const VIEWS_KEY = 'royal_mice_v12_saved_views';
  const CURRENCY_RATES = { USD: { sym: '$', rate: 1 }, EUR: { sym: '€', rate: 0.92 }, TRY: { sym: '₺', rate: 35.0 } };

  const DEFAULT_CONFIG = {
    segmentMeta: {
      'P0-ARAP': { label: 'P0 — MENA & Gulf', badge: 'badge-brass', enabled: true },
      'P1-YABANCI': { label: 'P1 — Global Int\'l', badge: 'badge-blue', enabled: true },
      'P2-TR': { label: 'P2 — Türkiye Corp', badge: 'badge-slate', enabled: true }
    },
    stageMeta: {
      'YAPACAK': { label: 'YAPACAK · Confirmed', shortLabel: 'YAPACAK', cls: 'badge-will' },
      'YAPABİLİR': { label: 'YAPABİLİR · Prospect', shortLabel: 'YAPABİLİR', cls: 'badge-can' },
      'YAPTI': { label: 'YAPTI · 5Y Proof', shortLabel: 'YAPTI', cls: 'badge-did' }
    },
    weights: {
      p0Bonus: 14,
      p1Bonus: 8,
      yapacakBonus: 12,
      yapabilirBonus: 7,
      workedHallBonus: 8,
      waBonus: 8,
      directMailBonus: 7,
      mxVerifiedBonus: 5,
      tier1BudgetBonus: 6,
      socialBonusMax: 6
    },
    useDynamicScoring: true,
    currency: 'USD',
    marginPct: 22,
    defaultPitchLang: 'AUTO',
    defaultPageSize: 50,
    showKpis: true,
    showCharts: true,
    hiddenCategories: []
  };

  const DEFAULT_SAVED_VIEWS = [
    {
      id: 'sv-worked-ready',
      name: '★ Worked Halls · WA Ready',
      builtin: true,
      facets: { readiness: { workedOnly: true, waOnly: true } },
      preset: 'planner_rfp'
    },
    {
      id: 'sv-p0-confirmed',
      name: 'MENA P0 · Confirmed YAPACAK',
      builtin: true,
      facets: { segments: ['P0-ARAP'], stages: ['YAPACAK'] },
      preset: 'outreach'
    },
    {
      id: 'sv-tier1-medical',
      name: 'Tier 1 Congresses & Summits',
      builtin: true,
      facets: { budgetBands: ['tier1'], pillars: ['Conferences'] },
      preset: 'planner_rfp'
    },
    {
      id: 'sv-tuyap-booths',
      name: 'TÜYAP & İFM Booth Buyers',
      builtin: true,
      facets: { categories: ['Expo Exhibitors & Brand Stands'], workedMatches: ['TÜYAP Beylikdüzü & Palas', 'Pullman / WOW / İFM Corridor', 'Royal Portfolio Client / Worked Hall'] },
      preset: 'venues_focus'
    },
    {
      id: 'sv-exec-direct',
      name: 'Direct Decision Makers (Mail + WA)',
      builtin: true,
      facets: { readiness: { personalOnly: true, waOnly: true } },
      preset: 'outreach'
    }
  ];

  function deepMerge(base, inc) {
    const out = JSON.parse(JSON.stringify(base));
    if (!inc || typeof inc !== 'object') return out;
    for (const k of Object.keys(inc)) {
      if (inc[k] && typeof inc[k] === 'object' && !Array.isArray(inc[k]) && out[k]) {
        out[k] = deepMerge(out[k], inc[k]);
      } else {
        out[k] = inc[k];
      }
    }
    return out;
  }

  let config = (() => {
    try {
      const raw = localStorage.getItem(CFG_KEY);
      return raw ? deepMerge(DEFAULT_CONFIG, JSON.parse(raw)) : JSON.parse(JSON.stringify(DEFAULT_CONFIG));
    } catch (_) {
      return JSON.parse(JSON.stringify(DEFAULT_CONFIG));
    }
  })();

  function getConfig() { return config; }
  function saveConfig(next) {
    config = deepMerge(config, next);
    localStorage.setItem(CFG_KEY, JSON.stringify(config));
    return config;
  }
  function resetConfig() {
    config = JSON.parse(JSON.stringify(DEFAULT_CONFIG));
    localStorage.setItem(CFG_KEY, JSON.stringify(config));
    return config;
  }

  function getSegmentLabel(seg) { return (config.segmentMeta[seg] && config.segmentMeta[seg].label) || seg; }
  function getStageLabel(stg, full = false) {
    const m = config.stageMeta[stg];
    if (!m) return stg;
    return full ? m.label : m.shortLabel;
  }

  function computeLeadScore(lead) {
    const S = window.ROYAL_STORE;
    const w = config.weights;
    const base = 42;
    const segPts = lead.segment === 'P0-ARAP' ? w.p0Bonus : (lead.segment === 'P1-YABANCI' ? w.p1Bonus : 2);
    const stg = S ? S.normalizeStage(lead) : (lead.eventStage || 'YAPTI');
    const stgPts = stg === 'YAPACAK' ? w.yapacakBonus : (stg === 'YAPABİLİR' ? w.yapabilirBonus : 2);
    const hallPts = lead.isWorkedVenue ? w.workedHallBonus : 0;
    const waLen = S ? S.cleanPhone(lead.whatsapp).length : String(lead.whatsapp || '').replace(/[^\d]/g, '').length;
    const contactPts = (waLen >= 7 ? w.waBonus : 0) + (lead.personalEmail ? w.directMailBonus : (lead.corpEmail ? Math.floor(w.directMailBonus / 2) : 0));
    const trustPts = (lead.emailVerified ? w.mxVerifiedBonus : 0) + (lead.hqAddress && String(lead.hqAddress).length >= 12 ? 3 : 0);
    const budgetPts = lead.budgetBand === 'tier1' ? w.tier1BudgetBonus : (lead.budgetBand === 'tier2' ? Math.round(w.tier1BudgetBonus / 2) : 1);
    const socCount = ['instagram', 'tiktok', 'facebook', 'linkedin', 'youtube', 'xAccount'].filter((k) => Boolean(lead[k])).length;
    const socPts = Math.min(w.socialBonusMax, socCount * 2);

    const total = Math.max(25, Math.min(100, Math.round(base + segPts + stgPts + hallPts + contactPts + trustPts + budgetPts + socPts)));
    lead._baseScore = lead._baseScore ?? lead.score;
    lead.scoreBreakdown = { base, segPts, stgPts, hallPts, contactPts, trustPts, budgetPts, socPts };
    if (config.useDynamicScoring) lead.score = total;
    return lead.score;
  }

  function formatCurrency(usdVal, compact = true) {
    const val = Number(usdVal) || 0;
    const meta = CURRENCY_RATES[config.currency] || CURRENCY_RATES.USD;
    const conv = Math.round(val * meta.rate);
    if (compact) {
      if (conv >= 1000000) return `${meta.sym}${(conv / 1000000).toFixed(2)}M`;
      if (conv >= 1000) return `${meta.sym}${Math.round(conv / 1000)}K`;
    }
    return `${meta.sym}${conv.toLocaleString('en-US')}`;
  }

  // Multi-Facet Filter State
  function createEmptyFacets() {
    return {
      segments: new Set(),
      stages: new Set(),
      statuses: new Set(),
      pillars: new Set(),
      categories: new Set(),
      budgetBands: new Set(),
      paxBands: new Set(),
      leadTimeBands: new Set(),
      workedMatches: new Set(),
      subSegment: 'ALL',
      readiness: {
        workedOnly: false,
        waOnly: false,
        mxOnly: false,
        personalOnly: false,
        hqOnly: false,
        src2Only: false,
        socialOnly: false
      }
    };
  }

  let facets = createEmptyFacets();
  function getFacets() { return facets; }
  function resetFacets() { facets = createEmptyFacets(); return facets; }

  function toggleFacetValue(group, val) {
    if (!facets[group]) return;
    if (facets[group] instanceof Set) {
      if (facets[group].has(val)) facets[group].delete(val);
      else facets[group].add(val);
    }
  }

  function setReadinessFlag(flag, checked) {
    if (flag in facets.readiness) facets.readiness[flag] = Boolean(checked);
  }

  function applyFacetPreset(presetObj) {
    facets = createEmptyFacets();
    if (!presetObj) return;
    ['segments', 'stages', 'statuses', 'pillars', 'categories', 'budgetBands', 'paxBands', 'leadTimeBands', 'workedMatches'].forEach((k) => {
      if (Array.isArray(presetObj[k])) presetObj[k].forEach((v) => facets[k].add(v));
    });
    if (presetObj.subSegment) facets.subSegment = presetObj.subSegment;
    if (presetObj.readiness) Object.assign(facets.readiness, presetObj.readiness);
  }

  function serializeFacets() {
    const out = { readiness: { ...facets.readiness } };
    ['segments', 'stages', 'statuses', 'pillars', 'categories', 'budgetBands', 'paxBands', 'leadTimeBands', 'workedMatches'].forEach((k) => {
      if (facets[k].size) out[k] = Array.from(facets[k]);
    });
    if (facets.subSegment !== 'ALL') out.subSegment = facets.subSegment;
    return out;
  }

  function matchesFacets(l, S) {
    const segEnabled = config.segmentMeta[l.segment]?.enabled;
    if (segEnabled === false) return false;
    if (Array.isArray(config.hiddenCategories) && config.hiddenCategories.includes(l.miceCategory)) return false;

    const stg = S.normalizeStage(l);
    const st = S.normalizeStatus(l.status);
    if (facets.segments.size && !facets.segments.has(l.segment)) return false;
    if (facets.stages.size && !facets.stages.has(stg)) return false;
    if (facets.statuses.size && !facets.statuses.has(st)) return false;
    if (facets.pillars.size && !facets.pillars.has(l.micePillar)) return false;
    if (facets.categories.size && !facets.categories.has(l.miceCategory)) return false;
    if (facets.budgetBands.size && !facets.budgetBands.has(l.budgetBand)) return false;
    if (facets.paxBands.size && !facets.paxBands.has(l.paxBand)) return false;
    if (facets.leadTimeBands.size && !facets.leadTimeBands.has(l.leadTimeBand)) return false;
    if (facets.workedMatches.size && !facets.workedMatches.has(l.workedVenueMatch)) return false;
    if (facets.subSegment !== 'ALL' && l.subSegment !== facets.subSegment) return false;

    const rd = facets.readiness;
    if (rd.workedOnly && !l.isWorkedVenue) return false;
    if (rd.waOnly && S.cleanPhone(l.whatsapp).length < 7) return false;
    if (rd.mxOnly && !l.emailVerified) return false;
    if (rd.personalOnly && !l.personalEmail) return false;
    if (rd.hqOnly && (S.isBlank(l.hqAddress) || String(l.hqAddress).trim().length < 12)) return false;
    if (rd.src2Only && S.getSources(l).length < 2) return false;
    if (rd.socialOnly && !(l.instagram || l.tiktok || l.facebook || l.linkedin)) return false;

    return true;
  }

  function getActiveFacetCount() {
    let n = 0;
    ['segments', 'stages', 'statuses', 'pillars', 'categories', 'budgetBands', 'paxBands', 'leadTimeBands', 'workedMatches'].forEach((k) => {
      n += facets[k].size;
    });
    if (facets.subSegment !== 'ALL') n += 1;
    Object.values(facets.readiness).forEach((v) => { if (v) n += 1; });
    return n;
  }

  function getActiveFacetChips() {
    const chips = [];
    ['segments', 'stages', 'statuses', 'pillars', 'categories', 'budgetBands', 'paxBands', 'leadTimeBands', 'workedMatches'].forEach((k) => {
      facets[k].forEach((val) => chips.push({ group: k, value: val, label: k === 'budgetBands' ? val.toUpperCase() : val }));
    });
    if (facets.subSegment !== 'ALL') chips.push({ group: 'subSegment', value: facets.subSegment, label: facets.subSegment });
    const rdLabels = { workedOnly: '★ Worked Hall', waOnly: 'WhatsApp Ready', mxOnly: 'MX ✓', personalOnly: 'Direct Mail', hqOnly: 'Full HQ Address', src2Only: '2+ Sources', socialOnly: 'Social Active' };
    Object.entries(facets.readiness).forEach(([k, v]) => { if (v) chips.push({ group: 'readiness', value: k, label: rdLabels[k] || k }); });
    return chips;
  }

  function getSavedViews() {
    try {
      const raw = JSON.parse(localStorage.getItem(VIEWS_KEY) || 'null');
      return Array.isArray(raw) && raw.length ? raw : DEFAULT_SAVED_VIEWS;
    } catch (_) {
      return DEFAULT_SAVED_VIEWS;
    }
  }

  function saveCustomView(name, presetColKey) {
    const custom = getSavedViews().filter((v) => v.name !== name);
    custom.push({
      id: 'sv-custom-' + Date.now(),
      name: String(name || 'Saved View').trim().slice(0, 38),
      builtin: false,
      facets: serializeFacets(),
      preset: presetColKey || 'all'
    });
    localStorage.setItem(VIEWS_KEY, JSON.stringify(custom));
    return custom;
  }

  function deleteSavedView(id) {
    const list = getSavedViews().filter((v) => v.id !== id || v.builtin);
    localStorage.setItem(VIEWS_KEY, JSON.stringify(list));
    return list;
  }

  return {
    CURRENCY_RATES,
    getConfig,
    saveConfig,
    resetConfig,
    getSegmentLabel,
    getStageLabel,
    computeLeadScore,
    formatCurrency,
    getFacets,
    resetFacets,
    toggleFacetValue,
    setReadinessFlag,
    applyFacetPreset,
    matchesFacets,
    getActiveFacetCount,
    getActiveFacetChips,
    getSavedViews,
    saveCustomView,
    deleteSavedView
  };
})();
