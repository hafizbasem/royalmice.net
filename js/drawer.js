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
    const segCls = window.ROYAL_SETTINGS ? window.ROYAL_SETTINGS.getSegmentBadgeClass(lead.segment) : 'badge-slate';
    const comp = S.getCompleteness(lead);

    $('#drawerBadges').innerHTML = `
      <span class="badge ${stgCls}">${stg}</span>
      <span class="badge ${S.miceBadgeClass(lead.micePillar)}">${S.esc(lead.micePillar || 'MICE')}</span>
      ${lead.workedVenueMatch ? `<span class="badge badge-brass">★ ${S.esc(lead.workedVenueMatch)}</span>` : ''}
      <span class="badge ${segCls}">${S.esc(lead.segment || 'Global')} · Score ${Number(lead.score) || 0}</span>
      <span class="badge badge-slate">${S.esc(lead.targetPriority || lead.geoRegion || '')}</span>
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

    const isMena = window.ROYAL_SETTINGS ? window.ROYAL_SETTINGS.isMenaOrGcc(lead) : (lead.geoRegion === 'GCC & Gulf' || lead.geoRegion === 'MENA & Levant');
    const prefLang = window.ROYAL_SETTINGS ? window.ROYAL_SETTINGS.getConfig().defaultPitchLang : 'AUTO';
    let curLang = (prefLang && prefLang !== 'AUTO') ? prefLang : (isMena ? 'AR' : lead.geoRegion === 'Türkiye' ? 'TR' : 'EN');
    let curChan = 'wa';

    $('#drawerBody').innerHTML = `
      <div class="drawer-section" style="background:#F8FAFC;border-radius:12px;padding:12px;border:1px solid var(--hairline);">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
          <h4 style="margin:0;">5-Year Track Record &amp; Potential (Why / How)</h4>
          <div style="display:flex;gap:5px;flex-wrap:wrap;align-items:center;">
            ${lead.turkeyProofTier ? `<span class="badge badge-will">✓ ${S.esc(lead.turkeyProofTier)}</span>` : ''}
            <span class="badge badge-blue">${S.esc(lead.recurrenceTier || 'Recurring Fit')}</span>
          </div>
        </div>
        ${Array.isArray(lead.activeYears) && lead.activeYears.length ? `<div style="display:flex;gap:4px;flex-wrap:wrap;margin-bottom:6px;">${lead.activeYears.map((y) => `<span class="badge badge-slate mono">${S.esc(y)}</span>`).join('')}</div>` : ''}
        <p style="margin:0 0 6px;font-size:12px;color:var(--ink);"><strong>2022–2026 Track Record:</strong> ${S.esc(lead.yearlyHistory || 'Verified conference/gala series')}</p>
        <p style="margin:0;font-size:12px;color:var(--emerald);"><strong>Potential &amp; Pitch Angle:</strong> ${S.esc(lead.potentialReason || lead.whyTurkey || S.inferWhyTurkey(lead))}</p>
      </div>

      <div class="drawer-section">
        <h4>MICE Classification &amp; Event Planner Specs</h4>
        <div class="planner-spec-grid">
          <div class="spec-pill-box"><span>MICE CATEGORY</span><strong>${S.esc(lead.miceCategory || '-')}</strong></div>
          <div class="spec-pill-box"><span>VENUE FORMAT</span><strong>${S.esc(lead.venueFormat || '5★ Hotel & Ballroom Events')}</strong></div>
          <div class="spec-pill-box"><span>BUYER PERSONA &amp; SERVICE</span><strong>${S.esc(lead.buyerPersona || '-')} · ${S.esc(lead.serviceDemand || '-')}</strong></div>
          <div class="spec-pill-box"><span>PAX TIER &amp; SETUP</span><strong>${S.esc(lead.paxTier || '-')} · ${S.esc(lead.roomSetup || '-')}</strong></div>
          <div class="spec-pill-box"><span>BOOKING WINDOW</span><strong>${S.esc(lead.bookingWindow || '-')} · ${S.esc(lead.budgetTier || '-')}</strong></div>
        </div>
        <div class="scope-tags" style="margin-top:8px;">
          ${(lead.rfpScope || []).map((t) => `<span class="scope-tag">${S.esc(t)}</span>`).join('')}
        </div>
        ${lead.scoreBreakdown ? `
          <div class="score-breakdown-bar">
            <span>Base <b>${lead.scoreBreakdown.base}</b></span>
            <span>Segment <b>+${lead.scoreBreakdown.segPts}</b></span>
            <span>Stage <b>+${lead.scoreBreakdown.stgPts}</b></span>
            <span>Worked Hall <b>+${lead.scoreBreakdown.hallPts}</b></span>
            <span>Contact <b>+${lead.scoreBreakdown.contactPts}</b></span>
            <span>Trust/MX <b>+${lead.scoreBreakdown.trustPts}</b></span>
            <span>Budget/Social <b>+${lead.scoreBreakdown.budgetPts + lead.scoreBreakdown.socPts}</b></span>
          </div>
        ` : ''}
      </div>

      <div class="drawer-section">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
          <h4 style="margin:0;">Interactive RFP Production Estimator</h4>
          <strong class="mono" style="color:var(--emerald);font-size:14px;" id="drawerQuoteTotal">${window.ROYAL_SETTINGS ? window.ROYAL_SETTINGS.formatCurrency(lead.budgetEstimateUsd || 45000, false) : '$' + (lead.budgetEstimateUsd || 45000)}</strong>
        </div>
        <div class="rfp-calc-grid">
          <label>PAX <input type="number" id="calcPax" min="20" max="15000" step="25" value="${lead.paxBand === 'mega' ? 1500 : lead.paxBand === 'large' ? 750 : lead.paxBand === 'vip' ? 180 : lead.paxBand === 'boutique' ? 60 : 300}" /></label>
          <label>Days <input type="number" id="calcDays" min="1" max="10" value="2" /></label>
          <label>Margin % <input type="number" id="calcMargin" min="5" max="60" value="${window.ROYAL_SETTINGS ? window.ROYAL_SETTINGS.getConfig().marginPct : 22}" /></label>
        </div>
        <div class="studio-checks" style="margin-top:8px;">
          <label><input type="checkbox" class="calc-item" value="6500" data-name="P2.6 LED Stage" checked /> P2.6 LED Stage</label>
          <label><input type="checkbox" class="calc-item" value="4200" data-name="Sound & Rigging Lighting" checked /> Sound &amp; Lighting</label>
          <label><input type="checkbox" class="calc-item" value="3800" data-name="Simultaneous Booths (AR/EN/TR)" checked /> Simultaneous (AR/EN/TR)</label>
          <label><input type="checkbox" class="calc-item" value="7500" data-name="Custom Booth / Foyer Branding" ${lead.micePillar === 'Exhibitions' ? 'checked' : ''} /> Custom Booths</label>
          <label><input type="checkbox" class="calc-item" value="90" data-per-pax="1" data-name="5★ Hotel Room Block & Catering" /> 5★ Room &amp; Catering</label>
          <label><input type="checkbox" class="calc-item" value="35" data-per-pax="1" data-name="VIP Transfers & Protocol" /> VIP Transfers</label>
        </div>
        <button class="btn btn-glass btn-sm" id="btnApplyCalcToPitch" style="margin-top:6px;">Insert Estimate into Pitch ↓</button>
        <button class="btn btn-primary btn-sm" id="btnPrintProposal" style="margin-top:6px;margin-left:6px;">Executive Proposal / PDF Sheet</button>
      </div>

      <div class="drawer-section">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
          <h4 style="margin:0;">Venues, Corridor Alternates &amp; PCO Cluster</h4>
          <button class="btn btn-glass btn-sm" id="btnFocusOnMap">${S.SVG_ICONS.pin} Locate on Map</button>
        </div>
        <div class="drawer-venue-compare">
          <div class="venue-box">
            <span>NEREDE YAPTI? (MEKÂN · YER · ADRES · TARİH · KONU)</span>
            <strong>${S.esc(lead.pastActivityVenue || lead.pastVenue || lead.venue || 'Belirtilmemiş')}</strong>
            <div style="margin-top:6px;display:flex;flex-direction:column;gap:3px;font-size:11px;color:var(--ink-secondary);line-height:1.35;">
              <div><b style="color:var(--ink);">Yer:</b> ${S.esc(lead.pastActivityLocation || 'İstanbul, Türkiye')}</div>
              <div><b style="color:var(--ink);">Adres:</b> ${S.esc(lead.pastActivityAddress || lead.hqAddress || 'İstanbul Kongre & Otel Hattı')}</div>
              <div><b style="color:var(--ink);">Tarih:</b> ${S.esc(lead.pastActivityDate || lead.eventDate || '2022–2026')}</div>
              <div><b style="color:var(--ink);">Konu:</b> ${S.esc(lead.pastActivityTopic || lead.eventTitle || lead.miceCategory || '-')}</div>
            </div>
          </div>
          <div class="venue-box target">
            <span>TARGET VENUE (HEDEF OTEL)</span>
            <strong>${S.esc(lead.targetVenue || lead.venue || 'Venue Sourcing')}</strong>
          </div>
        </div>
        ${(() => {
          const vList = Array.isArray(window.ROYAL_VENUES) ? window.ROYAL_VENUES : [];
          const curV = vList.find((x) => x.venueId === lead.primaryVenueId);
          const alts = (curV && curV.altVenueIds ? curV.altVenueIds : ['VNU-HIL-BOM', 'VNU-SWI-BSP', 'VNU-CIR-PAL'])
            .map((id) => vList.find((x) => x.venueId === id)).filter(Boolean);
          if (!alts.length) return '';
          return `<div style="margin-top:9px;">
            <span class="cell-sub" style="font-weight:700;">CORRIDOR 5★ ALTERNATIVES (1-CLICK ASSIGN OR FILTER):</span>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:5px;">
              ${alts.map((av) => `<button type="button" class="mini-btn" data-assign-vnu="${S.esc(av.venueId)}" title="${S.esc(av.capacity)}">Assign ${S.esc(av.name.split(',')[0].slice(0, 26))}</button>`).join('')}
              ${curV ? `<button type="button" class="mini-btn" onclick="window.filterByVenueId && window.filterByVenueId('${S.esc(lead.primaryVenueId)}')">All at ${S.esc(curV.name.split(',')[0].slice(0, 22))} (${curV.liveLeadCount ?? curV.leadCount ?? ''})</button>` : ''}
            </div>
          </div>`;
        })()}
        <div class="kv" style="margin-top:10px;">
          <span>HQ Address</span><strong>${S.esc(lead.hqAddress || 'Resmi sokak adresi taranıyor')}</strong>
          <span>Origin Hub</span><strong>${S.esc(lead.country)} (${S.esc(lead.originHub || '-')}) · ${S.esc(lead.language)}</strong>
          <span>Event &amp; Dates</span><strong>${S.esc(lead.eventTitle || '-')} (${S.esc(lead.eventDate || '-')})</strong>
          <span>PCO / Ecosystem</span><strong>${S.esc(lead.pcoGroup || 'Independent Brand / Organizers')}</strong>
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
        <div style="display:grid;grid-template-columns:1fr 140px;gap:8px;align-items:end;">
          <textarea id="drawerNoteInput" rows="2" style="width:100%; border:1px solid var(--hairline-strong); border-radius:8px; padding:8px; font-family:var(--font-sans); font-size:12px;" placeholder="Görüşme notu...">${S.esc(lead.notes || '')}</textarea>
          <label style="font-size:11px;font-weight:600;color:var(--ink-secondary);display:flex;flex-direction:column;gap:4px;">Next Follow-Up Date
            <input type="date" id="drawerFollowUpDate" value="${S.esc(lead.followUpDate || '')}" style="padding:6px 8px;border:1px solid var(--hairline-strong);border-radius:8px;font-size:12px;background:#fff;" />
          </label>
        </div>
        <div class="action-row" style="margin-top:8px;">
          <button class="btn btn-primary btn-sm" id="btnSaveDrawerNote">Save Notes &amp; Follow-Up</button>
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

    const recomputeQuote = () => {
      const pax = Math.max(10, Number($('#calcPax')?.value || 250));
      const days = Math.max(1, Number($('#calcDays')?.value || 2));
      const margin = Math.max(0, Number($('#calcMargin')?.value || 22));
      let baseUsd = 0;
      const chosen = [];
      $$('.calc-item:checked').forEach((chk) => {
        chosen.push(chk.dataset.name);
        const unit = Number(chk.value || 0);
        baseUsd += chk.dataset.perPax ? unit * pax * days : unit * (0.65 + 0.35 * days);
      });
      const totalUsd = Math.round(baseUsd * (1 + margin / 100));
      const formatted = window.ROYAL_SETTINGS ? window.ROYAL_SETTINGS.formatCurrency(totalUsd, false) : `$${totalUsd.toLocaleString('en-US')}`;
      if ($('#drawerQuoteTotal')) $('#drawerQuoteTotal').textContent = formatted;
      return { pax, days, formatted, chosen };
    };
    ['#calcPax', '#calcDays', '#calcMargin'].forEach((id) => $(id)?.addEventListener('input', recomputeQuote));
    $$('.calc-item').forEach((c) => c.addEventListener('change', recomputeQuote));
    recomputeQuote();

    $('#btnApplyCalcToPitch')?.addEventListener('click', () => {
      const q = recomputeQuote();
      const line = curLang === 'AR'
        ? `\n\n[تقدير الميزانية (${q.pax} مشارك / ${q.days} أيام): ${q.formatted} تشمل: ${q.chosen.join('، ')}]`
        : `\n\n[Turnkey Estimate (${q.pax} PAX / ${q.days}d): ${q.formatted} covering ${q.chosen.join(', ')}]`;
      $('#studioMsgOutput').value = $('#studioMsgOutput').value + line;
      refreshStudioLinksOnly();
    });

    const refreshStudioLinksOnly = () => {
      const msg = $('#studioMsgOutput').value;
      const waBtn = $('#btnSendStudioWa');
      if (waBtn && waNum) waBtn.href = `https://wa.me/${waNum}?text=${encodeURIComponent(msg)}`;
      const mailBtn = $('#btnSendStudioMail');
      if (mailBtn && (persMail || corpMail)) mailBtn.href = `mailto:${encodeURIComponent(persMail || corpMail)}?subject=${encodeURIComponent('Royal MICE Istanbul — ' + (lead.eventTitle || lead.company))}&body=${encodeURIComponent(msg)}`;
    };

    refreshStudio();

    $('#btnFocusOnMap').addEventListener('click', () => callbacks.onFocusMap(lead));
    $('#btnSaveDrawerNote').addEventListener('click', () => {
      lead.followUpDate = $('#drawerFollowUpDate')?.value || '';
      callbacks.onSaveNote(lead, $('#drawerNoteInput').value);
    });
    $$('[data-assign-vnu]').forEach((b) => b.addEventListener('click', () => {
      const vObj = (window.ROYAL_VENUES || []).find((x) => x.venueId === b.dataset.assignVnu);
      if (vObj && callbacks.onAssignVenue) callbacks.onAssignVenue(lead, vObj);
    }));
    $('#btnPrintProposal')?.addEventListener('click', () => {
      const q = recomputeQuote();
      if (window.openProposalPreview) window.openProposalPreview(lead, q, $('#studioMsgOutput')?.value || '');
    });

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
