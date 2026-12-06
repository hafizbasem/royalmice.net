/* ==========================================================================
   Royal MICE v6 — Application Engine (27 Columns, Map, Kanban, Outreach Studio)
   ========================================================================== */

const STORAGE_KEY = 'royal_mice_v6_leads_cache';
const COLS_STORAGE_KEY = 'royal_mice_v6_visible_cols';
const DENSITY_STORAGE_KEY = 'royal_mice_v6_density';

const STATUSES = [
  'Yeni Keşif',
  'Doğrulandı',
  'DM / Sosyal Atıldı',
  'WhatsApp Atıldı',
  'Mail Atıldı',
  'Görüşmede',
  'Teklif Verildi',
  'Anlaşıldı',
  'Arşiv'
];

const esc = (v) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
window.esc = esc;

const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));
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
  if (/bomonti|şişli|sisli|harbiye|icc|lütfi|lutfi|cevahir|taksim|talimhane|grand hyatt|conrad|divan|marriott|levent|wyndham|maslak|fairmont|zorlu/.test(txt)) {
    return 'Kongre Vadisi / Şişli / Levent';
  }
  if (/ifm|fuar|tüyap|tuyap|pullman|wow|ataköy|atakoy|havaliman|cnr|yeşilköy|yesilkoy|basın ekspres|basin ekspres/.test(txt)) {
    return 'İFM / Fuar / Ataköy';
  }
  if (/çırağan|ciragan|swiss|bosphorus|boğaz|bogaz|mandarin|shangri|four seasons|kempinski|tarabya|esma sultan|sait halim|ortaköy|beşiktaş/.test(txt)) {
    return 'Boğaz & VIP Oteller';
  }
  if (/haliç|halic|tersane|golden horn|rixos|sütlüce|sutluce/.test(txt)) {
    return 'Haliç & Tersane';
  }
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
  if (l.segment === 'P0-ARAP') return 'Arap/MENA yatırımcı ve heyetler için 4 saat uçuş, vize/giriş kolaylığı ve yüksek kongre kapasitesi.';
  if (l.segment === 'P1-YABANCI') return 'Avrupa-Asya-MENA ortak merkezi, güçlü 5 yıldızlı kongre otelleri ve maliyet avantajı.';
  return 'İstanbul merkezli bayi, hekim ve fuar ekosistemi; yıllık kurumsal buluşma geleneği.';
}

let selectedIds = new Set();

const COLUMNS = [
  {
    id: 'select', label: '✓', sticky: 'sticky-col-1', locked: true, noRowClick: true, group: 'Temel',
    headerRender: () => `<input type="checkbox" id="chkSelectAll" title="Görünür satırları seç" />`,
    render: (l) => `<input type="checkbox" class="row-select-chk" data-sel-id="${esc(l.id)}" ${selectedIds.has(l.id) ? 'checked' : ''} />`
  },
  { id: 'num', label: '#', sticky: 'sticky-col-2', locked: true, group: 'Temel', render: (_, i) => `<span class="col-num">${i + 1}</span>` },
  {
    id: 'eventStage', label: 'Evre (Yaptı/Yapacak)', sortKey: 'eventStage', sticky: 'sticky-col-3', locked: true, group: 'Etkinlik',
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
    id: 'country', label: 'Ülke & Dil', sortKey: 'country', group: 'Temel',
    render: (l) => `<span class="cell-title">${esc(l.country || '-')}</span><span class="cell-sub">${esc(l.language || '-')}</span>`
  },
  {
    id: 'hqAddress', label: 'Firma Açık Adresi', sortKey: 'hqAddress', group: 'İletişim & Adres',
    render: (l) => l.hqAddress
      ? `<span class="cell-sub" style="color:var(--ink); display:flex; gap:5px; align-items:flex-start;">${SVG_ICONS.pin}<span>${esc(l.hqAddress)}</span></span>`
      : '<span class="cell-sub" style="color:#94A3B8;">Merkez adresi taranıyor</span>'
  },
  { id: 'pastVenue', label: 'Nerede Yaptı?', sortKey: 'pastVenue', group: 'Etkinlik', render: (l) => `<span class="cell-title">${esc(l.pastVenue || l.venue || '-')}</span>` },
  { id: 'targetVenue', label: 'Nerede Yapacak / Yapabilir?', sortKey: 'targetVenue', group: 'Etkinlik', render: (l) => `<span class="cell-sub" style="color:var(--ink); font-weight:500;">${esc(l.targetVenue || l.venue || 'İstanbul Kongre Kümesi')}</span>` },
  { id: 'eventDate', label: 'Etkinlik & Tarih', sortKey: 'eventDate', group: 'Etkinlik', render: (l) => `<span class="cell-title">${esc(l.eventTitle || '-')}</span><span class="cell-sub mono">${esc(l.eventDate || '-')}</span>` },
  { id: 'frequency', label: 'Tekrar Sıklığı', sortKey: 'frequency', group: 'Etkinlik', render: (l) => `<span class="badge badge-slate">${esc(l.frequency || 'Yılda 1x')}</span>` },
  { id: 'whyTurkey', label: 'Nasıl & Neden Türkiye?', group: 'Etkinlik', render: (l) => `<span class="cell-sub" style="color:var(--ink-secondary);">${esc(l.whyTurkey || inferWhyTurkey(l))}</span>` },
  { id: 'contactName', label: 'Karar Verici & Rol', sortKey: 'contactName', group: 'İletişim & Adres', render: (l) => `<span class="cell-title">${esc(l.contactName || '-')}</span><span class="cell-sub">${esc(l.contactTitle || '-')}</span>` },
  {
    id: 'corpEmail', label: 'Kurumsal E-posta', sortKey: 'corpEmail', group: 'İletişim & Adres',
    render: (l) => {
      const mail = l.corpEmail || l.email || '';
      if (!mail) return '<span class="cell-sub">—</span>';
      return `<span class="mono">${esc(mail)}</span><div class="action-row">${l.emailVerified ? '<span class="badge badge-mx">MX ✓</span>' : ''}<button class="mini-btn" onclick="event.stopPropagation(); copyText('${esc(mail)}','Kurumsal e-posta kopyalandı')">Kopyala</button></div>`;
    }
  },
  {
    id: 'personalEmail', label: 'Bireysel / Direkt E-posta', sortKey: 'personalEmail', group: 'İletişim & Adres',
    render: (l) => {
      const pmail = l.personalEmail || '';
      if (!pmail) return '<span class="cell-sub" style="color:#94A3B8;">Şahsi mail yok</span>';
      return `<span class="mono" style="color:var(--sapphire); font-weight:600;">${esc(pmail)}</span><div class="action-row"><span class="badge badge-blue">Direkt</span><button class="mini-btn" onclick="event.stopPropagation(); copyText('${esc(pmail)}','Bireysel e-posta kopyalandı')">Kopyala</button></div>`;
    }
  },
  {
    id: 'whatsapp', label: 'Doğrudan WhatsApp', sortKey: 'whatsapp', group: 'İletişim & Adres',
    render: (l) => {
      const num = cleanPhone(l.whatsapp);
      if (!l.whatsapp) return '<span class="cell-sub">—</span>';
      const waHref = num ? `https://wa.me/${num}?text=${encodeURIComponent(l.hookAr || l.hookTr || '')}` : '#';
      return `<span class="mono">${esc(l.whatsapp)}</span><div class="action-row">${l.waBusiness ? '<span class="badge badge-will">WA Biz</span>' : ''}${num ? `<a class="mini-btn wa" href="${waHref}" target="_blank" rel="noopener" onclick="event.stopPropagation()">WA Aç</a>` : ''}<button class="mini-btn" onclick="event.stopPropagation(); copyText('${esc(l.whatsapp)}','WhatsApp kopyalandı')">Kopyala</button></div>`;
    }
  },
  { id: 'altPhone', label: 'Sabit / 2. Telefon', group: 'İletişim & Adres', render: (l) => l.altPhone ? `<span class="mono">${esc(l.altPhone)}</span>` : '<span class="cell-sub">—</span>' },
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
  { id: 'socialSignals', label: 'Sosyal Sinyal & Meta Reklamı', group: 'Sosyal Medya', render: (l) => l.socialSignals ? `<span class="cell-sub" style="color:var(--ink);">${esc(l.socialSignals)}</span>` : '<span class="cell-sub">—</span>' },
  { id: 'productionNeed', label: 'Teknik İhtiyaç & Ölçek', group: 'Satış & Prodüksiyon', render: (l) => `<span class="cell-sub" style="color:var(--ink);">${esc(l.productionNeed || '-')}</span>${l.estimatedScale ? `<span class="cell-sub"><strong>Ölçek:</strong> ${esc(l.estimatedScale)}</span>` : ''}` },
  {
    id: 'sources', label: 'Kanıt Kaynakları (2+)', group: 'Satış & Prodüksiyon',
    render: (l) => {
      const chips = (l.sources || []).map((s) => `<a class="source-chip" href="${esc(s.url || '#')}" target="_blank" rel="noopener" onclick="event.stopPropagation()">${esc(s.label)}</a>`).join('');
      return `<div class="source-chips">${chips || '<span class="cell-sub">—</span>'}</div>`;
    }
  },
  {
    id: 'status', label: 'CRM Durumu', sortKey: 'status', group: 'Satış & Prodüksiyon', noRowClick: true,
    render: (l) => `<select class="inline-status" data-status-id="${esc(l.id)}">${STATUSES.map((st) => `<option value="${esc(st)}" ${l.status === st ? 'selected' : ''}>${esc(st)}</option>`).join('')}</select>`
  },
  {
    id: 'hook', label: 'Satış Kancası & İşlem', group: 'Satış & Prodüksiyon', noRowClick: true,
    render: (l) => `<span class="cell-sub">${esc((l.hookTr || '').slice(0, 72))}${(l.hookTr || '').length > 72 ? '…' : ''}</span><div class="action-row"><button class="mini-btn" onclick="openDrawer('${esc(l.id)}')">360° + Teklif</button><button class="mini-btn danger" onclick="deleteLead('${esc(l.id)}')">Sil</button></div>`
  }
];

