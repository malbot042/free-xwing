// The five worlds: a desert planet, an ice world, a forest moon, the plated surface of an
// orbital fortress and an asteroid belt in deep space. Each decides the terrain height, how
// each ground tile looks, the scenery on it, where the base can go and where its ten targets stand.
import { C } from "./config.js";
import { Scenery, Target, isDefense } from "./objects.js";
import { TAU, fbm, hash01, mod, noise, shade, smoothstep } from "./util.js";

export const VOID = -1e5; // "ground height" where there is no ground (space)

const OLIVE = [92, 100, 62];
const SILVER = [205, 208, 212];

export class Scenario {
  constructor() {
    this.key = "";
    this.name = "";
    this.description = "";
    this.space = false; // no ground: the base is a carrier's flight deck
    this.tile = 40; // m per ground tile
    this.viewDistance = 7000; // m of terrain drawn before the fog closes in
    this.fogStart = 1800;
    this.startAltitude = 300;
    this.runwayLength = 1400;
    this.runwayWidth = 50;
    this.skyTop = [70, 130, 210];
    this.haze = [190, 210, 228];
    this.sun = { az: 200, el: 45, color: [255, 246, 228] };
    this.planets = []; // {az, el, size (degrees), color, ring}
    this.stars = false; // stars in the daytime sky too
    this.fixedLight = false; // ignores the time-of-day setting (space)
    this.weatherKind = "rain"; // what "tormenta" brings: rain, snow or sand
    this.water = [60, 115, 175];
    this.vehicleKind = "vehicle";
    this.vehicleColors = [OLIVE, [110, 104, 80], [84, 92, 70]];
    // Objective groups [kind, how many targets, where], in order of priority
    this.groups = [];
    this.defenses = [["aaa", "guard"], ["sam", "guard"], ["aaa", "guard"], ["aaa", "guard"], ["sam", "guard"],
      ["aaa", "guard"]];
  }

  height() {
    return 0;
  }

  style() {
    return ["ground", [128, 128, 128]];
  }

  decorate() {
    return [];
  }

  runwayOk() {
    return true;
  }

  /** Whether a target group can stand here. `where` is the group's placement hint. */
  spotOk(world, x, z) {
    return world.kindAt(x, z) !== "water" && world.slope(x, z) < 0.25;
  }

  /** Height of a target's base. On the ground it is the terrain; in space, a floating platform. */
  baseY(world, rng, x, z) {
    return world.height(x, z);
  }

  // --- Targets ---

  /** A mission's targets around the base: more air defences each mission, ten objectives in all. */
  placeTargets(world, rng, mission = 1) {
    const level = world.level;
    const defenseCount = Math.min(level.defenses + mission, level.max_defenses, this.defenses.length);
    let room = C.TARGETS - defenseCount;
    const plan = [];
    for (const [kind, n, where] of this.groups) {
      const count = Math.min(n, room);
      if (count > 0) {
        plan.push([kind, count, where]);
        room -= count;
      }
    }
    for (const [kind, where] of this.defenses.slice(0, defenseCount)) plan.push([kind, 1, where]);
    const targets = [], taken = [];
    for (const [kind, count, where] of plan) {
      const spot = this.findSpot(world, rng, kind, where, taken);
      if (spot === null) continue;
      taken.push(spot);
      const y0 = this.baseY(world, rng, spot[0], spot[1]);
      const ground = this.space ? () => y0 : (x, z) => world.height(x, z);
      targets.push(...this.build(kind, count, rng, spot[0], spot[1], ground));
    }
    return targets;
  }

