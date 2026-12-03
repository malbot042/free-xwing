// Factions, fighters, weapons, capital ships, modes, missions, difficulty and scenes.
// The rules and numbers are xwing's; the fighters, factions and places are its originals too.

export const FAC = {
  lib: { name: 'ALIANZA', long: 'ALIANZA / REBELDES', alias: 'REBELDES', col: '#ff6a3a', ui: '#ffb070', laser: '#ff3a2a', core: '#ffd6c8', gl: 'r', wing: 'AZUL', logo: 'rebel',
    the: 'LA ALIANZA', of: 'DE LA ALIANZA', hull: [206, 208, 210], trim: [214, 104, 52], dark: [72, 74, 80], glow: [255, 150, 90], canopy: [40, 60, 90] },
  dom: { name: 'IMPERIO', long: 'IMPERIO / NUEVO ORDEN', alias: 'NUEVO ORDEN', col: '#8ab4ff', ui: '#9fd0ff', laser: '#3aff4a', core: '#d6ffd8', gl: 'g', wing: 'SOMBRA', logo: 'empire',
    the: 'EL IMPERIO', of: 'DEL IMPERIO', hull: [92, 100, 116], trim: [200, 44, 56], dark: [36, 38, 46], glow: [110, 170, 255], canopy: [110, 30, 34] },
};
export const otherFac = (f) => (f === 'lib' ? 'dom' : 'lib');

// secondary weapons
export const TORP = {
  proton: { name: 'TORPEDO DE FOTONES', short: 'TORPEDOS', rech: 4, dmg: 140, vs: 38, spd: 430, acc: 900, turn: 2.4, life: 4.5, blast: 34, cd: 0.9, col: '#7fd0ff', gl: 'b' },
  conc: { name: 'MISIL DE CONMOCIÓN', short: 'MISILES', rech: 2.5, dmg: 65, vs: 42, spd: 600, acc: 1400, turn: 3.6, life: 3.2, blast: 20, cd: 0.55, col: '#ffd27a', gl: 'o' },
  bomb: { name: 'BOMBA DE FOTONES', short: 'BOMBAS', rech: 5, dmg: 200, vs: 32, spd: 300, acc: 500, turn: 1.2, life: 5, blast: 60, cd: 1.2, col: '#ff8ae0', gl: 'p' },
};

