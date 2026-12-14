(function () {
'use strict';
var DATA;
try { DATA = window.BB_DATA || JSON.parse(document.getElementById('bb-data').textContent); } catch (err) { return; }
const doc = document, NS = 'http://www.w3.org/2000/svg';
const $ = (s, r) => (r || doc).querySelector(s);
const $$ = (s, r) => Array.from((r || doc).querySelectorAll(s));
const ROUTES = ['red', 'blue', 'green'];
const RNAME = {red: 'Red Route', blue: 'Blue Route', green: 'Green Link'};
const RSHORT = {red: 'Red', blue: 'Blue', green: 'Green'};
const CAT = {attraction: ['Atraksi', 'i-star'], landmark: ['Landmark', 'i-landmark'], dining: ['Kuliner', 'i-food'], shopping: ['Belanja', 'i-bag']};
const TRANSFER = new Set([1, 2, 3, 4, 14, 20]);
const REDUCED = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
const COARSE = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
const OX = DATA.origin[0], OY = DATA.origin[1], WORLD = 256 * Math.pow(2, DATA.z);
const MPU = 156543.03392 * Math.cos(51.508 * Math.PI / 180) / Math.pow(2, DATA.z);
const WALK = 75, REL = 1.8, BOARD = 4;
const WAIT = {red: DATA.routeInfo.red.wait, blue: DATA.routeInfo.blue.wait, green: DATA.routeInfo.green.wait};
const FREQ = {red: '15–30 menit', blue: '30 menit', green: '45 menit'};
const LOOP_T = {red: '2 jam 30 menit', blue: '3 jam 35 menit', green: '1 jam 10 menit'};
const K_MIN = 0.03, K_MAX = 3.2;
const ROUTE_W = {z0: 2.6, z1: 3.4, z2: 4.2, z3: 5.2};

/* ---------- helpers */
function hm(s) { const p = String(s).split(':'); return (+p[0]) * 60 + (+p[1]); }
function fmt(m) { m = Math.round(m); m = ((m % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }
function dur(m) { m = Math.max(1, Math.round(m)); return m < 60 ? m + ' mnt' : Math.floor(m / 60) + ' j ' + (m % 60) + ' mnt'; }
function fmtM(m) { return m < 1000 ? (Math.round(m / 10) * 10) + '\u00a0m' : (m / 1000).toFixed(1).replace('.', ',') + '\u00a0km'; }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c])); }
function norm(s) { return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
function dec(a) { const o = []; let x = 0, y = 0; for (let i = 0; i < a.length; i += 2) { x += a[i]; y += a[i + 1]; o.push([x, y]); } return o; }
function svgEl(tag, attrs, parent) { const e = doc.createElementNS(NS, tag); if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; }
function ic(id, cls) { return '<svg class="ic' + (cls ? ' ' + cls : '') + '" aria-hidden="true"><use href="#' + id + '"/></svg>'; }
function hav(a, b) { const R = 6371008.8, r = Math.PI / 180; const dLa = (b.lat - a.lat) * r, dLo = (b.lon - a.lon) * r; const s = Math.sin(dLa / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.min(1, Math.sqrt(s))); }
function toXY(lat, lon) { const s = Math.sin(lat * Math.PI / 180); return [(lon + 180) / 360 * WORLD - OX, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * WORLD - OY]; }
function toLL(x, y) { const X = (x + OX) / WORLD, Y = (y + OY) / WORLD; return [Math.atan(Math.sinh(Math.PI * (1 - 2 * Y))) * 180 / Math.PI, X * 360 - 180]; }
function clampK(k) { return Math.max(K_MIN, Math.min(K_MAX, k)); }
function pathD(pts) { let s = ''; for (let i = 0; i < pts.length; i++) s += (i ? 'L' : 'M') + pts[i][0].toFixed(1) + ' ' + pts[i][1].toFixed(1); return s; }
function ringD(rings) { return rings.map(r => { const p = dec(r); return 'M' + p.map(q => q[0] + ' ' + q[1]).join('L') + 'Z'; }).join(''); }
function lineD(lines) { return lines.map(r => 'M' + dec(r).map(q => q[0] + ' ' + q[1]).join('L')).join(''); }

/* ---------- London time */
const LDN = new Intl.DateTimeFormat('en-GB', {timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZoneName: 'short'});
const LDN_DATE = new Intl.DateTimeFormat('id-ID', {timeZone: 'Europe/London', weekday: 'short', day: 'numeric', month: 'short'});
const LDN_STAMP = new Intl.DateTimeFormat('id-ID', {timeZone: 'Europe/London', day: 'numeric', month: 'short', year: 'numeric'});
function londonParts(d) { const p = {}; LDN.formatToParts(d || new Date()).forEach(x => { p[x.type] = x.value; }); return p; }
function londonNow() { const p = londonParts(); return (+p.hour % 24) * 60 + (+p.minute); }

/* ---------- storage */
const STORE_KEY = 'bigbus-london-peta-v1';
let store = {here: null, stamps: [], legend: true};
try { const raw = window.localStorage.getItem(STORE_KEY); if (raw) store = Object.assign(store, JSON.parse(raw)); } catch (e) { /* storage unavailable */ }
function save() { try { window.localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch (e) { /* ignore */ } }

/* ---------- data model */
const phys = n => DATA.alias[n] || n;
const STOPS = DATA.stops;
const S = new Map();
STOPS.forEach(s => { s.kind = 'stop'; s.routes = ROUTES.filter(r => s.nums[r] != null); s.label = Math.min.apply(null, Object.values(s.nums)); s.tr = TRANSFER.has(s.id); S.set(s.id, s); });
STOPS.sort((a, b) => a.label - b.label);
const SEQ = {}, IDX = {}, LEGS = {};
ROUTES.forEach(r => {
  SEQ[r] = DATA.seq[r].map(phys);
  IDX[r] = new Map(SEQ[r].map((id, i) => [id, i]));
  LEGS[r] = DATA.routes[r].map((L, i) => ({r: r, i: i, from: phys(L.a), to: phys(L.b), min: L.min, m: L.m, pts: dec(L.p), op: null}));
});
const GDEP = DATA.greenDeparts.map(hm);
const PLACES = DATA.places;
Object.keys(PLACES).forEach(k => { PLACES[k].kind = 'place'; PLACES[k].id = k; });
PLACES.hotel.short = 'Hilton'; PLACES.bigben.short = 'Big Ben';
const POIS = DATA.pois;
POIS.forEach((p, i) => { p.kind = 'poi'; p.id = i; });
const POI_BY_NAME = new Map(POIS.map(p => [p.name, p]));
const TOURS = new Set(DATA.tours);
function ring(routes) {
  const c = routes.map(r => 'var(--' + r + ')');
  if (c.length === 1) return c[0];
  const step = 100 / c.length;
  return 'conic-gradient(' + c.map((x, i) => x + ' ' + (i * step).toFixed(1) + '% ' + ((i + 1) * step).toFixed(1) + '%').join(',') + ')';
}
STOPS.forEach(s => { s.ring = ring(s.routes); });
function numsLabel(s) { const v = []; s.routes.forEach(r => { if (v.indexOf(s.nums[r]) < 0) v.push(s.nums[r]); }); return v.join('/'); }
function badges(s, sm) { return s.routes.map(r => '<span class="rb ' + r + (sm ? ' sm' : '') + '">' + RSHORT[r] + ' ' + s.nums[r] + '</span>').join(''); }
function stopTitle(s, r) { return 'Halte ' + (r ? s.nums[r] : s.label) + ' · ' + s.name; }

/* walking distance with measured overrides */
const WALK_OVR = {};
function nodeKey(p) { return p.kind === 'stop' ? 's' + p.id : p.kind === 'place' ? 'p' + p.id : null; }
Object.keys(DATA.walk).forEach(k => { const ab = k.split('-').map(x => /^\d+$/.test(x) ? 's' + x : 'p' + x); WALK_OVR[ab[0] + '>' + ab[1]] = DATA.walk[k]; WALK_OVR[ab[1] + '>' + ab[0]] = DATA.walk[k]; });
function walkM(a, b) { const ka = nodeKey(a), kb = nodeKey(b); if (ka && kb && WALK_OVR[ka + '>' + kb] != null) return WALK_OVR[ka + '>' + kb]; return hav(a, b) * 1.3; }
const NEAR_STOPS = new Map();
STOPS.forEach(a => { const arr = []; STOPS.forEach(b => { if (a !== b) { const m = walkM(a, b); if (m <= 650) arr.push([b, m]); } }); NEAR_STOPS.set(a.id, arr); });
function nearestStops(p, n, maxM) { return STOPS.map(s => [s, walkM(p, s)]).filter(x => x[1] <= (maxM || 1e9)).sort((a, b) => a[1] - b[1]).slice(0, n); }

/* ---------- DOM refs */
const mapEl = $('#map'), world = $('#world'), markersEl = $('#markers');
const gRoutes = $('#g-routes'), gChev = $('#g-chev'), gLabels = $('#g-labels'), gLead = $('#g-leaders'), gWalk = $('#g-walk');
const panel = $('#panel');
let W = 0, H = 0, zcls = 'z1';
const view = {k: 0.09, tx: 0, ty: 0};
const routeOn = {red: true, blue: true, green: true};
const catOn = {attraction: true, landmark: true, dining: true, shopping: true};

/* ---------- base map */
(function buildBase() {
  const B = DATA.base;
  B.parks.forEach(p => svgEl('path', {d: ringD(p), class: 'park', 'fill-rule': 'evenodd'}, $('#g-parks')));
  B.water.forEach(p => svgEl('path', {d: ringD(p), class: 'water', 'fill-rule': 'evenodd'}, $('#g-water')));
  const rd = lineD(B.river);
  svgEl('path', {d: rd, class: 'river-edge', 'stroke-width': (B.riverWidth + 16).toFixed(0)}, $('#g-river'));
  svgEl('path', {d: rd, class: 'river', 'stroke-width': B.riverWidth}, $('#g-river'));
  B.plazas.forEach(p => svgEl('path', {d: ringD(p), class: 'plaza', 'fill-rule': 'evenodd'}, $('#g-plazas')));
  const sd = lineD(B.streets);
  svgEl('path', {d: sd, class: 'streets-edge'}, $('#g-streets'));
  svgEl('path', {d: sd, class: 'streets'}, $('#g-streets'));
  B.buildings.forEach(p => svgEl('path', {d: ringD(p), class: 'bld', 'fill-rule': 'evenodd'}, $('#g-bld')));
})();
const legEls = {};
['blue', 'red', 'green'].forEach(r => {
  const g = svgEl('g', {class: 'route r-' + r}, gRoutes);
  legEls[r] = LEGS[r].map(L => svgEl('path', {class: 'leg ' + r}, g));
});

/* ---------- labels */
const labels = [];
function addLabel(kind, text, x, y, o) { const t = svgEl('text', {class: 'lbl ' + kind}, gLabels); t.textContent = text; const L = Object.assign({el: t, kind: kind, text: text, x: x, y: y, a: 0, w: 0, h: 12}, o || {}); labels.push(L); return L; }
const riverLines = DATA.base.river.map(dec);
function riverAngle(x, y) {
  let best = 1e18, ang = 0, px = x, py = y;
  riverLines.forEach(l => { for (let i = 1; i < l.length; i++) { const ax = l[i - 1][0], ay = l[i - 1][1], bx = l[i][0], by = l[i][1]; const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1; let t = ((x - ax) * dx + (y - ay) * dy) / L2; t = Math.max(0, Math.min(1, t)); const qx = ax + t * dx, qy = ay + t * dy, d = (qx - x) ** 2 + (qy - y) ** 2; if (d < best) { best = d; px = qx; py = qy; ang = Math.atan2(dy, dx) * 180 / Math.PI; } } });
  if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
  return [px, py, ang];
}
DATA.labels.river.forEach(p => { const r = riverAngle(p[0], p[1]); addLabel('river', 'River Thames', r[0], r[1], {a: r[2], prio: 0, minK: 0}); });
DATA.labels.areas.forEach(p => addLabel('area', p[0], p[1], p[2], {prio: 1, minK: 0.05, maxK: 1.3}));
DATA.labels.parks.forEach(p => addLabel('park', p[0], p[1], p[2], {prio: 2, minK: 0.085}));
DATA.labels.roads.forEach(p => addLabel('road', p[0], 0, 0, {prio: 3, minK: 0.26, pts: dec(p[1])}));
labels.sort((a, b) => a.prio - b.prio);

/* ---------- markers */
const markers = [];
function addMarker(el, x, y, kind, ref) { markersEl.appendChild(el); const m = {el: el, x: x, y: y, dx: 0, dy: 0, kind: kind, ref: ref, hidden: false}; markers.push(m); return m; }
POIS.forEach(p => {
  const b = doc.createElement('button'); b.type = 'button'; b.className = 'mk poi cat-' + p.cat; b.tabIndex = -1;
  b.dataset.act = 'poi'; b.dataset.id = p.id; b.setAttribute('aria-label', p.name + ' (' + CAT[p.cat][0] + ')');
  b.innerHTML = ic(CAT[p.cat][1]) + '<span class="nm">' + esc(p.name) + '</span>';
  p.m = addMarker(b, p.x, p.y, 'poi', p);
});
['westminster_tube', 'euston_tube', 'bigben', 'hotel'].forEach(k => {
  const p = PLACES[k]; const tube = /_tube$/.test(k);
  const b = doc.createElement('button'); b.type = 'button'; b.className = 'mk place ' + (tube ? 'tube' : k);
  b.dataset.act = 'place'; b.dataset.id = k; b.setAttribute('aria-label', p.name);
  if (tube) b.tabIndex = -1;
  b.innerHTML = '<span class="pin">' + ic(tube ? 'i-train' : k === 'hotel' ? 'i-bed' : 'i-tower') + '</span><span class="nm">' + esc(tube ? p.name : (k === 'hotel' ? 'Hilton London Euston' : 'Big Ben')) + '</span>';
  p.m = addMarker(b, p.x, p.y, 'place', p);
});
STOPS.forEach(s => {
  const b = doc.createElement('button'); b.type = 'button'; b.className = 'mk stop' + (s.tr ? ' tr' : '');
  b.dataset.act = 'stop'; b.dataset.id = s.id; b.style.setProperty('--ring', s.ring);
  b.setAttribute('aria-label', 'Halte ' + numsLabel(s) + ', ' + s.name + '. ' + s.routes.map(r => RNAME[r]).join(', ') + (s.tr ? '. Titik transfer.' : ''));
  b.dataset.here = 'Anda di sini';
  b.innerHTML = '<span class="dot"><b>' + s.label + '</b></span><span class="nm">' + esc(s.name) + '</span>';
  s.m = addMarker(b, s.x, s.y, 'stop', s);
});
const pickEl = doc.createElement('div'); pickEl.className = 'pick'; pickEl.innerHTML = '<span></span>'; pickEl.hidden = true;
const pickM = addMarker(pickEl, 0, 0, 'pick', null);
const meEl = doc.createElement('div'); meEl.className = 'me'; meEl.innerHTML = '<span></span>'; meEl.hidden = true;
const meM = addMarker(meEl, 0, 0, 'me', null);

/* ---------- rendering */
let markerK = -1, offK = 0, offZ = '', rafPending = false, settleTimer = 0, anim = 0;
function zoomClass(k) { return k < 0.06 ? 'z0' : k < 0.12 ? 'z1' : k < 0.34 ? 'z2' : 'z3'; }
function requestRender() { if (rafPending) return; rafPending = true; requestAnimationFrame(() => { rafPending = false; applyView(); }); }
function applyView() {
  const k = view.k;
  world.setAttribute('transform', 'matrix(' + k + ' 0 0 ' + k + ' ' + view.tx.toFixed(2) + ' ' + view.ty.toFixed(2) + ')');
  markersEl.style.transform = 'translate3d(' + view.tx.toFixed(2) + 'px,' + view.ty.toFixed(2) + 'px,0)';
  const z = zoomClass(k);
  if (z !== zcls) { mapEl.classList.remove(zcls); mapEl.classList.add(z); zcls = z; }
  if (k !== markerK) { markers.forEach(m => { m.dx = 0; m.dy = 0; }); layoutMarkers(); markerK = k; }
  updateRoutes(false);
  clearTimeout(settleTimer); settleTimer = setTimeout(settle, 130);
}
function layoutMarkers() { const k = view.k; for (const m of markers) { if (m.hidden) continue; m.el.style.transform = 'translate3d(' + (m.x * k + m.dx).toFixed(1) + 'px,' + (m.y * k + m.dy).toFixed(1) + 'px,0)'; } }
function offsetPts(pts, d) {
  const n = pts.length, out = new Array(n); let pnx = 0, pny = 0;
  for (let i = 0; i < n; i++) {
    let n1x = 0, n1y = 0, n2x = 0, n2y = 0, h1 = false, h2 = false;
    if (i > 0) { const dx = pts[i][0] - pts[i - 1][0], dy = pts[i][1] - pts[i - 1][1], L = Math.hypot(dx, dy); if (L > 1e-6) { n1x = dy / L; n1y = -dx / L; h1 = true; } }
    if (i < n - 1) { const dx = pts[i + 1][0] - pts[i][0], dy = pts[i + 1][1] - pts[i][1], L = Math.hypot(dx, dy); if (L > 1e-6) { n2x = dy / L; n2y = -dx / L; h2 = true; } }
    let mx, my;
    if (h1 && h2) { mx = n1x + n2x; my = n1y + n2y; const L = Math.hypot(mx, my); if (L < 1e-6) { mx = n2x; my = n2y; } else { mx /= L; my /= L; const c = mx * n2x + my * n2y; const s = Math.min(2.2, 1 / Math.max(c, 0.45)); mx *= s; my *= s; } }
    else if (h1) { mx = n1x; my = n1y; } else if (h2) { mx = n2x; my = n2y; } else { mx = pnx; my = pny; }
    pnx = mx; pny = my; out[i] = [pts[i][0] + mx * d, pts[i][1] + my * d];
  }
  return out;
}
function updateRoutes(force) {
  const k = view.k;
  if (!force && offK && Math.abs(Math.log(k / offK)) < (anim || pinch ? 0.22 : 0.06) && offZ === zcls) return;
  offK = k; offZ = zcls; const w = ROUTE_W[zcls];
  const off = {red: w * 0.6, blue: w * 1.85, green: w * 0.6};
  ROUTES.forEach(r => { const d = off[r] / k; LEGS[r].forEach((L, i) => { L.op = offsetPts(L.pts, d); legEls[r][i].setAttribute('d', pathD(L.op)); }); });
}
function viewRectW(m) { const k = view.k; return [(-view.tx - m) / k, (-view.ty - m) / k, (W - view.tx + m) / k, (H - view.ty + m) / k]; }
function inR(x, y, r) { return x >= r[0] && x <= r[2] && y >= r[1] && y <= r[3]; }
function settle() {
  if (anim || pinch) { clearTimeout(settleTimer); settleTimer = setTimeout(settle, 130); return; }
  mapEl.classList.remove('zooming');
  updateRoutes(true); declutter(); drawChevrons(); placeLabels(); updateScale();
}
const chevPool = [];
function drawChevrons() {
  let used = 0; const k = view.k;
  if (k >= 0.1) {
    const step = 165 / k, vr = viewRectW(40), sc = (1 / k).toFixed(5);
    ROUTES.forEach(r => {
      if (!routeOn[r]) return; let carry = step * 0.5;
      LEGS[r].forEach(L => {
        const p = L.op || L.pts; const dim = planActive && !L.hi;
        for (let i = 1; i < p.length; i++) {
          const dx = p[i][0] - p[i - 1][0], dy = p[i][1] - p[i - 1][1], len = Math.hypot(dx, dy); let pos = carry;
          while (pos < len) {
            const x = p[i - 1][0] + dx * pos / len, y = p[i - 1][1] + dy * pos / len;
            if (used < 600 && inR(x, y, vr)) {
              let c = chevPool[used]; if (!c) { c = svgEl('path', {d: 'M-2.4 -2.8L1.6 0L-2.4 2.8'}, gChev); chevPool.push(c); }
              c.setAttribute('transform', 'translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ') rotate(' + (Math.atan2(dy, dx) * 180 / Math.PI).toFixed(1) + ') scale(' + sc + ')');
              c.setAttribute('class', dim ? 'chev dimc' : 'chev'); c.style.display = ''; used++;
            }
            pos += step;
          }
          carry = pos - len;
        }
      });
    });
  }
  for (let i = used; i < chevPool.length; i++) chevPool[i].style.display = 'none';
}
function markerR() { return {z0: COARSE ? 7.5 : 6, z1: 10, z2: 12.5, z3: 14.5}[zcls]; }
function declutter() {
  const k = view.k, r = markerR(), need = 2 * r + 1.5;
  const arr = STOPS.filter(s => !s.m.hidden).map(s => ({s: s, x: s.x * k, y: s.y * k, ox: s.x * k, oy: s.y * k}));
  const rects = [];
  ['hotel', 'bigben'].forEach(id => { const p = PLACES[id]; if (!p.m || p.m.hidden || zcls === 'z0') return; const x = p.x * k, y = p.y * k; rects.push([x - 18, y - 47, x + 18, y - 4]); const nm = p.m.el.querySelector('.nm'); const lw = nm && nm.offsetWidth ? nm.offsetWidth : 120; rects.push([x + 18, y - 40, x + 22 + lw, y - 13]); });
  for (let it = 0; it < 14; it++) {
    let moved = false;
    arr.forEach(a => { rects.forEach(q => { const cx = Math.max(q[0], Math.min(a.x, q[2])), cy = Math.max(q[1], Math.min(a.y, q[3])); const dx = a.x - cx, dy = a.y - cy, d = Math.hypot(dx, dy); if (d >= r + 1) return; moved = true;
      if (d > 0.01) { a.x += dx / d * (r + 1 - d); a.y += dy / d * (r + 1 - d); }
      else { const opts = [[a.x - q[0] + r + 1, -1, 0], [q[2] - a.x + r + 1, 1, 0], [a.y - q[1] + r + 1, 0, -1], [q[3] - a.y + r + 1, 0, 1]].sort((u, v) => u[0] - v[0]); a.x += opts[0][1] * opts[0][0]; a.y += opts[0][2] * opts[0][0]; } }); });
    for (let i = 0; i < arr.length; i++) for (let j = i + 1; j < arr.length; j++) {
      const a = arr[i], b = arr[j]; let dx = a.x - b.x, dy = a.y - b.y; const d = Math.hypot(dx, dy);
      if (d >= need) continue;
      if (d < 0.01) { const ang = (a.s.id * 2.39996) % (2 * Math.PI); dx = Math.cos(ang); dy = Math.sin(ang); } else { dx /= d; dy /= d; }
      const push = (need - d) / 2 + 0.05; a.x += dx * push; a.y += dy * push; b.x -= dx * push; b.y -= dy * push; moved = true;
    }
    if (!moved) break;
  }
  while (gLead.firstChild) gLead.removeChild(gLead.firstChild);
  arr.forEach(o => {
    o.s.m.dx = o.x - o.ox; o.s.m.dy = o.y - o.oy;
    o.s.m.el.classList.toggle('crowd', Math.hypot(o.s.m.dx, o.s.m.dy) > 2.5);
    if (Math.hypot(o.s.m.dx, o.s.m.dy) > 2.5) {
      svgEl('line', {x1: o.s.x, y1: o.s.y, x2: o.s.x + o.s.m.dx / k, y2: o.s.y + o.s.m.dy / k, class: 'leader'}, gLead);
      svgEl('circle', {cx: o.s.x, cy: o.s.y, r: (2.4 / k).toFixed(2), class: 'leader-dot'}, gLead);
    }
  });
  layoutMarkers();
}
function placeLabels() {
  const k = view.k, boxes = [], vx0 = -view.tx, vy0 = -view.ty;
  const r = markerR();
  STOPS.forEach(s => { if (!s.m.hidden) { const x = s.x * k + s.m.dx - vx0, y = s.y * k + s.m.dy - vy0; boxes.push([x - r, y - r, x + r, y + r]); } });
  ['hotel', 'bigben'].forEach(id => { const p = PLACES[id]; const x = p.x * k - vx0, y = p.y * k - vy0; boxes.push([x - 18, y - 46, x + 150, y + 4]); });
  const hit = b => { for (const q of boxes) if (b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]) return true; return false; };
  for (const L of labels) {
    let show = k >= (L.minK || 0) && k <= (L.maxK || 99);
    if (!L.w && show) { try { L.w = L.el.getComputedTextLength(); } catch (e) { L.w = 0; } if (!L.w) L.w = L.text.length * 7; L.h = L.kind === 'river' ? 15 : 13; }
    let x = L.x, y = L.y, a = L.a;
    if (show && L.kind === 'road') {
      let best = null, bl = 0; const p = L.pts;
      for (let i = 1; i < p.length; i++) { const dx = p[i][0] - p[i - 1][0], dy = p[i][1] - p[i - 1][1], len = Math.hypot(dx, dy) * k; if (len > bl) { const mx = (p[i][0] + p[i - 1][0]) / 2 * k - vx0, my = (p[i][1] + p[i - 1][1]) / 2 * k - vy0; if (mx > 20 && my > 20 && mx < W - 20 && my < H - 20) { bl = len; best = i; } } }
      if (best == null || bl < L.w + 26) show = false;
      else { const p0 = p[best - 1], p1 = p[best]; x = (p0[0] + p1[0]) / 2; y = (p0[1] + p1[1]) / 2; a = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]) * 180 / Math.PI; if (a > 90) a -= 180; if (a < -90) a += 180; }
    }
    if (show) {
      const sx = x * k - vx0, sy = y * k - vy0;
      if (sx < -400 || sy < -100 || sx > W + 400 || sy > H + 100) show = false;
      else {
        const rad = a * Math.PI / 180, c = Math.abs(Math.cos(rad)), s = Math.abs(Math.sin(rad));
        const hx = (L.w / 2) * c + (L.h / 2) * s + 3, hy = (L.w / 2) * s + (L.h / 2) * c + 2;
        const b = [sx - hx, sy - hy, sx + hx, sy + hy];
        if (b[0] < 2 || b[1] < 2 || b[2] > W - 2 || b[3] > H - 2 || hit(b)) show = false; else { boxes.push(b); L.el.setAttribute('transform', 'translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ') rotate(' + a.toFixed(1) + ') scale(' + (1 / k).toFixed(5) + ')'); }
      }
    }
    L.el.classList.toggle('hide', !show);
  }
}
const NICE = [20, 50, 100, 200, 250, 500, 1000, 2000, 5000];
function updateScale() { const mpp = MPU / view.k; let best = NICE[0]; for (const n of NICE) { if (n / mpp <= 120) best = n; } $('#scale-bar').style.width = (best / mpp).toFixed(0) + 'px'; $('#scale-text').textContent = best >= 1000 ? (best / 1000) + ' km' : best + ' m'; }