const COLUMN_PRESETS = {
  all: COLUMNS.map((c) => c.id),
  outreach: ['select', 'num', 'eventStage', 'company', 'score', 'country', 'hqAddress', 'targetVenue', 'eventDate', 'contactName', 'corpEmail', 'personalEmail', 'whatsapp', 'altPhone', 'instagram', 'facebook', 'status', 'hook'],
  social: ['select', 'num', 'eventStage', 'company', 'country', 'contactName', 'instagram', 'tiktok', 'facebook', 'linkedin', 'youtubeX', 'socialSignals', 'whatsapp', 'personalEmail', 'status', 'hook'],
  venue: ['select', 'num', 'eventStage', 'company', 'country', 'pastVenue', 'targetVenue', 'eventDate', 'frequency', 'whyTurkey', 'productionNeed', 'sources', 'status']
};

let leads = [];
let visibleCols = new Set(COLUMN_PRESETS.all);
let activeView = 'ALL';
let activeTimeBucket = null;
let activeCluster = null;
let activeChannel = null;
let sortState = { key: 'score', dir: 'desc' };
let activeLeadId = null;

function showToast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => t.classList.remove('show'), 2500);
}

window.copyText = async (txt, msg = 'Kopyalandı') => {
  try {
    await navigator.clipboard.writeText(txt);
    showToast(msg);
  } catch (_) {
    showToast('Metni seçerek kopyalayabilirsiniz.');
  }
};

function saveLeads() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(leads));
  renderAll();
}

async function initLeads() {
  let fileLeads = [];
  try {
    const res = await fetch('data/leads.json?t=' + Date.now());
    if (res.ok) fileLeads = await res.json();
  } catch (_) { /* ignore */ }

  const savedRaw = localStorage.getItem(STORAGE_KEY);
  if (savedRaw && Array.isArray(fileLeads) && fileLeads.length > 0) {
    try {
      const saved = JSON.parse(savedRaw);
      const savedMap = new Map(saved.map((x) => [x.id, x]));
      const merged = fileLeads.map((fl) => {
        const prev = savedMap.get(fl.id);
        return prev ? { ...fl, status: prev.status || fl.status, notes: prev.notes || fl.notes } : fl;
      });
      const fileIds = new Set(fileLeads.map((x) => x.id));
      for (const s of saved) {
        if (!fileIds.has(s.id) && String(s.id).startsWith('lead-')) merged.unshift(s);
      }
      leads = merged;
      saveLeads();
      return;
    } catch (_) { /* ignore */ }
  }

  leads = Array.isArray(fileLeads) ? fileLeads : [];
  saveLeads();
}

function hasSocial(l) {
  return Boolean(l.instagram || l.tiktok || l.facebook || l.linkedin || l.youtube || l.xAccount);
}

