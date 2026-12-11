// Street Marker — highlight the streets you've driven, inside areas you draw ahead of time.
// Tracks: arrays of [lat, lng] points. Areas: { id, name, ring: [[lat, lng], ...] }.
// Everything is saved in localStorage on the device.
// The map is MapLibre GL with OpenFreeMap's free "dark" vector style (no key needed),
// recolored below for more contrast.

const STORAGE_KEY = 'streetMarker.lines.v1';
const AREAS_KEY = 'streetMarker.areas.v1';
const ACTIVE_AREA_KEY = 'streetMarker.activeArea';
const MAP_STYLE = 'https://tiles.openfreemap.org/styles/dark';
const MAX_ACCURACY_M = 35;   // ignore GPS fixes worse than this
const MIN_STEP_M = 8;        // ignore jitter smaller than this
const MAX_JUMP_M = 250;      // start a new line after a big gap
const MAX_GAP_MS = 90_000;   // ...or after a long pause in fixes

// Line widths grow with zoom so lines look right both zoomed out and up close.
const byZoom = (z12, z18) => ['interpolate', ['exponential', 1.6], ['zoom'], 12, z12, 18, z18];

// Two palettes painted over OpenFreeMap's dark style. Both use the same layers and only the
// colors change, so switching is instant. `base` is the map's own layers; `own` is the
// tracks, areas and dimming this app adds. Light is for daytime: white streets, dark labels
// and a deeper blue for driven streets, because a pale glow disappears on a bright map in sun.
const PALETTES = {
  dark: {
    ui: '#07090d',
    base: {
      'background':              { 'background-color': '#121925' },
      'landuse_residential':     { 'fill-color': '#151d2a', 'fill-opacity': 1 },
      'landcover_wood':          { 'fill-color': '#14241f' },
      'landuse_park':            { 'fill-color': '#14241f' },
      'water':                   { 'fill-color': '#0c2236' },
      'waterway':                { 'line-color': '#0f2a42' },
      'building':                { 'fill-color': '#161e2b', 'fill-outline-color': '#1f2a3b' },
      'road_area_pier':          { 'fill-color': '#121925' },
      'road_pier':               { 'line-color': '#121925' },
      'highway_path':            { 'line-color': '#2b3647' },
      'highway_minor':           { 'line-color': '#36445a', 'line-opacity': 1 },
      'highway_major_casing':    { 'line-color': '#4b5a71' },
      'highway_major_inner':     { 'line-color': '#3c4b62' },
      'highway_major_subtle':    { 'line-color': '#3c4b62' },
      'highway_motorway_casing': { 'line-color': '#5b6b84' },
      'highway_motorway_inner':  { 'line-color': '#4a5a74' },
      'highway_motorway_subtle': { 'line-color': '#3c4b62' },
      'railway':                 { 'line-color': '#2c3748' },
      'railway_dashline':        { 'line-color': '#121925' },
      'railway_minor':           { 'line-color': '#2c3748' },
      'railway_minor_dashline':  { 'line-color': '#121925' },
      'railway_transit':         { 'line-color': '#2c3748' },
      'railway_transit_dashline':{ 'line-color': '#121925' },
      'boundary_state':          { 'line-color': '#3c4b62' },
      'water_name':              { 'text-color': '#6f93b8', 'text-halo-color': '#0b1018' },
      'highway_name_other':      { 'text-color': '#a7b4c6', 'text-halo-color': '#0b1018' },
      'highway_name_motorway':   { 'text-color': '#b8c4d4', 'text-halo-color': '#0b1018' },
    },
    place: { 'text-color': '#c5cfdb', 'text-halo-color': 'rgba(8,11,17,.85)' },
    own: {
      'mask':        { 'fill-color': '#04060a', 'fill-opacity': 0.55 },
      'area-fill':   { 'fill-color': '#a78bfa' },
      'area-glow':   { 'line-color': '#a78bfa', 'line-blur': 8 },
      'area-line':   { 'line-color': '#ddd6fe', 'line-width': 2 },
      'tracks-halo': { 'line-color': '#22d3ee', 'line-opacity': 0.4 },
      'tracks-glow': { 'line-color': '#22d3ee', 'line-opacity': 0.75 },
      'tracks-core': { 'line-color': '#e0fbff' },
      'draft-fill':  { 'fill-color': '#a78bfa' },
      'draft-line':  { 'line-color': '#ddd6fe' },
      'draft-pts':   { 'circle-color': '#ddd6fe', 'circle-stroke-color': '#a78bfa' },
    },
  },
  light: {
    ui: '#f4f6f9',
    base: {
      'background':              { 'background-color': '#e6eaf0' },
      'landuse_residential':     { 'fill-color': '#e1e6ed', 'fill-opacity': 1 },
      'landcover_wood':          { 'fill-color': '#cfe5c9' },
      'landuse_park':            { 'fill-color': '#cfe5c9' },
      'water':                   { 'fill-color': '#9fc9ea' },
      'waterway':                { 'line-color': '#86b9e2' },
      'building':                { 'fill-color': '#d3d9e2', 'fill-outline-color': '#bcc4cf' },
      'road_area_pier':          { 'fill-color': '#e6eaf0' },
      'road_pier':               { 'line-color': '#e6eaf0' },
      'highway_path':            { 'line-color': '#c3cad5' },
      'highway_minor':           { 'line-color': '#ffffff', 'line-opacity': 1 },
      'highway_major_casing':    { 'line-color': '#9aa4b2' },
      'highway_major_inner':     { 'line-color': '#ffffff' },
      'highway_major_subtle':    { 'line-color': '#ffffff' },
      'highway_motorway_casing': { 'line-color': '#7d8796' },
      'highway_motorway_inner':  { 'line-color': '#fff4d6' },
      'highway_motorway_subtle': { 'line-color': '#ffffff' },
      'railway':                 { 'line-color': '#a3acb9' },
      'railway_dashline':        { 'line-color': '#e6eaf0' },
      'railway_minor':           { 'line-color': '#a3acb9' },
      'railway_minor_dashline':  { 'line-color': '#e6eaf0' },
      'railway_transit':         { 'line-color': '#a3acb9' },
      'railway_transit_dashline':{ 'line-color': '#e6eaf0' },
      'boundary_state':          { 'line-color': '#8b95a5' },
      'water_name':              { 'text-color': '#1d5e94', 'text-halo-color': '#eef4fa' },
      'highway_name_other':      { 'text-color': '#2b3443', 'text-halo-color': '#ffffff' },
      'highway_name_motorway':   { 'text-color': '#1f2733', 'text-halo-color': '#ffffff' },
    },
    place: { 'text-color': '#111827', 'text-halo-color': 'rgba(255,255,255,.95)' },
    own: {
      'mask':        { 'fill-color': '#5b6474', 'fill-opacity': 0.38 },
      'area-fill':   { 'fill-color': '#7c3aed' },
      'area-glow':   { 'line-color': '#8b5cf6', 'line-blur': 4 },
      'area-line':   { 'line-color': '#6d28d9', 'line-width': 3 },
      'tracks-halo': { 'line-color': '#0ea5e9', 'line-opacity': 0.25 },
      'tracks-glow': { 'line-color': '#0284c7', 'line-opacity': 0.85 },
      'tracks-core': { 'line-color': '#075985' },
      'draft-fill':  { 'fill-color': '#7c3aed' },
      'draft-line':  { 'line-color': '#6d28d9' },
      'draft-pts':   { 'circle-color': '#ffffff', 'circle-stroke-color': '#7c3aed' },
    },
  },
};