/* ---------- view control */
const SHEET_MQ = window.matchMedia('(max-width: 860px) and (min-height: 521px), (max-width: 560px)');
function isMobile() { return SHEET_MQ.matches; }
function visibleRect() {
  if (!isMobile()) return {x: 0, y: 0, w: W, h: H};
  const mr = mapEl.getBoundingClientRect(); let top = 50;
  ['.route-toggles', '.poi-filter'].forEach(s => { const el = $(s); if (!el) return; const r = el.getBoundingClientRect(); if (r.height) top = Math.max(top, Math.round(r.bottom - mr.top + 6)); });
  return {x: 0, y: top, w: Math.max(200, W - 56), h: Math.max(120, H - sheetVisible() - top)};
}
function flyTo(wx, wy, k, ms) {
  k = clampK(k); const vr = visibleRect(); const cx = vr.x + vr.w / 2, cy = vr.y + vr.h / 2;
  cancelAnimationFrame(anim); anim = 0;
  if (REDUCED || ms === 0) { view.k = k; view.tx = cx - wx * k; view.ty = cy - wy * k; mapEl.classList.add('zooming'); applyView(); return; }
  const k0 = view.k, c0x = (cx - view.tx) / k0, c0y = (cy - view.ty) / k0, t0 = performance.now(), D = ms || 700;
  mapEl.classList.add('zooming');
  const step = now => {
    const p = Math.min(1, (now - t0) / D), e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
    const kk = Math.exp(Math.log(k0) + (Math.log(k) - Math.log(k0)) * e);
    const wxx = c0x + (wx - c0x) * e, wyy = c0y + (wy - c0y) * e;
    view.k = kk; view.tx = cx - wxx * kk; view.ty = cy - wyy * kk; applyView();
    if (p < 1) anim = requestAnimationFrame(step); else { anim = 0; clearTimeout(settleTimer); settleTimer = setTimeout(settle, 30); }
  };
  anim = requestAnimationFrame(step);
}
function fitBounds(b, pad, maxK, ms) {
  const vr = visibleRect(); pad = pad == null ? 40 : pad;
  const k = Math.min((vr.w - 2 * pad) / Math.max(1, b[2] - b[0]), (vr.h - 2 * pad) / Math.max(1, b[3] - b[1]), maxK || K_MAX);
  flyTo((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, k, ms);
}
function zoomAt(sx, sy, k) { k = clampK(k); const wx = (sx - view.tx) / view.k, wy = (sy - view.ty) / view.k; view.k = k; view.tx = sx - wx * k; view.ty = sy - wy * k; mapEl.classList.add('zooming'); requestRender(); }
function animZoomAt(sx, sy, k) { k = clampK(k); const wx = (sx - view.tx) / view.k, wy = (sy - view.ty) / view.k; const vr = visibleRect(); const cxw = (vr.x + vr.w / 2 - view.tx) / view.k, cyw = (vr.y + vr.h / 2 - view.ty) / view.k; const f = 1 - view.k / k; flyTo(cxw + (wx - cxw) * f, cyw + (wy - cyw) * f, k, 320); }
function resetView(ms) { fitBounds(DATA.routeBounds, isMobile() ? 16 : 36, 1, ms); }

/* ---------- pointer interaction */
const pointers = new Map(); let drag = null, pinch = null, suppressClick = false, clickTimer = 0;
function nearestStopAt(cx, cy) {
  const r = mapEl.getBoundingClientRect(); let best = null, bd = 40;
  STOPS.forEach(s => { if (s.m.hidden) return; const d = Math.hypot(r.left + s.x * view.k + s.m.dx + view.tx - cx, r.top + s.y * view.k + s.m.dy + view.ty - cy); if (d < bd) { bd = d; best = s; } });
  return best;
}
function isUi(t) { return !!t.closest('.map-tools,.poi-filter,.legend,.attrib,.toast,.route-toggles'); }
mapEl.addEventListener('pointerdown', e => {
  if (isUi(e.target)) return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  suppressClick = false; cancelAnimationFrame(anim); anim = 0;
  pointers.set(e.pointerId, {x: e.clientX, y: e.clientY});
  if (pointers.size === 1) drag = {id: e.pointerId, x: e.clientX, y: e.clientY, tx: view.tx, ty: view.ty, moved: false};
  else if (pointers.size === 2) { const v = Array.from(pointers.values()); pinch = {d: Math.hypot(v[0].x - v[1].x, v[0].y - v[1].y) || 1, cx: (v[0].x + v[1].x) / 2, cy: (v[0].y + v[1].y) / 2, k: view.k, tx: view.tx, ty: view.ty}; drag = null; suppressClick = true; mapEl.classList.add('zooming'); }
});
window.addEventListener('pointermove', e => {
  if (!pointers.has(e.pointerId)) return;
  pointers.set(e.pointerId, {x: e.clientX, y: e.clientY});
  if (pinch && pointers.size >= 2) {
    const v = Array.from(pointers.values()), rect = mapEl.getBoundingClientRect();
    const d = Math.hypot(v[0].x - v[1].x, v[0].y - v[1].y), cx = (v[0].x + v[1].x) / 2, cy = (v[0].y + v[1].y) / 2;
    const k = clampK(pinch.k * d / pinch.d), wx = (pinch.cx - rect.left - pinch.tx) / pinch.k, wy = (pinch.cy - rect.top - pinch.ty) / pinch.k;
    view.k = k; view.tx = cx - rect.left - wx * k; view.ty = cy - rect.top - wy * k; requestRender(); return;
  }
  if (drag && drag.id === e.pointerId) {
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) > 5) { drag.moved = true; mapEl.classList.add('dragging'); try { mapEl.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } }
    if (drag.moved) { view.tx = drag.tx + dx; view.ty = drag.ty + dy; requestRender(); }
  }
});
function endPointer(e) {
  if (!pointers.has(e.pointerId)) return;
  pointers.delete(e.pointerId);
  if (pinch) { if (pointers.size < 2) { pinch = null; const rest = Array.from(pointers.entries())[0]; drag = rest ? {id: rest[0], x: rest[1].x, y: rest[1].y, tx: view.tx, ty: view.ty, moved: true} : null; clearTimeout(settleTimer); settleTimer = setTimeout(settle, 60); } return; }
  if (drag && drag.id === e.pointerId) { if (drag.moved) suppressClick = true; drag = null; mapEl.classList.remove('dragging'); }
}
window.addEventListener('pointerup', endPointer);
window.addEventListener('pointercancel', endPointer);
mapEl.addEventListener('click', e => { if (suppressClick) { e.stopPropagation(); e.preventDefault(); suppressClick = false; } }, true);
mapEl.addEventListener('wheel', e => {
  e.preventDefault(); cancelAnimationFrame(anim); anim = 0;
  const rect = mapEl.getBoundingClientRect(); const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
  const f = Math.exp(-e.deltaY * unit * (e.ctrlKey ? 0.012 : 0.0022));
  zoomAt(e.clientX - rect.left, e.clientY - rect.top, view.k * f);
}, {passive: false});
mapEl.addEventListener('dblclick', e => {
  clearTimeout(clickTimer);
  if (e.target.closest('.mk') || isUi(e.target)) return;
  const rect = mapEl.getBoundingClientRect(); animZoomAt(e.clientX - rect.left, e.clientY - rect.top, view.k * 2);
});
mapEl.addEventListener('click', e => {
  if (e.target.closest('.mk,a,button') || isUi(e.target)) return;
  clearTimeout(clickTimer); if (e.detail > 1) return;
  const rect = mapEl.getBoundingClientRect(), sx = e.clientX - rect.left, sy = e.clientY - rect.top;
  clickTimer = setTimeout(() => {
    let best = null, bd = COARSE ? 30 : 22;
    STOPS.forEach(st => { if (st.m.hidden) return; const d = Math.hypot(st.x * view.k + st.m.dx + view.tx - sx, st.y * view.k + st.m.dy + view.ty - sy); if (d < bd) { bd = d; best = st; } });
    if (best) selectStop(best.id); else if (isMobile() && sheetSt !== 'peek') setSheet('peek'); else dropPin(sx, sy);
  }, 280);
});
mapEl.addEventListener('keydown', e => {
  if (e.target !== mapEl) return;
  const step = 90; let used = true;
  switch (e.key) {
    case 'ArrowLeft': view.tx += step; break; case 'ArrowRight': view.tx -= step; break;
    case 'ArrowUp': view.ty += step; break; case 'ArrowDown': view.ty -= step; break;
    case '+': case '=': zoomAt(W / 2, H / 2, view.k * 1.5); break;
    case '-': case '_': zoomAt(W / 2, H / 2, view.k / 1.5); break;
    case '0': resetView(); break;
    default: used = false;
  }
  if (used) { e.preventDefault(); requestRender(); }
});
new ResizeObserver(() => {
  const r = mapEl.getBoundingClientRect(); const nw = Math.round(r.width), nh = Math.round(r.height);
  if (!nw || !nh) return;
  if (!W) { W = nw; H = nh; resetView(0); fromHash(); return; }
  view.tx += (nw - W) / 2; view.ty += (nh - H) / 2; W = nw; H = nh; requestRender();
}).observe(mapEl);

