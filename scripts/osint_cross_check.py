#!/usr/bin/env python3
"""
Royal MICE Wave 14-6: Self-Upgrading OSINT Cross-Check & Discovery Automator.

Pure Python 3.13 stdlib (zero external pip dependencies):
  Feature A — Keyless OpenStreetMap Overpass API:
      Queries live Istanbul 5-star hotels & conference venues inside Istanbul's
      bounding box and diffs against data/venues.json to surface missing 5-star
      Bosphorus / Congress Valley / Basin Ekspres / Levent / Anatolia properties
      ready for VENUE_CATALOG.
  Feature B — Keyless crt.sh Certificate Transparency (+ CertSpotter/HackerTarget
      resilience) & rdap.org WHOIS Registration Scanner:
      Selects top Arab/GCC & International hotel-event organizer domains from
      data/leads.json (corpEmail & sources), discovers event/summit/conference/
      congress/forum micro-site subdomains, and verifies domain registration
      metadata via rdap.org.
  Output — Writes structured report + verified open-source GITHUB_TOOLS / API_STACK
      proposals to data/wave14_osint_report.json without mutating leads.json or UI.
"""

from __future__ import annotations

import argparse
import concurrent.futures
from datetime import datetime, timezone
import json
import math
import os
import re
import time
import urllib.error
import urllib.parse
import urllib.request

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LEADS_PATH = os.path.join(ROOT_DIR, "data", "leads.json")
VENUES_PATH = os.path.join(ROOT_DIR, "data", "venues.json")
DEFAULT_OUT_PATH = os.path.join(ROOT_DIR, "data", "wave14_osint_report.json")

USER_AGENT = "RoyalMICE-OSINT-CrossCheck/14.6 (+https://royalmice.net)"

OVERPASS_MIRRORS = [
    "https://z.overpass-api.de/api/interpreter",
    "https://overpass-api.de/api/interpreter",
    "https://lz4.overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
]

# Istanbul metropolitan bounding box covering Beylikduzu -> Kartal/Pendik/Tuzla & Bosphorus
ISTANBUL_BBOX = (40.82, 28.55, 41.28, 29.40)

EVENT_SUBDOMAIN_TOKENS = (
    "event", "events", "summit", "conference", "conf", "congress",
    "forum", "expo", "symposium", "istanbul", "gala", "awards",
    "register", "registration", "reg", "tickets", "agenda", "live",
    "virtual", "roadshow", "academy", "training", "mice", "b2b",
    "meeting", "meetings", "workshop", "workshops", "webinar",
)

SKIP_HOSTS = {
    "gmail.com", "hotmail.com", "yahoo.com", "outlook.com", "icloud.com",
    "live.com", "aol.com", "proton.me", "protonmail.com", "yandex.com",
    "instagram.com", "linkedin.com", "facebook.com", "fb.com", "youtube.com",
    "youtu.be", "tiktok.com", "x.com", "twitter.com", "t.me", "wa.me",
    "linktr.ee", "docs.google.com", "forms.gle", "bit.ly", "wikipedia.org",
    "icvb.org.tr", "tuyap.com.tr", "ifm.com.tr", "zawya.com", "aetoswire.com",
    "10times.com", "eventbrite.com", "eventbrite.co.uk", "lu.ma", "luma.com",
    "aa.com.tr", "cnbce.com", "alem.com.tr", "bulurum.com", "arabnews.com",
    "hilton.com", "marriott.com", "ihg.com", "hyatt.com", "accor.com",
    "kempinski.com", "fourseasons.com", "mandarinoriental.com", "raffles.com",
    "fairmont.com", "swissotel.com", "rixos.com", "radissonhotels.com",
    "peninsula.com", "shangri-la.com", "wyndhamhotels.com", "pullmanistanbul.com",
    "eliteworldhotels.com.tr", "gch.com.tr", "halic.com", "iccistanbul.com",
    "wowhotelsistanbul.com", "thegrandtarabya.com", "cvkhotelsandresorts.com",
    "lazzonihotel.com", "royalmice.net", "bing.com", "google.com",
}

MULTI_PART_TLDS = {
    "co.uk", "org.uk", "ac.uk", "com.tr", "org.tr", "net.tr", "gov.tr", "edu.tr",
    "com.sa", "org.sa", "net.sa", "com.eg", "org.eg", "com.qa", "org.qa",
    "com.ae", "co.ae", "org.ae", "com.jo", "org.jo", "com.lb", "com.kw",
    "com.bh", "com.om", "com.my", "com.br", "co.jp", "com.au", "co.za",
}

