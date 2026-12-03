// Weapons and their effects: laser cannons, guided missiles, bombs, rockets, explosions and smoke.
// Only the logic lives here; fx.js draws it all.
import { C, GRAVITY } from "./config.js";
import { TAU, clamp, dist3, mix, randint, uniform } from "./util.js";

// Secondary weapons, chosen with X: [kind, name shown on the HUD]
export const SECONDARY = [["missile", "Misiles"], ["bomb", "Bombas"], ["rocket", "Cohetes"]];

export function normalize(v) {
  const length = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1;
  return [v[0] / length, v[1] / length, v[2] / length];
}

export const vlen = (v) => Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);

/**
 * Fireballs, smoke, dust and flying debris. Explosions and impacts are also queued in `events`
 * so the game can play sounds and shake the camera.
 */
export class Effects {
  constructor() {
    this.fire = []; // [x, y, z, age, life, size]
    this.smoke = []; // [x, y, z, rise, age, life, size, color]
    this.debris = []; // [x, y, z, vx, vy, vz, age, life, size]
    this.events = []; // ["explosion" | "impact", x, y, z, size]
    this.gravity = GRAVITY;
  }

  explosion(x, y, z, size) {
    this.events.push(["explosion", x, y, z, size]);
    this.fire.push([x, y, z, 0, 0.45 + size / 45, size]);
    this.fire.push([x, y, z, 0, 0.12, size * 1.8]); // the first bright flash
    const puffs = Math.trunc(4 + size / 3);
    for (let k = 0; k < puffs; k++) {
      this.puff(x + uniform(-size, size) * 0.4, y + uniform(0, size * 0.5), z + uniform(-size, size) * 0.4,
        size * uniform(0.4, 0.8), uniform(2.5, 4.5), randint(45, 90), uniform(4, 9));
    }
    const pieces = Math.trunc(6 + size / 1.5);
    for (let k = 0; k < pieces; k++) {
      const speed = uniform(0.6, 2.2) * size;
      const angle = uniform(0, TAU), up = uniform(0.3, 1.0);
      if (this.debris.length >= Effects.MAX_DEBRIS) this.debris.shift();
      this.debris.push([x, y, z, Math.cos(angle) * speed, up * speed, Math.sin(angle) * speed, 0,
        uniform(1.0, 2.5), uniform(0.3, 0.9)]);
    }
  }

  impact(x, y, z, color = [150, 150, 150]) {
    this.events.push(["impact", x, y, z, 1.0]);
    this.fire.push([x, y, z, 0, 0.08, 1.6]);
    this.puff(x, y + 0.5, z, 2.2, 0.7, color, 2);
  }

  /** A short burst of light: muzzle flash, missile ignition. */
  flash(x, y, z, size, life = 0.05) {
    this.fire.push([x, y, z, 0, life, size]);
  }

  puff(x, y, z, size, life, color, rise = 1.0) {
    if (typeof color === "number") color = [color, color, Math.min(255, color + 4)];
    if (this.smoke.length >= Effects.MAX_SMOKE) this.smoke.shift();
    this.smoke.push([x, y, z, rise, 0, life, size, color]);
  }

  popEvents() {
    const events = this.events;
    this.events = [];
    return events;
  }

  update(dt) {
    for (const f of this.fire) f[3] += dt;
    this.fire = this.fire.filter((f) => f[3] < f[4]);
    for (const s of this.smoke) {
      s[1] += s[3] * dt;
      s[4] += dt;
    }
    this.smoke = this.smoke.filter((s) => s[4] < s[5]);
    for (const d of this.debris) {
      d[4] -= this.gravity * dt;
      d[0] += d[3] * dt;
      d[1] += d[4] * dt;
      d[2] += d[5] * dt;
      d[6] += dt;
    }
    this.debris = this.debris.filter((d) => d[6] < d[7]);
  }
}
Effects.MAX_SMOKE = 900;
Effects.MAX_DEBRIS = 300;

/** Laser cannons on both wingtips: hold the trigger for a stream of bolts along the nose. */
export class Gun {
  constructor() {
    this.rounds = C.GUN_ROUNDS;
    this.bullets = []; // [x, y, z, vx, vy, vz, age]
    this.timer = 0;
    this.side = 1;
  }