// fighters: the nose points to +x; guns = cannon muzzles in local coordinates (metres, matching the
// 3D models in models.js and the panel schematics in cockpit.js); link = cannons per shot
export const SHIPS = {
  lanza: {
    id: 'lanza', name: 'X-WING', fac: 'lib', role: 'CAZA POLIVALENTE', hull: 100, shield: 50, spd: 235, acc: 360, turn: 3.7, r: 10,
    guns: [[7, -10.1], [7, 10.1], [7, -9.7], [7, 9.7]], link: 2, gun: { dmg: 9, cd: 0.13, cost: 3.2, spd: 780, life: 0.85 }, torp: 'proton', nt: 6,
    desc: 'EQUILIBRADO: 4 CAÑONES LÁSER, ESCUDOS Y TORPEDOS DE FOTONES',
  },
  vencejo: {
    id: 'vencejo', name: 'A-WING', fac: 'lib', role: 'INTERCEPTOR', hull: 75, shield: 35, spd: 305, acc: 480, turn: 4.6, r: 8,
    guns: [[5.5, -5.4], [5.5, 5.4]], link: 2, gun: { dmg: 7, cd: 0.1, cost: 2.4, spd: 820, life: 0.8 }, torp: 'conc', nt: 12,
    desc: 'EL MÁS RÁPIDO DE LA ALIANZA: FRÁGIL PERO LETAL',
  },
  albatros: {
    id: 'albatros', name: 'Y-WING', fac: 'lib', role: 'CAZABOMBARDERO', hull: 150, shield: 55, spd: 180, acc: 250, turn: 2.9, r: 11,
    guns: [[11.5, -0.45], [11.5, 0.45]], link: 2, gun: { dmg: 9, cd: 0.19, cost: 3, spd: 740, life: 0.85 }, torp: 'proton', nt: 10, turret: true,
    desc: 'LENTO Y DURO. SU ARTILLERO DE COLA DISPARA SOLO A LOS CAZAS CERCANOS',
  },
  martillo: {
    id: 'martillo', name: 'B-WING', fac: 'lib', role: 'CAZA DE ASALTO', hull: 170, shield: 80, spd: 190, acc: 260, turn: 2.6, r: 13,
    guns: [[8.5, -13], [8.5, 13], [8, 0]], link: 3, gun: { dmg: 11, cd: 0.2, cost: 4.4, spd: 760, life: 0.9 }, torp: 'proton', nt: 12,
    desc: 'BLINDADO Y CON MUCHA POTENCIA DE FUEGO CONTRA NAVES CAPITALES',
  },
  espina: {
    id: 'espina', name: 'TIE/LN', fac: 'dom', role: 'CAZA DE LÍNEA', hull: 110, shield: 0, spd: 270, acc: 440, turn: 4.3, r: 9,
    guns: [[3.3, -0.8], [3.3, 0.8]], link: 2, gun: { dmg: 8, cd: 0.11, cost: 2.4, spd: 800, life: 0.82 }, torp: 'conc', nt: 4,
    desc: 'ÁGIL Y BARATO. SIN ESCUDOS: MEJOR NO DEJARSE ALCANZAR',
  },
  aguijon: {
    id: 'aguijon', name: 'TIE INTERCEPTOR', fac: 'dom', role: 'INTERCEPTOR', hull: 115, shield: 0, spd: 315, acc: 520, turn: 4.8, r: 9,
    guns: [[8, -6.1], [8, 6.1], [8, -5.9], [8, 5.9]], link: 2, gun: { dmg: 8, cd: 0.1, cost: 2.6, spd: 820, life: 0.8 }, torp: 'conc', nt: 6,
    desc: 'CUATRO CAÑONES Y LA MAYOR VELOCIDAD DEL IMPERIO',
  },
  mazo: {
    id: 'mazo', name: 'TIE BOMBER', fac: 'dom', role: 'BOMBARDERO', hull: 210, shield: 0, spd: 185, acc: 260, turn: 2.7, r: 12,
    guns: [[3.9, -3.0], [3.9, -1.6]], link: 2, gun: { dmg: 9, cd: 0.2, cost: 3, spd: 740, life: 0.85 }, torp: 'bomb', nt: 8,
    desc: 'BOMBAS DE FOTONES DEVASTADORAS CONTRA NAVES GRANDES',
  },
  cuchilla: {
    id: 'cuchilla', name: 'TIE ADVANCED', fac: 'dom', role: 'CAZA DE ÉLITE', hull: 130, shield: 50, spd: 280, acc: 450, turn: 4.4, r: 10,
    guns: [[6.5, -1.3], [6.5, 1.3]], link: 2, gun: { dmg: 11, cd: 0.11, cost: 3, spd: 820, life: 0.85 }, torp: 'conc', nt: 8,
    desc: 'PROTOTIPO CON ESCUDOS: EL CAZA DE LOS ASES',
  },
  // training drones
  drone: { id: 'drone', name: 'DIANA', fac: 'none', role: 'DRON', hull: 30, shield: 0, spd: 120, acc: 200, turn: 2.5, r: 9, guns: [[6, 0]], link: 1, gun: { dmg: 3, cd: 0.6, cost: 0, spd: 600, life: 0.9 }, torp: null, nt: 0 },
};
// balance (as in xwing): the Empire flies without shields but turns better and is tougher;
// laser damage and rate of fire are scaled so a fighter survives a few seconds of fire
for (const k in SHIPS) if (SHIPS[k].fac === 'dom') { SHIPS[k].turn = +(SHIPS[k].turn * 1.2).toFixed(2); SHIPS[k].hull = Math.round(SHIPS[k].hull * 1.32); }
for (const k in SHIPS) { const g = SHIPS[k].gun; g.dmg = +(g.dmg * 0.19 * (SHIPS[k].fac === 'dom' ? 1.4 : 1)).toFixed(2); g.cd = +(g.cd * 1.25).toFixed(3); }
export const ROSTER = { lib: ['lanza', 'vencejo', 'albatros', 'martillo'], dom: ['espina', 'aguijon', 'mazo', 'cuchilla'] };
export const FIGHTERS = { lib: ['lanza', 'lanza', 'vencejo', 'lanza', 'vencejo'], dom: ['espina', 'espina', 'aguijon', 'espina', 'aguijon', 'cuchilla'] };
export const BOMBERS = { lib: ['albatros', 'martillo', 'albatros'], dom: ['mazo'] };

