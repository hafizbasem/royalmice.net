/* ==========================================================================
   Royal MICE v7 — 360° Liquid Glass Right Intelligence Drawer & Outreach Studio
   ========================================================================== */
window.ROYAL_DRAWER = (() => {
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  let activeLeadId = null;

  function composeStudioMessage(l, lang, channel, modules) {
    const venue = l.targetVenue || l.pastVenue || 'İstanbul';
    const name = l.contactName && !l.contactName.includes('Desk') ? l.contactName : l.company;
    const scopeStr = modules.length ? modules.join(' + ') : 'LED Sahne, Simultane Tercüme & Otel Lojistiği';

    if (lang === 'AR') {
      if (channel === 'dm') return `مرحباً فريق ${l.company}، شاهدنا نشاطكم على المنصات ويسعدنا في Royal MICE إسطنبول دعم فعاليتكم القادمة في (${venue}) بحلول (${scopeStr}) بشكل متكامل.`;
      if (channel === 'email') return `السادة ${l.company} المحترمون،\n\nتحية طيبة من Royal MICE إسطنبول.\nنود تقديم عرض متكامل لفعاليتكم في (${venue}) يشمل: ${scopeStr}.\nيسعدنا التنسيق معكم عبر الواتساب أو تحديد اتصال سريع.\n\nمع التقدير، Royal MICE Istanbul`;
      return `السلام عليكم ${name}، نهنئكم بنجاح ${l.eventTitle || 'فعاليتكم'}! فريقنا العربي في Royal MICE إسطنبول جاهز لتنفيذ (${scopeStr}) في ${venue}.`;
    }
    if (lang === 'EN') {
      if (channel === 'dm') return `Hi ${l.company} team, we are Royal MICE Istanbul. Ahead of your upcoming ${l.eventTitle || 'Istanbul'} program (${venue}), we would love to support you turnkey with ${scopeStr}.`;
      if (channel === 'email') return `Dear ${name},\n\nGreetings from Royal MICE Istanbul.\nWe specialize in turnkey MICE production in Istanbul (${venue}), including ${scopeStr}.\nPlease let us know if we can share a tailored technical & venue proposal for your upcoming edition.\n\nBest regards,\nRoyal MICE Istanbul`;
      return `Hello ${name}, congrats on ${l.eventTitle || 'your Istanbul program'}! We are Royal MICE Istanbul and can support ${venue} with turnkey ${scopeStr}.`;
    }
    if (channel === 'dm') return `Merhaba ${l.company} ekibi, İstanbuldaki (${venue}) etkinliğiniz için Royal MICE olarak ${scopeStr} paketini tek elden sunabiliriz.`;
    if (channel === 'email') return `Sayın ${name},\n\nRoyal MICE İstanbul olarak ${venue} organizasyonunuz için ${scopeStr} kapsayan anahtar teslim prodüksiyon ve otel/simultane teklifi sunmaktan memnuniyet duyarız.\n\nSaygılarımızla,\nRoyal MICE İstanbul`;
    return `Merhaba ${name}, ${l.eventTitle || 'İstanbul etkinliğiniz'} için ${venue} lokasyonunda ${scopeStr} desteği verebiliriz.`;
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
      <span class="badge ${segCls}">${S.esc(lead.segment)} · SKOR ${Number(lead.score) || 0}/100</span>
      <span class="badge ${comp.pct >= 88 ? 'badge-will' : 'badge-brass'}">Veri %${comp.pct}</span>
      ${lead.mapCluster ? `<span class="badge badge-slate">${S.esc(lead.mapCluster)}</span>` : ''}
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
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
          <h4 style="margin:0;">Firma Adresi &amp; Mekan Kanıtları</h4>
          <button class="btn btn-glass btn-sm" id="btnFocusOnMap">${S.SVG_ICONS.pin} Haritada Göster</button>
        </div>
        <div class="drawer-venue-compare">
          <div class="venue-box">
            <span>NEREDE YAPTI? (5Y GEÇMİŞ)</span>
            <strong>${S.esc(lead.pastVenue || lead.venue || 'Belirtilmemiş')}</strong>
          </div>
          <div class="venue-box target">
            <span>NEREDE YAPACAK / YAPABİLİR?</span>
            <strong>${S.esc(lead.targetVenue || lead.venue || 'İstanbul Kongre Kümesi')}</strong>
          </div>
        </div>
        <div class="kv" style="margin-top:10px;">
          <span>Açık Adres</span><strong>${S.esc(lead.hqAddress || 'Resmi merkez adresi eksik')}</strong>
          <span>Ülke / Hub</span><strong>${S.esc(lead.country)} (${S.esc(lead.originHub || '-')}) · ${S.esc(lead.language)}</strong>
          <span>Etkinlik &amp; Tarih</span><strong>${S.esc(lead.eventTitle || '-')} (${S.esc(lead.eventDate || '-')})</strong>
          <span>Ölçek &amp; İhtiyaç</span><strong>${S.esc(lead.estimatedScale || 'Ölçek bekleniyor')} · ${S.esc(lead.productionNeed || '-')}</strong>
          <span>Neden Türkiye?</span><strong>${S.esc(lead.whyTurkey || S.inferWhyTurkey(lead))}</strong>
        </div>
        ${comp.missing.length ? `<div style="margin-top:8px;display:flex;gap:5px;flex-wrap:wrap;align-items:center;"><span style="font-size:10.5px;color:var(--ink-muted);">Tamamlanacak:</span>${comp.missing.map((m) => `<span class="badge badge-warn">${S.esc(m)}</span>`).join('')}</div>` : ''}
      </div>

      <div class="drawer-section">
        <h4>Karar Verici &amp; Doğrudan İletişim Kanalları</h4>
        <div class="kv">
          <span>İlgili Kişi</span><strong>${S.esc(lead.contactName || '-')} (${S.esc(lead.contactTitle || '-')})</strong>
          <span>Kurumsal Mail</span><strong class="mono">${S.esc(corpMail || '-')} ${lead.emailVerified && corpMail ? '✓ MX' : ''}</strong>
          <span>Bireysel Mail</span><strong class="mono" style="color:var(--sapphire);">${S.esc(persMail || 'Doğrulanmış şahsi mail yok')}</strong>
          <span>WhatsApp</span><strong class="mono">${S.esc(lead.whatsapp || '-')} ${lead.waBusiness ? '(WA Business)' : ''}</strong>
          <span>2. / Sabit Tel</span><strong class="mono">${S.esc(lead.altPhone || '-')}</strong>
        </div>
      </div>

      <div class="drawer-section">
        <h4>Sosyal Medya Hesapları &amp; Sinyaller</h4>
        <div class="social-drawer-grid">
          ${socialItems.map((it) => {
            const href = it.val ? S.socialHref(it.val, it.pf) : '#';
            const text = it.val ? S.socialDisplayHandle(it.val) : 'Tespit edilmedi';
            return `<a class="social-drawer-card ${it.val ? '' : 'empty'}" href="${S.esc(href)}" target="_blank" rel="noopener">
              <span style="display:flex;align-items:center;gap:6px;font-weight:600;">${it.icon} ${it.label}</span>
              <span class="mono" style="max-width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${S.esc(text)}</span>
            </a>`;
          }).join('')}
        </div>
        ${lead.socialSignals ? `<p style="margin:10px 0 0; font-size:11.5px; color:var(--ink-secondary);"><strong>Sosyal Sinyal:</strong> ${S.esc(lead.socialSignals)}</p>` : ''}
      </div>

      <div class="drawer-section">
        <h4>Royal MICE Teklif &amp; Mesaj Stüdyosu</h4>
        <div class="studio-pills">
          ${['AR', 'TR', 'EN'].map((lg) => `<button class="smart-pill studio-lang ${curLang === lg ? 'active' : ''}" data-lang="${lg}">${lg === 'AR' ? 'Arapça (AR)' : lg === 'TR' ? 'Türkçe (TR)' : 'İngilizce (EN)'}</button>`).join('')}
          <button class="smart-pill studio-chan active" data-chan="wa">WhatsApp</button>
          <button class="smart-pill studio-chan" data-chan="dm">IG/TikTok DM</button>
          <button class="smart-pill studio-chan" data-chan="email">E-posta</button>
        </div>
        <div class="studio-checks">
          <label><input type="checkbox" class="studio-mod" value="P2.6 LED Sahne & Ses" checked /> LED Sahne/AV</label>
          <label><input type="checkbox" class="studio-mod" value="AR-TR-EN Simultane Tercüme" checked /> Simultane</label>
          <label><input type="checkbox" class="studio-mod" value="5★ Otel & VIP Transfer" /> Otel &amp; VIP Transfer</label>
          <label><input type="checkbox" class="studio-mod" value="Özel Fuar Standı" /> Fuar Standı</label>
        </div>
        <textarea id="studioMsgOutput" rows="4" style="width:100%; border:1px solid var(--brass-border); background:#FFFCF4; border-radius:10px; padding:10px; font-size:12.5px; color:var(--ink);"></textarea>
        <div class="action-row" style="margin-top:8px;">
          <button class="btn btn-glass btn-sm" id="btnCopyStudioMsg">Metni Kopyala</button>
          ${waNum ? `<a class="btn btn-emerald btn-sm" id="btnSendStudioWa" href="#" target="_blank" rel="noopener">WhatsApp'ta Gönder</a>` : ''}
          ${(persMail || corpMail) ? `<a class="btn btn-primary btn-sm" id="btnSendStudioMail" href="#">E-posta İle Aç</a>` : ''}
        </div>
      </div>

      <div class="drawer-section">
        <h4>Doğrulanmış Kanıt Kaynakları (${srcs.length}) &amp; Ekip Notları</h4>
        <div class="source-chips" style="margin-bottom:10px;">
          ${srcs.map((s) => `<a class="source-chip" href="${S.esc(s.url)}" target="_blank" rel="noopener" title="${S.esc(s.url)}">${S.esc(s.label)} ↗</a>`).join('') || '<span class="cell-sub">Henüz doğrulanmış link eklenmemiş</span>'}
        </div>
        <textarea id="drawerNoteInput" rows="2" style="width:100%; border:1px solid var(--hairline-strong); border-radius:8px; padding:8px; font-family:var(--font-sans); font-size:12px;">${S.esc(lead.notes || '')}</textarea>
        <div class="action-row" style="margin-top:8px;">
          <button class="btn btn-primary btn-sm" id="btnSaveDrawerNote">Notu Kaydet</button>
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
    $('#btnCopyStudioMsg').addEventListener('click', () => window.copyText($('#studioMsgOutput').value, 'Teklif metni kopyalandı'));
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

  return { open, close, getActiveId: () => activeLeadId };
})();
