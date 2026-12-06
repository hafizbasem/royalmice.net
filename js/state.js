/* ==========================================================================
   Royal MICE v16 — Unidirectional Reactive State, Mutation Ledger,
   20-Step Undo/Redo Stack & TR/EN/AR Localization Core
   ========================================================================== */
window.ROYAL_STATE = (() => {
  const EDITS_KEY = 'royal_mice_v16_edits';
  const CUSTOM_KEY = 'royal_mice_v16_custom_leads';
  const LANG_KEY = 'royal_mice_v16_ui_lang';
  const MAX_HISTORY = 20;

  const I18N = {
    TR: {
      tab_crm: 'Lead Grid',
      tab_calendar: 'Takvim & Pazarlar',
      tab_map: 'Mekan Haritası',
      tab_kanban: 'Pipeline',
      tab_osint: 'Lead Finder',
      tab_venues: 'Oteller (VNU)',
      tab_github: 'Sistem & API',
      btn_config: 'Ayarlar',
      btn_search: 'Ara',
      btn_new: 'Yeni Kayıt',
      btn_analytics_show: 'Analytics & Zaman Çizelgesi ▾',
      btn_analytics_hide: 'Grafikleri Gizle ▴',
      btn_add_rule: '+ Kural / Hariç Tut',
      btn_columns: 'Tablo Stüdyosu',
      btn_export: 'Dışa Aktar ▾',
      btn_reset: 'Sıfırla',
      btn_undo: 'Geri Al',
      btn_redo: 'Yinele',
      lbl_groupby: 'Grupla:',
      lbl_include: '✓ DAHİL ET',
      lbl_exclude: '✕ HARİÇ TUT',
      empty_grid: 'Aktif sorgu kurallarıyla eşleşen kayıt bulunamadı. Çipleri gevşetin veya Sıfırla butonuna basın.'
    },
    EN: {
      tab_crm: 'Lead Grid',
      tab_calendar: 'Calendar & Markets',
      tab_map: 'Venue Map',
      tab_kanban: 'Pipeline',
      tab_osint: 'Lead Finder',
      tab_venues: 'Venues (VNU)',
      tab_github: 'Stack & APIs',
      btn_config: 'Configure',
      btn_search: 'Search',
      btn_new: 'New Account',
      btn_analytics_show: 'Analytics & Timeline ▾',
      btn_analytics_hide: 'Hide Analytics ▴',
      btn_add_rule: '+ Include / Exclude Rule',
      btn_columns: 'Table Studio',
      btn_export: 'Export ▾',
      btn_reset: 'Reset',
      btn_undo: 'Undo',
      btn_redo: 'Redo',
      lbl_groupby: 'Group By:',
      lbl_include: '✓ INCLUDE',
      lbl_exclude: '✕ EXCLUDE',
      empty_grid: 'No accounts match the active query rules. Adjust rule pills or reset filters.'
    },
    AR: {
      tab_crm: 'جدول العملاء',
      tab_calendar: 'التقويم والأسواق',
      tab_map: 'خريطة الفنادق',
      tab_kanban: 'مراحل البيع',
      tab_osint: 'باحث الفعاليات',
      tab_venues: 'الفنادق (VNU)',
      tab_github: 'البنية التقنية',
      btn_config: 'الإعدادات',
      btn_search: 'بحث',
      btn_new: 'حساب جديد',
      btn_analytics_show: 'التحليلات والجدول الزمني ▾',
      btn_analytics_hide: 'إخفاء التحليلات ▴',
      btn_add_rule: '+ قاعدة تضمين / استبعاد',
      btn_columns: 'إعدادات الجدول',
      btn_export: 'تصدير ▾',
      btn_reset: 'إعادة ضبط',
      btn_undo: 'تراجع',
      btn_redo: 'إعادة',
      lbl_groupby: 'تجميع حسب:',
      lbl_include: '✓ تضمين',
      lbl_exclude: '✕ استبعاد',
      empty_grid: 'لا توجد حسابات مطابقة لقواعد الاستعلام الحالية.'
    }
  };

  let rawFileLeads = [];
  let customLeads = loadJson(CUSTOM_KEY, []);
  let editsLedger = loadJson(EDITS_KEY, {});
  let mergedLeads = [];
  let venuesCatalog = [];
  let uiLang = localStorage.getItem(LANG_KEY) || 'EN';
  if (!I18N[uiLang]) uiLang = 'EN';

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
      if (patch) {
        combined._editedFields = Object.keys(patch).filter((k) => k !== '_updatedAt');
      } else {
        combined._editedFields = [];
      }
      if (ST) ST.computeLeadScore(combined);
      return combined;
    });
    if (window.ROYAL_GRAPH) window.ROYAL_GRAPH.rebuild(mergedLeads, venuesCatalog);
    return mergedLeads;
  }

  function hydrate(fileLeads, venues, legacyCacheRaw) {
    rawFileLeads = Array.isArray(fileLeads) ? fileLeads : [];
    if (Array.isArray(venues)) venuesCatalog = venues;

    // One-time safe migration from legacy v8-v15 lead cache into Field Mutation Ledger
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
      } catch (_) { /* ignore */ }
    }

    recomputeMerged();
    emit('leads:loaded', { leads: mergedLeads, venues: venuesCatalog });
  }

  function getLeads() { return mergedLeads; }
  function getVenues() { return venuesCatalog; }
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

  function revertLeadEdits(id) {
    if (!editsLedger[id]) return false;
    pushUndo('Revert account edits');
    delete editsLedger[id];
    saveLedger();
    recomputeMerged();
    emit('leads:mutated', { ids: [id], label: 'Revert' });
    return true;
  }

  function resetAllEdits() {
    if (!Object.keys(editsLedger).length && !customLeads.length) return false;
    pushUndo('Reset all local edits');
    editsLedger = {};
    customLeads = [];
    saveLedger();
    recomputeMerged();
    emit('leads:mutated', { ids: [], label: 'Reset Edits' });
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

  function getLang() { return uiLang; }
  function setLang(lang) {
    if (!I18N[lang]) return uiLang;
    uiLang = lang;
    localStorage.setItem(LANG_KEY, lang);
    document.documentElement.lang = lang.toLowerCase();
    emit('lang:changed', lang);
    return uiLang;
  }
  function t(key) {
    return (I18N[uiLang] && I18N[uiLang][key]) || I18N.EN[key] || key;
  }

  return {
    subscribe,
    emit,
    hydrate,
    getLeads,
    getVenues,
    getLeadById,
    mutateLead,
    mutateMany,
    addCustomLead,
    importLeads,
    revertLeadEdits,
    resetAllEdits,
    undo,
    redo,
    getHistoryMeta,
    refreshScores,
    getLang,
    setLang,
    t
  };
})();