/* ---------- toast */
let toastTimer = 0;
function toast(msg, ms) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), ms || 3400); }

/* ---------- tabs & sheet */
function setTab(name, focus) {
  $$('.tab').forEach(t => { const on = t.dataset.tab === name; t.setAttribute('aria-selected', on ? 'true' : 'false'); t.tabIndex = on ? 0 : -1; if (on && focus) t.focus(); });
  $$('.pane').forEach(p => { p.hidden = p.id !== 'pane-' + name; });
  if (name === 'pass') renderStamps();
}
$('.tabs').addEventListener('keydown', e => {
  const tabs = $$('.tab'), i = tabs.indexOf(doc.activeElement); if (i < 0) return;
  let j = -1; if (e.key === 'ArrowRight') j = (i + 1) % tabs.length; else if (e.key === 'ArrowLeft') j = (i - 1 + tabs.length) % tabs.length; else if (e.key === 'Home') j = 0; else if (e.key === 'End') j = tabs.length - 1;
  if (j >= 0) { e.preventDefault(); setTab(tabs[j].dataset.tab, true); }
});
/* ---------- bottom sheet (phones in portrait) */
const appEl = $('.app'), tabsEl = $('.tabs'), sheetBar = $('#sheet-bar');
let sheetSt = 'peek', sheetPx = 0, sheetDragEnd = 0;
function sheetSnaps() {
  const appH = appEl.clientHeight || Math.max(300, window.innerHeight - 52);
  const base = (sheetBar.offsetHeight || 28) + (tabsEl.offsetHeight || 62);
  const peek = Math.round(Math.min(appH * 0.42, base + 92));
  const full = Math.round(appH - 12);
  const half = Math.round(Math.min(full, Math.max(peek + 120, Math.min(full - 70, appH * 0.56))));
  return {peek: peek, half: half, full: full};
}
function applySheet(px, animate) {
  sheetPx = px;
  appEl.classList.toggle('sheet-drag', !animate);
  appEl.style.setProperty('--sheet-px', Math.round(px) + 'px');
}
function setSheet(st, animate) {
  if (!isMobile()) return;
  sheetSt = st;
  applySheet(sheetSnaps()[st], animate !== false);
  panel.classList.toggle('is-full', st === 'full');
  appEl.classList.toggle('sheet-up', st !== 'peek');
  appEl.classList.toggle('sheet-full', st === 'full');
  $('#sheet-handle').setAttribute('aria-expanded', st === 'peek' ? 'false' : 'true');
}
function sheetTo(st) { if (isMobile()) setSheet(st); }
function sheetState() { return sheetSt; }
function openSheet(min) { if (!isMobile()) return; const order = ['peek', 'half', 'full']; if (order.indexOf(sheetSt) < order.indexOf(min)) setSheet(min); }
function sheetVisible() { return isMobile() ? sheetSnaps()[sheetSt] : 0; }
function onViewport() {
  doc.documentElement.style.setProperty('--app-h', window.innerHeight + 'px');
  if (isMobile()) setSheet(sheetSt, false);
}
(function sheetGestures() {
  const ORDER = ['peek', 'half', 'full'];
  let g = null;
  function snap(v) {
    // a flick moves one stop in its direction; a slow drag settles on the nearest stop
    const s = sheetSnaps(); let st;
    if (v <= -0.2) st = ORDER.find(k => s[k] > sheetPx + 4) || 'full';
    else if (v >= 0.2) st = ORDER.slice().reverse().find(k => s[k] < sheetPx - 4) || 'peek';
    else st = ORDER.reduce((a, b) => (Math.abs(s[b] - sheetPx) < Math.abs(s[a] - sheetPx) ? b : a), 'peek');
    sheetDragEnd = performance.now();
    setSheet(st);
  }
  function releaseV() { return performance.now() - g.lastT > 120 ? 0 : g.v; }
  function begin(y) { g.y0 = y; g.h0 = sheetPx; g.lastY = y; g.lastT = performance.now(); g.v = 0; }
  function follow(y) {
    const s = sheetSnaps(), now = performance.now(), dt = Math.max(8, now - g.lastT);
    g.v = 0.6 * ((y - g.lastY) / dt) + 0.4 * g.v; g.lastY = y; g.lastT = now;
    applySheet(Math.max(s.peek - 50, Math.min(s.full, g.h0 - (y - g.y0))), false);
  }
  // drag the sheet by its top bar or by the tab bar
  [sheetBar, tabsEl].forEach(zone => {
    zone.addEventListener('pointerdown', e => {
      if (!isMobile() || (e.pointerType === 'mouse' && e.button !== 0)) return;
      g = {kind: 'ptr', id: e.pointerId, sy: e.clientY, moved: false}; begin(e.clientY);
    });
    zone.addEventListener('pointermove', e => {
      if (!g || g.kind !== 'ptr' || g.id !== e.pointerId) return;
      if (!g.moved) {
        if (Math.abs(e.clientY - g.sy) < 8) return;
        g.moved = true; begin(e.clientY);
        try { zone.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      }
      follow(e.clientY);
    });
    const end = e => { if (!g || g.kind !== 'ptr' || g.id !== e.pointerId) return; const moved = g.moved, v = releaseV(); g = null; if (moved) snap(v); };
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);
  });
  // content: swipe up expands the sheet first, swipe down at the top collapses it, otherwise scroll normally
  $$('.pane').forEach(pane => {
    pane.addEventListener('touchstart', e => {
      if (!isMobile() || e.touches.length !== 1) { if (g && g.kind === 'touch') g = null; return; }
      const t = e.touches[0];
      g = {kind: 'touch', pane: pane, x0: t.clientX, sy: t.clientY, mode: null}; begin(t.clientY);
    }, {passive: true});
    pane.addEventListener('touchmove', e => {
      if (!g || g.kind !== 'touch' || g.pane !== pane) return;
      const t = e.touches[0], dy = t.clientY - g.sy, dx = t.clientX - g.x0;
      if (!g.mode) {
        if (Math.abs(dy) < 6 && Math.abs(dx) < 6) return;
        if (Math.abs(dx) > Math.abs(dy)) g.mode = 'x';
        else if (dy < 0 && sheetPx < sheetSnaps().full - 2) g.mode = 'sheet';
        else if (dy > 0 && pane.scrollTop <= 0) g.mode = 'sheet';
        else g.mode = 'scroll';
        if (g.mode === 'sheet') begin(t.clientY);
      }
      if (g.mode === 'sheet') { if (e.cancelable) e.preventDefault(); follow(t.clientY); }
    }, {passive: false});
    const end = () => { if (!g || g.kind !== 'touch') return; const mode = g.mode, v = releaseV(); g = null; if (mode === 'sheet') snap(v); };
    pane.addEventListener('touchend', end);
    pane.addEventListener('touchcancel', end);
  });
  panel.addEventListener('click', e => { if (performance.now() - sheetDragEnd < 320) { e.preventDefault(); e.stopPropagation(); } }, true);
})();
window.addEventListener('resize', onViewport);
window.addEventListener('orientationchange', () => setTimeout(onViewport, 300));
onViewport();

