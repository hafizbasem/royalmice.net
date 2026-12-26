#!/usr/bin/env python3
"""
Royal MICE v7 Unified Data Infrastructure Pipeline:
- Supports --audit (normalize/verify current dataset), --patch <files...>, --wave <files...>, --skip-mx
- Normalizes social handles, WhatsApp E.164 numbers, and clickable {label, url} source proofs
- Replaces vague city-only venues (pastVenue / targetVenue) with verified venue details from patches
- Verifies corporate & personal email domains via DNS MX
- Geocodes Istanbul venue clusters & Global origin hubs
- Computes per-lead completeness score & per-stage readiness telemetry
"""

import argparse
import hashlib
import json
import math
import os
import re
import sqlite3
import subprocess
from collections import Counter
from datetime import datetime, timezone

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE_LEADS = os.path.join(ROOT_DIR, "data", "leads.json")
OUT_LEADS = os.path.join(ROOT_DIR, "data", "leads.json")
OUT_VENUES = os.path.join(ROOT_DIR, "data", "venues.json")
DB_JSON_DIR = os.path.join(ROOT_DIR, "data", "db")
SQLITE_DB_PATH = os.path.join(ROOT_DIR, "data", "royalmice.db")
SCRATCH_DIR = r"C:\Users\progr\.gemini\antigravity\brain\e8f1d064-b7de-4e54-b65f-35c7d2db02f1\scratch"

VAGUE_VENUES = {
    "istanbul", "istanbul, türkiye", "istanbul, turkey", "istanbul (hedef)",
    "belirlenecek", "turkey", "türkiye", "riyadh, saudi arabia", "dubai, uae",
    "amman, jordan", "cairo, egypt", "doha, qatar", "beirut, lebanon", "london, uk",
    "şişli, istanbul", "kadıköy, istanbul", "taksim, istanbul", "beşiktaş, istanbul"
}
SPECIFIC_VENUE_KEYWORDS = (
    "ifm", "tüyap", "tuyap", "hilton", "wyndham", "swiss", "cvk", "lütfi", "lutfi",
    "haliç", "halic", "fairmont", "raffles", "shangri", "çırağan", "ciragan", "marriott",
    "sheraton", "polat", "crowne", "wow ", "kempinski", "conrad", "pullman", "radisson",
    "titanic", "divan", "intercontinental", "four seasons", "mandarin", "peninsula",
    "jw ", "zorlu", "tersane", "rixos", "mövenpick", "movenpick", "lazzoni", "akm",
    "taşkışla", "taskisla", "ifc", "financial center", "bomonti", "icec", "cnr",
    "yenikapı", "yenikapi", "tekno", "üniversite", "university", "palace", "kongre",
    "st. regis", "st regis", "ritz-carlton", "ritz carlton", "grand hyatt", "tarabya", "pera palace", "soho house", "mall of istanbul", "address istanbul", "doubletree", "mercure", "fişekhane", "fisekhane", "ng enjoy",
    "expo center", "fuar merkezi", "case", "cultural center", "kültür merkezi"
)

def is_blank(val) -> bool:
    s = str(val or "").strip()
    return not s or s in ("—", "-", "N/A", "Yok")

def _norm_tr(val) -> str:
    return str(val or "").strip().replace("\u0130", "i").replace("I", "i").lower().replace("i\u0307", "i")

def is_vague_venue(val) -> bool:
    s = _norm_tr(val)
    if not s or len(s) < 6 or s in ("—", "-"):
        return True
    has_kw = any(h in s for h in SPECIFIC_VENUE_KEYWORDS)
    if s in VAGUE_VENUES:
        return True
    if not has_kw and re.match(r"^istanbul(\s|$|,|\(|/)", s):
        return True
    if any(k in s for k in ("belirlenecek", "/ istanbul", "hedef", "çeşitli", "various", "not disclosed", "not published", "venue tba")):
        return not has_kw
    return False

def is_vague_date(val) -> bool:
    s = str(val or "").strip().lower()
    if is_blank(s):
        return True
    if s in ("tbd", "tba", "annual", "yearly", "2026", "2027", "2026-2027", "2026–2027", "ongoing"):
        return True
    if re.fullmatch(r"20\d\d(-\d{2})?", s):
        return True
    if "dönemi" in s or re.fullmatch(r"[a-zığüşöç]+\s+20\d\d", s):
        return True
    return False

def is_weak_hq(val) -> bool:
    s = str(val or "").strip()
    if is_blank(s) or len(s) < 16:
        return True
    if not re.search(r"\d|cad|sk\.|sok|mah|st\.|street|ave|road|rd|blvd|tower|plaza|box|krs|cr:|district|square|meydan", s.lower()):
        return True
    return False

def compute_completeness(r: dict) -> int:
    pts = 0
    if not is_blank(r.get("hqAddress")) and len(str(r.get("hqAddress", "")).strip()) >= 12:
        pts += 15
    if not is_vague_venue(r.get("pastVenue")):
        pts += 12
    if not is_vague_venue(r.get("targetVenue")):
        pts += 13
    if not is_blank(r.get("corpEmail")) or not is_blank(r.get("email")):
        pts += 12
    if not is_blank(r.get("personalEmail")) or len(re.sub(r"[^\d]", "", str(r.get("whatsapp") or ""))) >= 7:
        pts += 12
    if any(not is_blank(r.get(k)) for k in ("instagram", "tiktok", "facebook", "linkedin", "youtube")):
        pts += 12
    if not is_blank(r.get("estimatedScale")) and not is_blank(r.get("productionNeed")):
        pts += 12
    http_srcs = [s for s in (r.get("sources") or []) if isinstance(s, dict) and str(s.get("url", "")).startswith("http")]
    if len(http_srcs) >= 2:
        pts += 12
    elif len(http_srcs) == 1:
        pts += 6
    return min(100, pts)

STATUS_MIGRATION = {
    "Yeni Keşif": "New Lead",
    "Doğrulandı": "Verified",
    "DM / Sosyal Atıldı": "DM Sent",
    "WhatsApp Atıldı": "WhatsApp Sent",
    "Mail Atıldı": "RFP Sent",
    "Görüşmede": "Discovery Call",
    "Teklif Verildi": "Proposal Sent",
    "Anlaşıldı": "Confirmed (Won)",
    "Arşiv": "Archived",
}

VALID_CAT_PILLAR = {
    "Incentive Trips & Dealer Reward Programs": "Incentives",
    "Luxury VIP Galas & Brand Launches": "Incentives",
    "Trade Exhibitions & Organizers": "Exhibitions",
    "Expo Exhibitors & Brand Stands": "Exhibitions",
    "Executive Training & Clinic Academies": "Meetings",
    "Chambers, Trade Councils & B2B Missions": "Meetings",
    "Medical & Scientific Congresses": "Conferences",
    "Executive Summits & Business Forums": "Conferences",
}

