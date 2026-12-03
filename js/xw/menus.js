// Menus, ported from xwing: main menu (modes and options), hangar (faction, fighter, rival or
// mission, scene, difficulty), pause, options and result. Keyboard only. They are laid out on a
// virtual 480×270 screen, centred and scaled to the window.
import { C } from '../config.js';
import { SETTINGS } from '../storage.js';
import { AU, SFX, applyVolume, engineOff, toggleMute } from './audio.js';
import { DIFFS, FAC, MISSIONS, MODES, SCENES, SHIPS, TORP } from './data.js';
import { DONE, G, myShipId, rivalShipId, savePrefs, startGame } from './sim.js';
import { CK } from './view.js';
import { clamp } from './util.js';

export const UW = 480, UH = 270;
const LINE = '#1d2c48', SEL = 'rgba(60,40,10,0.85)';

export function uiTransform() {
  const s = Math.min(C.WIDTH / UW, C.HEIGHT / UH);
  return { s, ox: (C.WIDTH - UW * s) / 2, oy: (C.HEIGHT - UH * s) / 2 };
}

let ctx = null;
function text(str, x, y, col = '#fff', sc = 1, al = 'left', sh = '#000', maxW) {
  str = String(str).toUpperCase();
  ctx.font = `bold ${Math.round(6.6 * sc)}px "DejaVu Sans Mono", "Courier New", monospace`;
  ctx.textBaseline = 'top'; ctx.textAlign = al;
  if (sh) { ctx.fillStyle = sh; ctx.fillText(str, x + sc * 0.6, y + sc * 0.6, maxW); }
  ctx.fillStyle = col; ctx.fillText(str, x, y, maxW);
}
function box(x, y, w, h, bg = 'rgba(2,6,18,0.8)', line = LINE) { ctx.fillStyle = bg; ctx.fillRect(x, y, w, h); ctx.strokeStyle = line; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1); }
function bar(x, y, w, h, f, col, bg = '#0c1428') { ctx.fillStyle = bg; ctx.fillRect(x, y, w, h); ctx.fillStyle = col; ctx.fillRect(x, y, Math.round(w * clamp(f, 0, 1)), h); }
function shade(a, hole) { ctx.beginPath(); ctx.rect(-2000, -2000, UW + 4000, UH + 4000); if (hole) ctx.rect(...hole); ctx.fillStyle = `rgba(0,0,0,${a})`; ctx.fill('evenodd'); }
const fmt = (t) => Math.floor(t / 60) + ':' + String(Math.round(t) % 60).padStart(2, '0');

// --- faction crests: the Rebel starbird and the Imperial cog ---
function rebelLogo(x, y, r, col = '#ff6a3a') {
  ctx.save(); ctx.translate(x, y); ctx.scale(r / 10, r / 10);
  ctx.fillStyle = col;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? 3.2 : 7.4, px = Math.cos(a) * rr, py = Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = col; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-2.1, 1.8); ctx.quadraticCurveTo(-8.2, 0.8, -10, -3.4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(2.1, 1.8); ctx.quadraticCurveTo(8.2, 0.8, 10, -3.4); ctx.stroke();
  ctx.restore();
}
function empireLogo(x, y, r, col = '#8ab4ff') {
  ctx.save(); ctx.translate(x, y); ctx.scale(r / 10, r / 10);
  ctx.fillStyle = col;
  for (let i = 0; i < 8; i++) { ctx.save(); ctx.rotate(i * Math.PI / 4); ctx.fillRect(-1.55, -10.2, 3.1, 3.6); ctx.restore(); }
  ctx.beginPath(); ctx.arc(0, 0, 8, 0, 6.283); ctx.arc(0, 0, 4.1, 0, 6.283, true); ctx.fill();
  ctx.strokeStyle = col; ctx.lineWidth = 1.4; ctx.lineCap = 'butt';
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 4.1, Math.sin(a) * 4.1); ctx.lineTo(Math.cos(a) * 7.9, Math.sin(a) * 7.9); ctx.stroke(); }
  ctx.restore();
}
const factionLogo = (fac, x, y, r, col) => (fac === 'lib' ? rebelLogo : empireLogo)(x, y, r, col);

