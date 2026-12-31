/* 서수원 ↔ 인천공항 T1 · 실제 지도 (MapLibre 3D + OpenFreeMap / Kakao Map 2D) */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var stage, map3dEl, map3dPane, kakaoPane;

  var map = null;
  var mapData = null;
  var mapReady = false;
  var mapErrors = [];
  var fallbackSwitched = false;
  var fallbackTimer = null;
  var layersAdded = false;
  var activePreset = 'all';
  var currentPitchMode = '3d';
  var activePopup = null;
  var poiMarkers = [];

  var primaryCoords = [];
  var cumDist = [];
  var totalDist = 0;

  var vehCar = null, vehBus = null, carTagEl = null, busTagEl = null;
  var lastClockTxt = '', lastStatusTxt = '', lastCarTag = '', lastBusTag = '';

  var reducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  var anim = {
    playing: false,
    wasPlaying: false,
    speed: 1,
    t: 0,
    lastTs: 0,
    lastLineUpdate: 0,
    startClockMin: 7 * 60 + 30,
    totalMin: 95,
    carDriveEnd: 69,
    busWaitEnd: 15,
    busDriveEnd: 80
  };

  /* ── small helpers ─────────────────────────────────── */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function fetchWithTimeout(url, ms) {
    return new Promise(function (resolve, reject) {
      var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
      var timer = setTimeout(function () {
        if (ctrl) { try { ctrl.abort(); } catch (e) {} }
        reject(new Error('timeout'));
      }, ms);
      fetch(url, { signal: ctrl ? ctrl.signal : undefined, cache: 'force-cache' }).then(function (res) {
        clearTimeout(timer); resolve(res);
      }).catch(function (err) { clearTimeout(timer); reject(err); });
    });
  }
  function hav(a, b) {
    var R = 6371000, lng1 = a[0], lat1 = a[1], lng2 = b[0], lat2 = b[1];
    var p1 = lat1 * Math.PI / 180, p2 = lat2 * Math.PI / 180;
    var dp = p2 - p1, dl = (lng2 - lng1) * Math.PI / 180;
    var x = Math.sin(dp / 2) * Math.sin(dp / 2) + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
    return 2 * R * Math.asin(Math.sqrt(x));
  }
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }

  /* ── routes.json load & geometry index ─────────────── */
  function loadData() {
    return fetchWithTimeout('data/routes.json', 15000).then(function (res) {
      if (!res.ok) throw new Error('routes.json HTTP ' + res.status);
      return res.json();
    }).then(function (d) {
      mapData = d;
      primaryCoords = d.routes[0].geometry.coordinates;
      cumDist = [0];
      for (var i = 1; i < primaryCoords.length; i++) {
        cumDist.push(cumDist[i - 1] + hav(primaryCoords[i - 1], primaryCoords[i]));
      }
      totalDist = cumDist[cumDist.length - 1];
      stage.dataset.pois = String(d.pois.length);
      return d;
    });
  }

  function pointAtDistance(d) {
    d = clamp(d, 0, totalDist);
    var lo = 0, hi = cumDist.length - 1;
    while (hi - lo > 1) {
      var mid = (lo + hi) >> 1;
      if (cumDist[mid] <= d) lo = mid; else hi = mid;
    }
    var seg = (cumDist[hi] - cumDist[lo]) || 1;
    var f = (d - cumDist[lo]) / seg;
    return [
      primaryCoords[lo][0] + (primaryCoords[hi][0] - primaryCoords[lo][0]) * f,
      primaryCoords[lo][1] + (primaryCoords[hi][1] - primaryCoords[lo][1]) * f
    ];
  }

  function sliceCoords(frac) {
    if (!primaryCoords.length) return [[0, 0], [0, 0]];
    if (frac <= 0) return [primaryCoords[0], primaryCoords[0]];
    if (frac >= 1) return primaryCoords;
    var d = frac * totalDist;
    var lo = 0, hi = cumDist.length - 1;
    while (hi - lo > 1) {
      var mid = (lo + hi) >> 1;
      if (cumDist[mid] <= d) lo = mid; else hi = mid;
    }
    var out = primaryCoords.slice(0, lo + 1);
    out.push(pointAtDistance(d));
    return out;
  }

  /* ── MapLibre style (OpenFreeMap Dark customised) ──── */
  function customizeStyle(st) {
    if (!st || !st.layers) return st;
    st.name = 'commute-night';
    var colorMap = {
      'background': { 'background-color': '#070b12' },
      'water': { 'fill-color': '#0a1b2d' },
      'waterway': { 'line-color': '#12314e' },
      'water_name': { 'text-color': '#4f7fa5', 'text-halo-color': '#0a1b2d' },
      'landcover_wood': { 'fill-color': '#0c181c', 'fill-opacity': 0.7 },
      'landcover_glacier': { 'fill-color': '#0c1826' },
      'landcover_ice_shelf': { 'fill-color': '#0b1624' },
      'landuse_park': { 'fill-color': '#0d1922' },
      'landuse_residential': { 'fill-color': '#1a2434', 'fill-opacity': 0.42 },
      'building': { 'fill-color': '#122030', 'fill-outline-color': 'rgba(86,132,182,.3)' },
      'aeroway-area': { 'fill-color': '#09111c' },
      'aeroway-runway': { 'line-color': '#34485f' },
      'aeroway-runway-casing': { 'line-color': 'rgba(80,112,150,.45)' },
      'aeroway-taxiway': { 'line-color': '#1d2b3d' },
      'highway_motorway_casing': { 'line-color': 'rgba(72,116,166,.62)' },
      'highway_motorway_inner': { 'line-color': ['interpolate', ['linear'], ['zoom'], 6, '#1b4568', 10, '#2a5c8a', 14, '#3a70a2', 18, '#568cbe'] },
      'highway_motorway_subtle': { 'line-color': '#143049' },
      'highway_major_casing': { 'line-color': 'rgba(54,86,122,.55)' },
      'highway_major_inner': { 'line-color': ['interpolate', ['linear'], ['zoom'], 8, '#152b42', 13, '#21405f'] },
      'highway_major_subtle': { 'line-color': '#16324c' },
      'highway_minor': { 'line-color': '#13253a' },
      'highway_path': { 'line-color': '#11202f' },
      'boundary_state': { 'line-color': 'rgba(92,124,165,.3)' },
      'boundary_country_z0-4': { 'line-color': 'rgba(92,124,165,.38)' },
      'boundary_country_z5-': { 'line-color': 'rgba(92,124,165,.38)' }
    };
    var i, l, k;
    for (i = 0; i < st.layers.length; i++) {
      l = st.layers[i];
      if (colorMap[l.id]) {
        l.paint = l.paint || {};
        for (k in colorMap[l.id]) { if (Object.prototype.hasOwnProperty.call(colorMap[l.id], k)) l.paint[k] = colorMap[l.id][k]; }
      }
      if (l.type === 'symbol' && l.layout && l.layout['text-field']) {
        l.paint = l.paint || {};
        if (l.id === 'water_name') continue;
        if (String(l.id).indexOf('highway_name_motorway') === 0) {
          l.paint['text-color'] = '#6e93b8';
          l.paint['text-halo-color'] = '#070b12';
        } else if (String(l.id).indexOf('highway_name') === 0) {
          l.paint['text-color'] = '#5d738c';
          l.paint['text-halo-color'] = '#070b12';
        } else {
          l.paint['text-color'] = '#8fa5bf';
          l.paint['text-halo-color'] = '#070b12';
          l.paint['text-halo-width'] = 1.4;
        }
      }
    }
    // 3D buildings (OpenMapTiles building layer has render_height / render_min_height)
    var bIdx = -1;
    for (i = 0; i < st.layers.length; i++) { if (st.layers[i].id === 'building') { bIdx = i; break; } }
    if (bIdx >= 0 && !st.layers.some(function (x) { return x.id === 'building-3d'; })) {
      st.layers.splice(bIdx + 1, 0, {
        id: 'building-3d',
        type: 'fill-extrusion',
        source: 'openmaptiles',
        'source-layer': 'building',
        minzoom: 14,
        filter: ['all', ['match', ['geometry-type'], ['Polygon', 'MultiPolygon'], true, false]],
        paint: {
          'fill-extrusion-color': ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 0], 0, '#15273b', 20, '#22476a', 60, '#386896', 120, '#4a82b8'],
          'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 14, 0, 14.8, ['coalesce', ['get', 'render_height'], 0]],
          'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
          'fill-extrusion-opacity': 0.82
        }
      });
    }
    return st;
  }

  function rasterFallbackStyle() {
    // No-API-key dark raster fallback: Esri World Dark Gray Base + Reference labels
    return {
      version: 8,
      sources: {
        'esri-dark-base': {
          type: 'raster',
          tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}'],
          tileSize: 256,
          maxzoom: 16,
          attribution: 'Tiles © Esri — World Dark Gray Base'
        },
        'esri-dark-ref': {
          type: 'raster',
          tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}'],
          tileSize: 256,
          maxzoom: 16
        }
      },
      layers: [
        { id: 'background', type: 'background', paint: { 'background-color': '#070b12' } },
        { id: 'esri-raster-base', type: 'raster', source: 'esri-dark-base', minzoom: 0, maxzoom: 19 },
        { id: 'esri-raster-ref', type: 'raster', source: 'esri-dark-ref', minzoom: 0, maxzoom: 19, paint: { 'raster-opacity': 0.9 } }
      ]
    };
  }

  function buildStyle() {
    return fetchWithTimeout('https://tiles.openfreemap.org/styles/dark', 9000).then(function (res) {
      if (!res.ok) throw new Error('style HTTP ' + res.status);
      return res.json();
    }).then(function (st) {
      return customizeStyle(st);
    }).catch(function () {
      return rasterFallbackStyle();
    });
  }

  /* ── MapLibre setup ────────────────────────────────── */
  function webglAvailable() {
    try {
      var c = document.createElement('canvas');
      return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl') || c.getContext('experimental-webgl')));
    } catch (e) { return false; }
  }

  function routeFeature(coords) {
    return {
      type: 'Feature', properties: {},
      geometry: { type: 'LineString', coordinates: coords }
    };
  }

  function firstSymbolLayerId() {
    try {
      var layers = map.getStyle().layers || [];
      for (var i = 0; i < layers.length; i++) { if (layers[i].type === 'symbol') return layers[i].id; }
    } catch (e) {}
    return undefined;
  }

  function addLayerSmart(layer, beforeId) {
    if (map.getLayer(layer.id)) return;
    if (beforeId) map.addLayer(layer, beforeId); else map.addLayer(layer);
  }

  function addRouteLayers() {
    if (!map || !primaryCoords.length) return;
    if (!map.getSource('route-primary')) {
      map.addSource('route-primary', { type: 'geojson', data: routeFeature(primaryCoords) });
    }
    if (!map.getSource('car-progress')) {
      map.addSource('car-progress', { type: 'geojson', data: routeFeature([primaryCoords[0], primaryCoords[0]]) });
    }
    if (!map.getSource('bus-progress')) {
      map.addSource('bus-progress', { type: 'geojson', data: routeFeature([primaryCoords[0], primaryCoords[0]]) });
    }

    var beforeId = firstSymbolLayerId();
    var carOffset = ['interpolate', ['linear'], ['zoom'], 7, -2.4, 11, -3.2, 15, -4.2];
    var busOffset = ['interpolate', ['linear'], ['zoom'], 7, 2.4, 11, 3.2, 15, 4.2];

    var layers = [
      {
        id: 'route-casing', type: 'line', source: 'route-primary',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#03080f', 'line-opacity': 0.7,
          'line-width': ['interpolate', ['linear'], ['zoom'], 7, 7.5, 11, 11.5, 15, 17],
          'line-blur': 1.5
        }
      },
      {
        id: 'bus-halo', type: 'line', source: 'route-primary',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#fb923c', 'line-opacity': 0.3,
          'line-width': ['interpolate', ['linear'], ['zoom'], 7, 9, 11, 15, 15, 24],
          'line-blur': 4, 'line-offset': busOffset
        }
      },
      {
        id: 'car-halo', type: 'line', source: 'route-primary',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#38bdf8', 'line-opacity': 0.34,
          'line-width': ['interpolate', ['linear'], ['zoom'], 7, 9, 11, 15, 15, 24],
          'line-blur': 4, 'line-offset': carOffset
        }
      },
      {
        id: 'bus-line', type: 'line', source: 'route-primary',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#fb923c', 'line-opacity': 0.96,
          'line-width': ['interpolate', ['linear'], ['zoom'], 7, 2.1, 11, 3.8, 15, 5.8],
          'line-offset': busOffset
        }
      },
      {
        id: 'car-line', type: 'line', source: 'route-primary',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#38bdf8', 'line-opacity': 0.98,
          'line-width': ['interpolate', ['linear'], ['zoom'], 7, 2.7, 11, 4.6, 15, 6.8],
          'line-offset': carOffset
        }
      },
      {
        id: 'car-progress', type: 'line', source: 'car-progress',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#dcf5ff', 'line-opacity': 0.95,
          'line-width': ['interpolate', ['linear'], ['zoom'], 7, 1.1, 11, 2.2, 15, 3.2],
          'line-offset': carOffset
        }
      },
      {
        id: 'bus-progress', type: 'line', source: 'bus-progress',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#ffe4c9', 'line-opacity': 0.95,
          'line-width': ['interpolate', ['linear'], ['zoom'], 7, 1.1, 11, 2.2, 15, 3.2],
          'line-offset': busOffset
        }
      }
    ];
    layers.forEach(function (ly) { addLayerSmart(ly, beforeId); });
    layersAdded = true;
    stage.dataset.routeLayers = '1';
  }

  function onStyleLoad() {
    if (!map) return;
    try {
      var src = map.getStyle().sources || {};
      stage.dataset.mapStyle = src.openmaptiles ? 'vector' : 'raster';
      if (!src.openmaptiles) {
        var at = document.querySelector('.attrib');
        if (at) at.innerHTML = '경로 © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a> · OSRM | 폴백 타일 © Esri — World Dark Gray Base';
      }
    } catch (e) { stage.dataset.mapStyle = 'unknown'; }
    addRouteLayers();
    updatePoiZoomClass();
    updateAnimationVisual(true);
  }

  function onIdle() {
    if (!mapReady) {
      mapReady = true;
      stage.dataset.mapReady = '1';
      if (fallbackTimer) { clearTimeout(fallbackTimer); fallbackTimer = null; }
      var ld = $('mapLoading'); if (ld) ld.classList.add('is-done');
      try { map.resize(); } catch (e) {}
      if (!reducedMotion && engine() === 'map3d') setPlaying(true, false);
      else animateOnce(true);
    }
  }

  function buildMap(style) {
    var isNarrow = stage.clientWidth < 700;
    try {
      map = new maplibregl.Map({
        container: 'map3d',
        style: style,
        center: [126.72, 37.37],
        zoom: 9.1,
        pitch: 48,
        bearing: -8,
        attributionControl: false,
        maxPitch: 70,
        antialias: true,
        fadeDuration: 120,
        refreshExpiredTiles: false
      });
    } catch (e) {
      showMapFallback();
      return;
    }

    // initial route fit (before idle, so first loaded tiles are the route view)
    if (primaryCoords.length) {
      try {
        map.fitBounds(wholeRouteBounds(), { padding: viewPaddingAll(), pitch: 48, bearing: -8, duration: 0 });
      } catch (e) {}
    }

    map.on('style.load', onStyleLoad);
    map.on('idle', onIdle);
    map.on('zoom', updatePoiZoomClass);
    map.on('error', function (ev) {
      var msg = (ev && ev.error && (ev.error.message || ev.error.status)) ? String(ev.error.message || ev.error.status) : 'map error';
      mapErrors.push(msg);
      if (!mapReady) {
        if (!fallbackSwitched && (mapErrors.length >= 2)) {
          fallbackSwitched = true;
          try { map.setStyle(rasterFallbackStyle()); } catch (e) {}
        }
      }
    });

    fallbackTimer = setTimeout(function () {
      if (!mapReady && !fallbackSwitched && map) {
        fallbackSwitched = true;
        try { map.setStyle(rasterFallbackStyle()); } catch (e) {}
      }
      if (!mapReady) {
        // last resort: reveal whatever MapLibre has rather than a blank stage
        setTimeout(function () {
          if (!mapReady) { mapReady = true; stage.dataset.mapReady = '1'; var ld = $('mapLoading'); if (ld) ld.classList.add('is-done'); }
        }, 5000);
      }
    }, 9000);

    addPoiMarkers();
    setupVehicles();
    updatePoiZoomClass();
  }

  /* ── POI markers & popups ──────────────────────────── */
  function kindLabel(k) {
    return ({ origin: '출발지', destination: '도착지', bridge: '실제 경유 교량', parking: '주차장' })[k] || '위치';
  }
  function poiColor(k) {
    return ({ origin: '#3ddc97', destination: '#38bdf8', bridge: '#22d3ee', parking: '#c084fc' })[k] || '#22d3ee';
  }

  function addPoiMarkers() {
    if (!map || !mapData) return;
    mapData.pois.forEach(function (poi) {
      var el = document.createElement('div');
      var major = poi.kind !== 'parking';
      el.className = 'poi ' + (major ? 'poi-major poi-' + poi.kind : 'poi-minor poi-parking') + ((poi.id === 'origin' || poi.id === 'p4') ? ' label-left' : '');
      el.setAttribute('role', 'button');
      el.setAttribute('tabindex', '0');
      el.setAttribute('aria-label', poi.name + ' 정보 보기');
      el.dataset.poi = poi.id;
      el.innerHTML = '<span class="poi-dot"></span><span class="poi-label"><b>' + esc(poi.name) + '</b>' +
        (poi.sub ? '<small>' + esc(poi.sub) + '</small>' : '') + '</span>';
      el.addEventListener('click', function (ev) { ev.stopPropagation(); openPoiPopup(poi); });
      el.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); openPoiPopup(poi); } });
      var mk = new maplibregl.Marker({ element: el, anchor: 'center' }).setLngLat([poi.lng, poi.lat]).addTo(map);
      poiMarkers.push(mk);
    });
    var cnt = document.querySelectorAll('#map3d .poi').length;
    stage.dataset.poiMarkers = String(cnt);
  }

  function popupHtml(poi) {
    var extra = '';
    if (poi.extra && poi.extra.length) {
      extra = '<div class="pop-s" style="margin-top:5px">' + poi.extra.map(function (e) {
        return esc(e.name) + ' · ' + Number(e.lat).toFixed(5) + ', ' + Number(e.lng).toFixed(5);
      }).join('<br>') + '</div>';
    }
    return '<div class="pop"><div class="pop-k">' + esc(kindLabel(poi.kind)) + '</div>' +
      '<div class="pop-t">' + esc(poi.name) + '</div>' +
      (poi.sub ? '<div class="pop-s">' + esc(poi.sub) + '</div>' : '') +
      (poi.address ? '<div class="pop-s">' + esc(poi.address) + '</div>' : '') + extra +
      '<div class="pop-coord">' + Number(poi.lat).toFixed(6) + ', ' + Number(poi.lng).toFixed(6) + '</div></div>';
  }

  function openPoiPopup(poi) {
    if (!map) return;
    if (activePopup) { try { activePopup.remove(); } catch (e) {} activePopup = null; }
    activePopup = new maplibregl.Popup({ offset: 18, maxWidth: '280px', closeButton: true })
      .setLngLat([poi.lng, poi.lat]).setHTML(popupHtml(poi)).addTo(map);
    stage.dataset.lastPopup = poi.id;
  }

  function updatePoiZoomClass() {
    if (!map || !map3dEl) return;
    var z = map.getZoom();
    map3dEl.classList.toggle('z-far', z < 11.7);
    map3dEl.classList.toggle('z-mid', z >= 11.7 && z < 13.6);
  }

  /* ── camera presets ────────────────────────────────── */
  function viewPaddingAll() {
    return stage.clientWidth < 700
      ? { top: 112, bottom: 108, left: 24, right: 24 }
      : { top: 150, bottom: 120, left: 60, right: 72 };
  }

  // Shrink the route bbox toward its centre so the pitched 3D view fills the stage nicely.
  function wholeRouteBounds() {
    var b = new maplibregl.LngLatBounds();
    primaryCoords.forEach(function (c) { b.extend(c); });
    var c = b.getCenter(), sw = b.getSouthWest(), ne = b.getNorthEast();
    var f = stage.clientWidth < 700 ? 0.98 : 0.66;
    var nsw = [c.lng + (sw.lng - c.lng) * f, c.lat + (sw.lat - c.lat) * f];
    var nne = [c.lng + (ne.lng - c.lng) * f, c.lat + (ne.lat - c.lat) * f];
    return new maplibregl.LngLatBounds(nsw, nne);
  }

  function flyToView(name, instant) {
    if (!map) return;
    if (activePopup) { try { activePopup.remove(); } catch (e) {} activePopup = null; }
    activePreset = name;
    Array.prototype.forEach.call(document.querySelectorAll('.preset'), function (b) {
      var on = b.dataset.view === name;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    var twoD = currentPitchMode === '2d';
    var dur = instant ? 0 : 1250;
    try {
      if (name === 'all') {
        map.fitBounds(wholeRouteBounds(), { padding: viewPaddingAll(), pitch: twoD ? 0 : 48, bearing: twoD ? 0 : -8, duration: dur });
      } else if (name === 'origin') {
        map.flyTo({ center: [126.970760, 37.2831], zoom: 15.0, pitch: twoD ? 0 : 56, bearing: twoD ? 0 : 18, duration: dur, essential: true });
      } else if (name === 'bridge') {
        map.flyTo({ center: [126.55501, 37.41970], zoom: 12.0, pitch: twoD ? 0 : 56, bearing: twoD ? 0 : -22, duration: dur, essential: true });
      } else if (name === 't1') {
        map.flyTo({ center: [126.4532, 37.4458], zoom: 14.1, pitch: twoD ? 0 : 55, bearing: twoD ? 0 : 12, duration: dur, essential: true });
      }
    } catch (e) {}
    stage.dataset.view = name;
  }

  function setPitchMode(mode) {
    currentPitchMode = mode === '2d' ? '2d' : '3d';
    Array.prototype.forEach.call(document.querySelectorAll('.pitch-btn'), function (b) {
      var on = b.dataset.pitch === currentPitchMode;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    stage.dataset.pitchMode = currentPitchMode;
    if (!map) return;
    try {
      if (currentPitchMode === '2d') {
        map.easeTo({ pitch: 0, bearing: 0, duration: 800 });
      } else {
        var viewPitch = activePreset === 'origin' ? 56 : activePreset === 'bridge' ? 56 : activePreset === 't1' ? 55 : 48;
        var viewBearing = activePreset === 'origin' ? 18 : activePreset === 'bridge' ? -22 : activePreset === 't1' ? 12 : -8;
        map.easeTo({ pitch: viewPitch, bearing: viewBearing, duration: 800 });
      }
    } catch (e) {}
  }

  function focusPoi(id) {
    var poi = null;
    if (mapData) { poi = mapData.pois.filter(function (p) { return p.id === id; })[0] || null; }
    if (engine() !== 'map3d') setEngine('map3d');
    if (!map || !poi) return;
    var twoD = currentPitchMode === '2d';
    if (poi.kind === 'origin') { flyToView('origin', false); }
    else if (poi.kind === 'destination') { flyToView('t1', false); }
    else if (poi.kind === 'bridge') { flyToView('bridge', false); }
    else {
      try {
        map.flyTo({ center: [poi.lng, poi.lat], zoom: poi.id === 'p4' ? 15.6 : 15.2, pitch: twoD ? 0 : 55, bearing: twoD ? 0 : 10, duration: 1250, essential: true });
      } catch (e) {}
    }
    activePreset = poi.kind === 'origin' ? 'origin' : poi.kind === 'destination' ? 't1' : poi.kind === 'bridge' ? 'bridge' : activePreset;
    setTimeout(function () { if (engine() === 'map3d') openPoiPopup(poi); }, 450);
  }

  /* ── vehicle animation along the real route ────────── */
  function carSvg() {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 17.5h14a1.5 1.5 0 0 0 1.5-1.5v-4.2l-2.3-4.1A2 2 0 0 0 16.5 6.6h-9A2 2 0 0 0 5.8 7.7L3.5 11.8V16A1.5 1.5 0 0 0 5 17.5zm1.8-3.2a1.3 1.3 0 1 1 0-2.6 1.3 1.3 0 0 1 0 2.6zm10.4 0a1.3 1.3 0 1 1 0-2.6 1.3 1.3 0 0 1 0 2.6zM6.6 10l1.7-2.1h7.4l1.7 2.1H6.6z"/></svg>';
  }
  function busSvg() {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 18.2h12a1.3 1.3 0 0 0 1.3-1.3V7.4A2.4 2.4 0 0 0 16.9 5H7.1a2.4 2.4 0 0 0-2.4 2.4v9.5A1.3 1.3 0 0 0 6 18.2zm.3-9.9h11.4v4.4H6.3V8.3zm1.2 6.7a1.1 1.1 0 1 1 0-2.2 1.1 1.1 0 0 1 0 2.2zm9 0a1.1 1.1 0 1 1 0-2.2 1.1 1.1 0 0 1 0 2.2zM7.4 16h1.9v1.4H7.4V16zm7.3 0h1.9v1.4h-1.9V16z"/></svg>';
  }

  function setupVehicles() {
    if (!map || !primaryCoords.length) return;
    var cEl = document.createElement('div');
    cEl.className = 'veh veh-car';
    cEl.id = 'vehCar';
    cEl.innerHTML = '<span class="veh-tag">자차 주행</span><span class="veh-badge">' + carSvg() + '</span>';
    carTagEl = cEl.querySelector('.veh-tag');
    vehCar = new maplibregl.Marker({ element: cEl, anchor: 'center' }).setLngLat(primaryCoords[0]).addTo(map);

    var bEl = document.createElement('div');
    bEl.className = 'veh veh-bus';
    bEl.id = 'vehBus';
    bEl.innerHTML = '<span class="veh-tag">4100번 대기</span><span class="veh-badge">' + busSvg() + '</span>';
    busTagEl = bEl.querySelector('.veh-tag');
    vehBus = new maplibregl.Marker({ element: bEl, anchor: 'center' }).setLngLat(primaryCoords[0]).addTo(map);
    updateAnimationVisual(true);
  }

  function updateAnimationVisual(force) {
    if (!primaryCoords.length) return;
    var t = anim.t;
    var carDrive = clamp(t / anim.carDriveEnd, 0, 1);
    var busDrive = t <= anim.busWaitEnd ? 0 : clamp((t - anim.busWaitEnd) / (anim.busDriveEnd - anim.busWaitEnd), 0, 1);

    var carPos = pointAtDistance(carDrive * totalDist);
    var busPos = pointAtDistance(busDrive * totalDist);
    if (vehCar) vehCar.setLngLat(carPos);
    if (vehBus) vehBus.setLngLat(busPos);

    // clock & status text
    var clockMin = anim.startClockMin + Math.floor(t);
    var clockTxt = pad2(Math.floor(clockMin / 60) % 24) + ':' + pad2(clockMin % 60);
    var carPct = Math.round(carDrive * 100);
    var busPhase = t < anim.busWaitEnd ? '대기 ' + Math.round(t / anim.busWaitEnd * 100) + '%' : (t < anim.busDriveEnd ? '주행 ' + Math.round(busDrive * 100) + '%' : '하차');
    var statusTxt = '자차 주행 ' + carPct + '% · 4100번 ' + busPhase;
    if (clockTxt !== lastClockTxt) { var ce = $('simClock'); if (ce) ce.textContent = clockTxt; lastClockTxt = clockTxt; }
    if (statusTxt !== lastStatusTxt) { var se = $('simStatus'); if (se) se.textContent = statusTxt; lastStatusTxt = statusTxt; }

    var carTag = t < anim.carDriveEnd ? '자차 주행' : '자차 주차·셔틀';
    var busTag = t < anim.busWaitEnd ? '4100번 대기' : (t < anim.busDriveEnd ? '4100번 주행' : '4100번 하차');
    if (carTagEl && carTag !== lastCarTag) { carTagEl.textContent = carTag; lastCarTag = carTag; }
    if (busTagEl && busTag !== lastBusTag) { busTagEl.textContent = busTag; lastBusTag = busTag; }

    // progress lines (throttled unless forced)
    var now = (window.performance && performance.now) ? performance.now() : Date.now();
    if (force || (now - anim.lastLineUpdate > 75)) {
      anim.lastLineUpdate = now;
      if (map && layersAdded) {
        try {
          var cs = map.getSource('car-progress');
          if (cs) cs.setData(routeFeature(sliceCoords(carDrive)));
          var bs = map.getSource('bus-progress');
          if (bs) bs.setData(routeFeature(sliceCoords(busDrive)));
        } catch (e) {}
      }
    }
    stage.dataset.t = t.toFixed(1);
    stage.dataset.carPct = String(carPct);
    stage.dataset.busPct = String(Math.round(busDrive * 100));
  }

  function tick(ts) {
    if (!anim.lastTs) anim.lastTs = ts;
    var dt = Math.min(0.6, (ts - anim.lastTs) / 1000);
    anim.lastTs = ts;
    if (anim.playing && engine() === 'map3d') {
      // 1x: 1 real second = 1 simulated minute along the 95-minute morning commute
      anim.t += dt * anim.speed;
      if (anim.t >= anim.totalMin) anim.t = 0;
      updateAnimationVisual(false);
    }
    if (map) requestAnimationFrame(tick);
  }

  function animateOnce(force) {
    updateAnimationVisual(!!force);
  }

  function setPlaying(on, silent) {
    anim.playing = !!on;
    var btn = $('playPause');
    if (btn) {
      btn.textContent = anim.playing ? '❚❚' : '▶';
      btn.setAttribute('aria-label', anim.playing ? '주행 애니메이션 일시정지' : '주행 애니메이션 재생');
    }
    stage.dataset.playing = anim.playing ? '1' : '0';
    if (!silent && anim.playing && !anim.rafStarted && map) {
      anim.rafStarted = true;
      anim.lastTs = 0;
      requestAnimationFrame(tick);
    }
  }

  /* ── Kakao Map 2D ──────────────────────────────────── */
  var KAKAO_LS_PRIMARY = 'yj_kakao_js_key';
  var KAKAO_LS_LEGACY = 'sd_kakao_js_key';
  var KAKAO = {
    status: 'idle',      // idle | loading | ready | error
    map: null,
    overlays: [],
    polylines: [],
    parkingEls: [],
    scriptKey: null,
    err: '',
    trafficOn: false,
    mapType: 'roadmap'
  };

  function lsGet(k) { try { return window.localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }
  function lsDel(k) { try { window.localStorage.removeItem(k); } catch (e) {} }
  function kakaoKey() { return (lsGet(KAKAO_LS_PRIMARY) || lsGet(KAKAO_LS_LEGACY)).trim(); }

  function kakaoPillName(poi) {
    return ({
      origin: '서수원버스터미널', bridge: '인천대교', destination: '인천공항 T1',
      p4: 'P4 주차장', longterm: 'T1 장기주차장 P1~P3'
    })[poi.id] || poi.name;
  }

  function setKakaoErr(msg) {
    var el = $('kakaoErr');
    if (!el) return;
    if (msg) { el.textContent = msg; el.hidden = false; } else { el.textContent = ''; el.hidden = true; }
  }

  function renderKakaoGate(errMsg) {
    if (!kakaoPane) return;
    var gate = $('kakaoGate'), ready = $('kakaoReady');
    if (gate) gate.hidden = false;
    if (ready) ready.hidden = true;
    setKakaoErr(errMsg || '');
    var clearBtn = $('kakaoGateClear');
    if (clearBtn) clearBtn.hidden = !kakaoKey();
    stage.dataset.kakaoStatus = 'gate';
  }

  function renderKakaoReadyLoading() {
    var gate = $('kakaoGate'), ready = $('kakaoReady');
    if (gate) gate.hidden = true;
    if (ready) ready.hidden = false;
    var st = $('kakaoStatus');
    if (st) st.textContent = '카카오 지도를 불러오는 중…';
    stage.dataset.kakaoStatus = 'loading';
  }

  function updateKakaoControls() {
    var isRoad = KAKAO.mapType !== 'skyview';
    var r = $('kakaoRoadmap'), s = $('kakaoSkyview'), tf = $('kakaoTraffic');
    if (r) { r.classList.toggle('is-active', isRoad); r.setAttribute('aria-pressed', String(isRoad)); }
    if (s) { s.classList.toggle('is-active', !isRoad); s.setAttribute('aria-pressed', String(!isRoad)); }
    if (tf) {
      tf.setAttribute('aria-pressed', String(KAKAO.trafficOn));
      tf.textContent = KAKAO.trafficOn ? '교통정보 ON' : '교통정보';
    }
    var st = $('kakaoStatus');
    if (st && KAKAO.status === 'ready') {
      st.textContent = '카카오 실제 지도 · 이 브라우저(localStorage)에 저장된 내 키로만 표시' +
        (KAKAO.trafficOn ? ' · 교통정보 ON' : '') + (KAKAO.mapType === 'skyview' ? ' · 위성지도' : ' · 일반지도');
    }
  }

  function destroyKakaoObjects() {
    KAKAO.overlays.forEach(function (o) { try { o.setMap(null); } catch (e) {} });
    KAKAO.polylines.forEach(function (p) { try { p.setMap(null); } catch (e) {} });
    KAKAO.overlays = []; KAKAO.polylines = []; KAKAO.parkingEls = [];
    KAKAO.map = null;
    var el = $('kakaoMap'); if (el) el.innerHTML = '';
    var old = document.getElementById('kakaoSdk'); if (old) old.remove();
    try { window.kakao = undefined; } catch (e) {}
    KAKAO.scriptKey = null;
    KAKAO.trafficOn = false;
    KAKAO.mapType = 'roadmap';
  }

  function clearKakaoKey() {
    lsDel(KAKAO_LS_PRIMARY);
    lsDel(KAKAO_LS_LEGACY);
    destroyKakaoObjects();
    KAKAO.status = 'idle'; KAKAO.err = '';
    var inp = $('kakaoKeyInput'); if (inp) inp.value = '';
    stage.dataset.kakaoKey = '0';
    renderKakaoGate();
  }

  function loadKakaoSdk(key, cb) {
    if (KAKAO.scriptKey === key && window.kakao && window.kakao.maps) { cb(null); return; }
    var old = document.getElementById('kakaoSdk');
    if (old) old.remove();
    try { window.kakao = undefined; } catch (e) {}
    KAKAO.scriptKey = null;
    var s = document.createElement('script');
    s.id = 'kakaoSdk';
    s.async = true;
    s.src = 'https://dapi.kakao.com/v2/maps/sdk.js?appkey=' + encodeURIComponent(key) + '&autoload=false';
    var done = false;
    s.onload = function () { if (done) return; done = true; KAKAO.scriptKey = key; cb(null); };
    s.onerror = function () {
      if (done) return; done = true;
      cb(new Error('카카오맵 SDK를 불러오지 못했습니다. 키가 올바른지, Web 도메인이 등록됐는지 확인해 주세요.'));
    };
    document.head.appendChild(s);
  }

  function renderKakaoOverlays(fit) {
    if (KAKAO.status !== 'ready' || !KAKAO.map || !window.kakao || !primaryCoords.length) return;
    var km = window.kakao.maps;
    KAKAO.overlays.forEach(function (o) { try { o.setMap(null); } catch (e) {} });
    KAKAO.polylines.forEach(function (p) { try { p.setMap(null); } catch (e) {} });
    KAKAO.overlays = []; KAKAO.polylines = []; KAKAO.parkingEls = [];

    var path = primaryCoords.map(function (c) { return new km.LatLng(c[1], c[0]); });

    try {
      var carLine = new km.Polyline({
        map: KAKAO.map, path: path,
        strokeWeight: 7, strokeColor: '#38bdf8', strokeOpacity: 0.95, strokeStyle: 'solid', zIndex: 5
      });
      KAKAO.polylines.push(carLine);
      var busLine = new km.Polyline({
        map: KAKAO.map, path: path,
        strokeWeight: 5, strokeColor: '#fb923c', strokeOpacity: 0.9, strokeStyle: 'dashed', zIndex: 4
      });
      KAKAO.polylines.push(busLine);
    } catch (e) {}

    (mapData.pois || []).forEach(function (poi) {
      var el = document.createElement('div');
      el.className = 'k-pill';
      el.style.setProperty('--pc', poiColor(poi.kind));
      el.innerHTML = '<i></i><span>' + esc(kakaoPillName(poi)) + '</span>';
      var ov = new km.CustomOverlay({
        map: KAKAO.map,
        position: new km.LatLng(poi.lat, poi.lng),
        content: el,
        xAnchor: 0.5, yAnchor: 0.5,
        zIndex: poi.kind === 'parking' ? 2 : 3
      });
      KAKAO.overlays.push(ov);
      if (poi.kind === 'parking') KAKAO.parkingEls.push(el);
    });

    if (fit) {
      try {
        var b = new km.LatLngBounds();
        primaryCoords.forEach(function (c) { b.extend(new km.LatLng(c[1], c[0])); });
        km.event.addListener(KAKAO.map, 'zoom_changed', updateKakaoZoomVisibility);
        try { KAKAO.map.setBounds(b, 44, 84, 44, 112); } catch (e2) { KAKAO.map.setBounds(b); }
      } catch (e) {}
    }
    updateKakaoZoomVisibility();
    var cnt = document.querySelectorAll('#kakaoMap .k-pill').length;
    stage.dataset.kakaoOverlays = String(KAKAO.overlays.length);
    stage.dataset.kakaoPolylines = String(KAKAO.polylines.length);
    return cnt;
  }

  function updateKakaoZoomVisibility() {
    if (!KAKAO.map) return;
    var lvl = 99;
    try { lvl = KAKAO.map.getLevel(); } catch (e) {}
    var showParking = lvl <= 6;
    KAKAO.parkingEls.forEach(function (el) { el.style.display = showParking ? '' : 'none'; });
  }

  function setKakaoMapType(type) {
    KAKAO.mapType = type === 'skyview' ? 'skyview' : 'roadmap';
    if (KAKAO.status === 'ready' && KAKAO.map && window.kakao) {
      try {
        var km = window.kakao.maps;
        KAKAO.map.setMapTypeId(KAKAO.mapType === 'skyview' ? km.MapTypeId.SKYVIEW : km.MapTypeId.ROADMAP);
      } catch (e) {}
    }
    updateKakaoControls();
  }

  function toggleKakaoTraffic() {
    if (KAKAO.status !== 'ready' || !KAKAO.map || !window.kakao) return;
    try {
      var km = window.kakao.maps;
      if (!KAKAO.trafficOn) {
        KAKAO.map.addOverlayMapTypeId(km.MapTypeId.TRAFFIC);
        KAKAO.trafficOn = true;
      } else {
        KAKAO.map.removeOverlayMapTypeId(km.MapTypeId.TRAFFIC);
        KAKAO.trafficOn = false;
      }
    } catch (e) {}
    updateKakaoControls();
  }

  function ensureKakaoMap() {
    var key = kakaoKey();
    if (!key) { renderKakaoGate(); return; }
    if (KAKAO.status === 'ready' && KAKAO.map) { updateKakaoControls(); return; }
    if (KAKAO.status === 'loading') return;
    KAKAO.status = 'loading'; KAKAO.err = '';
    renderKakaoReadyLoading();
    loadKakaoSdk(key, function (err) {
      if (err) {
        KAKAO.status = 'error'; KAKAO.err = (err && err.message) || '카카오맵 SDK를 불러오지 못했습니다.';
        renderKakaoGate(KAKAO.err);
        return;
      }
      if (!(window.kakao && window.kakao.maps && typeof window.kakao.maps.load === 'function')) {
        KAKAO.status = 'error'; KAKAO.err = '카카오맵 SDK가 초기화되지 않았습니다. 키와 Web 도메인 등록을 확인해 주세요.';
        renderKakaoGate(KAKAO.err);
        return;
      }
      window.kakao.maps.load(function () {
        try {
          var km = window.kakao.maps;
          var el = $('kakaoMap');
          if (!el) throw new Error('지도 컨테이너가 없습니다.');
          if (!KAKAO.map) {
            KAKAO.map = new km.Map(el, { center: new km.LatLng(37.42, 126.71), level: 8 });
          }
          KAKAO.status = 'ready';
          var gate = $('kakaoGate'), ready = $('kakaoReady');
          if (gate) gate.hidden = true;
          if (ready) ready.hidden = false;
          stage.dataset.kakaoStatus = 'ready';
          stage.dataset.kakaoKey = '1';
          if (typeof KAKAO.map.relayout === 'function') KAKAO.map.relayout();
          renderKakaoOverlays(true);
          updateKakaoControls();
        } catch (e) {
          KAKAO.status = 'error';
          KAKAO.err = '지도 초기화 오류: ' + ((e && e.message) || e);
          renderKakaoGate(KAKAO.err);
        }
      });
    });
  }

  /* ── engine switching ──────────────────────────────── */
  function engine() { return stage ? stage.dataset.engine : 'map3d'; }

  function setEngine(name) {
    if (!stage) return;
    name = name === 'kakao' ? 'kakao' : 'map3d';
    stage.dataset.engine = name;
    var t1 = $('tabMap3d'), t2 = $('tabKakao');
    if (t1) { t1.classList.toggle('is-active', name === 'map3d'); t1.setAttribute('aria-selected', String(name === 'map3d')); }
    if (t2) { t2.classList.toggle('is-active', name === 'kakao'); t2.setAttribute('aria-selected', String(name === 'kakao')); }
    if (map3dPane) map3dPane.hidden = name !== 'map3d';
    if (kakaoPane) kakaoPane.hidden = name !== 'kakao';
    if (name === 'kakao') {
      if (anim.playing) { anim.wasPlaying = true; setPlaying(false, true); }
      if (kakaoKey()) ensureKakaoMap(); else renderKakaoGate();
    } else {
      if (!reducedMotion && anim.wasPlaying) { anim.wasPlaying = false; setPlaying(true, true); }
      if (map) {
        requestAnimationFrame(function () { try { map.resize(); } catch (e) {} });
        if (!anim.rafStarted) { anim.rafStarted = true; anim.lastTs = 0; requestAnimationFrame(tick); }
      }
    }
  }

  function showMapFallback() {
    var fb = $('mapFallback'), ld = $('mapLoading');
    if (ld) ld.classList.add('is-done');
    if (fb) fb.hidden = false;
    stage.dataset.mapFailed = '1';
  }

  /* ── UI bindings ───────────────────────────────────── */
  function bindUI() {
    // engine tabs
    var t1 = $('tabMap3d'), t2 = $('tabKakao');
    if (t1) t1.addEventListener('click', function () { setEngine('map3d'); });
    if (t2) t2.addEventListener('click', function () { setEngine('kakao'); });

    // presets
    Array.prototype.forEach.call(document.querySelectorAll('.preset'), function (btn) {
      btn.addEventListener('click', function () { flyToView(btn.dataset.view, false); });
    });

    // pitch mode
    Array.prototype.forEach.call(document.querySelectorAll('.pitch-btn'), function (btn) {
      btn.addEventListener('click', function () { setPitchMode(btn.dataset.pitch); });
    });

    // zoom / reset
    var zi = $('zoomIn'), zo = $('zoomOut'), rv = $('resetView');
    if (zi) zi.addEventListener('click', function () { if (map) { try { map.easeTo({ zoom: map.getZoom() + 0.8, duration: 320 }); } catch (e) {} } });
    if (zo) zo.addEventListener('click', function () { if (map) { try { map.easeTo({ zoom: map.getZoom() - 0.8, duration: 320 }); } catch (e) {} } });
    if (rv) rv.addEventListener('click', function () { flyToView(activePreset || 'all', false); });

    // transport controls
    var pp = $('playPause');
    if (pp) pp.addEventListener('click', function () {
      if (!map) return;
      setPlaying(!anim.playing, false);
      if (!anim.rafStarted) { anim.rafStarted = true; anim.lastTs = 0; requestAnimationFrame(tick); }
    });
    Array.prototype.forEach.call(document.querySelectorAll('.speed-btn'), function (btn) {
      btn.addEventListener('click', function () {
        anim.speed = parseFloat(btn.dataset.speed) || 1;
        Array.prototype.forEach.call(document.querySelectorAll('.speed-btn'), function (b) {
          var on = b === btn;
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-pressed', String(on));
        });
        stage.dataset.speed = String(anim.speed);
      });
    });

    // demo focus buttons
    Array.prototype.forEach.call(document.querySelectorAll('[data-demo-focus]'), function (btn) {
      btn.addEventListener('click', function () {
        focusPoi(btn.dataset.demoFocus);
        try { $('stage').scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
      });
    });

    // kakao gate
    var form = $('kakaoKeyForm'), inp = $('kakaoKeyInput'), back = $('kakaoBack3d'), gClear = $('kakaoGateClear');
    if (form) form.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = (inp && inp.value ? inp.value : '').trim();
      if (!v || v.length < 10) { setKakaoErr('카카오 JavaScript 키를 입력해 주세요.'); return; }
      if (/\s/.test(v)) { setKakaoErr('키에 공백이 없도록 다시 확인해 주세요.'); return; }
      lsSet(KAKAO_LS_PRIMARY, v);
      if (inp) inp.value = '';
      setKakaoErr('');
      stage.dataset.kakaoKey = '1';
      ensureKakaoMap();
    });
    if (back) back.addEventListener('click', function () { setEngine('map3d'); });
    if (gClear) gClear.addEventListener('click', clearKakaoKey);

    // kakao toolbar
    var kr = $('kakaoRoadmap'), ks = $('kakaoSkyview'), kt = $('kakaoTraffic'), kc = $('kakaoKeyClear');
    if (kr) kr.addEventListener('click', function () { setKakaoMapType('roadmap'); });
    if (ks) ks.addEventListener('click', function () { setKakaoMapType('skyview'); });
    if (kt) kt.addEventListener('click', toggleKakaoTraffic);
    if (kc) kc.addEventListener('click', clearKakaoKey);
  }

  /* ── boot ──────────────────────────────────────────── */
  function boot() {
    stage = $('stage'); map3dEl = $('map3d'); map3dPane = $('map3dPane'); kakaoPane = $('kakaoPane');
    if (!stage) return;
    bindUI();

    if (kakaoKey()) stage.dataset.kakaoKey = '1'; else stage.dataset.kakaoKey = '0';

    loadData().then(function () {
      if (!window.maplibregl || !webglAvailable()) {
        showMapFallback();
        return;
      }
      return buildStyle().then(function (style) { buildMap(style); });
    }).catch(function (err) {
      var ld = $('mapLoading'), txt = $('mapLoadingTxt');
      if (txt) txt.textContent = '경로 데이터를 불러오지 못했습니다. 잠시 후 새로고침해 주세요.';
      if (ld) ld.classList.add('is-done');
      stage.dataset.mapFailed = '1';
    });

    window.CommuteMap = {
      setEngine: setEngine,
      focusPoi: focusPoi,
      flyToView: flyToView,
      setPitchMode: setPitchMode,
      clearKakaoKey: clearKakaoKey,
      getMap: function () { return map; },
      getState: function () {
        var c = null, b = null;
        try { if (vehCar) { var ll = vehCar.getLngLat(); c = { lng: ll.lng, lat: ll.lat }; } } catch (e) {}
        try { if (vehBus) { var l2 = vehBus.getLngLat(); b = { lng: l2.lng, lat: l2.lat }; } } catch (e) {}
        var center = null, zoom = null, pitch = null, bearing = null;
        try { if (map) { var ct = map.getCenter(); center = { lng: ct.lng, lat: ct.lat }; zoom = map.getZoom(); pitch = map.getPitch(); bearing = map.getBearing(); } } catch (e) {}
        return {
          engine: engine(), mapReady: mapReady, style: stage.dataset.mapStyle || null,
          layers: !!(map && map.getLayer('car-line') && map.getLayer('bus-line')),
          routeSource: !!(map && map.getSource('route-primary')),
          zoom: zoom, pitch: pitch, bearing: bearing, center: center,
          tilesLoaded: !!(map && map.areTilesLoaded && map.areTilesLoaded()),
          errors: mapErrors.slice(),
          anim: { playing: anim.playing, speed: anim.speed, t: anim.t },
          car: c, bus: b,
          kakao: { status: KAKAO.status, hasKey: !!kakaoKey(), trafficOn: KAKAO.trafficOn, mapType: KAKAO.mapType, overlays: KAKAO.overlays.length, polylines: KAKAO.polylines.length }
        };
      }
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