def classify_mice_and_planner(r: dict) -> None:
    """Classify each org into 1 of 4 M-I-C-E pillars + 8 planner categories + real RFP/PAX/Setup specs."""
    primary = f"{r.get('company', '')} {r.get('vertical', '')} {r.get('eventTitle', '')}".lower()
    scale_txt = str(r.get("estimatedScale") or "").lower()
    prod_txt = str(r.get("productionNeed") or "").lower()
    size_txt = str(r.get("companySize") or "").lower()
    stg = infer_stage(r)

    if r.get("preserveCategory") and r.get("miceCategory") in VALID_CAT_PILLAR:
        category = r["miceCategory"]
        pillar = VALID_CAT_PILLAR[category]
    # 1. Determine Pillar + Granular Category using ONLY primary fields (zero false note substring hits)
    elif any(k in primary for k in ("bayi", "dealer", "incentive", "reward", "teşvik seyahati", "site global", "aviareps", "vigoti", "ondokuz organizasyon")):
        pillar = "Incentives"
        category = "Incentive Trips & Dealer Reward Programs"
    elif any(k in primary for k in ("cartier", "bvlgari", "bulgari", "messika", "hublot", "damac", "binghatti", "azizi", "danube", "berkeley", "aldar", "london square", "astons", "arton", "henley", "the agency", "nas luxury", "golden investments", "white collar", "springboks", "almal", "dugasta", "tatweer", "bridal", "luxury high jewellery", "haute", "watchmaking")):
        pillar = "Incentives"
        category = "Luxury VIP Galas & Brand Launches"
    elif any(k in primary for k in ("worldfood", "ifco", "iiff", "solarex", "icci", "emitt", "automechanika", "unicera", "hometex", "icfe", "beautyistanbul", "exhibitor", "pavilion", "katılımcısı", "katılımcı", "mobilefest exhibitor", "bayim olur musun", "legor", "hrd antwerp", "sisma", "fiore d'oro", "alaseel", "karwanchi", "elmarwa", "chocolate lake", "pharco", "albajes", "egypt sunmarine", "khadlaj", "assaf perfume", "hemani", "reef perfumes", "my perfumes", "fridal", "kawan", "bio planet", "garmo", "bindewald", "mamako", "alwefag", "regina co", "ocean food", "gulf canning", "pickalbatros", "selvert", "inglot", "pyunkang", "astra make-up", "diego dalla palma", "nuon medical", "bandido", "blanbleu", "alfasa", "balizza", "alkusa", "adore mobilya", "sesli tekstil", "adell", "sanica", "vandewiele", "kovantex", "balta", "diederichs", "gat gmbh", "litens", "autovei", "autoscan", "ampro", "360 international", "istisu", "aneka coffee", "the dates farm", "the q lab", "snuw", "low calories", "ice station", "yoyo! fresh", "gapsan", "voksel", "bimaksan", "esco şirketler", "beden mermer", "çeksan", "melasty", "baytek", "bakırcı otomotiv", "dodotik")):
        if any(k in primary for k in ("organizer", "fuarcılık", "fuarı", "exhibition", "fairs", "discover events", "index conferences", "oite global", "al-hilal future", "nile property", "united expo", "jnr group", "masar limited", "itkib", "mos fuarcılık", "ica events", "tg expo", "emirates franchise", "ed fuarcılık", "sektörel fuarcılık", "voli fuar", "advent group", "icef", "messe frankfurt", "hannover fairs", "rx tüyap", "reed tüyap", "beautyistanbul", "informa markets", "tasd ", "tureks", "tiad", "tİad", "ambalaj sanayicileri", "pagev", "pagçev")):
            pillar = "Exhibitions"
            category = "Trade Exhibitions & Organizers"
        else:
            pillar = "Exhibitions"
            category = "Expo Exhibitors & Brand Stands"
    elif any(k in primary for k in ("fuar", "exhibition", "expo", "icci 2027", "ifco 2027", "iiff 2027", "property show", "edu fair", "icef", "advent group", "uzakrota", "tetz", "paper eurasia", "atrAx".lower())):
        pillar = "Exhibitions"
        category = "Trade Exhibitions & Organizers"
    elif any(k in primary for k in ("training", "academy", "akademi", "course", "workshop", "bootcamp", "eğitim", "diploma", "saç ekimi", "hair clinic", "dental clinic", "diş kliniği", "estetik kliniği", "sağlık turizmi", "cadaver", "masterclass", "disc professional")):
        pillar = "Meetings"
        category = "Executive Training & Clinic Academies"
    elif any(k in primary for k in ("sicot", "pres ", "epos", "esvs", "escvs", "esnr", "esag", "fdi world", "easo", "isqua", "tts 2024", "buiatrics", "wsrm", "wlnc", "evf", "asdp", "iti annual", "ifos", "siu", "wfo", "world foundry", "wvpa", "icam 2026", "estro", "ehc", "haemophilia", "icmart", "sams", "pics", "aaem", "memc 2027", "idad", "edad", "febs", "aesop", "ivr ", "ifla", "fib symposium", "arffwg", "uitp", "iwra", "intercem", "aci world", "world water congress", "eufeps", "eahp", "neurovascular", "orthop", "radiotherapy", "medical congress", "medikal kongre", "dental congress", "tıp", "rimar academy", "iikv", "bediüzzaman", "eurasia research", "research fora", "dental", "aesthetic", "oncology", "cardiol", "vascular", "transplant", "pharma", "eczacı", "oral ve maksillo", "gıda güvenliği", "yeşilay", "gcba", "akated")):
        pillar = "Conferences"
        category = "Medical & Scientific Congresses"
    elif any(k in primary for k in ("chamber", "ticaret odası", "business council", "iş konseyi", "ticaret konseyi", "trade delegation", "trade mission", "business forum", "iş forumu", "musiad ibf", "artiad", "arti̇ad", "suriad", "tisiad", "tisi̇ad", "taba", "deik", "türkiye exporters", "invitexpo", "masaya", "union of arab", "saudi chambers", "qatar chamber", "bahrain chamber", "beirut", "amman chamber", "zarqa chamber", "basrah chamber", "iraqi business council", "jordanian businessmen", "arab medical union", "jordan medical", "saudi council of engineers", "arab federation of engineers", "ally law")):
        pillar = "Meetings"
        category = "Chambers, Trade Councils & B2B Missions"
    else:
        pillar = "Conferences"
        category = "Executive Summits & Business Forums"

    r["micePillar"] = pillar
    r["miceCategory"] = category

    # Cross-match against Founder Worked Venues & Royal Events Direct Portfolio (royalmice.net + Profile PDF)
    v_hay = " ".join(str(r.get(k) or "") for k in ("company", "venue", "pastVenue", "targetVenue", "vertical", "notes")).lower()
    portfolio_clients = (
        "kadem", "watan", "assistance coordination unit", "un ocha", "al jazeera media", "dodotik", "cytomate",
        "cyberhive", "ascertia", "sentinelone", "thales türkiye", "taakkad", "council of arab economic unity",
        "disc professional", "yeryüzü eğitim", "inspiration path", "caaic", "gapsan", "voksel", "bimaksan",
        "esco şirketler", "beden mermer", "çeksan makina", "melasty", "baytek-baylar"
    )
    if any(k in v_hay for k in portfolio_clients):
        r["workedVenueMatch"] = "Royal Portfolio Client / Worked Hall"
    elif any(k in v_hay for k in ("elite world", "basin ekspres", "basın ekspres")):
        r["workedVenueMatch"] = "Elite World Grand · Basın Ekspres"
    elif any(k in v_hay for k in ("tüyap", "tuyap", "tüyap palas", "kaya istanbul")):
        r["workedVenueMatch"] = "TÜYAP Beylikdüzü & Palas"
    elif any(k in v_hay for k in ("pullman", "wow istanbul", "wow convention", "ifm", "i̇fm", "istanbul expo", "istanbul fuar")):
        r["workedVenueMatch"] = "Pullman / WOW / İFM Corridor"
    elif any(k in v_hay for k in ("grand cevahir", "sürmeli", "surmeli", "kız kulesi", "kiz kulesi", "shangri-la", "wyndham grand")):
        r["workedVenueMatch"] = "Grand Cevahir / Kız Kulesi / Levent"
    elif any(k in v_hay for k in ("hilton bomonti", "hilton istanbul bomonti", "lütfi kırdar", "lutfi kirdar", "haliç kongre", "icc")):
        r["workedVenueMatch"] = "Kongre Vadisi / Haliç"
    else:
        r["workedVenueMatch"] = ""
    r["isWorkedVenue"] = bool(r["workedVenueMatch"])

    # 2. Authentic Event Planner Operational Specs (Room Setup, PAX Tier, RFP Scope, Lead Time, Budget Tier)
    if category == "Trade Exhibitions & Organizers":
        r["roomSetup"] = "Expo Halls + Keynote Plenary & B2B Matchmaking"
        r["rfpScope"] = ["Turnkey Expo Production", "Keynote LED Stage", "Simultaneous (AR/EN/TR)", "Hosted Buyer Lounge"]
        r["leadTime"] = "9–15 Months Out"
    elif category == "Expo Exhibitors & Brand Stands":
        r["roomSetup"] = "Custom Pavilion / Raw Space Island Booth (18–72 m²)"
        r["rfpScope"] = ["Custom Booth Fabrication", "LED Wall & AV", "Bilingual Staff", "Distributor Dinner"]
        r["leadTime"] = "2–4 Months Out"
    elif category == "Medical & Scientific Congresses":
        r["roomSetup"] = "Main Plenary + 3–6 Parallel Breakouts + Poster/Expo Foyer"
        r["rfpScope"] = ["Full PCO / DMC", "Simultaneous (AR/EN/TR)", "5★ Room Block", "Gala & Airport VIP"]
        r["leadTime"] = "12–18 Months Out"
    elif category == "Luxury VIP Galas & Brand Launches":
        r["roomSetup"] = "Bosphorus Heritage Ballroom / Gala Dining & Lounge Showcase"
        r["rfpScope"] = ["Luxury Venue Sourcing", "Custom Stage & Lighting", "VIP Transfers", "Catering & Gala AV"]
        r["leadTime"] = "2–5 Months Out"
    elif category == "Incentive Trips & Dealer Reward Programs":
        r["roomSetup"] = "5★ Resort Banquet + Bosphorus Gala Dinner & Executive Breakout"
        r["rfpScope"] = ["Full Incentive DMC", "5★ Room Block", "Gala Entertainment AV", "VIP Yacht / Transfers"]
        r["leadTime"] = "3–6 Months Out"
    elif category == "Chambers, Trade Councils & B2B Missions":
        r["roomSetup"] = "Roundtable Boardroom + Bilateral 1-to-1 Matchmaking Tables"
        r["rfpScope"] = ["Protocol & Diplomatic AV", "Simultaneous (AR/TR/EN)", "VIP Transfers", "Hosted Reception"]
        r["leadTime"] = "2–4 Months Out"
    elif category == "Executive Training & Clinic Academies":
        r["roomSetup"] = "Classroom / U-Shape Executive Suite + Live Demo AV"
        r["rfpScope"] = ["Hotel Meeting Package", "Airport VIP & Transfers", "Translation & AV", "5★ Group Stays"]
        r["leadTime"] = "4–10 Weeks Out"
    else:
        r["roomSetup"] = "Keynote Plenary Auditorium + Networking Foyer & Sponsor Pods"
        r["rfpScope"] = ["Main Stage LED & Sound", "Simultaneous (AR/EN/TR)", "VIP Speaker Hospitality", "Stage Lighting"]
        r["leadTime"] = "4–8 Months Out"

    # Parse PAX & Executive Budget Classification cleanly (zero Tier 1..4 jargon)
    nums = [int(n.replace(",", "")) for n in re.findall(r"\b(\d{1,3}(?:,\d{3})+|\d{3,5})\+?\s*(?:attendees|participants|visitors|delegates|katılımcı|ziyaretçi|delege|pax|kişi|seats)", scale_txt)]
    top_n = max(nums) if nums else 0
    if category == "Expo Exhibitors & Brand Stands":
        r["paxTier"] = "Expo Booth · 18–72 m²"
        r["paxBand"] = "booth"
        r["budgetTier"] = "Mid-Scale ($15K–$45K Booth & DMC)"
        r["budgetBand"] = "midscale"
        r["budgetEstimateUsd"] = 30000
        r["leadTimeBand"] = "short"
    elif top_n >= 2000 or "mega" in size_txt or category == "Trade Exhibitions & Organizers":
        r["paxTier"] = "Mega · 2,000+ PAX" if not top_n else f"Mega · {top_n:,}+ PAX"
        r["paxBand"] = "mega"
        r["budgetTier"] = "Enterprise ($120K+ Full Production)"
        r["budgetBand"] = "enterprise"
        r["budgetEstimateUsd"] = 145000
        r["leadTimeBand"] = "long"
    elif top_n >= 500 or category == "Medical & Scientific Congresses":
        r["paxTier"] = "Large · 500–2,000 PAX" if not top_n else f"Large · {top_n:,}+ PAX"
        r["paxBand"] = "large"
        r["budgetTier"] = "Enterprise ($100K+ Congress DMC)" if top_n >= 1200 else "Full Turnkey ($45K–$100K)"
        r["budgetBand"] = "enterprise" if top_n >= 1200 else "turnkey"
        r["budgetEstimateUsd"] = 120000 if top_n >= 1200 else 72000
        r["leadTimeBand"] = "long"
    elif category == "Luxury VIP Galas & Brand Launches":
        r["paxTier"] = "VIP · 80–300 PAX"
        r["paxBand"] = "vip"
        r["budgetTier"] = "Full Turnkey ($50K–$150K VIP Gala)"
        r["budgetBand"] = "turnkey"
        r["budgetEstimateUsd"] = 85000
        r["leadTimeBand"] = "short"
    elif category == "Executive Training & Clinic Academies":
        r["paxTier"] = "Boutique · 25–120 PAX"
        r["paxBand"] = "boutique"
        r["budgetTier"] = "Boutique Executive ($8K–$25K)"
        r["budgetBand"] = "boutique"
        r["budgetEstimateUsd"] = 16000
        r["leadTimeBand"] = "immediate"
    elif top_n >= 150 or "orta" in size_txt or "mid" in size_txt:
        r["paxTier"] = "Mid · 150–500 PAX" if not top_n else f"Mid · {top_n:,} PAX"
        r["paxBand"] = "mid"
        r["budgetTier"] = "Full Turnkey ($35K–$85K)"
        r["budgetBand"] = "turnkey"
        r["budgetEstimateUsd"] = 58000
        r["leadTimeBand"] = "mid"
    else:
        r["paxTier"] = "Mid · 150–400 PAX"
        r["paxBand"] = "mid"
        r["budgetTier"] = "Mid-Scale ($20K–$55K Turnkey)"
        r["budgetBand"] = "midscale"
        r["budgetEstimateUsd"] = 36000
        r["leadTimeBand"] = "mid"

    # Determine Clean Geographic Region (5 Regions)
    geo_txt = f"{r.get('country', '')} {r.get('hqAddress', '')} {r.get('originHub', '')}".lower()
    if any(k in geo_txt for k in ("saudi", "suudi", "riyad", "jeddah", "khobar", "dammam", "united arab emirates", "emirates", "uae", "bae", "dubai", "abu dhabi", "sharjah", "qatar", "katar", "doha", "kuwait", "kuveyt", "bahrain", "bahreyn", "oman", "umman", "muscat", "gcc", "gulf", "körfez")):
        geo = "GCC & Gulf"
    elif any(k in geo_txt for k in ("egypt", "mısır", "cairo", "kahire", "jordan", "ürdün", "amman", "iraq", "ırak", "erbil", "baghdad", "lebanon", "lübnan", "beirut", "libya", "syria", "suriye", "morocco", "fas", "tunisia", "tunus", "palestine", "filistin", "mena")):
        geo = "MENA & Levant"
    elif any(k in geo_txt for k in ("united kingdom", "uk", "ingiltere", "london", "germany", "almanya", "france", "fransa", "switzerland", "isviçre", "belgium", "belçika", "austria", "avusturya", "spain", "ispanya", "italy", "italya", "netherlands", "hollanda", "poland", "polonya", "ireland", "irlanda", "lithuania", "litvanya", "bulgaria", "greece", "europe", "sweden", "norway")):
        geo = "Europe & UK"
    elif any(k in geo_txt for k in ("usa", "united states", "abd", "canada", "kanada", "singapore", "korea", "kore", "india", "hindistan", "vietnam", "malaysia", "malezya", "indonesia", "hong kong", "china", "çin", "brazil", "azerbaijan", "azerbaycan", "kazakhstan")):
        geo = "Americas & APAC"
    else:
        geo = "Türkiye"
    r["geoRegion"] = geo

    # 8 Executive Market Segments (replacing internal P0/P1/P2 shorthand codes cleanly)
    if category in ("Luxury VIP Galas & Brand Launches", "Incentive Trips & Dealer Reward Programs"):
        market_seg = "Luxury & Real Estate VIP"
    elif category == "Medical & Scientific Congresses":
        market_seg = "Medical & Life Sciences"
    elif any(k in primary for k in ("un ocha", "watan", "acu", "kadem", "humanitarian", "yeşilay", "council of arab", "caeu", "boğaziçi zirvesi", "uip", "al sharq", "muslim impact")) or category == "Chambers, Trade Councils & B2B Missions":
        market_seg = "Diplomatic & Humanitarian"
    elif geo == "GCC & Gulf":
        market_seg = "GCC & Gulf Markets"
    elif geo == "MENA & Levant":
        market_seg = "MENA & Levant"
    elif geo == "Europe & UK":
        market_seg = "Europe & UK"
    elif geo == "Americas & APAC":
        market_seg = "Global & APAC"
    else:
        market_seg = "Türkiye Enterprise"
    r["segment"] = market_seg

    # Granular Sub-Segment (12+ refined specializations without P0/P1/P2 codes)
    if category == "Medical & Scientific Congresses":
        r["subSegment"] = "MENA Medical & Health" if geo in ("GCC & Gulf", "MENA & Levant") else ("TR National Medical Society" if geo == "Türkiye" else "Global Scientific Association")
    elif category == "Trade Exhibitions & Organizers":
        r["subSegment"] = "GCC / MENA Expo Organizer" if geo in ("GCC & Gulf", "MENA & Levant") else "TÜYAP & İFM Fair Organizer"
    elif category == "Expo Exhibitors & Brand Stands":
        r["subSegment"] = "MENA Food & Fragrance Exhibitor" if geo in ("GCC & Gulf", "MENA & Levant") else ("TR Industrial Booth Client" if geo == "Türkiye" else "International Auto & Tech Brand")
    elif category == "Luxury VIP Galas & Brand Launches":
        is_re = any(k in primary for k in ("real estate", "property", "estate", "gayrimenkul", "damac", "binghatti", "azizi", "danube", "berkeley", "aldar"))
        r["subSegment"] = ("Gulf Real Estate & VIP" if is_re else "Luxury Maison & Boutique VIP") if geo in ("GCC & Gulf", "MENA & Levant") else "Luxury Maison & Global Brand"
    elif category == "Incentive Trips & Dealer Reward Programs":
        r["subSegment"] = "Dealer Reward & Incentive DMC"
    elif category == "Chambers, Trade Councils & B2B Missions":
        r["subSegment"] = "Arab Chambers & Diplomatic Forum" if geo in ("GCC & Gulf", "MENA & Levant") else "Bilateral Trade Council"
    elif category == "Executive Training & Clinic Academies":
        r["subSegment"] = "GCC & MENA Executive Training" if geo in ("GCC & Gulf", "MENA & Levant") else "Medical & Aesthetics Academy"
    else:
        if market_seg == "Diplomatic & Humanitarian":
            r["subSegment"] = "Humanitarian & Policy Forum"
        elif any(k in primary for k in ("ai", "yapay zeka", "cyber", "fintech", "blockchain", "tech", "bilişim", "dodotik", "cytomate", "sentinelone")):
            r["subSegment"] = "Tech, AI & Cybersecurity Summit"
        else:
            r["subSegment"] = "Corporate & Sector Summit"

    # Decision-Maker Buyer Persona
    title_txt = f"{r.get('contactTitle', '')} {r.get('contactName', '')}".lower()
    if any(k in title_txt for k in ("ceo", "founder", "kurucu", "president", "başkan", "chairman", "genel müdür", "general manager", "managing")):
        r["buyerPersona"] = "C-Suite & Founders"
    elif any(k in title_txt for k in ("pco", "congress", "sekreter", "secretariat", "dekon", "topkon", "opteamist", "kenes", "dmr", "maven", "organizer")):
        r["buyerPersona"] = "Congress Secretariat (PCO)"
    elif any(k in title_txt for k in ("marketing", "sales", "satış", "export", "ihracat", "business dev", "commercial", "brand", "growth")):
        r["buyerPersona"] = "Marketing & Export Head"
    elif category == "Chambers, Trade Councils & B2B Missions" or any(k in title_txt for k in ("board", "council", "chamber", "association", "committee")):
        r["buyerPersona"] = "Chambers & Boards"
    else:
        r["buyerPersona"] = "Corporate Events Desk"

    # Primary Production Service Demand
    if category == "Expo Exhibitors & Brand Stands":
        r["serviceDemand"] = "Custom Expo Booth"
    elif category == "Luxury VIP Galas & Brand Launches":
        r["serviceDemand"] = "Turnkey Gala & Lighting"
    elif category in ("Incentive Trips & Dealer Reward Programs", "Executive Training & Clinic Academies"):
        r["serviceDemand"] = "5★ Room Block & DMC"
    elif geo in ("GCC & Gulf", "MENA & Levant") or category == "Medical & Scientific Congresses":
        r["serviceDemand"] = "Simultaneous Interpretation"
    else:
        r["serviceDemand"] = "LED Stage & Full AV"

    # Booking Horizon Window
    ed_txt = str(r.get("eventDate") or "").lower()
    if stg == "YAPACAK":
        if any(k in ed_txt for k in ("2026", "ocak 2027", "şubat 2027", "mart 2027", "jan 2027", "feb 2027", "mar 2027", "2027-01", "2027-02", "2027-03")):
            r["bookingWindow"] = "Immediate · Q4 2026–Q1 2027"
        else:
            r["bookingWindow"] = "Pipeline 2027 · Q2–Q4"
    elif stg == "YAPABİLİR":
        r["bookingWindow"] = "Strategic Prospect"
    else:
        r["bookingWindow"] = "Alumni · Past Proof"

    # Venue Format & Business Model Alignment (v16): Canonical VNU-* driven (zero TÜYAP/hotel leakage)
    fmt_txt = _norm_tr(" ".join([
        str(r.get("targetVenue") or ""), str(r.get("pastVenue") or ""), str(r.get("venue") or ""),
        str(r.get("eventTitle") or ""), str(r.get("productionNeed") or ""), str(r.get("miceCategory") or "")
    ]))
    fairground_ids = {"VNU-TUY-BEY", "VNU-IFM-YSL"}
    congress_ids = {"VNU-ICC-HAR", "VNU-HAL-KNG", "VNU-IFC-FIN"}
    named_hotel_ids = [vid for vid in (r.get("venueIds") or []) if vid not in fairground_ids and vid != "VNU-IST-CTY"]
    has_named_hotel = len(named_hotel_ids) > 0
    has_fairground_id = (r.get("primaryVenueId") in fairground_ids) or any(vid in fairground_ids for vid in (r.get("targetVenueIds") or []))
    has_fairground_kw = any(k in fmt_txt for k in ("tüyap", "tuyap", "ifm ", "(ifm)", "(i̇fm)", "istanbul fuar merkezi", "istanbul expo center", "cnr "))

    if (has_fairground_id or has_fairground_kw) and not has_named_hotel:
        r["venueFormat"] = "Fairground Mega-Expo (TÜYAP / İFM)"
        r["isFairgroundMegaExpo"] = True
        r["venueMatchType"] = "fairground_mega_expo"
    elif pillar == "Exhibitions" or category == "Expo Exhibitors & Brand Stands" or any(k in fmt_txt for k in ("tabletop", "boutique", "showroom", "fuaye", "foyer", "roadshow", "pop-up", "mini expo", "brand showcase")):
        r["venueFormat"] = "5★ Hotel Boutique Expo & Showcase"
        r["isFairgroundMegaExpo"] = False
        r["venueMatchType"] = "hotel_boutique_expo"
    else:
        r["venueFormat"] = "5★ Hotel & Ballroom Events"
        r["isFairgroundMegaExpo"] = False
        if r.get("primaryVenueId") in congress_ids:
            r["venueMatchType"] = "congress_hall"
        elif has_named_hotel:
            r["venueMatchType"] = "exact_5star_hotel"
        else:
            r["venueMatchType"] = "unassigned_pool"

    # 3. Clean Status + Eradicate AI Boilerplate in hookTr / whyTurkey
    old_st = str(r.get("status") or "").strip()
    if old_st in STATUS_MIGRATION:
        r["status"] = STATUS_MIGRATION[old_st]
    elif not old_st:
        r["status"] = "New Lead"

    # Upgrade repetitive AI-generated hookTr lines with natural planner-written outreach notes
    cur_hook = str(r.get("hookTr") or "")
    is_generic_ai_hook = (not cur_hook) or ("organizasyonunuz için P2.6 LED sahne, AR-TR-EN simultane ve uçtan uca" in cur_hook)
    if is_generic_ai_hook:
        v = r.get("targetVenue") or r.get("pastVenue") or "İstanbul"
        if pillar == "Exhibitions" and category == "Expo Exhibitors & Brand Stands":
            r["hookTr"] = f"{v} fuar haftası için özel tasarım stant, Arapça/İngilizce host desteği ve bayi akşam yemeği organizasyonu teklifi paylaş."
        elif pillar == "Exhibitions":
            r["hookTr"] = f"{v} edisyonu için ana sahne AV prodüksiyonu, çok dilli simultane kabinleri ve Hosted Buyer VIP transfer paketi öner."
        elif pillar == "Incentives":
            r["hookTr"] = f"Boğaz hattında özel gala mekânı, sahne/ışık tasarımı, VIP karşılama ve 5★ room block için doğrudan marka ekibiyle görüş."
        elif pillar == "Conferences" and category == "Medical & Scientific Congresses":
            r["hookTr"] = f"{v} kongresi için PCO destek, paralel oturum AV altyapısı, medikal simultane tercüme ve grup konaklama teklifi hazırla."
        elif pillar == "Conferences":
            r["hookTr"] = f"{v} zirvesi için P2.6 sahne LED duvarı, konuşmacı VIP ağırlama ve 3 dilli simultane paketi sun."
        elif category == "Executive Training & Clinic Academies":
            r["hookTr"] = f"İstanbul eğitim takvimleri için periyodik 5★ otel toplantı paketi, havalimanı transferi ve teknik ekip desteği teklif et."
        else:
            r["hookTr"] = f"Heyet ve B2B ikili görüşmeler için otel/salon tahsisi, protokol simultane çeviri ve VIP transfer çözümü sun."

    cur_why = str(r.get("whyTurkey") or "")
    if "geleneği" in cur_why.lower() or "maliyet avantajı" in cur_why.lower() or not cur_why.strip():
        if r.get("geoRegion") in ("GCC & Gulf", "MENA & Levant"):
            r["whyTurkey"] = "MENA pazarı için 4 saat uçuş mesafesi, vize kolaylığı ve İstanbul'daki üst segment kongre/otel kapasitesi."
        elif r.get("geoRegion") in ("Europe & UK", "Americas & APAC"):
            r["whyTurkey"] = "EMEA-Asya bağlantı noktası, THY direkt uçuş ağı ve rekabetçi 5★ kongre oteli envanteri."
        else:
            r["whyTurkey"] = "İstanbul merkezli aktif bayi/sektör buluşmaları ve uluslararası katılımcı erişimi."

