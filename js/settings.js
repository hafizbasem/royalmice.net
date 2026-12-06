/* ==========================================================================
   Royal MICE v13 — Executive Segmentation, Multi-Facet Engine & Config Studio
   ========================================================================== */
window.ROYAL_SETTINGS = (() => {
  const CFG_KEY = 'royal_mice_v16_config';
  const VIEWS_KEY = 'royal_mice_v16_saved_views';
  const LAYOUT_KEY = 'royal_mice_v16_layouts';
  const CURRENCY_RATES = { USD: { sym: '$', rate: 1 }, EUR: { sym: '€', rate: 0.92 }, TRY: { sym: '₺', rate: 35.0 } };

  const DEFAULT_LAYOUTS = [
    {
      id: 'ly-arab-desk',
      name: '★ Arab & GCC Calling Desk',
      builtin: true,
      visibleCols: ['select', 'num', 'eventStage', 'company', 'entityIds', 'venueFormat', 'score', 'country', 'targetVenue', 'eventDate', 'contactName', 'personalEmail', 'whatsapp', 'status', 'followUpDate', 'hook'],
      columnOrder: ['select', 'num', 'eventStage', 'company', 'entityIds', 'venueFormat', 'score', 'country', 'targetVenue', 'eventDate', 'contactName', 'personalEmail', 'whatsapp', 'status', 'followUpDate', 'hook'],
      pinnedCols: ['select', 'num', 'eventStage', 'company'],
      pageSize: 25,
      viewMode: 'table',
      density: 'compact'
    },
    {
      id: 'ly-split-exec',
      name: 'Executive Split Command',
      builtin: true,
      visibleCols: ['select', 'num', 'eventStage', 'company', 'entityIds', 'score', 'status'],
      columnOrder: [],
      pinnedCols: ['select', 'num', 'eventStage', 'company'],
      pageSize: 25,
      viewMode: 'split',
      density: 'standard'
    },
    {
      id: 'ly-hotel-sourcing',
      name: '5★ Hotel & Card Sourcing',
      builtin: true,
      visibleCols: ['select', 'num', 'eventStage', 'company', 'entityIds', 'venueFormat', 'paxSetup', 'hqAddress', 'pastVenue', 'targetVenue', 'eventDate', 'productionNeed', 'sources', 'status'],
      columnOrder: [],
      pinnedCols: ['select', 'num', 'eventStage', 'company'],
      pageSize: 50,
      viewMode: 'cards',
      density: 'standard'
    }
  ];

  const TARGET_PRIORITIES = [
    'Arab & GCC Priority',
    'International Priority',
    'Türkiye Enterprise'
  ];

  const VENUE_FORMATS = [
    '5★ Hotel & Ballroom Events',
    '5★ Hotel Boutique Expo & Showcase',
    'Fairground Mega-Expo (TÜYAP / İFM)'
  ];

  const MARKET_SEGMENTS = [
    'GCC & Gulf Markets',
    'MENA & Levant',
    'Europe & UK',
    'Global & APAC',
    'Türkiye Enterprise',
    'Medical & Life Sciences',
    'Luxury & Real Estate VIP',
    'Diplomatic & Humanitarian'
  ];

  const GEO_REGIONS = ['GCC & Gulf', 'MENA & Levant', 'Europe & UK', 'Americas & APAC', 'Türkiye'];
  const BUYER_PERSONAS = ['C-Suite & Founders', 'Congress Secretariat (PCO)', 'Marketing & Export Head', 'Chambers & Boards', 'Corporate Events Desk'];
  const SERVICE_DEMANDS = ['LED Stage & Full AV', 'Simultaneous Interpretation', 'Custom Expo Booth', '5★ Room Block & DMC', 'Turnkey Gala & Lighting'];
  const BOOKING_WINDOWS = ['Immediate · Q4 2026–Q1 2027', 'Pipeline 2027 · Q2–Q4', 'Strategic Prospect', 'Alumni · Past Proof'];
  const VENUE_CORRIDORS = [
    'Basın Ekspres & Airport Corridor',
    'Beylikdüzü · TÜYAP Fair Complex',
    'Congress Valley · Bomonti & ICC',
    'Levent & Maslak Business Hub',
    'Bosphorus, Taksim & Anatolia',
    'Golden Horn & Waterfront'
  ];

  const DEFAULT_CONFIG = {
    segmentMeta: {
      'GCC & Gulf Markets': { label: 'GCC & Gulf Markets', badge: 'badge-brass', enabled: true },
      'MENA & Levant': { label: 'MENA & Levant', badge: 'badge-brass', enabled: true },
      'Luxury & Real Estate VIP': { label: 'Luxury & Real Estate VIP', badge: 'badge-brass', enabled: true },
      'Diplomatic & Humanitarian': { label: 'Diplomatic & Humanitarian', badge: 'badge-blue', enabled: true },
      'Medical & Life Sciences': { label: 'Medical & Life Sciences', badge: 'badge-blue', enabled: true },
      'Europe & UK': { label: 'Europe & UK', badge: 'badge-blue', enabled: true },
      'Global & APAC': { label: 'Global & APAC', badge: 'badge-slate', enabled: true },
      'Türkiye Enterprise': { label: 'Türkiye Enterprise', badge: 'badge-slate', enabled: true }
    },
    stageMeta: {
      'YAPACAK': { label: 'YAPACAK · Confirmed Schedule', shortLabel: 'YAPACAK', cls: 'badge-will' },
      'YAPABİLİR': { label: 'YAPABİLİR · High-Fit Prospect', shortLabel: 'YAPABİLİR', cls: 'badge-can' },
      'YAPTI': { label: 'YAPTI · Past Venue Proof', shortLabel: 'YAPTI', cls: 'badge-did' }
    },
    weights: {
      gccMenaBonus: 20,
      intGeoBonus: 14,
      trBaseBonus: 2,
      yapacakBonus: 12,
      yapabilirBonus: 7,
      workedHallBonus: 8,
      waBonus: 8,
      directMailBonus: 7,
      mxVerifiedBonus: 5,
      enterpriseBudgetBonus: 6,
      hotelEventBonus: 14,
      fairgroundPenalty: 20,
      socialBonusMax: 6
    },
    useDynamicScoring: true,
    currency: 'USD',
    marginPct: 22,
    defaultPitchLang: 'AUTO',
    defaultPageSize: 25,
    gridViewMode: 'table',
    columnOrder: [],
    pinnedCols: ['select', 'num', 'eventStage', 'company'],
    colWidths: {},
    analyticsExpanded: false,
    showKpis: true,
    showCharts: true,
    hiddenCategories: []
  };

  const DEFAULT_SAVED_VIEWS = [
    {
      id: 'sv-arab-intl-hotel',
      name: "★ Arab & Int'l · 5★ Hotel Core",
      builtin: true,
      facets: { targetPriorities: ['Arab & GCC Priority', 'International Priority'], readiness: { hotelCoreOnly: true } },
      preset: 'planner_rfp'
    },
    {
      id: 'sv-hotel-core-only',
      name: '★ 5★ Hotel Core Fit (No TÜYAP/İFM)',
      builtin: true,
      facets: { readiness: { hotelCoreOnly: true } },
      preset: 'planner_rfp'
    },
    {
      id: 'sv-hotel-boutique-expo',
      name: '5★ Hotel Boutique & Multi-Brand Expos',
      builtin: true,
      facets: { venueFormats: ['5★ Hotel Boutique Expo & Showcase'] },
      preset: 'planner_rfp'
    },
    {
      id: 'sv-worked-ready',
      name: '★ Worked Venues · Direct WA Ready',
      builtin: true,
      facets: { readiness: { workedOnly: true, waOnly: true, hotelCoreOnly: true } },
      preset: 'planner_rfp'
    },
    {
      id: 'sv-gcc-confirmed',
      name: 'GCC & Gulf · 5★ Hotel Confirmed',
      builtin: true,
      facets: { segments: ['GCC & Gulf Markets', 'Luxury & Real Estate VIP'], stages: ['YAPACAK'], readiness: { hotelCoreOnly: true } },
      preset: 'outreach'
    },
    {
      id: 'sv-medical-enterprise',
      name: 'Enterprise Medical Congresses ($100K+)',
      builtin: true,
      facets: { segments: ['Medical & Life Sciences'], budgetBands: ['enterprise'], readiness: { hotelCoreOnly: true } },
      preset: 'planner_rfp'
    },
    {
      id: 'sv-diplomatic-ngo',
      name: 'Diplomatic, UN & Chamber Forums',
      builtin: true,
      facets: { segments: ['Diplomatic & Humanitarian'] },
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
  function getSegmentBadgeClass(seg) { return (config.segmentMeta[seg] && config.segmentMeta[seg].badge) || 'badge-slate'; }
  function isMenaOrGcc(lead) {
    return lead.geoRegion === 'GCC & Gulf' || lead.geoRegion === 'MENA & Levant' || lead.segment === 'GCC & Gulf Markets' || lead.segment === 'MENA & Levant';
  }
  function getStageLabel(stg, full = false) {
    const m = config.stageMeta[stg];
    if (!m) return stg;
    return full ? m.label : m.shortLabel;
  }

  function computeLeadScore(lead) {
    const S = window.ROYAL_STORE;
    const w = config.weights;
    const base = 40;
    const isArab = isMenaOrGcc(lead) || lead.targetPriority === 'Arab & GCC Priority';
    const isIntl = !isArab && (lead.targetPriority === 'International Priority' || (lead.geoRegion && lead.geoRegion !== 'Türkiye'));
    const segPts = isArab ? Number(w.gccMenaBonus ?? 20) : (isIntl ? Number(w.intGeoBonus ?? 14) : Number(w.trBaseBonus ?? 2));
    const stg = S ? S.normalizeStage(lead) : (lead.eventStage || 'YAPTI');
    const stgPts = stg === 'YAPACAK' ? w.yapacakBonus : (stg === 'YAPABİLİR' ? w.yapabilirBonus : 2);
    const hallPts = lead.isWorkedVenue ? w.workedHallBonus : 0;
    const waLen = S ? S.cleanPhone(lead.whatsapp).length : String(lead.whatsapp || '').replace(/[^\d]/g, '').length;
    const contactPts = (waLen >= 7 ? w.waBonus : 0) + (lead.personalEmail ? w.directMailBonus : (lead.corpEmail ? Math.floor(w.directMailBonus / 2) : 0));
    const trustPts = (lead.emailVerified ? w.mxVerifiedBonus : 0) + (lead.hqAddress && String(lead.hqAddress).length >= 12 ? 3 : 0);
    const budgetPts = lead.budgetBand === 'enterprise' ? w.enterpriseBudgetBonus : (lead.budgetBand === 'turnkey' ? Math.round(w.enterpriseBudgetBonus / 2) : 1);
    const socCount = ['instagram', 'tiktok', 'facebook', 'linkedin', 'youtube', 'xAccount'].filter((k) => Boolean(lead[k])).length;
    const socPts = Math.min(w.socialBonusMax, socCount * 2);
    const fmt = lead.venueFormat || (lead.isFairgroundMegaExpo ? 'Fairground Mega-Expo (TÜYAP / İFM)' : '5★ Hotel & Ballroom Events');
    const formatPts = fmt === 'Fairground Mega-Expo (TÜYAP / İFM)'
      ? -(Number(w.fairgroundPenalty) || 0)
      : (Number(w.hotelEventBonus) || 0);

    const total = Math.max(20, Math.min(100, Math.round(base + segPts + stgPts + hallPts + contactPts + trustPts + budgetPts + socPts + formatPts)));
    lead._baseScore = lead._baseScore ?? lead.score;
    lead.scoreBreakdown = { base, segPts, stgPts, hallPts, contactPts, trustPts, budgetPts, socPts, formatPts };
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

  function createEmptyFacets() {
    return {
      segments: new Set(),
      geoRegions: new Set(),
      stages: new Set(),
      statuses: new Set(),
      pillars: new Set(),
      categories: new Set(),
      budgetBands: new Set(),
      paxBands: new Set(),
      buyerPersonas: new Set(),
      serviceDemands: new Set(),
      venueCorridors: new Set(),
      bookingWindows: new Set(),
      venueFormats: new Set(),
      targetPriorities: new Set(),
      venueIds: new Set(),
      eventMonths: new Set(),
      pcoGroups: new Set(),
      workedMatches: new Set(),
      subSegment: 'ALL',
      readiness: {
        arabIntlOnly: false,
        hotelCoreOnly: false,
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
  const SET_KEYS = [
    'segments', 'geoRegions', 'stages', 'statuses', 'pillars', 'categories',
    'budgetBands', 'paxBands', 'buyerPersonas', 'serviceDemands',
    'venueCorridors', 'bookingWindows', 'venueFormats', 'targetPriorities',
    'venueIds', 'eventMonths', 'pcoGroups', 'workedMatches'
  ];

  function getFacets() { return facets; }
  function resetFacets() { facets = createEmptyFacets(); return facets; }

  function toggleFacetValue(group, val) {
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
    SET_KEYS.forEach((k) => {
      if (Array.isArray(presetObj[k])) presetObj[k].forEach((v) => facets[k].add(v));
    });
    if (presetObj.subSegment) facets.subSegment = presetObj.subSegment;
    if (presetObj.readiness) Object.assign(facets.readiness, presetObj.readiness);
  }

  function serializeFacets() {
    const out = { readiness: { ...facets.readiness } };
    SET_KEYS.forEach((k) => { if (facets[k].size) out[k] = Array.from(facets[k]); });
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
    if (facets.geoRegions.size && !facets.geoRegions.has(l.geoRegion)) return false;
    if (facets.stages.size && !facets.stages.has(stg)) return false;
    if (facets.statuses.size && !facets.statuses.has(st)) return false;
    if (facets.pillars.size && !facets.pillars.has(l.micePillar)) return false;
    if (facets.categories.size && !facets.categories.has(l.miceCategory)) return false;
    if (facets.budgetBands.size && !facets.budgetBands.has(l.budgetBand)) return false;
    if (facets.paxBands.size && !facets.paxBands.has(l.paxBand)) return false;
    if (facets.buyerPersonas.size && !facets.buyerPersonas.has(l.buyerPersona)) return false;
    if (facets.serviceDemands.size && !facets.serviceDemands.has(l.serviceDemand)) return false;
    if (facets.venueCorridors.size && !facets.venueCorridors.has(l.venueCorridor)) return false;
    if (facets.bookingWindows.size && !facets.bookingWindows.has(l.bookingWindow)) return false;
    if (facets.venueFormats.size && !facets.venueFormats.has(l.venueFormat || '5★ Hotel & Ballroom Events')) return false;
    if (facets.targetPriorities.size && !facets.targetPriorities.has(l.targetPriority || 'Türkiye Enterprise')) return false;
    if (facets.venueIds.size) {
      const vids = Array.isArray(l.venueIds) && l.venueIds.length ? l.venueIds : [l.primaryVenueId || 'VNU-IST-CTY'];
      if (!vids.some((id) => facets.venueIds.has(id))) return false;
    }
    if (facets.eventMonths.size) {
      const em = Array.isArray(l.eventMonths) && l.eventMonths.length ? l.eventMonths : ['RECURRING'];
      if (!em.some((m) => facets.eventMonths.has(m))) return false;
    }
    if (facets.pcoGroups.size && !facets.pcoGroups.has(l.pcoGroup || 'Independent Brand / Organizers')) return false;
    if (facets.workedMatches.size && !facets.workedMatches.has(l.workedVenueMatch)) return false;
    if (facets.subSegment !== 'ALL' && l.subSegment !== facets.subSegment) return false;

    const rd = facets.readiness;
    if (rd.arabIntlOnly && l.geoRegion === 'Türkiye' && l.targetPriority === 'Türkiye Enterprise') return false;
    if (rd.hotelCoreOnly && (l.isFairgroundMegaExpo || l.venueFormat === 'Fairground Mega-Expo (TÜYAP / İFM)')) return false;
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
    SET_KEYS.forEach((k) => { n += facets[k].size; });
    if (facets.subSegment !== 'ALL') n += 1;
    Object.values(facets.readiness).forEach((v) => { if (v) n += 1; });
    return n;
  }

  function getActiveFacetChips() {
    const chips = [];
    const budgetNames = { enterprise: 'Enterprise ($100K+)', turnkey: 'Full Turnkey ($35K–$100K)', midscale: 'Mid-Scale ($15K–$55K)', boutique: 'Boutique ($8K–$25K)' };
    SET_KEYS.forEach((k) => {
      facets[k].forEach((val) => {
        const lbl = k === 'budgetBands' ? (budgetNames[val] || val) : val;
        chips.push({ group: k, value: val, label: lbl });
      });
    });
    if (facets.subSegment !== 'ALL') chips.push({ group: 'subSegment', value: facets.subSegment, label: facets.subSegment });
    const rdLabels = { arabIntlOnly: "Arab & Int'l Priority", hotelCoreOnly: '★ 5★ Hotel Core Only (No TÜYAP/İFM)', workedOnly: '★ Worked Hall', waOnly: 'WhatsApp Active', mxOnly: 'DNS MX ✓', personalOnly: 'Direct Decision Maker', hqOnly: 'Full HQ Address', src2Only: '2+ Sources', socialOnly: 'Social Active' };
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

  function getLayouts() {
    try {
      const raw = JSON.parse(localStorage.getItem(LAYOUT_KEY) || 'null');
      return Array.isArray(raw) && raw.length ? raw : DEFAULT_LAYOUTS;
    } catch (_) {
      return DEFAULT_LAYOUTS;
    }
  }

  function saveLayout(layoutObj) {
    const custom = getLayouts().filter((x) => x.name !== layoutObj.name);
    custom.push({
      id: 'ly-custom-' + Date.now(),
      name: String(layoutObj.name || 'Custom Layout').trim().slice(0, 34),
      builtin: false,
      visibleCols: layoutObj.visibleCols || [],
      columnOrder: layoutObj.columnOrder || [],
      pinnedCols: layoutObj.pinnedCols || config.pinnedCols || ['select', 'num', 'eventStage', 'company'],
      pageSize: Number(layoutObj.pageSize ?? 25),
      viewMode: layoutObj.viewMode || 'table',
      density: layoutObj.density || 'standard'
    });
    localStorage.setItem(LAYOUT_KEY, JSON.stringify(custom));
    return custom;
  }

  function deleteLayout(id) {
    const list = getLayouts().filter((x) => x.id !== id || x.builtin);
    localStorage.setItem(LAYOUT_KEY, JSON.stringify(list));
    return list;
  }

  return {
    MARKET_SEGMENTS,
    GEO_REGIONS,
    BUYER_PERSONAS,
    SERVICE_DEMANDS,
    BOOKING_WINDOWS,
    VENUE_CORRIDORS,
    VENUE_FORMATS,
    TARGET_PRIORITIES,
    CURRENCY_RATES,
    getConfig,
    saveConfig,
    resetConfig,
    getSegmentLabel,
    getSegmentBadgeClass,
    isMenaOrGcc,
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
    deleteSavedView,
    getLayouts,
    saveLayout,
    deleteLayout
  };
})();
