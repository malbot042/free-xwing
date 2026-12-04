// The flight HUD and the instrument panel, ported from xwing: pitch ladder, nose mark, enemy and
// target brackets with the lock arc and the lead diamond, objective markers and edge arrows, threat
// warnings, radio, and the dashboard (SHIP, SYSTEMS, WEAPONS, RADAR, MAP, TARGET, MISSION).
// Drawn on the 2D HUD canvas in a virtual screen 360 px high (as xwing's), scaled to the window.
import { FAC, MISSIONS, MODES, TORP } from './data.js';
import { G, ZMAX, alive, aimPoint, floorBase, genAlive, isFoe, leadPoint, scene, sim, zOf } from './sim.js';
import { SETTINGS } from '../storage.js';
import { clamp, dist, mulberry, wrap } from './util.js';

export const VH = 360;
export const HUDOPTS = { mini: true, mouse: null }; // mouse: {x, y} in CSS pixels when steering with it
let ctx = null, W = 640, H = 360, CAMG = null, SCALE = 1;

// --- primitives (xwing's) ---
const mk = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
function P(pts, fill, stroke) { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.closePath(); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); } }
const mirror = (pts) => pts.map(([x, y]) => [x, -y]);
function PM(pts, fill, stroke) { P(pts, fill, stroke); P(mirror(pts), fill, stroke); }
function R(x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); }
function C(x, y, r, c) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, Math.max(0.1, r), 0, 6.283); ctx.fill(); }
function radial(col, inner) { const c = mk(64, 64), x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, `rgba(${col},1)`); g.addColorStop(inner, `rgba(${col},.55)`); g.addColorStop(1, `rgba(${col},0)`); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return c; }
const GL = { b: radial('90,170,255', 0.3), o: radial('255,140,40', 0.3), g: radial('90,255,110', 0.3), r: radial('255,70,50', 0.3), y: radial('255,230,140', 0.3), w: radial('255,255,255', 0.3), p: radial('200,120,255', 0.3) };
function glow(g, x, y, r, a = 1) { if (typeof g === 'string') g = GL[g]; ctx.globalAlpha = a; ctx.drawImage(g, x - r, y - r, r * 2, r * 2); ctx.globalAlpha = 1; }
const norm = (s) => String(s).toUpperCase();
const FONT = (sc) => `bold ${Math.round(6.6 * sc)}px "DejaVu Sans Mono", "Courier New", monospace`;
/** Text at (x, y) top: returns its width. */
function text(s, x, y, col = '#fff', sc = 1, al = 'left', sh = '#000') {
  s = norm(s);
  ctx.font = FONT(sc); ctx.textBaseline = 'top'; ctx.textAlign = al;
  if (sh) { ctx.fillStyle = sh; ctx.fillText(s, x + sc * 0.6, y + sc * 0.6); }
  ctx.fillStyle = col; ctx.fillText(s, x, y);
  return ctx.measureText(s).width;
}
function box(x, y, w, h, bg = 'rgba(2,6,18,0.8)', line = '#1d2c48') { ctx.fillStyle = bg; ctx.fillRect(x, y, w, h); ctx.fillStyle = line; ctx.fillRect(x, y, w, 1); ctx.fillRect(x, y + h - 1, w, 1); ctx.fillRect(x, y, 1, h); ctx.fillRect(x + w - 1, y, 1, h); }

// --- fighter schematics seen from above (nose to +x, right to +y), copied from xwing's plans ---
const SHIP_DRAW = {
  lanza(th) {
    const hull = '#d8d4cc', dk = '#8a8680', red = '#c8382a';
    PM([[0.7, -1.2], [-0.7, -9.6], [-2.4, -9.6], [-3.5, -1.2]], hull, dk);   // S-foils in X (seen from above)
    PM([[-1.1, -7.4], [-2.6, -7.4], [-2.6, -8.2], [-1.1, -8.2]], red);
    R(-2.4, -10.6, 9.6, 1.2, '#b0aca4'); R(-2.4, 9.4, 9.6, 1.2, '#b0aca4');   // wingtip cannons
    R(6, -10.6, 1.2, 1.2, red); R(6, 9.4, 1.2, 1.2, red);
    R(-6, -2.95, 3.4, 1.4, '#9a968e'); R(-6, 1.55, 3.4, 1.4, '#9a968e');   // engines
    P([[7.5, 0], [3.9, -0.8], [-4.8, -0.95], [-4.8, 0.95], [3.9, 0.8]], hull, dk);
    R(0.4, -0.5, 2.6, 1, '#20283a'); C(-1.7, 0, 0.5, '#e8c060');
    if (th > 0.05) { glow('r', -6.4, -2.25, 2 + th * 2.5, 0.9); glow('r', -6.4, 2.25, 2 + th * 2.5, 0.9); }
  },
  vencejo(th) {
    const hull = '#dcd8d0', red = '#c83a2a';
    P([[11, 0], [3.5, -4.4], [-5, -5.4], [-5, 5.4], [3.5, 4.4]], hull, '#8a8680');
    PM([[6, -1.5], [-3, -4.4], [-4, -3.6], [4, -0.8]], red);
    R(0.4, -6, 5.2, 1.2, '#9a968e'); R(0.4, 4.8, 5.2, 1.2, '#9a968e');       // wingtip cannons
    R(-6.3, -5.2, 6, 1.8, '#7a766e'); R(-6.3, 3.4, 6, 1.8, '#7a766e');       // engines
    R(2.2, -0.7, 2.4, 1.4, '#20283a');
    if (th > 0.05) { glow('r', -6.8, -4.3, 2.5 + th * 3); glow('r', -6.8, 4.3, 2.5 + th * 3); }
  },
  albatros(th) {
    const hull = '#d4d0c4', yel = '#d8b048';
    R(-9.2, -8.35, 13.4, 1.9, '#b8b4a8'); R(-9.2, 6.45, 13.4, 1.9, '#b8b4a8');   // engine nacelles, trailing back
    R(-10.6, -8.3, 1.4, 1.8, '#5a5a62'); R(-10.6, 6.5, 1.4, 1.8, '#5a5a62');
    R(-4, -8.35, 1, 1.9, yel); R(-4, 6.45, 1, 1.9, yel);
    R(-1.2, -7.7, 1.2, 15.4, '#a8a498');                                     // crossbar
    P([[10.5, 0], [8.2, -0.6], [-1.3, -1.0], [-2.5, -0.8], [-2.5, 0.8], [-1.3, 1.0], [8.2, 0.6]], hull, '#7a766e');
    R(4.4, -0.55, 2, 1.1, '#20283a'); R(6.1, -0.4, 3, 0.8, yel); C(2.6, 0, 0.9, '#5a5a62');   // canopy, nose stripe, turret
    R(10, -0.6, 1.6, 0.3, '#5a5a62'); R(10, 0.3, 1.6, 0.3, '#5a5a62');       // nose cannons
    if (th > 0.05) { glow('r', -11, -7.4, 2.5 + th * 3); glow('r', -11, 7.4, 2.5 + th * 3); }
  },
  martillo(th) {
    const hull = '#c8c4bc', dk = '#6a6660';
    // same plan as the 3D model: blade wing across, cockpit pod left, weapons pod right
    P([[2.2, -13.2], [3, -11.5], [3, 11.5], [2.4, 13.2], [-2.6, 13.6], [-3.8, 10], [-3.8, -10], [-2.4, -13.2]], hull, dk);
    R(-2.4, -10.5, 4, 21, '#8a8680');                                   // raised spine
    R(-3.3, -9, 1.4, 6, '#c86a2a'); R(-3.3, 3, 1.4, 6, '#c86a2a');            // trim plates
    R(2.5, -13.5, 6, 1, '#5a5a62'); R(2.5, 12.6, 6, 1, '#5a5a62'); R(3, -0.4, 5, 0.8, '#5a5a62');  // cannons
    P([[7.1, -14.6], [4.9, -15.5], [-2.1, -15.9], [-2.1, -13.3], [4.9, -13.7]], '#d8d4cc', dk);   // cockpit pod
    R(2.5, -15.1, 2.6, 1, '#20283a');
    P([[5.2, 14.2], [3.6, 13.5], [-2.4, 13.25], [-2.4, 15.15], [3.6, 14.9]], '#c8c4bc', dk);    // weapons pod
    R(-4.1, -1.5, 5, 3, '#a8a49c'); R(-1.6, -0.25, 4.8, 0.5, '#d8d4cc'); // engine block and S-foils
    R(-4.8, -1.4, 0.8, 2.8, '#5a5a62');
    if (th > 0.05) { glow('r', -5.5, -0.7, 2.5 + th * 3); glow('r', -5.5, 0.7, 2.5 + th * 3); }
  },
  espina(th) {
    const wing = '#2a2e38', fr = '#6a7080';
    R(-5.2, -6.6, 12.3, 0.9, wing); R(-5.2, 5.7, 12.3, 0.9, wing);         // hexagonal panels, edge-on
    R(-0.4, -5.8, 0.8, 11.6, '#5a6070');                                     // pylons
    C(0, 0, 2.5, '#6a7080'); C(1.2, 0, 1.2, '#1a2230'); ctx.strokeStyle = '#8a96b0'; ctx.lineWidth = 0.5; ctx.beginPath(); ctx.arc(1.2, 0, 1.2, 0, 6.283); ctx.stroke();
    R(1.5, -1, 1.8, 0.4, fr); R(1.5, 0.6, 1.8, 0.4, fr);                    // chin cannons
    if (th > 0.05) glow('b', -3, 0, 2 + th * 2.5);
  },
  aguijon(th) {
    const wing = '#2a2e38';
    R(-4.6, -6.5, 11.4, 0.9, wing); R(-4.6, 5.6, 11.4, 0.9, wing);         // dagger panels, edge-on
    R(-0.4, -5.6, 0.8, 11.2, '#5a6070');
    C(0, 0, 2.3, '#6a7080'); C(1.1, 0, 1.1, '#1a2230');
    R(6.4, -6.4, 1.6, 0.6, '#ff5a4a'); R(6.4, 5.8, 1.6, 0.6, '#ff5a4a');   // wingtip cannons
    if (th > 0.05) glow('b', -2.8, 0, 2 + th * 2.5);
  },
  mazo(th) {
    const wing = '#2a2e38', fr = '#6a7080';
    R(-5.8, -7.9, 12.3, 0.9, wing); R(-5.8, 7.0, 12.3, 0.9, wing);         // wing panels, edge-on
    R(-0.35, -7.0, 0.7, 2.6, fr); R(-0.35, 4.0, 0.7, 3.0, fr); R(-0.8, -0.5, 1.6, 1, fr);   // pylons and connector
    C(0.6, -2.3, 2.2, '#6a7080'); C(1.8, -2.3, 1.0, '#1a2230');               // cockpit
    P([[4.7, 2.3], [2.9, 0.6], [-4.1, 0.5], [-4.1, 4.1], [2.9, 4.0]], '#5a6070', '#3a3e48');   // bomb pod
    R(1.3, -3.1, 2.6, 0.35, fr); R(1.3, -1.8, 2.6, 0.35, fr);               // chin cannons
    if (th > 0.05) { glow('b', -2.7, -2.3, 2 + th * 2.5); glow('b', -5.3, 2.3, 2.5 + th * 2.5); }
  },
  cuchilla(th) {
    const wing = '#2a2e38', fr = '#7a8090';
    PM([[5, -6.1], [7, -6.6], [5.2, -8.0], [-0.5, -8.7], [-5.2, -8.6], [-4.2, -6.1]], wing, fr);   // bent wings
    R(-0.3, -6, 0.6, 12, '#5a6070');
    R(-3.2, -1.3, 2.6, 2.6, '#5a6070');
    C(0, 0, 2.4, '#7a8090'); C(1.3, 0, 1.2, '#1a2230');
    R(2.6, -1.5, 3.9, 0.4, fr); R(2.6, 1.1, 3.9, 0.4, fr);                  // twin cannons
    if (th > 0.05) { glow('b', -3.6, -0.7, 2 + th * 2.5); glow('b', -3.6, 0.7, 2 + th * 2.5); }
  },
  drone() {
    P([[4, 0], [0, -4], [-4, 0], [0, 4]], '#9a9aa0', '#5a5a60'); ctx.strokeStyle = '#ffa040'; ctx.beginPath(); ctx.arc(0, 0, 5, 0, 6.283); ctx.stroke();
  },
};

