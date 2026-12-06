/* ==========================================================================
   Royal MICE v16 — Live Relational Graph Indexer & Multi-Dimension Group Engine
   Links Organizations <-> Canonical Venues (Past & Target) <-> Events
   ========================================================================== */
window.ROYAL_GRAPH = (() => {
  let leadsById = new Map();
  let venuesById = new Map();
  let venueStats = new Map();
  let countryCounts = new Map();
  let monthCounts = new Map();
  let pcoCounts = new Map();
  let venuesCatalogRef = [];

  function rebuild(leads, venuesCatalog) {
    leadsById = new Map();
    venuesById = new Map();
    venueStats = new Map();
    countryCounts = new Map();
    monthCounts = new Map();
    pcoCounts = new Map();
    venuesCatalogRef = Array.isArray(venuesCatalog) ? venuesCatalog : venuesCatalogRef;

    const S = window.ROYAL_STORE;
    for (const v of venuesCatalogRef) {
      venuesById.set(v.venueId, v);
      venueStats.set(v.venueId, {
        venueId: v.venueId,
        name: v.name,
        corridor: v.corridor,
        venueFormat: v.venueFormat,
        worked: Boolean(v.worked),
        totalCount: 0,
        targetCount: 0,
        pastCount: 0,
        yapacakCount: 0,
        yaptiCount: 0,
        yapabilirCount: 0,
        arabIntlCount: 0,
        totalUsd: 0
      });
    }

    for (const l of leads || []) {
      leadsById.set(l.id, l);
      const stg = S ? S.normalizeStage(l) : (l.eventStage || 'YAPTI');
      const usd = Number(l.budgetEstimateUsd) || 35000;
      const isPriority = l.targetPriority === 'Arab & GCC Priority' || l.targetPriority === 'International Priority' || l.geoRegion !== 'Türkiye';

      const allVids = new Set([
        ...(Array.isArray(l.venueIds) ? l.venueIds : []),
        ...(Array.isArray(l.targetVenueIds) ? l.targetVenueIds : []),
        ...(Array.isArray(l.pastVenueIds) ? l.pastVenueIds : []),
        l.primaryVenueId || 'VNU-IST-CTY'
      ]);
      const targetSet = new Set(Array.isArray(l.targetVenueIds) && l.targetVenueIds.length ? l.targetVenueIds : [l.primaryVenueId || 'VNU-IST-CTY']);
      const pastSet = new Set(Array.isArray(l.pastVenueIds) ? l.pastVenueIds : []);

      for (const vid of allVids) {
        if (!venueStats.has(vid)) {
          venueStats.set(vid, {
            venueId: vid, name: vid, corridor: l.venueCorridor || 'İstanbul', venueFormat: l.venueFormat || '5★ Hotel & Ballroom Events',
            worked: false, totalCount: 0, targetCount: 0, pastCount: 0, yapacakCount: 0, yaptiCount: 0, yapabilirCount: 0, arabIntlCount: 0, totalUsd: 0
          });
        }
        const st = venueStats.get(vid);
        st.totalCount++;
        if (targetSet.has(vid)) st.targetCount++;
        if (pastSet.has(vid)) st.pastCount++;
        if (stg === 'YAPACAK') st.yapacakCount++;
        else if (stg === 'YAPTI') st.yaptiCount++;
        else st.yapabilirCount++;
        if (isPriority) st.arabIntlCount++;
        st.totalUsd += usd;
      }

      const ctry = l.country || 'Unknown';
      countryCounts.set(ctry, (countryCounts.get(ctry) || 0) + 1);

      const months = Array.isArray(l.eventMonths) && l.eventMonths.length ? l.eventMonths : ['RECURRING'];
      months.forEach((m) => monthCounts.set(m, (monthCounts.get(m) || 0) + 1));

      const pco = l.pcoGroup || 'Independent Brand / Organizers';
      pcoCounts.set(pco, (pcoCounts.get(pco) || 0) + 1);
    }

    // Keep catalog live metrics in sync with local runtime mutations
    for (const v of venuesCatalogRef) {
      const live = venueStats.get(v.venueId);
      if (live) {
        v.liveLeadCount = live.totalCount;
        v.liveTargetCount = live.targetCount;
        v.livePastCount = live.pastCount;
        v.liveYapacakCount = live.yapacakCount;
        v.liveYaptiCount = live.yaptiCount;
        v.liveTotalUsd = live.totalUsd;
      }
    }
  }

  function getLead(id) { return leadsById.get(id); }
  function getVenue(vid) { return venuesById.get(vid); }
  function getVenueStats(vid) { return venueStats.get(vid); }

  function getVenueOptionsSorted() {
    return Array.from(venueStats.values()).sort((a, b) => {
      const aFair = a.venueFormat === 'Fairground Mega-Expo (TÜYAP / İFM)' ? 1 : 0;
      const bFair = b.venueFormat === 'Fairground Mega-Expo (TÜYAP / İFM)' ? 1 : 0;
      if (aFair !== bFair) return aFair - bFair;
      return b.totalCount - a.totalCount;
    });
  }

  function getCountryOptions() {
    return Array.from(countryCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([name, count]) => ({ val: name, label: `${name} (${count})` }));
  }

  function getGroupMeta(lead, groupBy, S) {
    if (groupBy === 'venue') {
      const vid = lead.primaryVenueId || 'VNU-IST-CTY';
      const v = venuesById.get(vid);
      return { key: vid, label: `${vid} · ${v ? v.name : (lead.targetVenue || 'Unassigned Hotel')}`, filterField: 'venueId', filterVal: vid };
    }
    if (groupBy === 'stage') {
      const stg = S ? S.normalizeStage(lead) : (lead.eventStage || 'YAPTI');
      return { key: stg, label: stg, filterField: 'eventStage', filterVal: stg };
    }
    if (groupBy === 'country') {
      const c = lead.country || 'Other';
      return { key: c, label: c, filterField: 'country', filterVal: c };
    }
    if (groupBy === 'segment') {
      const seg = lead.segment || 'Global';
      return { key: seg, label: seg, filterField: 'segment', filterVal: seg };
    }
    if (groupBy === 'month') {
      const m = Array.isArray(lead.eventMonths) && lead.eventMonths.length ? lead.eventMonths[0] : 'RECURRING';
      return { key: m, label: m === 'RECURRING' ? 'Recurring / Year-Round' : `Month · ${m}`, filterField: 'eventMonth', filterVal: m };
    }
    if (groupBy === 'format') {
      const f = lead.venueFormat || '5★ Hotel & Ballroom Events';
      return { key: f, label: f, filterField: 'venueFormat', filterVal: f };
    }
    if (groupBy === 'pco') {
      const p = lead.pcoGroup || 'Independent Brand / Organizers';
      return { key: p, label: p, filterField: 'pcoGroup', filterVal: p };
    }
    if (groupBy === 'status') {
      const st = S ? S.normalizeStatus(lead.status) : (lead.status || 'New Lead');
      return { key: st, label: `Pipeline · ${st}`, filterField: 'status', filterVal: st };
    }
    return { key: 'ALL', label: 'All Accounts', filterField: null, filterVal: null };
  }

  function groupLeads(list, groupBy) {
    if (!groupBy || groupBy === 'none') {
      return [{ key: 'ALL', label: null, leads: list, totalUsd: 0, avgScore: 0, directCount: 0, filterField: null, filterVal: null }];
    }
    const S = window.ROYAL_STORE;
    const map = new Map();
    for (const l of list) {
      const meta = getGroupMeta(l, groupBy, S);
      if (!map.has(meta.key)) {
        map.set(meta.key, {
          key: meta.key,
          label: meta.label,
          filterField: meta.filterField,
          filterVal: meta.filterVal,
          leads: [],
          totalUsd: 0,
          scoreSum: 0,
          directCount: 0,
          yapacakCount: 0,
          yaptiCount: 0
        });
      }
      const g = map.get(meta.key);
      g.leads.push(l);
      g.totalUsd += Number(l.budgetEstimateUsd) || 35000;
      g.scoreSum += Number(l.score) || 0;
      const stg = S ? S.normalizeStage(l) : (l.eventStage || 'YAPTI');
      if (stg === 'YAPACAK') g.yapacakCount++;
      if (stg === 'YAPTI') g.yaptiCount++;
      if (l.personalEmail || (S ? S.cleanPhone(l.whatsapp).length >= 7 : String(l.whatsapp || '').length >= 7)) g.directCount++;
    }
    const arr = Array.from(map.values()).map((g) => ({
      ...g,
      avgScore: Math.round(g.scoreSum / Math.max(1, g.leads.length))
    }));
    arr.sort((a, b) => b.leads.length - a.leads.length);
    return arr;
  }

  return {
    rebuild,
    getLead,
    getVenue,
    getVenueStats,
    getVenueOptionsSorted,
    getCountryOptions,
    groupLeads
  };
})();