  /** A free spot for a group. "guard" groups (air defences) go near one already placed. */
  findSpot(world, rng, kind, where, taken) {
    const rw = world.runway;
    const clear = isDefense(kind) ? C.DEFENSE_MIN_RUNWAY : 0;
    const [near, far] = C.TARGET_DISTANCE;
    for (let attempt = 0; attempt < 1200; attempt++) {
      if (where === "guard" && taken.length && attempt < 800) {
        const [gx, gz] = rng.choice(taken);
        const angle = rng.uniform(0, TAU), dist = rng.uniform(150, 350);
        const x = gx + Math.sin(angle) * dist, z = gz + Math.cos(angle) * dist;
        if (rw.distance(x, z) >= clear && this.spotOk(world, x, z, where)
          && taken.every(([tx, tz]) => Math.hypot(x - tx, z - tz) > 100)) {
          return [x, z];
        }
        continue;
      }
      const angle = rng.uniform(0, TAU);
      const dist = rng.uniform(Math.max(near, clear), Math.max(far, clear + 1500));
      const x = rw.x + Math.sin(angle) * dist, z = rw.z + Math.cos(angle) * dist;
      if (rw.distance(x, z) >= clear && taken.every(([tx, tz]) => Math.hypot(x - tx, z - tz) > 600)
        && this.spotOk(world, x, z, where)) {
        return [x, z];
      }
    }
    return null;
  }

  build(kind, count, rng, x, z, ground) {
    const fl = this.space;
    const T = (k, px, pz, r, h, color, alongX = true) => new Target(k, px, ground(px, pz), pz, r, h, color, alongX, fl);
    const out = [];
    if (kind === "convoy") {
      const alongX = rng.random() < 0.5;
      const big = this.vehicleKind === "crawler";
      const gap = big ? 24 : 14;
      for (let k = 0; k < count; k++) {
        const px = x + (alongX ? gap * k : 0), pz = z + (alongX ? 0 : gap * k);
        out.push(T(this.vehicleKind, px, pz, big ? 7 : 4, big ? 6 : 3.2, rng.choice(this.vehicleColors), alongX));
      }
    } else if (kind === "containers") {
      const alongX = rng.random() < 0.5;
      for (let k = 0; k < count; k++) {
        const px = x + (alongX ? 24 * k : 0), pz = z + (alongX ? 0 : 24 * k);
        out.push(T("container", px, pz, 6, 7, rng.choice([[170, 90, 60], [70, 110, 150], [150, 150, 140]]), alongX));
      }
    } else if (kind === "depot") {
      for (let k = 0; k < count; k++) out.push(T("depot", x + (k % 2) * 16, z + Math.floor(k / 2) * 16, 5, 6, OLIVE));
    } else if (kind === "vents") {
      for (let k = 0; k < count; k++) out.push(T("vent", x, z + k * 45, 8, 4, [96, 100, 110]));
    } else if (kind === "bunkers") {
      for (let k = 0; k < count; k++) out.push(T("bunker", x + k * 34, z + (k % 2) * 12, 8, 5, [120, 122, 110]));
    } else if (kind === "modules") {
      for (let k = 0; k < count; k++) {
        const a = (k / count) * TAU;
        out.push(T("module", x + Math.cos(a) * 26, z + Math.sin(a) * 26, 10, 16, [180, 176, 160]));
      }
    } else if (kind === "tower" || kind === "derrick") {
      for (let k = 0; k < count; k++) {
        const ox = rng.uniform(-60, 60), oz = rng.uniform(-60, 60);
        const px = x + (k > 0 ? ox : 0), pz = z + (k > 0 ? oz : 0);
        const height = kind === "tower" ? rng.uniform(45, 60) : rng.uniform(26, 34);
        out.push(T(kind, px, pz, 4.0, height, kind === "tower" ? [70, 62, 55] : [78, 64, 52]));
      }
    } else if (kind === "radar") {
      out.push(T("radar", x, z, 6, 14, [200, 200, 195]));
    } else if (kind === "generator") {
      out.push(T("generator", x, z, 14, 16, [180, 190, 205]));
    } else if (kind === "aaa") {
      out.push(T("aaa", x, z, 3.5, 3.0, [96, 98, 78]));
    } else if (kind === "sam") {
      out.push(T("sam", x, z, 4.0, 3.2, rng.choice(this.vehicleColors), rng.random() < 0.5));
    } else if (kind === "refinery") {
      for (let k = 0; k < 3; k++) out.push(T("storage", x - 26 + k * 26, z - 30, rng.uniform(9, 11), rng.uniform(10, 14), SILVER));
      out.push(T("column", x, z + 20, 2.6, rng.uniform(34, 44), [180, 182, 176]));
      out.push(T("flare", x + 40, z + 30, 1.4, 42, [150, 150, 150]));
      return out.slice(0, count);
    } else {
      throw new Error(kind);
    }
    return out;
  }

