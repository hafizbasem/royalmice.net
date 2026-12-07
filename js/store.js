/* ==========================================================================
   Royal MICE v8 — Event Planner Store, MICE Taxonomy & Completeness Engine
   ========================================================================== */
window.ROYAL_STORE = (() => {
  const STORAGE_KEY = 'royal_mice_v8_leads_cache';
  const LEGACY_KEYS = ['royal_mice_v7_leads_cache', 'royal_mice_v6_leads_cache'];
  const COLS_STORAGE_KEY = 'royal_mice_v18_visible_cols';
  const CORE_10_COLS = [
    'select', 'num', 'eventStage', 'company', 'score',
    'scaleScope', 'neredeYapti', 'targetPlan', 'contactReach', 'pipelineAction'
  ];

  const STATUSES = [
    'New Lead', 'Verified', 'DM Sent', 'WhatsApp Sent',
    'RFP Sent', 'Discovery Call', 'Proposal Sent', 'Confirmed (Won)', 'Archived'
  ];

  const STATUS_MIGRATION = {
    'Yeni Keşif': 'New Lead',
    'Doğrulandı': 'Verified',
    'DM / Sosyal Atıldı': 'DM Sent',
    'WhatsApp Atıldı': 'WhatsApp Sent',
    'Mail Atıldı': 'RFP Sent',
    'Görüşmede': 'Discovery Call',
    'Teklif Verildi': 'Proposal Sent',
    'Anlaşıldı': 'Confirmed (Won)',
    'Arşiv': 'Archived'
  };

  const MICE_PILLARS = ['Meetings', 'Incentives', 'Conferences', 'Exhibitions'];
  const MICE_CATEGORIES = [
    'Executive Summits & Business Forums',
    'Medical & Scientific Congresses',
    'Trade Exhibitions & Organizers',
    'Expo Exhibitors & Brand Stands',
    'Chambers, Trade Councils & B2B Missions',
    'Executive Training & Clinic Academies',
    'Luxury VIP Galas & Brand Launches',
    'Incentive Trips & Dealer Reward Programs'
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

  function normalizeStatus(st) {
    const s = String(st || '').trim();
    return STATUS_MIGRATION[s] || (STATUSES.includes(s) ? s : 'New Lead');
  }

  function miceBadgeClass(pillar) {
    if (pillar === 'Exhibitions') return 'badge-brass';
    if (pillar === 'Conferences') return 'badge-blue';
    if (pillar === 'Incentives') return 'badge-will';
    return 'badge-slate';
  }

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
      try { return { label: new URL(u).hostname.replace(/^www\./, ''), url: u }; }
      catch (_) { return { label: 'Kaynak', url: u }; }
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
    if (hasHq) pts += 15; else missing.push('HQ Address');
    const hasPast = !isVagueVenue(l.pastVenue);
    if (hasPast) pts += 12; else missing.push('Past Venue');
    const hasTarget = !isVagueVenue(l.targetVenue);
    if (hasTarget) pts += 13; else missing.push('Target Venue');
    if (!isBlank(l.corpEmail) || !isBlank(l.email)) pts += 12; else missing.push('Corp Mail');
    if (!isBlank(l.personalEmail) || cleanPhone(l.whatsapp).length >= 7) pts += 12; else missing.push('WA / Direct');
    if (l.instagram || l.tiktok || l.facebook || l.linkedin || l.youtube) pts += 12; else missing.push('Social');
    const hasScale = !isBlank(l.estimatedScale) && !isBlank(l.productionNeed);
    if (hasScale) pts += 12; else missing.push('PAX / Scale');
    const srcs = getSources(l);
    if (srcs.length >= 2) pts += 12;
    else { if (srcs.length === 1) pts += 6; missing.push('2+ Sources'); }

    return { pct: Math.min(100, pts), missing, hasHq, hasPast, hasTarget, hasScale, srcCount: srcs.length };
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
    } catch (_) { return raw; }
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
    return `<a class="social-link-chip" data-stop-row="1" href="${esc(href)}" target="_blank" rel="noopener" title="${esc(href)}">${iconSvg}<span>${esc(label)}</span></a>`;
  }

  function inferWhyTurkey(l) {
    if (l.whyTurkey) return l.whyTurkey;
    if (l.geoRegion === 'GCC & Gulf' || l.geoRegion === 'MENA & Levant') return 'MENA pazarı için 4 saat uçuş mesafesi, vize kolaylığı ve İstanbul\'daki üst segment kongre/otel kapasitesi.';
    if (l.geoRegion !== 'Türkiye') return 'EMEA-Asya bağlantı noktası, THY direkt uçuş ağı ve rekabetçi 5★ kongre oteli envanteri.';
    return 'İstanbul merkezli aktif bayi/sektör buluşmaları ve uluslararası katılımcı erişimi.';
  }

  function renderScoreRing(n) {
    const score = Math.max(0, Math.min(100, Number(n) || 0));
    const r = 12;
    const circ = 75.4;
    const dash = ((score / 100) * circ).toFixed(1);
    const stroke = score >= 82 ? '#047857' : (score >= 68 ? '#1D4ED8' : '#9A7414');
    return `<div class="score-ring" title="Lead Score ${score}/100">
      <svg viewBox="0 0 30 30" width="32" height="32">
        <circle cx="15" cy="15" r="${r}" fill="none" stroke="rgba(15,23,42,0.08)" stroke-width="2.6"/>
        <circle cx="15" cy="15" r="${r}" fill="none" stroke="${stroke}" stroke-width="2.6" stroke-linecap="round"
          stroke-dasharray="${dash} ${circ}" transform="rotate(-90 15 15)"/>
      </svg>
      <span>${score}</span>
    </div>`;
  }

  function createColumns(selectedIdsRef) {
    return [
      // === CORE 10 DEFAULT VISIBLE COLUMNS ===
      {
        id: 'select', label: '✓', shortLabel: 'Seçim', mergedDesc: 'Toplu satır seçimi', defaultWidth: 32, locked: true, noRowClick: true, group: 'Core 10', tier: 'core',
        hasData: () => true,
        headerRender: () => `<input type="checkbox" id="chkSelectAll" title="Select all visible rows" />`,
        render: (l) => `<input type="checkbox" class="row-select-chk" data-sel-id="${esc(l.id)}" ${selectedIdsRef.has(l.id) ? 'checked' : ''} />`
      },
      {
        id: 'num', label: '#', shortLabel: '# Sıra', mergedDesc: 'Satır no · Aşama kenar şeridi', defaultWidth: 36, locked: true, group: 'Core 10', tier: 'core',
        hasData: () => true,
        render: (l, i) => {
          const st = normalizeStage(l);
          const rail = st === 'YAPACAK' ? 'will' : (st === 'YAPABİLİR' ? 'can' : 'did');
          return `<span class="stage-rail stage-rail-${rail}"></span><span class="col-num">${i + 1}</span>`;
        }
      },
      {
        id: 'eventStage', label: 'Stage · 5Y', shortLabel: 'Aşama & 5Y', mergedDesc: 'YAPACAK/YAPTI · 5Y Sayısı · Aciliyet', sortKey: 'eventStage', defaultWidth: 100, locked: true, group: 'Core 10', tier: 'core',
        hasData: (l) => Boolean(l.eventStage),
        render: (l) => {
          const st = normalizeStage(l);
          const lbl = window.ROYAL_SETTINGS ? window.ROYAL_SETTINGS.getStageLabel(st, false) : st;
          const badgeCls = st === 'YAPACAK' ? 'badge-will' : (st === 'YAPABİLİR' ? 'badge-can' : 'badge-did');
          const yrsCnt = Array.isArray(l.activeYears) ? l.activeYears.length : (l.recurrenceTier?.includes('5Y') ? 4 : 1);
          const bw = l.bookingWindow || '';
          const isUrgent = /immediate|q4 2026|q1 2027/i.test(bw);
          return `<span class="badge ${badgeCls}">${esc(lbl)}</span>
            <div class="cell-meta-row">
              <span class="meta-chip-plain mono" title="Verified years in Türkiye">${yrsCnt}/5Y</span>
              ${isUrgent ? '<span class="urgency-dot" title="Immediate Q4 2026 – Q1 2027 Window"></span>' : ''}
            </div>`;
        }
      },
      {
        id: 'company', label: 'Organization', shortLabel: 'Kurum & Köken', mergedDesc: 'Firma · Öncelik · Ülke/Şehir · Format · Pillar', sortKey: 'company', defaultWidth: 196, locked: true, group: 'Core 10', tier: 'core',
        hasData: (l) => Boolean(l.company),
        render: (l) => {
          const pri = l.targetPriority || 'Türkiye Enterprise';
          const isArab = pri.includes('Arab');
          const isIntl = pri.includes('International');
          const priTag = isArab ? '<span class="pri-dot pri-arab" title="Arab & GCC Priority">★ GCC</span>' : (isIntl ? '<span class="pri-dot pri-intl" title="International Priority">Int\'l</span>' : '');
          const editedTag = Array.isArray(l._editedFields) && l._editedFields.length ? `<span class="edited-dot" title="Locally edited (${esc(l._editedFields.join(', '))})">●</span>` : '';
          const city = String(l.hqAddress || '').split(',')[0].slice(0, 22);
          const fmtShort = l.isFairgroundMegaExpo ? 'TÜYAP / Expo' : ((l.venueFormat || '').includes('Boutique') ? 'Boutique Expo' : '5★ Ballroom');
          return `<div class="cell-title-row">${priTag}<span class="cell-title clamp-1">${esc(l.company)}${editedTag}</span></div>
            <span class="cell-sub clamp-1">${esc(l.country || '-')}${city ? ` · ${esc(city)}` : ''}</span>
            <span class="cell-sub-muted clamp-1">${esc(fmtShort)} · ${esc(l.micePillar || 'Events')}${l.workedVenueMatch ? ' · ★ Worked' : ''}</span>`;
        }
      },
      {
        id: 'score', label: 'Score & $', shortLabel: 'Skor & Bütçe $', mergedDesc: 'Skor Halkası · Tamlık % · Tahmini Bütçe', sortKey: 'score', defaultWidth: 108, group: 'Core 10', tier: 'core',
        hasData: (l) => Number(l.score) > 0,
        render: (l) => {
          const c = getCompleteness(l);
          const money = window.ROYAL_SETTINGS ? window.ROYAL_SETTINGS.formatCurrency(l.budgetEstimateUsd || 45000) : `$${Math.round((l.budgetEstimateUsd || 45000) / 1000)}K`;
          return `<div class="score-gauge-cell">
            ${renderScoreRing(l.score)}
            <div class="score-val-col">
              <strong class="mono score-usd">${esc(money)}</strong>
              <div class="comp-bar-mini" title="Data Completeness %${c.pct}${c.missing.length ? ' · Gap: ' + c.missing.slice(0, 2).join(', ') : ''}"><span style="width:${c.pct}%"></span></div>
            </div>
          </div>`;
        }
      },
      {
        id: 'scaleScope', label: 'PAX & AV', shortLabel: 'Kapasite & AV', mergedDesc: 'PAX · Salon Düzeni · RFP / Prodüksiyon', sortKey: 'paxTier', defaultWidth: 138, group: 'Core 10', tier: 'core',
        hasData: (l) => Boolean(l.paxTier || l.productionNeed),
        render: (l) => {
          const scopes = (l.rfpScope || []).slice(0, 2).map((t) => `<span class="quiet-tag">${esc(t.replace(/\s*&.*/, ''))}</span>`).join('');
          return `<span class="cell-title clamp-1">${esc(l.paxTier || 'Mid · 150–400 PAX')}</span>
            <span class="cell-sub clamp-1">${esc(l.roomSetup || 'Plenary + Breakouts')}</span>
            <div class="quiet-tags">${scopes || `<span class="quiet-tag">${esc((l.productionNeed || 'Turnkey AV').slice(0, 22))}</span>`}</div>`;
        }
      },
      {
        id: 'neredeYapti', label: 'Nerede Yaptı', shortLabel: 'Nerede Yaptı (TR)', mergedDesc: 'Mekân · Yer · Adres · Tarih · Konu', sortKey: 'pastVenue', defaultWidth: 198, group: 'Core 10', tier: 'core',
        hasData: (l) => Boolean(l.pastActivityVenue || l.pastVenue),
        render: (l) => {
          const pvVenue = l.pastActivityVenue || l.pastVenue || 'İstanbul 5★ Otel';
          const pvLoc = [l.pastActivityLocation, l.pastActivityAddress].filter(Boolean).join(' · ');
          const pvDate = l.pastActivityDate || '';
          const pvTopic = l.pastActivityTopic || l.eventTitle || '';
          return `<div class="peek-trigger" data-peek-id="${esc(l.id)}">
            <div class="pv-head-row"><span class="cell-title clamp-1">${esc(pvVenue)}</span>${pvDate ? `<span class="pv-date-pill mono">${esc(pvDate)}</span>` : ''}</div>
            ${pvLoc ? `<span class="cell-sub clamp-1">${esc(pvLoc)}</span>` : ''}
            <span class="cell-sub-muted clamp-1">${esc(pvTopic)}</span>
          </div>`;
        }
      },
      {
        id: 'targetPlan', label: 'Target & \'27', shortLabel: 'Hedef & \'27', mergedDesc: 'Hedef 5★ Otel · Worked Hall · 2027 Tarih', sortKey: 'targetVenue', defaultWidth: 152, editable: 'targetVenue', group: 'Core 10', tier: 'core',
        hasData: (l) => !isVagueVenue(l.targetVenue),
        render: (l) => {
          const worked = l.isWorkedVenue ? '<span class="worked-pill" title="Royal MICE worked this venue">★ Worked</span>' : '';
          const venueNode = isVagueVenue(l.targetVenue)
            ? `<span class="badge badge-warn">${esc(l.targetVenue || 'TBD Sourcing')}</span>`
            : `<span class="cell-title clamp-1">${esc(l.targetVenue)}</span>`;
          return `<div class="inline-editable-cell" data-inline-edit="targetVenue" data-lead-id="${esc(l.id)}" title="Double-click to assign target 5★ hotel">
            ${venueNode}
            <div class="cell-meta-row"><span class="cell-sub mono clamp-1">${esc(l.eventDate || '2027 Pipeline')}</span>${worked}</div>
          </div>`;
        }
      },
      {
        id: 'contactReach', label: 'Reach & DM', shortLabel: 'Yetkili & Erişim', mergedDesc: 'Yetkili · WhatsApp · Direct/Corp Mail · Tel', sortKey: 'contactName', defaultWidth: 176, group: 'Core 10', tier: 'core', noRowClick: true,
        hasData: (l) => Boolean(cleanPhone(l.whatsapp).length >= 7 || l.personalEmail || l.corpEmail || l.email),
        render: (l) => {
          const waNum = cleanPhone(l.whatsapp);
          const pMail = l.personalEmail || '';
          const cMail = l.corpEmail || l.email || '';
          const mailToSend = pMail || cMail;
          const touch = window.ROYAL_OUTREACH?.getLeadTouch ? window.ROYAL_OUTREACH.getLeadTouch(l.id) : null;
          const touchTag = touch ? `<span class="reach-touch-dot" title="Son temas: ${new Date(touch.ts).toLocaleString('tr-TR')}">${touch.channel === 'whatsapp' || touch.channel === 'qr' ? 'WA✓' : 'Mail✓'}</span>` : '';
          const socialDots = [
            l.instagram ? ['IG', socialHref(l.instagram, 'ig')] : null,
            l.linkedin ? ['LI', socialHref(l.linkedin, 'li')] : null,
            l.tiktok ? ['TT', socialHref(l.tiktok, 'tt')] : null,
            l.facebook ? ['FB', socialHref(l.facebook, 'fb')] : null
          ].filter(Boolean).slice(0, 3).map(([k, h]) => `<a class="micro-soc" data-stop-row="1" href="${esc(h)}" target="_blank" rel="noopener" title="${k}">${k}</a>`).join('');
          return `<span class="cell-title clamp-1">${esc(l.contactName || 'Events Lead')}</span>
            <span class="cell-sub clamp-1">${esc(l.contactTitle || '-')} ${touchTag}</span>
            <div class="reach-bar" data-stop-row="1">
              ${waNum ? `<button type="button" class="reach-pill wa" data-action="send-wa" data-id="${esc(l.id)}" title="${esc(l.whatsapp)} — Tek tık WhatsApp gönder">WA ↗</button>` : '<span class="reach-pill muted" title="WhatsApp yok">—</span>'}
              ${mailToSend ? `<button type="button" class="reach-pill ${pMail ? 'mail-direct' : 'mail-corp'}" data-action="send-mail" data-id="${esc(l.id)}" title="${esc(mailToSend)} — Doğrudan Mail gönder">${pMail ? 'Direct ✉' : 'Corp ✉'}</button>` : ''}
              <button type="button" class="reach-pill outreach-edit" data-action="open-outreach" data-id="${esc(l.id)}" title="Mesaj Stüdyosu, QR & Şablonlar">✎</button>
              ${l.altPhone ? `<button type="button" class="reach-pill tel" data-action="copy-text" data-val="${esc(l.altPhone)}" data-msg="Ofis hattı kopyalandı" title="${esc(l.altPhone)}">Tel</button>` : ''}
              ${socialDots}
            </div>`;
        }
      },
      {
        id: 'pipelineAction', label: 'CRM & Follow-Up', shortLabel: 'CRM & Takip', mergedDesc: 'CRM Durumu · Takip Tarihi Seçici', sortKey: 'status', defaultWidth: 138, group: 'Core 10', tier: 'core', noRowClick: true,
        hasData: (l) => Boolean(l.status),
        render: (l) => {
          const cur = normalizeStatus(l.status);
          const fu = l.followUpDate || '';
          const todayIso = new Date().toISOString().slice(0, 10);
          const dueCls = fu ? (fu < todayIso ? 'due-overdue' : (fu <= new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10) ? 'due-soon' : 'due-ok')) : '';
          return `<select class="inline-status" data-status-id="${esc(l.id)}">${STATUSES.map((st) => `<option value="${esc(st)}" ${cur === st ? 'selected' : ''}>${esc(st)}</option>`).join('')}</select>
            <input type="date" class="inline-fu-picker ${dueCls}" data-fu-id="${esc(l.id)}" value="${esc(fu)}" title="Next follow-up date" />`;
        }
      },

      // === OPTIONAL 6 INTELLIGENCE COLUMNS (Toggleable via Table Studio Ribbon) ===
      {
        id: 'trackRecord5Y', label: '5Y Track Record (22–26)', shortLabel: '5Y TR İzlemi', mergedDesc: '22–26 Aktif Yıllar · Sıklık · Potansiyel Neden', sortKey: 'recurrenceTier', defaultWidth: 175, group: 'Optional 6', tier: 'opt',
        hasData: (l) => Boolean(l.yearlyHistory || (Array.isArray(l.activeYears) && l.activeYears.length)),
        render: (l) => {
          const yrs = Array.isArray(l.activeYears) ? l.activeYears.map(String) : [];
          const spark = ['2022', '2023', '2024', '2025', '2026'].map((y) => {
            const on = yrs.includes(y);
            return `<span class="yr-dot ${on ? 'on' : ''}" title="${y}: ${on ? 'Active in Türkiye' : 'No record'}">'${y.slice(-2)}</span>`;
          }).join('');
          return `<div class="yr-spark">${spark}</div>
            <span class="cell-sub clamp-1">${esc(l.frequency || 'Annual')} · ${esc(l.recurrenceTier || '')}</span>
            <span class="cell-sub-muted clamp-1" title="${esc(l.potentialReason || '')}">${esc(l.potentialReason || l.yearlyHistory || '')}</span>`;
        }
      },
      {
        id: 'digitalSignals', label: 'Social Channels', shortLabel: 'Sosyal Medya', mergedDesc: 'Instagram · LinkedIn · TikTok · Facebook · YT', defaultWidth: 185, group: 'Optional 6', tier: 'opt', noRowClick: true,
        hasData: (l) => Boolean(l.instagram || l.linkedin || l.tiktok || l.facebook || l.youtube),
        render: (l) => {
          const chips = [
            l.instagram ? renderSocialChip(l.instagram, 'ig', SVG_ICONS.ig) : '',
            l.linkedin ? renderSocialChip(l.linkedin, 'li', SVG_ICONS.li) : '',
            l.tiktok ? renderSocialChip(l.tiktok, 'tt', SVG_ICONS.tt) : '',
            l.facebook ? renderSocialChip(l.facebook, 'fb', SVG_ICONS.fb) : '',
            l.youtube ? renderSocialChip(l.youtube, 'yt', SVG_ICONS.yt) : '',
            l.xAccount ? renderSocialChip(l.xAccount, 'x', SVG_ICONS.x) : ''
          ].filter(Boolean).slice(0, 3).join('');
          return `<div class="social-stack">${chips || '<span class="cell-sub">—</span>'}</div>
            ${l.socialSignals ? `<span class="cell-sub-muted clamp-1">${esc(l.socialSignals)}</span>` : ''}`;
        }
      },
      {
        id: 'hook', label: 'Sales Hook & Quick Note', shortLabel: 'Kanca & Not', mergedDesc: 'Satır İçi CRM Notu · Teklif Kancası', defaultWidth: 225, group: 'Optional 6', tier: 'opt', noRowClick: true,
        hasData: (l) => Boolean(l.hookTr || l.hookAr || l.notes),
        render: (l) => `<input type="text" class="inline-note-inp" data-note-id="${esc(l.id)}" value="${esc(l.notes || '')}" placeholder="Write quick CRM note..." />
          <span class="cell-sub-muted clamp-1" title="${esc(l.hookTr || l.hookAr || '')}">${esc(l.hookTr || l.hookAr || '-')}</span>`
      },
      {
        id: 'whyTurkey', label: 'Why Türkiye & Segment', shortLabel: 'Neden TR & Segment', mergedDesc: 'Türkiye Tercih Gerekçesi · Stratejik Segment', sortKey: 'segment', defaultWidth: 190, group: 'Optional 6', tier: 'opt',
        hasData: (l) => Boolean(l.whyTurkey || l.segment),
        render: (l) => `<span class="badge badge-slate" style="margin-bottom:3px;">${esc(l.segment || 'Global')}</span>
          <span class="cell-sub clamp-2">${esc(l.whyTurkey || inferWhyTurkey(l))}</span>`
      },
      {
        id: 'sources', label: 'Proof Sources', shortLabel: 'Kanıt Kaynakları', mergedDesc: 'Doğrulanmış HTTP Kanıt URL Bağlantıları', defaultWidth: 165, group: 'Optional 6', tier: 'opt', noRowClick: true,
        hasData: (l) => getSources(l).length > 0,
        render: (l) => {
          const chips = getSources(l).slice(0, 3).map((s) => `<a class="source-chip" data-stop-row="1" href="${esc(s.url)}" target="_blank" rel="noopener" title="${esc(s.url)}">${esc(s.label)}</a>`).join('');
          return `<div class="source-chips">${chips || '<span class="cell-sub">—</span>'}</div>`;
        }
      },
      {
        id: 'quickOps', label: 'Actions', shortLabel: 'Hızlı İşlem', mergedDesc: 'Sabit Dossier · PDF Teklif Butonları', defaultWidth: 148, group: 'Optional 6', tier: 'opt', noRowClick: true,
        hasData: () => true,
        render: (l) => {
          const hasWa = cleanPhone(l.whatsapp).length >= 7;
          const hasMail = Boolean(l.personalEmail || l.corpEmail || l.email);
          return `<div class="action-row" data-stop-row="1">
            ${hasWa ? `<button type="button" class="mini-btn reach-mini-wa" data-action="send-wa" data-id="${esc(l.id)}" title="WhatsApp Gönder">WA</button>` : ''}
            ${hasMail ? `<button type="button" class="mini-btn reach-mini-mail" data-action="send-mail" data-id="${esc(l.id)}" title="Doğrudan Mail Gönder">Mail</button>` : ''}
            <button type="button" class="mini-btn" data-action="open-outreach" data-id="${esc(l.id)}" title="İletişim Stüdyosu">✎</button>
            <button type="button" class="mini-btn" data-action="open-drawer" data-id="${esc(l.id)}">Dossier</button>
            <button type="button" class="mini-btn" data-action="open-pdf" data-id="${esc(l.id)}">PDF</button>
          </div>`;
        }
      }
    ];
  }

  function computeColumnCoverage(columns, leads) {
    const n = Math.max(1, (leads || []).length);
    const out = {};
    for (const c of columns) {
      if (!c.hasData || !leads?.length) { out[c.id] = 100; continue; }
      let ok = 0;
      for (const l of leads) { if (c.hasData(l)) ok++; }
      out[c.id] = Math.round((ok * 100) / n);
    }
    return out;
  }

  function buildCsvRows(list) {
    const headers = [
      'Org ID', 'Event ID', 'Primary Venue ID', 'Target Priority', 'Venue Format',
      'Stage', 'MICE Pillar', 'MICE Category', 'Lead Score', 'Readiness %', 'Segment', 'Organization', 'Origin Country', 'Language',
      'PAX Tier', 'Room Setup', 'Budget Tier', 'Lead Time', 'RFP Scope',
      'HQ Address', 'Past Venue', 'Past Location', 'Past Address', 'Past Activity Date', 'Past Activity Topic', 'Target Venue', 'Event Title', 'Event Dates', 'Frequency', 'Why Istanbul',
      'Decision Maker', 'Role', 'Corporate Email', 'Direct Email', 'WhatsApp', 'Office Phone',
      'Instagram', 'TikTok', 'Facebook', 'LinkedIn', 'YouTube', 'X', 'Estimated Scale', 'Production Brief', 'Sources', 'PCO Group', 'Pipeline Stage', '5Y Track Record', 'Potential Reason', 'Pitch TR', 'Pitch AR', 'Notes'
    ];
    const csvEsc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = list.map((l) => [
      l.orgId || l.id, l.eventId || '', l.primaryVenueId || '', l.targetPriority || '', l.venueFormat || '',
      normalizeStage(l), l.micePillar || '', l.miceCategory || '', l.score, getCompleteness(l).pct, l.segment, l.company, l.country, l.language,
      l.paxTier || '', l.roomSetup || '', l.budgetTier || '', l.leadTime || '', (l.rfpScope || []).join(' | '),
      l.hqAddress || '', l.pastActivityVenue || l.pastVenue || l.venue || '', l.pastActivityLocation || '', l.pastActivityAddress || '', l.pastActivityDate || '', l.pastActivityTopic || '', l.targetVenue || '', l.eventTitle, l.eventDate, l.frequency,
      l.whyTurkey || inferWhyTurkey(l), l.contactName, l.contactTitle, l.corpEmail || l.email || '', l.personalEmail || '',
      l.whatsapp || '', l.altPhone || '', l.instagram || '', l.tiktok || '', l.facebook || '', l.linkedin || '',
      l.youtube || '', l.xAccount || '', l.estimatedScale || '', l.productionNeed || '',
      getSources(l).map((s) => `${s.label} (${s.url})`).join(' | '),
      l.pcoGroup || 'Independent', normalizeStatus(l.status), l.yearlyHistory || '', l.potentialReason || '', l.hookTr || '', l.hookAr || '', l.notes || ''
    ].map(csvEsc).join(','));
    return '\uFEFF' + headers.map(csvEsc).join(',') + '\r\n' + rows.join('\r\n');
  }

  function downloadCsv(list, fname, onlyColsSet = null) {
    if (!onlyColsSet) {
      const blob = new Blob([buildCsvRows(list)], { type: 'text/csv;charset=utf-8;' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = fname;
      a.click();
      return;
    }
    const fieldMap = {
      eventStage: ['Stage', (l) => normalizeStage(l)],
      company: ['Organization & Origin', (l) => `${l.company} (${l.country || ''} · ${l.venueFormat || ''})`],
      score: ['Score & Est. Budget USD', (l) => `${l.score} | $${l.budgetEstimateUsd || 45000} (%${getCompleteness(l).pct})`],
      scaleScope: ['PAX, RFP & AV', (l) => `${l.paxTier || ''} | ${l.roomSetup || ''} | ${l.productionNeed || ''}`],
      neredeYapti: ['Nerede Yaptı (Mekân | Yer | Adres | Tarih | Konu)', (l) => [l.pastActivityVenue || l.pastVenue || '', l.pastActivityLocation || '', l.pastActivityAddress || '', l.pastActivityDate || '', l.pastActivityTopic || ''].filter(Boolean).join(' | ')],
      targetPlan: ['Target Venue & 2027 Date', (l) => `${l.targetVenue || ''} (${l.eventDate || ''})`],
      contactReach: ['Decision Maker, WA & Email', (l) => [l.contactName, l.whatsapp, l.personalEmail || l.corpEmail || l.email].filter(Boolean).join(' | ')],
      pipelineAction: ['CRM Stage & Follow-Up', (l) => `${normalizeStatus(l.status)} | ${l.followUpDate || ''}`],
      trackRecord5Y: ['5Y Track Record & Frequency', (l) => `${l.yearlyHistory || ''} | ${l.frequency || ''}`.trim()],
      digitalSignals: ['Social Channels', (l) => [l.instagram, l.linkedin, l.tiktok, l.facebook, l.youtube].filter(Boolean).join(' | ')],
      hook: ['Pitch Hook & Notes', (l) => `${l.notes || ''} ${l.hookTr || ''}`.trim()],
      whyTurkey: ['Why Türkiye & Segment', (l) => `${l.segment || ''} | ${l.whyTurkey || ''}`],
      sources: ['Sources', (l) => getSources(l).map((s) => s.url).join(' | ')],
      quickOps: ['Readiness Score', (l) => getCompleteness(l).pct]
    };
    const activeKeys = Object.keys(fieldMap).filter((k) => onlyColsSet.has(k));
    const csvEsc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const head = activeKeys.map((k) => csvEsc(fieldMap[k][0])).join(',');
    const body = list.map((l) => activeKeys.map((k) => csvEsc(fieldMap[k][1](l))).join(',')).join('\r\n');
    const blob = new Blob(['\uFEFF' + head + '\r\n' + body], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = fname;
    a.click();
  }

  return {
    STORAGE_KEY, LEGACY_KEYS, COLS_STORAGE_KEY, CORE_10_COLS,
    STATUSES, MICE_PILLARS, MICE_CATEGORIES, SVG_ICONS, esc, cleanPhone,
    normalizeStatus, miceBadgeClass, isBlank, isVagueVenue,
    getSources, getCompleteness, normalizeStage, getTimeBucket, getVenueCluster,
    socialDisplayHandle, socialHref, renderSocialChip, inferWhyTurkey,
    createColumns, computeColumnCoverage, downloadCsv
  };
})();
