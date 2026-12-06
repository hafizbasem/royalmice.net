/* Royal MICE v10 Reference Datasets (Discovery Queries, Istanbul Venues, APIs & Engineering Stack) */
window.ROYAL_REF = {
  OSINT_METHODS: [
    { id: 1, layer: 'Social Channels', title: '1. Instagram Bio & Linktree', desc: 'Web sitesinde numara olmayan markaların Instagram bio linklerinden WhatsApp (wa.me) ve doğrudan yönetici hatlarını bulur.', template: 'site:instagram.com "{target}" ("wa.me" OR "whatsapp" OR "linktr.ee" OR "إسطنبول" OR "istanbul")', engine: 'google' },
    { id: 2, layer: 'Social Channels', title: '2. Venue Instagram Geotags', desc: 'Hilton Bomonti, Haliç Kongre, Pullman ve Çırağan konum etiketlerinde summit, konferans veya gala paylaşan markaları listeler.', template: 'site:instagram.com "{target}" ("مؤتمر" OR "ملتقى" OR "summit" OR "conference" OR "gala")', engine: 'google' },
    { id: 3, layer: 'Social Channels', title: '3. TikTok Event Reels', desc: 'TikTok üzerinde #istanbulconference veya Arapça etkinlik etiketleriyle video paylaşan organizatörleri yakalar.', template: 'site:tiktok.com ("{target}" OR "{city}") ("conference" OR "summit" OR "مؤتمر" OR "إسطنبول" OR "fuar")', engine: 'google' },
    { id: 4, layer: 'Social Channels', title: '4. Facebook Pages & Events', desc: 'Facebook işletme sayfalarının Hakkında ve Etkinlikler sekmelerinden organizatör ülkesini ve direkt iletişimi gösterir.', template: 'site:facebook.com ("{target}" OR "{city}") ("conference" OR "forum" OR "events" OR "مؤتمر إسطنبول")', engine: 'google' },
    { id: 5, layer: 'Meta Ad Library API', title: '5. Live Meta Ad Library Lookup', desc: 'Türkiye ve MENA bölgesinde İstanbul etkinliği için aktif reklam veren organizasyonları canlı açar.', template: 'https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=TR&q={city}%20مؤتمر', engine: 'direct' },
    { id: 6, layer: 'Production · Suppliers', title: '6. Interpreter & AV Vendor Posts', desc: 'Simultane tercüman, AV ekibi ve VIP transfer firmalarının LinkedIn paylaşımlarından etkinlik müşterilerini çıkarır.', template: 'site:linkedin.com/posts "{target}" ("ترجمة فورية" OR "simultane" OR "VIP transfer" OR "simultaneous")', engine: 'google' },
    { id: 7, layer: 'Venues · Luxury Gala', title: '7. Bosphorus Gala Venues', desc: 'Esma Sultan, Sait Halim Paşa ve Çırağan gibi yalı/otellerdeki kapalı VIP davetleri ve kurumsal galaları tarar.', template: '("{target}" OR "Esma Sultan" OR "Sait Halim" OR "Bosphorus") ("Gala Dinner" OR "حفل عشاء" OR "VIP") "{city}"', engine: 'google' },
    { id: 8, layer: 'Academic & Tech', title: '8. University & Technopark Summits', desc: 'Üniversite kampüsleri ve teknoparklarda düzenlenen sponsorlu teknoloji zirvelerini listeler.', template: '("{city}" "Üniversitesi" OR "Teknopark") ("Zirve" OR "Kongre" OR "Summit") "Sponsor"', engine: 'google' },
    { id: 9, layer: 'Exhibitions · PDF', title: '9. Trade Show Exhibitor Lists', desc: 'EMITT, IIFF, IFCO, WorldFood ve BeautyIstanbul kataloglarından Körfez ve yabancı katılımcıları ayıklar.', template: 'filetype:pdf "{city}" ("Exhibitors" OR "Katılımcı Listesi" OR "العارضين") ("UAE" OR "Saudi" OR "Qatar")', engine: 'google' },
    { id: 10, layer: 'Early Signal · Hiring', title: '10. Event Coordinator Job Radar', desc: 'Etkinlikten 2–4 ay önce LinkedIn/Bayt üzerinde Event Coordinator veya tercüman arayan firmaları gösterir.', template: '("منسق فعاليات" OR "Event Coordinator" OR "Events Manager") "{city}" (site:linkedin.com/jobs OR site:bayt.com OR site:wuzzuf.net)', engine: 'google' },
    { id: 11, layer: 'MENA · Social', title: '11. Arabic Flyers & Registration Links', desc: 'Kayıt numarasını afiş veya QR içinde paylaşan Arapça konferans duyurularını toplar.', template: 'site:instagram.com "{city}" ("مؤتمر" OR "ملتقى" OR "ورشة عمل") ("للتسجيل" OR "واتساب" OR "wa.me")', engine: 'google' },
    { id: 12, layer: 'Roadshow Radar', title: '12. GCC / Cairo Roadshows Expanding Soon', desc: 'Son dönemde Dubai, Riyad veya Kahirede roadshow yapıp henüz İstanbula gelmemiş markaları (YAPABİLİR) bulur.', template: '(site:zawya.com OR site:aetoswire.com) ("Dubai" OR "Riyadh" OR "Doha" OR "Cairo") ("Roadshow" OR "Investors Forum" OR "Summit") -"{city}"', engine: 'google' },
    { id: 13, layer: 'MENA Press', title: '13. Arabic Press Releases (Zawya)', desc: 'Körfez ve Mısır iş basınında çıkan İstanbul forumu, çalıştay ve yeni şube haberlerini tarar.', template: '(site:zawya.com OR site:aetoswire.com OR site:mubasher.info) ("{city}" OR "إسطنبول") ("conference" OR "forum" OR "office" OR "مؤتمر")', engine: 'google' },
    { id: 14, layer: 'Video · YouTube', title: '14. Event Aftermovie Descriptions', desc: 'Etkinlik özet videolarının açıklama kutularından prodüksiyon şirketini ve ekip e-postalarını bulur.', template: 'site:youtube.com ("مؤتمر في إسطنبول" OR "ملتقى إسطنبول" OR "{target}") (2024 OR 2025 OR 2026)', engine: 'google' },
    { id: 15, layer: 'Trade Missions', title: '15. Business Councils & Delegations', desc: 'DEİK, MÜSİAD ve iş konseylerinin İstanbul B2B heyet duyurularını tarar.', template: '(site:t.me OR "DEİK" OR "MÜSİAD" OR "مجلس الأعمال") ("إسطنبول" OR "{city}") ("وفد" OR "ملتقى" OR "B2B")', engine: 'google' },
    { id: 16, layer: 'Medical & Training', title: '16. Istanbul Graduation & Certificate Events', desc: 'Tıp ve koçluk akademilerinin İstanbul sertifika/mezuniyet programlarını yakalar.', template: '("{city}" OR "إسطنبول") ("حفل تخرج" OR "تسليم شهادات" OR "Certification Ceremony") ("wa.me" OR "@")', engine: 'google' },
    { id: 17, layer: 'Registration Forms', title: '17. Direct Registration Forms', desc: 'Web sitesi dışında Google Forms, Jotform veya Linktree üzerinden katılımcı toplayan ekipleri bulur.', template: '(site:docs.google.com/forms OR site:form.jotform.com OR site:tally.so OR site:linktr.ee) ("{city}" OR "إسطنبول") ("مؤتمر" OR "Summit" OR "Event")', engine: 'google' },
    { id: 18, layer: 'Domain · Tech', title: '18. Subdomain Discovery (crt.sh)', desc: 'Bir kurumun events., summit. veya istanbul. gibi etkinlik alt alan adlarını SSL kayıtlarından listeler.', template: 'https://crt.sh/?q=%25.{target}', engine: 'direct' },
    { id: 19, layer: 'Archive · History', title: '19. Wayback Machine Past Editions', desc: 'Eski etkinlik sayfalarını açarak önceki yıl mekânını ve organizatör iletişim bilgilerini getirir.', template: 'https://web.archive.org/web/*/{target}/*', engine: 'direct' },
    { id: 20, layer: 'RFP & Sponsors', title: '20. Sponsorship Brochures (PDF)', desc: 'Sponsorluk PDF dosyalarındaki direkt organizatör mailini ve telefon numarasını çıkarır.', template: 'filetype:pdf "{target}" ("Sponsorship" OR "رعاية" OR "Brochure") ("@gmail.com" OR "wa.me" OR "+90" OR "+971")', engine: 'google' },
    { id: 21, layer: 'Ticketing Platforms', title: '21. Eventbrite / Luma / 10times Hosts', desc: 'İstanbulda düzenli etkinlik açan uluslararası organizatör profillerini listeler.', template: '(site:eventbrite.com OR site:lu.ma OR site:10times.com) "{city}" ("Summit" OR "Forum" OR "Conference")', engine: 'google' },
    { id: 22, layer: 'AV Upgrade Pitch', title: '22. Dealer Meetings & Annual Summits', desc: 'İstanbulda bayi toplantısı veya yıllık zirve yapan ve sahne/AV prodüksiyonu yükseltebilecek firmaları bulur.', template: '("bayi toplantısı" OR "annual summit" OR "حفل سنوي") "{city}" ("{target}" OR "hotel") -holding', engine: 'google' }
  ],

  ISTANBUL_VENUES: [
    { cluster: 'Congress Valley · Şişli', name: 'Istanbul Congress Center (ICC)', verify: 'ICVB + Official', capacity: '3,705 PAX Auditorium, 16,000+ m² Expo Area, 115 Breakout Rooms', url: 'https://www.iccistanbul.com/' },
    { cluster: 'Congress Valley · Şişli', name: 'Lütfi Kırdar Convention Center (ICEC)', verify: 'ICVB + Official', capacity: '2,000 PAX Anadolu Auditorium, 7,000+ m² Exhibition Hall, 27 Rooms', url: 'https://www.icec.org/' },
    { cluster: 'Congress Valley · Şişli', name: 'Hilton Istanbul Bomonti Hotel & Conference Center', verify: 'Official Site', capacity: '34 Event Spaces, Up to 6,350 PAX Congress Capacity', url: 'https://www.hilton.com/' },
    { cluster: 'Congress Valley · Şişli', name: 'Grand Cevahir Hotel & Convention Center', verify: 'ICVB Member', capacity: '1,013 PAX Ballroom, 22 Breakout & Meeting Rooms', url: 'https://www.icvb.org.tr/convention-exhibition-centers/' },
    { cluster: 'Golden Horn · Haliç', name: 'Haliç Congress Center', verify: 'ICVB + Official', capacity: '3,008 PAX Auditorium, 102,000 m² Campus (86,000 m² Indoor)', url: 'https://www.halic.com/' },
    { cluster: 'Golden Horn · Haliç', name: 'Tersane Istanbul & Rixos Tersane', verify: 'ICVB + Official', capacity: 'Waterfront Convention & Large-Scale Event Complex', url: 'https://www.tersaneistanbul.com.tr/' },
    { cluster: 'Airport · IFM / Yeşilköy', name: 'Istanbul Expo Center (İFM)', verify: 'ICVB + Official', capacity: '162,000 m² Site, 98,000 m² Net Exhibition Space, 11 Halls', url: 'https://www.ifm.com.tr/' },
    { cluster: 'Airport · IFM / Yeşilköy', name: 'Pullman Istanbul Hotel & Convention Center', verify: 'Official Site', capacity: 'Major Congress & Medical/MENA Hub Near İFM', url: 'https://www.pullmanistanbul.com/' },
    { cluster: 'Airport · IFM / Yeşilköy', name: 'WOW Istanbul Hotels & Convention Center', verify: 'ICVB + Official', capacity: 'Adjacent to İFM · Expo Side-Events & Medical Symposia', url: 'https://www.wowhotelsistanbul.com/' },
    { cluster: 'West · Beylikdüzü', name: 'TÜYAP Fair and Congress Center & Palas Hotel', verify: 'ICVB + Official', capacity: '120,000 m² Closed Expo Area + Adjacent 5★ Hotel', url: 'https://www.tuyap.com.tr/' },
    { cluster: 'Business Hub · Levent', name: 'Wyndham Grand Istanbul Levent', verify: 'Official Site', capacity: '1,200+ PAX Ballroom & Multi-Floor Executive Meeting Suites', url: 'https://www.wyndhamgrandlevent.com/' },
    { cluster: 'Taksim & Şişli Hotels', name: 'Elite World Grand / Taksim & CVK Park Bosphorus', verify: 'ICVB + Official', capacity: 'High-Demand Business Forums & Healthcare Tourism Conferences', url: 'https://www.eliteworldhotels.com.tr/' },
    { cluster: 'Bosphorus Luxury', name: 'Çırağan Palace Kempinski, Swissôtel & Mandarin Oriental', verify: 'ICVB + Official', capacity: 'Tier-1 Diplomatic Forums, Luxury Incentive Galas & HNW Roadshows', url: 'https://www.kempinski.com/en/ciragan-palace' },
    { cluster: 'Asian Side · Ataşehir', name: 'Crowne Plaza Istanbul-Asia & DasDas', verify: 'ICVB + Venue', capacity: 'Sabiha Gökçen / Technopark & Concert/Launch Productions', url: 'https://www.dasdas.com.tr/' },
    { cluster: 'Historic Gala Venues', name: 'Esma Sultan Mansion, Sait Halim Paşa & Binbirdirek', verify: 'ICVB Unusual Venues', capacity: 'Private Incentive Dinners, Award Galas & Brand Unveils', url: 'https://www.icvb.org.tr/unusual-venues/' },
    { cluster: 'Cultural & Stages', name: 'AKM, Zorlu PSM, Volkswagen Arena & bomontiada', verify: 'Official Sites', capacity: 'Flagship Brand Launches, Tech Summits & Award Shows', url: 'https://www.zorlupsm.com/' }
  ],

  AGENTS: [
    { name: 'Worker 01 · MENA & Gulf Desk (P0)', desc: 'Körfez ve Arap organizasyonlarının Instagram, TikTok, LinkedIn, açık adres, WhatsApp ve yönetici e-postalarını doğrular.' },
    { name: 'Worker 02 · Meta Ads & Social Feeds', desc: 'Meta Ad Library ve sosyal konum etiketlerinden yakın tarihli İstanbul etkinliği planlayan kurumları çıkarır.' },
    { name: 'Worker 03 · Global Congress & Medical', desc: 'Avrupa ve küresel tıp/mühendislik derneklerinin PCO iletişimlerini, kongre ölçeklerini ve salonlarını işler.' },
    { name: 'Worker 04 · Expo Exhibitors & Roadshows', desc: 'İFM/TÜYAP fuar katılımcı listeleri ve Dubai/Riyad roadshow ağlarından yüksek potansiyelli hesapları eşler.' }
  ],

  API_STACK: [
    { tag: 'DNS / Mail Verification', title: 'DNS MX Lookup (`nslookup -type=mx`)', desc: 'Tüm kurumsal ve bireysel e-posta domainlerini canlı mail exchanger kaydı üzerinden doğrular (%89 verified).' },
    { tag: 'Cartography API', title: 'Leaflet 1.9.4 + OSM & Esri Light Tiles', desc: 'İstanbul 15 mekan kümesi ve 38 global kaynak hubını sıfır API anahtarı kilidiyle çift katmanlı haritalar.' },
    { tag: 'Browser Automation', title: 'Parallel Headless Chromium Runners', desc: '4 eş zamanlı tarayıcı işçisiyle resmi iletişim, venue, katılımcı ve basın sayfalarını DOM seviyesinde doğrular.' },
    { tag: 'Phone & Social Parser', title: 'E.164 WhatsApp & Social Sanitizer', desc: 'wa.me / api.whatsapp.com numaralarını standart E.164 formatına çeker, kanal linklerini ayıklar ve IG/TikTok/LI profillerini temizler.' },
    { tag: 'MICE Classifier Engine', title: 'Python 3.12 Taxonomy & RFP Builder', desc: '343 kaydı Meetings, Incentives, Conferences ve Exhibitions altında 8 alt kategoriye ayırır; PAX, Room Setup, Lead Time ve Budget Tier üretir.' },
    { tag: 'CI / CD Pipeline', title: 'GitHub Actions Schema Gate (`validate.yml`)', desc: 'Her main pushunda ID tekilliği, MICE taksonomisi, koordinat bütünlüğü ve HTTP kanıt linki şemasını otomatik test eder.' }
  ],

  ANTIGRAVITY_FEATURES: [
    { tag: 'Core Skill', name: 'M-I-C-E Classification & RFP Specs', desc: 'Her hesap için MICE sütunu, alt kategori, PAX kapasitesi, oda düzeni, tahmini bütçe bandı ve satın alma takvimi üretilir.' },
    { tag: 'QA & Testing Skill', name: 'Dual-Viewport Browser Verification', desc: '1440×900 Desktop Grid ve 390×844 Bağımsız Mobil App her yayında HTTP 200, 0 konsol hatası ve sıfır taşma için test edilir.' },
    { tag: 'Outreach Skill', name: 'Multilingual Pitch Studio (AR / TR / EN)', desc: 'WhatsApp Deep Link, IG/TikTok DM ve RFP E-posta şablonlarını AV, Simultane, Room Block ve Custom Booth modülleriyle üretir.' },
    { tag: 'Sync & Export Skill', name: 'LocalStorage + UTF-8 Excel CSV / JSON', desc: 'Pipeline durum güncellemeleri tarayıcıda tutulur; tek tıkla 40 sütunlu Excel CSV ve JSON yedeği alınır.' }
  ],

  GITHUB_TOOLS: [
    { repo: 'instaloader/instaloader', lang: 'Python', role: 'Instagram Metadata CLI', desc: 'Açık profil biyografilerini, bio linklerini ve etkinlik gönderilerini analiz eder.', url: 'https://github.com/instaloader/instaloader' },
    { repo: 'bernsteining/instaloctrack', lang: 'Python', role: 'Venue Geotag CLI', desc: 'Belirli otel ve kongre merkezi konum etiketlerindeki paylaşımları eşler.', url: 'https://github.com/bernsteining/instaloctrack' },
    { repo: 'davidteather/TikTok-Api', lang: 'Python SDK', role: 'TikTok Hashtag Reader', desc: 'Etkinlik hashtagleri ve organizatör videolarından kamuya açık veri alır.', url: 'https://github.com/davidteather/TikTok-Api' },
    { repo: 's0md3v/Photon', lang: 'Python', role: 'Domain Link Extractor', desc: 'Resmi sitelerdeki e-posta, sosyal medya linkleri ve PDF broşürleri çıkarır.', url: 'https://github.com/s0md3v/Photon' },
    { repo: 'unclecode/crawl4ai', lang: 'Python Async', role: 'Structured Web Extractor', desc: 'Paralel tarama ve yapılandırılmış HTML-JSON dönüşümü sağlar.', url: 'https://github.com/unclecode/crawl4ai' },
    { repo: 'projectdiscovery/subfinder', lang: 'Go CLI', role: 'Subdomain Enumeration', desc: 'Kurumların events., summit. veya congress. alt alan adlarını listeler.', url: 'https://github.com/projectdiscovery/subfinder' },
    { repo: 'laramies/theHarvester', lang: 'Python', role: 'Public Domain Mail Check', desc: 'Açık kaynaklı kurumsal ve yönetici e-posta formatlarını doğrular.', url: 'https://github.com/laramies/theHarvester' },
    { repo: 'JaidedAI/EasyOCR', lang: 'Python OCR', role: 'Event Flyer Text Reader', desc: 'Arapça ve İngilizce etkinlik afişlerindeki iletişim numaralarını metne çevirir.', url: 'https://github.com/JaidedAI/EasyOCR' },
    { repo: 'walookup/whatsapp-bulk-business-api', lang: 'Python / API', role: 'WhatsApp Number Check', desc: 'Çıkarılan hatların WhatsApp Business aktifliğini doğrular.', url: 'https://github.com/walookup/whatsapp-bulk-business-api' }
  ]
};