  // --- Scenery helpers ---

  spot(i, j, rng, margin = 4) {
    const t = this.tile;
    return [i * t + rng.uniform(margin, t - margin), j * t + rng.uniform(margin, t - margin)];
  }

  tree(rng, [x, z], ground, colors, pineChance = 0.4, scale = 1) {
    const pine = rng.random() < pineChance;
    const h = (pine ? rng.uniform(12, 20) : rng.uniform(8, 14)) * scale;
    const r = (pine ? rng.uniform(3, 4.5) : rng.uniform(3.5, 6)) * scale;
    return new Scenery(pine ? "pine" : "tree", x, ground(x, z), z, r, h, rng.choice(colors), "cyl");
  }

  rock(rng, [x, z], ground, colors, size = 1) {
    const r = rng.uniform(2, 6) * size;
    return new Scenery("rock", x, ground(x, z) - r * 0.2, z, r, r * rng.uniform(0.8, 1.6), rng.choice(colors), "cyl",
      rng.uniform(0, TAU));
  }

  cloud(rng, x, z, base) {
    const y = rng.uniform(base, base + 250);
    return new Scenery("cloud", x, y, z, rng.uniform(40, 90), rng.uniform(15, 30), [248, 250, 255], null, rng.uniform(0, TAU));
  }
}

// --- 1. Desert planet ---

class Vharis extends Scenario {
  constructor() {
    super();
    this.key = "vharis";
    this.name = "Vharis";
    this.description = "Planeta desértico con mesetas. Una refinería y torres de extracción.";
    this.groups = [["refinery", 5, null], ["derrick", 2, null], ["convoy", 2, null], ["derrick", 2, null]];
    this.skyTop = [92, 124, 190];
    this.haze = [236, 196, 160];
    this.sun = { az: 210, el: 38, color: [255, 236, 205] };
    this.planets = [{ az: 35, el: 20, size: 9, color: [214, 172, 120], ring: [232, 212, 175] }];
    this.weatherKind = "sand";
    this.vehicleColors = [[170, 140, 100], [140, 116, 84], [120, 104, 80]];
    this.SANDS = [[214, 146, 96], [204, 132, 84], [224, 162, 108], [196, 124, 80]];
    this.STRATA = [[150, 82, 56], [170, 98, 64], [136, 74, 52]];
  }

  mesa(x, z) {
    return noise(x / 900, z / 900, 61);
  }

  height(x, z) {
    const dunes = 12 * fbm(x / 320, z / 320, 62) + 4 * noise(x / 90, z / 90, 63);
    return dunes + 95 * smoothstep(0.7, 0.74, this.mesa(x, z));
  }

  runwayOk(x, z) {
    return this.mesa(x, z) < 0.6 && noise(x / 500, z / 500, 64) > 0.12;
  }

  style(i, j, heights, rng) {
    const x = (i + 0.5) * this.tile, z = (j + 0.5) * this.tile;
    const slope = (Math.max(...heights) - Math.min(...heights)) / this.tile;
    if (slope > 0.6) return ["wall", shade(this.STRATA[mod(Math.trunc(heights[0] / 18), 3)], rng.uniform(0.95, 1.05))];
    if (noise(x / 500, z / 500, 64) < 0.1) return ["salt", shade([232, 222, 208], rng.uniform(0.97, 1.03))];
    const base = this.SANDS[Math.floor(noise(i / 6, j / 6, 54) * 3.99)];
    return [heights[0] > 80 ? "top" : "sand", shade(base, rng.uniform(0.96, 1.04))];
  }

  decorate(i, j, kind, rng, ground) {
    const out = [];
    if ((kind === "sand" || kind === "top") && rng.random() < 0.05) {
      out.push(this.rock(rng, this.spot(i, j, rng), ground, [[150, 96, 66], [126, 82, 60], [170, 112, 76]], 1.4));
    }
    if (kind === "salt" && rng.random() < 0.12) {
      const [x, z] = this.spot(i, j, rng);
      out.push(new Scenery("crystal", x, ground(x, z), z, rng.uniform(1.5, 3), rng.uniform(4, 9), [120, 230, 240], "cyl",
        rng.uniform(0, TAU)));
    }
    if (rng.random() < 0.0005) out.push(this.cloud(rng, (i + 0.5) * this.tile, (j + 0.5) * this.tile, 500));
    return out;
  }
}

