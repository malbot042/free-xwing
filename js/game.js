// Main loop, scenario choice, chase camera, weapons and game states, and the three.js scene.
import * as THREE from "three";
import { C, DIFFICULTIES } from "./config.js";
import { Look } from "./atmosphere.js";
import { Camera } from "./camera.js";
import { Defenses } from "./enemies.js";
import { FxRenderer } from "./fx.js";
import { FONT_BIG, Hud, fmtTime } from "./hud.js";
import { Instruments } from "./instruments.js";
import { OptionsMenu } from "./menu.js";
import { buildBase, buildFighter, buildShadow, buildTarget, wreck } from "./models.js";
import { isDefense } from "./objects.js";
import { Plane } from "./plane.js";
import { Post } from "./post.js";
import { Minimap, Radar } from "./radar.js";
import { SCENARIOS } from "./scenarios.js";
import { Sky } from "./sky.js";
import { Sound } from "./sound.js";
import { Records, SETTINGS, VIEW_DISTANCES } from "./storage.js";
import { TerrainRenderer } from "./terrain.js";
import { TAU, choice, clamp, deg, dist3, mix, mod, place, rad, randint, uniform } from "./util.js";
import { Bombs, Effects, Gun, Launcher, Rockets, SECONDARY } from "./weapons.js";
import { World } from "./world.js";

const TITLE = "title", FLYING = "flying", PAUSED = "paused", CRASHED = "crashed", OPTIONS = "options";
const CAMERAS = [["chase", "Cámara de persecución"], ["weapon", "Cámara de arma"]];
const WINGTIP = 6.2; // m from the centre line

export class Game {
  constructor(canvas, hudCanvas, crtOverlay) {
    this.canvas = canvas;
    this.crtOverlay = crtOverlay;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene();
    this.cam3 = new THREE.PerspectiveCamera(50, 1, 1, 60000);
    this.hudCanvas = hudCanvas;
    this.ctx = this.hudCanvas.getContext("2d");
    this.post = new Post(this.renderer);
    this.sky = new Sky(this.scene);
    this.fx = new FxRenderer(this.scene);
    this.fighter = buildFighter();
    this.scene.add(this.fighter.group);
    this.shadow = buildShadow();
    this.scene.add(this.shadow);

    this.settings = SETTINGS;
    this.hud = new Hud(this.ctx);
    this.menu = new OptionsMenu(this.settings, (name) => this.applySetting(name));
    this.menuReturn = TITLE;
    this.secondary = 0;
    this.cameraMode = "chase";
    this.watch = null;
    this.watchHold = 0;
    this.camera = new Camera();
    this.plane = new Plane();
    this.instruments = new Instruments();
    this.radar = new Radar();
    this.minimap = new Minimap();
    this.sound = new Sound();
    for (const name of ["volume", "instruments"]) this.applySetting(name);
    this.shake = 0;
    this.burst = 0;
    this.flash = 0;
    this.message = "";
    this.messageTime = 0;
    this.state = TITLE;
    this.time = 0;
    this.resize(C.WIDTH, C.HEIGHT);
    this.loadScenario(0);
  }

  // --- Scenario and scene ---

  loadScenario(index) {
    this.scenarioIndex = mod(index, SCENARIOS.length);
    this.difficulty = this.settings.difficulty; // kept for the whole game
    if (this.terrain) this.terrain.dispose();
    if (this.base) {
      this.scene.remove(this.base.group);
      disposeGroup(this.base.group);
    }
    this.world = new World(SCENARIOS[this.scenarioIndex], 1, this.level);
    this.applyLook();
    this.terrain = new TerrainRenderer(this.scene, this.world);
    this.base = buildBase(this.world);
    this.scene.add(this.base.group);
    this.buildTargets();
    this.score = 0;
    this.aircraft = this.level.aircraft;
    this.missionTime = 0;
    this.nextMissionIn = null;
    this.newRecord = false;
    this.messageTime = 0;
    this.restart(true);
  }

  applyLook() {
    const s = this.settings;
    this.world.look = new Look(this.world.sc, s.timeOfDay, s.weather, VIEW_DISTANCES[s.view]);
    this.sky.apply(this.world.look);
    this.effects && (this.effects.gravity = this.world.sc.space ? 2 : 9.81);
  }

