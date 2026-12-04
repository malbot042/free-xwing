// Combat simulation, ported from xwing: state, asteroid field, particles, fighters, capital ships,
// weapons, damage, AI, game modes and missions. Coordinates are xwing's: x and y horizontal, z the
// altitude inside the combat layer, `a` the heading. The view (view.js) turns them into 3D.
import { BOMBERS, CAPS, CAP_H, DIFFS, FAC, FIGHTERS, MISSIONS, MODES, ROSTER, SCENES, SHIPS, TORP, otherFac } from './data.js';
import { SFX, engineOff, setEngine } from './audio.js';
import { angTo, approach, clamp, dist, fbm, hash, lerp, mulberry, pick, polyIn, polyNearest, rand, rint, segDist, store, turnTo, wrap } from './util.js';

// keyboard state, set by the main loop every frame
let KEYS = {}, pressed = {};
const K = (k) => !!KEYS[k];
export const INPUT = { invertPitch: true, keySens: 1, mouse: { on: false, stick: false, x: 0, y: 0, dx: 0, dy: 0, sx: 0, sy: 0, sens: 1, down: false, invert: false } };
// glow colours (the view maps them to RGB)
const GL = { b: 'b', o: 'o', g: 'g', r: 'r', y: 'y', w: 'w', p: 'p' };
const vol = (x, y) => (G.cam ? clamp(1.15 - Math.hypot(x - G.cam.x, y - G.cam.y) / 650, 0, 1) : 1);
const capH = (c) => CAP_H[c.id] || 30;
const ZMAX = 380;
// the ship the camera follows: yours or, once you are down, the wingman you are watching
const viewShip = () => (player && player.alive ? player : G.spectate && G.spectate.alive ? G.spectate : player);
// the chase camera lives in the view; it is updated in the middle of the game step, as in xwing
let updateChase = () => {};
export function setChase(f) { updateChase = f; }
// =====================================================================
//  Mundo: estado global, espacio infinito por celdas (asteroides),
//  partículas y efectos
// =====================================================================

const SAVE = store.get('prefs', {});
const G = {
  state: 'menu', t: 0, frame: 0, shake: 0, hurt: 0, inten: 0, camMode: 'chase',
  modeI: SAVE.modeI | 0, fac: SAVE.fac === 'dom' ? 'dom' : 'lib', shipI: SAVE.shipI | 0, rivalI: SAVE.rivalI | 0, missionI: SAVE.missionI | 0, diffI: SAVE.diffI == null ? 1 : SAVE.diffI, sceneI: SAVE.sceneI | 0, trainN: clamp(SAVE.trainN | 0 || 1, 1, 3),
  menuSel: SAVE.modeI | 0, hgRow: 0, pauseSel: 0,
  cam: { x: 0, y: 0 }, msgs: [], seed: 1,
};
function savePrefs() { store.set('prefs', { modeI: G.modeI, fac: G.fac, shipI: G.shipI, rivalI: G.rivalI, missionI: G.missionI, diffI: G.diffI, sceneI: G.sceneI, trainN: G.trainN }); }
const DONE = store.get('done', {});   // misiones completadas por bando: { 'reb:patrol': mejor tiempo }

let ents = [], shots = [], torps = [], parts = [], fx = [], pickups = [], gates = [];
let player = null;
const diff = () => DIFFS[G.diffI];
const scene = () => SCENES[G.sceneI] || SCENES[0];
// suelo de la capa de combate (y la zanja de la Estrella de la Muerte, 100 m más honda)
const TRENCH_W = 60, TRENCH_D = 100;
const floorBase = () => scene().floor != null ? scene().floor : -(ZMAX + 90);
const floorAt = (x, y) => floorBase() - (scene().trench && Math.abs(y) < TRENCH_W ? TRENCH_D : 0);

// ---------- mensajes de radio ----------
function radio(who, txt, col = '#c8e0ff') { G.msgs.push({ who, txt, col, t: 5 }); if (G.msgs.length > 4) G.msgs.shift(); SFX.radio(); }
function banner(txt, sub = '', col = '#ffd23a', t = 3) { G.banner = { txt, sub, col, t, max: t }; }

// ---------- asteroides por celdas ----------
const CELL = 900;
let rocks = [];                       // activos (los de las celdas cercanas + fragmentos)
const cells = new Map();              // clave → rocas de esa celda
function rockPoly(rng, r) { const n = 9 + (r > 30 ? 3 : 0), p = []; for (let i = 0; i < n; i++) { const a = i / n * 6.283, k = 0.72 + rng() * 0.32; p.push([Math.cos(a) * r * k, Math.sin(a) * r * k]); } return p; }
function makeRock(x, y, r, rng, key, id) {
  return { x, y, z: Math.max((hash(x | 0, y | 0) - 0.5) * 2 * (ZMAX - 40), floorBase() + r + 30), r, vx: 0, vy: 0, a: rng() * 6.28, va: (rng() - 0.5) * 0.6, hp: r * r * 0.12, poly: rockPoly(rng, r), shade: 0.75 + rng() * 0.4, key, id, hit: 0 };
}
function rockDensityAt(cx, cy) {
  if (G.rockMul === 0) return 0;
  let d = fbm(cx * 0.32 + 50, cy * 0.32 + 50, G.seed % 97);
  let n = d > 0.6 ? (d - 0.6) * 70 : (hash(cx * 7 + G.seed, cy * 13) < 0.12 ? 1 : 0);
  // campo forzado por la misión (recuperación)
  n *= scene().rocks;   // el escenario: más rocas en el Sistema Hoth, ninguna en la atmósfera
  if (G.field) { const dx = (cx + 0.5) * CELL - G.field.x, dy = (cy + 0.5) * CELL - G.field.y; if (Math.hypot(dx, dy) < G.field.r) n = Math.max(n, 9); }
  // zonas despejadas (bases, salida)
  for (const c of G.clear || []) if (Math.hypot((cx + 0.5) * CELL - c.x, (cy + 0.5) * CELL - c.y) < c.r + CELL * 0.7) n = 0;
  return Math.floor(n * (G.rockMul == null ? 1 : G.rockMul));
}
function loadCell(cx, cy) {
  const key = cx + ',' + cy, arr = [], n = rockDensityAt(cx, cy);
  const rng = mulberry((hash(cx, cy) * 1e9 | 0) ^ G.seed);
  for (let i = 0; i < n; i++) {
    if (G.gone.has(key + ':' + i)) { rng(); rng(); rng(); continue; }
    const big = rng(), r = big < 0.6 ? rand(7, 16) : big < 0.9 ? rand(16, 32) : rand(32, 62);
    arr.push(makeRock(cx * CELL + rng() * CELL, cy * CELL + rng() * CELL, r, rng, key, key + ':' + i));
  }
  cells.set(key, arr);
}
let rockTick = 0;
function updateRocks(dt) {
  if (--rockTick <= 0) {
    rockTick = 15;
    const ccx = Math.floor(G.cam.x / CELL), ccy = Math.floor(G.cam.y / CELL), need = new Set();
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const k = (ccx + dx) + ',' + (ccy + dy); need.add(k); if (!cells.has(k)) loadCell(ccx + dx, ccy + dy); }
    for (const k of [...cells.keys()]) if (!need.has(k)) cells.delete(k);
    rocks = [];
    for (const arr of cells.values()) for (const r of arr) rocks.push(r);
  }
  for (const r of rocks) { r.a += r.va * dt; r.x += r.vx * dt; r.y += r.vy * dt; r.vx *= 1 - 0.2 * dt; r.vy *= 1 - 0.2 * dt; r.hit = Math.max(0, r.hit - dt * 4); }
}
function hitRock(r, dmg, x, y) {
  r.hp -= dmg; r.hit = 1; spark(x, y, '#c8b8a0', 3, 120, r.z);
  if (r.hp > 0) return;
  G.gone.add(r.id);
  const arr = cells.get(r.key); if (arr) { const i = arr.indexOf(r); if (i >= 0) arr.splice(i, 1); }
  const i = rocks.indexOf(r); if (i >= 0) rocks.splice(i, 1);
  explode(r.x, r.y, r.r * 0.6, '#b8a890', false, 0, 0, r.z);
  SFX.small(vol(r.x, r.y));
  // las rocas grandes se parten en fragmentos
  if (r.r > 20 && arr) {
    const rng = mulberry(Math.random() * 1e9 | 0), n = r.r > 40 ? 3 : 2;
    for (let k = 0; k < n; k++) {
      const a = rng() * 6.283, c = makeRock(r.x + Math.cos(a) * r.r * 0.4, r.y + Math.sin(a) * r.r * 0.4, r.r * rand(0.4, 0.55), rng, r.key, r.id + '/' + k);
      c.z = r.z + rand(-1, 1) * r.r * 0.4; c.vx = Math.cos(a) * rand(20, 50); c.vy = Math.sin(a) * rand(20, 50); arr.push(c); rocks.push(c);
    }
  }
}

// ---------- partículas y efectos ----------
function part(x, y, vx, vy, life, col, size = 1, drag = 1.5, z = 0, vz = 0) { if (parts.length > 1400) return; parts.push({ x, y, z, vx, vy, vz, life, max: life, col, size, drag }); }
function spark(x, y, col, n = 5, sp = 120, z = 0) { for (let i = 0; i < n; i++) { const a = rand(0, 6.283), s = rand(0.3, 1) * sp; part(x, y, Math.cos(a) * s, Math.sin(a) * s, rand(0.15, 0.4), col, 1, 1.5, z, rand(-1, 1) * s); } }
function addFx(type, x, y, r, life, g, extra) { fx.push(Object.assign({ type, x, y, z: 0, r, life, max: life, g }, extra || {})); }
function explode(x, y, size, col = '#ffb050', big = true, vx = 0, vy = 0, z = 0) {
  addFx('glow', x, y, size * 2.6, 0.5 + size / 120, GL.o, { z });
  addFx('glow', x, y, size * 1.3, 0.3, GL.w, { z });
  if (big) addFx('ring', x, y, size * 2.2, 0.45, null, { col: 'rgba(255,220,160,', z });
  const n = Math.min(60, 10 + size * 1.2);
  for (let i = 0; i < n; i++) { const a = rand(0, 6.283), s = rand(0.2, 1) * (60 + size * 4); part(x, y, vx + Math.cos(a) * s, vy + Math.sin(a) * s, rand(0.3, 0.9), pick(['#fff4c0', '#ffb050', '#ff6a2a', col]), rand(1, 2.5) | 0, 2.2, z, rand(-1, 1) * s); }
  if (big) for (let i = 0; i < n / 3; i++) { const a = rand(0, 6.283), s = rand(20, 90); part(x, y, vx + Math.cos(a) * s, vy + Math.sin(a) * s, rand(1, 2.5), '#56586a', 2, 0.6, z, rand(-1, 1) * s); }
  G.shake = Math.max(G.shake, clamp(size / 6 * vol(x, y), 0, 9));
}
function updateParts(dt) {
  for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.life -= dt; if (p.life <= 0) { parts[i] = parts[parts.length - 1]; parts.pop(); continue; } p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const k = 1 - p.drag * dt; p.vx *= k; p.vy *= k; p.vz *= k; }
  for (let i = fx.length - 1; i >= 0; i--) { const f = fx[i]; f.life -= dt; if (f.life <= 0) fx.splice(i, 1); }
}

// =====================================================================
//  Naves: cazas y naves capitales, vuelo, armas, proyectiles y daño
// =====================================================================

const L2W = (o, lx, ly) => { const c = Math.cos(o.a), s = Math.sin(o.a); return { x: o.x + c * lx - s * ly, y: o.y + s * lx + c * ly }; };
const W2L = (o, x, y) => { const c = Math.cos(o.a), s = Math.sin(o.a), dx = x - o.x, dy = y - o.y; return { x: c * dx + s * dy, y: -s * dx + c * dy }; };
let SID = 1;
// tercera dimensión: altitud (z) dentro de una capa de ±ZMAX; las naves grandes
// ocupan de su cubierta (z = 0) hacia abajo
// altitud a la que apuntar de una entidad (en naves grandes, la cubierta)
const zOf = e => e.kind === 'cap' ? 8 : (e.z || 0);

function spawnShip(id, side, x, y, a = 0, o = {}) {
  const t = SHIPS[id];
  const s = {
    kind: 'ship', sid: SID++, t, id, side, fac: t.fac, x, y, vx: Math.cos(a) * t.spd * 0.62, vy: Math.sin(a) * t.spd * 0.62, a, z: o.z != null ? o.z : rand(-40, 40), vz: 0, pitch: 0,
    hull: t.hull, shield: t.shield, energy: 100, torps: t.nt, cd: rand(0, 0.3), tcd: 0, gi: 0, turretCd: 0,
    target: null, lock: 0, locked: false, hitT: -9, flash: 0, shFlash: 0, kills: 0, alive: true, th: 0, boost: false,
    in: { aim: a, th: 0, st: 0, roll: 0, spd: null, pitch: null, tz: null, boost: false, fire: false, torp: false }, v: t.spd * 0.62, bank: 0, rollT: 0, thr: 0.46,
    ai: o.ai === false ? null : { st: 'pursue', t: 0, rt: rand(0, 1), jink: 0, off: rand(-1, 1), order: o.order || 'free', role: o.role || 'fighter' },
    name: o.name || t.name, ...o.extra,
  };
  if (o.hullMul) { s.hull *= o.hullMul; s.maxHull = s.hull; } else s.maxHull = t.hull;
  ents.push(s); return s;
}
function spawnCap(id, side, fac, x, y, a = 0, o = {}) {
  const c = CAPS[id];
  const e = {
    kind: 'cap', sid: SID++, c, id, side, fac, x, y, a, vx: 0, vy: 0, hull: c.hull * (o.hullMul || 1), alive: true, name: o.name || c.name,
    turrets: c.turrets.map(([lx, ly]) => ({ lx, ly, hp: 140, max: 140, a: 0, cd: rand(0, 2), tgt: null, rt: 0 })),
    gens: c.gens.map(([lx, ly]) => ({ lx, ly, hp: 420, max: 420 })),
    R: Math.max(...c.poly.map(p => Math.hypot(p[0], p[1]))), flash: 0, shFlash: 0, dying: 0, speed: c.spd, route: null, launch: null, ...o.extra,
  };
  e.max = e.hull; ents.push(e); return e;
}
const genAlive = c => c.gens && c.gens.some(g => g.hp > 0);
const isFoe = (a, b) => a.side !== b.side;
// posición a la que apuntar (en naves grandes, el generador vivo más cercano)
function aimPoint(t, from) {
  if (t.kind !== 'cap') return t;
  let best = null, bd = 1e9;
  for (const g of t.gens) if (g.hp > 0) { const p = L2W(t, g.lx, g.ly), d = from ? Math.hypot(p.x - from.x, p.y - from.y) : 0; if (d < bd) { bd = d; best = p; } }
  if (best) return best;
  if (from) { const l = W2L(t, from.x, from.y), n = polyNearest(t.c.poly, l.x * 0.6, l.y * 0.6); return L2W(t, n.x * 0.85, n.y * 0.85); }
  return t;
}