const CONTROLS = () => [
  [SETTINGS.invertPitch ? '↓ / ↑' : '↑ / ↓', 'SUBIR / BAJAR (RIZOS)'], ['← / →', 'GIRAR, SIN TONEL'],
  ['A / D', 'GIRA SOBRE EL EJE, SIN VIRAR'], ['Q / E', 'TONEL DE ESQUIVA SUAVE'],
  ['W / S', 'ACELERAR / FRENAR (MANTIENE)'], ['ESPACIO', 'LÁSER'],
  ['M / F', 'TORPEDO'], ['MAYÚS', 'TURBO'],
  ['R TAB Y', 'BLANCO: MORRO · SIG. · ATACA'], ['1 2 3', 'ESCUADRA: ATACAR · CUBRIR · LIBRE'],
  ['Z · N', 'VISIÓN · SONIDO'], ['P / ESC', 'PAUSA'],
  ['RATÓN', 'APUNTA Y LA NAVE LE SIGUE · CLIC LÁSER/TORPEDO'], ['C / V', 'VISTA OBJETIVO / FRONTAL'],
];
function controlsBox(y) {
  box(30, y, UW - 60, 92);
  CONTROLS().forEach(([k, d], i) => { const x = 36 + (i % 2) * 212, yy = y + 5 + (i >> 1) * 12; text(k, x, yy, '#ffd23a'); text(d, x + 46, yy, '#a8b4c8', 1, 'left', '#000', 160); });
}

export class Menus {
  constructor(game) {
    this.game = game;
  }

  begin(context) {
    ctx = context;
    const { s, ox, oy } = uiTransform();
    ctx.save(); ctx.translate(ox, oy); ctx.scale(s, s);
  }
  end() { ctx.restore(); }

  // --- main menu ---
  menuGo(i) {
    G.menuSel = i; SFX.ok();
    if (i === 4) { this.openOptions('menu'); return; }
    G.modeI = i; G.state = 'hangar'; G.hgRow = 0; savePrefs();
  }
  keyMenu(k) {
    if (k === 'arrowup' || k === 'w') { G.menuSel = (G.menuSel + 4) % 5; SFX.sw(); }
    else if (k === 'arrowdown' || k === 's') { G.menuSel = (G.menuSel + 1) % 5; SFX.sw(); }
    else if (k === 'enter' || k === ' ') this.menuGo(G.menuSel);
    else if ('12345'.includes(k) && k.length === 1) this.menuGo(+k - 1);
  }
  drawMenu() {
    shade(0.2);
    text('FREE-XWING', UW / 2, 18, '#000', 6, 'center', null);
    text('FREE-XWING', UW / 2 - 1, 16, '#ffd23a', 6, 'center', '#a05a10');
    // the two sides, each with its crest
    rebelLogo(58, 68, 9, FAC.lib.col); text('ALIANZA / REBELDES', 70, 62, FAC.lib.ui, 0.85);
    empireLogo(UW - 58, 68, 9, FAC.dom.col); text('IMPERIO / NUEVO ORDEN', UW - 70, 62, FAC.dom.ui, 0.85, 'right');
    text('VS', UW / 2, 62, '#9fb0d0', 1.2, 'center');
    for (let i = 0; i < 5; i++) {
      const y = 82 + i * 17, sel = i === G.menuSel, m = i < 4 ? MODES[i] : { name: 'OPCIONES', desc: 'SONIDO, MÚSICA, CAMPO DE VISIÓN, CRT Y CONTROLES' };
      box(UW / 2 - 110, y - 3, 220, 15, sel ? SEL : 'rgba(2,6,18,0.7)', sel ? '#ffd23a' : LINE);
      text('[' + (i + 1) + '] ' + m.name, UW / 2 - 102, y + 1, sel ? '#ffd23a' : '#c8d0e0', 1.1);
      if (sel) text(m.desc, UW / 2, 166, '#e8ecff', 1, 'center', '#000', UW - 20);
    }
    controlsBox(176);
  }