function getFilteredLeads() {
  const q = ($('#searchInput').value || '').trim().toLowerCase();
  const seg = $('#filterSegment').value;
  const stg = $('#filterStage').value;
  const st = $('#filterStatus').value;
  const minScore = Number($('#filterMinScore').value) || 0;

  const list = leads.filter((l) => {
    const stage = normalizeStage(l);
    if (seg !== 'ALL' && l.segment !== seg) return false;
    if (stg !== 'ALL' && stage !== stg) return false;
    if (st !== 'ALL' && l.status !== st) return false;
    if ((Number(l.score) || 0) < minScore) return false;

    if (activeView === 'YAPACAK' && stage !== 'YAPACAK') return false;
    if (activeView === 'YAPABILIR' && stage !== 'YAPABİLİR') return false;
    if (activeView === 'YAPTI' && stage !== 'YAPTI') return false;
    if (activeView === 'ARAB_P0' && l.segment !== 'P0-ARAP') return false;
    if (activeView === 'FOREIGN' && l.segment === 'P2-TR' && !l.isForeign5Y) return false;
    if (activeView === 'PERSONAL_WA' && !(l.personalEmail || cleanPhone(l.whatsapp).length >= 7)) return false;
    if (activeView === 'SOCIAL_IG_TT' && !(l.instagram || l.tiktok)) return false;
    if (activeView === 'SOCIAL_FB' && !l.facebook) return false;

    if (activeTimeBucket && getTimeBucket(l) !== activeTimeBucket) return false;
    if (activeCluster && getVenueCluster(l) !== activeCluster) return false;
    if (activeChannel) {
      if (activeChannel === 'instagram' && !l.instagram) return false;
      if (activeChannel === 'tiktok' && !l.tiktok) return false;
      if (activeChannel === 'facebook' && !l.facebook) return false;
      if (activeChannel === 'linkedin' && !l.linkedin) return false;
      if (activeChannel === 'personalEmail' && !l.personalEmail) return false;
      if (activeChannel === 'whatsapp' && cleanPhone(l.whatsapp).length < 7) return false;
    }

    if (q) {
      const hay = [
        l.company, l.country, l.language, l.vertical, l.hqAddress,
        l.pastVenue, l.targetVenue, l.venue, l.eventTitle, l.eventDate, l.whyTurkey,
        l.contactName, l.contactTitle, l.corpEmail, l.email, l.personalEmail, l.whatsapp, l.altPhone,
        l.instagram, l.tiktok, l.facebook, l.linkedin, l.youtube, l.xAccount, l.socialSignals,
        l.productionNeed, l.hookTr, l.hookAr, (l.sources || []).map((s) => s.label).join(' ')
      ].join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  list.sort((a, b) => {
    const k = sortState.key;
    const mul = sortState.dir === 'asc' ? 1 : -1;
    if (k === 'score') return ((Number(a.score) || 0) - (Number(b.score) || 0)) * mul;
    if (k === 'eventStage') return normalizeStage(a).localeCompare(normalizeStage(b), 'tr') * mul;
    if (k === 'corpEmail') return String(a.corpEmail || a.email || '').localeCompare(String(b.corpEmail || b.email || ''), 'tr') * mul;
    return String(a[k] || '').localeCompare(String(b[k] || ''), 'tr') * mul;
  });

  return list;
}

// ==========================================================================
// KPIs & SVG Infographics
// ==========================================================================
function renderKPIs() {
  const total = leads.length;
  $('#kpiTotal').textContent = total;
  $('#kpiWillDo').textContent = leads.filter((l) => normalizeStage(l) === 'YAPACAK').length;
  $('#kpiCanDo').textContent = leads.filter((l) => normalizeStage(l) === 'YAPABİLİR').length;
  $('#kpiDidDo').textContent = leads.filter((l) => normalizeStage(l) === 'YAPTI').length;
  $('#kpiArab').textContent = leads.filter((l) => l.segment === 'P0-ARAP').length;
  const pMails = leads.filter((l) => Boolean(l.personalEmail)).length;
  const wa = leads.filter((l) => cleanPhone(l.whatsapp).length >= 7).length;
  $('#kpiDirectReach').textContent = `${pMails} / ${wa}`;
  $('#kpiSocial').textContent = leads.filter(hasSocial).length;
}

function renderTimelineChart() {
  const buckets = [
    { id: '2021-2023', label: '21–23' },
    { id: '2024', label: '2024' },
    { id: '2025', label: '2025' },
    { id: '2026-PAST', label: '2026 Geçmiş' },
    { id: '2026-12', label: '2026 Ara' },
    { id: '2027', label: '2027 Q1–4' },
    { id: 'POTENTIAL', label: 'Potansiyel' }
  ];

  const counts = buckets.map((b) => {
    const sub = leads.filter((l) => getTimeBucket(l) === b.id);
    return {
      ...b,
      total: sub.length,
      will: sub.filter((x) => normalizeStage(x) === 'YAPACAK').length,
      can: sub.filter((x) => normalizeStage(x) === 'YAPABİLİR').length,
      did: sub.filter((x) => normalizeStage(x) === 'YAPTI').length
    };
  });

  const maxVal = Math.max(1, ...counts.map((c) => c.total));
  const w = 490;
  const h = 148;
  const slotW = w / counts.length;
  const chartBottom = 114;
  const maxBarH = 82;

  const barsSvg = counts.map((c, i) => {
    const x = i * slotW + 6;
    const bw = slotW - 12;
    const totalH = (c.total / maxVal) * maxBarH;
    const hDid = (c.did / maxVal) * maxBarH;
    const hCan = (c.can / maxVal) * maxBarH;
    const hWill = (c.will / maxVal) * maxBarH;
    let curY = chartBottom;
    const yDid = curY - hDid; curY = yDid;
    const yCan = curY - hCan; curY = yCan;
    const yWill = curY - hWill;
    const isAct = activeTimeBucket === c.id;

    return `<g class="timeline-bar-group ${isAct ? 'active' : ''}" data-bucket="${c.id}">
      <rect class="bg-slot" x="${x - 3}" y="14" width="${bw + 6}" height="122" rx="8" fill="transparent" />
      ${hDid > 0 ? `<rect x="${x + 6}" y="${yDid}" width="${bw - 12}" height="${hDid}" rx="3" fill="#475569" />` : ''}
      ${hCan > 0 ? `<rect x="${x + 6}" y="${yCan}" width="${bw - 12}" height="${hCan}" rx="3" fill="#1D4ED8" />` : ''}
      ${hWill > 0 ? `<rect x="${x + 6}" y="${yWill}" width="${bw - 12}" height="${hWill}" rx="3" fill="#047857" />` : ''}
      <text x="${x + bw / 2}" y="${Math.max(24, chartBottom - totalH - 6)}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#0F172A">${c.total}</text>
      <text x="${x + bw / 2}" y="131" text-anchor="middle" font-size="9.5" font-weight="600" fill="#64748B">${c.label}</text>
    </g>`;
  }).join('');

  $('#timelineChart').innerHTML = `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="2021-2027 Zaman Çizelgesi">
    <line x1="8" y1="${chartBottom}" x2="${w - 8}" y2="${chartBottom}" stroke="rgba(15,23,42,0.12)" stroke-width="1" />
    ${barsSvg}
  </svg>
  <div style="display:flex;gap:12px;font-size:10.5px;color:var(--ink-secondary);margin-top:2px;">
    <span><i style="display:inline-block;width:8px;height:8px;border-radius:2px;background:#047857;margin-right:4px;"></i>YAPACAK</span>
    <span><i style="display:inline-block;width:8px;height:8px;border-radius:2px;background:#1D4ED8;margin-right:4px;"></i>YAPABİLİR</span>
    <span><i style="display:inline-block;width:8px;height:8px;border-radius:2px;background:#475569;margin-right:4px;"></i>YAPTI</span>
  </div>`;

  $('#btnResetTimelineFilter').hidden = !activeTimeBucket;
  $$('.timeline-bar-group').forEach((g) => {
    g.addEventListener('click', () => {
      const b = g.getAttribute('data-bucket');
      activeTimeBucket = activeTimeBucket === b ? null : b;
      renderAll();
    });
  });
}

function renderClusterChart() {
  const clusters = ['Kongre Vadisi / Şişli / Levent', 'İFM / Fuar / Ataköy', 'Boğaz & VIP Oteller', 'Haliç & Tersane', 'Anadolu Yakası & Diğer'];
  const counts = clusters.map((c) => ({ name: c, count: leads.filter((l) => getVenueCluster(l) === c).length }));
  const maxC = Math.max(1, ...counts.map((x) => x.count));
  $('#clusterChart').innerHTML = counts.map((c) => `
    <div class="cluster-row ${activeCluster === c.name ? 'active' : ''}" data-cluster="${esc(c.name)}">
      <span class="cluster-label" title="${esc(c.name)}">${esc(c.name)}</span>
      <div class="cluster-track"><div class="cluster-fill" style="width:${(c.count / maxC) * 100}%"></div></div>
      <span class="cluster-count">${c.count}</span>
    </div>
  `).join('');

  $('#btnResetClusterFilter').hidden = !activeCluster;
  $$('.cluster-row').forEach((row) => {
    row.addEventListener('click', () => {
      const cl = row.getAttribute('data-cluster');
      activeCluster = activeCluster === cl ? null : cl;
      renderAll();
    });
  });
}

function renderChannelChart() {
  const channels = [
    { id: 'instagram', label: 'Instagram', icon: SVG_ICONS.ig, count: leads.filter((l) => l.instagram).length },
    { id: 'tiktok', label: 'TikTok', icon: SVG_ICONS.tt, count: leads.filter((l) => l.tiktok).length },
    { id: 'facebook', label: 'Facebook', icon: SVG_ICONS.fb, count: leads.filter((l) => l.facebook).length },
    { id: 'linkedin', label: 'LinkedIn', icon: SVG_ICONS.li, count: leads.filter((l) => l.linkedin).length },
    { id: 'personalEmail', label: 'Bireysel Mail', icon: SVG_ICONS.mail, count: leads.filter((l) => l.personalEmail).length },
    { id: 'whatsapp', label: 'WhatsApp', icon: SVG_ICONS.wa, count: leads.filter((l) => cleanPhone(l.whatsapp).length >= 7).length }
  ];
  $('#socialChannelChart').innerHTML = channels.map((ch) => `
    <button class="channel-chip-btn ${activeChannel === ch.id ? 'active' : ''}" data-channel="${ch.id}">
      <span class="channel-left">${ch.icon}<span>${ch.label}</span></span>
      <span class="channel-right">${ch.count}</span>
    </button>
  `).join('');
  $('#btnResetChannelFilter').hidden = !activeChannel;
  $$('.channel-chip-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ch = btn.getAttribute('data-channel');
      activeChannel = activeChannel === ch ? null : ch;
      renderAll();
    });
  });
}