// ---------- vuelo ----------
// vuelo arcade, tipo avión: la nave siempre avanza hacia donde mira el morro,
// sin deriva espacial. W acelera, S frena (sin marcha atrás), Q/E hacen un tonel
// lateral para esquivar y el giro es más cerrado cuanto más despacio vas
function shipPhysics(s, dt) {
  const t = s.t, I = s.in, drone = t.id === 'drone';
  const boosting = I.boost && s.energy > 4 && I.th >= 0 && !drone && !s.rollT;
  s.boost = boosting;
  if (s.v == null) s.v = Math.hypot(s.vx, s.vy);
  // velocidad objetivo: crucero sin tocar nada, máxima con W, mínima con S
  // cabeceo: el piloto lo da directamente (vista trasera) o se busca una altitud (IA y vista cenital).
  // La capa de combate tiene techo y suelo blandos que enderezan la nave
  if (!drone && I.prate != null) {
    // mando por velocidad de cabeceo (jugador en vista trasera): permite rizos y vuelo invertido
    // alabeo: A/D giran la nave sobre su eje sin virar; al soltar, si el auto-nivelado está activo,
    // las alas vuelven solas a la horizontal
    if (I.rollIn) s.rr = approach(s.rr || 0, I.rollIn * 2.8 * (INPUT.keySens || 1), 7 * dt);
    else if (INPUT.autoLevel !== false && !I.prate && !I.yrate) {
      // vuelve a la horizontal: se alinea con el múltiplo de 360° más cercano
      const r0 = s.roll || 0, lv = Math.round(r0 / 6.283) * 6.283, d = r0 - lv - (I.bankT || 0);
      s.rr = approach(s.rr || 0, clamp(-d * 3, -2.6, 2.6), 10 * dt);
    } else s.rr = approach(s.rr || 0, 0, 8 * dt);
    s.roll = (s.roll || 0) + s.rr * dt;
    // la palanca manda velocidades de cabeceo y giro respecto a la nave; con alabeo se reparten
    const r = s.roll, q = I.prate * t.turn * 0.55, w = (I.yrate || 0) * t.turn * 0.6, cr = Math.cos(r), sr = Math.sin(r);
    const cpp = Math.cos(s.pitch), cps = (cpp < 0 ? -1 : 1) * Math.max(Math.abs(cpp), 0.25);
    s.pv = approach(s.pv || 0, q * cr - w * sr, t.turn * 1.6 * dt);
    s.avT = (q * sr + w * cr) / cps;
    // sin mando y cerca del nivel, la nave se nivela sola despacio, planeando
    if (INPUT.autoLevel !== false && !I.prate && !I.yrate && !I.rollIn) { const lv = Math.round(s.pitch / 6.283) * 6.283, d = s.pitch - lv; s.pv = approach(s.pv, -d * 1.1, 1.2 * dt); }
    s.pitch += s.pv * dt;
    // keep the attitude canonical: past the vertical (half a loop) the same attitude is written as
    // heading + 180, pitch mirrored and rolled 180 (upside down), so the heading always points where
    // the nose goes and everything that uses it (radar, map, cannons, exhaust, formation) stays right
    if (Math.cos(s.pitch) < 0) {
      s.a = wrap(s.a + Math.PI); s.pitch = wrap(Math.PI - s.pitch); s.roll = (s.roll || 0) + Math.PI; s.pv = -s.pv;
      s.flips = (s.flips || 0) + 1;   // the chase camera applies the same change
    }
  } else if (!drone) {
    s.avT = null; s.roll = 0; s.rr = 0;
    // tras un rizo, vuelve a una actitud normal equivalente (mismo morro, sin ir boca abajo)
    if (Math.cos(s.pitch) < 0) { s.a = wrap(s.a + Math.PI); s.pitch = Math.PI - s.pitch; s.pv = -(s.pv || 0); }
    s.pitch = wrap(s.pitch);
    let wp = I.pitch != null ? I.pitch * 0.7 : clamp(((I.tz != null ? I.tz : s.z) - s.z) / 220, -1, 1) * 0.55;
    wp = clamp(wp, (Math.max(-ZMAX, floorBase() + 80) - s.z) / 140, (ZMAX - s.z) / 140);
    // el cabeceo sigue a la palanca con inercia (entra y sale suave)
    const pk = s.ai ? 0.65 : 1;   // la IA cabecea más despacio
    s.pv = approach(s.pv || 0, clamp((clamp(wp, -0.8, 0.8) - s.pitch) * 3, -1.4 * pk, 1.4 * pk), 4 * pk * dt);
    s.pitch = clamp(s.pitch + s.pv * dt, -0.8, 0.8);
  }
  const cruise = t.spd * 0.62, vmin = drone ? 0 : t.spd * 0.3, vmax = t.spd * (boosting ? 1.6 : 1);
  let tgt = I.spd != null ? clamp(I.spd, vmin, vmax) : drone ? Math.max(0, I.th) * t.spd : I.th > 0 ? lerp(cruise, vmax, I.th) : lerp(cruise, vmin, -I.th);
  if (boosting) tgt = vmax;
  // el jugador tiene mando de motor: W/S suben y bajan la potencia y al soltar se mantiene
  if (s === player && I.prate != null && !drone) {
    s.thr = clamp((s.thr == null ? 0.46 : s.thr) + I.th * 0.5 * dt, 0, 1);
    tgt = lerp(vmin, t.spd, s.thr);
    if (boosting) tgt = vmax;
  }
  // gravedad arcade: subir cuesta velocidad y picar la da
  if (!drone) tgt = clamp(tgt - Math.sin(s.pitch) * t.spd * 0.45, vmin, vmax * 1.25);
  // tras un choque la nave pierde la velocidad de verdad
  const real = Math.hypot(s.vx, s.vy); if (real < s.v * 0.6) s.v = real;
  // planeo: al soltar el acelerador la nave conserva la velocidad y vuelve despacio al crucero;
  // acelerar y frenar a fondo es progresivo
  const coast = s !== player && !drone && !I.th && !boosting && I.spd == null;
  s.v = approach(s.v, tgt, (coast ? t.acc * 0.18 : tgt > s.v ? t.acc * (boosting ? 1.2 : 0.75) : t.acc * 0.9) * dt);
  // giro: más cerrado a baja velocidad, más abierto con turbo
  const sf = s.v / t.spd, rate = t.turn * (1.35 - 0.45 * clamp(sf, 0, 1.6)) * (boosting ? 0.8 : 1);
  // el morro tiene inercia de giro: entra y sale de las curvas con suavidad
  // la IA gira bastante menos que el jugador (según la dificultad) y entra en los virajes despacio:
  // sus maniobras son arcos amplios y se le puede ganar la cola
  const aiR = s.ai && s !== player && !drone ? (s.ai.elite ? AI_TURN[2] : AI_TURN[G.diffI] || AI_TURN[1]) : 0;
  const want = s.avT != null && I.prate != null ? clamp(s.avT, -rate * 1.3, rate * 1.3) : aiR ? clamp(wrap(I.aim - s.a) * 2.5, -aiR * Math.sqrt(t.turn * 4.3), aiR * Math.sqrt(t.turn * 4.3)) : clamp(wrap(I.aim - s.a) * 4.5, -rate, rate);
  s.av = approach(s.av || 0, want, rate * (aiR ? 2.6 : 7) * dt);
  s.a = wrap(s.a + s.av * dt);
  const inv = Math.cos(s.pitch) < 0 ? -1 : 1;
  if (s === player && I.prate != null) {
    // the player's fighter tips its wings well into a turn, like a flip with A/D, on a spring that
    // overshoots a little and settles: the wings swing in and out as the turn starts and ends
    // the turn as the pilot sees it: the yaw rate in the fighter's own frame (rolled or not)
    const rl = s.roll || 0, wb = -(s.pv || 0) * Math.sin(rl) + s.av * Math.cos(s.pitch) * Math.cos(rl);
    const bt = clamp((I.yrate || 0) * 0.7 + wb / t.turn * 0.4, -1, 1) * 0.85;
    s.bankV = (s.bankV || 0) + ((bt - (s.bank || 0)) * 38 - (s.bankV || 0) * 7) * Math.min(dt, 0.05);
    s.bank = (s.bank || 0) + s.bankV * Math.min(dt, 0.05);
  } else s.bank = approach(s.bank || 0, clamp(s.av / t.turn, -1, 1) * 0.6 * inv, dt * 3);
  // los virajes cerrados cuestan velocidad, como a un avión
  if (!drone) s.v = Math.max(vmin, s.v - Math.abs(s.av) / t.turn * t.spd * 0.22 * dt);
  // tonel: impulso lateral corto con un instante de invulnerabilidad a los láseres
  s.rollCd = Math.max(0, (s.rollCd || 0) - dt);
  if (I.roll && !s.rollT && s.rollCd <= 0 && s.energy >= 12 && !drone) { s.rollT = 0.8; s.rollDir = Math.sign(I.roll); s.rollCd = 1.3; s.energy -= 12; if (s === player) SFX.roll(); }
  I.roll = 0;
  let lat = 0;
  if (s.rollT) { lat = s.rollDir * t.spd * 0.65 * Math.sin(s.rollT / 0.8 * Math.PI); s.rollT = Math.max(0, s.rollT - dt); }
  const ca = Math.cos(s.a), sa = Math.sin(s.a);
  const hv = s.v * Math.cos(s.pitch); s.vz = s.v * Math.sin(s.pitch); s.z += s.vz * dt;
  // techo y fondo de la capa de combate (con margen para acabar un rizo)
  if (s.z > ZMAX + 90) s.z = ZMAX + 90;
  const fl = floorAt(s.x, s.y);
  if (s.z < fl) {
    s.z = fl;
    // suelo sólido (Estrella de la Muerte, superficie de Hoth): rozarlo daña y la nave rebota hacia arriba
    if (scene().solid && s.vz < -10 && !drone) {
      spark(s.x, s.y, scene().ground === 'snow' ? '#ffffff' : '#ffd080', 10, 140, s.z);
      if (crash(s, s.x, s.y, -s.vz * 0.12)) return;
      s.pitch = Math.max(s.pitch, 0.25); s.pv = Math.max(s.pv || 0, 0.6);
    }
  }
  // dentro de la zanja: las paredes también son sólidas
  if (scene().trench && s.z < floorBase() && Math.abs(s.y) > TRENCH_W - t.r) {
    const sy = Math.sign(s.y) || 1; s.y = sy * (TRENCH_W - t.r); if (s.vy * sy > 0) { if (Math.abs(s.vy) > 15 && !drone && crash(s, s.x, s.y + sy * t.r, Math.abs(s.vy) * 0.08)) return; s.vy *= -0.3; }
  }
  const dvx = ca * hv - sa * lat, dvy = sa * hv + ca * lat, grip = Math.min(1, (boosting ? 2.4 : 3.4) * dt);   // agarre bajo: derrapa un poco en las curvas
  s.vx += (dvx - s.vx) * grip; s.vy += (dvy - s.vy) * grip;
  s.x += s.vx * dt; s.y += s.vy * dt;
  s.th = approach(s.th, clamp(s.v / t.spd - 0.2, 0, 1) + (boosting ? 0.6 : 0), dt * 4);
  if (boosting) s.energy -= 26 * dt; else s.energy = Math.min(100, s.energy + 24 * dt);
  // power to the engines and the lasers comes out of the shields (every fighter, player or AI):
  // - turbo: they drain 12 %/s, and after it they do not recharge until back down to cruise speed
  // - accelerating (W, or the AI opening the throttle): they are held to 75 % of their maximum
  // - firing in a sustained stream (laser heat, not single taps): held 10 % lower
  s.heat = Math.max(0, (s.heat || 0) - dt);
  if (s.heat > 1) s.hot = true; else if (s.heat < 0.5) s.hot = false;
  if (boosting && t.shield) s.shLock = true;
  else if (s.shLock && s.v <= cruise * 1.05) s.shLock = false;
  const cap = t.shield * (1 - (I.th > 0 ? 0.25 : 0) - (s.hot ? 0.1 : 0));
  s.shCap = cap;
  s.shDiv = !!t.shield && (boosting || s.shield > cap + 0.01);   // draining right now
  if (boosting && t.shield) s.shield = Math.max(0, s.shield - t.shield * 0.12 * dt);
  else if (t.shield && s.shield > cap) s.shield = Math.max(cap, s.shield - t.shield * 0.15 * dt);
  else if (t.shield && !s.shLock && G.t - s.hitT > 5) s.shield = Math.min(cap, s.shield + t.shield * 0.05 * dt);
  s.shHold = !boosting && !!s.shLock && s.shield < cap;   // after the turbo, still too fast to recharge
  // las armas secundarias se recargan solas: nunca se agotan del todo
  const td = TORP[t.torp]; if (td && s.torps < t.nt) { s.torpR = (s.torpR || 0) + dt / td.rech; if (s.torpR >= 1) { s.torpR = 0; s.torps++; } } else s.torpR = 0;
  s.cd -= dt; s.tcd -= dt; s.flash = Math.max(0, s.flash - dt * 5); s.shFlash = Math.max(0, s.shFlash - dt * 4);
  // estela del motor
  if (s.th > 0.15 && G.frame % 2 === 0 && Math.abs(s.x - G.cam.x) < 900 && Math.abs(s.y - G.cam.y) < 900) {
    const b = L2W(s, -t.r * 0.9, rand(-2, 2)), c = s.fac === 'dom' ? '#9fc4ff' : '#ffb070';
    part(b.x, b.y, s.vx * 0.3 - ca * 40, s.vy * 0.3 - sa * 40, 0.25 + s.th * 0.2, boosting ? '#ffffff' : c, 1, 3, s.z);
  }
  // humo con el casco dañado
  if (s.hull < s.maxHull * 0.35 && Math.random() < 0.3) part(s.x, s.y, s.vx * 0.2 + rand(-15, 15), s.vy * 0.2 + rand(-15, 15), rand(0.4, 0.9), Math.random() < 0.3 ? '#ff8a3a' : '#4a4a56', 2, 1, s.z);
}