// capital ships: poly = hull outline in local coordinates (nose to +x); turrets and gens = points on the hull
const ring = (n, r, a0 = 0) => Array.from({ length: n }, (_, i) => [Math.cos(i / n * 6.283 + a0) * r, Math.sin(i / n * 6.283 + a0) * r]);
export const CAPS = {
  cruiser: {
    id: 'cruiser', name: 'DESTRUCTOR ESTELAR', fac: 'dom', hull: 5200, spd: 14,
    poly: [[380, 0], [-330, -235], [-380, -215], [-400, -120], [-400, 120], [-380, 215], [-330, 235]],
    turrets: [[220, -50], [220, 50], [80, -100], [80, 100], [-70, -150], [-70, 150], [-200, -180], [-200, 180], [-330, -60], [-330, 60], [40, 0], [-150, 0]],
    gens: [[-300, -45], [-300, 45]], hangar: [-60, 0], tw: 3,
  },
  frigate: {
    id: 'frigate', name: 'FRAGATA DE ESCOLTA', fac: 'lib', hull: 3400, spd: 16,
    poly: [[250, -36], [250, 36], [215, 52], [110, 52], [110, 11], [-110, 11], [-110, 42], [-250, 42], [-262, 0], [-250, -42], [-110, -42], [-110, -11], [110, -11], [110, -52], [215, -52]],
    turrets: [[225, -38], [225, 38], [140, -40], [140, 40], [-140, -30], [-140, 30], [-230, -28], [-230, 28]],
    gens: [[0, 0]], hangar: [-170, 0], tw: 2,
  },
  corvette: {
    id: 'corvette', name: 'CORBETA', fac: 'lib', hull: 1500, spd: 26,
    poly: [[165, 0], [140, -22], [40, -28], [-120, -28], [-160, -36], [-178, 0], [-160, 36], [-120, 28], [40, 28], [140, 22]],
    turrets: [[110, -14], [110, 14], [-40, -20], [-40, 20], [-140, 0]], gens: [], tw: 1,
  },
  trans: {
    id: 'trans', name: 'TRANSPORTE', fac: 'any', hull: 2000, spd: 55,
    poly: [[62, 0], [46, -22], [-54, -22], [-66, 0], [-54, 22], [46, 22]], turrets: [[-30, 0]], gens: [], tw: 1,
  },
  station: {
    id: 'station', name: 'ESTACIÓN', fac: 'any', hull: 14000, spd: 0,
    poly: ring(12, 210), turrets: ring(8, 175, 0.4), gens: [], hangar: [0, 0], tw: 2,
  },
};
// capital ship height under the deck
export const CAP_H = { cruiser: 70, frigate: 40, corvette: 30, trans: 22, station: 60 };

export const MODES = [
  { id: 'train', name: 'ENTRENAMIENTO', desc: '1 A 3 CAZAS ENEMIGOS, CIRCUITO DE ANILLOS Y VUELO LIBRE. SIN MUERTE' },
  { id: 'duel', name: 'DUELO 1 VS 1', desc: 'TU CAZA CONTRA UN AS ENEMIGO. GANA QUIEN SE LLEVE DOS RONDAS' },
  { id: 'squad', name: 'BATALLA 5 VS 5', desc: 'TU ESCUADRÓN CONTRA OTRO. SI CAES, PILOTAS A UN COMPAÑERO' },
  { id: 'mission', name: 'MISIONES', desc: 'PATRULLA, ESCOLTA, ASALTO, DEFENSA Y RECUPERACIÓN' },
];

// mission texts by the player's faction (the logic is in sim.js)
const foe = (f) => FAC[otherFac(f)];
export const MISSIONS = [
  { id: 'patrol', name: 'PATRULLA', brief: (f) => [`CAZAS ${foe(f).of} RONDAN EL SECTOR.`, 'ELIMINA TRES OLEADAS CON TU ESCUADRÓN.'] },
  { id: 'escort', name: 'ESCOLTA', brief: () => ['TRES TRANSPORTES VIAJAN AL PUNTO DE SALTO.', 'PROTÉGELOS: AL MENOS DOS DEBEN LLEGAR.'] },
  { id: 'assault', name: 'ASALTO', brief: (f) => (f === 'lib'
    ? ['UN DESTRUCTOR ESTELAR IMPERIAL BLOQUEA EL SISTEMA.', 'DESTRUYE SUS GENERADORES DE ESCUDO Y DESPUÉS EL CASCO.']
    : ['UNA FRAGATA REBELDE Y SU CORBETA HUYEN.', 'DESTRUYE EL GENERADOR DE LA FRAGATA Y AMBAS NAVES.']) },
  { id: 'defense', name: 'DEFENSA', brief: (f) => [`BOMBARDEROS ${foe(f).of} ATACAN NUESTRA ESTACIÓN.`, 'RESISTE 3 MINUTOS SIN QUE CAIGA.'] },
  { id: 'salvage', name: 'RECUPERACIÓN', brief: () => ['CINCO CONTENEDORES DE DATOS FLOTAN EN UN CAMPO', 'DE ASTEROIDES. RECÓGELOS Y VUELVE AL PUNTO DE SALTO.'] },
];

export const DIFFS = [
  { name: 'FÁCIL', aim: 0.16, react: 0.55, dmgIn: 0.55, dmgOut: 0.85, fire: 0.6, n: 0.75 },
  { name: 'NORMAL', aim: 0.08, react: 0.8, dmgIn: 1, dmgOut: 1, fire: 0.85, n: 1 },
  { name: 'DIFÍCIL', aim: 0.035, react: 1, dmgIn: 1.35, dmgOut: 1.15, fire: 1, n: 1.3 },
];