/* ---------- route & category toggles */
function applyVisibility() {
  ROUTES.forEach(r => { gRoutes.querySelector('.r-' + r).classList.toggle('off', !routeOn[r]); });
  STOPS.forEach(s => { const vis = s.routes.some(r => routeOn[r]); s.m.hidden = !vis; s.m.el.classList.toggle('off', !vis); });
  POIS.forEach(p => { p.m.hidden = !catOn[p.cat]; p.m.el.classList.toggle('off', !catOn[p.cat]); });
  layoutMarkers(); settle();
}

/* ---------- selection */
let sel = null, pin = null, gps = null;
function clearSel() { $$('.mk.sel').forEach(e => e.classList.remove('sel')); $$('.row.sel').forEach(e => e.classList.remove('sel')); }
function setHash(h) { try { history.replaceState(null, '', h ? '#' + h : location.pathname + location.search); } catch (e) { /* sandboxed */ } }
function selectStop(id, opts) {
  const s = S.get(+id); if (!s) return; opts = opts || {};
  sel = {kind: 'stop', id: s.id}; clearSel(); s.m.el.classList.add('sel');
  const row = $('#stop-list [data-id="' + s.id + '"]'); if (row) row.classList.add('sel');
  renderDetail(); setTab('stops'); sheetTo('half');
  if (opts.fly !== false) flyTo(s.x, s.y, Math.max(view.k, opts.k || 0.42));
  setHash('stop=' + s.id);
  $('#pane-stops').scrollTop = 0;
}
function selectPoi(id) {
  const p = POIS[+id]; if (!p) return;
  if (!catOn[p.cat]) { catOn[p.cat] = true; $('.pf[data-cat="' + p.cat + '"]').setAttribute('aria-pressed', 'true'); applyVisibility(); }
  sel = {kind: 'poi', id: p.id}; clearSel(); p.m.el.classList.add('sel');
  renderDetail(); setTab('stops'); sheetTo('half'); flyTo(p.x, p.y, Math.max(view.k, 0.5)); $('#pane-stops').scrollTop = 0;
}
function selectPlace(id) {
  const p = PLACES[id]; if (!p) return;
  sel = {kind: 'place', id: id}; clearSel(); renderDetail(); setTab('stops'); sheetTo('half'); flyTo(p.x, p.y, Math.max(view.k, 0.5)); $('#pane-stops').scrollTop = 0;
}
function dropPin(sx, sy) {
  const x = (sx - view.tx) / view.k, y = (sy - view.ty) / view.k, ll = toLL(x, y);
  pin = {kind: 'pin', id: 'pin', name: 'Titik di peta', lat: ll[0], lon: ll[1], x: x, y: y};
  pickM.x = x; pickM.y = y; pickM.hidden = false; pickEl.hidden = false; layoutMarkers();
  sel = {kind: 'pin'}; clearSel(); renderDetail(); setTab('stops'); sheetTo('half'); $('#pane-stops').scrollTop = 0;
  fillSelects();
}

/* ---------- status helpers */
function busStatus(r, s, now) {
  const t = s.times[r]; if (!t) return {cls: '', txt: ''};
  const f = hm(t[0]), l = hm(t[1]);
  if (r === 'green') {
    const off = DATA.greenOffsets[s.nums.green]; const nx = GDEP.map(d => d + off).filter(x => x >= now);
    if (!nx.length) return {cls: 'end', txt: 'Selesai hari ini'};
    if (now < f - 60) return {cls: 'wait', txt: 'Mulai ' + t[0]};
    return {cls: 'ok', txt: 'Berikutnya ±' + fmt(nx[0]) + (nx[1] != null ? ', lalu ' + fmt(nx[1]) : '')};
  }
  if (now > l) return {cls: 'end', txt: 'Selesai hari ini'};
  if (now < f) return {cls: 'wait', txt: 'Mulai ' + t[0]};
  return {cls: 'ok', txt: 'Beroperasi · tiap ' + FREQ[r]};
}
function routeWindow(r) { let f = 1e9, l = 0; STOPS.forEach(s => { if (s.times[r]) { f = Math.min(f, hm(s.times[r][0])); l = Math.max(l, hm(s.times[r][1])); } }); return [f, l]; }