  /** Models for the current mission's targets (wrecks of earlier missions are cleared). */
  buildTargets() {
    for (const g of this.targetMeshes || []) {
      this.scene.remove(g);
      disposeGroup(g);
    }
    this.targetMeshes = [];
    for (const t of this.world.targets) {
      t.mesh = buildTarget(t);
      this.scene.add(t.mesh);
      this.targetMeshes.push(t.mesh);
    }
  }

  get gameOver() {
    return this.state === CRASHED && this.aircraft <= 0;
  }

  get level() {
    return DIFFICULTIES[this.difficulty];
  }

  get recordKey() {
    return Records.key(this.world.sc.key, this.difficulty);
  }

  saveRecords() {
    this.newRecord = Records.update(this.recordKey, this.score, this.world.mission) || this.newRecord;
  }

  startNextMission() {
    const world = this.world;
    world.startMission(world.mission + 1);
    this.buildTargets();
    this.missionTime = 0;
    this.nextMissionIn = null;
    this.locked = null;
    this.scanTimer = 0;
    this.defenses = new Defenses();
    const defenses = world.targets.filter((t) => isDefense(t.kind)).length;
    this.say(`Misión ${world.mission}: ${world.targets.length} objetivos, ${defenses} defensas`, 4.0);
    this.sound.play("chime", 0.6);
  }

  /** Put the fighter back in the air over the base. */
  restart(atStart = false) {
    const p = this.plane, world = this.world;
    const rw = world.runway;
    const [x, z, yaw] = atStart ? [rw.x, rw.z - rw.length / 2 - 300, 0] : [p.x, p.z, p.yaw];
    const ground = world.sc.space ? rw.y : world.height(x, z);
    const altitude = Math.max(rw.y + world.sc.startAltitude, ground + 150);
    p.reset(x, z, yaw, altitude);
    this.camYaw = yaw;
    this.gun = new Gun();
    this.launcher = new Launcher();
    this.bombs = new Bombs();
    this.rockets = new Rockets();
    this.defenses = new Defenses();
    this.flares = C.FLARES;
    this.crashTitle = "¡Te has estrellado!";
    this.flash = this.shake = 0;
    this.effects = new Effects();
    this.effects.gravity = world.sc.space ? 2 : 9.81;
    this.locked = null;
    this.candidates = [];
    this.nearby = [];
    this.scanTimer = 0;
    this.updateCamera(1.0);
    this.scan(0);
    this.terrain.update(this.camera.x, this.camera.z, world.look.far, true);
  }

  resize(width, height) {
    C.WIDTH = Math.max(width, 1);
    C.HEIGHT = Math.max(height, 1);
    this.renderer.setSize(C.WIDTH, C.HEIGHT, false);
    this.post.resize(C.WIDTH, C.HEIGHT, this.dpr);
    this.hudCanvas.width = Math.round(C.WIDTH * this.dpr);
    this.hudCanvas.height = Math.round(C.HEIGHT * this.dpr);
    this.camera.resize(C.WIDTH, C.HEIGHT);
  }

  applySetting(name) {
    const s = this.settings;
    if (name === "volume") this.sound.setVolume(s.volume / 100);
    else if (name === "instruments") this.instruments.visible = s.instruments;
    else if ((name === "timeOfDay" || name === "weather" || name === "view") && this.world) this.applyLook();
    else if (name === "difficulty" && this.world) {
      if (this.menuReturn === TITLE) this.loadScenario(this.scenarioIndex);
      else this.say("La nueva dificultad se aplica en la próxima partida", 3.0);
    } else if (name === "fullscreen") setFullscreen(s.fullscreen);
  }

  // --- Input ---