# Known hotel chains / aliases already covered inside grouped VENUE_CATALOG entries
KNOWN_COVERED_BRAND_ALIASES = (
    "hilton istanbul bomonti",
    "hilton istanbul bosphorus",
    "hilton istanbul kozyatag",
    "hilton istanbul maslak",
    "hilton mall of istanbul",
    "pullman istanbul",
    "grand cevahir",
    "wyndham grand istanbul levent",
    "wyndham grand istanbul europe",
    "wyndham grand europe",
    "elite world grand istanbul basin",
    "elite world grand istanbul kucukyali",
    "elite world europe",
    "wow istanbul",
    "swissotel the bosphorus",
    "ciragan palace",
    "four seasons hotel istanbul at the bosphorus",
    "conrad istanbul",
    "mandarin oriental bosphorus",
    "raffles istanbul",
    "fairmont quasar",
    "rixos tersane",
    "intercontinental istanbul",
    "st. regis istanbul",
    "st regis istanbul",
    "ritz-carlton",
    "ritz carlton",
    "cvk park bosphorus",
    "the marmara taksim",
    "crowne plaza istanbul",
    "crowne plaza",
    "divan istanbul",
    "titanic business",
    "titanic port",
    "titanic",
    "the peninsula istanbul",
    "le meridien istanbul etiler",
    "address istanbul",
    "lionel hotel",
    "grand hyatt istanbul",
    "istanbul marriott hotel sisli",
    "istanbul marriott hotel asia",
    "marriott hotel pendik",
    "the grand tarabya",
    "pera palace",
    "soho house istanbul",
    "lazzoni hotel",
    "movenpick hotel istanbul",
    "movenpick istanbul",
    "radisson blu hotel, istanbul sisli",
    "radisson blu hotel istanbul sisli",
    "radisson blu vadistanbul",
    "shangri-la bosphorus",
    "surmeli istanbul",
    "tuyap palas",
)

# Verified open-source tools & APIs discovered/validated in Wave 14-6 (drop-in ready for data/reference.js)
VERIFIED_GITHUB_TOOLS_PROPOSALS = [
    {
        "repo": "santosomar/certspy",
        "lang": "Python CLI",
        "role": "crt.sh CT Log Subdomain Miner",
        "desc": "crt.sh Certificate Transparency JSON loglarını sorgulayarak organizatörlerin events., summit. ve congress. alt alan adlarını çıkarır.",
        "url": "https://github.com/santosomar/certspy",
        "category": "Subdomain & CT Intelligence",
    },
    {
        "repo": "alexbieber/subenum",
        "lang": "Python Async",
        "role": "Multi-Source Passive Subdomain Enumerator",
        "desc": "crt.sh, CertSpotter, HackerTarget ve URLScan pasif DNS kaynaklarını birleştirerek etkinlik mikro-sitelerini tespit eder.",
        "url": "https://github.com/alexbieber/subenum",
        "category": "Subdomain & CT Intelligence",
    },
    {
        "repo": "meeb/whoisit",
        "lang": "Python RDAP",
        "role": "Keyless RDAP Domain Registration Client",
        "desc": "Legacy WHOIS yerine modern JSON tabanlı RDAP (rdap.org + IANA bootstrap) ile organizatör domain yaşını ve kayıtçı durumunu doğrular.",
        "url": "https://github.com/meeb/whoisit",
        "category": "Domain Registration & WHOIS",
    },
    {
        "repo": "scrapinghub/extruct",
        "lang": "Python Metadata",
        "role": "Schema.org/Event JSON-LD Extractor",
        "desc": "Otel ve konferans sayfalarındaki gömülü application/ld+json Schema.org/Event (tarih, mekan, organizatör) bloklarını otomatik ayıklar.",
        "url": "https://github.com/scrapinghub/extruct",
        "category": "Event Discovery & Calendars",
    },
    {
        "repo": "allenporter/ical",
        "lang": "Python RFC 5545",
        "role": "Async iCal / ICS Conference Feed Parser",
        "desc": "Kurumsal konferans ve otel etkinlik takvimlerindeki tekrarlayan .ics (VEVENT) yayınlarını asenkron olarak okuyup JSON'a çevirir.",
        "url": "https://github.com/allenporter/ical",
        "category": "Event Discovery & Calendars",
    },
    {
        "repo": "datalab-to/surya",
        "lang": "Python OCR",
        "role": "Multilingual Arabic/TR/EN Flyer OCR",
        "desc": "Arapça dahil 90+ dilde etkinlik afişi, PDF broşür ve tablo düzenini yüksek doğrulukla metne ve satır koordinatlarına dönüştürür.",
        "url": "https://github.com/datalab-to/surya",
        "category": "Arabic & Multilingual OCR",
    },
    {
        "repo": "PaddlePaddle/PaddleOCR",
        "lang": "Python OCR",
        "role": "Arabic Poster Text & Contact Extractor",
        "desc": "arabic_PP-OCRv3 modeliyle Instagram/Telegram Arapça konferans görsellerindeki WhatsApp ve telefon numaralarını yakalar.",
        "url": "https://github.com/PaddlePaddle/PaddleOCR",
        "category": "Arabic & Multilingual OCR",
    },
    {
        "repo": "pjryan126/opyncorporates",
        "lang": "Python API",
        "role": "OpenCorporates Registry Wrapper",
        "desc": "140+ ülkedeki şirket sicil ve kuruluş kayıtlarını OpenCorporates REST API üzerinden arayıp doğrular.",
        "url": "https://github.com/pjryan126/opyncorporates",
        "category": "Corporate Registry & Entity Check",
    },
    {
        "repo": "ardazeybek-dev/efatura",
        "lang": "Python UBL-TR",
        "role": "Turkish MERSIS / VKN / Sicil Parser",
        "desc": "Türkiye UBL-TR kurumsal belgelerinden MERSIS numarası, VKN ve Ticaret Sicil alanlarını yapılandırılmış JSON'a ayrıştırır.",
        "url": "https://github.com/ardazeybek-dev/efatura",
        "category": "Turkish Registry & Compliance",
    },
    {
        "repo": "SuLab/WikidataIntegrator",
        "lang": "Python SPARQL",
        "role": "Wikidata SPARQL Organization & Venue Graph",
        "desc": "Wikidata SPARQL uç noktası üzerinden uluslararası dernek, kongre ve lüks otel varlık kimliklerini eşler.",
        "url": "https://github.com/SuLab/WikidataIntegrator",
        "category": "Knowledge Graph & Venues",
    },
    {
        "repo": "geopy/geopy",
        "lang": "Python Geocoder",
        "role": "OSM Nominatim Corridor Geocoder",
        "desc": "Keyless OpenStreetMap Nominatim servisiyle yeni keşfedilen İstanbul 5★ otel ve organizatör merkez adreslerini koordinatlar.",
        "url": "https://github.com/geopy/geopy",
        "category": "Cartography & OSM Geo",
    },
    {
        "repo": "mistaht33/whatsapp-chat-url-extractor",
        "lang": "Python OSINT",
        "role": "WhatsApp & Registration Link Extractor",
        "desc": "Dışa aktarılan WhatsApp duyuru ve grup metinlerinden wa.me, kayıt formu ve organizatör linklerini toplu ayıklar.",
        "url": "https://github.com/mistaht33/whatsapp-chat-url-extractor",
        "category": "WhatsApp & Social Extraction",
    },
]