/* ---------- detail cards */
function poiChip(name) {
  const p = POI_BY_NAME.get(name);
  if (p) return '<button type="button" class="nchip cat-' + p.cat + '" data-act="poi" data-id="' + p.id + '">' + ic(CAT[p.cat][1]) + esc(name) + '</button>';
  if (name === 'Big Ben') return '<button type="button" class="nchip" data-act="place" data-id="bigben">' + ic('i-tower') + 'Big Ben</button>';
  if (TOURS.has(name)) return '<span class="nchip tour">' + esc(name) + '</span>';
  return '<span class="nchip">' + ic('i-pin') + esc(name) + '</span>';
}
function gmapsLink(p, label) { return '<a class="btn" href="' + esc('https://www.google.com/maps/search/?api=1&query=' + p.lat.toFixed(6) + ',' + p.lon.toFixed(6)) + '" target="_blank" rel="noopener">' + ic('i-ext') + esc(label || 'Buka di Google Maps') + '</a>'; }
function stopCard(s) {
  const now = londonNow();
  const rows = s.routes.map(r => { const st = busStatus(r, s, now); return '<tr><th scope="row"><span class="rb ' + r + '">' + RSHORT[r] + ' ' + s.nums[r] + '</span></th><td class="t">' + s.times[r][0] + '</td><td class="t">' + s.times[r][1] + '</td><td><span class="st ' + st.cls + '">' + esc(st.txt) + '</span></td></tr>'; }).join('');
  const nexts = s.routes.map(r => { const i = IDX[r].get(s.id), L = LEGS[r][i], n = S.get(L.to); return '<div class="nx"><span class="rb sm ' + r + '">' + RSHORT[r] + '</span><span>Berikutnya: <button type="button" data-act="stop" data-id="' + n.id + '">' + esc(stopTitle(n, r)) + '</button> · ±' + L.min + ' mnt</span></div>'; }).join('');
  const near = s.near.filter(n => !TOURS.has(n)), tours = s.near.filter(n => TOURS.has(n));
  const isHere = store.here === s.id;
  const hotelWalk = walkM(s, PLACES.hotel);
  return '<article class="ticket" aria-label="' + esc(stopTitle(s)) + '">' +
    '<div class="t-head"><p class="kicker">Halte Big Bus' + (s.routes.length > 1 ? ' · ' + s.routes.length + ' rute' : '') + '</p><h2>' + esc(numsLabel(s)) + ' · ' + esc(s.name) + '</h2>' +
    '<div class="rbs">' + badges(s) + '</div>' + (s.tr ? '<span class="t-xfer">' + ic('i-transfer') + 'Titik transfer antarrute</span>' : '') +
    '<button type="button" class="t-close" data-act="close" aria-label="Tutup detail halte">' + ic('i-x') + '</button></div>' +
    '<div class="t-body">' +
      '<div class="loc">' + ic('i-pin') + '<div>' + esc(s.desc) + (s.tfl ? '<small>TfL bus stop ' + esc(s.tfl) + '</small>' : '') + '<small>Lokasi resmi dari Big Bus Tours</small></div></div>' +
      '<div class="btn-row">' +
        '<button type="button" class="btn primary' + (isHere ? ' done' : '') + '" data-act="here" data-id="' + s.id + '">' + ic(isHere ? 'i-check' : 'i-flag') + (isHere ? 'Anda di sini · hitung ulang' : 'Saya turun di sini') + '</button>' +
        '<button type="button" class="btn gold" data-act="route-home" data-id="' + s.id + '">' + ic('i-home') + 'Rute pulang ke Hilton</button>' +
      '</div>' +
      (hotelWalk < 700 ? '<p class="note">Halte ini hanya ±' + fmtM(hotelWalk) + ' jalan kaki dari Hilton London Euston.</p>' : '') +
    '</div>' +
    '<div class="perf" aria-hidden="true"></div>' +
    '<div class="t-body">' +
      '<p class="sec-t">Jam bus di halte ini (waktu London)</p>' +
      '<table class="times"><thead><tr><th scope="col">Rute</th><th scope="col">Pertama</th><th scope="col">Terakhir</th><th scope="col">Status sekarang</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<p class="sec-t">Arah bus dari halte ini</p><div class="nexts">' + nexts + '</div>' +
      (near.length ? '<p class="sec-t">Tempat menarik di dekat halte</p><div class="near">' + near.map(poiChip).join('') + '</div>' : '') +
      (tours.length ? '<p class="sec-t">Tur dan aktivitas dari sini</p><div class="near">' + tours.map(poiChip).join('') + '</div>' : '') +
      '<div class="btn-row"><button type="button" class="btn" data-act="route-to" data-id="' + s.id + '">' + ic('i-route') + 'Rute dari Hilton ke sini</button>' + gmapsLink(s, 'Lihat di Google Maps') + '</div>' +
      '<p class="note">Jam pertama dan terakhir dari jadwal resmi. Waktu Green Link berikutnya dihitung dari jadwal tiap 45 menit, jadi tetap perkiraan.</p>' +
    '</div></article>';
}
function nearList(p, n, max) {
  const ns = nearestStops(p, n, max);
  if (!ns.length) return '<p class="note">Tidak ada halte Big Bus dalam radius ' + fmtM(max) + '.</p>';
  return '<ul class="stop-list">' + ns.map(x => rowHtml(x[0], '±' + fmtM(x[1]) + ' · ' + Math.max(1, Math.round(x[1] / WALK)) + ' mnt jalan kaki')).join('') + '</ul>';
}
function pointCard(p, kicker, title, extra) {
  return '<article class="ticket"><div class="t-head"><p class="kicker">' + esc(kicker) + '</p><h2>' + esc(title) + '</h2>' + (extra || '') +
    '<button type="button" class="t-close" data-act="close" aria-label="Tutup">' + ic('i-x') + '</button></div><div class="t-body">';
}
function poiCard(p) {
  const official = p.stops.map(id => S.get(id)).filter(Boolean);
  return pointCard(p, CAT[p.cat][0] + ' · tempat menarik', p.name) +
    (official.length ? '<p class="sec-t">Halte resmi terdekat (Big Bus)</p><ul class="stop-list">' + official.map(s => rowHtml(s, '±' + fmtM(walkM(p, s)) + ' jalan kaki')).join('') + '</ul>' : '') +
    '<p class="sec-t">Halte terdekat menurut jarak</p>' + nearList(p, 3, 1500) +
    '<div class="btn-row"><button type="button" class="btn primary" data-act="plan-pt" data-from="place:hotel" data-to="poi:' + p.id + '">' + ic('i-route') + 'Rute dari Hilton</button>' +
    '<button type="button" class="btn gold" data-act="plan-pt" data-from="poi:' + p.id + '" data-to="place:hotel">' + ic('i-home') + 'Pulang ke Hilton</button>' + gmapsLink(p) + '</div></div></article>';
}
function placeCard(p) {
  const tube = /_tube$/.test(p.id);
  let body = '';
  if (p.id === 'hotel') body = '<p class="loc">' + ic('i-pin') + '<span>' + esc(p.addr) + '<small>Titik awal dan akhir perjalanan Anda</small></span></p><p class="sec-t">Halte terdekat dari hotel</p>' + nearList(p, 3, 900) +
    '<div class="btn-row"><button type="button" class="btn primary" data-act="plan-pt" data-from="place:hotel" data-to="place:bigben">' + ic('i-route') + 'Rute ke Big Ben</button>' + gmapsLink(p) + '</div>';
  else if (p.id === 'bigben') body = '<p class="loc">' + ic('i-pin') + '<span>' + esc(p.addr) + '<small>Turun di Halte 21 Westminster Pier (±165 m). Untuk pulang, naik dari Halte 11 Whitehall (±190 m).</small></span></p><p class="sec-t">Halte terdekat</p>' + nearList(p, 4, 900) +
    '<div class="btn-row"><button type="button" class="btn gold" data-act="plan-pt" data-from="place:bigben" data-to="place:hotel">' + ic('i-home') + 'Rute pulang ke Hilton</button>' + gmapsLink(p) + '</div>';
  else body = '<p class="note">Stasiun Underground. Cadangan jika bus Big Bus sudah tidak beroperasi.</p><p class="sec-t">Halte Big Bus terdekat</p>' + nearList(p, 3, 900) + '<div class="btn-row">' + gmapsLink(p) + '</div>';
  return pointCard(p, tube ? 'Stasiun Tube' : p.id === 'hotel' ? 'Hotel Anda' : 'Landmark tujuan', p.id === 'hotel' ? 'Hilton London Euston' : p.name) + body + '</div></article>';
}
function pinCard(p) {
  return pointCard(p, 'Titik yang Anda pilih', 'Titik di peta', '<p class="note" style="color:#C3CCE0;margin:0">' + p.lat.toFixed(5) + ', ' + p.lon.toFixed(5) + '</p>') +
    '<div class="btn-row"><button type="button" class="btn gold" data-act="plan-pt" data-from="pin" data-to="place:hotel">' + ic('i-home') + 'Rute pulang ke Hilton dari sini</button><button type="button" class="btn" data-act="clear-pin">' + ic('i-x') + 'Hapus titik</button></div>' +
    '<p class="sec-t">Halte Big Bus terdekat</p>' + nearList(p, 4, 2000) + '</div></article>';
}
function rowHtml(s, sub) {
  return '<li><button type="button" class="row' + (sel && sel.kind === 'stop' && sel.id === s.id ? ' sel' : '') + '" data-act="stop" data-id="' + s.id + '"><span class="num' + (s.tr ? ' tr' : '') + '" style="--ring:' + s.ring + '"><b>' + s.label + '</b></span><span class="tx"><b>' + esc(s.name) + '</b><small>' + esc(sub != null ? sub : s.desc) + '</small></span><span class="rbs">' + badges(s, true) + '</span></button></li>';
}
function renderDetail() {
  const box = $('#detail'); let html = '';
  if (sel && sel.kind === 'stop') html = stopCard(S.get(sel.id));
  else if (sel && sel.kind === 'poi') html = poiCard(POIS[sel.id]);
  else if (sel && sel.kind === 'place') html = placeCard(PLACES[sel.id]);
  else if (sel && sel.kind === 'pin' && pin) html = pinCard(pin);
  box.innerHTML = html;
  $('#intro').hidden = !!html;
}
function renderHereBar() {
  const box = $('#here-bar'); const s = store.here != null ? S.get(store.here) : null;
  if (!s) { box.innerHTML = ''; return; }
  box.innerHTML = '<div class="here-bar">' + ic('i-flag') + '<div><b>Posisi Anda: ' + esc(stopTitle(s)) + '</b><span>Ditandai ' + esc(store.hereAt || '') + ' (waktu London)</span></div><button type="button" class="mini" data-act="route-home" data-id="' + s.id + '">Rute pulang</button><button type="button" class="x" data-act="here-clear" aria-label="Hapus tanda posisi">' + ic('i-x') + '</button></div>';
  STOPS.forEach(x => x.m.el.classList.toggle('here', x.id === s.id));
}