# Canonical Istanbul Venues Registry (Relational Entity Catalog -> data/venues.json)
VENUE_CATALOG = [
    {"venueId": "VNU-EWG-BSN", "keys": ["elite world grand istanbul basin", "elite world grand istanbul bas\u0131n", "elite world europe", "elite world basin"], "name": "Elite World Grand \u0130stanbul Bas\u0131n Ekspres", "category": "5\u2605 Conference Hotel", "venueFormat": "5\u2605 Hotel & Ballroom Events", "worked": True, "corridor": "Bas\u0131n Ekspres & Airport Corridor", "district": "Halkal\u0131 / K\u00fc\u00e7\u00fck\u00e7ekmece", "address": "Bas\u0131n Ekspres Cad. No:4, Halkal\u0131, \u0130stanbul", "capacity": "2,000+ PAX Grand Ballroom \u00b7 ICSO 2026 Worked Hall", "lat": 41.0315, "lng": 28.8068, "url": "https://www.eliteworldhotels.com.tr/oteller/elite-world-grand-istanbul-basin-ekspres"},
    {"venueId": "VNU-HIL-BOM", "keys": ["hilton bomonti", "hilton istanbul bomonti"], "name": "Hilton Istanbul Bomonti Hotel & Conference Center", "category": "5\u2605 Conference Hotel", "venueFormat": "5\u2605 Hotel & Ballroom Events", "worked": True, "corridor": "Congress Valley \u00b7 Bomonti & ICC", "district": "\u015ei\u015fli / Bomonti", "address": "Silah\u015f\u00f6r Cad. No:42, Bomonti, \u015ei\u015fli, \u0130stanbul", "capacity": "34 Event Spaces \u00b7 11,830 m\u00b2 \u00b7 Up to 6,350 PAX", "lat": 41.0604, "lng": 28.9802, "url": "https://www.hilton.com/en/hotels/istbhhi-hilton-istanbul-bomonti-hotel-and-conference-center/"},
    {"venueId": "VNU-HIL-BSP", "keys": ["hilton istanbul bosphorus", "hilton bosphorus", "hilton harbiye"], "name": "Hilton Istanbul Bosphorus (Harbiye)", "category": "5\u2605 Conference Hotel", "venueFormat": "5\u2605 Hotel & Ballroom Events", "worked": True, "corridor": "Congress Valley \u00b7 Bomonti & ICC", "district": "Harbiye / \u015ei\u015fli", "address": "Cumhuriyet Cad. No:50, Harbiye, \u0130stanbul", "capacity": "27 Meeting Rooms \u00b7 3,000 PAX Grand Ballroom", "lat": 41.0453, "lng": 28.9904, "url": "https://www.hilton.com/en/hotels/isthitw-hilton-istanbul-bosphorus/"},
    {"venueId": "VNU-SWI-BSP", "keys": ["swissotel", "swiss\u00f4tel"], "name": "Swiss\u00f4tel The Bosphorus, Istanbul", "category": "5\u2605 Luxury Conference Hotel", "venueFormat": "5\u2605 Hotel & Ballroom Events", "worked": False, "corridor": "Bosphorus, Taksim & Anatolia", "district": "Ma\u00e7ka / Be\u015fikta\u015f", "address": "Visnezade Mah. Ac\u0131su Sok. No:19, Be\u015fikta\u015f, \u0130stanbul", "capacity": "29 Halls \u00b7 1,200 PAX Fuji Ballroom + Sultanpark", "lat": 41.0419, "lng": 28.9982, "url": "https://www.swissotel.com/hotels/istanbul/"},
    {"venueId": "VNU-CIR-PAL", "keys": ["\u00e7\u0131ra\u011fan", "ciragan"], "name": "\u00c7\u0131ra\u011fan Palace Kempinski Istanbul", "category": "Bosphorus Heritage Palace", "venueFormat": "5\u2605 Hotel & Ballroom Events", "worked": False, "corridor": "Bosphorus, Taksim & Anatolia", "district": "Y\u0131ld\u0131z / Be\u015fikta\u015f", "address": "\u00c7\u0131ra\u011fan Cad. No:32, Be\u015fikta\u015f, \u0130stanbul", "capacity": "20 Salons \u00b7 1,100 PAX Imperial Ballroom & Seafront Terrace", "lat": 41.0434, "lng": 29.0156, "url": "https://www.kempinski.com/en/ciragan-palace"},
    {"venueId": "VNU-FSB-BSP", "keys": ["four seasons bosphorus", "four seasons hotel bosphorus", "four seasons"], "name": "Four Seasons Hotel Istanbul at the Bosphorus", "category": "Bosphorus Heritage Palace", "venueFormat": "5\u2605 Hotel & Ballroom Events", "worked": False, "corridor": "Bosphorus, Taksim & Anatolia", "district": "Be\u015fikta\u015f", "address": "\u00c7\u0131ra\u011fan Cad. No:28, Be\u015fikta\u015f, \u0130stanbul", "capacity": "Bosphorus Ballroom (600+ PAX) & Atik Pasha Gardens", "lat": 41.0427, "lng": 29.0089, "url": "https://www.fourseasons.com/bosphorus/"},
    {"venueId": "VNU-WYN-LEV", "keys": ["wyndham grand"], "name": "Wyndham Grand \u0130stanbul Levent", "category": "5\u2605 Conference Hotel", "venueFormat": "5\u2605 Hotel & Ballroom Events", "worked": True, "corridor": "Levent & Maslak Business Hub", "district": "Levent / \u015ei\u015fli", "address": "B\u00fcy\u00fckdere Cad. No:177-183, \u015ei\u015fli, \u0130stanbul", "capacity": "22 Meeting Rooms \u00b7 1,250 PAX Grand Ballroom", "lat": 41.0789, "lng": 29.0108, "url": "https://www.wyndhamgrandlevent.com/"},
    {"venueId": "VNU-RIX-TRS", "keys": ["rixos tersane", "tersane istanbul", "tersane \u0130stanbul"], "name": "Rixos Tersane Istanbul & Waterfront Complex", "category": "5\u2605 Waterfront Conference Hotel", "venueFormat": "5\u2605 Hotel & Ballroom Events", "worked": False, "corridor": "Golden Horn & Waterfront", "district": "Beyo\u011flu / Hali\u00e7", "address": "Tersane Caddesi No:44, Ta\u015fk\u0131zak, Beyo\u011flu, \u0130stanbul", "capacity": "Historic Shipyard Ballroom (1,500+ PAX) & Foyer Showcase", "lat": 41.0342, "lng": 28.9608, "url": "https://www.rixos.com/en/hotel-resort/rixos-tersane-istanbul"},
    {"venueId": "VNU-PUL-IST", "keys": ["pullman"], "name": "Pullman Istanbul Hotel & Convention Center", "category": "5\u2605 Conference Hotel", "venueFormat": "5\u2605 Hotel & Ballroom Events", "worked": True, "corridor": "Bas\u0131n Ekspres & Airport Corridor", "district": "Yenibosna / Bah\u00e7elievler", "address": "15 Temmuz Mah. Ko\u00e7man Cad. No:52, Ba\u011fc\u0131lar, \u0130stanbul", "capacity": "2,000+ PAX Ballroom & Expo Convention Hall", "lat": 41.0168, "lng": 28.8152, "url": "https://www.pullmanistanbul.com/"},
    {"venueId": "VNU-CON-BSP", "keys": ["conrad"], "name": "Conrad Istanbul Bosphorus", "category": "5\u2605 Conference Hotel", "venueFormat": "5\u2605 Hotel & Ballroom Events", "worked": False, "corridor": "Bosphorus, Taksim & Anatolia", "district": "Be\u015fikta\u015f", "address": "Cihann\u00fcma Mah. Saray Cad. No:5, Be\u015fikta\u015f, \u0130stanbul", "capacity": "27 Meeting Spaces \u00b7 1,100 PAX Pillar-Free Ballroom", "lat": 41.0466, "lng": 29.0085, "url": "https://www.hilton.com/en/hotels/isthcci-conrad-istanbul-bosphorus/"},
    {"venueId": "VNU-FAI-QSR", "keys": ["fairmont quasar", "fairmont"], "name": "Fairmont Quasar Istanbul", "category": "5\u2605 Conference Hotel", "venueFormat": "5\u2605 Hotel & Ballroom Events", "worked": False, "corridor": "Congress Valley \u00b7 Bomonti & ICC", "district": "Mecidiyek\u00f6y / \u015ei\u015fli", "address": "B\u00fcy\u00fckdere Cad. No:76, \u015ei\u015fli, \u0130stanbul", "capacity": "800 PAX Luna Ballroom & Executive Boardrooms", "lat": 41.0664, "lng": 29.0003, "url": "https://www.fairmont.com/istanbul/"},
    {"venueId": "VNU-RAF-ZRL", "keys": ["raffles", "zorlu"], "name": "Raffles Istanbul (Zorlu Center)", "category": "5\u2605 Luxury Hotel", "venueFormat": "5\u2605 Hotel & Ballroom Events", "worked": False, "corridor": "Levent & Maslak Business Hub", "district": "Be\u015fikta\u015f / Zorlu", "address": "Levaz\u0131m Mah. Koru Sok. No:2, Be\u015fikta\u015f, \u0130stanbul", "capacity": "950 PAX Grand Ballroom & Galas", "lat": 41.0666, "lng": 29.0176, "url": "https://www.raffles.com/istanbul/"},
    {"venueId": "VNU-MAN-BSP", "keys": ["mandarin oriental"], "name": "Mandarin Oriental Bosphorus, Istanbul", "category": "Bosphorus Ultra-Luxury Hotel", "venueFormat": "5\u2605 Hotel & Ballroom Events", "worked": False, "corridor": "Bosphorus, Taksim & Anatolia", "district": "Kuru\u00e7e\u015fme / Be\u015fikta\u015f", "address": "Muallim Naci Cad. No:62, Be\u015fikta\u015f, \u0130stanbul", "capacity": "Bosphorus Ballroom (700 PAX) & Private Terraces", "lat": 41.0598, "lng": 29.0352, "url": "https://www.mandarinoriental.com/istanbul"},
    {"venueId": "VNU-INT-TAK", "keys": ["intercontinental"], "name": "InterContinental Istanbul", "category": "5\u2605 Conference Hotel", "venueFormat": "5\u2605 Hotel & Ballroom Events", "worked": False, "corridor": "Bosphorus, Taksim & Anatolia", "district": "Taksim / Beyo\u011flu", "address": "Asker Oca\u011f\u0131 Cad. No:1, Taksim, \u0130stanbul", "capacity": "12 Meeting Rooms \u00b7 800 PAX Dolmabah\u00e7e Ballroom", "lat": 41.0414, "lng": 28.9885, "url": "https://www.ihg.com/intercontinental/hotels/us/en/istanbul/isttr/hoteldetail"},
    {"venueId": "VNU-MAR-SSL", "keys": ["marriott hotel \u015fi\u015fli", "marriott \u015fi\u015fli", "marriott sisli"], "name": "Istanbul Marriott Hotel \u015ei\u015fli", "category": "5\u2605 Conference Hotel", "venueFormat": "5\u2605 Hotel & Ballroom Events", "worked": False, "corridor": "Congress Valley \u00b7 Bomonti & ICC", "district": "\u015ei\u015fli", "address": "Abide-i H\u00fcrriyet Cad. No:142, \u015ei\u015fli, \u0130stanbul", "capacity": "650 PAX Pillar-Free Ballroom & 11 Breakouts", "lat": 41.0641, "lng": 28.9896, "url": "https://www.marriott.com/hotels/travel/istdt-istanbul-marriott-hotel-sisli/"},
    {"venueId": "VNU-MAR-ASA", "keys": ["marriott asia", "marriott hotel asia", "marriott pendik"], "name": "Istanbul Marriott Hotel Asia / Pendik", "category": "5\u2605 Conference Hotel", "venueFormat": "5\u2605 Hotel & Ballroom Events", "worked": False, "corridor": "Bosphorus, Taksim & Anatolia", "district": "Ata\u015fehir", "address": "Kay\u0131\u015fda\u011f\u0131 Cad. No:3, Ata\u015fehir, \u0130stanbul", "capacity": "900 PAX Convention Hall & Garden Terrace", "lat": 40.9852, "lng": 29.1048, "url": "https://www.marriott.com/"},
    {"venueId": "VNU-HIL-KOZ", "keys": ["hilton istanbul kozyata", "hilton kozyata"], "name": "Hilton Istanbul Kozyata\u011f\u0131", "category": "5\u2605 Conference Hotel", "venueFormat": "5\u2605 Hotel & Ballroom Events", "worked": False, "corridor": "Bosphorus, Taksim & Anatolia", "district": "Kad\u0131k\u00f6y / Kozyata\u011f\u0131", "address": "Sahray\u0131cedid Mah. Batman Sok. No:4, Kad\u0131k\u00f6y, \u0130stanbul", "capacity": "16 Meeting Rooms \u00b7 800 PAX Ballroom", "lat": 40.9781, "lng": 29.0928, "url": "https://www.hilton.com/en/hotels/istkohi-hilton-istanbul-kozyatagi/"},
    {"venueId": "VNU-HIL-MSK", "keys": ["hilton maslak", "hilton \u0130stanbul maslak", "hilton istanbul maslak"], "name": "Hilton Istanbul Maslak", "category": "5\u2605 Conference Hotel", "venueFormat": "5\u2605 Hotel & Ballroom Events", "worked": False, "corridor": "Levent & Maslak Business Hub", "district": "Maslak / Sar\u0131yer", "address": "B\u00fcy\u00fckdere Cad. No:233, Maslak, \u0130stanbul", "capacity": "19 Event Rooms \u00b7 500+ PAX Ballroom", "lat": 41.1095, "lng": 29.0195, "url": "https://www.hilton.com/en/hotels/istmshi-hilton-istanbul-maslak/"},
    {"venueId": "VNU-RAD-SSL", "keys": ["radisson blu"], "name": "Radisson Blu Hotel, Istanbul \u015ei\u015fli / Vadistanbul", "category": "5\u2605 Conference Hotel", "venueFormat": "5\u2605 Hotel & Ballroom Events", "worked": False, "corridor": "Congress Valley \u00b7 Bomonti & ICC", "district": "\u015ei\u015fli / Ayaza\u011fa", "address": "19 May\u0131s Cad. No:2, \u015ei\u015fli, \u0130stanbul", "capacity": "550 PAX Ballroom & Modular Medical Symposium Foyers", "lat": 41.0628, "lng": 28.9912, "url": "https://www.radissonhotels.com/"},
    {"venueId": "VNU-EWG-KUC", "keys": ["elite world grand istanbul k\u00fc\u00e7\u00fckyal\u0131", "k\u00fc\u00e7\u00fckyal\u0131", "kucukyali"], "name": "Elite World Grand \u0130stanbul K\u00fc\u00e7\u00fckyal\u0131", "category": "5\u2605 Conference Hotel", "venueFormat": "5\u2605 Hotel & Ballroom Events", "worked": True, "corridor": "Bosphorus, Taksim & Anatolia", "district": "Maltepe / K\u00fc\u00e7\u00fckyal\u0131", "address": "\u0130n\u00f6n\u00fc Cad. No:22, K\u00fc\u00e7\u00fckyal\u0131, Maltepe, \u0130stanbul", "capacity": "1,200 PAX Congress Ballroom + Sea-View Foyer", "lat": 40.9465, "lng": 29.1185, "url": "https://www.eliteworldhotels.com.tr/"},
    {"venueId": "VNU-GCH-SSL", "keys": ["grand cevahir"], "name": "Grand Cevahir Hotel & Convention Center", "category": "5\u2605 Conference Hotel", "venueFormat": "5\u2605 Hotel & Ballroom Events", "worked": True, "corridor": "Congress Valley \u00b7 Bomonti & ICC", "district": "\u015ei\u015fli", "address": "Dar\u00fclaceze Cad. No:9, \u015ei\u015fli, \u0130stanbul", "capacity": "1,013 PAX Auditorium + 2,500 m\u00b2 Ballroom + 22 Breakouts", "lat": 41.0616, "lng": 28.9756, "url": "https://www.gch.com.tr/"},
    {"venueId": "VNU-SUR-KIZ", "keys": ["s\u00fcrmeli", "surmeli", "k\u0131z kulesi salon", "shangri"], "name": "S\u00fcrmeli Istanbul (K\u0131z Kulesi) & Shangri-La Bosphorus", "category": "5\u2605 Hotel Salons", "venueFormat": "5\u2605 Hotel & Ballroom Events", "worked": True, "corridor": "Congress Valley \u00b7 Bomonti & ICC", "district": "Gayrettepe / Be\u015fikta\u015f", "address": "Prof. Dr. B\u00fclent Tarcan Sk. No:3, Gayrettepe, \u0130stanbul", "capacity": "Worked Salon Series (K\u0131z Kulesi) & Shangri-La Ballrooms", "lat": 41.0652, "lng": 29.0052, "url": "https://www.shangri-la.com/istanbul/shangrila/"},
    {"venueId": "VNU-LAZ-HAL", "keys": ["lazzoni"], "name": "Lazzoni Hotel Istanbul", "category": "5\u2605 Waterfront Hotel", "venueFormat": "5\u2605 Hotel & Ballroom Events", "worked": False, "corridor": "Golden Horn & Waterfront", "district": "S\u00fct\u00fc\u00e7e / Beyo\u011flu", "address": "\u0130mrahor Cad. No:14, S\u00fctl\u00fcce, \u0130stanbul", "capacity": "550 PAX Ballroom & Golden Horn Gala Terrace", "lat": 41.0496, "lng": 28.9432, "url": "https://www.lazzonihotel.com/"},
    {"venueId": "VNU-WOW-YSL", "keys": ["wow istanbul", "wow convention", "wow hotel"], "name": "WOW Istanbul Hotels & Convention Center", "category": "5\u2605 Convention Hotel", "venueFormat": "5\u2605 Hotel & Ballroom Events", "worked": True, "corridor": "Bas\u0131n Ekspres & Airport Corridor", "district": "Ye\u015filk\u00f6y / Bak\u0131rk\u00f6y", "address": "Atat\u00fcrk Havaliman\u0131 Cad. No:15, Ye\u015filk\u00f6y, \u0130stanbul", "capacity": "4,000 PAX Convention Hall", "lat": 40.9852, "lng": 28.8214, "url": "https://www.wowhotelsistanbul.com/"},
    {"venueId": "VNU-MOV-MRM", "keys": ["m\u00f6venpick", "movenpick"], "name": "M\u00f6venpick Istanbul Marmara Sea / Bosphorus", "category": "5\u2605 Hotel", "venueFormat": "5\u2605 Hotel & Ballroom Events", "worked": False, "corridor": "Bas\u0131n Ekspres & Airport Corridor", "district": "Zeytinburnu / Be\u015fikta\u015f", "address": "Kennedy Cad. Zeytinburnu / Barbaros Blv., \u0130stanbul", "capacity": "450 PAX Sea-View Meeting Hall", "lat": 40.9838, "lng": 28.8980, "url": "https://movenpick.accor.com/"},
    {"venueId": "VNU-CVK-TAK", "keys": ["cvk park", "the marmara", "crowne plaza", "divan ", "titanic"], "name": "CVK Park Bosphorus / The Marmara / Crowne Plaza Group", "category": "5\u2605 Business Hotels", "venueFormat": "5\u2605 Hotel & Ballroom Events", "worked": False, "corridor": "Bosphorus, Taksim & Anatolia", "district": "Taksim / Kurtk\u00f6y", "address": "G\u00fcm\u00fc\u015fsuyu Mah. \u0130n\u00f6n\u00fc Cad. No:8, Beyo\u011flu, \u0130stanbul", "capacity": "750 PAX Taksim & Airport Business Salons", "lat": 41.0365, "lng": 28.9890, "url": "https://www.cvkhotelsandresorts.com/"},
    {"venueId": "VNU-MER-ETL", "keys": ["le m\u00e9ridien", "le meridien", "address hotel", "address istanbul", "lionel hotel"], "name": "Le M\u00e9ridien Etiler / Address Istanbul / Lionel 5\u2605 Hotels", "category": "5\u2605 Boutique & Award Gala Hotels", "venueFormat": "5\u2605 Hotel & Ballroom Events", "worked": False, "corridor": "Levent & Maslak Business Hub", "district": "Etiler / \u00dcsk\u00fcdar / Bayrampa\u015fa", "address": "Cengiz Topel Cad. No:39, Etiler, Be\u015fikta\u015f, \u0130stanbul", "capacity": "400\u2013700 PAX VIP Awards & Roadshow Ballrooms", "lat": 41.0846, "lng": 29.0352, "url": "https://www.marriott.com/"},
    {"venueId": "VNU-PEN-KRY", "keys": ["peninsula", "the peninsula istanbul"], "name": "The Peninsula Istanbul", "category": "Bosphorus Ultra-Luxury Hotel", "venueFormat": "5★ Hotel & Ballroom Events", "worked": False, "corridor": "Bosphorus, Taksim & Anatolia", "district": "Karaköy / Beyoğlu", "address": "Kemankeş Cad. No:34, Karaköy, Beyoğlu, İstanbul", "capacity": "Yalı Ballroom & Heritage Suites (50–350 PAX)", "lat": 41.0238, "lng": 28.9788, "url": "https://www.peninsula.com/en/istanbul"},
    {"venueId": "VNU-REG-NIS", "keys": ["st. regis", "st regis", "ritz-carlton", "ritz carlton"], "name": "The St. Regis Istanbul & The Ritz-Carlton, Istanbul", "category": "5★ Ultra-Luxury City Hotels", "venueFormat": "5★ Hotel & Ballroom Events", "worked": False, "corridor": "Congress Valley · Bomonti & ICC", "district": "Nişantaşı / Dolmabahçe, Şişli", "address": "Mim Kemal Öke Cad. No:35, Nişantaşı, Şişli, İstanbul", "capacity": "Boutique Collector Salons & Bosphorus Summit Halls", "lat": 41.0492, "lng": 28.9935, "url": "https://www.marriott.com/"},
    {"venueId": "VNU-HYT-TAK", "keys": ["grand hyatt"], "name": "Grand Hyatt Istanbul", "category": "5★ Luxury Conference Hotel", "venueFormat": "5★ Hotel & Ballroom Events", "worked": False, "corridor": "Congress Valley · Bomonti & ICC", "district": "Harbiye / Taksim", "address": "Harbiye Mah. Taşkışla Cad. No:1, Şişli, İstanbul", "capacity": "18 Meeting Rooms · 600 PAX Grand Ballroom", "lat": 41.0431, "lng": 28.9896, "url": "https://www.hyatt.com/"},
    {"venueId": "VNU-MOI-BAS", "keys": ["hilton mall of istanbul", "mall of istanbul", "wyndham grand istanbul europe"], "name": "Hilton Mall of Istanbul & Wyndham Grand Europe", "category": "5★ Conference Hotel", "venueFormat": "5★ Hotel & Ballroom Events", "worked": False, "corridor": "Basın Ekspres & Airport Corridor", "district": "Başakşehir / Güneşli", "address": "Süleyman Demirel Bulv. Mall of Istanbul, Başakşehir, İstanbul", "capacity": "1,000+ PAX Arabia & MENA Summit Ballroom", "lat": 41.0617, "lng": 28.8079, "url": "https://www.hilton.com/"},
    {"venueId": "VNU-TRB-TAR", "keys": ["grand tarabya", "pera palace", "soho house istanbul"], "name": "The Grand Tarabya, Pera Palace & Soho House Istanbul", "category": "Bosphorus & Heritage Luxury", "venueFormat": "5★ Hotel & Ballroom Events", "worked": False, "corridor": "Bosphorus, Taksim & Anatolia", "district": "Tarabya / Tepebaşı", "address": "Haydar Aliyev Cad. No:154, Tarabya, Sarıyer, İstanbul", "capacity": "VIP Heritage Salons & Collector Showcases (100–500 PAX)", "lat": 41.1355, "lng": 29.0558, "url": "https://www.thegrandtarabya.com/"},
    {"venueId": "VNU-ICC-HAR", "keys": ["istanbul congress center", "i\u0307stanbul kongre merkezi", "(icc)", "l\u00fctfi k\u0131rdar", "lutfi kirdar", "icec"], "name": "Istanbul Congress Center (ICC) & L\u00fctfi K\u0131rdar (ICEC)", "category": "Congress Center", "venueFormat": "5\u2605 Hotel & Ballroom Events", "worked": True, "corridor": "Congress Valley \u00b7 Bomonti & ICC", "district": "Harbiye / \u015ei\u015fli", "address": "Ta\u015fk\u0131\u015fla Cad. Harbiye, \u015ei\u015fli, \u0130stanbul", "capacity": "3,705 PAX Auditorium + 2,000 PAX Hall", "lat": 41.0468, "lng": 28.9885, "url": "https://www.iccistanbul.com/"},
    {"venueId": "VNU-HAL-KNG", "keys": ["hali\u00e7 kongre", "halic congress", "ataturk kultur", "atat\u00fcrk k\u00fclt\u00fcr", "akm "], "name": "Hali\u00e7 Congress Center & AKM Taksim", "category": "Congress Center", "venueFormat": "5\u2605 Hotel & Ballroom Events", "worked": True, "corridor": "Golden Horn & Waterfront", "district": "S\u00fctl\u00fcce / Taksim", "address": "Karaa\u011fa\u00e7 Cad. S\u00fctl\u00fcce, Beyo\u011flu, \u0130stanbul", "capacity": "3,008 PAX Congress Auditorium", "lat": 41.0504, "lng": 28.9408, "url": "https://www.halic.com/"},
    {"venueId": "VNU-IFC-FIN", "keys": ["financial center", "finances", "tekno", "\u00fcniversite", "university", "ta\u015fk\u0131\u015fla", "turgut \u00f6zal"], "name": "Istanbul Financial Center (IFC) / Academic & Summit Halls", "category": "Institutional Summit Center", "venueFormat": "5\u2605 Hotel & Ballroom Events", "worked": False, "corridor": "Bosphorus, Taksim & Anatolia", "district": "\u00dcmraniye / Taksim", "address": "Finanskent Mah., \u00dcmraniye, \u0130stanbul", "capacity": "500\u20131,500 PAX Institutional Summit Venues", "lat": 40.9968, "lng": 29.1180, "url": "https://ifm.gov.tr/"},
    {"venueId": "VNU-IST-CTY", "keys": [], "name": "Istanbul 5\u2605 Hotel & Congress Sourcing Hub (Unassigned Hall)", "category": "5\u2605 Hotel Pool", "venueFormat": "5\u2605 Hotel & Ballroom Events", "worked": False, "corridor": "Congress Valley \u00b7 Bomonti & ICC", "district": "\u0130stanbul Merkez", "address": "Kongre Vadisi & Bo\u011faz 5\u2605 Otel Portf\u00f6y\u00fc, \u0130stanbul", "capacity": "Sourcing Ready (100\u2013600 PAX Hotel Ballrooms)", "lat": 41.0450, "lng": 28.9850, "url": "https://royalmice.net/"},
    {"venueId": "VNU-IFM-YSL", "keys": ["istanbul fuar merkezi", "istanbul expo center", "ifm ", "(ifm)", "(i\u0307fm)", "cnr "], "name": "\u0130stanbul Fuar Merkezi (\u0130FM) — Mega Fairground", "category": "Fairground Expo Hall", "venueFormat": "Fairground Mega-Expo (T\u00dcYAP / \u0130FM)", "worked": True, "corridor": "Bas\u0131n Ekspres & Airport Corridor", "district": "Ye\u015filk\u00f6y / Bak\u0131rk\u00f6y", "address": "Atat\u00fcrk Cad., Ye\u015filk\u00f6y, Bak\u0131rk\u00f6y, \u0130stanbul", "capacity": "98,000 m\u00b2 Net Expo Area (11 Fairground Halls)", "lat": 40.9863, "lng": 28.8280, "url": "https://www.ifm.com.tr/"},
    {"venueId": "VNU-TUY-BEY", "keys": ["t\u00fcyap", "tuyap", "t\u00fcyap palas", "tuyap palas"], "name": "T\u00dcYAP Fair and Congress Center — Mega Fairground", "category": "Fairground Expo Hall", "venueFormat": "Fairground Mega-Expo (T\u00dcYAP / \u0130FM)", "worked": True, "corridor": "Beylikd\u00fcz\u00fc \u00b7 T\u00dcYAP Fair Complex", "district": "Beylikd\u00fcz\u00fc", "address": "Cumhuriyet Mah. Eski Had\u0131mk\u00f6y Yolu Cad. No:9, Beylikd\u00fcz\u00fc, \u0130stanbul", "capacity": "120,000 m\u00b2 Closed Exhibition Complex", "lat": 41.0253, "lng": 28.6256, "url": "https://www.tuyap.com.tr/"}
]

