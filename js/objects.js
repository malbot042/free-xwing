// Things in the world: scenery, the targets you can destroy and the base you land on.
// For ground objects `y` is the height of the ground under them.

/**
 * A piece of scenery: trees, rocks, buildings, asteroids, clouds. `type` picks its model.
 * `solid` says how it blocks the fighter: "cyl" (radius r, height h from y), "sphere"
 * (radius r around y), "box" (half sizes r × d, height h) or null.
 */
export class Scenery {
  constructor(type, x, y, z, r, h, color, solid = "cyl", rot = 0, d = r) {
    this.type = type;
    this.x = x; this.y = y; this.z = z;
    this.r = r; this.h = h; this.d = d;
    this.color = color;
    this.solid = solid;
    this.rot = rot;
  }

  blocks(x, y, z) {
    switch (this.solid) {
      case "cyl":
        return y < this.y + this.h && y > this.y - 2 && Math.hypot(x - this.x, z - this.z) < this.r * 0.8;
      case "sphere": {
        const dx = x - this.x, dy = y - this.y, dz = z - this.z;
        return dx * dx + dy * dy + dz * dz < this.r * this.r * 0.8;
      }
      case "box": {
        const c = Math.cos(this.rot), s = Math.sin(this.rot);
        const dx = x - this.x, dz = z - this.z;
        const u = dx * c - dz * s, v = dx * s + dz * c;
        return Math.abs(u) < this.r && Math.abs(v) < this.d && y < this.y + this.h && y > this.y - 2;
      }
      default:
        return false;
    }
  }
}

// kind: [hit points, score, name shown on the HUD]
export const TARGET_SPECS = {
  storage: [14, 150, "tanque de refinería"],
  column: [16, 200, "torre de destilación"],
  flare: [8, 100, "antorcha"],
  derrick: [10, 120, "torre de extracción"],
  vehicle: [6, 100, "blindado"],
  crawler: [12, 160, "oruga de asalto"],
  tower: [10, 150, "torre de comunicaciones"],
  radar: [10, 180, "radar"],
  depot: [8, 80, "depósito de combustible"],
  generator: [20, 300, "generador de escudo"],
  bunker: [14, 160, "búnker"],
  vent: [10, 200, "respiradero térmico"],
  container: [8, 100, "contenedor de carga"],
  module: [14, 150, "módulo minero"],
  aaa: [12, 250, "torreta antiaérea"],
  sam: [10, 300, "lanzamisiles"],
};

export const isDefense = (kind) => kind === "aaa" || kind === "sam";

/** A destructible object. Its size is a cylinder (radius, height) for hits and collisions. */
export class Target {
  constructor(kind, x, y, z, radius, height, color, alongX = true, floating = false) {
    this.kind = kind;
    this.x = x; this.y = y; this.z = z;
    this.radius = radius; this.height = height;
    this.color = color;
    this.alongX = alongX;
    this.floating = floating; // in space it stands on a small platform
    [this.hp, this.points, this.name] = TARGET_SPECS[kind];
    this.alive = true;
    this.burn = 0; // seconds of fire left after being destroyed
    this.aimYaw = 0;
    this.aimPitch = 0.6;
    this.reload = 0;
    this.burst = 0;
    this.mesh = null; // set by the renderer
  }

  get center() {
    return [this.x, this.y + this.height * 0.5, this.z];
  }

  contains(x, y, z, margin = 0) {
    return Math.hypot(x - this.x, z - this.z) < this.radius + margin
      && this.y - margin - (this.floating ? 3 : 0) <= y && y <= this.y + this.height + margin;
  }

  blocks(x, y, z) {
    return this.alive && this.contains(x, y, z);
  }

  /** Apply damage. Returns true if this destroyed the target. */
  damage(amount) {
    if (!this.alive) return false;
    this.hp -= amount;
    if (this.hp <= 0) {
      this.alive = false;
      this.burn = 25.0;
      return true;
    }
    return false;
  }
}

/** The landing strip (a runway, or a carrier's flight deck in space), running north-south. */
export class Runway {
  constructor(x, y, z, length, width) {
    this.x = x; this.y = y; this.z = z;
    this.length = length; this.width = width;
  }
  contains(x, z, pad = 0) {
    return Math.abs(x - this.x) <= this.width / 2 + pad && Math.abs(z - this.z) <= this.length / 2 + pad;
  }
  /** Horizontal distance from (x, z) to the strip grown by `pad`; 0 inside it. */
  distance(x, z, pad = 0) {
    const dx = Math.max(0, Math.abs(x - this.x) - this.width / 2 - pad);
    const dz = Math.max(0, Math.abs(z - this.z) - this.length / 2 - pad);
    return Math.hypot(dx, dz);
  }
}