// ==========================================================================
// Table & Bulk Selection
// ==========================================================================
function updateBulkBar() {
  const bar = $('#bulkActionBar');
  const cnt = selectedIds.size;
  bar.hidden = cnt === 0;
  $('#bulkCountNum').textContent = cnt;
}

function renderTableHeader(activeCols, visibleList) {
  $('#crmHead').innerHTML = `<tr>${activeCols.map((col) => {
    const cls = [col.sticky || '', col.sortKey ? 'sortable' : ''].filter(Boolean).join(' ');
    if (col.headerRender) return `<th class="${cls}">${col.headerRender()}</th>`;
    const arrow = col.sortKey ? (sortState.key === col.sortKey ? (sortState.dir === 'asc' ? ' ↑' : ' ↓') : ' ⇅') : '';
    return `<th class="${cls}" ${col.sortKey ? `data-sort="${col.sortKey}"` : ''}>${esc(col.label)}${arrow}</th>`;
  }).join('')}</tr>`;

  const chkAll = $('#chkSelectAll');
  if (chkAll) {
    chkAll.checked = visibleList.length > 0 && visibleList.every((x) => selectedIds.has(x.id));
    chkAll.addEventListener('change', (e) => {
      visibleList.forEach((x) => (e.target.checked ? selectedIds.add(x.id) : selectedIds.delete(x.id)));
      updateBulkBar();
      renderTable();
    });
  }

  $$('#crmHead th.sortable').forEach((th) => {
    th.addEventListener('click', () => {
      const key = th.dataset.sort;
      sortState = sortState.key === key ? { key, dir: sortState.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: key === 'score' ? 'desc' : 'asc' };
      renderTable();
    });
  });
}