// --- projection through the game camera (simulation coordinates in, virtual screen pixels out) ---
function ckView(x, y, z = 0) { const p = CAMG.toCam(x, z, -y); return { f: p[2], l: p[0], u: p[1] }; }
function ckProj(v) { const s = CAMG.focal / SCALE / v.f; return { x: CAMG.center[0] / SCALE + v.l * s, y: CAMG.center[1] / SCALE - v.u * s, s }; }
function ckPt(x, y, z = 0) { const v = ckView(x, y, z); if (v.f < 4) return null; const q = ckProj(v); q.f = v.f; return q; }
/** Screen point of a direction at infinity (heading az, elevation el). */
function ckSky(az, el) {
  const d = 1e5, cx = CAMG.x, cy = CAMG.y, cz = CAMG.z;
  const p = CAMG.toCam(cx + Math.cos(el) * Math.cos(az) * d, cy + Math.sin(el) * d, cz - Math.cos(el) * Math.sin(az) * d);
  if (p[2] < 1) return null;
  return ckProj({ f: p[2], l: p[0], u: p[1] });
}
const ckOnScreen = (q) => q && q.x > 8 && q.x < W - 8 && q.y > 8 && q.y < H - PANEL_H;
function ckMarker(q, col, label, wx, wy) {
  const d = Math.round(Math.hypot(wx - sim.player.x, wy - sim.player.y) / 10);
  ctx.strokeStyle = col; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(q.x, q.y - 4); ctx.lineTo(q.x + 4, q.y); ctx.lineTo(q.x, q.y + 4); ctx.lineTo(q.x - 4, q.y); ctx.closePath(); ctx.stroke();
  text((label ? label + ' ' : '') + d + 'M', q.x, q.y - 12, col, 1, 'center');
}
// an arrow at the edge of the view toward something outside it
function ckEdge(wx, wy, wz, col, label) {
  const v = ckView(wx, wy, wz); let dx = v.l, dy = -v.u;
  if (v.f < 0 && Math.hypot(dx, dy) < 1) dy = 1;
  const a = Math.atan2(dy, dx), rx = W * 0.44, ry = (H - PANEL_H - 4) * 0.42, cx = W / 2, cy = (H - PANEL_H) / 2 + 4;
  const x = cx + Math.cos(a) * rx, y = cy + Math.sin(a) * ry;
  ctx.save(); ctx.translate(x, y); ctx.rotate(a); P([[6, 0], [-3, -5], [-3, 5]], col); ctx.restore();
  text((label ? label + ' ' : '') + Math.round(Math.hypot(wx - sim.player.x, wy - sim.player.y) / 10) + 'M', clamp(x - Math.cos(a) * 20, 24, W - 24), clamp(y - Math.sin(a) * 12 - 2, 10, H - PANEL_H - 10), col, 1, 'center');
}