// ---------- armas ----------
function fireLasers(s) {
  const t = s.t, g = t.gun;
  if (s.cd > 0 || s.energy < g.cost) return false;
  s.cd = g.cd; s.energy -= g.cost;
  s.heat = Math.min(2, (s.heat || 0) + 0.3);   // laser heat: a sustained stream holds the shields lower
  const F = FAC[s.fac] || { laser: '#ff60ff', core: '#ffe0ff', gl: 'p' };
  // en vista trasera los cañones del jugador siguen al punto de mira (gunDir)
  const gd = s === player && s.gunDir, cp = Math.cos(s.pitch);
  const ca = gd ? gd.x : Math.cos(s.a) * cp, sa = gd ? gd.y : Math.sin(s.a) * cp;
  const vz = gd ? gd.z * g.spd : vertAim(s, g.spd, Math.sin(s.pitch) * g.spd, 0.5);
  // convergencia: todos los cañones apuntan al mismo punto, a la distancia del blanco
  const tg = s.focus || s.target || (s.ai && s.ai.tgt), cd = clamp(tg && tg.alive ? Math.hypot(tg.x - s.x, tg.y - s.y) : 350, 90, 800);
  const cx = s.x + ca * cd, cy = s.y + sa * cd, cz = s.z + vz / g.spd * cd;
  for (let k = 0; k < t.link; k++) {
    const gi = s.gi % t.guns.length, [lx, ly] = t.guns[gi]; s.gi++; (s.gunT || (s.gunT = []))[gi] = G.t;
    const p = L2W(s, lx, ly), dx = cx - p.x, dy = cy - p.y, dz = cz - s.z, dn = Math.hypot(dx, dy, dz) || 1;
    shots.push({ x: p.x, y: p.y, z: s.z, px: p.x, py: p.y, vx: s.vx * 0.6 + dx / dn * g.spd, vy: s.vy * 0.6 + dy / dn * g.spd, vz: s.vz * 0.6 + dz / dn * g.spd, life: g.life, dmg: g.dmg, side: s.side, owner: s, col: F.laser, core: F.core, len: 9, w: s.t.id === 'martillo' ? 2 : 1 });
    addFx('glow', p.x, p.y, 7, 0.06, GL[F.gl], { z: s.z });
  }
  const v = vol(s.x, s.y) * (s === player ? 1 : 0.6); if (v > 0.05) (s.fac === 'dom' ? SFX.laserI : SFX.laserR)(v);
  return true;
}
// ayuda de puntería vertical: si el blanco está delante, corrige la altura del disparo
// hasta un margen (amplio en la vista cenital, pequeño en vista trasera)
function vertAim(s, spd, base, assist) {
  const t = s.target || (s.ai && s.ai.tgt);
  if (!t || !t.alive) return base;
  const p = aimPoint(t, s), d = Math.hypot(p.x - s.x, p.y - s.y);
  if (d > spd * 1.3 || Math.abs(wrap(Math.atan2(p.y - s.y, p.x - s.x) - s.a)) > 0.4) return base;
  const tt = d / spd, need = (zOf(t) + (t.vz || 0) * tt - s.z) / Math.max(tt, 0.05);
  return clamp(need, base - spd * assist, base + spd * assist);
}
function fireTorp(s) {
  const d = TORP[s.t.torp];
  if (!d || s.tcd > 0) return false;
  if (s.torps <= 0) { if (s === player && s.tcd > -0.5) { } return false; }
  s.torps--; s.tcd = d.cd;
  const side = (s.torps % 2) ? 1 : -1, p = L2W(s, 2, side * s.t.r * 0.5);
  const tg = s.locked && s.target && s.target.alive ? s.target : null;
  torps.push({ d, x: p.x, y: p.y, z: s.z, vz: s.vz, a: s.a, vx: s.vx + Math.cos(s.a) * 120, vy: s.vy + Math.sin(s.a) * 120, side: s.side, owner: s, target: tg, life: d.life, arm: 0.15 });
  SFX.torp(vol(s.x, s.y)); return true;
}
// fijación de blanco para torpedos: el blanco ha de estar delante y a tiro
function updateLock(s, dt) {
  const t = s.target;
  if (!t || !t.alive) { s.target = null; s.lock = 0; s.locked = false; return; }
  const p = aimPoint(t, s), d = Math.hypot(p.x - s.x, p.y - s.y), off = Math.abs(wrap(Math.atan2(p.y - s.y, p.x - s.x) - s.a));
  // ángulo en 3D entre el morro y el blanco (vale también boca abajo)
  const dz = zOf(t) - s.z, dd = Math.hypot(d, dz) || 1, cp = Math.cos(s.pitch), dot = (Math.cos(s.a) * cp * (p.x - s.x) + Math.sin(s.a) * cp * (p.y - s.y) + Math.sin(s.pitch) * dz) / dd;
  void off; const ok = d < 1700 && dot > Math.cos(0.5) && s.torps > 0;
  const was = s.locked;
  s.lock = ok ? Math.min(1, s.lock + dt / 0.9) : Math.max(0, s.lock - dt * 1.5);
  s.locked = s.lock >= 1;
  if (s === player) { if (s.locked && !was) SFX.lock(); else if (ok && !s.locked && G.frame % 9 === 0) SFX.locking(); }
}
// artillero de cola del ALBATROS
function turretGunner(s, dt) {
  s.turretCd -= dt; if (s.turretCd > 0) return;
  let best = null, bd = 430;
  for (const e of ents) if (e.kind === 'ship' && e.alive && isFoe(s, e)) { const d = Math.hypot(e.x - s.x, e.y - s.y, e.z - s.z); if (d < bd) { bd = d; best = e; } }
  if (!best) { s.turretCd = 0.3; return; }
  s.turretCd = 0.38;
  const tt = bd / 700, a = Math.atan2(best.y + best.vy * tt - s.y, best.x + best.vx * tt - s.x) + rand(-0.08, 0.08), F = FAC[s.fac];
  shots.push({ x: s.x, y: s.y, z: s.z, px: s.x, py: s.y, vx: s.vx * 0.5 + Math.cos(a) * 700, vy: s.vy * 0.5 + Math.sin(a) * 700, vz: (best.z + best.vz * tt - s.z) / tt, life: 0.7, dmg: 1.2, side: s.side, owner: s, col: '#7fd0ff', core: '#e0f4ff', len: 6, w: 1 });
  if (s === player) SFX.laserR(0.35);
}

// giro máximo de la IA: fácil, normal, difícil/as (por la media entre el giro de la nave y 4.3, para
// que las diferencias entre naves no decidan solas los combates entre IA). El jugador llega a 0.6·t.turn
// AI turn rate by difficulty (easy, normal, hard; aces use hard). Set against the player's turn with
// the keys (yaw up to 0.55 of the stick), so the AI turns more gently than you and you can get on its
// tail: a TIE/LN turns ~60 / 80 / 100 % as fast as a player's X-Wing, the same proportions as against
// the mouse in xwing (the old values, 0.3 / 0.38 / 0.46, out-turned a keyboard pilot)
const AI_TURN = [0.155, 0.21, 0.26];

// ---------- daño ----------
function damage(e, dmg, x, y, src, sub) {
  if (!e.alive) return;
  if (src && src.side === 0) dmg *= diff().dmgOut;
  if (e.side === 0) dmg *= diff().dmgIn;
  if (e.kind === 'ship') {
    e.hitT = G.t; e.lastAtk = src && src.alive ? src : e.lastAtk;
    if (e.ai && src && src.kind === 'ship' && Math.random() < 0.35) e.ai.threat = src;
    // impacto en coordenadas de la nave (morro hacia +x): para marcarlo en el panel
    let hx = x - e.x, hy = y - e.y; if (!(Math.hypot(hx, hy) > 1)) { const r = rand(0, 6.283); hx = Math.cos(r); hy = Math.sin(r); }
    const ca = Math.cos(-e.a), sa = Math.sin(-e.a), lx = hx * ca - hy * sa, ly = hx * sa + hy * ca, ld = Math.hypot(lx, ly), lk = Math.min(1, e.t.r * 0.75 / ld);
    const hit = { a: Math.atan2(ly, lx), x: lx * lk, y: ly * lk, t: G.t, sh: e.shield > 0, hull: false };
    (e.hits || (e.hits = [])).push(hit); if (e.hits.length > 8) e.hits.shift();
    if (e.shield > 0) {
      const a = Math.min(e.shield, dmg); e.shield -= a; dmg -= a; e.shFlash = 1; e.shA = Math.atan2(y - e.y, x - e.x);
      if (e === player) SFX.shield();
    }
    if (dmg > 0) {
      e.hull -= dmg; e.flash = 1; spark(x, y, '#ffd080', 4, 120, e.z);
      hit.hull = true; (e.scars || (e.scars = [])).push({ x: hit.x, y: hit.y, t: G.t, d: dmg }); if (e.scars.length > 14) e.scars.shift();
      if (e.god && e.hull < 1) e.hull = 1;
      if (e === player) { SFX.hurt(); G.hurt = Math.min(1, G.hurt + dmg / 40); G.shake = Math.max(G.shake, 3); }
    }
    if (e.hull <= 0) killShip(e, src);
  } else if (e.kind === 'cap') {
    if (sub && sub.hp > 0) {
      sub.hp -= dmg; e.flash = 0.6; spark(x, y, '#ffd080', 4);
      if (sub.hp <= 0) { explode(x, y, sub.lx !== undefined && e.gens.includes(sub) ? 40 : 18, '#ffb050'); SFX.boom(vol(x, y) * 0.8); if (e.gens.includes(sub)) onGenDown(e, src); }
      return;
    }
    if (genAlive(e)) { dmg *= 0.1; e.shFlash = 1; }
    e.hull -= dmg; e.flash = 0.5; spark(x, y, '#ffd080', 3);
    if (e.hull <= 0 && !e.dying) { e.dying = 2.6; e.hull = 0; if (src && src.side === 0) G.capKills = (G.capKills || 0) + 1; }
  }
}
// a real crash (another fighter, an asteroid, a capital ship, solid ground or the trench walls)
// destroys the fighter; in training, where you cannot die, it only damages it and bounces off
function crash(s, x, y, dmg) {
  if (!s.alive) return false;
  spark(x, y, '#ffd080', 14, 200, s.z);
  if (s.god) { damage(s, dmg, x, y, null); if (s === player) { SFX.small(0.8); G.shake = Math.max(G.shake, 4); } return false; }
  s.shield = 0; s.hull = 0; killShip(s, null);
  if (s === player) G.shake = Math.max(G.shake, 9);
  return true;
}
function killShip(s, src) {
  if (!s.alive) return;
  s.alive = false;
  explode(s.x, s.y, s.t.r * 1.6, FAC[s.fac] ? FAC[s.fac].col : '#fff', true, s.vx * 0.5, s.vy * 0.5, s.z);
  SFX.boom(vol(s.x, s.y));
  const killer = src && src.kind === 'ship' ? src : s.lastAtk;
  if (killer && killer.side !== s.side) { killer.kills++; if (killer === player) G.hitMark = 0.5; }
  if (typeof onShipDown === 'function') onShipDown(s, killer);
}

// ---------- naves capitales ----------
function updateCap(c, dt) {
  c.flash = Math.max(0, c.flash - dt * 3); c.shFlash = Math.max(0, c.shFlash - dt * 2);
  if (c.dying) {
    c.dying -= dt;
    if (Math.random() < dt * 14) { const p = c.c.poly[rint(0, c.c.poly.length - 1)], k = rand(0, 0.9), w = L2W(c, p[0] * k, p[1] * k); explode(w.x, w.y, rand(15, 40), '#ffb050'); if (Math.random() < 0.3) SFX.boom(vol(w.x, w.y) * 0.7); }
    if (c.dying <= 0) {
      c.alive = false; explode(c.x, c.y, Math.min(140, c.R * 0.45), '#ffffff'); addFx('ring', c.x, c.y, c.R * 2, 1.2, null, { col: 'rgba(200,230,255,' });
      SFX.bigboom(vol(c.x, c.y) + 0.3); G.shake = 10;
      if (typeof onCapDown === 'function') onCapDown(c);
    }
    return;
  }
  // ruta (transportes y convoyes) o deriva lenta hacia delante
  if (c.route && c.route.length) {
    const w = c.route[0], a = Math.atan2(w.y - c.y, w.x - c.x);
    c.a = turnTo(c.a, a, 0.25 * dt);
    if (Math.hypot(w.x - c.x, w.y - c.y) < 60) { c.route.shift(); if (!c.route.length && typeof onCapArrive === 'function') onCapArrive(c); }
  }
  c.vx = Math.cos(c.a) * c.speed; c.vy = Math.sin(c.a) * c.speed;
  c.x += c.vx * dt; c.y += c.vy * dt;
  // torretas
  const F = FAC[c.fac] || FAC.lib;
  for (const tu of c.turrets) {
    if (tu.hp <= 0) continue;
    const p = L2W(c, tu.lx, tu.ly);
    tu.rt -= dt;
    if (tu.rt <= 0) {
      tu.rt = rand(0.4, 0.8); tu.tgt = null; let bd = 650;
      for (const e of ents) if (e.kind === 'ship' && e.alive && isFoe(c, e) && !e.god) { const d = Math.hypot(e.x - p.x, e.y - p.y, e.z); if (d < bd) { bd = d; tu.tgt = e; } }
    }
    const e = tu.tgt; if (!e || !e.alive) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y), tt = d / 560;
    tu.a = Math.atan2(e.y + e.vy * tt - p.y, e.x + e.vx * tt - p.x);
    tu.cd -= dt;
    if (tu.cd <= 0 && d < 650) {
      tu.cd = rand(1.2, 2.0) / (c.side === 0 ? 1 : 0.6 + diff().fire * 0.5);
      const a = tu.a + rand(-1, 1) * (0.05 + diff().aim * 0.6);
      shots.push({ x: p.x, y: p.y, z: 6, px: p.x, py: p.y, vx: Math.cos(a) * 560 + c.vx, vy: Math.sin(a) * 560 + c.vy, vz: (e.z + e.vz * tt - 6) / tt + rand(-1, 1) * 560 * (0.03 + diff().aim * 0.4), life: 1.3, dmg: 3, side: c.side, owner: c, col: F.laser, core: F.core, len: 13, w: 2 });
      if (vol(p.x, p.y) > 0.2) SFX.turret(vol(p.x, p.y) * 0.5);
    }
  }
}

