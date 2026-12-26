/* ==========================================================================
   Royal MICE v17 — Normalized Backend Client & IndexedDB Persistence Engine
   Reads normalized tables (data/db/orgs.json, events.json, venues.json,
   contacts.json) & persists edits/custom records durably in IndexedDB.
   ========================================================================== */
window.ROYAL_DB = (() => {
  const DB_NAME = 'royalmice_backend_v1';
  const DB_VERSION = 1;
  const STORES = {
    kv: 'kv_store',
    edits: 'edits_ledger',
    customLeads: 'custom_leads'
  };

  let dbPromise = null;

  function openDb() {
    if (dbPromise) return dbPromise;
    if (typeof indexedDB === 'undefined') return Promise.resolve(null);
    dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = (ev) => {
          const db = ev.target.result;
          Object.values(STORES).forEach((st) => {
            if (!db.objectStoreNames.contains(st)) db.createObjectStore(st, { keyPath: 'id' });
          });
        };
        req.onsuccess = (ev) => resolve(ev.target.result);
        req.onerror = () => resolve(null);
      } catch (_) {
        resolve(null);
      }
    });
    return dbPromise;
  }

  async function idbGetAll(storeName) {
    const db = await openDb();
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => resolve(null);
      } catch (_) {
        resolve(null);
      }
    });
  }

  async function idbReplaceAll(storeName, items) {
    const db = await openDb();
    if (!db) return false;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readwrite');
        const st = tx.objectStore(storeName);
        st.clear();
        (items || []).forEach((it) => st.put(it));
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (_) {
        resolve(false);
      }
    });
  }

  async function fetchNormalizedDatabase() {
    const stamp = Date.now();
    // Primary path: fetch normalized relational tables + manifest from data/db/
    try {
      const [manifestRes, orgsRes, eventsRes, venuesRes, contactsRes] = await Promise.all([
        fetch(`data/db/manifest.json?t=${stamp}`),
        fetch(`data/db/orgs.json?t=${stamp}`),
        fetch(`data/db/events.json?t=${stamp}`),
        fetch(`data/db/venues.json?t=${stamp}`),
        fetch(`data/db/contacts.json?t=${stamp}`)
      ]);

      if (orgsRes.ok && eventsRes.ok && venuesRes.ok && contactsRes.ok) {
        const [manifest, orgs, events, venues, contacts] = await Promise.all([
          manifestRes.ok ? manifestRes.json() : Promise.resolve({}),
          orgsRes.json(),
          eventsRes.json(),
          venuesRes.json(),
          contactsRes.json()
        ]);
        const orgMap = new Map(orgs.map((o) => [o.orgId, o]));
        const contactMap = new Map(contacts.map((c) => [c.orgId, c]));
        const venueMap = new Map(venues.map((v) => [v.venueId, v]));

        // Relational client-side join reconstructs flat executive view without storing duplicates twice
        const joinedLeads = events.map((ev) => {
          const o = orgMap.get(ev.orgId) || {};
          const c = contactMap.get(ev.orgId) || {};
          const v = venueMap.get(ev.primaryVenueId) || {};
          return {
            ...o,
            ...c,
            ...ev,
            primaryVenueName: v.name || ev.targetVenue || ev.pastVenue || 'İstanbul 5★ Hotel'
          };
        });
        return { mode: 'normalized-db', manifest, leads: joinedLeads, venues, tables: { orgs: orgs.length, events: events.length, venues: venues.length, contacts: contacts.length } };
      }
    } catch (_) { /* fallback to leads.json */ }

    // Safe fallback if running against pre-db snapshot
    const [lRes, vRes] = await Promise.all([
      fetch(`data/leads.json?t=${stamp}`).catch(() => null),
      fetch(`data/venues.json?t=${stamp}`).catch(() => null)
    ]);
    const leads = (lRes && lRes.ok) ? await lRes.json() : [];
    const venues = (vRes && vRes.ok) ? await vRes.json() : [];
    return { mode: 'legacy-flat', manifest: {}, leads, venues, tables: { orgs: leads.length, events: leads.length, venues: venues.length, contacts: leads.length } };
  }

  async function saveEditsToIdb(editsMap, customArr) {
    const editRows = Object.entries(editsMap || {}).map(([id, patch]) => ({ id, ...patch }));
    await Promise.all([
      idbReplaceAll(STORES.edits, editRows),
      idbReplaceAll(STORES.customLeads, Array.isArray(customArr) ? customArr : [])
    ]);
  }

  async function loadEditsFromIdb() {
    const [editRows, customArr] = await Promise.all([
      idbGetAll(STORES.edits),
      idbGetAll(STORES.customLeads)
    ]);
    const editsObj = {};
    if (Array.isArray(editRows)) {
      editRows.forEach((row) => {
        const { id, ...rest } = row;
        if (id) editsObj[id] = rest;
      });
    }
    return {
      edits: Object.keys(editsObj).length ? editsObj : null,
      custom: Array.isArray(customArr) && customArr.length ? customArr : null
    };
  }

  return {
    openDb,
    fetchNormalizedDatabase,
    saveEditsToIdb,
    loadEditsFromIdb
  };
})();
