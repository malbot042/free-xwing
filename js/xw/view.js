// The 3D view of the combat simulation: sky and ground of each scene, fighters, capital ships,
// asteroids, rings, data containers, laser bolts, torpedoes and particles, and the chase camera.
// Simulation coordinates (x, y horizontal, z altitude) map to three.js as (x, z, y); the shared
// effect layers take "game" coordinates (x, up, -y).
import * as THREE from 'three';
import { BoxLayer, PointLayer } from '../fx.js';
import { glowMat, mat } from '../models.js';
import { Sky } from '../sky.js';
import { FAC, ROSTER, SCENES } from './data.js';
import { buildCapital, buildCraft, rockGeometry } from './models.js';
import { G, capH, floorAt, floorBase, scene, sim, viewShip } from './sim.js';
import { clamp, hash, mulberry, pick, rand, wrap } from './util.js';

export const CK = { fovs: [0.95, 1.3, 1.65, 2.0], big: 1.6, back: 62, up: 15 };
export const CAM = { x: 0, y: 0, z: 0, a: 0, p: 0, r: 0, vp: 0, ok: false };

const GLC = { b: [90, 170, 255], o: [255, 140, 40], g: [90, 255, 110], r: [255, 70, 50], y: [255, 230, 140], w: [255, 255, 255], p: [200, 120, 255] };
const hexCache = new Map();
/** '#rrggbb' or 'r,g,b' as [r, g, b]. */
export function rgb(c) {
  let v = hexCache.get(c);
  if (!v) {
    if (c[0] === '#') v = [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
    else v = c.split(',').map(Number);
    hexCache.set(c, v);
  }
  return v;
}
const T3 = (x, y, z) => new THREE.Vector3(x, z, y);

// --- chase camera (xwing's, closer to the ship) ---

// --- alternative views: ahead of the ship (front) and of the radar contact (target) ---

/** The fighter the radar is pointing at: the locked target, or the nearest enemy. */
function viewTarget(p) {
  if (p.target && p.target.alive) return p.target;
  let best = null, bd = 1e9;
  for (const e of sim.ents) {
    if (!e.alive || e === p || e.side === p.side) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}

/** Camera in front of the fighter, looking back at it. */
function frontView(p) {
  const ca = Math.cos(p.a), sa = Math.sin(p.a), cp = Math.cos(p.pitch || 0), sp = Math.sin(p.pitch || 0);
  const r = (p.roll || 0) + (p.bank || 0), cr = Math.cos(r), sr = Math.sin(r);
  const fx = ca * cp, fy = sa * cp, fz = sp;
  const u0x = -ca * sp, u0y = -sa * sp, u0z = cp, r0x = -sa, r0y = ca;
  const ux = u0x * cr + r0x * sr, uy = u0y * cr + r0y * sr, uz = u0z * cr;
  const D = 55, H = 10;
  CAM.x = p.x + fx * D + ux * H;
  CAM.y = p.y + fy * D + uy * H;
  CAM.z = p.z + fz * D + uz * H;
  CAM.z = Math.max(CAM.z, floorAt(CAM.x, CAM.y) + 10);
  CAM.a = wrap(p.a + Math.PI);
  CAM.p = CAM.vp = -(p.pitch || 0);
  CAM.r = -r;
  CAM.ok = true;
}

/** Camera beyond the radar contact, looking back at it (and at your fighter behind it). */
function targetView(p) {
  const t = viewTarget(p);
  if (!t) return false;
  const tx = t.x, ty = t.y, tz = t.kind === 'cap' ? 8 : (t.z || 0);
  const ang = Math.atan2(p.y - ty, p.x - tx); // target → player
  const R = Math.max(70, (t.t ? t.t.r : t.R || 24) * 7);
  CAM.x = tx - Math.cos(ang) * R;
  CAM.y = ty - Math.sin(ang) * R;
  CAM.z = tz + R * 0.35;
  CAM.z = Math.max(CAM.z, floorAt(CAM.x, CAM.y) + 12);
  const dx = tx - CAM.x, dy = ty - CAM.y, dz = tz - CAM.z;
  const yaw2d = Math.atan2(dx, CAM.y - ty);
  CAM.a = wrap(yaw2d - Math.PI / 2);
  CAM.p = CAM.vp = Math.atan2(dz, Math.hypot(dx, dy));
  CAM.r = 0;
  CAM.ok = true;
  return true;
}

export function updateChase(dt) {
  const p = viewShip();
  if (!p) { CAM.ok = false; return; }
  if (p.alive && G.camMode === 'front') { frontView(p); return; }
  if (p.alive && G.camMode === 'target') {
    if (targetView(p)) return;
    G.camMode = 'chase'; CAM.ok = false;
  }
  if (!p.alive && CAM.ok) return; // nobody to follow: the camera stays where the ship fell
  if (!CAM.ok) { CAM.a = p.a; CAM.p = p.pitch; CAM.r = p.roll || 0; CAM.ok = true; CAM.flips = p.flips || 0; CAM.ship = p; }
  if (CAM.ship !== p) { CAM.ship = p; CAM.flips = p.flips || 0; }
  // the fighter rewrote its attitude past the vertical (see shipPhysics): rewrite the camera's too
  if ((CAM.flips || 0) > (p.flips || 0)) CAM.flips = p.flips || 0;
  while ((CAM.flips || 0) < (p.flips || 0)) { CAM.a = wrap(CAM.a + Math.PI); CAM.p = Math.PI - CAM.p; CAM.r += Math.PI; CAM.flips = (CAM.flips || 0) + 1; }
  const k = 1 - Math.exp(-3.5 * dt);
  CAM.a = wrap(CAM.a + wrap(p.a - CAM.a) * k);
  CAM.p += (p.pitch - CAM.p) * k;
  CAM.r += ((p.roll || 0) - CAM.r) * (1 - Math.exp(-6 * dt));
  const cp = Math.cos(CAM.p), fx = Math.cos(CAM.a) * cp, fy = Math.sin(CAM.a) * cp, fz = Math.sin(CAM.p);
  CAM.x = p.x - fx * CK.back;
  CAM.y = p.y - fy * CK.back;
  CAM.z = p.z - fz * CK.back + CK.up;
  CAM.vp = CAM.p - Math.atan2(CK.up, CK.back + 900);
}

/** Copy the chase camera into the game camera (which the HUD projects with). */
export function applyCamera(cam, width, fovI, shake = 0) {
  const p = viewShip();
  cam.x = CAM.x + rand(-shake, shake) * 0.25;
  cam.y = CAM.z + rand(-shake, shake) * 0.25;
  cam.z = -CAM.y;
  cam.yaw = Math.atan2(Math.cos(CAM.a), -Math.sin(CAM.a));
  cam.pitch = CAM.vp;
  const chase = !G.camMode || G.camMode === 'chase';
  cam.roll = CAM.r + (chase && p && p.alive ? (p.bank || 0) * 0.2 : 0);
  const fov = CK.fovs[clamp(fovI | 0, 0, CK.fovs.length - 1)];
  cam.focal = cam.baseFocal = width / 2 / Math.tan(fov / 2);
  cam.prepare();
}

/** A fighter's orientation in three.js: its right, up and back axes from heading, pitch and roll. */
const _m = new THREE.Matrix4(), _r = new THREE.Vector3(), _u = new THREE.Vector3(), _b = new THREE.Vector3();
export function orient(obj, a, pitch, roll) {
  const ca = Math.cos(a), sa = Math.sin(a), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
  const f = [ca * cp, sa * cp, sp], r0 = [-sa, ca, 0], u0 = [-ca * sp, -sa * sp, cp];
  const rt = [r0[0] * cr - u0[0] * sr, r0[1] * cr - u0[1] * sr, -u0[2] * sr];
  const up = [u0[0] * cr + r0[0] * sr, u0[1] * cr + r0[1] * sr, u0[2] * cr];
  _r.set(rt[0], rt[2], rt[1]);
  _u.set(up[0], up[2], up[1]);
  _b.set(-f[0], -f[2], -f[1]);
  obj.quaternion.setFromRotationMatrix(_m.makeBasis(_r, _u, _b));
}

// --- textures ---

function canvasTex(w, h, draw, repeat = false) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function blobs(x, rng, w, h, n, cols, rx, ry, a = 0.5) {
  for (let i = 0; i < n; i++) {
    x.globalAlpha = a;
    x.fillStyle = cols[(rng() * cols.length) | 0];
    x.beginPath();
    x.ellipse(rng() * w, rng() * h, rx * (0.3 + rng()), ry * (0.3 + rng()), rng() * 3, 0, 6.283);
    x.fill();
  }
  x.globalAlpha = 1;
}

/** Surface of a planet or moon, wrapped around a sphere. */
function planetTexture(b, seed) {
  const rng = mulberry(seed * 977 + 13);
  return canvasTex(256, 128, (x, w, h) => {
    if (b.type === 'gas') {
      const pal = b.pal;
      let y = 0;
      while (y < h) {
        const bh = 3 + rng() * 10;
        x.fillStyle = pal[(rng() * pal.length) | 0];
        x.beginPath();
        x.moveTo(0, y);
        for (let k = 0; k <= 16; k++) x.lineTo((k / 16) * w, y + Math.sin(k * 1.3 + rng() * 2) * bh * 0.3);
        x.lineTo(w, y + bh);
        x.lineTo(0, y + bh);
        x.fill();
        y += bh;
      }
      blobs(x, rng, w, h, 30, pal, 10, 2, 0.5);
    } else if (b.type === 'desert') {
      x.fillStyle = '#d8b07a'; x.fillRect(0, 0, w, h);
      blobs(x, rng, w, h, 120, ['#b88a56', '#ecc898', '#9a7446'], 14, 6, 0.45);
    } else if (b.type === 'ice') {
      x.fillStyle = '#dfe8f2'; x.fillRect(0, 0, w, h);
      blobs(x, rng, w, h, 100, ['#a8bcd4', '#ffffff'], 12, 5, 0.5);
    } else if (b.type === 'forest') {
      x.fillStyle = '#3c6a3a'; x.fillRect(0, 0, w, h);
      blobs(x, rng, w, h, 100, ['#2a4e2c', '#5a8a4a'], 12, 7, 0.5);
      blobs(x, rng, w, h, 10, ['#5a7a9a'], 6, 4, 0.6);
      blobs(x, rng, w, h, 40, ['#ffffff'], 14, 2, 0.45);
    } else {
      x.fillStyle = b.col || '#a8a49c'; x.fillRect(0, 0, w, h);
      blobs(x, rng, w, h, 30, ['#7a766e', '#c8c4bc'], 6, 6, 0.4);
    }
  });
}

// --- the view ---

export class View {
  constructor(scene) {
    this.scene = scene;
    this.sky = new Sky(scene);
    this.ground = new THREE.Group();
    scene.add(this.ground);
    this.ships = new Map();
    this.caps = new Map();
    this.rockMesh = new THREE.InstancedMesh(rockGeometry(), new THREE.MeshLambertMaterial({ flatShading: true }), 1500);
    this.rockMesh.count = 0;
    this.rockMesh.frustumCulled = false;
    this.rockMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.rockMesh);
    this.smoke = new PointLayer(scene, false);
    this.glow = new PointLayer(scene, true);
    this.dust = new PointLayer(scene, true);
    const boltMat = new THREE.MeshBasicMaterial({ blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false });
    this.bolts = new BoxLayer(scene, boltMat);
    this.bolts.mesh.renderOrder = 4;
    this.bodies = new BoxLayer(scene, new THREE.MeshLambertMaterial({ flatShading: true }));
    this.gateMeshes = [];
    this.pickMeshes = [];
    this.shield = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10),
      new THREE.MeshBasicMaterial({ color: 0x7fd0ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.nebula = new THREE.Group();
    scene.add(this.nebula);
    this.deco = [];
    this.sceneId = null;
  }

  /** Build the sky and ground for the current scene. */
  setScene(sc, skyA = 0) {
    const key = sc.id + ':' + skyA.toFixed(2);
    if (this.sceneId === key) return;
    this.sceneId = key;
    const space = sc.sky === 'space';
    const az = (a) => (Math.atan2(Math.cos(a), -Math.sin(a)) * 180) / Math.PI;
    const deg = (r) => (r * 180) / Math.PI;
    const top = space ? [2, 3, 9] : rgb(sc.sky[0]), haze = space ? [4, 5, 12] : rgb(sc.sky[2]);
    const planets = sc.bodies.map((b, i) => ({
      az: az(b.a + skyA), el: deg(b.e), size: deg(b.r), map: planetTexture(b, i + sc.id.length * 7),
      ring: b.ring ? rgb(b.ring) : null, spin: i,
    }));
    const look = {
      sc: { planets }, skyTop: top, haze, fogStart: space ? 4000 : 1400, far: space ? 9500 : 6000,
      sunAz: az(sc.sun.a + skyA), sunEl: deg(sc.sun.e), sunColor: rgb(sc.sun.col), sunIntensity: space ? 3.2 : 2.4,
      hemiSky: space ? [80, 90, 120] : rgb(sc.sky[1]), hemiGround: space ? [20, 20, 30] : [60, 50, 50], hemiIntensity: space ? 0.5 : 1,
      stars: space, night: false, timeOfDay: 'espacio', weather: 'despejado', planetsVisible: true,
    };
    this.look = look;
    this.sky.apply(look);
    // nebulae: two faint coloured clouds in deep space
    this.nebula.clear();
    if (space && sc.neb) {
      for (const [a, e, col, s] of [[1.1 + skyA, 0.15, [200, 120, 255], 0.9], [3.9 + skyA, -0.2, [90, 170, 255], 0.7]]) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({
          map: canvasTex(128, 128, (x, w) => {
            const g = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
            g.addColorStop(0, `rgba(${col},${0.5})`); g.addColorStop(1, 'rgba(0,0,0,0)');
            x.fillStyle = g; x.fillRect(0, 0, w, w);
          }), blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true, opacity: 0.22 * sc.neb,
        }));
        const d = new THREE.Vector3(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e));
        sp.position.copy(d.multiplyScalar(30000));
        sp.scale.setScalar(30000 * s);
        sp.renderOrder = -9;
        this.nebula.add(sp);
      }
    }
    this.buildGround(sc);
  }

  buildGround(sc) {
    this.ground.clear();
    this.groundCells = null;
    if (!sc.ground) return;
    const fl = sc.floor;
    if (sc.ground === 'ds') {
      const tex = canvasTex(512, 512, (x, w) => {
        const rng = mulberry(5), n = 4, s = w / n;
        for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
          x.fillStyle = ['#3e424a', '#4e525a', '#6c7078', '#7a7e86', '#585c64'][(rng() * 5) | 0];
          x.fillRect(i * s, j * s, s, s);
          x.fillStyle = 'rgba(255,255,255,0.05)';
          x.fillRect(i * s + 10, j * s + 10, s * 0.4, s * 0.25);
        }
        x.strokeStyle = '#181a20'; x.lineWidth = 4;
        for (let k = 0; k <= n; k++) { x.beginPath(); x.moveTo(k * s, 0); x.lineTo(k * s, w); x.moveTo(0, k * s); x.lineTo(w, k * s); x.stroke(); }
      }, true);
      tex.repeat.set(9000 / 640, 20000 / 640);
      for (const side of [-1, 1]) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(9000, 20000).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: tex }));
        m.position.set(0, fl, side * (60 + 10000));
        this.ground.add(m);
      }
      if (sc.trench) {
        const wallTex = tex.clone();
        wallTex.repeat.set(9000 / 320, 100 / 320);
        wallTex.needsUpdate = true;
        const floorTex = tex.clone();
        floorTex.repeat.set(9000 / 640, 120 / 640);
        floorTex.needsUpdate = true;
        const floorM = new THREE.Mesh(new THREE.PlaneGeometry(9000, 120).rotateX(-Math.PI / 2),
          new THREE.MeshLambertMaterial({ map: floorTex, color: 0x707070, emissive: 0x0e0f12 }));
        floorM.position.set(0, fl - 100, 0);
        this.ground.add(floorM);
        for (const side of [-1, 1]) {
          const wall = new THREE.Mesh(new THREE.PlaneGeometry(9000, 100), new THREE.MeshLambertMaterial({
            map: wallTex, side: THREE.DoubleSide, color: side < 0 ? 0xc0c4cc : 0x9a9ea8, emissive: 0x1a1c20 }));
          wall.position.set(0, fl - 50, side * 60);
          this.ground.add(wall);
        }
      }
      this.groundCells = { kind: 'ds', cell: 160, snap: 640 };
    } else if (sc.ground === 'snow') {
      const tex = canvasTex(512, 512, (x, w) => {
        x.fillStyle = '#dfe8f2'; x.fillRect(0, 0, w, w);
        blobs(x, mulberry(3), w, w, 120, ['#b4c2d2', '#ffffff', '#c8d4e2'], 30, 12, 0.5);
      }, true);
      tex.repeat.set(30, 30);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(24000, 24000).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: tex }));
      m.position.y = fl;
      this.ground.add(m);
      this.groundCells = { kind: 'snow', cell: 200, snap: 800 };
    } else if (sc.ground === 'clouds') {
      const tex = canvasTex(512, 512, (x, w) => {
        x.fillStyle = '#e0a070'; x.fillRect(0, 0, w, w);
        blobs(x, mulberry(9), w, w, 160, ['#f8d0a4', '#fae0c0', '#c47050'], 50, 30, 0.35);
      }, true);
      tex.repeat.set(24, 24);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(24000, 24000).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: tex }));
      m.position.y = fl;
      this.ground.add(m);
      this.groundCells = { kind: 'clouds', cell: 700, snap: 1000 };
    }
    this.groundDetail = new THREE.Group();
    this.ground.add(this.groundDetail);
    this.detailKey = null;
  }

  /** Towers, rocks or cloud banks near the camera (rebuilt as it moves). */
  updateGroundDetail() {
    const gc = this.groundCells;
    if (!gc) return;
    const sc = scene(), fl = floorBase();
    // the ground follows the camera in steps of its texture, so it looks endless
    const sx = Math.round(CAM.x / gc.snap) * gc.snap, sy = Math.round(CAM.y / gc.snap) * gc.snap;
    for (const m of this.ground.children) if (m !== this.groundDetail) { m.position.x = sx; if (gc.kind !== 'ds') m.position.z = sy; }
    const C = gc.cell, key = Math.floor(CAM.x / C) + ',' + Math.floor(CAM.y / C);
    if (key === this.detailKey) return;
    this.detailKey = key;
    this.groundDetail.clear();
    const R0 = gc.kind === 'clouds' ? 3400 : 1800;
    const cx0 = Math.floor((CAM.x - R0) / C), cx1 = Math.floor((CAM.x + R0) / C);
    const cy0 = Math.floor((CAM.y - R0) / C), cy1 = Math.floor((CAM.y + R0) / C);
    const boxes = [], lights = [], puffs = [];
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
      if (gc.kind === 'ds') {
        const Y = cy * C; if (sc.trench && Y < 60 && Y + C > -60) continue;
        const h = hash(cx * 7 + 3, cy * 11 + 5);
        if (h < 0.05) { const th = 25 + hash(cx, cy) * 60; boxes.push([cx * C + C / 2, cy * C + C / 2, th, 30]); lights.push([cx * C + C / 2, cy * C + C / 2, fl + th + 4]); }
      } else if (gc.kind === 'snow') {
        const h = hash(cx * 5 + 1, cy * 9 + 2);
        if (h < 0.08) boxes.push([cx * C + hash(cx, cy + 1) * C, cy * C + hash(cx + 1, cy) * C, 6 + h * 80, 10 + h * 120]);
      } else {
        const h = hash(cx * 13 + 2, cy * 17 + 9);
        if (h < 0.3) {
          const z = (hash(cx + 9, cy + 4) - 0.5) * 2 * 320, X = cx * C + hash(cx + 5, cy) * C, Y = cy * C + hash(cx, cy + 5) * C;
          for (let k = 0; k < 4; k++) puffs.push([X + (hash(cx + k, cy) - 0.5) * 300, Y + (hash(cx, cy + k) - 0.5) * 300, z + (hash(cx + k, cy + k) - 0.5) * 60, 80 + h * 160]);
        }
      }
    }
    // lights in the trench walls
    if (gc.kind === 'ds' && sc.trench) {
      for (let k = Math.floor((CAM.x - R0) / 90); k < (CAM.x + R0) / 90; k++) for (const sy of [-1, 1]) {
        if (hash(k * 3, sy) < 0.3) lights.push([k * 90, sy * 59, fl - 30 - hash(k, sy) * 50]);
      }
    }
    const inst = (geo, material, list, f) => {
      if (!list.length) return;
      const im = new THREE.InstancedMesh(geo, material, list.length);
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
      list.forEach((it, i) => { f(it, p, s); im.setMatrixAt(i, m4.compose(p, q, s)); });
      this.groundDetail.add(im);
    };
    if (gc.kind === 'ds') {
      inst(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), mat([80, 84, 92]), boxes, ([x, y, h, w], p, s) => { p.set(x, fl, y); s.set(w, h, w); });
      inst(new THREE.SphereGeometry(1.5, 6, 4), glowMat([255, 200, 120]), lights, ([x, y, z], p, s) => { p.set(x, z, y); s.set(1, 1, 1); });
    } else if (gc.kind === 'snow') {
      inst(new THREE.IcosahedronGeometry(1, 0), mat([90, 100, 118]), boxes, ([x, y, h, w], p, s) => { p.set(x, fl, y); s.set(w * 0.4, h * 0.3, w * 0.3); });
    } else {
      inst(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ color: 0xfbe0c0, transparent: true, opacity: 0.55, depthWrite: false }), puffs,
        ([x, y, z, r], p, s) => { p.set(x, z, y); s.set(r, r * 0.35, r * 0.8); });
    }
  }

  /** Remove every entity model (a new game is starting). */
  reset() {
    for (const v of this.ships.values()) this.scene.remove(v.group);
    for (const v of this.caps.values()) this.scene.remove(v.group);
    this.ships.clear();
    this.caps.clear();
    for (const m of this.gateMeshes) this.scene.remove(m);
    for (const m of this.pickMeshes) this.scene.remove(m);
    this.gateMeshes = [];
    this.pickMeshes = [];
    this.clearDeco();
  }

  clearDeco() {
    for (const d of this.deco) this.scene.remove(d.model.group);
    this.deco = [];
  }

  /** Fighters crossing the view behind the menus. */
  updateDeco(dt) {
    if (this.deco.length < 5 && Math.random() < dt * 1.2) {
      const fac = Math.random() < 0.5 ? 'lib' : 'dom', id = pick(ROSTER[fac]);
      const model = buildCraft(id);
      this.scene.add(model.group);
      const side = Math.random() < 0.5 ? 1 : -1, d = rand(300, 700), a = CAM.a + side * 1.6;
      const x = CAM.x + Math.cos(CAM.a) * d + Math.cos(a) * 900, y = CAM.y + Math.sin(CAM.a) * d + Math.sin(a) * 900;
      this.deco.push({ id, model, x, y, z: CAM.z + rand(-120, 80), a: a + Math.PI + rand(-0.3, 0.3), v: rand(120, 220), t: 0 });
    }
    for (const d of this.deco) {
      d.t += dt;
      d.x += Math.cos(d.a) * d.v * dt;
      d.y += Math.sin(d.a) * d.v * dt;
      d.model.group.position.copy(T3(d.x, d.y, d.z));
      d.model.group.scale.setScalar(CK.big);
      orient(d.model.group, d.a, 0, Math.sin(d.t * 0.8) * 0.4);
      for (const gl of d.model.glows) gl.scale.set(1, 1, 1.6);
    }
    this.deco = this.deco.filter((d) => {
      if (d.t < 14) return true;
      this.scene.remove(d.model.group);
      return false;
    });
  }

  /** Match every model to the simulation. */
  sync(focal, inFlight = true) {
    // behind the menus only the scene and the passing fighters show, not the last game
    const none = [];
    const { ents, shots, torps, parts, fx, rocks, gates, pickups, player } = inFlight ? sim
      : { ents: none, shots: none, torps: none, parts: sim.parts, fx: sim.fx, rocks: none, gates: none, pickups: none, player: null };
    const seen = new Set();
    for (const e of ents) {
      if (!e.alive) continue;
      seen.add(e);
      if (e.kind === 'ship') {
        let v = this.ships.get(e);
        if (!v) {
          v = buildCraft(e.id);
          this.scene.add(v.group);
          this.ships.set(e, v);
        }
        const big = e === player ? 1 : CK.big;
        v.group.position.copy(T3(e.x, e.y, e.z));
        v.group.scale.setScalar(big);
        const ease = (p) => p * p * (3 - 2 * p);
        const barrel = e.rollT ? ease(1 - e.rollT / 0.8) * 6.283 * e.rollDir : 0;
        orient(v.group, e.a, e.pitch || 0, (e.roll || 0) + (e.bank || 0) + barrel);
        for (const gl of v.glows) gl.scale.set(1, 1, 0.4 + (e.th || 0) * 2.2);
      } else if (e.kind === 'cap') {
        let v = this.caps.get(e);
        if (!v) {
          v = buildCapital(e, capH(e));
          this.scene.add(v.group);
          this.caps.set(e, v);
        }
        v.group.position.copy(T3(e.x, e.y, 0));
        v.group.rotation.y = -e.a;
        e.gens.forEach((g, i) => { v.gens[i].visible = g.hp > 0; });
        e.turrets.forEach((t, i) => { v.turrets[i].visible = t.hp > 0; v.turrets[i].rotation.y = -(t.a - e.a); });
      }
    }
    for (const [e, v] of this.ships) if (!seen.has(e)) { this.scene.remove(v.group); this.ships.delete(e); }
    for (const [e, v] of this.caps) if (!seen.has(e)) { this.scene.remove(v.group); this.caps.delete(e); }

    // shield flash around your fighter
    const p = inFlight ? viewShip() : null;
    if (p && p.alive && p.shFlash > 0) {
      if (!this.shield.parent) this.scene.add(this.shield);
      this.shield.position.copy(T3(p.x, p.y, p.z));
      this.shield.scale.setScalar(p.t.r * 1.3);
      this.shield.material.opacity = p.shFlash * 0.25;
    } else if (this.shield.parent) this.scene.remove(this.shield);

    // asteroids
    const rm = this.rockMesh, n = Math.min(rocks.length, 1500), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), c = new THREE.Color();
    const axis = new THREE.Vector3(0.3, 1, 0.2).normalize();
    for (let i = 0; i < n; i++) {
      const r = rocks[i];
      q.setFromAxisAngle(axis, r.a);
      s.setScalar(r.r * 0.85);
      rm.setMatrixAt(i, m4.compose(T3(r.x, r.y, r.z), q, s));
      const k = r.shade * (r.hit > 0 ? 1.6 : 1);
      rm.setColorAt(i, c.setRGB(Math.min(1, 0.36 * k), Math.min(1, 0.32 * k), Math.min(1, 0.28 * k), THREE.SRGBColorSpace));
    }
    rm.count = n;
    rm.instanceMatrix.needsUpdate = true;
    if (rm.instanceColor) rm.instanceColor.needsUpdate = true;

    // training rings: the current one bright, the next ones faint
    const gi = G.impl && G.impl.gi != null ? G.impl.gi : 0;
    while (this.gateMeshes.length < gates.length) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 6, 40), glowMat([255, 210, 58], true));
      this.scene.add(ring);
      this.gateMeshes.push(ring);
    }
    this.gateMeshes.forEach((ring, i) => {
      const g = gates[i];
      ring.visible = !!g && g.i >= gi;
      if (!ring.visible) return;
      ring.position.copy(T3(g.x, g.y, g.z || 0));
      ring.scale.setScalar(g.r);
      const nx = gates[i + 1] || gates[i - 1];
      if (nx) ring.lookAt(T3(nx.x, nx.y, nx.z || 0));
      ring.material.opacity = g.i === gi ? 1 : 0.3;
    });

    // data containers
    while (this.pickMeshes.length < pickups.length) {
      const box = new THREE.Mesh(new THREE.BoxGeometry(10, 6, 6), mat([200, 168, 72], { emissive: [80, 60, 10] }));
      this.scene.add(box);
      this.pickMeshes.push(box);
    }
    this.pickMeshes.forEach((box, i) => {
      const pk = pickups[i];
      box.visible = !!pk && !pk.got;
      if (box.visible) { box.position.copy(T3(pk.x, pk.y, pk.z || 0)); box.rotation.y = pk.a; }
    });

    // particles, glows, bolts, torpedoes
    const look = this.look;
    for (const layer of [this.smoke, this.glow, this.dust]) {
      const u = layer.material.uniforms;
      u.focal.value = focal;
      u.fogNear.value = look.fogStart;
      u.fogFar.value = look.far;
      u.fogColor.value.setRGB(look.haze[0] / 255, look.haze[1] / 255, look.haze[2] / 255, THREE.SRGBColorSpace);
      layer.begin();
    }
    const G3 = (x, y, z) => [x, z, -y]; // simulation → game coordinates for the effect layers
    for (const pt of parts) {
      const col = rgb(pt.col), lum = (col[0] + col[1] + col[2]) / 765, a = clamp(pt.life / pt.max, 0, 1);
      (lum > 0.45 ? this.glow : this.smoke).add(...G3(pt.x, pt.y, pt.z), pt.size * 1.6 + (lum > 0.45 ? 0 : 3), col, a * (lum > 0.45 ? 0.8 : 1));
    }
    for (const f of fx) {
      const k = f.life / f.max;
      if (f.type === 'glow') this.glow.add(...G3(f.x, f.y, f.z || 0), f.r * 2 * (0.6 + 0.4 * k), GLC[f.g] || GLC.w, k);
      else if (f.type === 'ring') this.glow.add(...G3(f.x, f.y, f.z || 0), f.r * 2 * (1 - k * k), [255, 220, 160], k * 0.3);
    }
    this.bolts.begin();
    this.bodies.begin();
    for (const sh of shots) {
      const len = sh.len * 1.6;
      this.bolts.add(...G3(sh.x, sh.y, sh.z), [sh.vx, sh.vz || 0, -sh.vy], len, 0.45 * sh.w + 0.2, rgb(sh.col));
    }
    for (const t of torps) {
      this.glow.add(...G3(t.x, t.y, t.z), 9, GLC[t.d.gl], 1);
      this.bodies.add(...G3(t.x, t.y, t.z), [t.vx, t.vz || 0, -t.vy], 2.4, 0.4, [200, 204, 210]);
    }
    // space dust (or snow) near the camera: a sense of speed
    const sc = scene(), snow = sc.ground === 'snow', dustCol = snow ? [255, 255, 255] : sc.ground === 'clouds' ? [255, 240, 224] : [138, 144, 168];
    const C = 120;
    for (let cy = Math.floor((CAM.y - 600) / C); cy <= Math.floor((CAM.y + 600) / C); cy++) {
      for (let cx = Math.floor((CAM.x - 600) / C); cx <= Math.floor((CAM.x + 600) / C); cx++) {
        for (let k = 0; k < (snow ? 4 : 2); k++) {
          const fall = snow ? G.t * 30 : 0;
          const z = Math.floor((CAM.z + fall) / 150 + k - 0.5) * 150 + ((hash(cx * 7 + k, cy * 3) * 150 - (fall % 150) + 150) % 150);
          const x = cx * C + hash(cx + 3, cy + k) * C, y = cy * C + hash(cx + k, cy + 5) * C;
          const d = Math.hypot(x - CAM.x, y - CAM.y, z - CAM.z);
          if (d > 600) continue;
          this.dust.add(...G3(x, y, z), snow ? 1.2 : 0.8, dustCol, clamp(1 - d / 600, 0, 1) * 0.8);
        }
      }
    }
    for (const layer of [this.smoke, this.glow, this.dust]) layer.end();
    this.bolts.end();
    this.bodies.end();
    this.updateGroundDetail();
    this.nebula.position.copy(T3(CAM.x, CAM.y, CAM.z));
  }
}

export { SCENES, FAC };