// ---------- proyectiles ----------
function shotHits(sh, e) {
  // devuelve [subsistema|null] si el disparo toca a la entidad
  if (e.kind === 'ship') return !e.rollT && Math.abs(sh.z - e.z) < e.t.r * 0.9 && segDist(e.x, e.y, sh.px, sh.py, sh.x, sh.y) < e.t.r * 0.9 ? [null] : null;
  if (Math.hypot(sh.x - e.x, sh.y - e.y) > e.R + 20 || sh.z > 22 || sh.z < -capH(e) - 4) return null;
  for (const g of e.gens) if (g.hp > 0) { const p = L2W(e, g.lx, g.ly); if (segDist(p.x, p.y, sh.px, sh.py, sh.x, sh.y) < 15) return [g]; }
  for (const tu of e.turrets) if (tu.hp > 0) { const p = L2W(e, tu.lx, tu.ly); if (segDist(p.x, p.y, sh.px, sh.py, sh.x, sh.y) < 8) return [tu]; }
  const l = W2L(e, sh.x, sh.y); return sh.z < 3 && polyIn(e.c.poly, l.x, l.y) ? [null] : null;
}
function updateShots(dt) {
  for (let i = shots.length - 1; i >= 0; i--) {
    const s = shots[i]; s.px = s.x; s.py = s.y; s.x += s.vx * dt; s.y += s.vy * dt; s.z += (s.vz || 0) * dt; s.life -= dt;
    let hit = s.life <= 0;
    if (!hit) for (const e of ents) {
      if (!e.alive || e.side === s.side || (e.kind === 'ship' && Math.abs(e.x - s.x) > 40)) continue;
      const h = shotHits(s, e);
      if (h) { damage(e, s.dmg, s.x, s.y, s.owner, h[0]); addFx('glow', s.x, s.y, 10, 0.12, GL[e.kind === 'ship' && e.shield > 0 ? 'b' : 'o'], { z: s.z }); if (s.owner === player) { G.hitMark = Math.max(G.hitMark || 0, 0.15); SFX.hit(); } hit = true; break; }
    }
    if (!hit) for (let j = torps.length - 1; j >= 0; j--) { const t = torps[j]; if (t.side === s.side || Math.abs(t.x - s.x) > 20 || Math.abs(t.z - s.z) > 9) continue; if (segDist(t.x, t.y, s.px, s.py, s.x, s.y) < (t.d === TORP.bomb ? 7 : 5)) { explode(t.x, t.y, 10, t.d.col, false, 0, 0, t.z); SFX.small(vol(t.x, t.y)); if (s.owner === player) toast(t.d.short === 'BOMBAS' ? 'BOMBA DERRIBADA' : 'TORPEDO DERRIBADO'); torps[j] = torps[torps.length - 1]; torps.pop(); hit = true; break; } }
    if (!hit) for (const r of rocks) { if (Math.abs(r.x - s.x) > r.r + 14 || Math.abs(r.z - s.z) > r.r * 0.85) continue; if (segDist(r.x, r.y, s.px, s.py, s.x, s.y) < Math.sqrt(Math.max(0, (r.r * 0.85) ** 2 - (r.z - s.z) ** 2))) { hitRock(r, s.dmg, s.x, s.y); hit = true; break; } }
    if (hit) { shots[i] = shots[shots.length - 1]; shots.pop(); }
  }
}
function torpBlast(t) {
  const d = t.d;
  explode(t.x, t.y, d.blast * 0.7, d.col, true, 0, 0, t.z); SFX.boom(vol(t.x, t.y) * 0.9);
  for (const e of ents) {
    if (!e.alive || e.side === t.side) continue;
    if (e.kind === 'ship') { const r = Math.hypot(e.x - t.x, e.y - t.y, e.z - t.z); if (r < d.blast + e.t.r) damage(e, d.vs * (1 - r / (d.blast + e.t.r) * 0.5), t.x, t.y, t.owner); }
    else if (t.z < d.blast + 16 && t.z > -capH(e) - d.blast) {
      let sub = null;
      for (const g of e.gens) if (g.hp > 0) { const p = L2W(e, g.lx, g.ly); if (Math.hypot(p.x - t.x, p.y - t.y) < d.blast + 16) sub = g; }
      if (!sub) for (const tu of e.turrets) if (tu.hp > 0) { const p = L2W(e, tu.lx, tu.ly); if (Math.hypot(p.x - t.x, p.y - t.y) < d.blast) { damage(e, d.dmg, p.x, p.y, t.owner, tu); } }
      const l = W2L(e, t.x, t.y);
      if (sub) damage(e, d.dmg * 1.6, t.x, t.y, t.owner, sub);
      else if (polyIn(e.c.poly, l.x, l.y) || polyNearest(e.c.poly, l.x, l.y).d < d.blast) damage(e, d.dmg, t.x, t.y, t.owner);
    }
  }
  for (const r of rocks) if (Math.hypot(r.x - t.x, r.y - t.y, r.z - t.z) < d.blast + r.r) hitRock(r, d.dmg, r.x, r.y);
}
function updateTorps(dt) {
  for (let i = torps.length - 1; i >= 0; i--) {
    const t = torps[i], d = t.d; t.life -= dt; t.arm -= dt;
    if (t.target && t.target.alive) {
      const p = aimPoint(t.target, t), dd = Math.hypot(p.x - t.x, p.y - t.y), tt = dd / d.spd;
      const tv = t.target.kind === 'ship' ? t.target : { vx: t.target.vx, vy: t.target.vy };
      t.a = turnTo(t.a, Math.atan2(p.y + tv.vy * tt * 0.8 - t.y, p.x + tv.vx * tt * 0.8 - t.x), d.turn * dt);
      t.vz = approach(t.vz, clamp((zOf(t.target) - t.z) / Math.max(tt, 0.1), -d.spd * 0.6, d.spd * 0.6), d.acc * dt);
    } else t.vz *= 1 - dt;
    t.z += t.vz * dt;
    const ca = Math.cos(t.a), sa = Math.sin(t.a);
    t.vx += ca * d.acc * dt; t.vy += sa * d.acc * dt;
    let vf = t.vx * ca + t.vy * sa, vl = -t.vx * sa + t.vy * ca; vl *= 1 - 4 * dt; vf = Math.min(vf, d.spd);
    t.vx = ca * vf - sa * vl; t.vy = sa * vf + ca * vl;
    t.x += t.vx * dt; t.y += t.vy * dt;
    if (G.frame % 2 === 0) part(t.x - ca * 4, t.y - sa * 4, -ca * 30 + rand(-10, 10), -sa * 30 + rand(-10, 10), 0.45, '#a8a8b8', 1, 2, t.z);
    let boom = t.life <= 0;
    if (!boom && t.arm <= 0) for (const e of ents) {
      if (!e.alive || e.side === t.side) continue;
      if (e.kind === 'ship') { if (Math.hypot(e.x - t.x, e.y - t.y, e.z - t.z) < e.t.r + 5) { boom = true; break; } }
      else if (Math.hypot(e.x - t.x, e.y - t.y) < e.R + 10 && t.z < 24 && t.z > -capH(e) - 4) {
        const l = W2L(e, t.x, t.y); if (t.z < 3 && polyIn(e.c.poly, l.x, l.y)) { boom = true; break; }
        for (const g of e.gens) if (g.hp > 0) { const p = L2W(e, g.lx, g.ly); if (Math.hypot(p.x - t.x, p.y - t.y, t.z - 8) < 18) boom = true; }
        if (boom) break;
      }
    }
    if (!boom) for (const r of rocks) if (Math.abs(r.x - t.x) < r.r + 4 && Math.hypot(r.x - t.x, r.y - t.y, r.z - t.z) < r.r * 0.85) { boom = true; break; }
    if (boom) { torpBlast(t); torps[i] = torps[torps.length - 1]; torps.pop(); }
  }
}

// ---------- colisiones (en 3D) ----------
function collide(dt) {
  const ships = ents.filter(e => e.kind === 'ship' && e.alive);
  for (const s of ships) {
    // asteroides: esferas
    for (const r of rocks) {
      const dx = s.x - r.x, dy = s.y - r.y, dz = s.z - r.z, m = r.r * 0.85 + s.t.r * 0.7;
      if (Math.abs(dx) > m || Math.abs(dy) > m || Math.abs(dz) > m) continue;
      const d = Math.hypot(dx, dy, dz); if (d >= m || d === 0) continue;
      const nx = dx / d, ny = dy / d, nz = dz / d, vn = s.vx * nx + s.vy * ny + s.vz * nz;
      s.x = r.x + nx * m; s.y = r.y + ny * m; s.z = r.z + nz * m;
      if (vn < 0) {
        s.vx -= 1.6 * vn * nx; s.vy -= 1.6 * vn * ny; s.pitch = clamp(s.pitch + nz * 0.5, -0.8, 0.8);
        if (-vn > 10) { const hx = s.x - nx * s.t.r, hy = s.y - ny * s.t.r; spark(hx, hy, '#d8c8a8', 6, 120, s.z); if (crash(s, hx, hy, -vn * 0.05)) { hitRock(r, 60, hx, hy); break; } }
      }
    }
    if (!s.alive) continue;
    // naves capitales: bloques desde la cubierta (z = 0) hasta su quilla
    for (const c of ents) {
      if (c.kind !== 'cap' || !c.alive || Math.hypot(c.x - s.x, c.y - s.y) > c.R + s.t.r) continue;
      const h = capH(c), rz = s.t.r * 0.6;
      if (s.z > rz || s.z < -h - rz) continue;
      const l = W2L(c, s.x, s.y), inside = polyIn(c.c.poly, l.x, l.y), n = polyNearest(c.c.poly, l.x, l.y);
      if (!inside && n.d > s.t.r * 0.7) continue;
      // sale por donde menos ha entrado: arriba, abajo o por el costado
      const up = rz - s.z, down = s.z + h + rz, side = inside ? n.d + s.t.r * 0.7 : s.t.r * 0.7 - n.d;
      if (inside && up <= down && up <= side) { s.z = rz; if (s.vz < 0) { if (-s.vz > 10 && crash(s, s.x, s.y, -s.vz * 0.1)) break; s.pitch = Math.max(s.pitch, 0.15); } continue; }
      if (inside && down < side) { s.z = -h - rz; if (s.vz > 0) { if (s.vz > 10 && crash(s, s.x, s.y, s.vz * 0.1)) break; s.pitch = Math.min(s.pitch, -0.15); } continue; }
      let nx = l.x - n.x, ny = l.y - n.y, d = Math.hypot(nx, ny) || 1; nx /= d; ny /= d; if (inside) { nx = -nx; ny = -ny; }
      const m = s.t.r * 0.7 + 1, w = L2W(c, n.x + nx * m, n.y + ny * m); s.x = w.x; s.y = w.y;
      const ca = Math.cos(c.a), sa = Math.sin(c.a), wx = ca * nx - sa * ny, wy = sa * nx + ca * ny, vn = (s.vx - c.vx) * wx + (s.vy - c.vy) * wy;
      if (vn < 0) { if (-vn > 10 && crash(s, s.x - wx * 6, s.y - wy * 6, -vn * 0.1)) break; s.vx -= 1.5 * vn * wx; s.vy -= 1.5 * vn * wy; }
    }
  }
  // cazas entre sí
  for (let i = 0; i < ships.length; i++) for (let j = i + 1; j < ships.length; j++) {
    const a = ships[i], b = ships[j]; if (!a.alive || !b.alive) continue;
    const m = (a.t.r + b.t.r) * 0.7, dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    if (Math.abs(dx) > m || Math.abs(dy) > m || Math.abs(dz) > m) continue; const d = Math.hypot(dx, dy, dz); if (d >= m || d === 0) continue;
    const nx = dx / d, ny = dy / d, nz = dz / d, rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny + (b.vz - a.vz) * nz, push = (m - d) / 2;
    a.x -= nx * push; a.y -= ny * push; a.z -= nz * push; b.x += nx * push; b.y += ny * push; b.z += nz * push;
    if (rv < 0) { a.vx += rv * nx * 0.8; a.vy += rv * ny * 0.8; b.vx -= rv * nx * 0.8; b.vy -= rv * ny * 0.8; if (-rv > 10) { const hx = a.x + nx * a.t.r * 0.7, hy = a.y + ny * a.t.r * 0.7; crash(a, hx, hy, -rv * 0.025); crash(b, hx, hy, -rv * 0.025); } }
  }
}

// =====================================================================
//  IA de cazas: persecución con anticipación, pasadas de ataque,
//  evasión, formación, escolta, bombardeo y esquiva de obstáculos
// =====================================================================