  handleKey(code) {
    if (this.state === OPTIONS) {
      if (!this.menu.handleKey(code)) this.state = this.menuReturn;
      return;
    }
    if (code === "KeyI") {
      this.settings.instruments = !this.settings.instruments;
      this.settings.save();
      this.applySetting("instruments");
      return;
    }
    if (code === "KeyO" && (this.state === TITLE || this.state === PAUSED)) {
      this.menuReturn = this.state;
      this.state = OPTIONS;
      return;
    }
    if (code === "KeyN") {
      this.sound.toggleMute();
      this.say(this.sound.muted ? "Sonido desactivado" : "Sonido activado");
      return;
    }
    if (this.state === TITLE) {
      const digit = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Digit5: 4, Numpad1: 0, Numpad2: 1, Numpad3: 2,
        Numpad4: 3, Numpad5: 4 }[code];
      if (digit !== undefined) this.loadScenario(digit);
      else if (code === "ArrowLeft" || code === "ArrowRight") {
        this.loadScenario(this.scenarioIndex + (code === "ArrowRight" ? 1 : -1));
      } else if (code === "Space" || code === "Enter") {
        this.restart(true);
        this.state = FLYING;
      }
    } else if (this.state === FLYING) {
      if (code === "KeyP" || code === "Escape") {
        this.state = PAUSED;
        this.sound.pause(true);
      } else if (code === "KeyM") this.fireSecondary();
      else if (code === "KeyF") {
        if (this.flares >= 2) {
          this.flares -= 2;
          this.defenses.dropFlares(this.plane, this.effects);
          this.sound.play("flare", 0.7);
        }
      } else if (code === "KeyC") this.cycleCamera();
      else if (code === "KeyX") {
        this.secondary = (this.secondary + 1) % SECONDARY.length;
        this.say(`Arma: ${SECONDARY[this.secondary][1]}`, 1.5);
      } else if (code === "Tab") this.cycleLock();
    } else if (this.state === PAUSED) {
      if (code === "KeyP" || code === "Escape" || code === "Space") {
        this.state = FLYING;
        this.sound.pause(false);
      } else if (code === "KeyQ") {
        this.saveRecords();
        this.state = TITLE;
        this.sound.pause(false);
      }
    } else if (this.state === CRASHED) {
      if (code === "KeyR" && this.aircraft > 0) {
        this.restart(true);
        this.state = FLYING;
      } else if (code === "Escape" || (this.gameOver && (code === "Space" || code === "Enter"))) {
        this.saveRecords();
        this.loadScenario(this.scenarioIndex);
        this.state = TITLE;
      }
    }
  }

  fireSecondary() {
    const kind = SECONDARY[this.secondary][0];
    if (kind === "missile") {
      const missile = this.launcher.fire(this.plane, this.locked, this.effects);
      if (missile) {
        this.follow(missile);
        this.sound.play("missile", 0.8);
        this.shake = Math.max(this.shake, 1.2);
        this.say("Misil fuera" + (this.locked ? "" : " (sin blanco fijado)"));
      }
    } else if (kind === "bomb") {
      const bomb = this.bombs.drop(this.plane);
      if (bomb) {
        this.follow(bomb);
        this.sound.play("release", 0.8);
        this.shake = Math.max(this.shake, 0.6);
      }
    } else if (this.rockets.fire()) {
      this.sound.play("missile", 0.4);
      this.shake = Math.max(this.shake, 0.8);
    }
  }

  follow(projectile) {
    if (this.cameraMode === "weapon") {
      this.watch = projectile;
      this.watchHold = 0;
    }
  }

  projectiles() {
    return this.launcher.missiles.concat(this.bombs.bombs, this.rockets.rockets);
  }

  cycleCamera() {
    const modes = CAMERAS.map(([m]) => m);
    let mode = modes[(modes.indexOf(this.cameraMode) + 1) % modes.length];
    if (mode === "weapon") {
      const flying = this.projectiles();
      if (!flying.length) {
        mode = "chase";
        this.say("Cámara de arma: dispara un misil, una bomba o un cohete y pulsa C", 2.5);
      } else {
        this.watch = flying[flying.length - 1];
        this.watchHold = 0;
      }
    }
    this.cameraMode = mode;
    this.say(Object.fromEntries(CAMERAS)[mode], 1.5);
  }

  secondaryCount() {
    const kind = SECONDARY[this.secondary][0];
    return { missile: this.launcher.count, bomb: this.bombs.count, rocket: this.rockets.count }[kind];
  }

  /** Which stores still hang under the wings. */
  stores() {
    const pair = (count, full) => [count > 0, count > Math.trunc(full / 2)];
    const bomb = pair(this.bombs.count, C.BOMBS);
    const missile = pair(this.launcher.count, C.MISSILES);
    const pod = pair(this.rockets.count, C.ROCKETS);
    return [bomb[0], missile[0], pod[0], bomb[1], missile[1], pod[1]];
  }

  // --- Update ---

  update(dt, roll = 0, pitch = 0, throttle = 0, fire = false) {
    if (this.state === PAUSED || (this.state === OPTIONS && this.menuReturn === PAUSED)) return;
    this.time += dt;
    this.messageTime = Math.max(0, this.messageTime - dt);
    if (this.state === TITLE || this.state === OPTIONS) {
      // Autopilot: a slow, gentle left turn as a backdrop for the title
      this.fly(dt, this.plane.roll > -0.3 ? -1 : 0, 0, 0);
      const floor = this.world.sc.space ? this.world.runway.y + 100 : this.world.height(this.plane.x, this.plane.z) + 150;
      this.plane.y = Math.max(this.plane.y, floor);
    } else if (this.state === FLYING) {
      this.fly(dt, roll, pitch, throttle);
      if (this.nextMissionIn === null) this.missionTime += dt;
      else {
        this.nextMissionIn -= dt;
        if (this.nextMissionIn <= 0) this.startNextMission();
      }
    }
    const firing = fire && this.state === FLYING && this.gun.rounds > 0;
    if (this.state === FLYING || this.state === CRASHED) {
      const destroyed = (t) => this.destroyed(t);
      this.gun.update(dt, firing, this.plane, this.world, this.effects, destroyed);
      this.launcher.update(dt, this.world, this.effects, destroyed);
      this.bombs.update(dt, this.world, this.effects, destroyed);
      const rocketsBefore = this.rockets.last;
      this.rockets.update(dt, this.plane, this.world, this.effects, destroyed);
      if (this.rockets.last !== rocketsBefore && this.rockets.last) this.follow(this.rockets.last);
      this.defenses.update(dt, this, this.state === FLYING);
      this.scan(dt);
      this.rearm();
    }
    if (this.state === FLYING) {
      this.trails(dt);
      if (firing) this.shake = Math.max(this.shake, 0.3);
    }
    this.burn(dt);
    this.effects.update(dt);
    this.reactToEffects();
    this.updateBurst(dt);
    this.sound.update(dt, this.plane, firing, this.state === TITLE || this.state === FLYING,
      this.state === FLYING && this.defenses.missileWarning, this.burst, this.world.look.precip === "rain");
    this.shake *= Math.exp(-dt * 5);
    this.flash = Math.max(0, this.flash - dt * 2.5);
    this.updateCamera(dt);
  }

  reactToEffects() {
    const p = this.plane;
    for (const [kind, x, y, z, size] of this.effects.popEvents()) {
      const dist = dist3([x, y, z], [p.x, p.y, p.z]);
      if (kind === "impact") {
        this.sound.impact(dist);
        continue;
      }
      this.sound.explosion(dist, size);
      this.shake = Math.max(this.shake, size * 0.15 * Math.max(0, 1 - dist / 700));
      if (dist < 350) this.flash = Math.max(this.flash, 0.6 * (1 - dist / 350));
    }
  }

  updateBurst(dt) {
    const p = this.plane;
    const flying = this.state === FLYING && !p.onGround;
    const target = flying ? clamp((p.speed - C.BURST_START) / (C.BURST_FULL - C.BURST_START), 0, 1) : 0;
    const before = this.burst;
    this.burst += (target - this.burst) * Math.min(1, 2.5 * dt);
    if (before < 0.4 && this.burst >= 0.4) {
      this.sound.play("boom", 0.9);
      this.shake = Math.max(this.shake, 1.8);
    }
    if (this.burst > 0.05) this.shake = Math.max(this.shake, 0.35 * this.burst);
  }

  planeHit(amount) {
    const p = this.plane;
    const wasDamaged = p.health < C.PLANE_DAMAGED;
    p.health = Math.max(0, p.health - amount);
    this.sound.play("hit", 0.8);
    this.shake = Math.max(this.shake, 1.5 + amount * 0.05);
    this.flash = Math.max(this.flash, 0.25);
    for (let k = 0; k < 6; k++) {
      this.effects.flash(p.x + uniform(-4, 4), p.y + uniform(-1, 2), p.z + uniform(-4, 4), 1.2);
    }
    if (p.health <= 0) this.crash("¡Te han derribado!");
    else if (p.health < C.PLANE_DAMAGED && !wasDamaged) this.say("¡Daños graves! Vuelve a la base para reparar", 3.5);
  }

  /** Wingtip vapour in hard turns, smoke when damaged, and dust or spray when flying very low. */
  trails(dt) {
    const p = this.plane, world = this.world;
    if (p.health < C.PLANE_DAMAGED && Math.random() < dt * (p.health < 25 ? 25 : 12)) {
      const at = p.local(choice([-1, 1]) * 1.0, 0.2, 5.5);
      this.effects.puff(...at, uniform(1.5, 2.5), 2.5, randint(40, 70), 1);
    }
    if (p.onGround) return;
    if (Math.abs(p.roll) > rad(50) && p.speed > 130 && !world.sc.space) {
      for (const side of [-1, 1]) this.effects.puff(...p.local(side * WINGTIP, -0.2, 2), 0.6, 0.6, [240, 242, 248], 0);
    }
    if (world.sc.space) return;
    const ground = world.height(p.x, p.z);
    const above = p.y - ground;
    if (above < 30 && Math.random() < dt * 40 * (1 - above / 30)) {
      const kind = world.kindAt(p.x, p.z);
      const color = kind === "water" ? [236, 242, 248] : mix(world.tileAt(p.x, p.z).color, [228, 218, 200], 0.65);
      const [fx, , fz] = p.forward();
      const side = choice([-1, 1]) * uniform(5, 14), back = uniform(0, 10);
      const x = p.x + fz * side - fx * back, z = p.z - fx * side - fz * back;
      this.effects.puff(x, world.height(x, z) + 1, z, uniform(4, 8), 1.8, color, 7);
    }
  }

  fly(dt, roll, pitch, throttle) {
    const p = this.plane, world = this.world;
    const ground = world.height(p.x, p.z);
    const kind = world.kindAt(p.x, p.z);
    const groundOk = kind !== "water" && world.slope(p.x, p.z) < 0.15;
    let event = p.update(dt, roll, pitch, throttle, ground, groundOk);
    if (event !== "crash" && (this.hitsTerrain() || world.collides(p.x, p.y, p.z))) event = "crash";
    if (event === "crash") this.crash();
    else if (event === "landed") {
      this.say("¡Aterrizaje!");
      this.sound.play("touchdown", 0.7);
      this.shake = Math.max(this.shake, 0.6);
      for (const side of [-1, 1]) {
        const [x, , z] = p.local(side * 1.6, 0, 1.6);
        for (let k = 0; k < 4; k++) this.effects.puff(x, world.height(x, z) + 0.5, z, uniform(1.5, 3), 1.3, 215, 1);
      }
    }
  }

  /** Wingtips can clip walls and the ground even when the fuselage is clear. */
  hitsTerrain() {
    const p = this.plane;
    if (p.onGround) return false;
    for (const side of [-1, 1]) {
      const [x, y, z] = p.local(side * WINGTIP, 0, 1.5);
      if (y < this.world.height(x, z)) return true;
    }
    return false;
  }

  crash(title = "¡Te has estrellado!") {
    const p = this.plane;
    if (this.state === TITLE || this.state === OPTIONS) {
      this.restart(true);
      return;
    }
    this.state = CRASHED;
    this.crashTitle = title;
    this.messageTime = 0;
    this.aircraft -= 1;
    if (this.aircraft <= 0) this.saveRecords();
    this.flash = 1.0;
    this.shake = 4.0;
    this.effects.explosion(p.x, p.y, p.z, 26);
    this.effects.explosion(p.x, p.y + 4, p.z, 16);
  }

  destroyed(target) {
    this.score += target.points;
    const size = Math.max(10, target.radius * 2.2 + target.height * 0.3);
    this.effects.explosion(...target.center, size);
    if (target.mesh) wreck(target, target.mesh);
    if (this.world.targetsLeft === 0 && this.nextMissionIn === null) {
      const bonus = C.MISSION_BONUS + 5 * Math.max(0, Math.trunc(C.MISSION_PAR - this.missionTime));
      this.score += bonus;
      this.say(`¡Misión ${this.world.mission} cumplida en ${fmtTime(this.missionTime)}! +${bonus}`, 6.0);
      this.sound.play("chime", 0.8);
      this.newRecord = Records.update(this.recordKey, this.score, this.world.mission, this.missionTime) || this.newRecord;
      this.nextMissionIn = C.NEXT_MISSION_DELAY;
    } else {
      this.say(`¡${target.name.charAt(0).toUpperCase() + target.name.slice(1)} destruido! +${target.points}`);
    }
    if (target === this.locked) {
      this.locked = null;
      this.scanTimer = 0;
    }
  }

  scan(dt) {
    this.scanTimer -= dt;
    if (this.scanTimer > 0) return;
    this.scanTimer = 0.2;
    const p = this.plane;
    this.nearby = this.world.targetsNear(p.x, p.z, C.RADAR_RANGE);
    const [fx, fy, fz] = p.forward();
    const limit = Math.cos(rad(C.LOCK_CONE));
    const scored = [];
    for (const t of this.nearby) {
      if (!t.alive) continue;
      const [tx, ty, tz] = t.center;
      const vx = tx - p.x, vy = ty - p.y, vz = tz - p.z;
      const dist = Math.sqrt(vx * vx + vy * vy + vz * vz);
      if (dist > 150 && dist < C.LOCK_RANGE) {
        const cosAngle = (vx * fx + vy * fy + vz * fz) / dist;
        if (cosAngle > limit) scored.push([cosAngle, t]);
      }
    }
    scored.sort((a, b) => b[0] - a[0]);
    this.candidates = scored.map(([, t]) => t);
    if (!this.candidates.includes(this.locked)) {
      this.locked = this.candidates.length ? this.candidates[0] : null;
      if (this.locked) this.sound.play("lock", 0.45);
    }
  }

  cycleLock() {
    if (!this.candidates.length) return;
    const k = this.candidates.indexOf(this.locked);
    this.locked = this.candidates[k >= 0 ? (k + 1) % this.candidates.length : 0];
    this.sound.play("lock", 0.45);
  }

  onRunway() {
    const p = this.plane;
    return p.onGround && this.world.runway.contains(p.x, p.z);
  }

  rearm() {
    const p = this.plane;
    const full = this.gun.rounds === C.GUN_ROUNDS && this.launcher.count === C.MISSILES && p.fuel >= 0.999
      && this.bombs.count === C.BOMBS && this.rockets.count === C.ROCKETS && p.health >= 100 && this.flares === C.FLARES;
    if (this.onRunway() && p.speed < C.REARM_SPEED && !full) {
      this.gun.rounds = C.GUN_ROUNDS;
      this.launcher.count = C.MISSILES;
      this.bombs.count = C.BOMBS;
      this.rockets.count = C.ROCKETS;
      this.flares = C.FLARES;
      p.fuel = 1.0;
      p.health = 100.0;
      this.say("Repostado, rearmado y reparado");
      this.sound.play("chime", 0.6);
    }
  }

  burn(dt) {
    for (const t of this.nearby) {
      if (!t.alive && t.burn > 0) {
        t.burn -= dt;
        if (Math.random() < dt * 5) {
          this.effects.puff(t.x + uniform(-2, 2), t.y + t.height * 0.3, t.z + uniform(-2, 2),
            Math.max(4, t.radius), 4.0, randint(35, 60), 7);
        }
      }
    }
  }

  say(text, seconds = 2.5) {
    this.message = text;
    this.messageTime = seconds;
  }

  // --- Camera ---

  updateCamera(dt) {
    let mode = [FLYING, PAUSED, CRASHED].includes(this.state) ? this.cameraMode : "chase";
    if (mode === "weapon" && !this.weaponCamera(dt)) mode = this.cameraMode = "chase";
    if (mode !== "weapon") this.chaseCamera(dt);
    const cam = this.camera;
    cam.focal = cam.baseFocal * (1 - C.BURST_FOV * this.burst);
    if (this.shake > 0.02) {
      const s = Math.min(this.shake, 4.0) * 0.25;
      cam.x += uniform(-s, s);
      cam.y += uniform(-s, s);
      cam.z += uniform(-s, s);
      cam.roll += uniform(-s, s) * 0.01;
    }
    cam.prepare();
  }

  weaponCamera(dt) {
    const cam = this.camera;
    if (this.watch && this.projectiles().includes(this.watch)) {
      const [px, py, pz] = this.watch.pos;
      const [vx, vy, vz] = this.watch.vel;
      const speed = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1;
      const dx = vx / speed, dy = vy / speed, dz = vz / speed;
      cam.x = px - dx * 20 + dz * 5;
      cam.y = py - dy * 20 + 3;
      cam.z = pz - dz * 20 - dx * 5;
      cam.y = Math.max(cam.y, this.world.height(cam.x, cam.z) + 2);
      const tx = px + dx * 40, ty = py + dy * 40 - 4, tz = pz + dz * 40;
      cam.yaw = Math.atan2(tx - cam.x, tz - cam.z);
      cam.pitch = Math.atan2(ty - cam.y, Math.hypot(tx - cam.x, tz - cam.z));
      cam.roll = 0;
      this.watchHold = 1.8;
      return true;
    }
    this.watch = null;
    this.watchHold -= dt;
    return this.watchHold > 0;
  }

  chaseCamera(dt) {
    const p = this.plane, cam = this.camera;
    const diff = mod(p.yaw - this.camYaw + Math.PI, TAU) - Math.PI;
    this.camYaw = mod(this.camYaw + diff * Math.min(1, C.CAM_YAW_LAG * dt), TAU);
    const followPitch = p.pitch * 0.6;
    const back = C.CAM_DISTANCE * Math.cos(followPitch);
    cam.x = p.x - Math.sin(this.camYaw) * back;
    cam.z = p.z - Math.cos(this.camYaw) * back;
    cam.y = Math.max(this.world.height(cam.x, cam.z) + 3, p.y - C.CAM_DISTANCE * Math.sin(followPitch) + C.CAM_HEIGHT);
    cam.yaw = this.camYaw;
    cam.pitch = followPitch + rad(C.CAM_TILT);
    cam.roll = p.roll * C.CAM_ROLL_SHARE;
  }

  // --- Drawing ---

  /** Move the 3D models to match the game state. */
  syncScene() {
    const p = this.plane, world = this.world, f = this.fighter;
    f.group.visible = this.state !== CRASHED;
    place(f.group, p.x, p.y, p.z);
    f.group.rotation.set(p.pitch, -p.yaw, -p.roll, "YXZ");
    const glow = 0.4 + 1.6 * (p.fuel > 0 ? p.throttle : 0) + 1.5 * this.burst;
    for (const g of f.glows) g.scale.set(1, 1, glow);
    const stores = this.stores();
    f.stores.forEach((s, k) => (s.visible = stores[k]));
    const ground = world.height(p.x, p.z);
    f.gear.visible = p.onGround || (p.y - ground < 40 && p.speed < 95);

    // Shadow on the ground (or the flight deck) below the fighter
    const above = p.y - ground;
    this.shadow.visible = f.group.visible && above < 350;
    if (this.shadow.visible) {
      place(this.shadow, p.x, ground + 0.3, p.z);
      this.shadow.rotation.set(0, -p.yaw, 0);
      this.shadow.scale.set(Math.cos(p.roll), 1, Math.cos(p.pitch));
      this.shadow.material.opacity = 0.4 * (1 - above / 350);
    }

    for (const t of world.targets) {
      const u = t.mesh && t.mesh.userData;
      if (!u) continue;
      if (u.mount) {
        u.mount.yawG.rotation.y = -t.aimYaw;
        u.mount.pitchG.rotation.x = u.mount.fixedPitch ?? t.aimPitch;
      }
      if (u.spin) u.spin.rotation.y = this.time * 1.2 + t.x;
      if (u.blink) u.blink.visible = Math.trunc(this.time * 2) % 2 === 0;
    }

    const rw = world.runway;
    for (const light of this.base.papi) {
      const seen = deg(Math.atan2(p.y - rw.y, Math.max(1, Math.hypot(p.x - light.x, p.z - light.z))));
      const white = seen > C.GLIDE_SLOPE + light.offset;
      light.mesh.material.color.setRGB(white ? 1 : 1, white ? 0.95 : 0.04, white ? 0.85 : 0.03);
    }
    this.base.lights.visible = world.look.lightsOn;
  }

  draw() {
    const cam = this.camera, look = this.world.look;
    this.syncScene();
    cam.syncThree(this.cam3, C.WIDTH, C.HEIGHT);
    this.sky.follow(this.cam3);
    this.terrain.update(cam.x, cam.z, look.far);
    this.fx.update(this, cam.focal * this.dpr);

    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.hudCanvas.width, this.hudCanvas.height);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.drawHud();
    this.post.render(this.scene, this.cam3, this.settings.crt);
    this.crtOverlay.style.display = this.settings.crt ? "block" : "none";
  }

  drawHud() {
    const ctx = this.ctx, p = this.plane, world = this.world, look = world.look, hud = this.hud;
    if (this.flash > 0) {
      ctx.fillStyle = `rgba(255,245,225,${(200 * Math.min(1, this.flash)) / 255})`;
      ctx.fillRect(0, 0, C.WIDTH, C.HEIGHT);
    }
    if (this.state === OPTIONS) {
      if (this.menuReturn === TITLE) hud.text(FONT_BIG, C.TITLE, C.WHITE, [C.WIDTH / 2, C.HEIGHT * 0.1], true, C.WIDTH - 20);
      this.menu.draw(hud);
      return;
    }
    if (this.state === TITLE) {
      hud.title(this);
      return;
    }
    if (look.precip) hud.precip(this, look.precip);
    if (this.burst > 0.02) hud.burst(this);
    if (this.state === FLYING) {
      hud.sight(this);
      hud.navigation(this);
      hud.approach(this);
    }
    this.instruments.draw(ctx, p, world.height(p.x, p.z));
    if (this.instruments.visible) {
      this.minimap.draw(ctx, world, p, this.nearby, this.locked);
      this.radar.draw(ctx, p, this.nearby, this.locked, this.time, world.runway, this.defenses.missiles);
    }
    hud.status(this);
    if (this.state === PAUSED) {
      hud.overlay("PAUSA", ["P o Espacio: continuar", "O: opciones  ·  Q: volver al menú"]);
    } else if (this.gameOver) {
      const best = Records.get(this.recordKey);
      hud.overlay("FIN DE LA PARTIDA", [
        `${this.crashTitle.slice(1, -1)}. Puntos: ${this.score}  ·  misión ${world.mission}`,
        this.newRecord ? "¡Nuevo récord!" : `Récord: ${best.score}`,
        "Espacio o Esc: menú",
      ]);
    } else if (this.state === CRASHED) {
      const total = world.targets.length;
      const done = total - world.targetsLeft;
      const plural = this.aircraft === 1 ? "caza" : "cazas";
      hud.overlay(this.crashTitle, [`Puntos: ${this.score}  ·  misión ${world.mission}: ${done}/${total}`,
        `R: siguiente caza (te quedan ${this.aircraft} ${plural})`, "Esc: menú"]);
    }
  }
}