COUNTRY_ISO2 = [
    (["saudi", "suudi", "riyad", "jeddah", "ksa", "madinah"], "SA"),
    (["bae", "uae", "dubai", "emirates", "abu dhabi", "sharjah"], "AE"),
    (["qatar", "katar", "doha"], "QA"),
    (["kuwait", "kuveyt"], "KW"),
    (["bahrain", "bahreyn"], "BH"),
    (["oman", "umman"], "OM"),
    (["egypt", "m\u0131s\u0131r", "misir", "cairo"], "EG"),
    (["jordan", "\u00fcrd\u00fcn", "amman"], "JO"),
    (["iraq", "\u0131rak", "erbil", "baghdad"], "IQ"),
    (["lebanon", "l\u00fcbnan", "beirut"], "LB"),
    (["libya", "tripoli"], "LY"),
    (["palestine", "filistin"], "PS"),
    (["syria", "suriye"], "SY"),
    (["morocco", "fas"], "MA"),
    (["tunisia", "tunus"], "TN"),
    (["united kingdom", "uk", "ingiltere", "london"], "GB"),
    (["germany", "almanya"], "DE"),
    (["france", "fransa"], "FR"),
    (["switzerland", "isvi\u00e7re"], "CH"),
    (["belgium", "bel\u00e7ika"], "BE"),
    (["austria", "avusturya"], "AT"),
    (["poland", "polonya"], "PL"),
    (["italy", "italya"], "IT"),
    (["spain", "ispanya"], "ES"),
    (["netherlands", "hollanda"], "NL"),
    (["romania", "romanya"], "RO"),
    (["united states", "usa", "abd"], "US"),
    (["malaysia", "malezya"], "MY"),
    (["indonesia", "endonezya"], "ID"),
    (["india", "hindistan"], "IN"),
    (["azerbaijan", "azerbaycan"], "AZ"),
    (["pakistan"], "PK"),
    (["turkey", "t\u00fcrkiye", "\u0130stanbul", "istanbul"], "TR"),
]