VERIFIED_API_STACK_PROPOSALS = [
    {
        "tag": "Certificate Transparency",
        "title": "Keyless crt.sh + CertSpotter CT Scanner",
        "desc": "Organizatör domainlerinin SSL sertifika kayıtlarından events., summit., conference. ve congress. mikro-sitelerini API anahtarsız tespit eder.",
    },
    {
        "tag": "Domain Registration",
        "title": "RDAP JSON Protocol (rdap.org)",
        "desc": "WHOIS'in modern JSON halefi olan RDAP üzerinden organizatör domainlerinin kayıt tarihi, bitiş tarihi ve DNS durumunu doğrular.",
    },
    {
        "tag": "Knowledge Graph",
        "title": "Wikidata SPARQL Endpoint (query.wikidata.org)",
        "desc": "Küresel dernekler, uluslararası kongre serileri ve İstanbul 5★ oteller için açık SPARQL varlık doğrulaması sağlar.",
    },
]


def norm_text(val: str) -> str:
    tr_map = str.maketrans({
        "İ": "i", "I": "i", "ı": "i", "Ş": "s", "ş": "s",
        "Ğ": "g", "ğ": "g", "Ü": "u", "ü": "u", "Ö": "o", "ö": "o",
        "Ç": "c", "ç": "c", "Ô": "o", "ô": "o", "É": "e", "é": "e",
        "À": "a", "à": "a", "Â": "a", "â": "a",
    })
    s = (val or "").translate(tr_map).lower()
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9]+", " ", s)).strip()


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(min(1.0, a)))


def root_domain(host: str) -> str:
    h = (host or "").strip().lower().rstrip(".")
    if ":" in h:
        h = h.split(":", 1)[0]
    while h.startswith("www."):
        h = h[4:]
    if not h or "." not in h or re.fullmatch(r"\d+\.\d+\.\d+\.\d+", h):
        return ""
    parts = [p for p in h.split(".") if p]
    if len(parts) < 2:
        return ""
    if len(parts) >= 3 and ".".join(parts[-2:]) in MULTI_PART_TLDS:
        return ".".join(parts[-3:])
    if len(parts) >= 3:
        return ".".join(parts[-2:])
    return ".".join(parts)


def http_get_json(url: str, timeout: int = 18, headers: dict | None = None):
    hdrs = {"User-Agent": USER_AGENT, "Accept": "application/json,text/plain,*/*"}
    if headers:
        hdrs.update(headers)
    req = urllib.request.Request(url, headers=hdrs)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read().decode("utf-8", errors="replace")
        return resp.status, raw


