/* ==========================================================================
   Royal MICE v6 — Sales Kanban Pipeline & Infrastructure Telemetry
   ========================================================================== */
window.ROYAL_PIPELINE = (() => {
  const LANES = [
    { id: 'Yeni Keşif', title: 'Yeni Keşif', color: '#64748B' },
    { id: 'Doğrulandı', title: 'Doğrulandı', color: '#1D4ED8' },
    { id: 'DM / Sosyal Atıldı', title: 'DM / Sosyal Atıldı', color: '#0284C7' },
    { id: 'WhatsApp Atıldı', title: 'WhatsApp Atıldı', color: '#047857' },
    { id: 'Mail Atıldı', title: 'Mail Atıldı', color: '#0F766E' },
    { id: 'Görüşmede', title: 'Görüşmede', color: '#9A7414' },
    { id: 'Teklif Verildi', title: 'Teklif Verildi', color: '#B45309' },
    { id: 'Anlaşıldı', title: 'Anlaşıldı (Kazanç)', color: '#15803D' }
  ];

  function renderKanban(leadsList, onMoveStatus) {
    const board = document.getElementById('kanbanBoard');
    if (!board) return;
    const esc = window.esc || ((s) => String(s || ''));
    const stgOf = (l) => (window.normalizeStage ? window.normalizeStage(l) : l.eventStage || 'YAPTI');

    board.innerHTML = LANES.map((lane) => {
      const items = leadsList.filter((l) => (l.status || 'Yeni Keşif') === lane.id);
      const preview = items.slice(0, 35);
      return `
        <div class="kanban-col" data-lane="${esc(lane.id)}">
          <div class="kanban-col-head">
            <span class="kanban-dot" style="background:${lane.color};"></span>
            <strong>${esc(lane.title)}</strong>
            <span class="pill-count">${items.length}</span>
          </div>
          <div class="kanban-cards">
            ${preview.map((l) => {
              const stg = stgOf(l);
              const stgCls = stg === 'YAPACAK' ? 'badge-will' : stg === 'YAPABİLİR' ? 'badge-can' : 'badge-did';
              const waNum = String(l.whatsapp || '').replace(/[^\d]/g, '');
              return `
                <article class="kanban-card" draggable="true" data-lead-id="${esc(l.id)}">
                  <div class="k-card-top">
                    <span class="badge ${stgCls}">${stg}</span>
                    <span class="score-pill score-high" style="font-size:10.5px;padding:1px 6px;">${l.score || 0}</span>
                  </div>
                  <strong class="k-card-title" onclick="openDrawer('${esc(l.id)}')">${esc(l.company)}</strong>
                  <span class="k-card-sub">${esc(l.country)} · ${esc(l.targetVenue || l.pastVenue || 'İstanbul')}</span>
                  <div class="k-card-meta">
                    ${waNum ? '<span class="badge badge-will">WA</span>' : ''}
                    ${l.instagram ? '<span class="badge badge-blue">IG</span>' : ''}
                    ${l.personalEmail ? '<span class="badge badge-brass">Direkt Mail</span>' : ''}
                  </div>
                  <div class="k-card-actions">
                    <button class="mini-btn" onclick="openDrawer('${esc(l.id)}')">360°</button>
                    <select class="inline-status k-move-sel" data-k-id="${esc(l.id)}">
                      ${LANES.map((x) => `<option value="${esc(x.id)}" ${x.id === lane.id ? 'selected' : ''}>${esc(x.title)}</option>`).join('')}
                    </select>
                  </div>
                </article>
              `;
            }).join('')}
            ${items.length > 35 ? `<div class="k-more-note">+${items.length - 35} kayıt daha (Tablodan filtreleyin)</div>` : ''}
          </div>
        </div>
      `;
    }).join('');

    board.querySelectorAll('.k-move-sel').forEach((sel) => {
      sel.addEventListener('change', (e) => onMoveStatus(e.target.getAttribute('data-k-id'), e.target.value));
    });

    board.querySelectorAll('.kanban-card').forEach((card) => {
      card.addEventListener('dragstart', (e) => {
        e.dataTransfer.setData('text/plain', card.getAttribute('data-lead-id'));
      });
    });
    board.querySelectorAll('.kanban-col').forEach((col) => {
      col.addEventListener('dragover', (e) => { e.preventDefault(); col.classList.add('drag-over'); });
      col.addEventListener('dragleave', () => col.classList.remove('drag-over'));
      col.addEventListener('drop', (e) => {
        e.preventDefault();
        col.classList.remove('drag-over');
        const id = e.dataTransfer.getData('text/plain');
        const targetLane = col.getAttribute('data-lane');
        if (id && targetLane) onMoveStatus(id, targetLane);
      });
    });
  }

  function renderInfraTelemetry(allLeads) {
    const el = document.getElementById('infraTelemetryGrid');
    if (!el) return;
    const total = Math.max(1, allLeads.length);
    const metrics = [
      { label: 'Tam Açık Adres', count: allLeads.filter((l) => l.hqAddress).length, desc: 'Merkez / İstanbul şube sokağı doğrulandı' },
      { label: 'DNS MX E-posta', count: allLeads.filter((l) => l.emailVerified).length, desc: 'nslookup -type=mx sunucu doğrulaması' },
      { label: 'Bireysel / Direkt Mail', count: allLeads.filter((l) => l.personalEmail).length, desc: 'Yetkili kişi veya direkt ekip hattı' },
      { label: 'Instagram Profili', count: allLeads.filter((l) => l.instagram).length, desc: 'Bio/WA ve etkinlik reel takibi hazır' },
      { label: 'Facebook & Meta Sinyali', count: allLeads.filter((l) => l.facebook).length, desc: 'Sayfa şeffaflığı ve reklam kütüphanesi' },
      { label: 'TikTok & LinkedIn & YT', count: allLeads.filter((l) => l.tiktok || l.linkedin || l.youtube).length, desc: 'Karar verici ve video medya izleri' },
      { label: 'Coğrafi Koordinat (Harita)', count: allLeads.filter((l) => l.mapLat && l.originLat).length, desc: 'İstanbul + Global kaynak hub koordinatı' },
      { label: 'Çift+ Kanıt Kaynağı', count: allLeads.filter((l) => (l.sources || []).length >= 2).length, desc: 'En az 2 bağımsız doğrulama linki' }
    ];

    el.innerHTML = metrics.map((m) => {
      const pct = Math.round((m.count / total) * 100);
      return `<div class="infra-card">
        <div class="infra-top">
          <strong>${m.label}</strong>
          <span class="mono" style="font-weight:700;color:var(--emerald);">${m.count} / ${allLeads.length} (%${pct})</span>
        </div>
        <div class="cluster-track" style="margin:6px 0;"><div class="cluster-fill" style="width:${pct}%;background:#047857;"></div></div>
        <span class="cell-sub">${m.desc}</span>
      </div>`;
    }).join('');
  }

  return { renderKanban, renderInfraTelemetry };
})();