/** Free a model's geometries and textures (materials are shared and cached). */
function disposeGroup(group) {
  group.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material && o.material.map) o.material.map.dispose();
  });
}

function setFullscreen(on) {
  const isFull = Boolean(document.fullscreenElement);
  if (on === isFull) return;
  try {
    const result = on ? document.documentElement.requestFullscreen() : document.exitFullscreen();
    if (result && result.catch) result.catch(() => {});
  } catch (e) {
    // fullscreen not available: keep playing in the window
  }
}

// --- Start ---

const GAME_KEYS = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "Tab", "KeyW", "KeyS",
  "Enter", "Escape", "KeyM", "KeyX", "KeyF", "KeyC", "KeyI", "KeyN", "KeyO", "KeyP", "KeyQ", "KeyR"]);

function run() {
  const canvas = document.getElementById("game");
  C.WIDTH = Math.max(1, window.innerWidth);
  C.HEIGHT = Math.max(1, window.innerHeight);
  const game = new Game(canvas, document.getElementById("hud"), document.getElementById("crt"));
  const keys = new Set();

  window.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (GAME_KEYS.has(e.code)) e.preventDefault();
    game.sound.unlock();
    keys.add(e.code);
    if (!e.repeat) game.handleKey(e.code);
  });
  window.addEventListener("keyup", (e) => keys.delete(e.code));
  window.addEventListener("blur", () => keys.clear());
  window.addEventListener("resize", () => game.resize(window.innerWidth, window.innerHeight));
  document.addEventListener("fullscreenchange", () => {
    game.settings.fullscreen = Boolean(document.fullscreenElement);
  });

  const key = (code) => (keys.has(code) ? 1 : 0);
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    game.update(dt, key("ArrowRight") - key("ArrowLeft"), key("ArrowUp") - key("ArrowDown"),
      key("KeyW") - key("KeyS"), keys.has("Space"));
    game.draw();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  window.game = game;
}

run();