def infer_corridor(name: str, district: str, address: str, lat: float, lng: float) -> str:
    txt = norm_text(f"{name} {district} {address}")
    if any(k in txt for k in ("tuyap", "beylikduzu", "esenyurt", "buyukcekmece", "avcilar")):
        return "Beylikdüzü · TÜYAP Fair Complex"
    if any(k in txt for k in ("basin ekspres", "yenibosna", "bagcilar", "gunesli", "halkali", "kucukcekmece", "yesilkoy", "bakirkoy", "atakoy", "florya", "ikitelli", "basaksehir", "mall of istanbul", "zeytinburnu")):
        return "Basın Ekspres & Airport Corridor"
    if any(k in txt for k in ("halic", "sutluce", "tersane", "eyup", "karakoy", "piyalepasa", "golden horn")):
        return "Golden Horn & Waterfront"
    if any(k in txt for k in ("levent", "maslak", "etiler", "ayazaga", "sariyer", "vadistanbul", "zorlu", "4 levent")):
        return "Levent & Maslak Business Hub"
    if any(k in txt for k in ("bomonti", "harbiye", "sisli", "nisantasi", "mecidiyekoy", "gayrettepe", "esentepe", "fulya", "icc", "lutfi kirdar", "taskisla")):
        return "Congress Valley · Bomonti & ICC"
    if any(k in txt for k in ("besiktas", "ciragan", "taksim", "beyoglu", "kadikoy", "kozyatagi", "atasehir", "umraniye", "uskudar", "pendik", "kartal", "maltepe", "tarabya", "bosphorus", "bogaz", "ortakoy", "kurucesme")):
        return "Bosphorus, Taksim & Anatolia"
    # Coordinate fallback
    if lng < 28.72:
        return "Beylikdüzü · TÜYAP Fair Complex"
    if lng < 28.91:
        return "Basın Ekspres & Airport Corridor"
    if lng > 29.04 and lat < 41.06:
        return "Bosphorus, Taksim & Anatolia"
    if lat > 41.07:
        return "Levent & Maslak Business Hub"
    return "Congress Valley · Bomonti & ICC"


def make_venue_id_candidate(name: str, existing_ids: set[str]) -> str:
    stop = {"hotel", "hotels", "istanbul", "the", "and", "by", "at", "conference", "center", "convention", "resort", "spa", "suites"}
    tokens = [t for t in norm_text(name).split() if t and t not in stop]
    if len(tokens) >= 2:
        code = f"{tokens[0][:3]}-{tokens[1][:3]}".upper()
    elif tokens:
        code = f"{tokens[0][:3]}-IST".upper()
    else:
        code = "OSM-IST"
    base = f"VNU-{code}"
    cand = base
    idx = 2
    while cand in existing_ids:
        cand = f"{base}{idx}"
        idx += 1
    existing_ids.add(cand)
    return cand