// --- 2. Ice world ---

class Icaro extends Scenario {
  constructor() {
    super();
    this.key = "icaro";
    this.name = "Ícaro";
    this.description = "Mundo helado. Un generador de escudo, radares y orugas de asalto.";
    this.groups = [["generator", 1, null], ["convoy", 2, null], ["radar", 1, null], ["depot", 2, null],
      ["convoy", 2, null], ["radar", 1, null], ["depot", 2, null]];
    this.skyTop = [118, 150, 196];
    this.haze = [214, 224, 238];
    this.sun = { az: 160, el: 18, color: [240, 244, 255] };
    this.planets = [
      { az: 300, el: 32, size: 3.2, color: [205, 205, 214] },
      { az: 330, el: 17, size: 1.7, color: [176, 160, 196] },
    ];
    this.weatherKind = "snow";
    this.vehicleKind = "crawler";
    this.vehicleColors = [[150, 156, 166], [128, 134, 146], [170, 170, 176]];
    this.startAltitude = 320;
  }

  height(x, z) {
    return 70 * fbm(x / 900, z / 900, 71) ** 1.6 + 10 * noise(x / 160, z / 160, 72);
  }

  lake(x, z) {
    return noise(x / 700, z / 700, 73) < 0.18;
  }

  style(i, j, heights, rng) {
    const x = (i + 0.5) * this.tile, z = (j + 0.5) * this.tile;
    const slope = (Math.max(...heights) - Math.min(...heights)) / this.tile;
    if (slope > 0.3) return ["rock", shade([118, 126, 140], rng.uniform(0.9, 1.1))];
    if (this.lake(x, z)) return ["ice", shade([172, 206, 232], rng.uniform(0.97, 1.03))];
    return ["snow", shade([234, 240, 248], rng.uniform(0.95, 1.02))];
  }

  decorate(i, j, kind, rng, ground) {
    const out = [];
    if (kind === "snow" && rng.random() < 0.03) {
      out.push(this.rock(rng, this.spot(i, j, rng), ground, [[200, 210, 222], [150, 160, 176]], 1.3));
    } else if (kind === "rock" && rng.random() < 0.15) {
      out.push(this.rock(rng, this.spot(i, j, rng), ground, [[110, 118, 132], [92, 100, 114]], 1.8));
    } else if (kind === "ice" && rng.random() < 0.02) {
      const [x, z] = this.spot(i, j, rng);
      out.push(new Scenery("crystal", x, ground(x, z), z, rng.uniform(2, 4), rng.uniform(8, 16), [190, 225, 245], "cyl",
        rng.uniform(0, TAU)));
    }
    if (rng.random() < 0.002) out.push(this.cloud(rng, (i + 0.5) * this.tile, (j + 0.5) * this.tile, 420));
    return out;
  }
}

// --- 3. Forest moon ---

class Ondra extends Scenario {
  constructor() {
    super();
    this.key = "ondra";
    this.name = "Ondra";
    this.description = "Luna selvática con lagos. Búnkeres, convoyes y una torre de comunicaciones.";
    this.groups = [["convoy", 2, null], ["bunkers", 2, null], ["depot", 2, null], ["tower", 1, null], ["convoy", 2, null],
      ["bunkers", 2, null]];
    this.skyTop = [78, 136, 200];
    this.haze = [186, 214, 214];
    this.sun = { az: 230, el: 48, color: [255, 250, 232] };
    this.planets = [{ az: 115, el: 24, size: 15, color: [126, 176, 196], ring: null, bands: true }];
    this.TREES = [[40, 100, 45], [55, 115, 50], [35, 85, 40], [62, 110, 44]];
    this.FIELDS = [[88, 140, 62], [108, 158, 70], [72, 122, 56], [124, 150, 64]];
  }

  height(x, z) {
    return Math.max(0, 110 * fbm(x / 1400, z / 1400, 81) ** 1.4 - 22 + 5 * noise(x / 120, z / 120, 82));
  }