def _match_venue_ids_in_text(txt: str) -> list[str]:
    norm = _norm_tr(txt or "")
    out = []
    for v in VENUE_CATALOG:
        if v["keys"] and any(_norm_tr(k) in norm for k in v["keys"]):
            if v["venueId"] not in out:
                out.append(v["venueId"])
    return out


def assign_relational_ids(r: dict) -> list[str]:
    """Attach canonical orgId, eventId, pastVenueIds[], targetVenueIds[], primaryVenueId & targetPriority."""
    ctry_txt = _norm_tr(f"{r.get('country', '')} {r.get('hqAddress', '')}")
    iso2 = "GL"
    for keys, code in COUNTRY_ISO2:
        if any(k in ctry_txt for k in keys):
            iso2 = code
            break

    m = re.search(r"(\d+)", str(r.get("id") or "0"))
    seq = int(m.group(1)) if m else abs(hash(r.get("company", ""))) % 9000
    r["orgId"] = f"ORG-{iso2}-{seq:04d}"

    ed = str(r.get("eventDate") or "")
    yr = "27" if "2027" in ed else ("25" if "2025" in ed else ("24" if "2024" in ed else "26"))
    r["eventId"] = f"EVT-{yr}-{seq:04d}"

    if r.get("geoRegion") in ("GCC & Gulf", "MENA & Levant") or r.get("segment") in ("GCC & Gulf Markets", "MENA & Levant"):
        r["targetPriority"] = "Arab & GCC Priority"
    elif r.get("geoRegion") in ("Europe & UK", "Americas & APAC") or r.get("segment") in ("Europe & UK", "Global & APAC"):
        r["targetPriority"] = "International Priority"
    else:
        r["targetPriority"] = "T\u00fcrkiye Enterprise"

    stg = r.get("eventStage", "YAPTI")
    past_src = " ".join([str(r.get("pastVenue") or ""), str(r.get("venue") or "") if stg == "YAPTI" else ""])
    target_src = " ".join([
        str(r.get("targetVenue") or ""), str(r.get("workedVenueMatch") or ""),
        str(r.get("eventTitle") or ""), str(r.get("venue") or "") if stg != "YAPTI" else ""
    ])
    past_ids = _match_venue_ids_in_text(past_src)
    target_ids = _match_venue_ids_in_text(target_src)

    seen_v = []
    for vid in target_ids + past_ids:
        if vid not in seen_v:
            seen_v.append(vid)
    if not seen_v:
        seen_v = ["VNU-IST-CTY"]
    r["pastVenueIds"] = past_ids
    r["targetVenueIds"] = target_ids if target_ids else ([seen_v[0]] if stg != "YAPTI" else [])
    r["venueIds"] = seen_v
    r["primaryVenueId"] = seen_v[0]

    # Parse structured eventMonths[] ('YYYY-MM' tokens) for 12-Month Calendar Matrix
    MONTH_MAP = {
        "jan": "01", "ocak": "01", "feb": "02", "şub": "02", "sub": "02",
        "mar": "03", "mart": "03", "apr": "04", "nisan": "04",
        "may": "05", "mayıs": "05", "mayis": "05", "jun": "06", "haz": "06",
        "jul": "07", "tem": "07", "aug": "08", "ağu": "08", "agu": "08",
        "sep": "09", "eyl": "09", "oct": "10", "ekim": "10",
        "nov": "11", "kas": "11", "dec": "12", "ara": "12",
    }
    ed_raw = _norm_tr(r.get("eventDate") or "")
    months_found = []
    for ym in re.findall(r"(202[4-7])[-/](0[1-9]|1[0-2])", ed_raw):
        tag = f"{ym[0]}-{ym[1]}"
        if tag not in months_found:
            months_found.append(tag)
    if not months_found:
        yr_hit = re.search(r"(202[4-7])", ed_raw)
        yr_str = yr_hit.group(1) if yr_hit else "2027"
        for mk, mv in MONTH_MAP.items():
            if re.search(r"\b" + re.escape(mk), ed_raw):
                tag = f"{yr_str}-{mv}"
                if tag not in months_found:
                    months_found.append(tag)
    if not months_found:
        months_found = ["RECURRING"]
    r["eventMonths"] = months_found[:4]

    # Link shared PCO / Training Academy / Trade Mission Clusters
    comp_l = _norm_tr(f"{r.get('company', '')} {r.get('corpEmail', '')} {r.get('personalEmail', '')}")
    if any(k in comp_l for k in ("meirc", "euromatech", "glomacs", "aztech", "petroknowledge", "anderson", "al-khobraa", "core concept", "gulf rowad", "elevora")):
        r["pcoGroup"] = "GCC Executive Training Guild"
    elif any(k in comp_l for k in ("dekon", "topkon", "opteamist", "kenes", "ventria", "motto", "zevent", "plazaevent", "bosphorusmice", "formice")):
        r["pcoGroup"] = "Turkish Medical & Congress PCOs"
    elif any(k in comp_l for k in ("huspy", "sobha", "remax", "aviva", "ellington", "eivan", "allegiance", "zhs", "object-1", "damac", "azizi", "danube", "binghatti", "london square", "astons", "berkeley")):
        r["pcoGroup"] = "UAE & Global Luxury Roadshows"
    elif any(k in comp_l for k in ("chamber", "ticaret", "musiad", "deik", "taba", "ahk", "dtr-ihk", "tr-ch")):
        r["pcoGroup"] = "Chambers & Bilateral Councils"
    elif r.get("isWorkedVenue"):
        r["pcoGroup"] = "Royal MICE Portfolio Ecosystem"
    else:
        r["pcoGroup"] = "Independent Brand / Organizers"

    return seen_v

# Verified Istanbul venue/district coordinates
ISTANBUL_COORDS = [
    (["tüyap", "tuyap", "beylikdüzü", "beylikduzu", "esenyurt", "büyükçekmece", "buyukcekmece"], 41.0253, 28.6256, "TÜYAP / Beylikdüzü"),
    (["ifm", "istanbul expo", "istanbul fuar", "yeşilköy", "yesilkoy", "cnr", "wow ", "bakırköy", "bakirkoy", "ataköy", "atakoy", "florya", "avcılar", "avcilar"], 40.9863, 28.8280, "İFM / Ataköy / Havalimanı"),
    (["pullman", "elite world", "basin ekspres", "basın ekspres", "yenibosna", "küçükçekmece", "kucukcekmece", "güneşli", "gunesli", "bağcılar", "bagcilar", "halkalı", "halkali", "ikitelli", "başakşehir", "basaksehir", "mall of istanbul"], 41.0245, 28.8075, "Basın Ekspres / Elite World · Pullman"),
    (["bomonti", "hilton istanbul bomonti", "grand cevahir", "halide edip", "sürmeli", "surmeli", "gayrettepe"], 41.0608, 28.9832, "Kongre Vadisi / Bomonti · Cevahir"),
    (["icc", "lütfi kırdar", "lutfi kirdar", "icec", "harbiye", "nişantaşı", "nisantasi", "fulya", "st. regis", "st regis", "ritz-carlton", "grand hyatt"], 41.0472, 28.9890, "Kongre Vadisi / Harbiye"),
    (["çırağan", "ciragan", "kempinski", "four seasons", "beşiktaş", "besiktas", "balmumcu", "yıldız", "yildiz", "grand tarabya"], 41.0436, 29.0110, "Boğaz / Beşiktaş"),
    (["swissôtel", "swissotel", "shangri", "conrad", "cvk", "taksim", "akm", "atatürk kültür", "intercontinental", "sofitel", "beyoğlu", "beyoglu", "peninsula", "pera palace", "soho house"], 41.0402, 28.9935, "Boğaz & Taksim Hattı"),
    (["haliç", "halic", "tersane", "rixos tersane", "lazzoni", "golden horn", "sütlüce", "sutluce"], 41.0425, 28.9520, "Haliç & Tersane"),
    (["wyndham grand", "levent", "maslak", "sarıyer", "sariyer", "ayazağa", "ayazaga", "fairmont", "itü", "itu", "zorlu"], 41.0840, 29.0094, "Levent / Maslak İş Hattı"),
    (["şişli", "sisli", "esentepe", "mecidiyeköy", "mecidiyekoy", "osmanbey"], 41.0630, 28.9945, "Şişli / Mecidiyeköy"),
    (["fatih", "zeytinburnu", "kadir has", "eminönü"], 41.0145, 28.9380, "Tarihi Yarımada / Fatih"),
    (["ataşehir", "atasehir", "ümraniye", "umraniye", "marriott asia", "dasdas", "bostancı", "bostanci"], 40.9922, 29.1157, "Anadolu Yakası / Ataşehir"),
    (["kadıköy", "kadikoy", "koşuyolu", "kosuyolu", "üsküdar", "uskudar", "beylerbeyi"], 41.0065, 29.0355, "Anadolu Yakası / Kadıköy"),
    (["kartal", "maltepe", "tuzla", "pendik", "gebze", "çekmeköy", "cekmekoy"], 40.8960, 29.1880, "Anadolu Doğu / Teknokent"),
]

# Origin countries coordinates (Lat, Lng, Turkish label)
ORIGIN_COORDS = [
    (["bae", "uae", "dubai", "emirates", "abu dhabi", "sharjah", "umm al quwain"], 25.2048, 55.2708, "BAE (Dubai)"),
    (["suudi", "saudi", "riyad", "riyadh", "jeddah", "cidde", "ksa", "medine", "madinah"], 24.7136, 46.6753, "Suudi Arabistan"),
    (["katar", "qatar", "doha"], 25.2854, 51.5310, "Katar (Doha)"),
    (["kuveyt", "kuwait"], 29.3759, 47.9774, "Kuveyt"),
    (["bahreyn", "bahrain", "manama"], 26.2285, 50.5860, "Bahreyn"),
    (["umman", "oman", "muscat"], 23.5880, 58.3829, "Umman"),
    (["mısır", "misir", "egypt", "cairo", "kahire", "alexandria", "giza"], 30.0444, 31.2357, "Mısır (Kahire)"),
    (["ürdün", "urdun", "jordan", "amman", "irbid"], 31.9454, 35.9284, "Ürdün (Amman)"),
    (["ırak", "irak", "iraq", "erbil", "baghdad", "kirkuk"], 33.3152, 44.3661, "Irak"),
    (["lübnan", "lubnan", "lebanon", "beirut", "beyrut"], 33.8938, 35.5018, "Lübnan"),
    (["libya", "tripoli"], 32.8872, 13.1913, "Libya"),
    (["suriye", "syria"], 33.5138, 36.2765, "Suriye"),
    (["fas", "morocco", "casablanca", "rabat"], 33.5731, -7.5898, "Fas"),
    (["tunus", "tunisia"], 36.8065, 10.1815, "Tunus"),
    (["ingiltere", "united kingdom", "uk", "london", "londra", "cambridge", "teddington"], 51.5072, -0.1276, "İngiltere"),
    (["almanya", "germany", "berlin", "munich", "stuttgart", "bonn"], 52.5200, 13.4050, "Almanya"),
    (["isviçre", "isvicre", "switzerland", "zurich", "geneva", "zug"], 47.3769, 8.5417, "İsviçre"),
    (["belçika", "belcika", "belgium", "brussels", "kortrijk"], 50.8503, 4.3517, "Belçika"),
    (["fransa", "france", "paris", "versailles"], 48.8566, 2.3522, "Fransa"),
    (["italya", "italy", "milano", "milan", "torino", "perugia"], 45.4642, 9.1900, "İtalya"),
    (["ispanya", "spain", "barcelona", "madrid"], 41.3874, 2.1686, "İspanya"),
    (["polonya", "poland", "warsaw", "leszno"], 52.2297, 21.0122, "Polonya"),
    (["avusturya", "austria", "graz", "vienna"], 48.2082, 16.3738, "Avusturya"),
    (["macaristan", "hungary", "budapest"], 47.4979, 19.0402, "Macaristan"),
    (["irlanda", "ireland", "dublin"], 53.3498, -6.2603, "İrlanda"),
    (["litvanya", "lithuania"], 54.6872, 25.2797, "Litvanya"),
    (["abd", "united states", "usa", "new york", "chicago", "florida", "texas"], 40.7128, -74.0060, "ABD"),
    (["kanada", "canada", "montreal"], 45.5017, -73.5673, "Kanada"),
    (["azerbaycan", "azerbaijan", "baku"], 40.4093, 49.8671, "Azerbaycan"),
    (["kazakistan", "kazakhstan", "astana"], 51.1605, 71.4704, "Kazakistan"),
    (["malezya", "malaysia", "kuala lumpur", "selangor"], 3.1390, 101.6869, "Malezya"),
    (["endonezya", "indonesia", "jakarta"], -6.2088, 106.8456, "Endonezya"),
    (["kore", "korea", "daegu", "seoul"], 37.5665, 126.9780, "Güney Kore"),
    (["hindistan", "india", "chennai", "jaipur", "gurugram"], 28.6139, 77.2090, "Hindistan"),
    (["hong kong", "çin", "china"], 22.3193, 114.1694, "Hong Kong / Çin"),
    (["vietnam"], 21.0278, 105.8342, "Vietnam"),
    (["brezilya", "brazil", "são paulo"], -23.5505, -46.6333, "Brezilya"),
    (["bulgaristan", "bulgaria", "sofia"], 42.6977, 23.3219, "Bulgaristan"),
    (["yunanistan", "greece", "athens"], 37.9838, 23.7275, "Yunanistan"),
    (["hollanda", "netherlands", "amsterdam"], 52.3676, 4.9041, "Hollanda"),
]