// ---------- state ----------
let lines = load(STORAGE_KEY, []);
let areas = load(AREAS_KEY, []);
let activeAreaId = localStorage.getItem(ACTIVE_AREA_KEY);
let current = null;          // track being recorded right now
let lastFix = null;          // { lngLat: [lng, lat], time }
let watchId = null;
let wakeLock = null;
let follow = true;
let mode = null;             // null | 'area' (tapping corners) | 'street' (tapping along a street)
let draft = [];              // corners of the area being drawn, [lat, lng]
let drawLine = null;         // street being drawn by hand
const THEME_KEY = 'streetMarker.theme';
let themePref = localStorage.getItem(THEME_KEY) || 'auto';   // 'auto' | 'light' | 'dark'
let here = null;             // last known [lng, lat], for sunrise/sunset

// ---------- map ----------
const map = new maplibregl.Map({
  container: 'map',
  style: MAP_STYLE,
  center: [-98.35, 39.5],
  zoom: 3,
  attributionControl: { compact: true },
  pitchWithRotate: false,
});
map.touchZoomRotate.disableRotation();   // keep north up; easier to read while driving
map.dragRotate.disable();

const meEl = document.createElement('div');
meEl.className = 'me-dot';
const me = new maplibregl.Marker({ element: meEl });
let meShown = false;
function showMe(lngLat) {
  const first = !here;
  here = lngLat;
  if (first && themePref === 'auto') applyTheme();   // now we can use real sunrise/sunset
  me.setLngLat(lngLat);
  if (!meShown) { me.addTo(map); meShown = true; }
}

