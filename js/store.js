/* ==========================================================================
   Royal MICE v7 — Data Store, Completeness Engine, Columns & Export Utilities
   ========================================================================== */
window.ROYAL_STORE = (() => {
  const STORAGE_KEY = 'royal_mice_v7_leads_cache';
  const LEGACY_V6_KEY = 'royal_mice_v6_leads_cache';
  const COLS_STORAGE_KEY = 'royal_mice_v7_visible_cols';
  const DENSITY_STORAGE_KEY = 'royal_mice_v7_density';

  const STATUSES = [
    'Yeni Keşif', 'Doğrulandı', 'DM / Sosyal Atıldı', 'WhatsApp Atıldı',
    'Mail Atıldı', 'Görüşmede', 'Teklif Verildi', 'Anlaşıldı', 'Arşiv'
  ];

  const VAGUE_VENUES = new Set([
    'istanbul', 'istanbul, türkiye', 'istanbul, turkey', 'istanbul (hedef)',
    'belirlenecek', 'turkey', 'türkiye', 'riyadh, saudi arabia', 'dubai, uae',
    'amman, jordan', 'cairo, egypt', 'doha, qatar', 'beirut, lebanon', 'london, uk',
    'şişli, istanbul', 'kadıköy, istanbul', 'taksim, istanbul', 'beşiktaş, istanbul'
  ]);
  const SPECIFIC_RE = /ifm|tüyap|tuyap|hilton|wyndham|swiss|cvk|lütfi|lutfi|haliç|halic|fairmont|raffles|shangri|çırağan|ciragan|marriott|sheraton|polat|crowne|wow |kempinski|conrad|pullman|radisson|titanic|divan|intercontinental|four seasons|mandarin|peninsula|jw |zorlu|tersane|bomonti|icec|cnr|yenikapı|yenikapi|tekno|üniversite|university|palace|kongre|expo center|fuar merkezi/i;

  const esc = (v) => String(v ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  window.esc = esc;

  const cleanPhone = (p) => String(p || '').replace(/[^\d]/g, '');

  const SVG_ICONS = {
    ig: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg>',
    tt: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M9 12a4 4 0 1 0 4 4V4a5 5 0 0 0 5 5"/></svg>',
    fb: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/></svg>',
    li: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 11v5M8 8v.01M12 16v-5a2 2 0 0 1 4 0v5"/></svg>',
    yt: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="2.5" y="5.5" width="19" height="13" rx="4"/><path d="M10 9l5 3-5 3V9z" fill="currentColor" stroke="none"/></svg>',
    x: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 4l16 16M20 4L4 20"/></svg>',
    wa: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M21 11.5a8.5 8.5 0 0 1-12.4 7.5L3 20.5l1.5-5.3A8.5 8.5 0 1 1 21 11.5z"/></svg>',
    mail: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>',
    pin: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M12 21s-6-5.5-6-11a6 6 0 1 1 12 0c0 5.5-6 11-6 11z"/><circle cx="12" cy="10" r="2.2"/></svg>'
  };

  function isBlank(v) {
    const s = String(v || '').trim();
    return !s || s === '—' || s === '-' || s === 'N/A' || s === 'Yok';
  }

  function isVagueVenue(v) {
    const s = String(v || '').trim().toLowerCase();
    if (!s || s.length < 6 || s === '—' || s === '-') return true;
    if (VAGUE_VENUES.has(s)) return true;
    if (/belirlenecek|\/ istanbul|hedef|çeşitli|various/.test(s)) return !SPECIFIC_RE.test(s);
    return false;
  }

  function normalizeSource(s) {
    if (typeof s === 'string') {
      const u = s.trim();
      if (!u.startsWith('http')) return null;
      try {
        return { label: new URL(u).hostname.replace(/^www\./, ''), url: u };
      } catch (_) {
        return { label: 'Kaynak', url: u };
      }
    }
    if (s && typeof s === 'object' && s.url) {
      const u = String(s.url).trim();
      let lbl = String(s.label || '').trim();
      if (!lbl || lbl === 'undefined') {
        try { lbl = new URL(u).hostname.replace(/^www\./, ''); } catch (_) { lbl = 'Kaynak'; }
      }
      return { label: lbl, url: u };
    }
    return null;
  }

  function getSources(l) {
    return (l.sources || []).map(normalizeSource).filter((x) => x && x.url && x.url.startsWith('http'));
  }

  function getCompleteness(l) {
    const missing = [];
    let pts = 0;
    const hasHq = !isBlank(l.hqAddress) && String(l.hqAddress).trim().length >= 12;
    if (hasHq) pts += 15; else missing.push('Açık Adres');

    const hasPast = !isVagueVenue(l.pastVenue);
    if (hasPast) pts += 12; else missing.push('Nerede Yaptı');

    const hasTarget = !isVagueVenue(l.targetVenue);
    if (hasTarget) pts += 13; else missing.push('Nerede Yapacak');

    if (!isBlank(l.corpEmail) || !isBlank(l.email)) pts += 12; else missing.push('Kurumsal Mail');
    if (!isBlank(l.personalEmail) || cleanPhone(l.whatsapp).length >= 7) pts += 12; else missing.push('WA / Direkt Mail');

    if (l.instagram || l.tiktok || l.facebook || l.linkedin || l.youtube) pts += 12; else missing.push('Sosyal Medya');

    const hasScale = !isBlank(l.estimatedScale) && !isBlank(l.productionNeed);
    if (hasScale) pts += 12; else missing.push('Ölçek & Detay');

    const srcs = getSources(l);
    if (srcs.length >= 2) pts += 12;
    else {
      if (srcs.length === 1) pts += 6;
      missing.push('2+ Kanıt Kaynağı');
    }

    return {
      pct: Math.min(100, pts),
      missing,
      hasHq, hasPast, hasTarget, hasScale,
      srcCount: srcs.length
    };
  }

  function normalizeStage(l) {
    if (l.eventStage) {
      const s = String(l.eventStage).toUpperCase();
      if (s.includes('YAPACAK')) return 'YAPACAK';
      if (s.includes('YAPAB')) return 'YAPABİLİR';
      if (s.includes('YAPTI')) return 'YAPTI';
    }
    const d = String(l.eventDate || '');
    if (/2027|2026-12|aralık 2026|dec 2026/i.test(d)) return 'YAPACAK';
    if (/potansiyel|aday|roadshow|planlan|yakında/i.test(d)) return 'YAPABİLİR';
    return 'YAPTI';
  }
  window.normalizeStage = normalizeStage;

  function getTimeBucket(l) {
    const stage = normalizeStage(l);
    const d = String(l.eventDate || '');
    if (stage === 'YAPABİLİR' && !/2026-12|2027/.test(d)) return 'POTENTIAL';
    if (/2027/.test(d)) return '2027';
    if (/2026-12|aralık 2026|dec 2026/i.test(d)) return '2026-12';
    if (/2026/.test(d)) return '2026-PAST';
    if (/2025/.test(d)) return '2025';
    if (/2024/.test(d)) return '2024';
    if (/2021|2022|2023/.test(d)) return '2021-2023';
    return stage === 'YAPABİLİR' ? 'POTENTIAL' : '2026-PAST';
  }

  function getVenueCluster(l) {
    const txt = `${l.pastVenue || ''} ${l.targetVenue || ''} ${l.venue || ''} ${l.hqAddress || ''}`.toLowerCase();
    if (/bomonti|şişli|sisli|harbiye|icc|lütfi|lutfi|cevahir|taksim|talimhane|grand hyatt|conrad|divan|marriott|levent|wyndham|maslak|fairmont|zorlu/.test(txt)) return 'Kongre Vadisi / Şişli / Levent';
    if (/ifm|fuar|tüyap|tuyap|pullman|wow|ataköy|atakoy|havaliman|cnr|yeşilköy|yesilkoy|basın ekspres|basin ekspres/.test(txt)) return 'İFM / Fuar / Ataköy';
    if (/çırağan|ciragan|swiss|bosphorus|boğaz|bogaz|mandarin|shangri|four seasons|kempinski|tarabya|esma sultan|sait halim|ortaköy|beşiktaş/.test(txt)) return 'Boğaz & VIP Oteller';
    if (/haliç|halic|tersane|golden horn|rixos|sütlüce|sutluce/.test(txt)) return 'Haliç & Tersane';
    return 'Anadolu Yakası & Diğer';
  }

  function socialDisplayHandle(urlOrHandle) {
    const raw = String(urlOrHandle || '').trim();
    if (!raw) return '';
    if (raw.startsWith('@')) return raw;
    try {
      const u = new URL(raw.startsWith('http') ? raw : `https://${raw}`);
      const parts = u.pathname.split('/').filter(Boolean);
      if (parts.length === 0) return u.hostname;
      const last = parts[parts.length - 1];
      return parts[0].startsWith('@') ? parts[0] : `@${last}`;
    } catch (_) {
      return raw;
    }
  }

  function socialHref(urlOrHandle, platform) {
    const raw = String(urlOrHandle || '').trim();
    if (!raw) return '';
    if (/^https?:\/\//i.test(raw)) return raw;
    const clean = raw.replace(/^@/, '');
    const bases = {
      ig: `https://www.instagram.com/${clean}/`,
      tt: `https://www.tiktok.com/@${clean}`,
      fb: `https://www.facebook.com/${clean}`,
      li: `https://www.linkedin.com/company/${clean}/`,
      yt: `https://www.youtube.com/@${clean}`,
      x: `https://x.com/${clean}`
    };
    return bases[platform] || raw;
  }

  function renderSocialChip(urlOrHandle, platform, iconSvg, emptyLabel = '—') {
    const val = String(urlOrHandle || '').trim();
    if (!val) return `<span class="cell-sub" style="color:#94A3B8;">${emptyLabel}</span>`;
    const href = socialHref(val, platform);
    const label = socialDisplayHandle(val);
    return `<a class="social-link-chip" href="${esc(href)}" target="_blank" rel="noopener" onclick="event.stopPropagation()" title="${esc(href)}">${iconSvg}<span>${esc(label)}</span></a>`;
  }

  function inferWhyTurkey(l) {
    if (l.whyTurkey) return l.whyTurkey;
    if (l.segment === 'P0-ARAP') return 'Arap/MENA yatırımcı ve heyetler için 4 saat uçuş, vize kolaylığı ve lüks kongre altyapısı.';
    if (l.segment === 'P1-YABANCI') return 'Avrupa-Asya-MENA ortak merkezi, 5 yıldızlı kongre otelleri ve bütçe verimliliği.';
    return 'İstanbul merkezli bayi, hekim ve fuar ekosistemi; yıllık kurumsal buluşma geleneği.';
  }

  function createColumns(selectedIdsRef) {
    return [
      {
        id: 'select', label: '✓', sticky: 'sticky-col-1', locked: true, noRowClick: true, group: 'Temel',
        headerRender: () => `<input type="checkbox" id="chkSelectAll" title="Bu sayfadaki satırları seç" />`,
        render: (l) => `<input type="checkbox" class="row-select-chk" data-sel-id="${esc(l.id)}" ${selectedIdsRef.has(l.id) ? 'checked' : ''} />`
      },
      { id: 'num', label: '#', sticky: 'sticky-col-2', locked: true, group: 'Temel', render: (_, i) => `<span class="col-num">${i + 1}</span>` },
      {
        id: 'eventStage', label: 'Evre (Yaptı/Yapacak)', sortKey: 'eventStage', sticky: 'sticky-col-3', locked: true, group: 'Konum & Mekan',
        render: (l) => {
          const st = normalizeStage(l);
          if (st === 'YAPACAK') return '<span class="badge badge-will">YAPACAK</span>';
          if (st === 'YAPABİLİR') return '<span class="badge badge-can">YAPABİLİR</span>';
          return '<span class="badge badge-did">YAPTI</span>';
        }
      },
      {
        id: 'company', label: 'Firma / Kurum & Ölçek', sortKey: 'company', sticky: 'sticky-col-4', locked: true, group: 'Temel',
        render: (l) => `<span class="cell-title">${esc(l.company)}</span><span class="cell-sub">${esc(l.companySize || 'Orta Ölçek')} · ${esc(l.vertical || '-')}</span>`
      },
      {
        id: 'score', label: 'Skor & Segment', sortKey: 'score', group: 'Temel',
        render: (l) => {
          const n = Number(l.score) || 0;
          const cls = n >= 80 ? 'score-high' : n >= 65 ? 'score-mid' : 'score-low';
          const segCls = l.segment === 'P0-ARAP' ? 'badge-brass' : l.segment === 'P1-YABANCI' ? 'badge-blue' : 'badge-slate';
          return `<div style="display:flex;align-items:center;gap:6px;"><span class="score-pill ${cls}">${n}</span><span class="badge ${segCls}">${esc(l.segment || 'P1')}</span></div>`;
        }
      },
      {
        id: 'completeness', label: 'Veri %', sortKey: 'completeness', group: 'Temel',
        render: (l) => {
          const c = getCompleteness(l);
          const color = c.pct >= 88 ? '#047857' : c.pct >= 70 ? '#1D4ED8' : '#B45309';
          return `<div class="comp-cell"><span class="mono" style="font-weight:700;color:${color};">%${c.pct}</span><div class="comp-bar"><div style="width:${c.pct}%;background:${color};"></div></div>${c.missing.length ? `<span class="cell-sub" title="${esc(c.missing.join(', '))}">Eksik: ${esc(c.missing.slice(0, 2).join(', '))}${c.missing.length > 2 ? '…' : ''}</span>` : '<span class="cell-sub" style="color:#047857;">Tam Dosya</span>'}</div>`;
        }
      },
      { id: 'country', label: 'Ülke & Dil', sortKey: 'country', group: 'Temel', render: (l) => `<span class="cell-title">${esc(l.country || '-')}</span><span class="cell-sub">${esc(l.language || '-')}</span>` },
      {
        id: 'hqAddress', label: 'Firma Açık Adresi', sortKey: 'hqAddress', group: 'Konum & Mekan',
        render: (l) => l.hqAddress
          ? `<span class="cell-sub clamp-2" style="color:var(--ink); display:flex; gap:5px; align-items:flex-start;">${SVG_ICONS.pin}<span>${esc(l.hqAddress)}</span></span>`
          : '<span class="badge badge-warn">Adres Eksik</span>'
      },
      {
        id: 'pastVenue', label: 'Nerede Yaptı?', sortKey: 'pastVenue', group: 'Konum & Mekan',
        render: (l) => isVagueVenue(l.pastVenue)
          ? `<span class="cell-sub" style="color:#9A7414;">${esc(l.pastVenue || 'Genel İstanbul — Teyit Bekliyor')}</span>`
          : `<span class="cell-title clamp-2">${esc(l.pastVenue)}</span>`
      },
      {
        id: 'targetVenue', label: 'Nerede Yapacak / Yapabilir?', sortKey: 'targetVenue', group: 'Konum & Mekan',
        render: (l) => isVagueVenue(l.targetVenue)
          ? `<span class="badge badge-warn">${esc(l.targetVenue || 'Mekan Belirlenecek')}</span>`
          : `<span class="cell-sub clamp-2" style="color:var(--ink); font-weight:600;">${esc(l.targetVenue)}</span>`
      },
      { id: 'eventDate', label: 'Etkinlik & Tarih', sortKey: 'eventDate', group: 'Konum & Mekan', render: (l) => `<span class="cell-title clamp-2">${esc(l.eventTitle || '-')}</span><span class="cell-sub mono">${esc(l.eventDate || '-')}</span>` },
      { id: 'frequency', label: 'Tekrar Sıklığı', sortKey: 'frequency', group: 'Konum & Mekan', render: (l) => `<span class="badge badge-slate">${esc(l.frequency || 'Yılda 1x')}</span>` },
      { id: 'whyTurkey', label: 'Nasıl & Neden Türkiye?', group: 'Konum & Mekan', render: (l) => `<span class="cell-sub clamp-2" style="color:var(--ink-secondary);">${esc(l.whyTurkey || inferWhyTurkey(l))}</span>` },
      { id: 'contactName', label: 'Karar Verici & Rol', sortKey: 'contactName', group: 'İletişim & Doğrudan', render: (l) => `<span class="cell-title">${esc(l.contactName || '-')}</span><span class="cell-sub">${esc(l.contactTitle || '-')}</span>` },
      {
        id: 'corpEmail', label: 'Kurumsal E-posta', sortKey: 'corpEmail', group: 'İletişim & Doğrudan',
        render: (l) => {
          const mail = l.corpEmail || l.email || '';
          if (!mail) return '<span class="cell-sub">—</span>';
          return `<span class="mono">${esc(mail)}</span><div class="action-row">${l.emailVerified ? '<span class="badge badge-mx">MX ✓</span>' : ''}<button class="mini-btn" onclick="event.stopPropagation(); copyText('${esc(mail)}','Kurumsal e-posta kopyalandı')">Kopyala</button></div>`;
        }
      },
      {
        id: 'personalEmail', label: 'Bireysel / Direkt E-posta', sortKey: 'personalEmail', group: 'İletişim & Doğrudan',
        render: (l) => {
          const pmail = l.personalEmail || '';
          if (!pmail) return '<span class="cell-sub" style="color:#94A3B8;">Şahsi mail yok</span>';
          return `<span class="mono" style="color:var(--sapphire); font-weight:600;">${esc(pmail)}</span><div class="action-row"><span class="badge badge-blue">Direkt</span><button class="mini-btn" onclick="event.stopPropagation(); copyText('${esc(pmail)}','Bireysel e-posta kopyalandı')">Kopyala</button></div>`;
        }
      },
      {
        id: 'whatsapp', label: 'Doğrudan WhatsApp', sortKey: 'whatsapp', group: 'İletişim & Doğrudan',
        render: (l) => {
          const num = cleanPhone(l.whatsapp);
          if (!l.whatsapp) return '<span class="cell-sub">—</span>';
          const waHref = num ? `https://wa.me/${num}?text=${encodeURIComponent(l.hookAr || l.hookTr || '')}` : '#';
          return `<span class="mono">${esc(l.whatsapp)}</span><div class="action-row">${l.waBusiness ? '<span class="badge badge-will">WA Biz</span>' : ''}${num ? `<a class="mini-btn wa" href="${waHref}" target="_blank" rel="noopener" onclick="event.stopPropagation()">WA Aç</a>` : ''}<button class="mini-btn" onclick="event.stopPropagation(); copyText('${esc(l.whatsapp)}','WhatsApp kopyalandı')">Kopyala</button></div>`;
        }
      },
      { id: 'altPhone', label: 'Sabit / 2. Telefon', group: 'İletişim & Doğrudan', render: (l) => l.altPhone ? `<span class="mono">${esc(l.altPhone)}</span>` : '<span class="cell-sub">—</span>' },
      { id: 'instagram', label: 'Instagram', group: 'Sosyal Medya', render: (l) => renderSocialChip(l.instagram, 'ig', SVG_ICONS.ig) },
      { id: 'tiktok', label: 'TikTok', group: 'Sosyal Medya', render: (l) => renderSocialChip(l.tiktok, 'tt', SVG_ICONS.tt) },
      { id: 'facebook', label: 'Facebook', group: 'Sosyal Medya', render: (l) => renderSocialChip(l.facebook, 'fb', SVG_ICONS.fb) },
      { id: 'linkedin', label: 'LinkedIn', group: 'Sosyal Medya', render: (l) => renderSocialChip(l.linkedin, 'li', SVG_ICONS.li) },
      {
        id: 'youtubeX', label: 'YouTube & X', group: 'Sosyal Medya',
        render: (l) => {
          const parts = [];
          if (l.youtube) parts.push(renderSocialChip(l.youtube, 'yt', SVG_ICONS.yt));
          if (l.xAccount) parts.push(renderSocialChip(l.xAccount, 'x', SVG_ICONS.x));
          return parts.length ? `<div style="display:flex;flex-direction:column;gap:4px;">${parts.join('')}</div>` : '<span class="cell-sub">—</span>';
        }
      },
      { id: 'socialSignals', label: 'Sosyal Sinyal & Meta Reklamı', group: 'Sosyal Medya', render: (l) => l.socialSignals ? `<span class="cell-sub clamp-2" style="color:var(--ink);">${esc(l.socialSignals)}</span>` : '<span class="cell-sub">—</span>' },
      {
        id: 'productionNeed', label: 'Teknik İhtiyaç & Ölçek', group: 'Kanıt & Satış',
        render: (l) => `<span class="cell-sub clamp-2" style="color:var(--ink);">${esc(l.productionNeed || '-')}</span>${l.estimatedScale ? `<span class="cell-sub"><strong>Ölçek:</strong> ${esc(l.estimatedScale)}</span>` : '<span class="badge badge-warn">Ölçek Eksik</span>'}`
      },
      {
        id: 'sources', label: 'Kanıt Kaynakları (2+)', group: 'Kanıt & Satış',
        render: (l) => {
          const chips = getSources(l).map((s) => `<a class="source-chip" href="${esc(s.url)}" target="_blank" rel="noopener" onclick="event.stopPropagation()" title="${esc(s.url)}">${esc(s.label)}</a>`).join('');
          return `<div class="source-chips">${chips || '<span class="cell-sub">—</span>'}</div>`;
        }
      },
      {
        id: 'status', label: 'CRM Durumu', sortKey: 'status', group: 'Kanıt & Satış', noRowClick: true,
        render: (l) => `<select class="inline-status" data-status-id="${esc(l.id)}">${STATUSES.map((st) => `<option value="${esc(st)}" ${l.status === st ? 'selected' : ''}>${esc(st)}</option>`).join('')}</select>`
      },
      {
        id: 'hook', label: 'Satış Kancası & İşlem', group: 'Kanıt & Satış', noRowClick: true,
        render: (l) => `<span class="cell-sub">${esc((l.hookTr || '').slice(0, 68))}${(l.hookTr || '').length > 68 ? '…' : ''}</span><div class="action-row"><button class="mini-btn" onclick="openDrawer('${esc(l.id)}')">360° + Teklif</button><button class="mini-btn danger" onclick="deleteLead('${esc(l.id)}')">Sil</button></div>`
      }
    ];
  }

  function buildCsvRows(list) {
    const headers = [
      'Evre', 'Skor', 'Veri Tamamlık %', 'Segment', 'Firma Adı', 'Ülke', 'Dil', 'Sektör', 'Ölçek',
      'Açık Adres', 'Nerede Yaptı', 'Nerede Yapacak / Yapabilir', 'Etkinlik Adı', 'Tarih', 'Tekrar',
      'Nasıl ve Neden Türkiye', 'Karar Verici', 'Unvan', 'Kurumsal E-posta', 'Bireysel E-posta',
      'WhatsApp', 'Alternatif Telefon', 'Instagram', 'TikTok', 'Facebook', 'LinkedIn',
      'YouTube', 'X', 'Sosyal Sinyal', 'Tahmini Ölçek', 'Prodüksiyon İhtiyacı', 'Kaynaklar', 'Durum', 'Kanca TR', 'Mesaj AR', 'Notlar'
    ];
    const csvEsc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = list.map((l) => [
      normalizeStage(l), l.score, getCompleteness(l).pct, l.segment, l.company, l.country, l.language, l.vertical, l.companySize,
      l.hqAddress || '', l.pastVenue || l.venue || '', l.targetVenue || '', l.eventTitle, l.eventDate, l.frequency,
      l.whyTurkey || inferWhyTurkey(l), l.contactName, l.contactTitle, l.corpEmail || l.email || '', l.personalEmail || '',
      l.whatsapp || '', l.altPhone || '', l.instagram || '', l.tiktok || '', l.facebook || '', l.linkedin || '',
      l.youtube || '', l.xAccount || '', l.socialSignals || '', l.estimatedScale || '', l.productionNeed || '',
      getSources(l).map((s) => `${s.label} (${s.url})`).join(' | '),
      l.status, l.hookTr || '', l.hookAr || '', l.notes || ''
    ].map(csvEsc).join(','));
    return '\uFEFF' + headers.map(csvEsc).join(',') + '\r\n' + rows.join('\r\n');
  }

  function downloadCsv(list, fname) {
    const blob = new Blob([buildCsvRows(list)], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = fname;
    a.click();
  }

  return {
    STORAGE_KEY, LEGACY_V6_KEY, COLS_STORAGE_KEY, DENSITY_STORAGE_KEY,
    STATUSES, SVG_ICONS, esc, cleanPhone, isBlank, isVagueVenue,
    getSources, getCompleteness, normalizeStage, getTimeBucket, getVenueCluster,
    socialDisplayHandle, socialHref, renderSocialChip, inferWhyTurkey,
    createColumns, downloadCsv
  };
})();