/* ---------- stop list + search */
let filter = 'all';
function renderList() {
  const q = norm($('#q').value.trim());
  const list = STOPS.filter(s => {
    if (filter === 'transfer' && !s.tr) return false;
    if (ROUTES.indexOf(filter) >= 0 && !s.nums[filter]) return false;
    if (!q) return true;
    if (Object.values(s.nums).some(n => String(n) === q)) return true;
    return norm(s.name + ' ' + s.desc + ' ' + s.near.join(' ')).indexOf(q) >= 0;
  });
  $('#stop-list').innerHTML = list.map(s => rowHtml(s, s.near.length ? 'Dekat ' + s.near.filter(n => !TOURS.has(n)).slice(0, 3).join(', ') : s.desc)).join('');
  $('#list-meta').textContent = list.length + ' dari ' + STOPS.length + ' halte' + (q ? ' cocok dengan pencarian' : '');
  let ph = '';
  if (q.length >= 2) {
    const ps = POIS.filter(p => norm(p.name).indexOf(q) >= 0).slice(0, 8);
    if (ps.length) ph = '<h3 class="sub">Tempat menarik</h3><ul class="stop-list">' + ps.map(p => '<li><button type="button" class="row poi-row cat-' + p.cat + '" data-act="poi" data-id="' + p.id + '"><span class="num">' + ic(CAT[p.cat][1]) + '</span><span class="tx"><b>' + esc(p.name) + '</b><small>' + CAT[p.cat][0] + (p.stops.length ? ' · Halte ' + p.stops.map(id => S.get(id).label).join(', ') : '') + '</small></span><span></span></button></li>').join('') + '</ul>';
  }
  $('#poi-results').innerHTML = ph;
}
$('#q').addEventListener('input', renderList);
$('#q').addEventListener('focus', () => {
  if (!isMobile()) return;
  setSheet('full');
  const pane = $('#pane-stops'), box = $('#q').closest('.search');
  setTimeout(() => { pane.scrollTop += box.getBoundingClientRect().top - pane.getBoundingClientRect().top - 6; }, 60);
});
$('#q').addEventListener('keydown', e => { if (e.key === 'Enter') { const first = $('#stop-list [data-act="stop"]') || $('#poi-results [data-act="poi"]'); if (first) first.click(); } });

/* ---------- planner */
class Heap {
  constructor() { this.a = []; }
  get size() { return this.a.length; }
  push(p, v) { const a = this.a; a.push([p, v]); let i = a.length - 1; while (i > 0) { const j = (i - 1) >> 1; if (a[j][0] <= a[i][0]) break; const t = a[i]; a[i] = a[j]; a[j] = t; i = j; } }
  pop() { const a = this.a, top = a[0], last = a.pop(); if (a.length) { a[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < a.length && a[l][0] < a[m][0]) m = l; if (r < a.length && a[r][0] < a[m][0]) m = r; if (m === i) break; const t = a[i]; a[i] = a[m]; a[m] = t; i = m; } } return top; }
}
function lastAt(r, s) { return s.times[r] ? hm(s.times[r][1]) : -1; }
function departure(r, s, t) {
  const tm = s.times[r]; if (!tm) return null;
  if (r === 'green') { const off = DATA.greenOffsets[s.nums.green]; for (const d of GDEP) { if (d + off >= t - 0.01) return d + off; } return null; }
  const f = hm(tm[0]), l = hm(tm[1]);
  if (t > l) return null; if (t < f) return f;
  return Math.min(t + WAIT[r], l);
}
function plan(from, to, t0) {
  if (from.kind === 'stop' && to.kind === 'stop' && from.id === to.id) return {segs: [], t0: t0, t1: t0, same: true};
  const best = new Map(), heap = new Heap();
  const relax = (key, t, c, prev, how) => { const b = best.get(key); if (b && b.c <= c + 1e-9) return; best.set(key, {t: t, c: c, prev: prev, how: how}); heap.push(c, key); };
  relax(from.kind === 'stop' ? 'S' + from.id : 'O', t0, 0, null, {type: 'start'});
  let guard = 0;
  while (heap.size && guard++ < 60000) {
    const top = heap.pop(), c = top[0], key = top[1], L = best.get(key);
    if (!L || c > L.c + 1e-9) continue;
    if (key === 'D') break;
    const t = L.t;
    if (key === 'O') {
      STOPS.forEach(s => { const m = walkM(from, s); if (m <= 1600) relax('S' + s.id, t + m / WALK, c + REL * m / WALK, key, {type: 'walk', a: from, b: s, m: m}); });
      const md = walkM(from, to); if (md <= 3200) relax('D', t + md / WALK, c + REL * md / WALK, key, {type: 'walk', a: from, b: to, m: md});
      continue;
    }
    const bar = key.indexOf('|'), sid = +key.slice(1, bar < 0 ? undefined : bar), r = bar < 0 ? null : key.slice(bar + 1), s = S.get(sid);
    if (!r) {
      if (to.kind === 'stop') { if (to.id === sid) relax('D', t, c, key, {type: 'arrive'}); }
      else { const m = walkM(s, to); if (m <= 1600) relax('D', t + m / WALK, c + REL * m / WALK, key, {type: 'walk', a: s, b: to, m: m}); }
      NEAR_STOPS.get(sid).forEach(x => relax('S' + x[0].id, t + x[1] / WALK, c + REL * x[1] / WALK + 1, key, {type: 'walk', a: s, b: x[0], m: x[1]}));
      s.routes.forEach(rr => { const dep = departure(rr, s, t); if (dep == null) return; relax('S' + sid + '|' + rr, dep, c + (dep - t) + BOARD, key, {type: 'board', r: rr, s: s, wait: dep - t}); });
    } else {
      relax('S' + sid, t, c, key, {type: 'alight', r: r, s: s});
      const leg = LEGS[r][IDX[r].get(sid)], nx = S.get(leg.to), t2 = t + leg.min;
      if (r === 'green' && leg.to === 48) relax('S48', t2, c + leg.min, key, {type: 'ride', r: r, leg: leg, end: true});
      else if (t2 <= lastAt(r, nx) + 5) relax('S' + nx.id + '|' + r, t2, c + leg.min, key, {type: 'ride', r: r, leg: leg});
    }
  }
  const end = best.get('D'); if (!end) return null;
  const chain = []; let k = 'D'; while (k != null) { const L = best.get(k); chain.push(L); k = L.prev; } chain.reverse();
  const segs = []; let cur = null;
  chain.forEach(L => {
    const hw = L.how;
    if (hw.type === 'walk') { if (cur) { segs.push(cur); cur = null; } segs.push({type: 'walk', a: hw.a, b: hw.b, m: hw.m, t0: L.t - hw.m / WALK, t1: L.t}); }
    else if (hw.type === 'board') { if (cur) segs.push(cur); cur = {type: 'bus', r: hw.r, from: hw.s, wait: hw.wait, t0: L.t - hw.wait, dep: L.t, arr: L.t, stops: [hw.s], legs: []}; }
    else if (hw.type === 'ride') { cur.stops.push(S.get(hw.leg.to)); cur.legs.push(hw.leg); cur.arr = L.t; if (hw.end) { cur.endLoop = true; segs.push(cur); cur = null; } }
    else if (hw.type === 'alight') { if (cur) { segs.push(cur); cur = null; } }
  });
  if (cur) segs.push(cur);
  for (let i = segs.length - 1; i > 0; i--) { const a = segs[i - 1], b = segs[i]; if (a.type === 'walk' && b.type === 'walk') { const m = walkM(a.a, b.b); segs.splice(i - 1, 2, {type: 'walk', a: a.a, b: b.b, m: Math.min(m, a.m + b.m), t0: a.t0, t1: a.t0 + Math.min(m, a.m + b.m) / WALK}); } }
  segs.forEach(sg => { if (sg.type === 'bus' && sg.r !== 'green') { const o = sg.r === 'red' ? 'blue' : 'red'; const ok = sg.legs.every(l => { const i = IDX[o].get(l.from); return i != null && LEGS[o][i].to === l.to; }) && departure(o, sg.from, sg.t0) != null; if (ok) sg.alt = o; } });
  return {segs: segs, t0: t0, t1: end.t, from: from, to: to};
}