map.on('load', () => {
  map.addSource('mask', { type: 'geojson', data: maskGeoJSON() });
  map.addSource('areas', { type: 'geojson', data: areasGeoJSON() });
  map.addSource('tracks', { type: 'geojson', data: tracksGeoJSON() });
  map.addSource('draft', { type: 'geojson', data: draftGeoJSON() });

  // Everything goes above the roads but under the street names, in this order (bottom first):
  // dimmed outside, area fill + outline, driven streets, the area being drawn.
  const layers = map.getStyle().layers;
  const lastRoad = layers.findLastIndex(l => l.type === 'line' && /highway|road|railway/.test(l.id));
  const below = layers.slice(lastRoad + 1).find(l => l.type === 'symbol')?.id;
  const add = layer => map.addLayer(layer, below);
  const round = { 'line-cap': 'round', 'line-join': 'round' };

  add({ id: 'mask', type: 'fill', source: 'mask', paint: {} });
  add({ id: 'area-fill', type: 'fill', source: 'areas', paint: { 'fill-opacity': 0.08 } });
  add({ id: 'area-glow', type: 'line', source: 'areas', layout: round,
        paint: { 'line-width': 12, 'line-opacity': 0.5 } });
  add({ id: 'area-line', type: 'line', source: 'areas', layout: round,
        paint: {} });

  add({ id: 'tracks-halo', type: 'line', source: 'tracks', layout: round,
        paint: { 'line-width': byZoom(14, 56), 'line-blur': byZoom(6, 26) } });
  add({ id: 'tracks-glow', type: 'line', source: 'tracks', layout: round,
        paint: { 'line-width': byZoom(5, 20), 'line-blur': byZoom(2, 8) } });
  add({ id: 'tracks-core', type: 'line', source: 'tracks', layout: round,
        paint: { 'line-width': byZoom(1.2, 4.5), 'line-opacity': 0.95 } });

  add({ id: 'draft-fill', type: 'fill', source: 'draft', filter: ['==', '$type', 'Polygon'],
        paint: { 'fill-opacity': 0.18 } });
  add({ id: 'draft-line', type: 'line', source: 'draft', filter: ['==', '$type', 'LineString'], layout: round,
        paint: { 'line-width': 2.5, 'line-dasharray': [2, 1.5] } });
  add({ id: 'draft-pts', type: 'circle', source: 'draft', filter: ['==', '$type', 'Point'],
        paint: { 'circle-radius': 7, 'circle-stroke-width': 3 } });

  applyTheme();
  styleAreas();
  const area = activeArea();
  if (area) fitToRing(area.ring);
  else if (lines.length) fitToPoints(lines.flat());
  showIdleStatus();
});

// Paint the map and the UI in the current theme ('light' or 'dark').
function applyTheme() {
  const name = currentTheme();
  const pal = PALETTES[name];
  document.documentElement.dataset.theme = name;
  document.querySelector('meta[name="theme-color"]').content = pal.ui;
  $('themeIcon').setAttribute('href', name === 'light' ? '#i-sun' : '#i-moon');
  if (!map.getLayer('tracks-core')) return;   // map not ready yet; the load handler calls this again
  const set = (id, paint) => {
    if (!map.getLayer(id)) return;
    for (const [k, v] of Object.entries(paint)) map.setPaintProperty(id, k, v);
  };
  for (const [id, paint] of Object.entries(pal.base)) set(id, paint);
  for (const l of map.getStyle().layers) if (l.id.startsWith('place_')) set(l.id, pal.place);
  for (const [id, paint] of Object.entries(pal.own)) set(id, paint);
}

// The active area is brighter than the others; other areas just show a faint outline.
function styleAreas() {
  if (!map.getLayer('area-fill')) return;
  const isActive = ['==', ['get', 'id'], activeAreaId ?? ''];
  map.setPaintProperty('area-fill', 'fill-opacity', ['case', isActive, 0.1, 0.04]);
  map.setPaintProperty('area-glow', 'line-opacity', ['case', isActive, 0.55, 0]);
  map.setPaintProperty('area-line', 'line-opacity', ['case', isActive, 1, 0.45]);
}

