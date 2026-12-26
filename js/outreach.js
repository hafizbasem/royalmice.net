/* ==========================================================================
   Royal MICE v19.1 PRO — Direct Email, WhatsApp, QR, .EML & Batch Blaster
   ========================================================================== */

window.ROYAL_OUTREACH = (() => {
  const LS_CLIENT = 'ROYAL_MICE_MAIL_CLIENT';
  const LS_WA_MODE = 'ROYAL_MICE_WA_MODE';
  const LS_AUTOLOG = 'ROYAL_MICE_OUTREACH_AUTOLOG';
  const LS_SIG = 'ROYAL_MICE_SENDER_SIG';
  const LS_CUSTOM_TPLS = 'ROYAL_MICE_CUSTOM_TPLS';
  const LS_HISTORY = 'ROYAL_MICE_OUTREACH_HISTORY';
  const LS_DAILY = 'ROYAL_MICE_DAILY_OUTREACH';
  const LS_GOAL = 'ROYAL_MICE_DAILY_GOAL';

  const S = () => window.ROYAL_STORE;
  const R = () => window.ROYAL_STATE;
  const PROTECTED_STAGES = new Set(['Discovery Call', 'Proposal Sent', 'Confirmed (Won)']);
  const HOURS_48_MS = 48 * 3600 * 1000;

  /* ---------------- Preferences ---------------- */
  function getMailClient() {
    const v = localStorage.getItem(LS_CLIENT) || 'gmail';
    return ['gmail', 'outlook', 'mailto'].includes(v) ? v : 'gmail';
  }
  function setMailClient(mode) {
    const next = ['gmail', 'outlook', 'mailto'].includes(mode) ? mode : 'gmail';
    localStorage.setItem(LS_CLIENT, next);
    document.querySelectorAll('.outreach-client-sync').forEach((el) => { el.value = next; });
    return next;
  }

  function getWaMode() {
    const v = localStorage.getItem(LS_WA_MODE) || 'web';
    return ['web', 'desktop'].includes(v) ? v : 'web';
  }
  function setWaMode(mode) {
    const next = ['web', 'desktop'].includes(mode) ? mode : 'web';
    localStorage.setItem(LS_WA_MODE, next);
    return next;
  }

  function getAutoLog() {
    const v = localStorage.getItem(LS_AUTOLOG);
    return v === null ? true : v === '1';
  }
  function setAutoLog(enabled) {
    localStorage.setItem(LS_AUTOLOG, enabled ? '1' : '0');
    return Boolean(enabled);
  }

  function getSignature() {
    try {
      return {
        name: 'Royal MICE Istanbul Desk',
        title: 'Director of Corporate Events & Production',
        phone: '',
        ccEmail: '',
        includeInMsg: false,
        ...(JSON.parse(localStorage.getItem(LS_SIG) || '{}'))
      };
    } catch {
      return { name: 'Royal MICE Istanbul Desk', title: 'Director of Corporate Events & Production', phone: '', ccEmail: '', includeInMsg: false };
    }
  }
  function saveSignature(sig) {
    const merged = { ...getSignature(), ...sig };
    localStorage.setItem(LS_SIG, JSON.stringify(merged));
    return merged;
  }

  function formatSignatureBlock(lang) {
    const sig = getSignature();
    if (!sig.includeInMsg) return '';
    const line1 = sig.name || 'Royal MICE Istanbul';
    const line2 = sig.title ? `\n${sig.title}` : '';
    const line3 = sig.phone ? `\nWhatsApp / Tel: ${sig.phone}` : '';
    if (lang === 'AR') return `\n\nمع أطيب التحيات،\n${line1}${line2}${line3}\nhttps://royalmice.net`;
    if (lang === 'TR') return `\n\nSaygılarımızla,\n${line1}${line2}${line3}\nhttps://royalmice.net`;
    return `\n\nBest regards,\n${line1}${line2}${line3}\nhttps://royalmice.net`;
  }

  /* ---------------- Custom Templates ---------------- */
  function getCustomTemplates() {
    try {
      const arr = JSON.parse(localStorage.getItem(LS_CUSTOM_TPLS) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch { return []; }
  }
  function saveCustomTemplate(name, lang, subject, body) {
    const cleanName = String(name || '').trim().slice(0, 40);
    if (!cleanName || !body) return getCustomTemplates();
    const list = getCustomTemplates().filter((t) => t.name !== cleanName);
    list.unshift({ id: 'ct_' + Date.now(), name: cleanName, lang, subject, body });
    const trimmed = list.slice(0, 12);
    localStorage.setItem(LS_CUSTOM_TPLS, JSON.stringify(trimmed));
    return trimmed;
  }
  function deleteCustomTemplate(id) {
    const next = getCustomTemplates().filter((t) => t.id !== id);
    localStorage.setItem(LS_CUSTOM_TPLS, JSON.stringify(next));
    return next;
  }

  /* ---------------- Touch History & Daily Meter ---------------- */
  function getHistoryMap() {
    try { return JSON.parse(localStorage.getItem(LS_HISTORY) || '{}') || {}; }
    catch { return {}; }
  }
  function getLeadTouch(leadId) {
    const list = getHistoryMap()[leadId];
    return Array.isArray(list) && list.length ? list[0] : null;
  }
  function getLeadHistory(leadId) {
    return getHistoryMap()[leadId] || [];
  }
  function isRecent48h(leadId) {
    const last = getLeadTouch(leadId);
    if (!last || !last.ts) return null;
    const diff = Date.now() - Number(last.ts);
    return diff >= 0 && diff <= HOURS_48_MS ? last : null;
  }

  function recordTouch(leadId, channel, tplId) {
    const map = getHistoryMap();
    const arr = Array.isArray(map[leadId]) ? map[leadId] : [];
    arr.unshift({ ts: Date.now(), channel, tpl: tplId || 'hook' });
    map[leadId] = arr.slice(0, 15);
    localStorage.setItem(LS_HISTORY, JSON.stringify(map));

    const today = new Date().toISOString().slice(0, 10);
    const d = getDailyStats();
    const next = {
      date: today,
      wa: d.wa + (channel === 'whatsapp' || channel === 'qr' ? 1 : 0),
      mail: d.mail + (channel === 'whatsapp' || channel === 'qr' ? 0 : 1),
      ids: Array.from(new Set([...(d.ids || []), leadId]))
    };
    localStorage.setItem(LS_DAILY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent('royal:outreach-updated', { detail: { leadId, channel } }));
  }

  function getDailyStats() {
    const today = new Date().toISOString().slice(0, 10);
    try {
      const d = JSON.parse(localStorage.getItem(LS_DAILY) || '{}');
      if (d.date === today) return { date: today, wa: Number(d.wa || 0), mail: Number(d.mail || 0), ids: Array.isArray(d.ids) ? d.ids : [] };
    } catch {}
    return { date: today, wa: 0, mail: 0, ids: [] };
  }

  function getDailyGoal() {
    const g = Number(localStorage.getItem(LS_GOAL) || 30);
    return Number.isFinite(g) && g >= 5 && g <= 300 ? g : 30;
  }
  function setDailyGoal(n) {
    const next = Math.max(5, Math.min(300, Number(n) || 30));
    localStorage.setItem(LS_GOAL, String(next));
    window.dispatchEvent(new CustomEvent('royal:outreach-updated'));
    return next;
  }

  function getDueFollowUps(allLeads) {
    const todayIso = new Date().toISOString().slice(0, 10);
    return (allLeads || []).filter((l) => l.followUpDate && l.followUpDate <= todayIso && S()?.normalizeStatus(l.status) !== 'Confirmed (Won)' && S()?.normalizeStatus(l.status) !== 'Archived');
  }

  /* ---------------- Template Composer (Sector + Lang Aware) ---------------- */
  function defaultLangFor(lead) {
    if (!lead) return 'EN';
    if (lead.targetPriority === 'Arab & GCC Priority' || /AR|Arap|Arabic/i.test(lead.language || '')) return 'AR';
    if (lead.targetPriority === 'Türkiye Enterprise') return 'TR';
    return 'EN';
  }
  function firstNameOf(lead) {
    const raw = String(lead?.contactName || '').trim();
    if (!raw || /desk|lead|team|ekip|yönetim|müdür|organizasyon/i.test(raw)) return '';
    return raw.split(/\s+/)[0];
  }
  function sectorAngle(lead, lang) {
    const cat = lead?.miceCategory || '';
    if (lang === 'AR') {
      if (cat === 'Luxury VIP Galas & Brand Launches') return 'حفلات كبار الشخصيات، عروض الإطلاق الفاخرة وتجهيز قصور البوسفور';
      if (cat.includes('Expo') || cat.includes('Exhibitions')) return 'بناء الأجنحة المخصصة، شاشات LED بدقة 4K، وعشاءات الموزعين في فنادق 5 نجوم';
      if (cat.includes('Medical')) return 'البث المباشر للعيادات، الترجمة الطبية الفورية، ونقل الأطباء VIP';
      if (cat.includes('Incentive')) return 'برامج الحوافز، الإقامة 5★، وجولات وحفلات اليخت على البوسفور';
      return 'حجز قاعات 5★، شاشات LED، الترجمة الفورية، وخدمات VIP DMC المتكاملة';
    }
    if (lang === 'TR') {
      if (cat === 'Luxury VIP Galas & Brand Launches') return 'Boğaz otellerinde VIP lansman, özel aydınlatma, sahne ve gala prodüksiyonu';
      if (cat.includes('Expo') || cat.includes('Exhibitions')) return 'özel fuar stand tasarımı, P2.6 LED sahne ve 5★ otelde bayi akşam yemeği';
      if (cat.includes('Medical')) return 'canlı vaka/klinik yayını, tıbbi simültane tercüme ve hekim VIP transferleri';
      if (cat.includes('Incentive')) return '5★ resort konaklama, Boğaz gala gecesi ve kurumsal teşvik DMC yönetimi';
      return '5★ otel salon seçimi, LED sahne, AR/EN/TR simültane tercüme ve VIP transferler';
    }
    if (cat === 'Luxury VIP Galas & Brand Launches') return 'Bosphorus heritage ballroom curation, luxury lighting design, and VIP gala production';
    if (cat.includes('Expo') || cat.includes('Exhibitions')) return 'custom booth fabrication, P2.6 LED staging, and 5★ distributor dinners';
    if (cat.includes('Medical')) return 'live clinical AV streaming, medical interpretation, and faculty VIP hospitality';
    if (cat.includes('Incentive')) return '5★ incentive room blocks, Bosphorus yacht galas, and executive reward logistics';
    return '5★ ballroom sourcing, P2.6 LED AV staging, multilingual interpretation, and VIP DMC logistics';
  }

  function interpolateTemplate(tplText, lead) {
    if (!tplText || !lead) return tplText || '';
    const venue = (lead.targetVenue || lead.venue || 'Istanbul 5★ Hotels').split(',')[0].trim();
    const fn = firstNameOf(lead) || (lead.contactName || 'Events Team');
    const est = lead.budgetEstimateUsd ? `$${Number(lead.budgetEstimateUsd).toLocaleString('en-US')}` : (lead.budgetTier || '');
    return tplText
      .replace(/\{kurum\}|\{company\}/gi, lead.company || '')
      .replace(/\{yetkili\}|\{contact\}/gi, fn)
      .replace(/\{otel\}|\{venue\}/gi, venue)
      .replace(/\{sehir\}|\{country\}/gi, lead.country || 'Istanbul')
      .replace(/\{tarih\}|\{date\}/gi, lead.eventDate || '2026–2027')
      .replace(/\{pax\}/gi, lead.paxTier || 'Boutique / Mid PAX')
      .replace(/\{butce\}|\{budget\}/gi, est)
      .replace(/\{kanit\}/gi, lead.pastActivityVenue || lead.pastVenue || venue);
  }

  function buildPitch(lead, lang = 'EN', tpl = 'hook') {
    if (!lead) return { subject: '', body: '' };
    const custom = getCustomTemplates().find((t) => t.id === tpl);
    if (custom) {
      return {
        subject: interpolateTemplate(custom.subject || `Royal MICE × ${lead.company}`, lead),
        body: interpolateTemplate(custom.body, lead) + formatSignatureBlock(lang)
      };
    }

    const company = lead.company || 'Partner Team';
    const fn = firstNameOf(lead);
    const ev = lead.eventTitle || lead.miceCategory || 'Istanbul Corporate Program';
    const venue = (lead.targetVenue || lead.venue || 'Istanbul 5★ Hotels').split(',')[0].trim();
    const pax = lead.paxTier || '50–250 PAX';
    const est = lead.budgetEstimateUsd ? `$${Number(lead.budgetEstimateUsd).toLocaleString('en-US')}` : (lead.budgetTier || 'Turnkey 5★ Package');
    const angle = sectorAngle(lead, lang);
    const sig = formatSignatureBlock(lang);

    if (lang === 'AR') {
      const hi = fn ? `مرحباً أ. ${fn}` : `مرحباً فريق ${company}`;
      if (tpl === 'rfp') {
        return {
          subject: `عرض فندقي وإنتاج متكامل في إسطنبول — ${company}`,
          body: `${hi}،\n\nفي Royal MICE إسطنبول نجهز باقات تنفيذ متكاملة لبرنامجكم (${ev}) في (${venue}) للفئة (${pax}) ضمن ميزانية مرنة حول ${est}، وتشمل: ${angle}.\n\nهل يناسبكم إرسال 3 خيارات لقاعات 5 نجوم مع جدول الأسعار خلال 24 ساعة؟${sig}`
        };
      }
      if (tpl === 'expo') {
        return {
          subject: `شريككم التنفيذي للأجنحة وحفلات الموزعين في إسطنبول — ${company}`,
          body: `${hi}،\n\nيسعدنا دعم مشاركة ${company} في تركيا عبر ${angle} بالقرب من (${venue}).\n\nنستطيع تجهيز مقترح أولي سريع للتواريخ والمواقع المتاحة حالياً.${sig}`
        };
      }
      if (tpl === 'followup') {
        return {
          subject: `متابعة سريعة بخصوص فعالية إسطنبول — ${company}`,
          body: `${hi}،\n\nمتابعة سريعة بخصوص (${ev}) في إسطنبول. لا تزال قاعات (${venue}) وفرقنا التقنية متاحة للتواريخ القادمة.\n\nهل يناسبكم اتصال سريع مدته 10 دقائق هذا الأسبوع؟${sig}`
        };
      }
      const baseHook = (lead.hookAr || '').trim();
      return {
        subject: `Royal MICE إسطنبول × ${company} — ${ev}`,
        body: (baseHook || `${hi}،\n\nيسعدنا في Royal MICE إسطنبول دعم (${ev}) عبر ${angle} في ${venue}.`) + sig
      };
    }

    if (lang === 'TR') {
      const hi = fn ? `Merhaba ${fn} Bey/Hanım` : `Sayın ${company} Ekibi`;
      if (tpl === 'rfp') {
        return {
          subject: `İstanbul 5★ Otel & Turnkey Prodüksiyon Teklifi — ${company}`,
          body: `${hi},\n\nRoyal MICE İstanbul olarak ${ev} programınız için (${venue}) hattında ${pax} kapasiteli ${angle} kapsayan anahtar teslim teklifimizi (~${est}) hazırlamak isteriz.\n\nUygun görürseniz 24 saat içinde 3 otel alternatifi ve şeffaf bütçe tablomuzu paylaşalım.${sig}`
        };
      }
      if (tpl === 'expo') {
        return {
          subject: `Fuar Standı & 5★ Bayi/VIP Gala Çözümleri — ${company}`,
          body: `${hi},\n\n${company} kurumunun Türkiye katılımı için ${angle} alanında (${venue}) yerel çözüm ortağınız olabiliriz.\n\nUygun vaktinizde kısa bir tanıtım/teklif paylaşmak isteriz.${sig}`
        };
      }
      if (tpl === 'followup') {
        return {
          subject: `İstanbul Planı Hakkında Hızlı Takip — ${company}`,
          body: `${hi},\n\n${ev} programınız için ilettiğimiz notu hatırlatmak istedik. (${venue}) tarafında güncel otel ve prodüksiyon müsaitliğimiz sürüyor.\n\nKısa bir WhatsApp veya telefon görüşmesi yapabilir miyiz?${sig}`
        };
      }
      const baseTr = (lead.hookTr || '').trim();
      return {
        subject: `Royal MICE İstanbul × ${company} — ${ev}`,
        body: (baseTr ? `${hi},\n\n${baseTr}\n\nRoyal MICE İstanbul olarak ${angle} desteğine hazırız.` : `${hi},\n\n${company} için (${venue}) bölgesinde ${angle} sunmaktan memnuniyet duyarız.`) + sig
      };
    }

    const hi = fn ? `Hello ${fn}` : `Dear ${company} Events Team`;
    if (tpl === 'rfp') {
      return {
        subject: `Turnkey 5★ Venue & AV Proposal — ${company} Istanbul`,
        body: `${hi},\n\nAt Royal MICE Istanbul, we coordinate end-to-end delivery for ${ev} around ${venue} (${pax}, ~${est}), including ${angle}.\n\nWould you like our 24-hour 3-hotel shortlist and transparent production sheet?${sig}`
      };
    }
    if (tpl === 'expo') {
      return {
        subject: `Istanbul Expo Stand & 5★ VIP Dinner Partner — ${company}`,
        body: `${hi},\n\nFor ${company}'s Türkiye showcase, Royal MICE Istanbul handles ${angle} seamlessly around ${venue}.\n\nHappy to share available dates and sample production packages.${sig}`
      };
    }
    if (tpl === 'followup') {
      return {
        subject: `Quick Follow-Up — ${company} Istanbul Program`,
        body: `${hi},\n\nFollowing up briefly on ${ev} in Istanbul. We currently hold flexible 5★ ballroom & AV availability near ${venue}.\n\nWould a quick 10-minute call this week work?${sig}`
      };
    }
    return {
      subject: `Royal MICE Istanbul × ${company} — ${ev}`,
      body: `${hi},\n\nRoyal MICE Istanbul would be delighted to support ${company} with ${ev} at ${venue} — covering ${angle}.${sig}`
    };
  }

  /* ---------------- RFC 2822 .EML Exporter ---------------- */
  function downloadEml(to, cc, subject, body, companyName) {
    const lines = [
      'X-Unsent: 1',
      `To: ${to || ''}`,
      ...(cc ? [`Cc: ${cc}`] : []),
      `Subject: =?UTF-8?B?${btoa(unescape(encodeURIComponent(subject || 'Royal MICE Istanbul Proposal')))}?=`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=UTF-8',
      'Content-Transfer-Encoding: 8bit',
      '',
      body || ''
    ];
    const blob = new Blob([lines.join('\r\n')], { type: 'message/rfc822;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    const safeName = String(companyName || 'royal-mice').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32) || 'draft';
    a.download = `RoyalMICE_${safeName}.eml`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  }

  /* ---------------- Offline ISO 18004 QR Code SVG Generator (ECC-L Byte Mode) ---------------- */
  const QR_VERSIONS = [
    [1, 19, 7, 1, 19, 7],
    [2, 34, 10, 1, 34, 10],
    [3, 55, 15, 1, 55, 15],
    [4, 80, 20, 1, 80, 20],
    [5, 108, 26, 1, 108, 26],
    [6, 136, 18, 2, 68, 18],
    [7, 156, 20, 2, 78, 20],
    [8, 194, 24, 2, 97, 24],
    [9, 232, 30, 2, 116, 30],
    [10, 274, 18, 4, 68, 18],
    [11, 324, 20, 4, 81, 20],
    [12, 370, 24, 4, 92, 24],
    [13, 428, 26, 4, 107, 26],
    [14, 461, 30, 4, 115, 30],
    [15, 523, 22, 6, 87, 22],
    [16, 589, 24, 6, 98, 24],
    [17, 647, 28, 6, 107, 28],
    [18, 721, 30, 6, 120, 30]
  ];
  const ALIGN_POS = {
    1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34],
    7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50],
    11: [6, 30, 54], 12: [6, 32, 58], 13: [6, 34, 62], 14: [6, 26, 46, 66],
    15: [6, 26, 48, 70], 16: [6, 26, 50, 74], 17: [6, 30, 54, 78], 18: [6, 30, 56, 82]
  };
  const GF_EXP = new Uint8Array(512);
  const GF_LOG = new Uint8Array(256);
  (() => {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
  })();
  function gfMul(a, b) { return a && b ? GF_EXP[GF_LOG[a] + GF_LOG[b]] : 0; }
  function rsGenPoly(deg) {
    let p = [1];
    for (let i = 0; i < deg; i++) {
      const next = new Array(p.length + 1).fill(0);
      for (let j = 0; j < p.length; j++) {
        next[j] ^= p[j];
        next[j + 1] ^= gfMul(p[j], GF_EXP[i]);
      }
      p = next;
    }
    return p;
  }
  function rsRemainder(data, ecLen) {
    const gen = rsGenPoly(ecLen);
    const res = data.concat(new Array(ecLen).fill(0));
    for (let i = 0; i < data.length; i++) {
      const factor = res[i];
      if (factor !== 0) {
        for (let j = 0; j < gen.length; j++) res[i + j] ^= gfMul(gen[j], factor);
      }
    }
    return res.slice(data.length);
  }
  function makeQrSvg(text, sizePx = 176) {
    const rawBytes = Array.from(new TextEncoder().encode(String(text || 'https://royalmice.net').slice(0, 680)));
    let verSpec = QR_VERSIONS[0];
    for (const v of QR_VERSIONS) {
      const headerBits = v[0] >= 10 ? 20 : 12;
      if (rawBytes.length * 8 + headerBits <= v[1] * 8) { verSpec = v; break; }
      verSpec = v;
    }
    const [ver, totalDataCw, ecPerBlk, blocks] = verSpec;
    const maxBytes = Math.floor((totalDataCw * 8 - (ver >= 10 ? 20 : 12)) / 8);
    const bytes = rawBytes.slice(0, maxBytes);
    const bits = [];
    const pushBits = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >> i) & 1); };
    pushBits(0b0100, 4); // Byte mode
    pushBits(bytes.length, ver >= 10 ? 16 : 8);
    for (const b of bytes) pushBits(b, 8);
    const term = Math.min(4, totalDataCw * 8 - bits.length);
    for (let i = 0; i < term; i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);
    const dataCw = [];
    for (let i = 0; i < bits.length; i += 8) {
      let b = 0;
      for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
      dataCw.push(b);
    }
    let padToggle = 0;
    while (dataCw.length < totalDataCw) {
      dataCw.push(padToggle ? 0x11 : 0xec);
      padToggle ^= 1;
    }

    // Split blocks (ECC-L group counts for V1-V18: V1..5 single block; V6..11 even; V12=2+2; V13=4; V14=3+1; V15=5+1; V16=5+1; V17=1+5; V18=5+1)
    const g1CountMap = { 6: 2, 7: 2, 8: 2, 9: 2, 10: 2, 11: 4, 12: 2, 13: 4, 14: 3, 15: 5, 16: 5, 17: 1, 18: 5 };
    const totalBlk = blocks;
    const g1Blk = g1CountMap[ver] || totalBlk;
    const g2Blk = totalBlk - g1Blk;
    const shortLen = Math.floor(totalDataCw / totalBlk);
    const longLen = shortLen + (g2Blk > 0 ? 1 : 0);
    const blkSizes = Array(g1Blk).fill(shortLen).concat(Array(g2Blk).fill(longLen));
    let ptr = 0;
    const dataBlocks = blkSizes.map((sz) => { const s = dataCw.slice(ptr, ptr + sz); ptr += sz; return s; });
    const ecBlocks = dataBlocks.map((b) => rsRemainder(b, ecPerBlk));

    const finalCw = [];
    const maxDataLen = Math.max(...blkSizes);
    for (let i = 0; i < maxDataLen; i++) for (const b of dataBlocks) if (i < b.length) finalCw.push(b[i]);
    for (let i = 0; i < ecPerBlk; i++) for (const e of ecBlocks) if (i < e.length) finalCw.push(e[i]);

    const sz = ver * 4 + 17;
    const mod = Array.from({ length: sz }, () => new Int8Array(sz).fill(-1));
    const isFunc = Array.from({ length: sz }, () => new Uint8Array(sz));
    const setFn = (r, c, v) => { if (r >= 0 && r < sz && c >= 0 && c < sz) { mod[r][c] = v ? 1 : 0; isFunc[r][c] = 1; } };

    // Finder patterns + separators
    const drawFinder = (r0, c0) => {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const r = r0 + dr, c = c0 + dc;
          if (r < 0 || r >= sz || c < 0 || c >= sz) continue;
          const on = (dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6) && (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
          setFn(r, c, on);
        }
      }
    };
    drawFinder(0, 0); drawFinder(0, sz - 7); drawFinder(sz - 7, 0);

    // Alignment patterns
    const ap = ALIGN_POS[ver] || [];
    for (const r of ap) {
      for (const c of ap) {
        if ((r <= 8 && c <= 8) || (r <= 8 && c >= sz - 9) || (r >= sz - 9 && c <= 8)) continue;
        for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) {
          setFn(r + dr, c + dc, Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0));
        }
      }
    }
    // Timing
    for (let i = 8; i < sz - 8; i++) {
      if (!isFunc[6][i]) setFn(6, i, i % 2 === 0);
      if (!isFunc[i][6]) setFn(i, 6, i % 2 === 0);
    }
    // Dark module + reserve format info
    setFn(sz - 8, 8, 1);
    for (let i = 0; i < 9; i++) {
      if (!isFunc[8][i]) setFn(8, i, 0);
      if (!isFunc[i][8]) setFn(i, 8, 0);
    }
    for (let i = 0; i < 8; i++) {
      setFn(8, sz - 1 - i, 0);
      setFn(sz - 1 - i, 8, 0);
    }
    // Version info for >= 7
    if (ver >= 7) {
      let rem = ver;
      for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >> 11) * 0x1f25);
      const vBits = (ver << 12) | rem;
      for (let i = 0; i < 18; i++) {
        const bit = (vBits >> i) & 1;
        setFn(Math.floor(i / 3), sz - 11 + (i % 3), bit);
        setFn(sz - 11 + (i % 3), Math.floor(i / 3), bit);
      }
    }

    // Place data bits zigzag (Mask 0: (r + c) % 2 === 0 — ECC-L format bits for mask 0 = 111011111000100 -> 0x77c4)
    let bitIdx = 0;
    const totalBits = finalCw.length * 8;
    let up = true;
    for (let c = sz - 1; c >= 1; c -= 2) {
      if (c === 6) c--;
      for (let k = 0; k < sz; k++) {
        const r = up ? sz - 1 - k : k;
        for (let dc = 0; dc < 2; dc++) {
          const col = c - dc;
          if (!isFunc[r][col]) {
            let bit = 0;
            if (bitIdx < totalBits) bit = (finalCw[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
            bitIdx++;
            if ((r + col) % 2 === 0) bit ^= 1;
            mod[r][col] = bit;
          }
        }
      }
      up = !up;
    }

    // Format string for ECC-L (01) + Mask 0 (000) -> 15-bit BCH = 0b111011111000100
    const fmt = 0b111011111000100;
    for (let i = 0; i < 15; i++) {
      const bit = (fmt >> i) & 1;
      if (i < 6) mod[8][i] = bit;
      else if (i < 8) mod[8][i + 1] = bit;
      else mod[8][sz - 15 + i] = bit;
      if (i < 8) mod[sz - 1 - i][8] = bit;
      else if (i < 9) mod[15 - i][8] = bit;
      else mod[14 - i][8] = bit;
    }
    mod[sz - 8][8] = 1;

    const rects = [];
    for (let r = 0; r < sz; r++) {
      for (let c = 0; c < sz; c++) {
        if (mod[r][c] === 1) rects.push(`<rect x="${c + 2}" y="${r + 2}" width="1" height="1"/>`);
      }
    }
    const vb = sz + 4;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vb} ${vb}" width="${sizePx}" height="${sizePx}" shape-rendering="crispEdges"><rect width="${vb}" height="${vb}" fill="#fff" rx="2"/><g fill="#0F172A">${rects.join('')}</g></svg>`;
  }

  /* ---------------- Core Launchers ---------------- */
  function resolveLead(leadOrId) {
    if (!leadOrId) return null;
    if (typeof leadOrId === 'object') return leadOrId;
    return R()?.getLeadById(leadOrId) || null;
  }

  function addDaysIso(days) {
    return new Date(Date.now() + Number(days || 3) * 86400000).toISOString().slice(0, 10);
  }

  function logOutreach(lead, channel, shouldLog, followUpDays = 3, tplId = 'hook') {
    if (!lead || !R()) return;
    recordTouch(lead.id, channel, tplId);
    if (!shouldLog) return;
    const curStatus = S()?.normalizeStatus ? S().normalizeStatus(lead.status) : lead.status;
    const nextStatus = PROTECTED_STAGES.has(curStatus)
      ? curStatus
      : (channel === 'whatsapp' || channel === 'qr' ? 'WhatsApp Sent' : 'RFP Sent');
    const stamp = new Date().toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit' });
    const tag = channel === 'whatsapp' || channel === 'qr' ? `[${stamp} WA gönderildi]` : `[${stamp} Mail gönderildi]`;
    const curNotes = String(lead.notes || '').trim();
    const nextNotes = curNotes.includes(tag) ? curNotes : (curNotes ? `${tag} ${curNotes}` : tag);
    const patch = { status: nextStatus, notes: nextNotes };
    if (!lead.followUpDate || followUpDays !== 3) patch.followUpDate = addDaysIso(followUpDays);
    R().mutateLead(lead.id, patch, channel === 'whatsapp' ? 'WhatsApp Outreach' : 'Email Outreach');
  }

  function buildMailUrl(client, to, subject, body, bcc = '', cc = '') {
    const encTo = encodeURIComponent(to || '');
    const encSu = encodeURIComponent(subject || '');
    const encBody = encodeURIComponent(body || '');
    const encBcc = bcc ? encodeURIComponent(bcc) : '';
    const encCc = cc ? encodeURIComponent(cc) : '';
    if (client === 'gmail') {
      return `https://mail.google.com/mail/?view=cm&fs=1&to=${encTo}${encCc ? `&cc=${encCc}` : ''}${encBcc ? `&bcc=${encBcc}` : ''}&su=${encSu}&body=${encBody}`;
    }
    if (client === 'outlook') {
      return `https://outlook.live.com/mail/0/deeplink/compose?to=${encTo}&subject=${encSu}&body=${encBody}`;
    }
    const params = [`subject=${encSu}`, `body=${encBody}`];
    if (cc) params.push(`cc=${encCc}`);
    if (bcc) params.push(`bcc=${encBcc}`);
    return `mailto:${to || ''}?${params.join('&')}`;
  }

  function triggerLinkOpen(url, isProtocol) {
    if (isProtocol) {
      const a = document.createElement('a');
      a.href = url;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => a.remove(), 120);
      return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  function buildWaUrl(waNum, msg, mode = getWaMode()) {
    const enc = encodeURIComponent(msg || '');
    return mode === 'desktop' ? `whatsapp://send?phone=${waNum}&text=${enc}` : `https://wa.me/${waNum}?text=${enc}`;
  }

  function launchWhatsApp(leadOrId, opts = {}) {
    const lead = resolveLead(leadOrId);
    if (!lead || !S()) return false;
    const waNum = S().cleanPhone(lead.whatsapp);
    if (!waNum) {
      window.showToast && window.showToast(`${lead.company}: WhatsApp numarası kayıtlı değil`);
      return false;
    }
    const lang = opts.lang || defaultLangFor(lead);
    const tpl = opts.tpl || 'hook';
    const msg = opts.text != null ? opts.text : buildPitch(lead, lang, tpl).body;
    const mode = opts.waMode || getWaMode();
    const url = buildWaUrl(waNum, msg, mode);
    triggerLinkOpen(url, mode === 'desktop');
    const shouldLog = opts.autoLog !== undefined ? opts.autoLog : getAutoLog();
    logOutreach(lead, 'whatsapp', shouldLog, opts.followUpDays || 3, tpl);
    window.showToast && window.showToast(`${lead.company} → WhatsApp (${mode === 'desktop' ? 'Masaüstü App' : 'Web'}) açıldı`);
    return true;
  }

  function launchEmail(leadOrId, opts = {}) {
    const lead = resolveLead(leadOrId);
    if (!lead) return false;
    const to = opts.to || lead.personalEmail || lead.corpEmail || lead.email || '';
    if (!to) {
      window.showToast && window.showToast(`${lead.company}: E-posta adresi bulunamadı`);
      return false;
    }
    const client = opts.client || getMailClient();
    const lang = opts.lang || defaultLangFor(lead);
    const tpl = opts.tpl || 'hook';
    const generated = buildPitch(lead, lang, tpl);
    const subject = opts.subject != null ? opts.subject : generated.subject;
    const body = opts.body != null ? opts.body : generated.body;
    const cc = opts.cc != null ? opts.cc : (getSignature().ccEmail || '');
    const url = buildMailUrl(client, to, subject, body, '', cc);
    triggerLinkOpen(url, client === 'mailto');
    const shouldLog = opts.autoLog !== undefined ? opts.autoLog : getAutoLog();
    logOutreach(lead, 'email', shouldLog, opts.followUpDays || 3, tpl);
    const label = client === 'gmail' ? 'Gmail Web' : (client === 'outlook' ? 'Outlook Web' : 'Sistem Mail');
    window.showToast && window.showToast(`${lead.company} → ${label} (${to}) açıldı`);
    return true;
  }

  function launchBulkBccEmail(leads, opts = {}) {
    const valid = (leads || []).filter((l) => l && (l.personalEmail || l.corpEmail || l.email));
    if (!valid.length) {
      window.showToast && window.showToast('Seçili kayıtlarda e-posta adresi bulunamadı');
      return false;
    }
    const maxBatch = valid.slice(0, 40);
    const emails = maxBatch.map((l) => l.personalEmail || l.corpEmail || l.email);
    const client = opts.client || getMailClient();
    const subject = opts.subject || 'Royal MICE Istanbul — Turnkey 5★ Hotel, AV Staging & Event Partner';
    const body = opts.body || 'Merhaba / Hello / مرحباً,\n\nRoyal MICE Istanbul olarak Türkiye\'deki fuar, kongre, bayi teşvik ve VIP otel etkinlikleriniz için anahtar teslim mekan, LED sahne, simultane tercüme ve VIP DMC çözümleri sunuyoruz.\n\nSize uygun otel ve prodüksiyon alternatiflerimizi paylaşmaktan memnuniyet duyarız.';
    const url = buildMailUrl(client, '', subject, body, emails.join(','), getSignature().ccEmail || '');
    if (url.length > 1950 && navigator.clipboard) {
      navigator.clipboard.writeText(emails.join(', '));
      triggerLinkOpen(buildMailUrl(client, '', subject, body, '', getSignature().ccEmail || ''), client === 'mailto');
      window.showToast && window.showToast(`${emails.length} adres panoya kopyalandı (BCC alanına Ctrl+V ile yapıştırın)`);
    } else {
      triggerLinkOpen(url, client === 'mailto');
      window.showToast && window.showToast(`${emails.length} kurum için Toplu BCC Mail açıldı`);
    }
    return true;
  }

  /* ---------------- Modal UI (Single + Batch Blaster 2.0 + QR + Sig + Custom Tpls) ---------------- */
  let rawQueueLeads = [];
  let queueFilter = 'all';
  let queueIdx = 0;
  let sentSet = new Set();
  let curLang = 'AR';
  let curTpl = 'hook';
  let showQrBox = false;
  let showSigBox = false;
  let cadenceDays = 3;

  function filteredQueue() {
    if (queueFilter === 'wa') return rawQueueLeads.filter((l) => S()?.cleanPhone(l.whatsapp).length >= 7);
    if (queueFilter === 'mail') return rawQueueLeads.filter((l) => l.personalEmail || l.corpEmail || l.email);
    if (queueFilter === 'untouched') return rawQueueLeads.filter((l) => !getLeadTouch(l.id) && S()?.normalizeStatus(l.status) === 'New Lead');
    if (queueFilter === 'cool') return rawQueueLeads.filter((l) => !isRecent48h(l.id));
    return rawQueueLeads;
  }

  function currentModalLead() {
    const q = filteredQueue();
    return q[queueIdx] || q[0] || null;
  }

  function renderOutreachModal() {
    const modal = document.getElementById('outreachModal');
    const bodyEl = document.getElementById('outreachModalBody');
    const titleEl = document.getElementById('outreachModalTitle');
    const queueBar = document.getElementById('outreachQueueHeader');
    const queue = filteredQueue();
    const lead = currentModalLead();
    if (!modal || !bodyEl || !S()) return;

    const isBatch = rawQueueLeads.length > 1;
    if (queueBar) {
      queueBar.hidden = !isBatch;
      if (isBatch) {
        const pct = rawQueueLeads.length ? Math.round((sentSet.size / rawQueueLeads.length) * 100) : 0;
        queueBar.innerHTML = `
          <div class="oq-top">
            <div class="oq-left">
              <button type="button" class="btn btn-glass btn-xs" id="oqPrevBtn" ${queueIdx <= 0 ? 'disabled' : ''}>← Önceki</button>
              <span class="oq-counter"><strong>${queue.length ? queueIdx + 1 : 0}</strong> / ${queue.length} · Ulaşılan: <strong>${sentSet.size}</strong> (${pct}%)</span>
              <button type="button" class="btn btn-glass btn-xs" id="oqNextBtn" ${queueIdx >= queue.length - 1 ? 'disabled' : ''}>Sonraki →</button>
            </div>
            <div class="oq-right">
              <button type="button" class="btn btn-glass btn-xs" id="oqBulkBccBtn">Toplu BCC (${Math.min(40, queue.length)})</button>
            </div>
          </div>
          <div class="oq-filters">
            ${[['all', `Tümü (${rawQueueLeads.length})`], ['wa', 'WA Hazır'], ['mail', 'Mail Hazır'], ['untouched', 'Temas Edilmemiş'], ['cool', '48s+ Temiz']].map(([k, lbl]) =>
              `<button type="button" class="oq-f-pill ${queueFilter === k ? 'active' : ''}" data-qfilter="${k}">${lbl}</button>`
            ).join('')}
          </div>`;
      }
    }

    if (!lead) {
      titleEl.textContent = 'Seri Gönderim Kuyruğu — Eşleşen Kayıt Yok';
      bodyEl.innerHTML = '<div style="padding:26px;text-align:center;color:var(--ink-secondary);">Bu kuyruk filtresinde kurum kalmadı. Yukarıdan <strong>Tümü</strong> filtresini seçin.</div>';
      bindQueueControlsOnly();
      modal.classList.add('open');
      modal.setAttribute('aria-hidden', 'false');
      return;
    }

    titleEl.textContent = isBatch
      ? `Seri Gönderim Kokpiti (${queueIdx + 1} / ${queue.length}) — ${lead.company}`
      : `Doğrudan İletişim Stüdyosu — ${lead.company}`;

    const stg = S().normalizeStage(lead);
    const stgCls = stg === 'YAPACAK' ? 'badge-will' : (stg === 'YAPABİLİR' ? 'badge-can' : 'badge-did');
    const waNum = S().cleanPhone(lead.whatsapp);
    const persMail = lead.personalEmail || '';
    const corpMail = (lead.corpEmail || lead.email || '') !== persMail ? (lead.corpEmail || lead.email || '') : '';
    const emails = [persMail ? { kind: 'Direct', addr: persMail } : null, corpMail ? { kind: 'Corp', addr: corpMail } : null].filter(Boolean);
    const client = getMailClient();
    const waMode = getWaMode();
    const autoLog = getAutoLog();
    const sig = getSignature();
    const customTpls = getCustomTemplates();
    const recentTouch = isRecent48h(lead.id);
    const daily = getDailyStats();
    const goal = getDailyGoal();
    const pitch = buildPitch(lead, curLang, curTpl);
    const qrUrl = waNum ? `https://wa.me/${waNum}?text=${encodeURIComponent(pitch.body)}` : '';

    bodyEl.innerHTML = `
      ${recentTouch ? `<div class="outreach-warn-banner"><strong>Anti-Mükerrer Uyarı (48s):</strong> Bu kuruma son 48 saatte <strong>${recentTouch.channel.toUpperCase()}</strong> gönderildi (${new Date(recentTouch.ts).toLocaleString('tr-TR', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}).</div>` : ''}

      <div class="outreach-lead-card">
        <div>
          <div class="ol-top">
            <strong>${S().esc(lead.company)}</strong>
            <span class="badge ${stgCls}">${S().esc(stg)}</span>
            <span class="badge badge-slate">${S().esc(lead.country)}</span>
            <span class="badge badge-blue">Bugün: ${daily.wa + daily.mail}/${goal}</span>
          </div>
          <div class="ol-sub">${S().esc(lead.contactName || 'Events Lead')} (${S().esc(lead.contactTitle || '-')}) · ${S().esc((lead.targetVenue || '-').slice(0, 44))} · ${S().esc(lead.paxTier || '')}</div>
        </div>
        <div class="ol-contacts">
          <span class="mono ol-chip ${waNum ? 'wa' : 'muted'}">WA: ${S().esc(lead.whatsapp || 'Yok')}</span>
          ${emails.map((e, i) => `<label class="ol-mail-pick"><input type="radio" name="outreachToPick" value="${S().esc(e.addr)}" ${i === 0 ? 'checked' : ''} /> <span class="mono">${e.kind}: ${S().esc(e.addr)}</span></label>`).join('') || '<span class="mono ol-chip muted">Mail: Yok</span>'}
        </div>
      </div>

      <div class="outreach-controls-grid">
        <div>
          <label class="oc-lbl">Dil</label>
          <div class="studio-pills">
            ${[['AR', 'العربية'], ['TR', 'Türkçe'], ['EN', 'English']].map(([code, lbl]) =>
              `<button type="button" class="smart-pill om-lang ${curLang === code ? 'active' : ''}" data-lang="${code}">${lbl}</button>`
            ).join('')}
          </div>
        </div>
        <div>
          <label class="oc-lbl">Şablon (${4 + customTpls.length})</label>
          <div class="studio-pills">
            ${[['hook', 'İlk Kanca'], ['rfp', '5★ RFP'], ['expo', 'Fuar/Bayi'], ['followup', '48s Takip']].map(([id, lbl]) =>
              `<button type="button" class="smart-pill om-tpl ${curTpl === id ? 'active' : ''}" data-tpl="${id}">${lbl}</button>`
            ).join('')}
            ${customTpls.map((ct) => `<button type="button" class="smart-pill om-tpl ${curTpl === ct.id ? 'active' : ''}" data-tpl="${S().esc(ct.id)}">${S().esc(ct.name)}</button>`).join('')}
          </div>
        </div>
        <div>
          <label class="oc-lbl">Kanal Ayarları</label>
          <div style="display:flex;gap:4px;">
            <select id="omClientSelect" class="atelier-sel outreach-client-sync" style="flex:1;" title="Mail istemcisi">
              <option value="gmail" ${client === 'gmail' ? 'selected' : ''}>Gmail Web</option>
              <option value="outlook" ${client === 'outlook' ? 'selected' : ''}>Outlook Web</option>
              <option value="mailto" ${client === 'mailto' ? 'selected' : ''}>Sistem mailto:</option>
            </select>
            <select id="omWaModeSelect" class="atelier-sel" style="width:105px;" title="WhatsApp açılış modu">
              <option value="web" ${waMode === 'web' ? 'selected' : ''}>WA Web</option>
              <option value="desktop" ${waMode === 'desktop' ? 'selected' : ''}>WA App</option>
            </select>
          </div>
        </div>
      </div>

      <div class="om-enrich-strip">
        <span class="oc-lbl" style="margin:0;">1-Tık Ekle:</span>
        <button type="button" class="mini-btn" id="omEnrichBudget">+ Bütçe & PAX</button>
        <button type="button" class="mini-btn" id="omEnrichVenue">+ 5★ Mekan</button>
        <button type="button" class="mini-btn" id="omEnrichProof">+ TR Kanıtı</button>
        <button type="button" class="mini-btn" id="omSaveTplBtn">+ Şablon Kaydet</button>
        <button type="button" class="mini-btn ${showSigBox ? 'active' : ''}" id="omToggleSigBtn">İmza & CC</button>
        <button type="button" class="mini-btn ${showQrBox ? 'active' : ''}" id="omToggleQrBtn" ${waNum ? '' : 'disabled'}>Telefon QR</button>
      </div>

      ${showSigBox ? `<div class="om-subpanel">
        <div class="om-sig-grid">
          <input type="text" id="sigNameInp" value="${S().esc(sig.name)}" placeholder="Ad / Gönderen (ör. Basem · Royal MICE)" />
          <input type="text" id="sigTitleInp" value="${S().esc(sig.title)}" placeholder="Ünvan" />
          <input type="text" id="sigPhoneInp" value="${S().esc(sig.phone)}" placeholder="WA / Tel (+90 5xx...)" />
          <input type="email" id="sigCcInp" value="${S().esc(sig.ccEmail)}" placeholder="Otomatik CC E-posta" />
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px;">
          <label class="om-autolog-lbl"><input type="checkbox" id="sigIncludeChk" ${sig.includeInMsg ? 'checked' : ''} /> İmzayı otomatik mesaj altına ekle</label>
          <button type="button" class="btn btn-primary btn-xs" id="omSaveSigBtn">İmza & CC Kaydet</button>
        </div>
      </div>` : ''}

      <div class="om-main-split ${showQrBox && waNum ? 'with-qr' : ''}">
        <div class="outreach-compose-box">
          <input type="text" id="omSubjectInput" class="om-subject-inp" value="${S().esc(pitch.subject)}" placeholder="E-posta Konu Başlığı..." />
          <textarea id="omBodyInput" rows="5" class="om-body-inp" style="direction:${curLang === 'AR' ? 'rtl' : 'ltr'};text-align:${curLang === 'AR' ? 'right' : 'left'};">${S().esc(pitch.body)}</textarea>
          <div class="om-compose-meta">
            <label class="om-autolog-lbl"><input type="checkbox" id="omAutoLogChk" ${autoLog ? 'checked' : ''} /> CRM Durumunu Güncelle</label>
            <div class="om-cadence-pills">
              <span>Takip:</span>
              ${[2, 3, 5, 14].map((d) => `<button type="button" class="oq-f-pill om-cad-btn ${cadenceDays === d ? 'active' : ''}" data-days="${d}">+${d}g</button>`).join('')}
            </div>
            <span class="mono" id="omCharCount">${pitch.body.length} kr</span>
          </div>
        </div>
        ${showQrBox && waNum ? `<div class="om-qr-card" id="omQrCard">
          <div class="om-qr-title">Telefondan Okut & Gönder</div>
          <div class="om-qr-svg">${makeQrSvg(qrUrl, 152)}</div>
          <div class="mono" style="font-size:10px;color:var(--ink-secondary);">${S().esc(lead.whatsapp)}</div>
        </div>` : ''}
      </div>

      <div class="outreach-cta-row">
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="btn btn-glass btn-sm" id="omCopyBtn">Kopyala</button>
          <button type="button" class="btn btn-glass btn-sm" id="omEmlBtn" ${emails.length ? '' : 'disabled'}>.EML İndir</button>
        </div>
        <div class="om-send-pair">
          <button type="button" class="btn btn-emerald" id="omSendWaBtn" ${waNum ? '' : 'disabled'}>
            ${isBatch ? 'WhatsApp Aç & Sonraki ↗' : "WhatsApp'tan Gönder ↗"}
          </button>
          <button type="button" class="btn btn-primary" id="omSendMailBtn" ${emails.length ? '' : 'disabled'}>
            ${isBatch ? 'Mail Aç & Sonraki ✉' : 'Doğrudan Mail Gönder ✉'}
          </button>
        </div>
      </div>
    `;

    bindQueueControlsOnly();

    bodyEl.querySelectorAll('.om-lang').forEach((b) => b.addEventListener('click', () => { curLang = b.dataset.lang; renderOutreachModal(); }));
    bodyEl.querySelectorAll('.om-tpl').forEach((b) => b.addEventListener('click', () => { curTpl = b.dataset.tpl; renderOutreachModal(); }));
    bodyEl.querySelectorAll('.om-cad-btn').forEach((b) => b.addEventListener('click', () => { cadenceDays = Number(b.dataset.days) || 3; renderOutreachModal(); }));
    document.getElementById('omClientSelect')?.addEventListener('change', (e) => setMailClient(e.target.value));
    document.getElementById('omWaModeSelect')?.addEventListener('change', (e) => setWaMode(e.target.value));
    document.getElementById('omAutoLogChk')?.addEventListener('change', (e) => setAutoLog(e.target.checked));
    document.getElementById('omToggleSigBtn')?.addEventListener('click', () => { showSigBox = !showSigBox; renderOutreachModal(); });
    document.getElementById('omToggleQrBtn')?.addEventListener('click', () => { showQrBox = !showQrBox; renderOutreachModal(); });

    const bodyElInp = document.getElementById('omBodyInput');
    const syncQrAndCount = () => {
      const txt = bodyElInp?.value || '';
      const c = document.getElementById('omCharCount');
      if (c) c.textContent = `${txt.length} kr`;
      const qrSvg = document.querySelector('#omQrCard .om-qr-svg');
      if (qrSvg && waNum) qrSvg.innerHTML = makeQrSvg(`https://wa.me/${waNum}?text=${encodeURIComponent(txt)}`, 152);
    };
    bodyElInp?.addEventListener('input', syncQrAndCount);

    document.getElementById('omEnrichBudget')?.addEventListener('click', () => {
      const est = lead.budgetEstimateUsd ? `$${Number(lead.budgetEstimateUsd).toLocaleString('en-US')}` : (lead.budgetTier || '5★ Package');
      const add = curLang === 'AR' ? `\n\n• الفئة والحجم: ${lead.paxTier || ''} (ميزانية تقديرية ${est})` : (curLang === 'TR' ? `\n\n• Kapasite & Bütçe: ${lead.paxTier || ''} (Tahmini ${est})` : `\n\n• Scope: ${lead.paxTier || ''} (Est. ${est})`);
      bodyElInp.value = bodyElInp.value + add;
      syncQrAndCount();
    });
    document.getElementById('omEnrichVenue')?.addEventListener('click', () => {
      const v = lead.targetVenue || lead.venue || 'Istanbul 5★ Hotels';
      const add = curLang === 'AR' ? `\n• القاعة المقترحة: ${v}` : `\n• Hedef Mekan / Hotel: ${v}`;
      bodyElInp.value = bodyElInp.value + add;
      syncQrAndCount();
    });
    document.getElementById('omEnrichProof')?.addEventListener('click', () => {
      const p = lead.pastActivityVenue || lead.pastVenue || lead.whyTurkey || '';
      if (p) { bodyElInp.value = bodyElInp.value + `\n• Referans: ${p}`; syncQrAndCount(); }
    });
    document.getElementById('omSaveTplBtn')?.addEventListener('click', () => {
      const name = prompt('Yeni özel şablon adı:', `${lead.miceCategory?.split(' ')[0] || 'Özel'} Kancası`);
      if (!name) return;
      saveCustomTemplate(name, curLang, document.getElementById('omSubjectInput')?.value || '', bodyElInp.value);
      window.showToast && window.showToast(`"${name}" özel şablonlara kaydedildi`);
      renderOutreachModal();
    });
    document.getElementById('omSaveSigBtn')?.addEventListener('click', () => {
      saveSignature({
        name: document.getElementById('sigNameInp')?.value || '',
        title: document.getElementById('sigTitleInp')?.value || '',
        phone: document.getElementById('sigPhoneInp')?.value || '',
        ccEmail: document.getElementById('sigCcInp')?.value || '',
        includeInMsg: Boolean(document.getElementById('sigIncludeChk')?.checked)
      });
      window.showToast && window.showToast('Gönderici imzası & CC kaydedildi');
      renderOutreachModal();
    });

    document.getElementById('omCopyBtn')?.addEventListener('click', () => {
      const subj = document.getElementById('omSubjectInput')?.value || '';
      window.copyText && window.copyText(`Subject: ${subj}\n\n${bodyElInp?.value || ''}`, 'Konu & mesaj kopyalandı');
    });
    document.getElementById('omEmlBtn')?.addEventListener('click', () => {
      const to = bodyEl.querySelector('input[name="outreachToPick"]:checked')?.value || emails[0]?.addr || '';
      const subj = document.getElementById('omSubjectInput')?.value || '';
      downloadEml(to, sig.ccEmail || '', subj, bodyElInp?.value || '', lead.company);
      logOutreach(lead, 'email', Boolean(document.getElementById('omAutoLogChk')?.checked), cadenceDays, curTpl);
      window.showToast && window.showToast(`${lead.company}.eml taslağı indirildi`);
    });

    const advanceOrStay = () => {
      sentSet.add(lead.id);
      if (isBatch && queueIdx < queue.length - 1) {
        queueIdx += 1;
        curLang = defaultLangFor(queue[queueIdx]);
      }
      renderOutreachModal();
    };

    document.getElementById('omSendWaBtn')?.addEventListener('click', () => {
      const log = Boolean(document.getElementById('omAutoLogChk')?.checked);
      if (launchWhatsApp(lead, { lang: curLang, tpl: curTpl, text: bodyElInp?.value || '', autoLog: log, followUpDays: cadenceDays })) advanceOrStay();
    });
    document.getElementById('omSendMailBtn')?.addEventListener('click', () => {
      const to = bodyEl.querySelector('input[name="outreachToPick"]:checked')?.value || emails[0]?.addr || '';
      const subj = document.getElementById('omSubjectInput')?.value || '';
      const log = Boolean(document.getElementById('omAutoLogChk')?.checked);
      if (launchEmail(lead, { to, client: getMailClient(), subject: subj, body: bodyElInp?.value || '', lang: curLang, tpl: curTpl, autoLog: log, followUpDays: cadenceDays })) advanceOrStay();
    });

    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
  }

  function bindQueueControlsOnly() {
    document.querySelectorAll('#outreachQueueHeader .oq-f-pill').forEach((b) => b.addEventListener('click', () => {
      queueFilter = b.dataset.qfilter || 'all';
      queueIdx = 0;
      const q = filteredQueue();
      if (q[0]) curLang = defaultLangFor(q[0]);
      renderOutreachModal();
    }));
    document.getElementById('oqPrevBtn')?.addEventListener('click', () => {
      const q = filteredQueue();
      if (queueIdx > 0) { queueIdx -= 1; curLang = defaultLangFor(q[queueIdx]); renderOutreachModal(); }
    });
    document.getElementById('oqNextBtn')?.addEventListener('click', () => {
      const q = filteredQueue();
      if (queueIdx < q.length - 1) { queueIdx += 1; curLang = defaultLangFor(q[queueIdx]); renderOutreachModal(); }
    });
    document.getElementById('oqBulkBccBtn')?.addEventListener('click', () => {
      const subj = document.getElementById('omSubjectInput')?.value || '';
      const body = document.getElementById('omBodyInput')?.value || '';
      launchBulkBccEmail(filteredQueue(), { subject: subj, body });
    });
  }

  function openModal(leadsOrId, opts = {}) {
    const arr = Array.isArray(leadsOrId) ? leadsOrId.map(resolveLead).filter(Boolean) : [resolveLead(leadsOrId)].filter(Boolean);
    if (!arr.length) {
      window.showToast && window.showToast('İletişim başlatılacak kurum bulunamadı');
      return;
    }
    rawQueueLeads = arr;
    queueFilter = opts.queueFilter || 'all';
    queueIdx = 0;
    sentSet = new Set();
    const first = filteredQueue()[0] || arr[0];
    curLang = opts.lang || defaultLangFor(first);
    curTpl = opts.tpl || 'hook';
    showQrBox = Boolean(opts.showQr);
    showSigBox = false;
    renderOutreachModal();
  }

  function closeModal() {
    const modal = document.getElementById('outreachModal');
    if (modal) {
      modal.classList.remove('open');
      modal.setAttribute('aria-hidden', 'true');
    }
  }

  return {
    getMailClient,
    setMailClient,
    getWaMode,
    setWaMode,
    getAutoLog,
    setAutoLog,
    getSignature,
    saveSignature,
    getCustomTemplates,
    saveCustomTemplate,
    deleteCustomTemplate,
    getLeadTouch,
    getLeadHistory,
    isRecent48h,
    getDailyStats,
    getDailyGoal,
    setDailyGoal,
    getDueFollowUps,
    defaultLangFor,
    buildPitch,
    makeQrSvg,
    downloadEml,
    launchWhatsApp,
    launchEmail,
    launchBulkBccEmail,
    openModal,
    closeModal
  };
})();