function renderTable() {
  const activeCols = COLUMNS.filter((c) => visibleCols.has(c.id));
  const list = getFilteredLeads();
  renderTableHeader(activeCols, list);
  $('#visibleColBadge').textContent = activeCols.length;
  $('#visibleCountInfo').textContent = `${list.length} / ${leads.length} kurum gösteriliyor (${activeCols.length} aktif sütun)`;

  const tbody = $('#crmBody');
  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="${activeCols.length}" style="text-align:center; padding:36px; color:var(--ink-muted);">Eşleşen kayıt yok. Filtreleri sıfırlayın.</td></tr>`;
    updateBulkBar();
    return;
  }

  tbody.innerHTML = list.map((l, idx) => `<tr data-id="${esc(l.id)}">${activeCols.map((col) => {
    const cls = col.sticky || '';
    const clickStop = col.noRowClick ? 'onclick="event.stopPropagation()"' : '';
    return `<td class="${cls}" ${clickStop}>${col.render(l, idx)}</td>`;
  }).join('')}</tr>`).join('');

  $$('.row-select-chk').forEach((chk) => {
    chk.addEventListener('change', (e) => {
      const id = e.target.getAttribute('data-sel-id');
      if (e.target.checked) selectedIds.add(id);
      else selectedIds.delete(id);
      updateBulkBar();
    });
  });

  $$('.inline-status').forEach((sel) => {
    sel.addEventListener('change', (e) => {
      const id = e.target.getAttribute('data-status-id');
      const item = leads.find((x) => x.id === id);
      if (item) {
        item.status = e.target.value;
        saveLeads();
        showToast(`Durum güncellendi: ${item.status}`);
      }
    });
  });

  $$('#crmBody tr[data-id]').forEach((row) => {
    row.addEventListener('click', () => openDrawer(row.getAttribute('data-id')));
  });

  updateBulkBar();
}

// ==========================================================================
// Column Studio & Density
// ==========================================================================
function renderColumnStudio() {
  $('#columnCheckboxes').innerHTML = COLUMNS.map((c) => `
    <label class="col-check-item">
      <input type="checkbox" data-col-id="${c.id}" ${visibleCols.has(c.id) ? 'checked' : ''} ${c.locked ? 'disabled' : ''} />
      <span>${esc(c.label)}</span>
    </label>
  `).join('');

  $$('#columnCheckboxes input[data-col-id]').forEach((inp) => {
    inp.addEventListener('change', (e) => {
      const id = e.target.getAttribute('data-col-id');
      if (e.target.checked) visibleCols.add(id);
      else visibleCols.delete(id);
      localStorage.setItem(COLS_STORAGE_KEY, JSON.stringify(Array.from(visibleCols)));
      renderTable();
    });
  });
}

function initSettings() {
  try {
    const savedCols = JSON.parse(localStorage.getItem(COLS_STORAGE_KEY) || 'null');
    if (Array.isArray(savedCols) && savedCols.length >= 4) visibleCols = new Set(savedCols);
  } catch (_) { /* ignore */ }
  applyDensity(localStorage.getItem(DENSITY_STORAGE_KEY) || 'standard');
  renderColumnStudio();
}

function applyDensity(mode) {
  const wrap = $('#gridWrapper');
  wrap.classList.remove('density-compact', 'density-standard', 'density-expanded');
  wrap.classList.add(`density-${mode}`);
  $$('.density-btn').forEach((b) => b.classList.toggle('active', b.dataset.density === mode));
  localStorage.setItem(DENSITY_STORAGE_KEY, mode);
}

// ==========================================================================
// 360° Right Liquid Glass Drawer + Outreach & Package Studio
// ==========================================================================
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
  // TR
  if (channel === 'dm') return `Merhaba ${l.company} ekibi, İstanbuldaki (${venue}) etkinliğiniz için Royal MICE olarak ${scopeStr} paketini tek elden sunabiliriz.`;
  if (channel === 'email') return `Sayın ${name},\n\nRoyal MICE İstanbul olarak ${venue} organizasyonunuz için ${scopeStr} kapsayan anahtar teslim prodüksiyon ve otel/simultane teklifi sunmaktan memnuniyet duyarız.\n\nSaygılarımızla,\nRoyal MICE İstanbul`;
  return `Merhaba ${name}, ${l.eventTitle || 'İstanbul etkinliğiniz'} için ${venue} lokasyonunda ${scopeStr} desteği verebiliriz.`;
}

window.openDrawer = (id) => {
  const l = leads.find((x) => x.id === id);
  if (!l) return;
  activeLeadId = id;

  const stg = normalizeStage(l);
  const stgCls = stg === 'YAPACAK' ? 'badge-will' : stg === 'YAPABİLİR' ? 'badge-can' : 'badge-did';
  const segCls = l.segment === 'P0-ARAP' ? 'badge-brass' : l.segment === 'P1-YABANCI' ? 'badge-blue' : 'badge-slate';
  $('#drawerBadges').innerHTML = `
    <span class="badge ${stgCls}">${stg}</span>
    <span class="badge ${segCls}">${esc(l.segment)} · SKOR ${Number(l.score) || 0}/100</span>
    ${l.mapCluster ? `<span class="badge badge-slate">${esc(l.mapCluster)}</span>` : ''}
  `;
  $('#drawerCompany').textContent = l.company;

  const corpMail = l.corpEmail || l.email || '';
  const persMail = l.personalEmail || '';
  const waNum = cleanPhone(l.whatsapp);
  const socialItems = [
    { label: 'Instagram', icon: SVG_ICONS.ig, val: l.instagram, pf: 'ig' },
    { label: 'TikTok', icon: SVG_ICONS.tt, val: l.tiktok, pf: 'tt' },
    { label: 'Facebook', icon: SVG_ICONS.fb, val: l.facebook, pf: 'fb' },
    { label: 'LinkedIn', icon: SVG_ICONS.li, val: l.linkedin, pf: 'li' },
    { label: 'YouTube', icon: SVG_ICONS.yt, val: l.youtube, pf: 'yt' },
    { label: 'X / Twitter', icon: SVG_ICONS.x, val: l.xAccount, pf: 'x' }
  ];

  let curLang = l.segment === 'P0-ARAP' ? 'AR' : l.segment === 'P2-TR' ? 'TR' : 'EN';
  let curChan = 'wa';

  $('#drawerBody').innerHTML = `
    <div class="drawer-section">
      <h4>Kurum, Adres &amp; Etkinlik Konumu</h4>
      <div class="kv">
        <span>Ülke / Köken</span><strong>${esc(l.country)} (${esc(l.originHub || '-')}) · ${esc(l.language)}</strong>
        <span>Açık Adres</span><strong>${esc(l.hqAddress || 'Resmi site adres taraması devam ediyor')}</strong>
        <span>Etkinlik &amp; Tarih</span><strong>${esc(l.eventTitle || '-')} (${esc(l.eventDate || '-')})</strong>
        <span>Nerede Yaptı?</span><strong>${esc(l.pastVenue || l.venue || '-')}</strong>
        <span>Nerede Yapabilir?</span><strong>${esc(l.targetVenue || l.venue || 'İstanbul Kongre Kümesi')}</strong>
        <span>Neden Türkiye?</span><strong>${esc(l.whyTurkey || inferWhyTurkey(l))}</strong>
      </div>
    </div>

    <div class="drawer-section">
      <h4>Karar Verici &amp; Doğrudan İletişim Kanalları</h4>
      <div class="kv">
        <span>İlgili Kişi</span><strong>${esc(l.contactName || '-')} (${esc(l.contactTitle || '-')})</strong>
        <span>Kurumsal Mail</span><strong class="mono">${esc(corpMail || '-')} ${l.emailVerified && corpMail ? '✓ MX' : ''}</strong>
        <span>Bireysel Mail</span><strong class="mono" style="color:var(--sapphire);">${esc(persMail || 'Doğrulanmış şahsi mail yok')}</strong>
        <span>WhatsApp</span><strong class="mono">${esc(l.whatsapp || '-')} ${l.waBusiness ? '(WA Business)' : ''}</strong>
        <span>2. / Sabit Tel</span><strong class="mono">${esc(l.altPhone || '-')}</strong>
      </div>
    </div>

    <div class="drawer-section">
      <h4>Sosyal Medya Hesapları &amp; Sinyaller</h4>
      <div class="social-drawer-grid">
        ${socialItems.map((it) => {
          const href = it.val ? socialHref(it.val, it.pf) : '#';
          const text = it.val ? socialDisplayHandle(it.val) : 'Tespit edilmedi';
          return `<a class="social-drawer-card ${it.val ? '' : 'empty'}" href="${esc(href)}" target="_blank" rel="noopener">
            <span style="display:flex;align-items:center;gap:6px;font-weight:600;">${it.icon} ${it.label}</span>
            <span class="mono" style="max-width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(text)}</span>
          </a>`;
        }).join('')}
      </div>
      ${l.socialSignals ? `<p style="margin:10px 0 0; font-size:11.5px; color:var(--ink-secondary);"><strong>Sosyal Sinyal:</strong> ${esc(l.socialSignals)}</p>` : ''}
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
      <h4>Kanıt Kaynakları &amp; Ekip Notları</h4>
      <div class="source-chips" style="margin-bottom:10px;">
        ${(l.sources || []).map((s) => `<a class="source-chip" href="${esc(s.url || '#')}" target="_blank" rel="noopener">${esc(s.label)}</a>`).join('')}
      </div>
      <textarea id="drawerNoteInput" rows="2" style="width:100%; border:1px solid var(--hairline-strong); border-radius:8px; padding:8px; font-family:var(--font-sans); font-size:12px;">${esc(l.notes || '')}</textarea>
      <div class="action-row" style="margin-top:8px;">
        <button class="btn btn-primary btn-sm" id="btnSaveDrawerNote">Notu Kaydet</button>
      </div>
    </div>
  `;

  const refreshStudio = () => {
    const mods = $$('.studio-mod:checked').map((x) => x.value);
    const msg = composeStudioMessage(l, curLang, curChan, mods);
    const box = $('#studioMsgOutput');
    box.value = msg;
    box.style.direction = curLang === 'AR' ? 'rtl' : 'ltr';
    box.style.textAlign = curLang === 'AR' ? 'right' : 'left';
    const waBtn = $('#btnSendStudioWa');
    if (waBtn && waNum) waBtn.href = `https://wa.me/${waNum}?text=${encodeURIComponent(msg)}`;
    const mailBtn = $('#btnSendStudioMail');
    if (mailBtn && (persMail || corpMail)) mailBtn.href = `mailto:${encodeURIComponent(persMail || corpMail)}?subject=${encodeURIComponent('Royal MICE Istanbul — ' + (l.eventTitle || l.company))}&body=${encodeURIComponent(msg)}`;
  };

  $$('.studio-lang').forEach((b) => b.addEventListener('click', () => {
    $$('.studio-lang').forEach((x) => x.classList.remove('active'));
    b.classList.add('active');
    curLang = b.dataset.lang;
    refreshStudio();
  }));
  $$('.studio-chan').forEach((b) => b.addEventListener('click', () => {
    $$('.studio-chan').forEach((x) => x.classList.remove('active'));
    b.classList.add('active');
    curChan = b.dataset.chan;
    refreshStudio();
  }));
  $$('.studio-mod').forEach((c) => c.addEventListener('change', refreshStudio));
  $('#btnCopyStudioMsg').addEventListener('click', () => copyText($('#studioMsgOutput').value, 'Teklif metni kopyalandı'));
  refreshStudio();

  $('#btnSaveDrawerNote').addEventListener('click', () => {
    l.notes = $('#drawerNoteInput').value;
    saveLeads();
    showToast('Firma notu kaydedildi');
  });

  $('#detailDrawer').classList.add('open');
  $('#detailDrawer').setAttribute('aria-hidden', 'false');
  $('#drawerBackdrop').classList.add('open');
};