// ---------- GeoJSON for the map ----------
const toLngLat = ([lat, lng]) => [lng, lat];
const closeRing = ring => [...ring, ring[0]].map(toLngLat);

function tracksGeoJSON() {
  return {
    type: 'FeatureCollection',
    features: lines.filter(l => l.length > 1).map(l => ({
      type: 'Feature', properties: { kind: 'track' },
      geometry: { type: 'LineString', coordinates: l.map(toLngLat) },
    })),
  };
}
function areasGeoJSON() {
  return {
    type: 'FeatureCollection',
    features: areas.map(a => ({
      type: 'Feature', properties: { kind: 'area', id: a.id, name: a.name },
      geometry: { type: 'Polygon', coordinates: [closeRing(a.ring)] },
    })),
  };
}
// A world-sized shape with the active area cut out, used to dim everything outside it.
function maskGeoJSON() {
  const area = activeArea();
  if (!area) return { type: 'FeatureCollection', features: [] };
  const world = [[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]];
  let hole = closeRing(area.ring);
  if (Math.sign(ringArea(hole)) === Math.sign(ringArea(world))) hole = hole.reverse();
  return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [world, hole] } };
}
function draftGeoJSON() {
  const pts = draft.map(toLngLat);
  const features = pts.map(c => ({ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: c } }));
  if (pts.length >= 2) features.push({ type: 'Feature', properties: {},
    geometry: { type: 'LineString', coordinates: pts.length >= 3 ? [...pts, pts[0]] : pts } });
  if (pts.length >= 3) features.push({ type: 'Feature', properties: {},
    geometry: { type: 'Polygon', coordinates: [[...pts, pts[0]]] } });
  return { type: 'FeatureCollection', features };
}

// Redraw at most once per animation frame, however many fixes or taps come in.
let renderQueued = false;
function render() {
  if (renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(() => {
    renderQueued = false;
    map.getSource('tracks')?.setData(tracksGeoJSON());
    map.getSource('areas')?.setData(areasGeoJSON());
    map.getSource('mask')?.setData(maskGeoJSON());
    map.getSource('draft')?.setData(draftGeoJSON());
    styleAreas();
  });
}

function fitToPoints(pts) {
  if (!pts.length) return;
  const b = new maplibregl.LngLatBounds();
  for (const p of pts) b.extend(toLngLat(p));
  map.fitBounds(b, { padding: { top: 90, bottom: 140, left: 40, right: 40 }, maxZoom: 16, duration: 0 });
}
const fitToRing = ring => fitToPoints(ring);

// ---------- storage ----------
function load(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) || fallback; }
  catch { return fallback; }
}
function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(lines.filter(l => l.length > 1)));
    localStorage.setItem(AREAS_KEY, JSON.stringify(areas));
    if (activeAreaId) localStorage.setItem(ACTIVE_AREA_KEY, activeAreaId);
    else localStorage.removeItem(ACTIVE_AREA_KEY);
  } catch (e) { setStatus('Could not save: ' + e.message); }
}

// ---------- areas ----------
const activeArea = () => areas.find(a => a.id === activeAreaId) || null;

function setActiveArea(id) {
  activeAreaId = id;
  save(); render();
  const area = activeArea();
  if (area) setStatus(area.name); else hideStatus();
}

function startArea() {
  if (watchId !== null) setFollow(false);
  setMode('area');
  draft = [];
  render();
  hideStatus();
}

function finishArea() {
  if (draft.length < 3) {
    draft = []; render(); setMode(null);
    setStatus('An area needs at least 3 corners — nothing saved');
    return;
  }
  setMode(null);
  $('areaName').value = `Area ${areas.length + 1}`;
  openSheet(nameSheet);
  setTimeout(() => $('areaName').select(), 50);
}

function saveArea() {
  const name = $('areaName').value.trim() || `Area ${areas.length + 1}`;
  const area = { id: 'a' + Date.now().toString(36), name, ring: draft, created: Date.now() };
  areas.push(area);
  draft = [];
  closeSheets();
  setActiveArea(area.id);
  fitToRing(area.ring);
}

function discardArea() {
  draft = [];
  closeSheets(); render(); showIdleStatus();
}