  // --- hangar ---
  rows() {
    const r = ['fac', 'ship'];
    if (G.modeI === 0) r.push('foes');
    if (G.modeI === 1) r.push('rival');
    if (G.modeI === 3) r.push('mission');
    r.push('scene', 'diff', 'go');
    return r;
  }
  hgChange(row, d) {
    if (row === 'fac') G.fac = G.fac === 'lib' ? 'dom' : 'lib';
    else if (row === 'ship') G.shipI = (G.shipI + d + 4) % 4;
    else if (row === 'rival') G.rivalI = (G.rivalI + d + 4) % 4;
    else if (row === 'foes') G.trainN = clamp((G.trainN || 1) + d, 1, 3);
    else if (row === 'mission') G.missionI = (G.missionI + d + MISSIONS.length) % MISSIONS.length;
    else if (row === 'diff') G.diffI = clamp(G.diffI + d, 0, 2);
    else if (row === 'scene') G.sceneI = (G.sceneI + d + SCENES.length) % SCENES.length;
    else return;
    SFX.sw(); savePrefs();
  }
  keyHangar(k) {
    const rows = this.rows();
    G.hgRow = clamp(G.hgRow, 0, rows.length - 1);
    if (k === 'escape') { G.state = 'menu'; SFX.sw(); }
    else if (k === 'arrowup' || k === 'w') { G.hgRow = (G.hgRow + rows.length - 1) % rows.length; SFX.sw(); }
    else if (k === 'arrowdown' || k === 's') { G.hgRow = (G.hgRow + 1) % rows.length; SFX.sw(); }
    else if (k === 'arrowleft' || k === 'a') this.hgChange(rows[G.hgRow], -1);
    else if (k === 'arrowright' || k === 'd') this.hgChange(rows[G.hgRow], 1);
    else if (k === 'enter' || k === ' ') { SFX.ok(); this.game.start(); }
  }
  /** Where the turning 3D fighter goes, in CSS pixels: [x, y, w, h]. */
  previewRect() {
    const { s, ox, oy } = uiTransform();
    return [ox + 244 * s, oy + 26 * s, 96 * s, 90 * s];
  }
  drawHangar() {
    const rows = this.rows(), F = FAC[G.fac], ship = SHIPS[myShipId()];
    shade(0.35, [244, 26, 96, 90]);
    text('HANGAR · ' + MODES[G.modeI].name, UW / 2, 6, '#ffd23a', 2, 'center');
    const names = {
      fac: ['BANDO', F.long],
      ship: ['NAVE', ship.name + ' · ' + ship.role],
      rival: ['RIVAL', SHIPS[rivalShipId()].name],
      foes: ['ENEMIGOS', (G.trainN || 1) + ((G.trainN || 1) > 1 ? ' CAZAS ' : ' CAZA ') + FAC[G.fac === 'lib' ? 'dom' : 'lib'].of],
      mission: ['MISIÓN', (G.missionI + 1) + '. ' + MISSIONS[G.missionI].name + (DONE[G.fac + ':' + MISSIONS[G.missionI].id] ? ' *' : '')],
      scene: ['ESCENARIO', SCENES[G.sceneI].name],
      diff: ['DIFICULTAD', DIFFS[G.diffI].name],
      go: ['', '» DESPEGAR «'],
    };
    rows.forEach((r, i) => {
      const y = 32 + i * 20, sel = i === G.hgRow, [lab, val] = names[r];
      box(8, y - 4, 224, 17, sel ? SEL : 'rgba(2,6,18,0.75)', sel ? '#ffd23a' : LINE);
      if (r === 'go') { text(val, 120, y + 1, sel ? '#7dff3a' : '#c8d0e0', 1.1, 'center'); return; }
      text(lab, 14, y + 1, '#8a9ab0');
      if (r === 'fac') factionLogo(G.fac, 56, y + 8, 5.4, F.col);
      text('<', 74, y + 1, sel ? '#ffd23a' : '#4a5a70');
      text(val, 152, y + 1, sel ? '#ffffff' : '#c8d0e0', 1, 'center', '#000', 136); text('>', 222, y + 1, sel ? '#ffd23a' : '#4a5a70');
    });
    // fighter card: the 3D model turns in the square on the left (drawn by the game)
    box(242, 24, 230, 150, 'rgba(2,6,18,0)');
    ctx.fillStyle = 'rgba(2,6,18,0.6)'; ctx.fillRect(341, 25, 130, 148); ctx.fillRect(243, 117, 98, 56);
    text(ship.name, 346, 30, F.ui, 2);
    text(ship.role, 346, 46, '#8a9ab0');
    const stats = [['VELOCIDAD', ship.spd / 320], ['MANIOBRA', ship.turn / 5], ['CASCO', ship.hull / 180], ['ESCUDO', ship.shield / 140], ['FUEGO', ship.gun.dmg * ship.link / ship.gun.cd / 26]];
    stats.forEach(([n, f], i) => { text(n, 346, 58 + i * 9, '#8a9ab0'); bar(392, 59 + i * 9, 74, 4, f, f > 0 ? '#ffd23a' : '#3a3a3a'); });
    const td = TORP[ship.torp];
    text('SECUNDARIA: ' + ship.nt + ' ' + td.short + ' (SE RECARGAN)', 250, 121, td.col, 1, 'left', '#000', 216);
    text(ship.desc, 250, 132, '#c8d0e0', 1, 'left', '#000', 216);
    if (ship.turret) text('ARTILLERO DE COLA AUTOMÁTICO', 250, 143, '#7fd0ff');
    text(ship.link + ' DE ' + ship.guns.length + ' CAÑONES POR DISPARO · ' + (ship.shield ? 'CON ESCUDOS' : 'SIN ESCUDOS'), 250, 154, '#8a9ab0', 1, 'left', '#000', 216);
    // mode information
    box(8, 180, UW - 16, 82);
    let y = 186;
    if (G.modeI === 3) {
      const m = MISSIONS[G.missionI]; text('MISIÓN ' + (G.missionI + 1) + ': ' + m.name, 16, y, '#ffd23a'); y += 11;
      m.brief(G.fac).forEach((l) => { text(l, 16, y, '#e8ecff', 1, 'left', '#000', UW - 32); y += 9; });
      const best = DONE[G.fac + ':' + m.id]; if (best) text('COMPLETADA EN ' + fmt(best), 16, y + 2, '#7dff3a');
    } else if (G.modeI === 1) {
      const r = SHIPS[rivalShipId()]; text('RIVAL: ' + r.name + ' · ' + r.role, 16, y, FAC[r.fac].ui); y += 11; text(r.desc, 16, y, '#c8d0e0', 1, 'left', '#000', UW - 32); y += 9;
      text('EL AS ENEMIGO TIENE UN 15% MÁS DE CASCO. EN DIFÍCIL APUNTA COMO UN AS.', 16, y, '#8a9ab0', 1, 'left', '#000', UW - 32);
    } else {
      text(MODES[G.modeI].desc, 16, y, '#e8ecff', 1, 'left', '#000', UW - 32); y += 11;
      if (G.modeI === 0) text('DIANAS FIJAS Y MÓVILES, CIRCUITO DE 10 ANILLOS CON RÉCORD Y TORPEDOS INFINITOS.', 16, y, '#8a9ab0', 1, 'left', '#000', UW - 32);
      else text('TU ESCUADRA LLEVA LAS OTRAS NAVES DE TU BANDO; EL ENEMIGO, LAS CUATRO DEL SUYO.', 16, y, '#8a9ab0', 1, 'left', '#000', UW - 32);
    }
    const sc = SCENES[G.sceneI];
    text('ESCENARIO: ' + sc.name, 16, 234, '#7fd0ff'); text(sc.desc, 16, 243, '#8a9ab0', 1, 'left', '#000', UW - 32);
    text('FLECHAS: ELEGIR Y CAMBIAR · ENTER: DESPEGAR · ESC: MENÚ', UW / 2, 254, '#5a6a80', 1, 'center');
  }