const SLOTS = [[-46, -42], [-46, 42], [-92, -84], [-92, 84], [-138, -126], [-138, 126]];
function skillOf(s) {
  if (s.ai.elite) return { aim: 0.02, react: 1, fire: 1 };
  return s.side === 0 ? { aim: 0.07, react: 0.85, fire: 0.9 } : diff();
}
function leadPoint(s, t, spd) {
  const p = aimPoint(t, s), d = Math.hypot(p.x - s.x, p.y - s.y), tt = d / spd;
  const tvx = t.vx || 0, tvy = t.vy || 0;
  return { x: p.x + (tvx - s.vx * 0.6) * tt, y: p.y + (tvy - s.vy * 0.6) * tt, d };
}
function pickTarget(s) {
  const ai = s.ai;
  if (s.side === 0 && player && player.alive && player !== s) {
    if (ai.order === 'attack' && player.target && player.target.alive && isFoe(s, player.target)) return player.target;
  }
  if (ai.forced && ai.forced.alive) return ai.forced;
  let best = null, bs = 1e9;
  const anchor = ai.guard && ai.guard.alive ? ai.guard : null;
  for (const e of ents) {
    if (!e.alive || !isFoe(s, e) || e.god) continue;
    let d = dist(s, e);
    if (anchor && dist(anchor, e) > 1600) continue;
    if (e.kind === 'cap') d = ai.role === 'bomber' ? d * 0.3 : d * 2.5 + 800;
    else {
      if (ai.role === 'bomber') d *= 1.8;
      if (e.t.id === 'drone') d *= 0.8;
      if (ai.threat === e) d *= 0.45;
      if (s.side === 0 && ai.order === 'cover' && e.ai && e.ai.tgt === player) d *= 0.3;
      if (e.ai && e.ai.tgt === s) d *= 0.7;
    }
    if (d < bs) { bs = d; best = e; }
  }
  return best;
}
function avoid(s, aim) {
  // anticipa la posición y se aparta de asteroides y naves capitales
  const look = 1.4, px = s.x + s.vx * look, py = s.y + s.vy * look;
  for (const r of rocks) {
    if (Math.abs(r.x - px) > r.r + 120 || Math.abs(r.y - py) > r.r + 120 || Math.abs(r.z - s.z) > r.r + s.t.r + 15) continue;
    const d = segDist(r.x, r.y, s.x, s.y, px, py);
    if (d < r.r + s.t.r + 18) { const away = Math.atan2(s.y - r.y, s.x - r.x), side = wrap(aim - away) > 0 ? 1 : -1; return away + side * 1.1; }
  }
  for (const c of ents) {
    if (c.kind !== 'cap' || !c.alive || Math.hypot(c.x - px, c.y - py) > c.R + 100 || s.z > 30 || s.z < -capH(c) - 30) continue;
    const l = W2L(c, px, py), n = polyNearest(c.c.poly, l.x, l.y);
    if (polyIn(c.c.poly, l.x, l.y) || n.d < 50) { const w = L2W(c, n.x, n.y), away = Math.atan2(s.y - w.y, s.x - w.x); return polyIn(c.c.poly, l.x, l.y) ? away : wrap(away + (wrap(aim - away) > 0 ? 0.9 : -0.9)); }
  }
  return aim;
}
function aiShip(s, dt) {
  const ai = s.ai, I = s.in, sk = skillOf(s), t = s.t;
  I.fire = false; I.torp = false; I.st = 0; I.boost = false; I.spd = null; I.pitch = null; I.prate = null; I.yrate = null; I.rollIn = 0; I.tz = s.z;
  ai.t -= dt; ai.rt -= dt; ai.torpT = (ai.torpT == null ? rand(6, 14) : ai.torpT) - dt;
  ai.wob = (ai.wob || 0) + dt * rand(0.5, 1.5);
  // dianas de entrenamiento
  if (ai.role === 'drone') {
    I.aim = ai.circle ? s.a + 0.6 : s.a; I.th = ai.circle ? 0.55 : 0;
    if (ai.armed && player && player.alive) {
      const d = dist(s, player), a = angTo(s, player); I.aim = a;
      if (d < 600 && Math.abs(wrap(a - s.a)) < 0.25) fireLasers(s);
    }
    return;
  }
  if (ai.rt <= 0 || !ai.tgt || !ai.tgt.alive) { ai.rt = rand(1, 2) / sk.react; ai.tgt = pickTarget(s); s.target = ai.tgt; }
  const tg = ai.tgt;
  // formación con el jugador cuando no hay enemigos cerca
  const lead = s.side === 0 && player && player.alive && player !== s ? player : null;
  if (lead && ai.order !== 'attack' && (!tg || dist(tg, lead) > 1700) && !(ai.role === 'bomber' && tg && tg.kind === 'cap')) {
    const k = ai.slot || 0, o = SLOTS[k % SLOTS.length], fp = L2W(lead, o[0], o[1]);
    const d = Math.hypot(fp.x - s.x, fp.y - s.y);
    I.tz = lead.z;
    if (d > 70) { I.aim = Math.atan2(fp.y - s.y, fp.x - s.x); I.th = clamp(d / 220, 0.2, 1); I.boost = d > 500; }
    else { I.aim = lead.a; const ahead = (fp.x - s.x) * Math.cos(lead.a) + (fp.y - s.y) * Math.sin(lead.a); I.spd = Math.hypot(lead.vx, lead.vy) + clamp(ahead * 1.5, -60, 60); }
    I.aim = avoid(s, I.aim); return;
  }
  if (!tg) {
    // sin blancos: hacia su punto de reunión o deriva
    const home = ai.home || (ai.guard && ai.guard.alive ? ai.guard : null);
    I.tz = s.z * 0.98;
    if (home && Math.hypot(home.x - s.x, home.y - s.y) > 300) { I.aim = Math.atan2(home.y - s.y, home.x - s.x); I.th = 0.8; }
    else { I.aim = s.a + 0.4; I.th = 0.5; }
    I.aim = avoid(s, I.aim); return;
  }
  const gspd = t.gun.spd, range = gspd * t.gun.life * 0.92;
  const lp = leadPoint(s, tg, gspd), d = lp.d, isCap = tg.kind === 'cap';
  const err = Math.sin(ai.wob * 2.3 + ai.off * 9) * sk.aim * 1.6;
  let aim = Math.atan2(lp.y - s.y, lp.x - s.x) + err;
  // altitud: busca la del blanco (sobre la cubierta si es una nave grande)
  I.tz = isCap ? 40 : zOf(tg) + (tg.vz || 0) * Math.min(d / gspd, 1.5) + err * 120;
  // reacciona a los impactos
  if (G.t - s.hitT < 0.25 && ai.st === 'pursue' && Math.random() < 0.25 * sk.react && !isCap) { ai.st = 'evade'; ai.t = rand(1.5, 3); ai.ev = Math.random() < 0.5 ? 1 : -1; if (Math.random() < 0.5) I.roll = ai.ev; }
  if (ai.st === 'pursue') {
    I.th = 1; I.boost = d > 1200 && s.energy > 60;
    // si el blanco se le ha pasado (cruce de frente o lo tiene a la cola) o está encima, se aleja
    // en línea casi recta un rato antes de volver en un arco abierto, en vez de dar la vuelta en seco
    const close = isCap ? 260 : 120 + ai.off * 40, behindMe = !isCap && d < 380 && Math.abs(wrap(angTo(s, tg) - s.a)) > 2.2;
    // dando vueltas sin poder apuntar (le ganan el giro): se separa para rehacer la pasada
    ai.circ = !isCap && d < 500 && Math.abs(wrap(angTo(s, tg) - s.a)) > 0.9 ? (ai.circ || 0) + dt : 0;
    if ((d < close && (isCap || Math.random() < dt * 3)) || (behindMe && Math.random() < dt * 0.8) || ai.circ > rand(2, 4)) { ai.circ = 0; ai.st = 'break'; ai.t = isCap ? rand(2.2, 3.2) : rand(1.4, 2.6); ai.ba = s.a + (Math.random() < 0.5 ? 1 : -1) * rand(0.25, 0.7); ai.bz = clamp(s.z + rand(-1, 1) * 220, -ZMAX + 60, ZMAX - 60); }
    // si el blanco está más cerca que el láser y casi de cara, reduce para no pasarse
    if (!isCap && d < 220 && Math.abs(wrap(aim - s.a)) < 0.4) I.th = -0.4;
  } else if (ai.st === 'break') {
    aim = ai.ba; I.th = isCap ? 1 : 0.55; I.boost = isCap && s.energy > 30; I.tz = isCap ? 120 : ai.bz;
    if (ai.t <= 0) ai.st = 'pursue';
  } else if (ai.st === 'evade') {
    const src = ai.threat && ai.threat.alive ? ai.threat : tg;
    // evasión: eses amplias alejándose del atacante, sin turbo (se le puede seguir)
    aim = Math.atan2(s.y - src.y, s.x - src.x) + ai.ev * (0.7 + Math.sin(G.t * 1.6 + ai.off * 5) * 0.7); I.th = 0.5; I.tz = clamp(s.z + ai.ev * Math.sin(G.t * 1.2 + ai.off) * 200, -ZMAX + 40, ZMAX - 40);
    if (ai.t <= 0) ai.st = 'pursue';
  }
  I.aim = avoid(s, aim);
  // disparo
  const off = Math.abs(wrap(Math.atan2(lp.y - s.y, lp.x - s.x) - s.a)), tol = 0.06 + Math.atan2(isCap ? 60 : tg.t.r, Math.max(d, 1));
  if (ai.st !== 'break' && d < range && off < tol + sk.aim * 0.5 && Math.abs(zOf(tg) - s.z) < d * 0.5 + 20 && Math.random() < sk.fire && s.energy > 25) I.fire = true;
  if (I.fire && !ai.calm) fireLasers(s);   // calm: training enemies that do not shoot
  // torpedos: los bombarderos contra naves grandes; los cazas, de vez en cuando
  updateLock(s, dt);
  if (s.locked && s.torps > 0 && ai.torpT <= 0) {
    const want = isCap ? d < 1100 : (ai.role === 'bomber' ? false : d < 900 && Math.random() < 0.5);
    if (want && !ai.calm && fireTorp(s)) ai.torpT = isCap ? rand(3, 5) : rand(22, 36) / sk.react;
    else ai.torpT = 0.5;
  }
}

// =====================================================================
//  Control del jugador, arranque de partida y reglas de cada modo
// =====================================================================

const mode = () => MODES[G.modeI].id;
const myShipId = () => ROSTER[G.fac][G.shipI % 4];
const rivalShipId = () => ROSTER[otherFac(G.fac)][G.rivalI % 4];

function resetWorld() {
  ents = []; shots = []; torps = []; parts = []; fx = []; pickups = []; gates = []; rocks = []; cells.clear();
  G.seed = (Math.random() * 1e9) | 0; G.gone = new Set(); G.rockMul = 1; G.field = null; G.clear = []; G.threat = null;
  G.t = 0; G.msgs = []; G.banner = null; G.hurt = 0; G.shake = 0; G.hitMark = 0; G.over = null; G.overT = 0; G.capKills = 0;
  G.objs = []; G.waypts = []; G.inten = 0; G.tap = {}; G.time = 0; G.timer = 0; G.order = 'free'; G.spectate = null;
}
function makePlayer(x, y, a) {
  player = spawnShip(myShipId(), 0, x, y, a, { ai: false, name: 'LIDER' });
  player.isPlayer = true; return player;
}
function wingmen(n, x, y, a, list) {
  const F = FAC[G.fac], out = [];
  for (let i = 0; i < n; i++) {
    const o = SLOTS[i], c = Math.cos(a), s = Math.sin(a);
    const w = spawnShip(list ? list[i % list.length] : pick(FIGHTERS[G.fac]), 0, x + c * o[0] - s * o[1], y + s * o[0] + c * o[1], a, { name: F.wing + ' ' + (i + 2) });
    w.ai.slot = i; w.ai.order = 'free'; out.push(w);
  }
  return out;
}
function enemyGroup(n, x, y, a, list, o = {}) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const id = pick(list), e = spawnShip(id, 1, x + rand(-120, 120), y + rand(-120, 120), a, { name: 'BANDIDO', role: o.role || (BOMBERS[otherFac(G.fac)].includes(id) ? 'bomber' : 'fighter'), z: o.z != null ? o.z + rand(0, 30) : undefined });
    if (o.guard) e.ai.guard = o.guard; if (o.forced) e.ai.forced = o.forced; if (o.home) e.ai.home = o.home;
    out.push(e);
  }
  return out;
}
const alive = (side, kind = 'ship') => ents.filter(e => e.alive && e.side === side && e.kind === kind && !(e.t && e.t.id === 'drone'));

function startGame() {
  savePrefs(); resetWorld();
  G.state = 'play'; G.mode = mode(); G.result = null; G.camMode = 'chase';
  const M = MODES_IMPL[G.mode]; G.impl = M; M.setup();
  G.cam.x = player.x; G.cam.y = player.y;
  G.skyA = player.a;   // los astros del escenario quedan delante al despegar
  SFX.hyper();
}