function deleteActiveArea() {
  const area = activeArea();
  if (!area || !confirm(`Delete the area “${area.name}”? Your driven streets are kept.`)) return;
  areas = areas.filter(a => a !== area);
  closeSheets();
  setActiveArea(areas.at(-1)?.id ?? null);
}

// Tap an area (when not drawing) to make it the active one.
map.on('click', 'area-fill', e => {
  if (mode) return;
  const id = e.features[0]?.properties.id;
  if (id && id !== activeAreaId) setActiveArea(id);
});

// ---------- tracking ----------
function startTracking() {
  if (!('geolocation' in navigator)) return setStatus('This browser has no GPS access.');
  stopViewWatch();   // the recording watch takes over following
  watchId = navigator.geolocation.watchPosition(onFix, onGeoError, {
    enableHighAccuracy: true, maximumAge: 0, timeout: 20000,
  });
  requestWakeLock();
  setRecordingUI(true);
  setStatus('Waiting for GPS…');
}

function stopTracking() {
  if (watchId !== null) navigator.geolocation.clearWatch(watchId);
  watchId = null;
  startViewWatch();
  current = null;
  lastFix = null;
  releaseWakeLock();
  save();
  setRecordingUI(false);
  setStatus(`Stopped · ${distTotal()} marked in total`);
}

function onFix(pos) {
  const { latitude, longitude, accuracy } = pos.coords;
  const lngLat = [longitude, latitude];
  showMe(lngLat);
  if (follow) map.easeTo({ center: lngLat, zoom: Math.max(map.getZoom(), 16), duration: 600 });

  if (accuracy > MAX_ACCURACY_M) {
    setStatus(`Weak GPS signal (±${distSmall(accuracy)}) — not marking`);
    return;
  }

  const now = pos.timestamp;
  if (lastFix) {
    const d = distanceM(lastFix.lngLat, lngLat);
    if (d < MIN_STEP_M) return;
    if (d > MAX_JUMP_M || now - lastFix.time > MAX_GAP_MS) current = null;
  }

  if (!current) {
    current = [];
    lines.push(current);
  }
  current.push([+latitude.toFixed(6), +longitude.toFixed(6)]);
  render();
  lastFix = { lngLat, time: now };

  if (current.length % 5 === 0) save();
  setStatus(`Marking · ±${distSmall(accuracy)} · ${distTotal()} total`);
}

function onGeoError(err) {
  const msg = {
    1: 'Location permission denied. Enable it in your browser/phone settings.',
    2: 'Location unavailable.',
    3: 'GPS timed out — still trying…',
  }[err.code] || err.message;
  setStatus(msg);
  if (err.code === 1) stopTracking();
}

// Keep the screen on — most mobile browsers pause GPS when the screen locks.
async function requestWakeLock() {
  try { wakeLock = await navigator.wakeLock?.request('screen'); } catch { /* unsupported */ }
}
function releaseWakeLock() { wakeLock?.release?.(); wakeLock = null; }
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && watchId !== null) requestWakeLock();
  if (document.visibilityState === 'hidden') save();
});

// ---------- tapping the map while drawing ----------
map.on('click', e => {
  if (!mode) {
    // Tapping empty map, outside every area, clears the selection.
    const onArea = map.queryRenderedFeatures(e.point, { layers: ['area-fill'] }).length > 0;
    if (!onArea && activeAreaId) setActiveArea(null);
    return;
  }
  const pt = [+e.lngLat.lat.toFixed(6), +e.lngLat.lng.toFixed(6)];
  if (mode === 'area') {
    draft.push(pt);
    render();
    $('btnUndoPoint').classList.toggle('hidden', !draft.length);
  } else if (mode === 'street') {
    if (!drawLine) { drawLine = []; lines.push(drawLine); }
    drawLine.push(pt);
    render(); save();
  }
});

function setMode(next) {
  if (mode === 'street' && next !== 'street') { drawLine = null; cleanupEmpty(); save(); }
  mode = next;
  btnDraw.classList.toggle('on', !!mode);
  $('drawLbl').textContent = mode ? 'Done' : 'Area';
  map.getCanvas().style.cursor = mode ? 'crosshair' : '';
  $('btnUndoPoint').classList.toggle('hidden', mode !== 'area' || !draft.length);
  if (mode) setFollow(false);
}