  // --- pause ---
  keyPause(k) {
    const n = Menus.PAUSE.length;
    if (k === 'escape' || k === 'p') { G.state = 'play'; return; }
    if (k === 'arrowup' || k === 'w') { G.pauseSel = (G.pauseSel + n - 1) % n; SFX.sw(); }
    else if (k === 'arrowdown' || k === 's') { G.pauseSel = (G.pauseSel + 1) % n; SFX.sw(); }
    else if (k === 'enter' || k === ' ') {
      const i = G.pauseSel; SFX.ok();
      if (i === 0) G.state = 'play';
      else if (i === 1) this.game.start();
      else if (i === 2) this.openOptions('pause');
      else { engineOff(); G.state = i === 3 ? 'hangar' : 'menu'; this.game.backdrop(); }
    }
  }
  drawPause() {
    shade(0.6);
    text('PAUSA', UW / 2, 12, '#ffd23a', 3, 'center');
    Menus.PAUSE.forEach((n, i) => {
      const y = 42 + i * 17, sel = i === G.pauseSel;
      box(UW / 2 - 70, y - 4, 140, 15, sel ? 'rgba(60,40,10,0.9)' : 'rgba(2,6,18,0.85)', sel ? '#ffd23a' : LINE);
      text(n, UW / 2, y, sel ? '#ffd23a' : '#c8d0e0', 1.1, 'center');
    });
    controlsBox(132);
    text('VOLUMEN ' + SETTINGS.volume + ' · MÚSICA ' + SETTINGS.music + ' · VISIÓN ' + Math.round(CK.fovs[SETTINGS.fovI] * 57.3) + ' GRADOS · SONIDO ' + (AU.on ? 'SÍ' : 'NO'), UW / 2, 218, '#8a9ab0', 1, 'center');
  }