  forest(x, z) {
    return noise(x / 400, z / 400, 83) > 0.42;
  }

  runwayOk(x, z) {
    return this.height(x, z) > 1;
  }

  style(i, j, heights, rng) {
    const x = (i + 0.5) * this.tile, z = (j + 0.5) * this.tile;
    if (Math.max(...heights) < 0.5) return ["water", shade(this.water, rng.uniform(0.97, 1.03))];
    const slope = (Math.max(...heights) - Math.min(...heights)) / this.tile;
    if (slope > 0.5) return ["rock", shade([110, 104, 90], rng.uniform(0.9, 1.1))];
    if (this.forest(x, z)) return ["forest", shade([52, 92, 46], rng.uniform(0.92, 1.08))];
    const base = this.FIELDS[Math.floor(hash01(Math.floor(i / 3), Math.floor(j / 3), 3) * 4) % 4];
    return ["field", shade(base, rng.uniform(0.94, 1.06))];
  }

  decorate(i, j, kind, rng, ground) {
    const out = [];
    if (kind === "forest") {
      const n = rng.randint(1, 3);
      for (let k = 0; k < n; k++) out.push(this.tree(rng, this.spot(i, j, rng), ground, this.TREES, 0.35));
      if (rng.random() < 0.03) out.push(this.tree(rng, this.spot(i, j, rng, 10), ground, this.TREES, 0, 2.6));
    } else if (kind === "field" && rng.random() < 0.12) {
      out.push(this.tree(rng, this.spot(i, j, rng), ground, this.TREES));
    } else if (kind === "field" && rng.random() < 0.006) {
      const [x, z] = this.spot(i, j, rng, 12);
      out.push(new Scenery("hut", x, ground(x, z), z, rng.uniform(5, 8), rng.uniform(4, 6),
        rng.choice([[200, 186, 160], [170, 150, 120]]), "box", rng.uniform(0, TAU), rng.uniform(4, 6)));
    }
    if (rng.random() < 0.004) out.push(this.cloud(rng, (i + 0.5) * this.tile, (j + 0.5) * this.tile, 360));
    return out;
  }
}

// --- 4. Orbital fortress ---

const TRENCH_GAP = 900;

class Ciudadela extends Scenario {
  constructor() {
    super();
    this.key = "ciudadela";
    this.name = "Ciudadela";
    this.description = "Superficie de una fortaleza orbital. Vuela por sus trincheras: las paredes son sólidas.";
    this.groups = [["vents", 2, "floor"], ["radar", 1, "top"], ["depot", 2, "floor"], ["tower", 1, "top"],
      ["vents", 2, "floor"], ["radar", 1, "top"]];
    this.defenses = [["aaa", "guard"], ["sam", "top"], ["aaa", "guard"], ["aaa", "guard"], ["sam", "top"], ["aaa", "guard"]];
    this.skyTop = [4, 6, 14];
    this.haze = [26, 30, 44];
    this.sun = { az: 140, el: 30, color: [255, 252, 245] };
    this.planets = [{ az: 60, el: 14, size: 26, color: [70, 120, 190], ring: null, bands: true }];
    this.stars = true;
    this.fixedLight = true;
    this.weatherKind = null;
    this.fogStart = 2500;
    this.vehicleColors = [[110, 114, 124], [90, 94, 104]];
    this.startAltitude = 320;
  }

  /** Distance to the nearest trench centre line, in m. */
  trench(x, z) {
    let best = 1e9;
    const kx = Math.round(x / TRENCH_GAP);
    for (const k of [kx - 1, kx, kx + 1]) {
      if (hash01(k, 0, 91) < 0.7) best = Math.min(best, Math.abs(x - k * TRENCH_GAP));
    }
    const kz = Math.round(z / TRENCH_GAP);
    for (const k of [kz - 1, kz, kz + 1]) {
      if (hash01(0, k, 92) < 0.4) best = Math.min(best, Math.abs(z - k * TRENCH_GAP));
    }
    return best;
  }

  height(x, z) {
    const cell = hash01(Math.floor(x / 200), Math.floor(z / 200), 93);
    const top = 120 + (cell > 0.8 ? 10 : 0);
    return top * smoothstep(30, 40, this.trench(x, z));
  }

