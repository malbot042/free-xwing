// The player's fighter: the free-wing arcade flight model.
import { C, GRAVITY } from "./config.js";
import { SETTINGS } from "./storage.js";
import { TAU, clamp, deg, mod, rad } from "./util.js";

export class Plane {
  constructor() {
    this.reset(0, 0, 0, 250);
  }

  reset(x, z, yaw, altitude) {
    this.x = x;
    this.y = altitude;
    this.z = z;
    this.yaw = yaw;
    this.pitch = 0;
    this.roll = 0;
    this.speed = C.START_SPEED;
    this.throttle = C.START_THROTTLE;
    this.vy = 0;
    this.onGround = false;
    this.stalled = false;
    this.fuel = 1.0;
    this.health = 100.0;
  }

  get headingDeg() {
    return mod(deg(this.yaw), 360);
  }

  /** Unit vector along the nose. */
  forward() {
    const cp = Math.cos(this.pitch);
    return [Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp];
  }

  velocity() {
    const horizontal = this.speed * Math.cos(this.pitch);
    return [Math.sin(this.yaw) * horizontal, this.vy, Math.cos(this.yaw) * horizontal];
  }

  /** A point on the fighter, given in metres right, up and forward of its centre. */
  local(right, up, fwd) {
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    const sp = Math.sin(this.pitch), cp = Math.cos(this.pitch);
    const sr = Math.sin(this.roll), cr = Math.cos(this.roll);
    // roll about the nose, then pitch, then yaw
    const x1 = right * cr + up * sr, y1 = -right * sr + up * cr;
    const y2 = y1 * cp + fwd * sp, z2 = -y1 * sp + fwd * cp;
    return [this.x + x1 * cy + z2 * sy, this.y + y2, this.z - x1 * sy + z2 * cy];
  }

  /** Advance the flight model. Returns "crash", "landed" or null. */
  update(dt, rollIn, pitchIn, throttleIn, groundH, groundOk) {
    if (SETTINGS.invertPitch) pitchIn = -pitchIn;
    this.throttle = clamp(this.throttle + throttleIn * C.THROTTLE_RATE * dt, 0, 1);

    // Bank: the stick rolls the fighter, letting go levels the wings slowly
    const maxRoll = rad(C.MAX_ROLL);
    if (this.onGround) this.roll *= Math.max(0, 1 - 6 * dt);
    else if (rollIn) this.roll += rollIn * C.ROLL_RATE * dt;
    else this.roll -= this.roll * 1.3 * dt;
    this.roll = clamp(this.roll, -maxRoll, maxRoll);

    // Pitch: the stick raises or lowers the nose, letting go eases it back level
    if (pitchIn) this.pitch += pitchIn * C.PITCH_RATE * dt;
    else this.pitch -= this.pitch * 0.5 * dt;
    this.stalled = this.speed < C.STALL_SPEED && !this.onGround;
    if (this.stalled) this.pitch -= 0.7 * dt;
    const maxPitch = rad(C.MAX_PITCH);
    this.pitch = clamp(this.pitch, -maxPitch, maxPitch);
    if (this.onGround) this.pitch = this.speed >= C.TAKEOFF_SPEED ? Math.max(0, this.pitch) : 0;

    // Speed: the engine pulls toward a target, climbing costs speed and diving gains it
    if (this.fuel > 0) {
      this.fuel = Math.max(0, this.fuel - ((0.35 + 0.65 * this.throttle) / (C.FUEL_MINUTES * 60)) * dt);
    }
    let power = this.fuel > 0 ? this.throttle : 0;
    if (this.health < C.PLANE_DAMAGED) power *= 0.75;
    const idle = this.onGround || this.fuel <= 0 ? 0 : C.ENGINE_IDLE_SPEED;
    const target = idle + power * (C.ENGINE_FULL_SPEED - idle);
    const response = this.onGround ? C.GROUND_ENGINE_RESPONSE : C.ENGINE_RESPONSE;
    const engine = clamp((target - this.speed) * response, -C.ENGINE_MAX_DECEL, C.ENGINE_MAX_ACCEL);
    let accel = engine - GRAVITY * Math.sin(this.pitch);
    if (this.onGround) accel -= 1.0 + (this.throttle < 0.2 ? 5.0 : 0);
    const low = this.onGround ? 0 : C.MIN_SPEED;
    this.speed = clamp(this.speed + accel * dt, low, C.MAX_SPEED);

    // Turning: banked wings turn the fighter; on the ground the arrows steer
    if (this.onGround) this.yaw += rollIn * 0.6 * dt;
    else this.yaw += ((GRAVITY * Math.tan(this.roll)) / Math.max(this.speed, 15)) * C.TURN_GAIN * dt;
    this.yaw = mod(this.yaw, TAU);

    // Vertical speed: along the nose, minus height lost in steep turns and when too slow
    const lift = clamp((this.speed - C.STALL_SPEED * 0.6) / (C.STALL_SPEED * 0.4), 0, 1);
    this.vy = this.speed * Math.sin(this.pitch) - (1 - Math.cos(this.roll)) * 9 - (1 - lift) * 12;
    const horizontal = this.speed * Math.cos(this.pitch);
    this.x += Math.sin(this.yaw) * horizontal * dt;
    this.z += Math.cos(this.yaw) * horizontal * dt;
    this.y += this.vy * dt;

    return this.touchGround(groundH, groundOk);
  }

  touchGround(groundH, groundOk) {
    const floor = groundH + C.GROUND_CLEARANCE;
    if (this.y > floor) {
      this.onGround = false;
      return null;
    }
    if (!groundOk) return "crash";
    if (this.onGround) {
      this.y = floor;
      this.vy = 0;
      return null;
    }
    const gentle = this.vy > -C.LANDING_MAX_SINK && Math.abs(deg(this.roll)) < C.LANDING_MAX_ROLL;
    if (!gentle) return "crash";
    this.onGround = true;
    this.y = floor;
    this.vy = 0;
    this.pitch = Math.max(0, this.pitch);
    return "landed";
  }
}
