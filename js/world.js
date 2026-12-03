// Endless procedural world for one scenario, with a base and a set of targets.
// The ground is a grid of square tiles with a height at every corner, drawn as two triangles
// per tile; height() interpolates over the same triangles, so what you see is what you hit.
// Each tile's look and scenery come from a hash of its coordinates, so the world is the same
// every time you fly over it, and only a cache of recently used tiles is kept.
import { C, DIFFICULTIES } from "./config.js";
import { Runway, Scenery } from "./objects.js";
import { VOID } from "./scenarios.js";
import { RNG, hash01, smoothstep } from "./util.js";

const RUNWAY_PAD = 40; // m of cleared, level ground around the strip
const RUNWAY_BLEND = 220; // m over which the levelled ground blends back into the terrain

export const gridKey = (i, j) => (i + 0x100000) * 0x200000 + (j + 0x100000);

export class Tile {
  constructor(kind, color, objects, heights) {
    this.kind = kind;
    this.color = color;
    this.objects = objects;
    this.heights = heights; // corners: (i, j), (i+1, j), (i+1, j+1), (i, j+1)
  }
}

export class World {
  constructor(scenario, mission = 1, level = null) {
    this.sc = scenario;
    this.level = level || DIFFICULTIES.normal;
    this.size = scenario.tile;
    this.tiles = new Map();
    this.cornerHeights = new Map();
    this.extras = []; // base buildings and the carrier: solid, but not part of any tile
    this.reach = scenario.space ? 4 : 1; // tiles around a point to search for solid scenery
    this.runway = this.placeRunway();
    this.startMission(mission);
  }

  /** Place a new set of targets; each mission puts them in different spots. */
  startMission(mission) {
    this.mission = mission;
    const rng = new RNG(C.SEED + this.sc.key.length * 7 + mission * 1009);
    this.targets = this.sc.placeTargets(this, rng, mission);
  }

  // --- Terrain ---

  corner(i, j) {
    const key = gridKey(i, j);
    let h = this.cornerHeights.get(key);
    if (h === undefined) {
      if (this.cornerHeights.size > 400000) this.cornerHeights.clear();
      const x = i * this.size, z = j * this.size;
      h = this.sc.height(x, z);
      if (!this.sc.space) {
        // Level the ground under and around the runway
        const t = smoothstep(0, RUNWAY_BLEND, this.runway.distance(x, z, RUNWAY_PAD));
        h = this.runway.y + (h - this.runway.y) * t;
      }
      this.cornerHeights.set(key, h);
    }
    return h;
  }

  /** Ground height under a point, exactly as drawn. In space only the flight deck is ground. */
  height(x, z) {
    if (this.sc.space) return this.runway.contains(x, z) ? this.runway.y : VOID;
    const fx = x / this.size, fz = z / this.size;
    const i = Math.floor(fx), j = Math.floor(fz);
    const u = fx - i, v = fz - j;
    const hA = this.corner(i, j), hB = this.corner(i + 1, j);
    const hC = this.corner(i + 1, j + 1), hD = this.corner(i, j + 1);
    if (u >= v) return hA + (hB - hA) * u + (hC - hB) * v;
    return hA + (hC - hD) * u + (hD - hA) * v;
  }

  slope(x, z) {
    if (this.sc.space) return 0;
    const h = this.tileAt(x, z).heights;
    return (Math.max(...h) - Math.min(...h)) / this.size;
  }

  /** The nearest spot to the origin where the whole strip fits on suitable ground. */
  placeRunway() {
    const sc = this.sc;
    if (sc.space) return new Runway(0, 0, 0, sc.runwayLength, sc.runwayWidth);
    const halfL = sc.runwayLength / 2 + RUNWAY_PAD;
    const halfW = sc.runwayWidth / 2 + RUNWAY_PAD;
    const samples = [];
    for (let dz = -Math.trunc(halfL); dz <= Math.trunc(halfL); dz += 50) {
      for (const dx of [-halfW, 0, halfW]) samples.push([dx, dz]);
    }
    for (let k = 0; k < 4000; k++) {
      const angle = k * 2.4, dist = 60 * Math.sqrt(k);
      const x = Math.cos(angle) * dist, z = Math.sin(angle) * dist;
      if (samples.every(([dx, dz]) => sc.runwayOk(x + dx, z + dz))) {
        let sum = 0;
        for (const [dx, dz] of samples) sum += sc.height(x + dx, z + dz);
        return new Runway(x, sum / samples.length, z, sc.runwayLength, sc.runwayWidth);
      }
    }
    throw new Error(`no room for a runway in ${sc.name}`);
  }

  // --- Tiles ---

  tile(i, j) {
    const key = gridKey(i, j);
    let tile = this.tiles.get(key);
    if (tile === undefined) {
      if (this.tiles.size > 250000) this.tiles.clear();
      tile = this.makeTile(i, j);
      this.tiles.set(key, tile);
    }
    return tile;
  }

  tileAt(x, z) {
    return this.tile(Math.floor(x / this.size), Math.floor(z / this.size));
  }

  kindAt(x, z) {
    if (this.sc.space) return this.runway.contains(x, z) ? "deck" : "void";
    return this.tileAt(x, z).kind;
  }

  makeTile(i, j) {
    const rng = new RNG(hash01(i, j, 7) * 4294967296);
    const heights = this.sc.space ? [VOID, VOID, VOID, VOID]
      : [this.corner(i, j), this.corner(i + 1, j), this.corner(i + 1, j + 1), this.corner(i, j + 1)];
    const [kind, color] = this.sc.style(i, j, heights, rng);
    let objects = this.sc.decorate(i, j, kind, rng, (x, z) => this.height(x, z), this);
    // Nothing may stand on or right beside the runway
    objects = objects.filter((o) => o.type === "cloud" || o.type === "asteroid" || !this.runway.contains(o.x, o.z, RUNWAY_PAD));
    return new Tile(kind, color, objects, heights);
  }

  /** A solid object of the base (hangar, tower, carrier hull). */
  addExtra(obj) {
    this.extras.push(obj);
  }

  // --- Targets ---

  /** Targets (alive or not) within `radius` metres horizontally. */
  targetsNear(x, z, radius) {
    return this.targets.filter((t) => Math.hypot(t.x - x, t.z - z) <= radius);
  }

  get targetsLeft() {
    let n = 0;
    for (const t of this.targets) if (t.alive) n++;
    return n;
  }

  // --- Collisions ---

  /** True when a point is inside solid scenery (trees, rocks, asteroids, base buildings). */
  blockedAt(x, y, z) {
    const ti = Math.floor(x / this.size), tj = Math.floor(z / this.size), r = this.reach;
    for (let i = ti - r; i <= ti + r; i++) {
      for (let j = tj - r; j <= tj + r; j++) {
        for (const obj of this.tile(i, j).objects) if (obj.solid && obj.blocks(x, y, z)) return true;
      }
    }
    for (const obj of this.extras) if (obj.blocks(x, y, z)) return true;
    return false;
  }

  /** True when a point is under the ground or inside scenery or a standing target. */
  collides(x, y, z) {
    if (y < this.height(x, z)) return true;
    if (this.blockedAt(x, y, z)) return true;
    return this.targetsNear(x, z, 40).some((t) => t.blocks(x, y, z));
  }
}

export { Scenery };