mx_cache = {}

def check_mx(email_str: str) -> bool:
    if not email_str or "@" not in email_str:
        return False
    first = email_str.split(",")[0].strip()
    if "@" not in first:
        return False
    domain = first.split("@")[-1].lower().strip()
    if not domain or "." not in domain:
        return False
    if domain in mx_cache:
        return mx_cache[domain]
    try:
        res = subprocess.run(["nslookup", "-type=mx", domain], capture_output=True, text=True, timeout=4)
        ok = "mail exchanger" in (res.stdout + res.stderr).lower()
    except Exception:
        ok = False
    mx_cache[domain] = ok
    return ok

def normalize_company(name: str) -> str:
    return re.sub(r"[^a-z0-9\u0600-\u06FF]+", "", (name or "").lower())

def clean_sources(raw_sources, evidence_urls=None):
    out = []
    seen = set()
    for src_list in (raw_sources, evidence_urls):
        if not isinstance(src_list, list):
            continue
        for s in src_list:
            if isinstance(s, dict) and s.get("url"):
                u = str(s["url"]).strip()
                if u.startswith("http") and u not in seen:
                    seen.add(u)
                    try:
                        host = u.split("/")[2].replace("www.", "")
                    except Exception:
                        host = "Kaynak"
                    out.append({"label": s.get("label") or host, "url": u})
            elif isinstance(s, str) and s.strip().startswith("http"):
                u = s.strip()
                if u not in seen:
                    seen.add(u)
                    try:
                        host = u.split("/")[2].replace("www.", "")
                    except Exception:
                        host = "Kaynak"
                    out.append({"label": host, "url": u})
    return out[:6]

def sanitize_social_url(val: str) -> str:
    v = str(val or "").strip()
    if not v:
        return ""
    bare = {
        "https://www.facebook.com", "http://www.facebook.com", "https://facebook.com",
        "https://www.twitter.com", "https://twitter.com", "https://x.com",
        "https://www.instagram.com", "https://instagram.com", "https://www.tiktok.com",
        "https://www.linkedin.com", "https://www.youtube.com"
    }
    if v.rstrip("/") in bare or "ads/library" in v:
        return ""
    return v

def sanitize_whatsapp(val: str) -> str:
    wa = str(val or "").strip()
    if not wa:
        return ""
    if "whatsapp.com/channel/" in wa:
        return ""
    if "wa.me/" in wa:
        digits = re.sub(r"[^\d]", "", wa.split("wa.me/")[-1].split("?")[0])
        return ("+" + digits) if len(digits) >= 7 else ""
    if "whatsapp.com/send" in wa:
        m = re.search(r"[?&]phone=([^&]+)", wa)
        if m:
            digits = re.sub(r"[^\d]", "", m.group(1))
            return ("+" + digits) if len(digits) >= 7 else ""
        return ""
    if wa.startswith("http"):
        return ""
    return wa

def infer_stage(d):
    s = str(d.get("eventStage") or "").upper()
    if "YAPACAK" in s: return "YAPACAK"
    if "YAPAB" in s: return "YAPABİLİR"
    if "YAPTI" in s: return "YAPTI"
    ed = str(d.get("eventDate") or "").lower()
    comb = f"{s.lower()} {ed}"
    if any(k in comb for k in ["2027", "2026-12", "december 2026", "aralık 2026", "dec 2026", "confirmed"]):
        if "completed" in s.lower():
            return "YAPTI"
        return "YAPACAK"
    if any(k in comb for k in ["ongoing", "active", "recurring", "potansiyel", "aday", "roadshow", "plan", "scaling", "exhibitor"]):
        return "YAPABİLİR"
    return "YAPTI"

def deterministic_jitter(seed_id: str, radius: float = 0.0055):
    h = int(hashlib.md5(seed_id.encode("utf-8")).hexdigest()[:8], 16)
    angle = (h % 360) * math.pi / 180.0
    dist = radius * (0.25 + ((h >> 8) % 100) / 133.0)
    return dist * math.cos(angle), dist * math.sin(angle)

def geocode_row(row):
    text_ist = " ".join([
        str(row.get("targetVenue") or ""),
        str(row.get("pastVenue") or ""),
        str(row.get("venue") or ""),
        str(row.get("hqAddress") or ""),
    ]).lower()
    lat, lng, cluster_name = 41.0450, 28.9850, "İstanbul Merkez / Kongre Vadisi"
    for keys, clat, clng, cname in ISTANBUL_COORDS:
        if any(k in text_ist for k in keys):
            lat, lng, cluster_name = clat, clng, cname
            break
    dlat, dlng = deterministic_jitter(str(row.get("id") or row.get("company")), 0.006)
    row["mapLat"] = round(lat + dlat, 5)
    row["mapLng"] = round(lng + dlng, 5)
    row["mapCluster"] = cluster_name
    if "basın ekspres" in cluster_name.lower() or "i̇fm" in cluster_name.lower():
        row["venueCorridor"] = "Basın Ekspres & Airport Corridor"
    elif "tüyap" in cluster_name.lower():
        row["venueCorridor"] = "Beylikdüzü · TÜYAP Fair Complex"
    elif "levent" in cluster_name.lower():
        row["venueCorridor"] = "Levent & Maslak Business Hub"
    elif "haliç" in cluster_name.lower():
        row["venueCorridor"] = "Golden Horn & Waterfront"
    elif "boğaz" in cluster_name.lower() or "anadolu" in cluster_name.lower():
        row["venueCorridor"] = "Bosphorus, Taksim & Anatolia"
    else:
        row["venueCorridor"] = "Congress Valley · Bomonti & ICC"

    ctry = f"{row.get('country', '')} {row.get('hqAddress', '')}".lower()
    olat, olng, olabel = 41.0082, 28.9784, "Türkiye (İstanbul)"
    for keys, xlat, xlng, xlabel in ORIGIN_COORDS:
        if any(k in ctry for k in keys):
            olat, olng, olabel = xlat, xlng, xlabel
            break
    row["originLat"] = olat
    row["originLng"] = olng
    row["originHub"] = olabel