// ---------- control del jugador (teclado, como en free-wing) ----------
// ↑/↓ cabeceo (rizos completos), ←/→ giro, A/D un tonel completo de 360° que acaba nivelado,
// W/S motor, Q/E tonel de esquiva, Espacio láser, Mayúsculas turbo, M o F torpedo
function controlPlayer(dt) {
  const p = player, I = p.in;
  I.pitch = null; I.prate = null; I.yrate = null; I.rollIn = 0; p.gunDir = null;
  // keys ramp in gently (a tap is a small correction, holding builds up to full rate) and let go
  // faster; the response curve is soft near the centre for fine aiming
  const kb = p.kb || (p.kb = { p: 0, y: 0, r: 0 });
  const ramp = (v, t, up) => approach(v, t, (t === 0 || (v && Math.sign(t) !== Math.sign(v)) ? 4.5 : up) * dt);
  // sensitivity (Options): how fast the turn builds up and how hard it can get
  const ks = INPUT.keySens || 1;
  kb.p = ramp(kb.p, (K('arrowup') ? 1 : 0) - (K('arrowdown') ? 1 : 0), 1.8 * ks);
  kb.y = ramp(kb.y, (K('arrowright') ? 1 : 0) - (K('arrowleft') ? 1 : 0), 1.8 * ks);
  kb.r = ramp(kb.r, (K('d') ? 1 : 0) - (K('a') ? 1 : 0), 3);
  const soft = (v) => v * Math.abs(v) * 0.55 + v * 0.45;
  let pr = clamp(soft(kb.p) * 0.72 * ks, -1, 1) * (INPUT.invertPitch ? -1 : 1), yr = clamp(soft(kb.y) * 0.55 * ks, -1, 1);
  // optional mouse aim: the mouse moves a sight held fixed in space (where the lasers go) and the
  // fighter turns by itself to bring its nose onto it
  const M = INPUT.mouse;
  if (M.on && M.stick) { p.mouseAim = null; mouseStick(p, M, (q, w) => { pr += q; yr += w; }); }
  else if (M.on) { p.mouseStick = null; mouseSteer(p, dt, M, Math.abs(kb.p) + Math.abs(kb.y) > 0.02, (q, w) => { pr += q; yr += w; }); }
  else { p.mouseAim = p.mouseStick = null; M.dx = M.dy = 0; }
  I.prate = clamp(pr, -1, 1);
  I.yrate = clamp(yr, -1, 1);
  // turning tips the wings slightly into the turn, as a plane would
  I.bankT = clamp(I.yrate, -1, 1) * 0.38;
  I.rollIn = kb.r;
  I.th = (K('w') ? 1 : 0) - (K('s') ? 1 : 0);
  if (pressed.q) I.roll = -1; else if (pressed.e) I.roll = 1;
  I.boost = K('shift');
  keyboardAim(p, dt);
  if (M.on && !M.stick) mouseGuns(p);
  if (K(' ') || (M.on && M.down)) fireLasers(p);
  if (pressed.m || pressed.f || (M.on && pressed.rmb)) {
    if (!p.target) { const c = enemyNearNose(); if (c) setTarget(c); }
    if (!fireTorp(p)) { if (p.torps <= 0) { SFX.deny(); toast('SIN ' + (TORP[p.t.torp] ? TORP[p.t.torp].short : 'TORPEDOS')); } }
  }
  if (p.t.turret) turretGunner(p, dt);
  // blancos: R el más cercano al morro, Tab el siguiente por distancia, Y el que te ataca
  if (pressed.r) { const c = enemyNearNose(); if (c) setTarget(c); else SFX.deny(); }
  if (pressed.tab) cycleTarget();
  if (pressed.y) { const a = ents.filter(e => e.alive && e.kind === 'ship' && isFoe(p, e) && e.ai && e.ai.tgt === p).sort((a, b) => dist(a, p) - dist(b, p))[0]; if (a) setTarget(a); else SFX.deny(); }
  if (p.target && !p.target.alive) p.target = null;
  // sin blanco, se fija solo el enemigo que tengas delante del morro
  if (!p.target) { const c = enemyNearNose(0.3, 1800); if (c) setTarget(c); }
  updateLock(p, dt);
  // órdenes a la escuadra
  if (G.wingOrders) {
    const ord = pressed['1'] ? 'attack' : pressed['2'] ? 'cover' : pressed['3'] ? 'free' : null;
    if (ord) {
      if (ord === 'attack' && !p.target) { SFX.deny(); toast('FIJA UN BLANCO PRIMERO (R)'); }
      else { G.order = ord; for (const w of alive(0)) if (w.ai) { w.ai.order = ord; w.ai.rt = 0; } radio(FAC[G.fac].wing + ' 2', ord === 'attack' ? 'RECIBIDO, A POR SU BLANCO.' : ord === 'cover' ? 'TE CUBRIMOS, LÍDER.' : 'LIBRE ACCIÓN. CAZAD.'); }
    }
  }
  setEngine(p.th, p.boost);
}
// los cañones disparan por el morro; si el blanco está cerca de la línea de tiro, apuntan solos a
// su punto de anticipación (dentro de un cono delante del morro)
const GUN_CONE = 0.45;
function noseAngle(p, x, y, z) {
  const cp = Math.cos(p.pitch), fx = Math.cos(p.a) * cp, fy = Math.sin(p.a) * cp, fz = Math.sin(p.pitch);
  const dx = x - p.x, dy = y - p.y, dz = z - p.z, d = Math.hypot(dx, dy, dz) || 1;
  return { ang: Math.acos(clamp((dx * fx + dy * fy + dz * fz) / d, -1, 1)), d, dx: dx / d, dy: dy / d, dz: dz / d };
}
/** The fighter's forward, right and up axes (simulation coordinates) from heading, pitch and roll. */
function bodyAxes(s) {
  const ca = Math.cos(s.a), sa = Math.sin(s.a), cp = Math.cos(s.pitch), sp = Math.sin(s.pitch), r = s.roll || 0, cr = Math.cos(r), sr = Math.sin(r);
  const f = [ca * cp, sa * cp, sp], r0 = [-sa, ca, 0], u0 = [-ca * sp, -sa * sp, cp];
  return { f, rt: [r0[0] * cr - u0[0] * sr, r0[1] * cr - u0[1] * sr, -u0[2] * sr], up: [u0[0] * cr + r0[0] * sr, u0[1] * cr + r0[1] * sr, u0[2] * cr] };
}
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const MOUSE_SENS = 0.0022, AIM_MAX = 0.6;   // radians per pixel; how far the sight may stray from the nose
// mouse aim: move the sight with the mouse, then steer the nose toward it (pitch and yaw in the
// fighter's own frame, so it works rolled and upside down). The mouse only flies while you use it:
// once it has been still for a moment and the nose has reached the sight, the sight goes back to
// riding on the nose and the fighter flies exactly as with the keys alone (inertia, auto-levelling,
// auto-aim). Steering with the keys takes over at any time
const AIM_IDLE = 0.6;   // seconds without moving the mouse before it lets go
function mouseSteer(p, dt, M, keys, add) {
  const { f, rt, up } = bodyAxes(p);
  if (!p.mouseAim || keys) { p.mouseAim = { x: f[0], y: f[1], z: f[2] }; p.aimOn = false; if (keys) { M.dx = M.dy = 0; return; } }
  if (M.dx || M.dy) p.aimT = G.t;
  // the mouse turns the sight around the fighter's own axes, as the screen shows it
  const k = MOUSE_SENS * (M.sens || 1), yaw = M.dx * k, pit = -M.dy * k * (M.invert ? -1 : 1); M.dx = M.dy = 0;
  let a = [p.mouseAim.x, p.mouseAim.y, p.mouseAim.z];
  let ef = dot3(a, f), er = Math.atan2(dot3(a, rt), ef) + yaw, eu = Math.atan2(dot3(a, up), ef) + pit;
  // keep it within reach of the nose (and on screen)
  const m = Math.hypot(er, eu); if (m > AIM_MAX) { er *= AIM_MAX / m; eu *= AIM_MAX / m; }
  const tr = Math.tan(er), tu = Math.tan(eu);
  a = [f[0] + rt[0] * tr + up[0] * tu, f[1] + rt[1] * tr + up[1] * tu, f[2] + rt[2] * tr + up[2] * tu];
  const n = Math.hypot(a[0], a[1], a[2]); p.mouseAim = { x: a[0] / n, y: a[1] / n, z: a[2] / n };
  p.aimOn = G.t - (p.aimT ?? -9) < AIM_IDLE || Math.hypot(er, eu) > 0.03;
  if (!p.aimOn) { p.mouseAim = { x: f[0], y: f[1], z: f[2] }; return; }
  // steer: full rate a little off the sight, gentle near it so the nose settles without wobbling
  const g = (e) => clamp(e * 3.2, -1, 1) * (Math.abs(e) < 0.02 ? Math.abs(e) / 0.02 : 1);
  add(g(eu) * 0.9, g(er) * 0.9);
}
// mouse as a stick: moving the mouse pushes a virtual stick that stays where it is left, so the
// fighter keeps turning until the mouse comes back to the centre (a small dead zone there)
const STICK_SENS = 0.004;   // stick travel per pixel: full deflection after ~250 px
function mouseStick(p, M, add) {
  if (M.owner !== p) { M.owner = p; M.sx = M.sy = 0; }   // a new fighter starts centred
  const k = STICK_SENS * (M.sens || 1);
  M.sx = clamp(M.sx + M.dx * k, -1, 1); M.sy = clamp(M.sy + M.dy * k, -1, 1); M.dx = M.dy = 0;
  p.mouseStick = { x: M.sx, y: M.sy };
  const dz = (v) => (Math.abs(v) < 0.08 ? 0 : (v - Math.sign(v) * 0.08) / 0.92), mc = (v) => v * Math.abs(v) * 0.4 + v * 0.6;
  add(-mc(dz(M.sy)) * (M.invert ? -1 : 1), mc(dz(M.sx)));
}
// with the mouse in use, the lasers go where the sight points (the cannons swing within their cone);
// the auto-aim wins when the sight is near the target it has found. With the mouse idle the auto-aim
// works exactly as with the keys
function mouseGuns(p) {
  const a = p.mouseAim; if (!a || !p.aimOn) return;
  if (p.gunDir && p.gunDir.x * a.x + p.gunDir.y * a.y + p.gunDir.z * a.z > Math.cos(0.15)) return;
  const { f } = bodyAxes(p), c = clamp(a.x * f[0] + a.y * f[1] + a.z * f[2], -1, 1), ang = Math.acos(c), lim = GUN_CONE * 0.5;
  if (ang <= lim) { p.gunDir = { ...a }; return; }
  // beyond the cone: as far toward the sight as the cannons swing
  const k = Math.sin(lim) / Math.sin(ang), j = Math.cos(lim) - c * k;
  const d = [f[0] * j + a.x * k, f[1] * j + a.y * k, f[2] * j + a.z * k], n = Math.hypot(...d);
  p.gunDir = { x: d[0] / n, y: d[1] / n, z: d[2] / n };
}
function keyboardAim(p) {
  const t = p.target; p.focus = null; p.gunOut = false;
  if (!t || !t.alive) return;
  const gs = p.t.gun.spd;
  let tx, ty, tz;
  if (t.kind === 'ship') { const lp = leadPoint(p, t, gs); tx = lp.x; ty = lp.y; tz = zOf(t) + ((t.vz || 0) - p.vz * 0.6) * lp.d / gs; }
  else { const ap = aimPoint(t, p); tx = ap.x; ty = ap.y; tz = zOf(t); }
  const n = noseAngle(p, tx, ty, tz);
  if (n.ang < GUN_CONE * 0.5 && n.d < gs * p.t.gun.life * 1.2) { p.focus = t; p.gunDir = { x: n.dx, y: n.dy, z: n.dz }; }
}
// el enemigo más cercano a la dirección del morro
function enemyNearNose(maxAng = 1.2, maxD = 3000) {
  let best = null, bs = 1e9;
  for (const e of ents) {
    if (!e.alive || !isFoe(player, e)) continue;
    const ap = aimPoint(e, player), n = noseAngle(player, ap.x, ap.y, zOf(e));
    if (n.ang > maxAng || n.d > maxD) continue;
    const sc = n.ang * 1000 + n.d * 0.2; if (sc < bs) { bs = sc; best = e; }
  }
  return best;
}
function setTarget(e) { if (player.target !== e) { player.target = e; player.lock = 0; player.locked = false; SFX.sw(); } }
function cycleTarget() {
  const list = ents.filter(e => e.alive && isFoe(player, e)).sort((a, b) => dist(a, player) - dist(b, player));
  if (!list.length) return; const i = list.indexOf(player.target); setTarget(list[(i + 1) % list.length]);
}
function toast(t) { G.toast = { t, life: 1.6 }; }

// ---------- avisos de amenaza (como un receptor de alerta radar) ----------
// misil que te persigue > te han blocado > te están blocando; y un aviso cuando un enemigo te marca como blanco
function threatWarn(dt) {
  const p = player, T = G.threat || (G.threat = { marked: new Set(), beep: 0, markT: 0, markBy: null });
  let missile = null, md = 1e9, locked = null, locking = null;
  for (const t of torps) if (t.target === p && t.side !== p.side) { const d = Math.hypot(t.x - p.x, t.y - p.y, t.z - p.z); if (d < md) { md = d; missile = t; } }
  const now = new Set();
  for (const e of ents) {
    if (!e.alive || e.kind !== 'ship' || !isFoe(p, e) || !e.ai || e.ai.tgt !== p) continue;
    now.add(e);
    if (!T.marked.has(e) && T.markT <= 0) { T.markT = 2; T.markBy = e; SFX.marked(); }
    if (e.target === p && e.torps > 0) { if (e.locked) locked = e; else if (e.lock > 0.15 && (!locking || e.lock > locking.lock)) locking = e; }
  }
  T.marked = now; T.markT -= dt;
  T.missile = missile; T.md = md; T.locked = locked; T.locking = locking;
  // pitidos: los del misil se aceleran al acercarse
  T.beep -= dt;
  if (T.beep <= 0) {
    if (missile) { SFX.missile(); T.beep = clamp(md / 1800, 0.07, 0.5); }
    else if (locked) { SFX.lockedWarn(); T.beep = 0.32; }
    else if (locking) { SFX.lockWarn(); T.beep = 0.55 - locking.lock * 0.3; }
    else T.beep = 0;
  }
}

