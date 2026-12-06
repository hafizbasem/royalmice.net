/* ==========================================================================
   Royal MICE v8 — Event Planner Store, MICE Taxonomy & Completeness Engine
   ========================================================================== */
window.ROYAL_STORE = (() => {
  const STORAGE_KEY = 'royal_mice_v8_leads_cache';
  const LEGACY_KEYS = ['royal_mice_v7_leads_cache', 'royal_mice_v6_leads_cache'];
  const COLS_STORAGE_KEY = 'royal_mice_v16_visible_cols';
  const DENSITY_STORAGE_KEY = 'royal_mice_v16_density';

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

  function createColumns(selectedIdsRef) {
    return [
      {
        id: 'select', label: '✓', defaultWidth: 42, locked: true, noRowClick: true, group: 'Core',
        headerRender: () => `<input type="checkbox" id="chkSelectAll" title="Select all visible rows" />`,
        render: (l) => `<input type="checkbox" class="row-select-chk" data-sel-id="${esc(l.id)}" ${selectedIdsRef.has(l.id) ? 'checked' : ''} />`
      },
      { id: 'num', label: '#', defaultWidth: 46, locked: true, group: 'Core', render: (_, i) => `<span class="col-num">${i + 1}</span>` },
      {
        id: 'eventStage', label: 'Stage', sortKey: 'eventStage', defaultWidth: 108, locked: true, group: 'Core',
        render: (l) => {
          const st = normalizeStage(l);
          const lbl = window.ROYAL_SETTINGS ? window.ROYAL_SETTINGS.getStageLabel(st, false) : st;
          if (st === 'YAPACAK') return `<span class="badge badge-will">${esc(lbl)}</span>`;
          if (st === 'YAPABİLİR') return `<span class="badge badge-can">${esc(lbl)}</span>`;
          return `<span class="badge badge-did">${esc(lbl)}</span>`;
        }
      },
      {
        id: 'company', label: 'Organization & Sector', sortKey: 'company', defaultWidth: 255, locked: true, group: 'Core',
        render: (l) => {
          const editedTag = Array.isArray(l._editedFields) && l._editedFields.length ? `<span class="badge badge-blue" style="margin-left:4px;font-size:9px;" title="Locally modified (${esc(l._editedFields.join(', '))})">Edited</span>` : '';
          return `<span class="cell-title">${esc(l.company)}${editedTag}</span><span class="cell-sub">${esc(l.subSegment || l.companySize || 'Mid-Size')} · ${esc(l.vertical || '-')}</span>${l.workedVenueMatch ? `<span class="badge badge-brass" style="margin-top:3px;font-size:10px;">★ ${esc(l.workedVenueMatch)}</span>` : ''}`;
        }
      },
      {
        id: 'venueFormat', label: 'Venue Format & Tier', sortKey: 'venueFormat', defaultWidth: 215, group: 'MICE & RFP Specs',
        render: (l) => {
          const fmt = l.venueFormat || '5★ Hotel & Ballroom Events';
          const pri = l.targetPriority || 'Türkiye Enterprise';
          const fmtCls = l.isFairgroundMegaExpo ? 'badge-did' : (fmt.includes('Boutique') ? 'badge-brass' : 'badge-will');
          const priCls = pri.includes('Arab') ? 'badge-brass' : (pri.includes('International') ? 'badge-blue' : 'badge-slate');
          return `<span class="badge ${fmtCls}" style="font-size:10px;">${esc(fmt)}</span><span class="badge ${priCls}" style="margin-top:4px;font-size:10px;">${esc(pri)}</span>`;
        }
      },
      {
        id: 'miceCategory', label: 'MICE & Sub-Segment', sortKey: 'micePillar', defaultWidth: 205, group: 'MICE & RFP Specs',
        render: (l) => `<span class="badge ${miceBadgeClass(l.micePillar)}">${esc(l.micePillar || 'Meetings')}</span><span class="cell-sub clamp-2">${esc(l.miceCategory || '-')}</span><span class="cell-sub" style="color:var(--sapphire);font-weight:600;">${esc(l.subSegment || '')}</span>`
      },
      {
        id: 'paxSetup', label: 'PAX, Setup & Persona', sortKey: 'paxTier', defaultWidth: 210, group: 'MICE & RFP Specs',
        render: (l) => `<span class="cell-title">${esc(l.paxTier || 'Mid · 150–400 PAX')}</span><span class="cell-sub clamp-2">${esc(l.roomSetup || 'Plenary + Breakouts')}</span><span class="cell-sub" style="color:var(--brass);font-weight:600;">${esc(l.buyerPersona || 'Corporate Events Desk')} · ${esc(l.serviceDemand || '')}</span>`
      },
      {
        id: 'rfpScope', label: 'RFP Scope & Est. USD', sortKey: 'budgetEstimateUsd', defaultWidth: 215, group: 'MICE & RFP Specs',
        render: (l) => {
          const tags = (l.rfpScope || []).slice(0, 3).map((t) => `<span class="scope-tag">${esc(t)}</span>`).join('');
          const money = window.ROYAL_SETTINGS ? window.ROYAL_SETTINGS.formatCurrency(l.budgetEstimateUsd || 45000) : `$${Math.round((l.budgetEstimateUsd || 45000) / 1000)}K`;
          return `<div class="scope-tags">${tags || '<span class="scope-tag">Turnkey DMC</span>'}</div><span class="cell-sub mono"><strong style="color:var(--emerald);">${esc(money)}</strong> · ${esc(l.budgetTier || 'Full Turnkey')} · ${esc(l.bookingWindow || l.leadTime || '')}</span>`;
        }
      },
      {
        id: 'score', label: 'Score & Market Segment', sortKey: 'score', defaultWidth: 165, group: 'Core',
        render: (l) => {
          const n = Number(l.score) || 0;
          const cls = n >= 80 ? 'score-high' : n >= 65 ? 'score-mid' : 'score-low';
          const segCls = window.ROYAL_SETTINGS ? window.ROYAL_SETTINGS.getSegmentBadgeClass(l.segment) : 'badge-slate';
          const segLbl = window.ROYAL_SETTINGS ? window.ROYAL_SETTINGS.getSegmentLabel(l.segment) : (l.segment || 'Global');
          return `<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;"><span class="score-pill ${cls}">${n}</span><span class="badge ${segCls}" title="${esc(l.geoRegion || '')}">${esc(segLbl)}</span></div>`;
        }
      },
      {
        id: 'completeness', label: 'Readiness %', sortKey: 'completeness', defaultWidth: 125, group: 'Core',
        render: (l) => {
          const c = getCompleteness(l);
          const color = c.pct >= 88 ? '#047857' : c.pct >= 70 ? '#1D4ED8' : '#B45309';
          return `<div class="comp-cell"><span class="mono" style="font-weight:700;color:${color};">%${c.pct}</span><div class="comp-bar"><div style="width:${c.pct}%;background:${color};"></div></div>${c.missing.length ? `<span class="cell-sub" title="${esc(c.missing.join(', '))}">Gap: ${esc(c.missing.slice(0, 2).join(', '))}</span>` : '<span class="cell-sub" style="color:#047857;">Ready to Pitch</span>'}</div>`;
        }
      },
      { id: 'country', label: 'Origin & Language', sortKey: 'country', defaultWidth: 140, group: 'Core', render: (l) => `<span class="cell-title">${esc(l.country || '-')}</span><span class="cell-sub">${esc(l.language || '-')}</span>` },
      {
        id: 'hqAddress', label: 'HQ Street Address', sortKey: 'hqAddress', defaultWidth: 210, group: 'Venues & Location',
        render: (l) => l.hqAddress
          ? `<span class="cell-sub clamp-2" style="color:var(--ink); display:flex; gap:5px; align-items:flex-start;">${SVG_ICONS.pin}<span>${esc(l.hqAddress)}</span></span>`
          : '<span class="badge badge-warn">Missing Address</span>'
      },
      {
        id: 'pastVenue', label: 'Nerede Yaptı (Mekân · Yer · Adres · Tarih · Konu)', sortKey: 'pastVenue', defaultWidth: 300, group: 'Venues & Location',
        render: (l) => {
          const pvVenue = l.pastActivityVenue || l.pastVenue || 'İstanbul 5★ Otel / Mekân';
          const pvLoc = l.pastActivityLocation || '';
          const pvAddr = l.pastActivityAddress || '';
          const pvDate = l.pastActivityDate || '';
          const pvTopic = l.pastActivityTopic || l.eventTitle || '';
          return `
            <span class="cell-title clamp-2" title="${esc(pvVenue)}">${esc(pvVenue)}</span>
            ${(pvLoc || pvAddr) ? `<span class="cell-sub clamp-2" style="color:var(--ink-secondary);margin-top:2px;"><b>Yer/Adres:</b> ${esc([pvLoc, pvAddr].filter(Boolean).join(' — '))}</span>` : ''}
            <span class="cell-sub clamp-2" style="color:var(--sapphire);margin-top:2px;"><b>${esc(pvDate || 'Tarih')}</b> · ${esc(pvTopic)}</span>
          `;
        }
      },
      {
        id: 'targetVenue', label: 'Target Venue (✎ DblClick)', sortKey: 'targetVenue', defaultWidth: 225, editable: 'targetVenue', group: 'Venues & Location',
        render: (l) => {
          const inner = isVagueVenue(l.targetVenue)
            ? `<span class="badge badge-warn">${esc(l.targetVenue || 'TBD / Venue Sourcing')}</span>`
            : `<span class="cell-sub clamp-2" style="color:var(--ink); font-weight:600;">${esc(l.targetVenue)}</span>`;
          return `<div class="inline-editable-cell" data-inline-edit="targetVenue" data-lead-id="${esc(l.id)}" title="Double-click to change target hotel">${inner}</div>`;
        }
      },
      { id: 'eventDate', label: 'Event & Dates', sortKey: 'eventDate', defaultWidth: 185, group: 'Venues & Location', render: (l) => `<span class="cell-title clamp-2">${esc(l.eventTitle || '-')}</span><span class="cell-sub mono">${esc(l.eventDate || '-')}</span>` },
      {
        id: 'trackRecord5Y', label: '5Y History & Potential (Why/How)', sortKey: 'recurrenceTier', defaultWidth: 255, group: 'Venues & Location',
        render: (l) => {
          const yrs = Array.isArray(l.activeYears) ? l.activeYears : [];
          const pills = yrs.slice(-5).map((y) => `<span class="scope-tag mono" style="font-size:9.5px;">${esc(y)}</span>`).join('');
          return `<div class="scope-tags">${pills || `<span class="scope-tag">${esc(l.recurrenceTier || 'Annual')}</span>`}</div><span class="cell-sub clamp-2" title="${esc(l.potentialReason || '')}">${esc(l.potentialReason || l.yearlyHistory || '')}</span>`;
        }
      },
      { id: 'frequency', label: 'Frequency', sortKey: 'frequency', defaultWidth: 105, group: 'Venues & Location', render: (l) => `<span class="badge badge-slate">${esc(l.frequency || 'Annual')}</span>` },
      { id: 'whyTurkey', label: 'Why Istanbul?', defaultWidth: 210, group: 'Venues & Location', render: (l) => `<span class="cell-sub clamp-2" style="color:var(--ink-secondary);">${esc(l.whyTurkey || inferWhyTurkey(l))}</span>` },
      { id: 'contactName', label: 'Decision Maker', sortKey: 'contactName', defaultWidth: 165, group: 'Contacts & Direct', render: (l) => `<span class="cell-title">${esc(l.contactName || '-')}</span><span class="cell-sub">${esc(l.contactTitle || '-')}</span>` },
      {
        id: 'corpEmail', label: 'Corporate Email', sortKey: 'corpEmail', defaultWidth: 185, group: 'Contacts & Direct',
        render: (l) => {
          const mail = l.corpEmail || l.email || '';
          if (!mail) return '<span class="cell-sub">—</span>';
          return `<span class="mono">${esc(mail)}</span><div class="action-row">${l.emailVerified ? '<span class="badge badge-mx">MX ✓</span>' : ''}<button type="button" class="mini-btn" data-action="copy-text" data-val="${esc(mail)}" data-msg="Corporate email copied">Copy</button></div>`;
        }
      },
      {
        id: 'personalEmail', label: 'Direct / Personal Email', sortKey: 'personalEmail', defaultWidth: 185, group: 'Contacts & Direct',
        render: (l) => {
          const pmail = l.personalEmail || '';
          if (!pmail) return '<span class="cell-sub" style="color:#94A3B8;">—</span>';
          return `<span class="mono" style="color:var(--sapphire); font-weight:600;">${esc(pmail)}</span><div class="action-row"><span class="badge badge-blue">Direct</span><button type="button" class="mini-btn" data-action="copy-text" data-val="${esc(pmail)}" data-msg="Direct email copied">Copy</button></div>`;
        }
      },
      {
        id: 'whatsapp', label: 'WhatsApp Direct', sortKey: 'whatsapp', defaultWidth: 170, group: 'Contacts & Direct',
        render: (l) => {
          const num = cleanPhone(l.whatsapp);
          if (!l.whatsapp) return '<span class="cell-sub">—</span>';
          const waHref = num ? `https://wa.me/${num}?text=${encodeURIComponent(l.hookAr || l.hookTr || '')}` : '#';
          return `<span class="mono">${esc(l.whatsapp)}</span><div class="action-row">${l.waBusiness ? '<span class="badge badge-will">WA Biz</span>' : ''}${num ? `<a class="mini-btn wa" data-stop-row="1" href="${waHref}" target="_blank" rel="noopener">Open WA</a>` : ''}<button type="button" class="mini-btn" data-action="copy-text" data-val="${esc(l.whatsapp)}" data-msg="WhatsApp copied">Copy</button></div>`;
        }
      },
      { id: 'altPhone', label: 'Office Line', defaultWidth: 135, group: 'Contacts & Direct', render: (l) => l.altPhone ? `<span class="mono">${esc(l.altPhone)}</span>` : '<span class="cell-sub">—</span>' },
      { id: 'instagram', label: 'Instagram', defaultWidth: 130, group: 'Social Channels', render: (l) => renderSocialChip(l.instagram, 'ig', SVG_ICONS.ig) },
      { id: 'tiktok', label: 'TikTok', defaultWidth: 130, group: 'Social Channels', render: (l) => renderSocialChip(l.tiktok, 'tt', SVG_ICONS.tt) },
      { id: 'facebook', label: 'Facebook', defaultWidth: 130, group: 'Social Channels', render: (l) => renderSocialChip(l.facebook, 'fb', SVG_ICONS.fb) },
      { id: 'linkedin', label: 'LinkedIn', defaultWidth: 130, group: 'Social Channels', render: (l) => renderSocialChip(l.linkedin, 'li', SVG_ICONS.li) },
      {
        id: 'youtubeX', label: 'YouTube & X', defaultWidth: 135, group: 'Social Channels',
        render: (l) => {
          const parts = [];
          if (l.youtube) parts.push(renderSocialChip(l.youtube, 'yt', SVG_ICONS.yt));
          if (l.xAccount) parts.push(renderSocialChip(l.xAccount, 'x', SVG_ICONS.x));
          return parts.length ? `<div style="display:flex;flex-direction:column;gap:4px;">${parts.join('')}</div>` : '<span class="cell-sub">—</span>';
        }
      },
      { id: 'socialSignals', label: 'Social Signals', defaultWidth: 185, group: 'Social Channels', render: (l) => l.socialSignals ? `<span class="cell-sub clamp-2" style="color:var(--ink);">${esc(l.socialSignals)}</span>` : '<span class="cell-sub">—</span>' },
      {
        id: 'productionNeed', label: 'Production Brief & Scale', defaultWidth: 210, group: 'MICE & RFP Specs',
        render: (l) => `<span class="cell-sub clamp-2" style="color:var(--ink);">${esc(l.productionNeed || '-')}</span>${l.estimatedScale ? `<span class="cell-sub"><strong>Scale:</strong> ${esc(l.estimatedScale)}</span>` : '<span class="badge badge-warn">Scale Missing</span>'}`
      },
      {
        id: 'sources', label: 'Proof Sources (2+)', defaultWidth: 170, group: 'Pipeline & Proof',
        render: (l) => {
          const chips = getSources(l).map((s) => `<a class="source-chip" data-stop-row="1" href="${esc(s.url)}" target="_blank" rel="noopener" title="${esc(s.url)}">${esc(s.label)}</a>`).join('');
          return `<div class="source-chips">${chips || '<span class="cell-sub">—</span>'}</div>`;
        }
      },
      {
        id: 'status', label: 'Pipeline Stage', sortKey: 'status', defaultWidth: 150, group: 'Pipeline & Proof', noRowClick: true,
        render: (l) => {
          const cur = normalizeStatus(l.status);
          return `<select class="inline-status" data-status-id="${esc(l.id)}">${STATUSES.map((st) => `<option value="${esc(st)}" ${cur === st ? 'selected' : ''}>${esc(st)}</option>`).join('')}</select>`;
        }
      },
      {
        id: 'followUpDate', label: 'Follow-Up & Note (✎)', sortKey: 'followUpDate', defaultWidth: 165, editable: 'followUpDate', group: 'Pipeline & Proof', noRowClick: true,
        render: (l) => `<div class="inline-editable-cell" data-inline-edit="followUpDate" data-lead-id="${esc(l.id)}"><span class="mono" style="font-size:11px;font-weight:600;color:${l.followUpDate ? 'var(--emerald)' : 'var(--ink-muted)'};">${esc(l.followUpDate || 'Set follow-up ✎')}</span>${l.notes ? `<span class="cell-sub clamp-2" title="${esc(l.notes)}">${esc(l.notes)}</span>` : ''}</div>`
      },
      {
        id: 'hook', label: 'Pitch Strategy & Actions', defaultWidth: 215, group: 'Pipeline & Proof', noRowClick: true,
        render: (l) => `<span class="cell-sub">${esc((l.hookTr || '').slice(0, 62))}${(l.hookTr || '').length > 62 ? '…' : ''}</span><div class="action-row"><button type="button" class="mini-btn" data-action="open-drawer" data-id="${esc(l.id)}">Dossier &amp; RFP</button><button type="button" class="mini-btn" data-action="open-pdf" data-id="${esc(l.id)}">PDF</button></div>`
      }
    ];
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
      company: ['Organization', (l) => l.company],
      entityIds: ['Org/Hotel IDs', (l) => `${l.orgId || l.id} | ${l.primaryVenueId || ''}`],
      venueFormat: ['Venue Format & Priority', (l) => `${l.venueFormat || ''} | ${l.targetPriority || ''}`],
      miceCategory: ['MICE Category', (l) => `${l.micePillar} - ${l.miceCategory}`],
      paxSetup: ['PAX & Setup', (l) => `${l.paxTier} | ${l.roomSetup}`],
      rfpScope: ['Est. Budget USD', (l) => l.budgetEstimateUsd || 45000],
      score: ['Score & Segment', (l) => `${l.score} (${l.segment})`],
      completeness: ['Readiness %', (l) => getCompleteness(l).pct],
      country: ['Country', (l) => `${l.country} (${l.language})`],
      hqAddress: ['HQ Address', (l) => l.hqAddress || ''],
      pastVenue: ['Nerede Yaptı (Mekân | Yer | Adres | Tarih | Konu)', (l) => [l.pastActivityVenue || l.pastVenue || '', l.pastActivityLocation || '', l.pastActivityAddress || '', l.pastActivityDate || '', l.pastActivityTopic || ''].filter(Boolean).join(' | ')],
      targetVenue: ['Target Venue', (l) => l.targetVenue || ''],
      eventDate: ['Event & Date', (l) => `${l.eventTitle || ''} (${l.eventDate || ''})`],
      trackRecord5Y: ['5Y Track Record & Potential', (l) => `${l.yearlyHistory || ''} | ${l.potentialReason || ''}`.trim()],
      frequency: ['Frequency', (l) => l.frequency || ''],
      whyTurkey: ['Why Istanbul', (l) => l.whyTurkey || ''],
      contactName: ['Contact', (l) => `${l.contactName || ''} (${l.contactTitle || ''})`],
      corpEmail: ['Corp Email', (l) => l.corpEmail || l.email || ''],
      personalEmail: ['Direct Email', (l) => l.personalEmail || ''],
      whatsapp: ['WhatsApp', (l) => l.whatsapp || ''],
      altPhone: ['Office Phone', (l) => l.altPhone || ''],
      instagram: ['Instagram', (l) => l.instagram || ''],
      tiktok: ['TikTok', (l) => l.tiktok || ''],
      facebook: ['Facebook', (l) => l.facebook || ''],
      linkedin: ['LinkedIn', (l) => l.linkedin || ''],
      youtubeX: ['YouTube/X', (l) => [l.youtube, l.xAccount].filter(Boolean).join(' ')],
      socialSignals: ['Social Signals', (l) => l.socialSignals || ''],
      productionNeed: ['Production Brief', (l) => l.productionNeed || ''],
      sources: ['Sources', (l) => getSources(l).map((s) => s.url).join(' | ')],
      status: ['Pipeline Stage', (l) => normalizeStatus(l.status)],
      followUpDate: ['Follow-Up & Notes', (l) => `${l.followUpDate || ''} ${l.notes || ''}`.trim()],
      hook: ['Pitch Hook', (l) => l.hookTr || l.hookAr || '']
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
    STORAGE_KEY, LEGACY_KEYS, COLS_STORAGE_KEY, DENSITY_STORAGE_KEY,
    STATUSES, MICE_PILLARS, MICE_CATEGORIES, SVG_ICONS, esc, cleanPhone,
    normalizeStatus, miceBadgeClass, isBlank, isVagueVenue,
    getSources, getCompleteness, normalizeStage, getTimeBucket, getVenueCluster,
    socialDisplayHandle, socialHref, renderSocialChip, inferWhyTurkey,
    createColumns, downloadCsv
  };
})();
