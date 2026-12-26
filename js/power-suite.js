/* Royal MICE Power Suite v2.0 — Global Ctrl+K Command Palette, ICS Calendar Generator & Executive Print */
(function () {
  "use strict";

  const NAV_ITEMS = [
    { label: "B2B Decision-Maker CRM", href: "./index.html", badge: "Page" },
    { label: "Outreach & Deal Pipeline", href: "./pipeline.html", badge: "Page" },
    { label: "Istanbul MICE Venues Directory", href: "./venues.html", badge: "Page" },
    { label: "Events & Trade Fair Calendar", href: "./calendar.html", badge: "Page" },
    { label: "Geographic Intelligence Map", href: "./map.html", badge: "Page" },
    { label: "System Diagnostics & Data Sync", href: "./system.html", badge: "Page" }
  ];

  function downloadIcs(title, dateStr, notes) {
    const dt = dateStr ? new Date(dateStr) : new Date(Date.now() + 24 * 3600e3);
    const pad = (n) => String(n).padStart(2, "0");
    const fmt = (d) =>
      `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`;
    const end = new Date(dt.getTime() + 45 * 60e3);
    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//RoyalMICE//CRM PowerSuite//EN",
      "BEGIN:VEVENT",
      `UID:rm-${Date.now()}@royalmice`,
      `DTSTAMP:${fmt(new Date())}`,
      `DTSTART:${fmt(dt)}`,
      `DTEND:${fmt(end)}`,
      `SUMMARY:${(title || "MICE Client Follow-Up").replace(/[\r\n]+/g, " ")}`,
      `DESCRIPTION:${(notes || "Scheduled via Royal MICE CRM").replace(/[\r\n]+/g, " ")}`,
      "END:VEVENT",
      "END:VCALENDAR"
    ].join("\r\n");

    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "mice-followup.ics";
    a.click();
    URL.revokeObjectURL(url);
  }

  function mountPowerSuite() {
    const fab = document.createElement("div");
    fab.className = "rm-cmd-fab";
    fab.innerHTML = `
      <button class="rm-cmd-btn" id="rmOpenPalette">⌘K Search</button>
      <button class="rm-cmd-btn" id="rmOpenIcs">📅 Follow-Up .ics</button>
      <button class="rm-cmd-btn" id="rmPrint">🖨 Brief</button>
    `;

    const backdrop = document.createElement("div");
    backdrop.className = "rm-cmd-backdrop";
    backdrop.innerHTML = `<div class="rm-cmd-panel" id="rmCmdPanel"></div>`;
    const panel = backdrop.querySelector("#rmCmdPanel");

    let cachedLeads = null;
    async function loadLeads() {
      if (cachedLeads) return cachedLeads;
      try {
        const res = await fetch("./data/leads.json");
        if (res.ok) {
          const data = await res.json();
          cachedLeads = Array.isArray(data) ? data : data.leads || [];
        }
      } catch {
        cachedLeads = [];
      }
      return cachedLeads;
    }

    async function openPalette() {
      backdrop.classList.add("open");
      const leads = await loadLeads();
      panel.innerHTML = `
        <input class="rm-cmd-input" id="rmCmdInput" placeholder="Jump to page or search ${leads.length} B2B accounts..." />
        <div class="rm-cmd-list" id="rmCmdList"></div>
      `;
      const input = panel.querySelector("#rmCmdInput");
      const list = panel.querySelector("#rmCmdList");

      const render = (q) => {
        const low = (q || "").trim().toLowerCase();
        const navMatches = NAV_ITEMS.filter((n) => !low || n.label.toLowerCase().includes(low));
        const leadMatches = low
          ? leads
              .filter((l) =>
                `${l.organization || l.name || ""} ${l.segment || ""} ${l.country || ""}`.toLowerCase().includes(low)
              )
              .slice(0, 10)
          : [];

        list.innerHTML =
          navMatches
            .map(
              (n) =>
                `<a class="rm-cmd-item" href="${n.href}"><strong>${n.label}</strong><span style="font-size:11px;color:#64748b;">${n.badge}</span></a>`
            )
            .join("") +
          leadMatches
            .map(
              (l) =>
                `<a class="rm-cmd-item" href="./index.html"><span>${l.organization || l.name || "Account"}</span><span style="font-size:11px;color:#0284c7;">${l.segment || l.country || "Lead"}</span></a>`
            )
            .join("");
      };

      input.addEventListener("input", () => render(input.value));
      render("");
      setTimeout(() => input.focus(), 20);
    }

    function openIcsModal() {
      backdrop.classList.add("open");
      const defaultDate = new Date(Date.now() + 24 * 3600e3).toISOString().slice(0, 16);
      panel.innerHTML = `
        <div style="padding:18px;">
          <h3 style="margin:0 0 12px;">📅 Export Follow-Up Calendar Invite (.ics)</h3>
          <div style="display:grid;gap:10px;">
            <input id="icsTitle" placeholder="Meeting / Client Follow-Up Title" style="padding:9px;border:1px solid #cbd5e1;border-radius:8px;" />
            <input id="icsDate" type="datetime-local" value="${defaultDate}" style="padding:9px;border:1px solid #cbd5e1;border-radius:8px;" />
            <textarea id="icsNotes" rows="3" placeholder="Agenda / venue specs / outreach note..." style="padding:9px;border:1px solid #cbd5e1;border-radius:8px;"></textarea>
            <div style="display:flex;gap:8px;justify-content:flex-end;">
              <button id="icsCancel" style="padding:8px 14px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;cursor:pointer;">Cancel</button>
              <button id="icsSave" style="padding:8px 14px;border-radius:8px;border:none;background:#0284c7;color:#fff;font-weight:700;cursor:pointer;">Download .ics</button>
            </div>
          </div>
        </div>
      `;
      panel.querySelector("#icsCancel").addEventListener("click", () => backdrop.classList.remove("open"));
      panel.querySelector("#icsSave").addEventListener("click", () => {
        downloadIcs(
          panel.querySelector("#icsTitle").value,
          panel.querySelector("#icsDate").value,
          panel.querySelector("#icsNotes").value
        );
        backdrop.classList.remove("open");
      });
    }

    fab.querySelector("#rmOpenPalette").addEventListener("click", openPalette);
    fab.querySelector("#rmOpenIcs").addEventListener("click", openIcsModal);
    fab.querySelector("#rmPrint").addEventListener("click", () => window.print());

    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) backdrop.classList.remove("open");
    });

    window.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        openPalette();
      } else if (e.key === "Escape") {
        backdrop.classList.remove("open");
      }
    });

    document.body.appendChild(fab);
    document.body.appendChild(backdrop);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountPowerSuite);
  } else {
    mountPowerSuite();
  }
})();