function ckHUD() {
  const p = sim.player, cx = W / 2, live = p && p.alive;
  if (!p) return;
  // pitch ladder: the level line and a mark every 10 degrees, tilted with the bank
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H - PANEL_H); ctx.clip();
  ctx.strokeStyle = 'rgba(120,200,160,0.45)'; ctx.lineWidth = 1;
  // the heading the camera really looks toward, in simulation terms
  const az = Math.atan2(-Math.cos(CAMG.yaw), Math.sin(CAMG.yaw)) + (Math.cos(CAMG.pitch) < 0 ? Math.PI : 0);
  for (let k = -6; k <= 6; k++) {
    const el = k * 0.1745, w = k ? 0.06 : 0.17, q0 = ckSky(az, el), qa = ckSky(az - w, el), qb = ckSky(az + w, el);
    if (!q0 || !qa || !qb) continue;
    const m = (u, v, t) => ({ x: u.x + (v.x - u.x) * t, y: u.y + (v.y - u.y) * t }), a2 = m(qa, q0, 0.65), b2 = m(qb, q0, 0.65);
    ctx.beginPath(); ctx.moveTo(qa.x, qa.y); ctx.lineTo(a2.x, a2.y); ctx.moveTo(qb.x, qb.y); ctx.lineTo(b2.x, b2.y); ctx.stroke();
    if (k) text(String(Math.abs(k * 10)), qb.x + 4, qb.y - 2, 'rgba(120,200,160,0.7)', 1, 'left', null);
  }
  ctx.restore();
  if (!live) {
    for (const e of sim.ents) if (e.alive && e.kind === 'ship' && e.side === 1) { const q = ckPt(e.x, e.y, e.z); if (ckOnScreen(q) && q.f < 2500) drawBrackets(q.x, q.y, Math.max(5, e.t.r * 1.6 * q.s), 'rgba(255,74,58,0.55)'); }
    for (const w of G.waypts) { const z = w.z != null ? w.z : 0, q = ckPt(w.x, w.y, z); if (ckOnScreen(q)) ckMarker(q, w.col, w.label, w.x, w.y); }
    return;
  }
  // nose: where the fighter points (the lasers go there)
  const cpn = Math.cos(p.pitch), nq = ckPt(p.x + Math.cos(p.a) * cpn * 900, p.y + Math.sin(p.a) * cpn * 900, p.z + Math.sin(p.pitch) * 900);
  // enemies
  for (const e of sim.ents) if (e.alive && e.kind === 'ship' && e.side === 1 && e !== p.target) { const q = ckPt(e.x, e.y, e.z); if (ckOnScreen(q) && q.f < 2500) drawBrackets(q.x, q.y, Math.max(5, e.t.r * 1.6 * q.s), 'rgba(255,74,58,0.55)'); }
  // objectives: shown in radar/map panel (no off-panel arrows/markers)
  // target
  const t = p.target;
  if (t && t.alive) {
    const ap = aimPoint(t, p), tz = zOf(t), q = ckPt(ap.x, ap.y, tz), col = p.locked ? '#ff4a3a' : '#ffd23a';
    if (ckOnScreen(q)) {
      const r = Math.max(6, (t.kind === 'cap' ? 18 : t.t.r * 1.6) * q.s) + 3, dz = Math.round((tz - p.z) / 10);
      drawBrackets(q.x, q.y, r + (1 - p.lock) * 10, col);
      text(trunc(t.kind === 'cap' ? t.name : t.t.name, 22), q.x, q.y - r - (1 - p.lock) * 10 - 9, col, 1, 'center');
      if (p.lock > 0 && !p.locked) { ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(q.x, q.y, r + 6, -Math.PI / 2, -Math.PI / 2 + p.lock * 6.283); ctx.stroke(); }
      text((p.locked ? 'BLOCADO ' : '') + Math.round(dist(p, t) / 10) + 'M' + (Math.abs(dz) > 2 ? (dz > 0 ? ' ^' : ' V') + Math.abs(dz) : ''), q.x, q.y + r + 4, col, 1, 'center');
      if (t.kind === 'ship') { const lp = leadPoint(p, t, p.t.gun.spd), lq = ckPt(lp.x, lp.y, tz + (t.vz || 0) * lp.d / p.t.gun.spd); if (lq) { ctx.strokeStyle = '#ffd23a'; ctx.beginPath(); ctx.moveTo(lq.x, lq.y - 3); ctx.lineTo(lq.x + 3, lq.y); ctx.lineTo(lq.x, lq.y + 3); ctx.lineTo(lq.x - 3, lq.y); ctx.closePath(); ctx.stroke(); } }
    }
  }
  // gunsight on the nose: red when the cannons are aiming at the target by themselves
  if (nq) {
    const hm = G.hitMark > 0, mc = hm ? '#ff6a4a' : p.focus ? '#ff4a3a' : '#7fe6ff', mx = Math.round(nq.x), my = Math.round(nq.y);
    ctx.strokeStyle = mc; ctx.fillStyle = mc; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(mx + 0.5, my + 0.5, p.focus ? 9 : 7, 0, 6.283); ctx.stroke();
    ctx.fillRect(mx - 12, my, 5, 1); ctx.fillRect(mx + 8, my, 5, 1); ctx.fillRect(mx, my - 12, 1, 5); ctx.fillRect(mx, my + 8, 1, 5); ctx.fillRect(mx, my, 1, 1);
    if (p.focus) text('ENFOCADO', mx, my + 14, '#ff4a3a', 1, 'center');
  }
  // threats: incoming missile, being locked, and who marks you
  const T = G.threat, wy = 44, blink = (G.t * 6 | 0) % 2;
  if (T && T.missile) {
    text('¡MISIL! ' + Math.round(T.md / 10) + 'M · VIRA O TONEL (Q/E)', cx, wy, blink ? '#ff4a3a' : '#ffd23a', 1, 'center');
  } else if (T && T.locked) text('¡TE HAN BLOCADO! ' + trunc(T.locked.t.name, 16), cx, wy, blink ? '#ff4a3a' : '#802020', 1, 'center');
  else if (T && T.locking) text('TE ESTÁN BLOCANDO: ' + trunc(T.locking.t.name, 16), cx, wy, '#ffd23a', 1, 'center');
  else if (T && T.markT > 0 && T.markBy && T.markBy.alive) text('TE MARCA ' + trunc(T.markBy.t.name, 16) + ' (Y PARA FIJARLO)', cx, wy, '#ffb040', 1, 'center');
  if (p.z > ZMAX - 40 || p.z < Math.max(-ZMAX + 40, floorBase() + 60)) text(p.z > 0 ? 'TECHO DE COMBATE' : scene().solid ? 'SUELO' : scene().ground === 'clouds' ? 'MAR DE NUBES' : 'FONDO DE COMBATE', cx, (H - PANEL_H) * 0.6, (G.t * 4 | 0) % 2 ? '#ff4a3a' : '#ffd23a', 1, 'center');
}

/** Draw the whole flight HUD. `cam` is the game camera; the canvas is in CSS pixels. */
export function drawCockpitHUD(context, cam, cssW, cssH) {
  ctx = context; CAMG = cam;
  SCALE = cssH / VH; W = cssW / SCALE; H = VH;
  ctx.save(); ctx.scale(SCALE, SCALE);
  ckHUD();
  // mouse aim: the sight the mouse moves (where the lasers go), with a faint line from the nose,
  // which turns to follow it
  const p = sim.player, live = HUDOPTS.mouse && p && p.alive && G.state === 'play', a = live && p.mouseAim, st = live && p.mouseStick;
  // mouse as a stick: its dead zone at the centre of the view and where the stick is now
  if (st) {
    const cx = Math.round(W / 2) + 0.5, cy = Math.round((H - PANEL_H) / 2) + 0.5, R = (H - PANEL_H) * 0.3;
    const mx = cx + st.x * R, my = cy + st.y * R, off = Math.hypot(st.x, st.y) > 0.08;
    ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,210,58,0.22)'; ctx.beginPath(); ctx.arc(cx, cy, R * 0.08 + 1, 0, 6.283); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, 6.283); ctx.stroke();
    if (off) { ctx.strokeStyle = 'rgba(255,210,58,0.4)'; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(mx, my); ctx.stroke(); }
    ctx.strokeStyle = off ? '#ffd23a' : 'rgba(255,210,58,0.5)'; ctx.beginPath(); ctx.arc(mx, my, 3, 0, 6.283); ctx.stroke();
  }
  if (a) {
    const cp = Math.cos(p.pitch), q = ckPt(p.x + a.x * 2000, p.y + a.y * 2000, p.z + a.z * 2000);
    const n = ckPt(p.x + Math.cos(p.a) * cp * 2000, p.y + Math.sin(p.a) * cp * 2000, p.z + Math.sin(p.pitch) * 2000);
    if (q) {
      const mx = Math.round(q.x) + 0.5, my = Math.round(q.y) + 0.5, on = p.focus ? '#ff4a3a' : '#ffd23a';
      if (!p.aimOn) ctx.globalAlpha = 0.35;   // mouse idle: the sight rides on the nose
      if (n && Math.hypot(q.x - n.x, q.y - n.y) > 7) { ctx.strokeStyle = 'rgba(255,210,58,0.3)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(n.x, n.y); ctx.lineTo(mx, my); ctx.stroke(); }
      ctx.strokeStyle = on; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(mx, my, 5, 0, 6.283); ctx.stroke();
      ctx.fillStyle = on; for (const [dx, dy] of [[-9, 0], [6, 0], [0, -9], [0, 6]]) ctx.fillRect(mx - 0.5 + dx, my - 0.5 + dy, dx ? 3 : 1, dy ? 3 : 1);
      ctx.fillRect(mx - 0.5, my - 0.5, 1, 1);
      ctx.globalAlpha = 1;
    }
  }
  drawHUD();
  drawHelmetHUD();
  ctx.restore();
}