  update(dt, firing, plane, world, effects, onDestroy) {
    this.timer -= dt;
    if (firing && this.rounds > 0) {
      while (this.timer <= 0 && this.rounds > 0) {
        this.spawn(plane, effects);
        this.timer += 1 / C.GUN_SHOTS_PER_SEC;
      }
    } else {
      this.timer = Math.max(this.timer, 0);
    }
    const alive = [];
    for (const b of this.bullets) {
      b[6] += dt;
      const start = [b[0], b[1], b[2]];
      b[0] += b[3] * dt;
      b[1] += b[4] * dt;
      b[2] += b[5] * dt;
      if (b[6] < C.GUN_LIFE && !Gun.hits(start, b, world, effects, onDestroy)) alive.push(b);
    }
    this.bullets = alive;
  }

  spawn(plane, effects) {
    this.rounds = Math.max(0, this.rounds - C.GUN_ROUNDS_PER_SHOT);
    this.side = -this.side;
    const [fx, fy, fz] = plane.forward();
    const s = C.GUN_SPREAD;
    // Both cannons converge on the pipper, about 600 m ahead
    const muzzle = plane.local(this.side * 5.2, -0.3, 3);
    const aim = [plane.x + fx * 600, plane.y + fy * 600, plane.z + fz * 600];
    const d = normalize([aim[0] - muzzle[0] + uniform(-s, s) * 600, aim[1] - muzzle[1] + uniform(-s, s) * 600,
      aim[2] - muzzle[2] + uniform(-s, s) * 600]);
    const [vx, vy, vz] = plane.velocity();
    this.bullets.push([...muzzle, vx + d[0] * C.GUN_SPEED, vy + d[1] * C.GUN_SPEED, vz + d[2] * C.GUN_SPEED, 0]);
    effects.flash(...muzzle, 1.6);
  }

  /** Check the bolt's path this frame against targets, scenery and the ground. */
  static hits(start, b, world, effects, onDestroy) {
    const midX = (start[0] + b[0]) / 2, midZ = (start[2] + b[2]) / 2;
    const reach = Math.hypot(b[0] - start[0], b[2] - start[2]) / 2 + 20;
    const targets = world.targetsNear(midX, midZ, reach).filter((t) => t.alive);
    const steps = 5;
    for (let k = 1; k <= steps; k++) {
      const u = k / steps;
      const x = start[0] + (b[0] - start[0]) * u;
      const y = start[1] + (b[1] - start[1]) * u;
      const z = start[2] + (b[2] - start[2]) * u;
      for (const t of targets) {
        if (t.contains(x, y, z, 1.0)) {
          effects.impact(x, y, z, [90, 88, 86]);
          if (t.damage(1)) onDestroy(t);
          return true;
        }
      }
      const ground = world.height(x, z);
      if (y < ground) {
        const kind = world.kindAt(x, z);
        const spray = kind === "water" ? [235, 240, 245] : kind === "deck" ? [150, 150, 160]
          : mix(world.tileAt(x, z).color, [200, 200, 200], 0.3);
        effects.impact(x, ground, z, spray);
        return true;
      }
      if (k % 2 === 1 && world.blockedAt(x, y, z)) {
        effects.impact(x, y, z, [120, 116, 110]);
        return true;
      }
    }
    return false;
  }
}

/** Full damage to a target hit directly, falling off with distance for the others around. */
export function splash(world, pos, radius, damage, onDestroy, direct = null) {
  const [x, , z] = pos;
  for (const t of world.targetsNear(x, z, radius + 15)) {
    if (!t.alive) continue;
    const dist = Math.max(0, dist3(t.center, pos) - t.radius);
    let amount;
    if (t === direct) amount = damage;
    else if (dist < radius) amount = damage * 0.6 * (1 - dist / radius);
    else continue;
    if (t.damage(amount)) onDestroy(t);
  }
}

/** First [point, target] where start→end meets a live target, scenery or the ground (target null). */
export function hitAlong(world, start, end, steps = 4) {
  const targets = world.targetsNear((start[0] + end[0]) / 2, (start[2] + end[2]) / 2, dist3(start, end) / 2 + 20)
    .filter((t) => t.alive);
  for (let k = 1; k <= steps; k++) {
    const u = k / steps;
    const x = start[0] + (end[0] - start[0]) * u;
    const y = start[1] + (end[1] - start[1]) * u;
    const z = start[2] + (end[2] - start[2]) * u;
    for (const t of targets) if (t.contains(x, y, z, 1.5)) return [[x, y, z], t];
    const ground = world.height(x, z);
    if (y < ground) return [[x, ground, z], null];
    if (world.blockedAt(x, y, z)) return [[x, y, z], null];
  }
  return null;
}

