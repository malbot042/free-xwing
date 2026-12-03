// The game camera: where it is and where it looks, in game coordinates (x east, y up, z north;
// yaw 0 looks north and grows turning right). It projects points for the 2D HUD and keeps the
// three.js camera in step, so the HUD marks sit exactly on the 3D scene.
import { C } from "./config.js";

export const NEAR = 1.0;

export class Camera {
  constructor() {
    this.x = this.y = this.z = 0;
    this.yaw = this.pitch = this.roll = 0;
    this.resize(C.WIDTH, C.HEIGHT);
    this.prepare();
  }

  /** The FOV spans the shorter side of the window; the longer one sees more. */
  resize(width, height) {
    this.baseFocal = Math.min(width, height) / 2 / Math.tan((C.FOV * Math.PI) / 360);
    this.focal = this.baseFocal;
    this.center = [width / 2, height / 2];
  }

  prepare() {
    this.sinYaw = Math.sin(this.yaw);
    this.cosYaw = Math.cos(this.yaw);
    this.sinPitch = Math.sin(this.pitch);
    this.cosPitch = Math.cos(this.pitch);
    this.sinRoll = Math.sin(this.roll);
    this.cosRoll = Math.cos(this.roll);
  }

  /** A world-space offset in camera space: x right, y up, z forward. */
  rotate(dx, dy, dz) {
    const x1 = dx * this.cosYaw - dz * this.sinYaw;
    const z1 = dx * this.sinYaw + dz * this.cosYaw;
    const y2 = dy * this.cosPitch - z1 * this.sinPitch;
    const z2 = dy * this.sinPitch + z1 * this.cosPitch;
    const x3 = x1 * this.cosRoll - y2 * this.sinRoll;
    const y3 = x1 * this.sinRoll + y2 * this.cosRoll;
    return [x3, y3, z2];
  }

  toCam(x, y, z) {
    return this.rotate(x - this.x, y - this.y, z - this.z);
  }

  toScreen(p) {
    return [this.center[0] + (this.focal * p[0]) / p[2], this.center[1] - (this.focal * p[1]) / p[2]];
  }

  /** [screen point, depth], or null when the point is behind the camera. */
  project(x, y, z) {
    const p = this.toCam(x, y, z);
    if (p[2] < NEAR) return null;
    return [this.toScreen(p), p[2]];
  }

  /** Copy this camera into a three.js PerspectiveCamera (game z north is three.js -z). */
  syncThree(cam3, width, height) {
    cam3.position.set(this.x, this.y, -this.z);
    cam3.rotation.set(this.pitch, -this.yaw, -this.roll, "YXZ");
    const fov = (2 * Math.atan(height / 2 / this.focal) * 180) / Math.PI;
    if (cam3.fov !== fov || cam3.aspect !== width / height) {
      cam3.fov = fov;
      cam3.aspect = width / height;
      cam3.updateProjectionMatrix();
    }
  }
}