/* planner selects */
function optLabel(s) { return numsLabel(s) + ' · ' + s.name + ' (' + s.routes.map(r => RSHORT[r]).join('/') + ')'; }
function fillSelects() {
  ['#pl-from', '#pl-to'].forEach(id => {
    const el = $(id), v = el.value;
    let h = '<optgroup label="Tempat utama"><option value="place:hotel">Hilton London Euston (hotel)</option><option value="place:bigben">Big Ben</option>';
    if (id === '#pl-from') { h += '<option value="gps">Lokasi saya (GPS)</option>'; if (store.here != null) h += '<option value="here">Halte tempat saya turun</option>'; }
    if (pin) h += '<option value="pin">Titik di peta</option>';
    h += '</optgroup><optgroup label="Halte Big Bus">' + STOPS.map(s => '<option value="stop:' + s.id + '">' + esc(optLabel(s)) + '</option>').join('') + '</optgroup>';
    h += '<optgroup label="Tempat menarik">' + POIS.slice().sort((a, b) => a.name.localeCompare(b.name)).map(p => '<option value="poi:' + p.id + '">' + esc(p.name) + '</option>').join('') + '</optgroup>';
    el.innerHTML = h; if (v && el.querySelector('option[value="' + v + '"]')) el.value = v;
  });
}
function resolvePoint(v) {
  if (!v) return null;
  if (v === 'gps') return gps; if (v === 'pin') return pin;
  if (v === 'here') return store.here != null ? S.get(store.here) : null;
  const p = v.split(':');
  if (p[0] === 'place') return PLACES[p[1]]; if (p[0] === 'stop') return S.get(+p[1]); if (p[0] === 'poi') return POIS[+p[1]];
  return null;
}
function ptName(p) { if (!p) return ''; if (p.kind === 'stop') return stopTitle(p); if (p.kind === 'place') return p.id === 'hotel' ? 'Hilton London Euston' : p.name; return p.name; }
function setPlanner(from, to, time) {
  const f = $('#pl-from'), t = $('#pl-to');
  if (from && f.querySelector('option[value="' + from + '"]')) f.value = from;
  if (to && t.querySelector('option[value="' + to + '"]')) t.value = to;
  $('#pl-time').value = time || fmt(londonNow());
}
let planActive = false, lastPlan = null;
function clearPlanMap() {
  planActive = false; gRoutes.classList.remove('dim'); mapEl.classList.remove('planning');
  LEGS.red.concat(LEGS.blue, LEGS.green).forEach(L => { L.hi = false; });
  $$('.leg.hi').forEach(e => e.classList.remove('hi'));
  while (gWalk.firstChild) gWalk.removeChild(gWalk.firstChild);
  $$('.mk.plan').forEach(e => e.classList.remove('plan'));
  drawChevrons();
}
function showPlanOnMap(res) {
  clearPlanMap(); if (!res || !res.segs.length) return;
  planActive = true; gRoutes.classList.add('dim'); mapEl.classList.add('planning');
  const xs = [], ys = []; const add = p => { xs.push(p.x); ys.push(p.y); };
  res.segs.forEach(sg => {
    if (sg.type === 'bus') {
      if (!routeOn[sg.r]) { routeOn[sg.r] = true; $('.rt[data-route="' + sg.r + '"]').setAttribute('aria-pressed', 'true'); applyVisibility(); }
      sg.legs.forEach(l => { l.hi = true; legEls[l.r][l.i].classList.add('hi'); l.pts.forEach(q => { xs.push(q[0]); ys.push(q[1]); }); });
      sg.from.m.el.classList.add('plan'); sg.stops[sg.stops.length - 1].m.el.classList.add('plan');
    } else { svgEl('line', {x1: sg.a.x, y1: sg.a.y, x2: sg.b.x, y2: sg.b.y, class: 'walkline'}, gWalk); add(sg.a); add(sg.b); }
  });
  drawChevrons();
  if (xs.length) fitBounds([Math.min.apply(null, xs), Math.min.apply(null, ys), Math.max.apply(null, xs), Math.max.apply(null, ys)], isMobile() ? 30 : 60, 0.9);
}
function tubeHelp(from, to) {
  const toHotel = to.kind === 'place' && to.id === 'hotel';
  const nearW = hav(from, PLACES.westminster_tube) < 900;
  let li;
  if (toHotel && nearW) li = '<li>Masuk <b>Westminster Station</b>, naik <b>Jubilee line</b> arah Stanmore, turun di <b>Green Park</b> (1 stasiun).</li><li>Pindah ke <b>Victoria line</b> arah Walthamstow Central, turun di <b>Euston</b> (3 stasiun).</li><li>Jalan kaki ±5 menit (±420 m) ke Hilton London Euston.</li>';
  else if (toHotel) li = '<li>Naik Underground ke <b>Euston</b> (Northern atau Victoria line) atau <b>Euston Square</b> (Circle, Hammersmith &amp; City, Metropolitan line).</li><li>Dari Euston, jalan kaki ±5 menit ke Hilton London Euston.</li>';
  else li = '<li>Gunakan Underground atau bus TfL. Tap in dan tap out dengan kartu contactless yang sama.</li>';
  const dest = toHotel ? 'Hilton London Euston, Upper Woburn Place, London' : to.lat.toFixed(6) + ',' + to.lon.toFixed(6);
  const url = 'https://www.google.com/maps/dir/?api=1&origin=' + from.lat.toFixed(6) + ',' + from.lon.toFixed(6) + '&destination=' + encodeURIComponent(dest) + '&travelmode=transit';
  return '<ol>' + li + '</ol><div class="btn-row"><a class="btn" href="' + esc(url) + '" target="_blank" rel="noopener">' + ic('i-ext') + 'Petunjuk transit di Google Maps</a></div>';
}
function setPlannerCollapsed(c) {
  $('#planner').classList.toggle('collapsed', !!c);
  if (!c) return;
  const f = resolvePoint($('#pl-from').value), t = resolvePoint($('#pl-to').value);
  $('#ps-route').textContent = (f ? ptName(f) : '?') + ' → ' + (t ? ptName(t) : '?');
  $('#ps-time').textContent = 'Berangkat ' + ($('#pl-time').value || fmt(londonNow())) + ' (London)';
}
function runPlan(opts) {
  opts = opts || {};
  const fv = $('#pl-from').value, tv = $('#pl-to').value;
  if (fv === 'gps' && !gps) { locate(() => runPlan(opts)); return; }
  const from = resolvePoint(fv), to = resolvePoint(tv), out = $('#trip-result');
  if (!from || !to) { out.innerHTML = '<div class="callout bad"><p>Pilih titik asal dan tujuan dulu.</p></div>'; return; }
  const t0 = hm($('#pl-time').value || fmt(londonNow()));
  const res = plan(from, to, t0); lastPlan = res;
  if (res && res.same) { out.innerHTML = '<div class="callout info"><p>Asal dan tujuan adalah halte yang sama.</p></div>'; clearPlanMap(); return; }
  if (!res) {
    clearPlanMap();
    out.innerHTML = '<div class="callout bad"><p><b>Tidak ada rute Big Bus yang masih berjalan</b> dari ' + esc(ptName(from)) + ' ke ' + esc(ptName(to)) + ' setelah pukul ' + fmt(t0) + ' (waktu London).</p></div>' +
      '<div class="card"><p class="kicker">Alternatif</p><h2>Pakai Tube atau transportasi umum</h2>' + tubeHelp(from, to) + '</div>' +
      '<div class="btn-row"><button type="button" class="btn" data-act="try-time" data-time="10:00">Coba berangkat 10:00</button></div>';
    if (!opts.quiet) { setPlannerCollapsed(true); setTab('trip'); openSheet('half'); $('#pane-trip').scrollTop = 0; }
    return;
  }
  out.innerHTML = renderPlan(res);
  showPlanOnMap(res);
  if (!opts.quiet) { setPlannerCollapsed(true); setTab('trip'); openSheet('half'); $('#pane-trip').scrollTop = 0; }
}
function renderPlan(res) {
  const segs = res.segs, total = res.t1 - res.t0;
  const buses = segs.filter(s => s.type === 'bus'), xfers = Math.max(0, buses.length - 1);
  const walkM_ = segs.filter(s => s.type === 'walk').reduce((a, s) => a + s.m, 0);
  let h = '<div class="summary"><div><small>Perkiraan tiba</small><span class="big">±' + fmt(res.t1) + '</span></div><div class="meta"><b>' + dur(total) + '</b><br>' + (buses.length ? (xfers ? xfers + '× pindah bus' : 'Tanpa pindah bus') : 'Jalan kaki saja') + ' · jalan ±' + fmtM(walkM_) + '</div></div>';
  const early = buses.find(b => b.wait > 60);
  const bigWait = buses.reduce((a, b) => a + (b.wait > 60 ? b.wait : 0), 0);
  if (early) h += '<div class="callout info"><p><b>Pada jam ini Big Bus belum beroperasi.</b> Rute di bawah menunggu bus pertama, sekitar pukul ' + fmt(early.dep) + '. Ubah jam berangkat untuk melihat perjalanan saat bus sudah jalan.</p></div>';
  const longTrip = buses.length && total - bigWait > 75;
  if (longTrip) h += '<div class="callout"><p><b>Perjalanan ini cukup lama (±' + dur(total - bigWait) + ').</b> Big Bus berputar melewati banyak landmark, dan Green Link hanya lewat tiap ±45 menit. Kalau ingin cepat, Tube biasanya lebih singkat. Lihat alternatif di bagian bawah.</p></div>';
  h += '<ol class="timeline">';
  segs.forEach((sg, i) => {
    if (sg.type === 'walk') {
      h += '<li class="tl walk"><span class="tl-ic">' + ic('i-walk') + '</span><div class="tl-b"><b class="h">Jalan kaki ±' + fmtM(sg.m) + ' · ' + dur(sg.m / WALK) + '</b><p>' + esc(ptName(sg.a)) + ' → <strong>' + esc(ptName(sg.b)) + '</strong>' + (sg.b.kind === 'stop' && sg.b.tfl ? ' (TfL stop ' + esc(sg.b.tfl) + ')' : '') + '</p><p><span class="tl-time">' + fmt(sg.t0) + '</span> – ' + fmt(sg.t1) + '</p></div></li>';
    } else {
      const prev = segs[i - 1], last = sg.stops[sg.stops.length - 1], n = sg.stops.length - 1;
      const xfer = prev && prev.type === 'bus';
      if (xfer) h += '<li class="tl xfer"><span class="tl-ic">' + ic('i-transfer') + '</span><div class="tl-b"><b class="h">Pindah ke ' + RNAME[sg.r] + (sg.alt ? ' atau ' + RNAME[sg.alt] : '') + ' di halte yang sama</b><p>' + esc(stopTitle(sg.from, sg.r)) + (sg.from.tfl ? ' · TfL stop ' + esc(sg.from.tfl) : '') + '</p></div></li>';
      const lastBus = lastAt(sg.r, sg.from);
      const waitTxt = sg.r === 'green' ? 'Green Link berangkat ±' + fmt(sg.dep) + ' (jadwal tiap 45 menit)' : (sg.wait > WAIT[sg.r] + 0.5 ? 'Bus pertama ±' + fmt(sg.dep) : 'Tunggu ±' + Math.round(sg.wait) + ' mnt (bus tiap ' + FREQ[sg.r] + ')');
      h += '<li class="tl bus ' + sg.r + '"><span class="tl-ic">' + ic('i-bus') + '</span><div class="tl-b"><b class="h">Naik ' + RNAME[sg.r] + (sg.alt ? ' atau ' + RNAME[sg.alt] : '') + ' di ' + esc(stopTitle(sg.from, sg.r)) + '</b>' +
        '<p>' + esc(waitTxt) + '</p>' +
        '<p>Turun di <strong>' + esc(stopTitle(last, sg.r)) + '</strong> · tiba ±<span class="tl-time">' + fmt(sg.arr) + '</span> · ' + n + ' halte, ±' + Math.round(sg.arr - sg.dep) + ' mnt</p>' +
        (sg.endLoop ? '<p>Green Link mengakhiri putaran di Halte 48. Turun di sini.</p>' : '') +
        (lastBus - sg.dep < 30 && sg.r !== 'green' ? '<p><strong>Mendekati bus terakhir (' + fmt(lastBus) + ') di halte ini.</strong></p>' : '') +
        (n > 1 ? '<details><summary>Lihat ' + (n - 1) + ' halte yang dilewati</summary><ol>' + sg.stops.slice(1, -1).map(s => '<li>' + esc(stopTitle(s, sg.r)) + '</li>').join('') + '</ol></details>' : '') +
        '</div></li>';
    }
  });
  h += '<li class="tl end"><span class="tl-ic">' + ic('i-flag') + '</span><div class="tl-b"><b class="h">Tiba di ' + esc(ptName(res.to)) + '</b><p>Perkiraan ±' + fmt(res.t1) + ' waktu London</p></div></li></ol>';
  const notes = [];
  if (buses.some(b => b.r === 'green')) notes.push('Green Link hanya tiap ±45 menit. Datang ke halte beberapa menit lebih awal.');
  if (buses.some(b => b.alt)) notes.push('Jika tertulis “Red Route atau Blue Route”, naik bus mana pun yang datang lebih dulu. Keduanya berhenti di halte tujuan yang sama.');
  notes.push('Semua waktu adalah perkiraan dari jadwal resmi dan rata-rata waktu tunggu. Lalu lintas London bisa membuat bus terlambat.');
  h += '<div class="callout info"><ul>' + notes.map(n => '<li>' + esc(n) + '</li>').join('') + '</ul></div>';
  h += '<details class="card alt"' + (longTrip ? ' open' : '') + '><summary>Alternatif: Tube atau transportasi umum</summary>' + tubeHelp(res.from, res.to) + '</details>';
  h += '<div class="btn-row"><button type="button" class="btn ghost" data-act="clear-plan">' + ic('i-x') + 'Hapus rute dari peta</button></div>';
  return h;
}

/* ---------- passport */
function stampRoute(s) { return s.routes.length > 1 ? 'multi' : s.routes[0]; }
function stampAt(x) { const d = new Date(x.ts || Date.now()), p = londonParts(d); return LDN_STAMP.format(d) + ' ' + p.hour + ':' + p.minute; }
function renderStamps() {
  const seen = new Map(); store.stamps.forEach(x => { seen.set(x.id, x); });
  const list = Array.from(seen.values()).sort((a, b) => b.ts - a.ts);
  $('#stamps').innerHTML = list.map((x, i) => { const s = S.get(x.id); if (!s) return ''; const rot = ((x.id * 37) % 17) - 8; return '<button type="button" class="stamp ' + stampRoute(s) + '" style="--rot:' + rot + 'deg" data-act="stop" data-id="' + s.id + '" aria-label="Stempel ' + esc(stopTitle(s)) + ', ' + esc(stampAt(x)) + '"><span class="sn">' + esc(numsLabel(s)) + '</span><span class="sname">' + esc(s.name) + '</span><span class="sdate">' + esc(stampAt(x)) + '</span></button>'; }).join('');
  $('#stamps-empty').hidden = list.length > 0; $('#stamps-clear').hidden = list.length === 0;
  $('#pass-n').textContent = list.length; $('#pass-total').textContent = STOPS.length; $('#pass-bar').style.width = (100 * list.length / STOPS.length).toFixed(1) + '%';
  const pc = $('#pass-count'); pc.textContent = list.length; pc.hidden = list.length === 0;
}
function markHere(id) {
  const s = S.get(+id); if (!s) return;
  const p = londonParts(); const at = LDN_STAMP.format(new Date()) + ' ' + p.hour + ':' + p.minute;
  store.here = s.id; store.hereAt = p.hour + ':' + p.minute; store.stamps.push({id: s.id, ts: Date.now(), at: at}); if (store.stamps.length > 300) store.stamps = store.stamps.slice(-300);
  save(); renderHereBar(); renderStamps(); renderDetail(); fillSelects();
  toast('Stempel paspor: ' + stopTitle(s));
  setPlanner('stop:' + s.id, 'place:hotel', fmt(londonNow())); runPlan();
}

