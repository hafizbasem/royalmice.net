/* ==========================================================================
   Royal MICE v17 — Multi-Page App Shell, Shared Navigation & Modals
   Provides seamless cross-page chrome across index, calendar, map, pipeline,
   venues, and system pages backed by ROYAL_DB + ROYAL_STATE.
   ========================================================================== */
window.ROYAL_CHROME = (() => {
  const PAGES = [
    { id: 'crm', href: 'index.html', label: 'Lead Grid' },
    { id: 'calendar', href: 'calendar.html', label: 'Calendar' },
    { id: 'map', href: 'map.html', label: 'Venue Map' },
    { id: 'pipeline', href: 'pipeline.html', label: 'Pipeline' },
    { id: 'venues', href: 'venues.html', label: '5★ Hotels' },
    { id: 'system', href: 'system.html', label: 'Backend DB' }
  ];

  function renderHeader(activePage) {
    const host = document.getElementById('sharedTopBarHost');
    if (!host) return;
    host.innerHTML = `
      <header class="glass-topbar glass-topbar-pro" id="topBar">
        <a class="brand" href="index.html" style="text-decoration:none;">
          <div class="brand-squircle" title="Royal MICE Istanbul">
            <img src="assets/logo-raw.png" alt="Royal MICE Logo" />
          </div>
          <div class="brand-text">
            <div class="brand-title-row">
              <h1>Royal MICE</h1>
              <span class="brand-edition">v20.0</span>
            </div>
          </div>
        </a>

        <nav class="glass-segmented-nav" aria-label="Main Pages">
          ${PAGES.map((p) => `<a class="nav-tab ${p.id === activePage ? 'active' : ''}" href="${p.href}">${p.label}</a>`).join('')}
        </nav>

        <div class="top-actions top-actions-pro">
          <button id="btnUndoAction" type="button" class="btn btn-glass btn-sm" title="Undo (Ctrl+Z)" disabled>↶</button>
          <button id="btnRedoAction" type="button" class="btn btn-glass btn-sm" title="Redo (Ctrl+Shift+Z)" disabled>↷</button>
          <button id="btnOpenSettings" type="button" class="btn btn-glass btn-sm" title="Scoring, Segments &amp; Backend Settings">
            <svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
            Configure
          </button>
          <button id="btnCmdPalette" type="button" class="btn btn-glass btn-sm" title="Quick Search (Ctrl+K)">⌘K</button>
          <button id="btnAddLead" type="button" class="btn btn-primary btn-sm">+ New Account</button>
        </div>
      </header>
    `;
  }

  function renderSharedModals() {
    const host = document.getElementById('sharedModalsHost');
    if (!host) return;
    host.innerHTML = `
      <!-- Spotlight Command Palette (Ctrl+K) -->
      <div class="modal" id="cmdPaletteModal" aria-hidden="true">
        <div class="cmd-card">
          <div class="cmd-input-row">
            <svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/></svg>
            <input type="text" id="cmdPaletteInput" placeholder="Search account, venue, market or jump to a page..." autocomplete="off" />
            <button type="button" class="btn btn-glass btn-sm" id="btnCloseCmdPalette">ESC</button>
          </div>
          <div class="cmd-results" id="cmdPaletteResults"></div>
        </div>
      </div>

      <!-- 360° Liquid Glass Right Dossier Drawer -->
      <aside class="glass-drawer" id="detailDrawer" aria-hidden="true">
        <div class="drawer-header">
          <div class="drawer-head-left">
            <div class="drawer-badges" id="drawerBadges"></div>
            <h2 id="drawerCompany">Organization</h2>
          </div>
          <button type="button" class="btn btn-glass btn-sm" id="btnCloseDrawer">Close</button>
        </div>
        <div class="drawer-body" id="drawerBody"></div>
      </aside>
      <div class="drawer-backdrop" id="drawerBackdrop"></div>

      <!-- Add New Lead Modal -->
      <div class="modal" id="leadModal" aria-hidden="true">
        <div class="modal-card">
          <div class="modal-head">
            <div>
              <span class="info-eyebrow">NEW MICE ACCOUNT</span>
              <h3>Add Event Organizer, Specs &amp; Direct Contacts</h3>
            </div>
            <button type="button" class="btn btn-glass btn-sm" id="btnCloseModal">Close</button>
          </div>
          <form id="leadForm" class="modal-form">
            <div class="form-grid">
              <label>Organization Name * <input required name="company" placeholder="e.g. Gulf Summit Group" /></label>
              <label>MICE Pillar
                <select name="micePillar">
                  <option value="Conferences">Conferences</option>
                  <option value="Exhibitions">Exhibitions</option>
                  <option value="Meetings">Meetings</option>
                  <option value="Incentives">Incentives</option>
                </select>
              </label>
              <label>MICE Category
                <select name="miceCategory">
                  <option value="Executive Summits & Business Forums">Executive Summits &amp; Forums</option>
                  <option value="Medical & Scientific Congresses">Medical &amp; Scientific Congresses</option>
                  <option value="Trade Exhibitions & Organizers">Trade Exhibitions &amp; Organizers</option>
                  <option value="Expo Exhibitors & Brand Stands">Expo Exhibitors &amp; Stands</option>
                  <option value="Chambers, Trade Councils & B2B Missions">Chambers &amp; B2B Missions</option>
                  <option value="Executive Training & Clinic Academies">Executive Training &amp; Clinics</option>
                  <option value="Luxury VIP Galas & Brand Launches">Luxury VIP Galas &amp; Launches</option>
                  <option value="Incentive Trips & Dealer Reward Programs">Incentive &amp; Dealer Trips</option>
                </select>
              </label>
              <label>Event Stage
                <select name="eventStage">
                  <option value="YAPACAK">YAPACAK (Confirmed)</option>
                  <option value="YAPABİLİR">YAPABİLİR (Prospect)</option>
                  <option value="YAPTI">YAPTI (5Y Proof)</option>
                </select>
              </label>
              <label>PAX Tier <input name="paxTier" placeholder="e.g. Large · 500–1,500 PAX" value="Mid · 150–400 PAX" /></label>
              <label>Room Setup <input name="roomSetup" placeholder="e.g. Plenary + 4 Breakouts" value="Plenary + Breakouts" /></label>
              <label>Budget Bracket <input name="budgetTier" placeholder="e.g. Full Turnkey ($45K–$100K)" value="Full Turnkey ($45K–$100K)" /></label>
              <label>Origin Country / City * <input required name="country" placeholder="e.g. UAE (Dubai)" /></label>
              <label>Market Segment
                <select name="segment">
                  <option value="GCC & Gulf Markets">GCC &amp; Gulf Markets</option>
                  <option value="MENA & Levant">MENA &amp; Levant</option>
                  <option value="Luxury & Real Estate VIP">Luxury &amp; Real Estate VIP</option>
                  <option value="Diplomatic & Humanitarian">Diplomatic &amp; Humanitarian</option>
                  <option value="Medical & Life Sciences">Medical &amp; Life Sciences</option>
                  <option value="Europe & UK">Europe &amp; UK</option>
                  <option value="Global & APAC">Global &amp; APAC</option>
                  <option value="Türkiye Enterprise">Türkiye Enterprise</option>
                </select>
              </label>
              <label>HQ Address <input name="hqAddress" placeholder="Street, district, city, country" /></label>
              <label>Past Venue (Nerede Yaptı?) <input name="pastVenue" placeholder="e.g. Hilton Bomonti" /></label>
              <label>Target Venue (Nerede Yapacak?) <input name="targetVenue" placeholder="e.g. Pullman Istanbul / Çırağan" /></label>
              <label>Event Title * <input required name="eventTitle" placeholder="e.g. Istanbul Investors Forum" /></label>
              <label>Event Dates <input name="eventDate" placeholder="e.g. 2027-02-15" /></label>
              <label>Decision Maker * <input required name="contactName" placeholder="e.g. Tariq Al-Mansoor" /></label>
              <label>Role / Title <input name="contactTitle" placeholder="e.g. Head of Events" /></label>
              <label>Corporate Email <input type="email" name="corpEmail" placeholder="events@company.com" /></label>
              <label>Direct Email <input type="email" name="personalEmail" placeholder="name@gmail.com" /></label>
              <label>WhatsApp (E.164) <input name="whatsapp" placeholder="+971501234567" /></label>
              <label>Instagram <input name="instagram" placeholder="https://instagram.com/..." /></label>
              <label>LinkedIn <input name="linkedin" placeholder="https://linkedin.com/company/..." /></label>
              <label>Lead Score (0–100) <input type="number" name="score" min="0" max="100" value="85" /></label>
              <label>Proof Label <input name="sourceLabel" placeholder="e.g. Official Site" /></label>
              <label>Proof URL <input name="sourceUrl" placeholder="https://..." /></label>
            </div>
            <label class="full">Production Scope &amp; AV Notes <input name="productionNeed" placeholder="Venue sourcing, AV & LED stage, Simultaneous (AR/EN/TR), 5★ Room Block" /></label>
            <label class="full">First Pitch Note <textarea name="hookTr" rows="2" placeholder="Kısa ilk temas mesajı veya RFP notu..."></textarea></label>
            <div class="modal-actions">
              <button type="button" class="btn btn-glass" id="btnCancelModal">Cancel</button>
              <button type="submit" class="btn btn-primary">Save Account</button>
            </div>
          </form>
        </div>
      </div>

      <!-- Workspace Configurator & Scoring Studio Modal -->
      <div class="modal" id="settingsModal" aria-hidden="true">
        <div class="modal-card settings-modal-card">
          <div class="modal-head">
            <div>
              <span class="info-eyebrow">WORKSPACE INFRASTRUCTURE &amp; RULES</span>
              <h3>Scoring, Segments, Currency &amp; IndexedDB Ledger</h3>
            </div>
            <button type="button" class="btn btn-glass btn-sm" id="btnCloseSettings">Close</button>
          </div>
          <div class="settings-tabs" id="settingsTabs">
            <button type="button" class="smart-pill active" data-stab="weights">Scoring Engine</button>
            <button type="button" class="smart-pill" data-stab="segments">Segments</button>
            <button type="button" class="smart-pill" data-stab="categories">Categories</button>
            <button type="button" class="smart-pill" data-stab="currency">Currency &amp; Backend DB</button>
          </div>
          <div class="settings-body" id="settingsModalBody"></div>
        </div>
      </div>

      <!-- Executive Branded Proposal / PDF Print Preview Modal -->
      <div class="modal" id="proposalModal" aria-hidden="true">
        <div class="modal-card settings-modal-card" style="max-width:780px;">
          <div class="modal-head no-print">
            <div>
              <span class="info-eyebrow">ROYAL MICE EXECUTIVE RFP PROPOSAL</span>
              <h3 id="proposalModalTitle">Proposal Preview</h3>
            </div>
            <div style="display:flex;gap:8px;">
              <button type="button" class="btn btn-emerald btn-sm" id="btnTriggerPrint">Print / Save PDF</button>
              <button type="button" class="btn btn-primary btn-sm" id="btnCopyProposalText">Copy Brief</button>
              <button type="button" class="btn btn-glass btn-sm" id="btnCloseProposal">Close</button>
            </div>
          </div>
          <div class="proposal-sheet" id="proposalSheetBody"></div>
        </div>
      </div>

      <!-- Direct Email & WhatsApp Pro Outreach Studio + Batch Blaster Modal -->
      <div class="modal" id="outreachModal" aria-hidden="true">
        <div class="modal-card outreach-modal-card">
          <div class="modal-head">
            <div>
              <span class="info-eyebrow">ROYAL MICE v19.1 PRO · DIRECT OUTREACH COCKPIT</span>
              <h3 id="outreachModalTitle">Doğrudan İletişim Stüdyosu</h3>
            </div>
            <button type="button" class="btn btn-glass btn-sm" id="btnCloseOutreachModal">Kapat</button>
          </div>
          <div class="outreach-queue-bar" id="outreachQueueHeader" hidden></div>
          <div class="outreach-modal-body" id="outreachModalBody"></div>
        </div>
      </div>

      <div class="grid-context-menu" id="gridContextMenu" hidden></div>
      <div class="toast" id="toast" role="status" aria-live="polite"></div>
    `;
  }

  function initChrome() {
    const activePage = document.body.dataset.page || 'crm';
    renderHeader(activePage);
    renderSharedModals();
  }

  return { PAGES, initChrome };
})();