function closeDrawer() {
  $('#detailDrawer').classList.remove('open');
  $('#detailDrawer').setAttribute('aria-hidden', 'true');
  $('#drawerBackdrop').classList.remove('open');
  activeLeadId = null;
}

window.deleteLead = (id) => {
  if (!confirm('Bu kurum kaydını silmek istediğinize emin misiniz?')) return;
  leads = leads.filter((l) => l.id !== id);
  selectedIds.delete(id);
  if (activeLeadId === id) closeDrawer();
  saveLeads();
  showToast('Kayıt silindi');
};

// ==========================================================================
// Other Tabs + Spotlight Command Palette
// ==========================================================================
function renderOsintTab() {
  const target = $('#dorkTargetInput').value.trim() || 'Hilton Bomonti';
  const city = $('#dorkCityInput').value.trim() || 'Istanbul';
  $('#osintMethodsGrid').innerHTML = window.ROYAL_REF.OSINT_METHODS.map((m) => {
    const query = m.template.replaceAll('{target}', target).replaceAll('{city}', city);
    const url = m.engine === 'direct' ? query : `https://www.google.com/search?q=${encodeURIComponent(query)}`;
    return `<div class="intel-card">
      <div><span class="badge badge-brass">${esc(m.layer)}</span><h4>${esc(m.title)}</h4><p>${esc(m.desc)}</p></div>
      <div class="dork-code">${esc(query)}</div>
      <div class="action-row"><a class="btn btn-primary btn-sm" href="${esc(url)}" target="_blank" rel="noopener">Canlı Ara</a><button class="btn btn-glass btn-sm" onclick='copyText(${JSON.stringify(query)}, "Sorgu kopyalandı")'>Kopyala</button></div>
    </div>`;
  }).join('');
}

function renderVenuesTab() {
  const q = ($('#venueSearchInput').value || '').trim().toLowerCase();
  const list = window.ROYAL_REF.ISTANBUL_VENUES.filter((v) => !q || `${v.cluster} ${v.name} ${v.capacity}`.toLowerCase().includes(q));
  $('#venuesGrid').innerHTML = list.map((v) => `
    <div class="intel-card">
      <div>
        <div style="display:flex;justify-content:space-between;gap:6px;flex-wrap:wrap;margin-bottom:4px;">
          <span class="badge badge-brass">${esc(v.cluster)}</span><span class="badge badge-will">${esc(v.verify)}</span>
        </div>
        <h4>${esc(v.name)}</h4><p>${esc(v.capacity)}</p>
      </div>
      <div class="action-row">
        <button class="btn btn-primary btn-sm" onclick='launchVenueDork(${JSON.stringify(v.name)})'>Dork Motorunda Ara</button>
        <a class="btn btn-glass btn-sm" href="${esc(v.url)}" target="_blank" rel="noopener">Resmi Kaynak</a>
      </div>
    </div>
  `).join('');
}

window.launchVenueDork = (venueName) => {
  $('#dorkTargetInput').value = venueName.split(',')[0].replace(/\s*\(.*?\)\s*/g, '').trim();
  renderOsintTab();
  switchTab('osint');
  showToast(`Dork motoru "${$('#dorkTargetInput').value}" için güncellendi`);
};

function renderGithubTab() {
  $('#agentsPipeline').innerHTML = window.ROYAL_REF.AGENTS.map((a) => `<div class="agent-box"><strong>${esc(a.name)}</strong><span>${esc(a.desc)}</span></div>`).join('');
  $('#antigravityGrid').innerHTML = window.ROYAL_REF.ANTIGRAVITY_FEATURES.map((f) => `<div class="intel-card"><div><span class="badge badge-brass">${esc(f.tag)}</span><h4>${esc(f.name)}</h4><p>${esc(f.desc)}</p></div></div>`).join('');
  $('#githubToolsGrid').innerHTML = window.ROYAL_REF.GITHUB_TOOLS.map((g) => `
    <div class="intel-card">
      <div><div style="display:flex;justify-content:space-between;gap:6px;margin-bottom:4px;"><span class="badge badge-blue">${esc(g.role)}</span><span class="badge badge-slate">${esc(g.lang)}</span></div><h4>${esc(g.repo)}</h4><p>${esc(g.desc)}</p></div>
      <div class="action-row"><a class="btn btn-emerald btn-sm" href="${esc(g.url)}" target="_blank" rel="noopener">GitHub Repo</a><button class="btn btn-glass btn-sm" onclick="copyText('git clone ${esc(g.url)}.git', 'git clone komutu kopyalandı')">git clone</button></div>
    </div>
  `).join('');
}