// ---------- bucle de la partida ----------
function updateGame(dt) {
  G.time += dt;
  if (player && player.alive) { controlPlayer(dt); threatWarn(dt); } else { engineOff(); G.threat = null; }
  for (const e of ents) if (e.alive && e.kind === 'ship') { if (e.ai && e !== player) { aiShip(e, dt); if (e.t.turret) turretGunner(e, dt); } shipPhysics(e, dt); }
  for (const e of ents) if (e.alive && e.kind === 'cap') updateCap(e, dt);
  updateChase(dt);
  collide(dt); updateShots(dt); updateTorps(dt); updateRocks(dt); updateParts(dt);
  ents = ents.filter(e => e.alive || e === player);
  for (const p of pickups) { p.a += dt; if (!p.got && player && player.alive && Math.hypot(p.x - player.x, p.y - player.y) < 22 && Math.abs(p.z - player.z) < 30) { p.got = true; SFX.pickup(); if (G.impl.onPickup) G.impl.onPickup(p); } }
  G.impl.update(dt);
  // centro del mundo cargado (asteroides, mapa): un poco por delante de la nave que se sigue
  const f = viewShip();
  if (f && f.alive) {
    const tx = f.x + f.vx * 0.25 + Math.cos(f.a) * 350, ty = f.y + f.vy * 0.25 + Math.sin(f.a) * 350;
    G.cam.x = lerp(G.cam.x, tx, clamp(dt * 6, 0, 1)); G.cam.y = lerp(G.cam.y, ty, clamp(dt * 6, 0, 1));
  }
  // collision/proximity warning for telemetry panel
  G.proxWarn = null;
  if (player && player.alive) {
    const scn = scene();
    if (scn.floor != null) {
      const h = floorAt(player.x, player.y);
      const agl = player.z - h;
      const tti = player.vz < -1 ? agl / Math.max(1, -player.vz) : 999;
      if (agl < 140 || tti < 2.5) G.proxWarn = agl < 60 || tti < 1.2 ? 'SUELO' : 'ALTITUD BAJA';
    }
    if (!G.proxWarn) {
      for (const r of rocks) { const d = Math.hypot(r.x - player.x, r.y - player.y, r.z - player.z) - r.r; if (d < 140) { G.proxWarn = 'ASTEROIDE'; break; } }
    }
    if (!G.proxWarn) {
      for (const e of ents) { if (!e.alive || e.kind !== 'cap') continue; const d = Math.hypot(e.x - player.x, e.y - player.y) - (e.R || 200); if (d < 180 && Math.abs((e.z || 0) - player.z) < 220) { G.proxWarn = 'COLISIÓN'; break; } }
    }
  }
  // intensidad para la música
  let n = 0; if (player) for (const e of ents) if (e.alive && e.side === 1 && dist(e, player) < 900) n++;
  G.inten = lerp(G.inten, clamp(n / 4, 0, 1), dt);
  for (const m of G.msgs) m.t -= dt; G.msgs = G.msgs.filter(m => m.t > 0);
  if (G.banner) { G.banner.t -= dt; if (G.banner.t <= 0) G.banner = null; }
  if (G.toast) { G.toast.life -= dt; if (G.toast.life <= 0) G.toast = null; }
  if (G.over) { G.overT += dt; if (G.overT > 2.5) finish(); }
}
function endGame(win, why) { if (G.over) return; G.over = { win, why }; G.overT = 0; banner(win ? 'VICTORIA' : 'DERROTA', why, win ? '#7dff3a' : '#ff4a3a', 3); (win ? SFX.win : SFX.lose)(); }
function finish() {
  engineOff();
  G.result = { win: G.over.win, why: G.over.why, time: G.time, kills: player ? player.kills : 0, mode: G.mode };
  if (G.over.win && G.mode === 'mission') { const k = G.fac + ':' + MISSIONS[G.missionI].id; if (!DONE[k] || G.time < DONE[k]) DONE[k] = Math.round(G.time); store.set('done', DONE); }
  G.state = 'result';
}
function onShipDown(s, killer) {
  if (s === player) {
    engineOff();
    if (G.impl.onPlayerDown) G.impl.onPlayerDown(); return;
  }
  if (killer === player) radio('', 'DERRIBO CONFIRMADO: ' + s.t.name, '#7dff3a');
  else if (s.side === 0 && s.t.id !== 'drone') radio(s.name, pick(['¡ME HAN DADO! ¡SALTO!', '¡PIERDO EL CONTROL!', '¡DEMASIADOS!']), '#ff8a6a');
  if (G.impl.onShipDown) G.impl.onShipDown(s, killer);
}
function onCapDown(c) { if (G.impl.onCapDown) G.impl.onCapDown(c); }
function onCapArrive(c) { if (G.impl.onCapArrive) G.impl.onCapArrive(c); }
function onGenDown(c, src) { radio('', c.gens.some(g => g.hp > 0) ? 'GENERADOR DESTRUIDO' : 'ESCUDOS ABAJO: ¡A POR EL CASCO!', '#7fe6ff'); }
// cuando cae el jugador en los modos de escuadra pilota a un compañero vivo
function takeOverWingman() {
  const w = alive(0).filter(e => e !== player).sort((a, b) => dist(a, G.cam) - dist(b, G.cam))[0];
  if (!w) return false;
  player = w; w.ai = null; w.isPlayer = true; w.name = 'LIDER'; G.spectate = null;
  radio('', 'AHORA PILOTAS ' + w.t.name, '#7dff3a'); return true;
}

// ---------- modos ----------
const MODES_IMPL = {
  // ENTRENAMIENTO: de 1 a 3 cazas enemigos pilotados por la IA (los eliges en el hangar), circuito
  // de anillos y sin muerte. Los enemigos salen por delante y en tu mismo rumbo, para practicar la
  // persecución; con O disparan o no (empiezan sin disparar)
  train: {
    setup() {
      G.rockMul = 0.6; G.clear = [{ x: 0, y: 0, r: 700 }];
      makePlayer(0, 0, -Math.PI / 2); player.god = true;
      this.armed = false; this.respT = 0; this.course(); this.foes();
      banner('ENTRENAMIENTO', (G.trainN | 0) + (G.trainN > 1 ? ' CAZAS ENEMIGOS' : ' CAZA ENEMIGO') + ' · SIN MUERTE', '#7fe6ff');
      radio('INSTRUCTOR', 'FLECHAS: MORRO Y GIRO. A/D: GIRA SOBRE EL EJE. W/S MOTOR.');
      setTimeout(() => G.state === 'play' && G.mode === 'train' && radio('INSTRUCTOR', 'PONTE A SU COLA. R FIJA EL BLANCO; MANTENLO DELANTE PARA BLOCAR TORPEDOS.'), 4500);
      setTimeout(() => G.state === 'play' && G.mode === 'train' && radio('INSTRUCTOR', 'O: QUE DISPAREN O NO. T: NUEVOS ENEMIGOS. G: CIRCUITO DE ANILLOS.'), 9500);
    },
    // enemy fighters of the other side, ahead of you and flying your way
    foes() {
      for (const e of ents) if (e.kind === 'ship' && e.side === 1) e.alive = false;
      const n = clamp(G.trainN | 0, 1, 3), a = player.a, d = 1100;
      const list = enemyGroup(n, player.x + Math.cos(a) * d, player.y + Math.sin(a) * d, a, FIGHTERS[EF()], { forced: player });
      for (const e of list) e.ai.calm = !this.armed;
      if (this.respT >= 0) toast(n > 1 ? n + ' CAZAS ENEMIGOS' : 'CAZA ENEMIGO');
    },
    course() {
      gates = []; let x = 0, y = -600, a = -Math.PI / 2;
      for (let i = 0; i < 10; i++) { gates.push({ x, y, z: i ? rand(-160, 160) : 0, r: 46, i }); a += rand(-0.9, 0.9); const d = rand(450, 650); x += Math.cos(a) * d; y += Math.sin(a) * d; }
      this.gi = 0; this.gT = 0; this.best = store.get('gates', 0);
    },
    update(dt) {
      const p = player;
      if (p.hull < p.maxHull) p.hull = Math.min(p.maxHull, p.hull + 10 * dt);
      p.torps = Math.max(p.torps, p.t.nt > 0 && G.frame % 300 === 0 ? p.t.nt : p.torps);
      if (pressed.t) this.foes();
      if (pressed.o) { this.armed = !this.armed; for (const e of ents) if (e.alive && e.ai && e.side === 1) e.ai.calm = !this.armed; toast(this.armed ? 'LOS ENEMIGOS DISPARAN' : 'LOS ENEMIGOS NO DISPARAN'); }
      if (pressed.g) { this.course(); toast('CIRCUITO REINICIADO'); }
      const g = gates[this.gi];
      if (this.gi > 0) this.gT += dt;
      if (g && Math.hypot(p.x - g.x, p.y - g.y) < g.r && Math.abs(p.z - g.z) < g.r) {
        this.gi++; SFX.gate();
        if (this.gi >= gates.length) { const t = this.gT; banner('CIRCUITO COMPLETADO', t.toFixed(1) + ' S' + (!this.best || t < this.best ? ' · NUEVO RECORD' : ''), '#7dff3a'); if (!this.best || t < this.best) { this.best = t; store.set('gates', t); } this.course(); }
      }
      // all down: a new group after a short pause
      if (alive(1).length === 0) { this.respT += dt; if (this.respT > 2.5) { this.respT = 0; this.foes(); } } else this.respT = 0;
      G.objs = [g ? 'ANILLO ' + (this.gi + 1) + '/' + gates.length + (this.gi ? '  ' + this.gT.toFixed(1) + ' S' : '') : '', 'DERRIBOS ' + p.kills + (this.best ? ' · RECORD ' + this.best.toFixed(1) + ' S' : ''), 'O ' + (this.armed ? 'DISPARAN' : 'NO DISPARAN') + ' · T NUEVOS · G CIRCUITO'];
      G.waypts = g ? [{ x: g.x, y: g.y, z: g.z, col: '#ffd23a', label: 'ANILLO' }] : [];
    },
  },

  // DUELO 1 VS 1 al mejor de tres rondas
  duel: {
    setup() { G.rockMul = 0.5; this.score = [0, 0]; this.round = 0; this.next(); },
    next() {
      this.round++; this.wait = 0;
      for (const e of ents) e.alive = false; ents = []; shots = []; torps = [];
      const cx = (G.cam.x || 0), cy = (G.cam.y || 0);
      G.clear = [{ x: cx, y: cy, r: 900 }]; cells.clear(); rockTick = 0;
      makePlayer(cx - 600, cy, 0);
      const r = spawnShip(rivalShipId(), 1, cx + 600, cy, Math.PI, { name: 'AS ENEMIGO', hullMul: 1.15 }); r.ai.elite = G.diffI === 2; r.ai.forced = player;
      this.rival = r;
      banner('RONDA ' + this.round, 'TU ' + player.t.name + ' CONTRA ' + r.t.name, '#ffd23a', 2.5);
    },
    update(dt) {
      if (this.wait) { this.wait -= dt; if (this.wait <= 0) { if (Math.max(...this.score) >= 2) endGame(this.score[0] >= 2, 'DUELO ' + this.score[0] + ' - ' + this.score[1]); else this.next(); } }
      if (this.rival.alive && !this.wait) this.rival.ai.forced = player.alive ? player : null;
      G.objs = ['RONDA ' + this.round + ' · ' + this.score[0] + ' - ' + this.score[1], 'GANA QUIEN LLEGUE A 2'];
      G.waypts = [];
    },
    roundOver(w) { if (this.wait || G.over) return; this.score[w]++; this.wait = 2.5; banner(w === 0 ? 'RONDA GANADA' : 'RONDA PERDIDA', this.score[0] + ' - ' + this.score[1], w === 0 ? '#7dff3a' : '#ff4a3a', 2.2); if (Math.max(...this.score) >= 2) this.wait = 0.01; },
    onShipDown(s) { if (s === this.rival) this.roundOver(0); },
    onPlayerDown() { this.roundOver(1); },
  },

  // BATALLA 5 VS 5: escuadrones mixtos; si caes, tomas un compañero
  squad: {
    setup() {
      G.rockMul = 0.8; G.wingOrders = true; G.clear = [{ x: 0, y: 0, r: 500 }, { x: 2400, y: 0, r: 500 }];
      makePlayer(0, 0, 0);
      const mine = ROSTER[G.fac].filter(id => id !== myShipId()), ef = otherFac(G.fac);
      wingmen(4, 0, 0, 0, [...mine, ROSTER[G.fac][0]]);
      const elist = [...ROSTER[ef], ROSTER[ef][0]];
      for (let i = 0; i < 5; i++) { const id = elist[i], e = spawnShip(id, 1, 2400 + rand(-80, 80), (i - 2) * 70, Math.PI, { name: 'BANDIDO ' + (i + 1) }); }
      banner('BATALLA 5 VS 5', 'ELIMINA AL ESCUADRON ENEMIGO', '#ffd23a');
      radio(FAC[G.fac].wing + ' 2', 'EN FORMACION. 1 ATACAR TU BLANCO, 2 CUBRIRTE, 3 LIBRE.');
    },
    update(dt) {
      const a = alive(0).length, e = alive(1).length;
      if (!G.over) { if (e === 0) endGame(true, 'ESCUADRON ENEMIGO ELIMINADO'); else if (a === 0) endGame(false, 'TU ESCUADRON HA CAIDO'); }
      if (!player.alive && !G.over) { if (pressed.enter) { takeOverWingman(); } }
      G.objs = ['ALIADOS ' + a + ' · ENEMIGOS ' + e, 'ORDENES: 1 ATACAR · 2 CUBRIRME · 3 LIBRE (' + ({ attack: 'ATACAR', cover: 'CUBRIR', free: 'LIBRE' })[G.order] + ')'];
      if (!player.alive && a) G.objs.push('ENTER: PILOTAR A UN COMPAÑERO');
      G.waypts = [];
    },
    onPlayerDown() { G.spectate = alive(0)[0] || null; if (alive(0).length) radio('', 'HAS CAIDO. ENTER PARA PILOTAR A UN COMPAÑERO.', '#ffd23a'); },
  },

  mission: {
    setup() { G.wingOrders = true; this.m = MISSIONS[G.missionI]; this.st = 0; this.T = 0; MISSION_IMPL[this.m.id].setup.call(this); banner(this.m.name, this.m.brief(G.fac)[0], '#ffd23a', 4); },
    update(dt) { this.T += dt; MISSION_IMPL[this.m.id].update.call(this, dt); if (player.alive === false && !G.over) { if (alive(0).length && pressed.enter) takeOverWingman(); } },
    onPlayerDown() { if (alive(0).filter(e => e !== player).length) { G.spectate = alive(0)[0]; radio('', 'HAS CAIDO. ENTER PARA PILOTAR A UN COMPAÑERO.', '#ffd23a'); } else endGame(false, 'HAS SIDO DERRIBADO'); },
    onShipDown(s, k) { const f = MISSION_IMPL[this.m.id].onShipDown; if (f) f.call(this, s, k); if (!player.alive && !alive(0).length) endGame(false, 'TU ESCUADRON HA CAIDO'); },
    onCapDown(c) { const f = MISSION_IMPL[this.m.id].onCapDown; if (f) f.call(this, c); },
    onCapArrive(c) { const f = MISSION_IMPL[this.m.id].onCapArrive; if (f) f.call(this, c); },
    onPickup(p) { const f = MISSION_IMPL[this.m.id].onPickup; if (f) f.call(this, p); },
  },
};