class Missile {
  constructor(pos, vel, target) {
    this.pos = pos;
    this.vel = vel;
    this.target = target;
    this.age = 0;
    this.trail = 0;
  }
}

/** Guided missiles: each one chases the target that was locked when it was fired. */
export class Launcher {
  constructor() {
    this.count = C.MISSILES;
    this.missiles = [];
    this.cooldown = 0;
    this.side = 1;
  }

  fire(plane, target, effects) {
    if (this.count <= 0 || this.cooldown > 0) return null;
    this.count -= 1;
    this.cooldown = C.MISSILE_COOLDOWN;
    const [fx, fy, fz] = plane.forward();
    this.side = -this.side; // alternate wings
    const pos = plane.local(this.side * 3.2, -1.2, 0);
    const [vx, vy, vz] = plane.velocity();
    const missile = new Missile(pos, [vx + fx * 15, vy + fy * 15 - 3, vz + fz * 15], target);
    this.missiles.push(missile);
    effects.flash(...pos, 3.0);
    effects.puff(...pos, 3.0, 1.2, 220, 0.5);
    return missile;
  }

  update(dt, world, effects, onDestroy) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.missiles = this.missiles.filter((m) => this.fly(m, dt, world, effects, onDestroy));
  }

  /** Move one missile. Returns false once it has exploded. */
  fly(m, dt, world, effects, onDestroy) {
    m.age += dt;
    const speed = Math.min(C.MISSILE_TOP_SPEED, vlen(m.vel) + C.MISSILE_ACCEL * dt);
    let heading = normalize(m.vel);
    if (m.target && m.target.alive && m.age > 0.25) {
      const [tx, ty, tz] = m.target.center;
      const want = normalize([tx - m.pos[0], ty - m.pos[1], tz - m.pos[2]]);
      const angle = Math.acos(clamp(heading[0] * want[0] + heading[1] * want[1] + heading[2] * want[2], -1, 1));
      if (angle > 1e-4) {
        const t = Math.min(1, (C.MISSILE_TURN * dt) / angle);
        heading = normalize(heading.map((h, k) => h + (want[k] - h) * t));
      }
    } else if (m.age <= 0.25) {
      heading = normalize([heading[0], heading[1] - 0.4 * dt, heading[2]]); // drop off the rail
    }
    m.vel = heading.map((h) => h * speed);

    m.trail -= dt;
    if (m.trail <= 0) {
      m.trail = 0.03;
      effects.puff(m.pos[0], m.pos[1], m.pos[2], 1.6, 1.4, 205, 0.5);
    }

    const steps = 3;
    for (let s = 0; s < steps; s++) {
      for (let k = 0; k < 3; k++) m.pos[k] += (m.vel[k] * dt) / steps;
      const [x, y, z] = m.pos;
      if (y < world.height(x, z) || m.age > C.MISSILE_LIFE || (s === 2 && world.blockedAt(x, y, z))) {
        Launcher.explode(m, world, effects, onDestroy);
        return false;
      }
      for (const t of world.targetsNear(x, z, 20)) {
        if (t.alive && t.contains(x, y, z, 3.0)) {
          Launcher.explode(m, world, effects, onDestroy, t);
          return false;
        }
      }
    }
    return true;
  }

  static explode(m, world, effects, onDestroy, direct = null) {
    effects.explosion(...m.pos, 14);
    splash(world, m.pos, C.MISSILE_SPLASH, C.MISSILE_DAMAGE, onDestroy, direct);
  }
}

/** A bomb or rocket in flight. */
class Shell {
  constructor(pos, vel) {
    this.pos = pos;
    this.vel = vel;
    this.age = 0;
  }
}