  runwayOk(x, z) {
    return this.trench(x, z) > 140;
  }

  spotOk(world, x, z, where) {
    const h = world.height(x, z);
    if (where === "guard") return world.slope(x, z) < 0.25;
    if (where === "floor") return h < 5 && this.trench(x, z) < 10;
    return h > 100 && world.slope(x, z) < 0.25;
  }

  style(i, j, heights, rng) {
    const slope = (Math.max(...heights) - Math.min(...heights)) / this.tile;
    if (slope > 0.4) return ["wall", shade([84, 88, 100], rng.uniform(0.9, 1.1))];
    if (heights[0] < 10) return ["floor", shade([66, 70, 80], rng.uniform(0.92, 1.08))];
    const panel = hash01(i, j, 94);
    const base = panel > 0.93 ? [176, 180, 188] : panel < 0.1 ? [118, 122, 132] : [146, 150, 158];
    return ["top", shade(base, rng.uniform(0.96, 1.04))];
  }

  decorate(i, j, kind, rng, ground) {
    const out = [];
    const [x, z] = this.spot(i, j, rng, 8);
    if (kind === "top" && rng.random() < 0.012) {
      out.push(new Scenery("mast", x, ground(x, z), z, 2.5, rng.uniform(18, 40), [120, 124, 136], "cyl"));
    } else if (kind === "top" && rng.random() < 0.01) {
      out.push(new Scenery("dome", x, ground(x, z), z, rng.uniform(8, 14), 8, [160, 164, 176], "cyl"));
    } else if (kind === "top" && rng.random() < 0.02) {
      out.push(new Scenery("block", x, ground(x, z), z, rng.uniform(6, 14), rng.uniform(5, 14), [130, 134, 146], "box",
        0, rng.uniform(6, 14)));
    } else if ((kind === "wall" || kind === "floor") && rng.random() < 0.05) {
      out.push(new Scenery("light", x, ground(x, z) + rng.uniform(2, 50), z, 0.8, 0.8,
        rng.choice([[255, 200, 120], [140, 200, 255], [255, 90, 70]]), null));
    }
    return out;
  }
}

// --- 5. Asteroid belt in deep space ---

class Kessa extends Scenario {
  constructor() {
    super();
    this.key = "kessa";
    this.name = "Cinturón de Kessa";
    this.description = "Espacio profundo entre asteroides. Contenedores y una estación minera.";
    this.space = true;
    this.groups = [["containers", 3, null], ["modules", 3, null], ["tower", 1, null], ["containers", 3, null]];
    this.skyTop = [2, 3, 10];
    this.haze = [6, 8, 18];
    this.sun = { az: 300, el: 20, color: [255, 248, 236] };
    this.planets = [{ az: 250, el: 8, size: 24, color: [150, 110, 180], ring: [190, 170, 210], bands: true }];
    this.stars = true;
    this.fixedLight = true;
    this.weatherKind = null;
    this.fogStart = 3000;
    this.viewDistance = 8000;
    this.runwayLength = 900;
    this.runwayWidth = 70;
    this.startAltitude = 200;
    this.vehicleColors = [[120, 124, 132], [150, 120, 90]];
  }

  height() {
    return VOID;
  }

  style() {
    return ["void", [8, 10, 18]];
  }

  spotOk() {
    return true;
  }

  baseY(world, rng) {
    return world.runway.y + rng.uniform(-120, 320);
  }

  decorate(i, j, kind, rng, ground, world) {
    const out = [];
    if (rng.random() < 0.004) {
      const [x, z] = this.spot(i, j, rng);
      if (world && world.runway.distance(x, z) < 700) return out;
      const r = rng.random() < 0.15 ? rng.uniform(60, 130) : rng.uniform(10, 45);
      out.push(new Scenery("asteroid", x, rng.uniform(-700, 1000), z, r, r,
        rng.choice([[110, 104, 98], [92, 86, 82], [130, 118, 104], [84, 88, 96]]), "sphere", rng.uniform(0, TAU)));
    }
    return out;
  }
}

export const SCENARIOS = [new Vharis(), new Icaro(), new Ondra(), new Ciudadela(), new Kessa()];