/* ---------- geolocation */
function locate(cb) {
  if (!navigator.geolocation) { toast('Browser ini tidak mendukung lokasi GPS.'); return; }
  toast('Mencari lokasi Anda…', 6000);
  navigator.geolocation.getCurrentPosition(pos => {
    const lat = pos.coords.latitude, lon = pos.coords.longitude, xy = toXY(lat, lon);
    gps = {kind: 'gps', id: 'gps', name: 'Lokasi saya', lat: lat, lon: lon, x: xy[0], y: xy[1]};
    if (hav(gps, PLACES.bigben) > 30000) { toast('Lokasi Anda di luar area London, jadi tidak ditampilkan di peta.'); gps = null; return; }
    meM.x = xy[0]; meM.y = xy[1]; meM.hidden = false; meEl.hidden = false; layoutMarkers();
    const ns = nearestStops(gps, 1)[0];
    toast('Halte terdekat: ' + stopTitle(ns[0]) + ' (±' + fmtM(ns[1]) + ')', 4500);
    if (cb) cb(gps); else { selectStop(ns[0].id, {fly: false}); fitBounds([Math.min(xy[0], ns[0].x) - 150, Math.min(xy[1], ns[0].y) - 150, Math.max(xy[0], ns[0].x) + 150, Math.max(xy[1], ns[0].y) + 150], 60, 0.8); }
  }, err => { toast(err && err.code === 1 ? 'Izin lokasi ditolak. Pilih halte secara manual di peta.' : 'Lokasi tidak tersedia saat ini.'); }, {enableHighAccuracy: true, timeout: 12000, maximumAge: 60000});
}

/* ---------- info pane */
function renderInfo() {
  const now = londonNow();
  $('#route-cards').innerHTML = ROUTES.map(r => {
    const I = DATA.routeInfo[r], w = routeWindow(r), on = now >= w[0] && now <= w[1];
    return '<div class="card rcard ' + r + '"><p class="kicker">' + (r === 'green' ? 'Rute penghubung' : 'Rute wisata') + '</p><h2>' + RNAME[r] + '</h2><span class="rstat' + (on ? ' on' : '') + '"><i></i>' + (on ? 'Beroperasi sekarang' : now < w[0] ? 'Belum mulai' : 'Selesai hari ini') + '</span>' +
      '<dl><dt>Jam operasi</dt><dd>' + esc(I.operates) + '</dd><dt>Frekuensi</dt><dd>' + esc(FREQ[r]) + '</dd><dt>Satu putaran</dt><dd>' + esc(LOOP_T[r]) + '</dd><dt>Jumlah halte</dt><dd>' + SEQ[r].length + '</dd><dt>Bus terakhir</dt><dd>Beda per halte, paling lambat ±' + fmt(w[1]) + '</dd></dl>' +
      '<div class="btn-row"><button type="button" class="btn" data-act="only-route" data-route="' + r + '">Tampilkan di peta</button><a class="btn" href="' + esc(I.url) + '" target="_blank" rel="noopener">' + ic('i-ext') + 'Halaman resmi</a></div></div>';
  }).join('');
  $('#xfer-list').innerHTML = STOPS.filter(s => s.tr).map(s => '<li><button type="button" data-act="stop" data-id="' + s.id + '"><span class="row" style="display:contents"><span class="num tr" style="--ring:' + s.ring + ';width:30px;height:30px;border-radius:50%;background:var(--ring);display:grid;place-items:center"><b style="width:22px;height:22px;border-radius:50%;background:#fff;color:#1F2A44;display:grid;place-items:center;font-size:11.5px">' + s.label + '</b></span></span><b>' + esc(s.name) + '</b><span class="rbs">' + badges(s, true) + '</span></button></li>').join('');
}

/* ---------- clock */
function tick() {
  const p = londonParts();
  $('#clock-time').textContent = p.hour + ':' + p.minute;
  $('#clock-zone').innerHTML = 'London<span class="cz-rest"> · ' + esc(p.timeZoneName || '') + ' · ' + esc(LDN_DATE.format(new Date())) + '</span>';
}
let lastMin = -1;
setInterval(() => { tick(); const m = londonNow(); if (m !== lastMin) { lastMin = m; renderInfo(); if (sel && sel.kind === 'stop' && !$('#pane-stops').hidden) { const st = $('#pane-stops').scrollTop; renderDetail(); $('#pane-stops').scrollTop = st; } } }, 15000);

/* ---------- actions */
doc.addEventListener('click', e => {
  const a = e.target.closest('[data-act]'); if (!a) return;
  const act = a.dataset.act, id = a.dataset.id;
  switch (act) {
    case 'stop': selectStop(a.classList.contains('mk') && e.detail > 0 ? (nearestStopAt(e.clientX, e.clientY) || {id: id}).id : id); break;
    case 'poi': selectPoi(id); break;
    case 'place': selectPlace(id); break;
    case 'close': sel = null; clearSel(); renderDetail(); setHash(''); break;
    case 'here': markHere(id); break;
    case 'here-clear': store.here = null; save(); STOPS.forEach(x => x.m.el.classList.remove('here')); renderHereBar(); renderDetail(); fillSelects(); break;
    case 'route-home': setPlanner('stop:' + id, 'place:hotel'); runPlan(); break;
    case 'route-to': setPlanner('place:hotel', 'stop:' + id); runPlan(); break;
    case 'plan-pt': fillSelects(); setPlanner(a.dataset.from, a.dataset.to); runPlan(); break;
    case 'preset': setPlanner(a.dataset.from, a.dataset.to); runPlan(); break;
    case 'preset-here': if (store.here == null) { toast('Belum ada halte yang ditandai. Klik halte di peta, lalu tekan “Saya turun di sini”.'); setTab('stops'); } else { setPlanner('stop:' + store.here, 'place:hotel'); runPlan(); } break;
    case 'go-home':
      if (store.here != null) { setPlanner('stop:' + store.here, 'place:hotel'); runPlan(); }
      else if (sel && sel.kind === 'stop') { setPlanner('stop:' + sel.id, 'place:hotel'); runPlan(); }
      else if (pin) { setPlanner('pin', 'place:hotel'); runPlan(); }
      else { setTab('stops'); sheetTo('half'); toast('Klik halte tempat Anda turun di peta, lalu tekan “Saya turun di sini”.', 4200); }
      break;
    case 'swap': { const f = $('#pl-from'), t = $('#pl-to'), fv = f.value, tv = t.value; if (f.querySelector('option[value="' + tv + '"]') && t.querySelector('option[value="' + fv + '"]')) { f.value = tv; t.value = fv; } else toast('Titik ini tidak bisa dijadikan tujuan.'); break; }
    case 'now': $('#pl-time').value = fmt(londonNow()); break;
    case 'plan': runPlan(); break;
    case 'try-time': $('#pl-time').value = a.dataset.time; runPlan(); break;
    case 'clear-plan': clearPlanMap(); $('#trip-result').innerHTML = ''; setPlannerCollapsed(false); break;
    case 'clear-pin': pin = null; pickM.hidden = true; pickEl.hidden = true; sel = null; renderDetail(); fillSelects(); break;
    case 'tab': setTab(a.dataset.tab); openSheet('half'); break;
    case 'sheet': setSheet(sheetSt === 'peek' ? 'half' : sheetSt === 'half' ? 'full' : 'half'); break;
    case 'sheet-peek': setSheet('peek'); break;
    case 'plan-edit': setPlannerCollapsed(false); openSheet('half'); break;
    case 'filter': filter = a.dataset.filter; $$('.chip').forEach(c => c.setAttribute('aria-pressed', c === a ? 'true' : 'false')); renderList(); break;
    case 'toggle-route': { const r = a.dataset.route; routeOn[r] = !routeOn[r]; a.setAttribute('aria-pressed', routeOn[r] ? 'true' : 'false'); applyVisibility(); break; }
    case 'only-route': ROUTES.forEach(r => { routeOn[r] = r === a.dataset.route; $('.rt[data-route="' + r + '"]').setAttribute('aria-pressed', routeOn[r] ? 'true' : 'false'); }); applyVisibility(); { const xs = [], ys = []; LEGS[a.dataset.route].forEach(L => L.pts.forEach(q => { xs.push(q[0]); ys.push(q[1]); })); fitBounds([Math.min.apply(null, xs), Math.min.apply(null, ys), Math.max.apply(null, xs), Math.max.apply(null, ys)], 40, 1); } break;
    case 'toggle-cat': { const c = a.dataset.cat; catOn[c] = !catOn[c]; a.setAttribute('aria-pressed', catOn[c] ? 'true' : 'false'); applyVisibility(); if (catOn[c] && view.k < 0.12) toast('Tempat menarik terlihat saat peta diperbesar.'); break; }
    case 'zoom-in': animZoomAt(W / 2, H / 2, view.k * 1.8); break;
    case 'zoom-out': animZoomAt(W / 2, H / 2, view.k / 1.8); break;
    case 'reset': resetView(); break;
    case 'locate': locate(); break;
    case 'legend': { const lg = $('#legend'); const min = !lg.classList.contains('min'); lg.classList.toggle('min', min); a.setAttribute('aria-expanded', min ? 'false' : 'true'); store.legend = !min; save(); break; }
    case 'stamps-clear':
      if (a.dataset.confirm !== '1') { a.dataset.confirm = '1'; a.textContent = 'Yakin? Klik sekali lagi untuk menghapus'; setTimeout(() => { a.dataset.confirm = ''; a.textContent = 'Hapus semua stempel'; }, 4000); }
      else { store.stamps = []; save(); renderStamps(); a.dataset.confirm = ''; a.textContent = 'Hapus semua stempel'; }
      break;
    default: break;
  }
});
$('#pl-from').addEventListener('change', () => { if ($('#trip-result').innerHTML) runPlan({quiet: true}); });
$('#pl-to').addEventListener('change', () => { if ($('#trip-result').innerHTML) runPlan({quiet: true}); });
$('#pl-time').addEventListener('change', () => { if ($('#trip-result').innerHTML) runPlan({quiet: true}); });
doc.addEventListener('keydown', e => { if (e.key === 'Escape' && sel) { sel = null; clearSel(); renderDetail(); setHash(''); } });
function fromHash() { const m = /stop=(\d+)/.exec(location.hash || ''); if (m && S.get(+m[1])) { selectStop(+m[1], {k: 0.42}); return true; } return false; }
window.addEventListener('hashchange', fromHash);

/* ---------- init */
if (!store.legend) { $('#legend').classList.add('min'); $('.legend-toggle').setAttribute('aria-expanded', 'false'); }
fillSelects(); setPlanner('place:bigben', 'place:hotel');
renderList(); renderStamps(); renderInfo(); renderHereBar(); tick();
if (store.here != null && !S.get(store.here)) { store.here = null; save(); }
window.__bb = {plan: plan, S: S, PLACES: PLACES, POIS: POIS, view: view, selectStop: selectStop, runPlan: runPlan, setPlanner: setPlanner, sheet: () => sheetSt, setSheet: setSheet, snaps: sheetSnaps, mobile: isMobile};
})();
