/* ==========================================================================
   Royal MICE v6 — Interactive Istanbul & Global Origin Map (Light Cartography)
   ========================================================================== */
window.ROYAL_MAP = (() => {
  let map = null;
  let layerGroup = null;
  let mode = 'istanbul'; // 'istanbul' | 'global'
  let stageFilter = 'ALL';
  let activeClusterKey = null;
  let markerIndex = new Map();

  const stageColor = (stg) => {
    if (stg === 'YAPACAK') return '#047857';
    if (stg === 'YAPABİLİR') return '#1D4ED8';
    return '#475569';
  };

  function ensureMap() {
    const container = document.getElementById('leafletMapCanvas');
    if (!container) return false;
    if (typeof window.L === 'undefined') {
      renderFallbackMap(container);
      return false;
    }
    if (!map) {
      map = window.L.map(container, { zoomControl: true, preferCanvas: true }).setView([41.038, 28.96], 11);
      const osmLight = window.L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap'
      });
      const esriLight = window.L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
        maxZoom: 16,
        attribution: '&copy; Esri'
      });
      osmLight.addTo(map);
      window.L.control.layers({ 'İstanbul Sokak (OSM)': osmLight, 'Sade Gri Atlas (Esri)': esriLight }, null, { position: 'topright' }).addTo(map);
      layerGroup = window.L.layerGroup().addTo(map);
    }
    setTimeout(() => map && map.invalidateSize(), 60);
    return true;
  }

  function renderFallbackMap(container) {
    container.innerHTML = `<div style="padding:28px;text-align:center;color:var(--ink-secondary);background:#F8FAFC;height:100%;display:grid;place-items:center;">
      <div>
        <strong style="display:block;font-size:14px;color:var(--ink);margin-bottom:6px;">Çevrimdışı Küme Görünümü</strong>
        <span>Harita katmanı yüklenemedi; sol listeden İstanbul mekan kümelerini ve kaynak ülkeleri inceleyebilirsiniz.</span>
      </div>
    </div>`;
  }

  function getFilteredMapLeads(allLeads) {
    const queryFiltered = window.ROYAL_QUERY ? window.ROYAL_QUERY.filterAndSort(allLeads) : allLeads;
    return queryFiltered.filter((l) => {
      const stg = window.normalizeStage ? window.normalizeStage(l) : (l.eventStage || 'YAPTI');
      const isMena = window.ROYAL_SETTINGS ? window.ROYAL_SETTINGS.isMenaOrGcc(l) : (l.geoRegion === 'GCC & Gulf' || l.geoRegion === 'MENA & Levant');
      if (stageFilter === 'GCC_MENA' && !isMena) return false;
      if (['YAPACAK', 'YAPABİLİR', 'YAPTI'].includes(stageFilter) && stg !== stageFilter) return false;
      if (activeClusterKey) {
        const key = mode === 'istanbul' ? (l.mapCluster || 'İstanbul') : (l.originHub || l.country);
        if (key !== activeClusterKey) return false;
      }
      return true;
    });
  }

  function renderSidebar(allLeads, filtered) {
    const el = document.getElementById('mapClusterSidebar');
    if (!el) return;
    const base = allLeads.filter((l) => {
      const stg = window.normalizeStage ? window.normalizeStage(l) : (l.eventStage || 'YAPTI');
      const isMena = window.ROYAL_SETTINGS ? window.ROYAL_SETTINGS.isMenaOrGcc(l) : (l.geoRegion === 'GCC & Gulf' || l.geoRegion === 'MENA & Levant');
      if (stageFilter === 'GCC_MENA') return isMena;
      if (['YAPACAK', 'YAPABİLİR', 'YAPTI'].includes(stageFilter)) return stg === stageFilter;
      return true;
    });

    const groups = new Map();
    for (const l of base) {
      const k = mode === 'istanbul' ? (l.mapCluster || 'İstanbul Merkez / Kongre Vadisi') : (l.originHub || l.country || 'Diğer');
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(l);
    }
    const sorted = Array.from(groups.entries()).sort((a, b) => b[1].length - a[1].length);

    el.innerHTML = `
      <div class="map-side-head">
        <strong>${mode === 'istanbul' ? 'Istanbul Clusters' : 'Global Origin Hubs'}</strong>
        <span>${filtered.length} accounts on map</span>
      </div>
      ${activeClusterKey ? `<button class="btn btn-glass btn-sm" id="btnResetMapCluster" style="width:100%;justify-content:center;margin-bottom:8px;">Show All Regions</button>` : ''}
      <div class="map-side-list">
        ${sorted.map(([k, arr]) => {
          const isAct = activeClusterKey === k;
          const willCnt = arr.filter((x) => (window.normalizeStage ? window.normalizeStage(x) : x.eventStage) === 'YAPACAK').length;
          return `<button class="map-cluster-btn ${isAct ? 'active' : ''}" data-key="${window.esc ? window.esc(k) : k}">
            <div>
              <strong>${window.esc ? window.esc(k) : k}</strong>
              <span>${willCnt} confirmed · ${arr.filter((x) => (window.ROYAL_SETTINGS ? window.ROYAL_SETTINGS.isMenaOrGcc(x) : (x.geoRegion === 'GCC & Gulf' || x.geoRegion === 'MENA & Levant'))).length} GCC &amp; MENA</span>
            </div>
            <span class="pill-count">${arr.length}</span>
          </button>`;
        }).join('')}
      </div>
    `;

    el.querySelectorAll('.map-cluster-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = btn.getAttribute('data-key');
        activeClusterKey = activeClusterKey === k ? null : k;
        render(allLeads);
      });
    });
    const rst = document.getElementById('btnResetMapCluster');
    if (rst) rst.addEventListener('click', () => { activeClusterKey = null; render(allLeads); });
  }

  function render(allLeads) {
    const filtered = getFilteredMapLeads(allLeads);
    renderSidebar(allLeads, filtered);
    if (!ensureMap()) return;
    layerGroup.clearLayers();
    markerIndex.clear();

    if (mode === 'istanbul') {
      if (!activeClusterKey) {
        map.setView([41.038, 28.96], 11, { animate: false });
      } else if (filtered.length > 0) {
        const pts = filtered.map((x) => [Number(x.mapLat) || 41.045, Number(x.mapLng) || 28.985]);
        map.fitBounds(window.L.latLngBounds(pts), { maxZoom: 14, padding: [36, 36], animate: false });
      }

      for (const l of filtered) {
        const lat = Number(l.mapLat) || 41.045;
        const lng = Number(l.mapLng) || 28.985;
        const stg = window.normalizeStage ? window.normalizeStage(l) : (l.eventStage || 'YAPTI');
        const fill = stageColor(stg);
        const isArab = window.ROYAL_SETTINGS ? window.ROYAL_SETTINGS.isMenaOrGcc(l) : (l.geoRegion === 'GCC & Gulf' || l.geoRegion === 'MENA & Levant');
        const marker = window.L.circleMarker([lat, lng], {
          radius: isArab ? 7.5 : 6,
          fillColor: fill,
          color: isArab ? '#9A7414' : '#FFFFFF',
          weight: isArab ? 2.2 : 1.5,
          opacity: 1,
          fillOpacity: 0.88
        });

        const esc = window.esc || ((s) => s);
        const waClean = String(l.whatsapp || '').replace(/[^\d]/g, '');
        marker.bindPopup(`
          <div style="min-width:225px;font-family:-apple-system,Inter,sans-serif;font-size:12px;line-height:1.45;">
            <div style="display:flex;gap:5px;margin-bottom:4px;align-items:center;">
              <span style="font-size:10px;font-weight:700;padding:1px 6px;border-radius:99px;background:${fill}18;color:${fill};border:1px solid ${fill}44;">${esc(stg)}</span>
              <span style="font-size:10px;font-weight:700;color:#64748B;">SCORE ${l.score || 0}</span>
            </div>
            <strong style="display:block;font-size:13px;color:#0F172A;margin-bottom:3px;">${esc(l.company)}</strong>
            <div style="color:#475569;font-size:11px;margin-bottom:4px;">${esc(l.targetVenue || l.pastVenue || l.mapCluster || 'İstanbul')}</div>
            ${l.hqAddress ? `<div style="color:#64748B;font-size:10.5px;margin-bottom:6px;">${esc(l.hqAddress.slice(0, 90))}${l.hqAddress.length > 90 ? '…' : ''}</div>` : ''}
            <div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:6px;">
              <button onclick="openDrawer('${esc(l.id)}')" style="border:none;background:#0F172A;color:#fff;padding:4px 9px;border-radius:6px;font-size:11px;font-weight:600;cursor:pointer;">Open Dossier</button>
              ${waClean ? `<a href="https://wa.me/${waClean}" target="_blank" rel="noopener" style="background:#ECFDF5;color:#047857;border:1px solid #A7F3D0;padding:4px 8px;border-radius:6px;font-size:11px;font-weight:600;text-decoration:none;">WhatsApp</a>` : ''}
              ${l.instagram ? `<a href="${esc(l.instagram)}" target="_blank" rel="noopener" style="background:#EFF6FF;color:#1D4ED8;border:1px solid #BFDBFE;padding:4px 8px;border-radius:6px;font-size:11px;font-weight:600;text-decoration:none;">IG</a>` : ''}
            </div>
          </div>
        `);
        marker.addTo(layerGroup);
        markerIndex.set(l.id, marker);
      }

      // Overlay Canonical Hotel Entity Hub pins (VNU-*) using live ROYAL_GRAPH counts
      const vCatalog = Array.isArray(window.ROYAL_VENUES) ? window.ROYAL_VENUES : [];
      const activeCounts = new Map();
      for (const fl of filtered) {
        const vid = fl.primaryVenueId || 'VNU-IST-CTY';
        activeCounts.set(vid, (activeCounts.get(vid) || 0) + 1);
      }
      for (const v of vCatalog) {
        const cnt = activeCounts.get(v.venueId) ?? (v.liveLeadCount ?? v.leadCount ?? 0);
        if (!v.lat || !v.lng || v.venueId === 'VNU-IST-CTY' || cnt === 0) continue;
        const shortTitle = v.name.split(',')[0].replace(/\s*Hotel\s*&?\s*Convention Center/i, '').replace(/\s*Hotel\s*Istanbul/i, '').replace(/\s*The Bosphorus/i, '').slice(0, 22);
        const vPin = window.L.divIcon({
          className: 'vnu-map-pin',
          html: `<div class="vnu-pin-badge ${v.worked ? 'worked' : ''}">${esc(shortTitle)} · ${cnt}</div>`,
          iconSize: [120, 22]
        });
        const vm = window.L.marker([v.lat, v.lng], { icon: vPin, zIndexOffset: 500 });
        vm.bindPopup(`
          <div style="min-width:225px;font-family:-apple-system,Inter,sans-serif;font-size:12px;">
            <span style="font-size:10px;font-weight:700;color:#1D4ED8;">${v.worked ? '★ Worked Hall' : esc(v.corridor)}</span>
            <strong style="display:block;margin:3px 0;font-size:13px;">${esc(v.name)}</strong>
            <div style="color:#475569;font-size:11px;margin-bottom:8px;">${cnt} Matching (${v.arabCount} Arab · ${v.intlCount} Int'l)</div>
            <div style="display:flex;gap:5px;flex-wrap:wrap;">
              <button onclick="window.filterByVenueId && window.filterByVenueId('${esc(v.venueId)}')" style="border:none;background:#047857;color:#fff;padding:5px 9px;border-radius:7px;font-size:11px;font-weight:600;cursor:pointer;">✓ Include</button>
              <button onclick="window.excludeVenueById && window.excludeVenueById('${esc(v.venueId)}')" style="border:none;background:#FEF2F2;color:#B91C1C;border:1px solid #FECACA;padding:5px 9px;border-radius:7px;font-size:11px;font-weight:600;cursor:pointer;">✕ Exclude</button>
            </div>
          </div>
        `);
        vm.addTo(layerGroup);
      }
    } else {
      map.setView([32.0, 34.0], 3, { animate: false });
      const istPoint = [41.0082, 28.9784];
      const byHub = new Map();
      for (const l of filtered) {
        const k = l.originHub || 'Diğer';
        if (!byHub.has(k)) byHub.set(k, { lat: Number(l.originLat) || 41.0, lng: Number(l.originLng) || 28.97, items: [] });
        byHub.get(k).items.push(l);
      }
      // Istanbul Hub Marker
      window.L.circleMarker(istPoint, {
        radius: 10, fillColor: '#9A7414', color: '#0F172A', weight: 2.5, fillOpacity: 0.95
      }).bindPopup('<strong>İstanbul Royal MICE Üssü</strong><br/>Tüm uluslararası ve bölgesel akışların hedef noktası.').addTo(layerGroup);

      const arcPoints = (p1, p2) => {
        const pts = [];
        const midLat = (p1[0] + p2[0]) / 2 + Math.abs(p1[1] - p2[1]) * 0.14;
        const midLng = (p1[1] + p2[1]) / 2;
        for (let i = 0; i <= 14; i++) {
          const t = i / 14;
          const lat = (1 - t) * (1 - t) * p1[0] + 2 * (1 - t) * t * midLat + t * t * p2[0];
          const lng = (1 - t) * (1 - t) * p1[1] + 2 * (1 - t) * t * midLng + t * t * p2[1];
          pts.push([lat, lng]);
        }
        return pts;
      };

      for (const [hub, info] of byHub.entries()) {
        if (hub.includes('Türkiye')) continue;
        // Curved Flight Arc into Istanbul
        const hasMena = info.items.some((x) => (window.ROYAL_SETTINGS ? window.ROYAL_SETTINGS.isMenaOrGcc(x) : (x.geoRegion === 'GCC & Gulf' || x.geoRegion === 'MENA & Levant')));
        window.L.polyline(arcPoints([info.lat, info.lng], istPoint), {
          color: hasMena ? '#9A7414' : '#1D4ED8',
          weight: Math.min(4.5, 1.3 + info.items.length * 0.14),
          opacity: 0.55,
          dashArray: '6, 5'
        }).addTo(layerGroup);

        const bubble = window.L.circleMarker([info.lat, info.lng], {
          radius: Math.min(20, 7 + Math.sqrt(info.items.length) * 2.4),
          fillColor: hasMena ? '#9A7414' : '#1D4ED8',
          color: '#FFFFFF',
          weight: 2,
          fillOpacity: 0.88
        });
        bubble.bindPopup(`
          <div style="font-family:-apple-system,Inter,sans-serif;font-size:12px;">
            <strong style="font-size:13px;">${hub}</strong>
            <div style="margin:4px 0;">Toplam <b>${info.items.length}</b> kurum (${info.items.filter((x) => (window.normalizeStage ? window.normalizeStage(x) : x.eventStage) === 'YAPACAK').length} yaklaşan)</div>
            <div style="font-size:11px;color:#475569;">${info.items.slice(0, 4).map((x) => `• ${x.company}`).join('<br/>')}</div>
          </div>
        `);
        bubble.addTo(layerGroup);
      }
    }
  }

  function bindControls(getLeadsFn) {
    document.querySelectorAll('.map-mode-btn').forEach((b) => {
      b.addEventListener('click', () => {
        document.querySelectorAll('.map-mode-btn').forEach((x) => x.classList.remove('active'));
        b.classList.add('active');
        mode = b.getAttribute('data-map-mode');
        activeClusterKey = null;
        render(getLeadsFn());
      });
    });
    document.querySelectorAll('.map-stage-btn').forEach((b) => {
      b.addEventListener('click', () => {
        document.querySelectorAll('.map-stage-btn').forEach((x) => x.classList.remove('active'));
        b.classList.add('active');
        stageFilter = b.getAttribute('data-map-stage');
        render(getLeadsFn());
      });
    });
  }

  function focusLead(allLeads, lead) {
    if (!lead) return;
    mode = 'istanbul';
    stageFilter = 'ALL';
    activeClusterKey = null;
    document.querySelectorAll('.map-mode-btn').forEach((b) => b.classList.toggle('active', b.getAttribute('data-map-mode') === 'istanbul'));
    document.querySelectorAll('.map-stage-btn').forEach((b) => b.classList.toggle('active', b.getAttribute('data-map-stage') === 'ALL'));
    render(allLeads);
    if (map && lead.mapLat && lead.mapLng) {
      map.setView([Number(lead.mapLat), Number(lead.mapLng)], 14, { animate: false });
      const m = markerIndex.get(lead.id);
      if (m) setTimeout(() => m.openPopup(), 90);
    }
  }

  return { render, bindControls, focusLead };
})();