function startStreetDraw() {
  closeSheets();
  setMode('street');
  setStatus('Tap along a street to mark it, then tap Done');
}

// ---------- helpers ----------
// Distance in meters between two [lng, lat] points (haversine).
function distanceM([lng1, lat1], [lng2, lat2]) {
  const R = 6371008.8, rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad, dLng = (lng2 - lng1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
// Signed area of a [lng, lat] ring (shoelace), only the sign is used.
function ringArea(ring) {
  let s = 0;
  for (let i = 1; i < ring.length; i++) s += (ring[i][0] - ring[i - 1][0]) * (ring[i][1] + ring[i - 1][1]);
  return s;
}
function totalKm() {
  let m = 0;
  for (const line of lines)
    for (let i = 1; i < line.length; i++) m += distanceM(toLngLat(line[i - 1]), toLngLat(line[i]));
  return m / 1000;
}
// Distance units: miles and feet by default, or kilometers and meters (set in the menu).
const UNITS_KEY = 'streetMarker.units';
let units = localStorage.getItem(UNITS_KEY) || 'mi';
const distTotal = () => units === 'km' ? `${totalKm().toFixed(1)} km` : `${(totalKm() * 0.621371).toFixed(1)} mi`;
const distSmall = m => units === 'km' ? `${Math.round(m)} m` : `${Math.round(m * 3.28084)} ft`;
function setUnits(u) {
  units = u;
  localStorage.setItem(UNITS_KEY, u);
  document.querySelectorAll('#unitSeg button').forEach(b => b.classList.toggle('on', b.dataset.units === u));
  if (!menu.classList.contains('hidden')) openMenu();   // refresh the total shown in the menu
}
function cleanupEmpty() {
  lines = lines.filter(l => l.length > 1 || l === current);
  render();
}
// The status pill only appears when there's something worth saying. While recording it stays
// up with live distance; anything else shows for a few seconds and fades away.
let statusTimer = null;
function setStatus(text) {
  statusEl.textContent = text;
  $('statusPill').classList.remove('quiet');
  clearTimeout(statusTimer);
  if (watchId === null) statusTimer = setTimeout(hideStatus, 3500);
}
function hideStatus() {
  clearTimeout(statusTimer);
  if (watchId === null) $('statusPill').classList.add('quiet');
}
const showIdleStatus = hideStatus;
function setRecordingUI(on) {
  btnTrack.classList.toggle('recording', on);
  btnTrack.setAttribute('aria-label', on ? 'Stop marking' : 'Start marking');
  $('trackLbl').textContent = on ? 'Stop' : 'Start';
  $('statusPill').classList.toggle('live', on);
}
// Follow is an on/off switch. On: jump to you and keep you centered, recording or not.
// Off (tap again, or drag the map): the map stays put, but your dot keeps moving.
function setFollow(on) {
  follow = on;
  btnFollow.classList.toggle('on', on);
  if (on) recenter();
}

// While the app is open (and not recording, which has its own watch) keep your dot up to date.
let viewWatch = null;
function startViewWatch() {
  if (viewWatch !== null || watchId !== null) return;
  if (!navigator.geolocation || !window.isSecureContext) return;
  viewWatch = navigator.geolocation.watchPosition(pos => {
    const lngLat = [pos.coords.longitude, pos.coords.latitude];
    showMe(lngLat);
    if (follow) map.easeTo({ center: lngLat, duration: 600 });
  }, () => {}, { enableHighAccuracy: true, maximumAge: 5000 });
}
function stopViewWatch() {
  if (viewWatch !== null) navigator.geolocation.clearWatch(viewWatch);
  viewWatch = null;
}

// Fly to the user's spot. Uses the last known position right away, then refreshes it.
function recenter() {
  const fly = lngLat => map.easeTo({ center: lngLat, zoom: Math.max(map.getZoom(), 16), duration: 600 });
  if (here) fly(here);
  if (!navigator.geolocation || !window.isSecureContext) {
    setStatus('Location needs a secure (https) link: open the app from its GitHub Pages address');
    setFollow(false);
    return;
  }
  navigator.geolocation.getCurrentPosition(
    pos => {
      const lngLat = [pos.coords.longitude, pos.coords.latitude];
      showMe(lngLat);
      if (follow) fly(lngLat);
    },
    err => {
      if (here) return;   // we already moved to the last known spot
      setStatus(err.code === err.PERMISSION_DENIED
        ? 'Location is blocked: allow it for this site in Settings'
        : 'Couldn’t find your location. Try again outside');
      setFollow(false);
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 },
  );
}

// ---------- sheets ----------
function openSheet(sheet) {
  closeSheets();
  sheet.classList.remove('hidden');
  scrim.classList.remove('hidden');
}
function closeSheets() {
  menu.classList.add('hidden');
  nameSheet.classList.add('hidden');
  installSheet.classList.add('hidden');
  scrim.classList.add('hidden');
}
function openMenu() {
  $('menuStats').textContent = `${distTotal()} marked · ${areas.length} area${areas.length === 1 ? '' : 's'}`;
  const area = activeArea();
  $('areaSection').classList.toggle('hidden', !area);
  $('installSection').classList.toggle('hidden', isInstalled());
  if (area) {
    $('zoomAreaLbl').textContent = `Show ${area.name}`;
    $('deleteAreaLbl').textContent = `Delete ${area.name}`;
  }
  openSheet(menu);
}

// ---------- buttons ----------
const $ = id => document.getElementById(id);
const btnTrack = $('btnTrack'), btnFollow = $('btnFollow'), btnDraw = $('btnDraw');
const statusEl = $('status'), menu = $('menu'), nameSheet = $('nameSheet'), scrim = $('scrim');
const installSheet = $('installSheet');

btnTrack.onclick = () => (watchId === null ? startTracking() : stopTracking());
btnFollow.onclick = () => setFollow(!follow);
btnDraw.onclick = () => {
  if (mode === 'area') finishArea();
  else if (mode === 'street') { setMode(null); setStatus('Street saved'); }
  else startArea();
};
$('btnUndoPoint').onclick = () => {
  draft.pop(); render();
  $('btnUndoPoint').classList.toggle('hidden', !draft.length);
};
$('btnMenu').onclick = openMenu;
scrim.onclick = () => { if (nameSheet.classList.contains('hidden')) closeSheets(); };
map.on('dragstart', () => setFollow(false));
$('btnZoomIn').onclick = () => map.zoomIn();
$('btnZoomOut').onclick = () => map.zoomOut();

// iOS Safari ignores user-scalable=no, so block its page-zoom gestures directly:
// pinching anywhere should zoom the map, never the whole app.
for (const ev of ['gesturestart', 'gesturechange', 'gestureend'])
  document.addEventListener(ev, e => e.preventDefault(), { passive: false });
let lastTouchEnd = 0;
document.addEventListener('touchend', e => {   // no double-tap page zoom on the buttons
  if (e.timeStamp - lastTouchEnd < 300 && !e.target.closest('#map')) e.preventDefault();
  lastTouchEnd = e.timeStamp;
}, { passive: false });

$('btnAreaSave').onclick = saveArea;
$('btnAreaDiscard').onclick = discardArea;
$('areaName').onkeydown = e => { if (e.key === 'Enter') saveArea(); };
$('btnZoomArea').onclick = () => { closeSheets(); fitToRing(activeArea().ring); };
$('btnDeleteArea').onclick = deleteActiveArea;
$('btnStreetDraw').onclick = startStreetDraw;

$('btnUndo').onclick = () => {
  const removed = lines.pop();
  if (removed === current) current = null;
  if (removed === drawLine) drawLine = null;
  render(); save(); closeSheets();
};

$('btnClear').onclick = () => {
  if (!confirm('Erase every marked street and area? This cannot be undone.')) return;
  lines = []; areas = []; activeAreaId = null; current = null; drawLine = null;
  render(); save(); closeSheets();
  setStatus('Cleared');
};

$('btnExport').onclick = () => {
  const backup = {
    type: 'FeatureCollection',
    features: [...areasGeoJSON().features, ...tracksGeoJSON().features],
  };
  const blob = new Blob([JSON.stringify(backup)], { type: 'application/geo+json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `streets-${new Date().toISOString().slice(0, 10)}.geojson`;
  a.click();
  URL.revokeObjectURL(a.href);
  closeSheets();
};

$('fileImport').onchange = async e => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    const feats = data.features || [];
    const imported = feats
      .filter(f => f.geometry?.type === 'LineString')
      .map(f => f.geometry.coordinates.map(([lng, lat]) => [lat, lng]));
    const importedAreas = feats
      .filter(f => f.geometry?.type === 'Polygon')
      .map((f, i) => ({
        id: f.properties?.id || 'a' + (Date.now() + i).toString(36),
        name: f.properties?.name || `Area ${areas.length + i + 1}`,
        ring: f.geometry.coordinates[0].slice(0, -1).map(([lng, lat]) => [lat, lng]),
      }))
      .filter(a => !areas.some(b => b.id === a.id));
    lines.push(...imported);
    areas.push(...importedAreas);
    if (!activeAreaId && areas.length) activeAreaId = areas[0].id;
    render(); save();
    setStatus(`Imported ${imported.length} streets, ${importedAreas.length} areas`);
  } catch (err) {
    setStatus('Import failed: ' + err.message);
  }
  e.target.value = '';
  closeSheets();
};

// ---------- light / dark ----------
function currentTheme() {
  if (themePref !== 'auto') return themePref;
  return isDaylight(new Date(), here) ? 'light' : 'dark';
}
// Is the sun up at [lng, lat]? Standard sunrise equation, good to a few minutes.
// Without a location yet, assume 7am–7pm local time.
function isDaylight(date, lngLat) {
  if (!lngLat) { const h = date.getHours(); return h >= 7 && h < 19; }
  const [lng, lat] = lngLat, rad = Math.PI / 180;
  const y = date.getUTCFullYear();
  const day = (Date.UTC(y, date.getUTCMonth(), date.getUTCDate()) - Date.UTC(y, 0, 0)) / 864e5;
  const decl = -23.44 * Math.cos(rad * 360 / 365 * (day + 10));
  const cosH = (Math.sin(-0.83 * rad) - Math.sin(lat * rad) * Math.sin(decl * rad))
             / (Math.cos(lat * rad) * Math.cos(decl * rad));
  if (cosH <= -1) return true;           // midnight sun
  if (cosH >= 1) return false;           // polar night
  const halfDayMin = 4 * Math.acos(cosH) / rad;
  const B = rad * 360 / 365 * (day - 81);
  const eqOfTime = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);
  const solarNoonUtcMin = 720 - 4 * lng - eqOfTime;
  const nowUtcMin = date.getUTCHours() * 60 + date.getUTCMinutes();
  const fromNoon = ((nowUtcMin - solarNoonUtcMin) % 1440 + 2160) % 1440 - 720;
  return Math.abs(fromNoon) < halfDayMin;
}
function setThemePref(pref) {
  themePref = pref;
  localStorage.setItem(THEME_KEY, pref);
  applyTheme();
  document.querySelectorAll('#themeSeg button')
    .forEach(b => b.classList.toggle('on', b.dataset.theme === pref));
}
$('btnTheme').onclick = () => {
  setThemePref(currentTheme() === 'light' ? 'dark' : 'light');
  setStatus(`${themePref === 'light' ? 'Light' : 'Dark'} map`);
};
document.querySelectorAll('#themeSeg button').forEach(b => { b.onclick = () => setThemePref(b.dataset.theme); });
document.querySelectorAll('#unitSeg button').forEach(b => { b.onclick = () => setUnits(b.dataset.units); });
setUnits(units);
setInterval(() => { if (themePref === 'auto') applyTheme(); }, 5 * 60_000);
setThemePref(themePref);

// ---------- install as an app (PWA) ----------
const isInstalled = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
let installPrompt = null;   // Android/Chrome hands us this; iPhone never does
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installPrompt = e; });
addEventListener('appinstalled', () => { installPrompt = null; setStatus('Installed — open Streets from your home screen'); });

$('btnInstall').onclick = async () => {
  if (installPrompt) {
    closeSheets();
    installPrompt.prompt();
    await installPrompt.userChoice;
    installPrompt = null;
    return;
  }
  const android = /android/i.test(navigator.userAgent);
  $('stepsIos').classList.toggle('hidden', android);
  $('stepsAndroid').classList.toggle('hidden', !android);
  openSheet(installSheet);
};
$('btnInstallDone').onclick = closeSheets;

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
// Ask the browser not to clear our data when storage runs low (granted automatically once installed).
navigator.storage?.persist?.();

// At startup, follow you if there's nothing of yours to show yet; otherwise show your streets
// and area, and just put the dot on the map.
setFollow(!lines.length && !activeArea());
startViewWatch();
// Stop using GPS while the app is in the background (unless recording), and resume on return.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') stopViewWatch(); else startViewWatch();
});