// scenes: sky 'space' (black with stars) or sky colours [zenith, middle, horizon]; ground under the
// combat layer (solid: you can hit it); bodies far away (bearing and elevation in radians from the
// start heading, angular radius in radians)
export const SCENES = [
  { id: 'deep', name: 'ESPACIO PROFUNDO', desc: 'NEBULOSAS, ESTRELLAS LEJANAS Y ASTEROIDES DISPERSOS.', sky: 'space', neb: 1, rocks: 1,
    sun: { a: 2.0, e: 0.3, col: '255,244,226' },
    bodies: [{ type: 'gas', a: 0.9, e: 0.18, r: 0.05, pal: ['#6a5a8a', '#8a7aa8', '#4a3a6a'] }, { type: 'gas', a: 3.6, e: -0.1, r: 0.08, pal: ['#5a7a9a', '#7a9ab8', '#3a5a7a'] }] },
  { id: 'yavin', name: 'YAVIN', desc: 'EN ÓRBITA DEL GIGANTE GASEOSO NARANJA, JUNTO A SU CUARTA LUNA, SELVÁTICA.', sky: 'space', neb: 0.4, rocks: 0.5,
    sun: { a: 2.4, e: 0.35, col: '255,236,200' },
    bodies: [{ type: 'gas', a: 0.5, e: -0.12, r: 0.62, pal: ['#c86a2a', '#e0a050', '#a0481e', '#f0c080'], ring: '#e8c890' }, { type: 'forest', a: 1.35, e: 0.22, r: 0.07 }] },
  { id: 'tatooine', name: 'TATOOINE', desc: 'SOBRE EL PLANETA DESÉRTICO, CON SUS DOS SOLES EN EL HORIZONTE.', sky: 'space', neb: 0.3, rocks: 0.6,
    sun: { a: -0.42, e: 0.14, col: '255,240,190' },
    bodies: [{ type: 'desert', a: 0.2, e: -0.75, r: 0.72 }, { type: 'moon', a: 1.9, e: 0.3, r: 0.05, col: '#a86a5a' }] },
  { id: 'hoth', name: 'SISTEMA HOTH', desc: 'JUNTO AL PLANETA HELADO, EN UN CAMPO DE ASTEROIDES MUY DENSO.', sky: 'space', neb: 0.5, rocks: 2.4,
    sun: { a: 5.2, e: 0.25, col: '220,235,255' },
    bodies: [{ type: 'ice', a: -0.55, e: -0.22, r: 0.42 }, { type: 'moon', a: 2.2, e: 0.12, r: 0.05 }] },
  { id: 'endor', name: 'ENDOR', desc: 'ANTE LA LUNA FORESTAL Y SU GIGANTE GASEOSO AZUL.', sky: 'space', neb: 0.4, rocks: 0.4,
    sun: { a: 4.4, e: 0.3, col: '255,245,225' },
    bodies: [{ type: 'gas', a: 2.7, e: 0.25, r: 0.3, pal: ['#6a88b0', '#90a8c8', '#5a7090', '#b0c4dc'] }, { type: 'forest', a: -0.45, e: -0.38, r: 0.48 }] },
  { id: 'deathstar', name: 'ESTRELLA DE LA MUERTE', desc: 'A RAS DE LA SUPERFICIE DE LA ESTACIÓN: PANELES, TORRES Y LA ZANJA (VUELA DENTRO).', sky: 'space', neb: 0.3, rocks: 0,
    ground: 'ds', solid: true, trench: true, floor: -220, sun: { a: 1.2, e: 0.4, col: '255,250,235' },
    bodies: [{ type: 'gas', a: 3.4, e: 0.3, r: 0.16, pal: ['#3a6aa0', '#5a8ac0', '#2a4a80', '#8ab0d8'] }] },
  { id: 'bespin', name: 'BESPIN (ATMÓSFERA)', desc: 'ENTRE LAS NUBES DEL GIGANTE GASEOSO, SOBRE UN MAR DE NUBES SIN FONDO.', sky: ['#7a3428', '#b85c40', '#d88a5c'], rocks: 0,
    ground: 'clouds', floor: -260, sun: { a: 0.8, e: 0.25, col: '255,240,210' }, bodies: [{ type: 'moon', a: 2.5, e: 0.45, r: 0.05 }] },
  { id: 'hothsur', name: 'HOTH (SUPERFICIE)', desc: 'A RAS DE LAS LLANURAS HELADAS, BAJO UN CIELO BLANCO Y CON NIEVE.', sky: ['#3a5a84', '#6a8cb0', '#9ab2cc'], rocks: 0,
    ground: 'snow', solid: true, floor: -200, sun: { a: 5.0, e: 0.18, col: '255,255,240' }, bodies: [] },
];