function switchTab(tabId) {
  $$('.nav-tab').forEach((b) => {
    const on = b.dataset.tab === tabId;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  $$('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${tabId}`));
  if (tabId === 'map' && window.ROYAL_MAP) window.ROYAL_MAP.render(leads);
  if (tabId === 'kanban' && window.ROYAL_PIPELINE) window.ROYAL_PIPELINE.renderKanban(leads, moveLeadStatus);
  if (tabId === 'github' && window.ROYAL_PIPELINE) window.ROYAL_PIPELINE.renderInfraTelemetry(leads);
}

function moveLeadStatus(id, newStatus) {
  const item = leads.find((x) => x.id === id);
  if (item) {
    item.status = newStatus;
    saveLeads();
    showToast(`${item.company} -> ${newStatus}`);
  }
}

function renderCmdResults(q) {
  const term = (q || '').trim().toLowerCase();
  const quickActions = [
    { type: 'tab', title: 'Harita & İstanbul Küme Radarı', sub: 'Görünüme geç', action: () => switchTab('map') },
    { type: 'tab', title: 'Satış Hattı (Kanban Panosu)', sub: 'Görünüme geç', action: () => switchTab('kanban') },
    { type: 'tab', title: 'Altyapı & Canlı Veri Telemetrisi', sub: 'Görünüme geç', action: () => switchTab('github') }
  ].filter((a) => !term || a.title.toLowerCase().includes(term));

  const matches = leads.filter((l) => !term || `${l.company} ${l.country} ${l.instagram} ${l.targetVenue} ${l.corpEmail}`.toLowerCase().includes(term)).slice(0, 14);
  const el = $('#cmdPaletteResults');
  el.innerHTML = [
    ...quickActions.map((a, i) => `<button class="cmd-item" data-cmd-action="${i}"><div><strong>${esc(a.title)}</strong><span>${a.sub}</span></div><span class="badge badge-slate">Sekme</span></button>`),
    ...matches.map((l) => `<button class="cmd-item" data-cmd-lead="${esc(l.id)}"><div><strong>${esc(l.company)}</strong><span>${esc(l.country)} · ${esc(l.targetVenue || l.pastVenue || '')}</span></div><span class="badge badge-will">${normalizeStage(l)}</span></button>`)
  ].join('');

  el.querySelectorAll('[data-cmd-action]').forEach((b) => b.addEventListener('click', () => {
    quickActions[Number(b.getAttribute('data-cmd-action'))].action();
    closeCmdPalette();
  }));
  el.querySelectorAll('[data-cmd-lead]').forEach((b) => b.addEventListener('click', () => {
    const id = b.getAttribute('data-cmd-lead');
    closeCmdPalette();
    openDrawer(id);
  }));
}

function openCmdPalette() {
  $('#cmdPaletteModal').classList.add('open');
  $('#cmdPaletteModal').setAttribute('aria-hidden', 'false');
  renderCmdResults('');
  setTimeout(() => $('#cmdPaletteInput').focus(), 40);
}
function closeCmdPalette() {
  $('#cmdPaletteModal').classList.remove('open');
  $('#cmdPaletteModal').setAttribute('aria-hidden', 'true');
}

// ==========================================================================
// CSV / JSON Export
// ==========================================================================
function buildCsvRows(list) {
  const headers = [
    'Evre', 'Skor', 'Segment', 'Firma Adı', 'Ülke', 'Dil', 'Sektör', 'Ölçek',
    'Açık Adres', 'Nerede Yaptı', 'Nerede Yapabilir', 'Etkinlik Adı', 'Tarih', 'Tekrar',
    'Nasıl ve Neden Türkiye', 'Karar Verici', 'Unvan', 'Kurumsal E-posta', 'Bireysel E-posta',
    'WhatsApp', 'Alternatif Telefon', 'Instagram', 'TikTok', 'Facebook', 'LinkedIn',
    'YouTube', 'X', 'Sosyal Sinyal', 'Prodüksiyon İhtiyacı', 'Kaynaklar', 'Durum', 'Kanca TR', 'Mesaj AR', 'Notlar'
  ];
  const csvEsc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = list.map((l) => [
    normalizeStage(l), l.score, l.segment, l.company, l.country, l.language, l.vertical, l.companySize,
    l.hqAddress || '', l.pastVenue || l.venue || '', l.targetVenue || '', l.eventTitle, l.eventDate, l.frequency,
    l.whyTurkey || inferWhyTurkey(l), l.contactName, l.contactTitle, l.corpEmail || l.email || '', l.personalEmail || '',
    l.whatsapp || '', l.altPhone || '', l.instagram || '', l.tiktok || '', l.facebook || '', l.linkedin || '',
    l.youtube || '', l.xAccount || '', l.socialSignals || '', l.productionNeed || '',
    (l.sources || []).map((s) => `${s.label} (${s.url})`).join(' | '),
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

function exportJson() {
  const blob = new Blob([JSON.stringify(leads, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `royalmice-leads-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  showToast('JSON yedeği indirildi');
}

function handleImportFile(file) {
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const parsed = JSON.parse(String(e.target.result || ''));
      if (Array.isArray(parsed)) {
        leads = [...parsed, ...leads];
        saveLeads();
        showToast(`${parsed.length} kurum içe aktarıldı`);
      }
    } catch (_) {
      showToast('Geçersiz JSON dosyası');
    }
  };
  reader.readAsText(file, 'utf-8');
}

function renderAll() {
  renderKPIs();
  renderTimelineChart();
  renderClusterChart();
  renderChannelChart();
  renderTable();
  const activeTab = document.querySelector('.nav-tab.active')?.dataset.tab;
  if (activeTab === 'map' && window.ROYAL_MAP) window.ROYAL_MAP.render(leads);
  if (activeTab === 'kanban' && window.ROYAL_PIPELINE) window.ROYAL_PIPELINE.renderKanban(leads, moveLeadStatus);
  if (activeTab === 'github' && window.ROYAL_PIPELINE) window.ROYAL_PIPELINE.renderInfraTelemetry(leads);
}

// ==========================================================================
// Bindings
// ==========================================================================
$$('.nav-tab').forEach((btn) => btn.addEventListener('click', () => switchTab(btn.dataset.tab)));

$$('.smart-pill').forEach((pill) => {
  pill.addEventListener('click', () => {
    $$('.smart-pill').forEach((p) => p.classList.remove('active'));
    pill.classList.add('active');
    activeView = pill.dataset.view;
    renderTable();
  });
});

['#searchInput', '#filterSegment', '#filterStage', '#filterStatus'].forEach((id) => {
  $(id).addEventListener('input', renderTable);
  $(id).addEventListener('change', renderTable);
});
$('#filterMinScore').addEventListener('input', (e) => { $('#minScoreVal').textContent = e.target.value; renderTable(); });

$('#btnResetFilters').addEventListener('click', () => {
  $('#searchInput').value = '';
  $('#filterSegment').value = 'ALL';
  $('#filterStage').value = 'ALL';
  $('#filterStatus').value = 'ALL';
  $('#filterMinScore').value = 0;
  $('#minScoreVal').textContent = '0';
  activeView = 'ALL';
  activeTimeBucket = null;
  activeCluster = null;
  activeChannel = null;
  $$('.smart-pill').forEach((p) => p.classList.toggle('active', p.dataset.view === 'ALL'));
  renderAll();
});

$('#btnResetTimelineFilter').addEventListener('click', () => { activeTimeBucket = null; renderAll(); });
$('#btnResetClusterFilter').addEventListener('click', () => { activeCluster = null; renderAll(); });
$('#btnResetChannelFilter').addEventListener('click', () => { activeChannel = null; renderAll(); });

$('#btnToggleInfographics').addEventListener('click', () => {
  const deck = $('#infographicDeck');
  const isHidden = deck.style.display === 'none';
  deck.style.display = isHidden ? 'grid' : 'none';
  $('#btnToggleInfographics').textContent = isHidden ? 'Paneli Daralt' : 'İnfografikleri Aç';
});

$('#btnColumnStudio').addEventListener('click', () => { $('#columnStudio').hidden = !$('#columnStudio').hidden; });
$('#btnCloseColumnStudio').addEventListener('click', () => { $('#columnStudio').hidden = true; });
$$('.preset-btn').forEach((btn) => btn.addEventListener('click', () => {
  $$('.preset-btn').forEach((b) => b.classList.remove('active'));
  btn.classList.add('active');
  visibleCols = new Set(COLUMN_PRESETS[btn.dataset.preset] || COLUMN_PRESETS.all);
  localStorage.setItem(COLS_STORAGE_KEY, JSON.stringify(Array.from(visibleCols)));
  renderColumnStudio();
  renderTable();
}));

$$('.density-btn').forEach((btn) => btn.addEventListener('click', () => applyDensity(btn.dataset.density)));

// Bulk bar handlers
$('#bulkStatusSelect').addEventListener('change', (e) => {
  const val = e.target.value;
  if (!val) return;
  leads.forEach((l) => { if (selectedIds.has(l.id)) l.status = val; });
  e.target.value = '';
  saveLeads();
  showToast(`${selectedIds.size} kurum durumu -> ${val}`);
});
$('#btnBulkCopyEmails').addEventListener('click', () => {
  const mails = leads.filter((l) => selectedIds.has(l.id)).map((l) => l.personalEmail || l.corpEmail || l.email).filter(Boolean);
  if (!mails.length) { showToast('Seçili satırlarda e-posta bulunamadı'); return; }
  copyText(mails.join(', '), `${mails.length} e-posta kopyalandı`);
});
$('#btnBulkExportCsv').addEventListener('click', () => {
  const sel = leads.filter((l) => selectedIds.has(l.id));
  downloadCsv(sel, `Royal_MICE_Selected_${sel.length}.csv`);
  showToast(`${sel.length} seçili kurum CSV indirildi`);
});
$('#btnClearSelection').addEventListener('click', () => { selectedIds.clear(); renderTable(); });

// Command Palette
$('#btnCmdPalette').addEventListener('click', openCmdPalette);
$('#btnCloseCmdPalette').addEventListener('click', closeCmdPalette);
$('#cmdPaletteInput').addEventListener('input', (e) => renderCmdResults(e.target.value));
window.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openCmdPalette(); }
  if (e.key === 'Escape') { closeCmdPalette(); closeDrawer(); }
});

$('#btnCloseDrawer').addEventListener('click', closeDrawer);
$('#drawerBackdrop').addEventListener('click', closeDrawer);
$('#btnExportCsv').addEventListener('click', () => { downloadCsv(getFilteredLeads(), `Royal_MICE_v6_CRM_${new Date().toISOString().slice(0, 10)}.csv`); showToast('Excel CSV indirildi'); });
$('#btnExportJson').addEventListener('click', exportJson);
$('#fileImport').addEventListener('change', (e) => { if (e.target.files[0]) handleImportFile(e.target.files[0]); e.target.value = ''; });

const openModal = () => { $('#leadModal').classList.add('open'); $('#leadModal').setAttribute('aria-hidden', 'false'); };
const closeModal = () => { $('#leadModal').classList.remove('open'); $('#leadModal').setAttribute('aria-hidden', 'true'); };
$('#btnAddLead').addEventListener('click', openModal);
$('#btnCloseModal').addEventListener('click', closeModal);
$('#btnCancelModal').addEventListener('click', closeModal);

$('#leadForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const corpEmail = fd.get('corpEmail') || '';
  const personalEmail = fd.get('personalEmail') || '';
  const newLead = {
    id: `lead-${Date.now()}`,
    score: Number(fd.get('score')) || 82,
    eventStage: fd.get('eventStage') || 'YAPACAK',
    company: fd.get('company'),
    country: fd.get('country'),
    language: fd.get('language'),
    segment: fd.get('segment'),
    vertical: fd.get('vertical'),
    hqAddress: fd.get('hqAddress'),
    pastVenue: fd.get('pastVenue'),
    targetVenue: fd.get('targetVenue'),
    venue: fd.get('targetVenue') || fd.get('pastVenue') || '',
    eventTitle: fd.get('eventTitle'),
    eventDate: fd.get('eventDate') || '2027',
    frequency: fd.get('frequency'),
    contactName: fd.get('contactName'),
    contactTitle: fd.get('contactTitle'),
    corpEmail,
    email: corpEmail || personalEmail,
    personalEmail,
    emailVerified: Boolean(corpEmail || personalEmail),
    whatsapp: fd.get('whatsapp'),
    altPhone: fd.get('altPhone'),
    waBusiness: Boolean(fd.get('whatsapp')),
    instagram: fd.get('instagram'),
    tiktok: fd.get('tiktok'),
    facebook: fd.get('facebook'),
    linkedin: fd.get('linkedin'),
    youtube: fd.get('youtube'),
    whyTurkey: fd.get('whyTurkey'),
    productionNeed: fd.get('productionNeed'),
    hookTr: fd.get('hookTr'),
    hookAr: fd.get('hookTr'),
    mapLat: 41.0468,
    mapLng: 28.9885,
    mapCluster: 'İstanbul Merkez / Kongre Vadisi',
    originLat: 25.2048,
    originLng: 55.2708,
    originHub: fd.get('country'),
    sources: fd.get('sourceLabel') ? [{ label: fd.get('sourceLabel'), url: fd.get('sourceUrl') || '#' }] : [],
    status: 'Yeni Keşif',
    notes: ''
  };
  leads.unshift(newLead);
  saveLeads();
  e.target.reset();
  closeModal();
  showToast('Yeni kurum harita & CRM tablosuna eklendi');
});

$('#dorkTargetInput').addEventListener('input', renderOsintTab);
$('#dorkCityInput').addEventListener('input', renderOsintTab);
$('#venueSearchInput').addEventListener('input', renderVenuesTab);
window.addEventListener('scroll', () => $('#topBar').classList.toggle('scrolled', window.scrollY > 18), { passive: true });

if (window.ROYAL_MAP) window.ROYAL_MAP.bindControls(() => leads);
initSettings();
renderOsintTab();
renderVenuesTab();
renderGithubTab();
initLeads();