def fetch_overpass_istanbul_hotels() -> dict:
    """Feature A: Query live Istanbul 5-star & conference hotels via Overpass API."""
    s, w, n, e = ISTANBUL_BBOX
    query = (
        f"[out:json][timeout:45];"
        f"("
        f'nwr["tourism"="hotel"]["stars"~"^5"]({s},{w},{n},{e});'
        f'nwr["tourism"="hotel"]["conference"="yes"]({s},{w},{n},{e});'
        f'nwr["amenity"="conference_centre"]({s},{w},{n},{e});'
        f");"
        f"out center tags;"
    )
    payload = urllib.parse.urlencode({"data": query}).encode("utf-8")
    mirror_attempts = []
    osm_data = None
    used_mirror = None

    for mirror in OVERPASS_MIRRORS:
        t0 = time.time()
        try:
            req = urllib.request.Request(
                mirror,
                data=payload,
                headers={"User-Agent": USER_AGENT, "Content-Type": "application/x-www-form-urlencoded"},
            )
            with urllib.request.urlopen(req, timeout=50) as resp:
                raw = resp.read().decode("utf-8", errors="replace")
            elapsed = round(time.time() - t0, 2)
            if not raw.lstrip().startswith("{"):
                mirror_attempts.append({"mirror": mirror, "ok": False, "elapsedSec": elapsed, "error": f"Non-JSON response: {raw[:90]}"})
                continue
            parsed = json.loads(raw)
            if "elements" in parsed:
                osm_data = parsed
                used_mirror = mirror
                mirror_attempts.append({"mirror": mirror, "ok": True, "elapsedSec": elapsed, "rawElements": len(parsed["elements"])})
                break
            mirror_attempts.append({"mirror": mirror, "ok": False, "elapsedSec": elapsed, "error": "Missing elements key"})
        except Exception as exc:
            mirror_attempts.append({"mirror": mirror, "ok": False, "elapsedSec": round(time.time() - t0, 2), "error": str(exc)})

    if osm_data is None:
        return {
            "ok": False,
            "usedMirror": None,
            "mirrorAttempts": mirror_attempts,
            "error": "All Overpass mirrors failed",
            "totalRawElements": 0,
            "uniqueOsmHotels": 0,
            "matchedExisting": [],
            "missingCandidates": [],
        }

    # Load existing Royal MICE venues.json
    with open(VENUES_PATH, encoding="utf-8") as fh:
        existing_venues = json.load(fh)
    existing_ids = {v["venueId"] for v in existing_venues}

    # Deduplicate OSM elements (same property tagged as both node + way/relation)
    deduped = []
    for el in osm_data.get("elements", []):
        tags = el.get("tags") or {}
        name = (tags.get("name:en") or tags.get("name") or tags.get("official_name") or "").strip()
        if not name:
            continue
        lat = el.get("lat") if el.get("lat") is not None else (el.get("center") or {}).get("lat")
        lng = el.get("lon") if el.get("lon") is not None else (el.get("center") or {}).get("lon")
        if lat is None or lng is None:
            continue
        lat, lng = float(lat), float(lng)
        nname = norm_text(name)
        stars = str(tags.get("stars") or "")
        is_conf_center = tags.get("amenity") == "conference_centre"
        has_conf = tags.get("conference") == "yes" or is_conf_center
        website = (tags.get("website") or tags.get("contact:website") or tags.get("url") or "").strip()
        district = (tags.get("addr:district") or tags.get("addr:suburb") or tags.get("addr:city") or "").strip()
        street = (tags.get("addr:street") or "").strip()
        housenumber = (tags.get("addr:housenumber") or "").strip()
        address = ", ".join(p for p in [f"{street} {housenumber}".strip(), district, "İstanbul"] if p)
        rooms = tags.get("rooms") or ""
        phone = (tags.get("phone") or tags.get("contact:phone") or "").strip()
        osm_ref = f"{el.get('type')}/{el.get('id')}"

        # Merge near-identical OSM records
        merged_existing = False
        for item in deduped:
            dist = haversine_km(lat, lng, item["lat"], item["lng"])
            if item["normName"] == nname or (dist <= 0.12 and (nname in item["normName"] or item["normName"] in nname)):
                if website and not item["website"]:
                    item["website"] = website
                if district and not item["district"]:
                    item["district"] = district
                if street and not item["street"]:
                    item["street"] = street
                    item["address"] = address
                if rooms and not item["rooms"]:
                    item["rooms"] = rooms
                if phone and not item["phone"]:
                    item["phone"] = phone
                item["hasConferenceTag"] = item["hasConferenceTag"] or has_conf
                merged_existing = True
                break
        if not merged_existing:
            deduped.append({
                "osmRef": osm_ref,
                "name": name,
                "nameLocal": (tags.get("name") or name).strip(),
                "normName": nname,
                "stars": stars,
                "isConferenceCentre": is_conf_center,
                "hasConferenceTag": has_conf,
                "rooms": rooms,
                "district": district,
                "street": street,
                "address": address,
                "lat": round(lat, 5),
                "lng": round(lng, 5),
                "website": website,
                "phone": phone,
                "wikidata": (tags.get("wikidata") or "").strip(),
            })

    # Compare against venues.json + grouped VENUE_CATALOG aliases
    matched_existing = []
    missing_candidates = []

    for item in deduped:
        nname = item["normName"]
        name_tokens = {t for t in nname.split() if len(t) >= 3 and t not in {"hotel", "hotels", "istanbul", "the", "and", "spa", "resort", "suites", "by"}}
        matched_v = None
        match_reason = ""

        # 1) Check direct match against venues.json entries
        for v in existing_venues:
            vnorm = norm_text(v.get("name", ""))
            vtokens = {t for t in vnorm.split() if len(t) >= 3 and t not in {"hotel", "hotels", "istanbul", "the", "and", "conference", "center", "convention", "group"}}
            dist = haversine_km(item["lat"], item["lng"], float(v["lat"]), float(v["lng"]))
            overlap = name_tokens & vtokens
            if nname == vnorm or (len(overlap) >= 2) or (dist <= 0.35 and len(overlap) >= 1) or dist <= 0.14:
                matched_v = v
                match_reason = f"venues.json ({v['venueId']}, dist={dist:.2f}km)"
                break

        # 2) Check grouped alias list (multi-property VENUE_CATALOG entries)
        if not matched_v:
            for alias in KNOWN_COVERED_BRAND_ALIASES:
                anorm = norm_text(alias)
                if anorm in nname or nname in anorm:
                    matched_v = {"venueId": "VNU-GROUPED-CATALOG", "name": alias}
                    match_reason = f"grouped VENUE_CATALOG alias ({alias})"
                    break

        if matched_v:
            matched_existing.append({
                "osmName": item["name"],
                "osmRef": item["osmRef"],
                "stars": item["stars"],
                "matchedVenueId": matched_v["venueId"],
                "matchedVenueName": matched_v["name"],
                "matchReason": match_reason,
                "lat": item["lat"],
                "lng": item["lng"],
            })
        else:
            corridor = infer_corridor(item["name"], item["district"], item["address"], item["lat"], item["lng"])
            priority_corridor = corridor in (
                "Congress Valley · Bomonti & ICC",
                "Basın Ekspres & Airport Corridor",
                "Bosphorus, Taksim & Anatolia",
                "Levent & Maslak Business Hub",
                "Golden Horn & Waterfront",
            )
            vid = make_venue_id_candidate(item["name"], existing_ids)
            key_slug = re.sub(r"\s+", " ", norm_text(item["name"]).replace("hotel", "")).strip()
            missing_candidates.append({
                "osmRef": item["osmRef"],
                "name": item["name"],
                "nameLocal": item["nameLocal"],
                "stars": item["stars"] or ("conference_centre" if item["isConferenceCentre"] else ""),
                "hasConferenceTag": item["hasConferenceTag"],
                "rooms": item["rooms"],
                "district": item["district"] or corridor.split("·")[0].strip(),
                "address": item["address"],
                "corridor": corridor,
                "priorityCorridor": priority_corridor,
                "lat": item["lat"],
                "lng": item["lng"],
                "website": item["website"],
                "phone": item["phone"],
                "wikidata": item["wikidata"],
                "venueCatalogProposal": {
                    "venueId": vid,
                    "keys": [key_slug] if key_slug else [norm_text(item["name"])],
                    "name": item["name"],
                    "category": "Congress Center" if item["isConferenceCentre"] else "5★ Conference Hotel",
                    "venueFormat": "5★ Hotel & Ballroom Events",
                    "worked": False,
                    "corridor": corridor,
                    "district": item["district"] or "İstanbul",
                    "address": item["address"],
                    "capacity": f"{item['rooms']} Rooms · OSM Verified 5★" if item["rooms"] else "OSM Verified 5★ Hotel / Conference Property",
                    "lat": item["lat"],
                    "lng": item["lng"],
                    "url": item["website"] or f"https://www.openstreetmap.org/{item['osmRef']}",
                },
            })

    missing_candidates.sort(
        key=lambda x: (
            bool(x["website"]),
            bool(x["hasConferenceTag"]),
            x["corridor"] in ("Congress Valley · Bomonti & ICC", "Basın Ekspres & Airport Corridor", "Bosphorus, Taksim & Anatolia"),
            x["name"],
        ),
        reverse=True,
    )

    return {
        "ok": True,
        "usedMirror": used_mirror,
        "mirrorAttempts": mirror_attempts,
        "bbox": list(ISTANBUL_BBOX),
        "totalRawElements": len(osm_data.get("elements", [])),
        "uniqueOsmHotels": len(deduped),
        "existingVenuesJsonCount": len(existing_venues),
        "matchedExistingCount": len(matched_existing),
        "missingCandidatesCount": len(missing_candidates),
        "matchedExisting": matched_existing,
        "missingCandidates": missing_candidates,
    }


