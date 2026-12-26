/* ==========================================================================
   Royal MICE v17 — Reactive State, Mutation Ledger & 20-Step Undo/Redo Core
   Syncs durably to IndexedDB (ROYAL_DB) + localStorage fallback
   ========================================================================== */
window.ROYAL_STATE = (() => {
  const EDITS_KEY = 'royal_mice_v16_edits';
  const CUSTOM_KEY = 'royal_mice_v16_custom_leads';
  const MAX_HISTORY = 20;

  let rawFileLeads = [];
  let customLeads = loadJson(CUSTOM_KEY, []);
  let editsLedger = loadJson(EDITS_KEY, {});
  let mergedLeads = [];
  let venuesCatalog = [];
  let dbMeta = { mode: 'init', tables: {} };

  const undoStack = [];
  const redoStack = [];
  const listeners = new Map();

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed ?? fallback;
    } catch (_) {
      return fallback;
    }
  }

  function saveLedger() {
    try {
      localStorage.setItem(EDITS_KEY, JSON.stringify(editsLedger));
      localStorage.setItem(CUSTOM_KEY, JSON.stringify(customLeads));
    } catch (_) { /* ignore quota */ }
    if (window.ROYAL_DB) {
      window.ROYAL_DB.saveEditsToIdb(editsLedger, customLeads).catch(() => {});
    }
  }

  function subscribe(events, fn) {
    const evList = Array.isArray(events) ? events : [events];
    evList.forEach((ev) => {
      if (!listeners.has(ev)) listeners.set(ev, new Set());
      listeners.get(ev).add(fn);
    });
    return () => evList.forEach((ev) => listeners.get(ev)?.delete(fn));
  }

  function emit(ev, payload) {
    const set = listeners.get(ev);
    if (set) set.forEach((fn) => { try { fn(payload, ev); } catch (err) { console.error('[ROYAL_STATE]', ev, err); } });
    const all = listeners.get('*');
    if (all) all.forEach((fn) => { try { fn(payload, ev); } catch (_) {} });
  }

  function cloneSnapshot() {
    return {
      edits: JSON.parse(JSON.stringify(editsLedger)),
      custom: JSON.parse(JSON.stringify(customLeads))
    };
  }

  function pushUndo(label) {
    undoStack.push({ label: label || 'Edit', snap: cloneSnapshot() });
    if (undoStack.length > MAX_HISTORY) undoStack.shift();
    redoStack.length = 0;
  }

  function recomputeMerged() {
    const S = window.ROYAL_STORE;
    const ST = window.ROYAL_SETTINGS;
    const base = [...customLeads, ...rawFileLeads];
    mergedLeads = base.map((item) => {
      const patch = editsLedger[item.id];
      const combined = patch ? { ...item, ...patch } : { ...item };
      if (S) combined.status = S.normalizeStatus(combined.status);
      combined._editedFields = patch ? Object.keys(patch).filter((k) => k !== '_updatedAt') : [];
      if (ST) ST.computeLeadScore(combined);
      return combined;
    });
    if (window.ROYAL_GRAPH) window.ROYAL_GRAPH.rebuild(mergedLeads, venuesCatalog);
    return mergedLeads;
  }

  async function hydrateFromBackend(legacyCacheRaw) {
    let payload = null;
    if (window.ROYAL_DB) {
      try {
        payload = await window.ROYAL_DB.fetchNormalizedDatabase();
        const idbState = await window.ROYAL_DB.loadEditsFromIdb();
        if (idbState.edits && !Object.keys(editsLedger).length) editsLedger = idbState.edits;
        if (idbState.custom && !customLeads.length) customLeads = idbState.custom;
      } catch (_) {}
    }
    if (!payload) {
      payload = { mode: 'flat', manifest: {}, leads: [], venues: [], tables: {} };
    }
    dbMeta = { mode: payload.mode, manifest: payload.manifest || {}, tables: payload.tables || {} };
    hydrate(payload.leads, payload.venues, legacyCacheRaw);
  }

  function hydrate(fileLeads, venues, legacyCacheRaw) {
    rawFileLeads = Array.isArray(fileLeads) ? fileLeads : [];
    if (Array.isArray(venues)) venuesCatalog = venues;

    if (legacyCacheRaw && Object.keys(editsLedger).length === 0) {
      try {
        const legacy = JSON.parse(legacyCacheRaw);
        if (Array.isArray(legacy)) {
          const fileMap = new Map(rawFileLeads.map((x) => [x.id, x]));
          for (const prev of legacy) {
            if (!prev || !prev.id) continue;
            if (!fileMap.has(prev.id) && String(prev.id).startsWith('lead-')) {
              if (!customLeads.some((c) => c.id === prev.id)) customLeads.push(prev);
            } else if (fileMap.has(prev.id)) {
              const orig = fileMap.get(prev.id);
              const diff = {};
              if (prev.status && prev.status !== orig.status) diff.status = prev.status;
              if (prev.notes && prev.notes !== orig.notes) diff.notes = prev.notes;
              if (Object.keys(diff).length) editsLedger[prev.id] = { ...diff, _updatedAt: Date.now() };
            }
          }
          saveLedger();
        }
      } catch (_) {}
    }

    recomputeMerged();
    emit('leads:loaded', { leads: mergedLeads, venues: venuesCatalog, dbMeta });
  }

  function getLeads() { return mergedLeads; }
  function getVenues() { return venuesCatalog; }
  function getDbMeta() { return dbMeta; }
  function getLeadById(id) {
    return window.ROYAL_GRAPH ? window.ROYAL_GRAPH.getLead(id) : mergedLeads.find((x) => x.id === id);
  }

  function mutateLead(id, patch, label = 'Update account') {
    if (!id || !patch || typeof patch !== 'object') return false;
    pushUndo(label);
    const customIdx = customLeads.findIndex((c) => c.id === id);
    if (customIdx >= 0) {
      customLeads[customIdx] = { ...customLeads[customIdx], ...patch };
    } else {
      editsLedger[id] = { ...(editsLedger[id] || {}), ...patch, _updatedAt: Date.now() };
    }
    saveLedger();
    recomputeMerged();
    emit('leads:mutated', { ids: [id], label });
    return true;
  }

  function mutateMany(ids, patchOrFn, label = 'Bulk update') {
    const idList = Array.from(ids || []);
    if (!idList.length) return 0;
    pushUndo(label);
    let count = 0;
    for (const id of idList) {
      const lead = getLeadById(id);
      if (!lead) continue;
      const patch = typeof patchOrFn === 'function' ? patchOrFn(lead) : patchOrFn;
      if (!patch) continue;
      const customIdx = customLeads.findIndex((c) => c.id === id);
      if (customIdx >= 0) customLeads[customIdx] = { ...customLeads[customIdx], ...patch };
      else editsLedger[id] = { ...(editsLedger[id] || {}), ...patch, _updatedAt: Date.now() };
      count++;
    }
    saveLedger();
    recomputeMerged();
    emit('leads:mutated', { ids: idList, label, count });
    return count;
  }

  function addCustomLead(newLead, label = 'New account') {
    pushUndo(label);
    customLeads.unshift(newLead);
    saveLedger();
    recomputeMerged();
    emit('leads:mutated', { ids: [newLead.id], label });
    return newLead;
  }

  function importLeads(arr) {
    if (!Array.isArray(arr) || !arr.length) return 0;
    pushUndo(`Import ${arr.length} leads`);
    const existing = new Set(rawFileLeads.map((x) => x.id).concat(customLeads.map((x) => x.id)));
    let added = 0;
    for (const row of arr) {
      if (!row || !row.company) continue;
      const id = row.id && !existing.has(row.id) ? row.id : `lead-${Date.now()}-${added}`;
      existing.add(id);
      customLeads.unshift({ ...row, id });
      added++;
    }
    saveLedger();
    recomputeMerged();
    emit('leads:mutated', { ids: [], label: 'Import' });
    return added;
  }

  function resetAllEdits() {
    if (!Object.keys(editsLedger).length && !customLeads.length) return false;
    pushUndo('Revert all edits');
    editsLedger = {};
    customLeads = [];
    saveLedger();
    recomputeMerged();
    emit('leads:mutated', { ids: [], label: 'Revert' });
    return true;
  }

  function undo() {
    if (!undoStack.length) return null;
    const entry = undoStack.pop();
    redoStack.push({ label: entry.label, snap: cloneSnapshot() });
    editsLedger = entry.snap.edits;
    customLeads = entry.snap.custom;
    saveLedger();
    recomputeMerged();
    emit('leads:mutated', { ids: [], label: `Undo: ${entry.label}`, isHistory: true });
    return entry.label;
  }

  function redo() {
    if (!redoStack.length) return null;
    const entry = redoStack.pop();
    undoStack.push({ label: entry.label, snap: cloneSnapshot() });
    editsLedger = entry.snap.edits;
    customLeads = entry.snap.custom;
    saveLedger();
    recomputeMerged();
    emit('leads:mutated', { ids: [], label: `Redo: ${entry.label}`, isHistory: true });
    return entry.label;
  }

  function getHistoryMeta() {
    return {
      canUndo: undoStack.length > 0,
      canRedo: redoStack.length > 0,
      undoLabel: undoStack.length ? undoStack[undoStack.length - 1].label : '',
      editedCount: Object.keys(editsLedger).length,
      customCount: customLeads.length
    };
  }

  function refreshScores() {
    recomputeMerged();
    emit('leads:mutated', { ids: [], label: 'Re-score' });
  }

  return {
    subscribe,
    emit,
    hydrate,
    hydrateFromBackend,
    getLeads,
    getVenues,
    getDbMeta,
    getLeadById,
    mutateLead,
    mutateMany,
    addCustomLead,
    importLeads,
    resetAllEdits,
    undo,
    redo,
    getHistoryMeta,
    refreshScores
  };
})();