def main():
    parser = argparse.ArgumentParser(description="Royal MICE v7 Unified Pipeline")
    parser.add_argument("--audit", action="store_true", help="Normalize, validate, and report current leads.json without adding waves")
    parser.add_argument("--patch", nargs="*", default=[], help="Enrichment JSON files matching by lead id")
    parser.add_argument("--wave", nargs="*", default=[], help="New discovery lead JSON files to deduplicate & append")
    parser.add_argument("--skip-mx", action="store_true", help="Preserve cached MX checks to skip slow nslookup calls during fast offline audits")
    args = parser.parse_args()

    base = json.load(open(BASE_LEADS, encoding="utf-8"))
    by_id = {d["id"]: dict(d) for d in base}
    merged = list(by_id.values())
    seen_names = {normalize_company(x.get("company", "")) for x in merged}
    seen_mails = {
        (x.get("corpEmail") or "").lower().strip()
        for x in merged if (x.get("corpEmail") or "").strip() and "@" in str(x.get("corpEmail"))
    }

    max_num = 103
    for r in merged:
        m = re.match(r"real-(\d+)", str(r.get("id", "")))
        if m:
            max_num = max(max_num, int(m.group(1)))

    patched_leads = 0
    patched_fields = 0
    for pf in args.patch:
        if not os.path.exists(pf):
            print("Patch file missing:", pf)
            continue
        patches = json.load(open(pf, encoding="utf-8"))
        for p in patches:
            row = by_id.get(p.get("id"))
            if not row:
                continue
            changed = False
            # Standard text/contact/social enrichment (fill if blank or upgrade weak fields)
            for k in ("hqAddress", "estimatedScale", "whyTurkey", "productionNeed", "notes", "eventDate", "eventTitle", "contactName", "contactTitle", "corpEmail", "personalEmail", "altPhone", "yearlyHistory", "potentialReason"):
                raw_v = p.get(k)
                if isinstance(raw_v, list):
                    val = " | ".join(str(x).strip() for x in raw_v if str(x).strip())
                else:
                    val = str(raw_v or "").strip()
                if not val or val in ("—", "-"):
                    continue
                cur = str(row.get(k) or "").strip()
                replace_richer_meta = (k in ("yearlyHistory", "potentialReason") and len(val) > len(cur) + 8)
                replace_weak_hq = (k == "hqAddress" and is_weak_hq(cur) and len(val) > len(cur) + 4)
                replace_single_day_date = (k == "eventDate" and re.fullmatch(r"20\d\d-\d{2}-\d{2}", cur) and ("to" in val or "/" in val or len(val) > len(cur) + 4))
                replace_richer_date = (k == "eventDate" and ("to" in val or "next:" in val or "(15th" in val) and len(val) > len(cur) + 6 and not cur.startswith(val[:10]))
                replace_vague_date = (k == "eventDate" and (is_vague_date(cur) or replace_single_day_date or replace_richer_date) and not is_vague_date(val) and len(val) >= len(cur))
                replace_richer_scale = (k == "estimatedScale" and len(val) > len(cur) + 12 and bool(re.search(r"\d", val)))
                replace_staging_mail = (k in ("corpEmail", "personalEmail") and ("hostingersite.com" in cur.lower() or "careers@" in cur.lower() or "jobs@" in cur.lower() or (k == "corpEmail" and row.get("emailVerified") is False)))
                is_placeholder_name = any(tok in cur for tok in ("Desk", "Lead", "Team", "Ekibi", "Ekip", "Support", "Management", "Yönetim", "Group")) or cur in ("-", "—")
                replace_placeholder_contact = (k == "contactName" and is_placeholder_name and len(val) >= 4 and not any(tok in val for tok in ("Team", "Ekibi", "Desk")))
                replace_placeholder_title = (k == "contactTitle" and any(tok in str(row.get("contactName") or "") for tok in ("Desk", "Lead", "Team", "Ekibi", "Support")) and len(val) >= 3)
                if is_blank(cur) or replace_weak_hq or replace_vague_date or replace_richer_scale or replace_staging_mail or replace_placeholder_contact or replace_placeholder_title or replace_richer_meta:
                    row[k] = val
                    changed = True
                    patched_fields += 1
                    if k in ("corpEmail", "personalEmail") and (is_blank(row.get("email")) or "hostingersite.com" in str(row.get("email") or "").lower()):
                        row["email"] = val

            # Specific venue upgrades: replace empty OR vague city-only venue strings OR upgrade generic Teknokent/slush'd labels to named waterfront hotels
            for vk in ("pastVenue", "targetVenue"):
                v_val = str(p.get(vk) or "").strip()
                cur_v = str(row.get(vk) or "").strip()
                upgrade_slushd = ("slush" in cur_v.lower() and ("rixos" in v_val.lower() or "sait halim" in v_val.lower()))
                if v_val and not is_vague_venue(v_val) and (is_vague_venue(cur_v) or upgrade_slushd):
                    row[vk] = v_val
                    changed = True
                    patched_fields += 1
            if not is_vague_venue(row.get("targetVenue")):
                row["venue"] = row["targetVenue"]

            wa = sanitize_whatsapp(p.get("whatsapp"))
            digits_only = re.sub(r"[^\d]", "", wa)
            if wa and len(digits_only) >= 10 and not digits_only.startswith(("971800", "9200")):
                if is_blank(row.get("whatsapp")):
                    row["whatsapp"] = wa
                    changed = True
                    patched_fields += 1
            elif wa and is_blank(row.get("altPhone")):
                row["altPhone"] = wa
                changed = True
                patched_fields += 1

            for sk in ("instagram", "tiktok", "facebook", "linkedin", "youtube", "xAccount"):
                sv = sanitize_social_url(p.get(sk))
                if sv and is_blank(row.get(sk)):
                    row[sk] = sv
                    changed = True
                    patched_fields += 1

            # Merge proof sources (strings or dicts -> uniform {label, url})
            raw_new_srcs = []
            if isinstance(p.get("sources"), list):
                raw_new_srcs.extend(p["sources"])
            if p.get("evidence") and "bing.com/search" not in str(p["evidence"]):
                raw_new_srcs.append(p["evidence"])
            if raw_new_srcs:
                combined = clean_sources((row.get("sources") or []) + raw_new_srcs)
                if len(combined) > len(row.get("sources") or []):
                    row["sources"] = combined
                    changed = True
                    patched_fields += 1

            if changed:
                patched_leads += 1

    added_count = 0
    for fpath in args.wave:
        if not os.path.exists(fpath):
            print("Wave file missing:", fpath)
            continue
        items = json.load(open(fpath, encoding="utf-8"))
        for it in items:
            cname = str(it.get("company") or "").strip()
            norm = normalize_company(cname)
            corp = str(it.get("corpEmail") or it.get("email") or "").strip()
            pers = str(it.get("personalEmail") or "").strip()
            if not cname or len(norm) < 3 or norm in seen_names:
                continue
            if corp and "@" in corp and not corp.lower().endswith("gmail.com") and corp.lower() in seen_mails:
                continue
            seen_names.add(norm)
            if corp and "@" in corp:
                seen_mails.add(corp.lower())

            max_num += 1
            wa = sanitize_whatsapp(it.get("whatsapp"))
            raw_seg = str(it.get("segment") or "").strip()
            raw_seg_u = raw_seg.upper()
            seg = "P2-TR" if raw_seg_u in ("P2-TURK", "P2-TR", "TURK", "TR") else (raw_seg or ("P0-ARAP" if "AR" in str(it.get("language", "")).upper() else "P1-YABANCI"))
            row = {
                "id": f"real-{max_num:03d}",
                "isTemplate": False,
                "score": int(it.get("score") or 0),
                "company": cname,
                "country": it.get("country") or "-",
                "language": it.get("language") or "EN",
                "segment": seg,
                "vertical": it.get("vertical") or "-",
                "companySize": it.get("companySize") or "Orta Ölçek",
                "eventStage": infer_stage(it),
                "eventTitle": it.get("eventTitle") or "-",
                "eventDate": it.get("eventDate") or "2026–2027",
                "pastVenue": it.get("pastVenue") or "",
                "targetVenue": it.get("targetVenue") or "İstanbul Kongre Otelleri",
                "venue": it.get("targetVenue") or it.get("pastVenue") or "İstanbul",
                "hqAddress": it.get("hqAddress") or "",
                "frequency": it.get("frequency") or "Yılda 1x",
                "contactName": it.get("contactName") or "Events & Marketing Lead",
                "contactTitle": it.get("contactTitle") or "Etkinlik & Pazarlama",
                "corpEmail": corp,
                "email": corp or pers,
                "personalEmail": pers,
                "emailVerified": False,
                "whatsapp": wa,
                "altPhone": it.get("altPhone") or "",
                "waBusiness": len(re.sub(r"[^\d]", "", wa)) >= 7,
                "instagram": sanitize_social_url(it.get("instagram")),
                "tiktok": sanitize_social_url(it.get("tiktok")),
                "facebook": sanitize_social_url(it.get("facebook")),
                "linkedin": sanitize_social_url(it.get("linkedin")),
                "youtube": sanitize_social_url(it.get("youtube")),
                "xAccount": sanitize_social_url(it.get("xAccount")),
                "socialSignals": it.get("socialSignals") or "",
                "whyTurkey": it.get("whyTurkey") or "",
                "hookTr": it.get("hookTr") or "",
                "hookAr": it.get("hookAr") or "",
                "miceCategory": it.get("miceCategory") or "",
                "micePillar": it.get("micePillar") or "",
                "preserveCategory": bool(it.get("miceCategory") in VALID_CAT_PILLAR),
                "yearlyHistory": " | ".join(str(x).strip() for x in it.get("yearlyHistory") if str(x).strip()) if isinstance(it.get("yearlyHistory"), list) else str(it.get("yearlyHistory") or "").strip(),
                "potentialReason": str(it.get("potentialReason") or "").strip(),
                "estimatedScale": it.get("estimatedScale") or "",
                "productionNeed": it.get("productionNeed") or "LED sahne, simultane tercüme ve kongre lojistiği",
                "sources": clean_sources(it.get("sources"), it.get("evidenceUrls")),
                "status": "New Lead",
                "notes": it.get("notes") or f"Cross-Venue Wave ({os.path.basename(fpath)})",
                "isForeign5Y": True
            }
            merged.append(row)
            by_id[row["id"]] = row
            added_count += 1

    # Normalize, Verify MX, Geocode, Build Hooks & Score ALL rows
    for r in merged:
        r["eventStage"] = infer_stage(r)
        r["whatsapp"] = sanitize_whatsapp(r.get("whatsapp"))
        r["waBusiness"] = len(re.sub(r"[^\d]", "", r["whatsapp"])) >= 7
        for sk in ["instagram", "tiktok", "facebook", "linkedin", "youtube", "xAccount"]:
            r[sk] = sanitize_social_url(r.get(sk))
        r["sources"] = clean_sources(r.get("sources"))
        if not args.skip_mx:
            r["emailVerified"] = bool(check_mx(r.get("corpEmail", "")) or check_mx(r.get("personalEmail", "")))
        assign_relational_ids(r)
        classify_mice_and_planner(r)
        if r.get("geoRegion") in ("GCC & Gulf", "MENA & Levant") or r.get("segment") in ("GCC & Gulf Markets", "MENA & Levant") or "arap" in str(r.get("country") or "").lower():
            r["targetPriority"] = "Arab & GCC Priority"
        elif r.get("geoRegion") in ("Europe & UK", "Americas & APAC") or r.get("segment") in ("Europe & UK", "Global & APAC"):
            r["targetPriority"] = "International Priority"
        else:
            r["targetPriority"] = "Türkiye Enterprise"
        geocode_row(r)
        # 5-Year Recurrence & Potential Fit Indexing
        hist_txt = " ".join([str(r.get("yearlyHistory") or ""), str(r.get("eventDate") or ""), str(r.get("pastVenue") or ""), str(r.get("eventTitle") or "")])
        yrs_found = sorted(set(re.findall(r"\b(202[1-7])\b", hist_txt)))
        r["activeYears"] = yrs_found
        r["activeYearsCount"] = len(yrs_found)
        freq_l = str(r.get("frequency") or "").lower()
        if len(yrs_found) >= 3 or ("annual" in freq_l and r["eventStage"] in ("YAPACAK", "YAPTI")):
            r["recurrenceTier"] = "5Y Annual Veteran (3+ Yrs)"
        elif len(yrs_found) >= 2:
            r["recurrenceTier"] = "Multi-Year Repeat (2+ Yrs)"
        elif r["eventStage"] == "YAPACAK":
            r["recurrenceTier"] = "2026-2027 Confirmed Pipeline"
        else:
            r["recurrenceTier"] = "Strategic 5★ Hotel Fit"

        # Classify Türkiye Proven Proof (prior Türkiye event / operational hub / confirmed Istanbul schedule)
        pv_yh_lower = f"{r.get('pastVenue') or ''} {'' if str(r.get('yearlyHistory') or '').startswith('Documented Editions') else (r.get('yearlyHistory') or '')}".lower()
        tr_proof_tokens = (
            "istanbul", "i̇stanbul", "ankara", "antalya", "izmir", "sapanca", "bodrum", "türkiye", "turkiye", "turkey",
            "çırağan", "ciragan", "swissôtel", "swissotel", "four seasons", "hilton", "wyndham", "raffles", "mandarin oriental",
            "rixos", "peninsula", "grand cevahir", "pullman", "elite world", "wow istanbul", "conrad", "divan", "haliç", "lütfi",
            "tüyap", "ifm", "yenikapı", "esma sultan", "sait halim", "deik", "إسطنبول", "تركيا"
        )
        has_past_tr_hist = any(tok in pv_yh_lower for tok in tr_proof_tokens)
        c_hq_tr = any(k in f"{r.get('country') or ''} {r.get('hqAddress') or ''}".lower() for k in ("türkiye", "turkiye", "turkey", "istanbul", "i̇stanbul", "ankara", "izmir"))
        r["turkeyProven"] = bool(has_past_tr_hist or c_hq_tr or r["eventStage"] == "YAPACAK")
        if r["eventStage"] == "YAPACAK" and has_past_tr_hist:
            r["turkeyProofTier"] = "Past + Confirmed Türkiye"
        elif has_past_tr_hist:
            r["turkeyProofTier"] = "Past Türkiye Event Proof"
        elif r["eventStage"] == "YAPACAK":
            r["turkeyProofTier"] = "Confirmed 2026–2027 Türkiye"
        elif c_hq_tr:
            r["turkeyProofTier"] = "Active Türkiye Presence"
        else:
            r["turkeyProofTier"] = "GCC/MENA Event-Proven Prospect"

        # Structured 5-part "Nerede Yaptı" record: Mekan İsmi, Yeri, Adresi, Tarihi, Konusu
        tr_sub_hints = [
            (["istanbul university", "i̇stanbul üniversitesi", "beyazıt"], "İstanbul Üniversitesi Kongre / Kampüs", "Fatih / Beyazıt, İstanbul", "Beyazıt Meydanı, 34452 Fatih, İstanbul"),
            (["ng enjoy", "sapanca"], "NG Enjoy Sapanca & Wellness Convention", "Sapanca, Sakarya", "Rüstempaşa Mah. İpekyolu Cad. No:116, Sapanca, Sakarya"),
            (["belek", "antalya", "kaya palazzo", "regnum", "titanic mardan", "sueno", "calista"], "Antalya Belek 5★ Resort & Congress Center", "Belek / Serik, Antalya", "Belek Turizm Merkezi, Serik, Antalya"),
            (["ankara", "congrestium", "ato ", "bilkent"], "Ankara 5★ Congress / Business Venues", "Çankaya / Söğütözü, Ankara", "Söğütözü Cad. No:1/A, Çankaya, Ankara"),
            (["izmir", "i̇zmir", "fuar izmir", "swisshotel izmir"], "İzmir Kongre ve Otel Mekânları", "Konak / Gaziemir, İzmir", "Cumhuriyet Blv. / Gaziemir, İzmir"),
            (["feriye"], "Feriye Palace Bosphorus", "Ortaköy / Beşiktaş, İstanbul", "Çırağan Cad. No:44, Ortaköy, Beşiktaş, İstanbul"),
            (["esma sultan"], "Esma Sultan Yalısı", "Ortaköy / Beşiktaş, İstanbul", "Yalı Boyu Cad. Ortaçeşme Meydanı, Ortaköy, Beşiktaş, İstanbul"),
            (["sait halim"], "Sait Halim Paşa Yalısı", "Yeniköy / Sarıyer, İstanbul", "Köybaşı Cad. No:83, Yeniköy, Sarıyer, İstanbul"),
            (["zorlu psm"], "Zorlu PSM & Raffles Precinct", "Beşiktaş / Zorlu, İstanbul", "Levazım Mah. Koru Sok. No:2, Beşiktaş, İstanbul"),
            (["uniq istanbul", "unıq"], "UNIQ İstanbul Hall", "Maslak / Sarıyer, İstanbul", "Huzur Mah. Maslak Ayazağa Cad. No:4, Sarıyer, İstanbul"),
            (["fişekhane", "fisekhane"], "Fişekhane Historic Gallery & Event Hall", "Kazlıçeşme / Zeytinburnu, İstanbul", "Kazlıçeşme Mah. Kennedy Cad. No:52, Zeytinburnu, İstanbul"),
            (["mio giardino", "kemerburgaz"], "Mio Giardino & Kemerburgaz Event Estates", "Kemerburgaz / Eyüpsultan, İstanbul", "Kemerburgaz Yolu, Kemerburgaz, Eyüpsultan, İstanbul"),
            (["borsa istanbul", "borsa i̇stanbul"], "Borsa İstanbul Conference & Bell Ceremony Hall", "İstinye / Sarıyer, İstanbul", "Reşitpaşa Mah. Borsa İstanbul Cad. No:4, Sarıyer, İstanbul"),
            (["ramada plaza"], "Ramada Plaza Istanbul City Center", "Pangaltı / Şişli, İstanbul", "Halaskargazi Cad. No:63, Şişli, İstanbul"),
            (["doubletree", "piyalepaşa"], "DoubleTree by Hilton Istanbul - Piyalepaşa", "Piyalepaşa / Beyoğlu, İstanbul", "Kaptanpaşa Mah. Piyalepaşa Blv. No:5, Beyoğlu, İstanbul"),
            (["kadir has"], "Kadir Has Üniversitesi / Cibali Kampüsü", "Cibali / Fatih, İstanbul", "Cibali Mah. Kadir Has Cad., Fatih, İstanbul"),
            (["sabancı", "the seed", "sakıp sabancı"], "The Seed / Sakıp Sabancı Museum", "Emirgan / Sarıyer, İstanbul", "Sakıp Sabancı Cad. No:42, Emirgan, Sarıyer, İstanbul"),
            (["itü", "i̇tü", "süleyman demirel"], "İTÜ Ayazağa / Süleyman Demirel Kültür Merkezi", "Maslak / Sarıyer, İstanbul", "İTÜ Ayazağa Kampüsü, Maslak, Sarıyer, İstanbul"),
            (["boğaziçi üniversitesi", "bogazici university", "albert long"], "Boğaziçi Üniversitesi Albert Long Hall", "Bebek / Beşiktaş, İstanbul", "Bebek, 34342 Beşiktaş, İstanbul"),
        ]
        v_map = {vv["venueId"]: vv for vv in VENUE_CATALOG}
        raw_hist_src = "" if str(r.get("yearlyHistory") or "").startswith("Documented Editions") else str(r.get("yearlyHistory") or "")
        pv_and_hist_txt = f"{r.get('pastVenue') or ''} {raw_hist_src}"
        matched_past_vids = [vid for vid in _match_venue_ids_in_text(pv_and_hist_txt) if vid != "VNU-IST-CTY"]
        if not matched_past_vids and r.get("primaryVenueId") and r.get("primaryVenueId") != "VNU-IST-CTY":
            if has_past_tr_hist or c_hq_tr:
                matched_past_vids = [r["primaryVenueId"]]

        tr_seg_txt = _norm_tr(pv_and_hist_txt)
        p_venue, p_loc, p_addr = "", "", ""
        # Prefer concrete named hotel matches (excl. generic IFC academic fallback) first; check tr_sub_hints before generic IFC fallback
        if matched_past_vids and matched_past_vids[0] in v_map and matched_past_vids[0] != "VNU-IFC-FIN":
            vv = v_map[matched_past_vids[0]]
            raw_pv_clean = str(r.get("pastVenue") or "").strip()
            p_venue = raw_pv_clean if (raw_pv_clean and not is_vague_venue(raw_pv_clean) and any(k in _norm_tr(raw_pv_clean) for k in ("istanbul", "türkiye", "turkiye", "çırağan", "swiss", "hilton", "four seasons", "mandarin", "raffles", "ritz", "peninsula", "wyndham", "pullman", "cevahir", "wow", "tüyap", "ifm", "haliç", "lütfi", "ter", "conrad", "divan", "marriott", "crowne"))) else vv["name"]
            p_loc = f"{vv['district']}, İstanbul"
            p_addr = vv["address"]
        else:
            for keys, v_title, v_loc, v_addr in tr_sub_hints:
                if any(k in tr_seg_txt for k in keys):
                    p_venue = str(r.get("pastVenue") or v_title).strip()
                    p_loc = v_loc
                    p_addr = v_addr
                    break

        if not p_venue and matched_past_vids and matched_past_vids[0] in v_map:
            vv = v_map[matched_past_vids[0]]
            p_venue = str(r.get("pastVenue") or vv["name"]).strip()
            p_loc = f"{vv['district']}, İstanbul"
            p_addr = vv["address"]
        if not p_venue:
            raw_pv_clean = str(r.get("pastVenue") or "").strip()
            if raw_pv_clean and not is_vague_venue(raw_pv_clean):
                p_venue = raw_pv_clean
            elif c_hq_tr:
                p_venue = f"{r.get('company')} — İstanbul Kurumsal & Otel Programları"
            else:
                p_venue = str(r.get("targetVenue") or "İstanbul 5★ Kongre Otelleri")
        if not p_loc:
            if r.get("mapCluster") and r.get("mapCluster") != "İstanbul Merkez / Kongre Vadisi":
                p_loc = f"{r['mapCluster']}, İstanbul"
            elif c_hq_tr and r.get("hqAddress"):
                p_loc = ", ".join(str(r["hqAddress"]).split(",")[-2:]).strip() or "İstanbul, Türkiye"
            else:
                p_loc = "Kongre Vadisi / Beşiktaş · İstanbul"
        if not p_addr:
            hq_s = str(r.get("hqAddress") or "").strip()
            if c_hq_tr and len(hq_s) >= 12:
                p_addr = hq_s
            else:
                p_addr = v_map.get(r.get("primaryVenueId"), {}).get("address") or "Harbiye / Beşiktaş Kongre Hattı, İstanbul, Türkiye"

        # Extract latest Türkiye activity date & topic from yearlyHistory (prioritizing most recent year)
        segs = [s.strip() for s in re.split(r"\s*[|;]\s*", raw_hist_src) if s.strip()]
        tr_segs = [s for s in segs if any(tok in s.lower() for tok in tr_proof_tokens)]
        pool_segs = tr_segs if tr_segs else segs
        def _seg_year(seg):
            ym = re.search(r"(20\d\d)", seg)
            return int(ym.group(1)) if ym else 0
        best_seg = max(pool_segs, key=_seg_year) if pool_segs else ""
        date_m = re.match(r"^(20\d\d(?:[-–/]\d{1,4})?(?:\s*\([^)]+\))?)\s*:\s*(.+)$", best_seg)
        if date_m:
            p_date = date_m.group(1).strip()
            p_topic = date_m.group(2).strip()
            md_m = re.match(r"^((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|Oca|Şub|Mar|Nis|May|Haz|Tem|Ağu|Eyl|Eki|Kas|Ara)[a-zığüşöç]*\s+\d{1,2}(?:[–-]\d{1,2})?)\s*[,:-]?\s*\((.+)\)$", p_topic, re.I)
            if md_m:
                p_date = f"{md_m.group(1)} {p_date}"
                p_topic = md_m.group(2).strip()
        else:
            p_date = str(r.get("eventDate") or (", ".join(yrs_found) if yrs_found else "2022–2026"))
            p_topic = best_seg or str(r.get("eventTitle") or r.get("miceCategory") or "Kurumsal Kongre / Etkinlik")
        if len(p_topic) > 155:
            p_topic = p_topic[:152].rstrip() + "..."
        r["pastActivityVenue"] = p_venue
        r["pastActivityLocation"] = p_loc
        r["pastActivityAddress"] = p_addr
        r["pastActivityDate"] = p_date
        r["pastActivityTopic"] = p_topic
        if not r.get("yearlyHistory"):
            pv_str = r.get("pastVenue") or r.get("venue") or "Istanbul / Regional Hotels"
            ed_str = r.get("eventDate") or "Annual Series"
            r["yearlyHistory"] = f"Documented Editions ({', '.join(yrs_found) if yrs_found else 'Recurring'}): {r.get('eventTitle') or r.get('miceCategory')} @ {pv_str} ({ed_str})"
        if not r.get("potentialReason"):
            if r.get("isFairgroundMegaExpo"):
                r["potentialReason"] = f"Mega fairground exhibitor/organizer ({r.get('targetVenue')}); secondary fit for hotel distributor dinners or partner cocktails alongside fair dates."
            else:
                r["potentialReason"] = f"Strong 5★ Hotel Fit ({r.get('targetPriority')} · {r.get('paxTier')}): Operates {r.get('frequency') or 'annual'} {r.get('miceCategory')} targeting {r.get('targetVenue') or 'Istanbul 5★ ballrooms'}; high turnkey need for {r.get('serviceDemand')}."
        # Keep priority & fairground score deterministic after venueMatchType resolution
        r["completeness"] = compute_completeness(r)

        if not r.get("hookAr"):
            if r.get("geoRegion") in ("GCC & Gulf", "MENA & Levant"):
                v = r.get("targetVenue") or r.get("pastVenue") or "إسطنبول"
                r["hookAr"] = f"مرحباً فريق {r['company']}، يسعدنا في Royal MICE إسطنبول دعم برنامجكم في ({v}) بحلول متكاملة تشمل القاعات، شاشات LED، والترجمة الفورية."
            else:
                r["hookAr"] = f"Hello {r['company']} team — Royal MICE Istanbul can support your upcoming program with turnkey venue sourcing, AV staging, and VIP DMC logistics."

        if not r.get("score") or args.audit:
            sc = 40
            if r.get("geoRegion") in ("GCC & Gulf", "MENA & Levant"): sc += 20
            elif r.get("geoRegion") in ("Europe & UK", "Americas & APAC"): sc += 14
            else: sc += 2
            if r["eventStage"] == "YAPACAK": sc += 12
            elif r["eventStage"] == "YAPABİLİR": sc += 7
            else: sc += 2
            if r.get("isWorkedVenue"): sc += 8
            if r.get("whatsapp"): sc += 8
            if r.get("personalEmail"): sc += 7
            elif r.get("corpEmail"): sc += 4
            if r.get("emailVerified"): sc += 5
            if r.get("isFairgroundMegaExpo"): sc -= 20
            else: sc += 14
            soc_cnt = sum(1 for k in ["instagram", "tiktok", "facebook", "linkedin", "youtube", "xAccount"] if r.get(k))
            sc += min(6, soc_cnt * 2)
            r["score"] = max(20, min(100, sc))

    merged.sort(key=lambda x: (int(x.get("score") or 0), x.get("targetPriority") == "Arab & GCC Priority", x["eventStage"] == "YAPACAK"), reverse=True)

    # Build normalized relational Venues Registry (data/venues.json)
    venues_out = []
    for v in VENUE_CATALOG:
        vid = v["venueId"]
        linked = [r for r in merged if vid in (r.get("venueIds") or [])]
        arab_c = sum(1 for r in linked if r.get("targetPriority") == "Arab & GCC Priority")
        intl_c = sum(1 for r in linked if r.get("targetPriority") == "International Priority")
        tr_c = sum(1 for r in linked if r.get("targetPriority") == "Türkiye Enterprise")
        y_c = sum(1 for r in linked if r.get("eventStage") == "YAPACAK")
        yp_c = sum(1 for r in linked if r.get("eventStage") == "YAPTI")
        v_rec = {k: val for k, val in v.items() if k != "keys"}
        # Top 3 same-corridor (or worked hotel) alternatives for Corridor Recommender
        same_corr = [
            o["venueId"] for o in VENUE_CATALOG
            if o["venueId"] != vid
            and o["venueFormat"] != "Fairground Mega-Expo (TÜYAP / İFM)"
            and o["venueId"] != "VNU-IST-CTY"
            and (o["corridor"] == v["corridor"] or o["worked"])
        ]
        v_rec.update({
            "leadCount": len(linked),
            "arabCount": arab_c,
            "intlCount": intl_c,
            "trCount": tr_c,
            "yapacakCount": y_c,
            "yaptiCount": yp_c,
            "altVenueIds": same_corr[:3],
            "sampleOrgs": [{"orgId": r["orgId"], "company": r["company"], "eventStage": r["eventStage"]} for r in linked[:4]]
        })
        venues_out.append(v_rec)
    venues_out.sort(key=lambda x: (x["venueFormat"] != "Fairground Mega-Expo (TÜYAP / İFM)", x["worked"], x["arabCount"] + x["intlCount"], x["leadCount"]), reverse=True)

    with open(OUT_VENUES, "w", encoding="utf-8") as vf:
        json.dump(venues_out, vf, ensure_ascii=False, indent=2)

    with open(OUT_LEADS, "w", encoding="utf-8") as f:
        json.dump(merged, f, ensure_ascii=False, indent=2)

    export_normalized_backend(merged, venues_out)

    avg_comp = round(sum(r["completeness"] for r in merged) / max(1, len(merged)), 1)
    print(f"V7_PIPELINE_OK total={len(merged)} added={added_count} patched_leads={patched_leads} patched_fields={patched_fields} avg_completeness={avg_comp}%")