// ---------- misiones ----------
const EF = () => otherFac(G.fac);
function spawnRing(n, list, d, o) { const a = rand(0, 6.283), x = player.x + Math.cos(a) * d, y = player.y + Math.sin(a) * d; radio('CONTROL', 'CONTACTOS: ' + n + ' CAZAS ENEMIGOS ENTRANDO.', '#ffd23a'); return enemyGroup(n, x, y, a + Math.PI, list, o); }
const MISSION_IMPL = {
  patrol: {
    setup() {
      G.rockMul = 1; G.clear = [{ x: 0, y: 0, r: 600 }];
      makePlayer(0, 0, 0); wingmen(3, 0, 0, 0); this.wave = 0; this.wT = 3;
    },
    update(dt) {
      const e = alive(1).length;
      if (!e && !G.over) {
        if (this.wave >= 3) { endGame(true, 'SECTOR DESPEJADO'); }
        else { this.wT -= dt; if (this.wT <= 0) { this.wave++; this.wT = 6; const n = Math.round((1 + this.wave * 2) * diff().n); const mine = alive(0).length; if (this.wave > 1 && mine < 4) { wingmen(Math.min(2, 4 - mine), player.x - 300, player.y, player.a).forEach((w, i) => w.ai.slot = 3 + i); radio('CONTROL', 'REFUERZOS EN CAMINO.', '#7dff3a'); } spawnRing(n, this.wave === 3 ? [...FIGHTERS[EF()], 'cuchilla', 'aguijon'].filter(id => SHIPS[id].fac === EF()) : FIGHTERS[EF()], 1800); banner('OLEADA ' + this.wave + '/3', '', '#ffd23a', 2); } }
      }
      G.objs = ['OLEADA ' + this.wave + '/3 · ENEMIGOS ' + e, 'ALIADOS ' + alive(0).length];
      G.waypts = [];
    },
  },
  escort: {
    setup() {
      G.rockMul = 0.7; const goal = { x: 7000, y: rand(-1500, 1500) }; this.goal = goal; G.clear = [{ x: 0, y: 0, r: 700 }, goal];
      makePlayer(-200, 0, 0); wingmen(3, -200, 0, 0);
      this.convoy = []; this.arrived = 0; this.lost = 0;
      for (let i = 0; i < 3; i++) {
        const c = spawnCap('trans', 0, G.fac, 120 + i * 190, (i - 1) * 150, 0, { name: 'TRANSPORTE ' + (i + 1) });
        c.speed = 45; c.route = [{ x: goal.x * 0.5, y: goal.y * 0.5 + (i - 1) * 150 }, { x: goal.x + (i - 1) * 60, y: goal.y + (i - 1) * 150 }]; this.convoy.push(c);
      }
      this.wT = 12; this.wave = 0;
      radio('CONVOY', 'TRANSPORTES EN RUTA. NO NOS DEJEIS SOLOS.');
    },
    update(dt) {
      this.wT -= dt;
      if (this.wT <= 0 && this.convoy.some(c => c.alive && c.route && c.route.length)) {
        this.wave++; this.wT = 36 / diff().n;
        const tg = pick(this.convoy.filter(c => c.alive)), a = rand(0, 6.283), x = tg.x + Math.cos(a) * 1700, y = tg.y + Math.sin(a) * 1700;
        enemyGroup(Math.round(diff().n) + (this.wave > 2 ? 1 : 0), x, y, a + Math.PI, BOMBERS[EF()], { role: 'bomber', forced: tg });
        enemyGroup(Math.round(2 * diff().n), x, y, a + Math.PI, FIGHTERS[EF()]);
        radio('CONTROL', 'BOMBARDEROS HACIA EL ' + tg.name + '.', '#ffd23a');
      }
      const live = this.convoy.filter(c => c.alive && !c.home);
      if (!G.over) { if (this.arrived >= 2) endGame(true, this.arrived + ' TRANSPORTES A SALVO'); else if (3 - this.lost < 2) endGame(false, 'EL CONVOY HA CAIDO'); }
      G.objs = ['TRANSPORTES: ' + live.length + ' EN RUTA · ' + this.arrived + ' A SALVO · ' + this.lost + ' PERDIDOS', 'DISTANCIA AL SALTO ' + Math.round(Math.min(...live.map(c => Math.hypot(this.goal.x - c.x, this.goal.y - c.y)), 99999) / 10) + ' M'];
      G.waypts = [{ x: this.goal.x, y: this.goal.y, col: '#7fe6ff', label: 'SALTO' }, ...live.map(c => ({ x: c.x, y: c.y, col: '#7dff3a', label: '', ent: c }))];
    },
    onCapArrive(c) { if (!c.alive) return; c.home = true; this.arrived++; c.alive = false; addFx('ring', c.x, c.y, 120, 0.6, null, { col: 'rgba(200,230,255,' }); SFX.hyper(); radio(c.name, 'SALTAMOS. ¡GRACIAS, ESCOLTA!', '#7dff3a'); },
    onCapDown(c) { if (this.convoy.includes(c)) { this.lost++; radio('CONTROL', '¡HEMOS PERDIDO EL ' + c.name + '!', '#ff8a6a'); } },
  },
  assault: {
    setup() {
      G.rockMul = 0.5; G.clear = [{ x: 0, y: 0, r: 600 }, { x: 3600, y: 0, r: 900 }];
      makePlayer(0, 0, 0); wingmen(4, 0, 0, 0, G.fac === 'lib' ? ['albatros', 'martillo', 'lanza', 'lanza'] : ['mazo', 'mazo', 'espina', 'aguijon']);
      for (const w of alive(0)) if (w !== player && BOMBERS[G.fac].includes(w.id)) w.ai.role = 'bomber';
      this.caps = [];
      if (G.fac === 'lib') { const c = spawnCap('cruiser', 1, 'dom', 3600, 0, Math.PI, { name: 'DESTRUCTOR ESTELAR IMPERIAL' }); c.speed = 6; c.launch = { t: 15, every: 25 }; this.caps.push(c); }
      else { const c = spawnCap('frigate', 1, 'lib', 3600, -150, Math.PI * 0.9, { name: 'FRAGATA DE LA ALIANZA' }); c.speed = 10; c.launch = { t: 15, every: 28 }; this.caps.push(c); this.caps.push(spawnCap('corvette', 1, 'lib', 3500, 350, Math.PI * 0.9, { name: 'CORBETA DE LA ALIANZA' })); }
      enemyGroup(Math.round(3 * diff().n), 3000, 0, Math.PI, FIGHTERS[EF()], { home: this.caps[0] });
      radio('CONTROL', G.fac === 'lib' ? 'LOS GENERADORES ESTAN EN LA TORRE. TORPEDOS A LAS CUPULAS.' : 'EL GENERADOR ESTA EN EL MASTIL. BOMBAS EN CUANTO CAIGA.', '#ffd23a');
    },
    update(dt) {
      for (const c of this.caps) if (c.alive && c.launch && !c.dying) {
        c.launch.t -= dt;
        if (c.launch.t <= 0 && alive(1).length < 5 && (c.launch.n = (c.launch.n || 0) + 1) <= 6) { c.launch.t = c.launch.every / diff().n; const p = L2W(c, c.c.hangar[0], c.c.hangar[1]); enemyGroup(2, p.x, p.y, c.a + Math.PI / 2, FIGHTERS[EF()], { home: c, z: 30 }); /* they take off above the deck, clear of the hull */ radio('CONTROL', 'LA NAVE LANZA CAZAS.', '#ffd23a'); }
      }
      const live = this.caps.filter(c => c.alive);
      if (!live.length && !G.over) endGame(true, 'OBJETIVO DESTRUIDO');
      G.objs = live.map(c => c.name + ' ' + Math.ceil(c.hull / c.max * 100) + '%' + (genAlive(c) ? ' · ESCUDO ' + c.gens.filter(g => g.hp > 0).length + ' GEN.' : ' · SIN ESCUDO'));
      G.objs.push('ALIADOS ' + alive(0).length);
      G.waypts = live.map(c => ({ x: c.x, y: c.y, col: '#ff4a3a', label: 'OBJETIVO', ent: c }));
    },
  },
  defense: {
    setup() {
      G.rockMul = 0.6; G.clear = [{ x: 0, y: 0, r: 900 }];
      this.base = spawnCap('station', 0, G.fac, 0, 0, 0, { name: G.fac === 'lib' ? 'BASE DE LA ALIANZA' : 'PUESTO IMPERIAL' });
      makePlayer(0, -320, 0); wingmen(3, 0, -320, 0);
      for (const w of alive(0)) if (w.ai) w.ai.guard = this.base;
      this.wT = 8; this.wave = 0; this.len = 180;
    },
    update(dt) {
      this.base.a += dt * 0.03;
      this.wT -= dt;
      const left = this.len - this.T;
      if (this.wT <= 0 && left > 15) {
        this.wave++; this.wT = 40 / diff().n;
        const a = rand(0, 6.283), x = Math.cos(a) * 2200, y = Math.sin(a) * 2200;
        enemyGroup(Math.round((1 + this.wave * 0.5) * diff().n), x, y, a + Math.PI, BOMBERS[EF()], { role: 'bomber', forced: this.base });
        enemyGroup(Math.round(diff().n) + (this.wave > 3 ? 1 : 0), x, y, a + Math.PI, FIGHTERS[EF()]);
        radio('CONTROL', 'OLEADA ' + this.wave + ' ENTRANDO POR EL ' + ['ESTE', 'SUR', 'OESTE', 'NORTE'][Math.round((a / 6.283) * 4) % 4] + '.', '#ffd23a');
      }
      if (!G.over && left <= 0) endGame(true, 'LA ESTACION HA RESISTIDO');
      G.objs = ['RESISTE ' + Math.max(0, Math.ceil(left / 60) - 1) + ':' + String(Math.max(0, Math.ceil(left) % 60)).padStart(2, '0'), this.base.name + ' ' + Math.ceil(this.base.hull / this.base.max * 100) + '%', 'ENEMIGOS ' + alive(1).length];
      G.waypts = [{ x: this.base.x, y: this.base.y, col: '#7dff3a', label: 'BASE', ent: this.base }];
    },
    onCapDown(c) { if (c === this.base) endGame(false, 'LA ESTACION HA CAIDO'); },
  },
  salvage: {
    setup() {
      const f = { x: 3200, y: rand(-800, 800), r: 1700 }; G.field = f; G.rockMul = 1; this.exit = { x: -400, y: 0, z: 0 }; G.clear = [{ x: 0, y: 0, r: 600 }];
      makePlayer(0, 0, 0); wingmen(2, 0, 0, 0);
      for (let i = 0; i < 5; i++) { const a = rand(0, 6.283), d = rand(300, f.r * 0.85); pickups.push({ x: f.x + Math.cos(a) * d, y: f.y + Math.sin(a) * d, z: rand(-150, 150), a: 0, got: false, kind: 'data' }); }
      // los contenedores no pueden quedar dentro de un asteroide: se despejan sus celdas
      for (const p of pickups) G.clear.push({ x: p.x, y: p.y, r: 10 });
      this.got = 0; this.wT = 25; this.hunters = 0;
      radio('CONTROL', 'SEÑALES DE LOS CONTENEDORES EN EL CAMPO DE ASTEROIDES. CUIDADO CON LAS ROCAS.');
    },
    update(dt) {
      this.wT -= dt;
      if (this.wT <= 0 && !G.over && alive(1).length < 5) { this.wT = 40 / diff().n; spawnRing(Math.round(3 * diff().n), EF() === 'dom' ? ['aguijon', 'espina', 'aguijon'] : ['vencejo', 'lanza'], 1400); }
      const left = pickups.filter(p => !p.got);
      if (!G.over && this.got >= 5 && Math.hypot(player.x - this.exit.x, player.y - this.exit.y) < 160) { SFX.hyper(); endGame(true, 'DATOS RECUPERADOS'); }
      G.objs = ['CONTENEDORES ' + this.got + '/5', this.got >= 5 ? 'VUELVE AL PUNTO DE SALTO' : 'PASA POR ENCIMA PARA RECOGERLOS'];
      G.waypts = this.got >= 5 ? [{ x: this.exit.x, y: this.exit.y, col: '#7fe6ff', label: 'SALTO' }] : left.map(p => ({ x: p.x, y: p.y, z: p.z, col: '#ffd23a', label: 'DATOS' }));
    },
    onPickup() { this.got++; toast('CONTENEDOR ' + this.got + '/5'); if (this.got === 5) radio('CONTROL', 'TODOS LOS DATOS A BORDO. VUELVE AL PUNTO DE SALTO.', '#7dff3a'); },
  },
};

// --- interface for the rest of the game ---
export function step(dt, keys, press) {
  KEYS = keys; pressed = press;
  updateGame(dt);
}
export function setPressed(keys, press) { KEYS = keys; pressed = press; }
export const sim = {
  get ents() { return ents; }, get shots() { return shots; }, get torps() { return torps; }, get parts() { return parts; },
  get fx() { return fx; }, get pickups() { return pickups; }, get gates() { return gates; }, get rocks() { return rocks; },
  get player() { return player; },
};
export { viewShip, G, DONE, savePrefs, startGame, alive, scene, floorBase, floorAt, TRENCH_W, TRENCH_D, ZMAX, capH, genAlive, isFoe, aimPoint,
  leadPoint, zOf, L2W, W2L, diff, toast, radio, banner, mode, myShipId, rivalShipId, takeOverWingman, MODES_IMPL, updateParts };