function drawHelmetHUD() {
  const mode = SETTINGS.helmetHud || 'off';
  if (mode === 'off') return;
  const p = sim.player;
  if (!p || !p.alive) return;
  const palettes = {
    green: { main: '#7dff3a', dim: 'rgba(125,255,58,0.45)', box: 'rgba(125,255,58,0.8)' },
    red: { main: '#ff4a3a', dim: 'rgba(255,74,58,0.45)', box: 'rgba(255,74,58,0.8)' },
    yellow: { main: '#ffd23a', dim: 'rgba(255,210,58,0.45)', box: 'rgba(255,210,58,0.8)' },
    white: { main: '#f5f8ff', dim: 'rgba(245,248,255,0.45)', box: 'rgba(245,248,255,0.8)' },
  };
  const pal = palettes[mode] || palettes.green;
  const cx = W / 2, cy = (H - PANEL_H) / 2;
  ctx.save();
  ctx.strokeStyle = pal.main; ctx.fillStyle = pal.main; ctx.lineWidth = 1;
  // horizon line
  const pitch = (p.pitch || 0) * 57.2958;
  const roll = p.roll || 0;
  const dy = clamp(pitch * 1.2, -80, 80);
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(-roll);
  ctx.globalAlpha = 0.6;
  ctx.beginPath(); ctx.moveTo(-90, dy); ctx.lineTo(-20, dy); ctx.moveTo(20, dy); ctx.lineTo(90, dy); ctx.stroke();
  for (let m = -30; m <= 30; m += 10) {
    if (m === 0) continue;
    const yy = dy - m * 1.2;
    const w = m % 20 === 0 ? 24 : 14;
    ctx.beginPath(); ctx.moveTo(-w, yy); ctx.lineTo(w, yy); ctx.stroke();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
  // reticle
  ctx.beginPath(); ctx.arc(cx, cy, 12, 0, 6.283); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx - 22, cy); ctx.lineTo(cx - 14, cy); ctx.moveTo(cx + 14, cy); ctx.lineTo(cx + 22, cy); ctx.stroke();
  // speed/alt/heading boxes
  const spd = Math.round(Math.hypot(p.vx, p.vy));
  const alt = Math.round(p.z || 0);
  const hdg = ((Math.round((p.a * 180 / Math.PI) % 360) + 360) % 360);
  ctx.font = '10px "DejaVu Sans Mono", "Courier New", monospace'; ctx.textBaseline = 'middle';
  ctx.globalAlpha = 0.85;
  ctx.strokeStyle = pal.box; ctx.strokeRect(cx - 120, cy - 12, 44, 24); ctx.strokeRect(cx + 76, cy - 12, 52, 24);
  ctx.fillStyle = pal.main; ctx.textAlign = 'right'; ctx.fillText(String(spd), cx - 82, cy - 1);
  ctx.textAlign = 'left'; ctx.fillText(String(alt), cx + 82, cy - 1);
  ctx.font = '7px "DejaVu Sans Mono", "Courier New", monospace'; ctx.fillStyle = pal.dim;
  ctx.textAlign = 'right'; ctx.fillText('SPD', cx - 82, cy + 8);
  ctx.textAlign = 'left'; ctx.fillText('ALT', cx + 82, cy + 8);
  ctx.textAlign = 'center'; ctx.fillStyle = pal.main; ctx.font = '10px "DejaVu Sans Mono", "Courier New", monospace';
  ctx.fillText(String(hdg).padStart(3, '0') + '°', cx, cy - 38);
  ctx.restore();
}

// ---------- HUD ----------
const sideCol = e => e.side === 0 ? '#5aa8ff' : '#ff4a3a';
function drawBrackets(x, y, r, col) {
  ctx.fillStyle = col; const k = 4;
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const cx = Math.round(x + sx * r), cy = Math.round(y + sy * r); ctx.fillRect(sx < 0 ? cx : cx - k + 1, cy, k, 1); ctx.fillRect(cx, sy < 0 ? cy : cy - k + 1, 1, k); }
}
function drawRadar(cx, cy, R0, inPanel) {
  const p = sim.player, range = 2200, rot = -p.a - Math.PI / 2;
  ctx.fillStyle = 'rgba(2,8,20,0.78)'; ctx.beginPath(); ctx.arc(cx, cy, R0 + 2, 0, 6.283); ctx.fill();
  ctx.strokeStyle = '#1d3a5a'; ctx.lineWidth = 1; for (const k of [1, 0.5]) { ctx.beginPath(); ctx.arc(cx, cy, R0 * k, 0, 6.283); ctx.stroke(); }
  ctx.beginPath(); ctx.moveTo(cx - R0, cy); ctx.lineTo(cx + R0, cy); ctx.moveTo(cx, cy - R0); ctx.lineTo(cx, cy + R0); ctx.stroke();
  // barrido
  const sw = (G.t * 2.2) % 6.283; ctx.fillStyle = 'rgba(90,170,255,0.12)'; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, R0, sw, sw + 0.5); ctx.closePath(); ctx.fill();
  const cr = Math.cos(rot), sr = Math.sin(rot);
  const blip = (wx, wy, col, s) => { const dx = (wx - p.x) / range * R0, dy = (wy - p.y) / range * R0; let x = dx * cr - dy * sr, y = dx * sr + dy * cr; const d = Math.hypot(x, y); if (d > R0) { x *= R0 / d; y *= R0 / d; ctx.globalAlpha = 0.5; } ctx.fillStyle = col; ctx.fillRect(Math.round(cx + x - s / 2), Math.round(cy + y - s / 2), s, s); ctx.globalAlpha = 1; };
  for (const r of sim.rocks) if (Math.abs(r.x - p.x) < range && Math.abs(r.y - p.y) < range) blip(r.x, r.y, '#4a4640', r.r > 30 ? 2 : 1);
  for (const e of sim.ents) if (e.alive && e !== p) { blip(e.x, e.y, e.kind === 'ship' && e.t.id === 'drone' ? '#ffb040' : sideCol(e), e.kind === 'cap' ? 4 : 2); if (e.kind === 'ship' && Math.abs(e.z - p.z) > 80) { const dx = (e.x - p.x) / range * R0, dy = (e.y - p.y) / range * R0, x = dx * cr - dy * sr, y = dx * sr + dy * cr; if (Math.hypot(x, y) < R0) { ctx.fillStyle = '#c8d0e0'; ctx.fillRect(Math.round(cx + x), Math.round(cy + y) + (e.z > p.z ? -3 : 2), 1, 1); } } }
  for (const t of sim.torps) blip(t.x, t.y, '#ffffff', 1);
  for (const w of G.waypts) if (!w.ent) blip(w.x, w.y, w.col, 3);
  if (p.target && p.target.alive) { ctx.globalAlpha = (G.t * 4 | 0) % 2 ? 1 : 0.4; blip(p.target.x, p.target.y, '#ffd23a', 3); ctx.globalAlpha = 1; }
  P([[cx, cy - 4], [cx - 3, cy + 3], [cx + 3, cy + 3]], '#e8f0ff');
  if (!inPanel) text('RADAR', cx, cy + R0 + 4, '#5a7aa0', 1, 'center');
}
function drawMinimap(x0, y0, S, inPanel) {
  const p = sim.player && sim.player.alive ? sim.player : G.spectate || sim.player, range = 7000, k = S / (range * 2), cxw = p ? p.x : G.cam.x, cyw = p ? p.y : G.cam.y;
  box(x0, y0, S, S, 'rgba(2,8,20,0.8)', '#16223a');
  const mx = wx => x0 + S / 2 + (wx - cxw) * k, my = wy => y0 + S / 2 + (wy - cyw) * k;
  const inb = (x, y) => x >= x0 + 1 && y >= y0 + 1 && x < x0 + S - 1 && y < y0 + S - 1;
  // zona de asteroides de la misión
  if (G.field) { ctx.strokeStyle = 'rgba(160,140,110,0.4)'; ctx.beginPath(); ctx.arc(mx(G.field.x), my(G.field.y), G.field.r * k, 0, 6.283); ctx.stroke(); }
  ctx.save(); ctx.beginPath(); ctx.rect(x0 + 1, y0 + 1, S - 2, S - 2); ctx.clip();
  for (const g of sim.gates) { const x = mx(g.x), y = my(g.y); if (g.i >= (G.impl.gi || 0)) { ctx.fillStyle = g.i === G.impl.gi ? '#ffd23a' : '#6a5a2a'; ctx.fillRect(x - 1, y - 1, 2, 2); } }
  for (const w of G.waypts) { const x = mx(w.x), y = my(w.y); ctx.strokeStyle = w.col; ctx.strokeRect(Math.round(x) - 2.5, Math.round(y) - 2.5, 5, 5); }
  for (const e of sim.ents) {
    if (!e.alive) continue; const x = mx(e.x), y = my(e.y);
    if (e.kind === 'cap') { ctx.save(); ctx.translate(x, y); ctx.rotate(e.a); ctx.scale(k, k); P(e.c.poly, sideCol(e)); ctx.restore(); }
    else if (e !== sim.player) { ctx.fillStyle = e.t.id === 'drone' ? '#ffb040' : sideCol(e); ctx.fillRect(Math.round(x), Math.round(y), 1, 1); }
  }
  ctx.restore();
  if (sim.player && sim.player.alive) { ctx.save(); ctx.translate(mx(sim.player.x), my(sim.player.y)); ctx.rotate(sim.player.a); P([[3, 0], [-2, -2], [-2, 2]], '#ffffff'); ctx.restore(); }
  // edge indicators (telemetry/map only)
  const edge = (wx, wy, col) => {
    const x = mx(wx), y = my(wy); if (inb(x, y)) return;
    const cxm = x0 + S / 2, cym = y0 + S / 2, dx = x - cxm, dy = y - cym;
    const len = Math.hypot(dx, dy) || 1, tx = dx / len, ty = dy / len;
    const t = Math.min(tx > 0 ? (x0 + S - 4 - cxm) / tx : tx < 0 ? (x0 + 4 - cxm) / tx : Infinity, ty > 0 ? (y0 + S - 4 - cym) / ty : ty < 0 ? (y0 + 4 - cym) / ty : Infinity);
    const ex = cxm + tx * t, ey = cym + ty * t, a = Math.atan2(tx, -ty);
    ctx.save(); ctx.translate(ex, ey); ctx.rotate(a); ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, -4); ctx.lineTo(-2.5, 2.5); ctx.lineTo(2.5, 2.5); ctx.closePath(); ctx.fill(); ctx.restore();
  };
  for (const w of G.waypts) if (!w.ent) edge(w.x, w.y, w.col);
  if (sim.player && sim.player.target && sim.player.target.alive) edge(sim.player.target.x, sim.player.target.y, '#ffd23a');
  text('N', x0 + S / 2, y0 + 2, '#5a7aa0', 1, 'center');
}
export function drawHUD() {
  const p = sim.player, F = FAC[G.fac];
  // daño recibido: viñeta roja
  if (G.hurt > 0) { const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.6); g.addColorStop(0, 'rgba(255,0,0,0)'); g.addColorStop(1, `rgba(255,30,20,${G.hurt * 0.45})`); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
  // radio (arriba a la izquierda), avisos y titulares
  let y = 6;
  for (const m of G.msgs) { const a = clamp(m.t, 0, 1); ctx.globalAlpha = a; if (m.who) { const w = text(m.who + ':', 6, y, '#ffd23a'); text(m.txt, 6 + w + 4, y, m.col); } else text(m.txt, 6, y, m.col); ctx.globalAlpha = 1; y += 8; }
  if (G.toast) text(G.toast.t, W / 2, H / 2 + 46, '#ffd23a', 1, 'center');
  if (G.banner) { const b = G.banner, a = clamp(b.t, 0, 1); ctx.globalAlpha = a; text(b.txt, W / 2, H * 0.24, b.col, 3, 'center'); if (b.sub) text(b.sub, W / 2, H * 0.24 + 20, '#e8ecff', 1, 'center'); ctx.globalAlpha = 1; }
  if (p && !p.alive) text('DERRIBADO', W / 2, H - PANEL_H - 22, '#ff4a3a', 2, 'center');
  drawPanel();
}