  // --- options ---
  openOptions(from) { G.optFrom = from; G.optSel = 0; G.state = 'options'; }
  closeOptions() { SETTINGS.save(); G.state = G.optFrom === 'pause' ? 'pause' : 'menu'; SFX.sw(); }
  optRows() {
    const s = SETTINGS, yes = (v) => (v ? 'SÍ' : 'NO');
    return [
      ['volume', 'VOLUMEN', s.volume], ['music', 'MÚSICA', s.music], ['engine', 'MOTORES', s.engine],
      ['sound', 'SONIDO', AU.on ? 'SÍ' : 'NO (N)'], ['invertPitch', 'MORRO ARRIBA CON', s.climbKey.toUpperCase()], ['keySens', 'SENSIBILIDAD TECLADO', s.keySens],
      ['autoLevel', 'ESTABILIZAR AL SOLTAR', yes(s.autoLevel)],
      ['mouse', 'PILOTAR CON RATÓN', yes(s.mouse)], ['mouseStick', 'MODO DEL RATÓN', s.mouseStick ? 'PALANCA' : 'MIRA'], ['mouseSens', 'SENSIBILIDAD RATÓN', s.mouseSens],
      ['mouseInvert', 'RATÓN ARRIBA', s.mouseInvert ? 'BAJA EL MORRO' : 'SUBE EL MORRO'],
      ['fovI', 'CAMPO DE VISIÓN', Math.round(CK.fovs[s.fovI] * 57.3) + ' GRADOS'], ['crt', 'EFECTO CRT', yes(s.crt)],
      ['instruments', 'MAPA DEL PANEL', yes(s.instruments)], ['fullscreen', 'PANTALLA COMPLETA', yes(s.fullscreen)],
      ['back', '', '» VOLVER «'],
    ];
  }
  optChange(name, d) {
    const s = SETTINGS;
    if (name === 'volume' || name === 'music' || name === 'engine') s[name] = clamp(s[name] + 10 * d, 0, 100);
    else if (name === 'mouseSens' || name === 'keySens') s[name] = clamp(s[name] + 10 * d, 10, 100);
    else if (name === 'sound') toggleMute();
    else if (name === 'fovI') s.fovI = clamp(s.fovI + d, 0, CK.fovs.length - 1);
    else if (name === 'back') return;
    else s[name] = !s[name];
    s.save();
    this.game.applySettings(name);
    applyVolume();
    SFX.sw();
  }
  keyOptions(k) {
    const rows = this.optRows(), n = rows.length, name = rows[G.optSel][0];
    if (k === 'escape' || k === 'p') this.closeOptions();
    else if (k === 'arrowup' || k === 'w') { G.optSel = (G.optSel + n - 1) % n; SFX.sw(); }
    else if (k === 'arrowdown' || k === 's') { G.optSel = (G.optSel + 1) % n; SFX.sw(); }
    else if (k === 'arrowleft' || k === 'a') this.optChange(name, -1);
    else if (k === 'arrowright' || k === 'd') this.optChange(name, 1);
    else if (k === 'enter' || k === ' ') { if (name === 'back') this.closeOptions(); else this.optChange(name, 1); }
  }
  drawOptions() {
    shade(G.optFrom === 'pause' ? 0.7 : 0.4);
    text('OPCIONES', UW / 2, 8, '#ffd23a', 3, 'center');
    this.optRows().forEach(([name, lab, v], i) => {
      const y = 31 + i * 14, sel = i === G.optSel, bx = UW / 2 - 150, bw = 300;
      box(bx, y - 3.5, bw, 13, sel ? SEL : 'rgba(2,6,18,0.8)', sel ? '#ffd23a' : LINE);
      if (name === 'back') { text(v, UW / 2, y + 1, sel ? '#7dff3a' : '#c8d0e0', 1.1, 'center'); return; }
      text(lab, bx + 8, y + 1, '#8a9ab0');
      text('<', UW / 2 - 14, y + 1, sel ? '#ffd23a' : '#4a5a70'); text('>', bx + bw - 10, y + 1, sel ? '#ffd23a' : '#4a5a70');
      if (typeof v === 'number') {
        for (let k = 0; k < 10; k++) { ctx.fillStyle = k < v / 10 ? (name === 'music' ? '#7fd0ff' : name === 'engine' ? '#7dff3a' : name === 'mouseSens' || name === 'keySens' ? '#ffd23a' : '#ffb040') : '#1a2436'; ctx.fillRect(UW / 2 - 4 + k * 10, y + 1, 8, 5); }
        text(String(v), bx + bw - 22, y + 1, '#ffffff', 1, 'right');
      } else text(v, UW / 2 + 54, y + 1, sel ? '#ffffff' : '#c8d0e0', 1, 'center');
    });
    text('FLECHAS: ELEGIR Y CAMBIAR · ESC: VOLVER', UW / 2, 254, '#5a6a80', 1, 'center');
  }

