/* ==========================================================================
   Royal MICE v16 — Multi-Group Boolean AST Query Engine (INCLUDE / EXCLUDE)
   Powers Desktop Grid, Split, Calendar, Map, Kanban, Mobile & Shareable URLs
   ========================================================================== */
window.ROYAL_QUERY = (() => {
  const RECIPES_KEY = 'royal_mice_v16_saved_recipes';

  const READINESS_LABELS = {
    arab_intl: "★ Arab & Int'l Priority",
    hotel_core: '★ 5★ Hotel Core (No Fairgrounds)',
    worked_hall: '★ Worked Royal Venues',
    has_wa: 'WhatsApp Direct Active',
    has_personal_mail: 'Direct Decision-Maker Mail',
    has_mx: 'DNS MX Verified',
    has_hq: 'Full Street HQ Address',
    has_src2: '2+ HTTP Sources',
    has_social: 'Social Channels (IG/TT/LI/FB)',
    missing_wa: 'Gap: Missing WhatsApp',
    missing_mail: 'Gap: Missing Direct/Corp Mail'
  };

  const FIELD_DEFS = {
    venueId: {
      label: 'Hotel / Venue',
      getValues: (l, scope) => {
        if (scope === 'target_only') return Array.isArray(l.targetVenueIds) && l.targetVenueIds.length ? l.targetVenueIds : [l.primaryVenueId || 'VNU-IST-CTY'];
        if (scope === 'past_only') return Array.isArray(l.pastVenueIds) ? l.pastVenueIds : [];
        return Array.from(new Set([
          ...(Array.isArray(l.venueIds) ? l.venueIds : []),
          ...(Array.isArray(l.targetVenueIds) ? l.targetVenueIds : []),
          ...(Array.isArray(l.pastVenueIds) ? l.pastVenueIds : []),
          l.primaryVenueId || 'VNU-IST-CTY'
        ]));
      }
    },
    eventStage: {
      label: 'Event Stage',
      getValues: (l) => [window.ROYAL_STORE ? window.ROYAL_STORE.normalizeStage(l) : (l.eventStage || 'YAPTI')]
    },
    venueFormat: {
      label: 'Venue Format',
      getValues: (l) => [l.venueFormat || '5★ Hotel & Ballroom Events']
    },
    targetPriority: {
      label: 'Market Target Tier',
      getValues: (l) => [l.targetPriority || 'Türkiye Enterprise']
    },
    segment: {
      label: 'Market Segment',
      getValues: (l) => [l.segment || 'Global']
    },
    country: {
      label: 'Country / Origin',
      getValues: (l) => [l.country || 'Unknown']
    },
    geoRegion: {
      label: 'Geographic Region',
      getValues: (l) => [l.geoRegion || 'GCC & Gulf']
    },
    micePillar: {
      label: 'MICE Pillar',
      getValues: (l) => [l.micePillar || 'Meetings']
    },
    miceCategory: {
      label: 'MICE Category',
      getValues: (l) => [l.miceCategory || 'Executive Summits & Business Forums']
    },
    venueCorridor: {
      label: 'Istanbul Corridor',
      getValues: (l) => [l.venueCorridor || 'Congress Valley · Bomonti & ICC']
    },
    eventMonth: {
      label: 'Event Calendar Month',
      getValues: (l) => (Array.isArray(l.eventMonths) && l.eventMonths.length ? l.eventMonths : ['RECURRING'])
    },
    recurrenceTier: {
      label: '5Y Recurrence & Potential',
      getValues: (l) => [l.recurrenceTier || 'Strategic 5★ Hotel Fit']
    },
    turkeyProofTier: {
      label: 'Türkiye Activity Proof',
      getValues: (l) => [l.turkeyProofTier || 'Past Türkiye Event Proof']
    },
    pcoGroup: {
      label: 'PCO / Ecosystem Cluster',
      getValues: (l) => [l.pcoGroup || 'Independent Brand / Organizers']
    },
    paxBand: {
      label: 'PAX Scale Band',
      getValues: (l) => [l.paxBand || 'mid']
    },
    budgetBand: {
      label: 'Budget Bracket',
      getValues: (l) => [l.budgetBand || 'turnkey']
    },
    status: {
      label: 'Pipeline Stage',
      getValues: (l) => [window.ROYAL_STORE ? window.ROYAL_STORE.normalizeStatus(l.status) : (l.status || 'New Lead')]
    },
    bookingWindow: {
      label: 'Booking Urgency Window',
      getValues: (l) => [l.bookingWindow || 'Pipeline 2027 · Q2–Q4']
    },
    readiness: {
      label: 'Qualification & Channel',
      getValues: (l) => {
        const S = window.ROYAL_STORE;
        const out = [];
        if (!(l.geoRegion === 'Türkiye' && l.targetPriority === 'Türkiye Enterprise')) out.push('arab_intl');
        if (!l.isFairgroundMegaExpo && l.venueFormat !== 'Fairground Mega-Expo (TÜYAP / İFM)') out.push('hotel_core');
        if (l.isWorkedVenue) out.push('worked_hall');
        const hasWa = (S ? S.cleanPhone(l.whatsapp).length : String(l.whatsapp || '').replace(/[^\d]/g, '').length) >= 7;
        if (hasWa) out.push('has_wa'); else out.push('missing_wa');
        if (l.personalEmail) out.push('has_personal_mail');
        if (!l.personalEmail && !l.corpEmail && !l.email) out.push('missing_mail');
        if (l.emailVerified) out.push('has_mx');
        if (l.hqAddress && String(l.hqAddress).trim().length >= 12) out.push('has_hq');
        if ((S ? S.getSources(l).length : (l.sources || []).length) >= 2) out.push('has_src2');
        if (l.instagram || l.tiktok || l.facebook || l.linkedin) out.push('has_social');
        return out;
      }
    }
  };

  const DEFAULT_RECIPES = [
    {
      id: 'rcp-arab-intl-hotels',
      name: "★ Arab & Int'l · 5★ Hotels (No TÜYAP/İFM)",
      builtin: true,
      ast: {
        groups: [{ id: 'g1', combinator: 'AND', rules: [{ field: 'targetPriority', op: 'IN', values: ['Arab & GCC Priority', 'International Priority'] }] }],
        globalExcludes: [{ field: 'venueFormat', op: 'NOT_IN', values: ['Fairground Mega-Expo (TÜYAP / İFM)'] }],
        groupBy: 'none',
        venueScope: 'any'
      }
    },
    {
      id: 'rcp-5y-veterans',
      name: '★ 5-Year Repeat & Multi-Year Hotel Fit',
      builtin: true,
      ast: {
        groups: [{ id: 'g1', combinator: 'AND', rules: [{ field: 'recurrenceTier', op: 'IN', values: ['5Y Annual Veteran (3+ Yrs)', 'Multi-Year Repeat (2+ Yrs)'] }] }],
        globalExcludes: [{ field: 'venueFormat', op: 'NOT_IN', values: ['Fairground Mega-Expo (TÜYAP / İFM)'] }],
        groupBy: 'none',
        venueScope: 'any'
      }
    },
    {
      id: 'rcp-hilton-ciragan-events',
      name: 'Hilton Bomonti + Çırağan (YAPTI & YAPACAK)',
      builtin: true,
      ast: {
        groups: [{
          id: 'g1', combinator: 'AND',
          rules: [
            { field: 'venueId', op: 'IN', values: ['VNU-HIL-BOM', 'VNU-CIR-PAL'] },
            { field: 'eventStage', op: 'IN', values: ['YAPTI', 'YAPACAK'] }
          ]
        }],
        globalExcludes: [],
        groupBy: 'venue',
        venueScope: 'any'
      }
    },
    {
      id: 'rcp-hotel-core-all',
      name: '★ 5★ Hotel Core Only (Exclude TÜYAP/İFM)',
      builtin: true,
      ast: {
        groups: [{ id: 'g1', combinator: 'AND', rules: [] }],
        globalExcludes: [{ field: 'venueFormat', op: 'NOT_IN', values: ['Fairground Mega-Expo (TÜYAP / İFM)'] }],
        groupBy: 'none',
        venueScope: 'any'
      }
    },
    {
      id: 'rcp-boutique-expos',
      name: '5★ Hotel Boutique Expos (Excl. Fairgrounds)',
      builtin: true,
      ast: {
        groups: [{ id: 'g1', combinator: 'AND', rules: [{ field: 'venueFormat', op: 'IN', values: ['5★ Hotel Boutique Expo & Showcase'] }] }],
        globalExcludes: [{ field: 'venueFormat', op: 'NOT_IN', values: ['Fairground Mega-Expo (TÜYAP / İFM)'] }],
        groupBy: 'country',
        venueScope: 'any'
      }
    },
    {
      id: 'rcp-worked-wa-ready',
      name: '★ Worked Venues · Direct WA Ready',
      builtin: true,
      ast: {
        groups: [{ id: 'g1', combinator: 'AND', rules: [{ field: 'readiness', op: 'IN', values: ['worked_hall', 'has_wa'] }] }],
        globalExcludes: [{ field: 'venueFormat', op: 'NOT_IN', values: ['Fairground Mega-Expo (TÜYAP / İFM)'] }],
        groupBy: 'venue',
        venueScope: 'any'
      }
    },
    {
      id: 'rcp-gcc-confirmed',
      name: 'GCC & Gulf · 2026–2027 Confirmed',
      builtin: true,
      ast: {
        groups: [{
          id: 'g1', combinator: 'AND',
          rules: [
            { field: 'geoRegion', op: 'IN', values: ['GCC & Gulf', 'MENA & Levant'] },
            { field: 'eventStage', op: 'IN', values: ['YAPACAK'] }
          ]
        }],
        globalExcludes: [{ field: 'venueFormat', op: 'NOT_IN', values: ['Fairground Mega-Expo (TÜYAP / İFM)'] }],
        groupBy: 'month',
        venueScope: 'any'
      }
    }
  ];

  function createEmptyAst() {
    return {
      search: '',
      minScore: 0,
      minBudgetUsd: 0,
      venueScope: 'any', // 'any' | 'target_only' | 'past_only'
      groups: [{ id: 'g1', combinator: 'AND', rules: [] }],
      globalExcludes: [],
      activePillar: 'ALL',
      activeTimeBucket: null,
      activeCluster: null,
      activeChannel: null,
      activeRecipeId: null,
      sortPrimary: { key: 'score', dir: 'desc' },
      sortSecondary: { key: 'targetPriority', dir: 'desc' },
      groupBy: 'none'
    };
  }

  let ast = createEmptyAst();

  function getAst() { return ast; }

  function emitChange() {
    syncToHash();
    if (window.ROYAL_STATE) window.ROYAL_STATE.emit('query:changed', ast);
  }

  function reset() {
    const keepSort = { sortPrimary: ast.sortPrimary, sortSecondary: ast.sortSecondary };
    ast = createEmptyAst();
    ast.sortPrimary = keepSort.sortPrimary;
    ast.sortSecondary = keepSort.sortSecondary;
    emitChange();
  }

  function parseSearchDsl(rawQuery) {
    const tokens = String(rawQuery || '').trim().split(/\s+/).filter(Boolean);
    const clauses = [];
    const plainTerms = [];
    for (const tok of tokens) {
      const mMinScore = tok.match(/^score>=(\d+)$/i);
      const mMinBudget = tok.match(/^budget>=(\d+)(k?)$/i);
      const mField = tok.match(/^(-?)(vnu|venue|stage|country|seg|format|priority|pillar|month|status):(.+)$/i);
      if (mMinScore) {
        clauses.push({ type: 'minScore', val: Number(mMinScore[1]) || 0 });
      } else if (mMinBudget) {
        const mult = mMinBudget[2] ? 1000 : 1;
        clauses.push({ type: 'minBudget', val: (Number(mMinBudget[1]) || 0) * mult });
      } else if (mField) {
        const isNot = mField[1] === '-';
        const aliasMap = { vnu: 'venueId', venue: 'venueId', stage: 'eventStage', country: 'country', seg: 'segment', format: 'venueFormat', priority: 'targetPriority', pillar: 'micePillar', month: 'eventMonth', status: 'status' };
        const field = aliasMap[mField[2].toLowerCase()];
        const rawVals = mField[3].split(',').map((s) => s.trim()).filter(Boolean);
        clauses.push({ type: 'rule', op: isNot ? 'NOT_IN' : 'IN', field, values: rawVals });
      } else {
        plainTerms.push(tok.toLowerCase());
      }
    }
    return { clauses, plainTerms };
  }

  function leadMatchesRule(lead, rule, venueScope) {
    if (!rule || !Array.isArray(rule.values) || !rule.values.length) return true;
    const def = FIELD_DEFS[rule.field];
    if (!def) return true;
    const leadVals = def.getValues(lead, venueScope).map((x) => String(x));
    const targets = rule.values.map((v) => String(v).toLowerCase());
    const hit = targets.some((t) => leadVals.some((lv) => lv.toLowerCase() === t || (rule.field === 'venueId' && lv.toLowerCase().includes(t)) || (rule.field === 'country' && lv.toLowerCase().includes(t))));
    return rule.op === 'NOT_IN' ? !hit : hit;
  }

  function matchesLead(lead, customAst) {
    const q = customAst || ast;
    const S = window.ROYAL_STORE;
    const ST = window.ROYAL_SETTINGS;
    if (ST) {
      const cfg = ST.getConfig();
      if (cfg.segmentMeta?.[lead.segment]?.enabled === false) return false;
      if (Array.isArray(cfg.hiddenCategories) && cfg.hiddenCategories.includes(lead.miceCategory)) return false;
    }

    if (q.activePillar && q.activePillar !== 'ALL' && lead.micePillar !== q.activePillar) return false;
    if (q.activeTimeBucket && S && S.getTimeBucket(lead) !== q.activeTimeBucket) return false;
    if (q.activeCluster && S && S.getVenueCluster(lead) !== q.activeCluster) return false;
    if (q.activeChannel && S) {
      if (q.activeChannel === 'whatsapp' && S.cleanPhone(lead.whatsapp).length < 7) return false;
      else if (q.activeChannel !== 'whatsapp' && !lead[q.activeChannel]) return false;
    }
    if ((Number(lead.score) || 0) < (Number(q.minScore) || 0)) return false;
    if ((Number(lead.budgetEstimateUsd) || 35000) < (Number(q.minBudgetUsd) || 0)) return false;

    // Legacy Settings Modal facet checks if any still set
    if (ST && ST.getActiveFacetCount && ST.getActiveFacetCount() > 0 && !ST.matchesFacets(lead, S)) return false;

    // 1. Global Excludes apply to ALL leads (AND NOT IN)
    for (const ex of (q.globalExcludes || [])) {
      if (ex.values && ex.values.length && !leadMatchesRule(lead, { ...ex, op: 'NOT_IN' }, q.venueScope)) return false;
    }

    // 2. Active Rule Groups combine via OR; rules inside a group combine via AND (or group.combinator)
    const activeGroups = (q.groups || []).filter((g) => Array.isArray(g.rules) && g.rules.some((r) => r.values && r.values.length));
    if (activeGroups.length) {
      const matchedAnyGroup = activeGroups.some((grp) => {
        const rules = grp.rules.filter((r) => r.values && r.values.length);
        if (!rules.length) return true;
        return grp.combinator === 'OR'
          ? rules.some((r) => leadMatchesRule(lead, r, q.venueScope))
          : rules.every((r) => leadMatchesRule(lead, r, q.venueScope));
      });
      if (!matchedAnyGroup) return false;
    }

    // 3. Search box (free text + inline DSL tokens like vnu:HIL-BOM -vnu:TUY-BEY stage:YAPACAK)
    if (q.search && q.search.trim()) {
      const { clauses, plainTerms } = parseSearchDsl(q.search);
      for (const c of clauses) {
        if (c.type === 'minScore' && (Number(lead.score) || 0) < c.val) return false;
        if (c.type === 'minBudget' && (Number(lead.budgetEstimateUsd) || 0) < c.val) return false;
        if (c.type === 'rule' && !leadMatchesRule(lead, c, q.venueScope)) return false;
      }
      if (plainTerms.length) {
        const hay = [
          lead.orgId, lead.eventId, lead.primaryVenueId, ...(lead.venueIds || []),
          lead.targetPriority, lead.company, lead.country, lead.language, lead.segment,
          lead.venueFormat, lead.geoRegion, lead.buyerPersona, lead.serviceDemand,
          lead.venueCorridor, lead.bookingWindow, lead.vertical, lead.micePillar,
          lead.miceCategory, lead.paxTier, lead.roomSetup, lead.budgetTier, lead.workedVenueMatch,
          lead.hqAddress, lead.pastVenue, lead.targetVenue, lead.venue, lead.eventTitle, lead.eventDate,
          lead.contactName, lead.contactTitle, lead.corpEmail, lead.email, lead.personalEmail,
          lead.whatsapp, lead.instagram, lead.tiktok, lead.facebook, lead.linkedin,
          lead.pcoGroup, lead.hookTr, lead.hookAr, lead.yearlyHistory, lead.potentialReason, lead.recurrenceTier,
          lead.turkeyProofTier, lead.pastActivityVenue, lead.pastActivityLocation, lead.pastActivityAddress, lead.pastActivityDate, lead.pastActivityTopic
        ].join(' ').toLowerCase();
        for (const term of plainTerms) {
          if (!hay.includes(term)) return false;
        }
      }
    }
    return true;
  }

  function compareByKey(a, b, sortSpec) {
    if (!sortSpec || !sortSpec.key) return 0;
    const S = window.ROYAL_STORE;
    const k = sortSpec.key;
    const mul = sortSpec.dir === 'asc' ? 1 : -1;
    if (k === 'score') return ((Number(a.score) || 0) - (Number(b.score) || 0)) * mul;
    if (k === 'targetPriority') {
      const rank = (x) => (x.targetPriority === 'Arab & GCC Priority' ? 3 : x.targetPriority === 'International Priority' ? 2 : 1);
      return (rank(a) - rank(b)) * mul;
    }
    if (k === 'budgetEstimateUsd') return ((Number(a.budgetEstimateUsd) || 0) - (Number(b.budgetEstimateUsd) || 0)) * mul;
    if (k === 'completeness') return ((S ? S.getCompleteness(a).pct : 0) - (S ? S.getCompleteness(b).pct : 0)) * mul;
    if (k === 'eventStage') return (S ? S.normalizeStage(a).localeCompare(S.normalizeStage(b), 'tr') : 0) * mul;
    if (k === 'corpEmail') return String(a.corpEmail || a.email || '').localeCompare(String(b.corpEmail || b.email || ''), 'tr') * mul;
    return String(a[k] || '').localeCompare(String(b[k] || ''), 'tr') * mul;
  }

  function filterAndSort(leads, customAst) {
    const q = customAst || ast;
    const out = (leads || []).filter((l) => matchesLead(l, q));
    out.sort((a, b) => {
      const p = compareByKey(a, b, q.sortPrimary);
      if (p !== 0) return p;
      return compareByKey(a, b, q.sortSecondary);
    });
    return out;
  }

  function setSearch(str) { ast.search = str; ast.activeRecipeId = null; emitChange(); }
  function setMinScore(v) { ast.minScore = Number(v) || 0; emitChange(); }
  function setVenueScope(sc) { ast.venueScope = sc || 'any'; ast.activeRecipeId = null; emitChange(); }
  function setPillar(p) { ast.activePillar = p || 'ALL'; emitChange(); }
  function setTimeBucket(b) { ast.activeTimeBucket = ast.activeTimeBucket === b ? null : b; emitChange(); }
  function setCluster(c) { ast.activeCluster = ast.activeCluster === c ? null : c; emitChange(); }
  function setChannel(ch) { ast.activeChannel = ast.activeChannel === ch ? null : ch; emitChange(); }
  function setGroupBy(g) { ast.groupBy = g || 'none'; emitChange(); }

  function setSort(key, asSecondary = false) {
    if (asSecondary) {
      if (ast.sortSecondary && ast.sortSecondary.key === key) {
        ast.sortSecondary.dir = ast.sortSecondary.dir === 'asc' ? 'desc' : 'asc';
      } else {
        ast.sortSecondary = { key, dir: key === 'company' || key === 'eventDate' ? 'asc' : 'desc' };
      }
    } else {
      if (ast.sortPrimary.key === key) {
        ast.sortPrimary.dir = ast.sortPrimary.dir === 'asc' ? 'desc' : 'asc';
      } else {
        ast.sortPrimary = { key, dir: key === 'company' || key === 'eventDate' ? 'asc' : 'desc' };
      }
    }
    emitChange();
  }

  function setSortPair(primaryKey, primaryDir, secondaryKey, secondaryDir) {
    if (primaryKey) ast.sortPrimary = { key: primaryKey, dir: primaryDir || 'desc' };
    if (secondaryKey) ast.sortSecondary = { key: secondaryKey, dir: secondaryDir || 'desc' };
    emitChange();
  }

  function addOrMergeRule({ groupId = 'g1', field, op = 'IN', values = [] }) {
    const cleanVals = Array.from(new Set(values.map((v) => String(v)).filter(Boolean)));
    if (!field || !cleanVals.length) return;
    ast.activeRecipeId = null;
    if (op === 'NOT_IN') {
      const existing = ast.globalExcludes.find((r) => r.field === field);
      if (existing) existing.values = Array.from(new Set([...existing.values, ...cleanVals]));
      else ast.globalExcludes.push({ field, op: 'NOT_IN', values: cleanVals });
    } else {
      let grp = ast.groups.find((g) => g.id === groupId);
      if (!grp) { grp = { id: groupId, combinator: 'AND', rules: [] }; ast.groups.push(grp); }
      const existing = grp.rules.find((r) => r.field === field && r.op === 'IN');
      if (existing) existing.values = Array.from(new Set([...existing.values, ...cleanVals]));
      else grp.rules.push({ field, op: 'IN', values: cleanVals });
    }
    emitChange();
  }

  function replaceRule(targetList, idx, ruleObj) {
    ast.activeRecipeId = null;
    if (targetList === 'exclude') {
      if (!ruleObj || !ruleObj.values?.length) ast.globalExcludes.splice(idx, 1);
      else ast.globalExcludes[idx] = ruleObj;
    } else {
      const grp = ast.groups.find((g) => g.id === targetList) || ast.groups[0];
      if (!grp) return;
      if (!ruleObj || !ruleObj.values?.length) grp.rules.splice(idx, 1);
      else grp.rules[idx] = ruleObj;
    }
    emitChange();
  }

  function flipRulePolarity(sourceType, groupId, idx) {
    ast.activeRecipeId = null;
    if (sourceType === 'exclude') {
      const removed = ast.globalExcludes.splice(idx, 1)[0];
      if (removed) addOrMergeRule({ groupId: 'g1', field: removed.field, op: 'IN', values: removed.values });
    } else {
      const grp = ast.groups.find((g) => g.id === groupId);
      if (!grp) return;
      const removed = grp.rules.splice(idx, 1)[0];
      if (removed) addOrMergeRule({ field: removed.field, op: 'NOT_IN', values: removed.values });
    }
    emitChange();
  }

  function addOrGroup() {
    ast.groups.push({ id: 'g-' + (ast.groups.length + 1) + '-' + Date.now().toString(36).slice(-3), combinator: 'AND', rules: [] });
    emitChange();
  }

  function removeOrGroup(groupId) {
    if (ast.groups.length <= 1) { ast.groups[0].rules = []; emitChange(); return; }
    ast.groups = ast.groups.filter((g) => g.id !== groupId);
    emitChange();
  }

  function formatRuleValueText(field, values) {
    if (field === 'readiness') return values.map((v) => READINESS_LABELS[v] || v).join(', ');
    if (field === 'venueId' && window.ROYAL_GRAPH) {
      return values.map((vid) => {
        const v = window.ROYAL_GRAPH.getVenue(vid);
        return v ? v.name.split(',')[0].replace(/\s*—.*$/, '') : vid;
      }).join(', ');
    }
    return values.join(', ');
  }

  function getActiveChips() {
    const chips = [];
    if (ast.activePillar && ast.activePillar !== 'ALL') {
      chips.push({ kind: 'pillar', op: 'IN', label: `MICE: ${ast.activePillar}`, clear: () => setPillar('ALL') });
    }
    if (ast.activeTimeBucket) {
      chips.push({ kind: 'time', op: 'IN', label: `Period: ${ast.activeTimeBucket}`, clear: () => { ast.activeTimeBucket = null; emitChange(); } });
    }
    if (ast.activeCluster) {
      chips.push({ kind: 'cluster', op: 'IN', label: `Cluster: ${ast.activeCluster}`, clear: () => { ast.activeCluster = null; emitChange(); } });
    }
    if (ast.activeChannel) {
      chips.push({ kind: 'channel', op: 'IN', label: `Channel: ${ast.activeChannel}`, clear: () => { ast.activeChannel = null; emitChange(); } });
    }
    ast.groups.forEach((grp, gIdx) => {
      grp.rules.forEach((r, rIdx) => {
        if (!r.values?.length) return;
        const fLabel = FIELD_DEFS[r.field]?.label || r.field;
        const valText = formatRuleValueText(r.field, r.values);
        chips.push({
          kind: 'group',
          groupId: grp.id,
          groupLabel: ast.groups.length > 1 ? `G${gIdx + 1} · ` : '',
          idx: rIdx,
          op: r.op,
          field: r.field,
          values: r.values,
          label: `${fLabel}: ${valText}`,
          clear: () => replaceRule(grp.id, rIdx, null),
          flip: () => flipRulePolarity('group', grp.id, rIdx)
        });
      });
    });
    ast.globalExcludes.forEach((ex, idx) => {
      if (!ex.values?.length) return;
      const fLabel = FIELD_DEFS[ex.field]?.label || ex.field;
      const valText = formatRuleValueText(ex.field, ex.values);
      chips.push({
        kind: 'exclude',
        idx,
        op: 'NOT_IN',
        field: ex.field,
        values: ex.values,
        label: `${fLabel}: ${valText}`,
        clear: () => replaceRule('exclude', idx, null),
        flip: () => flipRulePolarity('exclude', null, idx)
      });
    });
    return chips;
  }

  function getRecipes() {
    try {
      const saved = JSON.parse(localStorage.getItem(RECIPES_KEY) || 'null');
      return Array.isArray(saved) && saved.length ? saved : DEFAULT_RECIPES;
    } catch (_) {
      return DEFAULT_RECIPES;
    }
  }

  function applyRecipe(id) {
    if (id === 'ALL' || ast.activeRecipeId === id) {
      reset();
      return null;
    }
    const rcp = getRecipes().find((x) => x.id === id);
    if (!rcp) return null;
    const base = createEmptyAst();
    const incoming = JSON.parse(JSON.stringify(rcp.ast || {}));
    ast = { ...base, ...incoming, activeRecipeId: id };
    emitChange();
    return rcp;
  }

  function saveRecipe(name) {
    const cleanName = String(name || '').trim().slice(0, 44);
    if (!cleanName) return null;
    const list = getRecipes().filter((x) => x.name !== cleanName);
    const id = 'rcp-custom-' + Date.now().toString(36);
    const rec = {
      id,
      name: cleanName,
      builtin: false,
      ast: JSON.parse(JSON.stringify({
        groups: ast.groups,
        globalExcludes: ast.globalExcludes,
        minScore: ast.minScore,
        groupBy: ast.groupBy,
        venueScope: ast.venueScope
      }))
    };
    list.push(rec);
    localStorage.setItem(RECIPES_KEY, JSON.stringify(list));
    ast.activeRecipeId = id;
    emitChange();
    return rec;
  }

  function deleteRecipe(id) {
    const list = getRecipes().filter((x) => x.id !== id || x.builtin);
    localStorage.setItem(RECIPES_KEY, JSON.stringify(list));
    if (ast.activeRecipeId === id) ast.activeRecipeId = null;
    emitChange();
  }

  function promoteSearchDsl() {
    const { clauses, plainTerms } = parseSearchDsl(ast.search);
    if (!clauses.length) return false;
    clauses.forEach((c) => {
      if (c.type === 'minScore') ast.minScore = c.val;
      else if (c.type === 'minBudget') ast.minBudgetUsd = c.val;
      else if (c.type === 'rule') addOrMergeRule({ groupId: 'g1', field: c.field, op: c.op, values: c.values });
    });
    ast.search = plainTerms.join(' ');
    emitChange();
    return true;
  }

  function serializeSharePayload() {
    const compact = {
      q: ast.search || undefined,
      ms: ast.minScore || undefined,
      vs: ast.venueScope !== 'any' ? ast.venueScope : undefined,
      gb: ast.groupBy !== 'none' ? ast.groupBy : undefined,
      gr: ast.groups.some((g) => g.rules.length) ? ast.groups : undefined,
      ex: ast.globalExcludes.length ? ast.globalExcludes : undefined
    };
    const json = JSON.stringify(compact);
    if (json === '{}') return '';
    return btoa(unescape(encodeURIComponent(json))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function syncToHash() {
    try {
      const encoded = serializeSharePayload();
      const rawHash = location.hash || '#tab=crm';
      const params = new URLSearchParams(rawHash.replace(/^#/, ''));
      if (encoded) params.set('q', encoded);
      else params.delete('q');
      const next = '#' + params.toString();
      if (next !== location.hash) history.replaceState(null, '', next);
    } catch (_) { /* ignore */ }
  }

  function loadFromHash(hashStr) {
    try {
      const params = new URLSearchParams(String(hashStr || location.hash || '').replace(/^#/, ''));
      const qParam = params.get('q');
      if (!qParam) return false;
      const b64 = qParam.replace(/-/g, '+').replace(/_/g, '/');
      const obj = JSON.parse(decodeURIComponent(escape(atob(b64))));
      ast = createEmptyAst();
      if (obj.q) ast.search = obj.q;
      if (obj.ms) ast.minScore = obj.ms;
      if (obj.vs) ast.venueScope = obj.vs;
      if (obj.gb) ast.groupBy = obj.gb;
      if (Array.isArray(obj.gr)) ast.groups = obj.gr;
      if (Array.isArray(obj.ex)) ast.globalExcludes = obj.ex;
      return true;
    } catch (_) {
      return false;
    }
  }

  return {
    FIELD_DEFS,
    READINESS_LABELS,
    DEFAULT_RECIPES,
    getAst,
    reset,
    matchesLead,
    filterAndSort,
    parseSearchDsl,
    promoteSearchDsl,
    setSearch,
    setMinScore,
    setVenueScope,
    setPillar,
    setTimeBucket,
    setCluster,
    setChannel,
    setGroupBy,
    setSort,
    setSortPair,
    addOrMergeRule,
    replaceRule,
    flipRulePolarity,
    addOrGroup,
    removeOrGroup,
    getActiveChips,
    getRecipes,
    applyRecipe,
    saveRecipe,
    deleteRecipe,
    loadFromHash,
    serializeSharePayload
  };
})();
