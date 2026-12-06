/* ==========================================================================
   Royal MICE v8 — 360° Organizer Dossier Drawer & RFP Pitch Studio
   ========================================================================== */
window.ROYAL_DRAWER = (() => {
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  let activeLeadId = null;

  function composeStudioMessage(l, lang, channel, modules) {
    const venue = l.targetVenue || l.pastVenue || 'İstanbul';
    const name = l.contactName && !l.contactName.includes('Desk') ? l.contactName : l.company;
    const scopeStr = modules.length ? modules.join(' + ') : 'Venue Sourcing, AV & LED Stage, Simultaneous Translation & VIP Room Block';

    if (lang === 'AR') {
      if (channel === 'dm') return `مرحباً فريق ${l.company}، نتابع استعداداتكم لبرنامج (${venue}) ويسعدنا في Royal MICE إسطنبول تقديم حلول (${scopeStr}) بشكل متكامل.`;
      if (channel === 'email') return `السادة ${l.company} المحترمون،\n\nتحية طيبة من Royal MICE إسطنبول.\nنقدم لكم خدمات الإنتاج وتنظيم المعارض والمؤتمرات في إسطنبول (${venue}) شاملة: ${scopeStr}.\nيسعدنا إرسال عرض فني ومالي مخصص لنسختكم القادمة.\n\nمع التحية،\nRoyal MICE Istanbul`;
      return `السلام عليكم ${name}، تحية من فريق Royal MICE إسطنبول — يسعدنا دعم برنامج ${l.eventTitle || l.company} في ${venue} بباقة (${scopeStr}).`;
    }
    if (lang === 'EN') {
      if (channel === 'dm') return `Hi ${l.company} team, Royal MICE Istanbul here — ahead of ${l.eventTitle || 'your upcoming Istanbul program'} (${venue}), we can handle ${scopeStr} on a turnkey basis.`;
      if (channel === 'email') return `Dear ${name},\n\nGreetings from Royal MICE Istanbul.\nWe specialize in turnkey MICE & DMC production across Istanbul (${venue}), covering ${scopeStr}.\nWould be glad to share venue options and an itemized RFP production budget for your upcoming edition.\n\nBest regards,\nRoyal MICE Istanbul`;
      return `Hello ${name}, Royal MICE Istanbul reaching out ahead of ${l.eventTitle || 'your Istanbul program'} at ${venue} — happy to support turnkey ${scopeStr}.`;
    }
    if (channel === 'dm') return `Merhaba ${l.company} ekibi, İstanbul ${venue} programınız için ${scopeStr} kalemlerini tek elden Royal MICE olarak üstlenebiliriz.`;
    if (channel === 'email') return `Sayın ${name},\n\nRoyal MICE İstanbul olarak ${venue} lokasyonundaki ${l.eventTitle || 'etkinliğiniz'} için ${scopeStr} kapsayan anahtar teslim prodüksiyon ve DMC teklifi sunmak isteriz.\n\nSaygılarımızla,\nRoyal MICE İstanbul`;
    return `Merhaba ${name}, ${l.eventTitle || 'İstanbul programınız'} için ${venue} lokasyonunda ${scopeStr} çözümleriyle destek verebiliriz.`;
  }

  function open(lead, callbacks) {
    if (!lead) return;
    const S = window.ROYAL_STORE;
    activeLeadId = lead.id;

    const stg = S.normalizeStage(lead);
    const stgCls = stg === 'YAPACAK' ? 'badge-will' : stg === 'YAPABİLİR' ? 'badge-can' : 'badge-did';
    const segCls = lead.segment === 'P0-ARAP' ? 'badge-brass' : lead.segment === 'P1-YABANCI' ? 'badge-blue' : 'badge-slate';
    const comp = S.getCompleteness(lead);

    $('#drawerBadges').innerHTML = `
      <span class="badge ${stgCls}">${stg}</span>
      <span class="badge ${S.miceBadgeClass(lead.micePillar)}">${S.esc(lead.micePillar || 'MICE')}</span>
      ${lead.workedVenueMatch ? `<span class="badge badge-brass">★ ${S.esc(lead.workedVenueMatch)}</span>` : ''}
      <span class="badge ${segCls}">${S.esc(lead.segment)} · Score ${Number(lead.score) || 0}</span>
      <span class="badge ${comp.pct >= 88 ? 'badge-will' : 'badge-brass'}">Readiness %${comp.pct}</span>
    `;
    $('#drawerCompany').textContent = lead.company;

    const corpMail = lead.corpEmail || lead.email || '';
    const persMail = lead.personalEmail || '';
    const waNum = S.cleanPhone(lead.whatsapp);
    const srcs = S.getSources(lead);
    const socialItems = [
      { label: 'Instagram', icon: S.SVG_ICONS.ig, val: lead.instagram, pf: 'ig' },
      { label: 'TikTok', icon: S.SVG_ICONS.tt, val: lead.tiktok, pf: 'tt' },
      { label: 'Facebook', icon: S.SVG_ICONS.fb, val: lead.facebook, pf: 'fb' },
      { label: 'LinkedIn', icon: S.SVG_ICONS.li, val: lead.linkedin, pf: 'li' },
      { label: 'YouTube', icon: S.SVG_ICONS.yt, val: lead.youtube, pf: 'yt' },
      { label: 'X / Twitter', icon: S.SVG_ICONS.x, val: lead.xAccount, pf: 'x' }
    ];

    let curLang = lead.segment === 'P0-ARAP' ? 'AR' : lead.segment === 'P2-TR' ? 'TR' : 'EN';
    let curChan = 'wa';

    $('#drawerBody').innerHTML = `
      <div class="drawer-section">
        <h4>MICE Classification &amp; Event Planner Specs</h4>
        <div class="planner-spec-grid">
          <div class="spec-pill-box"><span>MICE CATEGORY</span><strong>${S.esc(lead.miceCategory || '-')}</strong></div>
          <div class="spec-pill-box"><span>PAX TIER</span><strong>${S.esc(lead.paxTier || 'Mid · 150–400 PAX')}</strong></div>
          <div class="spec-pill-box"><span>ROOM SETUP</span><strong>${S.esc(lead.roomSetup || 'Plenary + Breakouts')}</strong></div>
          <div class="spec-pill-box"><span>BUDGET &amp; LEAD TIME</span><strong>${S.esc(lead.budgetTier || 'Tier 2')} · ${S.esc(lead.leadTime || '3–6 Mo')}</strong></div>
        </div>
        <div class="scope-tags" style="margin-top:8px;">
          ${(lead.rfpScope || []).map((t) => `<span class="scope-tag">${S.esc(t)}</span>`).join('')}
        </div>
      </div>

      <div class="drawer-section">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
          <h4 style="margin:0;">Venues &amp; HQ Address</h4>
          <button class="btn btn-glass btn-sm" id="btnFocusOnMap">${S.SVG_ICONS.pin} Locate on Map</button>
        </div>
        <div class="drawer-venue-compare">
          <div class="venue-box">
            <span>PAST VENUE (NEREDE YAPTI?)</span>
            <strong>${S.esc(lead.pastVenue || lead.venue || 'Belirtilmemiş')}</strong>
          </div>
          <div class="venue-box target">
            <span>TARGET VENUE (NEREDE YAPACAK?)</span>
            <strong>${S.esc(lead.targetVenue || lead.venue || 'Venue Sourcing')}</strong>
          </div>
        </div>
        <div class="kv" style="margin-top:10px;">
          <span>HQ Address</span><strong>${S.esc(lead.hqAddress || 'Resmi sokak adresi taranıyor')}</strong>
          <span>Origin Hub</span><strong>${S.esc(lead.country)} (${S.esc(lead.originHub || '-')}) · ${S.esc(lead.language)}</strong>
          <span>Event &amp; Dates</span><strong>${S.esc(lead.eventTitle || '-')} (${S.esc(lead.eventDate || '-')})</strong>
          <span>Scale Notes</span><strong>${S.esc(lead.estimatedScale || '—')}</strong>
          <span>Why Istanbul?</span><strong>${S.esc(lead.whyTurkey || S.inferWhyTurkey(lead))}</strong>
        </div>
      </div>

      <div class="drawer-section">
        <h4>Decision Maker &amp; Direct Contacts</h4>
        <div class="kv">
          <span>Contact</span><strong>${S.esc(lead.contactName || '-')} (${S.esc(lead.contactTitle || '-')})</strong>
          <span>Corp Email</span><strong class="mono">${S.esc(corpMail || '—')} ${lead.emailVerified && corpMail ? '✓ MX' : ''}</strong>
          <span>Direct Email</span><strong class="mono" style="color:var(--sapphire);">${S.esc(persMail || '—')}</strong>
          <span>WhatsApp</span><strong class="mono">${S.esc(lead.whatsapp || '—')} ${lead.waBusiness ? '(WA Biz)' : ''}</strong>
          <span>Office Line</span><strong class="mono">${S.esc(lead.altPhone || '—')}</strong>
        </div>
      </div>

      <div class="drawer-section">
        <h4>Social Channels &amp; Signals</h4>
        <div class="social-drawer-grid">
          ${socialItems.map((it) => {
            const href = it.val ? S.socialHref(it.val, it.pf) : '#';
            const text = it.val ? S.socialDisplayHandle(it.val) : '—';
            return `<a class="social-drawer-card ${it.val ? '' : 'empty'}" href="${S.esc(href)}" target="_blank" rel="noopener">
              <span style="display:flex;align-items:center;gap:6px;font-weight:600;">${it.icon} ${it.label}</span>
              <span class="mono" style="max-width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${S.esc(text)}</span>
            </a>`;
          }).join('')}
        </div>
        ${lead.socialSignals ? `<p style="margin:10px 0 0; font-size:11.5px; color:var(--ink-secondary);"><strong>Signal:</strong> ${S.esc(lead.socialSignals)}</p>` : ''}
      </div>

      <div class="drawer-section">
        <h4>Outreach &amp; RFP Pitch Studio</h4>
        <div class="studio-pills">
          ${['AR', 'TR', 'EN'].map((lg) => `<button class="smart-pill studio-lang ${curLang === lg ? 'active' : ''}" data-lang="${lg}">${lg === 'AR' ? 'Arabic (AR)' : lg === 'TR' ? 'Türkçe (TR)' : 'English (EN)'}</button>`).join('')}
          <button class="smart-pill studio-chan active" data-chan="wa">WhatsApp</button>
          <button class="smart-pill studio-chan" data-chan="dm">IG / TikTok DM</button>
          <button class="smart-pill studio-chan" data-chan="email">RFP Email</button>
        </div>
        <div class="studio-checks">
          <label><input type="checkbox" class="studio-mod" value="AV & P2.6 LED Stage" checked /> AV &amp; LED Stage</label>
          <label><input type="checkbox" class="studio-mod" value="Simultaneous (AR/EN/TR)" checked /> Simultaneous</label>
          <label><input type="checkbox" class="studio-mod" value="5★ Room Block & VIP Transfers" /> 5★ Room Block &amp; VIP</label>
          <label><input type="checkbox" class="studio-mod" value="Custom Booth Fabrication" /> Custom Booth</label>
        </div>
        <textarea id="studioMsgOutput" rows="4" style="width:100%; border:1px solid var(--brass-border); background:#FFFCF4; border-radius:10px; padding:10px; font-size:12.5px; color:var(--ink);"></textarea>
        <div class="action-row" style="margin-top:8px;">
          <button class="btn btn-glass btn-sm" id="btnCopyStudioMsg">Copy Pitch</button>
          ${waNum ? `<a class="btn btn-emerald btn-sm" id="btnSendStudioWa" href="#" target="_blank" rel="noopener">Send via WhatsApp</a>` : ''}
          ${(persMail || corpMail) ? `<a class="btn btn-primary btn-sm" id="btnSendStudioMail" href="#">Open RFP Mail</a>` : ''}
        </div>
      </div>

      <div class="drawer-section">
        <h4>Proof Sources (${srcs.length}) &amp; Planner Notes</h4>
        <div class="source-chips" style="margin-bottom:10px;">
          ${srcs.map((s) => `<a class="source-chip" href="${S.esc(s.url)}" target="_blank" rel="noopener" title="${S.esc(s.url)}">${S.esc(s.label)} ↗</a>`).join('') || '<span class="cell-sub">Link bulunmuyor</span>'}
        </div>
        <textarea id="drawerNoteInput" rows="2" style="width:100%; border:1px solid var(--hairline-strong); border-radius:8px; padding:8px; font-family:var(--font-sans); font-size:12px;">${S.esc(lead.notes || '')}</textarea>
        <div class="action-row" style="margin-top:8px;">
          <button class="btn btn-primary btn-sm" id="btnSaveDrawerNote">Save Notes</button>
        </div>
      </div>
    `;

    const refreshStudio = () => {
      const mods = $$('.studio-mod:checked').map((x) => x.value);
      const msg = composeStudioMessage(lead, curLang, curChan, mods);
      const box = $('#studioMsgOutput');
      box.value = msg;
      box.style.direction = curLang === 'AR' ? 'rtl' : 'ltr';
      box.style.textAlign = curLang === 'AR' ? 'right' : 'left';
      const waBtn = $('#btnSendStudioWa');
      if (waBtn && waNum) waBtn.href = `https://wa.me/${waNum}?text=${encodeURIComponent(msg)}`;
      const mailBtn = $('#btnSendStudioMail');
      if (mailBtn && (persMail || corpMail)) mailBtn.href = `mailto:${encodeURIComponent(persMail || corpMail)}?subject=${encodeURIComponent('Royal MICE Istanbul — ' + (lead.eventTitle || lead.company))}&body=${encodeURIComponent(msg)}`;
    };

    $$('.studio-lang').forEach((b) => b.addEventListener('click', () => {
      $$('.studio-lang').forEach((x) => x.classList.remove('active'));
      b.classList.add('active'); curLang = b.dataset.lang; refreshStudio();
    }));
    $$('.studio-chan').forEach((b) => b.addEventListener('click', () => {
      $$('.studio-chan').forEach((x) => x.classList.remove('active'));
      b.classList.add('active'); curChan = b.dataset.chan; refreshStudio();
    }));
    $$('.studio-mod').forEach((c) => c.addEventListener('change', refreshStudio));
    $('#btnCopyStudioMsg').addEventListener('click', () => window.copyText($('#studioMsgOutput').value, 'Pitch metni kopyalandı'));
    refreshStudio();

    $('#btnFocusOnMap').addEventListener('click', () => callbacks.onFocusMap(lead));
    $('#btnSaveDrawerNote').addEventListener('click', () => callbacks.onSaveNote(lead, $('#drawerNoteInput').value));

    $('#detailDrawer').classList.add('open');
    $('#detailDrawer').setAttribute('aria-hidden', 'false');
    $('#drawerBackdrop').classList.add('open');
  }

  function close() {
    $('#detailDrawer').classList.remove('open');
    $('#detailDrawer').setAttribute('aria-hidden', 'true');
    $('#drawerBackdrop').classList.remove('open');
    activeLeadId = null;
  }

  return { open, close, composeStudioMessage, getActiveId: () => activeLeadId };
})();