  // --- result ---
  keyResult(k) {
    if (k === 'enter') { G.state = 'hangar'; SFX.ok(); this.game.backdrop(); }
    else if (k === 'r') this.game.start();
    else if (k === 'escape') { G.state = 'menu'; this.game.backdrop(); }
  }
  drawResult() {
    const r = G.result;
    shade(0.65);
    text(r.win ? 'VICTORIA' : 'DERROTA', UW / 2, 50, r.win ? '#7dff3a' : '#ff4a3a', 5, 'center');
    text(r.why, UW / 2, 92, '#e8ecff', 1.1, 'center');
    const t = Math.round(r.time);
    text('TIEMPO ' + Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0') + ' · DERRIBOS ' + r.kills + (G.capKills ? ' · NAVES CAPITALES ' + G.capKills : ''), UW / 2, 108, '#ffd23a', 1.1, 'center');
    [['ENTER', 'HANGAR'], ['R', 'REPETIR'], ['ESC', 'MENÚ']].forEach(([k, n], i) => {
      const x = UW / 2 - 150 + i * 105, y = 140;
      box(x, y, 90, 18, 'rgba(2,6,18,0.85)', LINE); text(k + ' ' + n, x + 45, y + 5, '#c8d0e0', 1, 'center');
    });
  }
}
Menus.PAUSE = ['CONTINUAR', 'REINICIAR', 'OPCIONES', 'HANGAR', 'MENÚ'];

export { startGame };