/** Move a falling bomb one step: gravity and a little drag. Shared by the bombs and the CCIP. */
export function bombStep(pos, vel, dt) {
  const drag = 1 - C.BOMB_DRAG * dt;
  vel[0] *= drag;
  vel[2] *= drag;
  vel[1] = vel[1] * drag - GRAVITY * dt;
  for (let k = 0; k < 3; k++) pos[k] += vel[k] * dt;
}

/** Free-fall bombs, dropped from under the fuselage. */
export class Bombs {
  constructor() {
    this.count = C.BOMBS;
    this.bombs = [];
    this.cooldown = 0;
  }

  static releasePoint(plane) {
    return [plane.local(0, -1.6, 0), plane.velocity()];
  }

  drop(plane) {
    if (this.count <= 0 || this.cooldown > 0) return null;
    this.count -= 1;
    this.cooldown = 0.35;
    const [pos, vel] = Bombs.releasePoint(plane);
    const bomb = new Shell(pos, vel);
    this.bombs.push(bomb);
    return bomb;
  }

  /** Where a bomb released now would land (continuously computed impact point), or null. */
  impactPoint(plane, world) {
    const [pos, vel] = Bombs.releasePoint(plane);
    for (let k = 0; k < 800; k++) {
      bombStep(pos, vel, 0.05);
      const h = world.height(pos[0], pos[2]);
      if (pos[1] < h) return [pos[0], h, pos[2]];
      if (h < -1e4 && pos[1] < plane.y - 3000) return null; // space: nothing below
    }
    return null;
  }

  update(dt, world, effects, onDestroy) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    const falling = [];
    for (const b of this.bombs) {
      b.age += dt;
      const start = b.pos.slice();
      bombStep(b.pos, b.vel, dt);
      const hit = hitAlong(world, start, b.pos);
      if (hit === null && b.age < 40) {
        falling.push(b);
        continue;
      }
      const [point, target] = hit || [b.pos.slice(), null];
      effects.explosion(...point, 24);
      splash(world, point, C.BOMB_SPLASH, C.BOMB_DAMAGE, onDestroy, target);
    }
    this.bombs = falling;
  }
}

/** Unguided rockets, fired in salvoes along the nose. */
export class Rockets {
  constructor() {
    this.count = C.ROCKETS;
    this.rockets = [];
    this.queued = 0;
    this.timer = 0;
    this.side = 1;
    this.last = null;
  }

  /** Queue a salvo; the rockets leave the pods one after another. */
  fire() {
    if (this.count <= 0 || this.queued > 0) return false;
    this.queued = Math.min(C.ROCKET_SALVO, this.count);
    return true;
  }

  update(dt, plane, world, effects, onDestroy) {
    this.timer -= dt;
    while (this.queued > 0 && this.timer <= 0) {
      this.launch(plane, effects);
      this.timer += 0.07;
    }
    if (this.queued === 0) this.timer = Math.max(this.timer, 0);
    const flying = [];
    for (const r of this.rockets) {
      r.age += dt;
      const start = r.pos.slice();
      r.vel[1] -= GRAVITY * dt;
      for (let k = 0; k < 3; k++) r.pos[k] += r.vel[k] * dt;
      if (Math.random() < 0.6) effects.puff(...start, 0.9, 0.9, 215, 0.3);
      const hit = hitAlong(world, start, r.pos);
      if (hit === null && r.age < C.ROCKET_LIFE) {
        flying.push(r);
        continue;
      }
      const [point, target] = hit || [r.pos.slice(), null];
      effects.explosion(...point, 8);
      splash(world, point, C.ROCKET_SPLASH, C.ROCKET_DAMAGE, onDestroy, target);
    }
    this.rockets = flying;
  }

  launch(plane, effects) {
    this.queued -= 1;
    this.count -= 1;
    const [fx, fy, fz] = plane.forward();
    const s = C.ROCKET_SPREAD;
    const d = normalize([fx + uniform(-s, s), fy + uniform(-s, s), fz + uniform(-s, s)]);
    this.side = -this.side;
    const pos = plane.local(this.side * 4.2, -1.0, 0.5);
    const [vx, vy, vz] = plane.velocity();
    this.last = new Shell(pos, [vx + d[0] * C.ROCKET_SPEED, vy + d[1] * C.ROCKET_SPEED, vz + d[2] * C.ROCKET_SPEED]);
    this.rockets.push(this.last);
    effects.flash(...pos, 2.0);
  }
}