// ---------- panel de mando (franja inferior) ----------
// salpicadero metálico con pantallas empotradas:
// NAVE (esquema, escudos, impactos) · SISTEMAS (velocidad, niveles, altitud) · ARMAS · RADAR · MAPA · BLANCO (monitor) · MISION
const PANEL_H = 70;
const trunc = (s, n) => { s = norm(s); return s.length > n ? s.slice(0, Math.max(1, n - 1)) + '.' : s; };
// pantalla empotrada con marco biselado
function pScreen(x, y, w, h) {
  ctx.fillStyle = '#323a46'; ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  ctx.fillStyle = '#06080c'; ctx.fillRect(x - 1, y - 1, w + 2, 1); ctx.fillRect(x - 1, y - 1, 1, h + 2);
  ctx.fillStyle = '#4a5464'; ctx.fillRect(x - 1, y + h, w + 2, 1); ctx.fillRect(x + w, y - 1, 1, h + 2);
  ctx.fillStyle = '#020508'; ctx.fillRect(x, y, w, h);
  const g = ctx.createRadialGradient(x + w / 2, y + h / 2, 2, x + w / 2, y + h / 2, Math.max(w, h) * 0.7);
  g.addColorStop(0, 'rgba(40,80,110,0.16)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
}
// cristal: líneas de barrido y reflejo
function pGlass(x, y, w, h) {
  ctx.fillStyle = 'rgba(0,0,0,0.2)'; for (let yy = y + 1; yy < y + h; yy += 2) ctx.fillRect(x, yy, w, 1);
  ctx.fillStyle = 'rgba(200,230,255,0.035)'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w * 0.5, y); ctx.lineTo(x + w * 0.3, y + h); ctx.lineTo(x, y + h); ctx.closePath(); ctx.fill();
}
const pLabel = (t, x, y, col = '#3e6080') => text(t, x, y, col, 1, 'left', null);
// barra de segmentos (horizontal)
function segBar(x, y, w, f, col, n = 0) {
  n = n || Math.max(4, Math.floor(w / 4)); const sw = w / n, on = Math.round(clamp(f, 0, 1) * n);
  for (let i = 0; i < n; i++) { ctx.fillStyle = i < on ? col : '#0e1824'; ctx.fillRect(Math.round(x + i * sw), y, Math.max(1, Math.round(sw) - 1), 3); }
}
// columna de segmentos (vertical), se llena de abajo arriba
function segCol(x, y, w, h, f, col, n = 10) {
  const sh = h / n, on = Math.round(clamp(f, 0, 1) * n);
  for (let i = 0; i < n; i++) { ctx.fillStyle = i < on ? col : '#0e1824'; ctx.fillRect(x, Math.round(y + h - (i + 1) * sh), w, Math.max(1, Math.round(sh) - 1)); }
}
const lvlCol = f => f > 0.5 ? '#7dff3a' : f > 0.25 ? '#ffd23a' : (G.t * 4 | 0) % 2 ? '#ff4a3a' : '#902818';
const sideName = a => Math.abs(a) < 0.785 ? 'PROA' : Math.abs(a) > 2.356 ? 'POPA' : a > 0 ? 'ESTRIBOR' : 'BABOR';
// holograma: la silueta de una nave en un lienzo aparte, teñida
const holoCv = [mk(96, 96), mk(96, 96)];
// drawn holograms are kept for a while: the same ship, tint and angle look the same next frame
const holoCache = new Map();
function holo(i, draw, tint, a, key) {
  if (key) {
    const hit = holoCache.get(key);
    if (hit) return hit;
    if (holoCache.size > 80) holoCache.clear();
  }
  const c = key ? mk(96, 96) : holoCv[i], x = c.getContext('2d'), sv = ctx;
  x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; x.clearRect(0, 0, 96, 96);
  ctx = x; x.save(); x.translate(48, 48); draw(); x.restore(); ctx = sv;
  x.globalCompositeOperation = 'source-atop'; x.globalAlpha = a; x.fillStyle = tint; x.fillRect(0, 0, 96, 96);
  x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
  if (key) holoCache.set(key, c);
  return c;
}
// esquema de una nave (proa arriba) con su anillo de escudos, impactos recientes y marcas en el casco
// rot: giro extra (rumbo relativo del blanco); mono: color del monitor
function shipSchematic(e, cx, cy, size, rot, idx, mono) {
  const r = e.t.r, k = size / (r * 3.1), A = rot - Math.PI / 2, ca = Math.cos(A), sa = Math.sin(A);
  const L = (lx, ly) => ({ x: cx + (lx * ca - ly * sa) * k, y: cy + (lx * sa + ly * ca) * k });
  const hf = clamp(e.hull / e.maxHull, 0, 1);
  const tint = mono || (hf > 0.5 ? '#5ab0ff' : hf > 0.25 ? '#ffb040' : '#ff4a3a');
  const qA = Math.round(A * 20) / 20, qth = Math.round((e.th || 0) * 4) / 4, qa = mono ? 0.75 : Math.round((0.18 + (1 - hf) * 0.5) * 10) / 10;
  const img = holo(idx, () => { ctx.rotate(qA); ctx.scale(k, k); SHIP_DRAW[e.id](qth); }, tint, qa, [e.id, tint, qa, qA, k.toFixed(2), qth].join('|'));
  ctx.drawImage(img, Math.round(cx - 48), Math.round(cy - 48));
  if (e.flash > 0) { ctx.globalCompositeOperation = 'lighter'; glow(GL.o, cx, cy, r * k * 1.3, e.flash * 0.6); ctx.globalCompositeOperation = 'source-over'; }
  // anillo de escudos: 16 segmentos, más tenues cuanto más bajos
  const R0 = r * 1.4 * k, N = 16, sf = e.t.shield ? clamp(e.shield / e.t.shield, 0, 1) : 0, hits = (e.hits || []).filter(h => G.t - h.t < 0.9);
  for (let i = 0; i < N; i++) {
    const a0 = i / N * 6.283 + 0.06, a1 = (i + 1) / N * 6.283 - 0.06, am = (a0 + a1) / 2;
    let fl = 0; for (const h of hits) if (h.sh) { const sa2 = Math.atan2(Math.sin(h.a + A), Math.cos(h.a + A)), d = Math.abs(wrap(am - sa2)); if (d < 0.6) fl = Math.max(fl, (1 - d / 0.6) * (1 - (G.t - h.t) / 0.9)); }
    if (!e.t.shield) { if (i % 2) continue; ctx.strokeStyle = '#1a2430'; }
    else ctx.strokeStyle = fl > 0.05 ? `rgba(230,245,255,${0.5 + fl * 0.5})` : sf > 0.01 ? `rgba(110,190,255,${0.45 + sf * 0.55})` : '#1a2430';
    ctx.lineWidth = fl > 0.3 ? 2 : 1; ctx.beginPath(); ctx.arc(cx, cy, R0, a0, a1); ctx.stroke();
  }
  ctx.lineWidth = 1;
  // marcas en el casco (las recientes parpadean)
  for (const sc of e.scars || []) { const q = L(sc.x, sc.y), age = G.t - sc.t; ctx.fillStyle = age < 1.2 ? ((G.t * 10 | 0) % 2 ? '#ffffff' : '#ff8030') : 'rgba(255,70,40,0.75)'; ctx.fillRect(Math.round(q.x) - 1, Math.round(q.y) - 1, age < 1.2 ? 3 : 2, age < 1.2 ? 3 : 2); }
  // impactos en el casco sin escudo: flecha roja desde ese lado
  for (const h of hits) if (h.hull) { const sa2 = h.a + A, x = cx + Math.cos(sa2) * (R0 + 4), y = cy + Math.sin(sa2) * (R0 + 4); ctx.save(); ctx.translate(x, y); ctx.rotate(sa2 + Math.PI); ctx.globalAlpha = 1 - (G.t - h.t) / 0.9; P([[3, 0], [-2, -2.5], [-2, 2.5]], '#ff4a3a'); ctx.restore(); ctx.globalAlpha = 1; }
  return { k, L, hits };
}
// esquema de una nave capital (proa arriba)
function capSchematic(c, cx, cy, size, rot, idx, mono) {
  const k = size / (c.R * 2.05), A = rot - Math.PI / 2;
  const qA = Math.round(A * 20) / 20;
  const img = holo(idx, () => { ctx.rotate(qA); ctx.scale(k, k); P(c.c.poly, 'rgba(150,156,166,0.3)', '#e0e6f0'); }, mono, 0.75, [c.id, mono, qA, k.toFixed(3)].join('|'));
  ctx.drawImage(img, Math.round(cx - 48), Math.round(cy - 48));
  const ca = Math.cos(A), sa = Math.sin(A), L = (lx, ly) => ({ x: cx + (lx * ca - ly * sa) * k, y: cy + (lx * sa + ly * ca) * k });
  for (const g of c.gens) { const q = L(g.lx, g.ly); ctx.strokeStyle = g.hp > 0 ? ((G.t * 3 | 0) % 2 ? '#7fe6ff' : '#4ab0d0') : '#5a2a1a'; ctx.beginPath(); ctx.arc(q.x, q.y, 2.5, 0, 6.283); ctx.stroke(); }
  for (const t of c.turrets) { const q = L(t.lx, t.ly); ctx.fillStyle = t.hp > 0 ? '#ffd23a' : '#3a2a1a'; ctx.fillRect(Math.round(q.x), Math.round(q.y), 1, 1); }
  if (c.shFlash > 0 && genAlive(c)) { ctx.globalAlpha = c.shFlash * 0.6; ctx.strokeStyle = '#7fd0ff'; ctx.beginPath(); ctx.ellipse(cx, cy, size * 0.3, size * 0.5, 0, 0, 6.283); ctx.stroke(); ctx.globalAlpha = 1; }
  if (c.flash > 0) { ctx.globalCompositeOperation = 'lighter'; glow(GL.o, cx, cy, size * 0.4, c.flash * 0.5); ctx.globalCompositeOperation = 'source-over'; }
}
function panelLayout() {
  const narrow = W < 600, wide = W > 700;
  const w = { ship: narrow ? 78 : 92, sys: narrow ? 72 : 84, arm: narrow ? 58 : 70, rad: 60, map: 60, tgt: narrow ? 120 : wide ? 170 : 150 };
  let mis = W - 8 - (w.ship + w.sys + w.arm + w.rad + w.tgt) - 6 * 5, map = 0;
  if (HUDOPTS.mini && mis - w.map - 6 >= 100) { map = w.map; mis -= w.map + 6; }
  const order = [['ship', w.ship], ['sys', w.sys], ['arm', w.arm], ['rad', w.rad], ['map', map], ['tgt', w.tgt], ['mis', mis]], L = {};
  let x = 5; for (const [k, ww] of order) { if (!ww) continue; L[k] = { x, w: ww }; x += ww + 6; }
  return L;
}
// the dashboard plate, screen frames and screen glass never change: drawn once per layout
let panelCache = null;
function panelLayers(F, Ly, y0, sy, sh) {
  const Z = ctx.getTransform().a, key = [W.toFixed(1), Z, F.col, Object.keys(Ly).join()].join('|');
  if (panelCache && panelCache.key === key) return panelCache;
  const mkLayer = (draw) => {
    const c = mk(Math.ceil(W * Z), Math.ceil(PANEL_H * Z)), x = c.getContext('2d'), sv = ctx;
    ctx = x; x.scale(Z, Z); x.translate(0, -y0); draw(); ctx = sv;
    return c;
  };
  const bg = mkLayer(() => {
    const g = ctx.createLinearGradient(0, y0, 0, H); g.addColorStop(0, '#262d38'); g.addColorStop(0.1, '#1a2029'); g.addColorStop(1, '#0b0e13');
    ctx.fillStyle = g; ctx.fillRect(0, y0, W, PANEL_H);
    ctx.fillStyle = '#5a6474'; ctx.fillRect(0, y0, W, 1); ctx.fillStyle = '#0a0c10'; ctx.fillRect(0, y0 + 1, W, 1);
    ctx.fillStyle = F.col; ctx.globalAlpha = 0.5; ctx.fillRect(0, y0 + 2, W, 1); ctx.globalAlpha = 1;
    for (const k in Ly) { const xx = Ly[k].x + Ly[k].w + 3; if (xx > W - 4) continue; for (const yy of [y0 + 8, H - 6]) { C(xx, yy, 1.2, '#4a5464'); ctx.fillStyle = '#0a0c10'; ctx.fillRect(Math.round(xx), Math.round(yy), 1, 1); } }
    for (const k in Ly) pScreen(Ly[k].x, sy, Ly[k].w, sh);
  });
  const glass = mkLayer(() => { for (const k in Ly) pGlass(Ly[k].x, sy, Ly[k].w, sh); });
  panelCache = { key, bg, glass };
  return panelCache;
}
function drawPanel() {
  const p = sim.player, F = FAC[G.fac], y0 = H - PANEL_H;
  const Ly = panelLayout(), sy = y0 + 7, sh = PANEL_H - 10;
  const L = panelLayers(F, Ly, y0, sy, sh);
  ctx.drawImage(L.bg, 0, y0, W, PANEL_H);
  if (!p) return;
  panelShip(p, Ly.ship.x, sy, Ly.ship.w, sh, F);
  panelSys(p, Ly.sys.x, sy, Ly.sys.w, sh);
  panelArms(p, Ly.arm.x, sy, Ly.arm.w, sh);
  const rr = Math.min(Ly.rad.w, sh) / 2 - 2; drawRadar(Ly.rad.x + Ly.rad.w / 2, sy + sh / 2, rr, true); pLabel('RAD', Ly.rad.x + 2, sy + 2);
  if (Ly.map) { const S = Math.min(Ly.map.w, sh); drawMinimap(Ly.map.x + (Ly.map.w - S) / 2, sy + (sh - S) / 2, S, true); }
  panelTarget(p, Ly.tgt.x, sy, Ly.tgt.w, sh);
  panelMission(Ly.mis.x, sy, Ly.mis.w, sh, F);
  ctx.drawImage(L.glass, 0, y0, W, PANEL_H);
}
// --- NAVE: esquema con escudos e impactos
function panelShip(p, x, y, w, h, F) {
  text(trunc(p.t.name, Math.floor((w - 20) / 4)), x + 3, y + 2, F.ui, 1, 'left', null);
  // luz de amenaza: MIS (misil), BLQ (te han blocado), o los derribos
  const T = G.threat, bl = (G.t * 6 | 0) % 2;
  if (p.alive && T && T.missile) text('MIS', x + w - 3, y + 2, bl ? '#ff4a3a' : '#ffd23a', 1, 'right', null);
  else if (p.alive && T && T.locked) text('BLQ', x + w - 3, y + 2, bl ? '#ff4a3a' : '#802020', 1, 'right', null);
  else if (p.alive && T && T.locking) text('BLQ', x + w - 3, y + 2, '#ffd23a', 1, 'right', null);
  else text('X' + p.kills, x + w - 3, y + 2, '#6a7a90', 1, 'right', null);
  ctx.save(); ctx.beginPath(); ctx.rect(x, y + 7, w, h - 14); ctx.clip();
  const sc = shipSchematic(p, x + w / 2, y + h / 2, h - 16, 0, 0, p.alive ? null : '#ff4a3a');
  // luces de los cañones: verde listo, blanco al disparar
  if (p.alive) for (let i = 0; i < p.t.guns.length; i++) { const [gx, gy] = p.t.guns[i], q = sc.L(gx, gy), f = G.t - ((p.gunT || [])[i] || -9); ctx.fillStyle = f < 0.08 ? '#ffffff' : p.cd <= 0 && p.energy >= p.t.gun.cost ? '#7dff3a' : '#2a4a2a'; ctx.fillRect(Math.round(q.x), Math.round(q.y), 1, 1); if (f < 0.08) glow(GL[F.gl], q.x, q.y, 4, 0.8); }
  ctx.restore();
  if (!p.alive) { text('DERRIBADO', x + w / 2, y + h / 2 - 3, (G.t * 3 | 0) % 2 ? '#ff4a3a' : '#ffd23a', 1, 'center'); if (alive(0).filter(e => e !== p).length && G.mode !== 'duel' && G.mode !== 'train') text('ENTER: OTRA', x + w / 2, y + h - 7, '#ffd23a', 1, 'center', null); return; }
  // aviso del último impacto, o escudo y casco
  const last = sc.hits[sc.hits.length - 1];
  if (last && G.t - last.t < 0.9) text((last.hull ? 'CASCO ' : 'ESC. ') + sideName(last.a), x + w / 2, y + h - 7, last.hull ? '#ff4a3a' : '#bfe6ff', 1, 'center', null);
  else {
    const hf = p.hull / p.maxHull;
    text(p.t.shield ? 'ES ' + Math.round(p.shield / p.t.shield * 100) : 'SIN ES', x + 3, y + h - 7, p.t.shield ? '#7fd0ff' : '#3a4a60', 1, 'left', null);
    text('CA ' + Math.round(hf * 100), x + w - 3, y + h - 7, lvlCol(hf), 1, 'right', null);
  }
}
// --- SISTEMAS: velocímetro, niveles y altímetro
function panelSys(p, x, y, w, h) {
  if (!p.alive) { pLabel('SISTEMAS', x + 3, y + 2); text('SIN DATOS', x + w / 2, y + h / 2 - 2, '#3a4a60', 1, 'center', null); return; }
  // velocímetro de aguja
  const sp = Math.hypot(p.vx, p.vy, p.vz), max = p.t.spd * 1.7, gx = x + 17, gy = y + 21, R0 = 13, a0 = Math.PI * 0.8, a1 = Math.PI * 2.2;
  ctx.strokeStyle = '#1a2a3a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(gx, gy, R0, a0, a1); ctx.stroke();
  const f = clamp(sp / max, 0, 1); ctx.strokeStyle = p.boost ? '#ffffff' : '#5ab0ff'; ctx.beginPath(); ctx.arc(gx, gy, R0, a0, a0 + (a1 - a0) * f); ctx.stroke(); ctx.lineWidth = 1;
  for (let i = 0; i <= 8; i++) { const a = a0 + (a1 - a0) * i / 8; ctx.fillStyle = '#4a6a8a'; ctx.fillRect(Math.round(gx + Math.cos(a) * (R0 - 4)), Math.round(gy + Math.sin(a) * (R0 - 4)), 1, 1); }
  const ac = a0 + (a1 - a0) * clamp(p.t.spd / max, 0, 1); ctx.fillStyle = '#ffd23a'; ctx.fillRect(Math.round(gx + Math.cos(ac) * (R0 + 3)), Math.round(gy + Math.sin(ac) * (R0 + 3)), 1, 1);   // crucero
  const an = a0 + (a1 - a0) * f; ctx.strokeStyle = '#ff8a3a'; ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + Math.cos(an) * (R0 - 2), gy + Math.sin(an) * (R0 - 2)); ctx.stroke(); C(gx, gy, 1.5, '#8a9ab0');
  text(String(Math.round(sp)), gx, gy + 6, p.boost ? '#ffffff' : '#c8d0e0', 1, 'center', null);
  text(p.boost ? 'TURBO' : 'VEL', gx, y + 2, p.boost ? ((G.t * 6 | 0) % 2 ? '#ffffff' : '#ffd23a') : '#3e6080', 1, 'center', null);
  const zt = Math.round(p.z / 10), vz = Math.round(p.vz / 10);
  text('A' + (zt > 0 ? '+' : '') + zt, x + 3, y + h - 15, p.z > ZMAX - 40 || p.z < Math.max(-ZMAX + 40, floorBase() + 60) ? '#ff4a3a' : '#8a9ab0', 1, 'left', null);
  text((vz > 0 ? '^' : vz < 0 ? 'V' : '=') + Math.abs(vz), x + 3, y + h - 7, vz > 2 ? '#7dff3a' : vz < -2 ? '#ffd23a' : '#6a7a90', 1, 'left', null);
  // columnas: escudo, casco, energía
  const cx0 = x + 36, ch = h - 16, cols = [['E', p.t.shield ? p.shield / p.t.shield : 0, p.shDiv ? ((G.t * 4 | 0) % 2 ? '#ff8a3a' : '#ffd23a') : p.shHold ? '#2a6aa0' : '#5ab0ff'], ['C', p.hull / p.maxHull, lvlCol(p.hull / p.maxHull)], ['N', p.energy / 100, p.boost ? '#ffffff' : '#ffd23a']];
  cols.forEach(([l, v, c], i) => { const xx = cx0 + i * 10; segCol(xx, y + 3, 6, ch, v, c); text(l, xx + 1, y + h - 8, '#4a6a8a', 1, 'left', null); });
  // shield limit while power goes to the engines or the lasers: an orange mark on the E column
  if (p.t.shield && p.shCap < p.t.shield - 0.01) { ctx.fillStyle = '#ff8a3a'; ctx.fillRect(cx0 - 1, Math.round(y + 3 + ch * (1 - p.shCap / p.t.shield)), 8, 1); }
  // altímetro: cinta con techo y fondo en rojo
  const tx = x + w - 9, th = h - 6, ty = y + 3;
  ctx.fillStyle = '#0e1824'; ctx.fillRect(tx, ty, 5, th);
  const zz = z => ty + th / 2 - z / (ZMAX + 90) * th / 2;
  ctx.fillStyle = 'rgba(255,74,58,0.5)'; ctx.fillRect(tx, ty, 5, Math.round(zz(ZMAX - 40) - ty)); const lo = Math.max(-ZMAX + 40, floorBase() + 60); ctx.fillRect(tx, Math.round(zz(lo)), 5, Math.round(ty + th - zz(lo)));
  for (let i = -3; i <= 3; i++) { ctx.fillStyle = i ? '#2a3a4a' : '#4a6a8a'; ctx.fillRect(tx, Math.round(zz(i * 120)), i ? 2 : 5, 1); }
  const my = Math.round(clamp(zz(p.z), ty, ty + th - 1)); P([[tx - 1, my], [tx - 5, my - 3], [tx - 5, my + 3]], '#7fe6ff'); ctx.fillStyle = '#7fe6ff'; ctx.fillRect(tx, my, 5, 1);
  const t = p.target; if (t && t.alive) { const ty2 = Math.round(clamp(zz(zOf(t)), ty, ty + th - 1)); ctx.fillStyle = '#ffd23a'; ctx.fillRect(tx + 1, ty2 - 1, 3, 3); }
}
// --- ARMAS: condensadores del láser, lanzador de torpedos y tonel
function panelArms(p, x, y, w, h) {
  pLabel('LASER X' + p.t.link, x + 3, y + 2);
  if (!p.alive) return;
  const g = p.t.gun, n = p.t.guns.length, cw = Math.min(8, Math.floor((w - 8) / n)), ready = p.energy >= g.cost;
  for (let i = 0; i < n; i++) {
    const xx = x + 4 + i * cw, f = G.t - ((p.gunT || [])[i] || -9), ch = clamp(1 - p.cd / g.cd, 0, 1);
    segCol(xx, y + 9, cw - 3, 10, ready ? ch : 0, f < 0.1 ? '#ffffff' : ready && ch >= 1 ? '#ff8a6a' : '#8a3a2a', 5);
  }
  const td = TORP[p.t.torp];
  if (td) {
    text(td.short + ' ' + p.torps, x + 3, y + 22, p.torps ? td.col : '#6a3a3a', 1, 'left', null);
    // tubos: torpedos cargados y el que se está recargando
    const per = Math.min(p.t.nt, Math.floor((w - 6) / 5)), rows = Math.ceil(p.t.nt / per);
    for (let i = 0; i < p.t.nt; i++) {
      const xx = x + 4 + (i % per) * 5, yy = y + 29 + Math.floor(i / per) * 10, th = rows > 1 ? 8 : 12;
      ctx.fillStyle = '#0e1824'; ctx.fillRect(xx, yy, 3, th);
      if (i < p.torps) { ctx.fillStyle = td.col; ctx.fillRect(xx, yy + 1, 3, th - 1); ctx.fillStyle = '#ffffff'; ctx.fillRect(xx + 1, yy, 1, 1); }
      else if (i === p.torps) { const fh = Math.round((th - 1) * (p.torpR || 0)); ctx.fillStyle = td.col; ctx.globalAlpha = 0.55; ctx.fillRect(xx, yy + th - fh, 3, fh); ctx.globalAlpha = 1; }
    }
  } else text('SIN TUBOS', x + 3, y + 22, '#3a4a60', 1, 'left', null);
  const rc = (p.rollCd || 0) > 0;
  C(x + 5, y + h - 5, 1.5, rc ? '#2a3a4a' : '#7fd0ff'); text('TONEL', x + 9, y + h - 7, rc ? '#3a4a60' : '#7fd0ff', 1, 'left', null);
  if (G.wingOrders) text(({ attack: 'ATQ', cover: 'CUB', free: 'LIB' })[G.order], x + w - 3, y + h - 7, '#8a9ab0', 1, 'right', null);
}
// --- BLANCO: monitor con la imagen del blanco y sus datos
function panelTarget(p, x, y, w, h) {
  const mw = Math.min(h, Math.floor(w * 0.42)), t = p.target, ix = x + mw + 4, iw = w - mw - 6, nc = Math.floor(iw / 4);
  ctx.fillStyle = '#0c1a12'; ctx.fillRect(x + mw + 1, y + 2, 1, h - 4);
  const mc = x + mw / 2, my = y + h / 2;
  if (t && t.alive) {
    const hostile = isFoe(p, t), mono = hostile ? '#ffb040' : '#60c0ff';
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, mw, h); ctx.clip();
    // rejilla del monitor
    ctx.fillStyle = 'rgba(80,255,140,0.06)'; for (let i = 6; i < mw; i += 8) ctx.fillRect(x + i, y, 1, h); for (let i = 6; i < h; i += 8) ctx.fillRect(x, y + i, mw, 1);
    if (t.kind === 'ship') shipSchematic(t, mc, my, mw - 10, wrap(t.a - p.a), 1, mono);
    else capSchematic(t, mc, my, mw - 6, wrap(t.a - p.a), 1, mono);
    ctx.restore();
    drawBrackets(mc, my, mw / 2 - 4, p.locked ? '#ff4a3a' : 'rgba(120,255,160,0.5)');
    if (p.lock > 0 && !p.locked) { ctx.strokeStyle = '#ffd23a'; ctx.beginPath(); ctx.arc(mc, my, mw / 2 - 6, -Math.PI / 2, -Math.PI / 2 + p.lock * 6.283); ctx.stroke(); }
    // datos
    let yy = y + 2;
    text(trunc(t.kind === 'cap' ? t.name : t.t.name, nc), ix, yy, hostile ? '#ffd23a' : '#7fd0ff', 1, 'left', null); yy += 7;
    pLabel(trunc(t.kind === 'cap' ? 'NAVE CAPITAL' : t.t.role, nc), ix, yy); yy += 8;
    const d = Math.round(dist(p, t) / 10), dz = Math.round((zOf(t) - p.z) / 10);
    const brg = (((Math.atan2(t.x - p.x, t.y - p.y) * 180 / Math.PI - p.a * 180 / Math.PI) % 360) + 360) % 360;
    const brgRel = ((brg + 180) % 360) - 180;
    const brgTxt = (brgRel >= 0 ? 'D' : 'I') + Math.abs(Math.round(brgRel)) + '°';
    text(d + 'M ' + brgTxt, ix, yy, '#c8d0e0', 1, 'left', null); if (Math.abs(dz) > 2) text((dz > 0 ? '^' : 'V') + Math.abs(dz), ix + iw - 2, yy, '#8a9ab0', 1, 'right', null); yy += 8;
    if (t.kind === 'ship') {
      pLabel('ES', ix, yy); if (t.t.shield) segBar(ix + 10, yy + 1, iw - 12, t.shield / t.t.shield, '#5ab0ff'); else pLabel('--', ix + 10, yy, '#2a3a4a'); yy += 7;
      pLabel('CA', ix, yy); segBar(ix + 10, yy + 1, iw - 12, t.hull / t.maxHull, lvlCol(t.hull / t.maxHull)); yy += 8;
      if (t.ai && t.ai.tgt === p) text('TE ATACA', ix, yy, (G.t * 3 | 0) % 2 ? '#ff4a3a' : '#802020', 1, 'left', null);
      else if (t.hits && t.hits.length && G.t - t.hits[t.hits.length - 1].t < 0.8) text('IMPACTO', ix, yy, '#7dff3a', 1, 'left', null);
    } else {
      pLabel('CA', ix, yy); segBar(ix + 10, yy + 1, iw - 12, t.hull / t.max, lvlCol(t.hull / t.max)); yy += 7;
      if (t.gens.length) { const n = t.gens.filter(q => q.hp > 0).length; text('GEN ' + n + '/' + t.gens.length + (n ? '' : ' ABAJO'), ix, yy, n ? '#7fd0ff' : '#7dff3a', 1, 'left', null); }
      else text('TORRETAS ' + t.turrets.filter(q => q.hp > 0).length, ix, yy, '#8a9ab0', 1, 'left', null);
      yy += 8;
    }
    text(p.locked ? 'BLOCADO' : p.lock > 0 ? 'BLOCANDO' : 'SIN BLOCAJE', ix, y + h - 7, p.locked ? ((G.t * 4 | 0) % 2 ? '#ff4a3a' : '#ffd23a') : p.lock > 0 ? '#ffd23a' : '#3e6080', 1, 'left', null);
  } else {
    // sin señal: nieve
    const rng = mulberry((G.t * 20 | 0) + 1); ctx.fillStyle = 'rgba(120,255,160,0.25)';
    for (let i = 0; i < mw * h / 14; i++) ctx.fillRect(x + (rng() * mw | 0), y + (rng() * h | 0), 1, 1);
    text('SIN SEÑAL', mc, my - 2, '#3e8060', 1, 'center', null);
    let yy = y + 2; pLabel('BLANCO', ix, yy); yy += 10;
    for (const [k2, d2] of [['R', 'EN EL MORRO'], ['TAB', 'SIGUIENTE'], ['Y', 'QUIEN ATACA']]) { const kw = text(k2, ix, yy, '#ffd23a', 1, 'left', null); text(trunc(d2, nc - 2 - k2.length), ix + kw + 4, yy, '#4a6a90', 1, 'left', null); yy += 8; }
  }
}
// --- MISION: nombre, reloj, objetivos y fuerzas
function panelMission(x, y, w, h, F) {
  const nO = Math.floor((w - 6) / 4), tt = Math.round(G.time);
  text(trunc(G.mode === 'mission' ? MISSIONS[G.missionI].name : MODES[G.modeI].name, nO - 6), x + 3, y + 2, F.ui, 1, 'left', null);
  text(Math.floor(tt / 60) + ':' + String(tt % 60).padStart(2, '0'), x + w - 3, y + 2, '#8a9ab0', 1, 'right', null);
  let yy = y + 10;
  for (const o of G.objs) { if (!o || yy > y + h - 16) continue; text(trunc(o, nO), x + 3, yy, '#c8d0e0', 1, 'left', null); yy += 7; }
  if (G.proxWarn) {
    const wc = (G.t * 6 | 0) % 2 ? '#ff4a3a' : '#ffd23a';
    text(trunc(G.proxWarn, nO), x + 3, y + h - 14, wc, 1, 'left', null);
  }
  // fuerzas: un piloto por cuadradito
  const a = alive(0).length, e = alive(1).length, bx = x + 3, by = y + h - 6;
  for (let i = 0; i < Math.min(a, 12); i++) R(bx + i * 4, by, 3, 3, '#5aa8ff');
  for (let i = 0; i < Math.min(e, 12); i++) R(x + w - 6 - i * 4, by, 3, 3, '#ff4a3a');
  text(a + ' VS ' + e, x + w / 2, by - 1, '#4a6a90', 1, 'center', null);
}

export { PANEL_H, SHIP_DRAW, box, text as hudText };