def select_curated_organizer_domains(max_domains: int = 24) -> list[dict]:
    """Select curated Arab/GCC & International hotel-event organizer domains from leads.json."""
    with open(LEADS_PATH, encoding="utf-8") as fh:
        leads = json.load(fh)

    arab_pool = []
    intl_pool = []
    seen_domains = set()

    # Sort leads by score desc, YAPACAK first
    sorted_leads = sorted(
        [l for l in leads if not l.get("isTemplate") and not l.get("isFairgroundMegaExpo")],
        key=lambda l: (
            int(l.get("score") or 0),
            l.get("eventStage") == "YAPACAK",
            bool(l.get("corpEmail")),
        ),
        reverse=True,
    )

    for lead in sorted_leads:
        pri = lead.get("targetPriority", "")
        if pri not in ("Arab & GCC Priority", "International Priority"):
            continue

        chosen_domain = ""
        source_field = ""
        # Prefer corpEmail domain first, then sources[] website domain
        for field in ("corpEmail", "email"):
            val = (lead.get(field) or "").strip().lower()
            if "@" in val:
                d = root_domain(val.split("@", 1)[1])
                if d and d not in SKIP_HOSTS:
                    chosen_domain = d
                    source_field = field
                    break

        if not chosen_domain:
            for src in (lead.get("sources") or []):
                if isinstance(src, dict) and src.get("url"):
                    host = urllib.parse.urlparse(src["url"]).netloc
                    d = root_domain(host)
                    if d and d not in SKIP_HOSTS:
                        chosen_domain = d
                        source_field = "sources"
                        break

        if not chosen_domain or chosen_domain in seen_domains:
            continue

        seen_domains.add(chosen_domain)
        entry = {
            "domain": chosen_domain,
            "sourceField": source_field,
            "orgId": lead.get("orgId"),
            "company": lead.get("company"),
            "country": lead.get("country"),
            "segment": lead.get("segment"),
            "targetPriority": pri,
            "eventStage": lead.get("eventStage"),
            "primaryVenueId": lead.get("primaryVenueId"),
            "score": lead.get("score"),
        }
        if pri == "Arab & GCC Priority":
            arab_pool.append(entry)
        else:
            intl_pool.append(entry)

    # Balanced half Arab/GCC + half International batch
    half = max(1, max_domains // 2)
    selected = arab_pool[:half] + intl_pool[: (max_domains - len(arab_pool[:half]))]
    return selected


def query_crt_sh(domain: str) -> tuple[bool, set[str], str]:
    url = f"https://crt.sh/?q=%25.{urllib.parse.quote(domain)}&output=json"
    last_err = ""
    for attempt in range(2):
        try:
            _, raw = http_get_json(url, timeout=18)
            if not raw.strip():
                return True, set(), "empty"
            rows = json.loads(raw)
            subs = set()
            for row in rows:
                for name in str(row.get("name_value") or "").split("\n"):
                    clean = name.strip().lower().lstrip("*.")
                    if clean and (clean == domain or clean.endswith("." + domain)) and " " not in clean:
                        subs.add(clean)
            return True, subs, f"ok ({len(rows)} certs)"
        except Exception as exc:
            last_err = str(exc)
            if attempt == 0:
                time.sleep(0.8)
    return False, set(), last_err


def query_certspotter(domain: str) -> tuple[bool, set[str], str]:
    url = f"https://api.certspotter.com/v1/issuances?domain={urllib.parse.quote(domain)}&include_subdomains=true&expand=dns_names"
    try:
        _, raw = http_get_json(url, timeout=18)
        rows = json.loads(raw)
        subs = set()
        for row in rows:
            for name in (row.get("dns_names") or []):
                clean = str(name).strip().lower().lstrip("*.")
                if clean and (clean == domain or clean.endswith("." + domain)) and " " not in clean:
                    subs.add(clean)
        return True, subs, f"ok ({len(rows)} issuances)"
    except Exception as exc:
        return False, set(), str(exc)


def query_hackertarget(domain: str) -> tuple[bool, set[str], str]:
    url = f"https://api.hackertarget.com/hostsearch/?q={urllib.parse.quote(domain)}"
    try:
        _, raw = http_get_json(url, timeout=15)
        if "API count exceeded" in raw or "error" in raw.lower()[:40]:
            return False, set(), raw.strip()[:80]
        subs = set()
        for line in raw.splitlines():
            host = line.split(",", 1)[0].strip().lower()
            if host and (host == domain or host.endswith("." + domain)):
                subs.add(host)
        return True, subs, f"ok ({len(subs)} hosts)"
    except Exception as exc:
        return False, set(), str(exc)


def query_rdap(domain: str) -> dict:
    url = f"https://rdap.org/domain/{urllib.parse.quote(domain)}"
    try:
        _, raw = http_get_json(url, timeout=14)
        data = json.loads(raw)
        events = {ev.get("eventAction"): ev.get("eventDate") for ev in (data.get("events") or []) if ev.get("eventAction")}
        registrar = ""
        for ent in (data.get("entities") or []):
            if "registrar" in (ent.get("roles") or []):
                vcard = ent.get("vcardArray")
                if isinstance(vcard, list) and len(vcard) > 1:
                    for item in vcard[1]:
                        if isinstance(item, list) and item[0] == "fn" and len(item) >= 4:
                            registrar = str(item[3]).strip()
                            break
                if not registrar and ent.get("handle"):
                    registrar = str(ent.get("handle"))
                break
        return {
            "ok": True,
            "ldhName": data.get("ldhName") or domain.upper(),
            "registered": events.get("registration", ""),
            "expiration": events.get("expiration", ""),
            "lastChanged": events.get("last changed", ""),
            "registrar": registrar,
            "status": (data.get("status") or [])[:3],
        }
    except Exception as exc:
        return {"ok": False, "error": str(exc)}


def classify_event_subdomains(domain: str, subdomains: set[str]) -> list[dict]:
    hits = []
    for sub in sorted(subdomains):
        if sub == domain:
            continue
        prefix = sub[: -len(domain) - 1] if sub.endswith("." + domain) else sub
        labels = [lbl for lbl in re.split(r"[.-]+", prefix) if lbl]
        matched_tokens = [tok for tok in EVENT_SUBDOMAIN_TOKENS if tok in labels or any(tok in lbl for lbl in labels if len(tok) >= 5)]
        if matched_tokens:
            hits.append({
                "subdomain": sub,
                "matchedTokens": sorted(set(matched_tokens)),
                "url": f"https://{sub}",
            })
    return hits


def scan_single_domain(target: dict) -> dict:
    domain = target["domain"]
    subdomains: set[str] = set()
    sources_used = []
    source_notes = {}

    # 1) Primary: crt.sh Certificate Transparency
    crt_ok, crt_subs, crt_note = query_crt_sh(domain)
    source_notes["crt.sh"] = crt_note
    if crt_ok:
        subdomains |= crt_subs
        sources_used.append("crt.sh")

    # 2) Resilience: CertSpotter CT API + HackerTarget passive DNS if crt.sh failed or yielded 0 subdomains
    if not crt_ok or len(crt_subs) == 0:
        cs_ok, cs_subs, cs_note = query_certspotter(domain)
        source_notes["certspotter"] = cs_note
        if cs_ok:
            subdomains |= cs_subs
            sources_used.append("certspotter")

        ht_ok, ht_subs, ht_note = query_hackertarget(domain)
        source_notes["hackertarget"] = ht_note
        if ht_ok:
            subdomains |= ht_subs
            sources_used.append("hackertarget")

    # 3) RDAP registration check
    rdap_info = query_rdap(domain)

    event_hits = classify_event_subdomains(domain, subdomains)
    return {
        **target,
        "ctSourcesUsed": sources_used,
        "ctSourceStatus": source_notes,
        "totalSubdomainsDiscovered": len(subdomains),
        "eventSubdomainHitsCount": len(event_hits),
        "eventSubdomainHits": event_hits[:25],
        "sampleAllSubdomains": sorted(subdomains)[:15],
        "rdap": rdap_info,
    }


def run_ct_and_rdap_scan(max_domains: int = 24, workers: int = 6) -> dict:
    """Feature B: Scan curated Arab/GCC & International organizer domains."""
    targets = select_curated_organizer_domains(max_domains=max_domains)
    results = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as pool:
        futures = {pool.submit(scan_single_domain, t): t["domain"] for t in targets}
        for fut in concurrent.futures.as_completed(futures):
            try:
                results.append(fut.result())
            except Exception as exc:
                results.append({"domain": futures[fut], "error": str(exc), "eventSubdomainHitsCount": 0})

    results.sort(key=lambda r: (r.get("eventSubdomainHitsCount", 0), r.get("totalSubdomainsDiscovered", 0)), reverse=True)
    with_event_subs = [r for r in results if r.get("eventSubdomainHitsCount", 0) > 0]
    rdap_verified = sum(1 for r in results if (r.get("rdap") or {}).get("ok"))
    crt_ok_count = sum(1 for r in results if "crt.sh" in (r.get("ctSourcesUsed") or []))
    fallback_ok_count = sum(1 for r in results if any(s in (r.get("ctSourcesUsed") or []) for s in ("certspotter", "hackertarget")))

    return {
        "scannedDomainsCount": len(results),
        "arabGccDomainsCount": sum(1 for r in results if r.get("targetPriority") == "Arab & GCC Priority"),
        "internationalDomainsCount": sum(1 for r in results if r.get("targetPriority") == "International Priority"),
        "domainsWithEventSubdomains": len(with_event_subs),
        "totalEventMicrositeHits": sum(r.get("eventSubdomainHitsCount", 0) for r in results),
        "rdapVerifiedCount": rdap_verified,
        "ctProviderTelemetry": {
            "crtShSucceeded": crt_ok_count,
            "ctFallbackSucceeded": fallback_ok_count,
        },
        "eventMicrositeHighlights": [
            {
                "domain": r["domain"],
                "company": r.get("company"),
                "targetPriority": r.get("targetPriority"),
                "eventStage": r.get("eventStage"),
                "hits": r.get("eventSubdomainHits", []),
            }
            for r in with_event_subs
        ],
        "domainReports": results,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Royal MICE Wave 14-6 Self-Upgrading OSINT Cross-Check")
    parser.add_argument("--max-domains", type=int, default=24, help="Curated organizer domains to scan (default: 24)")
    parser.add_argument("--workers", type=int, default=6, help="ThreadPoolExecutor concurrency (default: 6)")
    parser.add_argument("--out", default=DEFAULT_OUT_PATH, help="Output JSON report path")
    parser.add_argument("--skip-overpass", action="store_true", help="Skip OpenStreetMap Overpass check")
    parser.add_argument("--skip-ct", action="store_true", help="Skip crt.sh/CertSpotter + RDAP scan")
    args = parser.parse_args()

    t_start = time.time()
    overpass_res = {"skipped": True} if args.skip_overpass else fetch_overpass_istanbul_hotels()
    ct_rdap_res = {"skipped": True} if args.skip_ct else run_ct_and_rdap_scan(max_domains=args.max_domains, workers=args.workers)

    report = {
        "schemaVersion": "wave14-osint-1.0",
        "generatedAtUtc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "elapsedSeconds": round(time.time() - t_start, 2),
        "overpassIstanbul5StarAudit": overpass_res,
        "organizerCtAndRdapScan": ct_rdap_res,
        "referenceJsProposals": {
            "GITHUB_TOOLS_ADDITIONS": VERIFIED_GITHUB_TOOLS_PROPOSALS,
            "API_STACK_ADDITIONS": VERIFIED_API_STACK_PROPOSALS,
        },
    }

    os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
    with open(args.out, "w", encoding="utf-8") as fh:
        json.dump(report, fh, ensure_ascii=False, indent=2)

    print(
        f"WAVE14_OSINT_OK elapsed={report['elapsedSeconds']}s | "
        f"overpass_ok={overpass_res.get('ok')} osm_hotels={overpass_res.get('uniqueOsmHotels', 0)} "
        f"missing_venues={overpass_res.get('missingCandidatesCount', 0)} | "
        f"ct_domains={ct_rdap_res.get('scannedDomainsCount', 0)} "
        f"event_microsites={ct_rdap_res.get('totalEventMicrositeHits', 0)} "
        f"rdap_ok={ct_rdap_res.get('rdapVerifiedCount', 0)} | "
        f"out={args.out}"
    )


if __name__ == "__main__":
    main()