def export_normalized_backend(merged: list[dict], venues_out: list[dict]) -> None:
    """Export normalized multi-table JSON backend (data/db/*) and SQLite database (data/royalmice.db)."""
    os.makedirs(DB_JSON_DIR, exist_ok=True)
    org_fields = (
        "orgId", "company", "country", "language", "segment", "geoRegion",
        "subSegment", "targetPriority", "vertical", "companySize", "hqAddress",
        "pcoGroup", "originHub", "originLat", "originLng", "whyTurkey", "isForeign5Y"
    )
    contact_fields = (
        "orgId", "contactName", "contactTitle", "corpEmail", "email", "personalEmail",
        "emailVerified", "whatsapp", "waBusiness", "altPhone",
        "instagram", "tiktok", "facebook", "linkedin", "youtube", "xAccount", "socialSignals"
    )
    event_fields = (
        "id", "eventId", "orgId", "primaryVenueId", "venueIds", "pastVenueIds", "targetVenueIds",
        "eventStage", "eventTitle", "eventDate", "eventMonths", "frequency",
        "pastVenue", "targetVenue", "venue", "workedVenueMatch", "isWorkedVenue",
        "micePillar", "miceCategory", "venueFormat", "isFairgroundMegaExpo", "venueMatchType",
        "paxTier", "paxBand", "roomSetup", "budgetTier", "budgetBand", "budgetEstimateUsd",
        "leadTime", "bookingWindow", "buyerPersona", "serviceDemand", "venueCorridor",
        "rfpScope", "productionNeed", "estimatedScale", "yearlyHistory", "potentialReason",
        "activeYears", "activeYearsCount", "recurrenceTier", "turkeyProven", "turkeyProofTier",
        "pastActivityVenue", "pastActivityLocation", "pastActivityAddress", "pastActivityDate", "pastActivityTopic",
        "score", "status", "completeness",
        "mapLat", "mapLng", "mapCluster", "hookTr", "hookAr", "sources", "notes", "followUpDate"
    )

    orgs_out, contacts_out, events_out = [], [], []
    seen_orgs = set()
    for r in merged:
        oid = r["orgId"]
        if oid not in seen_orgs:
            seen_orgs.add(oid)
            orgs_out.append({k: r.get(k) for k in org_fields if k in r and r.get(k) is not None})
            contacts_out.append({k: r.get(k) for k in contact_fields if k in r and r.get(k) is not None})
        events_out.append({k: r.get(k) for k in event_fields if k in r and r.get(k) is not None})

    manifest = {
        "schemaVersion": "17.0-normalized",
        "generatedAtUtc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "tables": {
            "orgs": len(orgs_out),
            "events": len(events_out),
            "venues": len(venues_out),
            "contacts": len(contacts_out)
        },
        "stages": dict(Counter(r.get("eventStage") for r in merged)),
        "priorities": dict(Counter(r.get("targetPriority") for r in merged)),
        "formats": dict(Counter(r.get("venueFormat") for r in merged)),
        "totalPipelineUsd": sum(int(r.get("budgetEstimateUsd") or 35000) for r in merged)
    }

    for fname, obj in (
        ("manifest.json", manifest),
        ("orgs.json", orgs_out),
        ("events.json", events_out),
        ("venues.json", venues_out),
        ("contacts.json", contacts_out),
    ):
        with open(os.path.join(DB_JSON_DIR, fname), "w", encoding="utf-8") as fh:
            json.dump(obj, fh, ensure_ascii=False, indent=2)

    if os.path.exists(SQLITE_DB_PATH):
        os.remove(SQLITE_DB_PATH)
    conn = sqlite3.connect(SQLITE_DB_PATH)
    cur = conn.cursor()
    cur.executescript("""
        PRAGMA foreign_keys = ON;
        CREATE TABLE venues (
            venueId TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            category TEXT,
            venueFormat TEXT,
            worked INTEGER,
            corridor TEXT,
            district TEXT,
            address TEXT,
            capacity TEXT,
            lat REAL,
            lng REAL,
            url TEXT,
            leadCount INTEGER,
            yapacakCount INTEGER,
            yaptiCount INTEGER
        );
        CREATE TABLE orgs (
            orgId TEXT PRIMARY KEY,
            company TEXT NOT NULL,
            country TEXT,
            geoRegion TEXT,
            segment TEXT,
            targetPriority TEXT,
            hqAddress TEXT,
            pcoGroup TEXT
        );
        CREATE TABLE contacts (
            orgId TEXT PRIMARY KEY REFERENCES orgs(orgId),
            contactName TEXT,
            contactTitle TEXT,
            corpEmail TEXT,
            personalEmail TEXT,
            emailVerified INTEGER,
            whatsapp TEXT,
            instagram TEXT,
            linkedin TEXT
        );
        CREATE TABLE events (
            id TEXT PRIMARY KEY,
            eventId TEXT,
            orgId TEXT NOT NULL REFERENCES orgs(orgId),
            primaryVenueId TEXT NOT NULL REFERENCES venues(venueId),
            eventStage TEXT NOT NULL,
            eventTitle TEXT,
            eventDate TEXT,
            micePillar TEXT,
            miceCategory TEXT,
            venueFormat TEXT,
            isFairgroundMegaExpo INTEGER,
            venueMatchType TEXT,
            budgetEstimateUsd INTEGER,
            score INTEGER,
            status TEXT,
            completeness INTEGER,
            pastVenue TEXT,
            targetVenue TEXT,
            recurrenceTier TEXT,
            activeYearsCount INTEGER,
            turkeyProven INTEGER,
            turkeyProofTier TEXT,
            pastActivityVenue TEXT,
            pastActivityLocation TEXT,
            pastActivityAddress TEXT,
            pastActivityDate TEXT,
            pastActivityTopic TEXT,
            yearlyHistory TEXT,
            potentialReason TEXT
        );
        CREATE TABLE event_venues (
            eventRowId TEXT NOT NULL REFERENCES events(id),
            venueId TEXT NOT NULL REFERENCES venues(venueId),
            relationType TEXT NOT NULL,
            PRIMARY KEY (eventRowId, venueId, relationType)
        );
        CREATE VIEW v_hotel_pipeline_summary AS
        SELECT v.venueId, v.name, v.corridor, COUNT(DISTINCT e.id) AS total_events,
               SUM(CASE WHEN e.eventStage='YAPACAK' THEN 1 ELSE 0 END) AS yapacak_count,
               SUM(CASE WHEN e.eventStage='YAPTI' THEN 1 ELSE 0 END) AS yapti_count,
               COALESCE(SUM(e.budgetEstimateUsd), 0) AS total_est_usd
        FROM venues v
        LEFT JOIN events e ON e.primaryVenueId = v.venueId
        GROUP BY v.venueId
        ORDER BY yapacak_count DESC, total_events DESC;
    """)

    for v in venues_out:
        cur.execute(
            "INSERT INTO venues VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (v["venueId"], v["name"], v.get("category"), v.get("venueFormat"), int(bool(v.get("worked"))),
             v.get("corridor"), v.get("district"), v.get("address"), v.get("capacity"), v.get("lat"), v.get("lng"),
             v.get("url"), v.get("leadCount", 0), v.get("yapacakCount", 0), v.get("yaptiCount", 0))
        )
    for o in orgs_out:
        cur.execute(
            "INSERT INTO orgs VALUES (?,?,?,?,?,?,?,?)",
            (o["orgId"], o.get("company"), o.get("country"), o.get("geoRegion"), o.get("segment"),
             o.get("targetPriority"), o.get("hqAddress"), o.get("pcoGroup"))
        )
    for c in contacts_out:
        cur.execute(
            "INSERT INTO contacts VALUES (?,?,?,?,?,?,?,?,?)",
            (c["orgId"], c.get("contactName"), c.get("contactTitle"), c.get("corpEmail") or c.get("email"),
             c.get("personalEmail"), int(bool(c.get("emailVerified"))), c.get("whatsapp"), c.get("instagram"), c.get("linkedin"))
        )
    for e in events_out:
        cur.execute(
            "INSERT INTO events VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (e["id"], e.get("eventId"), e["orgId"], e.get("primaryVenueId"), e.get("eventStage"),
             e.get("eventTitle"), e.get("eventDate"), e.get("micePillar"), e.get("miceCategory"),
             e.get("venueFormat"), int(bool(e.get("isFairgroundMegaExpo"))), e.get("venueMatchType"),
             int(e.get("budgetEstimateUsd") or 35000), int(e.get("score") or 50), e.get("status"),
             int(e.get("completeness") or 0), e.get("pastVenue"), e.get("targetVenue"),
             e.get("recurrenceTier"), int(e.get("activeYearsCount") or 0),
             int(bool(e.get("turkeyProven"))), e.get("turkeyProofTier") or "",
             e.get("pastActivityVenue") or "", e.get("pastActivityLocation") or "",
             e.get("pastActivityAddress") or "", e.get("pastActivityDate") or "", e.get("pastActivityTopic") or "",
             e.get("yearlyHistory") or "", e.get("potentialReason") or "")
        )
        for vid in (e.get("targetVenueIds") or []):
            cur.execute("INSERT OR IGNORE INTO event_venues VALUES (?,?,?)", (e["id"], vid, "target"))
        for vid in (e.get("pastVenueIds") or []):
            cur.execute("INSERT OR IGNORE INTO event_venues VALUES (?,?,?)", (e["id"], vid, "past"))
    conn.commit()
    conn.close()
    print(f"BACKEND_DB_EXPORTED db=data/db/ orgs={len(orgs_out)} events={len(events_out)} venues={len(venues_out)} sqlite=data/royalmice.db")
    for stg in ("YAPACAK", "YAPABİLİR", "YAPTI"):
        sub = [r for r in merged if r["eventStage"] == stg]
        hq_ok = sum(1 for r in sub if not is_blank(r.get("hqAddress")) and len(str(r.get("hqAddress", ""))) >= 12)
        pv_ok = sum(1 for r in sub if not is_vague_venue(r.get("pastVenue")))
        tv_ok = sum(1 for r in sub if not is_vague_venue(r.get("targetVenue")))
        sc_ok = sum(1 for r in sub if not is_blank(r.get("estimatedScale")))
        src_ok = sum(1 for r in sub if len(r.get("sources") or []) >= 2)
        print(f"  {stg:10s} (n={len(sub):3d}): hq={hq_ok}/{len(sub)} pastVenue={pv_ok}/{len(sub)} targetVenue={tv_ok}/{len(sub)} scale={sc_ok}/{len(sub)} src2+={src_ok}/{len(sub)}")
    print("integrity: all_geocoded=", all("mapLat" in r and "originLat" in r for r in merged), "all_dict_sources=", all(isinstance(s, dict) and s.get("url") for r in merged for s in (r.get("sources") or [])))

if __name__ == "__main__":
    main()
